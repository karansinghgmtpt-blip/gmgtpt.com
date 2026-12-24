import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import dotenv from 'dotenv';
import express from 'express';
import multer from 'multer';
import { and, desc, eq, gt, inArray, isNull, ne, or, sql } from 'drizzle-orm';

dotenv.config();

import {
  generateAuthenticationOptions,
  generateRegistrationOptions,
  verifyAuthenticationResponse,
  verifyRegistrationResponse,
} from '@simplewebauthn/server';
import * as OTPAuth from 'otpauth';
import QRCode from 'qrcode';
import {
  attachDocumentsToBookings,
  attachDocumentsToTrips,
  auditLogs,
  autoRepliedInquiries,
  bookingAlerts,
  bookingDocuments,
  bookings,
  checkPersistentAccountLockout,
  clearPersistentAccountLockout,
  consumeValidOtpAtomic,
  createAdminOtp,
  customerDocuments,
  db,
  deviceTokens,
  drivers,
  driversProfile,
  enquiries,
  ensureInitialSeed,
  expenses,
  fleet,
  getAdminOverviewStats,
  getDefaultPublicSiteData,
  getLatestActiveOtp,
  getPublicSiteData,
  getSettingValue,
  getUserByEmail,
  getUserById,
  getUserByPhone,
  hasAnyClaimedAdmin,
  incrementOtpAttempt,
  invoices,
  logAudit,
  markOtpUsed,
  notifications,
  passwordResets,
  payments,
  quotations,
  recordPersistentFailedAttempt,
  saveOrBumpLocation,
  savedLocations,
  searchSavedLocations,
  sessionRefreshTokens,
  settings,
  siteContent,
  syncAuthorizedAdminEmailsCache,
  tripDocuments,
  trips,
  upsertFirebaseUser,
  users,
  webauthnCredentials,
} from './src/db/repository.ts';
import { describeDbConnectionError, hasDatabaseConfig } from './src/db/index.ts';
import {
  deleteCustomerDocumentFromSupabase,
  deleteDriverFromSupabase,
  deleteDriverProfileFromSupabase,
  deleteExpenseFromSupabase,
  deleteFleetFromSupabase,
  deleteUserFromSupabase,
  syncAllPortalDataToSupabase,
  syncBookingAlertToSupabase,
  syncBookingToSupabase,
  syncCustomerDocumentToSupabase,
  syncDriverProfileToSupabase,
  syncDriverToSupabase,
  syncEnquiryToSupabase,
  syncExpenseToSupabase,
  syncFleetToSupabase,
  syncInvoiceToSupabase,
  syncPaymentToSupabase,
  syncQuotationToSupabase,
  syncRelatedEntitiesByIds,
  syncSettingToSupabase,
  syncSiteContentToSupabase,
  syncTripToSupabase,
  syncUserToSupabase,
} from './src/lib/supabaseSync.ts';
import {
  PERSISTENT_SESSION_TTL_SECONDS,
  SESSION_COOKIE_NAME,
  apiRateLimiter,
  checkAccountLockout,
  checkResendCooldown,
  cleanSingleLineString,
  cleanString,
  clearRefreshCookie,
  clearSessionCookie,
  constantTimeEqualStrings,
  decryptBackupPayload,
  decryptSecretValue,
  defaultTtlForRole,
  encryptBackupPayload,
  encryptSecretValue,
  formatIdleDurationLabel,
  generateRefreshTokenSecret,
  getInactivityTimeoutMinutes,
  getInactivityTimeoutSeconds,
  hashOtp,
  getTurnstileSiteKeyEnv,
  hashPassword,
  hashRefreshToken,
  hashResetToken,
  inspectUploadedBuffer,
  inspectUploadedFileOnDisk,
  isSafeImageOrAssetUrl,
  isStrongPassword,
  isTurnstileActiveForRequest,
  isTurnstileConfigured,
  isValidEmail,
  loginRateLimiter,
  markResendCooldown,
  needsPasswordRehash,
  parseCookies,
  passwordVersionTag,
  publicWriteRateLimiter,
  readCleanEnvSecret,
  recordFailedLoginAttempt,
  resetLoginRateLimit,
  resolveSafeUploadPath,
  revokeSessionToken,
  revokeWebAuthnChallenge,
  scanFileWithClamAv,
  setConfiguredInactivityTimeoutMinutes,
  setRefreshCookie,
  setSessionCookie,
  sha256Hex,
  signActionChallengeToken,
  signGoogleOAuthState,
  signSessionToken,
  signWebAuthnChallenge,
  trackRateLimiter,
  verifyActionChallengeToken,
  verifyCsrfForCookieAuth,
  verifyGoogleOAuthState,
  verifyPassword,
  verifySessionToken,
  verifyTurnstile,
  verifyWebAuthnChallenge,
} from './src/lib/security.ts';
import {
  getSecurityMonitoringSnapshot,
  initFileIntegrityBaseline,
  recordSecurityEvent,
} from './src/lib/securityMonitor.ts';
import {
  buildEnquiryAutoReplyContent,
  buildInboxEmailAutoReplyContent,
  checkEmailDomainDnsAuth,
  getSmtpDetailedIssue,
  getSmtpDiagnosticSnapshot,
  getSmtpValidationIssue,
  isSmtpConfigured,
  logAuthSmtpPreflight,
  sendAdminOtpEmail,
  sendBookingAlertSubscribedEmail,
  sendBookingEmails,
  sendBookingReminderEmail,
  sendBookingStatusDirectEmail,
  sendBookingStatusUpdateEmail,
  sendCustomerWelcomeEmail,
  sendDriverAssignmentEmail,
  sendDriverRegistrationPendingEmail,
  sendDriverStatusEmail,
  sendEnquiryAutoReply,
  sendEnquiryNotification,
  sendInboxEmailAutoReply,
  sendPasswordChangedNotificationEmail,
  sendPasswordResetEmail,
  sendTripCompletedEmail,
  setSmtpAuditLogger,
  verifySmtpConnection,
} from './src/lib/mailer.ts';
import {
  DUBAI_TIME_ZONE,
  MAX_BOOKINGS_PER_SLOT,
  formatBookingReference,
  getDubaiTodayIso,
  getDubaiTomorrowIso,
  isPastDateInDubai,
} from './src/lib/bookingHelpers.ts';
import {
  buildBookingAssignmentEmail,
  buildBookingConfirmedFollowUpEmail,
  sanitizeDispatcherName,
  type DriverBookingEmailInput,
} from './src/lib/driverBookingEmails.ts';
import {
  type AuthRequest,
  extractRefreshCookie,
  extractToken,
  getAuthorizedAdminEmails,
  getOwnerEmail,
  isOwnerEmailAddress,
  isOwnerUser,
  isPrimaryOwnerEmail,
  optionalAuth,
  parseAdminEmailList,
  PRIMARY_OWNER_EMAIL,
  requireAuth,
  requireOwner,
  requireRole,
} from './src/middleware/auth.ts';
import {
  ensureAdminCacheHydrated,
  getEnvAuthorizedAdminEmails,
} from './src/lib/ownerAccess.ts';
import {
  DEFAULT_PUBLIC_ORIGIN,
  buildSitemapXml,
  renderSeoMetaBlock,
  resolveSeoForPath,
} from './src/lib/seoMeta.ts';
import {
  formatDeliveryContactSummary,
  validateAddressField,
  validateContainerCount,
  validateContainerDimensions,
  validateDeliveryContactDesignation,
  validateDeliveryContactName,
  validateDeliveryContactPhone,
  validatePreferredDate,
} from './src/lib/quoteValidation.ts';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import {
  RATE_CARD_2026,
  RATE_CARD_TERMS_2026,
  analyzeRateInquiryEmail,
} from './src/config/rateCard2026.ts';
import {
  acceptBookingAtomic,
  createAndDispatchCustomerNotification,
  listUserNotifications,
  registerNotificationSseClient,
  rejectBookingAtomic,
} from './src/lib/notifications.ts';
import {
  buildDispatchLogEntry,
  buildDriverDispatchEmail,
  buildDriverWhatsAppMessage,
  buildWhatsAppDirectUrl,
  formatJobAttachmentFilename,
} from './src/lib/dispatchAssistant.ts';
import {
  cleanRepeatedSurname,
  evaluateAutoReplyCandidate,
  extractDisplayName,
  extractEmailAddress,
  normalizeConversationSubject,
} from './src/lib/autoReplyGuard.ts';
import {
  configureGmailServerAutoReplyHooks,
  connectGmailWithAuthCode,
  connectGmailWithSessionAccessToken,
  disconnectGmailServerIntegration,
  getConfiguredGoogleRedirectUri,
  getGmailAutomationStatus,
  getOAuthClientSecret,
  getPubSubWebhookToken,
  GMAIL_AUTOREPLY_REQUIRED_SCOPES,
  handleGmailPubSubPush,
  isValidGoogleClientIdFormat,
  resolveEffectiveGoogleClientId,
  runServerGmailAutoReplyCycle,
  setGmailAutoReplyEnabled,
  startPermanentGmailAutoReplyService,
} from './src/lib/gmailServerAutoReply.ts';
import {
  deleteDriverPhotoFromCloud,
  downloadDriverPhotoFromCloud,
  DriverPhotoStorageNotConfiguredError,
  sanitizeDriverForResponse,
  uploadDriverPhotoToCloud,
} from './src/lib/driverPhotoStorage.ts';

const PORT = Number(process.env.PORT) || 3000;
const UPLOAD_ROOT = path.resolve(process.cwd(), 'uploads');
const BOOKING_UPLOAD_DIR = path.join(UPLOAD_ROOT, 'bookings');
const TRIP_UPLOAD_DIR = path.join(UPLOAD_ROOT, 'trips');
const POD_UPLOAD_DIR = path.join(UPLOAD_ROOT, 'pod');
const CUSTOMER_DOC_UPLOAD_DIR = path.join(UPLOAD_ROOT, 'documents');
const AVATAR_UPLOAD_DIR = path.join(UPLOAD_ROOT, 'avatars');

const ALLOWED_CUSTOMER_DOC_CATEGORIES = new Set([
  'Bill of Lading',
  'Invoice',
  'Proof of Delivery',
  'Customs & Packing',
  'Other',
]);

let cachedFirebaseBucketName: string | null | undefined;
function getConfiguredFirebaseBucket(): string | null {
  if (cachedFirebaseBucketName !== undefined) return cachedFirebaseBucketName;
  try {
    const cfgPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
    if (fs.existsSync(cfgPath)) {
      const parsed = JSON.parse(fs.readFileSync(cfgPath, 'utf8')) as { storageBucket?: string };
      cachedFirebaseBucketName = parsed.storageBucket?.trim() || null;
      return cachedFirebaseBucketName;
    }
  } catch {
    // Ignore unreadable firebase config
  }
  cachedFirebaseBucketName = null;
  return null;
}

let cachedBucketCheck: { checkedAt: number; available: boolean } | null = null;
async function isFirebaseStorageBucketAvailable(): Promise<boolean> {
  const bucket = getConfiguredFirebaseBucket();
  if (!bucket) return false;
  const now = Date.now();
  if (cachedBucketCheck && now - cachedBucketCheck.checkedAt < 5 * 60 * 1000) {
    return cachedBucketCheck.available;
  }
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 2500);
    const resp = await fetch(
      `https://storage.googleapis.com/storage/v1/b/${encodeURIComponent(bucket)}`,
      { signal: controller.signal }
    );
    clearTimeout(timer);
    const available = resp.status !== 404;
    cachedBucketCheck = { checkedAt: now, available };
    return available;
  } catch {
    return false;
  }
}

function parsePositiveId(val: unknown): number | null {
  const num = Number(val);
  return Number.isInteger(num) && num > 0 ? num : null;
}

async function checkCombinedAccountLockout(
  email: string
): Promise<{ locked: boolean; retryAfterSec: number }> {
  const mem = checkAccountLockout(email);
  const persistent = await checkPersistentAccountLockout(`lock:${email}`);
  if (mem.locked || persistent.locked) {
    return {
      locked: true,
      retryAfterSec: Math.max(mem.retryAfterSec, persistent.retryAfterSec),
    };
  }
  return { locked: false, retryAfterSec: 0 };
}

async function recordCombinedFailedLogin(email: string) {
  const mem = recordFailedLoginAttempt(email);
  const persistent = await recordPersistentFailedAttempt(`lock:${email}`);
  return {
    justLocked: mem.justLocked || persistent.justLocked,
    failures: Math.max(mem.failures, persistent.failures),
    lockDurationMin: Math.max(mem.lockDurationMin, persistent.lockDurationMin),
  };
}

async function clearCombinedAccountLockout(req: express.Request, emailOverride?: string) {
  const targetEmail = (
    emailOverride ??
    (typeof req.body?.email === 'string' ? req.body.email.toLowerCase().trim() : '')
  )
    .toLowerCase()
    .trim();
  resetLoginRateLimit(req, targetEmail);
  if (targetEmail) {
    await clearPersistentAccountLockout(`lock:${targetEmail}`);
  }
}

function getAppBaseUrl(req?: express.Request): string {
  const rawEnvUrl = (process.env.APP_URL || process.env.FRONTEND_URL || '')
    .trim()
    .replace(/\/+$/, '');
  const envUrl = rawEnvUrl
    ? /^http:\/\//i.test(rawEnvUrl)
      ? rawEnvUrl.replace(/^http:\/\//i, 'https://')
      : rawEnvUrl
    : '';
  if (req) {
    const rawForwardedHost = Array.isArray(req.headers['x-forwarded-host'])
      ? req.headers['x-forwarded-host'][0]
      : req.headers['x-forwarded-host'];
    const rawHost = (rawForwardedHost || req.get('host') || '').split(',')[0].trim();
    if (
      rawHost &&
      /^[a-z0-9.-]+(:\d+)?$/i.test(rawHost) &&
      !/^(localhost|127\.0\.0\.1|0\.0\.0\.0)(:\d+)?$/i.test(rawHost)
    ) {
      if (
        rawHost.toLowerCase().endsWith('.onrender.com') &&
        envUrl &&
        /^https:\/\//i.test(envUrl)
      ) {
        try {
          const envHost = new URL(envUrl).hostname.toLowerCase();
          if (
            envHost &&
            envHost !== 'localhost' &&
            envHost !== '127.0.0.1' &&
            !envHost.endsWith('.onrender.com')
          ) {
            return envUrl;
          }
        } catch {
          // Fall back to request host
        }
      }
      return `https://${rawHost}`;
    }
  }
  if (envUrl && /^https:\/\//i.test(envUrl)) {
    return envUrl;
  }
  return DEFAULT_PUBLIC_ORIGIN;
}

function injectRouteSeoMeta(html: string, req: express.Request, cspNonce?: string) {
  const seoMeta = resolveSeoForPath(req.path, getAppBaseUrl(req));
  const renderedBlock = `<!-- SEO_META_START -->\n    ${renderSeoMetaBlock(seoMeta)}\n    <!-- SEO_META_END -->`;
  let updatedHtml = /<!-- SEO_META_START -->[\s\S]*?<!-- SEO_META_END -->/.test(html)
    ? html.replace(/<!-- SEO_META_START -->[\s\S]*?<!-- SEO_META_END -->/, renderedBlock)
    : html.replace('</head>', `    ${renderedBlock}\n  </head>`);
  if (cspNonce) {
    updatedHtml = updatedHtml.replace(
      /<script(?![^>]*\bnonce=)/gi,
      `<script nonce="${cspNonce}"`
    );
  }
  return { html: updatedHtml, seoMeta };
}

function normalizeOriginValue(raw: string): string | null {
  const trimmed = (raw || '').trim();
  if (!trimmed) return null;
  try {
    const withScheme = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
    return new URL(withScheme).origin;
  } catch {
    return null;
  }
}

function getWebAuthnRpConfig(req: express.Request): {
  rpName: string;
  rpID: string;
  expectedOrigin: string[];
} {
  const originHeader = typeof req.headers.origin === 'string' ? req.headers.origin.trim() : '';
  let parsedHeaderOrigin: URL | null = null;
  if (originHeader && /^https?:\/\//i.test(originHeader)) {
    try {
      parsedHeaderOrigin = new URL(originHeader);
    } catch {
      parsedHeaderOrigin = null;
    }
  }

  const baseParsed = new URL(getAppBaseUrl(req));
  const requestHost = (parsedHeaderOrigin?.hostname || baseParsed.hostname).toLowerCase();

  const configuredRpId = (process.env.WEBAUTHN_RP_ID || '')
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, '')
    .split('/')[0]
    .split(':')[0];

  const rpID =
    configuredRpId &&
    (requestHost === configuredRpId || requestHost.endsWith(`.${configuredRpId}`))
      ? configuredRpId
      : requestHost;

  const allowedOrigins = new Set<string>();
  const addOrigin = (candidate: string | null | undefined) => {
    const norm = candidate ? normalizeOriginValue(candidate) : null;
    if (norm) allowedOrigins.add(norm);
  };

  addOrigin(parsedHeaderOrigin?.origin);
  addOrigin(baseParsed.origin);
  addOrigin(DEFAULT_PUBLIC_ORIGIN);
  addOrigin('https://ais-dev-tsnnx7pdycb7dqnucpipbp-440085888753.europe-west2.run.app');
  addOrigin(process.env.APP_URL);
  addOrigin(process.env.FRONTEND_URL);
  if (configuredRpId) {
    addOrigin(`https://${configuredRpId}`);
    if (!configuredRpId.startsWith('www.')) {
      addOrigin(`https://www.${configuredRpId}`);
    }
  }
  const extraOrigins = (process.env.WEBAUTHN_ALLOWED_ORIGINS || '')
    .split(/[\s,;]+/)
    .map((v) => v.trim())
    .filter(Boolean);
  for (const extra of extraOrigins) {
    addOrigin(extra);
  }

  return {
    rpName: 'GMG TRANSPORT LLC',
    rpID,
    expectedOrigin: Array.from(allowedOrigins),
  };
}

const GOOGLE_WORKSPACE_SCOPES = [
  'openid',
  'email',
  'profile',
  'https://www.googleapis.com/auth/gmail.send',
  'https://www.googleapis.com/auth/gmail.readonly',
  'https://www.googleapis.com/auth/forms.body',
  'https://www.googleapis.com/auth/forms.responses.readonly',
  'https://www.googleapis.com/auth/documents',
  'https://www.googleapis.com/auth/drive.file',
] as const;

const INTERNAL_INTEGRATION_SETTING_KEYS = new Set([
  'google_oauth_client_id',
  'google_redirect_uri',
  'google_workspace_pinned_forms',
  'google_workspace_pinned_docs',
]);

async function resolveGoogleIntegrationConfig(req?: express.Request, explicitOrigin?: string) {
  const effective = await resolveEffectiveGoogleClientId();
  const envRedirect = getConfiguredGoogleRedirectUri();
  const dbRedirect = (await getSettingValue('google_redirect_uri', '').catch(() => '')).trim();

  const knownOrigins = new Set<string>();
  const addKnownOrigin = (candidate: string | null | undefined) => {
    const trimmed = (candidate || '').trim().replace(/\/+$/, '');
    if (!trimmed) return;
    if (/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(trimmed)) {
      knownOrigins.add(trimmed);
      return;
    }
    const norm = normalizeOriginValue(trimmed);
    if (norm) knownOrigins.add(norm);
  };

  let requestOrigin: string | null = explicitOrigin ? normalizeOriginValue(explicitOrigin) : null;
  if (explicitOrigin && /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(explicitOrigin.trim())) {
    requestOrigin = explicitOrigin.trim().replace(/\/+$/, '');
  }

  if (req) {
    const originHeader = typeof req.headers.origin === 'string' ? req.headers.origin.trim() : '';
    addKnownOrigin(originHeader);
    if (!requestOrigin && originHeader) {
      requestOrigin = /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(originHeader)
        ? originHeader.replace(/\/+$/, '')
        : normalizeOriginValue(originHeader);
    }
    const rawForwardedHost = Array.isArray(req.headers['x-forwarded-host'])
      ? req.headers['x-forwarded-host'][0]
      : req.headers['x-forwarded-host'];
    const rawHost = (rawForwardedHost || req.get('host') || '').split(',')[0].trim();
    if (rawHost) {
      const hostOrigin = /^(localhost|127\.0\.0\.1)(:\d+)?$/i.test(rawHost)
        ? `http://${rawHost}`
        : `https://${rawHost}`;
      addKnownOrigin(hostOrigin);
      if (!requestOrigin) {
        requestOrigin = /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(rawHost)
          ? hostOrigin
          : normalizeOriginValue(hostOrigin);
      }
    }
  }

  addKnownOrigin(process.env.APP_URL);
  addKnownOrigin(process.env.FRONTEND_URL);
  addKnownOrigin('https://ais-dev-tsnnx7pdycb7dqnucpipbp-440085888753.europe-west2.run.app');
  addKnownOrigin('https://ais-pre-tsnnx7pdycb7dqnucpipbp-440085888753.europe-west2.run.app');
  addKnownOrigin('https://gmgtpt-com.onrender.com');
  addKnownOrigin('https://gmgtpt.com');
  addKnownOrigin('https://www.gmgtpt.com');
  addKnownOrigin('https://gmgtransport.ae');
  addKnownOrigin('https://www.gmgtransport.ae');
  addKnownOrigin('http://localhost:3000');
  addKnownOrigin('http://localhost:5173');

  const origins = Array.from(knownOrigins);
  const activeOrigin = requestOrigin || origins[0] || getAppBaseUrl(req);
  const configuredRedirect = envRedirect || dbRedirect;
  let redirectUri = configuredRedirect || `${activeOrigin}/api/auth/google/callback`;
  if (
    configuredRedirect &&
    requestOrigin &&
    !requestOrigin.startsWith('http://127.0.0.1') &&
    origins.includes(requestOrigin)
  ) {
    try {
      const cfgUrl = new URL(configuredRedirect);
      if (cfgUrl.origin !== requestOrigin) {
        redirectUri = `${requestOrigin}${cfgUrl.pathname || '/api/auth/google/callback'}`;
      }
    } catch {
      redirectUri = `${activeOrigin}/api/auth/google/callback`;
    }
  }

  const redirectUris = Array.from(
    new Set([
      ...(configuredRedirect ? [configuredRedirect] : []),
      redirectUri,
      ...origins.map((o) => `${o}/api/auth/google/callback`),
    ])
  );

  return {
    clientId: effective.clientId,
    source: effective.source,
    isValid: effective.isValid,
    configured: Boolean(effective.clientId),
    clientSecretConfigured: Boolean(getOAuthClientSecret()),
    configuredRedirectUri: configuredRedirect || '',
    redirectUri,
    redirectUris,
    origins,
    scopes: [...GOOGLE_WORKSPACE_SCOPES],
  };
}

let runtimeSessionSettingsHydrated = false;
async function hydrateRuntimeSessionSettings(force = false) {
  if (runtimeSessionSettingsHydrated && !force) return;
  runtimeSessionSettingsHydrated = true;
  if (
    process.env.ADMIN_SESSION_IDLE_TIMEOUT_MINUTES ||
    process.env.SESSION_IDLE_TIMEOUT_MINUTES
  ) {
    return;
  }
  try {
    const rawMinutes = await getSettingValue('admin_session_idle_timeout_minutes', '');
    if (rawMinutes) {
      setConfiguredInactivityTimeoutMinutes(rawMinutes);
    }
  } catch {
    // DB may not be ready on cold start
  }
}

async function issueSessionWithCookies(
  res: express.Response,
  req: express.Request,
  user: {
    id: number;
    uid: string;
    email: string;
    name: string;
    role: string;
    passwordHash?: string | null;
    sessionVersion?: number | null;
  },
  keepSignedIn: boolean
): Promise<{ token: string; persistent: boolean; idleTimeoutSeconds: number }> {
  const role = (user.role || 'customer') as 'admin' | 'driver' | 'customer';
  const remember = Boolean(keepSignedIn);
  const sv = user.sessionVersion ?? 1;
  const token = signSessionToken({
    userId: user.id,
    uid: user.uid,
    email: user.email,
    name: user.name,
    role,
    otpVerified: true,
    remember,
    sv,
    pv: passwordVersionTag(user.passwordHash),
  });
  setSessionCookie(res, token, defaultTtlForRole(role, remember));

  if (remember) {
    try {
      const rawRefresh = generateRefreshTokenSecret();
      const tokenHash = hashRefreshToken(rawRefresh);
      const familyId = crypto.randomUUID();
      const expiresAt = new Date(Date.now() + PERSISTENT_SESSION_TTL_SECONDS * 1000);
      await db.insert(sessionRefreshTokens).values({
        userId: user.id,
        familyId,
        tokenHash,
        sessionVersion: sv,
        userAgent: cleanSingleLineString(req.headers['user-agent'], 250) || null,
        expiresAt,
      });
      setRefreshCookie(res, rawRefresh, PERSISTENT_SESSION_TTL_SECONDS);
    } catch (err) {
      console.warn('Unable to persist refresh token row:', (err as Error)?.message || err);
    }
  } else {
    clearRefreshCookie(res);
  }

  return {
    token,
    persistent: remember,
    idleTimeoutSeconds: getInactivityTimeoutSeconds(),
  };
}

async function verifySensitiveActionReauth(
  req: AuthRequest,
  res: express.Response
): Promise<boolean> {
  const required =
    (await getSettingValue('admin_require_reauth_sensitive', 'false')).trim().toLowerCase() ===
    'true';
  if (!required) return true;

  const reauthToken = cleanSingleLineString(req.headers['x-admin-reauth'], 1200);
  const payload = reauthToken
    ? verifyActionChallengeToken(reauthToken, 'sensitive-reauth')
    : null;

  const currentSv = req.user?.sessionVersion ?? 1;
  if (
    !payload ||
    payload.userId !== req.user?.id ||
    (typeof payload.sv === 'number' && payload.sv !== currentSv)
  ) {
    res.status(428).json({
      error: 'Please re-verify your identity to complete this sensitive action.',
      requireReauth: true,
    });
    return false;
  }
  return true;
}

function verifyTotpCodeForUser(encryptedSecret: string | null | undefined, code: string): boolean {
  const secretBase32 = decryptSecretValue(encryptedSecret);
  if (!secretBase32 || !/^\d{6}$/.test(code)) return false;
  try {
    const totp = new OTPAuth.TOTP({
      issuer: 'GMG TRANSPORT LLC',
      algorithm: 'SHA1',
      digits: 6,
      period: 30,
      secret: OTPAuth.Secret.fromBase32(secretBase32),
    });
    return totp.validate({ token: code, window: 1 }) !== null;
  } catch {
    return false;
  }
}

async function notifyBookingSubscribers(params: {
  bookingId: number;
  statusKey: string;
  statusTitle: string;
  statusDetail: string;
  tripRef?: string | null;
  containerNumber?: string | null;
  req?: express.Request;
}) {
  try {
    const [bookingRows, subscribers] = await Promise.all([
      db.select().from(bookings).where(eq(bookings.id, params.bookingId)).limit(1),
      db
        .select()
        .from(bookingAlerts)
        .where(and(eq(bookingAlerts.bookingId, params.bookingId), eq(bookingAlerts.active, true))),
    ]);

    const booking = bookingRows[0];
    if (!booking || subscribers.length === 0) return;

    const baseUrl = getAppBaseUrl(params.req);
    const trackingUrl = `${baseUrl}/track?ref=${encodeURIComponent(booking.bookingRef)}`;

    for (const sub of subscribers) {
      if (sub.lastNotifiedStatus === params.statusKey) continue;

      const unsubscribeUrl = `${baseUrl}/api/bookings/track/unsubscribe?token=${encodeURIComponent(
        sub.unsubscribeToken
      )}`;
      const emailRes = await sendBookingStatusUpdateEmail({
        email: sub.email,
        bookingRef: booking.bookingRef,
        statusTitle: params.statusTitle,
        statusDetail: params.statusDetail,
        pickupLocation: booking.pickupLocationName || booking.pickupLocation,
        deliveryLocation: booking.deliveryLocationName || booking.deliveryLocation,
        tripRef: params.tripRef,
        containerNumber: params.containerNumber,
        trackingUrl,
        unsubscribeUrl,
      });

      if (emailRes.sent) {
        const [updatedSub] = await db
          .update(bookingAlerts)
          .set({ lastNotifiedStatus: params.statusKey })
          .where(eq(bookingAlerts.id, sub.id))
          .returning();
        if (updatedSub) void syncBookingAlertToSupabase(updatedSub);
      }
    }
  } catch (err) {
    console.error('Subscriber notification dispatch error:', err);
  }
}

fs.mkdirSync(BOOKING_UPLOAD_DIR, { recursive: true });
fs.mkdirSync(TRIP_UPLOAD_DIR, { recursive: true });
fs.mkdirSync(POD_UPLOAD_DIR, { recursive: true });
fs.mkdirSync(CUSTOMER_DOC_UPLOAD_DIR, { recursive: true });
fs.mkdirSync(AVATAR_UPLOAD_DIR, { recursive: true });

const ALLOWED_DOC_MIMES = new Set([
  'application/pdf',
  'image/jpeg',
  'image/png',
  'image/webp',
]);

const ALLOWED_IMG_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp']);

function makeMulter(destDir: string, allowedMimes: Set<string>) {
  return multer({
    storage: multer.diskStorage({
      destination: (_req, _file, cb) => cb(null, destDir),
      filename: (_req, file, cb) => {
        const ext = path.extname(file.originalname).toLowerCase().replace(/[^a-z0-9.]/g, '');
        const safeExt = ext || '.bin';
        cb(null, `${Date.now()}-${crypto.randomBytes(8).toString('hex')}${safeExt}`);
      },
    }),
    limits: { fileSize: 10 * 1024 * 1024 },
    fileFilter: (_req, file, cb) => {
      if (allowedMimes.has(file.mimetype)) {
        cb(null, true);
      } else {
        cb(new Error('Unsupported file format. Allowed: PDF, JPG, PNG, WEBP.'));
      }
    },
  });
}

const BOOKING_ALLOWED_EXTS = new Set(['.pdf', '.jpg', '.jpeg', '.png', '.docx']);
const BOOKING_ALLOWED_MIMES = new Set([
  'application/pdf',
  'image/jpeg',
  'image/jpg',
  'image/png',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
]);

const bookingUpload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, BOOKING_UPLOAD_DIR),
    filename: (_req, file, cb) => {
      const ext = path.extname(file.originalname).toLowerCase().replace(/[^a-z0-9.]/g, '');
      const safeExt = ext || '.bin';
      cb(null, `${Date.now()}-${crypto.randomBytes(8).toString('hex')}${safeExt}`);
    },
  }),
  limits: { fileSize: 10 * 1024 * 1024, files: 12 },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    const mime = (file.mimetype || '').toLowerCase();
    const isDocxGenericMime =
      ext === '.docx' &&
      (!mime || mime === 'application/octet-stream' || mime === 'application/zip');
    if (BOOKING_ALLOWED_EXTS.has(ext) && (BOOKING_ALLOWED_MIMES.has(mime) || isDocxGenericMime)) {
      cb(null, true);
    } else {
      cb(new Error('Unsupported file type. Allowed formats: PDF, JPG, PNG, and DOCX.'));
    }
  },
});
const podUpload = makeMulter(POD_UPLOAD_DIR, ALLOWED_IMG_MIMES);
const customerDocUpload = makeMulter(CUSTOMER_DOC_UPLOAD_DIR, ALLOWED_DOC_MIMES);
const avatarUpload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, AVATAR_UPLOAD_DIR),
    filename: (_req, file, cb) => {
      const ext = path.extname(file.originalname).toLowerCase().replace(/[^a-z0-9.]/g, '');
      const safeExt = ext === '.jpg' || ext === '.jpeg' || ext === '.png' || ext === '.webp' ? ext : '.webp';
      cb(null, `${Date.now()}-${crypto.randomBytes(8).toString('hex')}${safeExt}`);
    },
  }),
  limits: { fileSize: 5 * 1024 * 1024, files: 1 },
  fileFilter: (_req, file, cb) => {
    if (ALLOWED_IMG_MIMES.has((file.mimetype || '').toLowerCase())) {
      cb(null, true);
    } else {
      cb(new Error('Unsupported profile photo format. Please upload a JPG, PNG, or WEBP image.'));
    }
  },
});

// Memory-only Multer for driver photos (zero files written to Render's ephemeral disk)
const driverPhotoMemoryUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024, files: 1 },
  fileFilter: (_req, file, cb) => {
    if (ALLOWED_IMG_MIMES.has((file.mimetype || '').toLowerCase())) {
      cb(null, true);
    } else {
      cb(new Error('Only JPG, PNG, and WebP images are allowed.'));
    }
  },
});

function sanitizeUploadedAvatarUrl(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (!/^\/api\/uploads\/avatars\/[0-9]+-[a-f0-9]+\.(jpg|jpeg|png|webp)$/i.test(trimmed)) {
    return null;
  }
  return trimmed;
}
const tripUpload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, TRIP_UPLOAD_DIR),
    filename: (_req, file, cb) => {
      const ext = path.extname(file.originalname).toLowerCase().replace(/[^a-z0-9.]/g, '');
      const safeExt = ext || '.pdf';
      cb(null, `${Date.now()}-${crypto.randomBytes(8).toString('hex')}${safeExt}`);
    },
  }),
  limits: { fileSize: 10 * 1024 * 1024, files: 12 },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    const mime = (file.mimetype || '').toLowerCase();
    const isDocxGenericMime =
      ext === '.docx' &&
      (!mime || mime === 'application/octet-stream' || mime === 'application/zip');
    if (BOOKING_ALLOWED_EXTS.has(ext) && (BOOKING_ALLOWED_MIMES.has(mime) || isDocxGenericMime)) {
      cb(null, true);
    } else {
      cb(new Error('Unsupported file type. Allowed formats: PDF, JPG, PNG, and DOCX.'));
    }
  },
});

async function startServer() {
  const app = express();
  app.set('trust proxy', true);
  app.disable('x-powered-by');
  initFileIntegrityBaseline();
  setSmtpAuditLogger(async (params) => {
    await logAudit(params);
  });

  // Security Headers (Nonce CSP, HSTS, MIME-sniffing, Permissions-Policy, Referrer-Policy, COOP)
  // Note: frame-ancestors allows AI Studio preview parent frames while blocking arbitrary third-party clickjacking.
  app.use((req, res, next) => {
    const cspNonce = crypto.randomBytes(16).toString('base64');
    res.locals.cspNonce = cspNonce;
    const isHttps = req.secure || req.headers['x-forwarded-proto'] === 'https';
    if (isHttps) {
      res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains; preload');
    }
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('X-DNS-Prefetch-Control', 'off');
    res.setHeader('X-Permitted-Cross-Domain-Policies', 'none');
    res.setHeader('Origin-Agent-Cluster', '?1');
    res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
    res.setHeader(
      'Permissions-Policy',
      'camera=(), microphone=(), geolocation=(self), publickey-credentials-get=*, publickey-credentials-create=*'
    );
    res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
    const reqHostHeader = String(req.headers['x-forwarded-host'] || req.headers.host || '')
      .split(',')[0]
      .trim()
      .toLowerCase()
      .split(':')[0];
    const isPreviewOrLocalHost =
      !reqHostHeader ||
      reqHostHeader === 'localhost' ||
      reqHostHeader === '127.0.0.1' ||
      reqHostHeader.endsWith('.run.app');
    if (process.env.STANDALONE_STRICT_FRAME === 'true' && !isPreviewOrLocalHost) {
      res.setHeader('X-Frame-Options', 'SAMEORIGIN');
    }
    const isProd = process.env.NODE_ENV === 'production';
    const scriptSrc = isProd
      ? `script-src 'self' 'nonce-${cspNonce}' https://maps.googleapis.com https://apis.google.com https://accounts.google.com https://challenges.cloudflare.com`
      : `script-src 'self' 'unsafe-inline' 'unsafe-eval' https://maps.googleapis.com https://apis.google.com https://accounts.google.com https://challenges.cloudflare.com`;
    const configuredApiOrigin = (() => {
      const raw = (process.env.VITE_API_URL || '').trim();
      if (!raw || !/^https?:\/\//i.test(raw)) return '';
      try {
        return new URL(raw).origin;
      } catch {
        return '';
      }
    })();
    const connectSrc = [
      "'self'",
      configuredApiOrigin,
      'ws:',
      'wss:',
      'https://accounts.google.com',
      'https://oauth2.googleapis.com',
      'https://firestore.googleapis.com',
      'https://maps.googleapis.com',
      'https://routes.googleapis.com',
      'https://places.googleapis.com',
      'https://identitytoolkit.googleapis.com',
      'https://securetoken.googleapis.com',
      'https://*.googleapis.com',
      'https://*.firebaseio.com',
      'https://*.firebaseapp.com',
      'https://firebasestorage.googleapis.com',
      'https://*.firebasestorage.app',
      'https://storage.googleapis.com',
      'https://challenges.cloudflare.com',
    ]
      .filter(Boolean)
      .join(' ');
    res.setHeader(
      'Content-Security-Policy',
      [
        "default-src 'self'",
        scriptSrc,
        "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
        "font-src 'self' data: https://fonts.gstatic.com",
        "img-src 'self' data: blob: https://maps.gstatic.com https://maps.googleapis.com https://lh3.googleusercontent.com https://firebasestorage.googleapis.com https://*.firebasestorage.app",
        `connect-src ${connectSrc}`,
        "worker-src 'self' blob:",
        "frame-src 'self' blob: https://accounts.google.com https://*.firebaseapp.com https://challenges.cloudflare.com",
        "object-src 'none'",
        "base-uri 'self'",
        "form-action 'self'",
        "frame-ancestors 'self' https://aistudio.google.com https://*.google.com https://*.googleusercontent.com",
      ].join('; ')
    );
    next();
  });

  // Strict CORS origin validation (reject untrusted cross-origin API requests)
  app.use('/api', (req, res, next) => {
    const origin = req.headers.origin;
    if (origin) {
      const forwardedHost = ((req.headers['x-forwarded-host'] || '') as string)
        .split(',')[0]
        .trim()
        .toLowerCase();
      const rawHost = ((req.headers.host || '') as string)
        .split(',')[0]
        .trim()
        .toLowerCase();
      const appUrl = (process.env.APP_URL || '').trim();
      let appOrigin = '';
      let appHost = '';
      if (appUrl && /^https?:\/\//i.test(appUrl)) {
        try {
          const parsedApp = new URL(appUrl);
          appOrigin = parsedApp.origin;
          appHost = parsedApp.host.toLowerCase();
        } catch {
          appOrigin = '';
          appHost = '';
        }
      }

      const frontendUrl = (process.env.FRONTEND_URL || '').trim();
      let frontendOrigin = '';
      let frontendHost = '';
      if (frontendUrl && /^https?:\/\//i.test(frontendUrl)) {
        try {
          const parsedFrontend = new URL(frontendUrl);
          frontendOrigin = parsedFrontend.origin;
          frontendHost = parsedFrontend.host.toLowerCase();
        } catch {
          frontendOrigin = '';
          frontendHost = '';
        }
      }

      const getPreviewTwinHost = (h: string): string => {
        if (/^ais-dev-.+\.run\.app$/i.test(h)) return h.replace(/^ais-dev-/i, 'ais-pre-');
        if (/^ais-pre-.+\.run\.app$/i.test(h)) return h.replace(/^ais-pre-/i, 'ais-dev-');
        return '';
      };
      const appTwinHost = appHost ? getPreviewTwinHost(appHost) : '';
      const frontendTwinHost = frontendHost ? getPreviewTwinHost(frontendHost) : '';

      let isSameOrigin = false;
      let originHost = '';
      try {
        originHost = new URL(origin).host.toLowerCase();
        if (
          (forwardedHost && originHost === forwardedHost) ||
          (rawHost && originHost === rawHost)
        ) {
          isSameOrigin = true;
        }
      } catch {
        originHost = '';
        isSameOrigin = false;
      }

      let matchedCors = true;
      if (originHost === 'gmgtransport.ae') {
        res.setHeader('Access-Control-Allow-Origin', 'https://gmgtransport.ae');
      } else if (originHost === 'www.gmgtransport.ae') {
        res.setHeader('Access-Control-Allow-Origin', 'https://www.gmgtransport.ae');
      } else if (originHost === 'gmgtpt.com') {
        res.setHeader('Access-Control-Allow-Origin', 'https://gmgtpt.com');
      } else if (originHost === 'www.gmgtpt.com') {
        res.setHeader('Access-Control-Allow-Origin', 'https://www.gmgtpt.com');
      } else if (originHost === 'gmgtransport.netlify.app') {
        res.setHeader('Access-Control-Allow-Origin', 'https://gmgtransport.netlify.app');
      } else if (originHost === 'gmgtpt-com.onrender.com') {
        res.setHeader('Access-Control-Allow-Origin', 'https://gmgtpt-com.onrender.com');
      } else if (originHost === 'localhost:3000') {
        res.setHeader('Access-Control-Allow-Origin', 'http://localhost:3000');
      } else if (originHost === '127.0.0.1:3000') {
        res.setHeader('Access-Control-Allow-Origin', 'http://127.0.0.1:3000');
      } else if (originHost === 'localhost:5173') {
        res.setHeader('Access-Control-Allow-Origin', 'http://localhost:5173');
      } else if (originHost === '127.0.0.1:5173') {
        res.setHeader('Access-Control-Allow-Origin', 'http://127.0.0.1:5173');
      } else if (appOrigin && appHost && originHost === appHost) {
        res.setHeader('Access-Control-Allow-Origin', appOrigin);
      } else if (appTwinHost && originHost === appTwinHost && /^https:\/\/ais-(?:dev|pre)-[a-z0-9-]+\.[a-z0-9-]+\.run\.app$/i.test(origin)) {
        res.setHeader('Access-Control-Allow-Origin', origin);
      } else if (frontendOrigin && frontendHost && originHost === frontendHost) {
        res.setHeader('Access-Control-Allow-Origin', frontendOrigin);
      } else if (frontendTwinHost && originHost === frontendTwinHost && /^https:\/\/ais-(?:dev|pre)-[a-z0-9-]+\.[a-z0-9-]+\.run\.app$/i.test(origin)) {
        res.setHeader('Access-Control-Allow-Origin', origin);
      } else {
        matchedCors = false;
      }

      if (!isSameOrigin && !matchedCors) {
        void recordSecurityEvent({
          severity: 'medium',
          category: 'UNAUTHORIZED_ACCESS',
          action: 'CORS_ORIGIN_BLOCKED',
          entityType: 'http',
          entityId: req.originalUrl,
          details: `Untrusted Origin rejected`,
          ipAddress: req.ip,
        });
        return res.status(403).json({ error: 'Forbidden: Cross-origin request denied.' });
      }

      if (matchedCors || isSameOrigin) {
        if (!matchedCors && isSameOrigin) {
          res.setHeader('Access-Control-Allow-Origin', origin);
        }
        res.setHeader('Vary', 'Origin');
        res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
        res.setHeader('Access-Control-Allow-Credentials', 'true');
        res.setHeader(
          'Access-Control-Allow-Headers',
          'Content-Type, Authorization, X-Requested-With, X-Turnstile-Token, X-Admin-Reauth, X-Keep-Signed-In, X-Gmail-Access-Token'
        );
        res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
      }
    }

    if (req.method === 'OPTIONS') {
      return res.status(204).end();
    }
    next();
  });

  // Suspicious path-traversal / null-byte probe blocker + global API flood rate limiter
  app.use('/api', (req, res, next) => {
    const rawUrl = req.originalUrl || '';
    let decodedPath = '';
    try {
      decodedPath = decodeURIComponent(rawUrl.split('?')[0] || '');
    } catch {
      return res.status(400).json({ error: 'Invalid request path.' });
    }
    if (
      rawUrl.includes('\0') ||
      /%00/i.test(rawUrl) ||
      /(^|[\\/])\.\.([\\/]|$)/.test(decodedPath)
    ) {
      void recordSecurityEvent({
        severity: 'high',
        category: 'SUSPICIOUS_REQUEST',
        action: 'PATH_PROBE_BLOCKED',
        entityType: 'http',
        entityId: rawUrl.slice(0, 120),
        details: 'Blocked directory traversal or null-byte probe',
        ipAddress: req.ip,
      });
      return res.status(400).json({ error: 'Invalid request path.' });
    }
    res.setHeader('Cache-Control', 'no-store, max-age=0');
    next();
  }, apiRateLimiter);

  app.use(express.json({ limit: '2mb' }));
  app.use(express.urlencoded({ extended: true, limit: '2mb' }));

  // Health
  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      service: 'GMG TRANSPORT LLC',
      dbConfigured: hasDatabaseConfig(),
    });
  });

  // Public site payload (fleet, editable copy, public settings, maps key availability)
  app.get('/api/site', async (req, res) => {
    const turnstileActive = isTurnstileActiveForRequest(req);
    const buildPayload = (data: Record<string, any>, dbConnected: boolean) => {
      const envWhatsapp = (process.env.WHATSAPP_NUMBER || '').replace(/\D/g, '');
      const resolvedWhatsapp =
        envWhatsapp ||
        (data.settings?.whatsapp_number || '').replace(/\D/g, '') ||
        '971500000000';
      return {
        ...data,
        settings: {
          ...(data.settings || {}),
          whatsapp_number: resolvedWhatsapp,
        },
        whatsappNumber: resolvedWhatsapp,
        dbConnected,
        mapsApiKeyConfigured: Boolean(
          process.env.VITE_GOOGLE_MAPS_API_KEY || process.env.GOOGLE_MAPS_API_KEY
        ),
        smtpConfigured: isSmtpConfigured(),
        turnstileEnabled: turnstileActive,
        turnstileSiteKey: turnstileActive ? getTurnstileSiteKeyEnv() : '',
        passkeysSupported: true,
      };
    };

    try {
      const data = await getPublicSiteData();
      return res.json(buildPayload(data, true));
    } catch (error: any) {
      console.warn('Serving fallback public site payload because DB is unavailable:', error?.message || error);
      return res.json(buildPayload(getDefaultPublicSiteData(), false));
    }
  });

  // Saved & quick-pick locations autocomplete API
  app.get('/api/locations', async (req, res) => {
    try {
      const q = cleanSingleLineString(req.query.q, 160);
      const rawLimit = Number(req.query.limit ?? 25);
      const limit = Number.isFinite(rawLimit) ? Math.min(Math.max(Math.round(rawLimit), 1), 50) : 25;
      const rows = await searchSavedLocations(q, limit);
      res.json({ locations: rows });
    } catch (error) {
      console.error('Search saved locations failed:', error);
      res.status(500).json({ error: 'Unable to load locations.' });
    }
  });

  app.post('/api/locations', publicWriteRateLimiter, async (req, res) => {
    try {
      const rawName = cleanSingleLineString(req.body?.name, 250);
      const check = validateAddressField(rawName, 'pickup');
      if (!check.valid) {
        return res.status(400).json({ error: check.error || 'Location name must be at least 3 characters.' });
      }
      const address = cleanSingleLineString(req.body?.address, 320) || check.normalized;
      const latNum = req.body?.lat !== undefined && req.body?.lat !== null && req.body?.lat !== '' ? Number(req.body.lat) : null;
      const lngNum = req.body?.lng !== undefined && req.body?.lng !== null && req.body?.lng !== '' ? Number(req.body.lng) : null;

      const saved = await saveOrBumpLocation({
        name: check.normalized,
        address,
        lat: latNum !== null && Number.isFinite(latNum) ? latNum : null,
        lng: lngNum !== null && Number.isFinite(lngNum) ? lngNum : null,
      });

      if (!saved) {
        return res.status(500).json({ error: 'Unable to save location.' });
      }
      res.status(201).json({ location: saved });
    } catch (error) {
      console.error('Save location failed:', error);
      res.status(500).json({ error: 'Unable to save location.' });
    }
  });

  // Public booking submission (defaults strictly to 'Pending Review')
  const extractBookingFiles = (req: AuthRequest): Express.Multer.File[] => {
    const collected: Express.Multer.File[] = [];
    if (req.file) collected.push(req.file);
    const filesMap = req.files as Record<string, Express.Multer.File[]> | undefined;
    if (filesMap && typeof filesMap === 'object') {
      if (Array.isArray(filesMap.documents)) collected.push(...filesMap.documents);
      if (Array.isArray(filesMap.document)) collected.push(...filesMap.document);
    }
    return collected;
  };

  // Public slot availability check (returns zero PII — only aggregate counts per slot in Asia/Dubai)
  app.get('/api/bookings/availability', async (req, res) => {
    try {
      await ensureInitialSeed();
      const date = cleanSingleLineString(req.query?.date, 20);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
        return res.status(400).json({ error: 'Provide a valid date in YYYY-MM-DD format.' });
      }
      const rows = await db
        .select({ loadingTime: bookings.loadingTime, status: bookings.status })
        .from(bookings)
        .where(eq(bookings.loadingDate, date));

      const bookedCounts: Record<string, number> = {};
      for (const row of rows) {
        const st = String(row.status || '').toLowerCase();
        if (st === 'cancelled' || st === 'rejected') continue;
        const slot = String(row.loadingTime || '').trim();
        if (!slot) continue;
        bookedCounts[slot] = (bookedCounts[slot] || 0) + 1;
      }

      const fullSlots = Object.entries(bookedCounts)
        .filter(([, count]) => count >= MAX_BOOKINGS_PER_SLOT)
        .map(([slot]) => slot);

      return res.json({
        date,
        timeZone: DUBAI_TIME_ZONE,
        todayDubai: getDubaiTodayIso(),
        maxPerSlot: MAX_BOOKINGS_PER_SLOT,
        bookedCounts,
        fullSlots,
      });
    } catch {
      return res.status(500).json({ error: 'Unable to check slot availability.' });
    }
  });

  app.post(
    '/api/bookings',
    publicWriteRateLimiter,
    optionalAuth,
    (req, res, next) => {
      bookingUpload.fields([
        { name: 'documents', maxCount: 12 },
        { name: 'document', maxCount: 1 },
      ])(req, res, (err: any) => {
        if (err) {
          if (err instanceof multer.MulterError) {
            if (err.code === 'LIMIT_FILE_SIZE') {
              return res.status(400).json({ error: 'Each file must be 10 MB or smaller.' });
            }
            if (err.code === 'LIMIT_FILE_COUNT' || err.code === 'LIMIT_UNEXPECTED_FILE') {
              return res.status(400).json({ error: 'You can upload up to 12 documents per booking.' });
            }
          }
          return res.status(400).json({ error: err.message || 'Invalid file upload.' });
        }
        next();
      });
    },
    async (req: AuthRequest, res, next) => {
      await verifyTurnstile(req, res, next);
      if (res.headersSent) {
        for (const file of extractBookingFiles(req)) {
          if (file?.path && fs.existsSync(file.path)) {
            try {
              fs.unlinkSync(file.path);
            } catch {
              // Ignore cleanup failure
            }
          }
        }
      }
    },
    async (req: AuthRequest, res) => {
      const uploadedFiles = extractBookingFiles(req);
      const cleanupUploadedFiles = () => {
        for (const file of uploadedFiles) {
          if (file?.path && fs.existsSync(file.path)) {
            try {
              fs.unlinkSync(file.path);
            } catch {
              // Ignore cleanup failure
            }
          }
        }
      };

      try {
        await ensureInitialSeed();
        if (uploadedFiles.length > 12) {
          cleanupUploadedFiles();
          return res.status(400).json({ error: 'You can upload up to 12 documents per booking.' });
        }

        const inspectedDocs: Array<{ file: Express.Multer.File; detectedMime: string; sha256: string }> = [];
        for (const file of uploadedFiles) {
          const inspection = inspectUploadedFileOnDisk(file.path, file.originalname, true, {
            allowDocx: true,
          });
          const avScan = inspection.safe
            ? await scanFileWithClamAv(file.path)
            : { clean: true, scanned: false };
          if (!inspection.safe || !avScan.clean) {
            cleanupUploadedFiles();
            const blockReason =
              (!inspection.safe ? inspection.reason : avScan.reason) ||
              'File failed security inspection.';
            await recordSecurityEvent({
              severity: 'high',
              category: 'MALICIOUS_UPLOAD',
              action: 'BOOKING_UPLOAD_BLOCKED',
              actorEmail: req.user?.email || cleanString(req.body?.email, 160) || 'guest',
              actorRole: req.user?.role || 'guest',
              entityType: 'upload',
              entityId: file.originalname.slice(0, 80),
              details: blockReason,
              ipAddress: req.ip,
            });
            return res.status(400).json({ error: blockReason });
          }
          const fileSha = sha256Hex(fs.readFileSync(file.path));
          inspectedDocs.push({
            file,
            detectedMime: inspection.detectedMime || file.mimetype || 'application/octet-stream',
            sha256: fileSha,
          });
        }

        // Honeypot spam protection (bots fill hidden fields)
        const honeypot =
          cleanSingleLineString(req.body?.company_website, 120) ||
          cleanSingleLineString(req.body?.website_hp, 120);
        if (honeypot) {
          console.warn('[Bookings] Honeypot field was populated; rejecting request.');
          cleanupUploadedFiles();
          return res.status(400).json({ error: 'Unable to process this request.' });
        }

        const customerName = cleanString(req.body.customerName, 120);
        const companyName = cleanString(req.body.companyName, 160);
        const email = cleanString(req.body.email, 160).toLowerCase();
        const phone = cleanString(req.body.phone, 40);
        const rawPickupLocation = cleanString(req.body.pickupLocationName || req.body.pickupLocation, 250);
        const rawDeliveryLocation = cleanString(req.body.deliveryLocationName || req.body.deliveryLocation, 250);
        const containerSize = cleanString(req.body.containerSize, 40);
        const truckType = cleanString(req.body.truckType, 80);
        const loadingDate = cleanString(req.body.loadingDate, 40);
        const loadingTime = cleanString(req.body.loadingTime || req.body.timeSlot, 60);
        const jobNumber = cleanSingleLineString(req.body.jobNumber, 80);
        const rawDeliveryContactName = cleanSingleLineString(req.body.deliveryContactName, 120);
        const rawDeliveryContactPhone = cleanSingleLineString(req.body.deliveryContactPhone, 40);
        const rawDeliveryContactDesignation = cleanSingleLineString(
          req.body.deliveryContactDesignation,
          120
        );
        const additionalInstructions = cleanString(req.body.additionalInstructions, 1200);

        if (
          !customerName ||
          !companyName ||
          !isValidEmail(email) ||
          !phone ||
          !rawPickupLocation ||
          !rawDeliveryLocation ||
          !containerSize ||
          !truckType ||
          !loadingDate
        ) {
          cleanupUploadedFiles();
          return res.status(400).json({
            error: 'Please complete all required booking fields with a valid email address.',
          });
        }

        if (isPastDateInDubai(loadingDate)) {
          cleanupUploadedFiles();
          return res.status(400).json({
            error: 'Please choose today or a future date (Asia/Dubai time zone).',
          });
        }

        if (loadingTime) {
          const slotRows = await db
            .select({ status: bookings.status })
            .from(bookings)
            .where(and(eq(bookings.loadingDate, loadingDate), eq(bookings.loadingTime, loadingTime)));
          const activeCount = slotRows.filter((r) => {
            const st = String(r.status || '').toLowerCase();
            return st !== 'cancelled' && st !== 'rejected';
          }).length;
          if (activeCount >= MAX_BOOKINGS_PER_SLOT) {
            cleanupUploadedFiles();
            return res.status(409).json({
              error: `The ${loadingTime} slot on ${loadingDate} is already fully booked. Please pick another time slot.`,
            });
          }
        }

        const pickupCheck = validateAddressField(rawPickupLocation, 'pickup', rawDeliveryLocation);
        if (!pickupCheck.valid) {
          cleanupUploadedFiles();
          return res.status(400).json({ error: pickupCheck.error });
        }
        const deliveryCheck = validateAddressField(rawDeliveryLocation, 'delivery', pickupCheck.normalized);
        if (!deliveryCheck.valid) {
          cleanupUploadedFiles();
          return res.status(400).json({ error: deliveryCheck.error });
        }

        const deliveryContactNameCheck = validateDeliveryContactName(rawDeliveryContactName);
        if (!deliveryContactNameCheck.valid) {
          cleanupUploadedFiles();
          return res.status(400).json({ error: deliveryContactNameCheck.error });
        }
        const deliveryContactPhoneCheck = validateDeliveryContactPhone(rawDeliveryContactPhone);
        if (!deliveryContactPhoneCheck.valid) {
          cleanupUploadedFiles();
          return res.status(400).json({ error: deliveryContactPhoneCheck.error });
        }
        const deliveryContactDesignationCheck = validateDeliveryContactDesignation(
          rawDeliveryContactDesignation
        );
        if (!deliveryContactDesignationCheck.valid) {
          cleanupUploadedFiles();
          return res.status(400).json({ error: deliveryContactDesignationCheck.error });
        }

        const pickupLocation = pickupCheck.normalized;
        const deliveryLocation = deliveryCheck.normalized;
        const deliveryContactName = deliveryContactNameCheck.normalized;
        const deliveryContactPhone = deliveryContactPhoneCheck.normalized;
        const deliveryContactDesignation = deliveryContactDesignationCheck.normalized || null;

        const pickupLat = req.body.pickupLat ? Number(req.body.pickupLat) : null;
        const pickupLng = req.body.pickupLng ? Number(req.body.pickupLng) : null;
        const deliveryLat = req.body.deliveryLat ? Number(req.body.deliveryLat) : null;
        const deliveryLng = req.body.deliveryLng ? Number(req.body.deliveryLng) : null;
        const estimatedDistanceKm = req.body.estimatedDistanceKm
          ? Number(req.body.estimatedDistanceKm)
          : null;
        const estimatedDurationMin = req.body.estimatedDurationMin
          ? Math.round(Number(req.body.estimatedDurationMin))
          : null;

        const todayPrefix = `BK-${getDubaiTodayIso().replace(/-/g, '')}-`;
        const existingToday = await db
          .select({ bookingRef: bookings.bookingRef })
          .from(bookings)
          .where(sql`${bookings.bookingRef} LIKE ${`${todayPrefix}%`}`);
        let seq = existingToday.length + 1;
        let bookingRef = formatBookingReference(seq);
        const existingSet = new Set(existingToday.map((r) => r.bookingRef));
        while (existingSet.has(bookingRef)) {
          seq += 1;
          bookingRef = formatBookingReference(seq);
        }

        const firstDoc = inspectedDocs[0]?.file ?? null;

        const [created] = await db
          .insert(bookings)
          .values({
            bookingRef,
            jobNumber: jobNumber || null,
            customerUserId: req.user?.id ?? null,
            customerName,
            companyName,
            email,
            phone,
            pickupLocation,
            pickupLocationName: pickupLocation,
            pickupLat: Number.isFinite(pickupLat) ? pickupLat : null,
            pickupLng: Number.isFinite(pickupLng) ? pickupLng : null,
            deliveryLocation,
            deliveryLocationName: deliveryLocation,
            deliveryLat: Number.isFinite(deliveryLat) ? deliveryLat : null,
            deliveryLng: Number.isFinite(deliveryLng) ? deliveryLng : null,
            deliveryContactName,
            deliveryContactPhone,
            deliveryContactDesignation,
            estimatedDistanceKm: Number.isFinite(estimatedDistanceKm) ? estimatedDistanceKm : null,
            estimatedDurationMin: Number.isFinite(estimatedDurationMin) ? estimatedDurationMin : null,
            containerSize,
            truckType,
            loadingDate,
            loadingTime: loadingTime || null,
            providerName: 'GMG TRANSPORT LLC',
            additionalInstructions: additionalInstructions || null,
            documentName: firstDoc ? cleanSingleLineString(path.basename(firstDoc.originalname), 255) : null,
            documentPath: firstDoc ? firstDoc.filename : null,
            status: 'pending',
          })
          .returning();

        void Promise.all([
          saveOrBumpLocation({
            name: pickupLocation,
            lat: Number.isFinite(pickupLat) ? pickupLat : null,
            lng: Number.isFinite(pickupLng) ? pickupLng : null,
          }),
          saveOrBumpLocation({
            name: deliveryLocation,
            lat: Number.isFinite(deliveryLat) ? deliveryLat : null,
            lng: Number.isFinite(deliveryLng) ? deliveryLng : null,
          }),
        ]);

        const insertedDocs =
          inspectedDocs.length > 0
            ? await db
                .insert(bookingDocuments)
                .values(
                  inspectedDocs.map((item, idx) => ({
                    bookingId: created.id,
                    originalName:
                      cleanSingleLineString(path.basename(item.file.originalname || `document-${idx + 1}`), 255) ||
                      `document-${idx + 1}`,
                    storedFilename: item.file.filename,
                    mimeType: item.detectedMime,
                    sizeBytes: item.file.size,
                    sha256: item.sha256,
                  }))
                )
                .returning()
            : [];

        const adminEmail = await getSettingValue(
          'admin_notification_email',
          getOwnerEmail()
        );

        const emailStatus = await sendBookingEmails({
          adminEmail,
          customerEmail: email,
          customerName,
          customerPhone: phone,
          companyName,
          bookingRef,
          jobNumber: jobNumber || null,
          pickupLocation,
          deliveryLocation,
          deliveryContactName,
          deliveryContactPhone,
          deliveryContactDesignation,
          containerSize,
          truckType,
          loadingDate,
          loadingTime: loadingTime || null,
          notes: additionalInstructions || null,
        }).catch((mailErr: any) => {
          console.error('[Booking] Email dispatch failed after save:', mailErr?.message || mailErr);
          return {
            ownerSent: false,
            customerSent: false,
            ownerReason: mailErr?.message || 'Email dispatch error',
            customerReason: mailErr?.message || 'Email dispatch error',
          };
        });

        const deliverySummary = formatDeliveryContactSummary(
          deliveryContactName,
          deliveryContactPhone,
          deliveryContactDesignation
        );
        await logAudit({
          actorEmail: email,
          actorRole: req.user?.role || 'guest',
          action: 'CREATE_BOOKING_REQUEST',
          entityType: 'booking',
          entityId: bookingRef,
          details: `${pickupLocation} -> ${deliveryLocation} (${containerSize})${deliverySummary ? ` [Delivery Contact: ${deliverySummary}]` : ''}${insertedDocs.length ? ` [${insertedDocs.length} doc(s)]` : ''}`,
          ipAddress: req.ip,
        });

        void syncBookingToSupabase(created);

        res.status(201).json({
          booking: { ...created, documents: insertedDocs },
          emailStatus,
          message:
            'Your truck request has been submitted for dispatch review. It is not a confirmed booking until approved by GMG TRANSPORT LLC.',
        });
      } catch (error: any) {
        cleanupUploadedFiles();
        console.error('Create booking failed:', error);
        res.status(500).json({ error: 'Unable to submit booking request. Please try again.' });
      }
    }
  );

  // Public booking status tracker by booking reference (no login required, PII omitted)
  app.get('/api/bookings/track', trackRateLimiter, async (req, res) => {
    try {
      const ref = cleanString(req.query.ref, 40).toUpperCase();
      if (!ref || !/^[A-Z0-9-]{6,40}$/.test(ref)) {
        return res.status(400).json({
          error: 'Enter a valid booking reference (for example, GMG-BK-2026-1234).',
        });
      }

      const rows = await db
        .select()
        .from(bookings)
        .where(eq(bookings.bookingRef, ref))
        .limit(1);
      const found = rows[0];
      if (!found) {
        return res.status(404).json({
          error: 'No booking found for that reference number. Please check and try again.',
        });
      }

      const linkedTrips = await db
        .select({
          tripRef: trips.tripRef,
          status: trips.status,
          scheduledDate: trips.scheduledDate,
          containerNumber: trips.containerNumber,
          updatedAt: trips.updatedAt,
          deliveredAt: trips.deliveredAt,
        })
        .from(trips)
        .where(eq(trips.bookingId, found.id))
        .limit(1);

      res.json({
        booking: {
          bookingRef: found.bookingRef,
          jobNumber: found.jobNumber,
          pickupLocation: found.pickupLocationName || found.pickupLocation,
          pickupLocationName: found.pickupLocationName || found.pickupLocation,
          deliveryLocation: found.deliveryLocationName || found.deliveryLocation,
          deliveryLocationName: found.deliveryLocationName || found.deliveryLocation,
          containerSize: found.containerSize,
          truckType: found.truckType,
          loadingDate: found.loadingDate,
          status: found.status,
          createdAt: found.createdAt,
        },
        trip: linkedTrips[0] || null,
        smtpConfigured: isSmtpConfigured(),
      });
    } catch (error) {
      console.error('Track booking failed:', error);
      res.status(500).json({ error: 'Unable to check booking status.' });
    }
  });

  // Subscribe to automatic SMTP email status updates while tracking a booking
  app.post('/api/bookings/track/alerts', trackRateLimiter, publicWriteRateLimiter, async (req, res) => {
    try {
      const ref = cleanString(req.body.bookingRef, 40).toUpperCase();
      const email = cleanString(req.body.email, 160).toLowerCase();

      if (!ref || !/^[A-Z0-9-]{6,40}$/.test(ref) || !isValidEmail(email)) {
        return res.status(400).json({
          error: 'Provide a valid booking reference and email address.',
        });
      }

      const bRows = await db
        .select()
        .from(bookings)
        .where(eq(bookings.bookingRef, ref))
        .limit(1);
      const found = bRows[0];
      if (!found) {
        return res.status(404).json({
          error: 'No booking found for that reference number.',
        });
      }

      const existingRows = await db
        .select()
        .from(bookingAlerts)
        .where(and(eq(bookingAlerts.bookingId, found.id), eq(bookingAlerts.email, email)))
        .limit(1);

      const smtpReady = isSmtpConfigured();
      const baseUrl = getAppBaseUrl(req);
      const trackingUrl = `${baseUrl}/track?ref=${encodeURIComponent(found.bookingRef)}`;

      if (existingRows[0]) {
        const sub = existingRows[0];
        if (sub.active) {
          return res.json({
            subscribed: true,
            alreadySubscribed: true,
            smtpConfigured: smtpReady,
            emailSent: false,
            message: smtpReady
              ? 'Automatic email status updates are already enabled for this email address.'
              : 'Email alert preference is already saved. Automatic emails will be dispatched once SMTP is configured by the administrator.',
          });
        }

        const newToken = crypto.randomBytes(24).toString('hex');
        const [reactivatedAlert] = await db
          .update(bookingAlerts)
          .set({ active: true, unsubscribeToken: newToken })
          .where(eq(bookingAlerts.id, sub.id))
          .returning();
        if (reactivatedAlert) void syncBookingAlertToSupabase(reactivatedAlert);

        const mailResult = await sendBookingAlertSubscribedEmail({
          email,
          bookingRef: found.bookingRef,
          currentStatus: found.status,
          pickupLocation: found.pickupLocationName || found.pickupLocation,
          deliveryLocation: found.deliveryLocationName || found.deliveryLocation,
          trackingUrl,
          unsubscribeUrl: `${baseUrl}/api/bookings/track/unsubscribe?token=${encodeURIComponent(
            newToken
          )}`,
        });

        await logAudit({
          actorEmail: email,
          actorRole: 'guest',
          action: 'REACTIVATE_BOOKING_ALERTS',
          entityType: 'booking',
          entityId: found.bookingRef,
          ipAddress: req.ip,
        });

        return res.json({
          subscribed: true,
          alreadySubscribed: false,
          smtpConfigured: smtpReady,
          emailSent: mailResult.sent,
          message: mailResult.sent
            ? 'Automatic email status updates enabled. A confirmation email has been sent.'
            : smtpReady
            ? 'Alert subscription saved, though the confirmation email could not be delivered right now.'
            : 'Alert preference saved. Automatic email updates will send once SMTP credentials are configured on the server.',
        });
      }

      const unsubscribeToken = crypto.randomBytes(24).toString('hex');
      const [createdAlert] = await db
        .insert(bookingAlerts)
        .values({
          bookingId: found.id,
          bookingRef: found.bookingRef,
          email,
          active: true,
          unsubscribeToken,
          lastNotifiedStatus: found.status,
        })
        .returning();
      if (createdAlert) void syncBookingAlertToSupabase(createdAlert);

      const mailResult = await sendBookingAlertSubscribedEmail({
        email,
        bookingRef: found.bookingRef,
        currentStatus: found.status,
        pickupLocation: found.pickupLocationName || found.pickupLocation,
        deliveryLocation: found.deliveryLocationName || found.deliveryLocation,
        trackingUrl,
        unsubscribeUrl: `${baseUrl}/api/bookings/track/unsubscribe?token=${encodeURIComponent(
          unsubscribeToken
        )}`,
      });

      await logAudit({
        actorEmail: email,
        actorRole: 'guest',
        action: 'SUBSCRIBE_BOOKING_ALERTS',
        entityType: 'booking',
        entityId: found.bookingRef,
        ipAddress: req.ip,
      });

      res.status(201).json({
        subscribed: true,
        alreadySubscribed: false,
        smtpConfigured: smtpReady,
        emailSent: mailResult.sent,
        message: mailResult.sent
          ? 'Automatic email status updates enabled. A confirmation email has been sent.'
          : smtpReady
          ? 'Alert subscription saved, though the confirmation email could not be delivered right now.'
          : 'Alert preference saved. Automatic email updates will send once SMTP credentials are configured on the server.',
      });
    } catch (error) {
      console.error('Subscribe booking alert failed:', error);
      res.status(500).json({ error: 'Unable to enable email updates right now.' });
    }
  });

  // One-click unsubscribe from booking tracking email alerts
  app.get('/api/bookings/track/unsubscribe', async (req, res) => {
    try {
      const token = cleanString(req.query.token, 128);
      if (!/^[a-f0-9]{32,128}$/i.test(token)) {
        return res
          .status(400)
          .type('html')
          .send(
            '<!doctype html><html><body style="font-family:sans-serif;padding:40px;color:#10243A"><h2>Invalid Unsubscribe Link</h2><p>This alert unsubscribe link is invalid or incomplete.</p></body></html>'
          );
      }

      const rows = await db
        .select()
        .from(bookingAlerts)
        .where(eq(bookingAlerts.unsubscribeToken, token))
        .limit(1);
      const sub = rows[0];
      if (!sub) {
        return res
          .status(404)
          .type('html')
          .send(
            '<!doctype html><html><body style="font-family:sans-serif;padding:40px;color:#10243A"><h2>Subscription Not Found</h2><p>No active booking alert was found for this link.</p></body></html>'
          );
      }

      const [unsubAlert] = await db
        .update(bookingAlerts)
        .set({ active: false })
        .where(eq(bookingAlerts.id, sub.id))
        .returning();
      if (unsubAlert) void syncBookingAlertToSupabase(unsubAlert);

      return res
        .status(200)
        .type('html')
        .send(
          '<!doctype html><html><body style="font-family:sans-serif;padding:40px;color:#10243A"><h2>Unsubscribed from Booking Status Alerts</h2><p>You will no longer receive automatic email updates for this booking reference from GMG TRANSPORT LLC.</p><p><a href="/track" style="color:#10243A;font-weight:600">Return to Shipment Tracker</a></p></body></html>'
        );
    } catch (error) {
      console.error('Unsubscribe alert error:', error);
      return res
        .status(500)
        .type('html')
        .send(
          '<!doctype html><html><body style="font-family:sans-serif;padding:40px;color:#10243A"><h2>Error</h2><p>Unable to process unsubscribe request right now.</p></body></html>'
        );
    }
  });

  // Public quote request & contact enquiry
  app.post('/api/enquiries', publicWriteRateLimiter, verifyTurnstile, async (req, res) => {
    try {
      await ensureInitialSeed();
      const enquiryType =
        req.body.enquiryType === 'Quote Request' ? 'Quote Request' : 'Contact Enquiry';
      const rawInputName = cleanString(req.body.name, 120);
      const name = cleanRepeatedSurname(rawInputName) || rawInputName;
      const companyName = cleanString(req.body.companyName, 160);
      const email = cleanString(req.body.email, 160).toLowerCase();
      const phone = cleanString(req.body.phone, 40);
      const serviceType = cleanString(req.body.serviceType, 120);
      let pickupLocation = cleanString(req.body.pickupLocationName || req.body.pickupLocation, 250);
      let deliveryLocation = cleanString(req.body.deliveryLocationName || req.body.deliveryLocation, 250);
      const pickupLatRaw = req.body.pickupLat !== undefined && req.body.pickupLat !== null && req.body.pickupLat !== '' ? Number(req.body.pickupLat) : null;
      const pickupLngRaw = req.body.pickupLng !== undefined && req.body.pickupLng !== null && req.body.pickupLng !== '' ? Number(req.body.pickupLng) : null;
      const deliveryLatRaw = req.body.deliveryLat !== undefined && req.body.deliveryLat !== null && req.body.deliveryLat !== '' ? Number(req.body.deliveryLat) : null;
      const deliveryLngRaw = req.body.deliveryLng !== undefined && req.body.deliveryLng !== null && req.body.deliveryLng !== '' ? Number(req.body.deliveryLng) : null;
      const pickupLat = pickupLatRaw !== null && Number.isFinite(pickupLatRaw) ? pickupLatRaw : null;
      const pickupLng = pickupLngRaw !== null && Number.isFinite(pickupLngRaw) ? pickupLngRaw : null;
      const deliveryLat = deliveryLatRaw !== null && Number.isFinite(deliveryLatRaw) ? deliveryLatRaw : null;
      const deliveryLng = deliveryLngRaw !== null && Number.isFinite(deliveryLngRaw) ? deliveryLngRaw : null;
      let containerSize = cleanString(req.body.containerSize, 80);
      const rawDimensions = cleanString(req.body.containerDimensions, 80);
      const rawCount = req.body.containerCount;
      const rawPreferredDate = cleanString(req.body.preferredDate, 20);
      const message = cleanString(req.body.message, 2000);

      if (!name || !isValidEmail(email) || !phone || !message) {
        return res.status(400).json({
          error: 'Please provide your name, valid email, phone number, and details.',
        });
      }

      let containerCount: number | null = null;
      if (rawCount !== undefined && rawCount !== null && String(rawCount).trim() !== '') {
        const countCheck = validateContainerCount(rawCount);
        if (!countCheck.valid) {
          return res.status(400).json({ error: countCheck.error });
        }
        containerCount = countCheck.count;
      } else if (enquiryType === 'Quote Request') {
        containerCount = 1;
      }

      let preferredDate: string | null = null;
      if (rawPreferredDate) {
        const dateCheck = validatePreferredDate(rawPreferredDate);
        if (!dateCheck.valid) {
          return res.status(400).json({ error: dateCheck.error });
        }
        preferredDate = dateCheck.normalized;
      }

      if (enquiryType === 'Quote Request') {
        const pickupCheck = validateAddressField(pickupLocation, 'pickup', deliveryLocation);
        if (!pickupCheck.valid) {
          return res.status(400).json({ error: pickupCheck.error });
        }
        const deliveryCheck = validateAddressField(deliveryLocation, 'delivery', pickupCheck.normalized);
        if (!deliveryCheck.valid) {
          return res.status(400).json({ error: deliveryCheck.error });
        }
        pickupLocation = pickupCheck.normalized;
        deliveryLocation = deliveryCheck.normalized;

        if (rawDimensions) {
          const baseSize = containerSize.startsWith('20ft')
            ? '20ft'
            : containerSize.toLowerCase().includes('flatbed')
            ? 'Flatbed'
            : '40ft';
          const dimsCheck = validateContainerDimensions(rawDimensions, baseSize);
          if (!dimsCheck.valid) {
            return res.status(400).json({ error: dimsCheck.error });
          }
          if (!containerSize.includes(dimsCheck.normalized)) {
            containerSize = `${baseSize} (${dimsCheck.normalized})`.slice(0, 80);
          }
        }
      }

      const [created] = await db
        .insert(enquiries)
        .values({
          enquiryType,
          name,
          companyName: companyName || null,
          email,
          phone,
          serviceType: serviceType || null,
          pickupLocation: pickupLocation || null,
          pickupLocationName: pickupLocation || null,
          pickupLat,
          pickupLng,
          deliveryLocation: deliveryLocation || null,
          deliveryLocationName: deliveryLocation || null,
          deliveryLat,
          deliveryLng,
          containerSize: containerSize || null,
          containerCount,
          preferredDate,
          message,
          status: 'New',
        })
        .returning();

      if (pickupLocation && pickupLocation.length >= 3) {
        void saveOrBumpLocation({ name: pickupLocation, lat: pickupLat, lng: pickupLng });
      }
      if (deliveryLocation && deliveryLocation.length >= 3) {
        void saveOrBumpLocation({ name: deliveryLocation, lat: deliveryLat, lng: deliveryLng });
      }

      const adminEmail = await getSettingValue(
        'admin_notification_email',
        getOwnerEmail()
      );
      const contentRows = await db
        .select()
        .from(siteContent)
        .where(inArray(siteContent.key, ['contact_phone', 'contact_email', 'office_address']));
      const contentByKey = new Map(contentRows.map((r) => [r.key, r.value]));
      const companyPhone = contentByKey.get('contact_phone') || '+971 50 272 8715';
      const companyEmail = contentByKey.get('contact_email') || adminEmail;
      const companyAddress =
        contentByKey.get('office_address') || 'Dubai, United Arab Emirates';

      const emailPayload = {
        enquiryType,
        name,
        companyName: companyName || null,
        email,
        phone,
        serviceType: serviceType || null,
        pickupLocation: pickupLocation || null,
        deliveryLocation: deliveryLocation || null,
        containerSize: containerSize || null,
        containerCount,
        preferredDate,
        message,
      };

      const autoEval = evaluateAutoReplyCandidate({
        from: `${name} <${email}>`,
        mode: 'website_form',
      });

      let autoReplySent = false;
      let autoReplySkippedReason: string | null = null;
      let autoReplyDedupeKey: string | null = null;

      if (!autoEval.shouldReply) {
        autoReplySkippedReason = autoEval.skipReason || 'automated_sender';
        await db
          .insert(autoRepliedInquiries)
          .values({
            dedupeKey: `web-skip:${created.id}`,
            channel: 'website_form',
            senderEmail: autoEval.recipientEmail || email,
            senderName: name,
            externalMessageId: `enquiry-${created.id}`,
            subject: enquiryType,
            status: 'skipped',
            skipReason: autoEval.skipDetail || autoReplySkippedReason,
          })
          .onConflictDoNothing();
      } else {
        const rawSubId = cleanSingleLineString(req.body.submissionId, 80);
        const dedupeWindowKey = rawSubId
          ? `web-sub:${autoEval.recipientEmail}:${sha256Hex(rawSubId).slice(0, 32)}`
          : `web-window:${autoEval.recipientEmail}:${sha256Hex(
              `${enquiryType}|${message}`
            ).slice(0, 24)}:${Math.floor(Date.now() / 15000)}`;
        const reserved = await db
          .insert(autoRepliedInquiries)
          .values({
            dedupeKey: dedupeWindowKey,
            channel: 'website_form',
            senderEmail: autoEval.recipientEmail,
            senderName: name,
            externalMessageId: `enquiry-${created.id}`,
            subject: enquiryType,
            status: 'reserved',
          })
          .onConflictDoNothing()
          .returning();

        if (reserved.length === 0) {
          autoReplySkippedReason = 'already_replied';
        } else {
          autoReplyDedupeKey = dedupeWindowKey;
        }
      }

      const [companyEmailRes, autoReplyRes] = await Promise.all([
        sendEnquiryNotification({
          ...emailPayload,
          adminEmail,
        }),
        autoReplyDedupeKey
          ? sendEnquiryAutoReply({
              ...emailPayload,
              email: autoEval.recipientEmail,
              companyPhone,
              companyEmail,
              companyAddress,
            })
          : Promise.resolve({ sent: false, reason: autoReplySkippedReason || 'skipped' }),
      ]);

      autoReplySent = Boolean(autoReplyRes.sent);

      if (autoReplyDedupeKey) {
        await db
          .update(autoRepliedInquiries)
          .set({
            status: autoReplySent ? 'sent' : 'failed',
            skipReason: autoReplySent ? null : autoReplyRes.reason || 'Email delivery failed.',
          })
          .where(eq(autoRepliedInquiries.dedupeKey, autoReplyDedupeKey));
      }

      void syncEnquiryToSupabase(created);

      res.status(201).json({
        enquiry: created,
        autoReplySent,
        autoReplySkippedReason,
        autoReplyError: autoReplySent ? null : autoReplyRes.reason || null,
        autoReplyRecipient: autoEval.shouldReply ? autoEval.recipientEmail : null,
        companyNotified: Boolean(companyEmailRes.sent),
        message: autoReplySent
          ? 'Thank you. Your enquiry has been received and a confirmation email has been sent to you.'
          : 'Thank you. Our UAE operations team has received your enquiry.',
      });
    } catch (error) {
      console.error('Create enquiry failed:', error);
      res.status(500).json({ error: 'Unable to submit enquiry.' });
    }
  });

  // Automated Inbound Business Email Auto-Reply Webhook (any sender email -> exact existing enquiry confirmation)
  app.post('/api/enquiries/inbound-email', publicWriteRateLimiter, optionalAuth, async (req: AuthRequest, res) => {
    try {
      await ensureInitialSeed();
      const configuredSecret = (process.env.INBOUND_EMAIL_WEBHOOK_SECRET || '').trim();
      const providedSecret =
        cleanSingleLineString(req.headers['x-webhook-secret'], 256) ||
        cleanSingleLineString(extractToken(req), 256);

      const isAdminCaller = isOwnerUser(req.user);
      const isWebhookAuthorized =
        Boolean(configuredSecret) &&
        Boolean(providedSecret) &&
        constantTimeEqualStrings(providedSecret, configuredSecret);

      if (!isAdminCaller && !isWebhookAuthorized) {
        return res.status(401).json({
          error: 'Unauthorized. Provide an authenticated Admin session or valid x-webhook-secret.',
        });
      }

      const rawFrom = cleanSingleLineString(req.body?.from || req.body?.sender, 250);
      const rawReplyTo = cleanSingleLineString(req.body?.replyTo || req.body?.['reply-to'], 250);
      const rawTo = cleanSingleLineString(req.body?.to || req.body?.recipient, 250);
      const rawSubject = cleanSingleLineString(req.body?.subject, 300) || '(No Subject)';
      const rawMessageId = cleanSingleLineString(
        req.body?.messageId || req.body?.['message-id'] || req.body?.id,
        240
      );
      const rawThreadId = cleanSingleLineString(req.body?.threadId || req.body?.thread_id, 200);
      const rawBodyText =
        cleanString(req.body?.text || req.body?.bodyText || req.body?.body, 2000) ||
        rawSubject;

      const rawHeaders =
        req.body?.headers && typeof req.body.headers === 'object' ? req.body.headers : {};
      const readHeader = (name: string) => {
        const direct = rawHeaders[name] ?? rawHeaders[name.toLowerCase()];
        if (direct !== undefined && direct !== null) return cleanSingleLineString(direct, 250);
        const matchKey = Object.keys(rawHeaders).find(
          (k) => k.toLowerCase() === name.toLowerCase()
        );
        return matchKey ? cleanSingleLineString(rawHeaders[matchKey], 250) : '';
      };

      const adminEmail = await getSettingValue('admin_notification_email', getOwnerEmail());
      const contentRows = await db
        .select()
        .from(siteContent)
        .where(inArray(siteContent.key, ['contact_phone', 'contact_email', 'office_address']));
      const contentByKey = new Map(contentRows.map((r) => [r.key, r.value]));
      const companyPhone = contentByKey.get('contact_phone') || '+971 50 2728715';
      const companyEmail = contentByKey.get('contact_email') || 'karansinghgmtpt@gmail.com';
      const companyAddress =
        contentByKey.get('office_address') || 'Dubai, United Arab Emirates';

      const toEmail = extractEmailAddress(rawTo);
      const receivingMailboxes = [
        toEmail,
        companyEmail,
        adminEmail,
        'karansinghgmtpt@gmail.com',
        process.env.SMTP_USER,
        process.env.SMTP_FROM,
        process.env.RESEND_FROM,
      ].filter(Boolean);

      const evalResult = evaluateAutoReplyCandidate({
        from: rawFrom,
        replyTo: rawReplyTo,
        subject: rawSubject,
        headers: {
          autoSubmitted: readHeader('Auto-Submitted') || cleanSingleLineString(req.body?.autoSubmitted, 100),
          precedence: readHeader('Precedence') || cleanSingleLineString(req.body?.precedence, 100),
          xAutoreply: readHeader('X-Autoreply') || cleanSingleLineString(req.body?.xAutoreply, 100),
          xAutorespond: readHeader('X-Autorespond') || cleanSingleLineString(req.body?.xAutorespond, 100),
          xAutoResponseSuppress:
            readHeader('X-Auto-Response-Suppress') ||
            cleanSingleLineString(req.body?.xAutoResponseSuppress, 100),
          listId: readHeader('List-Id') || cleanSingleLineString(req.body?.listId, 160),
          listUnsubscribe:
            readHeader('List-Unsubscribe') || cleanSingleLineString(req.body?.listUnsubscribe, 200),
          returnPath: readHeader('Return-Path') || cleanSingleLineString(req.body?.returnPath, 160),
        },
        receivingMailboxEmails: receivingMailboxes,
        mode: 'inbound_email',
      });

      if (!evalResult.shouldReply) {
        const skipKey = rawMessageId
          ? `inbound-skip:${sha256Hex(rawMessageId).slice(0, 32)}`
          : `inbound-skip:${sha256Hex(`${rawFrom}|${rawSubject}|${Date.now()}`).slice(0, 32)}`;
        await db
          .insert(autoRepliedInquiries)
          .values({
            dedupeKey: skipKey,
            channel: 'inbound_webhook',
            senderEmail: evalResult.recipientEmail || cleanSingleLineString(rawFrom, 160) || 'unknown',
            senderName: evalResult.recipientName,
            externalMessageId: rawMessageId || null,
            threadId: rawThreadId || null,
            subject: rawSubject,
            status: 'skipped',
            skipReason: evalResult.skipDetail || evalResult.skipReason || 'skipped',
          })
          .onConflictDoNothing();

        return res.status(200).json({
          ok: true,
          status: 'skipped',
          reason: evalResult.skipReason,
          detail: evalResult.skipDetail,
          recipientEmail: evalResult.recipientEmail || null,
        });
      }

      const candidateKeys: string[] = [];
      if (rawMessageId) {
        candidateKeys.push(`inbound-msg:${sha256Hex(rawMessageId).slice(0, 40)}`);
      }
      if (rawThreadId) {
        candidateKeys.push(
          `inbound-thread:${sha256Hex(`${rawThreadId}|${evalResult.recipientEmail}`).slice(0, 40)}`
        );
      } else {
        candidateKeys.push(
          `inbound-conv:${evalResult.recipientEmail}:${sha256Hex(normalizeConversationSubject(rawSubject)).slice(0, 32)}`
        );
      }

      const existing = await db
        .select({ id: autoRepliedInquiries.id, status: autoRepliedInquiries.status })
        .from(autoRepliedInquiries)
        .where(
          and(
            inArray(autoRepliedInquiries.dedupeKey, candidateKeys),
            inArray(autoRepliedInquiries.status, ['reserved', 'sent'])
          )
        )
        .limit(1);

      if (existing.length > 0) {
        return res.status(200).json({
          ok: true,
          status: 'skipped',
          reason: 'already_replied',
          detail: 'An automatic confirmation reply has already been sent for this inquiry.',
          recipientEmail: evalResult.recipientEmail,
        });
      }

      const primaryKey = candidateKeys[0];
      const insertedLocks: string[] = [];
      let conflictHit = false;
      for (const key of candidateKeys) {
        const lockRows = await db
          .insert(autoRepliedInquiries)
          .values({
            dedupeKey: key,
            channel: 'inbound_webhook',
            senderEmail: evalResult.recipientEmail,
            senderName: evalResult.recipientName,
            externalMessageId: rawMessageId || null,
            threadId: rawThreadId || null,
            subject: rawSubject,
            status: 'reserved',
          })
          .onConflictDoNothing()
          .returning({ dedupeKey: autoRepliedInquiries.dedupeKey });
        if (lockRows.length === 0) {
          conflictHit = true;
          break;
        }
        insertedLocks.push(lockRows[0].dedupeKey);
      }

      if (conflictHit) {
        if (insertedLocks.length > 0) {
          await db
            .delete(autoRepliedInquiries)
            .where(inArray(autoRepliedInquiries.dedupeKey, insertedLocks));
        }
        return res.status(200).json({
          ok: true,
          status: 'skipped',
          reason: 'already_replied',
          detail: 'An automatic confirmation reply has already been sent for this inquiry.',
          recipientEmail: evalResult.recipientEmail,
        });
      }

      const senderName = evalResult.recipientName || extractDisplayName(rawFrom) || 'Customer';
      const [createdEnquiry] = await db
        .insert(enquiries)
        .values({
          enquiryType: 'Email Enquiry',
          name: senderName,
          email: evalResult.recipientEmail,
          phone: 'Via Email',
          message: `[Subject: ${rawSubject}]\n\n${rawBodyText}`.slice(0, 2000),
          status: 'New',
        })
        .returning();
      void syncEnquiryToSupabase(createdEnquiry);

      const content = buildInboxEmailAutoReplyContent({
        senderName,
        senderEmail: evalResult.recipientEmail,
        originalSubject: rawSubject,
        originalMessage: rawBodyText,
        companyPhone,
        companyEmail,
        companyAddress,
      });

      const sendResult = await sendInboxEmailAutoReply({
        senderName,
        senderEmail: evalResult.recipientEmail,
        originalSubject: rawSubject,
        originalMessage: rawBodyText,
        companyPhone,
        companyEmail,
        companyAddress,
        inReplyTo: rawMessageId || null,
        flow: 'INBOUND_EMAIL_AUTOREPLY',
      });

      await db
        .update(autoRepliedInquiries)
        .set({
          status: sendResult.sent ? 'sent' : 'failed',
          skipReason: sendResult.sent ? null : sendResult.reason || 'Email transport unavailable',
        })
        .where(inArray(autoRepliedInquiries.dedupeKey, candidateKeys));

      await logAudit({
        actorEmail: evalResult.recipientEmail,
        actorRole: 'automation',
        action: sendResult.sent ? 'INBOUND_EMAIL_AUTOREPLY_SENT' : 'INBOUND_EMAIL_AUTOREPLY_FAILED',
        entityType: 'enquiry',
        entityId: String(createdEnquiry.id),
        details: `To=${evalResult.recipientEmail} | Subject=${rawSubject.slice(0, 120)} | Key=${primaryKey}`,
        ipAddress: req.ip,
      });

      return res.status(200).json({
        ok: true,
        status: sendResult.sent ? 'sent' : 'failed',
        sent: sendResult.sent,
        recipientEmail: evalResult.recipientEmail,
        recipientName: senderName,
        subject: content.subject,
        text: content.text,
        enquiryId: createdEnquiry.id,
        reason: sendResult.sent ? undefined : sendResult.reason,
      });
    } catch (error) {
      console.error('Inbound email auto-reply failed:', error);
      res.status(500).json({ error: 'Unable to process inbound email auto-reply.' });
    }
  });

  // Google Cloud Pub/Sub Push Webhook for real-time Gmail inbox notifications (Option A)
  app.post('/api/webhooks/gmail-pubsub', publicWriteRateLimiter, async (req, res) => {
    try {
      const expectedToken = getPubSubWebhookToken();
      if (expectedToken) {
        const queryToken = cleanSingleLineString(req.query?.token, 256);
        const headerToken = cleanSingleLineString(extractToken(req), 256);
        const provided = queryToken || headerToken;
        if (!provided || !constantTimeEqualStrings(provided, expectedToken)) {
          return res.status(401).json({ error: 'Invalid Pub/Sub webhook verification token.' });
        }
      }
      const summary = await handleGmailPubSubPush(req.body);
      return res.status(200).json({ ok: true, ...summary });
    } catch (error: any) {
      console.error('Gmail Pub/Sub push handler error:', error?.message || error);
      return res.status(200).json({ ok: false, error: 'Pub/Sub processing error logged.' });
    }
  });

  // Gmail Inbox Auto-Reply Sweep Preparation & Completion (for connected Dispatch Gmail mailbox)
  app.post('/api/gmail/auto-reply/prepare', publicWriteRateLimiter, optionalAuth, async (req: AuthRequest, res) => {
    try {
      await ensureInitialSeed();
      const gmailToken =
        typeof req.headers['x-gmail-access-token'] === 'string'
          ? req.headers['x-gmail-access-token'].trim()
          : '';
      let verifiedMailboxEmail = '';
      if (gmailToken && gmailToken.length >= 20) {
        const profileRes = await fetch('https://gmail.googleapis.com/gmail/v1/users/me/profile', {
          headers: { Authorization: `Bearer ${gmailToken}` },
        }).catch(() => null);
        if (profileRes && profileRes.ok) {
          const profileJson = (await profileRes.json().catch(() => ({}))) as { emailAddress?: string };
          verifiedMailboxEmail = extractEmailAddress(profileJson.emailAddress || '');
        }
      }

      const isAdminCaller = isOwnerUser(req.user);
      if (!isAdminCaller && !verifiedMailboxEmail) {
        return res.status(401).json({
          error: 'Sign in with Gmail or Admin Portal to run automated inbox replies.',
        });
      }

      const adminEmail = await getSettingValue('admin_notification_email', getOwnerEmail());
      const contentRows = await db
        .select()
        .from(siteContent)
        .where(inArray(siteContent.key, ['contact_phone', 'contact_email', 'office_address']));
      const contentByKey = new Map(contentRows.map((r) => [r.key, r.value]));
      const companyPhone = contentByKey.get('contact_phone') || '+971 50 2728715';
      const companyEmail = contentByKey.get('contact_email') || 'karansinghgmtpt@gmail.com';
      const companyAddress =
        contentByKey.get('office_address') || 'Dubai, United Arab Emirates';

      if (!isAdminCaller && verifiedMailboxEmail) {
        const authorizedEmails = new Set(
          [
            ...(await getAuthorizedAdminEmails()),
            extractEmailAddress(companyEmail),
            extractEmailAddress(adminEmail),
          ].filter(Boolean)
        );
        if (!authorizedEmails.has(verifiedMailboxEmail)) {
          return res.status(403).json({
            error: 'Connected Gmail mailbox is not authorized for GMG Transport auto-replies.',
          });
        }
      }

      const rawMessages = Array.isArray(req.body?.messages) ? req.body.messages.slice(0, 25) : [];
      const receivingMailbox =
        verifiedMailboxEmail || extractEmailAddress(req.body?.mailboxEmail || companyEmail);

      const approved: Array<{
        messageId: string;
        threadId: string;
        messageIdHeader?: string;
        to: string;
        recipientName: string;
        subject: string;
        text: string;
        html: string;
        dedupeKeys: string[];
        originalSubject: string;
        bodyPreview: string;
      }> = [];
      const skipped: Array<{
        messageId: string;
        senderEmail: string;
        reason: string;
        detail: string;
      }> = [];

      for (const rawMsg of rawMessages) {
        const msgId = cleanSingleLineString(rawMsg?.id, 160);
        const threadId = cleanSingleLineString(rawMsg?.threadId, 160);
        if (!msgId) continue;

        const evalResult = evaluateAutoReplyCandidate({
          from: cleanSingleLineString(rawMsg?.from, 250),
          replyTo: cleanSingleLineString(rawMsg?.replyTo, 250),
          subject: cleanSingleLineString(rawMsg?.subject, 300),
          headers: {
            autoSubmitted: cleanSingleLineString(rawMsg?.autoSubmitted, 100),
            precedence: cleanSingleLineString(rawMsg?.precedence, 100),
            xAutoreply: cleanSingleLineString(rawMsg?.xAutoreply, 100),
            xAutorespond: cleanSingleLineString(rawMsg?.xAutorespond, 100),
            xAutoResponseSuppress: cleanSingleLineString(rawMsg?.xAutoResponseSuppress, 100),
            listId: cleanSingleLineString(rawMsg?.listId, 160),
            listUnsubscribe: cleanSingleLineString(rawMsg?.listUnsubscribe, 200),
            returnPath: cleanSingleLineString(rawMsg?.returnPath, 160),
          },
          receivingMailboxEmails: [
            receivingMailbox,
            companyEmail,
            adminEmail,
            'karansinghgmtpt@gmail.com',
            process.env.SMTP_USER,
            process.env.SMTP_FROM,
            process.env.RESEND_FROM,
          ],
          mode: 'inbound_email',
        });

        const origSubject = cleanSingleLineString(rawMsg?.subject, 300) || '(No Subject)';

        if (!evalResult.shouldReply) {
          await db
            .insert(autoRepliedInquiries)
            .values({
              dedupeKey: `gmail-skip:${msgId}`,
              channel: 'gmail_inbox',
              senderEmail: evalResult.recipientEmail || cleanSingleLineString(rawMsg?.from, 160) || 'unknown',
              senderName: evalResult.recipientName,
              externalMessageId: msgId,
              threadId: threadId || null,
              subject: origSubject,
              status: 'skipped',
              skipReason: evalResult.skipDetail || evalResult.skipReason || 'skipped',
            })
            .onConflictDoNothing();

          skipped.push({
            messageId: msgId,
            senderEmail: evalResult.recipientEmail,
            reason: evalResult.skipReason || 'skipped',
            detail: evalResult.skipDetail || 'Skipped automated or invalid sender.',
          });
          continue;
        }

        const dedupeKeys = [`gmail-msg:${msgId}`];
        if (threadId) {
          dedupeKeys.push(
            `gmail-thread:${sha256Hex(`${threadId}|${evalResult.recipientEmail}`).slice(0, 40)}`
          );
        } else {
          dedupeKeys.push(
            `gmail-conv:${sha256Hex(`${evalResult.recipientEmail}|${normalizeConversationSubject(origSubject)}`).slice(0, 40)}`
          );
        }

        const existing = await db
          .select({ id: autoRepliedInquiries.id })
          .from(autoRepliedInquiries)
          .where(
            and(
              inArray(autoRepliedInquiries.dedupeKey, dedupeKeys),
              inArray(autoRepliedInquiries.status, ['reserved', 'sent'])
            )
          )
          .limit(1);

        if (existing.length > 0) {
          skipped.push({
            messageId: msgId,
            senderEmail: evalResult.recipientEmail,
            reason: 'already_replied',
            detail: 'Already replied to this inquiry/thread.',
          });
          continue;
        }

        const insertedLocks: string[] = [];
        let conflictHit = false;
        for (const key of dedupeKeys) {
          const lockRows = await db
            .insert(autoRepliedInquiries)
            .values({
              dedupeKey: key,
              channel: 'gmail_inbox',
              senderEmail: evalResult.recipientEmail,
              senderName: evalResult.recipientName,
              externalMessageId: msgId,
              threadId: threadId || null,
              subject: origSubject,
              status: 'reserved',
            })
            .onConflictDoNothing()
            .returning({ dedupeKey: autoRepliedInquiries.dedupeKey });
          if (lockRows.length === 0) {
            conflictHit = true;
            break;
          }
          insertedLocks.push(lockRows[0].dedupeKey);
        }

        if (conflictHit) {
          if (insertedLocks.length > 0) {
            await db
              .delete(autoRepliedInquiries)
              .where(inArray(autoRepliedInquiries.dedupeKey, insertedLocks));
          }
          skipped.push({
            messageId: msgId,
            senderEmail: evalResult.recipientEmail,
            reason: 'already_replied',
            detail: 'Already replied to this inquiry/thread.',
          });
          continue;
        }

        const preview = cleanString(rawMsg?.bodyText || rawMsg?.snippet || origSubject, 300);
        const content = buildInboxEmailAutoReplyContent({
          senderName: evalResult.recipientName,
          senderEmail: evalResult.recipientEmail,
          originalSubject: origSubject,
          originalMessage: preview,
          companyPhone,
          companyEmail,
          companyAddress,
        });

        approved.push({
          messageId: msgId,
          threadId,
          messageIdHeader: cleanSingleLineString(rawMsg?.messageIdHeader, 240) || undefined,
          to: evalResult.recipientEmail,
          recipientName: evalResult.recipientName,
          subject: content.subject,
          text: content.text,
          html: content.html,
          dedupeKeys,
          originalSubject: origSubject,
          bodyPreview: preview,
        });
      }

      res.json({ approved, skipped });
    } catch (error) {
      console.error('Gmail auto-reply prepare failed:', error);
      res.status(500).json({ error: 'Unable to evaluate Gmail messages for auto-reply.' });
    }
  });

  app.post('/api/gmail/auto-reply/complete', publicWriteRateLimiter, optionalAuth, async (req: AuthRequest, res) => {
    try {
      const gmailToken =
        typeof req.headers['x-gmail-access-token'] === 'string'
          ? req.headers['x-gmail-access-token'].trim()
          : '';
      let verifiedMailboxEmail = '';
      if (gmailToken && gmailToken.length >= 20) {
        const profileRes = await fetch('https://gmail.googleapis.com/gmail/v1/users/me/profile', {
          headers: { Authorization: `Bearer ${gmailToken}` },
        }).catch(() => null);
        if (profileRes && profileRes.ok) {
          const profileJson = (await profileRes.json().catch(() => ({}))) as { emailAddress?: string };
          verifiedMailboxEmail = extractEmailAddress(profileJson.emailAddress || '');
        }
      }
      if (!isOwnerUser(req.user) && !verifiedMailboxEmail) {
        return res.status(401).json({ error: 'Unauthorized.' });
      }

      const dedupeKeys = Array.isArray(req.body?.dedupeKeys)
        ? req.body.dedupeKeys.map((k: unknown) => cleanSingleLineString(k, 160)).filter(Boolean)
        : [];
      const status = req.body?.status === 'sent' ? 'sent' : req.body?.status === 'skipped' ? 'skipped' : 'failed';
      const skipReason = cleanSingleLineString(req.body?.skipReason, 240) || null;
      const recipientEmail = extractEmailAddress(req.body?.to);
      const recipientName = cleanSingleLineString(req.body?.recipientName, 120) || 'Customer';
      const originalSubject = cleanSingleLineString(req.body?.originalSubject, 300) || '(No Subject)';
      const bodyPreview = cleanString(req.body?.bodyPreview, 1500);

      if (dedupeKeys.length > 0) {
        if (status === 'failed' && req.body?.releaseLock === true) {
          await db
            .delete(autoRepliedInquiries)
            .where(inArray(autoRepliedInquiries.dedupeKey, dedupeKeys));
        } else {
          await db
            .update(autoRepliedInquiries)
            .set({ status, skipReason })
            .where(inArray(autoRepliedInquiries.dedupeKey, dedupeKeys));
        }
      }

      if (status === 'sent' && recipientEmail) {
        const [createdEnquiry] = await db
          .insert(enquiries)
          .values({
            enquiryType: 'Email Enquiry',
            name: recipientName,
            email: recipientEmail,
            phone: 'Via Gmail',
            message: `[Subject: ${originalSubject}]\n\n${bodyPreview}`.slice(0, 2000),
            status: 'New',
          })
          .returning();
        void syncEnquiryToSupabase(createdEnquiry);

        await logAudit({
          actorEmail: recipientEmail,
          actorRole: 'automation',
          action: 'GMAIL_INBOX_AUTOREPLY_SENT',
          entityType: 'enquiry',
          entityId: String(createdEnquiry.id),
          details: `Mailbox=${verifiedMailboxEmail || 'admin'} | To=${recipientEmail} | Subject=${originalSubject.slice(0, 120)}`,
          ipAddress: req.ip,
        });
      }

      res.json({ ok: true });
    } catch (error) {
      console.error('Gmail auto-reply complete failed:', error);
      res.status(500).json({ error: 'Unable to record Gmail auto-reply status.' });
    }
  });

  // Server-side Rate Inquiry Assistant (Rate Card 2026 + optional Gemini multilingual synthesis)
  app.post(
    '/api/rate-inquiry/ai-draft',
    publicWriteRateLimiter,
    optionalAuth,
    async (req: AuthRequest, res) => {
      try {
        const isAdminSession = isOwnerUser(req.user);
        const gmailToken =
          typeof req.headers['x-gmail-access-token'] === 'string'
            ? req.headers['x-gmail-access-token'].trim()
            : '';

        if (!isAdminSession) {
          if (!gmailToken || gmailToken.length < 20) {
            return res.status(401).json({
              error: 'Sign in with Gmail or Admin Portal to generate AI rate drafts.',
            });
          }
          const verifyGmail = await fetch(
            'https://gmail.googleapis.com/gmail/v1/users/me/profile',
            {
              headers: { Authorization: `Bearer ${gmailToken}` },
            }
          ).catch(() => null);
          if (!verifyGmail || !verifyGmail.ok) {
            return res.status(401).json({
              error: 'Gmail access token is invalid or expired. Please reconnect Gmail.',
            });
          }
        }

        const from = cleanString(req.body?.from, 250);
        const subject = cleanString(req.body?.subject, 300);
        const bodyText = cleanString(req.body?.bodyText, 4000);
        if (!subject && !bodyText) {
          return res.status(400).json({
            error: 'Email subject or message body is required to draft a reply.',
          });
        }

        const deterministic = analyzeRateInquiryEmail({ from, subject, bodyText });
        const geminiApiKey = (process.env.GEMINI_API_KEY || '').trim();
        if (!geminiApiKey) {
          return res.status(503).json({
            error:
              'GEMINI_API_KEY is not configured in Settings > Secrets. Use the built-in Rate Card 2026 draft instead or add GEMINI_API_KEY.',
          });
        }

        const ai = new GoogleGenAI({
          apiKey: geminiApiKey,
          httpOptions: {
            headers: {
              'User-Agent': 'aistudio-build',
            },
          },
        });

        const rateCardTable = RATE_CARD_2026.map((r) => {
          const toll =
            r.toolChargeRule === 'fixed' && r.toolChargeAed
              ? ` + Tool Charges AED ${r.toolChargeAed}`
              : r.toolChargeRule === 'team_confirm'
              ? ' + Tool Charges (confirm amount via team, NEVER state a numeric toll amount)'
              : '';
          return `- ${r.destination}: AED ${r.rateAed}${toll}`;
        }).join('\n');

        const termsBlock = RATE_CARD_TERMS_2026.map((t) => `- ${t.label}: ${t.value}`).join('\n');

        const systemInstruction = `You are the customer service assistant for GMG Transport Services, a UAE container transportation company operating from Jebel Ali.

RULES:
1. Quote rates ONLY from the Rate Card 2026 below. Never guess, invent, or estimate any price.
2. All rates are in AED and start from Jebel Ali.
3. Match the customer's destination to the closest listed destination in the rate card and confirm it with them if they used a different spelling or nearby area name.
4. If the destination is not on the list, or the request is unusual (multiple containers, special cargo such as reefer/hazmat/oversize/flatbed, urgent delivery, discount/negotiation requests, or other non-Jebel-Ali pickup origins), do NOT quote a price. Set status="flagged_for_human_review", draft a short polite reply stating our team will review the request and get back to them shortly, and explain the flag reasons in flagReasons.
5. If the customer does not specify where the cargo goes, set status="clarify_missing_destination" and ask for the destination and container size (20ft or 40ft) before quoting.
6. Reply in the EXACT language the customer wrote in, with a short, polite, professional email.
7. Never offer discounts, negotiate, or promise specific delivery dates.
8. Include ALL 4 Terms and Conditions on every quoted reply, plus confirmable next step (container size, pickup date, DO readiness) and sign-off:
GMG Transport Services
Phone: +971 55 780 6988 | Email: info@gmgtransport.ae | Website: https://gmgtransport.ae

RATE CARD 2026 (From Jebel Ali, AED):
${rateCardTable}

TERMS AND CONDITIONS (always include on quoted replies):
${termsBlock}

DETERMINISTIC PRE-CHECK REFERENCE:
- Pre-check status: ${deterministic.status}
- Pre-check matched destination: ${deterministic.matchedRoute?.destination || 'None'}
- Pre-check flags: ${deterministic.flagReasons.join('; ') || 'None'}`;

        const response = await ai.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents: `Analyze and draft a reply to this customer email:\n\nFrom: ${from}\nSubject: ${subject}\nBody:\n${bodyText}`,
          config: {
            systemInstruction,
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                status: {
                  type: Type.STRING,
                  description:
                    'One of: quoted, clarify_missing_destination, flagged_for_human_review',
                },
                matchedDestination: {
                  type: Type.STRING,
                  description: 'Exact destination name from Rate Card 2026, or empty string.',
                },
                detectedLanguage: {
                  type: Type.STRING,
                  description: 'Language name or ISO code of customer email.',
                },
                flagReasons: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                  description: 'Reasons why human review is required, if any.',
                },
                draftSubject: {
                  type: Type.STRING,
                  description:
                    'Re: [customer subject] - GMG Transport Rate Quote (or Re: [subject] - GMG Transport Services if flagged)',
                },
                draftBody: {
                  type: Type.STRING,
                  description: 'Complete reply email body in the customer language.',
                },
              },
              required: [
                'status',
                'matchedDestination',
                'detectedLanguage',
                'flagReasons',
                'draftSubject',
                'draftBody',
              ],
            },
          },
        });

        const rawJson = (response.text || '{}').trim();
        const parsed = JSON.parse(rawJson) as {
          status?: string;
          matchedDestination?: string;
          detectedLanguage?: string;
          flagReasons?: string[];
          draftSubject?: string;
          draftBody?: string;
        };

        // Server-side integrity guard: never let quoted destination deviate from RATE_CARD_2026
        const verifiedRoute = RATE_CARD_2026.find(
          (r) =>
            r.destination.toLowerCase() ===
            String(parsed.matchedDestination || '').trim().toLowerCase()
        );
        const safeStatus =
          deterministic.flagReasons.length > 0
            ? 'flagged_for_human_review'
            : parsed.status === 'quoted' && verifiedRoute
            ? 'quoted'
            : parsed.status === 'flagged_for_human_review'
            ? 'flagged_for_human_review'
            : parsed.status === 'clarify_missing_destination'
            ? 'clarify_missing_destination'
            : deterministic.status;

        res.json({
          aiPowered: true,
          status: safeStatus,
          matchedRoute: verifiedRoute || deterministic.matchedRoute,
          detectedLanguage: parsed.detectedLanguage || deterministic.detectedLanguage,
          flagReasons:
            deterministic.flagReasons.length > 0
              ? Array.from(new Set([...deterministic.flagReasons, ...(parsed.flagReasons || [])]))
              : parsed.flagReasons || [],
          draftSubject: parsed.draftSubject || deterministic.draftSubject,
          draftBody:
            safeStatus === 'flagged_for_human_review' && deterministic.flagReasons.length > 0
              ? deterministic.draftBody
              : parsed.draftBody || deterministic.draftBody,
        });
      } catch (error: any) {
        console.error('Rate inquiry AI draft error:', error);
        res.status(502).json({
          error: error?.message || 'Unable to generate multilingual AI rate draft.',
        });
      }
    }
  );

  // Auth setup status (first-run admin claim check)
  app.get('/api/auth/setup-status', async (req, res) => {
    const envPasscodeConfigured = Boolean(
      readCleanEnvSecret('ADMIN_PASSCODE') || readCleanEnvSecret('ADMIN_PASSWORD')
    );
    const smtpReady = isSmtpConfigured();
    const smtpIssueDetail = getSmtpDetailedIssue();
    const dbConfigured = hasDatabaseConfig();
    const turnstileActive = isTurnstileActiveForRequest(req);

    let dbConnected = true;
    let dbIssue: string | null = null;
    let claimed = false;

    try {
      await ensureInitialSeed();
      claimed = await hasAnyClaimedAdmin();
    } catch (error: any) {
      dbConnected = false;
      dbIssue = describeDbConnectionError(error);
      console.error('Setup status database check failed:', error?.message || error);
    }

    res.json({
      needsAdminClaim: dbConnected ? !envPasscodeConfigured && !claimed : false,
      dbConfigured,
      dbConnected,
      dbIssue,
      smtpConfigured: smtpReady,
      smtpIssue: smtpReady
        ? null
        : 'Email delivery service is not configured on this server. You can sign in using Owner Google Sign-In.',
      smtpCategory: smtpReady ? 'none' : (smtpIssueDetail?.category ?? 'unconfigured'),
      turnstileEnabled: turnstileActive,
      turnstileSiteKey: turnstileActive ? getTurnstileSiteKeyEnv() : '',
      passkeysSupported: true,
      totpSupported: true,
    });
  });

  // Email OTP / 2FA status endpoint
  app.get('/api/otp/status', async (_req, res) => {
    try {
      const smtpReady = isSmtpConfigured();
      const smtpIssueDetail = getSmtpDetailedIssue();
      res.json({
        ok: true,
        smtpConfigured: smtpReady,
        smtpIssue: smtpReady
          ? null
          : 'Email delivery service is not configured on this server. You can sign in using Owner Google Sign-In.',
        smtpCategory: smtpReady ? 'none' : (smtpIssueDetail?.category ?? 'unconfigured'),
        totpSupported: true,
      });
    } catch (error) {
      console.error('OTP status check failed:', error);
      res.status(500).json({ error: 'Unable to check Email OTP status.' });
    }
  });

  // Public Google Identity Services configuration (non-secret: never exposes GOOGLE_OAUTH_CLIENT_SECRET)
  app.get('/api/auth/google-config', async (req, res) => {
    try {
      const cfg = await resolveGoogleIntegrationConfig(req);
      res.json({
        clientId: cfg.clientId,
        configured: cfg.configured,
        isValid: cfg.isValid,
        source: cfg.source,
        redirectUri: cfg.redirectUri,
        redirectUris: cfg.redirectUris,
        origins: cfg.origins,
        scopes: cfg.scopes,
      });
    } catch {
      res.status(500).json({ error: 'Unable to load Google OAuth configuration.' });
    }
  });

  // Google Identity Services token sign-in (verifies Google accessToken + aud/azp + email_verified)
  app.post('/api/auth/google-gis', loginRateLimiter, async (req, res) => {
    try {
      await ensureInitialSeed();
      const accessToken = cleanSingleLineString(req.body?.accessToken, 4096);
      const keepSignedIn =
        Boolean(req.body?.keepSignedIn) || req.headers['x-keep-signed-in'] === '1';

      if (!accessToken || accessToken.length < 20) {
        return res.status(400).json({ error: 'Missing or invalid Google access token.' });
      }

      const cfg = await resolveGoogleIntegrationConfig(req);
      if (!cfg.isValid || !cfg.clientId) {
        return res.status(503).json({
          error: 'Google Client ID missing or invalid – see Settings.',
          code: 'missing_client_id',
        });
      }

      const [tokenInfoRes, userInfoRes] = await Promise.all([
        fetch(
          `https://oauth2.googleapis.com/tokeninfo?access_token=${encodeURIComponent(accessToken)}`
        ),
        fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
          headers: { Authorization: `Bearer ${accessToken}` },
        }),
      ]);

      if (!tokenInfoRes.ok || !userInfoRes.ok) {
        return res.status(401).json({
          error: 'Google access token could not be verified. Please sign in with Google again.',
          code: 'invalid_token',
        });
      }

      const tokenInfo = (await tokenInfoRes.json().catch(() => ({}))) as {
        aud?: string;
        azp?: string;
        email?: string;
        email_verified?: string | boolean;
        sub?: string;
      };
      const userInfo = (await userInfoRes.json().catch(() => ({}))) as {
        sub?: string;
        email?: string;
        email_verified?: boolean;
        name?: string;
      };

      const tokenAudience = (tokenInfo.aud || '').trim();
      const tokenAzp = (tokenInfo.azp || '').trim();
      if (tokenAudience !== cfg.clientId && tokenAzp !== cfg.clientId) {
        return res.status(401).json({
          error:
            'Google token audience mismatch (invalid_client). Ensure VITE_GOOGLE_CLIENT_ID matches the active Google Cloud OAuth Client.',
          code: 'invalid_client',
        });
      }

      const email = cleanString(userInfo.email || tokenInfo.email, 160).toLowerCase();
      const sub = cleanSingleLineString(userInfo.sub || tokenInfo.sub, 128);
      const emailVerified =
        userInfo.email_verified === true ||
        tokenInfo.email_verified === true ||
        tokenInfo.email_verified === 'true';

      if (!email || !isValidEmail(email) || !sub || !emailVerified) {
        return res.status(403).json({
          error: 'A verified Google account email address is required to sign in.',
          code: 'email_not_verified',
        });
      }

      const isAdminEmail = isOwnerEmailAddress(email) || isPrimaryOwnerEmail(email);
      const dbUser = await upsertFirebaseUser({
        uid: `google_${sub}`,
        email,
        name: cleanString(userInfo.name, 120) || email.split('@')[0] || 'GMG User',
        defaultRole: isAdminEmail ? 'admin' : 'customer',
        emailVerified: true,
      });

      if (!dbUser || !dbUser.isActive || dbUser.status === 'blocked') {
        return res.status(403).json({
          error: 'This account is inactive or blocked. Contact GMG Transport support.',
          code: 'account_blocked',
        });
      }

      const sessionMeta = await issueSessionWithCookies(res, req, dbUser, keepSignedIn);
      const owner = isOwnerUser(dbUser);

      await logAudit({
        actorEmail: dbUser.email,
        actorRole: dbUser.role,
        action: 'GOOGLE_GIS_SIGNIN',
        entityType: 'user',
        entityId: String(dbUser.id),
        details: `Verified GIS Google Sign-In (keepSignedIn=${sessionMeta.persistent})`,
        ipAddress: req.ip,
      });

      return res.json({
        token: sessionMeta.token,
        persistent: sessionMeta.persistent,
        idleTimeoutSeconds: sessionMeta.idleTimeoutSeconds,
        user: {
          id: dbUser.id,
          uid: dbUser.uid,
          email: dbUser.email,
          name: dbUser.name,
          role: dbUser.role,
          status: dbUser.status,
          phone: dbUser.phone,
          companyName: dbUser.companyName,
          isOwner: owner,
          isPrimaryOwner: isPrimaryOwnerEmail(dbUser.email),
        },
      });
    } catch (error: any) {
      console.error('Google GIS sign-in error:', error?.message || error);
      return res.status(500).json({ error: 'Unable to complete Google Sign-In.' });
    }
  });

  // Server-side OAuth code exchange (when GOOGLE_OAUTH_CLIENT_SECRET is configured)
  app.post('/api/auth/google/exchange', requireAuth, requireOwner, async (req: AuthRequest, res) => {
    try {
      const code = cleanSingleLineString(req.body?.code, 2048);
      const redirectUri = cleanSingleLineString(req.body?.redirectUri, 400);
      if (!code) {
        return res.status(400).json({ error: 'Missing Google authorization code.' });
      }
      const result = await connectGmailWithAuthCode({
        code,
        redirectUri: redirectUri || undefined,
        actorEmail: req.user?.email || getOwnerEmail(),
        ipAddress: req.ip,
      });
      if (!result.ok) {
        return res.status(400).json({ error: result.error || 'OAuth code exchange failed.' });
      }
      return res.json({
        ok: true,
        mailboxEmail: result.mailboxEmail,
        gmailAutomation: await getGmailAutomationStatus(),
      });
    } catch (err: any) {
      return res.status(500).json({ error: err?.message || 'Unable to exchange OAuth code.' });
    }
  });

  // OAuth redirect callback handler (supports redirect-mode code flow across ais-dev and ais-pre)
  app.get('/api/auth/google/callback', optionalAuth, async (req: AuthRequest, res) => {
    const rawError = cleanSingleLineString(req.query?.error, 120);
    const rawCode = cleanSingleLineString(req.query?.code, 2048);
    const rawState = cleanSingleLineString(req.query?.state, 4096);
    const parsedState = rawState ? verifyGoogleOAuthState(rawState) : null;
    const cfg = await resolveGoogleIntegrationConfig(req, parsedState?.returnOrigin);

    const safeReturnOrigin =
      parsedState?.returnOrigin && cfg.origins.includes(parsedState.returnOrigin)
        ? parsedState.returnOrigin
        : '';
    const safeTab =
      parsedState?.returnTab && ['reports', 'gmail', 'settings'].includes(parsedState.returnTab)
        ? parsedState.returnTab
        : 'reports';
    const baseDashboardPath = `${safeReturnOrigin}/admin/dashboard?tab=${encodeURIComponent(safeTab)}`;

    if (rawError) {
      return res.redirect(
        302,
        `${baseDashboardPath}&gmail_error_code=${encodeURIComponent(rawError)}&gmail_oauth_error=${encodeURIComponent(rawError)}`
      );
    }

    if (rawCode && (parsedState || isOwnerUser(req.user))) {
      const effectiveRedirectUri = parsedState?.redirectUri || cfg.redirectUri;
      const actorEmail = parsedState?.actorEmail || req.user!.email;
      const result = await connectGmailWithAuthCode({
        code: rawCode,
        redirectUri: effectiveRedirectUri,
        actorEmail,
        ipAddress: req.ip,
      });
      if (!result.ok) {
        return res.redirect(
          302,
          `${baseDashboardPath}&gmail_error_code=${encodeURIComponent(result.errorCode || 'exchange_failed')}&gmail_oauth_error=${encodeURIComponent(result.error || 'OAuth code exchange failed.')}`
        );
      }
      return res.redirect(302, `${baseDashboardPath}&gmail_connected=1`);
    }

    if (rawCode && !parsedState && !isOwnerUser(req.user)) {
      return res.redirect(
        302,
        `${baseDashboardPath}&gmail_error_code=invalid_state&gmail_oauth_error=${encodeURIComponent('OAuth state expired or administrator session not present on this domain. Please click Reconnect Gmail again.')}`
      );
    }

    return res.redirect(302, baseDashboardPath);
  });

  // First-run atomic owner claim (locked once claimed, if ADMIN_PASSCODE/ADMIN_PASSWORD is set, or for any non-owner email)
  app.post('/api/auth/admin/claim', loginRateLimiter, async (req, res) => {
    try {
      await ensureInitialSeed();
      if (readCleanEnvSecret('ADMIN_PASSCODE') || readCleanEnvSecret('ADMIN_PASSWORD')) {
        return res.status(409).json({
          error: 'Administrator credentials are managed via server environment configuration.',
        });
      }
      const alreadyClaimed = await hasAnyClaimedAdmin();
      if (alreadyClaimed) {
        return res.status(409).json({
          error: 'Administrator account has already been claimed. Please sign in.',
        });
      }

      const email = cleanString(req.body.email, 160).toLowerCase();
      const name = cleanString(req.body.name, 120) || 'Operations Owner';
      const password = typeof req.body.password === 'string' ? req.body.password : '';

      if (!isValidEmail(email) || !isStrongPassword(password)) {
        return res.status(400).json({
          error:
            'Provide a valid owner email and a strong password (min 8 chars with uppercase, lowercase, and a number).',
        });
      }

      if (!isOwnerEmailAddress(email)) {
        await recordSecurityEvent({
          severity: 'high',
          category: 'UNAUTHORIZED_ACCESS',
          action: 'NON_OWNER_ADMIN_CLAIM_BLOCKED',
          actorEmail: email,
          actorRole: 'anonymous',
          ipAddress: req.ip,
        });
        return res.status(403).json({
          error: 'Forbidden: Only the designated account owner email can claim the Admin Portal.',
        });
      }

      const passwordHash = await hashPassword(password);
      const existing = await getUserByEmail(email);

      let adminUser;
      if (existing) {
        const [updated] = await db
          .update(users)
          .set({ role: 'admin', status: 'active', passwordHash, name, isActive: true, emailVerified: true })
          .where(eq(users.id, existing.id))
          .returning();
        adminUser = updated;
      } else {
        const [inserted] = await db
          .insert(users)
          .values({
            uid: `adm-${crypto.randomUUID()}`,
            email,
            name,
            role: 'admin',
            status: 'active',
            isActive: true,
            emailVerified: true,
            passwordHash,
            otpEnabled: true,
          })
          .returning();
        adminUser = inserted;
      }
      if (adminUser) void syncUserToSupabase(adminUser);

      await clearCombinedAccountLockout(req, adminUser.email);
      const keepSignedIn = Boolean(req.body?.keepSignedIn);
      const issued = await issueSessionWithCookies(res, req, adminUser, keepSignedIn);

      await logAudit({
        actorEmail: adminUser.email,
        actorRole: 'admin',
        action: 'CLAIM_INITIAL_ADMIN',
        entityType: 'user',
        entityId: String(adminUser.id),
        ipAddress: req.ip,
      });

      res.json({
        token: issued.token,
        persistent: issued.persistent,
        idleTimeoutSeconds: issued.idleTimeoutSeconds,
        user: {
          id: adminUser.id,
          email: adminUser.email,
          name: adminUser.name,
          role: adminUser.role,
          isOwner: isOwnerUser(adminUser),
          status: adminUser.status,
        },
      });
    } catch (error) {
      console.error('Admin claim failed:', error);
      res.status(500).json({ error: 'Unable to complete administrator setup.' });
    }
  });

  // Admin Login (Strict Admin role check + Password/Passcode + TOTP / Email OTP)
  app.post('/api/auth/admin/login', loginRateLimiter, verifyTurnstile, async (req, res) => {
    try {
      await ensureInitialSeed();
      const email = cleanString(req.body.email, 160).toLowerCase();
      const password = typeof req.body.password === 'string' ? req.body.password : '';

      if (!isValidEmail(email) || !password) {
        return res.status(400).json({ error: 'Email and password are required.' });
      }

      const lockState = await checkCombinedAccountLockout(email);
      if (lockState.locked) {
        res.setHeader('Retry-After', String(lockState.retryAfterSec));
        return res.status(423).json({
          error: `Administrator account temporarily locked due to repeated failed attempts. Try again in ${Math.ceil(
            lockState.retryAfterSec / 60
          )} minute(s).`,
        });
      }

      const existingUser = await getUserByEmail(email);
      if (!isOwnerEmailAddress(email)) {
        await ensureAdminCacheHydrated(true);
      }
      if (!isOwnerEmailAddress(email)) {
        await recordSecurityEvent({
          severity: 'high',
          category: 'UNAUTHORIZED_ACCESS',
          action: 'NON_OWNER_ADMIN_LOGIN_BLOCKED',
          actorEmail: email,
          actorRole: existingUser?.role || 'anonymous',
          ipAddress: req.ip,
        });
        return res.status(403).json({
          error: 'Forbidden: Only the account owner can access the Admin Portal.',
        });
      }

      if (existingUser && existingUser.role !== 'admin') {
        await recordSecurityEvent({
          severity: 'medium',
          category: 'UNAUTHORIZED_ACCESS',
          action: 'CROSS_PORTAL_ADMIN_LOGIN_BLOCKED',
          actorEmail: email,
          actorRole: existingUser.role,
          ipAddress: req.ip,
        });
        return res.status(403).json({
          error: 'Forbidden: Only the account owner can sign in through the Admin Portal.',
        });
      }

      const envPasscode =
        readCleanEnvSecret('ADMIN_PASSCODE') || readCleanEnvSecret('ADMIN_PASSWORD');
      let authenticated = false;
      let adminUser = existingUser;

      if (existingUser && existingUser.role === 'admin' && existingUser.passwordHash) {
        authenticated = await verifyPassword(password, existingUser.passwordHash);
        if (authenticated && needsPasswordRehash(existingUser.passwordHash)) {
          try {
            const upgradedHash = await hashPassword(password);
            const [upgraded] = await db
              .update(users)
              .set({ passwordHash: upgradedHash })
              .where(eq(users.id, existingUser.id))
              .returning();
            if (upgraded) {
              adminUser = upgraded;
              void syncUserToSupabase(upgraded);
            }
          } catch (rehashErr) {
            console.warn('Non-blocking password rehash skipped:', (rehashErr as Error)?.message);
          }
        }
      }

      if (!authenticated && envPasscode) {
        const isAllowedAdmin = isOwnerEmailAddress(email);
        if (isAllowedAdmin && constantTimeEqualStrings(password, envPasscode)) {
          authenticated = true;
        }
        if (authenticated && !adminUser) {
          const passwordHash = await hashPassword(envPasscode);
          const [created] = await db
            .insert(users)
            .values({
              uid: `adm-${crypto.randomUUID()}`,
              email,
              name: process.env.ADMIN_NAME || 'GMG Operations Admin',
              role: 'admin',
              status: 'active',
              isActive: true,
              emailVerified: true,
              otpEnabled: false,
              passwordHash,
            })
            .returning();
          adminUser = created;
          if (created) void syncUserToSupabase(created);
        }
      }

      if (!authenticated || !adminUser) {
        const lockInfo = await recordCombinedFailedLogin(email);
        await recordSecurityEvent({
          severity: lockInfo.justLocked ? 'high' : 'medium',
          category: lockInfo.justLocked ? 'ACCOUNT_LOCKED' : 'FAILED_LOGIN',
          action: lockInfo.justLocked ? 'ADMIN_ACCOUNT_LOCKED' : 'ADMIN_LOGIN_FAILED',
          actorEmail: email,
          actorRole: 'admin',
          details: `Failed attempts: ${lockInfo.failures}`,
          ipAddress: req.ip,
        });
        if (
          (existingUser &&
            existingUser.role === 'admin' &&
            (!existingUser.passwordHash || !existingUser.passwordHash.trim())) ||
          (!existingUser && !envPasscode)
        ) {
          return res.status(401).json({
            error:
              'This owner account uses Owner Google Sign-In and does not have a personal password set yet. Sign in with "Owner Google Sign-In" (and set a personal password under Settings), or click "Set Admin Password via Email" below.',
            passwordNotSet: true,
          });
        }
        return res.status(401).json({ error: 'Invalid owner credentials.' });
      }

      if (!isOwnerUser(adminUser)) {
        await recordSecurityEvent({
          severity: 'high',
          category: 'UNAUTHORIZED_ACCESS',
          action: 'NON_OWNER_ADMIN_LOGIN_BLOCKED',
          actorEmail: adminUser.email,
          actorRole: adminUser.role,
          ipAddress: req.ip,
        });
        return res.status(403).json({
          error: 'Forbidden: Only the account owner can access the Admin Portal.',
        });
      }

      if (adminUser.status === 'blocked' || !adminUser.isActive) {
        return res.status(401).json({
          error: 'This owner account has been disabled or blocked.',
        });
      }

      await hydrateRuntimeSessionSettings();
      const keepSignedIn = Boolean(req.body?.keepSignedIn);
      let authSmtpDiagnostic = null;
      const hasTotpBackup = Boolean(adminUser.totpEnabled && adminUser.totpSecretEncrypted);

      if (adminUser.otpEnabled || hasTotpBackup) {
        // If TOTP is active and Email OTP is disabled OR SMTP is unavailable, challenge directly with Authenticator App TOTP
        if (hasTotpBackup && (!adminUser.otpEnabled || !isSmtpConfigured())) {
          const otpChallengeToken = signActionChallengeToken(
            {
              email: adminUser.email,
              role: 'admin',
              purpose: 'admin-otp-resend',
              ...(keepSignedIn ? { name: 'keep-signed-in' } : {}),
            },
            600
          );
          return res.json({
            requiresOtp: true,
            twoFactorMode: 'totp',
            email: adminUser.email,
            otpChallengeToken,
            keepSignedIn,
            cooldownSeconds: 0,
            message: 'Enter the 6-digit code from your Authenticator app.',
          });
        }

        if (!isSmtpConfigured()) {
          logAuthSmtpPreflight('ADMIN_OTP_PREFLIGHT', adminUser.email);
          await recordSecurityEvent({
            severity: 'high',
            category: 'ADMIN_GOVERNANCE',
            action: 'ADMIN_OTP_BLOCKED_SMTP_UNCONFIGURED',
            actorEmail: adminUser.email,
            actorRole: 'admin',
            details: '2FA OTP required for admin account, but email service is not configured.',
            ipAddress: req.ip,
          });
          return res.status(503).json({
            error:
              'Email verification service is temporarily unavailable. Please sign in using "Owner Google Sign-In" above.',
            emailDeliveryFailed: true,
          });
        }

        const otpCode = String(crypto.randomInt(100000, 999999));
        const otpHash = hashOtp(otpCode, adminUser.email);
        const expiresAt = new Date(Date.now() + 10 * 60 * 1000);
        const otpRecord = await createAdminOtp(adminUser.email, otpHash, expiresAt);
        const mailResult = await sendAdminOtpEmail({
          email: adminUser.email,
          otp: otpCode,
          flow: 'ADMIN_OTP',
        });

        if (!mailResult.sent) {
          if (otpRecord?.id) {
            await markOtpUsed(otpRecord.id);
          }
          if (hasTotpBackup) {
            const otpChallengeToken = signActionChallengeToken(
              {
                email: adminUser.email,
                role: 'admin',
                purpose: 'admin-otp-resend',
                ...(keepSignedIn ? { name: 'keep-signed-in' } : {}),
              },
              600
            );
            return res.json({
              requiresOtp: true,
              twoFactorMode: 'totp',
              email: adminUser.email,
              otpChallengeToken,
              keepSignedIn,
              cooldownSeconds: 0,
              message: 'Email verification unavailable; enter the 6-digit code from your Authenticator app.',
            });
          }
          await recordSecurityEvent({
            severity: 'high',
            category: 'ADMIN_GOVERNANCE',
            action: 'ADMIN_OTP_DELIVERY_FAILED',
            actorEmail: adminUser.email,
            actorRole: 'admin',
            details: `[${mailResult.category || 'unknown'}] ${mailResult.reason || 'Email delivery failed'}`,
            ipAddress: req.ip,
          });
          return res.status(503).json({
            error:
              'Email verification service is temporarily unavailable. Please sign in with "Owner Google Sign-In" above or try again later.',
            emailDeliveryFailed: true,
          });
        }

        markResendCooldown(`admin-otp:${adminUser.email}`, 60);
        const otpChallengeToken = signActionChallengeToken(
          {
            email: adminUser.email,
            role: 'admin',
            purpose: 'admin-otp-resend',
            ...(keepSignedIn ? { name: 'keep-signed-in' } : {}),
          },
          600
        );

        return res.json({
          requiresOtp: true,
          twoFactorMode: hasTotpBackup ? 'email_or_totp' : 'email',
          email: adminUser.email,
          otpChallengeToken,
          keepSignedIn,
          cooldownSeconds: 60,
          smtpDiagnostic: mailResult.diagnostic || null,
          message: 'A 6-digit verification code has been sent to your administrator email.',
        });
      }

      await clearCombinedAccountLockout(req, adminUser.email);
      const issued = await issueSessionWithCookies(res, req, adminUser, keepSignedIn);

      await logAudit({
        actorEmail: adminUser.email,
        actorRole: 'admin',
        action: 'ADMIN_LOGIN',
        entityType: 'session',
        ipAddress: req.ip,
      });

      res.json({
        token: issued.token,
        persistent: issued.persistent,
        idleTimeoutSeconds: issued.idleTimeoutSeconds,
        smtpDiagnostic: authSmtpDiagnostic,
        user: {
          id: adminUser.id,
          email: adminUser.email,
          name: adminUser.name,
          phone: adminUser.phone,
          role: adminUser.role,
          isOwner: true,
          status: adminUser.status,
        },
      });
    } catch (error) {
      console.error('Admin login error:', error);
      res.status(500).json({ error: 'Authentication service error.' });
    }
  });

  // Resend Admin Login Email OTP (Challenge-token authenticated + 60s server cooldown + SMTP diagnostics)
  app.post('/api/auth/admin/resend-otp', loginRateLimiter, async (req, res) => {
    try {
      await ensureInitialSeed();
      const otpChallengeToken = cleanString(req.body.otpChallengeToken, 800);
      const challenge = verifyActionChallengeToken(otpChallengeToken, 'admin-otp-resend');
      if (!challenge) {
        return res.status(401).json({
          error: 'OTP challenge expired. Please go back and sign in again to request a new code.',
        });
      }

      const cooldown = checkResendCooldown(`admin-otp:${challenge.email}`, 60);
      if (!cooldown.allowed) {
        res.setHeader('Retry-After', String(cooldown.retryAfterSec));
        return res.status(429).json({
          error: `Please wait ${cooldown.retryAfterSec}s before requesting another verification code.`,
          retryAfterSec: cooldown.retryAfterSec,
        });
      }

      const adminUser = await getUserByEmail(challenge.email);
      if (!adminUser || !isOwnerUser(adminUser) || !adminUser.isActive || adminUser.status !== 'active') {
        return res.status(403).json({ error: 'Forbidden: Only the account owner can use Admin OTP.' });
      }

      const otpCode = String(crypto.randomInt(100000, 999999));
      const otpHash = hashOtp(otpCode, adminUser.email);
      const expiresAt = new Date(Date.now() + 10 * 60 * 1000);
      const otpRecord = await createAdminOtp(adminUser.email, otpHash, expiresAt);
      const mailResult = await sendAdminOtpEmail({
        email: adminUser.email,
        otp: otpCode,
        flow: 'ADMIN_OTP_RESEND',
      });

      if (!mailResult.sent) {
        if (otpRecord?.id) await markOtpUsed(otpRecord.id);
        return res.status(500).json({
          error: mailResult.reason || 'Unable to resend OTP email.',
          smtpDiagnostic: mailResult.diagnostic || null,
        });
      }

      markResendCooldown(`admin-otp:${adminUser.email}`, 60);
      res.json({
        sent: true,
        cooldownSeconds: 60,
        smtpDiagnostic: mailResult.diagnostic || null,
        message: 'A new 6-digit verification code has been sent to your email.',
      });
    } catch (error) {
      console.error('Admin OTP resend error:', error);
      res.status(500).json({ error: 'Unable to resend verification code.' });
    }
  });

  // Verify Email OTP for Admin Login
  app.post('/api/auth/admin/verify-otp', loginRateLimiter, async (req, res) => {
    try {
      await ensureInitialSeed();
      await hydrateRuntimeSessionSettings();
      const email = cleanString(req.body.email, 160).toLowerCase();
      const otp = cleanString(req.body.otp, 12);
      const otpChallengeToken = cleanString(req.body.otpChallengeToken, 800);
      let keepSignedIn = Boolean(req.body?.keepSignedIn);

      if (!isValidEmail(email) || !/^\d{6}$/.test(otp)) {
        return res.status(400).json({ error: 'Enter a valid email and 6-digit OTP code.' });
      }

      if (otpChallengeToken) {
        const challenge = verifyActionChallengeToken(otpChallengeToken, 'admin-otp-resend');
        if (!challenge || challenge.email.toLowerCase() !== email) {
          return res.status(401).json({
            error: 'OTP challenge expired or mismatched. Please sign in again.',
          });
        }
        if (challenge.name === 'keep-signed-in') {
          keepSignedIn = true;
        }
      }

      const lockState = await checkCombinedAccountLockout(email);
      if (lockState.locked) {
        res.setHeader('Retry-After', String(lockState.retryAfterSec));
        return res.status(423).json({
          error: `Account temporarily locked. Try again in ${Math.ceil(lockState.retryAfterSec / 60)} minute(s).`,
        });
      }

      if (!isOwnerEmailAddress(email)) {
        return res.status(403).json({ error: 'Forbidden: Only the account owner can access the Admin Portal.' });
      }

      const adminUser = await getUserByEmail(email);
      if (
        !adminUser ||
        !isOwnerUser(adminUser) ||
        !adminUser.isActive ||
        adminUser.status !== 'active'
      ) {
        return res.status(403).json({ error: 'Forbidden: Owner account unavailable.' });
      }

      const totpMatched =
        Boolean(adminUser.totpEnabled && adminUser.totpSecretEncrypted) &&
        verifyTotpCodeForUser(adminUser.totpSecretEncrypted, otp);

      if (!totpMatched) {
        const record = await getLatestActiveOtp(email);
        if (!record || record.used || record.expiresAt < new Date()) {
          await recordCombinedFailedLogin(email);
          return res.status(401).json({ error: 'Verification code is invalid or expired. Please try again.' });
        }

        if (record.attempts >= 5) {
          return res.status(429).json({ error: 'Maximum OTP attempts exceeded. Please sign in again.' });
        }

        const providedHash = hashOtp(otp, email);
        const match = crypto.timingSafeEqual(
          Buffer.from(providedHash, 'hex'),
          Buffer.from(record.otpHash, 'hex')
        );

        if (!match) {
          const nextAttempts = await incrementOtpAttempt(record.id);
          await recordCombinedFailedLogin(email);
          await recordSecurityEvent({
            severity: 'medium',
            category: 'FAILED_LOGIN',
            action: 'ADMIN_OTP_FAILED',
            actorEmail: email,
            actorRole: 'admin',
            ipAddress: req.ip,
          });
          if (nextAttempts === null) {
            return res.status(429).json({ error: 'Maximum OTP attempts exceeded. Please sign in again.' });
          }
          return res.status(401).json({ error: 'Incorrect verification code.' });
        }

        const consumed = await consumeValidOtpAtomic(record.id);
        if (!consumed) {
          return res.status(401).json({ error: 'OTP has already been used or expired. Please sign in again.' });
        }
      }

      await clearCombinedAccountLockout(req, adminUser.email);
      const issued = await issueSessionWithCookies(res, req, adminUser, keepSignedIn);

      await logAudit({
        actorEmail: adminUser.email,
        actorRole: 'admin',
        action: 'ADMIN_OTP_VERIFIED',
        entityType: 'session',
        ipAddress: req.ip,
      });

      res.json({
        token: issued.token,
        persistent: issued.persistent,
        idleTimeoutSeconds: issued.idleTimeoutSeconds,
        user: {
          id: adminUser.id,
          email: adminUser.email,
          name: adminUser.name,
          phone: adminUser.phone,
          role: adminUser.role,
          isOwner: isOwnerUser(adminUser),
          status: adminUser.status,
        },
      });
    } catch (error) {
      console.error('OTP verification failed:', error);
      res.status(500).json({ error: 'Failed to verify OTP code.' });
    }
  });

  // Profile Avatar Upload for Signup (Strict Magic-Byte + Size Guard + Real XHR Progress Compatible)
  app.post('/api/auth/upload-avatar', publicWriteRateLimiter, (req, res) => {
    avatarUpload.single('avatar')(req, res, async (err: any) => {
      if (err) {
        if (err instanceof multer.MulterError) {
          if (err.code === 'LIMIT_FILE_SIZE') {
            return res.status(400).json({ error: 'Profile photo exceeds the 5 MB upload limit.' });
          }
          return res.status(400).json({ error: err.message || 'Invalid profile photo upload.' });
        }
        return res.status(400).json({ error: err?.message || 'Unsupported profile photo upload.' });
      }

      if (!req.file) {
        return res.status(400).json({ error: 'Please select a profile photo to upload.' });
      }

      const cleanupUploaded = () => {
        try {
          if (req.file && fs.existsSync(req.file.path)) {
            fs.unlinkSync(req.file.path);
          }
        } catch {
          // Ignore cleanup errors
        }
      };

      try {
        const inspection = inspectUploadedFileOnDisk(req.file.path, req.file.originalname, false);
        const avScan = inspection.safe
          ? await scanFileWithClamAv(req.file.path)
          : { clean: true, scanned: false };

        if (!inspection.safe || !avScan.clean) {
          const reason =
            (!inspection.safe ? inspection.reason : avScan.reason) ||
            'Uploaded image rejected by security verification.';
          cleanupUploaded();
          await recordSecurityEvent({
            severity: 'high',
            category: 'MALICIOUS_UPLOAD',
            action: 'UPLOAD_BLOCKED',
            entityType: 'upload',
            entityId: req.file.originalname,
            details: `Profile avatar blocked: ${reason}`,
            ipAddress: req.ip,
          });
          return res.status(400).json({ error: reason });
        }

        const storedFilename = path.basename(req.file.path);
        return res.status(201).json({
          ok: true,
          filename: storedFilename,
          url: `/api/uploads/avatars/${storedFilename}`,
          mime: inspection.detectedMime,
          bytes: req.file.size,
        });
      } catch (uploadErr) {
        cleanupUploaded();
        console.error('Avatar upload error:', uploadErr);
        return res.status(500).json({ error: 'Unable to save profile photo.' });
      }
    });
  });

  // Public Safe Avatar Delivery (X-Content-Type-Options: nosniff + Strict Filename Resolution)
  app.get('/api/uploads/avatars/:filename', (req, res) => {
    const filename = req.params.filename || '';
    if (!/^[0-9]+-[a-f0-9]+\.(jpg|jpeg|png|webp)$/i.test(filename)) {
      return res.status(400).json({ error: 'Invalid avatar filename.' });
    }
    const safePath = resolveSafeUploadPath(AVATAR_UPLOAD_DIR, filename);
    if (!safePath || !fs.existsSync(safePath)) {
      return res.status(404).json({ error: 'Avatar not found.' });
    }
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Security-Policy', "default-src 'none'; sandbox");
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    return res.sendFile(safePath);
  });

  // Driver Public Sign Up (starts as 'pending', requires Owner approval before login)
  app.post('/api/auth/driver/signup', loginRateLimiter, verifyTurnstile, async (req, res) => {
    try {
      if (req.body?.role !== undefined || req.body?.isOwner !== undefined) {
        return res.status(403).json({
          error: 'Forbidden: Account roles cannot be supplied during signup.',
        });
      }
      const fullName = cleanString(req.body.fullName || req.body.name, 120);
      const email = cleanString(req.body.email, 160).toLowerCase();
      const phone = cleanString(req.body.phone, 40);
      const licenseNumber = cleanString(req.body.licenseNumber, 80).toUpperCase();
      const vehicleType = cleanString(req.body.vehicleType, 80);
      const vehicleNumber = cleanString(req.body.vehicleNumber, 60).toUpperCase();
      const password = typeof req.body.password === 'string' ? req.body.password : '';
      const confirmPassword =
        typeof req.body.confirmPassword === 'string' ? req.body.confirmPassword : '';

      if (
        !fullName ||
        !isValidEmail(email) ||
        !phone ||
        !licenseNumber ||
        !vehicleType ||
        !vehicleNumber
      ) {
        return res.status(400).json({
          error:
            'Full name, valid email, phone number, driving license number, vehicle type, and vehicle number are all required.',
        });
      }

      if (!isStrongPassword(password)) {
        return res.status(400).json({
          error:
            'Password must be at least 8 characters and include uppercase, lowercase, and a number.',
        });
      }

      if (password !== confirmPassword) {
        return res.status(400).json({ error: 'Password and confirm password do not match.' });
      }

      const [existingEmail, existingPhone, existingLicense] = await Promise.all([
        getUserByEmail(email),
        getUserByPhone(phone),
        db
          .select({ id: driversProfile.id })
          .from(driversProfile)
          .where(eq(driversProfile.licenseNumber, licenseNumber))
          .limit(1),
      ]);

      if (existingEmail) {
        return res.status(409).json({ error: 'An account with this email address already exists.' });
      }
      if (existingPhone) {
        return res.status(409).json({ error: 'An account with this phone number already exists.' });
      }
      if (existingLicense[0]) {
        return res.status(409).json({ error: 'This driving license number is already registered.' });
      }

      const avatarUrl = sanitizeUploadedAvatarUrl(req.body.avatarUrl);
      const passwordHash = await hashPassword(password);
      const [createdUser] = await db
        .insert(users)
        .values({
          uid: `drv-${crypto.randomUUID()}`,
          email,
          name: fullName,
          phone,
          avatarUrl,
          role: 'driver',
          status: 'pending',
          isActive: false,
          otpEnabled: false,
          passwordHash,
        })
        .returning();

      const [createdProfile] = await db
        .insert(driversProfile)
        .values({
          userId: createdUser.id,
          licenseNumber,
          vehicleType,
          vehicleNumber,
        })
        .returning();

      const [createdDriver] = await db
        .insert(drivers)
        .values({
          userId: createdUser.id,
          fullName,
          phone,
          email,
          status: 'Pending Approval',
          notes: `${vehicleType} · Plate ${vehicleNumber} · License ${licenseNumber}`,
        })
        .returning();

      void syncUserToSupabase(createdUser);
      if (createdProfile) void syncDriverProfileToSupabase(createdProfile, createdUser.email);
      if (createdDriver) void syncDriverToSupabase(createdDriver, { userEmail: createdUser.email });

      await logAudit({
        actorEmail: email,
        actorRole: 'driver',
        action: 'DRIVER_SIGNUP_PENDING',
        entityType: 'user',
        entityId: String(createdUser.id),
        details: `License ${licenseNumber} (${vehicleType})`,
        ipAddress: req.ip,
      });

      const mailResult = await sendDriverRegistrationPendingEmail({
        email,
        fullName,
        flow: 'DRIVER_SIGNUP_CONFIRMATION',
      });
      markResendCooldown(`confirm:${email}`, 60);
      const confirmationToken = signActionChallengeToken(
        { email, name: fullName, role: 'driver', purpose: 'resend-confirmation' },
        900
      );

      res.status(201).json({
        pendingApproval: true,
        confirmationToken,
        cooldownSeconds: 60,
        smtpDiagnostic: mailResult.diagnostic || null,
        message:
          'Driver registration received. Your account status is Pending Approval and will unlock as soon as an administrator approves it.',
      });
    } catch (error) {
      console.error('Driver signup error:', error);
      if (!hasDatabaseConfig()) {
        return res.status(503).json({ error: describeDbConnectionError(error) });
      }
      res.status(500).json({ error: 'Unable to submit driver registration.' });
    }
  });

  // Driver Login (strict Driver role check + pending/blocked enforcement)
  app.post('/api/auth/driver/login', loginRateLimiter, verifyTurnstile, async (req, res) => {
    try {
      const email = cleanString(req.body.email, 160).toLowerCase();
      const password = typeof req.body.password === 'string' ? req.body.password : '';
      if (!isValidEmail(email) || !password) {
        return res.status(400).json({ error: 'Driver email and password are required.' });
      }

      const lockState = await checkCombinedAccountLockout(email);
      if (lockState.locked) {
        res.setHeader('Retry-After', String(lockState.retryAfterSec));
        return res.status(423).json({
          error: `Account temporarily locked due to failed login attempts. Try again in ${Math.ceil(
            lockState.retryAfterSec / 60
          )} minute(s).`,
        });
      }

      const user = await getUserByEmail(email);
      if (!user || !user.passwordHash) {
        const lockInfo = await recordCombinedFailedLogin(email);
        await recordSecurityEvent({
          severity: lockInfo.justLocked ? 'high' : 'low',
          category: lockInfo.justLocked ? 'ACCOUNT_LOCKED' : 'FAILED_LOGIN',
          action: lockInfo.justLocked ? 'ACCOUNT_LOCKED' : 'DRIVER_LOGIN_FAILED',
          actorEmail: email,
          actorRole: 'driver',
          ipAddress: req.ip,
        });
        return res.status(401).json({ error: 'Invalid driver credentials.' });
      }

      if (user.role !== 'driver') {
        await recordSecurityEvent({
          severity: 'low',
          category: 'UNAUTHORIZED_ACCESS',
          action: 'CROSS_PORTAL_DRIVER_LOGIN_BLOCKED',
          actorEmail: email,
          actorRole: user.role,
          ipAddress: req.ip,
        });
        return res.status(401).json({
          error: 'Access denied: Please sign in through the Customer or Admin portal for this account.',
        });
      }

      const ok = await verifyPassword(password, user.passwordHash);
      if (!ok) {
        const lockInfo = await recordCombinedFailedLogin(email);
        await recordSecurityEvent({
          severity: lockInfo.justLocked ? 'high' : 'low',
          category: lockInfo.justLocked ? 'ACCOUNT_LOCKED' : 'FAILED_LOGIN',
          action: lockInfo.justLocked ? 'ACCOUNT_LOCKED' : 'DRIVER_LOGIN_FAILED',
          actorEmail: email,
          actorRole: 'driver',
          ipAddress: req.ip,
        });
        return res.status(401).json({ error: 'Invalid driver credentials.' });
      }

      if (user.status === 'pending') {
        return res.status(422).json({
          error:
            'Your driver account is still pending administrator approval. Please check back once approved.',
        });
      }

      if (user.status === 'blocked' || !user.isActive) {
        return res.status(401).json({
          error: 'Your driver account has been blocked or deactivated. Please contact administration.',
        });
      }

      let activeUser = user;
      if (needsPasswordRehash(user.passwordHash)) {
        try {
          const upgradedHash = await hashPassword(password);
          const [upgraded] = await db
            .update(users)
            .set({ passwordHash: upgradedHash })
            .where(eq(users.id, user.id))
            .returning();
          if (upgraded) {
            activeUser = upgraded;
            void syncUserToSupabase(upgraded);
          }
        } catch {
          // Non-blocking upgrade
        }
      }

      await clearCombinedAccountLockout(req, activeUser.email);
      const issued = await issueSessionWithCookies(res, req, activeUser, Boolean(req.body?.keepSignedIn));

      await logAudit({
        actorEmail: user.email,
        actorRole: 'driver',
        action: 'DRIVER_LOGIN',
        entityType: 'session',
        ipAddress: req.ip,
      });

      res.json({
        token: issued.token,
        persistent: issued.persistent,
        idleTimeoutSeconds: issued.idleTimeoutSeconds,
        user: {
          id: user.id,
          email: user.email,
          name: user.name,
          phone: user.phone,
          role: user.role,
          isOwner: false,
          status: user.status,
        },
      });
    } catch (error) {
      console.error('Driver login error:', error);
      res.status(500).json({ error: 'Unable to sign in.' });
    }
  });

  // Customer Sign Up (/signup and legacy /register alias)
  const handleCustomerSignup = async (req: express.Request, res: express.Response) => {
    try {
      if (req.body?.role !== undefined || req.body?.isOwner !== undefined) {
        return res.status(403).json({
          error: 'Forbidden: Account roles cannot be supplied during signup.',
        });
      }
      const name = cleanString(req.body.fullName || req.body.name, 120);
      const companyName = cleanString(req.body.companyName, 160);
      const phone = cleanString(req.body.phone, 40);
      const email = cleanString(req.body.email, 160).toLowerCase();
      const password = typeof req.body.password === 'string' ? req.body.password : '';
      const confirmPassword =
        typeof req.body.confirmPassword === 'string' ? req.body.confirmPassword : '';

      if (!name || !isValidEmail(email) || !phone) {
        return res.status(400).json({
          error: 'Full name, valid email address, and phone number are required.',
        });
      }

      if (!isStrongPassword(password)) {
        return res.status(400).json({
          error:
            'Password must be at least 8 characters and include uppercase, lowercase, and a number.',
        });
      }

      if (password !== confirmPassword) {
        return res.status(400).json({ error: 'Password and confirm password do not match.' });
      }

      const [existingEmail, existingPhone] = await Promise.all([
        getUserByEmail(email),
        getUserByPhone(phone),
      ]);
      if (existingEmail) {
        return res.status(409).json({ error: 'An account with this email already exists.' });
      }
      if (existingPhone) {
        return res.status(409).json({ error: 'An account with this phone number already exists.' });
      }

      const avatarUrl = sanitizeUploadedAvatarUrl(req.body.avatarUrl);
      const passwordHash = await hashPassword(password);
      const [created] = await db
        .insert(users)
        .values({
          uid: `cust-${crypto.randomUUID()}`,
          email,
          name,
          companyName: companyName || null,
          phone,
          avatarUrl,
          role: 'customer',
          status: 'active',
          isActive: true,
          otpEnabled: false,
          passwordHash,
        })
        .returning();
      if (created) void syncUserToSupabase(created);

      const token = signSessionToken({
        userId: created.id,
        uid: created.uid,
        email: created.email,
        name: created.name,
        role: 'customer',
        pv: passwordVersionTag(created.passwordHash),
      });
      setSessionCookie(res, token, defaultTtlForRole('customer'));

      await logAudit({
        actorEmail: created.email,
        actorRole: 'customer',
        action: 'CUSTOMER_SIGNUP',
        entityType: 'user',
        entityId: String(created.id),
        ipAddress: req.ip,
      });

      const mailResult = await sendCustomerWelcomeEmail({
        email: created.email,
        fullName: created.name,
        flow: 'CUSTOMER_SIGNUP_WELCOME',
      });
      markResendCooldown(`confirm:${created.email}`, 60);
      const confirmationToken = signActionChallengeToken(
        { email: created.email, name: created.name, role: 'customer', purpose: 'resend-confirmation' },
        900
      );

      res.status(201).json({
        token,
        confirmationToken,
        cooldownSeconds: 60,
        smtpDiagnostic: mailResult.diagnostic || null,
        user: {
          id: created.id,
          email: created.email,
          name: created.name,
          companyName: created.companyName,
          phone: created.phone,
          avatarUrl: created.avatarUrl || null,
          role: created.role,
          status: created.status,
        },
      });
    } catch (error) {
      console.error('Customer registration failed:', error);
      if (!hasDatabaseConfig()) {
        return res.status(503).json({ error: describeDbConnectionError(error) });
      }
      res.status(500).json({ error: 'Unable to create customer account.' });
    }
  };

  app.post('/api/auth/customer/signup', loginRateLimiter, verifyTurnstile, handleCustomerSignup);
  app.post('/api/auth/customer/register', loginRateLimiter, verifyTurnstile, handleCustomerSignup);

  // Resend Signup Confirmation / Welcome Email (Challenge-token or authenticated + 60s server cooldown)
  app.post('/api/auth/resend-confirmation', loginRateLimiter, optionalAuth, async (req: AuthRequest, res) => {
    try {
      const confirmationToken = cleanString(req.body.confirmationToken, 800);
      const challenge = confirmationToken
        ? verifyActionChallengeToken(confirmationToken, 'resend-confirmation')
        : null;

      const targetEmail = challenge?.email || req.user?.email;
      const targetName = challenge?.name || req.user?.name || 'Customer';
      const targetRole = challenge?.role || req.user?.role;

      if (!targetEmail || !targetRole) {
        return res.status(401).json({
          error: 'Confirmation session expired. Please sign in or re-submit your registration.',
        });
      }

      const cooldown = checkResendCooldown(`confirm:${targetEmail}`, 60);
      if (!cooldown.allowed) {
        res.setHeader('Retry-After', String(cooldown.retryAfterSec));
        return res.status(429).json({
          error: `Please wait ${cooldown.retryAfterSec}s before resending the confirmation email.`,
          retryAfterSec: cooldown.retryAfterSec,
        });
      }

      const mailResult =
        targetRole === 'driver'
          ? await sendDriverRegistrationPendingEmail({
              email: targetEmail,
              fullName: targetName,
              flow: 'RESEND_DRIVER_CONFIRMATION',
            })
          : await sendCustomerWelcomeEmail({
              email: targetEmail,
              fullName: targetName,
              flow: 'RESEND_CUSTOMER_WELCOME',
            });

      markResendCooldown(`confirm:${targetEmail}`, 60);
      res.status(mailResult.sent ? 200 : 502).json({
        sent: mailResult.sent,
        cooldownSeconds: 60,
        smtpDiagnostic: mailResult.diagnostic || null,
        message: mailResult.sent
          ? `Confirmation email re-sent to ${targetEmail}.`
          : mailResult.reason || 'Unable to deliver confirmation email.',
        error: mailResult.sent ? undefined : mailResult.reason || 'Unable to deliver confirmation email.',
      });
    } catch (error) {
      console.error('Resend confirmation error:', error);
      res.status(500).json({ error: 'Unable to resend confirmation email.' });
    }
  });

  // Customer Login (strict Customer role check)
  app.post('/api/auth/customer/login', loginRateLimiter, verifyTurnstile, async (req, res) => {
    try {
      const email = cleanString(req.body.email, 160).toLowerCase();
      const password = typeof req.body.password === 'string' ? req.body.password : '';
      if (!isValidEmail(email) || !password) {
        return res.status(400).json({ error: 'Email and password are required.' });
      }

      const lockState = await checkCombinedAccountLockout(email);
      if (lockState.locked) {
        res.setHeader('Retry-After', String(lockState.retryAfterSec));
        return res.status(423).json({
          error: `Account temporarily locked due to repeated failed attempts. Try again in ${Math.ceil(
            lockState.retryAfterSec / 60
          )} minute(s).`,
        });
      }

      const user = await getUserByEmail(email);
      if (!user || !user.passwordHash) {
        const lockInfo = await recordCombinedFailedLogin(email);
        await recordSecurityEvent({
          severity: lockInfo.justLocked ? 'high' : 'low',
          category: lockInfo.justLocked ? 'ACCOUNT_LOCKED' : 'FAILED_LOGIN',
          action: lockInfo.justLocked ? 'ACCOUNT_LOCKED' : 'CUSTOMER_LOGIN_FAILED',
          actorEmail: email,
          actorRole: 'customer',
          ipAddress: req.ip,
        });
        return res.status(401).json({ error: 'Invalid email or password.' });
      }

      if (user.role !== 'customer') {
        await recordSecurityEvent({
          severity: 'low',
          category: 'UNAUTHORIZED_ACCESS',
          action: 'CROSS_PORTAL_CUSTOMER_LOGIN_BLOCKED',
          actorEmail: email,
          actorRole: user.role,
          ipAddress: req.ip,
        });
        return res.status(401).json({
          error: 'Access denied: Please use the Driver or Admin portal to sign in with this account.',
        });
      }

      const ok = await verifyPassword(password, user.passwordHash);
      if (!ok) {
        const lockInfo = await recordCombinedFailedLogin(email);
        await recordSecurityEvent({
          severity: lockInfo.justLocked ? 'high' : 'low',
          category: lockInfo.justLocked ? 'ACCOUNT_LOCKED' : 'FAILED_LOGIN',
          action: lockInfo.justLocked ? 'ACCOUNT_LOCKED' : 'CUSTOMER_LOGIN_FAILED',
          actorEmail: email,
          actorRole: 'customer',
          ipAddress: req.ip,
        });
        return res.status(401).json({ error: 'Invalid email or password.' });
      }

      if (user.status === 'blocked' || !user.isActive) {
        return res.status(401).json({
          error: 'Your customer account has been blocked or deactivated. Please contact support.',
        });
      }

      let activeUser = user;
      if (needsPasswordRehash(user.passwordHash)) {
        try {
          const upgradedHash = await hashPassword(password);
          const [upgraded] = await db
            .update(users)
            .set({ passwordHash: upgradedHash })
            .where(eq(users.id, user.id))
            .returning();
          if (upgraded) {
            activeUser = upgraded;
            void syncUserToSupabase(upgraded);
          }
        } catch {
          // Non-blocking upgrade
        }
      }

      await clearCombinedAccountLockout(req, activeUser.email);
      const issued = await issueSessionWithCookies(res, req, activeUser, Boolean(req.body?.keepSignedIn));

      res.json({
        token: issued.token,
        persistent: issued.persistent,
        idleTimeoutSeconds: issued.idleTimeoutSeconds,
        user: {
          id: user.id,
          email: user.email,
          name: user.name,
          companyName: user.companyName,
          phone: user.phone,
          role: user.role,
          isOwner: false,
          status: user.status,
        },
      });
    } catch (error) {
      console.error('Customer login error:', error);
      res.status(500).json({ error: 'Unable to sign in.' });
    }
  });

  // Silent 30-day persistent refresh-token rotation (HttpOnly cookie + CSRF protected)
  app.post('/api/auth/refresh', publicWriteRateLimiter, async (req, res) => {
    try {
      await hydrateRuntimeSessionSettings();
      if (!verifyCsrfForCookieAuth(req)) {
        return res.status(403).json({ error: 'Forbidden: Cross-site request check failed.' });
      }
      const rawRefresh = extractRefreshCookie(req);
      if (!rawRefresh) {
        return res.status(401).json({ error: 'No persistent session found.' });
      }
      const tokenHash = hashRefreshToken(rawRefresh);
      const rows = await db
        .select()
        .from(sessionRefreshTokens)
        .where(eq(sessionRefreshTokens.tokenHash, tokenHash))
        .limit(1);
      const row = rows[0];
      if (!row) {
        clearRefreshCookie(res);
        return res.status(401).json({ error: 'Invalid or expired refresh session.' });
      }
      if (row.revokedAt) {
        // Refresh token reuse detected -> revoke entire token family immediately
        await db
          .update(sessionRefreshTokens)
          .set({ revokedAt: new Date() })
          .where(and(eq(sessionRefreshTokens.familyId, row.familyId), isNull(sessionRefreshTokens.revokedAt)));
        clearSessionCookie(res);
        clearRefreshCookie(res);
        await recordSecurityEvent({
          severity: 'high',
          category: 'UNAUTHORIZED_ACCESS',
          action: 'REFRESH_TOKEN_REUSE_DETECTED',
          entityType: 'session',
          entityId: String(row.userId),
          details: 'Revoked refresh token family after reuse detection',
          ipAddress: req.ip,
        });
        return res.status(401).json({
          error: 'This session was signed out for security. Please sign in again.',
          sessionRevoked: true,
        });
      }
      if (row.expiresAt < new Date()) {
        await db
          .update(sessionRefreshTokens)
          .set({ revokedAt: new Date() })
          .where(eq(sessionRefreshTokens.id, row.id));
        clearRefreshCookie(res);
        return res.status(401).json({ error: 'Persistent session expired. Please sign in again.' });
      }

      const dbUser = await getUserById(row.userId);
      const currentSv = dbUser?.sessionVersion ?? 1;
      if (!dbUser || !dbUser.isActive || dbUser.status !== 'active' || row.sessionVersion !== currentSv) {
        await db
          .update(sessionRefreshTokens)
          .set({ revokedAt: new Date() })
          .where(eq(sessionRefreshTokens.id, row.id));
        clearSessionCookie(res);
        clearRefreshCookie(res);
        return res.status(401).json({
          error: 'This session is no longer active. Please sign in again.',
          sessionRevoked: true,
        });
      }

      const now = new Date();
      await db
        .update(sessionRefreshTokens)
        .set({ revokedAt: now, lastUsedAt: now })
        .where(eq(sessionRefreshTokens.id, row.id));

      const nextRawRefresh = generateRefreshTokenSecret();
      const nextTokenHash = hashRefreshToken(nextRawRefresh);
      const nextExpiresAt = new Date(Date.now() + PERSISTENT_SESSION_TTL_SECONDS * 1000);
      await db.insert(sessionRefreshTokens).values({
        userId: dbUser.id,
        familyId: row.familyId,
        tokenHash: nextTokenHash,
        sessionVersion: currentSv,
        userAgent: cleanSingleLineString(req.headers['user-agent'], 250) || row.userAgent,
        expiresAt: nextExpiresAt,
      });

      const role = dbUser.role as 'admin' | 'driver' | 'customer';
      const nextJwt = signSessionToken({
        userId: dbUser.id,
        uid: dbUser.uid,
        email: dbUser.email,
        name: dbUser.name,
        role,
        otpVerified: true,
        remember: true,
        sv: currentSv,
        pv: passwordVersionTag(dbUser.passwordHash),
      });
      setSessionCookie(res, nextJwt, defaultTtlForRole(role, true));
      setRefreshCookie(res, nextRawRefresh, PERSISTENT_SESSION_TTL_SECONDS);

      res.json({
        token: nextJwt,
        persistent: true,
        idleTimeoutSeconds: getInactivityTimeoutSeconds(),
        user: {
          id: dbUser.id,
          email: dbUser.email,
          name: dbUser.name,
          companyName: dbUser.companyName,
          phone: dbUser.phone,
          role: dbUser.role,
          isOwner: isOwnerUser(dbUser),
          status: dbUser.status,
          hasPassword: Boolean(dbUser.passwordHash),
        },
      });
    } catch (error) {
      console.error('Session refresh failed:', error);
      res.status(500).json({ error: 'Unable to refresh session.' });
    }
  });

  // Logout (revokes session token, refresh token & clears HttpOnly cookies)
  app.post('/api/auth/logout', async (req, res) => {
    const { token } = extractToken(req);
    const rawRefresh = extractRefreshCookie(req);
    const reason = cleanSingleLineString(req.body?.reason, 32);
    if (reason === 'inactivity' && token) {
      const payload = verifySessionToken(token, { touchIdle: false, enforceIdle: false });
      if (payload?.email) {
        void logAudit({
          actorEmail: payload.email,
          actorRole: payload.role,
          action: 'SESSION_INACTIVITY_TIMEOUT',
          entityType: 'session',
          entityId: String(payload.userId),
          details: `Auto-logged out after ${formatIdleDurationLabel(getInactivityTimeoutSeconds())} of inactivity`,
          ipAddress: req.ip,
        });
      }
    }
    if (rawRefresh) {
      try {
        await db
          .update(sessionRefreshTokens)
          .set({ revokedAt: new Date() })
          .where(eq(sessionRefreshTokens.tokenHash, hashRefreshToken(rawRefresh)));
      } catch {
        // Non-blocking DB cleanup
      }
    }
    revokeSessionToken(token);
    clearSessionCookie(res);
    clearRefreshCookie(res);
    res.json({ success: true });
  });

  // Sign out of all devices (increments session_version & revokes all refresh tokens)
  app.post('/api/auth/logout-all', requireAuth, async (req: AuthRequest, res) => {
    try {
      if (req.headers.cookie && !verifyCsrfForCookieAuth(req)) {
        return res.status(403).json({ error: 'Forbidden: Cross-site request check failed.' });
      }
      const userId = req.user!.id;
      const { token } = extractToken(req);
      await db
        .update(users)
        .set({ sessionVersion: sql`${users.sessionVersion} + 1` })
        .where(eq(users.id, userId));
      await db
        .update(sessionRefreshTokens)
        .set({ revokedAt: new Date() })
        .where(and(eq(sessionRefreshTokens.userId, userId), isNull(sessionRefreshTokens.revokedAt)));
      revokeSessionToken(token);
      clearSessionCookie(res);
      clearRefreshCookie(res);

      await logAudit({
        actorEmail: req.user!.email,
        actorRole: req.user!.role,
        action: 'SIGN_OUT_ALL_DEVICES',
        entityType: 'session',
        entityId: String(userId),
        details: 'Revoked all active sessions and refresh tokens across devices',
        ipAddress: req.ip,
      });
      res.json({ success: true, message: 'Signed out of all devices.' });
    } catch (error) {
      console.error('Logout all devices error:', error);
      res.status(500).json({ error: 'Unable to sign out of all devices.' });
    }
  });

  // Sensitive action re-verification (Password, TOTP, Passkey, or Firebase ID token)
  app.post('/api/auth/reverify', requireAuth, async (req: AuthRequest, res) => {
    try {
      const dbUser = await getUserById(req.user!.id);
      if (!dbUser || !dbUser.isActive || dbUser.status !== 'active') {
        return res.status(401).json({ error: 'Account unavailable.' });
      }

      let verifiedMethod: string | null = null;
      const password = typeof req.body?.password === 'string' ? req.body.password : '';
      const totpCode = cleanSingleLineString(req.body?.totpCode, 12);
      const passkeyChallengeToken = cleanString(req.body?.passkeyChallengeToken, 1200);
      const passkeyResponse = req.body?.passkeyResponse;

      if (password && dbUser.passwordHash) {
        const ok = await verifyPassword(password, dbUser.passwordHash);
        if (ok) verifiedMethod = 'password';
      }

      if (!verifiedMethod && totpCode && dbUser.totpEnabled && dbUser.totpSecretEncrypted) {
        if (verifyTotpCodeForUser(dbUser.totpSecretEncrypted, totpCode)) {
          verifiedMethod = 'totp';
        }
      }

      if (!verifiedMethod && passkeyChallengeToken && passkeyResponse?.id) {
        const challengePayload = verifyWebAuthnChallenge(passkeyChallengeToken, 'login');
        if (challengePayload) {
          const credRows = await db
            .select()
            .from(webauthnCredentials)
            .where(
              and(
                eq(webauthnCredentials.credentialId, String(passkeyResponse.id)),
                eq(webauthnCredentials.userId, dbUser.id)
              )
            )
            .limit(1);
          const cred = credRows[0];
          if (cred) {
            const { rpID, expectedOrigin } = getWebAuthnRpConfig(req);
            const verification = await verifyAuthenticationResponse({
              response: passkeyResponse,
              expectedChallenge: challengePayload.challenge,
              expectedOrigin,
              expectedTopOrigin: ['https://aistudio.google.com', ...expectedOrigin],
              expectedRPID: rpID,
              requireUserVerification: false,
              credential: {
                id: cred.credentialId,
                publicKey: new Uint8Array(Buffer.from(cred.publicKey, 'base64url')),
                counter: cred.counter,
                transports: cred.transports ? JSON.parse(cred.transports) : undefined,
              },
            });
            if (verification.verified) {
              revokeWebAuthnChallenge(challengePayload);
              await db
                .update(webauthnCredentials)
                .set({
                  counter: verification.authenticationInfo.newCounter,
                  lastUsedAt: new Date(),
                })
                .where(eq(webauthnCredentials.id, cred.id));
              verifiedMethod = 'passkey';
            }
          }
        }
      }

      if (!verifiedMethod) {
        return res.status(401).json({
          error: 'Identity verification failed. Enter your current password, authenticator code, or use a Passkey.',
        });
      }

      const reauthToken = signActionChallengeToken(
        {
          email: dbUser.email,
          role: dbUser.role as 'admin' | 'driver' | 'customer',
          userId: dbUser.id,
          sv: dbUser.sessionVersion ?? 1,
          purpose: 'sensitive-reauth',
        },
        300
      );

      await logAudit({
        actorEmail: dbUser.email,
        actorRole: dbUser.role,
        action: 'ADMIN_SENSITIVE_REAUTH',
        entityType: 'session',
        entityId: String(dbUser.id),
        details: `Verified via ${verifiedMethod}`,
        ipAddress: req.ip,
      });

      res.json({ reauthToken, expiresInSeconds: 300, method: verifiedMethod });
    } catch (error) {
      console.error('Sensitive reverify failed:', error);
      res.status(500).json({ error: 'Unable to complete re-verification.' });
    }
  });

  // Session Keepalive (slides HttpOnly cookie TTL & extends server-side inactivity timer)
  app.post('/api/auth/keepalive', requireAuth, async (req: AuthRequest, res) => {
    await hydrateRuntimeSessionSettings();
    const { token } = extractToken(req);
    let nextToken: string | undefined;
    if (token && token.startsWith('gmg.') && req.user) {
      const dbUser = await getUserById(req.user.id);
      const role = req.user.role;
      const remember = Boolean(req.user.rememberSession);
      nextToken = signSessionToken({
        userId: req.user.id,
        uid: req.user.uid,
        email: req.user.email,
        name: req.user.name,
        role,
        otpVerified: req.user.otpVerified ?? true,
        remember,
        sv: dbUser?.sessionVersion ?? req.user.sessionVersion ?? 1,
        pv: passwordVersionTag(dbUser?.passwordHash),
      });
      setSessionCookie(res, nextToken, defaultTtlForRole(role, remember));
      revokeSessionToken(token);
    }
    res.json({
      ok: true,
      ...(nextToken ? { token: nextToken } : {}),
      persistent: Boolean(req.user?.rememberSession),
      idleTimeoutSeconds: getInactivityTimeoutSeconds(),
      role: req.user?.role,
    });
  });

  // Forgot Password (issues 15-min single-use reset link over HTTPS email; never exposes account existence or SMTP internals)
  app.post('/api/auth/forgot-password', loginRateLimiter, verifyTurnstile, async (req, res) => {
    try {
      await ensureInitialSeed();
      const email = cleanString(req.body.email, 160).toLowerCase();
      const portalRole = cleanString(req.body.portalRole, 20);
      if (!isValidEmail(email)) {
        return res.status(400).json({ error: 'Please enter a valid email address.' });
      }

      const cooldownKey = `forgot:${req.ip || 'unknown'}:${email}`;
      const cooldown = checkResendCooldown(cooldownKey, 60);
      if (!cooldown.allowed) {
        res.setHeader('Retry-After', String(cooldown.retryAfterSec));
        return res.status(429).json({
          error: `Please wait ${cooldown.retryAfterSec}s before requesting another password reset email.`,
          retryAfterSec: cooldown.retryAfterSec,
        });
      }

      const genericSuccessMsg =
        'If an active account matches that email address, a password reset link expiring in 15 minutes has been sent.';
      const user = await getUserByEmail(email);
      if (user && !isOwnerUser(user) && (portalRole === 'admin' || user.role === 'admin')) {
        await ensureAdminCacheHydrated(true);
      }

      let mailResult: Awaited<ReturnType<typeof sendPasswordResetEmail>> | null = null;
      const adminResetAllowed =
        portalRole === 'admin' || user?.role === 'admin' ? isOwnerUser(user) : true;
      if (
        user &&
        user.isActive &&
        user.status === 'active' &&
        adminResetAllowed &&
        (!portalRole || user.role === portalRole)
      ) {
        const rawToken = crypto.randomBytes(32).toString('hex');
        const tokenHash = hashResetToken(rawToken);
        const expiresAt = new Date(Date.now() + 15 * 60 * 1000);

        await db.insert(passwordResets).values({
          userId: user.id,
          email: user.email,
          role: user.role,
          tokenHash,
          expiresAt,
          used: false,
        });

        const resetUrl = `${getAppBaseUrl(req)}/reset-password?token=${encodeURIComponent(
          rawToken
        )}&portal=${encodeURIComponent(user.role)}`;

        mailResult = await sendPasswordResetEmail({
          email: user.email,
          name: user.name,
          role: user.role,
          resetUrl,
          flow: `FORGOT_PASSWORD_${user.role.toUpperCase()}`,
        });

        await logAudit({
          actorEmail: user.email,
          actorRole: user.role,
          action: 'FORGOT_PASSWORD_REQUEST',
          entityType: 'user',
          entityId: String(user.id),
          ipAddress: req.ip,
        });
      }

      markResendCooldown(cooldownKey, 60);

      // Keep internal error codes/hostnames out of public responses; only report whether delivery is available
      const transportReady = getSmtpDetailedIssue() === null;
      const emailServiceAvailable = mailResult ? Boolean(mailResult.sent) : transportReady;

      res.json({
        success: true,
        emailServiceAvailable,
        cooldownSeconds: 60,
        message: emailServiceAvailable
          ? genericSuccessMsg
          : 'Email service temporarily unavailable.',
      });
    } catch (error) {
      console.error('Forgot password error:', error);
      res.status(500).json({ error: 'Unable to process password reset request.' });
    }
  });

  // Pre-validate Reset Token (separates Invalid reset link vs Reset link expired without exposing user data)
  app.get('/api/auth/reset-password/validate', loginRateLimiter, async (req, res) => {
    try {
      const token = cleanString(String(req.query.token || ''), 200);
      if (!/^[a-f0-9]{64}$/i.test(token)) {
        return res.status(400).json({
          valid: false,
          status: 'invalid',
          error: 'Invalid reset link.',
        });
      }

      const tokenHash = hashResetToken(token);
      const rows = await db
        .select({
          used: passwordResets.used,
          expiresAt: passwordResets.expiresAt,
          role: passwordResets.role,
        })
        .from(passwordResets)
        .where(eq(passwordResets.tokenHash, tokenHash))
        .limit(1);
      const record = rows[0];

      if (!record || record.used) {
        return res.status(400).json({
          valid: false,
          status: 'invalid',
          error: 'Invalid reset link.',
        });
      }

      if (record.expiresAt < new Date()) {
        return res.status(400).json({
          valid: false,
          status: 'expired',
          error: 'Reset link expired.',
        });
      }

      res.json({
        valid: true,
        status: 'valid',
        portal: record.role,
      });
    } catch (error) {
      console.error('Validate reset token error:', error);
      res.status(500).json({ valid: false, status: 'invalid', error: 'Unable to verify reset link.' });
    }
  });

  // Complete Password Reset
  app.post('/api/auth/reset-password', loginRateLimiter, async (req, res) => {
    try {
      const token = cleanString(req.body.token, 200);
      const password = typeof req.body.password === 'string' ? req.body.password : '';
      const confirmPassword =
        typeof req.body.confirmPassword === 'string' ? req.body.confirmPassword : '';

      if (!/^[a-f0-9]{64}$/i.test(token)) {
        return res.status(400).json({ error: 'Invalid reset link.', status: 'invalid' });
      }
      if (!isStrongPassword(password)) {
        return res.status(400).json({
          error:
            'New password must be at least 8 characters and include uppercase, lowercase, and a number.',
        });
      }
      if (password !== confirmPassword) {
        return res.status(400).json({ error: 'Password and confirm password do not match.' });
      }

      const tokenHash = hashResetToken(token);
      const rows = await db
        .select()
        .from(passwordResets)
        .where(eq(passwordResets.tokenHash, tokenHash))
        .limit(1);
      const record = rows[0];

      if (!record || record.used) {
        return res.status(400).json({ error: 'Invalid reset link.', status: 'invalid' });
      }

      if (record.expiresAt < new Date()) {
        return res.status(400).json({ error: 'Reset link expired.', status: 'expired' });
      }

      const [claimedReset] = await db
        .update(passwordResets)
        .set({ used: true })
        .where(
          and(
            eq(passwordResets.id, record.id),
            eq(passwordResets.used, false),
            gt(passwordResets.expiresAt, new Date())
          )
        )
        .returning();

      if (!claimedReset) {
        return res.status(400).json({ error: 'Invalid reset link.', status: 'invalid' });
      }

      const passwordHash = await hashPassword(password);
      const [resetUser] = await db
        .update(users)
        .set({ passwordHash, emailVerified: true })
        .where(eq(users.id, record.userId))
        .returning();
      if (resetUser) void syncUserToSupabase(resetUser);

      await db
        .update(passwordResets)
        .set({ used: true })
        .where(eq(passwordResets.userId, record.userId));

      await clearCombinedAccountLockout(req, record.email);

      await logAudit({
        actorEmail: record.email,
        actorRole: record.role,
        action: 'RESET_PASSWORD_COMPLETED',
        entityType: 'user',
        entityId: String(record.userId),
        ipAddress: req.ip,
      });

      if (resetUser) {
        void sendPasswordChangedNotificationEmail({
          email: resetUser.email,
          name: resetUser.name,
          role: resetUser.role,
          flow: `RESET_PASSWORD_${resetUser.role.toUpperCase()}`,
        }).catch(() => {});
      }

      res.json({
        success: true,
        portal: record.role,
        message: 'Password updated successfully.',
      });
    } catch (error) {
      console.error('Reset password error:', error);
      res.status(500).json({ error: 'Unable to reset password.' });
    }
  });

  // Change Password (Self-Service for logged-in Customer, Driver, or Admin)
  app.post('/api/auth/change-password', requireAuth, async (req: AuthRequest, res) => {
    try {
      if (req.user!.role === 'admin' && !(await verifySensitiveActionReauth(req, res))) {
        return;
      }
      const currentPassword =
        typeof req.body.currentPassword === 'string' ? req.body.currentPassword : '';
      const newPassword = typeof req.body.newPassword === 'string' ? req.body.newPassword : '';
      const confirmPassword =
        typeof req.body.confirmPassword === 'string' ? req.body.confirmPassword : '';

      if (!isStrongPassword(newPassword)) {
        return res.status(400).json({
          error:
            'New password must be at least 8 characters and include uppercase, lowercase, and a number.',
        });
      }
      if (newPassword !== confirmPassword) {
        return res.status(400).json({ error: 'New password and confirmation do not match.' });
      }

      const dbUser = await getUserById(req.user!.id);
      if (!dbUser) {
        return res.status(404).json({ error: 'User account not found.' });
      }

      if (dbUser.passwordHash) {
        if (!currentPassword) {
          return res.status(400).json({ error: 'Current password is required.' });
        }
        const ok = await verifyPassword(currentPassword, dbUser.passwordHash);
        if (!ok) {
          return res.status(401).json({ error: 'Current password is incorrect.' });
        }
      }

      const passwordHash = await hashPassword(newPassword);
      const [updatedUser] = await db
        .update(users)
        .set({ passwordHash })
        .where(eq(users.id, req.user!.id))
        .returning();

      if (updatedUser) {
        void syncUserToSupabase(updatedUser);
      }

      const nextRole = (updatedUser?.role || req.user!.role) as 'admin' | 'driver' | 'customer';
      const remember = Boolean(req.user!.rememberSession);
      const nextSessionToken = signSessionToken({
        userId: req.user!.id,
        uid: updatedUser?.uid || req.user!.uid,
        email: updatedUser?.email || req.user!.email,
        name: updatedUser?.name || req.user!.name,
        role: nextRole,
        otpVerified: req.user!.otpVerified ?? true,
        remember,
        sv: updatedUser?.sessionVersion ?? req.user!.sessionVersion ?? 1,
        pv: passwordVersionTag(passwordHash),
      });
      setSessionCookie(res, nextSessionToken, defaultTtlForRole(nextRole, remember));

      await logAudit({
        actorEmail: req.user!.email,
        actorRole: req.user!.role,
        action: 'CHANGE_PASSWORD',
        entityType: 'user',
        entityId: String(req.user!.id),
        ipAddress: req.ip,
      });

      res.json({
        success: true,
        token: nextSessionToken,
        persistent: remember,
        idleTimeoutSeconds: getInactivityTimeoutSeconds(),
        message: 'Password updated successfully.',
      });
    } catch (error) {
      console.error('Change password error:', error);
      res.status(500).json({ error: 'Unable to change password.' });
    }
  });

  // Current Authenticated Profile (works for HttpOnly Cookie, Bearer Token, & Firebase Google Sign-In)
  app.get('/api/auth/me', requireAuth, async (req: AuthRequest, res) => {
    try {
      await hydrateRuntimeSessionSettings();
      const fullUser = await db
        .select({
          id: users.id,
          uid: users.uid,
          email: users.email,
          name: users.name,
          companyName: users.companyName,
          phone: users.phone,
          avatarUrl: users.avatarUrl,
          role: users.role,
          status: users.status,
          totpEnabled: users.totpEnabled,
          sessionVersion: users.sessionVersion,
          createdAt: users.createdAt,
          passwordHash: users.passwordHash,
        })
        .from(users)
        .where(eq(users.id, req.user!.id))
        .limit(1);
      if (fullUser[0]) {
        const { token, viaCookie } = extractToken(req);
        const keepSignedInRequested =
          req.query.keepSignedIn === '1' || req.headers['x-keep-signed-in'] === '1';
        let persistent = Boolean(req.user?.rememberSession);
        if (!viaCookie && token && !token.startsWith('gmg.')) {
          const cookies = parseCookies(req.headers.cookie);
          const existingCookiePayload = cookies[SESSION_COOKIE_NAME]
            ? verifySessionToken(cookies[SESSION_COOKIE_NAME], { touchIdle: false, enforceIdle: false })
            : null;
          if (
            !existingCookiePayload ||
            existingCookiePayload.userId !== fullUser[0].id ||
            (keepSignedInRequested && !existingCookiePayload.remember)
          ) {
            const issued = await issueSessionWithCookies(res, req, fullUser[0], keepSignedInRequested);
            persistent = issued.persistent;
          } else {
            persistent = Boolean(existingCookiePayload.remember);
          }
        }
        const { passwordHash, uid: _uid, sessionVersion: _sv, ...safeUser } = fullUser[0];
        return res.json({
          persistent,
          idleTimeoutSeconds: getInactivityTimeoutSeconds(),
          user: {
            ...safeUser,
            isOwner: isOwnerUser(fullUser[0]),
            hasPassword: Boolean(passwordHash),
          },
        });
      }
      res.json({
        user: req.user,
        persistent: Boolean(req.user?.rememberSession),
        idleTimeoutSeconds: getInactivityTimeoutSeconds(),
      });
    } catch (error) {
      res.status(500).json({ error: 'Unable to load account profile.' });
    }
  });

  /* ---------------- AUTHENTICATOR APP TOTP 2FA ---------------- */

  app.get('/api/auth/totp/status', requireAuth, async (req: AuthRequest, res) => {
    try {
      const dbUser = await getUserById(req.user!.id);
      if (!dbUser) return res.status(404).json({ error: 'Account not found.' });
      res.json({ totpEnabled: Boolean(dbUser.totpEnabled && dbUser.totpSecretEncrypted) });
    } catch {
      res.status(500).json({ error: 'Unable to load 2FA status.' });
    }
  });

  app.post('/api/auth/totp/setup', requireAuth, async (req: AuthRequest, res) => {
    try {
      const dbUser = await getUserById(req.user!.id);
      if (!dbUser) return res.status(404).json({ error: 'Account not found.' });

      const secret = new OTPAuth.Secret({ size: 20 });
      const totp = new OTPAuth.TOTP({
        issuer: 'GMG TRANSPORT LLC',
        label: dbUser.email,
        algorithm: 'SHA1',
        digits: 6,
        period: 30,
        secret,
      });
      const otpauthUri = totp.toString();
      const qrDataUrl = await QRCode.toDataURL(otpauthUri, { width: 220, margin: 1 });
      const setupToken = encryptSecretValue(
        JSON.stringify({
          userId: dbUser.id,
          secretBase32: secret.base32,
          exp: Math.floor(Date.now() / 1000) + 600,
        })
      );

      res.json({
        qrDataUrl,
        manualKey: secret.base32,
        setupToken,
      });
    } catch (error) {
      console.error('TOTP setup failed:', error);
      res.status(500).json({ error: 'Unable to initialize Authenticator 2FA setup.' });
    }
  });

  app.post('/api/auth/totp/enable', requireAuth, async (req: AuthRequest, res) => {
    try {
      const setupToken = cleanString(req.body.setupToken, 1000);
      const code = cleanString(req.body.code, 12);
      if (!setupToken || !/^\d{6}$/.test(code)) {
        return res.status(400).json({ error: 'Enter a valid 6-digit code from your authenticator app.' });
      }

      const raw = decryptSecretValue(setupToken);
      if (!raw) {
        return res.status(400).json({ error: '2FA setup session expired. Please generate a new QR code.' });
      }
      const parsed = JSON.parse(raw) as { userId: number; secretBase32: string; exp: number };
      if (parsed.userId !== req.user!.id || parsed.exp < Math.floor(Date.now() / 1000)) {
        return res.status(400).json({ error: '2FA setup session expired. Please generate a new QR code.' });
      }

      const totp = new OTPAuth.TOTP({
        issuer: 'GMG TRANSPORT LLC',
        algorithm: 'SHA1',
        digits: 6,
        period: 30,
        secret: OTPAuth.Secret.fromBase32(parsed.secretBase32),
      });
      if (totp.validate({ token: code, window: 1 }) === null) {
        return res.status(400).json({ error: 'Authenticator code did not match. Please try again.' });
      }

      const [totpEnabledUser] = await db
        .update(users)
        .set({
          totpSecretEncrypted: encryptSecretValue(parsed.secretBase32),
          totpEnabled: true,
        })
        .where(eq(users.id, req.user!.id))
        .returning();
      if (totpEnabledUser) void syncUserToSupabase(totpEnabledUser);

      await logAudit({
        actorEmail: req.user!.email,
        actorRole: req.user!.role,
        action: 'TOTP_2FA_ENABLED',
        entityType: 'user',
        entityId: String(req.user!.id),
        ipAddress: req.ip,
      });

      res.json({ totpEnabled: true, message: 'Authenticator App 2FA is now enabled.' });
    } catch {
      res.status(500).json({ error: 'Unable to enable Authenticator App 2FA.' });
    }
  });

  app.post('/api/auth/totp/disable', requireAuth, async (req: AuthRequest, res) => {
    try {
      const code = cleanString(req.body.code, 12);
      const password = typeof req.body.password === 'string' ? req.body.password : '';
      const dbUser = await getUserById(req.user!.id);
      if (!dbUser) return res.status(404).json({ error: 'Account not found.' });

      const validTotp =
        Boolean(dbUser.totpEnabled && dbUser.totpSecretEncrypted) &&
        verifyTotpCodeForUser(dbUser.totpSecretEncrypted, code);
      const validPassword =
        Boolean(dbUser.passwordHash && password) && (await verifyPassword(password, dbUser.passwordHash!));

      if (!validTotp && !validPassword) {
        return res.status(401).json({
          error: 'Confirm with your current 6-digit authenticator code or account password to disable 2FA.',
        });
      }

      const [totpDisabledUser] = await db
        .update(users)
        .set({ totpEnabled: false, totpSecretEncrypted: null })
        .where(eq(users.id, req.user!.id))
        .returning();
      if (totpDisabledUser) void syncUserToSupabase(totpDisabledUser);

      await logAudit({
        actorEmail: req.user!.email,
        actorRole: req.user!.role,
        action: 'TOTP_2FA_DISABLED',
        entityType: 'user',
        entityId: String(req.user!.id),
        ipAddress: req.ip,
      });

      res.json({ totpEnabled: false, message: 'Authenticator App 2FA has been disabled.' });
    } catch {
      res.status(500).json({ error: 'Unable to disable Authenticator App 2FA.' });
    }
  });

  /* ---------------- PASSKEYS (WEBAUTHN / FIDO2) ---------------- */

  app.get('/api/auth/passkeys', requireAuth, async (req: AuthRequest, res) => {
    try {
      const rows = await db
        .select({
          id: webauthnCredentials.id,
          label: webauthnCredentials.label,
          deviceType: webauthnCredentials.deviceType,
          backedUp: webauthnCredentials.backedUp,
          createdAt: webauthnCredentials.createdAt,
          lastUsedAt: webauthnCredentials.lastUsedAt,
        })
        .from(webauthnCredentials)
        .where(eq(webauthnCredentials.userId, req.user!.id))
        .orderBy(desc(webauthnCredentials.createdAt));
      res.json({ passkeys: rows });
    } catch {
      res.status(500).json({ error: 'Unable to load passkeys.' });
    }
  });

  app.post('/api/auth/passkey/register-options', requireAuth, async (req: AuthRequest, res) => {
    try {
      const dbUser = await getUserById(req.user!.id);
      if (!dbUser) return res.status(404).json({ error: 'Account not found.' });

      const existing = await db
        .select()
        .from(webauthnCredentials)
        .where(eq(webauthnCredentials.userId, dbUser.id));

      const { rpName, rpID } = getWebAuthnRpConfig(req);
      const options = await generateRegistrationOptions({
        rpName,
        rpID,
        userName: dbUser.email,
        userID: new TextEncoder().encode(String(dbUser.id)),
        userDisplayName: dbUser.name,
        attestationType: 'none',
        excludeCredentials: existing.map((c) => ({
          id: c.credentialId,
          transports: c.transports ? JSON.parse(c.transports) : undefined,
        })),
        authenticatorSelection: {
          residentKey: 'preferred',
          userVerification: 'preferred',
        },
      });

      const challengeToken = signWebAuthnChallenge({
        challenge: options.challenge,
        purpose: 'register',
        userId: dbUser.id,
      });

      res.json({ options, challengeToken });
    } catch (error) {
      console.error('Passkey register options error:', error);
      res.status(500).json({ error: 'Unable to start passkey registration.' });
    }
  });

  app.post('/api/auth/passkey/register-verify', requireAuth, async (req: AuthRequest, res) => {
    try {
      const challengeToken = cleanString(req.body.challengeToken, 1200);
      const label = cleanSingleLineString(req.body.label, 60) || 'Registered Passkey';
      const attestationResponse = req.body.response;

      const challengePayload = verifyWebAuthnChallenge(challengeToken, 'register');
      if (!challengePayload || challengePayload.userId !== req.user!.id) {
        return res.status(400).json({ error: 'Passkey registration challenge expired or invalid.' });
      }

      const { rpID, expectedOrigin } = getWebAuthnRpConfig(req);
      const verification = await verifyRegistrationResponse({
        response: attestationResponse,
        expectedChallenge: challengePayload.challenge,
        expectedOrigin,
        expectedRPID: rpID,
        requireUserVerification: false,
      });

      if (!verification.verified || !verification.registrationInfo) {
        return res.status(400).json({ error: 'Passkey verification failed.' });
      }

      revokeWebAuthnChallenge(challengePayload);
      const { credential, credentialDeviceType, credentialBackedUp } =
        verification.registrationInfo;

      await db.insert(webauthnCredentials).values({
        userId: req.user!.id,
        credentialId: credential.id,
        publicKey: Buffer.from(credential.publicKey).toString('base64url'),
        counter: credential.counter,
        transports: JSON.stringify(credential.transports || []),
        deviceType: credentialDeviceType,
        backedUp: Boolean(credentialBackedUp),
        label,
      });

      await logAudit({
        actorEmail: req.user!.email,
        actorRole: req.user!.role,
        action: 'PASSKEY_REGISTERED',
        entityType: 'webauthn',
        entityId: label,
        ipAddress: req.ip,
      });

      res.json({ verified: true, message: 'Passkey registered successfully.' });
    } catch (error: any) {
      console.error('Passkey register verify error:', error);
      res.status(400).json({ error: error?.message || 'Unable to verify passkey registration.' });
    }
  });

  app.delete('/api/auth/passkeys/:id', requireAuth, async (req: AuthRequest, res) => {
    try {
      if (req.user!.role === 'admin' && !(await verifySensitiveActionReauth(req, res))) {
        return;
      }
      const id = parsePositiveId(req.params.id);
      if (!id) return res.status(400).json({ error: 'Invalid passkey ID.' });

      const deleted = await db
        .delete(webauthnCredentials)
        .where(and(eq(webauthnCredentials.id, id), eq(webauthnCredentials.userId, req.user!.id)))
        .returning({ id: webauthnCredentials.id });

      if (deleted.length === 0) {
        return res.status(404).json({ error: 'Passkey not found.' });
      }

      await logAudit({
        actorEmail: req.user!.email,
        actorRole: req.user!.role,
        action: 'PASSKEY_REMOVED',
        entityType: 'webauthn',
        entityId: String(id),
        ipAddress: req.ip,
      });

      res.json({ deleted: true });
    } catch {
      res.status(500).json({ error: 'Unable to remove passkey.' });
    }
  });

  app.post('/api/auth/passkey/login-options', loginRateLimiter, async (req, res) => {
    try {
      await ensureInitialSeed();
      const portalRole = cleanString(req.body.portalRole, 20) as 'admin' | 'driver' | 'customer';
      if (!['admin', 'driver', 'customer'].includes(portalRole)) {
        return res.status(400).json({ error: 'Invalid portal role.' });
      }
      const email = cleanString(req.body.email, 160).toLowerCase();
      if (portalRole === 'admin' && email && !isOwnerEmailAddress(email)) {
        return res.status(403).json({
          error: 'Forbidden: Only authorized admin accounts can use Admin Portal passkeys.',
        });
      }

      const authorizedAdmins = getAuthorizedAdminEmails();
      const portalPasskeys = await db
        .select({ id: webauthnCredentials.id })
        .from(webauthnCredentials)
        .innerJoin(users, eq(webauthnCredentials.userId, users.id))
        .where(
          portalRole === 'admin'
            ? and(eq(users.role, 'admin'), inArray(users.email, authorizedAdmins))
            : eq(users.role, portalRole)
        )
        .limit(1);

      if (portalPasskeys.length === 0) {
        return res.status(400).json({
          error:
            portalRole === 'admin'
              ? 'No Passkey is registered for the Owner Admin portal yet. Sign in with Owner Google Sign-In or email & password first, then add a Passkey under Dashboard → Settings.'
              : `No Passkey is registered for the ${portalRole} portal yet. Sign in first, then add a Passkey in your security settings.`,
          noPasskeysRegistered: true,
        });
      }

      let allowCredentials:
        | Array<{ id: string; transports?: any }>
        | undefined;
      if (email && isValidEmail(email)) {
        const user = await getUserByEmail(email);
        if (user && user.role === portalRole && (portalRole !== 'admin' || isOwnerUser(user))) {
          const creds = await db
            .select()
            .from(webauthnCredentials)
            .where(eq(webauthnCredentials.userId, user.id));
          if (creds.length > 0) {
            allowCredentials = creds.map((c) => ({
              id: c.credentialId,
              transports: c.transports ? JSON.parse(c.transports) : undefined,
            }));
          }
        }
      }

      const { rpID } = getWebAuthnRpConfig(req);
      const options = await generateAuthenticationOptions({
        rpID,
        userVerification: 'preferred',
        allowCredentials,
      });

      const challengeToken = signWebAuthnChallenge({
        challenge: options.challenge,
        purpose: 'login',
        portalRole,
      });

      res.json({ options, challengeToken });
    } catch (error) {
      console.error('Passkey login options error:', error);
      res.status(500).json({ error: 'Unable to start passkey sign-in.' });
    }
  });

  app.post('/api/auth/passkey/login-verify', loginRateLimiter, async (req, res) => {
    try {
      await ensureInitialSeed();
      const challengeToken = cleanString(req.body.challengeToken, 1200);
      const assertionResponse = req.body.response;
      const challengePayload = verifyWebAuthnChallenge(challengeToken, 'login');
      if (!challengePayload || !challengePayload.portalRole) {
        return res.status(400).json({ error: 'Passkey sign-in challenge expired. Please try again.' });
      }

      const credentialId = typeof assertionResponse?.id === 'string' ? assertionResponse.id : '';
      if (!credentialId) {
        return res.status(400).json({ error: 'Missing passkey credential identifier.' });
      }

      const credRows = await db
        .select()
        .from(webauthnCredentials)
        .where(eq(webauthnCredentials.credentialId, credentialId))
        .limit(1);
      const cred = credRows[0];
      if (!cred) {
        return res.status(401).json({ error: 'Unrecognized passkey for this site.' });
      }

      const user = await getUserById(cred.userId);
      if (!user || user.role !== challengePayload.portalRole) {
        return res.status(403).json({
          error: `This passkey belongs to a different portal. Please sign in through the ${user?.role || 'appropriate'} portal.`,
        });
      }
      if (challengePayload.portalRole === 'admin' && !isOwnerUser(user)) {
        await recordSecurityEvent({
          severity: 'high',
          category: 'UNAUTHORIZED_ACCESS',
          action: 'NON_OWNER_ADMIN_PASSKEY_BLOCKED',
          actorEmail: user.email,
          actorRole: user.role,
          ipAddress: req.ip,
        });
        return res.status(403).json({
          error: 'Forbidden: Only the account owner can access the Admin Portal.',
        });
      }

      const lockState = await checkCombinedAccountLockout(user.email);
      if (lockState.locked) {
        res.setHeader('Retry-After', String(lockState.retryAfterSec));
        return res.status(423).json({
          error: `Account temporarily locked. Try again in ${Math.ceil(lockState.retryAfterSec / 60)} minute(s).`,
        });
      }

      if (!user.isActive || user.status !== 'active') {
        return res.status(401).json({ error: 'Account is pending approval or disabled.' });
      }

      const { rpID, expectedOrigin } = getWebAuthnRpConfig(req);
      const verification = await verifyAuthenticationResponse({
        response: assertionResponse,
        expectedChallenge: challengePayload.challenge,
        expectedOrigin,
        expectedTopOrigin: ['https://aistudio.google.com', ...expectedOrigin],
        expectedRPID: rpID,
        requireUserVerification: false,
        credential: {
          id: cred.credentialId,
          publicKey: new Uint8Array(Buffer.from(cred.publicKey, 'base64url')),
          counter: cred.counter,
          transports: cred.transports ? JSON.parse(cred.transports) : undefined,
        },
      });

      if (!verification.verified) {
        await recordCombinedFailedLogin(user.email);
        return res.status(401).json({ error: 'Passkey signature verification failed.' });
      }

      revokeWebAuthnChallenge(challengePayload);
      await db
        .update(webauthnCredentials)
        .set({
          counter: verification.authenticationInfo.newCounter,
          lastUsedAt: new Date(),
        })
        .where(eq(webauthnCredentials.id, cred.id));

      await hydrateRuntimeSessionSettings();
      await clearCombinedAccountLockout(req, user.email);
      const keepSignedIn = Boolean(req.body?.keepSignedIn);
      const issued = await issueSessionWithCookies(res, req, user, keepSignedIn);

      await logAudit({
        actorEmail: user.email,
        actorRole: user.role,
        action: 'PASSKEY_LOGIN',
        entityType: 'session',
        ipAddress: req.ip,
      });

      res.json({
        token: issued.token,
        persistent: issued.persistent,
        idleTimeoutSeconds: issued.idleTimeoutSeconds,
        user: {
          id: user.id,
          email: user.email,
          name: user.name,
          companyName: user.companyName,
          phone: user.phone,
          role: user.role,
          isOwner: isOwnerUser(user),
          status: user.status,
        },
      });
    } catch (error: any) {
      console.error('Passkey login verify error:', error);
      res.status(400).json({ error: error?.message || 'Unable to verify passkey sign-in.' });
    }
  });

  // Customer Self-Service Profile (Strictly scoped to req.user.id)
  app.get(
    '/api/customer/profile',
    requireAuth,
    requireRole('customer'),
    async (req: AuthRequest, res) => {
      try {
        const rows = await db
          .select({
            id: users.id,
            email: users.email,
            name: users.name,
            companyName: users.companyName,
            phone: users.phone,
            role: users.role,
            status: users.status,
            createdAt: users.createdAt,
          })
          .from(users)
          .where(eq(users.id, req.user!.id))
          .limit(1);
        if (!rows[0]) return res.status(404).json({ error: 'Profile not found.' });
        res.json({ profile: rows[0] });
      } catch {
        res.status(500).json({ error: 'Unable to load customer profile.' });
      }
    }
  );

  app.patch(
    '/api/customer/profile',
    requireAuth,
    requireRole('customer'),
    async (req: AuthRequest, res) => {
      try {
        if (req.body?.role !== undefined || req.body?.isOwner !== undefined) {
          return res.status(403).json({
            error: 'Forbidden: Roles cannot be changed through profile updates.',
          });
        }
        const name = cleanString(req.body.name || req.body.fullName, 120);
        const phone = cleanString(req.body.phone, 40);
        const companyName = cleanString(req.body.companyName, 160);

        if (!name || !phone) {
          return res.status(400).json({ error: 'Full name and phone number are required.' });
        }

        const phoneConflict = await getUserByPhone(phone, req.user!.id);
        if (phoneConflict) {
          return res.status(409).json({ error: 'This phone number is already used by another account.' });
        }

        const [updated] = await db
          .update(users)
          .set({ name, phone, companyName: companyName || null })
          .where(eq(users.id, req.user!.id))
          .returning({
            id: users.id,
            email: users.email,
            name: users.name,
            companyName: users.companyName,
            phone: users.phone,
            role: users.role,
            status: users.status,
          });

        const [updatedFull] = await db
          .select()
          .from(users)
          .where(eq(users.id, req.user!.id))
          .limit(1);
        if (updatedFull) void syncUserToSupabase(updatedFull);

        res.json({ profile: updated, user: updated, message: 'Profile updated successfully.' });
      } catch {
        res.status(500).json({ error: 'Unable to update customer profile.' });
      }
    }
  );

  // Customer Dashboard Data (Strictly Customer Role & Own Data; guest email matching requires emailVerified)
  app.get(
    '/api/customer/dashboard',
    requireAuth,
    requireRole('customer'),
    async (req: AuthRequest, res) => {
      try {
        const userEmail = req.user!.email.toLowerCase();
        const dbUser = await getUserById(req.user!.id);
        const canClaimByEmail = Boolean(dbUser?.emailVerified);

        const custBookings = await db
          .select()
          .from(bookings)
          .where(
            canClaimByEmail
              ? or(eq(bookings.customerUserId, req.user!.id), eq(bookings.email, userEmail))
              : eq(bookings.customerUserId, req.user!.id)
          )
          .orderBy(desc(bookings.createdAt));

        const bookingIds = custBookings.map((b) => b.id);

        const [custQuotes, custInvoices, custTrips] = await Promise.all([
          canClaimByEmail
            ? db
                .select()
                .from(quotations)
                .where(eq(quotations.customerEmail, userEmail))
                .orderBy(desc(quotations.createdAt))
            : bookingIds.length > 0
            ? db
                .select()
                .from(quotations)
                .where(inArray(quotations.bookingId, bookingIds))
                .orderBy(desc(quotations.createdAt))
            : Promise.resolve([]),
          canClaimByEmail
            ? db
                .select()
                .from(invoices)
                .where(eq(invoices.customerEmail, userEmail))
                .orderBy(desc(invoices.createdAt))
            : bookingIds.length > 0
            ? db
                .select()
                .from(invoices)
                .where(inArray(invoices.bookingId, bookingIds))
                .orderBy(desc(invoices.createdAt))
            : Promise.resolve([]),
          bookingIds.length > 0
            ? db
                .select({
                  id: trips.id,
                  tripRef: trips.tripRef,
                  bookingId: trips.bookingId,
                  pickupLocation: trips.pickupLocation,
                  pickupLocationName: trips.pickupLocationName,
                  deliveryLocation: trips.deliveryLocation,
                  deliveryLocationName: trips.deliveryLocationName,
                  containerSize: trips.containerSize,
                  containerNumber: trips.containerNumber,
                  scheduledDate: trips.scheduledDate,
                  status: trips.status,
                  podPhotoPath: trips.podPhotoPath,
                  podNotes: trips.podNotes,
                  deliveredAt: trips.deliveredAt,
                })
                .from(trips)
                .where(inArray(trips.bookingId, bookingIds))
                .orderBy(desc(trips.createdAt))
            : Promise.resolve([]),
        ]);

        const enrichedCustBookings = await attachDocumentsToBookings(custBookings);
        const coalesceLoc = <T extends { pickupLocation: string; pickupLocationName?: string | null; deliveryLocation: string; deliveryLocationName?: string | null }>(row: T) => {
          const p = row.pickupLocationName?.trim() || row.pickupLocation;
          const d = row.deliveryLocationName?.trim() || row.deliveryLocation;
          return { ...row, pickupLocation: p, pickupLocationName: p, deliveryLocation: d, deliveryLocationName: d };
        };

        res.json({
          bookings: enrichedCustBookings,
          quotations: custQuotes.map(coalesceLoc),
          invoices: custInvoices.map(coalesceLoc),
          trips: custTrips.map(coalesceLoc),
        });
      } catch (error) {
        console.error('Customer dashboard fetch failed:', error);
        res.status(500).json({ error: 'Unable to load customer dashboard.' });
      }
    }
  );

  // Customer respond to quotation (Accept / Reject)
  app.post(
    '/api/customer/quotations/:id/respond',
    requireAuth,
    requireRole('customer'),
    async (req: AuthRequest, res) => {
      try {
        const quoteId = parsePositiveId(req.params.id);
        if (!quoteId) return res.status(400).json({ error: 'Invalid quotation ID.' });
        const decision = req.body.status === 'Accepted' ? 'Accepted' : 'Rejected';
        const rows = await db.select().from(quotations).where(eq(quotations.id, quoteId)).limit(1);
        const quote = rows[0];
        if (!quote) {
          return res.status(404).json({ error: 'Quotation not found.' });
        }

        const dbUser = await getUserById(req.user!.id);
        let ownsQuote =
          Boolean(dbUser?.emailVerified) &&
          quote.customerEmail.toLowerCase() === req.user!.email.toLowerCase();
        if (!ownsQuote && quote.bookingId) {
          const bRows = await db
            .select({ customerUserId: bookings.customerUserId })
            .from(bookings)
            .where(eq(bookings.id, quote.bookingId))
            .limit(1);
          if (bRows[0]?.customerUserId === req.user!.id) {
            ownsQuote = true;
          }
        }
        if (!ownsQuote) {
          return res.status(404).json({ error: 'Quotation not found.' });
        }

        if (quote.status !== 'Sent') {
          return res.status(409).json({
            error: `Quotation is already marked as ${quote.status} and cannot be modified.`,
          });
        }

        const [updated] = await db
          .update(quotations)
          .set({ status: decision })
          .where(and(eq(quotations.id, quoteId), eq(quotations.status, 'Sent')))
          .returning();

        if (updated) {
          void syncRelatedEntitiesByIds({ bookingId: updated.bookingId }).then((rel) =>
            syncQuotationToSupabase(updated, rel.bookingRef)
          );
        }

        res.json({ quotation: updated });
      } catch (error) {
        res.status(500).json({ error: 'Unable to update quotation response.' });
      }
    }
  );

  // Customer cancel own booking (pending / Pending Review / accepted)
  app.post(
    '/api/customer/bookings/:id/cancel',
    requireAuth,
    requireRole('customer'),
    async (req: AuthRequest, res) => {
      try {
        const bookingId = parsePositiveId(req.params.id);
        if (!bookingId) return res.status(400).json({ error: 'Invalid booking ID.' });

        const rows = await db.select().from(bookings).where(eq(bookings.id, bookingId)).limit(1);
        const booking = rows[0];
        if (!booking) return res.status(404).json({ error: 'Booking not found.' });

        const dbUser = await getUserById(req.user!.id);
        const owns =
          booking.customerUserId === req.user!.id ||
          (Boolean(dbUser?.emailVerified) &&
            booking.email.toLowerCase() === req.user!.email.toLowerCase());
        if (!owns) {
          return res.status(403).json({ error: 'Forbidden' });
        }

        const curr = (booking.status || '').toLowerCase();
        if (!['pending', 'pending review', 'accepted', 'quoted'].includes(curr)) {
          return res.status(409).json({
            error: `Booking in status "${booking.status}" cannot be cancelled from the portal.`,
          });
        }

        const [updated] = await db
          .update(bookings)
          .set({ status: 'cancelled', updatedAt: new Date() })
          .where(eq(bookings.id, bookingId))
          .returning();

        if (updated) {
          void syncBookingToSupabase(updated);
          await notifyBookingSubscribers({
            bookingId: updated.id,
            statusKey: 'booking:cancelled',
            statusTitle: 'Booking Cancelled',
            statusDetail: 'This booking request was cancelled by the customer.',
            req,
          });
        }

        await logAudit({
          actorEmail: req.user!.email,
          actorRole: 'customer',
          action: 'CUSTOMER_CANCEL_BOOKING',
          entityType: 'booking',
          entityId: booking.bookingRef,
          ipAddress: req.ip,
        });

        res.json({ booking: updated });
      } catch {
        res.status(500).json({ error: 'Unable to cancel booking.' });
      }
    }
  );

  // Authenticated Notification & Device Token APIs
  app.get('/api/notifications', requireAuth, async (req: AuthRequest, res) => {
    try {
      const limit = Number(req.query.limit) || 40;
      const result = await listUserNotifications(req.user!.id, limit);
      res.json(result);
    } catch (err) {
      console.error('List notifications error:', err);
      res.status(500).json({ error: 'Unable to load notifications.' });
    }
  });

  app.get('/api/notifications/stream', requireAuth, (req: AuthRequest, res) => {
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();
    res.write(': connected\n\n');

    const unsubscribe = registerNotificationSseClient(req.user!.id, res);
    const keepalive = setInterval(() => {
      try {
        res.write(': ping\n\n');
      } catch {
        // Closed
      }
    }, 25000);

    req.on('close', () => {
      clearInterval(keepalive);
      unsubscribe();
    });
  });

  app.patch('/api/notifications/:id/read', requireAuth, async (req: AuthRequest, res) => {
    try {
      const id = parsePositiveId(req.params.id);
      if (!id) return res.status(400).json({ error: 'Invalid notification ID.' });
      const [updated] = await db
        .update(notifications)
        .set({ isRead: true })
        .where(and(eq(notifications.id, id), eq(notifications.userId, req.user!.id)))
        .returning();
      if (!updated) return res.status(404).json({ error: 'Notification not found.' });
      res.json({ notification: updated });
    } catch {
      res.status(500).json({ error: 'Unable to update notification.' });
    }
  });

  app.post('/api/notifications/read-all', requireAuth, async (req: AuthRequest, res) => {
    try {
      await db
        .update(notifications)
        .set({ isRead: true })
        .where(and(eq(notifications.userId, req.user!.id), eq(notifications.isRead, false)));
      res.json({ ok: true });
    } catch {
      res.status(500).json({ error: 'Unable to mark notifications as read.' });
    }
  });

  app.post('/api/notifications/device-token', requireAuth, async (req: AuthRequest, res) => {
    try {
      const token = cleanString(req.body.token, 1024);
      const rawPlatform = cleanString(req.body.platform, 20).toLowerCase();
      const platform = ['web', 'ios', 'android'].includes(rawPlatform) ? rawPlatform : 'web';
      if (!token || token.length < 16) {
        return res.status(400).json({ error: 'Invalid device push token.' });
      }
      const userAgent = cleanString(req.headers['user-agent'], 255) || null;

      await db
        .insert(deviceTokens)
        .values({
          userId: req.user!.id,
          token,
          platform,
          userAgent,
        })
        .onConflictDoUpdate({
          target: deviceTokens.token,
          set: {
            userId: req.user!.id,
            platform,
            userAgent,
            updatedAt: new Date(),
          },
        });

      res.json({ ok: true });
    } catch (err) {
      console.error('Register device token error:', err);
      res.status(500).json({ error: 'Unable to register device token.' });
    }
  });

  app.delete('/api/notifications/device-token', requireAuth, async (req: AuthRequest, res) => {
    try {
      const token = cleanString(req.body?.token || req.query?.token, 1024);
      if (!token) {
        return res.status(400).json({ error: 'Device token is required.' });
      }
      await db
        .delete(deviceTokens)
        .where(and(eq(deviceTokens.token, token), eq(deviceTokens.userId, req.user!.id)));
      res.json({ ok: true });
    } catch {
      res.status(500).json({ error: 'Unable to remove device token.' });
    }
  });

  async function validateCustomerDocLinks(
    userId: number,
    userEmail: string,
    rawBookingId: unknown,
    rawTripId: unknown
  ): Promise<{
    ok: boolean;
    error?: string;
    bookingId: number | null;
    tripId: number | null;
  }> {
    const bookingId = rawBookingId ? parsePositiveId(rawBookingId) : null;
    const tripId = rawTripId ? parsePositiveId(rawTripId) : null;
    if (rawBookingId && !bookingId) {
      return { ok: false, error: 'Invalid booking reference.', bookingId: null, tripId: null };
    }
    if (rawTripId && !tripId) {
      return { ok: false, error: 'Invalid trip reference.', bookingId: null, tripId: null };
    }

    const dbUser = await getUserById(userId);
    const isEmailVerified = Boolean(dbUser?.emailVerified);
    const emailLower = userEmail.toLowerCase();

    const userOwnsBooking = (b: { customerUserId: number | null; email: string } | undefined) =>
      Boolean(
        b &&
          (b.customerUserId === userId ||
            (isEmailVerified && b.email.toLowerCase() === emailLower))
      );

    if (bookingId) {
      const bRows = await db.select().from(bookings).where(eq(bookings.id, bookingId)).limit(1);
      if (!userOwnsBooking(bRows[0])) {
        return {
          ok: false,
          error: 'Linked booking was not found on your account.',
          bookingId: null,
          tripId: null,
        };
      }
    }

    let resolvedBookingId = bookingId;
    if (tripId) {
      const tRows = await db.select().from(trips).where(eq(trips.id, tripId)).limit(1);
      const t = tRows[0];
      if (!t || !t.bookingId) {
        return {
          ok: false,
          error: 'Linked trip was not found on your account.',
          bookingId: null,
          tripId: null,
        };
      }
      const bRows = await db.select().from(bookings).where(eq(bookings.id, t.bookingId)).limit(1);
      if (!userOwnsBooking(bRows[0])) {
        return {
          ok: false,
          error: 'Linked trip was not found on your account.',
          bookingId: null,
          tripId: null,
        };
      }
      if (!resolvedBookingId) {
        resolvedBookingId = t.bookingId;
      }
    }

    return { ok: true, bookingId: resolvedBookingId, tripId };
  }

  // Customer Document Center: List customer's own documents
  app.get(
    '/api/customer/documents',
    requireAuth,
    requireRole('customer'),
    async (req: AuthRequest, res) => {
      try {
        const [docs, custBookings, firebaseStorageAvailable] = await Promise.all([
          db
            .select()
            .from(customerDocuments)
            .where(eq(customerDocuments.customerUserId, req.user!.id))
            .orderBy(desc(customerDocuments.createdAt)),
          db
            .select({ id: bookings.id, bookingRef: bookings.bookingRef })
            .from(bookings)
            .where(eq(bookings.customerUserId, req.user!.id)),
          isFirebaseStorageBucketAvailable(),
        ]);

        const bookingIds = custBookings.map((b) => b.id);
        const docBookingIds = docs
          .map((d) => d.bookingId)
          .filter((id): id is number => typeof id === 'number');
        const allBookingIds = Array.from(new Set([...bookingIds, ...docBookingIds]));

        const [linkedBookings, linkedTrips] = await Promise.all([
          allBookingIds.length > 0
            ? db
                .select({ id: bookings.id, bookingRef: bookings.bookingRef })
                .from(bookings)
                .where(inArray(bookings.id, allBookingIds))
            : Promise.resolve([]),
          allBookingIds.length > 0
            ? db
                .select({ id: trips.id, tripRef: trips.tripRef })
                .from(trips)
                .where(inArray(trips.bookingId, allBookingIds))
            : Promise.resolve([]),
        ]);

        const bookingRefMap = new Map(linkedBookings.map((b) => [b.id, b.bookingRef]));
        const tripRefMap = new Map(linkedTrips.map((t) => [t.id, t.tripRef]));

        const enrichedDocs = docs.map((d) => ({
          ...d,
          bookingRef: d.bookingId ? bookingRefMap.get(d.bookingId) ?? null : null,
          tripRef: d.tripId ? tripRefMap.get(d.tripId) ?? null : null,
        }));

        res.json({
          documents: enrichedDocs,
          firebaseStorageAvailable,
        });
      } catch (error) {
        console.error('Load customer documents failed:', error);
        res.status(500).json({ error: 'Unable to load Document Center records.' });
      }
    }
  );

  // Customer Document Center: Security pre-inspection before direct Firebase Storage upload
  app.post(
    '/api/customer/documents/inspect',
    requireAuth,
    requireRole('customer'),
    (req, res, next) => {
      customerDocUpload.single('file')(req, res, (err) => {
        if (err) {
          return res.status(400).json({ error: err.message || 'Invalid document file.' });
        }
        next();
      });
    },
    async (req: AuthRequest, res) => {
      const cleanupTemp = () => {
        if (req.file?.path && fs.existsSync(req.file.path)) {
          try {
            fs.unlinkSync(req.file.path);
          } catch {
            // Ignore cleanup failure
          }
        }
      };

      try {
        if (!req.file) {
          return res.status(400).json({ error: 'Please choose a PDF, JPG, PNG, or WEBP file.' });
        }
        const inspection = inspectUploadedFileOnDisk(req.file.path, req.file.originalname, true);
        const avScan = inspection.safe
          ? await scanFileWithClamAv(req.file.path)
          : { clean: true, scanned: false };

        cleanupTemp();

        if (!inspection.safe || !avScan.clean) {
          const blockReason =
            (!inspection.safe ? inspection.reason : avScan.reason) ||
            'File failed security verification.';
          await recordSecurityEvent({
            severity: 'high',
            category: 'MALICIOUS_UPLOAD',
            action: 'CUSTOMER_DOC_UPLOAD_BLOCKED',
            actorEmail: req.user!.email,
            actorRole: 'customer',
            entityType: 'document',
            entityId: req.file.originalname.slice(0, 80),
            details: blockReason,
            ipAddress: req.ip,
          });
          return res.status(400).json({ error: blockReason });
        }

        const docUid = crypto.randomUUID();
        const safeOriginalName =
          path
            .basename(req.file.originalname)
            .replace(/[^a-zA-Z0-9._-]/g, '_')
            .slice(0, 120) || `document${inspection.detectedExt || '.pdf'}`;

        res.json({
          safe: true,
          docUid,
          detectedMime: inspection.detectedMime,
          detectedExt: inspection.detectedExt,
          safeOriginalName,
          fileSizeBytes: req.file.size,
        });
      } catch {
        cleanupTemp();
        res.status(500).json({ error: 'Unable to inspect document file.' });
      }
    }
  );

  // Customer Document Center: Register metadata for a Firebase Storage upload
  app.post(
    '/api/customer/documents/firebase',
    requireAuth,
    requireRole('customer'),
    async (req: AuthRequest, res) => {
      try {
        const docUid = cleanSingleLineString(req.body.docUid, 80);
        const title = cleanSingleLineString(req.body.title, 160);
        const category = cleanSingleLineString(req.body.category, 60);
        const folder = cleanSingleLineString(req.body.folder, 60) || 'General';
        const originalFilename = cleanSingleLineString(req.body.originalFilename, 160);
        const mimeType = cleanSingleLineString(req.body.mimeType, 80);
        const storagePath = cleanSingleLineString(req.body.storagePath, 320);
        const firebaseDownloadUrl = cleanSingleLineString(req.body.firebaseDownloadUrl, 600);
        const notes = cleanString(req.body.notes, 600) || null;
        const fileSizeBytes = Number(req.body.fileSizeBytes);

        if (
          !/^[a-f0-9-]{16,64}$/i.test(docUid) ||
          !title ||
          !ALLOWED_CUSTOMER_DOC_CATEGORIES.has(category) ||
          !originalFilename ||
          !ALLOWED_DOC_MIMES.has(mimeType) ||
          !Number.isInteger(fileSizeBytes) ||
          fileSizeBytes <= 0 ||
          fileSizeBytes > 10 * 1024 * 1024
        ) {
          return res.status(400).json({ error: 'Invalid document metadata submitted.' });
        }

        const dbUser = await getUserById(req.user!.id);
        const expectedPrefix = `customers/${dbUser?.uid || req.user!.uid}/documents/${docUid}/`;
        if (
          !storagePath.startsWith(expectedPrefix) ||
          storagePath.includes('..') ||
          storagePath.includes('\\')
        ) {
          return res.status(403).json({ error: 'Invalid storage path for this customer account.' });
        }

        if (firebaseDownloadUrl) {
          try {
            const parsedUrl = new URL(firebaseDownloadUrl);
            if (
              parsedUrl.protocol !== 'https:' ||
              parsedUrl.hostname !== 'firebasestorage.googleapis.com'
            ) {
              return res.status(400).json({ error: 'Invalid Firebase Storage download URL.' });
            }
          } catch {
            return res.status(400).json({ error: 'Invalid Firebase Storage download URL.' });
          }
        }

        const linkCheck = await validateCustomerDocLinks(
          req.user!.id,
          req.user!.email,
          req.body.bookingId,
          req.body.tripId
        );
        if (!linkCheck.ok) {
          return res.status(403).json({ error: linkCheck.error });
        }

        const [created] = await db
          .insert(customerDocuments)
          .values({
            docUid,
            customerUserId: req.user!.id,
            bookingId: linkCheck.bookingId,
            tripId: linkCheck.tripId,
            title,
            category,
            folder,
            originalFilename,
            mimeType,
            fileSizeBytes,
            storageProvider: 'firebase_storage',
            storagePath,
            firebaseDownloadUrl: firebaseDownloadUrl || null,
            notes,
          })
          .returning();

        await logAudit({
          actorEmail: req.user!.email,
          actorRole: 'customer',
          action: 'UPLOAD_CUSTOMER_DOCUMENT',
          entityType: 'customer_document',
          entityId: docUid,
          details: `${category}: ${title} (Firebase Storage)`,
          ipAddress: req.ip,
        });

        void syncRelatedEntitiesByIds({ bookingId: created.bookingId }).then(async (rel) => {
          const tripRows = created.tripId
            ? await db.select({ tripRef: trips.tripRef }).from(trips).where(eq(trips.id, created.tripId)).limit(1)
            : [];
          void syncCustomerDocumentToSupabase(created, {
            customerEmail: req.user!.email,
            bookingRef: rel.bookingRef,
            tripRef: tripRows[0]?.tripRef ?? null,
          });
        });

        res.status(201).json({ document: created });
      } catch (error) {
        console.error('Register Firebase document failed:', error);
        res.status(500).json({ error: 'Unable to save document record.' });
      }
    }
  );

  // Customer Document Center: Authenticated upload (Vault storage with full malware & magic-byte inspection)
  app.post(
    '/api/customer/documents',
    requireAuth,
    requireRole('customer'),
    (req, res, next) => {
      customerDocUpload.single('file')(req, res, (err) => {
        if (err) {
          return res.status(400).json({ error: err.message || 'Invalid document upload.' });
        }
        next();
      });
    },
    async (req: AuthRequest, res) => {
      const cleanupUploadedDoc = () => {
        if (req.file?.path && fs.existsSync(req.file.path)) {
          try {
            fs.unlinkSync(req.file.path);
          } catch {
            // Ignore cleanup failure
          }
        }
      };

      try {
        if (!req.file) {
          return res.status(400).json({ error: 'Please select a PDF, JPG, PNG, or WEBP document.' });
        }

        const inspection = inspectUploadedFileOnDisk(req.file.path, req.file.originalname, true);
        const avScan = inspection.safe
          ? await scanFileWithClamAv(req.file.path)
          : { clean: true, scanned: false };

        if (!inspection.safe || !avScan.clean) {
          cleanupUploadedDoc();
          const blockReason =
            (!inspection.safe ? inspection.reason : avScan.reason) ||
            'File failed security verification.';
          await recordSecurityEvent({
            severity: 'high',
            category: 'MALICIOUS_UPLOAD',
            action: 'CUSTOMER_DOC_UPLOAD_BLOCKED',
            actorEmail: req.user!.email,
            actorRole: 'customer',
            entityType: 'document',
            entityId: req.file.originalname.slice(0, 80),
            details: blockReason,
            ipAddress: req.ip,
          });
          return res.status(400).json({ error: blockReason });
        }

        const category = cleanSingleLineString(req.body.category, 60);
        if (!ALLOWED_CUSTOMER_DOC_CATEGORIES.has(category)) {
          cleanupUploadedDoc();
          return res.status(400).json({ error: 'Please select a valid document category.' });
        }

        const rawTitle = cleanSingleLineString(req.body.title, 160);
        const safeOriginalName =
          path
            .basename(req.file.originalname)
            .replace(/[^a-zA-Z0-9._-]/g, '_')
            .slice(0, 160) || `document${inspection.detectedExt || '.pdf'}`;
        const title = rawTitle || safeOriginalName.replace(/\.[^.]+$/, '') || 'Delivery Document';
        const folder = cleanSingleLineString(req.body.folder, 60) || 'General';
        const notes = cleanString(req.body.notes, 600) || null;

        const linkCheck = await validateCustomerDocLinks(
          req.user!.id,
          req.user!.email,
          req.body.bookingId,
          req.body.tripId
        );
        if (!linkCheck.ok) {
          cleanupUploadedDoc();
          return res.status(403).json({ error: linkCheck.error });
        }

        const docUid = crypto.randomUUID();
        const [created] = await db
          .insert(customerDocuments)
          .values({
            docUid,
            customerUserId: req.user!.id,
            bookingId: linkCheck.bookingId,
            tripId: linkCheck.tripId,
            title,
            category,
            folder,
            originalFilename: safeOriginalName,
            mimeType: inspection.detectedMime || req.file.mimetype,
            fileSizeBytes: req.file.size,
            storageProvider: 'vault',
            storagePath: req.file.filename,
            firebaseDownloadUrl: null,
            notes,
          })
          .returning();

        await logAudit({
          actorEmail: req.user!.email,
          actorRole: 'customer',
          action: 'UPLOAD_CUSTOMER_DOCUMENT',
          entityType: 'customer_document',
          entityId: docUid,
          details: `${category}: ${title}`,
          ipAddress: req.ip,
        });

        void syncRelatedEntitiesByIds({ bookingId: created.bookingId }).then(async (rel) => {
          const tripRows = created.tripId
            ? await db.select({ tripRef: trips.tripRef }).from(trips).where(eq(trips.id, created.tripId)).limit(1)
            : [];
          void syncCustomerDocumentToSupabase(created, {
            customerEmail: req.user!.email,
            bookingRef: rel.bookingRef,
            tripRef: tripRows[0]?.tripRef ?? null,
          });
        });

        res.status(201).json({ document: created });
      } catch (error) {
        cleanupUploadedDoc();
        console.error('Upload customer document failed:', error);
        res.status(500).json({ error: 'Unable to upload document.' });
      }
    }
  );

  // Customer Document Center: Organize / update metadata (title, category, folder, booking/trip link, notes)
  app.patch(
    '/api/customer/documents/:id',
    requireAuth,
    requireRole('customer'),
    async (req: AuthRequest, res) => {
      try {
        const docId = parsePositiveId(req.params.id);
        if (!docId) return res.status(400).json({ error: 'Invalid document ID.' });

        const existingRows = await db
          .select()
          .from(customerDocuments)
          .where(
            and(
              eq(customerDocuments.id, docId),
              eq(customerDocuments.customerUserId, req.user!.id)
            )
          )
          .limit(1);

        const existing = existingRows[0];
        if (!existing) {
          return res.status(404).json({ error: 'Document not found.' });
        }

        const title = cleanSingleLineString(req.body.title, 160) || existing.title;
        const category = req.body.category
          ? cleanSingleLineString(req.body.category, 60)
          : existing.category;
        if (!ALLOWED_CUSTOMER_DOC_CATEGORIES.has(category)) {
          return res.status(400).json({ error: 'Invalid document category.' });
        }
        const folder =
          req.body.folder !== undefined
            ? cleanSingleLineString(req.body.folder, 60) || 'General'
            : existing.folder;
        const notes =
          req.body.notes !== undefined
            ? cleanString(req.body.notes, 600) || null
            : existing.notes;

        const nextBookingId =
          req.body.bookingId !== undefined ? req.body.bookingId : existing.bookingId;
        const nextTripId = req.body.tripId !== undefined ? req.body.tripId : existing.tripId;
        const linkCheck = await validateCustomerDocLinks(
          req.user!.id,
          req.user!.email,
          nextBookingId,
          nextTripId
        );
        if (!linkCheck.ok) {
          return res.status(403).json({ error: linkCheck.error });
        }

        const [updated] = await db
          .update(customerDocuments)
          .set({
            title,
            category,
            folder,
            notes,
            bookingId: linkCheck.bookingId,
            tripId: linkCheck.tripId,
            updatedAt: new Date(),
          })
          .where(
            and(
              eq(customerDocuments.id, docId),
              eq(customerDocuments.customerUserId, req.user!.id)
            )
          )
          .returning();

        if (updated) {
          void syncRelatedEntitiesByIds({ bookingId: updated.bookingId }).then(async (rel) => {
            const tripRows = updated.tripId
              ? await db.select({ tripRef: trips.tripRef }).from(trips).where(eq(trips.id, updated.tripId)).limit(1)
              : [];
            void syncCustomerDocumentToSupabase(updated, {
              customerEmail: req.user!.email,
              bookingRef: rel.bookingRef,
              tripRef: tripRows[0]?.tripRef ?? null,
            });
          });
        }

        res.json({ document: updated });
      } catch (error) {
        console.error('Update customer document failed:', error);
        res.status(500).json({ error: 'Unable to update document details.' });
      }
    }
  );

  // Customer Document Center: Authorized file view / download (strictly owner-scoped)
  app.get(
    '/api/customer/documents/:id/file',
    requireAuth,
    requireRole('customer'),
    async (req: AuthRequest, res) => {
      try {
        const docId = parsePositiveId(req.params.id);
        if (!docId) return res.status(400).json({ error: 'Invalid document ID.' });

        const rows = await db
          .select()
          .from(customerDocuments)
          .where(
            and(
              eq(customerDocuments.id, docId),
              eq(customerDocuments.customerUserId, req.user!.id)
            )
          )
          .limit(1);

        const doc = rows[0];
        if (!doc) {
          return res.status(404).json({ error: 'Document not found.' });
        }

        if (doc.storageProvider !== 'vault') {
          return res.status(400).json({
            error: 'Document is stored in Firebase Storage. Open using authorized client SDK.',
          });
        }

        const safePath = resolveSafeUploadPath(CUSTOMER_DOC_UPLOAD_DIR, doc.storagePath);
        if (!safePath || !fs.existsSync(safePath)) {
          return res.status(404).json({ error: 'Stored document file not found.' });
        }

        const safeDownloadName = doc.originalFilename.replace(/[^a-zA-Z0-9._-]/g, '_');
        const disposition = req.query.download === '1' ? 'attachment' : 'inline';
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.setHeader('Content-Security-Policy', "default-src 'none'; sandbox");
        res.setHeader('Content-Type', doc.mimeType || 'application/octet-stream');
        res.setHeader(
          'Content-Disposition',
          `${disposition}; filename="${safeDownloadName}"`
        );
        return res.sendFile(safePath);
      } catch (error) {
        console.error('Retrieve customer document failed:', error);
        res.status(500).json({ error: 'Unable to retrieve document.' });
      }
    }
  );

  // Customer Document Center: Delete customer document (strictly owner-scoped)
  app.delete(
    '/api/customer/documents/:id',
    requireAuth,
    requireRole('customer'),
    async (req: AuthRequest, res) => {
      try {
        const docId = parsePositiveId(req.params.id);
        if (!docId) return res.status(400).json({ error: 'Invalid document ID.' });

        const rows = await db
          .select()
          .from(customerDocuments)
          .where(
            and(
              eq(customerDocuments.id, docId),
              eq(customerDocuments.customerUserId, req.user!.id)
            )
          )
          .limit(1);

        const doc = rows[0];
        if (!doc) {
          return res.status(404).json({ error: 'Document not found.' });
        }

        await db
          .delete(customerDocuments)
          .where(
            and(
              eq(customerDocuments.id, docId),
              eq(customerDocuments.customerUserId, req.user!.id)
            )
          );

        if (doc.storageProvider === 'vault') {
          const safePath = resolveSafeUploadPath(CUSTOMER_DOC_UPLOAD_DIR, doc.storagePath);
          if (safePath && fs.existsSync(safePath)) {
            try {
              fs.unlinkSync(safePath);
            } catch {
              // Ignore file deletion cleanup error
            }
          }
        }

        void deleteCustomerDocumentFromSupabase(doc.docUid);

        await logAudit({
          actorEmail: req.user!.email,
          actorRole: 'customer',
          action: 'DELETE_CUSTOMER_DOCUMENT',
          entityType: 'customer_document',
          entityId: doc.docUid,
          details: `Deleted ${doc.category}: ${doc.title}`,
          ipAddress: req.ip,
        });

        res.json({ deleted: true, docUid: doc.docUid, storageProvider: doc.storageProvider, storagePath: doc.storagePath });
      } catch (error) {
        console.error('Delete customer document failed:', error);
        res.status(500).json({ error: 'Unable to delete document.' });
      }
    }
  );

  // Driver Self-Service Profile (Strictly scoped to req.user.id)
  app.get(
    '/api/driver/profile',
    requireAuth,
    requireRole('driver'),
    async (req: AuthRequest, res) => {
      try {
        const [userRows, profileRows, driverRows] = await Promise.all([
          db
            .select({
              id: users.id,
              email: users.email,
              name: users.name,
              phone: users.phone,
              role: users.role,
              status: users.status,
              createdAt: users.createdAt,
            })
            .from(users)
            .where(eq(users.id, req.user!.id))
            .limit(1),
          db
            .select()
            .from(driversProfile)
            .where(eq(driversProfile.userId, req.user!.id))
            .limit(1),
          db.select().from(drivers).where(eq(drivers.userId, req.user!.id)).limit(1),
        ]);
        if (!userRows[0]) return res.status(404).json({ error: 'Driver profile not found.' });
        res.json({
          user: userRows[0],
          driverProfile: profileRows[0] || null,
          driver: sanitizeDriverForResponse(driverRows[0] || null),
        });
      } catch {
        res.status(500).json({ error: 'Unable to load driver profile.' });
      }
    }
  );

  app.patch(
    '/api/driver/profile',
    requireAuth,
    requireRole('driver'),
    async (req: AuthRequest, res) => {
      try {
        if (req.body?.role !== undefined || req.body?.isOwner !== undefined) {
          return res.status(403).json({
            error: 'Forbidden: Roles cannot be changed through profile updates.',
          });
        }
        const name = cleanString(req.body.name || req.body.fullName, 120);
        const phone = cleanString(req.body.phone, 40);
        const licenseNumber = cleanString(req.body.licenseNumber, 80).toUpperCase();
        const vehicleType = cleanString(req.body.vehicleType, 80);
        const vehicleNumber = cleanString(req.body.vehicleNumber, 60).toUpperCase();

        if (!name || !phone || !licenseNumber || !vehicleType || !vehicleNumber) {
          return res.status(400).json({
            error:
              'Full name, phone number, driving license number, vehicle type, and vehicle number are required.',
          });
        }

        const [phoneConflict, licenseConflict] = await Promise.all([
          getUserByPhone(phone, req.user!.id),
          db
            .select({ id: driversProfile.id })
            .from(driversProfile)
            .where(
              and(
                eq(driversProfile.licenseNumber, licenseNumber),
                ne(driversProfile.userId, req.user!.id)
              )
            )
            .limit(1),
        ]);

        if (phoneConflict) {
          return res.status(409).json({ error: 'This phone number is already used by another account.' });
        }
        if (licenseConflict[0]) {
          return res.status(409).json({ error: 'This driving license number is already registered.' });
        }

        const [updatedUser] = await db
          .update(users)
          .set({ name, phone })
          .where(eq(users.id, req.user!.id))
          .returning({
            id: users.id,
            email: users.email,
            name: users.name,
            phone: users.phone,
            role: users.role,
            status: users.status,
          });

        await db
          .insert(driversProfile)
          .values({
            userId: req.user!.id,
            licenseNumber,
            vehicleType,
            vehicleNumber,
          })
          .onConflictDoUpdate({
            target: driversProfile.userId,
            set: {
              licenseNumber,
              vehicleType,
              vehicleNumber,
              updatedAt: new Date(),
            },
          });

        const [updatedDriver] = await db
          .update(drivers)
          .set({ fullName: name, phone })
          .where(eq(drivers.userId, req.user!.id))
          .returning();

        const [fullUserRows, profileRows] = await Promise.all([
          db.select().from(users).where(eq(users.id, req.user!.id)).limit(1),
          db.select().from(driversProfile).where(eq(driversProfile.userId, req.user!.id)).limit(1),
        ]);
        if (fullUserRows[0]) void syncUserToSupabase(fullUserRows[0]);
        if (profileRows[0]) void syncDriverProfileToSupabase(profileRows[0], req.user!.email);
        if (updatedDriver) {
          void syncRelatedEntitiesByIds({ fleetId: updatedDriver.assignedTruckId }).then((rel) =>
            syncDriverToSupabase(updatedDriver, {
              userEmail: req.user!.email,
              assignedTruckUnitCode: rel.fleetUnitCode,
            })
          );
        }

        res.json({
          user: updatedUser,
          driverProfile: profileRows[0] || null,
          message: 'Driver profile and vehicle details updated.',
        });
      } catch (error) {
        console.error('Driver profile update error:', error);
        res.status(500).json({ error: 'Unable to update driver profile.' });
      }
    }
  );

  // Driver self-service photo upload/replace (strictly scoped to authenticated driver's own record)
  app.post(
    '/api/driver/profile/photo',
    requireAuth,
    requireRole('driver'),
    (req, res, next) => {
      driverPhotoMemoryUpload.single('photo')(req, res, (err: any) => {
        if (err) {
          if (err instanceof multer.MulterError && err.code === 'LIMIT_FILE_SIZE') {
            return res.status(400).json({ error: 'Driver photo must be 5 MB or smaller.' });
          }
          return res.status(400).json({ error: err?.message || 'Invalid driver photo upload.' });
        }
        next();
      });
    },
    async (req: AuthRequest, res) => {
      try {
        if (!req.file || !req.file.buffer) {
          return res.status(400).json({ error: 'Please select a JPG, PNG, or WebP photo to upload.' });
        }
        const inspection = inspectUploadedBuffer(req.file.buffer, req.file.originalname, false);
        if (
          !inspection.safe ||
          !inspection.detectedMime ||
          !ALLOWED_IMG_MIMES.has(inspection.detectedMime)
        ) {
          return res.status(400).json({
            error: inspection.reason || 'Only valid JPG, PNG, and WebP images are allowed.',
          });
        }

        const existingRows = await db
          .select()
          .from(drivers)
          .where(eq(drivers.userId, req.user!.id))
          .limit(1);
        const existingDriver = existingRows[0];
        if (!existingDriver) {
          return res.status(404).json({ error: 'Driver dispatch record not found for this account.' });
        }

        const stored = await uploadDriverPhotoToCloud({
          driverId: existingDriver.id,
          buffer: req.file.buffer,
          mimeType: inspection.detectedMime,
        });
        const photoUpdatedAt = new Date();
        const photoUrl = `/api/drivers/${existingDriver.id}/photo?v=${photoUpdatedAt.getTime()}`;

        const [updated] = await db
          .update(drivers)
          .set({
            photoUrl,
            photoStorageKey: stored.storageKey,
            photoStorageProvider: stored.provider,
            photoUpdatedAt,
          })
          .where(eq(drivers.id, existingDriver.id))
          .returning();

        if (existingDriver.photoStorageKey) {
          void deleteDriverPhotoFromCloud({
            provider: existingDriver.photoStorageProvider,
            storageKey: existingDriver.photoStorageKey,
          });
        }

        await logAudit({
          actorEmail: req.user!.email,
          actorRole: 'driver',
          action: 'UPDATE_DRIVER_PHOTO',
          entityType: 'driver',
          entityId: String(existingDriver.id),
          details: `provider=${stored.provider}; mime=${stored.mimeType}; bytes=${stored.bytes}`,
          ipAddress: req.ip,
        });

        res.json({
          ok: true,
          photoUrl,
          driver: sanitizeDriverForResponse(updated),
        });
      } catch (err: any) {
        if (err instanceof DriverPhotoStorageNotConfiguredError) {
          return res.status(503).json({ error: err.message });
        }
        console.error('Driver self photo upload error:', err);
        res.status(500).json({ error: err?.message || 'Unable to upload driver photo.' });
      }
    }
  );

  // Authenticated private driver photo viewer (admin/owner or the driver themselves only)
  app.get('/api/drivers/:id/photo', requireAuth, async (req: AuthRequest, res) => {
    try {
      const id = parsePositiveId(req.params.id);
      if (!id) return res.status(400).json({ error: 'Invalid driver ID.' });

      const rows = await db.select().from(drivers).where(eq(drivers.id, id)).limit(1);
      const driver = rows[0];
      if (!driver) return res.status(404).json({ error: 'Driver not found.' });

      const isAdminOrOwner = req.user!.role === 'admin' || isOwnerUser(req.user);
      const isSameDriver =
        req.user!.role === 'driver' && driver.userId !== null && driver.userId === req.user!.id;
      if (!isAdminOrOwner && !isSameDriver) {
        return res.status(403).json({ error: 'Forbidden: You are not authorized to view this driver photo.' });
      }

      if (!driver.photoStorageKey || !driver.photoStorageProvider) {
        return res.status(404).json({ error: 'Driver photo not found.' });
      }

      const downloaded = await downloadDriverPhotoFromCloud({
        provider: driver.photoStorageProvider,
        storageKey: driver.photoStorageKey,
      });
      if (!downloaded) {
        return res.status(404).json({ error: 'Driver photo could not be retrieved from cloud storage.' });
      }

      res.setHeader('Content-Type', downloaded.contentType);
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cache-Control', 'private, max-age=300');
      res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
      return res.send(downloaded.buffer);
    } catch (err) {
      console.error('Driver photo fetch error:', err);
      return res.status(500).json({ error: 'Unable to load driver photo.' });
    }
  });

  // Driver Dashboard: Only assigned trips, zero financial or other drivers' records
  app.get('/api/driver/trips', requireAuth, requireRole('driver'), async (req: AuthRequest, res) => {
    try {
      const [driverRows, profileRows] = await Promise.all([
        db.select().from(drivers).where(eq(drivers.userId, req.user!.id)).limit(1),
        db.select().from(driversProfile).where(eq(driversProfile.userId, req.user!.id)).limit(1),
      ]);
      const driver = driverRows[0];
      if (!driver) {
        return res.json({ driver: null, driverProfile: profileRows[0] || null, trips: [] });
      }

      const driverTrips = await db
        .select({
          id: trips.id,
          tripRef: trips.tripRef,
          customerName: trips.customerName,
          pickupLocation: trips.pickupLocation,
          pickupLocationName: trips.pickupLocationName,
          pickupLat: trips.pickupLat,
          pickupLng: trips.pickupLng,
          deliveryLocation: trips.deliveryLocation,
          deliveryLocationName: trips.deliveryLocationName,
          deliveryLat: trips.deliveryLat,
          deliveryLng: trips.deliveryLng,
          containerSize: trips.containerSize,
          containerNumber: trips.containerNumber,
          scheduledDate: trips.scheduledDate,
          scheduledTime: trips.scheduledTime,
          pickupContact: trips.pickupContact,
          dropoffContact: trips.dropoffContact,
          cargoDescription: trips.cargoDescription,
          vehicleRequired: trips.vehicleRequired,
          vehiclePlate: trips.vehiclePlate,
          dispatcherName: trips.dispatcherName,
          dispatcherPhone: trips.dispatcherPhone,
          driverConfirmedAt: trips.driverConfirmedAt,
          status: trips.status,
          podPhotoPath: trips.podPhotoPath,
          podNotes: trips.podNotes,
          deliveredAt: trips.deliveredAt,
        })
        .from(trips)
        .where(eq(trips.driverId, driver.id))
        .orderBy(desc(trips.createdAt));

      const enrichedTrips = await attachDocumentsToTrips(driverTrips);

      res.json({
        driver: {
          id: driver.id,
          fullName: driver.fullName,
          phone: driver.phone,
          status: driver.status,
          photoUrl: driver.photoUrl || null,
        },
        driverProfile: profileRows[0] || null,
        trips: enrichedTrips,
      });
    } catch (error) {
      console.error('Driver trips error:', error);
      res.status(500).json({ error: 'Unable to load assigned trips.' });
    }
  });

  // Driver confirms acceptance ("CONFIRMED") for an assigned trip
  app.post(
    '/api/driver/trips/:id/confirm',
    requireAuth,
    requireRole('driver'),
    async (req: AuthRequest, res) => {
      try {
        const tripId = parsePositiveId(req.params.id);
        if (!tripId) return res.status(400).json({ error: 'Invalid trip ID.' });

        const driverRows = await db
          .select()
          .from(drivers)
          .where(eq(drivers.userId, req.user!.id))
          .limit(1);
        const driver = driverRows[0];
        if (!driver) return res.status(404).json({ error: 'Driver profile not found.' });

        const [tripRow] = await db.select().from(trips).where(eq(trips.id, tripId)).limit(1);
        if (!tripRow || tripRow.driverId !== driver.id) {
          return res.status(404).json({ error: 'Assigned trip not found.' });
        }

        const confirmedAt = tripRow.driverConfirmedAt || new Date();
        const [updated] = await db
          .update(trips)
          .set({ driverConfirmedAt: confirmedAt, updatedAt: new Date() })
          .where(eq(trips.id, tripId))
          .returning();

        await logAudit({
          actorEmail: req.user!.email,
          actorRole: 'driver',
          action: 'DRIVER_CONFIRMED_JOB',
          entityType: 'trip',
          entityId: tripRow.tripRef,
          details: 'Driver replied CONFIRMED',
          ipAddress: req.ip,
        });

        res.json({ trip: updated });
      } catch (error) {
        console.error('Confirm trip error:', error);
        res.status(500).json({ error: 'Unable to confirm job.' });
      }
    }
  );

  // Driver updates trip status and submits POD photo + notes
  app.patch(
    '/api/driver/trips/:id/status',
    requireAuth,
    requireRole('driver'),
    (req, res, next) => {
      podUpload.single('podPhoto')(req, res, (err) => {
        if (err) {
          return res.status(400).json({ error: err.message || 'Invalid POD photo upload' });
        }
        next();
      });
    },
    async (req: AuthRequest, res) => {
      const cleanupPodFile = () => {
        if (req.file?.path && fs.existsSync(req.file.path)) {
          try {
            fs.unlinkSync(req.file.path);
          } catch {
            // Ignore cleanup failure
          }
        }
      };

      try {
        if (req.file) {
          const inspection = inspectUploadedFileOnDisk(req.file.path, req.file.originalname, false);
          const avScan = inspection.safe ? await scanFileWithClamAv(req.file.path) : { clean: true, scanned: false };
          if (!inspection.safe || !avScan.clean) {
            cleanupPodFile();
            const blockReason = (!inspection.safe ? inspection.reason : avScan.reason) || 'POD upload rejected by scanner';
            await recordSecurityEvent({
              severity: 'high',
              category: 'MALICIOUS_UPLOAD',
              action: 'POD_UPLOAD_BLOCKED',
              actorEmail: req.user!.email,
              actorRole: 'driver',
              entityType: 'upload',
              entityId: req.file.originalname.slice(0, 80),
              details: blockReason,
              ipAddress: req.ip,
            });
            return res.status(400).json({ error: blockReason });
          }
        }

        const tripId = parsePositiveId(req.params.id);
        if (!tripId) {
          cleanupPodFile();
          return res.status(400).json({ error: 'Invalid trip ID.' });
        }
        const allowedStatuses = ['Assigned', 'Reached Pickup', 'Loaded', 'In Transit', 'Delivered'];
        const nextStatus = cleanString(req.body.status, 40);
        if (!allowedStatuses.includes(nextStatus)) {
          cleanupPodFile();
          return res.status(400).json({ error: 'Invalid trip milestone status.' });
        }

        const driverRows = await db
          .select()
          .from(drivers)
          .where(eq(drivers.userId, req.user!.id))
          .limit(1);
        const driver = driverRows[0];
        if (!driver) {
          cleanupPodFile();
          return res.status(404).json({ error: 'Driver profile not found.' });
        }

        const tripRows = await db.select().from(trips).where(eq(trips.id, tripId)).limit(1);
        const trip = tripRows[0];
        if (!trip || trip.driverId !== driver.id) {
          cleanupPodFile();
          return res.status(404).json({ error: 'Assigned trip not found.' });
        }

        const podNotes = cleanString(req.body.podNotes, 1000);
        const updateData: Record<string, unknown> = {
          status: nextStatus,
          updatedAt: new Date(),
        };
        if (podNotes) updateData.podNotes = podNotes;
        if (req.file) updateData.podPhotoPath = req.file.filename;
        if (nextStatus === 'Delivered') updateData.deliveredAt = new Date();

        const [updated] = await db
          .update(trips)
          .set(updateData)
          .where(eq(trips.id, tripId))
          .returning();

        if (updated) {
          void syncRelatedEntitiesByIds({
            bookingId: updated.bookingId,
            driverId: updated.driverId,
            fleetId: updated.fleetId,
          }).then((rel) =>
            syncTripToSupabase(updated, {
              bookingRef: rel.bookingRef,
              driverEmail: rel.driverEmail,
              fleetUnitCode: rel.fleetUnitCode,
            })
          );
        }

        if (nextStatus === 'Delivered') {
          if (trip.fleetId) {
            const [availFleet] = await db
              .update(fleet)
              .set({ status: 'Available' })
              .where(eq(fleet.id, trip.fleetId))
              .returning();
            if (availFleet) void syncFleetToSupabase(availFleet);
          }
          const [availDriver] = await db
            .update(drivers)
            .set({ status: 'Available' })
            .where(eq(drivers.id, driver.id))
            .returning();
          if (availDriver) {
            void syncRelatedEntitiesByIds({
              userId: availDriver.userId,
              fleetId: availDriver.assignedTruckId,
            }).then((rel) =>
              syncDriverToSupabase(availDriver, {
                userEmail: rel.userEmail,
                assignedTruckUnitCode: rel.fleetUnitCode,
              })
            );
          }
          if (trip.bookingId) {
            const [completedBooking] = await db
              .update(bookings)
              .set({ status: 'Completed', updatedAt: new Date() })
              .where(eq(bookings.id, trip.bookingId))
              .returning();
            if (completedBooking) void syncBookingToSupabase(completedBooking);
          }

          const adminEmail = await getSettingValue(
            'admin_notification_email',
            getOwnerEmail()
          );
          let customerEmail: string | undefined;
          if (trip.bookingId) {
            const bRows = await db
              .select({ email: bookings.email })
              .from(bookings)
              .where(eq(bookings.id, trip.bookingId))
              .limit(1);
            customerEmail = bRows[0]?.email;
          }
          await sendTripCompletedEmail({
            adminEmail,
            customerEmail,
            tripRef: trip.tripRef,
            deliveryLocation: trip.deliveryLocation,
          });
        }

        if (trip.bookingId) {
          await notifyBookingSubscribers({
            bookingId: trip.bookingId,
            statusKey: `trip:${nextStatus}`,
            statusTitle: `Trip ${nextStatus}`,
            statusDetail:
              nextStatus === 'Delivered'
                ? `Your cargo has been delivered at ${trip.deliveryLocation}.`
                : `Your assigned shipment has reached milestone: ${nextStatus}.`,
            tripRef: trip.tripRef,
            containerNumber: trip.containerNumber,
            req,
          });
        }

        await logAudit({
          actorEmail: req.user!.email,
          actorRole: 'driver',
          action: 'UPDATE_TRIP_STATUS',
          entityType: 'trip',
          entityId: trip.tripRef,
          details: `Status -> ${nextStatus}`,
          ipAddress: req.ip,
        });

        res.json({ trip: updated });
      } catch (error) {
        cleanupPodFile();
        console.error('Update trip status failed:', error);
        res.status(500).json({ error: 'Unable to update trip status.' });
      }
    }
  );

  // Authorized file downloads (booking docs, trip dispatch docs, & POD photos)
  app.get('/api/uploads/:folder/:filename', requireAuth, async (req: AuthRequest, res) => {
    try {
      const folder = req.params.folder;
      const filename = req.params.filename;
      if (folder !== 'bookings' && folder !== 'trips' && folder !== 'pod') {
        return res.status(400).json({ error: 'Invalid folder' });
      }

      const baseDir =
        folder === 'bookings'
          ? BOOKING_UPLOAD_DIR
          : folder === 'trips'
          ? TRIP_UPLOAD_DIR
          : POD_UPLOAD_DIR;
      const safePath = resolveSafeUploadPath(baseDir, filename);
      if (!safePath || !fs.existsSync(safePath)) {
        return res.status(404).json({ error: 'File not found' });
      }

      const sendHardenedFile = (downloadFilename?: string) => {
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.setHeader('Content-Security-Policy', "default-src 'none'; sandbox");
        const targetName = path.basename(downloadFilename || filename).replace(/[^a-zA-Z0-9._-]/g, '_') || 'document';
        res.setHeader(
          'Content-Disposition',
          `attachment; filename="${targetName}"`
        );
        return res.sendFile(safePath);
      };

      if (folder === 'trips') {
        const [tripDoc] = await db
          .select()
          .from(tripDocuments)
          .where(eq(tripDocuments.storedFilename, filename))
          .limit(1);
        const preferredFilename = tripDoc?.attachmentFilename || tripDoc?.originalName || filename;
        if (isOwnerUser(req.user)) {
          return sendHardenedFile(preferredFilename);
        }
        if (req.user!.role === 'driver' && tripDoc) {
          const [drv] = await db
            .select()
            .from(drivers)
            .where(eq(drivers.userId, req.user!.id))
            .limit(1);
          const [tripRow] = await db
            .select()
            .from(trips)
            .where(eq(trips.id, tripDoc.tripId))
            .limit(1);
          if (drv && tripRow && tripRow.driverId === drv.id) {
            return sendHardenedFile(preferredFilename);
          }
        }
        return res.status(403).json({ error: 'Forbidden' });
      }

      if (folder === 'bookings') {
        const docRows = await db
          .select()
          .from(bookingDocuments)
          .where(eq(bookingDocuments.storedFilename, filename))
          .limit(1);
        const docRow = docRows[0];
        const bRows = docRow
          ? await db.select().from(bookings).where(eq(bookings.id, docRow.bookingId)).limit(1)
          : await db.select().from(bookings).where(eq(bookings.documentPath, filename)).limit(1);
        const b = bRows[0];
        const preferredFilename = docRow?.originalName || b?.documentName || filename;

        if (isOwnerUser(req.user)) {
          return sendHardenedFile(preferredFilename);
        }

        const dbUser = await getUserById(req.user!.id);
        const isEmailVerified = Boolean(dbUser?.emailVerified);
        const ownsBooking =
          b &&
          (b.customerUserId === req.user!.id ||
            (isEmailVerified && b.email.toLowerCase() === req.user!.email.toLowerCase()));
        if (!ownsBooking) {
          return res.status(403).json({ error: 'Forbidden' });
        }
        return sendHardenedFile(preferredFilename);
      }

      if (isOwnerUser(req.user)) {
        return sendHardenedFile();
      }

      const dbUser = await getUserById(req.user!.id);
      const isEmailVerified = Boolean(dbUser?.emailVerified);

      // POD photo: check if driver or owning customer
      const tripRows = await db
        .select()
        .from(trips)
        .where(eq(trips.podPhotoPath, filename))
        .limit(1);
      const t = tripRows[0];
      if (!t) return res.status(404).json({ error: 'File not found' });

      if (req.user!.role === 'driver') {
        const dRows = await db
          .select()
          .from(drivers)
          .where(eq(drivers.userId, req.user!.id))
          .limit(1);
        if (dRows[0]?.id !== t.driverId) return res.status(403).json({ error: 'Forbidden' });
        return sendHardenedFile();
      }

      if (t.bookingId) {
        const bRows = await db.select().from(bookings).where(eq(bookings.id, t.bookingId)).limit(1);
        const b = bRows[0];
        if (
          b &&
          (b.customerUserId === req.user!.id ||
            (isEmailVerified && b.email.toLowerCase() === req.user!.email.toLowerCase()))
        ) {
          return sendHardenedFile();
        }
      }
      return res.status(403).json({ error: 'Forbidden' });
    } catch {
      res.status(500).json({ error: 'Unable to retrieve file.' });
    }
  });

  // ---------------- OWNER-ONLY ADMIN ROUTES ----------------
  app.use('/api/admin', requireAuth, requireOwner);

  app.get('/api/admin/overview', async (_req, res) => {
    try {
      const stats = await getAdminOverviewStats();
      const [recentBookings, recentLogs, allInvoices, allExpenses] = await Promise.all([
        db.select().from(bookings).orderBy(desc(bookings.createdAt)).limit(8),
        db.select().from(auditLogs).orderBy(desc(auditLogs.createdAt)).limit(10),
        db.select().from(invoices),
        db.select().from(expenses),
      ]);

      // Build monthly revenue vs expense series from actual records
      const monthMap: Record<string, { month: string; revenue: number; expenses: number }> = {};
      for (const inv of allInvoices) {
        const m = inv.createdAt.toISOString().slice(0, 7);
        if (!monthMap[m]) monthMap[m] = { month: m, revenue: 0, expenses: 0 };
        monthMap[m].revenue += inv.paidAmountAed;
      }
      for (const exp of allExpenses) {
        const m = exp.expenseDate.slice(0, 7);
        if (!monthMap[m]) monthMap[m] = { month: m, revenue: 0, expenses: 0 };
        monthMap[m].expenses += exp.amountAed;
      }
      const financialSeries = Object.values(monthMap).sort((a, b) =>
        a.month.localeCompare(b.month)
      );

      res.json({
        stats,
        recentBookings: await attachDocumentsToBookings(recentBookings),
        recentLogs,
        financialSeries,
      });
    } catch (error: any) {
      res.status(500).json({ error: error.message || 'Failed to load overview.' });
    }
  });

  // Customers list
  app.get('/api/admin/customers', async (_req, res) => {
    try {
      const [customerUsers, allBookings, allInvoices] = await Promise.all([
        db.select().from(users).where(eq(users.role, 'customer')).orderBy(desc(users.createdAt)),
        db.select().from(bookings),
        db.select().from(invoices),
      ]);
      const sanitized = customerUsers.map((u) => ({
        id: u.id,
        email: u.email,
        name: u.name,
        companyName: u.companyName,
        phone: u.phone,
        role: u.role,
        status: u.status,
        isActive: u.isActive,
        createdAt: u.createdAt,
        bookingCount: allBookings.filter((b) => b.email.toLowerCase() === u.email.toLowerCase()).length,
        totalBilledAed: allInvoices
          .filter((i) => i.customerEmail.toLowerCase() === u.email.toLowerCase())
          .reduce((s, i) => s + i.totalAmountAed, 0),
      }));
      res.json({ customers: sanitized });
    } catch {
      res.status(500).json({ error: 'Failed to load customers.' });
    }
  });

  // Bookings CRUD
  app.get('/api/admin/bookings', async (_req, res) => {
    try {
      const rows = await db.select().from(bookings).orderBy(desc(bookings.createdAt));
      res.json({ bookings: await attachDocumentsToBookings(rows) });
    } catch {
      res.status(500).json({ error: 'Failed to load bookings.' });
    }
  });

  app.post('/api/admin/bookings/:id/accept', async (req: AuthRequest, res) => {
    try {
      const id = parsePositiveId(req.params.id);
      if (!id) return res.status(400).json({ error: 'Invalid booking ID.' });

      const requestedProvider = cleanString(req.body?.providerName, 140);
      const adminUser = requestedProvider ? null : await getUserById(req.user!.id);
      const providerName =
        requestedProvider || adminUser?.companyName || 'GMG TRANSPORT LLC';

      const result = await acceptBookingAtomic({
        bookingId: id,
        providerUserId: req.user!.id,
        providerName,
      });

      if (result.outcome === 'not_found') {
        return res.status(404).json({ error: 'Booking not found.' });
      }
      if (result.outcome === 'already_accepted') {
        return res.status(409).json({
          error: 'Booking has already been accepted.',
          alreadyAccepted: true,
          booking: result.booking,
        });
      }
      if (result.outcome === 'invalid_state') {
        return res.status(409).json({
          error: `Booking in status "${result.booking.status}" cannot be accepted.`,
          booking: result.booking,
        });
      }

      void syncBookingToSupabase(result.booking);

      await notifyBookingSubscribers({
        bookingId: result.booking.id,
        statusKey: 'booking:accepted',
        statusTitle: 'Booking Accepted',
        statusDetail:
          result.notification?.body ||
          `Your booking #${result.booking.bookingRef} with ${providerName} on ${result.booking.loadingDate} has been accepted.`,
        req,
      });

      await logAudit({
        actorEmail: req.user!.email,
        actorRole: 'admin',
        action: 'ACCEPT_BOOKING',
        entityType: 'booking',
        entityId: result.booking.bookingRef,
        details: `Accepted by ${providerName} (push sent: ${result.push.sent}/${result.push.attempted})`,
        ipAddress: req.ip,
      });

      res.json({
        booking: result.booking,
        notification: result.notification,
        push: result.push,
      });
    } catch (error) {
      console.error('Accept booking failed:', error);
      res.status(500).json({ error: 'Failed to accept booking.' });
    }
  });

  app.post('/api/admin/bookings/:id/reject', async (req: AuthRequest, res) => {
    try {
      const id = parsePositiveId(req.params.id);
      if (!id) return res.status(400).json({ error: 'Invalid booking ID.' });

      const reason = cleanString(req.body?.reason, 300);
      const adminUser = await getUserById(req.user!.id);
      const providerName = adminUser?.companyName || 'GMG TRANSPORT LLC';

      const result = await rejectBookingAtomic({
        bookingId: id,
        providerUserId: req.user!.id,
        providerName,
        reason,
      });

      if (result.outcome === 'not_found') {
        return res.status(404).json({ error: 'Booking not found.' });
      }
      if (result.outcome === 'invalid_state') {
        return res.status(409).json({
          error: `Booking in status "${result.booking.status}" cannot be rejected.`,
          booking: result.booking,
        });
      }

      void syncBookingToSupabase(result.booking);

      await notifyBookingSubscribers({
        bookingId: result.booking.id,
        statusKey: 'booking:rejected',
        statusTitle: 'Booking Declined',
        statusDetail:
          result.notification?.body ||
          `Your booking #${result.booking.bookingRef} was declined by dispatch.`,
        req,
      });

      await logAudit({
        actorEmail: req.user!.email,
        actorRole: 'admin',
        action: 'REJECT_BOOKING',
        entityType: 'booking',
        entityId: result.booking.bookingRef,
        details: reason ? `Rejected: ${reason}` : 'Rejected by dispatch',
        ipAddress: req.ip,
      });

      res.json({
        booking: result.booking,
        notification: result.notification,
        push: result.push,
      });
    } catch (error) {
      console.error('Reject booking failed:', error);
      res.status(500).json({ error: 'Failed to reject booking.' });
    }
  });

  app.patch('/api/admin/bookings/:id', async (req: AuthRequest, res) => {
    try {
      const id = parsePositiveId(req.params.id);
      if (!id) return res.status(400).json({ error: 'Invalid booking ID.' });
      const allowed = [
        'pending',
        'Pending Review',
        'accepted',
        'rejected',
        'cancelled',
        'Quoted',
        'Confirmed',
        'Dispatched',
        'Completed',
        'Cancelled',
      ];
      const status = cleanString(req.body.status, 40);
      if (!allowed.includes(status)) {
        return res.status(400).json({ error: 'Invalid booking status.' });
      }

      // If transitioning to accepted from pending via status dropdown, route through atomic accept + notify flow
      if (status === 'accepted') {
        const adminUser = await getUserById(req.user!.id);
        const providerName = adminUser?.companyName || 'GMG TRANSPORT LLC';
        const acceptRes = await acceptBookingAtomic({
          bookingId: id,
          providerUserId: req.user!.id,
          providerName,
        });
        if (acceptRes.outcome === 'not_found') {
          return res.status(404).json({ error: 'Booking not found.' });
        }
        if (acceptRes.outcome === 'already_accepted') {
          return res.status(409).json({
            error: 'Booking has already been accepted.',
            alreadyAccepted: true,
            booking: acceptRes.booking,
          });
        }
        if (acceptRes.outcome === 'invalid_state') {
          return res.status(409).json({
            error: `Booking in status "${acceptRes.booking.status}" cannot be accepted.`,
            booking: acceptRes.booking,
          });
        }

        void syncBookingToSupabase(acceptRes.booking);
        await notifyBookingSubscribers({
          bookingId: acceptRes.booking.id,
          statusKey: 'booking:accepted',
          statusTitle: 'Booking Accepted',
          statusDetail:
            acceptRes.notification?.body ||
            `Your booking #${acceptRes.booking.bookingRef} with ${providerName} on ${acceptRes.booking.loadingDate} has been accepted.`,
          req,
        });
        await logAudit({
          actorEmail: req.user!.email,
          actorRole: 'admin',
          action: 'ACCEPT_BOOKING',
          entityType: 'booking',
          entityId: acceptRes.booking.bookingRef,
          details: 'Status -> accepted',
          ipAddress: req.ip,
        });
        return res.json({
          booking: acceptRes.booking,
          notification: acceptRes.notification,
          push: acceptRes.push,
        });
      }

      const [updated] = await db
        .update(bookings)
        .set({ status, updatedAt: new Date() })
        .where(eq(bookings.id, id))
        .returning();
      if (!updated) return res.status(404).json({ error: 'Booking not found.' });
      void syncBookingToSupabase(updated);

      if (updated.customerUserId && ['cancelled', 'Cancelled', 'Confirmed', 'Dispatched', 'Completed', 'rejected'].includes(status)) {
        const label = status.charAt(0).toUpperCase() + status.slice(1);
        await createAndDispatchCustomerNotification({
          userId: updated.customerUserId,
          title: `Booking ${label}`,
          body: `Your booking #${updated.bookingRef} status is now ${label}.`,
          bookingId: updated.id,
          bookingRef: updated.bookingRef,
          type: `booking_${status.toLowerCase()}`,
        });
      }

      await notifyBookingSubscribers({
        bookingId: updated.id,
        statusKey: `booking:${status}`,
        statusTitle: `Booking ${status}`,
        statusDetail: `Your booking request status has been updated by GMG TRANSPORT LLC dispatch to: ${status}.`,
        req,
      });

      // Always send direct status update email to the customer for key transitions
      if (
        updated.email &&
        ['pending', 'Confirmed', 'accepted', 'cancelled', 'Cancelled', 'rejected', 'Dispatched', 'Completed'].includes(
          status
        )
      ) {
        void sendBookingStatusDirectEmail({
          customerEmail: updated.email,
          customerName: updated.customerName,
          bookingRef: updated.bookingRef,
          status,
          loadingDate: updated.loadingDate,
          loadingTime: updated.loadingTime,
          pickupLocation: updated.pickupLocationName || updated.pickupLocation,
          deliveryLocation: updated.deliveryLocationName || updated.deliveryLocation,
        }).catch((mailErr: any) => {
          console.error('[Booking] Status email failed:', mailErr?.message || mailErr);
        });
      }

      await logAudit({
        actorEmail: req.user!.email,
        actorRole: 'admin',
        action: 'UPDATE_BOOKING_STATUS',
        entityType: 'booking',
        entityId: updated.bookingRef,
        details: `Status -> ${status}`,
        ipAddress: req.ip,
      });
      res.json({ booking: updated });
    } catch {
      res.status(500).json({ error: 'Failed to update booking.' });
    }
  });

  // Fleet Management
  app.get('/api/admin/fleet', async (_req, res) => {
    try {
      await ensureInitialSeed();
      const rows = await db.select().from(fleet).orderBy(fleet.id);
      res.json({ fleet: rows });
    } catch {
      res.status(500).json({ error: 'Failed to load fleet.' });
    }
  });

  app.post('/api/admin/fleet', async (req: AuthRequest, res) => {
    try {
      const unitCode = cleanString(req.body.unitCode, 40).toUpperCase();
      const title = cleanString(req.body.title, 160);
      const truckType = cleanString(req.body.truckType, 80);
      const containerCapacity = cleanString(req.body.containerCapacity, 60);
      const allowedFleetStatuses = ['Available', 'On Trip', 'Maintenance'];
      const rawStatus = cleanString(req.body.status, 40) || 'Available';
      const status = allowedFleetStatuses.includes(rawStatus) ? rawStatus : 'Available';
      const rawImageUrl = cleanString(req.body.imageUrl, 300);
      const imageUrl =
        rawImageUrl && isSafeImageOrAssetUrl(rawImageUrl)
          ? rawImageUrl
          : '/src/assets/images/fleet_container_chassis_1795545268962.jpg';
      const notes = cleanString(req.body.notes, 500);

      if (!unitCode || !title || !truckType || !containerCapacity) {
        return res.status(400).json({ error: 'Unit code, title, truck type, and capacity are required.' });
      }

      const [created] = await db
        .insert(fleet)
        .values({ unitCode, title, truckType, containerCapacity, status, imageUrl, notes })
        .returning();
      if (created) void syncFleetToSupabase(created);

      await logAudit({
        actorEmail: req.user!.email,
        actorRole: 'admin',
        action: 'CREATE_FLEET_UNIT',
        entityType: 'fleet',
        entityId: unitCode,
        ipAddress: req.ip,
      });
      res.status(201).json({ unit: created });
    } catch {
      res.status(500).json({ error: 'Failed to add fleet record.' });
    }
  });

  app.patch('/api/admin/fleet/:id', async (req: AuthRequest, res) => {
    try {
      const id = parsePositiveId(req.params.id);
      if (!id) return res.status(400).json({ error: 'Invalid fleet ID.' });
      const allowedFleetStatuses = ['Available', 'On Trip', 'Maintenance'];
      const nextStatus = cleanString(req.body.status, 40);
      if (!allowedFleetStatuses.includes(nextStatus)) {
        return res.status(400).json({ error: 'Invalid fleet availability status.' });
      }
      const title = cleanSingleLineString(req.body.title, 160);
      const truckType = cleanSingleLineString(req.body.truckType, 80);
      const containerCapacity = cleanSingleLineString(req.body.containerCapacity, 60);
      if (!title || !truckType || !containerCapacity) {
        return res.status(400).json({ error: 'Title, truck type, and capacity are required.' });
      }
      const [updated] = await db
        .update(fleet)
        .set({
          title,
          truckType,
          containerCapacity,
          status: nextStatus,
          notes: cleanString(req.body.notes, 500) || null,
          updatedAt: new Date(),
        })
        .where(eq(fleet.id, id))
        .returning();
      if (!updated) return res.status(404).json({ error: 'Fleet record not found.' });
      void syncFleetToSupabase(updated);

      await logAudit({
        actorEmail: req.user!.email,
        actorRole: 'admin',
        action: 'UPDATE_FLEET_UNIT',
        entityType: 'fleet',
        entityId: updated.unitCode,
        details: `Status -> ${updated.status}`,
        ipAddress: req.ip,
      });
      res.json({ unit: updated });
    } catch {
      res.status(500).json({ error: 'Failed to update fleet record.' });
    }
  });

  app.delete('/api/admin/fleet/:id', async (req: AuthRequest, res) => {
    try {
      if (!(await verifySensitiveActionReauth(req, res))) return;
      const id = parsePositiveId(req.params.id);
      if (!id) return res.status(400).json({ error: 'Invalid fleet ID.' });
      const [deleted] = await db.delete(fleet).where(eq(fleet.id, id)).returning();
      if (!deleted) return res.status(404).json({ error: 'Fleet record not found.' });
      void deleteFleetFromSupabase(deleted.unitCode);

      await logAudit({
        actorEmail: req.user!.email,
        actorRole: 'admin',
        action: 'DELETE_FLEET_UNIT',
        entityType: 'fleet',
        entityId: deleted.unitCode,
        ipAddress: req.ip,
      });
      res.json({ success: true });
    } catch {
      res.status(500).json({ error: 'Cannot delete fleet unit linked to active trips or drivers.' });
    }
  });

  // Driver Management (also provisions driver login credentials safely with scrypt)
  app.get('/api/admin/drivers', async (_req, res) => {
    try {
      const [rows, profiles] = await Promise.all([
        db.select().from(drivers).orderBy(desc(drivers.createdAt)),
        db.select().from(driversProfile),
      ]);
      const profileByUserId = new Map(profiles.map((p) => [p.userId, p]));
      const enriched = rows.map((d) => {
        const p = d.userId ? profileByUserId.get(d.userId) : undefined;
        return {
          ...sanitizeDriverForResponse(d),
          licenseNumber: p?.licenseNumber || null,
          vehicleType: p?.vehicleType || null,
          vehicleNumber: p?.vehicleNumber || null,
        };
      });
      res.json({ drivers: enriched });
    } catch {
      res.status(500).json({ error: 'Failed to load drivers.' });
    }
  });

  app.post('/api/admin/drivers', async (req: AuthRequest, res) => {
    try {
      const fullName = cleanString(req.body.fullName, 120);
      const phone = cleanString(req.body.phone, 40);
      const email = cleanString(req.body.email, 160).toLowerCase();
      const password = typeof req.body.password === 'string' ? req.body.password : '';
      const licenseNumber = cleanString(req.body.licenseNumber, 80).toUpperCase();
      const vehicleType = cleanString(req.body.vehicleType, 80);
      const vehicleNumber = cleanString(req.body.vehicleNumber, 60).toUpperCase();
      const assignedTruckId = req.body.assignedTruckId ? Number(req.body.assignedTruckId) : null;
      const notes = cleanString(req.body.notes, 500);

      if (!fullName || !phone || !isValidEmail(email) || !isStrongPassword(password)) {
        return res.status(400).json({
          error:
            'Driver name, phone, valid email, and strong password (min 8 chars, upper, lower, digit) are required.',
        });
      }

      const [existingUser, existingPhone] = await Promise.all([
        getUserByEmail(email),
        getUserByPhone(phone),
      ]);
      if (existingUser) {
        return res.status(409).json({ error: 'An account with this email already exists.' });
      }
      if (existingPhone) {
        return res.status(409).json({ error: 'An account with this phone number already exists.' });
      }

      const passwordHash = await hashPassword(password);
      const [newUser] = await db
        .insert(users)
        .values({
          uid: `drv-${crypto.randomUUID()}`,
          email,
          name: fullName,
          phone,
          role: 'driver',
          status: 'active',
          isActive: true,
          otpEnabled: false,
          passwordHash,
        })
        .returning();

      let createdProfile = null;
      if (licenseNumber && vehicleType && vehicleNumber) {
        const [dp] = await db
          .insert(driversProfile)
          .values({
            userId: newUser.id,
            licenseNumber,
            vehicleType,
            vehicleNumber,
          })
          .returning();
        createdProfile = dp;
      }

      const [created] = await db
        .insert(drivers)
        .values({
          userId: newUser.id,
          fullName,
          phone,
          email,
          assignedTruckId,
          status: 'Available',
          notes: notes || null,
        })
        .returning();

      void syncUserToSupabase(newUser);
      if (createdProfile) void syncDriverProfileToSupabase(createdProfile, newUser.email);
      if (created) {
        void syncRelatedEntitiesByIds({ fleetId: created.assignedTruckId }).then((rel) =>
          syncDriverToSupabase(created, {
            userEmail: newUser.email,
            assignedTruckUnitCode: rel.fleetUnitCode,
          })
        );
      }

      await logAudit({
        actorEmail: req.user!.email,
        actorRole: 'admin',
        action: 'CREATE_DRIVER',
        entityType: 'driver',
        entityId: String(created.id),
        details: email,
        ipAddress: req.ip,
      });
      res.status(201).json({ driver: sanitizeDriverForResponse(created) });
    } catch {
      res.status(500).json({ error: 'Failed to create driver.' });
    }
  });

  app.patch('/api/admin/drivers/:id', async (req: AuthRequest, res) => {
    try {
      const id = parsePositiveId(req.params.id);
      if (!id) return res.status(400).json({ error: 'Invalid driver ID.' });
      const allowedDriverStatuses = ['Available', 'On Trip', 'Off Duty'];
      const nextStatus = cleanString(req.body.status, 40) || 'Available';
      if (!allowedDriverStatuses.includes(nextStatus)) {
        return res.status(400).json({ error: 'Invalid driver status.' });
      }
      const [updated] = await db
        .update(drivers)
        .set({
          fullName: cleanString(req.body.fullName, 120),
          phone: cleanString(req.body.phone, 40),
          assignedTruckId: req.body.assignedTruckId ? Number(req.body.assignedTruckId) : null,
          status: nextStatus,
          notes: cleanString(req.body.notes, 500) || null,
        })
        .where(eq(drivers.id, id))
        .returning();
      if (!updated) return res.status(404).json({ error: 'Driver not found.' });
      void syncRelatedEntitiesByIds({
        userId: updated.userId,
        fleetId: updated.assignedTruckId,
      }).then((rel) =>
        syncDriverToSupabase(updated, {
          userEmail: rel.userEmail,
          assignedTruckUnitCode: rel.fleetUnitCode,
        })
      );
      res.json({ driver: sanitizeDriverForResponse(updated) });
    } catch {
      res.status(500).json({ error: 'Failed to update driver.' });
    }
  });

  // Admin: Upload or replace a driver's photo (cloud storage only, zero Render disk writes)
  app.post(
    '/api/admin/drivers/:id/photo',
    (req, res, next) => {
      driverPhotoMemoryUpload.single('photo')(req, res, (err: any) => {
        if (err) {
          if (err instanceof multer.MulterError && err.code === 'LIMIT_FILE_SIZE') {
            return res.status(400).json({ error: 'Driver photo must be 5 MB or smaller.' });
          }
          return res.status(400).json({ error: err?.message || 'Invalid driver photo upload.' });
        }
        next();
      });
    },
    async (req: AuthRequest, res) => {
      try {
        const id = parsePositiveId(req.params.id);
        if (!id) return res.status(400).json({ error: 'Invalid driver ID.' });
        if (!req.file || !req.file.buffer) {
          return res.status(400).json({ error: 'Please select a JPG, PNG, or WebP photo to upload.' });
        }

        const inspection = inspectUploadedBuffer(req.file.buffer, req.file.originalname, false);
        if (
          !inspection.safe ||
          !inspection.detectedMime ||
          !ALLOWED_IMG_MIMES.has(inspection.detectedMime)
        ) {
          return res.status(400).json({
            error: inspection.reason || 'Only valid JPG, PNG, and WebP images are allowed.',
          });
        }

        const existingRows = await db.select().from(drivers).where(eq(drivers.id, id)).limit(1);
        const existingDriver = existingRows[0];
        if (!existingDriver) return res.status(404).json({ error: 'Driver not found.' });

        const stored = await uploadDriverPhotoToCloud({
          driverId: id,
          buffer: req.file.buffer,
          mimeType: inspection.detectedMime,
        });
        const photoUpdatedAt = new Date();
        const photoUrl = `/api/drivers/${id}/photo?v=${photoUpdatedAt.getTime()}`;

        const [updated] = await db
          .update(drivers)
          .set({
            photoUrl,
            photoStorageKey: stored.storageKey,
            photoStorageProvider: stored.provider,
            photoUpdatedAt,
          })
          .where(eq(drivers.id, id))
          .returning();

        if (existingDriver.photoStorageKey) {
          void deleteDriverPhotoFromCloud({
            provider: existingDriver.photoStorageProvider,
            storageKey: existingDriver.photoStorageKey,
          });
        }

        await logAudit({
          actorEmail: req.user!.email,
          actorRole: 'admin',
          action: 'UPDATE_DRIVER_PHOTO',
          entityType: 'driver',
          entityId: String(id),
          details: `provider=${stored.provider}; mime=${stored.mimeType}; bytes=${stored.bytes}`,
          ipAddress: req.ip,
        });

        res.json({
          ok: true,
          photoUrl,
          driver: sanitizeDriverForResponse(updated),
        });
      } catch (err: any) {
        if (err instanceof DriverPhotoStorageNotConfiguredError) {
          return res.status(503).json({ error: err.message });
        }
        console.error('Admin driver photo upload error:', err);
        res.status(500).json({ error: err?.message || 'Failed to upload driver photo.' });
      }
    }
  );

  // Admin: Remove a driver's photo from cloud storage and database
  app.delete('/api/admin/drivers/:id/photo', async (req: AuthRequest, res) => {
    try {
      const id = parsePositiveId(req.params.id);
      if (!id) return res.status(400).json({ error: 'Invalid driver ID.' });

      const existingRows = await db.select().from(drivers).where(eq(drivers.id, id)).limit(1);
      const existingDriver = existingRows[0];
      if (!existingDriver) return res.status(404).json({ error: 'Driver not found.' });

      const [updated] = await db
        .update(drivers)
        .set({
          photoUrl: null,
          photoStorageKey: null,
          photoStorageProvider: null,
          photoUpdatedAt: null,
        })
        .where(eq(drivers.id, id))
        .returning();

      if (existingDriver.photoStorageKey) {
        void deleteDriverPhotoFromCloud({
          provider: existingDriver.photoStorageProvider,
          storageKey: existingDriver.photoStorageKey,
        });
      }

      await logAudit({
        actorEmail: req.user!.email,
        actorRole: 'admin',
        action: 'DELETE_DRIVER_PHOTO',
        entityType: 'driver',
        entityId: String(id),
        details: existingDriver.email,
        ipAddress: req.ip,
      });

      res.json({ ok: true, driver: sanitizeDriverForResponse(updated) });
    } catch (err) {
      console.error('Admin driver photo delete error:', err);
      res.status(500).json({ error: 'Failed to remove driver photo.' });
    }
  });

  app.delete('/api/admin/drivers/:id', async (req: AuthRequest, res) => {
    try {
      if (!(await verifySensitiveActionReauth(req, res))) return;
      const id = parsePositiveId(req.params.id);
      if (!id) return res.status(400).json({ error: 'Invalid driver ID.' });
      const [deleted] = await db.delete(drivers).where(eq(drivers.id, id)).returning();
      if (!deleted) return res.status(404).json({ error: 'Driver not found.' });
      void deleteDriverFromSupabase(deleted.email);
      if (deleted.userId) {
        const [deactivatedUser] = await db
          .update(users)
          .set({ isActive: false })
          .where(eq(users.id, deleted.userId))
          .returning();
        if (deactivatedUser) void syncUserToSupabase(deactivatedUser);
      }
      res.json({ success: true });
    } catch {
      res.status(500).json({ error: 'Cannot delete driver with assigned trip history.' });
    }
  });

  // Trip Management
  app.get('/api/admin/trips', async (_req, res) => {
    try {
      const rows = await db.select().from(trips).orderBy(desc(trips.createdAt));
      res.json({ trips: await attachDocumentsToTrips(rows) });
    } catch {
      res.status(500).json({ error: 'Failed to load trips.' });
    }
  });

  app.post(
    '/api/admin/trips',
    (req, res, next) => {
      const ct = String(req.headers['content-type'] || '').toLowerCase();
      if (!ct.includes('multipart/form-data')) {
        return next();
      }
      tripUpload.fields([{ name: 'documents', maxCount: 12 }])(req, res, (err: any) => {
        if (err) {
          if (err instanceof multer.MulterError) {
            if (err.code === 'LIMIT_FILE_SIZE') {
              return res.status(400).json({ error: 'Each dispatch document must be 10 MB or smaller.' });
            }
            if (err.code === 'LIMIT_FILE_COUNT' || err.code === 'LIMIT_UNEXPECTED_FILE') {
              return res.status(400).json({ error: 'You can attach up to 12 dispatch documents per job.' });
            }
          }
          return res.status(400).json({ error: err.message || 'Invalid dispatch document upload.' });
        }
        next();
      });
    },
    async (req: AuthRequest, res) => {
      const filesMap = req.files as Record<string, Express.Multer.File[]> | undefined;
      const uploadedFiles: Express.Multer.File[] = Array.isArray(filesMap?.documents)
        ? filesMap.documents
        : [];
      const createdCopiedPaths: string[] = [];

      const cleanupTripFiles = () => {
        for (const f of uploadedFiles) {
          if (f?.path && fs.existsSync(f.path)) {
            try {
              fs.unlinkSync(f.path);
            } catch {
              // Ignore cleanup failure
            }
          }
        }
        for (const p of createdCopiedPaths) {
          if (p && fs.existsSync(p)) {
            try {
              fs.unlinkSync(p);
            } catch {
              // Ignore cleanup failure
            }
          }
        }
      };

      try {
        const bookingId = req.body.bookingId ? Number(req.body.bookingId) : null;
        const driverId = Number(req.body.driverId);
        const fleetId = req.body.fleetId ? Number(req.body.fleetId) : null;
        const customerName = cleanString(req.body.customerName, 120);
        const rawPickupLocation = cleanString(req.body.pickupLocationName || req.body.pickupLocation, 250);
        const rawDeliveryLocation = cleanString(req.body.deliveryLocationName || req.body.deliveryLocation, 250);
        const containerSize = cleanString(req.body.containerSize, 40);
        const containerNumber = cleanString(req.body.containerNumber, 60);
        const scheduledDate = cleanString(req.body.scheduledDate, 40);
        const scheduledTime = cleanSingleLineString(req.body.scheduledTime, 40);
        const pickupContact = cleanSingleLineString(req.body.pickupContact, 160);
        const dropoffContact = cleanSingleLineString(req.body.dropoffContact, 160);
        const cargoDescription = cleanString(req.body.cargoDescription, 400);
        const vehicleRequired = cleanSingleLineString(req.body.vehicleRequired, 120);
        const vehiclePlate = cleanSingleLineString(req.body.vehiclePlate, 60).toUpperCase();
        const rawLang = cleanSingleLineString(req.body.messageLanguage, 20);
        const messageLanguage = ['English', 'Arabic', 'Hindi', 'Urdu'].includes(rawLang)
          ? rawLang
          : 'English';
        const rawCcEmail = cleanSingleLineString(req.body.ccEmail, 160).toLowerCase();
        const ccEmail = rawCcEmail && isValidEmail(rawCcEmail) ? rawCcEmail : '';
        const dispatcherName =
          cleanSingleLineString(req.body.dispatcherName, 120) || req.user?.name || 'Dispatch Desk';
        const dispatcherPhone =
          cleanSingleLineString(req.body.dispatcherPhone, 40) || '+971 50 272 8715';
        const requestedJobNo = cleanSingleLineString(req.body.tripRef || req.body.jobNumber, 60)
          .toUpperCase()
          .replace(/[^A-Z0-9_-]+/g, '-');

        if (!driverId || !customerName || !rawPickupLocation || !rawDeliveryLocation || !scheduledDate) {
          cleanupTripFiles();
          return res.status(400).json({ error: 'Driver, customer, locations, and date are required.' });
        }

        const pickupCheck = validateAddressField(rawPickupLocation, 'pickup', rawDeliveryLocation);
        if (!pickupCheck.valid) {
          cleanupTripFiles();
          return res.status(400).json({ error: pickupCheck.error });
        }
        const deliveryCheck = validateAddressField(rawDeliveryLocation, 'delivery', pickupCheck.normalized);
        if (!deliveryCheck.valid) {
          cleanupTripFiles();
          return res.status(400).json({ error: deliveryCheck.error });
        }
        const pickupLocation = pickupCheck.normalized;
        const deliveryLocation = deliveryCheck.normalized;

        const [driverRows, fleetRows] = await Promise.all([
          db.select().from(drivers).where(eq(drivers.id, driverId)).limit(1),
          fleetId ? db.select().from(fleet).where(eq(fleet.id, fleetId)).limit(1) : Promise.resolve([]),
        ]);
        const driver = driverRows[0];
        if (!driver) {
          cleanupTripFiles();
          return res.status(404).json({ error: 'Selected driver not found.' });
        }
        const profileRows = driver.userId
          ? await db.select().from(driversProfile).where(eq(driversProfile.userId, driver.userId)).limit(1)
          : [];
        const driverProfile = profileRows[0];
        const selectedFleet = fleetRows[0] || null;
        const resolvedVehicleRequired =
          vehicleRequired || selectedFleet?.truckType || driverProfile?.vehicleType || containerSize || 'Container Truck';
        const resolvedVehiclePlate =
          vehiclePlate || driverProfile?.vehicleNumber || selectedFleet?.unitCode || '';

        const tripRef = requestedJobNo || `GMG-TRP-${crypto.randomInt(1000, 9999)}`;

        let docCategories: string[] = [];
        try {
          if (typeof req.body.docCategories === 'string' && req.body.docCategories.trim()) {
            const parsed = JSON.parse(req.body.docCategories);
            if (Array.isArray(parsed)) docCategories = parsed.map((x) => cleanSingleLineString(String(x), 80));
          } else if (Array.isArray(req.body.docCategories)) {
            docCategories = req.body.docCategories.map((x: any) => cleanSingleLineString(String(x), 80));
          }
        } catch {
          docCategories = [];
        }

        let bookingDocIds: number[] = [];
        try {
          const rawIds =
            typeof req.body.bookingDocumentIds === 'string' && req.body.bookingDocumentIds.trim()
              ? JSON.parse(req.body.bookingDocumentIds)
              : Array.isArray(req.body.bookingDocumentIds)
              ? req.body.bookingDocumentIds
              : [];
          if (Array.isArray(rawIds)) {
            bookingDocIds = rawIds
              .map((n) => Number(n))
              .filter((n) => Number.isInteger(n) && n > 0)
              .slice(0, 12);
          }
        } catch {
          bookingDocIds = [];
        }

        if (uploadedFiles.length + bookingDocIds.length > 12) {
          cleanupTripFiles();
          return res.status(400).json({ error: 'Maximum 12 documents can be attached to a dispatch job.' });
        }

        const preparedDocs: Array<{
          docCategory: string;
          originalName: string;
          attachmentFilename: string;
          storedFilename: string;
          diskPath: string;
          mimeType: string;
          sizeBytes: number;
          sha256: string;
        }> = [];

        for (let idx = 0; idx < uploadedFiles.length; idx += 1) {
          const file = uploadedFiles[idx];
          const inspection = inspectUploadedFileOnDisk(file.path, file.originalname, true, {
            allowDocx: true,
          });
          const avScan = inspection.safe ? await scanFileWithClamAv(file.path) : { clean: true, scanned: false };
          if (!inspection.safe || !avScan.clean) {
            cleanupTripFiles();
            const blockReason =
              (!inspection.safe ? inspection.reason : avScan.reason) ||
              'Dispatch document failed security inspection.';
            await recordSecurityEvent({
              severity: 'high',
              category: 'MALICIOUS_UPLOAD',
              action: 'TRIP_DISPATCH_UPLOAD_BLOCKED',
              actorEmail: req.user!.email,
              actorRole: 'admin',
              entityType: 'upload',
              entityId: file.originalname.slice(0, 80),
              details: blockReason,
              ipAddress: req.ip,
            });
            return res.status(400).json({ error: blockReason });
          }

          const category = docCategories[idx] || 'Dispatch document';
          const origName =
            cleanSingleLineString(path.basename(file.originalname || `document-${idx + 1}.pdf`), 255) ||
            `document-${idx + 1}.pdf`;
          const attachmentFilename = formatJobAttachmentFilename(tripRef, category, origName);
          const fileSha = sha256Hex(fs.readFileSync(file.path));

          preparedDocs.push({
            docCategory: category,
            originalName: origName,
            attachmentFilename,
            storedFilename: file.filename,
            diskPath: file.path,
            mimeType: inspection.detectedMime || file.mimetype || 'application/pdf',
            sizeBytes: file.size,
            sha256: fileSha,
          });
        }

        if (bookingDocIds.length > 0 && bookingId) {
          const bkDocs = await db
            .select()
            .from(bookingDocuments)
            .where(and(eq(bookingDocuments.bookingId, bookingId), inArray(bookingDocuments.id, bookingDocIds)));
          for (const bDoc of bkDocs) {
            const srcPath = resolveSafeUploadPath(BOOKING_UPLOAD_DIR, bDoc.storedFilename);
            if (!srcPath || !fs.existsSync(srcPath)) continue;
            const ext = path.extname(bDoc.originalName).toLowerCase().replace(/[^a-z0-9.]/g, '') || '.pdf';
            const copiedStoredName = `${Date.now()}-${crypto.randomBytes(8).toString('hex')}${ext}`;
            const destPath = resolveSafeUploadPath(TRIP_UPLOAD_DIR, copiedStoredName);
            if (!destPath) continue;
            fs.copyFileSync(srcPath, destPath);
            createdCopiedPaths.push(destPath);
            preparedDocs.push({
              docCategory: 'Booking document',
              originalName: bDoc.originalName,
              attachmentFilename: formatJobAttachmentFilename(tripRef, bDoc.originalName, bDoc.originalName),
              storedFilename: copiedStoredName,
              diskPath: destPath,
              mimeType: bDoc.mimeType,
              sizeBytes: bDoc.sizeBytes,
              sha256: bDoc.sha256,
            });
          }
        }

        const assistantInput = {
          jobNo: tripRef,
          scheduledDate,
          scheduledTime: scheduledTime || undefined,
          pickupLocation,
          pickupContact: pickupContact || undefined,
          deliveryLocation,
          dropoffContact: dropoffContact || undefined,
          cargoDescription: cargoDescription || undefined,
          containerSize: containerSize || '40ft',
          vehicleRequired: resolvedVehicleRequired,
          driverName: driver.fullName,
          driverPhone: driver.phone,
          driverEmail: driver.email,
          vehiclePlate: resolvedVehiclePlate || undefined,
          ccEmail: ccEmail || undefined,
          dispatcherName,
          dispatcherPhone,
          companyName: 'GMG TRANSPORT LLC',
          language: messageLanguage,
          documents: preparedDocs.map((d) => ({
            category: d.docCategory,
            filename: d.attachmentFilename,
          })),
        };

        const whatsappMessage = buildDriverWhatsAppMessage(assistantInput);
        const whatsappUrl = buildWhatsAppDirectUrl(driver.phone, whatsappMessage);
        const emailPreview = buildDriverDispatchEmail(assistantInput);
        const dispatchLogSummary = buildDispatchLogEntry({
          jobNo: tripRef,
          driverName: driver.fullName,
          pickupLocation,
          deliveryLocation,
          scheduledDate,
          scheduledTime: scheduledTime || undefined,
        });

        const pickupLatNum = req.body.pickupLat ? Number(req.body.pickupLat) : null;
        const pickupLngNum = req.body.pickupLng ? Number(req.body.pickupLng) : null;
        const deliveryLatNum = req.body.deliveryLat ? Number(req.body.deliveryLat) : null;
        const deliveryLngNum = req.body.deliveryLng ? Number(req.body.deliveryLng) : null;
        const tripPickupLat = pickupLatNum !== null && Number.isFinite(pickupLatNum) ? pickupLatNum : null;
        const tripPickupLng = pickupLngNum !== null && Number.isFinite(pickupLngNum) ? pickupLngNum : null;
        const tripDeliveryLat = deliveryLatNum !== null && Number.isFinite(deliveryLatNum) ? deliveryLatNum : null;
        const tripDeliveryLng = deliveryLngNum !== null && Number.isFinite(deliveryLngNum) ? deliveryLngNum : null;

        const [created] = await db
          .insert(trips)
          .values({
            tripRef,
            bookingId,
            driverId,
            fleetId,
            customerName,
            pickupLocation,
            pickupLocationName: pickupLocation,
            pickupLat: tripPickupLat,
            pickupLng: tripPickupLng,
            deliveryLocation,
            deliveryLocationName: deliveryLocation,
            deliveryLat: tripDeliveryLat,
            deliveryLng: tripDeliveryLng,
            containerSize: containerSize || '40ft',
            containerNumber: containerNumber || null,
            scheduledDate,
            scheduledTime: scheduledTime || null,
            pickupContact: pickupContact || null,
            dropoffContact: dropoffContact || null,
            cargoDescription: cargoDescription || null,
            vehicleRequired: resolvedVehicleRequired || null,
            vehiclePlate: resolvedVehiclePlate || null,
            messageLanguage,
            ccEmail: ccEmail || null,
            dispatcherName,
            dispatcherPhone,
            dispatchLogSummary,
            documentsSentVia: 'WhatsApp + Email',
            status: 'Assigned',
          })
          .returning();

        void Promise.all([
          saveOrBumpLocation({ name: pickupLocation, lat: tripPickupLat, lng: tripPickupLng }),
          saveOrBumpLocation({ name: deliveryLocation, lat: tripDeliveryLat, lng: tripDeliveryLng }),
        ]);

        const insertedDocs =
          preparedDocs.length > 0
            ? await db
                .insert(tripDocuments)
                .values(
                  preparedDocs.map((d) => ({
                    tripId: created.id,
                    docCategory: d.docCategory,
                    originalName: d.originalName,
                    attachmentFilename: d.attachmentFilename,
                    storedFilename: d.storedFilename,
                    mimeType: d.mimeType,
                    sizeBytes: d.sizeBytes,
                    sha256: d.sha256,
                  }))
                )
                .returning()
            : [];

        const [onTripDriver] = await db
          .update(drivers)
          .set({ status: 'On Trip' })
          .where(eq(drivers.id, driverId))
          .returning();
        let onTripFleet = null;
        if (fleetId) {
          const [fl] = await db
            .update(fleet)
            .set({ status: 'On Trip' })
            .where(eq(fleet.id, fleetId))
            .returning();
          onTripFleet = fl;
          if (fl) void syncFleetToSupabase(fl);
        }
        let dispatchedBooking = null;
        if (bookingId) {
          const [bk] = await db
            .update(bookings)
            .set({ status: 'Dispatched', updatedAt: new Date() })
            .where(eq(bookings.id, bookingId))
            .returning();
          dispatchedBooking = bk;
          if (bk) void syncBookingToSupabase(bk);
        }
        if (onTripDriver) {
          void syncRelatedEntitiesByIds({
            userId: onTripDriver.userId,
            fleetId: onTripDriver.assignedTruckId,
          }).then((rel) =>
            syncDriverToSupabase(onTripDriver, {
              userEmail: rel.userEmail,
              assignedTruckUnitCode: rel.fleetUnitCode,
            })
          );
        }
        if (created) {
          void syncTripToSupabase(created, {
            bookingRef: dispatchedBooking?.bookingRef ?? null,
            driverEmail: driver.email,
            fleetUnitCode: onTripFleet?.unitCode ?? null,
          });
        }

        const mailRes = await sendDriverAssignmentEmail({
          driverEmail: driver.email,
          driverName: driver.fullName,
          tripRef,
          pickupLocation,
          deliveryLocation,
          scheduledDate,
          ccEmail: ccEmail || undefined,
          subject: emailPreview.subject,
          text: emailPreview.text,
          html: emailPreview.html,
          attachments: preparedDocs.map((d) => ({
            filename: d.attachmentFilename,
            path: d.diskPath,
            contentType: d.mimeType,
          })),
        });

        if (bookingId) {
          await notifyBookingSubscribers({
            bookingId,
            statusKey: 'trip:Assigned',
            statusTitle: 'Truck Dispatched & Trip Assigned',
            statusDetail: `A truck and driver have been assigned for scheduled loading on ${scheduledDate}.`,
            tripRef,
            containerNumber: containerNumber || null,
            req,
          });
        }

        await logAudit({
          actorEmail: req.user!.email,
          actorRole: 'admin',
          action: 'ASSIGN_TRIP',
          entityType: 'trip',
          entityId: tripRef,
          details: dispatchLogSummary,
          ipAddress: req.ip,
        });

        res.status(201).json({
          trip: { ...created, documents: insertedDocs },
          whatsappMessage,
          whatsappUrl,
          emailPreview,
          dispatchLogEntry: dispatchLogSummary,
          emailSent: mailRes.sent,
          emailReason: mailRes.reason || null,
        });
      } catch (err: any) {
        cleanupTripFiles();
        console.error('Assign trip error:', err);
        if (err?.code === '23505') {
          return res.status(409).json({
            error: 'A dispatch trip with that Job / Order No. already exists. Use a unique Job No.',
          });
        }
        res.status(500).json({ error: 'Failed to assign trip.' });
      }
    }
  );

  app.post('/api/admin/dispatch/send-driver-email', async (req: AuthRequest, res) => {
    try {
      const template = req.body?.template === 'confirmed' ? 'confirmed' : 'assignment';
      const to = cleanSingleLineString(req.body?.to, 180).toLowerCase();
      if (!to || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)) {
        return res.status(400).json({ error: 'Please provide a valid driver email address.' });
      }
      const raw = (req.body?.booking && typeof req.body.booking === 'object'
        ? req.body.booking
        : {}) as Partial<DriverBookingEmailInput>;

      const allowedLanguages = new Set([
        'English',
        'English + Arabic',
        'English + Hindi',
        'English + Urdu',
      ]);
      const safeLang = allowedLanguages.has(String(raw.language || ''))
        ? raw.language
        : 'English';

      const payload: DriverBookingEmailInput = {
        bookingId: cleanSingleLineString(raw.bookingId, 80) || 'BOOKING',
        driverName: cleanSingleLineString(raw.driverName, 120) || 'Driver',
        driverEmail: to,
        customerName: cleanSingleLineString(raw.customerName, 120),
        customerPhone: cleanSingleLineString(raw.customerPhone, 60),
        passengers: cleanSingleLineString(raw.passengers, 40),
        luggage: cleanSingleLineString(raw.luggage, 140),
        date: cleanSingleLineString(raw.date, 60),
        pickupTime: cleanSingleLineString(raw.pickupTime, 40),
        pickupLocation: cleanSingleLineString(raw.pickupLocation, 280),
        pickupMapsUrl: cleanSingleLineString(raw.pickupMapsUrl, 600),
        dropoffLocation: cleanSingleLineString(raw.dropoffLocation, 280),
        dropoffMapsUrl: cleanSingleLineString(raw.dropoffMapsUrl, 600),
        stops: cleanSingleLineString(raw.stops, 260),
        flightInfo: cleanSingleLineString(raw.flightInfo, 140),
        vehicleType: cleanSingleLineString(raw.vehicleType, 120),
        serviceType: cleanSingleLineString(raw.serviceType, 80),
        duration: cleanSingleLineString(raw.duration, 80),
        paymentMode:
          raw.paymentMode === 'cash_on_delivery' || raw.paymentMode === 'custom'
            ? raw.paymentMode
            : 'paid_online',
        cashAmountAed: cleanSingleLineString(raw.cashAmountAed, 60),
        paymentText: cleanSingleLineString(raw.paymentText, 160),
        driverPayment: cleanSingleLineString(raw.driverPayment, 120),
        specialRequests: cleanString(raw.specialRequests, 300),
        driverNotes: cleanString(raw.driverNotes, 400),
        companyName: cleanSingleLineString(raw.companyName, 140) || 'GMG Transport LLC',
        dispatcherName: sanitizeDispatcherName(
          raw.dispatcherName,
          cleanSingleLineString(raw.companyName, 140) || 'GMG Transport LLC'
        ),
        dispatcherPhone: cleanSingleLineString(raw.dispatcherPhone, 40) || '+971 50 272 8715',
        dispatcherEmail: cleanSingleLineString(raw.dispatcherEmail, 160) || 'gmgtpt2022@gmail.com',
        language: safeLang,
      };

      const built =
        template === 'confirmed'
          ? buildBookingConfirmedFollowUpEmail(payload)
          : buildBookingAssignmentEmail(payload);

      const mailRes = await sendDriverAssignmentEmail({
        driverEmail: to,
        driverName: payload.driverName,
        tripRef: payload.bookingId,
        pickupLocation: payload.pickupLocation || 'See email details',
        deliveryLocation: payload.dropoffLocation || 'See email details',
        scheduledDate: payload.date || new Date().toISOString().slice(0, 10),
        replyTo: payload.dispatcherEmail || 'gmgtpt2022@gmail.com',
        subject: built.subject,
        text: built.text,
        html: built.html,
      });

      if (!mailRes.sent) {
        console.error(
          `[DispatchEmail] Failed to send ${template} email for booking=${payload.bookingId} to=${to}: ${mailRes.reason || 'unknown error'}`
        );
      }

      await logAudit({
        actorEmail: req.user!.email,
        actorRole: 'admin',
        action:
          template === 'confirmed'
            ? 'SEND_DRIVER_CONFIRMED_EMAIL'
            : 'SEND_DRIVER_ASSIGNMENT_EMAIL',
        entityType: 'trip',
        entityId: payload.bookingId,
        details: `Template=${template}; To=${to}; Sent=${mailRes.sent}`,
        ipAddress: req.ip,
      });

      return res.json({
        ok: true,
        sent: mailRes.sent,
        reason: mailRes.reason || null,
        subject: built.subject,
      });
    } catch (err: any) {
      console.error('Send driver email error:', err);
      return res.status(500).json({ error: 'Unable to send driver email.' });
    }
  });

  app.patch('/api/admin/trips/:id', async (req: AuthRequest, res) => {
    try {
      const id = parsePositiveId(req.params.id);
      if (!id) return res.status(400).json({ error: 'Invalid trip ID.' });
      const allowedStatuses = ['Assigned', 'Reached Pickup', 'Loaded', 'In Transit', 'Delivered'];
      const status = cleanString(req.body.status, 40);
      if (!allowedStatuses.includes(status)) {
        return res.status(400).json({ error: 'Invalid trip status.' });
      }
      const [updated] = await db
        .update(trips)
        .set({
          status,
          containerNumber: cleanString(req.body.containerNumber, 60) || null,
          updatedAt: new Date(),
          deliveredAt: status === 'Delivered' ? new Date() : undefined,
        })
        .where(eq(trips.id, id))
        .returning();
      if (!updated) return res.status(404).json({ error: 'Trip not found.' });
      void syncRelatedEntitiesByIds({
        bookingId: updated.bookingId,
        driverId: updated.driverId,
        fleetId: updated.fleetId,
      }).then((rel) =>
        syncTripToSupabase(updated, {
          bookingRef: rel.bookingRef,
          driverEmail: rel.driverEmail,
          fleetUnitCode: rel.fleetUnitCode,
        })
      );

      if (updated.bookingId) {
        if (status === 'Delivered') {
          const [completedBooking] = await db
            .update(bookings)
            .set({ status: 'Completed', updatedAt: new Date() })
            .where(eq(bookings.id, updated.bookingId))
            .returning();
          if (completedBooking) void syncBookingToSupabase(completedBooking);
        }
        await notifyBookingSubscribers({
          bookingId: updated.bookingId,
          statusKey: `trip:${status}`,
          statusTitle: `Trip ${status}`,
          statusDetail:
            status === 'Delivered'
              ? `Your cargo has been delivered at ${updated.deliveryLocation}.`
              : `Your assigned shipment has reached milestone: ${status}.`,
          tripRef: updated.tripRef,
          containerNumber: updated.containerNumber,
          req,
        });
      }

      res.json({ trip: updated });
    } catch {
      res.status(500).json({ error: 'Failed to update trip.' });
    }
  });

  // Quotations Management
  app.get('/api/admin/quotations', async (_req, res) => {
    try {
      const rows = await db.select().from(quotations).orderBy(desc(quotations.createdAt));
      res.json({
        quotations: rows.map((q) => {
          const p = q.pickupLocationName?.trim() || q.pickupLocation;
          const d = q.deliveryLocationName?.trim() || q.deliveryLocation;
          return { ...q, pickupLocation: p, pickupLocationName: p, deliveryLocation: d, deliveryLocationName: d };
        }),
      });
    } catch {
      res.status(500).json({ error: 'Failed to load quotations.' });
    }
  });

  app.post('/api/admin/quotations', async (req: AuthRequest, res) => {
    try {
      const prefix = await getSettingValue('quote_prefix', 'GMG-QT');
      const vatEnabledDefault = (await getSettingValue('vat_enabled', 'true')) === 'true';
      const vatRateDefault = Number(await getSettingValue('vat_rate_percent', '5'));

      const customerName = cleanString(req.body.customerName, 120);
      const companyName = cleanString(req.body.companyName, 160);
      const customerEmail = cleanString(req.body.customerEmail, 160).toLowerCase();
      const rawPickupLocation = cleanString(req.body.pickupLocationName || req.body.pickupLocation, 250);
      const rawDeliveryLocation = cleanString(req.body.deliveryLocationName || req.body.deliveryLocation, 250);
      const serviceDescription = cleanString(req.body.serviceDescription, 600);
      const validUntil = cleanString(req.body.validUntil, 40);

      if (
        !customerName ||
        !companyName ||
        !isValidEmail(customerEmail) ||
        !rawPickupLocation ||
        !rawDeliveryLocation ||
        !serviceDescription ||
        !validUntil
      ) {
        return res.status(400).json({ error: 'Please complete all required quotation fields.' });
      }

      const pickupCheck = validateAddressField(rawPickupLocation, 'pickup', rawDeliveryLocation);
      if (!pickupCheck.valid) {
        return res.status(400).json({ error: pickupCheck.error });
      }
      const deliveryCheck = validateAddressField(rawDeliveryLocation, 'delivery', pickupCheck.normalized);
      if (!deliveryCheck.valid) {
        return res.status(400).json({ error: deliveryCheck.error });
      }

      const pickupLocation = pickupCheck.normalized;
      const deliveryLocation = deliveryCheck.normalized;
      const qPickupLat = req.body.pickupLat !== undefined && req.body.pickupLat !== null && req.body.pickupLat !== '' && Number.isFinite(Number(req.body.pickupLat)) ? Number(req.body.pickupLat) : null;
      const qPickupLng = req.body.pickupLng !== undefined && req.body.pickupLng !== null && req.body.pickupLng !== '' && Number.isFinite(Number(req.body.pickupLng)) ? Number(req.body.pickupLng) : null;
      const qDeliveryLat = req.body.deliveryLat !== undefined && req.body.deliveryLat !== null && req.body.deliveryLat !== '' && Number.isFinite(Number(req.body.deliveryLat)) ? Number(req.body.deliveryLat) : null;
      const qDeliveryLng = req.body.deliveryLng !== undefined && req.body.deliveryLng !== null && req.body.deliveryLng !== '' && Number.isFinite(Number(req.body.deliveryLng)) ? Number(req.body.deliveryLng) : null;

      const baseChargeAed = Number(req.body.baseChargeAed ?? 0);
      const additionalChargesAed = Number(req.body.additionalChargesAed ?? 0);
      const vatApplicable =
        typeof req.body.vatApplicable === 'boolean' ? req.body.vatApplicable : vatEnabledDefault;
      const vatRatePercent = vatApplicable
        ? Number(req.body.vatRatePercent ?? vatRateDefault)
        : 0;

      if (
        !Number.isFinite(baseChargeAed) ||
        baseChargeAed < 0 ||
        !Number.isFinite(additionalChargesAed) ||
        additionalChargesAed < 0 ||
        !Number.isFinite(vatRatePercent) ||
        vatRatePercent < 0 ||
        vatRatePercent > 100
      ) {
        return res.status(400).json({ error: 'Invalid monetary or VAT rate values.' });
      }

      const subtotal = baseChargeAed + additionalChargesAed;
      const vatAmountAed = Number(((subtotal * vatRatePercent) / 100).toFixed(2));
      const totalAmountAed = Number((subtotal + vatAmountAed).toFixed(2));

      const quoteNumber = `${prefix}-${new Date().getFullYear()}-${crypto.randomInt(1000, 9999)}`;

      const [created] = await db
        .insert(quotations)
        .values({
          quoteNumber,
          bookingId: req.body.bookingId ? parsePositiveId(req.body.bookingId) : null,
          customerName,
          companyName,
          customerEmail,
          customerPhone: cleanString(req.body.customerPhone, 40) || null,
          pickupLocation,
          pickupLocationName: pickupLocation,
          pickupLat: qPickupLat,
          pickupLng: qPickupLng,
          deliveryLocation,
          deliveryLocationName: deliveryLocation,
          deliveryLat: qDeliveryLat,
          deliveryLng: qDeliveryLng,
          serviceDescription,
          baseChargeAed,
          additionalChargesAed,
          vatApplicable,
          vatRatePercent,
          vatAmountAed,
          totalAmountAed,
          validUntil,
          status: cleanString(req.body.status, 40) || 'Sent',
          notes: cleanString(req.body.notes, 1000) || null,
        })
        .returning();

      void Promise.all([
        saveOrBumpLocation({ name: pickupLocation, lat: qPickupLat, lng: qPickupLng }),
        saveOrBumpLocation({ name: deliveryLocation, lat: qDeliveryLat, lng: qDeliveryLng }),
      ]);

      if (created.bookingId) {
        const [quotedBooking] = await db
          .update(bookings)
          .set({ status: 'Quoted', updatedAt: new Date() })
          .where(eq(bookings.id, created.bookingId))
          .returning();
        if (quotedBooking) void syncBookingToSupabase(quotedBooking);
        if (created) void syncQuotationToSupabase(created, quotedBooking?.bookingRef ?? null);

        await notifyBookingSubscribers({
          bookingId: created.bookingId,
          statusKey: 'booking:Quoted',
          statusTitle: 'Quotation Issued',
          statusDetail: `Quotation ${quoteNumber} has been prepared for your transport request. Please sign in to the Customer Portal or contact dispatch to confirm.`,
          req,
        });
      } else if (created) {
        void syncQuotationToSupabase(created, null);
      }

      await logAudit({
        actorEmail: req.user!.email,
        actorRole: 'admin',
        action: 'CREATE_QUOTATION',
        entityType: 'quotation',
        entityId: quoteNumber,
        details: `AED ${totalAmountAed}`,
        ipAddress: req.ip,
      });

      res.status(201).json({ quotation: created });
    } catch {
      res.status(500).json({ error: 'Failed to create quotation.' });
    }
  });

  app.post('/api/admin/quotations/:id/convert-invoice', async (req: AuthRequest, res) => {
    try {
      const id = parsePositiveId(req.params.id);
      if (!id) return res.status(400).json({ error: 'Invalid quotation ID.' });
      const qRows = await db.select().from(quotations).where(eq(quotations.id, id)).limit(1);
      const q = qRows[0];
      if (!q) return res.status(404).json({ error: 'Quotation not found.' });

      const invPrefix = await getSettingValue('invoice_prefix', 'GMG-INV');
      const invoiceNumber = `${invPrefix}-${new Date().getFullYear()}-${crypto.randomInt(1000, 9999)}`;
      const dueDate =
        cleanString(req.body.dueDate, 40) ||
        new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10);

      const resolvedPickup = q.pickupLocationName?.trim() || q.pickupLocation;
      const resolvedDelivery = q.deliveryLocationName?.trim() || q.deliveryLocation;

      const subtotalAed = Number((q.baseChargeAed + q.additionalChargesAed).toFixed(2));
      const [inv] = await db
        .insert(invoices)
        .values({
          invoiceNumber,
          quotationId: q.id,
          bookingId: q.bookingId,
          customerName: q.customerName,
          companyName: q.companyName,
          customerEmail: q.customerEmail,
          pickupLocation: resolvedPickup,
          pickupLocationName: resolvedPickup,
          pickupLat: q.pickupLat ?? null,
          pickupLng: q.pickupLng ?? null,
          deliveryLocation: resolvedDelivery,
          deliveryLocationName: resolvedDelivery,
          deliveryLat: q.deliveryLat ?? null,
          deliveryLng: q.deliveryLng ?? null,
          serviceDescription: q.serviceDescription,
          subtotalAed,
          vatAmountAed: q.vatAmountAed,
          totalAmountAed: q.totalAmountAed,
          paidAmountAed: 0,
          dueDate,
          status: 'Unpaid',
        })
        .returning();

      const [invoicedQuote] = await db
        .update(quotations)
        .set({ status: 'Invoiced' })
        .where(eq(quotations.id, q.id))
        .returning();
      if (inv) {
        void syncRelatedEntitiesByIds({ bookingId: inv.bookingId }).then((rel) => {
          void syncInvoiceToSupabase(inv, {
            quoteNumber: q.quoteNumber,
            bookingRef: rel.bookingRef,
          });
          if (invoicedQuote) void syncQuotationToSupabase(invoicedQuote, rel.bookingRef);
        });
      }

      await logAudit({
        actorEmail: req.user!.email,
        actorRole: 'admin',
        action: 'CONVERT_QUOTE_TO_INVOICE',
        entityType: 'invoice',
        entityId: invoiceNumber,
        ipAddress: req.ip,
      });

      res.status(201).json({ invoice: inv });
    } catch {
      res.status(500).json({ error: 'Failed to generate invoice from quotation.' });
    }
  });

  // Invoices & Payment Tracking
  app.get('/api/admin/invoices', async (_req, res) => {
    try {
      const [invRows, payRows] = await Promise.all([
        db.select().from(invoices).orderBy(desc(invoices.createdAt)),
        db.select().from(payments).orderBy(desc(payments.createdAt)),
      ]);
      res.json({
        invoices: invRows.map((inv) => {
          const p = inv.pickupLocationName?.trim() || inv.pickupLocation;
          const d = inv.deliveryLocationName?.trim() || inv.deliveryLocation;
          return { ...inv, pickupLocation: p, pickupLocationName: p, deliveryLocation: d, deliveryLocationName: d };
        }),
        payments: payRows,
      });
    } catch {
      res.status(500).json({ error: 'Failed to load invoices.' });
    }
  });

  app.post('/api/admin/invoices', async (req: AuthRequest, res) => {
    try {
      const invPrefix = await getSettingValue('invoice_prefix', 'GMG-INV');
      const vatEnabled = (await getSettingValue('vat_enabled', 'true')) === 'true';
      const vatRate = Number(await getSettingValue('vat_rate_percent', '5'));

      const customerName = cleanString(req.body.customerName, 120);
      const companyName = cleanString(req.body.companyName, 160);
      const customerEmail = cleanString(req.body.customerEmail, 160).toLowerCase();
      const rawPickupLocation = cleanString(req.body.pickupLocationName || req.body.pickupLocation, 250);
      const rawDeliveryLocation = cleanString(req.body.deliveryLocationName || req.body.deliveryLocation, 250);
      const serviceDescription = cleanString(req.body.serviceDescription, 600);
      const dueDate = cleanString(req.body.dueDate, 40);

      if (
        !customerName ||
        !companyName ||
        !isValidEmail(customerEmail) ||
        !rawPickupLocation ||
        !rawDeliveryLocation ||
        !serviceDescription ||
        !dueDate
      ) {
        return res.status(400).json({ error: 'Please complete all required invoice fields.' });
      }

      const pickupCheck = validateAddressField(rawPickupLocation, 'pickup', rawDeliveryLocation);
      if (!pickupCheck.valid) {
        return res.status(400).json({ error: pickupCheck.error });
      }
      const deliveryCheck = validateAddressField(rawDeliveryLocation, 'delivery', pickupCheck.normalized);
      if (!deliveryCheck.valid) {
        return res.status(400).json({ error: deliveryCheck.error });
      }

      const pickupLocation = pickupCheck.normalized;
      const deliveryLocation = deliveryCheck.normalized;
      const invPickupLat = req.body.pickupLat !== undefined && req.body.pickupLat !== null && req.body.pickupLat !== '' && Number.isFinite(Number(req.body.pickupLat)) ? Number(req.body.pickupLat) : null;
      const invPickupLng = req.body.pickupLng !== undefined && req.body.pickupLng !== null && req.body.pickupLng !== '' && Number.isFinite(Number(req.body.pickupLng)) ? Number(req.body.pickupLng) : null;
      const invDeliveryLat = req.body.deliveryLat !== undefined && req.body.deliveryLat !== null && req.body.deliveryLat !== '' && Number.isFinite(Number(req.body.deliveryLat)) ? Number(req.body.deliveryLat) : null;
      const invDeliveryLng = req.body.deliveryLng !== undefined && req.body.deliveryLng !== null && req.body.deliveryLng !== '' && Number.isFinite(Number(req.body.deliveryLng)) ? Number(req.body.deliveryLng) : null;

      const subtotalAed = Number(req.body.subtotalAed ?? 0);
      if (!Number.isFinite(subtotalAed) || subtotalAed < 0) {
        return res.status(400).json({ error: 'Invalid invoice subtotal amount.' });
      }
      const applyVat = typeof req.body.vatApplicable === 'boolean' ? req.body.vatApplicable : vatEnabled;
      const vatAmountAed = applyVat ? Number(((subtotalAed * vatRate) / 100).toFixed(2)) : 0;
      const totalAmountAed = Number((subtotalAed + vatAmountAed).toFixed(2));
      const invoiceNumber = `${invPrefix}-${new Date().getFullYear()}-${crypto.randomInt(1000, 9999)}`;

      const [created] = await db
        .insert(invoices)
        .values({
          invoiceNumber,
          bookingId: req.body.bookingId ? parsePositiveId(req.body.bookingId) : null,
          customerName,
          companyName,
          customerEmail,
          pickupLocation,
          pickupLocationName: pickupLocation,
          pickupLat: invPickupLat,
          pickupLng: invPickupLng,
          deliveryLocation,
          deliveryLocationName: deliveryLocation,
          deliveryLat: invDeliveryLat,
          deliveryLng: invDeliveryLng,
          serviceDescription,
          subtotalAed,
          vatAmountAed,
          totalAmountAed,
          paidAmountAed: 0,
          dueDate,
          status: 'Unpaid',
        })
        .returning();

      void Promise.all([
        saveOrBumpLocation({ name: pickupLocation, lat: invPickupLat, lng: invPickupLng }),
        saveOrBumpLocation({ name: deliveryLocation, lat: invDeliveryLat, lng: invDeliveryLng }),
      ]);

      if (created) {
        void syncRelatedEntitiesByIds({ bookingId: created.bookingId }).then((rel) =>
          syncInvoiceToSupabase(created, { bookingRef: rel.bookingRef })
        );
      }

      res.status(201).json({ invoice: created });
    } catch {
      res.status(500).json({ error: 'Failed to create invoice.' });
    }
  });

  app.post('/api/admin/invoices/:id/payments', async (req: AuthRequest, res) => {
    try {
      const invoiceId = parsePositiveId(req.params.id);
      if (!invoiceId) return res.status(400).json({ error: 'Invalid invoice ID.' });
      const amountAed = Number(req.body.amountAed ?? 0);
      const paymentMethod = cleanString(req.body.paymentMethod, 60) || 'Bank Transfer';
      const referenceNo = cleanString(req.body.referenceNo, 120);
      const paymentDate =
        cleanString(req.body.paymentDate, 40) || new Date().toISOString().slice(0, 10);
      const notes = cleanString(req.body.notes, 400);

      if (!Number.isFinite(amountAed) || amountAed <= 0) {
        return res.status(400).json({ error: 'Payment amount must be greater than zero.' });
      }

      const invRows = await db.select().from(invoices).where(eq(invoices.id, invoiceId)).limit(1);
      const inv = invRows[0];
      if (!inv) return res.status(404).json({ error: 'Invoice not found.' });

      const [payment] = await db
        .insert(payments)
        .values({
          invoiceId,
          amountAed,
          paymentMethod,
          referenceNo: referenceNo || null,
          paymentDate,
          notes: notes || null,
        })
        .returning();

      const newPaid = Number((inv.paidAmountAed + amountAed).toFixed(2));
      const newStatus =
        newPaid >= inv.totalAmountAed ? 'Paid' : newPaid > 0 ? 'Partially Paid' : 'Unpaid';

      const [updatedInv] = await db
        .update(invoices)
        .set({ paidAmountAed: newPaid, status: newStatus })
        .where(eq(invoices.id, invoiceId))
        .returning();

      if (payment) void syncPaymentToSupabase(payment, inv.invoiceNumber);
      if (updatedInv) {
        void syncRelatedEntitiesByIds({
          quotationId: updatedInv.quotationId,
          bookingId: updatedInv.bookingId,
        }).then((rel) =>
          syncInvoiceToSupabase(updatedInv, {
            quoteNumber: rel.quoteNumber,
            bookingRef: rel.bookingRef,
          })
        );
      }

      await logAudit({
        actorEmail: req.user!.email,
        actorRole: 'admin',
        action: 'RECORD_PAYMENT',
        entityType: 'invoice',
        entityId: inv.invoiceNumber,
        details: `AED ${amountAed} (${paymentMethod})`,
        ipAddress: req.ip,
      });

      res.status(201).json({ payment, invoice: updatedInv });
    } catch {
      res.status(500).json({ error: 'Failed to record payment.' });
    }
  });

  // Expenses
  app.get('/api/admin/expenses', async (_req, res) => {
    try {
      const rows = await db.select().from(expenses).orderBy(desc(expenses.createdAt));
      res.json({ expenses: rows });
    } catch {
      res.status(500).json({ error: 'Failed to load expenses.' });
    }
  });

  app.post('/api/admin/expenses', async (req: AuthRequest, res) => {
    try {
      const category = cleanString(req.body.category, 80);
      const description = cleanString(req.body.description, 400);
      const amountAed = Number(req.body.amountAed ?? 0);
      const expenseDate =
        cleanString(req.body.expenseDate, 40) || new Date().toISOString().slice(0, 10);
      const fleetId = req.body.fleetId ? parsePositiveId(req.body.fleetId) : null;

      if (!category || !description || !Number.isFinite(amountAed) || amountAed <= 0) {
        return res.status(400).json({ error: 'Category, description, and positive amount required.' });
      }

      const [created] = await db
        .insert(expenses)
        .values({ category, description, amountAed, expenseDate, fleetId })
        .returning();
      if (created) {
        void syncRelatedEntitiesByIds({ fleetId: created.fleetId }).then((rel) =>
          syncExpenseToSupabase(created, rel.fleetUnitCode)
        );
      }
      res.status(201).json({ expense: created });
    } catch {
      res.status(500).json({ error: 'Failed to log expense.' });
    }
  });

  app.delete('/api/admin/expenses/:id', async (req: AuthRequest, res) => {
    try {
      if (!(await verifySensitiveActionReauth(req, res))) return;
      const id = parsePositiveId(req.params.id);
      if (!id) return res.status(400).json({ error: 'Invalid expense ID.' });
      await db.delete(expenses).where(eq(expenses.id, id));
      void deleteExpenseFromSupabase(id);
      res.json({ success: true });
    } catch {
      res.status(500).json({ error: 'Failed to delete expense.' });
    }
  });

  // Enquiries
  app.get('/api/admin/enquiries', async (_req, res) => {
    try {
      const rows = await db.select().from(enquiries).orderBy(desc(enquiries.createdAt));
      res.json({
        enquiries: rows.map((e) => {
          const p = e.pickupLocationName?.trim() || e.pickupLocation || null;
          const d = e.deliveryLocationName?.trim() || e.deliveryLocation || null;
          return { ...e, pickupLocation: p, pickupLocationName: p, deliveryLocation: d, deliveryLocationName: d };
        }),
      });
    } catch {
      res.status(500).json({ error: 'Failed to load enquiries.' });
    }
  });

  app.patch('/api/admin/enquiries/:id', async (req, res) => {
    try {
      const id = parsePositiveId(req.params.id);
      if (!id) return res.status(400).json({ error: 'Invalid enquiry ID.' });
      const allowedEnquiryStatuses = ['New', 'In Progress', 'Quoted', 'Closed'];
      const status = cleanString(req.body.status, 40);
      if (!allowedEnquiryStatuses.includes(status)) {
        return res.status(400).json({ error: 'Invalid enquiry status.' });
      }
      const [updated] = await db
        .update(enquiries)
        .set({ status })
        .where(eq(enquiries.id, id))
        .returning();
      if (updated) void syncEnquiryToSupabase(updated);
      res.json({ enquiry: updated });
    } catch {
      res.status(500).json({ error: 'Failed to update enquiry.' });
    }
  });

  // Reports & Database Backup Export (supports JSON with SHA-256 checksum & AES-256-GCM encrypted export)
  app.get('/api/admin/backup', async (req: AuthRequest, res) => {
    try {
      const format = cleanString(req.query.format, 20).toLowerCase();
      const [
        userRows,
        driverProfileRows,
        fleetRows,
        driverRows,
        bookingRows,
        tripRows,
        quoteRows,
        invoiceRows,
        paymentRows,
        expenseRows,
        enquiryRows,
        contentRows,
        settingRows,
      ] = await Promise.all([
        db
          .select({
            id: users.id,
            uid: users.uid,
            email: users.email,
            name: users.name,
            companyName: users.companyName,
            phone: users.phone,
            role: users.role,
            status: users.status,
            isActive: users.isActive,
            createdAt: users.createdAt,
          })
          .from(users),
        db.select().from(driversProfile),
        db.select().from(fleet),
        db.select().from(drivers),
        db.select().from(bookings),
        db.select().from(trips),
        db.select().from(quotations),
        db.select().from(invoices),
        db.select().from(payments),
        db.select().from(expenses),
        db.select().from(enquiries),
        db.select().from(siteContent),
        db.select().from(settings),
      ]);

      const tablesPayload = {
        users: userRows,
        driversProfile: driverProfileRows,
        fleet: fleetRows,
        drivers: driverRows,
        bookings: bookingRows,
        trips: tripRows,
        quotations: quoteRows,
        invoices: invoiceRows,
        payments: paymentRows,
        expenses: expenseRows,
        enquiries: enquiryRows,
        siteContent: contentRows,
        settings: settingRows,
      };

      const exportedAt = new Date().toISOString();
      const integritySha256 = sha256Hex(JSON.stringify(tablesPayload));
      const fullPayload = JSON.stringify(
        {
          exportedAt,
          company: 'GMG TRANSPORT LLC',
          integritySha256,
          tables: tablesPayload,
        },
        null,
        2
      );

      await logAudit({
        actorEmail: req.user!.email,
        actorRole: 'admin',
        action: format === 'encrypted' ? 'EXPORT_ENCRYPTED_BACKUP' : 'EXPORT_DATABASE_BACKUP',
        entityType: 'system',
        details: `sha256=${integritySha256.slice(0, 16)}`,
        ipAddress: req.ip,
      });

      const dateSlug = exportedAt.slice(0, 10);
      res.setHeader('Content-Type', 'application/json');
      if (format === 'encrypted') {
        const envelope = encryptBackupPayload(fullPayload);
        res.setHeader(
          'Content-Disposition',
          `attachment; filename="gmg-transport-backup-${dateSlug}.enc.json"`
        );
        return res.send(JSON.stringify(envelope, null, 2));
      }

      res.setHeader(
        'Content-Disposition',
        `attachment; filename="gmg-transport-backup-${dateSlug}.json"`
      );
      res.send(fullPayload);
    } catch {
      res.status(500).json({ error: 'Failed to generate database backup.' });
    }
  });

  // Non-destructive Backup Integrity & Decryption Verification
  app.post('/api/admin/backup/verify', async (req: AuthRequest, res) => {
    try {
      const payload = req.body;
      if (!payload || typeof payload !== 'object') {
        return res.status(400).json({ error: 'Provide a valid backup JSON payload.' });
      }

      let decoded: any = payload;
      let encrypted = false;
      if (payload.format === 'gmg-encrypted-backup-v1') {
        encrypted = true;
        const result = decryptBackupPayload(payload);
        if (!result.valid || !result.plaintext) {
          return res.status(400).json({ valid: false, error: result.error });
        }
        decoded = JSON.parse(result.plaintext);
      }

      if (!decoded?.tables || typeof decoded.tables !== 'object') {
        return res.status(400).json({ valid: false, error: 'Missing backup tables structure.' });
      }

      if (decoded.integritySha256) {
        const computed = sha256Hex(JSON.stringify(decoded.tables));
        if (computed !== decoded.integritySha256) {
          return res.status(400).json({
            valid: false,
            error: 'Backup table checksum mismatch; data may be corrupted or tampered with.',
          });
        }
      }

      const tableCounts = Object.fromEntries(
        Object.entries(decoded.tables).map(([k, v]) => [k, Array.isArray(v) ? v.length : 0])
      );

      await logAudit({
        actorEmail: req.user!.email,
        actorRole: 'admin',
        action: 'VERIFY_BACKUP_INTEGRITY',
        entityType: 'system',
        details: `encrypted=${encrypted}`,
        ipAddress: req.ip,
      });

      res.json({
        valid: true,
        encrypted,
        exportedAt: decoded.exportedAt || null,
        integritySha256: decoded.integritySha256 || null,
        tableCounts,
      });
    } catch {
      res.status(400).json({ valid: false, error: 'Unable to parse or verify backup payload.' });
    }
  });

  // Security Monitoring & File Integrity Status
  app.get('/api/admin/security-status', async (req, res) => {
    try {
      await hydrateRuntimeSessionSettings();
      const snapshot = getSecurityMonitoringSnapshot();
      const rpConfig = getWebAuthnRpConfig(req);
      const requireReauthSensitive =
        (await getSettingValue('admin_require_reauth_sensitive', 'false')).trim().toLowerCase() ===
        'true';
      res.json({
        ...snapshot,
        webauthn: {
          rpID: rpConfig.rpID,
          allowedOrigins: rpConfig.expectedOrigin,
        },
        sessionPolicy: {
          idleTimeoutMinutes: getInactivityTimeoutMinutes(),
          requireReauthSensitive,
        },
      });
    } catch {
      res.status(500).json({ error: 'Unable to compute security monitoring status.' });
    }
  });

  // SMTP Authentication Diagnostic Logs & Live Connection Probe
  app.get('/api/admin/smtp-diagnostics', async (_req, res) => {
    try {
      res.json(getSmtpDiagnosticSnapshot());
    } catch {
      res.status(500).json({ error: 'Unable to load SMTP diagnostic logs.' });
    }
  });

  app.post('/api/admin/smtp-diagnostic', async (_req, res) => {
    try {
      const probe = await verifySmtpConnection('ADMIN_LIVE_SMTP_PROBE');
      const snapshot = getSmtpDiagnosticSnapshot();
      res.json({ probe, ...snapshot });
    } catch {
      res.status(500).json({ error: 'Unable to execute SMTP diagnostic probe.' });
    }
  });

  // Inquiry Auto-Reply Automation Logs, Permanent Gmail Worker Status & SPF/DKIM/DMARC DNS Status
  app.get('/api/admin/auto-reply/status', async (_req, res) => {
    try {
      const [logs, dnsAuth, gmailAutomation] = await Promise.all([
        db
          .select()
          .from(autoRepliedInquiries)
          .orderBy(desc(autoRepliedInquiries.createdAt))
          .limit(50),
        checkEmailDomainDnsAuth(),
        getGmailAutomationStatus(),
      ]);
      const counts = logs.reduce(
        (acc, row) => {
          if (row.status === 'sent') acc.sent += 1;
          else if (row.status === 'skipped') acc.skipped += 1;
          else if (row.status === 'failed') acc.failed += 1;
          return acc;
        },
        { sent: 0, skipped: 0, failed: 0 }
      );
      res.json({
        logs,
        counts,
        smtpConfigured: isSmtpConfigured(),
        smtpIssue: getSmtpValidationIssue(),
        dnsAuth,
        gmailAutomation,
      });
    } catch {
      res.status(500).json({ error: 'Unable to load auto-reply automation status.' });
    }
  });

  // Server-generated Gmail OAuth authorization URL using GOOGLE_REDIRECT_URI / origin-matched callback
  app.get('/api/admin/gmail/oauth-url', async (req: AuthRequest, res) => {
    try {
      const requestedOrigin = cleanSingleLineString(req.query?.origin, 300);
      const requestedTab = cleanSingleLineString(req.query?.returnTab, 40) || 'reports';
      const safeTab = ['reports', 'gmail', 'settings'].includes(requestedTab)
        ? requestedTab
        : 'reports';
      const cfg = await resolveGoogleIntegrationConfig(req, requestedOrigin || undefined);

      if (!cfg.clientId || !cfg.isValid) {
        return res.status(400).json({
          errorCode: 'missing_client_id',
          error: 'VITE_GOOGLE_CLIENT_ID is missing or invalid on the server.',
        });
      }
      if (!cfg.clientSecretConfigured) {
        return res.status(400).json({
          errorCode: 'missing_client_secret',
          error:
            'Missing Google OAuth Client Secret (GOOGLE_CLIENT_SECRET or GOOGLE_OAUTH_CLIENT_SECRET). Add it in your server environment variables first.',
        });
      }

      const returnOrigin =
        (requestedOrigin && cfg.origins.includes(normalizeOriginValue(requestedOrigin) || ''))
          ? normalizeOriginValue(requestedOrigin)!
          : cfg.origins[0] || getAppBaseUrl(req);

      const state = signGoogleOAuthState({
        actorEmail: req.user?.email || getOwnerEmail(),
        redirectUri: cfg.redirectUri,
        returnOrigin,
        returnTab: safeTab,
      });

      const params = new URLSearchParams({
        client_id: cfg.clientId,
        redirect_uri: cfg.redirectUri,
        response_type: 'code',
        scope: GMAIL_AUTOREPLY_REQUIRED_SCOPES.join(' '),
        access_type: 'offline',
        prompt: 'consent select_account',
        include_granted_scopes: 'true',
        login_hint: getOwnerEmail(),
        state,
      });

      return res.json({
        url: `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`,
        redirectUri: cfg.redirectUri,
        scopes: [...GMAIL_AUTOREPLY_REQUIRED_SCOPES],
      });
    } catch (error: any) {
      return res.status(500).json({
        errorCode: 'oauth_error',
        error: error?.message || 'Unable to generate Gmail OAuth authorization URL.',
      });
    }
  });

  // One-time Gmail Connection (GIS offline authorization code OR Google session access token)
  app.post('/api/admin/gmail/connect', async (req: AuthRequest, res) => {
    try {
      const actorEmail = req.user?.email || getOwnerEmail();
      const code = cleanSingleLineString(req.body?.code, 2048);
      const flow = cleanSingleLineString(req.body?.flow, 30);
      const explicitRedirectUri = cleanSingleLineString(req.body?.redirectUri, 400);

      if (code) {
        const cfg = await resolveGoogleIntegrationConfig(req);
        const redirectUri =
          flow === 'popup'
            ? 'postmessage'
            : explicitRedirectUri || cfg.redirectUri || 'postmessage';

        const result = await connectGmailWithAuthCode({
          code,
          redirectUri,
          actorEmail,
          ipAddress: req.ip,
        });
        if (!result.ok) {
          return res.status(400).json({
            errorCode: result.errorCode || 'oauth_error',
            error: result.error || 'Unable to connect Gmail.',
          });
        }
        return res.json({
          ok: true,
          mode: 'offline_refresh_token',
          mailboxEmail: result.mailboxEmail,
          gmailAutomation: await getGmailAutomationStatus(),
        });
      }

      const accessToken =
        cleanSingleLineString(req.headers['x-gmail-access-token'], 4096) ||
        cleanSingleLineString(req.body?.accessToken, 4096);
      if (!accessToken) {
        if (!getOAuthClientSecret()) {
          return res.status(400).json({
            errorCode: 'missing_client_secret',
            error:
              'Missing Google OAuth Client Secret (GOOGLE_CLIENT_SECRET or GOOGLE_OAUTH_CLIENT_SECRET) on the server, and no authorization code or access token was provided.',
          });
        }
        return res.status(400).json({
          errorCode: 'missing_code_or_token',
          error: 'Missing Google authorization code or access token.',
        });
      }

      const sessionResult = await connectGmailWithSessionAccessToken({
        accessToken,
        actorEmail,
        ipAddress: req.ip,
      });
      if (!sessionResult.ok) {
        return res.status(400).json({
          errorCode: 'oauth_error',
          error: sessionResult.error || 'Unable to verify Gmail access.',
        });
      }
      return res.json({
        ok: true,
        mode: sessionResult.hasOfflineRefreshToken ? 'offline_refresh_token' : 'vacation_backup',
        mailboxEmail: sessionResult.mailboxEmail,
        hasOfflineRefreshToken: sessionResult.hasOfflineRefreshToken,
        gmailAutomation: await getGmailAutomationStatus(),
      });
    } catch (error: any) {
      console.error('Connect Gmail error:', error?.message || error);
      res.status(500).json({ error: 'Unable to connect Gmail automation.' });
    }
  });

  // Persistent ON/OFF Kill Switch for Permanent Gmail Auto-Reply
  app.post('/api/admin/gmail/auto-reply/toggle', async (req: AuthRequest, res) => {
    try {
      const enabled = Boolean(req.body?.enabled);
      const overrideToken = cleanSingleLineString(req.headers['x-gmail-access-token'], 4096) || null;
      const status = await setGmailAutoReplyEnabled({
        enabled,
        actorEmail: req.user?.email || getOwnerEmail(),
        overrideAccessToken: overrideToken,
        ipAddress: req.ip,
      });
      res.json({ ok: true, gmailAutomation: status });
    } catch (error: any) {
      console.error('Toggle Gmail auto-reply error:', error?.message || error);
      res.status(500).json({ error: 'Unable to update Gmail auto-reply toggle.' });
    }
  });

  // Immediate server-side Gmail inbox auto-reply sweep (uses GMAIL_REFRESH_TOKEN automatically)
  app.post('/api/admin/gmail/auto-reply/sweep', async (req: AuthRequest, res) => {
    try {
      const overrideToken = cleanSingleLineString(req.headers['x-gmail-access-token'], 4096) || undefined;
      const summary = await runServerGmailAutoReplyCycle('admin_manual_sweep', overrideToken);
      const gmailAutomation = await getGmailAutomationStatus();
      if (!summary.ran && summary.errorCode) {
        return res.status(400).json({
          ok: false,
          errorCode: summary.errorCode,
          error: summary.note || 'Unable to run Gmail inbox check.',
          needsReconnect: Boolean(summary.needsReconnect),
          summary,
          gmailAutomation,
        });
      }
      res.json({
        ok: true,
        summary,
        gmailAutomation,
      });
    } catch (error: any) {
      console.error('Manual Gmail sweep error:', error?.message || error);
      res.status(500).json({ error: 'Unable to run Gmail auto-reply sweep.' });
    }
  });

  // Website Content Management
  app.get('/api/admin/content', async (_req, res) => {
    try {
      await ensureInitialSeed();
      const rows = await db.select().from(siteContent).orderBy(siteContent.id);
      res.json({ content: rows });
    } catch {
      res.status(500).json({ error: 'Failed to load site content.' });
    }
  });

  app.put('/api/admin/content', async (req: AuthRequest, res) => {
    try {
      const items = Array.isArray(req.body.items) ? req.body.items : [];
      for (const item of items) {
        const key = cleanString(item.key, 80);
        const value = cleanString(item.value, 2000);
        if (key) {
          await db
            .update(siteContent)
            .set({ value, updatedAt: new Date() })
            .where(eq(siteContent.key, key));
        }
      }
      await logAudit({
        actorEmail: req.user!.email,
        actorRole: 'admin',
        action: 'UPDATE_SITE_CONTENT',
        entityType: 'site_content',
        ipAddress: req.ip,
      });
      const rows = await db.select().from(siteContent).orderBy(siteContent.id);
      for (const row of rows) void syncSiteContentToSupabase(row);
      res.json({ content: rows });
    } catch {
      res.status(500).json({ error: 'Failed to update site content.' });
    }
  });

  // Admin Directory: Unified Customers & Drivers with license/vehicle details, search, status filter, counts
  app.get('/api/admin/directory', async (req, res) => {
    try {
      const roleFilter = cleanString(req.query.role, 20);
      const statusFilter = cleanString(req.query.status, 20);
      const q = cleanString(req.query.q, 120).toLowerCase();

      const [allUsers, allProfiles, allDrivers, allBookings, allInvoices] = await Promise.all([
        db
          .select({
            id: users.id,
            email: users.email,
            name: users.name,
            companyName: users.companyName,
            phone: users.phone,
            role: users.role,
            status: users.status,
            otpEnabled: users.otpEnabled,
            isActive: users.isActive,
            createdAt: users.createdAt,
          })
          .from(users)
          .orderBy(desc(users.createdAt)),
        db.select().from(driversProfile),
        db.select().from(drivers),
        db.select().from(bookings),
        db.select().from(invoices),
      ]);

      const profileByUserId = new Map(allProfiles.map((p) => [p.userId, p]));
      const driverByUserId = new Map(allDrivers.map((d) => [d.userId, d]));

      const allCustomers = allUsers.filter((u) => u.role === 'customer');
      const allDriverUsers = allUsers.filter((u) => u.role === 'driver');

      const counts = {
        totalCustomers: allCustomers.length,
        totalDrivers: allDriverUsers.length,
        pendingDrivers: allDriverUsers.filter((u) => u.status === 'pending').length,
        blockedUsers: allUsers.filter((u) => u.status === 'blocked' || !u.isActive).length,
      };

      const enrichUser = (u: (typeof allUsers)[number]) => {
        const dp = profileByUserId.get(u.id);
        const drv = driverByUserId.get(u.id);
        return {
          ...u,
          licenseNumber: dp?.licenseNumber || null,
          vehicleType: dp?.vehicleType || null,
          vehicleNumber: dp?.vehicleNumber || null,
          fleetStatus: drv?.status || null,
          driverId: drv?.id || null,
          photoUrl: drv?.photoUrl || null,
          bookingCount:
            u.role === 'customer'
              ? allBookings.filter((b) => b.email.toLowerCase() === u.email.toLowerCase()).length
              : 0,
          totalBilledAed:
            u.role === 'customer'
              ? allInvoices
                  .filter((i) => i.customerEmail.toLowerCase() === u.email.toLowerCase())
                  .reduce((s, i) => s + i.totalAmountAed, 0)
              : 0,
        };
      };

      const matchesFilter = (item: ReturnType<typeof enrichUser>) => {
        if (roleFilter && item.role !== roleFilter) return false;
        if (statusFilter && statusFilter !== 'all' && item.status !== statusFilter) return false;
        if (q) {
          const hay = [
            item.name,
            item.email,
            item.phone || '',
            item.companyName || '',
            item.licenseNumber || '',
            item.vehicleNumber || '',
            item.vehicleType || '',
          ]
            .join(' ')
            .toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      };

      res.json({
        counts,
        customers: allCustomers.map(enrichUser).filter(matchesFilter),
        drivers: allDriverUsers.map(enrichUser).filter(matchesFilter),
      });
    } catch (err) {
      console.error('Directory fetch failed:', err);
      res.status(500).json({ error: 'Failed to load user directory.' });
    }
  });

  // Admin Single User Detail
  app.get('/api/admin/users/:id', async (req, res) => {
    try {
      const id = parsePositiveId(req.params.id);
      if (!id) return res.status(400).json({ error: 'Invalid user ID.' });

      const userRows = await db
        .select({
          id: users.id,
          email: users.email,
          name: users.name,
          companyName: users.companyName,
          phone: users.phone,
          role: users.role,
          status: users.status,
          otpEnabled: users.otpEnabled,
          isActive: users.isActive,
          createdAt: users.createdAt,
        })
        .from(users)
        .where(eq(users.id, id))
        .limit(1);

      const u = userRows[0];
      if (!u) return res.status(404).json({ error: 'User not found.' });

      const [profileRows, driverRows, bookingRows] = await Promise.all([
        db.select().from(driversProfile).where(eq(driversProfile.userId, id)).limit(1),
        db.select().from(drivers).where(eq(drivers.userId, id)).limit(1),
        db
          .select({ id: bookings.id })
          .from(bookings)
          .where(or(eq(bookings.customerUserId, id), eq(bookings.email, u.email))),
      ]);

      res.json({
        user: {
          ...u,
          driverProfile: profileRows[0] || null,
          driver: sanitizeDriverForResponse(driverRows[0] || null),
          bookingCount: bookingRows.length,
        },
      });
    } catch {
      res.status(500).json({ error: 'Failed to load user details.' });
    }
  });

  // Admin User Status Action: Approve / Reject / Block / Unblock
  app.patch('/api/admin/users/:id/status', async (req: AuthRequest, res) => {
    try {
      const id = parsePositiveId(req.params.id);
      if (!id) return res.status(400).json({ error: 'Invalid user ID.' });

      const action = cleanString(req.body.action, 20).toLowerCase();
      if (!['approve', 'reject', 'block', 'unblock'].includes(action)) {
        return res.status(400).json({ error: 'Action must be approve, reject, block, or unblock.' });
      }

      const target = await getUserById(id);
      if (!target) return res.status(404).json({ error: 'User not found.' });

      if ((id === req.user!.id || isOwnerUser(target)) && (action === 'reject' || action === 'block')) {
        return res.status(400).json({ error: 'You cannot block the account owner.' });
      }

      const nextStatus: 'active' | 'blocked' =
        action === 'approve' || action === 'unblock' ? 'active' : 'blocked';
      const nextActive = nextStatus === 'active';

      const [updated] = await db
        .update(users)
        .set({ status: nextStatus, isActive: nextActive })
        .where(eq(users.id, id))
        .returning({
          id: users.id,
          email: users.email,
          name: users.name,
          phone: users.phone,
          role: users.role,
          status: users.status,
          isActive: users.isActive,
        });

      const [fullUpdatedUser] = await db.select().from(users).where(eq(users.id, id)).limit(1);
      if (fullUpdatedUser) void syncUserToSupabase(fullUpdatedUser);

      if (target.role === 'driver') {
        const existingDriver = await db
          .select()
          .from(drivers)
          .where(eq(drivers.userId, id))
          .limit(1);
        if (existingDriver[0]) {
          const [updDrv] = await db
            .update(drivers)
            .set({ status: nextActive ? 'Available' : 'Blocked' })
            .where(eq(drivers.id, existingDriver[0].id))
            .returning();
          if (updDrv) {
            void syncRelatedEntitiesByIds({ fleetId: updDrv.assignedTruckId }).then((rel) =>
              syncDriverToSupabase(updDrv, {
                userEmail: target.email,
                assignedTruckUnitCode: rel.fleetUnitCode,
              })
            );
          }
        } else if (nextActive) {
          const [insDrv] = await db
            .insert(drivers)
            .values({
              userId: id,
              fullName: target.name,
              phone: target.phone || 'N/A',
              email: target.email,
              status: 'Available',
            })
            .returning();
          if (insDrv) {
            void syncDriverToSupabase(insDrv, { userEmail: target.email });
          }
        }

        await sendDriverStatusEmail({
          email: target.email,
          fullName: target.name,
          status: nextStatus,
        });
      }

      await logAudit({
        actorEmail: req.user!.email,
        actorRole: 'admin',
        action: `USER_${action.toUpperCase()}`,
        entityType: 'user',
        entityId: String(id),
        details: `${target.email} -> status=${nextStatus}`,
        ipAddress: req.ip,
      });

      res.json({ user: updated });
    } catch (error) {
      console.error('Update user status error:', error);
      res.status(500).json({ error: 'Failed to update user status.' });
    }
  });

  // Admin Delete User
  app.delete('/api/admin/users/:id', async (req: AuthRequest, res) => {
    try {
      if (!(await verifySensitiveActionReauth(req, res))) return;
      const id = parsePositiveId(req.params.id);
      if (!id) return res.status(400).json({ error: 'Invalid user ID.' });
      const target = await getUserById(id);
      if (!target) return res.status(404).json({ error: 'User not found.' });

      if (id === req.user!.id || isOwnerUser(target)) {
        return res.status(400).json({ error: 'You cannot delete the account owner.' });
      }

      await db.update(bookings).set({ customerUserId: null }).where(eq(bookings.customerUserId, id));

      const linkedDrivers = await db.select().from(drivers).where(eq(drivers.userId, id));
      for (const drv of linkedDrivers) {
        const drvTrips = await db
          .select({ id: trips.id })
          .from(trips)
          .where(eq(trips.driverId, drv.id))
          .limit(1);
        if (drvTrips.length > 0) {
          const [updDrv] = await db
            .update(drivers)
            .set({ userId: null, status: 'Deleted User' })
            .where(eq(drivers.id, drv.id))
            .returning();
          if (updDrv) {
            void syncRelatedEntitiesByIds({ fleetId: updDrv.assignedTruckId }).then((rel) =>
              syncDriverToSupabase(updDrv, {
                userEmail: null,
                assignedTruckUnitCode: rel.fleetUnitCode,
              })
            );
          }
        } else {
          await db.delete(drivers).where(eq(drivers.id, drv.id));
          void deleteDriverFromSupabase(drv.email);
        }
      }

      await db.delete(driversProfile).where(eq(driversProfile.userId, id));
      void deleteDriverProfileFromSupabase(target.email);
      await db.delete(passwordResets).where(eq(passwordResets.userId, id));
      await db.delete(users).where(eq(users.id, id));
      void deleteUserFromSupabase(target.email);

      await logAudit({
        actorEmail: req.user!.email,
        actorRole: 'admin',
        action: 'DELETE_USER',
        entityType: 'user',
        entityId: String(id),
        details: `${target.email} (${target.role})`,
        ipAddress: req.ip,
      });

      res.json({ success: true });
    } catch (error) {
      console.error('Delete user error:', error);
      res.status(500).json({ error: 'Failed to delete user.' });
    }
  });

  // User Management
  app.get('/api/admin/users', async (_req, res) => {
    try {
      const rows = await db
        .select({
          id: users.id,
          email: users.email,
          name: users.name,
          companyName: users.companyName,
          phone: users.phone,
          role: users.role,
          status: users.status,
          otpEnabled: users.otpEnabled,
          isActive: users.isActive,
          createdAt: users.createdAt,
        })
        .from(users)
        .orderBy(desc(users.createdAt));
      res.json({ users: rows });
    } catch {
      res.status(500).json({ error: 'Failed to load users.' });
    }
  });

  app.patch('/api/admin/users/:id', async (req: AuthRequest, res) => {
    try {
      const id = parsePositiveId(req.params.id);
      if (!id) return res.status(400).json({ error: 'Invalid user ID.' });
      const role = cleanString(req.body.role, 20).toLowerCase();
      const isActive = Boolean(req.body.isActive);
      const otpEnabled = Boolean(req.body.otpEnabled);
      const status = isActive ? 'active' : 'blocked';

      const target = await getUserById(id);
      if (!target) return res.status(404).json({ error: 'User not found.' });

      const targetIsPrimaryOwner = isPrimaryOwnerEmail(target.email);
      if (role === 'owner') {
        await recordSecurityEvent({
          severity: 'high',
          category: 'ADMIN_GOVERNANCE',
          action: 'ROLE_ESCALATION_ATTEMPT_BLOCKED',
          actorEmail: req.user!.email,
          actorRole: req.user!.role,
          entityType: 'user',
          entityId: String(id),
          details: `Blocked attempt to assign reserved "owner" role to ${target.email} via API`,
          ipAddress: req.ip,
        });
        return res.status(403).json({
          error:
            'Forbidden: The primary "owner" identity is reserved in server configuration. Use role "admin" to authorize additional admins.',
        });
      }

      if (!['admin', 'driver', 'customer'].includes(role)) {
        return res.status(400).json({ error: 'Invalid role.' });
      }
      if ((id === req.user!.id || targetIsPrimaryOwner) && (role !== target.role || !isActive)) {
        return res.status(400).json({ error: 'You cannot deactivate or demote yourself or the primary account owner.' });
      }
      const nextRole = targetIsPrimaryOwner ? target.role : (role as 'admin' | 'driver' | 'customer');
      const [updated] = await db
        .update(users)
        .set({ role: nextRole, isActive, status, otpEnabled })
        .where(eq(users.id, id))
        .returning({
          id: users.id,
          email: users.email,
          name: users.name,
          role: users.role,
          status: users.status,
          isActive: users.isActive,
          otpEnabled: users.otpEnabled,
        });
      const [fullEditedUser] = await db.select().from(users).where(eq(users.id, id)).limit(1);
      if (fullEditedUser) void syncUserToSupabase(fullEditedUser);

      // Keep authorized_admin_emails setting and cache synchronized when promoting/demoting an admin
      const targetEmailLower = target.email.trim().toLowerCase();
      const existingSettingRaw = await getSettingValue(
        'authorized_admin_emails',
        getAuthorizedAdminEmails().join(', ')
      );
      const nextAllowlist = new Set(parseAdminEmailList(existingSettingRaw));
      nextAllowlist.add(PRIMARY_OWNER_EMAIL);
      if (nextRole === 'admin' && isActive) {
        nextAllowlist.add(targetEmailLower);
      } else if (nextRole !== 'admin' && !targetIsPrimaryOwner) {
        nextAllowlist.delete(targetEmailLower);
      }
      const [updatedAdminSetting] = await db
        .insert(settings)
        .values({ key: 'authorized_admin_emails', value: Array.from(nextAllowlist).join(', ') })
        .onConflictDoUpdate({
          target: settings.key,
          set: { value: Array.from(nextAllowlist).join(', '), updatedAt: new Date() },
        })
        .returning();
      if (updatedAdminSetting) void syncSettingToSupabase(updatedAdminSetting);
      await syncAuthorizedAdminEmailsCache();

      await logAudit({
        actorEmail: req.user!.email,
        actorRole: 'admin',
        action: 'UPDATE_USER_ACCESS',
        entityType: 'user',
        entityId: String(id),
        details: `role=${nextRole}, active=${isActive}`,
        ipAddress: req.ip,
      });
      res.json({ user: updated });
    } catch {
      res.status(500).json({ error: 'Failed to update user.' });
    }
  });

  // Google Integration Settings Panel (Module 14) & Workspace Pin Persistence
  app.get('/api/admin/google-integration', async (req, res) => {
    try {
      const [cfg, gmailAutomation] = await Promise.all([
        resolveGoogleIntegrationConfig(req),
        getGmailAutomationStatus(),
      ]);
      res.json({
        ...cfg,
        gmailAutomation,
      });
    } catch {
      res.status(500).json({ error: 'Failed to load Google integration settings.' });
    }
  });

  app.put('/api/admin/google-integration', async (req: AuthRequest, res) => {
    try {
      if (!(await verifySensitiveActionReauth(req, res))) return;
      const rawClientId = cleanSingleLineString(req.body?.clientId, 240).replace(/^["']|["']$/g, '');
      const rawRedirectUri = cleanSingleLineString(req.body?.redirectUri, 400);

      if (rawClientId && !isValidGoogleClientIdFormat(rawClientId)) {
        return res.status(400).json({
          error:
            'Google Client ID must not contain spaces and must end with ".apps.googleusercontent.com".',
        });
      }

      if (rawRedirectUri) {
        try {
          const parsed = new URL(rawRedirectUri);
          if (!['http:', 'https:'].includes(parsed.protocol)) {
            return res.status(400).json({ error: 'Redirect URI must use https:// or http://.' });
          }
        } catch {
          return res.status(400).json({ error: 'Redirect URI must be a valid URL.' });
        }
      }

      await db
        .insert(settings)
        .values({ key: 'google_oauth_client_id', value: rawClientId })
        .onConflictDoUpdate({
          target: settings.key,
          set: { value: rawClientId, updatedAt: new Date() },
        });

      await db
        .insert(settings)
        .values({ key: 'google_redirect_uri', value: rawRedirectUri })
        .onConflictDoUpdate({
          target: settings.key,
          set: { value: rawRedirectUri, updatedAt: new Date() },
        });

      await logAudit({
        actorEmail: req.user!.email,
        actorRole: 'admin',
        action: 'UPDATE_GOOGLE_INTEGRATION',
        entityType: 'settings',
        entityId: 'google_oauth_client_id',
        details: rawClientId
          ? `Saved Google Client ID (${rawClientId.slice(0, 12)}...)`
          : 'Cleared database Google Client ID override',
        ipAddress: req.ip,
      });

      const [cfg, gmailAutomation] = await Promise.all([
        resolveGoogleIntegrationConfig(req),
        getGmailAutomationStatus(),
      ]);
      res.json({
        ok: true,
        ...cfg,
        gmailAutomation,
      });
    } catch {
      res.status(500).json({ error: 'Failed to save Google integration settings.' });
    }
  });

  app.post('/api/admin/google-integration/test', async (req: AuthRequest, res) => {
    try {
      const cfg = await resolveGoogleIntegrationConfig(req);
      const tokenFromBody = cleanSingleLineString(req.body?.accessToken, 4096);
      const tokenFromHeader = cleanSingleLineString(req.headers['x-gmail-access-token'], 4096);
      const accessToken = tokenFromHeader || tokenFromBody;

      if (!cfg.clientId || !cfg.isValid) {
        return res.json({
          ok: false,
          status: 'Not configured',
          clientIdValid: false,
          error: 'Google Client ID missing or invalid – see Settings',
          diagnostics: {
            origin: req.headers.origin || getAppBaseUrl(req),
            redirectUri: cfg.redirectUri,
            clientIdPrefix: cfg.clientId ? `${cfg.clientId.slice(0, 12)}...` : '(missing)',
            scopes: cfg.scopes,
          },
        });
      }

      if (!accessToken) {
        return res.json({
          ok: false,
          status: 'Configured (Not Signed In)',
          clientIdValid: true,
          tokenVerified: false,
          error: 'Client ID format is valid, but no active Google OAuth token is connected yet. Click "Sign in with Google" to test live API calls.',
          diagnostics: {
            origin: req.headers.origin || getAppBaseUrl(req),
            redirectUri: cfg.redirectUri,
            clientIdPrefix: `${cfg.clientId.slice(0, 12)}...`,
            scopes: cfg.scopes,
          },
        });
      }

      const [tokenInfoRes, gmailRes, driveRes] = await Promise.all([
        fetch(
          `https://oauth2.googleapis.com/tokeninfo?access_token=${encodeURIComponent(accessToken)}`
        ),
        fetch('https://gmail.googleapis.com/gmail/v1/users/me/profile', {
          headers: { Authorization: `Bearer ${accessToken}` },
        }),
        fetch('https://www.googleapis.com/drive/v3/about?fields=user', {
          headers: { Authorization: `Bearer ${accessToken}` },
        }),
      ]);

      const tokenInfo = (await tokenInfoRes.json().catch(() => ({}))) as {
        aud?: string;
        azp?: string;
        scope?: string;
        email?: string;
        error_description?: string;
      };
      const gmailData = (await gmailRes.json().catch(() => ({}))) as {
        emailAddress?: string;
        error?: { message?: string };
      };
      const driveData = (await driveRes.json().catch(() => ({}))) as {
        user?: { emailAddress?: string };
        error?: { message?: string };
      };

      const grantedScopes = String(tokenInfo.scope || '')
        .split(/\s+/)
        .filter(Boolean);
      const missingScopes = GOOGLE_WORKSPACE_SCOPES.filter((s) => !grantedScopes.includes(s));

      const tokenOk = tokenInfoRes.ok;
      const gmailOk = gmailRes.ok;
      const driveOk = driveRes.ok;
      const allOk = tokenOk && gmailOk && driveOk && missingScopes.length === 0;

      res.json({
        ok: allOk,
        status: allOk ? 'Connected' : tokenOk ? 'Partial' : 'Error',
        clientIdValid: true,
        tokenVerified: tokenOk,
        connectedEmail: gmailData.emailAddress || driveData.user?.emailAddress || tokenInfo.email || null,
        gmailOk,
        gmailError: gmailOk ? null : gmailData.error?.message || `HTTP ${gmailRes.status}`,
        driveOk,
        driveError: driveOk ? null : driveData.error?.message || `HTTP ${driveRes.status}`,
        grantedScopes,
        missingScopes,
        error: allOk
          ? null
          : !tokenOk
          ? tokenInfo.error_description || 'Google access token expired or invalid.'
          : missingScopes.length > 0
          ? `Missing required scopes: ${missingScopes.join(', ')}`
          : gmailData.error?.message || driveData.error?.message || 'Workspace API check failed.',
        diagnostics: {
          origin: req.headers.origin || getAppBaseUrl(req),
          redirectUri: cfg.redirectUri,
          clientIdPrefix: `${cfg.clientId.slice(0, 12)}...`,
          scopes: cfg.scopes,
        },
      });
    } catch (err: any) {
      res.status(500).json({
        ok: false,
        status: 'Error',
        error: err?.message || 'Failed to test Google Workspace connection.',
      });
    }
  });

  app.post('/api/admin/google-integration/disconnect', async (req: AuthRequest, res) => {
    try {
      const gmailAutomation = await disconnectGmailServerIntegration({
        actorEmail: req.user?.email || getOwnerEmail(),
        ipAddress: req.ip,
      });
      res.json({ ok: true, gmailAutomation });
    } catch {
      res.status(500).json({ error: 'Failed to disconnect Google integration.' });
    }
  });

  app.get('/api/admin/workspace/pins', async (_req, res) => {
    try {
      const [rawForms, rawDocs] = await Promise.all([
        getSettingValue('google_workspace_pinned_forms', '[]'),
        getSettingValue('google_workspace_pinned_docs', '[]'),
      ]);
      const parseArr = (raw: string) => {
        try {
          const parsed = JSON.parse(raw);
          return Array.isArray(parsed) ? parsed : [];
        } catch {
          return [];
        }
      };
      res.json({
        forms: parseArr(rawForms),
        docs: parseArr(rawDocs),
      });
    } catch {
      res.status(500).json({ error: 'Failed to load workspace pins.' });
    }
  });

  app.post('/api/admin/workspace/pins', async (req: AuthRequest, res) => {
    try {
      const kind = req.body?.kind === 'doc' ? 'doc' : 'form';
      const settingKey =
        kind === 'doc' ? 'google_workspace_pinned_docs' : 'google_workspace_pinned_forms';
      const externalId = cleanSingleLineString(
        kind === 'doc' ? req.body?.documentId : req.body?.formId,
        140
      );
      if (!externalId || !/^[a-zA-Z0-9_-]{5,128}$/.test(externalId)) {
        return res.status(400).json({ error: 'Invalid Google Workspace ID.' });
      }
      const title = cleanSingleLineString(req.body?.title, 200) || 'Untitled';
      const category = cleanSingleLineString(req.body?.category, 80) || 'General';
      const url = cleanSingleLineString(
        kind === 'doc' ? req.body?.documentUrl : req.body?.responderUri,
        500
      );
      const rawExisting = await getSettingValue(settingKey, '[]');
      let list: any[] = [];
      try {
        const parsed = JSON.parse(rawExisting);
        if (Array.isArray(parsed)) list = parsed;
      } catch {
        list = [];
      }

      const id = `db_${externalId}`;
      const record =
        kind === 'doc'
          ? {
              id,
              ownerId: req.user!.email,
              documentId: externalId,
              title,
              category,
              documentUrl:
                url || `https://docs.google.com/document/d/${encodeURIComponent(externalId)}/edit`,
              status: 'active',
            }
          : {
              id,
              ownerId: req.user!.email,
              formId: externalId,
              title,
              category,
              responderUri:
                url || `https://docs.google.com/forms/d/${encodeURIComponent(externalId)}/viewform`,
              status: 'active',
            };

      const nextList = [record, ...list.filter((item) => item?.id !== id)].slice(0, 100);
      await db
        .insert(settings)
        .values({ key: settingKey, value: JSON.stringify(nextList) })
        .onConflictDoUpdate({
          target: settings.key,
          set: { value: JSON.stringify(nextList), updatedAt: new Date() },
        });
      res.status(201).json({ pin: record, items: nextList });
    } catch {
      res.status(500).json({ error: 'Failed to save workspace pin.' });
    }
  });

  app.patch('/api/admin/workspace/pins/:kind/:id', async (req, res) => {
    try {
      const kind = req.params.kind === 'doc' ? 'doc' : 'form';
      const settingKey =
        kind === 'doc' ? 'google_workspace_pinned_docs' : 'google_workspace_pinned_forms';
      const targetId = cleanSingleLineString(req.params.id, 160);
      const status = req.body?.status === 'archived' ? 'archived' : 'active';
      const rawExisting = await getSettingValue(settingKey, '[]');
      let list: any[] = [];
      try {
        const parsed = JSON.parse(rawExisting);
        if (Array.isArray(parsed)) list = parsed;
      } catch {
        list = [];
      }
      const nextList = list.map((item) =>
        item?.id === targetId ? { ...item, status } : item
      );
      await db
        .insert(settings)
        .values({ key: settingKey, value: JSON.stringify(nextList) })
        .onConflictDoUpdate({
          target: settings.key,
          set: { value: JSON.stringify(nextList), updatedAt: new Date() },
        });
      res.json({ ok: true, items: nextList });
    } catch {
      res.status(500).json({ error: 'Failed to update workspace pin.' });
    }
  });

  app.delete('/api/admin/workspace/pins/:kind/:id', async (req, res) => {
    try {
      const kind = req.params.kind === 'doc' ? 'doc' : 'form';
      const settingKey =
        kind === 'doc' ? 'google_workspace_pinned_docs' : 'google_workspace_pinned_forms';
      const targetId = cleanSingleLineString(req.params.id, 160);
      const rawExisting = await getSettingValue(settingKey, '[]');
      let list: any[] = [];
      try {
        const parsed = JSON.parse(rawExisting);
        if (Array.isArray(parsed)) list = parsed;
      } catch {
        list = [];
      }
      const nextList = list.filter((item) => item?.id !== targetId);
      await db
        .insert(settings)
        .values({ key: settingKey, value: JSON.stringify(nextList) })
        .onConflictDoUpdate({
          target: settings.key,
          set: { value: JSON.stringify(nextList), updatedAt: new Date() },
        });
      res.json({ ok: true, items: nextList });
    } catch {
      res.status(500).json({ error: 'Failed to remove workspace pin.' });
    }
  });

  // Settings
  app.get('/api/admin/settings', async (_req, res) => {
    try {
      await ensureInitialSeed();
      const rows = (await db.select().from(settings).orderBy(settings.id)).filter(
        (r) => !INTERNAL_INTEGRATION_SETTING_KEYS.has(r.key)
      );
      res.json({
        settings: rows,
        smtpConfigured: isSmtpConfigured(),
        smtpIssue: getSmtpValidationIssue(),
      });
    } catch {
      res.status(500).json({ error: 'Failed to load settings.' });
    }
  });

  app.put('/api/admin/settings', async (req: AuthRequest, res) => {
    try {
      const items = Array.isArray(req.body.items) ? req.body.items : [];
      const sensitiveSettingKeys = new Set([
        'authorized_admin_emails',
        'admin_notification_email',
        'admin_session_idle_timeout_minutes',
        'admin_require_reauth_sensitive',
      ]);
      let touchesSensitiveSetting = false;
      for (const item of items) {
        const key = cleanSingleLineString(item?.key, 80);
        const value = cleanSingleLineString(item?.value, 500);
        if (sensitiveSettingKeys.has(key)) {
          const existingVal = await getSettingValue(key, '');
          if (existingVal.trim() !== value.trim()) {
            touchesSensitiveSetting = true;
            break;
          }
        }
      }
      if (touchesSensitiveSetting && !(await verifySensitiveActionReauth(req, res))) {
        return;
      }

      for (const item of items) {
        const key = cleanSingleLineString(item.key, 80);
        let value = cleanSingleLineString(item.value, 500);
        if (!key) continue;
        if (key === 'vat_rate_percent') {
          const vat = Number(value);
          if (!Number.isFinite(vat) || vat < 0 || vat > 100) {
            return res.status(400).json({ error: 'VAT rate must be between 0 and 100.' });
          }
        } else if (key === 'vat_enabled' && value !== 'true' && value !== 'false') {
          return res.status(400).json({ error: 'vat_enabled must be true or false.' });
        } else if (key === 'whatsapp_number') {
          const digits = value.replace(/\D/g, '');
          if (digits.length < 7 || digits.length > 20) {
            return res.status(400).json({ error: 'WhatsApp number must contain 7 to 20 digits.' });
          }
        } else if (key === 'admin_notification_email' && !isValidEmail(value)) {
          return res.status(400).json({ error: 'Admin notification email must be a valid email address.' });
        } else if (key === 'admin_session_idle_timeout_minutes') {
          const mins = Number(value);
          if (!Number.isInteger(mins) || mins < 5 || mins > 43200) {
            return res.status(400).json({
              error: 'Session idle timeout must be a whole number of minutes between 5 and 43200.',
            });
          }
          value = String(mins);
          if (
            !process.env.ADMIN_SESSION_IDLE_TIMEOUT_MINUTES &&
            !process.env.SESSION_IDLE_TIMEOUT_MINUTES
          ) {
            setConfiguredInactivityTimeoutMinutes(mins);
          }
        } else if (
          key === 'admin_require_reauth_sensitive' &&
          value !== 'true' &&
          value !== 'false'
        ) {
          return res.status(400).json({
            error: 'admin_require_reauth_sensitive must be true or false.',
          });
        } else if (key === 'authorized_admin_emails') {
          const rawTokens = value
            .split(/[\s,;]+/)
            .map((t) => t.trim().toLowerCase())
            .filter(Boolean);
          for (const candidate of rawTokens) {
            if (!isValidEmail(candidate)) {
              return res.status(400).json({
                error: `Invalid email address in authorized admin emails: "${candidate}".`,
              });
            }
          }
          const prevSettingRaw = await getSettingValue('authorized_admin_emails', '');
          const prevEmails = parseAdminEmailList(prevSettingRaw);
          const nextSet = new Set<string>([PRIMARY_OWNER_EMAIL, ...rawTokens]);
          const envProtected = new Set(getEnvAuthorizedAdminEmails());
          const removedEmails = prevEmails.filter(
            (e) => !nextSet.has(e) && !envProtected.has(e) && e !== PRIMARY_OWNER_EMAIL
          );
          if (removedEmails.length > 0) {
            await db
              .update(users)
              .set({ role: 'customer' })
              .where(and(eq(users.role, 'admin'), inArray(users.email, removedEmails)));
          }
          value = Array.from(nextSet).join(', ');
        }
        if (INTERNAL_INTEGRATION_SETTING_KEYS.has(key)) {
          continue;
        }
        await db
          .insert(settings)
          .values({ key, value })
          .onConflictDoUpdate({
            target: settings.key,
            set: { value, updatedAt: new Date() },
          });
      }
      await syncAuthorizedAdminEmailsCache();
      await logAudit({
        actorEmail: req.user!.email,
        actorRole: 'admin',
        action: 'UPDATE_SETTINGS',
        entityType: 'settings',
        ipAddress: req.ip,
      });
      const rows = (await db.select().from(settings).orderBy(settings.id)).filter(
        (r) => !INTERNAL_INTEGRATION_SETTING_KEYS.has(r.key)
      );
      for (const row of rows) void syncSettingToSupabase(row);
      res.json({
        settings: rows,
        idleTimeoutSeconds: getInactivityTimeoutSeconds(),
      });
    } catch {
      res.status(500).json({ error: 'Failed to update settings.' });
    }
  });

  // Admin: Sync all existing portal & CMS data to Supabase
  app.post('/api/admin/supabase/sync', async (req: AuthRequest, res) => {
    try {
      const result = await syncAllPortalDataToSupabase();
      await logAudit({
        actorEmail: req.user!.email,
        actorRole: 'admin',
        action: 'SUPABASE_PORTAL_SYNC',
        entityType: 'database',
        details: result.configured ? JSON.stringify(result.synced) : 'Supabase not configured',
        ipAddress: req.ip,
      });
      res.json(result);
    } catch {
      res.status(500).json({ error: 'Failed to sync portal data to Supabase.' });
    }
  });

  // Audit Logs
  app.get('/api/admin/audit-logs', async (_req, res) => {
    try {
      const rows = await db.select().from(auditLogs).orderBy(desc(auditLogs.createdAt)).limit(100);
      res.json({ logs: rows });
    } catch {
      res.status(500).json({ error: 'Failed to load audit logs.' });
    }
  });

  // Never allow unmatched /api/* routes or middleware errors to fall through to Vite/HTML
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  app.use(
    '/api',
    (
      err: any,
      _req: express.Request,
      res: express.Response,
      _next: express.NextFunction
    ) => {
      if (res.headersSent) return;
      if (err?.type === 'entity.parse.failed' || err instanceof SyntaxError) {
        return res.status(400).json({ error: 'Invalid JSON request body.' });
      }
      if (err instanceof multer.MulterError) {
        return res.status(400).json({ error: err.message || 'File upload failed.' });
      }
      const status = typeof err?.status === 'number' && err.status >= 400 ? err.status : 500;
      res.status(status).json({ error: err?.message || 'Internal server error.' });
    }
  );

  // Dynamic XML sitemap & robots.txt using active request origin / custom domain
  app.get('/sitemap.xml', (req, res) => {
    const baseUrl = getAppBaseUrl(req);
    const xml = buildSitemapXml(baseUrl, '2026-12-01');
    res.status(200);
    res.setHeader('Content-Type', 'application/xml; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=3600, stale-while-revalidate=600');
    res.send(xml);
  });

  app.get('/robots.txt', (req, res) => {
    const baseUrl = getAppBaseUrl(req);
    const robotsTxt = [
      'User-agent: *',
      'Allow: /',
      'Disallow: /admin',
      'Disallow: /driver',
      'Disallow: /dashboard',
      'Disallow: /api/',
      '',
      `Sitemap: ${baseUrl}/sitemap.xml`,
      '',
    ].join('\n');
    res.status(200);
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=3600');
    res.send(robotsTxt);
  });

  // Public Open Graph preview images (accessible without login, cross-origin safe for social scrapers)
  const ogImagesDir = path.resolve(process.cwd(), 'public/assets/og');
  app.use(
    '/assets/og',
    (_req, res, next) => {
      res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
      res.setHeader('Access-Control-Allow-Origin', '*');
      res.setHeader('Cache-Control', 'public, max-age=86400, stale-while-revalidate=3600');
      next();
    },
    express.static(ogImagesDir, {
      fallthrough: true,
      maxAge: '1d',
      etag: true,
      lastModified: true,
    })
  );

  // Vite middleware in dev or static dist in production
  const shouldServeRouteHtml = (reqPath: string): boolean => {
    if (
      reqPath.startsWith('/api') ||
      reqPath.startsWith('/assets/') ||
      reqPath.startsWith('/uploads/') ||
      reqPath.startsWith('/@') ||
      reqPath.startsWith('/src/') ||
      reqPath.startsWith('/node_modules/')
    ) {
      return false;
    }
    const lastSegment = reqPath.split('/').pop() || '';
    return !/\.[a-z0-9]{1,8}$/i.test(lastSegment);
  };

  // Server-side guard for Admin Portal SPA routes (/admin and /admin/dashboard)
  app.get(['/admin', '/admin/dashboard'], optionalAuth, async (req: AuthRequest, res, next) => {
    if (!req.user) {
      return res.redirect(302, '/admin/login');
    }
    if (!isOwnerUser(req.user)) {
      await recordSecurityEvent({
        severity: 'high',
        category: 'UNAUTHORIZED_ACCESS',
        action: 'NON_OWNER_ADMIN_PAGE_BLOCKED',
        actorEmail: req.user.email,
        actorRole: req.user.role,
        entityType: 'page',
        entityId: req.path,
        details: `Blocked direct HTTP access to ${req.path} by non-owner (${req.user.email}, role=${req.user.role})`,
        ipAddress: req.ip,
      });
      res.status(403);
      return next();
    }
    return next();
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'custom',
    });

    app.get('*', async (req, res, next) => {
      if (!shouldServeRouteHtml(req.path)) {
        return next();
      }
      try {
        const indexPath = path.resolve(process.cwd(), 'index.html');
        const rawTemplate = fs.readFileSync(indexPath, 'utf-8');
        const transformed = await vite.transformIndexHtml(req.originalUrl, rawTemplate);
        const { html } = injectRouteSeoMeta(transformed, req, res.locals.cspNonce);
        const statusCode = res.statusCode === 403 ? 403 : 200;
        res.status(statusCode);
        res.setHeader('Content-Type', 'text/html; charset=utf-8');
        res.setHeader('Cache-Control', 'no-store, max-age=0');
        res.end(html);
      } catch (err) {
        vite.ssrFixStacktrace(err as Error);
        next(err);
      }
    });

    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    const distIndexPath = path.join(distPath, 'index.html');
    const cachedDistTemplate = fs.existsSync(distIndexPath)
      ? fs.readFileSync(distIndexPath, 'utf-8')
      : '';

    app.use(express.static(distPath, { index: false }));
    app.get('*', (req, res) => {
      if (!shouldServeRouteHtml(req.path)) {
        return res.status(404).end();
      }
      const template =
        cachedDistTemplate || (fs.existsSync(distIndexPath) ? fs.readFileSync(distIndexPath, 'utf-8') : '');
      if (!template) {
        return res.status(503).send('Production build not found. Run npm run build first.');
      }
      const { html, seoMeta } = injectRouteSeoMeta(template, req, res.locals.cspNonce);
      const statusCode = res.statusCode === 403 ? 403 : 200;
      res.status(statusCode);
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      res.setHeader(
        'Cache-Control',
        seoMeta.isPublicPage && statusCode === 200
          ? 'public, max-age=300, must-revalidate'
          : 'no-store, max-age=0'
      );
      res.end(html);
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`GMG TRANSPORT LLC server running on port ${PORT}`);
    configureGmailServerAutoReplyHooks({
      onAudit: (params) =>
        logAudit({
          actorEmail: params.actorEmail,
          actorRole: params.actorRole,
          action: params.action,
          entityType: params.entityType,
          entityId: params.entityId ?? undefined,
          details: params.details ?? undefined,
          ipAddress: params.ipAddress ?? undefined,
        }),
      onEnquiryCreated: (enq) => void syncEnquiryToSupabase(enq),
    });
    void ensureInitialSeed()
      .then(async () => {
        await hydrateRuntimeSessionSettings(true);
        void syncAllPortalDataToSupabase();
        void startPermanentGmailAutoReplyService();

        // Lightweight hourly 24-hour booking reminder sweep (Asia/Dubai)
        const sentReminderRefs = new Set<string>();
        const runReminderSweep = async () => {
          try {
            const tomorrowIso = getDubaiTomorrowIso();
            const dueRows = await db
              .select()
              .from(bookings)
              .where(eq(bookings.loadingDate, tomorrowIso));
            for (const row of dueRows) {
              const st = String(row.status || '').toLowerCase();
              if (st !== 'confirmed' && st !== 'accepted' && st !== 'dispatched') continue;
              if (!row.email || sentReminderRefs.has(row.bookingRef)) continue;
              const existingAudit = await db
                .select({ id: auditLogs.id })
                .from(auditLogs)
                .where(
                  and(
                    eq(auditLogs.action, 'BOOKING_24H_REMINDER_SENT'),
                    eq(auditLogs.entityId, row.bookingRef)
                  )
                )
                .limit(1);
              if (existingAudit.length > 0) {
                sentReminderRefs.add(row.bookingRef);
                continue;
              }
              const res = await sendBookingReminderEmail({
                customerEmail: row.email,
                customerName: row.customerName,
                bookingRef: row.bookingRef,
                loadingDate: row.loadingDate,
                loadingTime: row.loadingTime,
                pickupLocation: row.pickupLocationName || row.pickupLocation,
                deliveryLocation: row.deliveryLocationName || row.deliveryLocation,
              });
              if (res.sent) {
                sentReminderRefs.add(row.bookingRef);
                await logAudit({
                  actorEmail: 'system',
                  actorRole: 'system',
                  action: 'BOOKING_24H_REMINDER_SENT',
                  entityType: 'booking',
                  entityId: row.bookingRef,
                  details: `24h reminder sent to ${row.email} for ${tomorrowIso}`,
                });
              }
            }
          } catch (err: any) {
            console.warn('[ReminderSweep] Skipped:', err?.message || err);
          }
        };
        setTimeout(() => void runReminderSweep(), 15_000);
        setInterval(() => void runReminderSweep(), 60 * 60 * 1000);
      })
      .catch((err) => {
        console.warn('Initial DB seed deferred (database not ready yet):', err?.message || err);
      });
  });
}

startServer();
