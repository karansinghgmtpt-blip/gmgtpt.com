import crypto from 'crypto';
import nodemailer from 'nodemailer';

export type SmtpFailureCategory =
  | 'none'
  | 'credentials'
  | 'network_timeout'
  | 'mail_rejection'
  | 'unconfigured'
  | 'unknown';

export interface EmailDiagnosticEntry {
  id: string;
  timestamp: string;
  flow: string;
  recipient: string;
  sent: boolean;
  category: SmtpFailureCategory;
  smtpCode?: string;
  responseCode?: number;
  durationMs: number;
  summary: string;
}

export interface EmailResult {
  sent: boolean;
  reason?: string;
  category?: SmtpFailureCategory;
  diagnostic?: EmailDiagnosticEntry;
}

type AuditHook = (params: {
  actorEmail: string;
  actorRole: string;
  action: string;
  entityType: string;
  entityId?: string;
  details?: string;
}) => Promise<void>;

let smtpAuditHook: AuditHook | null = null;
const smtpDiagnosticLogs: EmailDiagnosticEntry[] = [];
const MAX_DIAGNOSTIC_LOGS = 100;

export function setSmtpAuditLogger(hook: AuditHook) {
  smtpAuditHook = hook;
}

let cachedAuthFailure: {
  fingerprint: string;
  reason: string;
  category: SmtpFailureCategory;
  smtpCode?: string;
  responseCode?: number;
  failedAt: number;
} | null = null;
let cachedNetworkFailure: {
  fingerprint: string;
  reason: string;
  category: SmtpFailureCategory;
  smtpCode?: string;
  responseCode?: number;
  failedAt: number;
} | null = null;
const AUTH_FAILURE_CACHE_MS = 10 * 60 * 1000;
const NETWORK_FAILURE_CACHE_MS = 5 * 60 * 1000;

function readCleanMailerEnv(name: string): string {
  return (process.env[name] || '').trim().replace(/^["']|["']$/g, '').trim();
}

function getResendApiKey(): string {
  return readCleanMailerEnv('RESEND_API_KEY');
}

function getSmtpConfig() {
  const host = readCleanMailerEnv('SMTP_HOST');
  const port = Number(readCleanMailerEnv('SMTP_PORT') || '587');
  const user = readCleanMailerEnv('SMTP_USER');
  let pass = readCleanMailerEnv('SMTP_PASS');
  if (host.toLowerCase().includes('gmail.com')) {
    pass = pass.replace(/\s+/g, '');
  }
  return { host, port, user, pass };
}

function getSmtpFingerprint(cfg: { host: string; port: number; user: string; pass: string }): string {
  return crypto
    .createHash('sha256')
    .update(`${cfg.host}|${cfg.port}|${cfg.user}|${cfg.pass}`)
    .digest('hex');
}

function maskEmailForLog(email: string): string {
  const clean = String(email || '').trim().toLowerCase();
  const at = clean.indexOf('@');
  if (at <= 1) return clean || 'unknown';
  return `${clean.slice(0, 2)}***${clean.slice(at)}`;
}

export function getSmtpDetailedIssue(): {
  category: SmtpFailureCategory;
  reason: string;
  smtpCode?: string;
  responseCode?: number;
} | null {
  if (getResendApiKey()) {
    return null;
  }
  const cfg = getSmtpConfig();
  if (!cfg.host || !cfg.user || !cfg.pass) {
    return {
      category: 'unconfigured',
      reason:
        'Email transport is not configured (set RESEND_API_KEY or SMTP_HOST, SMTP_USER, SMTP_PASS).',
    };
  }
  if (cfg.host.toLowerCase().includes('gmail.com') && cfg.pass.length !== 16) {
    return {
      category: 'credentials',
      smtpCode: 'EAUTH',
      responseCode: 535,
      reason:
        'Gmail SMTP requires a 16-character Google App Password in SMTP_PASS (regular Gmail passwords are rejected with 535 BadCredentials).',
    };
  }
  const fp = getSmtpFingerprint(cfg);
  if (
    cachedAuthFailure &&
    cachedAuthFailure.fingerprint === fp &&
    Date.now() - cachedAuthFailure.failedAt < AUTH_FAILURE_CACHE_MS
  ) {
    return {
      category: cachedAuthFailure.category,
      smtpCode: cachedAuthFailure.smtpCode,
      responseCode: cachedAuthFailure.responseCode,
      reason: cachedAuthFailure.reason,
    };
  }
  if (
    cachedNetworkFailure &&
    cachedNetworkFailure.fingerprint === fp &&
    Date.now() - cachedNetworkFailure.failedAt < NETWORK_FAILURE_CACHE_MS
  ) {
    return {
      category: cachedNetworkFailure.category,
      smtpCode: cachedNetworkFailure.smtpCode,
      responseCode: cachedNetworkFailure.responseCode,
      reason: cachedNetworkFailure.reason,
    };
  }
  return null;
}

export function getSmtpValidationIssue(): string | null {
  return getSmtpDetailedIssue()?.reason ?? null;
}

function buildTransporter(host: string, port: number, user: string, pass: string) {
  return nodemailer.createTransport({
    host,
    port,
    secure: port === 465,
    auth: { user, pass },
    connectionTimeout: 4500,
    greetingTimeout: 4500,
    socketTimeout: 7000,
  });
}

function getTransporter() {
  const { host, port, user, pass } = getSmtpConfig();

  if (!host || !user || !pass) {
    return null;
  }

  return buildTransporter(host, port, user, pass);
}

export function isSmtpConfigured(): boolean {
  return getSmtpDetailedIssue() === null;
}

function classifySmtpError(
  err: any,
  host: string,
  port: number
): {
  category: SmtpFailureCategory;
  reason: string;
  smtpCode?: string;
  responseCode?: number;
} {
  const code = String(err?.code || '').toUpperCase();
  const responseCode = typeof err?.responseCode === 'number' ? err.responseCode : undefined;
  const rawMsg = String(err?.message || err?.response || '');

  // 1. SMTP Credentials / Authentication failures
  if (
    code === 'EAUTH' ||
    responseCode === 535 ||
    responseCode === 534 ||
    responseCode === 530 ||
    /Invalid login|BadCredentials|Username and Password not accepted|Authentication failed|AUTH/i.test(
      rawMsg
    )
  ) {
    return {
      category: 'credentials',
      smtpCode: code || 'EAUTH',
      responseCode: responseCode || 535,
      reason: host.toLowerCase().includes('gmail.com')
        ? 'SMTP credentials rejected by Gmail (535). SMTP_PASS must be a valid 16-character Google App Password.'
        : 'SMTP credentials rejected by mail server (EAUTH). Verify SMTP_USER and SMTP_PASS.',
    };
  }

  // 2. Network / DNS / Socket timeouts
  if (
    [
      'ETIMEDOUT',
      'ESOCKET',
      'ECONNECTION',
      'ECONNREFUSED',
      'ECONNRESET',
      'EHOSTUNREACH',
      'ENETUNREACH',
      'ENOTFOUND',
      'EAI_AGAIN',
    ].includes(code) ||
    /timeout|timed out|Greeting never received|connect E|getaddrinfo/i.test(rawMsg)
  ) {
    return {
      category: 'network_timeout',
      smtpCode: code || 'ETIMEDOUT',
      responseCode,
      reason: `Outbound SMTP (${host}:${port}, ${code || 'TIMEOUT'}) timed out. Render free web services block outbound SMTP ports (25/465/587); configure RESEND_API_KEY for HTTPS (port 443) email delivery or upgrade to a Render plan with outbound SMTP enabled.`,
    };
  }

  // 3. Mail service / recipient / policy rejections
  if (
    code === 'EENVELOPE' ||
    (responseCode !== undefined &&
      [421, 450, 451, 452, 501, 502, 503, 504, 550, 551, 552, 553, 554].includes(responseCode)) ||
    /rejected|relay|recipient|mailbox|spam|blocked|sender|policy|550|553|554/i.test(rawMsg)
  ) {
    return {
      category: 'mail_rejection',
      smtpCode: code || 'EENVELOPE',
      responseCode,
      reason: `Mail server rejected message (${responseCode || code || '55x'}). Verify SMTP_FROM sender domain/SPF/DKIM and recipient address.`,
    };
  }

  return {
    category: 'unknown',
    smtpCode: code || undefined,
    responseCode,
    reason: `SMTP delivery error${code ? ` (${code})` : ''}.`,
  };
}

function recordSmtpDiagnostic(entry: EmailDiagnosticEntry, rawRecipientEmail?: string) {
  smtpDiagnosticLogs.unshift(entry);
  if (smtpDiagnosticLogs.length > MAX_DIAGNOSTIC_LOGS) {
    smtpDiagnosticLogs.length = MAX_DIAGNOSTIC_LOGS;
  }
  if (smtpAuditHook) {
    void smtpAuditHook({
      actorEmail: rawRecipientEmail || entry.recipient,
      actorRole: 'smtp-diagnostic',
      action: entry.sent ? 'SMTP_EMAIL_DELIVERED' : 'SMTP_EMAIL_FAILED',
      entityType: 'smtp',
      entityId: entry.flow,
      details: `[${entry.category}] ${entry.summary} (${entry.durationMs}ms)`,
    }).catch(() => {});
  }
}

export function logAuthSmtpPreflight(flow: string, recipient: string): EmailDiagnosticEntry {
  const issue = getSmtpDetailedIssue();
  const entry: EmailDiagnosticEntry = {
    id: crypto.randomBytes(5).toString('hex'),
    timestamp: new Date().toISOString(),
    flow,
    recipient: maskEmailForLog(recipient),
    sent: issue === null,
    category: issue ? issue.category : 'none',
    smtpCode: issue?.smtpCode,
    responseCode: issue?.responseCode,
    durationMs: 0,
    summary: issue ? issue.reason : 'SMTP transport preflight passed.',
  };
  recordSmtpDiagnostic(entry, recipient);
  return entry;
}

export function getSmtpDiagnosticLogs(): EmailDiagnosticEntry[] {
  return [...smtpDiagnosticLogs];
}

export function getSmtpDiagnosticSnapshot() {
  const issue = getSmtpDetailedIssue();
  return {
    smtpConfigured: issue === null,
    smtpIssue: issue?.reason ?? null,
    failureCategory: issue?.category ?? 'none',
    logs: smtpDiagnosticLogs.slice(0, 25),
  };
}

export async function verifySmtpConnection(flow = 'SMTP_PROBE'): Promise<EmailResult> {
  const started = Date.now();
  // Live admin probe bypasses previous network timeout cache so updated firewall/port rules can be re-tested
  cachedNetworkFailure = null;

  const resendKey = getResendApiKey();
  if (resendKey) {
    const entry: EmailDiagnosticEntry = {
      id: crypto.randomBytes(5).toString('hex'),
      timestamp: new Date().toISOString(),
      flow,
      recipient: maskEmailForLog(readCleanMailerEnv('SMTP_FROM') || 'onboarding@resend.dev'),
      sent: true,
      category: 'none',
      durationMs: Date.now() - started,
      summary: 'HTTPS Email API (RESEND_API_KEY) is active on port 443.',
    };
    recordSmtpDiagnostic(entry);
    return { sent: true, category: 'none', diagnostic: entry };
  }

  const issue = getSmtpDetailedIssue();
  if (issue) {
    const entry: EmailDiagnosticEntry = {
      id: crypto.randomBytes(5).toString('hex'),
      timestamp: new Date().toISOString(),
      flow,
      recipient: maskEmailForLog(process.env.SMTP_USER || 'smtp-server'),
      sent: false,
      category: issue.category,
      smtpCode: issue.smtpCode,
      responseCode: issue.responseCode,
      durationMs: Date.now() - started,
      summary: issue.reason,
    };
    recordSmtpDiagnostic(entry);
    return { sent: false, reason: issue.reason, category: issue.category, diagnostic: entry };
  }

  const cfg = getSmtpConfig();
  const transporter = getTransporter();
  if (!transporter) {
    const entry: EmailDiagnosticEntry = {
      id: crypto.randomBytes(5).toString('hex'),
      timestamp: new Date().toISOString(),
      flow,
      recipient: maskEmailForLog(cfg.user || 'smtp-server'),
      sent: false,
      category: 'unconfigured',
      durationMs: Date.now() - started,
      summary: 'SMTP not configured in environment secrets.',
    };
    recordSmtpDiagnostic(entry);
    return {
      sent: false,
      reason: entry.summary,
      category: 'unconfigured',
      diagnostic: entry,
    };
  }

  try {
    await transporter.verify();
    cachedAuthFailure = null;
    cachedNetworkFailure = null;
    const entry: EmailDiagnosticEntry = {
      id: crypto.randomBytes(5).toString('hex'),
      timestamp: new Date().toISOString(),
      flow,
      recipient: maskEmailForLog(cfg.user),
      sent: true,
      category: 'none',
      durationMs: Date.now() - started,
      summary: `Verified TLS/SMTP handshake and authentication with ${cfg.host}:${cfg.port}.`,
    };
    recordSmtpDiagnostic(entry, cfg.user);
    return { sent: true, category: 'none', diagnostic: entry };
  } catch (err: any) {
    const classified = classifySmtpError(err, cfg.host, cfg.port);
    if (classified.category === 'network_timeout' && cfg.port === 587) {
      try {
        const fallbackTransporter = buildTransporter(cfg.host, 465, cfg.user, cfg.pass);
        await fallbackTransporter.verify();
        cachedAuthFailure = null;
        cachedNetworkFailure = null;
        const entry: EmailDiagnosticEntry = {
          id: crypto.randomBytes(5).toString('hex'),
          timestamp: new Date().toISOString(),
          flow,
          recipient: maskEmailForLog(cfg.user),
          sent: true,
          category: 'none',
          durationMs: Date.now() - started,
          summary: `Verified SMTPS fallback connection with ${cfg.host}:465 (port 587 timed out).`,
        };
        recordSmtpDiagnostic(entry, cfg.user);
        return { sent: true, category: 'none', diagnostic: entry };
      } catch {
        // Fall through to record original timeout
      }
    }
    if (classified.category === 'credentials') {
      cachedAuthFailure = {
        fingerprint: getSmtpFingerprint(cfg),
        reason: classified.reason,
        category: classified.category,
        smtpCode: classified.smtpCode,
        responseCode: classified.responseCode,
        failedAt: Date.now(),
      };
    } else if (classified.category === 'network_timeout') {
      cachedNetworkFailure = {
        fingerprint: getSmtpFingerprint(cfg),
        reason: classified.reason,
        category: classified.category,
        smtpCode: classified.smtpCode,
        responseCode: classified.responseCode,
        failedAt: Date.now(),
      };
    }
    const entry: EmailDiagnosticEntry = {
      id: crypto.randomBytes(5).toString('hex'),
      timestamp: new Date().toISOString(),
      flow,
      recipient: maskEmailForLog(cfg.user),
      sent: false,
      category: classified.category,
      smtpCode: classified.smtpCode,
      responseCode: classified.responseCode,
      durationMs: Date.now() - started,
      summary: classified.reason,
    };
    recordSmtpDiagnostic(entry, cfg.user);
    return {
      sent: false,
      reason: classified.reason,
      category: classified.category,
      diagnostic: entry,
    };
  }
}

function escapeHtml(input: string): string {
  return String(input)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function sanitizeHeader(input: string): string {
  return String(input).replace(/[\r\n]+/g, ' ').trim();
}

async function sendViaResendApi(params: {
  from: string;
  to: string;
  subject: string;
  text: string;
  html: string;
}): Promise<{ ok: boolean; error?: string; statusCode?: number }> {
  const apiKey = getResendApiKey();
  if (!apiKey) return { ok: false, error: 'RESEND_API_KEY not configured' };

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 6000);
  try {
    const resp = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: `GMG TRANSPORT LLC <${params.from}>`,
        to: [params.to],
        subject: params.subject,
        text: params.text,
        html: params.html,
      }),
      signal: controller.signal,
    });
    if (resp.ok) {
      return { ok: true };
    }
    const bodyText = await resp.text().catch(() => '');
    return {
      ok: false,
      statusCode: resp.status,
      error: bodyText.slice(0, 200) || `Resend HTTP ${resp.status}`,
    };
  } catch (err: any) {
    return { ok: false, error: err?.message || 'Resend HTTPS request failed' };
  } finally {
    clearTimeout(timer);
  }
}

export async function sendMail(params: {
  to: string;
  subject: string;
  text: string;
  html: string;
  flow?: string;
}): Promise<EmailResult> {
  const started = Date.now();
  const flow = params.flow || 'GENERAL_EMAIL';
  const cfg = getSmtpConfig();
  const from = sanitizeHeader(
    readCleanMailerEnv('SMTP_FROM') || cfg.user || 'dispatch@gmgtransport.ae'
  );
  const resendKey = getResendApiKey();

  // If RESEND_API_KEY is configured, deliver over HTTPS (port 443) so cloud SMTP port blocks never fail
  if (resendKey) {
    const resendFrom = sanitizeHeader(readCleanMailerEnv('SMTP_FROM') || 'onboarding@resend.dev');
    const resendResult = await sendViaResendApi({
      from: resendFrom,
      to: sanitizeHeader(params.to),
      subject: sanitizeHeader(params.subject),
      text: params.text,
      html: params.html,
    });
    if (resendResult.ok) {
      const entry: EmailDiagnosticEntry = {
        id: crypto.randomBytes(5).toString('hex'),
        timestamp: new Date().toISOString(),
        flow,
        recipient: maskEmailForLog(params.to),
        sent: true,
        category: 'none',
        durationMs: Date.now() - started,
        summary: 'Delivered via HTTPS Email API (Resend).',
      };
      recordSmtpDiagnostic(entry, params.to);
      return { sent: true, category: 'none', diagnostic: entry };
    }
    // If Resend fails and no SMTP fallback is configured, report the rejection cleanly
    if (!cfg.host || !cfg.user || !cfg.pass) {
      const entry: EmailDiagnosticEntry = {
        id: crypto.randomBytes(5).toString('hex'),
        timestamp: new Date().toISOString(),
        flow,
        recipient: maskEmailForLog(params.to),
        sent: false,
        category: 'mail_rejection',
        responseCode: resendResult.statusCode,
        durationMs: Date.now() - started,
        summary: resendResult.error || 'HTTPS Email API rejected delivery.',
      };
      recordSmtpDiagnostic(entry, params.to);
      return {
        sent: false,
        reason: entry.summary,
        category: 'mail_rejection',
        diagnostic: entry,
      };
    }
  }

  const issue = getSmtpDetailedIssue();
  if (issue) {
    const entry: EmailDiagnosticEntry = {
      id: crypto.randomBytes(5).toString('hex'),
      timestamp: new Date().toISOString(),
      flow,
      recipient: maskEmailForLog(params.to),
      sent: false,
      category: issue.category,
      smtpCode: issue.smtpCode,
      responseCode: issue.responseCode,
      durationMs: Date.now() - started,
      summary: issue.reason,
    };
    recordSmtpDiagnostic(entry, params.to);
    return { sent: false, reason: issue.reason, category: issue.category, diagnostic: entry };
  }

  const transporter = getTransporter();
  if (!transporter) {
    const entry: EmailDiagnosticEntry = {
      id: crypto.randomBytes(5).toString('hex'),
      timestamp: new Date().toISOString(),
      flow,
      recipient: maskEmailForLog(params.to),
      sent: false,
      category: 'unconfigured',
      durationMs: Date.now() - started,
      summary: 'SMTP not configured in environment secrets.',
    };
    recordSmtpDiagnostic(entry, params.to);
    return { sent: false, reason: entry.summary, category: 'unconfigured', diagnostic: entry };
  }

  const mailOptions = {
    from: `GMG TRANSPORT LLC <${from}>`,
    to: sanitizeHeader(params.to),
    subject: sanitizeHeader(params.subject),
    text: params.text,
    html: params.html,
  };

  try {
    await transporter.sendMail(mailOptions);
    cachedAuthFailure = null;
    cachedNetworkFailure = null;
    const entry: EmailDiagnosticEntry = {
      id: crypto.randomBytes(5).toString('hex'),
      timestamp: new Date().toISOString(),
      flow,
      recipient: maskEmailForLog(params.to),
      sent: true,
      category: 'none',
      durationMs: Date.now() - started,
      summary: `Accepted by ${cfg.host}:${cfg.port} for delivery.`,
    };
    recordSmtpDiagnostic(entry, params.to);
    return { sent: true, category: 'none', diagnostic: entry };
  } catch (err: any) {
    const classified = classifySmtpError(err, cfg.host, cfg.port);

    // If port 587 timed out, try port 465 (SMTPS implicit TLS) once before giving up
    if (classified.category === 'network_timeout' && cfg.port === 587) {
      try {
        const fallbackTransporter = buildTransporter(cfg.host, 465, cfg.user, cfg.pass);
        await fallbackTransporter.sendMail(mailOptions);
        cachedAuthFailure = null;
        cachedNetworkFailure = null;
        const entry: EmailDiagnosticEntry = {
          id: crypto.randomBytes(5).toString('hex'),
          timestamp: new Date().toISOString(),
          flow,
          recipient: maskEmailForLog(params.to),
          sent: true,
          category: 'none',
          durationMs: Date.now() - started,
          summary: `Accepted by ${cfg.host}:465 (SMTPS fallback) for delivery.`,
        };
        recordSmtpDiagnostic(entry, params.to);
        return { sent: true, category: 'none', diagnostic: entry };
      } catch {
        // Continue to record failure and cache network timeout
      }
    }

    if (classified.category === 'credentials') {
      cachedAuthFailure = {
        fingerprint: getSmtpFingerprint(cfg),
        reason: classified.reason,
        category: classified.category,
        smtpCode: classified.smtpCode,
        responseCode: classified.responseCode,
        failedAt: Date.now(),
      };
    } else if (classified.category === 'network_timeout') {
      cachedNetworkFailure = {
        fingerprint: getSmtpFingerprint(cfg),
        reason: classified.reason,
        category: classified.category,
        smtpCode: classified.smtpCode,
        responseCode: classified.responseCode,
        failedAt: Date.now(),
      };
    }
    const entry: EmailDiagnosticEntry = {
      id: crypto.randomBytes(5).toString('hex'),
      timestamp: new Date().toISOString(),
      flow,
      recipient: maskEmailForLog(params.to),
      sent: false,
      category: classified.category,
      smtpCode: classified.smtpCode,
      responseCode: classified.responseCode,
      durationMs: Date.now() - started,
      summary: classified.reason,
    };
    recordSmtpDiagnostic(entry, params.to);
    return {
      sent: false,
      reason: classified.reason,
      category: classified.category,
      diagnostic: entry,
    };
  }
}

export async function sendBookingEmails(params: {
  adminEmail: string;
  customerEmail: string;
  customerName: string;
  bookingRef: string;
  pickupLocation: string;
  deliveryLocation: string;
  containerSize: string;
  loadingDate: string;
}) {
  const safeRef = escapeHtml(params.bookingRef);
  const safeName = escapeHtml(params.customerName);
  const safeEmail = escapeHtml(params.customerEmail);
  const safePickup = escapeHtml(params.pickupLocation);
  const safeDelivery = escapeHtml(params.deliveryLocation);
  const safeSize = escapeHtml(params.containerSize);
  const safeDate = escapeHtml(params.loadingDate);

  await sendMail({
    to: params.adminEmail,
    subject: `New Truck Booking Request: ${params.bookingRef}`,
    text: `New booking request ${params.bookingRef} from ${params.customerName} (${params.customerEmail}). Route: ${params.pickupLocation} -> ${params.deliveryLocation}. Container: ${params.containerSize}. Loading date: ${params.loadingDate}. Status: Pending Review.`,
    html: `<div style="font-family:sans-serif;color:#10243A"><h2>New Booking Request (${safeRef})</h2><p><strong>Customer:</strong> ${safeName} (${safeEmail})</p><p><strong>Route:</strong> ${safePickup} &rarr; ${safeDelivery}</p><p><strong>Equipment:</strong> ${safeSize} | <strong>Loading Date:</strong> ${safeDate}</p><p><strong>Status:</strong> Pending Review (requires dispatcher confirmation)</p></div>`,
  });

  await sendMail({
    to: params.customerEmail,
    subject: `GMG TRANSPORT LLC – Booking Request Received (${params.bookingRef})`,
    text: `Dear ${params.customerName},\n\nThank you for submitting your transport request (${params.bookingRef}). Our UAE dispatch team will review truck availability and confirm your booking shortly.\n\nRoute: ${params.pickupLocation} -> ${params.deliveryLocation}\nLoading Date: ${params.loadingDate}\n\nNote: This request is pending review and is not a confirmed dispatch until approved by our operations desk.\n\nGMG TRANSPORT LLC`,
    html: `<div style="font-family:sans-serif;color:#10243A"><h2>Booking Request Received</h2><p>Dear ${safeName},</p><p>Your booking reference is <strong>${safeRef}</strong>.</p><p><strong>Route:</strong> ${safePickup} &rarr; ${safeDelivery}<br/><strong>Container:</strong> ${safeSize}<br/><strong>Requested Loading Date:</strong> ${safeDate}</p><p>Status: <strong>Pending Review</strong>. Our dispatch team will review fleet availability and confirm shortly.</p></div>`,
  });
}

export async function sendEnquiryNotification(params: {
  adminEmail: string;
  enquiryType: string;
  name: string;
  email: string;
  phone: string;
  message: string;
}) {
  const safeType = escapeHtml(params.enquiryType);
  const safeName = escapeHtml(params.name);
  const safeEmail = escapeHtml(params.email);
  const safePhone = escapeHtml(params.phone);
  const safeMsg = escapeHtml(params.message).replace(/\n/g, '<br/>');

  return sendMail({
    to: params.adminEmail,
    subject: `GMG TRANSPORT LLC – New ${params.enquiryType} from ${params.name}`,
    text: `Type: ${params.enquiryType}\nFrom: ${params.name} (${params.email}, ${params.phone})\nMessage:\n${params.message}`,
    html: `<div style="font-family:sans-serif;color:#10243A"><h2>New ${safeType}</h2><p><strong>Name:</strong> ${safeName}</p><p><strong>Email:</strong> ${safeEmail} | <strong>Phone:</strong> ${safePhone}</p><p>${safeMsg}</p></div>`,
  });
}

export async function sendDriverAssignmentEmail(params: {
  driverEmail: string;
  driverName: string;
  tripRef: string;
  pickupLocation: string;
  deliveryLocation: string;
  scheduledDate: string;
}) {
  const safeDriver = escapeHtml(params.driverName);
  const safeTrip = escapeHtml(params.tripRef);
  const safeDate = escapeHtml(params.scheduledDate);
  const safePickup = escapeHtml(params.pickupLocation);
  const safeDelivery = escapeHtml(params.deliveryLocation);

  return sendMail({
    to: params.driverEmail,
    subject: `Trip Assigned: ${params.tripRef} (${params.scheduledDate})`,
    text: `Hello ${params.driverName}, trip ${params.tripRef} has been assigned to you for ${params.scheduledDate}. Pickup: ${params.pickupLocation}. Delivery: ${params.deliveryLocation}. Please log in to the GMG Driver Portal to update trip milestones.`,
    html: `<div style="font-family:sans-serif;color:#10243A"><h2>New Trip Assignment (${safeTrip})</h2><p>Hello ${safeDriver},</p><p><strong>Scheduled Date:</strong> ${safeDate}</p><p><strong>Pickup:</strong> ${safePickup}</p><p><strong>Delivery:</strong> ${safeDelivery}</p></div>`,
  });
}

export async function sendTripCompletedEmail(params: {
  adminEmail: string;
  customerEmail?: string;
  tripRef: string;
  deliveryLocation: string;
}) {
  const safeTrip = escapeHtml(params.tripRef);
  const safeDelivery = escapeHtml(params.deliveryLocation);

  await sendMail({
    to: params.adminEmail,
    subject: `Trip Delivered: ${params.tripRef}`,
    text: `Trip ${params.tripRef} has been marked Delivered at ${params.deliveryLocation} with Proof of Delivery submitted.`,
    html: `<div style="font-family:sans-serif;color:#10243A"><h2>Trip Completed (${safeTrip})</h2><p>Delivery confirmed at <strong>${safeDelivery}</strong>.</p></div>`,
  });

  if (params.customerEmail) {
    await sendMail({
      to: params.customerEmail,
      subject: `GMG TRANSPORT LLC – Delivery Completed (${params.tripRef})`,
      text: `Your shipment (${params.tripRef}) has been delivered to ${params.deliveryLocation}. Thank you for choosing GMG TRANSPORT LLC.`,
      html: `<div style="font-family:sans-serif;color:#10243A"><h2>Shipment Delivered (${safeTrip})</h2><p>Your cargo has been delivered at <strong>${safeDelivery}</strong>.</p></div>`,
    });
  }
}

export async function sendAdminOtpEmail(params: {
  email: string;
  otp: string;
  flow?: 'ADMIN_OTP' | 'ADMIN_OTP_RESEND';
}) {
  const safeOtp = escapeHtml(params.otp);
  return sendMail({
    to: params.email,
    subject: 'GMG TRANSPORT LLC – Admin Verification Code',
    text: `Your one-time verification code is ${params.otp}. It expires in 10 minutes. Do not share this code.`,
    html: `<div style="font-family:sans-serif;color:#10243A"><h2>Admin Login Verification</h2><p>Your 6-digit verification code is:</p><p style="font-size:24px;font-weight:bold;letter-spacing:4px">${safeOtp}</p><p>This code expires in 10 minutes.</p></div>`,
    flow: params.flow || 'ADMIN_OTP',
  });
}

export async function sendBookingAlertSubscribedEmail(params: {
  email: string;
  bookingRef: string;
  currentStatus: string;
  pickupLocation: string;
  deliveryLocation: string;
  trackingUrl: string;
  unsubscribeUrl: string;
}): Promise<EmailResult> {
  const safeRef = escapeHtml(params.bookingRef);
  const safeStatus = escapeHtml(params.currentStatus);
  const safePickup = escapeHtml(params.pickupLocation);
  const safeDelivery = escapeHtml(params.deliveryLocation);
  const safeTrack = escapeHtml(params.trackingUrl);
  const safeUnsub = escapeHtml(params.unsubscribeUrl);

  return sendMail({
    to: params.email,
    subject: `GMG TRANSPORT LLC – Email Status Alerts Enabled (${params.bookingRef})`,
    text: `Automatic email status updates are now enabled for booking ${params.bookingRef}.\n\nCurrent Status: ${params.currentStatus}\nRoute: ${params.pickupLocation} -> ${params.deliveryLocation}\n\nYou will receive an email whenever your booking is confirmed, dispatched, or reaches a new delivery milestone.\n\nTrack online: ${params.trackingUrl}\nUnsubscribe: ${params.unsubscribeUrl}`,
    html: `<div style="font-family:sans-serif;color:#10243A;max-width:600px"><h2>Automatic Tracking Alerts Enabled</h2><p>You will now receive automatic email updates for booking <strong>${safeRef}</strong> whenever dispatch or trip milestones change.</p><p><strong>Current Status:</strong> ${safeStatus}<br/><strong>Route:</strong> ${safePickup} &rarr; ${safeDelivery}</p><p><a href="${safeTrack}" style="display:inline-block;padding:10px 18px;background:#10243A;color:#FFFFFF;text-decoration:none;border-radius:6px;font-weight:600">Track Shipment Online</a></p><p style="font-size:12px;color:#64748B;margin-top:20px">To stop receiving alerts for this booking, <a href="${safeUnsub}">unsubscribe here</a>.</p></div>`,
  });
}

export async function sendBookingStatusUpdateEmail(params: {
  email: string;
  bookingRef: string;
  statusTitle: string;
  statusDetail: string;
  pickupLocation: string;
  deliveryLocation: string;
  tripRef?: string | null;
  containerNumber?: string | null;
  trackingUrl: string;
  unsubscribeUrl: string;
}): Promise<EmailResult> {
  const safeRef = escapeHtml(params.bookingRef);
  const safeTitle = escapeHtml(params.statusTitle);
  const safeDetail = escapeHtml(params.statusDetail);
  const safePickup = escapeHtml(params.pickupLocation);
  const safeDelivery = escapeHtml(params.deliveryLocation);
  const safeTrip = params.tripRef ? escapeHtml(params.tripRef) : null;
  const safeContainer = params.containerNumber ? escapeHtml(params.containerNumber) : null;
  const safeTrack = escapeHtml(params.trackingUrl);
  const safeUnsub = escapeHtml(params.unsubscribeUrl);

  return sendMail({
    to: params.email,
    subject: `GMG TRANSPORT LLC – ${params.bookingRef} Status Update: ${params.statusTitle}`,
    text: `Status update for booking ${params.bookingRef}:\n\n${params.statusTitle}\n${params.statusDetail}\n\nRoute: ${params.pickupLocation} -> ${params.deliveryLocation}${params.tripRef ? `\nTrip Reference: ${params.tripRef}` : ''}${params.containerNumber ? `\nContainer Number: ${params.containerNumber}` : ''}\n\nTrack live progress: ${params.trackingUrl}\nUnsubscribe from alerts: ${params.unsubscribeUrl}`,
    html: `<div style="font-family:sans-serif;color:#10243A;max-width:600px"><h2>Shipment Status Update: ${safeTitle}</h2><p>Booking Reference: <strong>${safeRef}</strong></p><p>${safeDetail}</p><p><strong>Route:</strong> ${safePickup} &rarr; ${safeDelivery}${safeTrip ? `<br/><strong>Trip Reference:</strong> ${safeTrip}` : ''}${safeContainer ? `<br/><strong>Container Number:</strong> ${safeContainer}` : ''}</p><p><a href="${safeTrack}" style="display:inline-block;padding:10px 18px;background:#10243A;color:#FFFFFF;text-decoration:none;border-radius:6px;font-weight:600">View Live Milestones</a></p><p style="font-size:12px;color:#64748B;margin-top:20px">You are receiving this because email updates were enabled for ${safeRef}. <a href="${safeUnsub}">Unsubscribe</a>.</p></div>`,
  });
}

export async function sendPasswordResetEmail(params: {
  email: string;
  name: string;
  role: string;
  resetUrl: string;
  flow?: string;
}): Promise<EmailResult> {
  const safeName = escapeHtml(params.name);
  const safeRole = escapeHtml(params.role.toUpperCase());
  const safeUrl = escapeHtml(params.resetUrl);

  return sendMail({
    to: params.email,
    subject: 'GMG TRANSPORT LLC – Password Reset Request',
    text: `Hello ${params.name},\n\nWe received a password reset request for your ${params.role} account.\nReset your password within 30 minutes using this link:\n${params.resetUrl}\n\nIf you did not request this, you can safely ignore this email.`,
    html: `<div style="font-family:sans-serif;color:#10243A;max-width:600px"><h2>Password Reset Request (${safeRole} Portal)</h2><p>Hello ${safeName},</p><p>Click the button below to choose a new password. This link expires in 30 minutes.</p><p><a href="${safeUrl}" style="display:inline-block;padding:10px 18px;background:#10243A;color:#FFFFFF;text-decoration:none;border-radius:6px;font-weight:600">Reset Password</a></p><p style="font-size:12px;color:#64748B;margin-top:18px">If you did not request a password reset, no action is needed.</p></div>`,
    flow: params.flow || 'FORGOT_PASSWORD',
  });
}

export async function sendDriverRegistrationPendingEmail(params: {
  email: string;
  fullName: string;
  flow?: string;
}): Promise<EmailResult> {
  const safeName = escapeHtml(params.fullName);
  return sendMail({
    to: params.email,
    subject: 'GMG TRANSPORT LLC – Driver Onboarding Application Received',
    text: `Hello ${params.fullName},\n\nThank you for applying to join GMG TRANSPORT LLC as a UAE fleet driver. Your application is currently Pending Administrator Approval. You will receive an email once your UAE license and vehicle details are verified.\n\nGMG TRANSPORT LLC`,
    html: `<div style="font-family:sans-serif;color:#10243A;max-width:600px"><h2>Driver Application Received</h2><p>Hello ${safeName},</p><p>Your driver registration with <strong>GMG TRANSPORT LLC</strong> has been received and is currently <strong>Pending Administrator Approval</strong>.</p><p>Our dispatch operations team will verify your UAE driving license and vehicle details before activating portal access.</p></div>`,
    flow: params.flow || 'DRIVER_SIGNUP_CONFIRMATION',
  });
}

export async function sendCustomerWelcomeEmail(params: {
  email: string;
  fullName: string;
  flow?: string;
}): Promise<EmailResult> {
  const safeName = escapeHtml(params.fullName);
  return sendMail({
    to: params.email,
    subject: 'Welcome to GMG TRANSPORT LLC – Customer Portal Ready',
    text: `Hello ${params.fullName},\n\nYour GMG TRANSPORT LLC Customer Portal account is active. You can book container trucks, track shipments, review quotations, and download VAT invoices online.\n\nGMG TRANSPORT LLC`,
    html: `<div style="font-family:sans-serif;color:#10243A;max-width:600px"><h2>Welcome to GMG TRANSPORT LLC</h2><p>Hello ${safeName},</p><p>Your Customer Portal account is now active. You can request container trucks, track live trips, and manage quotations and VAT invoices online.</p></div>`,
    flow: params.flow || 'CUSTOMER_SIGNUP_WELCOME',
  });
}

export async function sendDriverStatusEmail(params: {
  email: string;
  fullName: string;
  status: 'active' | 'blocked';
}): Promise<EmailResult> {
  const safeName = escapeHtml(params.fullName);
  const approved = params.status === 'active';
  return sendMail({
    to: params.email,
    subject: approved
      ? 'GMG TRANSPORT LLC – Driver Account Approved'
      : 'GMG TRANSPORT LLC – Driver Account Access Update',
    text: approved
      ? `Hello ${params.fullName}, your GMG TRANSPORT LLC driver account has been approved by the administrator. You may now sign in to the Driver Portal.`
      : `Hello ${params.fullName}, your GMG TRANSPORT LLC driver account access has been suspended or declined by the administrator.`,
    html: `<div style="font-family:sans-serif;color:#10243A;max-width:600px"><h2>Driver Portal Access ${
      approved ? 'Approved' : 'Updated'
    }</h2><p>Hello ${safeName},</p><p>${
      approved
        ? 'Your driver registration has been approved. You can now sign in to the Driver Portal to view your profile and assigned trips.'
        : 'Your driver account has been marked inactive/blocked by the administrator. Contact operations dispatch for assistance.'
    }</p></div>`,
    flow: 'DRIVER_STATUS_UPDATE',
  });
}
