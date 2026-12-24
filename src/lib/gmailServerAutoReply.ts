import crypto from 'crypto';
import { and, desc, eq, gte, inArray, sql } from 'drizzle-orm';
import {
  autoRepliedInquiries,
  db,
  enquiries,
  ensureInitialSeed,
  getSettingValue,
  gmailAutomationState,
  siteContent,
} from '../db/repository.ts';
import {
  evaluateAutoReplyCandidate,
  extractEmailAddress,
  normalizeConversationSubject,
} from './autoReplyGuard.ts';
import { buildInboxEmailAutoReplyContent, sendMail } from './mailer.ts';
import { getOwnerEmail, PRIMARY_OWNER_EMAIL } from './ownerAccess.ts';
import { decryptSecretValue, encryptSecretValue, readCleanEnvSecret } from './security.ts';

const GMAIL_API_BASE = 'https://gmail.googleapis.com/gmail/v1/users/me';
const GOOGLE_TOKEN_ENDPOINT = 'https://oauth2.googleapis.com/token';
const POLLER_INTERVAL_MS = 45_000;
const HEALTH_CHECK_INTERVAL_MS = 5 * 60_000;
const WATCH_RENEW_THRESHOLD_MS = 24 * 60 * 60 * 1000; // Renew 7-day watch at ~6 days
const MAX_REPLIES_PER_SENDER_PER_DAY = 3;

export interface GmailAutomationStatusSnapshot {
  mailboxEmail: string;
  enabled: boolean;
  hasRefreshToken: boolean;
  tokenStatus: string;
  tokenError: string | null;
  lastHistoryId: string | null;
  watchExpiration: string | null;
  watchTopic: string | null;
  watchError: string | null;
  vacationEnabled: boolean;
  vacationUpdatedAt: string | null;
  lastCheckedAt: string | null;
  lastReplySentAt: string | null;
  pollerRunning: boolean;
  pollerLastHeartbeatAt: string | null;
  oauthClientConfigured: boolean;
  clientSecretConfigured: boolean;
  oauthClientId: string;
  pubsubConfigured: boolean;
}

export type GmailOAuthErrorCode =
  | 'missing_client_id'
  | 'missing_client_secret'
  | 'missing_refresh_token'
  | 'invalid_grant'
  | 'invalid_client'
  | 'redirect_uri_mismatch'
  | 'missing_scope'
  | 'network_error'
  | 'oauth_error';

export const GMAIL_AUTOREPLY_REQUIRED_SCOPES = [
  'https://www.googleapis.com/auth/gmail.send',
  'https://www.googleapis.com/auth/gmail.readonly',
  'https://www.googleapis.com/auth/gmail.modify',
] as const;

type AuditHook = (params: {
  actorEmail: string;
  actorRole: string;
  action: string;
  entityType: string;
  entityId?: string | null;
  details?: string | null;
  ipAddress?: string | null;
}) => Promise<void>;

type EnquiryCreatedHook = (enquiry: typeof enquiries.$inferSelect) => void;

let auditHook: AuditHook | null = null;
let enquiryCreatedHook: EnquiryCreatedHook | null = null;
let pollerTimer: NodeJS.Timeout | null = null;
let healthCheckTimer: NodeJS.Timeout | null = null;
let cycleInFlight: Promise<SweepCycleSummary> | null = null;
let serviceBootstrapped = false;

export interface SweepCycleSummary {
  ran: boolean;
  dryRun?: boolean;
  trigger: string;
  checked: number;
  sent: number;
  skipped: number;
  failed: number;
  note?: string;
  errorCode?: GmailOAuthErrorCode;
  needsReconnect?: boolean;
}

export function configureGmailServerAutoReplyHooks(hooks: {
  onAudit?: AuditHook;
  onEnquiryCreated?: EnquiryCreatedHook;
}) {
  auditHook = hooks.onAudit || null;
  enquiryCreatedHook = hooks.onEnquiryCreated || null;
}

export function isValidGoogleClientIdFormat(clientId: string): boolean {
  const clean = String(clientId || '')
    .replace(/[\r\n\0]+/g, '')
    .trim();
  if (!clean || /[\s:/]/.test(clean)) return false;
  return clean.endsWith('.apps.googleusercontent.com') && clean.length > 32;
}

export function getOAuthClientId(): string {
  return readCleanEnvSecret('VITE_GOOGLE_CLIENT_ID') || readCleanEnvSecret('GOOGLE_OAUTH_CLIENT_ID');
}

export async function resolveEffectiveGoogleClientId(): Promise<{
  clientId: string;
  source: 'env' | 'database' | 'none';
  isValid: boolean;
}> {
  const envId = readCleanEnvSecret('VITE_GOOGLE_CLIENT_ID');
  if (envId && isValidGoogleClientIdFormat(envId)) {
    return {
      clientId: envId,
      source: 'env',
      isValid: true,
    };
  }
  const dbId = (await getSettingValue('google_oauth_client_id', '').catch(() => '')).trim();
  if (dbId && isValidGoogleClientIdFormat(dbId)) {
    return {
      clientId: dbId,
      source: 'database',
      isValid: true,
    };
  }
  const legacyEnvId = readCleanEnvSecret('GOOGLE_OAUTH_CLIENT_ID');
  if (legacyEnvId && isValidGoogleClientIdFormat(legacyEnvId)) {
    return {
      clientId: legacyEnvId,
      source: 'env',
      isValid: true,
    };
  }
  if (envId || legacyEnvId) {
    return {
      clientId: envId || legacyEnvId,
      source: 'env',
      isValid: false,
    };
  }
  if (dbId) {
    return {
      clientId: dbId,
      source: 'database',
      isValid: false,
    };
  }
  return {
    clientId: '',
    source: 'none',
    isValid: false,
  };
}

export function getCandidateOAuthClientSecrets(): string[] {
  const candidates = [
    readCleanEnvSecret('GOOGLE_CLIENT_SECRET'),
    readCleanEnvSecret('GOOGLE_OAUTH_CLIENT_SECRET'),
  ].filter(Boolean);
  return Array.from(new Set(candidates));
}

export function getOAuthClientSecret(): string {
  return getCandidateOAuthClientSecrets()[0] || '';
}

export function getConfiguredGoogleRedirectUri(): string {
  return readCleanEnvSecret('GOOGLE_REDIRECT_URI');
}

export function getEnvRefreshToken(): string {
  return readCleanEnvSecret('GMAIL_REFRESH_TOKEN');
}

export function getPubSubTopic(): string {
  return readCleanEnvSecret('GMAIL_PUBSUB_TOPIC');
}

export function getPubSubWebhookToken(): string {
  return readCleanEnvSecret('GMAIL_PUBSUB_WEBHOOK_TOKEN');
}

export function getTargetMailboxEmail(): string {
  return PRIMARY_OWNER_EMAIL;
}

function sha256Hex(value: string): string {
  return crypto.createHash('sha256').update(value).digest('hex');
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function cleanSingleLine(val: unknown, maxLen = 300): string {
  return String(val ?? '')
    .replace(/[\r\n\0]+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

function sanitizeHeaderValue(val: string): string {
  return val.replace(/[\r\n\0]+/g, ' ').trim();
}

function encodeRfc2047Subject(subject: string): string {
  const clean = sanitizeHeaderValue(subject);
  if (/^[\x20-\x7E]*$/.test(clean)) return clean;
  return `=?UTF-8?B?${Buffer.from(clean, 'utf8').toString('base64')}?=`;
}

function encodeBase64UrlUtf8(input: string): string {
  return Buffer.from(input, 'utf8')
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
}

function decodeBase64UrlUtf8(input?: string | null): string {
  if (!input) return '';
  try {
    const normalized = input.replace(/-/g, '+').replace(/_/g, '/');
    const pad = normalized.length % 4 === 0 ? '' : '='.repeat(4 - (normalized.length % 4));
    return Buffer.from(normalized + pad, 'base64').toString('utf8');
  } catch {
    return '';
  }
}

function stripHtmlBasic(html: string): string {
  return html
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|tr|li|h[1-6])>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

interface GmailMimePart {
  mimeType?: string;
  body?: { data?: string };
  parts?: GmailMimePart[];
}

function extractBodyText(payload?: GmailMimePart): string {
  if (!payload) return '';
  let plain = '';
  let html = '';

  const walk = (part: GmailMimePart) => {
    const mime = (part.mimeType || '').toLowerCase();
    if (part.body?.data) {
      const decoded = decodeBase64UrlUtf8(part.body.data);
      if (mime === 'text/plain' && !plain) plain = decoded;
      else if (mime === 'text/html' && !html) html = decoded;
      else if (!mime.startsWith('multipart/') && !plain && !html) plain = decoded;
    }
    if (Array.isArray(part.parts)) {
      for (const child of part.parts) walk(child);
    }
  };
  walk(payload);

  if (plain.trim()) return plain.trim();
  if (html.trim()) return stripHtmlBasic(html);
  return '';
}

function buildAutoReplyMimeMessage(params: {
  to: string;
  subject: string;
  text: string;
  html: string;
  inReplyTo?: string;
}): string {
  const boundary = `gmg_${crypto.randomBytes(10).toString('hex')}`;
  const cleanTo = sanitizeHeaderValue(params.to);
  const cleanInReplyTo = params.inReplyTo ? sanitizeHeaderValue(params.inReplyTo) : '';

  const lines = [
    `To: ${cleanTo}`,
    `Subject: ${encodeRfc2047Subject(params.subject)}`,
    'MIME-Version: 1.0',
    'Auto-Submitted: auto-replied',
    'X-Auto-Response-Suppress: All',
    'Precedence: auto_reply',
    ...(cleanInReplyTo
      ? [`In-Reply-To: ${cleanInReplyTo}`, `References: ${cleanInReplyTo}`]
      : []),
    `Content-Type: multipart/alternative; boundary="${boundary}"`,
    '',
    `--${boundary}`,
    'Content-Type: text/plain; charset="UTF-8"',
    'Content-Transfer-Encoding: base64',
    '',
    Buffer.from(params.text, 'utf8').toString('base64'),
    '',
    `--${boundary}`,
    'Content-Type: text/html; charset="UTF-8"',
    'Content-Transfer-Encoding: base64',
    '',
    Buffer.from(params.html, 'utf8').toString('base64'),
    '',
    `--${boundary}--`,
  ];

  return encodeBase64UrlUtf8(lines.join('\r\n'));
}

async function emitAudit(params: {
  actorEmail: string;
  actorRole: string;
  action: string;
  entityType: string;
  entityId?: string | null;
  details?: string | null;
  ipAddress?: string | null;
}) {
  if (!auditHook) return;
  try {
    await auditHook(params);
  } catch {
    // Audit logging is non-blocking
  }
}

async function ensureAutomationRow(): Promise<typeof gmailAutomationState.$inferSelect> {
  await ensureInitialSeed();
  const mailboxEmail = getTargetMailboxEmail();
  const existing = await db
    .select()
    .from(gmailAutomationState)
    .where(eq(gmailAutomationState.mailboxEmail, mailboxEmail))
    .limit(1);

  if (existing.length > 0) {
    return existing[0];
  }

  const [created] = await db
    .insert(gmailAutomationState)
    .values({
      mailboxEmail,
      enabled: true,
      tokenStatus: 'needs_connection',
    })
    .onConflictDoNothing()
    .returning();

  if (created) return created;

  const [refetched] = await db
    .select()
    .from(gmailAutomationState)
    .where(eq(gmailAutomationState.mailboxEmail, mailboxEmail))
    .limit(1);
  return refetched;
}

async function bootstrapEnvRefreshTokenIfPresent() {
  const envRefreshToken = getEnvRefreshToken();
  if (!envRefreshToken) return;
  const row = await ensureAutomationRow();
  const existingDecrypted = decryptSecretValue(row.encryptedRefreshToken);
  if (
    existingDecrypted === envRefreshToken &&
    row.tokenStatus !== 'needs_connection' &&
    row.tokenStatus !== 'revoked' &&
    row.tokenStatus !== 'disconnected'
  ) {
    return;
  }

  await db
    .update(gmailAutomationState)
    .set({
      encryptedRefreshToken: encryptSecretValue(envRefreshToken),
      tokenStatus: 'healthy',
      tokenError: null,
      revokedAlertSentAt: null,
      updatedAt: new Date(),
    })
    .where(eq(gmailAutomationState.id, row.id));
}

async function sendRevokedTokenAlertEmail(mailboxEmail: string, reason: string) {
  const row = await ensureAutomationRow();
  if (
    row.revokedAlertSentAt &&
    Date.now() - row.revokedAlertSentAt.getTime() < 12 * 60 * 60 * 1000
  ) {
    return;
  }

  const recipient = getOwnerEmail() || mailboxEmail;
  try {
    await sendMail({
      to: recipient,
      subject: `ACTION REQUIRED: Gmail Auto-Reply Reconnection Needed (${mailboxEmail})`,
      text: [
        `GMG Transport Automated Mail Alert`,
        '',
        `The permanent Gmail auto-reply connection for ${mailboxEmail} needs attention.`,
        `Reason: ${reason}`,
        '',
        'What to do:',
        '1. Open Admin Dashboard -> Enquiries (or 15. Dispatch Gmail).',
        '2. Click "Reconnect Gmail" and approve access.',
        '3. In Google Cloud Console -> OAuth consent screen, ensure Publishing status is set to "In production" (not "Testing", which expires tokens after 7 days).',
      ].join('\n'),
      html: `<div style="font-family:Arial,sans-serif;color:#10243A;max-width:600px;line-height:1.6;">
        <div style="background:#991B1B;color:#fff;padding:16px 20px;border-radius:8px 8px 0 0;">
          <strong>ACTION REQUIRED: Gmail Auto-Reply Disconnected</strong>
        </div>
        <div style="border:1px solid #FECACA;border-top:none;padding:20px;border-radius:0 0 8px 8px;background:#FFF;">
          <p>The 24/7 Gmail auto-reply connection for <strong>${mailboxEmail}</strong> was revoked or expired.</p>
          <p><strong>Details:</strong> ${reason}</p>
          <p>Open <strong>Admin Dashboard &rarr; Enquiries / Dispatch Gmail</strong> and click <strong>Connect Gmail</strong> to restore automatic replies. Also confirm your Google Cloud OAuth consent screen is set to <strong>In production</strong>.</p>
        </div>
      </div>`,
      flow: 'GMAIL_TOKEN_REVOKED_ALERT',
    });

    await db
      .update(gmailAutomationState)
      .set({ revokedAlertSentAt: new Date(), updatedAt: new Date() })
      .where(eq(gmailAutomationState.id, row.id));
  } catch {
    // Alert delivery failure should not crash the worker
  }
}

function classifyGoogleTokenHttpError(params: {
  error?: string;
  errorDescription?: string;
  status?: number;
  redirectUri?: string;
}): { code: GmailOAuthErrorCode; message: string } {
  const rawErr = String(params.error || '').trim();
  const rawDesc = String(params.errorDescription || '').trim();
  const combined = `${rawErr} ${rawDesc}`.toLowerCase();

  if (combined.includes('invalid_grant') || combined.includes('expired or revoked')) {
    return {
      code: 'invalid_grant',
      message: `invalid_grant: Google rejected the authorization code or refresh token (${rawDesc || rawErr || 'expired or revoked'}). Click Reconnect Gmail and ensure OAuth Consent Screen is set to "In production".`,
    };
  }
  if (combined.includes('redirect_uri_mismatch')) {
    return {
      code: 'redirect_uri_mismatch',
      message: `redirect_uri_mismatch: Redirect URI "${params.redirectUri || 'configured callback'}" is not authorized for this OAuth Client ID in Google Cloud Console.`,
    };
  }
  if (
    combined.includes('invalid_client') ||
    combined.includes('unauthorized_client') ||
    combined.includes('client_secret')
  ) {
    return {
      code: 'invalid_client',
      message: `invalid_client: Google rejected VITE_GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET (${rawDesc || rawErr || 'client authentication failed'}). Verify both belong to the same Google Cloud Web OAuth client.`,
    };
  }
  return {
    code: 'oauth_error',
    message: rawDesc || rawErr || `Google OAuth HTTP ${params.status || 400}`,
  };
}

async function refreshServerAccessToken(
  initialRow: typeof gmailAutomationState.$inferSelect,
  forceRefresh = false
): Promise<{ accessToken: string | null; error?: string; errorCode?: GmailOAuthErrorCode }> {
  await bootstrapEnvRefreshTokenIfPresent();
  const row = await ensureAutomationRow();

  if (!forceRefresh && row.encryptedAccessToken && row.accessTokenExpiresAt) {
    if (row.accessTokenExpiresAt.getTime() > Date.now() + 120_000) {
      const cached = decryptSecretValue(row.encryptedAccessToken);
      if (cached) return { accessToken: cached };
    }
  }

  const envToken = getEnvRefreshToken();
  let refreshToken = envToken || decryptSecretValue(row.encryptedRefreshToken);
  if (envToken && decryptSecretValue(row.encryptedRefreshToken) !== envToken) {
    await db
      .update(gmailAutomationState)
      .set({
        encryptedRefreshToken: encryptSecretValue(envToken),
        updatedAt: new Date(),
      })
      .where(eq(gmailAutomationState.id, row.id));
  }

  if (!refreshToken) {
    if (row.encryptedRefreshToken) {
      const errMsg =
        'Stored Gmail refresh token could not be decrypted. Set GMAIL_REFRESH_TOKEN or a fixed SESSION_SECRET in server environment, then click Reconnect Gmail.';
      await db
        .update(gmailAutomationState)
        .set({ tokenStatus: 'error', tokenError: errMsg, updatedAt: new Date() })
        .where(eq(gmailAutomationState.id, row.id));
      return { accessToken: null, error: errMsg, errorCode: 'missing_refresh_token' };
    }
    return {
      accessToken: null,
      error: 'No Gmail offline refresh token is stored yet. Set GMAIL_REFRESH_TOKEN or click Reconnect Gmail.',
      errorCode: 'missing_refresh_token',
    };
  }

  const { clientId, isValid } = await resolveEffectiveGoogleClientId();
  if (!clientId || !isValid) {
    return {
      accessToken: null,
      errorCode: 'missing_client_id',
      error: 'VITE_GOOGLE_CLIENT_ID is missing or invalid on the server (must end with .apps.googleusercontent.com).',
    };
  }

  const candidateSecrets = getCandidateOAuthClientSecrets();
  if (candidateSecrets.length === 0) {
    return {
      accessToken: null,
      errorCode: 'missing_client_secret',
      error:
        'Missing Google OAuth Client Secret on the server. Add GOOGLE_CLIENT_SECRET (or GOOGLE_OAUTH_CLIENT_SECRET) in your environment variables so GMAIL_REFRESH_TOKEN can refresh access tokens automatically.',
    };
  }

  let lastErr = 'Unable to refresh Gmail access token.';
  let lastCode: GmailOAuthErrorCode = 'network_error';

  for (let secretIdx = 0; secretIdx < candidateSecrets.length; secretIdx++) {
    const clientSecret = candidateSecrets[secretIdx];
    const body = new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      refresh_token: refreshToken,
      grant_type: 'refresh_token',
    });

    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        const res = await fetch(GOOGLE_TOKEN_ENDPOINT, {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: body.toString(),
        });
        const json = (await res.json().catch(() => ({}))) as {
          access_token?: string;
          expires_in?: number;
          refresh_token?: string;
          error?: string;
          error_description?: string;
        };

        if (res.ok && json.access_token) {
          const expiresAt = new Date(Date.now() + Math.max(300, json.expires_in || 3500) * 1000);
          await db
            .update(gmailAutomationState)
            .set({
              encryptedAccessToken: encryptSecretValue(json.access_token),
              accessTokenExpiresAt: expiresAt,
              ...(json.refresh_token
                ? { encryptedRefreshToken: encryptSecretValue(json.refresh_token) }
                : {}),
              tokenStatus: 'healthy',
              tokenError: null,
              revokedAlertSentAt: null,
              updatedAt: new Date(),
            })
            .where(eq(gmailAutomationState.id, row.id));
          return { accessToken: json.access_token };
        }

        const classified = classifyGoogleTokenHttpError({
          error: json.error,
          errorDescription: json.error_description,
          status: res.status,
        });
        lastErr = classified.message;
        lastCode = classified.code;

        if (classified.code === 'invalid_client' && secretIdx + 1 < candidateSecrets.length) {
          break;
        }

        if (
          classified.code === 'invalid_grant' ||
          classified.code === 'invalid_client' ||
          res.status === 400 ||
          res.status === 401
        ) {
          const nextStatus = classified.code === 'invalid_grant' ? 'revoked' : 'error';
          await db
            .update(gmailAutomationState)
            .set({
              tokenStatus: nextStatus,
              tokenError: classified.message,
              encryptedAccessToken: null,
              accessTokenExpiresAt: null,
              updatedAt: new Date(),
            })
            .where(eq(gmailAutomationState.id, row.id));
          if (classified.code === 'invalid_grant') {
            await sendRevokedTokenAlertEmail(row.mailboxEmail, classified.message);
          }
          return { accessToken: null, error: classified.message, errorCode: classified.code };
        }
      } catch (err: any) {
        lastErr = err?.message || 'Network error refreshing token.';
        lastCode = 'network_error';
      }

      if (attempt < 2) {
        await sleep(1000 * 2 ** attempt);
      }
    }
  }

  await db
    .update(gmailAutomationState)
    .set({
      tokenStatus: 'error',
      tokenError: lastErr,
      updatedAt: new Date(),
    })
    .where(eq(gmailAutomationState.id, row.id));
  return { accessToken: null, error: lastErr, errorCode: lastCode };
}

async function gmailApiFetchWithBackoff<T>(
  path: string,
  accessToken: string,
  init: RequestInit = {},
  options: {
    refreshTokenFn?: () => Promise<string | null>;
    maxAttempts?: number;
  } = {}
): Promise<{ ok: boolean; status: number; data: T | null; error?: string; attempts: number }> {
  const maxAttempts = options.maxAttempts ?? 4;
  let token = accessToken;
  let refreshedOn401 = false;

  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    try {
      const headers = new Headers(init.headers || {});
      headers.set('Authorization', `Bearer ${token}`);
      if (init.body && !headers.has('Content-Type')) {
        headers.set('Content-Type', 'application/json');
      }

      const res = await fetch(`${GMAIL_API_BASE}${path}`, { ...init, headers });
      if (res.status === 401 && !refreshedOn401 && options.refreshTokenFn) {
        refreshedOn401 = true;
        const nextToken = await options.refreshTokenFn();
        if (nextToken) {
          token = nextToken;
          continue;
        }
      }

      const data = (res.status === 204 ? {} : await res.json().catch(() => ({}))) as T & {
        error?: { message?: string; errors?: Array<{ reason?: string }> };
      };

      if (res.ok) {
        return { ok: true, status: res.status, data, attempts: attempt + 1 };
      }

      const reason = data?.error?.errors?.[0]?.reason || '';
      const isRetryable =
        res.status === 429 ||
        res.status >= 500 ||
        ['rateLimitExceeded', 'userRateLimitExceeded', 'backendError', 'internalError'].includes(
          reason
        );

      const errMsg = data?.error?.message || `Gmail API HTTP ${res.status}`;
      if (!isRetryable || attempt === maxAttempts - 1) {
        return { ok: false, status: res.status, data: null, error: errMsg, attempts: attempt + 1 };
      }

      const retryAfterSec = Number(res.headers.get('retry-after') || '0');
      const backoffMs =
        Number.isFinite(retryAfterSec) && retryAfterSec > 0 && retryAfterSec <= 30
          ? retryAfterSec * 1000
          : 1000 * 2 ** attempt + Math.floor(Math.random() * 400);
      await sleep(backoffMs);
    } catch (err: any) {
      if (attempt === maxAttempts - 1) {
        return {
          ok: false,
          status: 0,
          data: null,
          error: err?.message || 'Gmail network request failed.',
          attempts: attempt + 1,
        };
      }
      await sleep(1000 * 2 ** attempt);
    }
  }

  return { ok: false, status: 0, data: null, error: 'Max retry attempts reached.', attempts: maxAttempts };
}

async function getCompanyContactDetails() {
  const rows = await db
    .select()
    .from(siteContent)
    .where(inArray(siteContent.key, ['contact_phone', 'contact_email', 'office_address']));
  const map = new Map(rows.map((r) => [r.key, r.value]));
  return {
    phone: map.get('contact_phone') || '+971 50 2728715',
    email: map.get('contact_email') || getTargetMailboxEmail(),
    address: map.get('office_address') || 'Dubai, United Arab Emirates',
  };
}

export async function syncGmailVacationResponder(
  accessToken: string,
  enableAutoReply: boolean
): Promise<{ ok: boolean; error?: string }> {
  const company = await getCompanyContactDetails();
  const bodyText = [
    'Dear Customer,',
    '',
    'Thank you for contacting GMG Transport (operating a fleet of 10 trucks and 15 trailers based in Dubai, UAE). We confirm that your enquiry has been received by our dispatch team.',
    '',
    'Response Time: Our team will review your request and reply within 24 hours (working days).',
    '',
    'Oman Ports Service Note: For Oman ports (such as Muscat Port, Salalah Port, Sohar Port, and Duqm Port), our service covers delivery of the container to the port yard (grounding) and return to the UAE only, not in-port or terminal handling.',
    '',
    'Contact Details',
    `Phone: ${company.phone}`,
    `Email: ${company.email}`,
    `Address: ${company.address}`,
    '',
    'Best regards,',
    'GMG Transport · Dubai, UAE',
  ].join('\n');

  const res = await gmailApiFetchWithBackoff('/settings/vacation', accessToken, {
    method: 'PUT',
    body: JSON.stringify({
      enableAutoReply,
      responseSubject: 'We have received your enquiry – GMG Transport',
      responseBodyPlainText: bodyText,
      restrictToContacts: false,
      restrictToDomain: false,
    }),
  });

  const row = await ensureAutomationRow();
  await db
    .update(gmailAutomationState)
    .set({
      vacationEnabled: res.ok ? enableAutoReply : row.vacationEnabled,
      vacationUpdatedAt: new Date(),
      updatedAt: new Date(),
    })
    .where(eq(gmailAutomationState.id, row.id));

  return res.ok ? { ok: true } : { ok: false, error: res.error };
}

export async function ensureGmailWatch(
  accessToken: string,
  forceRenew = false
): Promise<{ ok: boolean; expiration?: string | null; error?: string }> {
  const topicName = getPubSubTopic();
  const row = await ensureAutomationRow();

  if (!topicName) {
    return { ok: false, error: 'GMAIL_PUBSUB_TOPIC not configured (using 45s backend poller).' };
  }

  if (
    !forceRenew &&
    row.watchTopic === topicName &&
    row.watchExpiration &&
    row.watchExpiration.getTime() > Date.now() + WATCH_RENEW_THRESHOLD_MS
  ) {
    return { ok: true, expiration: row.watchExpiration.toISOString() };
  }

  const res = await gmailApiFetchWithBackoff<{ historyId?: string; expiration?: string }>(
    '/watch',
    accessToken,
    {
      method: 'POST',
      body: JSON.stringify({
        topicName,
        labelIds: ['INBOX'],
        labelFilterBehavior: 'INCLUDE',
      }),
    }
  );

  if (res.ok && res.data) {
    const expMs = Number(res.data.expiration || '0');
    const expDate =
      Number.isFinite(expMs) && expMs > 0
        ? new Date(expMs)
        : new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
    await db
      .update(gmailAutomationState)
      .set({
        watchExpiration: expDate,
        watchTopic: topicName,
        watchError: null,
        lastHistoryId: res.data.historyId || row.lastHistoryId,
        updatedAt: new Date(),
      })
      .where(eq(gmailAutomationState.id, row.id));
    return { ok: true, expiration: expDate.toISOString() };
  }

  await db
    .update(gmailAutomationState)
    .set({
      watchTopic: topicName,
      watchError: res.error || 'Failed to register Gmail watch.',
      updatedAt: new Date(),
    })
    .where(eq(gmailAutomationState.id, row.id));
  return { ok: false, error: res.error };
}

export async function connectGmailWithAuthCode(params: {
  code: string;
  redirectUri?: string;
  actorEmail: string;
  ipAddress?: string;
}): Promise<{ ok: boolean; mailboxEmail?: string; error?: string; errorCode?: GmailOAuthErrorCode }> {
  const { clientId, isValid } = await resolveEffectiveGoogleClientId();
  if (!clientId || !isValid) {
    return {
      ok: false,
      errorCode: 'missing_client_id',
      error: 'VITE_GOOGLE_CLIENT_ID is missing or invalid on the server.',
    };
  }
  const candidateSecrets = getCandidateOAuthClientSecrets();
  if (candidateSecrets.length === 0) {
    return {
      ok: false,
      errorCode: 'missing_client_secret',
      error:
        'Missing Google OAuth Client Secret (GOOGLE_CLIENT_SECRET or GOOGLE_OAUTH_CLIENT_SECRET). Set it in server environment variables before exchanging authorization codes.',
    };
  }

  const effectiveRedirectUri =
    (params.redirectUri || '').trim() || getConfiguredGoogleRedirectUri() || 'postmessage';

  let tokenResOk = false;
  let tokenStatus = 400;
  let tokenJson: {
    access_token?: string;
    refresh_token?: string;
    expires_in?: number;
    scope?: string;
    error?: string;
    error_description?: string;
  } = {};

  for (let i = 0; i < candidateSecrets.length; i++) {
    const tokenBody = new URLSearchParams({
      code: params.code.trim(),
      client_id: clientId,
      client_secret: candidateSecrets[i],
      redirect_uri: effectiveRedirectUri,
      grant_type: 'authorization_code',
    });

    const tokenRes = await fetch(GOOGLE_TOKEN_ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: tokenBody.toString(),
    });
    tokenStatus = tokenRes.status;
    tokenJson = (await tokenRes.json().catch(() => ({}))) as typeof tokenJson;
    if (tokenRes.ok && tokenJson.access_token) {
      tokenResOk = true;
      break;
    }
    const classifiedAttempt = classifyGoogleTokenHttpError({
      error: tokenJson.error,
      errorDescription: tokenJson.error_description,
      status: tokenStatus,
      redirectUri: effectiveRedirectUri,
    });
    if (classifiedAttempt.code !== 'invalid_client') {
      break;
    }
  }

  if (!tokenResOk || !tokenJson.access_token) {
    const classified = classifyGoogleTokenHttpError({
      error: tokenJson.error,
      errorDescription: tokenJson.error_description,
      status: tokenStatus,
      redirectUri: effectiveRedirectUri,
    });
    return {
      ok: false,
      errorCode: classified.code,
      error: classified.message,
    };
  }

  const grantedScopeList = String(tokenJson.scope || '').split(/\s+/).filter(Boolean);
  if (grantedScopeList.length > 0) {
    const hasSend = grantedScopeList.some(
      (s) => s.includes('gmail.send') || s.includes('gmail.modify') || s === 'https://mail.google.com/'
    );
    const hasRead = grantedScopeList.some(
      (s) => s.includes('gmail.readonly') || s.includes('gmail.modify') || s === 'https://mail.google.com/'
    );
    if (!hasSend || !hasRead) {
      return {
        ok: false,
        errorCode: 'missing_scope',
        error:
          'missing_scope: Required Gmail permissions (gmail.send + gmail.readonly / gmail.modify) were not granted. Click Reconnect Gmail and approve all Gmail permissions.',
      };
    }
  }

  const profileRes = await gmailApiFetchWithBackoff<{ emailAddress?: string }>(
    '/profile',
    tokenJson.access_token
  );
  const connectedEmail = extractEmailAddress(profileRes.data?.emailAddress || '');
  const targetEmail = getTargetMailboxEmail();
  if (!connectedEmail) {
    return { ok: false, error: 'Unable to read Gmail mailbox profile after sign-in.' };
  }
  if (connectedEmail !== targetEmail) {
    return {
      ok: false,
      error: `Signed in as ${connectedEmail}, but this automation is configured for ${targetEmail}. Please sign in with ${targetEmail}.`,
    };
  }

  const row = await ensureAutomationRow();
  const existingRefresh = decryptSecretValue(row.encryptedRefreshToken);
  const effectiveRefresh = tokenJson.refresh_token || existingRefresh;
  if (!effectiveRefresh) {
    return {
      ok: false,
      error:
        'Google did not return a refresh_token. Revoke existing app access in Google Account -> Security and click Connect Gmail again with consent.',
    };
  }

  const expiresAt = new Date(Date.now() + Math.max(300, tokenJson.expires_in || 3500) * 1000);
  await db
    .update(gmailAutomationState)
    .set({
      enabled: true,
      encryptedRefreshToken: encryptSecretValue(effectiveRefresh),
      encryptedAccessToken: encryptSecretValue(tokenJson.access_token),
      accessTokenExpiresAt: expiresAt,
      tokenStatus: 'healthy',
      tokenError: null,
      revokedAlertSentAt: null,
      updatedAt: new Date(),
    })
    .where(eq(gmailAutomationState.id, row.id));

  await syncGmailVacationResponder(tokenJson.access_token, true);
  await ensureGmailWatch(tokenJson.access_token, true);
  ensurePollerStarted();

  await emitAudit({
    actorEmail: params.actorEmail,
    actorRole: 'admin',
    action: 'GMAIL_OFFLINE_CONNECTED',
    entityType: 'gmail_automation',
    entityId: connectedEmail,
    details: 'Permanent offline Gmail refresh token encrypted and stored; 24/7 poller started.',
    ipAddress: params.ipAddress || null,
  });

  void runServerGmailAutoReplyCycle('connect_offline', tokenJson.access_token);
  return { ok: true, mailboxEmail: connectedEmail };
}

export async function connectGmailWithSessionAccessToken(params: {
  accessToken: string;
  actorEmail: string;
  ipAddress?: string;
}): Promise<{ ok: boolean; mailboxEmail?: string; hasOfflineRefreshToken: boolean; error?: string }> {
  const profileRes = await gmailApiFetchWithBackoff<{ emailAddress?: string }>(
    '/profile',
    params.accessToken
  );
  const connectedEmail = extractEmailAddress(profileRes.data?.emailAddress || '');
  const targetEmail = getTargetMailboxEmail();
  if (!connectedEmail) {
    return {
      ok: false,
      hasOfflineRefreshToken: false,
      error: 'Unable to verify Gmail profile from Google sign-in token.',
    };
  }
  if (connectedEmail !== targetEmail) {
    return {
      ok: false,
      hasOfflineRefreshToken: false,
      error: `Signed in as ${connectedEmail}, expected ${targetEmail}.`,
    };
  }

  const row = await ensureAutomationRow();
  const hasOffline = Boolean(decryptSecretValue(row.encryptedRefreshToken) || getEnvRefreshToken());

  await db
    .update(gmailAutomationState)
    .set({
      enabled: true,
      encryptedAccessToken: encryptSecretValue(params.accessToken),
      accessTokenExpiresAt: new Date(Date.now() + 50 * 60 * 1000),
      tokenStatus: hasOffline ? 'healthy' : 'vacation_only',
      tokenError: hasOffline
        ? null
        : 'Google-side Vacation Backup is active; add VITE_GOOGLE_CLIENT_ID & GOOGLE_OAUTH_CLIENT_SECRET (or GMAIL_REFRESH_TOKEN) for 24/7 personalized server auto-replies.',
      updatedAt: new Date(),
    })
    .where(eq(gmailAutomationState.id, row.id));

  await syncGmailVacationResponder(params.accessToken, true);
  await ensureGmailWatch(params.accessToken, true);

  await emitAudit({
    actorEmail: params.actorEmail,
    actorRole: 'admin',
    action: 'GMAIL_SESSION_CONNECTED',
    entityType: 'gmail_automation',
    entityId: connectedEmail,
    details: hasOffline
      ? 'Synced Gmail vacation responder & watch with permanent offline token.'
      : 'Enabled Google-side Vacation Responder backup and triggered immediate sweep.',
    ipAddress: params.ipAddress || null,
  });

  await runServerGmailAutoReplyCycle('session_connect', params.accessToken);
  return { ok: true, mailboxEmail: connectedEmail, hasOfflineRefreshToken: hasOffline };
}

export async function setGmailAutoReplyEnabled(params: {
  enabled: boolean;
  actorEmail: string;
  overrideAccessToken?: string | null;
  ipAddress?: string;
}): Promise<GmailAutomationStatusSnapshot> {
  const row = await ensureAutomationRow();
  await db
    .update(gmailAutomationState)
    .set({ enabled: params.enabled, updatedAt: new Date() })
    .where(eq(gmailAutomationState.id, row.id));

  let accessToken = params.overrideAccessToken || null;
  if (!accessToken && (params.enabled || (row.tokenStatus !== 'error' && row.tokenStatus !== 'revoked'))) {
    const refreshed = await refreshServerAccessToken(row, false);
    accessToken = refreshed.accessToken;
  }
  if (accessToken) {
    await syncGmailVacationResponder(accessToken, params.enabled);
  }

  if (params.enabled) {
    ensurePollerStarted();
    void runServerGmailAutoReplyCycle('toggle_on', accessToken || undefined);
  } else {
    stopPollerInterval();
  }

  await emitAudit({
    actorEmail: params.actorEmail,
    actorRole: 'admin',
    action: params.enabled ? 'GMAIL_AUTOREPLY_ENABLED' : 'GMAIL_AUTOREPLY_PAUSED',
    entityType: 'gmail_automation',
    entityId: row.mailboxEmail,
    details: `Kill switch set to ${params.enabled ? 'ON' : 'OFF'}`,
    ipAddress: params.ipAddress || null,
  });

  return getGmailAutomationStatus();
}

export async function runServerGmailAutoReplyCycle(
  trigger: string,
  overrideAccessToken?: string
): Promise<SweepCycleSummary> {
  if (cycleInFlight) {
    return cycleInFlight;
  }

  cycleInFlight = (async (): Promise<SweepCycleSummary> => {
    try {
      await bootstrapEnvRefreshTokenIfPresent();
      const row = await ensureAutomationRow();
      const isManualSweep = trigger === 'admin_manual_sweep';

      if (!row.enabled && !isManualSweep) {
        return {
          ran: false,
          trigger,
          checked: 0,
          sent: 0,
          skipped: 0,
          failed: 0,
          note: 'Auto-reply kill switch is OFF.',
        };
      }

      let accessToken: string | null = null;
      // Always prefer server-side refresh_token grant first; only use overrideAccessToken
      // if no refresh token exists or if a connect flow explicitly passed one.
      const tokenResult = await refreshServerAccessToken(row, false);
      if (tokenResult.accessToken) {
        accessToken = tokenResult.accessToken;
      } else if (overrideAccessToken && tokenResult.errorCode === 'missing_refresh_token') {
        accessToken = overrideAccessToken;
      } else {
        await db
          .update(gmailAutomationState)
          .set({
            lastCheckedAt: new Date(),
            pollerLastHeartbeatAt: new Date(),
            updatedAt: new Date(),
          })
          .where(eq(gmailAutomationState.id, row.id));
        return {
          ran: false,
          trigger,
          checked: 0,
          sent: 0,
          skipped: 0,
          failed: 1,
          errorCode: tokenResult.errorCode || 'oauth_error',
          needsReconnect:
            tokenResult.errorCode === 'invalid_grant' ||
            tokenResult.errorCode === 'missing_refresh_token',
          note: tokenResult.error || 'No Gmail access token available.',
        };
      }

      const refreshFn = async (): Promise<string | null> => {
        const latest = await ensureAutomationRow();
        const r = await refreshServerAccessToken(latest, true);
        return r.accessToken;
      };

      const listRes = await gmailApiFetchWithBackoff<{
        messages?: Array<{ id: string; threadId?: string }>;
      }>(
        `/messages?labelIds=INBOX&q=${encodeURIComponent('is:unread newer_than:7d')}&maxResults=25`,
        accessToken,
        {},
        { refreshTokenFn: refreshFn }
      );

      if (!listRes.ok) {
        const rawApiErr = listRes.error || 'Failed to list Gmail inbox.';
        const lowerApiErr = rawApiErr.toLowerCase();
        const scopeErr =
          listRes.status === 403 ||
          lowerApiErr.includes('insufficient') ||
          lowerApiErr.includes('scope');
        const resolvedCode: GmailOAuthErrorCode = scopeErr ? 'missing_scope' : 'oauth_error';
        const friendlyErr = scopeErr
          ? 'missing_scope: Authorized Gmail token does not have permission to read inbox messages (gmail.readonly / gmail.modify). Click Reconnect Gmail and approve all Gmail permissions.'
          : rawApiErr;

        await db
          .update(gmailAutomationState)
          .set({
            lastCheckedAt: new Date(),
            pollerLastHeartbeatAt: new Date(),
            watchError: friendlyErr,
            updatedAt: new Date(),
          })
          .where(eq(gmailAutomationState.id, row.id));
        return {
          ran: false,
          trigger,
          checked: 0,
          sent: 0,
          skipped: 0,
          failed: 1,
          errorCode: resolvedCode,
          needsReconnect: scopeErr,
          note: friendlyErr,
        };
      }

      const candidates = listRes.data?.messages || [];

      if (!row.enabled && isManualSweep) {
        await db
          .update(gmailAutomationState)
          .set({
            lastCheckedAt: new Date(),
            pollerLastHeartbeatAt: new Date(),
            watchError: null,
            updatedAt: new Date(),
          })
          .where(eq(gmailAutomationState.id, row.id));
        return {
          ran: true,
          dryRun: true,
          trigger,
          checked: candidates.length,
          sent: 0,
          skipped: 0,
          failed: 0,
          note: `Token refreshed automatically via GMAIL_REFRESH_TOKEN and inbox checked (${candidates.length} unread message${candidates.length === 1 ? '' : 's'} found). Auto-Reply switch is currently PAUSED (OFF) — click "Switch: OFF" above to turn Auto-Reply ON.`,
        };
      }

      if (candidates.length === 0) {
        await db
          .update(gmailAutomationState)
          .set({
            lastCheckedAt: new Date(),
            pollerLastHeartbeatAt: new Date(),
            watchError: null,
            updatedAt: new Date(),
          })
          .where(eq(gmailAutomationState.id, row.id));
        return { ran: true, trigger, checked: 0, sent: 0, skipped: 0, failed: 0 };
      }

      const candidateMsgKeys = candidates.flatMap((c) => [
        `gmail-msg:${c.id}`,
        `gmail-skip:${c.id}`,
      ]);
      const alreadyHandledRows = await db
        .select({ dedupeKey: autoRepliedInquiries.dedupeKey })
        .from(autoRepliedInquiries)
        .where(inArray(autoRepliedInquiries.dedupeKey, candidateMsgKeys));
      const alreadyHandledSet = new Set(alreadyHandledRows.map((r) => r.dedupeKey));

      const company = await getCompanyContactDetails();
      const adminEmail = getOwnerEmail();
      const mailboxEmail = row.mailboxEmail;
      const channel = trigger === 'pubsub_push' ? 'gmail_pubsub' : 'gmail_server_poller';

      let checked = 0;
      let sent = 0;
      let skipped = 0;
      let failed = 0;

      for (const candidate of candidates) {
        const msgId = candidate.id;
        if (
          alreadyHandledSet.has(`gmail-msg:${msgId}`) ||
          alreadyHandledSet.has(`gmail-skip:${msgId}`)
        ) {
          continue;
        }
        checked += 1;

        const msgRes = await gmailApiFetchWithBackoff<{
          id: string;
          threadId?: string;
          labelIds?: string[];
          snippet?: string;
          historyId?: string;
          payload?: {
            headers?: Array<{ name?: string; value?: string }>;
            mimeType?: string;
            body?: { data?: string };
            parts?: GmailMimePart[];
          };
        }>(
          `/messages/${encodeURIComponent(msgId)}?format=full`,
          accessToken,
          {},
          { refreshTokenFn: refreshFn }
        );

        if (!msgRes.ok || !msgRes.data) {
          failed += 1;
          await db
            .insert(autoRepliedInquiries)
            .values({
              dedupeKey: `gmail-fetch-err:${msgId}:${Date.now()}`,
              channel,
              senderEmail: 'unknown',
              externalMessageId: msgId,
              threadId: candidate.threadId || null,
              subject: '(Fetch Error)',
              status: 'failed',
              skipReason: 'gmail_fetch_failed',
              attemptCount: msgRes.attempts,
              lastError: msgRes.error || 'Unable to fetch message details.',
            })
            .onConflictDoNothing();
          continue;
        }

        const msg = msgRes.data;
        const labelIds = msg.labelIds || [];
        const threadId = msg.threadId || candidate.threadId || '';
        const headers = msg.payload?.headers || [];
        const getHeader = (name: string) =>
          headers.find((h) => h.name?.toLowerCase() === name.toLowerCase())?.value || '';

        const rawFrom = getHeader('From');
        const rawReplyTo = getHeader('Reply-To');
        const rawSubject = cleanSingleLine(getHeader('Subject'), 300) || '(No Subject)';
        const messageIdHeader = cleanSingleLine(getHeader('Message-ID'), 240);

        if (
          labelIds.includes('SENT') ||
          labelIds.includes('DRAFT') ||
          labelIds.includes('SPAM') ||
          labelIds.includes('TRASH')
        ) {
          skipped += 1;
          await db
            .insert(autoRepliedInquiries)
            .values({
              dedupeKey: `gmail-skip:${msgId}`,
              channel,
              senderEmail: extractEmailAddress(rawFrom) || 'unknown',
              externalMessageId: msgId,
              threadId: threadId || null,
              subject: rawSubject,
              status: 'skipped',
              skipReason: 'non_inbox_label',
            })
            .onConflictDoNothing();
          continue;
        }

        const evalResult = evaluateAutoReplyCandidate({
          from: rawFrom,
          replyTo: rawReplyTo,
          subject: rawSubject,
          headers: {
            autoSubmitted: getHeader('Auto-Submitted'),
            precedence: getHeader('Precedence'),
            xAutoreply: getHeader('X-Autoreply'),
            xAutorespond: getHeader('X-Autorespond'),
            xAutoResponseSuppress: getHeader('X-Auto-Response-Suppress'),
            listId: getHeader('List-Id'),
            listUnsubscribe: getHeader('List-Unsubscribe'),
            returnPath: getHeader('Return-Path'),
          },
          receivingMailboxEmails: [
            mailboxEmail,
            company.email,
            adminEmail,
            PRIMARY_OWNER_EMAIL,
            process.env.SMTP_USER,
            process.env.SMTP_FROM,
            process.env.RESEND_FROM,
          ],
          mode: 'inbound_email',
        });

        if (!evalResult.shouldReply) {
          skipped += 1;
          await db
            .insert(autoRepliedInquiries)
            .values({
              dedupeKey: `gmail-skip:${msgId}`,
              channel,
              senderEmail: evalResult.recipientEmail || cleanSingleLine(rawFrom, 160) || 'unknown',
              senderName: evalResult.recipientName,
              externalMessageId: msgId,
              threadId: threadId || null,
              subject: rawSubject,
              status: 'skipped',
              skipReason: evalResult.skipReason || 'skipped',
              lastError: evalResult.skipDetail || null,
            })
            .onConflictDoNothing();
          continue;
        }

        const dedupeKeys = [`gmail-msg:${msgId}`];
        if (threadId) {
          dedupeKeys.push(
            `gmail-thread:${sha256Hex(`${threadId}|${evalResult.recipientEmail}`).slice(0, 40)}`
          );
        } else {
          dedupeKeys.push(
            `gmail-conv:${sha256Hex(`${evalResult.recipientEmail}|${normalizeConversationSubject(rawSubject)}`).slice(0, 40)}`
          );
        }

        const existingThreadOrConv = await db
          .select({ id: autoRepliedInquiries.id })
          .from(autoRepliedInquiries)
          .where(
            and(
              inArray(autoRepliedInquiries.dedupeKey, dedupeKeys),
              inArray(autoRepliedInquiries.status, ['reserved', 'sent'])
            )
          )
          .limit(1);

        if (existingThreadOrConv.length > 0) {
          skipped += 1;
          await db
            .insert(autoRepliedInquiries)
            .values({
              dedupeKey: `gmail-skip:${msgId}`,
              channel,
              senderEmail: evalResult.recipientEmail,
              senderName: evalResult.recipientName,
              externalMessageId: msgId,
              threadId: threadId || null,
              subject: rawSubject,
              status: 'skipped',
              skipReason: 'already_replied',
            })
            .onConflictDoNothing();
          continue;
        }

        // Verify Gmail thread itself has no prior sent/auto-replied message from us
        let threadAlreadyReplied = false;
        if (threadId) {
          const threadRes = await gmailApiFetchWithBackoff<{
            messages?: Array<{
              id: string;
              labelIds?: string[];
              payload?: { headers?: Array<{ name?: string; value?: string }> };
            }>;
          }>(
            `/threads/${encodeURIComponent(threadId)}?format=metadata&metadataHeaders=From&metadataHeaders=Subject&metadataHeaders=Auto-Submitted`,
            accessToken,
            {},
            { refreshTokenFn: refreshFn }
          );
          if (threadRes.ok && threadRes.data?.messages) {
            threadAlreadyReplied = threadRes.data.messages.some((tm) => {
              if (tm.id === msgId) return false;
              const tmHeaders = tm.payload?.headers || [];
              const tmFrom = extractEmailAddress(
                tmHeaders.find((h) => h.name?.toLowerCase() === 'from')?.value
              );
              const tmAuto =
                tmHeaders.find((h) => h.name?.toLowerCase() === 'auto-submitted')?.value || '';
              const tmSub =
                tmHeaders.find((h) => h.name?.toLowerCase() === 'subject')?.value || '';
              return (
                (tm.labelIds || []).includes('SENT') ||
                tmFrom === mailboxEmail ||
                (Boolean(tmAuto) && tmAuto.toLowerCase() !== 'no') ||
                tmSub.toLowerCase().includes('we have received your enquiry')
              );
            });
          }
        }

        if (threadAlreadyReplied) {
          skipped += 1;
          await db
            .insert(autoRepliedInquiries)
            .values({
              dedupeKey: `gmail-skip:${msgId}`,
              channel,
              senderEmail: evalResult.recipientEmail,
              senderName: evalResult.recipientName,
              externalMessageId: msgId,
              threadId: threadId || null,
              subject: rawSubject,
              status: 'skipped',
              skipReason: 'already_replied_in_thread',
            })
            .onConflictDoNothing();
          continue;
        }

        // Enforce daily cap per sender (max 3 replies per 24h)
        const since24h = new Date(Date.now() - 24 * 60 * 60 * 1000);
        const dailyCountRes = await db
          .select({ count: sql<number>`count(*)::int` })
          .from(autoRepliedInquiries)
          .where(
            and(
              eq(autoRepliedInquiries.senderEmail, evalResult.recipientEmail),
              eq(autoRepliedInquiries.status, 'sent'),
              gte(autoRepliedInquiries.createdAt, since24h)
            )
          );
        const sentToday = Number(dailyCountRes[0]?.count || 0);
        if (sentToday >= MAX_REPLIES_PER_SENDER_PER_DAY) {
          skipped += 1;
          await db
            .insert(autoRepliedInquiries)
            .values({
              dedupeKey: `gmail-skip:${msgId}`,
              channel,
              senderEmail: evalResult.recipientEmail,
              senderName: evalResult.recipientName,
              externalMessageId: msgId,
              threadId: threadId || null,
              subject: rawSubject,
              status: 'skipped',
              skipReason: `daily_sender_limit_${MAX_REPLIES_PER_SENDER_PER_DAY}_reached`,
            })
            .onConflictDoNothing();
          continue;
        }

        // Reserve dedupe locks atomically
        const insertedLocks: string[] = [];
        let conflictHit = false;
        for (const key of dedupeKeys) {
          const locked = await db
            .insert(autoRepliedInquiries)
            .values({
              dedupeKey: key,
              channel,
              senderEmail: evalResult.recipientEmail,
              senderName: evalResult.recipientName,
              externalMessageId: msgId,
              threadId: threadId || null,
              subject: rawSubject,
              status: 'reserved',
            })
            .onConflictDoNothing()
            .returning({ dedupeKey: autoRepliedInquiries.dedupeKey });
          if (locked.length === 0) {
            conflictHit = true;
            break;
          }
          insertedLocks.push(locked[0].dedupeKey);
        }

        if (conflictHit) {
          if (insertedLocks.length > 0) {
            await db
              .delete(autoRepliedInquiries)
              .where(inArray(autoRepliedInquiries.dedupeKey, insertedLocks));
          }
          skipped += 1;
          continue;
        }

        const bodyText = extractBodyText(msg.payload) || msg.snippet || rawSubject;
        const preview = bodyText.replace(/\s+/g, ' ').trim().slice(0, 300) || rawSubject;
        const replyContent = buildInboxEmailAutoReplyContent({
          senderName: evalResult.recipientName,
          senderEmail: evalResult.recipientEmail,
          originalSubject: rawSubject,
          originalMessage: preview,
          companyPhone: company.phone,
          companyEmail: company.email,
          companyAddress: company.address,
        });

        const rawMime = buildAutoReplyMimeMessage({
          to: evalResult.recipientEmail,
          subject: replyContent.subject,
          text: replyContent.text,
          html: replyContent.html,
          inReplyTo: messageIdHeader || undefined,
        });

        const sendRes = await gmailApiFetchWithBackoff<{ id?: string; threadId?: string }>(
          '/messages/send',
          accessToken,
          {
            method: 'POST',
            body: JSON.stringify({
              raw: rawMime,
              ...(threadId ? { threadId } : {}),
            }),
          },
          { refreshTokenFn: refreshFn, maxAttempts: 4 }
        );

        if (sendRes.ok) {
          sent += 1;
          await db
            .update(autoRepliedInquiries)
            .set({
              status: 'sent',
              attemptCount: sendRes.attempts,
              lastError: null,
            })
            .where(inArray(autoRepliedInquiries.dedupeKey, dedupeKeys));

          const [createdEnquiry] = await db
            .insert(enquiries)
            .values({
              enquiryType: 'Email Enquiry',
              name: evalResult.recipientName || 'Customer',
              email: evalResult.recipientEmail,
              phone: 'Via Email',
              message: `[Subject: ${rawSubject}]\n\n${preview}`.slice(0, 2000),
              status: 'New',
            })
            .returning();
          if (createdEnquiry && enquiryCreatedHook) {
            enquiryCreatedHook(createdEnquiry);
          }

          await db
            .update(gmailAutomationState)
            .set({
              lastReplySentAt: new Date(),
              ...(msg.historyId ? { lastHistoryId: msg.historyId } : {}),
              updatedAt: new Date(),
            })
            .where(eq(gmailAutomationState.id, row.id));

          await emitAudit({
            actorEmail: evalResult.recipientEmail,
            actorRole: 'automation',
            action: 'GMAIL_SERVER_AUTOREPLY_SENT',
            entityType: 'enquiry',
            entityId: createdEnquiry ? String(createdEnquiry.id) : msgId,
            details: `Trigger=${trigger} | To=${evalResult.recipientEmail} | Thread=${threadId || 'none'} | Subject=${rawSubject.slice(0, 100)}`,
          });
        } else {
          failed += 1;
          await db
            .update(autoRepliedInquiries)
            .set({
              status: 'failed',
              skipReason: 'gmail_send_failed',
              attemptCount: sendRes.attempts,
              lastError: sendRes.error || 'Failed to send Gmail reply.',
            })
            .where(inArray(autoRepliedInquiries.dedupeKey, dedupeKeys));

          await emitAudit({
            actorEmail: evalResult.recipientEmail,
            actorRole: 'automation',
            action: 'GMAIL_SERVER_AUTOREPLY_FAILED',
            entityType: 'gmail_automation',
            entityId: msgId,
            details: `Error=${sendRes.error || 'unknown'} | Attempts=${sendRes.attempts}`,
          });
        }
      }

      await db
        .update(gmailAutomationState)
        .set({
          lastCheckedAt: new Date(),
          pollerLastHeartbeatAt: new Date(),
          updatedAt: new Date(),
        })
        .where(eq(gmailAutomationState.id, row.id));

      return { ran: true, trigger, checked, sent, skipped, failed };
    } finally {
      cycleInFlight = null;
    }
  })();

  return cycleInFlight;
}

function stopPollerInterval() {
  if (pollerTimer) {
    clearInterval(pollerTimer);
    pollerTimer = null;
  }
  void db
    .update(gmailAutomationState)
    .set({ pollerRunning: false, updatedAt: new Date() })
    .where(eq(gmailAutomationState.mailboxEmail, getTargetMailboxEmail()))
    .catch(() => null);
}

function ensurePollerStarted() {
  if (pollerTimer) return;
  pollerTimer = setInterval(() => {
    void runServerGmailAutoReplyCycle('poller_45s').catch((err) => {
      console.warn('[GmailAutoReply] 45s poller cycle error:', err?.message || err);
    });
  }, POLLER_INTERVAL_MS);
  pollerTimer.unref?.();

  void db
    .update(gmailAutomationState)
    .set({
      pollerRunning: true,
      pollerLastHeartbeatAt: new Date(),
      updatedAt: new Date(),
    })
    .where(eq(gmailAutomationState.mailboxEmail, getTargetMailboxEmail()))
    .catch(() => null);
}

async function runHealthCheck() {
  try {
    await bootstrapEnvRefreshTokenIfPresent();
    const row = await ensureAutomationRow();
    const hasRefresh = Boolean(decryptSecretValue(row.encryptedRefreshToken) || getEnvRefreshToken());

    if (row.enabled && hasRefresh && row.tokenStatus !== 'revoked') {
      if (!pollerTimer) {
        console.log('[GmailAutoReply] Health check restarting background poller...');
        ensurePollerStarted();
      }
      const tokenRes = await refreshServerAccessToken(row, false);
      if (tokenRes.accessToken) {
        await ensureGmailWatch(tokenRes.accessToken, false);
        if (!row.vacationEnabled) {
          await syncGmailVacationResponder(tokenRes.accessToken, true);
        }
      }
      await db
        .update(gmailAutomationState)
        .set({
          pollerRunning: Boolean(pollerTimer),
          pollerLastHeartbeatAt: new Date(),
          updatedAt: new Date(),
        })
        .where(eq(gmailAutomationState.id, row.id));
    } else if (!row.enabled && pollerTimer) {
      stopPollerInterval();
    }
  } catch (err: any) {
    console.warn('[GmailAutoReply] Health check warning:', err?.message || err);
  }
}

export async function startPermanentGmailAutoReplyService() {
  if (serviceBootstrapped) return;
  serviceBootstrapped = true;

  try {
    await bootstrapEnvRefreshTokenIfPresent();
    let row = await ensureAutomationRow();
    const hasRefresh = Boolean(decryptSecretValue(row.encryptedRefreshToken) || getEnvRefreshToken());

    if (row.enabled && hasRefresh && row.tokenStatus !== 'revoked') {
      ensurePollerStarted();
      const tokenRes = await refreshServerAccessToken(row, false);
      if (tokenRes.accessToken) {
        await ensureGmailWatch(tokenRes.accessToken, false);
        await syncGmailVacationResponder(tokenRes.accessToken, true);
        void runServerGmailAutoReplyCycle('server_startup', tokenRes.accessToken);
      }
      console.log(
        `[GmailAutoReply] 24/7 permanent service active for ${row.mailboxEmail} (45s poller + 6-day watch renewal).`
      );
    } else {
      const reason = !row.enabled
        ? row.tokenStatus === 'error' || row.tokenStatus === 'revoked'
          ? 'paused; awaiting OAuth credential fix / Reconnect Gmail'
          : 'paused by admin'
        : !hasRefresh
          ? 'no offline refresh token stored'
          : `token status: ${row.tokenStatus}`;
      console.log(
        `[GmailAutoReply] Standby for ${row.mailboxEmail} (${reason}).`
      );
    }
  } catch (err: any) {
    console.warn('[GmailAutoReply] Startup init deferred:', err?.message || err);
  }

  if (!healthCheckTimer) {
    healthCheckTimer = setInterval(() => {
      void runHealthCheck();
    }, HEALTH_CHECK_INTERVAL_MS);
    healthCheckTimer.unref?.();
  }
}

export async function handleGmailPubSubPush(body: any): Promise<SweepCycleSummary> {
  const encoded = body?.message?.data;
  if (typeof encoded === 'string' && encoded.trim()) {
    try {
      const decodedJson = JSON.parse(Buffer.from(encoded, 'base64').toString('utf8')) as {
        emailAddress?: string;
        historyId?: string | number;
      };
      const pushedEmail = extractEmailAddress(decodedJson.emailAddress || '');
      const targetEmail = getTargetMailboxEmail();
      if (pushedEmail && pushedEmail !== targetEmail) {
        return {
          ran: false,
          trigger: 'pubsub_push',
          checked: 0,
          sent: 0,
          skipped: 0,
          failed: 0,
          note: `Ignored Pub/Sub notification for ${pushedEmail}`,
        };
      }
      if (decodedJson.historyId) {
        await db
          .update(gmailAutomationState)
          .set({ lastHistoryId: String(decodedJson.historyId), updatedAt: new Date() })
          .where(eq(gmailAutomationState.mailboxEmail, targetEmail));
      }
    } catch {
      // Trigger cycle anyway if payload is non-JSON ping
    }
  }
  return runServerGmailAutoReplyCycle('pubsub_push');
}

export async function disconnectGmailServerIntegration(params: {
  actorEmail: string;
  ipAddress?: string;
}): Promise<GmailAutomationStatusSnapshot> {
  const row = await ensureAutomationRow();
  const existingRefresh = decryptSecretValue(row.encryptedRefreshToken);
  const existingAccess = decryptSecretValue(row.encryptedAccessToken);
  const tokenToRevoke = existingRefresh || existingAccess;
  if (tokenToRevoke) {
    try {
      await fetch(`https://oauth2.googleapis.com/revoke?token=${encodeURIComponent(tokenToRevoke)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      });
    } catch {
      // Non-blocking revocation
    }
  }
  stopPollerInterval();
  await db
    .update(gmailAutomationState)
    .set({
      enabled: false,
      encryptedRefreshToken: null,
      encryptedAccessToken: null,
      accessTokenExpiresAt: null,
      tokenStatus: 'disconnected',
      tokenError: null,
      vacationEnabled: false,
      watchExpiration: null,
      pollerRunning: false,
      updatedAt: new Date(),
    })
    .where(eq(gmailAutomationState.id, row.id));

  await emitAudit({
    actorEmail: params.actorEmail,
    actorRole: 'admin',
    action: 'GOOGLE_INTEGRATION_DISCONNECTED',
    entityType: 'gmail_automation',
    entityId: row.mailboxEmail,
    details: 'Disconnected Google Workspace / Gmail server tokens.',
    ipAddress: params.ipAddress || null,
  });

  return getGmailAutomationStatus();
}

export async function getGmailAutomationStatus(): Promise<GmailAutomationStatusSnapshot> {
  const row = await ensureAutomationRow();
  const hasRefreshToken = Boolean(
    decryptSecretValue(row.encryptedRefreshToken) || getEnvRefreshToken()
  );
  const resolved = await resolveEffectiveGoogleClientId();
  const clientSecret = getOAuthClientSecret();

  return {
    mailboxEmail: row.mailboxEmail,
    enabled: row.enabled,
    hasRefreshToken,
    tokenStatus: row.tokenStatus,
    tokenError: row.tokenError || null,
    lastHistoryId: row.lastHistoryId || null,
    watchExpiration: row.watchExpiration ? row.watchExpiration.toISOString() : null,
    watchTopic: row.watchTopic || getPubSubTopic() || null,
    watchError: row.watchError || null,
    vacationEnabled: row.vacationEnabled,
    vacationUpdatedAt: row.vacationUpdatedAt ? row.vacationUpdatedAt.toISOString() : null,
    lastCheckedAt: row.lastCheckedAt ? row.lastCheckedAt.toISOString() : null,
    lastReplySentAt: row.lastReplySentAt ? row.lastReplySentAt.toISOString() : null,
    pollerRunning: Boolean(pollerTimer) || row.pollerRunning,
    pollerLastHeartbeatAt: row.pollerLastHeartbeatAt
      ? row.pollerLastHeartbeatAt.toISOString()
      : null,
    oauthClientConfigured: Boolean(resolved.isValid && clientSecret),
    clientSecretConfigured: Boolean(clientSecret),
    oauthClientId: resolved.clientId,
    pubsubConfigured: Boolean(getPubSubTopic()),
  };
}

export async function getRecentAutoReplyLogs(limit = 50) {
  return db
    .select()
    .from(autoRepliedInquiries)
    .orderBy(desc(autoRepliedInquiries.createdAt))
    .limit(limit);
}
