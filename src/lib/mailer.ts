import crypto from 'crypto';
import dns from 'dns/promises';
import fs from 'fs';
import nodemailer from 'nodemailer';
import { cleanRepeatedSurname } from './autoReplyGuard.ts';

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
  const resendFromCandidates = [
    readCleanMailerEnv('RESEND_FROM'),
    readCleanMailerEnv('EMAIL_FROM'),
  ].filter(Boolean);
  const explicitResendFrom =
    resendFromCandidates.find((val) => extractSenderEmail(val) !== 'onboarding@resend.dev') ||
    resendFromCandidates[0] ||
    '';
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

function resolveSmtpFromAddress(cfg = getSmtpConfig()): string {
  const rawSmtpFrom = readCleanMailerEnv('SMTP_FROM');
  const userDomain = cfg.user ? extractSenderDomain(cfg.user) : '';
  const fromDomain = rawSmtpFrom ? extractSenderDomain(rawSmtpFrom) : '';
  if (
    cfg.host.toLowerCase().includes('gmail.com') &&
    cfg.user &&
    userDomain === 'gmail.com' &&
    (!rawSmtpFrom || (fromDomain && fromDomain !== 'gmail.com'))
  ) {
    return cfg.user;
  }
  return rawSmtpFrom || cfg.user || 'dispatch@gmgtransport.ae';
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
  const cfg = getSmtpConfig();
  const hasAuthSmtp = Boolean(cfg.host && cfg.user && cfg.pass);
  if (getResendApiKey()) {
    const senderInfo = resolveResendSenderInfo();
    if (senderInfo.source === 'RESEND_FROM') {
      if (!senderInfo.email.includes('@') || !senderInfo.domain) {
        if (!hasAuthSmtp) {
          return {
            category: 'mail_rejection',
            reason:
              'RESEND_FROM must be a valid email address on your verified Resend domain (e.g. dispatch@yourdomain.com).',
          };
        }
      } else if (FREE_WEBMAIL_DOMAINS.has(senderInfo.domain) && !hasAuthSmtp) {
        return {
          category: 'mail_rejection',
          reason: `RESEND_FROM cannot use ${senderInfo.domain}. Resend requires an address on a custom domain you verified in Resend → Domains.`,
        };
      }
    }
    return null;
  }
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

export interface EmailDomainDnsReport {
  domain: string;
  senderSource: 'RESEND_FROM' | 'SMTP_FROM' | 'RESEND_SANDBOX';
  senderEmail: string;
  domainExists: boolean;
  spf: { present: boolean; record: string | null };
  dkim: { present: boolean; selectors: Record<string, string> };
  dmarc: { present: boolean; record: string | null };
  mx: { present: boolean; records: string[] };
  readyForExternalRecipients: boolean;
  warnings: string[];
}

export async function checkEmailDomainDnsAuth(domainOverride?: string): Promise<EmailDomainDnsReport> {
  const senderInfo = resolveResendSenderInfo();
  const cfg = getSmtpConfig();
  const hasAuthSmtp = Boolean(cfg.host && cfg.user && cfg.pass);
  const resendCanUseExplicitFrom =
    senderInfo.source === 'RESEND_FROM' &&
    senderInfo.email.includes('@') &&
    Boolean(senderInfo.domain) &&
    !FREE_WEBMAIL_DOMAINS.has(senderInfo.domain);
  const activeSmtpFrom = hasAuthSmtp ? resolveSmtpFromAddress(cfg) : '';
  const activeSenderSource: 'RESEND_FROM' | 'SMTP_FROM' | 'RESEND_SANDBOX' =
    resendCanUseExplicitFrom
      ? 'RESEND_FROM'
      : hasAuthSmtp
        ? 'SMTP_FROM'
        : senderInfo.source;
  const activeSenderEmail =
    resendCanUseExplicitFrom
      ? senderInfo.email
      : hasAuthSmtp
        ? extractSenderEmail(activeSmtpFrom)
        : senderInfo.email;
  const targetDomain = (
    domainOverride ||
    (resendCanUseExplicitFrom ? senderInfo.domain : '') ||
    extractSenderDomain(activeSmtpFrom || readCleanMailerEnv('SMTP_FROM') || cfg.user || '') ||
    'gmgtransport.ae'
  )
    .trim()
    .toLowerCase();

  let rootTxt: string[] = [];
  let domainExists = true;
  try {
    const recs = await dns.resolveTxt(targetDomain);
    rootTxt = recs.map((parts) => parts.join(''));
  } catch (err: any) {
    if (err?.code === 'ENOTFOUND' || err?.code === 'ENODATA') {
      if (err?.code === 'ENOTFOUND') domainExists = false;
    }
  }

  const spfRecord = rootTxt.find((r) => r.toLowerCase().startsWith('v=spf1')) || null;

  let dmarcRecord: string | null = null;
  try {
    const dmarcRecs = await dns.resolveTxt(`_dmarc.${targetDomain}`);
    const joined = dmarcRecs.map((p) => p.join(''));
    dmarcRecord = joined.find((r) => r.toLowerCase().startsWith('v=dmarc1')) || joined[0] || null;
  } catch {
    dmarcRecord = null;
  }

  const dkimSelectors = [
    'resend._domainkey',
    'google._domainkey',
    '20230601._domainkey',
    '20221208._domainkey',
    '20210112._domainkey',
    'default._domainkey',
    'selector1._domainkey',
    'selector2._domainkey',
    'dkim._domainkey',
  ];
  const dkimFound: Record<string, string> = {};
  await Promise.all(
    dkimSelectors.map(async (sel) => {
      try {
        const txt = await dns.resolveTxt(`${sel}.${targetDomain}`);
        if (txt.length > 0) {
          dkimFound[sel] = txt.map((p) => p.join('')).join(' ').slice(0, 140);
          return;
        }
      } catch {
        // try CNAME next
      }
      try {
        const cname = await dns.resolveCname(`${sel}.${targetDomain}`);
        if (cname.length > 0) {
          dkimFound[sel] = `CNAME -> ${cname[0]}`;
        }
      } catch {
        // selector not configured
      }
    })
  );

  let mxRecords: string[] = [];
  try {
    const mx = await dns.resolveMx(targetDomain);
    mxRecords = mx
      .sort((a, b) => a.priority - b.priority)
      .map((m) => `${m.exchange} (pri ${m.priority})`);
  } catch {
    mxRecords = [];
  }

  const warnings: string[] = [];
  if (senderInfo.source === 'RESEND_SANDBOX' && getResendApiKey() && !hasAuthSmtp) {
    warnings.push(
      'RESEND_FROM is not configured, so Resend uses onboarding@resend.dev sandbox which only delivers to the Resend owner email (karansinghgmtpt@gmail.com). Verify a domain in resend.com/domains and set RESEND_FROM, or configure SMTP credentials.'
    );
  }
  if (!domainExists) {
    warnings.push(`Domain "${targetDomain}" has no public DNS records (ENOTFOUND).`);
  } else {
    if (!spfRecord) warnings.push(`Missing SPF TXT record on ${targetDomain}.`);
    if (Object.keys(dkimFound).length === 0) {
      warnings.push(`Missing DKIM record (e.g. resend._domainkey.${targetDomain} or google._domainkey.${targetDomain}).`);
    }
    if (!dmarcRecord) warnings.push(`Missing DMARC TXT record on _dmarc.${targetDomain}.`);
  }

  const readyForExternalRecipients =
    (Boolean(getResendApiKey()) &&
      resendCanUseExplicitFrom &&
      domainExists &&
      Boolean(spfRecord) &&
      Object.keys(dkimFound).length > 0) ||
    (hasAuthSmtp && domainExists && Boolean(spfRecord));

  return {
    domain: targetDomain,
    senderSource: activeSenderSource,
    senderEmail: activeSenderEmail,
    domainExists,
    spf: { present: Boolean(spfRecord), record: spfRecord },
    dkim: { present: Object.keys(dkimFound).length > 0, selectors: dkimFound },
    dmarc: { present: Boolean(dmarcRecord), record: dmarcRecord },
    mx: { present: mxRecords.length > 0, records: mxRecords },
    readyForExternalRecipients,
    warnings,
  };
}

export async function verifySmtpConnection(flow = 'SMTP_PROBE'): Promise<EmailResult> {
  const started = Date.now();
  // Live admin probe bypasses previous network timeout cache so updated firewall/port rules can be re-tested
  cachedNetworkFailure = null;

  const resendKey = getResendApiKey();
  const cfgCheck = getSmtpConfig();
  const hasAuthSmtp = Boolean(cfgCheck.host && cfgCheck.user && cfgCheck.pass);
  const probeSender = resendKey ? resolveResendSenderInfo() : null;
  const skipResendForSmtp =
    Boolean(probeSender) &&
    hasAuthSmtp &&
    (probeSender!.source === 'RESEND_SANDBOX' ||
      !probeSender!.email.includes('@') ||
      !probeSender!.domain ||
      FREE_WEBMAIL_DOMAINS.has(probeSender!.domain));

  if (resendKey && !skipResendForSmtp) {
    const senderInfo = probeSender!;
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

export interface MailAttachment {
  filename: string;
  path?: string;
  content?: Buffer;
  contentType?: string;
}

async function sendViaResendApi(params: {
  from: string;
  replyTo?: string;
  to: string;
  cc?: string;
  subject: string;
  text: string;
  html: string;
  headers?: Record<string, string>;
  attachments?: MailAttachment[];
}): Promise<{ ok: boolean; error?: string; statusCode?: number }> {
  const apiKey = getResendApiKey();
  if (!apiKey) return { ok: false, error: 'RESEND_API_KEY not configured' };

  const resendAttachments = (params.attachments || [])
    .map((att) => {
      try {
        const buf =
          att.content || (att.path && fs.existsSync(att.path) ? fs.readFileSync(att.path) : null);
        if (!buf) return null;
        return {
          filename: att.filename,
          content: buf.toString('base64'),
        };
      } catch {
        return null;
      }
    })
    .filter((x): x is { filename: string; content: string } => Boolean(x));

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12000);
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
        ...(params.cc ? { cc: [params.cc] } : {}),
        subject: params.subject,
        text: params.text,
        html: params.html,
        ...(params.headers && Object.keys(params.headers).length > 0
          ? { headers: params.headers }
          : {}),
        ...(resendAttachments.length > 0 ? { attachments: resendAttachments } : {}),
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
  cc?: string;
  subject: string;
  text: string;
  html: string;
  flow?: string;
  replyTo?: string;
  headers?: Record<string, string>;
  attachments?: MailAttachment[];
}): Promise<EmailResult> {
  const started = Date.now();
  const flow = params.flow || 'GENERAL_EMAIL';
  const cfg = getSmtpConfig();
  const from = sanitizeHeader(resolveSmtpFromAddress(cfg));
  const resendKey = getResendApiKey();
  const cleanCc = params.cc ? sanitizeHeader(params.cc) : undefined;
  const cleanHeaders = params.headers
    ? Object.fromEntries(
        Object.entries(params.headers)
          .filter(([k, v]) => k && v)
          .map(([k, v]) => [sanitizeHeader(k), sanitizeHeader(v)])
      )
    : undefined;

  // Always use Resend HTTPS API (port 443) whenever RESEND_API_KEY is configured.
  // SMTP is kept strictly as an optional fallback only when RESEND_API_KEY is not set
  // (Render free tier blocks outbound SMTP ports 25/465/587).
  if (resendKey) {
    const resendFrom = sanitizeHeader(getResendFromAddress());
    const replyToRaw = params.replyTo || 'gmgtpt2022@gmail.com';
    const replyTo =
      replyToRaw && replyToRaw.toLowerCase() !== extractSenderEmail(resendFrom)
        ? sanitizeHeader(replyToRaw)
        : undefined;
    const resendResult = await sendViaResendApi({
      from: resendFrom,
      replyTo,
      to: sanitizeHeader(params.to),
      cc: cleanCc,
      subject: sanitizeHeader(params.subject),
      text: params.text,
      html: params.html,
      headers: cleanHeaders,
      attachments: params.attachments,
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
        summary: `Delivered via HTTPS Email API (Resend) from ${extractSenderEmail(resendFrom)}.`,
      };
      recordSmtpDiagnostic(entry, params.to);
      return { sent: true, category: 'none', diagnostic: entry };
    }

    const rawError = resendResult.error || 'HTTPS Email API rejected delivery.';
    const activeFromEmail = extractSenderEmail(resendFrom);
    const isSandboxRestriction =
      resendResult.statusCode === 403 && activeFromEmail === 'onboarding@resend.dev';
    const friendlyReason = isSandboxRestriction
      ? `Resend blocked sending to ${params.to} because the sender is still onboarding@resend.dev (test mode only allows sending to your Resend account email). Verify your domain (e.g. gmgtpt.com) in Resend → Domains, set EMAIL_FROM=GMG Transport LLC <dispatch@gmgtpt.com> (and update/remove RESEND_FROM if it is set to onboarding@resend.dev) in Render Environment settings, then redeploy.`
      : rawError;

    console.error(
      `[Mailer][Resend] flow=${flow} to=${maskEmailForLog(params.to)} from=${extractSenderEmail(resendFrom)} status=${resendResult.statusCode ?? 'network'} error=${rawError}`
    );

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
      summary: friendlyReason,
    };
    recordSmtpDiagnostic(entry, params.to);
    return {
      sent: false,
      reason: friendlyReason,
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
    ...(cleanCc ? { cc: cleanCc } : {}),
    ...(params.replyTo ? { replyTo: sanitizeHeader(params.replyTo) } : {}),
    subject: sanitizeHeader(params.subject),
    text: params.text,
    html: params.html,
    ...(cleanHeaders && Object.keys(cleanHeaders).length > 0 ? { headers: cleanHeaders } : {}),
    ...(params.attachments?.length ? { attachments: params.attachments } : {}),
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

async function sendMailWithRetry(
  params: Parameters<typeof sendMail>[0],
  maxAttempts = 3
): Promise<EmailResult> {
  let lastResult: EmailResult = { sent: false, reason: 'Email send did not execute.' };
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      const result = await sendMail(params);
      if (result.sent) return result;
      lastResult = result;
      // Don't retry permanently unconfigured transport or invalid credentials
      if (result.category === 'unconfigured' || result.category === 'credentials') {
        console.warn(`[Mailer] Skipping retry (${result.category}) for flow=${params.flow || 'general'}`);
        return result;
      }
    } catch (err: any) {
      lastResult = {
        sent: false,
        reason: err?.message || 'Unexpected email send failure.',
      };
    }
    if (attempt < maxAttempts) {
      await new Promise((r) => setTimeout(r, 400 * attempt));
    }
  }
  console.error(
    `[Mailer] Failed after ${maxAttempts} attempt(s) for flow=${params.flow || 'general'}: ${lastResult.reason || 'unknown'}`
  );
  return lastResult;
}

function buildBookingEmailShell(title: string, subtitle: string, innerHtml: string): string {
  return `<div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;background:#F2F5F8;padding:24px 12px;color:#10243A">
  <div style="max-width:620px;margin:0 auto;background:#FFFFFF;border-radius:10px;overflow:hidden;border:1px solid #CBD5E1">
    <div style="background:#10243A;padding:18px 22px;border-bottom:3px solid #D6A83E">
      <table style="width:100%;border-collapse:collapse">
        <tr>
          <td style="vertical-align:middle">
            <p style="margin:0;font-size:11px;letter-spacing:1.4px;text-transform:uppercase;color:#F3D48B;font-weight:700">GMG TRANSPORT LLC</p>
            <h2 style="margin:4px 0 0;font-size:19px;color:#FFFFFF;font-weight:700">${escapeHtml(title)}</h2>
            <p style="margin:4px 0 0;font-size:12px;color:#CBD5E1">${escapeHtml(subtitle)}</p>
          </td>
        </tr>
      </table>
    </div>
    <div style="padding:22px;line-height:1.55;font-size:14px;color:#0F172A">
      ${innerHtml}
      <div style="margin-top:20px;padding-top:14px;border-top:1px solid #E2E8F0;font-size:12px;color:#475569">
        <strong style="color:#10243A">GMG Transport LLC · UAE Dispatch Desk</strong><br/>
        Phone / WhatsApp: <a href="tel:+971502728715" style="color:#10243A;font-weight:600;text-decoration:none">+971 50 272 8715</a> ·
        Email: <a href="mailto:gmgtpt2022@gmail.com" style="color:#10243A;font-weight:600;text-decoration:none">gmgtpt2022@gmail.com</a><br/>
        Time Zone: Asia/Dubai (UTC+04:00)
      </div>
    </div>
  </div>
</div>`;
}

export async function sendBookingEmails(params: {
  adminEmail: string;
  customerEmail: string;
  customerName: string;
  customerPhone?: string | null;
  companyName?: string | null;
  bookingRef: string;
  jobNumber?: string | null;
  pickupLocation: string;
  deliveryLocation: string;
  deliveryContactName?: string | null;
  deliveryContactPhone?: string | null;
  deliveryContactDesignation?: string | null;
  containerSize: string;
  truckType?: string | null;
  loadingDate: string;
  loadingTime?: string | null;
  notes?: string | null;
}): Promise<{ ownerSent: boolean; customerSent: boolean; ownerReason?: string; customerReason?: string }> {
  const { buildBookingIcsAttachment } = await import('./bookingHelpers.ts');

  const safeRef = escapeHtml(params.bookingRef);
  const safeJob = params.jobNumber ? escapeHtml(params.jobNumber) : '';
  const safeName = escapeHtml(params.customerName);
  const safeEmail = escapeHtml(params.customerEmail);
  const safePhone = params.customerPhone ? escapeHtml(params.customerPhone) : 'Not provided';
  const safeCompany = params.companyName ? escapeHtml(params.companyName) : '';
  const safePickup = escapeHtml(params.pickupLocation);
  const safeDelivery = escapeHtml(params.deliveryLocation);
  const safeSize = escapeHtml(params.containerSize);
  const safeTruck = params.truckType ? escapeHtml(params.truckType) : '';
  const safeDate = escapeHtml(params.loadingDate);
  const safeTime = params.loadingTime ? escapeHtml(params.loadingTime) : '';
  const safeNotes = params.notes ? escapeHtml(params.notes).replace(/\n/g, '<br/>') : '';
  const contactNamePart = params.deliveryContactName?.trim() || '';
  const contactRolePart = params.deliveryContactDesignation?.trim() || '';
  const contactPhonePart = params.deliveryContactPhone?.trim() || '';
  const contactFormatted = [
    contactNamePart && contactRolePart
      ? `${contactNamePart} (${contactRolePart})`
      : contactNamePart || contactRolePart,
    contactPhonePart,
  ]
    .filter(Boolean)
    .join(' · ');
  const safeContactFormatted = contactFormatted ? escapeHtml(contactFormatted) : '';

  const row = (label: string, val: string, highlight = false) =>
    `<tr style="background:${highlight ? '#FEF3C7' : '#FFFFFF'}"><td style="padding:8px 11px;border-bottom:1px solid #E2E8F0;font-size:13px;font-weight:600;color:${highlight ? '#92400E' : '#475569'};width:38%">${label}</td><td style="padding:8px 11px;border-bottom:1px solid #E2E8F0;font-size:13px;font-weight:${highlight ? '700' : '500'};color:#0F172A">${val}</td></tr>`;

  const ownerTable = `<table style="width:100%;border-collapse:collapse;border:1px solid #CBD5E1;margin:12px 0"><tbody>
    ${row('Booking Reference', safeRef, true)}
    ${safeJob ? row('Job / Order No.', safeJob) : ''}
    ${row('Customer Name', safeName)}
    ${safeCompany ? row('Company', safeCompany) : ''}
    ${row('Email', safeEmail)}
    ${row('Phone / WhatsApp', safePhone)}
    ${row('Loading Date', `${safeDate}${safeTime ? ` · ${safeTime}` : ''} (Asia/Dubai)`, true)}
    ${row('Pickup Location', safePickup)}
    ${row('Delivery Location', safeDelivery)}
    ${safeContactFormatted ? row('Delivery Contact', safeContactFormatted) : ''}
    ${row('Equipment / Truck', safeTruck ? `${safeTruck} (${safeSize})` : safeSize)}
    ${safeNotes ? row('Notes', safeNotes) : ''}
    ${row('Status', 'Pending Review')}
  </tbody></table>`;

  const ownerRes = await sendMailWithRetry(
    {
      to: params.adminEmail,
      replyTo: params.customerEmail,
      subject: `New Booking – ${params.bookingRef} – ${params.customerName}`,
      text: [
        `New Booking – ${params.bookingRef}`,
        params.jobNumber ? `Job / Order No.: ${params.jobNumber}` : '',
        `Customer: ${params.customerName}${params.companyName ? ` (${params.companyName})` : ''}`,
        `Email: ${params.customerEmail}`,
        `Phone / WhatsApp: ${params.customerPhone || 'Not provided'}`,
        `Date & Slot (Asia/Dubai): ${params.loadingDate}${params.loadingTime ? ` · ${params.loadingTime}` : ''}`,
        `Pickup: ${params.pickupLocation}`,
        `Delivery: ${params.deliveryLocation}`,
        contactFormatted ? `Delivery Contact: ${contactFormatted}` : '',
        `Equipment: ${params.truckType ? `${params.truckType} (${params.containerSize})` : params.containerSize}`,
        params.notes ? `Notes: ${params.notes}` : '',
        'Status: Pending Review',
      ]
        .filter(Boolean)
        .join('\n'),
      html: buildBookingEmailShell(
        `New Booking – ${params.bookingRef}`,
        `Received from ${params.customerName} · Pending Review`,
        `<p style="margin:0 0 8px">A new booking request has been saved with status <strong>Pending Review</strong>:</p>${ownerTable}`
      ),
      flow: 'BOOKING_OWNER_NOTIFICATION',
    },
    3
  );

  const ics = buildBookingIcsAttachment({
    bookingRef: params.bookingRef,
    loadingDate: params.loadingDate,
    timeSlot: params.loadingTime,
    pickupLocation: params.pickupLocation,
    deliveryLocation: params.deliveryLocation,
    serviceLabel: params.truckType || params.containerSize,
    contactPhone: '+971 50 272 8715',
    contactEmail: 'gmgtpt2022@gmail.com',
    status: 'TENTATIVE',
  });

  const customerTable = `<table style="width:100%;border-collapse:collapse;border:1px solid #CBD5E1;margin:12px 0"><tbody>
    ${row('Booking Reference', safeRef, true)}
    ${safeJob ? row('Job / Order No.', safeJob) : ''}
    ${row('Loading Date', `${safeDate}${safeTime ? ` · ${safeTime}` : ''} (Asia/Dubai)`, true)}
    ${row('Pickup Location', safePickup)}
    ${row('Delivery Location', safeDelivery)}
    ${safeContactFormatted ? row('Delivery Contact', safeContactFormatted) : ''}
    ${row('Equipment / Truck', safeTruck ? `${safeTruck} (${safeSize})` : safeSize)}
    ${row('Status', 'Pending Review')}
  </tbody></table>`;

  const customerRes = await sendMailWithRetry(
    {
      to: params.customerEmail,
      replyTo: 'gmgtpt2022@gmail.com',
      subject: `Your booking is received – ${params.bookingRef}`,
      text: [
        `Dear ${params.customerName},`,
        '',
        `Thank you for booking with GMG Transport LLC. Your request has been received with status Pending Review.`,
        '',
        `Booking Reference: ${params.bookingRef}`,
        params.jobNumber ? `Job / Order No.: ${params.jobNumber}` : '',
        `Date & Slot (Asia/Dubai): ${params.loadingDate}${params.loadingTime ? ` · ${params.loadingTime}` : ''}`,
        `Pickup: ${params.pickupLocation}`,
        `Delivery: ${params.deliveryLocation}`,
        contactFormatted ? `Delivery Contact: ${contactFormatted}` : '',
        `Equipment: ${params.truckType ? `${params.truckType} (${params.containerSize})` : params.containerSize}`,
        '',
        'Cancellation & Change Policy:',
        'Free reschedule or cancellation up to 24 hours before your scheduled pickup time. Changes within 24 hours are subject to dispatch availability.',
        '',
        'UAE Dispatch Desk: +971 50 272 8715 | gmgtpt2022@gmail.com',
        'A calendar invite (.ics) is attached for your convenience.',
      ]
        .filter(Boolean)
        .join('\n'),
      html: buildBookingEmailShell(
        'Your Booking is Received',
        `Reference: ${params.bookingRef}`,
        `<p style="margin:0 0 8px">Dear ${safeName},</p>
         <p style="margin:0 0 12px">Thank you for choosing <strong>GMG Transport LLC</strong>. We have received your booking request and our UAE dispatch desk will confirm truck availability shortly.</p>
         ${customerTable}
         <div style="margin:14px 0 0;padding:12px 14px;background:#F8FAFC;border-left:4px solid #D6A83E;border-radius:4px;font-size:12.5px;color:#334155">
           <strong style="color:#10243A">Cancellation &amp; Change Policy:</strong> Free reschedule or cancellation up to <strong>24 hours</strong> before your scheduled pickup time. Changes within 24 hours are subject to fleet availability.
         </div>
         <p style="margin:12px 0 0;font-size:12px;color:#64748B">A calendar invite (<strong>.ics</strong>) is attached to add this booking to your calendar.</p>`
      ),
      attachments: ics
        ? [
            {
              filename: ics.filename,
              content: Buffer.from(ics.content, 'utf8'),
              contentType: ics.contentType,
            },
          ]
        : undefined,
      flow: 'BOOKING_CUSTOMER_CONFIRMATION',
    },
    3
  );

  return {
    ownerSent: ownerRes.sent,
    customerSent: customerRes.sent,
    ownerReason: ownerRes.reason,
    customerReason: customerRes.reason,
  };
}

export async function sendBookingStatusDirectEmail(params: {
  customerEmail: string;
  customerName: string;
  bookingRef: string;
  status: string;
  loadingDate: string;
  loadingTime?: string | null;
  pickupLocation: string;
  deliveryLocation: string;
}): Promise<EmailResult> {
  const safeName = escapeHtml(params.customerName);
  const safeRef = escapeHtml(params.bookingRef);
  const statusLabel = params.status.charAt(0).toUpperCase() + params.status.slice(1);
  const safeStatus = escapeHtml(statusLabel);
  const safeDate = escapeHtml(params.loadingDate);
  const safeTime = params.loadingTime ? ` · ${escapeHtml(params.loadingTime)}` : '';
  const safePickup = escapeHtml(params.pickupLocation);
  const safeDelivery = escapeHtml(params.deliveryLocation);

  const lower = params.status.toLowerCase();
  const isConfirmed = lower === 'confirmed' || lower === 'accepted';
  const isCancelled = lower === 'cancelled' || lower === 'rejected';
  const lead = isConfirmed
    ? 'Great news — your booking has been confirmed by our UAE dispatch desk.'
    : isCancelled
    ? 'Your booking has been cancelled/declined. Please contact our dispatch desk if you would like to reschedule.'
    : `Your booking status has been updated to ${statusLabel}.`;

  return sendMailWithRetry(
    {
      to: params.customerEmail,
      replyTo: 'gmgtpt2022@gmail.com',
      subject: `Booking ${statusLabel} – ${params.bookingRef}`,
      text: `Dear ${params.customerName},\n\n${lead}\n\nReference: ${params.bookingRef}\nStatus: ${statusLabel}\nDate (Asia/Dubai): ${params.loadingDate}${params.loadingTime ? ` · ${params.loadingTime}` : ''}\nRoute: ${params.pickupLocation} -> ${params.deliveryLocation}\n\nContact us: +971 50 272 8715 | gmgtpt2022@gmail.com`,
      html: buildBookingEmailShell(
        `Booking ${statusLabel}`,
        `Reference: ${params.bookingRef}`,
        `<p style="margin:0 0 8px">Dear ${safeName},</p>
         <p style="margin:0 0 12px">${escapeHtml(lead)}</p>
         <table style="width:100%;border-collapse:collapse;border:1px solid #CBD5E1"><tbody>
           <tr style="background:${isConfirmed ? '#ECFDF5' : isCancelled ? '#FEF2F2' : '#FEF3C7'}"><td style="padding:8px 11px;font-size:13px;font-weight:600;width:36%">Status</td><td style="padding:8px 11px;font-size:13px;font-weight:700">${safeStatus}</td></tr>
           <tr><td style="padding:8px 11px;font-size:13px;font-weight:600;border-top:1px solid #E2E8F0">Reference</td><td style="padding:8px 11px;font-size:13px;border-top:1px solid #E2E8F0">${safeRef}</td></tr>
           <tr><td style="padding:8px 11px;font-size:13px;font-weight:600;border-top:1px solid #E2E8F0">Date (Asia/Dubai)</td><td style="padding:8px 11px;font-size:13px;border-top:1px solid #E2E8F0">${safeDate}${safeTime}</td></tr>
           <tr><td style="padding:8px 11px;font-size:13px;font-weight:600;border-top:1px solid #E2E8F0">Route</td><td style="padding:8px 11px;font-size:13px;border-top:1px solid #E2E8F0">${safePickup} &rarr; ${safeDelivery}</td></tr>
         </tbody></table>`
      ),
      flow: 'BOOKING_STATUS_CHANGE',
    },
    3
  );
}

export async function sendBookingReminderEmail(params: {
  customerEmail: string;
  customerName: string;
  bookingRef: string;
  loadingDate: string;
  loadingTime?: string | null;
  pickupLocation: string;
  deliveryLocation: string;
}): Promise<EmailResult> {
  const safeName = escapeHtml(params.customerName);
  const safeRef = escapeHtml(params.bookingRef);
  const safeDate = escapeHtml(params.loadingDate);
  const safeTime = params.loadingTime ? ` · ${escapeHtml(params.loadingTime)}` : '';
  const safePickup = escapeHtml(params.pickupLocation);
  const safeDelivery = escapeHtml(params.deliveryLocation);

  return sendMailWithRetry(
    {
      to: params.customerEmail,
      replyTo: 'gmgtpt2022@gmail.com',
      subject: `Reminder: Your booking is tomorrow – ${params.bookingRef}`,
      text: `Dear ${params.customerName},\n\nThis is a friendly reminder that your GMG Transport LLC booking (${params.bookingRef}) is scheduled for tomorrow (${params.loadingDate}${params.loadingTime ? ` · ${params.loadingTime}` : ''} Asia/Dubai).\n\nPickup: ${params.pickupLocation}\nDelivery: ${params.deliveryLocation}\n\nNeed to update or cancel? Call/WhatsApp +971 50 272 8715 or email gmgtpt2022@gmail.com.`,
      html: buildBookingEmailShell(
        'Reminder: Booking Tomorrow',
        `Reference: ${params.bookingRef}`,
        `<p style="margin:0 0 8px">Dear ${safeName},</p>
         <p style="margin:0 0 12px">This is a friendly reminder that your booking <strong>${safeRef}</strong> is scheduled for tomorrow.</p>
         <div style="padding:12px 14px;background:#FEF3C7;border-left:4px solid #D6A83E;border-radius:4px;font-size:13px">
           <strong>Date &amp; Slot (Asia/Dubai):</strong> ${safeDate}${safeTime}<br/>
           <strong>Pickup:</strong> ${safePickup}<br/>
           <strong>Delivery:</strong> ${safeDelivery}
         </div>
         <p style="margin:12px 0 0;font-size:12.5px;color:#475569">Need to adjust pickup details? Contact our dispatch desk anytime on <strong>+971 50 272 8715</strong>.</p>`
      ),
      flow: 'BOOKING_24H_REMINDER',
    },
    3
  );
}

export interface EnquiryEmailDetails {
  enquiryType: string;
  name: string;
  companyName?: string | null;
  email: string;
  phone: string;
  serviceType?: string | null;
  pickupLocation?: string | null;
  deliveryLocation?: string | null;
  containerSize?: string | null;
  containerCount?: number | null;
  preferredDate?: string | null;
  message: string;
}

export async function sendEnquiryNotification(
  params: EnquiryEmailDetails & {
    adminEmail: string;
  }
) {
  const safeType = escapeHtml(params.enquiryType);
  const safeName = escapeHtml(params.name);
  const safeCompany = params.companyName ? escapeHtml(params.companyName) : 'Not provided';
  const safeEmail = escapeHtml(params.email);
  const safePhone = escapeHtml(params.phone);
  const safeService = params.serviceType ? escapeHtml(params.serviceType) : null;
  const safePickup = params.pickupLocation ? escapeHtml(params.pickupLocation) : null;
  const safeDest = params.deliveryLocation ? escapeHtml(params.deliveryLocation) : null;
  const safeSize = params.containerSize ? escapeHtml(params.containerSize) : null;
  const safeCount =
    typeof params.containerCount === 'number' && params.containerCount > 0
      ? String(params.containerCount)
      : null;
  const safeDate = params.preferredDate ? escapeHtml(params.preferredDate) : null;
  const safeMsg = escapeHtml(params.message).replace(/\n/g, '<br/>');

  const textLines = [
    `New ${params.enquiryType} — GMG Transport LLC`,
    `Name: ${params.name}`,
    `Company: ${params.companyName || 'Not provided'}`,
    `Email: ${params.email}`,
    `Phone / WhatsApp: ${params.phone}`,
    ...(params.serviceType ? [`Service: ${params.serviceType}`] : []),
    ...(params.pickupLocation ? [`Pickup Location: ${params.pickupLocation}`] : []),
    ...(params.deliveryLocation ? [`Destination Port / Drop-Off: ${params.deliveryLocation}`] : []),
    ...(params.containerSize ? [`Container Size: ${params.containerSize}`] : []),
    ...(safeCount ? [`Number of Containers: ${safeCount}`] : []),
    ...(params.preferredDate ? [`Preferred Date: ${params.preferredDate}`] : []),
    '',
    'Message:',
    params.message,
  ];

  const htmlRows = [
    ['Name', safeName],
    ['Company Name', safeCompany],
    ['Email', safeEmail],
    ['Phone / WhatsApp', safePhone],
    ...(safeService ? [['Service Type', safeService]] : []),
    ...(safePickup ? [['Pickup Location', safePickup]] : []),
    ...(safeDest ? [['Destination Port', safeDest]] : []),
    ...(safeSize ? [['Container Size', safeSize]] : []),
    ...(safeCount ? [['Number of Containers', safeCount]] : []),
    ...(safeDate ? [['Preferred Date', safeDate]] : []),
  ]
    .map(
      ([label, val]) =>
        `<tr><td style="padding:6px 10px;border-bottom:1px solid #e2e8f0;color:#475569;font-weight:600;width:180px;">${label}</td><td style="padding:6px 10px;border-bottom:1px solid #e2e8f0;color:#10243A;">${val}</td></tr>`
    )
    .join('');

  return sendMail({
    to: params.adminEmail,
    replyTo: params.email,
    subject: `GMG Transport – New ${params.enquiryType} from ${params.name}`,
    text: textLines.join('\n'),
    html: `<div style="font-family:Arial,Helvetica,sans-serif;color:#10243A;max-width:620px;line-height:1.5;">
      <h2 style="margin:0 0 12px;color:#10243A;">New ${safeType} Received</h2>
      <table style="width:100%;border-collapse:collapse;border:1px solid #e2e8f0;margin-bottom:16px;font-size:14px;">${htmlRows}</table>
      <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:6px;padding:12px;font-size:14px;">
        <strong style="display:block;margin-bottom:6px;">Message / Cargo Notes:</strong>
        <div>${safeMsg}</div>
      </div>
    </div>`,
    flow: 'ENQUIRY_COMPANY_COPY',
  });
}

export function buildEnquiryAutoReplyContent(
  params: EnquiryEmailDetails & {
    companyPhone: string;
    companyEmail: string;
    companyAddress: string;
  }
): {
  subject: string;
  text: string;
  html: string;
  headers: Record<string, string>;
} {
  const cleanName = cleanRepeatedSurname(params.name) || params.name;
  const safeName = escapeHtml(cleanName);
  const safeCompany = params.companyName ? escapeHtml(params.companyName) : null;
  const safeEmail = escapeHtml(params.email);
  const safePhone = escapeHtml(params.phone);
  const safePickup = params.pickupLocation ? escapeHtml(params.pickupLocation) : null;
  const safeDest = params.deliveryLocation ? escapeHtml(params.deliveryLocation) : null;
  const safeSize = params.containerSize ? escapeHtml(params.containerSize) : null;
  const safeCount =
    typeof params.containerCount === 'number' && params.containerCount > 0
      ? String(params.containerCount)
      : null;
  const safeDate = params.preferredDate ? escapeHtml(params.preferredDate) : null;
  const safeMsg = escapeHtml(params.message).replace(/\n/g, '<br/>');

  const safeCoPhone = escapeHtml(params.companyPhone);
  const safeCoEmail = escapeHtml(params.companyEmail);
  const safeCoAddress = escapeHtml(params.companyAddress);

  const summaryItems: Array<[string, string]> = [
    ['Name', cleanName],
    ...(params.companyName ? [['Company Name', params.companyName] as [string, string]] : []),
    ['Email', params.email],
    ...(params.phone && params.phone !== 'Not provided'
      ? [['Phone / WhatsApp', params.phone] as [string, string]]
      : []),
    ...(params.pickupLocation ? [['Pickup Location', params.pickupLocation] as [string, string]] : []),
    ...(params.deliveryLocation ? [['Destination Port', params.deliveryLocation] as [string, string]] : []),
    ...(params.containerSize ? [['Container Size', params.containerSize] as [string, string]] : []),
    ...(safeCount ? [['Number of Containers', safeCount] as [string, string]] : []),
    ...(params.preferredDate ? [['Preferred Date', params.preferredDate] as [string, string]] : []),
    ['Message', params.message],
  ];

  const textSummary = summaryItems.map(([k, v]) => `- ${k}: ${v}`).join('\n');

  const textBody = [
    `Dear ${cleanName},`,
    '',
    'Thank you for contacting GMG Transport (Dubai, UAE). We confirm that we have received your enquiry.',
    '',
    'Summary of your submitted details:',
    textSummary,
    '',
    'Response Time:',
    'Our dispatch team will review your request and reply within 24 hours (working days).',
    '',
    'Important Note for Oman Ports:',
    'Please note that for Oman ports (such as Muscat Port, Salalah Port, Sohar Port, and Duqm Port), our service covers delivery of the container to the port yard and return to the UAE only, not in-port or terminal handling.',
    '',
    'Our Contact Details:',
    `Phone: ${params.companyPhone}`,
    `Email: ${params.companyEmail}`,
    `Address: ${params.companyAddress}`,
    '',
    'Best regards,',
    'GMG Transport Team',
    'Dubai, United Arab Emirates',
  ].join('\n');

  const htmlSummaryRows: Array<[string, string]> = [
    ['Name', safeName],
    ...(safeCompany ? [['Company Name', safeCompany] as [string, string]] : []),
    ['Email', safeEmail],
    ...(params.phone && params.phone !== 'Not provided'
      ? [['Phone / WhatsApp', safePhone] as [string, string]]
      : []),
    ...(safePickup ? [['Pickup Location', safePickup] as [string, string]] : []),
    ...(safeDest ? [['Destination Port', safeDest] as [string, string]] : []),
    ...(safeSize ? [['Container Size', safeSize] as [string, string]] : []),
    ...(safeCount ? [['Number of Containers', safeCount] as [string, string]] : []),
    ...(safeDate ? [['Preferred Date', safeDate] as [string, string]] : []),
    ['Message', safeMsg],
  ];

  const htmlSummaryTable = htmlSummaryRows
    .map(
      ([label, val]) =>
        `<tr><td style="padding:7px 10px;border-bottom:1px solid #e2e8f0;color:#475569;font-weight:600;width:180px;vertical-align:top;">${label}</td><td style="padding:7px 10px;border-bottom:1px solid #e2e8f0;color:#10243A;vertical-align:top;">${val}</td></tr>`
    )
    .join('');

  const htmlBody = `<div style="font-family:Arial,Helvetica,sans-serif;color:#10243A;max-width:620px;margin:0 auto;line-height:1.6;">
    <div style="background:#10243A;color:#ffffff;padding:20px 24px;border-radius:8px 8px 0 0;">
      <p style="margin:0;font-size:11px;letter-spacing:1.2px;text-transform:uppercase;color:#F3D48B;font-weight:700;">GMG Transport · Dubai, UAE</p>
      <h2 style="margin:6px 0 0;font-size:20px;font-weight:700;color:#ffffff;">We Have Received Your Enquiry</h2>
    </div>
    <div style="border:1px solid #e2e8f0;border-top:none;padding:24px;border-radius:0 0 8px 8px;background:#ffffff;">
      <p style="margin:0 0 12px;">Dear ${safeName},</p>
      <p style="margin:0 0 16px;">Thank you for contacting <strong>GMG Transport</strong> (operating a fleet of 10 trucks and 15 trailers based in Dubai, UAE). We confirm that your enquiry has been received by our dispatch team.</p>

      <p style="margin:0 0 8px;font-weight:700;font-size:14px;">Summary of Your Enquiry</p>
      <table style="width:100%;border-collapse:collapse;border:1px solid #e2e8f0;margin-bottom:18px;font-size:13px;">${htmlSummaryTable}</table>

      <p style="margin:0 0 14px;font-size:14px;"><strong>Response Time:</strong> Our team will review your request and reply within <strong>24 hours (working days)</strong>.</p>

      <div style="background:#FFFBEB;border:1px solid #FDE68A;border-radius:6px;padding:12px 14px;margin-bottom:18px;font-size:13px;color:#78350F;">
        <strong>Oman Ports Service Note:</strong> For Oman ports (such as Muscat Port, Salalah Port, Sohar Port, and Duqm Port), our service covers delivery of the container to the port yard (grounding) and return to the UAE only, not in-port or terminal handling.
      </div>

      <div style="border-top:1px solid #e2e8f0;padding-top:14px;font-size:13px;color:#334155;">
        <p style="margin:0 0 6px;font-weight:700;color:#10243A;">Contact Details</p>
        <p style="margin:0;"><strong>Phone:</strong> ${safeCoPhone}</p>
        <p style="margin:0;"><strong>Email:</strong> ${safeCoEmail}</p>
        <p style="margin:0;"><strong>Address:</strong> ${safeCoAddress}</p>
      </div>

      <p style="margin:18px 0 0;font-size:13px;color:#475569;">Best regards,<br/><strong>GMG Transport</strong> · Dubai, UAE</p>
    </div>
  </div>`;

  return {
    subject: 'We have received your enquiry – GMG Transport',
    text: textBody,
    html: htmlBody,
    headers: {
      'Auto-Submitted': 'auto-replied',
      'X-Auto-Response-Suppress': 'All',
      Precedence: 'auto_reply',
    },
  };
}

export async function sendEnquiryAutoReply(
  params: EnquiryEmailDetails & {
    companyPhone: string;
    companyEmail: string;
    companyAddress: string;
    inReplyTo?: string | null;
    flow?: string;
  }
): Promise<EmailResult> {
  const content = buildEnquiryAutoReplyContent(params);
  const headers: Record<string, string> = {
    ...content.headers,
    ...(params.inReplyTo
      ? {
          'In-Reply-To': sanitizeHeader(params.inReplyTo),
          References: sanitizeHeader(params.inReplyTo),
        }
      : {}),
  };

  return sendMail({
    to: params.email,
    replyTo: params.companyEmail,
    subject: content.subject,
    text: content.text,
    html: content.html,
    headers,
    flow: params.flow || 'ENQUIRY_CUSTOMER_AUTOREPLY',
  });
}

export function buildInboxEmailAutoReplyContent(params: {
  senderName: string;
  senderEmail: string;
  originalSubject: string;
  originalMessage: string;
  companyPhone?: string;
  companyEmail?: string;
  companyAddress?: string;
}): {
  subject: string;
  text: string;
  html: string;
  headers: Record<string, string>;
} {
  const cleanName = cleanRepeatedSurname(params.senderName) || 'Customer';
  const cleanEmail = sanitizeHeader(params.senderEmail);
  const cleanSubject = sanitizeHeader(params.originalSubject || '(No Subject)') || '(No Subject)';
  const normalizedMsg = String(params.originalMessage || '')
    .replace(/\r\n/g, '\n')
    .trim();
  const messagePreview = (normalizedMsg || cleanSubject).slice(0, 300);

  const companyPhone = sanitizeHeader(params.companyPhone || '+971 50 2728715');
  const companyEmail = sanitizeHeader(params.companyEmail || 'karansinghgmtpt@gmail.com');
  const companyAddress = sanitizeHeader(
    params.companyAddress || 'Dubai, United Arab Emirates'
  );

  const textBody = [
    `Dear ${cleanName},`,
    '',
    'Thank you for contacting GMG Transport (operating a fleet of 10 trucks and 15 trailers based in Dubai, UAE). We confirm that your enquiry has been received by our dispatch team.',
    '',
    'Summary of Your Enquiry',
    '',
    `Name: ${cleanName}`,
    `Email: ${cleanEmail}`,
    `Subject: ${cleanSubject}`,
    `Message: ${messagePreview}`,
    '',
    'Response Time: Our team will review your request and reply within 24 hours (working days).',
    '',
    'Oman Ports Service Note: For Oman ports (such as Muscat Port, Salalah Port, Sohar Port, and Duqm Port), our service covers delivery of the container to the port yard (grounding) and return to the UAE only, not in-port or terminal handling.',
    '',
    'Contact Details',
    `Phone: ${companyPhone}`,
    `Email: ${companyEmail}`,
    `Address: ${companyAddress}`,
    '',
    'Best regards,',
    'GMG Transport · Dubai, UAE',
  ].join('\n');

  const safeName = escapeHtml(cleanName);
  const safeEmail = escapeHtml(cleanEmail);
  const safeSubject = escapeHtml(cleanSubject);
  const safeMsg = escapeHtml(messagePreview).replace(/\n/g, '<br/>');
  const safeCoPhone = escapeHtml(companyPhone);
  const safeCoEmail = escapeHtml(companyEmail);
  const safeCoAddress = escapeHtml(companyAddress);

  const htmlSummaryRows: Array<[string, string]> = [
    ['Name', safeName],
    ['Email', safeEmail],
    ['Subject', safeSubject],
    ['Message', safeMsg],
  ];

  const htmlSummaryTable = htmlSummaryRows
    .map(
      ([label, val]) =>
        `<tr><td style="padding:7px 10px;border-bottom:1px solid #e2e8f0;color:#475569;font-weight:600;width:160px;vertical-align:top;">${label}</td><td style="padding:7px 10px;border-bottom:1px solid #e2e8f0;color:#10243A;vertical-align:top;">${val}</td></tr>`
    )
    .join('');

  const htmlBody = `<div style="font-family:Arial,Helvetica,sans-serif;color:#10243A;max-width:620px;margin:0 auto;line-height:1.6;">
    <div style="background:#10243A;color:#ffffff;padding:20px 24px;border-radius:8px 8px 0 0;">
      <p style="margin:0;font-size:11px;letter-spacing:1.2px;text-transform:uppercase;color:#F3D48B;font-weight:700;">GMG Transport · Dubai, UAE</p>
      <h2 style="margin:6px 0 0;font-size:20px;font-weight:700;color:#ffffff;">We Have Received Your Enquiry</h2>
    </div>
    <div style="border:1px solid #e2e8f0;border-top:none;padding:24px;border-radius:0 0 8px 8px;background:#ffffff;">
      <p style="margin:0 0 12px;">Dear ${safeName},</p>
      <p style="margin:0 0 16px;">Thank you for contacting <strong>GMG Transport</strong> (operating a fleet of 10 trucks and 15 trailers based in Dubai, UAE). We confirm that your enquiry has been received by our dispatch team.</p>

      <p style="margin:0 0 8px;font-weight:700;font-size:14px;">Summary of Your Enquiry</p>
      <table style="width:100%;border-collapse:collapse;border:1px solid #e2e8f0;margin-bottom:18px;font-size:13px;">${htmlSummaryTable}</table>

      <p style="margin:0 0 14px;font-size:14px;"><strong>Response Time:</strong> Our team will review your request and reply within <strong>24 hours (working days)</strong>.</p>

      <div style="background:#FFFBEB;border:1px solid #FDE68A;border-radius:6px;padding:12px 14px;margin-bottom:18px;font-size:13px;color:#78350F;">
        <strong>Oman Ports Service Note:</strong> For Oman ports (such as Muscat Port, Salalah Port, Sohar Port, and Duqm Port), our service covers delivery of the container to the port yard (grounding) and return to the UAE only, not in-port or terminal handling.
      </div>

      <div style="border-top:1px solid #e2e8f0;padding-top:14px;font-size:13px;color:#334155;">
        <p style="margin:0 0 6px;font-weight:700;color:#10243A;">Contact Details</p>
        <p style="margin:0;"><strong>Phone:</strong> ${safeCoPhone}</p>
        <p style="margin:0;"><strong>Email:</strong> ${safeCoEmail}</p>
        <p style="margin:0;"><strong>Address:</strong> ${safeCoAddress}</p>
      </div>

      <p style="margin:18px 0 0;font-size:13px;color:#475569;">Best regards,<br/><strong>GMG Transport</strong> · Dubai, UAE</p>
    </div>
  </div>`;

  return {
    subject: 'We have received your enquiry – GMG Transport',
    text: textBody,
    html: htmlBody,
    headers: {
      'Auto-Submitted': 'auto-replied',
      'X-Auto-Response-Suppress': 'All',
      Precedence: 'auto_reply',
    },
  };
}

export async function sendInboxEmailAutoReply(params: {
  senderName: string;
  senderEmail: string;
  originalSubject: string;
  originalMessage: string;
  companyPhone?: string;
  companyEmail?: string;
  companyAddress?: string;
  inReplyTo?: string | null;
  flow?: string;
}): Promise<EmailResult> {
  const content = buildInboxEmailAutoReplyContent(params);
  const headers: Record<string, string> = {
    ...content.headers,
    ...(params.inReplyTo
      ? {
          'In-Reply-To': sanitizeHeader(params.inReplyTo),
          References: sanitizeHeader(params.inReplyTo),
        }
      : {}),
  };

  return sendMail({
    to: params.senderEmail,
    replyTo: params.companyEmail || 'karansinghgmtpt@gmail.com',
    subject: content.subject,
    text: content.text,
    html: content.html,
    headers,
    flow: params.flow || 'INBOUND_EMAIL_AUTOREPLY',
  });
}

export async function sendDriverAssignmentEmail(params: {
  driverEmail: string;
  driverName: string;
  tripRef: string;
  pickupLocation: string;
  deliveryLocation: string;
  scheduledDate: string;
  ccEmail?: string;
  replyTo?: string;
  subject?: string;
  text?: string;
  html?: string;
  attachments?: MailAttachment[];
}) {
  const safeDriver = escapeHtml(params.driverName);
  const safeTrip = escapeHtml(params.tripRef);
  const safeDate = escapeHtml(params.scheduledDate);
  const safePickup = escapeHtml(params.pickupLocation);
  const safeDelivery = escapeHtml(params.deliveryLocation);

  return sendMail({
    to: params.driverEmail,
    cc: params.ccEmail || undefined,
    replyTo: params.replyTo || 'gmgtpt2022@gmail.com',
    subject: params.subject || `Trip Assigned: ${params.tripRef} (${params.scheduledDate})`,
    text:
      params.text ||
      `Hello ${params.driverName}, trip ${params.tripRef} has been assigned to you for ${params.scheduledDate}. Pickup: ${params.pickupLocation}. Delivery: ${params.deliveryLocation}. Please log in to the GMG Driver Portal to update trip milestones.`,
    html:
      params.html ||
      `<div style="font-family:sans-serif;color:#10243A"><h2>New Trip Assignment (${safeTrip})</h2><p>Hello ${safeDriver},</p><p><strong>Scheduled Date:</strong> ${safeDate}</p><p><strong>Pickup:</strong> ${safePickup}</p><p><strong>Delivery:</strong> ${safeDelivery}</p></div>`,
    attachments: params.attachments,
    flow: 'DRIVER_JOB_ASSIGNMENT',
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
