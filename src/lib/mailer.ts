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

const FREE_WEBMAIL_DOMAINS = new Set([
  'gmail.com',
  'googlemail.com',
  'yahoo.com',
  'outlook.com',
  'hotmail.com',
  'live.com',
  'icloud.com',
]);

function extractSenderEmail(raw: string): string {
  const angleMatch = raw.match(/<([^<>@\s]+@[^<>@\s]+)>/);
  if (angleMatch && angleMatch[1]) {
    return angleMatch[1].trim().toLowerCase();
  }
  return raw.trim().toLowerCase();
}

function extractSenderDomain(raw: string): string {
  const email = extractSenderEmail(raw);
  const at = email.lastIndexOf('@');
  if (at === -1) return '';
  return email.slice(at + 1).replace(/[>"'\s]/g, '').toLowerCase();
}

function resolveResendSenderInfo(): {
  rawFrom: string;
  email: string;
  domain: string;
  source: 'RESEND_FROM' | 'SMTP_FROM' | 'RESEND_SANDBOX';
} {
  const explicitResendFrom = readCleanMailerEnv('RESEND_FROM');
  if (explicitResendFrom) {
    const email = extractSenderEmail(explicitResendFrom);
    return {
      rawFrom: explicitResendFrom,
      email,
      domain: extractSenderDomain(email),
      source: 'RESEND_FROM',
    };
  }
  const smtpFrom = readCleanMailerEnv('SMTP_FROM');
  if (smtpFrom && smtpFrom.includes('@')) {
    const email = extractSenderEmail(smtpFrom);
    const domain = extractSenderDomain(email);
    if (domain && !FREE_WEBMAIL_DOMAINS.has(domain)) {
      return {
        rawFrom: smtpFrom,
        email,
        domain,
        source: 'SMTP_FROM',
      };
    }
  }
  return {
    rawFrom: 'onboarding@resend.dev',
    email: 'onboarding@resend.dev',
    domain: 'resend.dev',
    source: 'RESEND_SANDBOX',
  };
}

function getResendFromAddress(): string {
  return resolveResendSenderInfo().rawFrom;
}

function formatResendFromHeader(raw: string): string {
  const clean = sanitizeHeader(raw);
  if (clean.includes('<') && clean.includes('>')) {
    return clean;
  }
  return `GMG TRANSPORT LLC <${clean}>`;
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
    const senderInfo = resolveResendSenderInfo();
    if (senderInfo.source === 'RESEND_FROM') {
      if (!senderInfo.email.includes('@') || !senderInfo.domain) {
        return {
          category: 'mail_rejection',
          reason:
            'RESEND_FROM must be a valid email address on your verified Resend domain (e.g. dispatch@yourdomain.com).',
        };
      }
      if (FREE_WEBMAIL_DOMAINS.has(senderInfo.domain)) {
        return {
          category: 'mail_rejection',
          reason: `RESEND_FROM cannot use ${senderInfo.domain}. Resend requires an address on a custom domain you verified in Resend → Domains.`,
        };
      }
    }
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
    const senderInfo = resolveResendSenderInfo();
    if (
      senderInfo.source === 'RESEND_FROM' &&
      (!senderInfo.email.includes('@') || !senderInfo.domain || FREE_WEBMAIL_DOMAINS.has(senderInfo.domain))
    ) {
      const reason =
        !senderInfo.email.includes('@') || !senderInfo.domain
          ? 'RESEND_FROM must be a valid email address on your verified Resend domain.'
          : `RESEND_FROM uses ${senderInfo.domain}, which is a public webmail domain. Resend requires an email on a custom domain you verified in Resend → Domains.`;
      const entry: EmailDiagnosticEntry = {
        id: crypto.randomBytes(5).toString('hex'),
        timestamp: new Date().toISOString(),
        flow,
        recipient: maskEmailForLog(senderInfo.email),
        sent: false,
        category: 'mail_rejection',
        durationMs: Date.now() - started,
        summary: reason,
      };
      recordSmtpDiagnostic(entry);
      return { sent: false, reason, category: 'mail_rejection', diagnostic: entry };
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    try {
      const resp = await fetch('https://api.resend.com/domains', {
        method: 'GET',
        headers: { Authorization: `Bearer ${resendKey}` },
        signal: controller.signal,
      });
      const bodyText = await resp.text().catch(() => '');
      const isSendOnlyKey =
        resp.status === 401 && /restricted|only send/i.test(bodyText);

      if (resp.ok) {
        let domains: Array<{ name?: string; status?: string }> = [];
        try {
          const parsed = JSON.parse(bodyText) as { data?: Array<{ name?: string; status?: string }> };
          if (Array.isArray(parsed?.data)) {
            domains = parsed.data;
          }
        } catch {
          domains = [];
        }

        const verifiedDomains = domains
          .filter((d) => String(d.status || '').toLowerCase() === 'verified' && d.name)
          .map((d) => String(d.name).toLowerCase());

        if (senderInfo.source === 'RESEND_SANDBOX') {
          const verifiedHint =
            verifiedDomains.length > 0
              ? ` Verified domain(s) in Resend: ${verifiedDomains.join(', ')}. Set RESEND_FROM to an address on one of those domains for production delivery.`
              : ' RESEND_FROM is not set (using onboarding@resend.dev sandbox, which only delivers to your Resend account owner email). Add & verify a custom domain in Resend → Domains and set RESEND_FROM for all recipients.';
          const entry: EmailDiagnosticEntry = {
            id: crypto.randomBytes(5).toString('hex'),
            timestamp: new Date().toISOString(),
            flow,
            recipient: senderInfo.email,
            sent: true,
            category: 'none',
            durationMs: Date.now() - started,
            summary: `HTTPS Email API (RESEND_API_KEY) connected on port 443.${verifiedHint}`,
          };
          recordSmtpDiagnostic(entry);
          return { sent: true, category: 'none', diagnostic: entry };
        }

        const matchedDomain = domains.find(
          (d) => String(d.name || '').trim().toLowerCase() === senderInfo.domain
        );

        if (!matchedDomain) {
          const reason = `Configured RESEND_FROM domain (${senderInfo.domain}) was not found in your Resend account.${
            verifiedDomains.length > 0
              ? ` Verified domain(s) available: ${verifiedDomains.join(', ')}.`
              : ' Verify your sending domain in Resend → Domains first.'
          }`;
          const entry: EmailDiagnosticEntry = {
            id: crypto.randomBytes(5).toString('hex'),
            timestamp: new Date().toISOString(),
            flow,
            recipient: maskEmailForLog(senderInfo.email),
            sent: false,
            category: 'mail_rejection',
            durationMs: Date.now() - started,
            summary: reason,
          };
          recordSmtpDiagnostic(entry);
          return { sent: false, reason, category: 'mail_rejection', diagnostic: entry };
        }

        const domainStatus = String(matchedDomain.status || 'unknown').toLowerCase();
        if (domainStatus !== 'verified') {
          const reason = `Configured RESEND_FROM domain (${senderInfo.domain}) is not verified yet in Resend (current status: ${domainStatus}). Complete DNS verification in Resend → Domains.`;
          const entry: EmailDiagnosticEntry = {
            id: crypto.randomBytes(5).toString('hex'),
            timestamp: new Date().toISOString(),
            flow,
            recipient: maskEmailForLog(senderInfo.email),
            sent: false,
            category: 'mail_rejection',
            durationMs: Date.now() - started,
            summary: reason,
          };
          recordSmtpDiagnostic(entry);
          return { sent: false, reason, category: 'mail_rejection', diagnostic: entry };
        }

        const entry: EmailDiagnosticEntry = {
          id: crypto.randomBytes(5).toString('hex'),
          timestamp: new Date().toISOString(),
          flow,
          recipient: maskEmailForLog(senderInfo.email),
          sent: true,
          category: 'none',
          durationMs: Date.now() - started,
          summary: `HTTPS Email API (RESEND_API_KEY) verified on port 443. Sender domain '${senderInfo.domain}' confirmed verified in Resend.`,
        };
        recordSmtpDiagnostic(entry);
        return { sent: true, category: 'none', diagnostic: entry };
      }

      if (isSendOnlyKey) {
        const entry: EmailDiagnosticEntry = {
          id: crypto.randomBytes(5).toString('hex'),
          timestamp: new Date().toISOString(),
          flow,
          recipient: maskEmailForLog(senderInfo.email),
          sent: true,
          category: 'none',
          durationMs: Date.now() - started,
          summary:
            senderInfo.source === 'RESEND_SANDBOX'
              ? 'HTTPS Email API (RESEND_API_KEY, send-only scope) reachable on port 443. Using onboarding@resend.dev sandbox (set RESEND_FROM to a verified domain for all recipients).'
              : `HTTPS Email API (RESEND_API_KEY, send-only scope) reachable on port 443 with sender domain '${senderInfo.domain}' (domain list check skipped because API key is send-only).`,
        };
        recordSmtpDiagnostic(entry);
        return { sent: true, category: 'none', diagnostic: entry };
      }

      const isAuthErr = resp.status === 401 || resp.status === 403;
      const reason = isAuthErr
        ? 'Resend API key rejected (HTTP 401/403). Verify RESEND_API_KEY in server secrets.'
        : `Resend HTTPS API returned HTTP ${resp.status}.`;
      const entry: EmailDiagnosticEntry = {
        id: crypto.randomBytes(5).toString('hex'),
        timestamp: new Date().toISOString(),
        flow,
        recipient: maskEmailForLog(senderInfo.email),
        sent: false,
        category: isAuthErr ? 'credentials' : 'mail_rejection',
        responseCode: resp.status,
        durationMs: Date.now() - started,
        summary: reason,
      };
      recordSmtpDiagnostic(entry);
      return { sent: false, reason, category: entry.category, diagnostic: entry };
    } catch (err: any) {
      const reason = `Resend HTTPS request failed: ${err?.message || 'network timeout'}`;
      const entry: EmailDiagnosticEntry = {
        id: crypto.randomBytes(5).toString('hex'),
        timestamp: new Date().toISOString(),
        flow,
        recipient: maskEmailForLog(senderInfo.email),
        sent: false,
        category: 'network_timeout',
        durationMs: Date.now() - started,
        summary: reason,
      };
      recordSmtpDiagnostic(entry);
      return { sent: false, reason, category: 'network_timeout', diagnostic: entry };
    } finally {
      clearTimeout(timer);
    }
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
  replyTo?: string;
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
        from: formatResendFromHeader(params.from),
        ...(params.replyTo ? { reply_to: params.replyTo } : {}),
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

  // If RESEND_API_KEY is configured, deliver exclusively over HTTPS (port 443) without falling back to blocked SMTP ports
  if (resendKey) {
    const resendFrom = sanitizeHeader(getResendFromAddress());
    const replyToRaw = readCleanMailerEnv('SMTP_FROM') || cfg.user;
    const replyTo = replyToRaw && replyToRaw !== resendFrom ? sanitizeHeader(replyToRaw) : undefined;
    const resendResult = await sendViaResendApi({
      from: resendFrom,
      replyTo,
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
    const category: SmtpFailureCategory =
      resendResult.statusCode === 401 || resendResult.statusCode === 403
        ? 'credentials'
        : resendResult.statusCode
          ? 'mail_rejection'
          : 'network_timeout';
    const entry: EmailDiagnosticEntry = {
      id: crypto.randomBytes(5).toString('hex'),
      timestamp: new Date().toISOString(),
      flow,
      recipient: maskEmailForLog(params.to),
      sent: false,
      category,
      responseCode: resendResult.statusCode,
      durationMs: Date.now() - started,
      summary: resendResult.error || 'HTTPS Email API rejected delivery.',
    };
    recordSmtpDiagnostic(entry, params.to);
    return {
      sent: false,
      reason: entry.summary,
      category,
      diagnostic: entry,
    };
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
    text: `Hello ${params.name},\n\nWe received a password reset request for your ${params.role} account.\nReset your password within 15 minutes using this link:\n${params.resetUrl}\n\nIf you did not request this, you can safely ignore this email.`,
    html: `<div style="font-family:sans-serif;color:#10243A;max-width:600px"><h2>Password Reset Request (${safeRole} Portal)</h2><p>Hello ${safeName},</p><p>Click the button below to choose a new password. This link expires in 15 minutes.</p><p><a href="${safeUrl}" style="display:inline-block;padding:10px 18px;background:#10243A;color:#FFFFFF;text-decoration:none;border-radius:6px;font-weight:600">Reset Password</a></p><p style="font-size:12px;color:#64748B;margin-top:18px">If you did not request a password reset, no action is needed.</p></div>`,
    flow: params.flow || 'FORGOT_PASSWORD',
  });
}

export async function sendPasswordChangedNotificationEmail(params: {
  email: string;
  name: string;
  role: string;
  flow?: string;
}): Promise<EmailResult> {
  const safeName = escapeHtml(params.name);
  const safeRole = escapeHtml(params.role.toUpperCase());

  return sendMail({
    to: params.email,
    subject: 'GMG TRANSPORT LLC – Password Changed Successfully',
    text: `Hello ${params.name},\n\nThe password for your ${params.role} account on GMG TRANSPORT LLC has been updated.\n\nIf you did not make this change, sign in immediately via Owner Google Sign-In or contact security support.`,
    html: `<div style="font-family:sans-serif;color:#10243A;max-width:600px"><h2>Password Updated (${safeRole} Portal)</h2><p>Hello ${safeName},</p><p>Your GMG TRANSPORT LLC account password was changed successfully.</p><p style="font-size:12px;color:#64748B;margin-top:18px">If you did not perform this change, please contact your security administrator immediately.</p></div>`,
    flow: params.flow || 'PASSWORD_CHANGED_NOTICE',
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
