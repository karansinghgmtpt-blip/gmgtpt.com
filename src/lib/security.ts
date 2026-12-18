import crypto from 'crypto';
import { execFile } from 'child_process';
import fs from 'fs';
import path from 'path';
import { promisify } from 'util';
import bcrypt from 'bcryptjs';
import type { Request, Response, NextFunction } from 'express';

const execFileAsync = promisify(execFile);

const EPHEMERAL_SESSION_SECRET = crypto.randomBytes(32).toString('hex');

if (process.env.NODE_ENV === 'production') {
  if (!process.env.SESSION_SECRET || process.env.SESSION_SECRET.length < 16) {
    console.error(
      '[SECURITY WARNING] SESSION_SECRET is not set in production. Sessions will invalidate on restart.'
    );
  }
  if (!process.env.BACKUP_ENCRYPTION_KEY && !process.env.SESSION_SECRET) {
    console.error(
      '[SECURITY WARNING] BACKUP_ENCRYPTION_KEY is not set in production. Encrypted backups cannot be decrypted after restart.'
    );
  }
}

export function getSessionSecret(): string {
  return process.env.SESSION_SECRET || EPHEMERAL_SESSION_SECRET;
}

export function isPersistentSecretConfigured(): boolean {
  return Boolean(process.env.SESSION_SECRET && process.env.SESSION_SECRET.length >= 16);
}

const BCRYPT_ROUNDS = 12;

export function readCleanEnvSecret(name: string): string {
  const raw = (process.env[name] || '').trim();
  return raw.replace(/^(['"])(.*)\1$/, '$2').trim();
}

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, BCRYPT_ROUNDS);
}

export function needsPasswordRehash(storedHash: string | null | undefined): boolean {
  const clean = typeof storedHash === 'string' ? storedHash.trim() : '';
  if (!clean) return false;
  return !/^\$2[aby]\$\d{2}\$/.test(clean);
}

async function verifyScryptPair(password: string, salt: string, expectedHex: string): Promise<boolean> {
  if (!salt || !expectedHex || expectedHex.length % 2 !== 0 || !/^[a-f0-9]+$/i.test(expectedHex)) {
    return false;
  }
  const keyLen = expectedHex.length / 2;
  const derived = await new Promise<Buffer>((resolve, reject) => {
    crypto.scrypt(password, salt, keyLen, (err, key) => {
      if (err) reject(err);
      else resolve(key);
    });
  });
  const expectedBuf = Buffer.from(expectedHex, 'hex');
  if (derived.length !== expectedBuf.length) return false;
  return crypto.timingSafeEqual(derived, expectedBuf);
}

export async function verifyPassword(password: string, storedHash: string): Promise<boolean> {
  if (typeof password !== 'string' || !password || typeof storedHash !== 'string') {
    return false;
  }
  const cleanHash = storedHash.trim();
  if (!cleanHash) return false;

  // Standard bcrypt ($2a$, $2b$, $2y$)
  if (/^\$2[aby]\$\d{2}\$/.test(cleanHash)) {
    try {
      return await bcrypt.compare(password, cleanHash);
    } catch {
      return false;
    }
  }

  // Prefixed scrypt format (scrypt:<salt>:<hex> or scrypt$<salt>$<hex>)
  if (cleanHash.startsWith('scrypt:')) {
    const parts = cleanHash.split(':');
    if (parts.length === 3) {
      return verifyScryptPair(password, parts[1], parts[2]);
    }
    return false;
  }
  if (cleanHash.startsWith('scrypt$')) {
    const parts = cleanHash.split('$');
    if (parts.length === 3) {
      return verifyScryptPair(password, parts[1], parts[2]);
    }
    return false;
  }

  // Legacy Node crypto.scrypt (<salt>:<derivedHex>)
  const parts = cleanHash.split(':');
  if (parts.length !== 2) return false;
  return verifyScryptPair(password, parts[0], parts[1]);
}

export function constantTimeEqualStrings(a: string, b: string): boolean {
  const hashA = crypto.createHash('sha256').update(a, 'utf8').digest();
  const hashB = crypto.createHash('sha256').update(b, 'utf8').digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

export function passwordVersionTag(passwordHash: string | null | undefined): string {
  return crypto
    .createHash('sha256')
    .update(passwordHash || 'oauth-only')
    .digest('hex')
    .slice(0, 12);
}

export function hashOtp(otp: string, email: string): string {
  return crypto
    .createHmac('sha256', getSessionSecret())
    .update(`${email.toLowerCase()}:${otp}`)
    .digest('hex');
}

export interface SessionPayload {
  userId: number;
  uid: string;
  email: string;
  name: string;
  role: 'admin' | 'driver' | 'customer';
  otpVerified?: boolean;
  remember?: boolean;
  sv?: number;
  jti?: string;
  pv?: string;
  iat?: number;
  exp: number;
}

export const DEFAULT_INACTIVITY_TIMEOUT_MINUTES = 480; // 8 hours
export const PERSISTENT_SESSION_TTL_SECONDS = 30 * 24 * 60 * 60; // 30 days

function parsePositiveMinutes(raw: string | undefined): number | null {
  if (!raw) return null;
  const n = Number(raw.trim());
  if (!Number.isFinite(n) || n < 5 || n > 43200) return null;
  return Math.round(n);
}

let configuredInactivityTimeoutMinutes =
  parsePositiveMinutes(process.env.ADMIN_SESSION_IDLE_TIMEOUT_MINUTES) ??
  parsePositiveMinutes(process.env.ADMIN_SESSION_IDLE_TIMEOUT) ??
  parsePositiveMinutes(process.env.SESSION_IDLE_TIMEOUT_MINUTES) ??
  DEFAULT_INACTIVITY_TIMEOUT_MINUTES;

export function getInactivityTimeoutMinutes(): number {
  return configuredInactivityTimeoutMinutes;
}

export function getInactivityTimeoutSeconds(): number {
  return configuredInactivityTimeoutMinutes * 60;
}

export function setConfiguredInactivityTimeoutMinutes(rawMinutes: unknown): number {
  const parsed = Number(rawMinutes);
  if (Number.isFinite(parsed) && parsed >= 5 && parsed <= 43200) {
    configuredInactivityTimeoutMinutes = Math.round(parsed);
  }
  return configuredInactivityTimeoutMinutes;
}

export function formatIdleDurationLabel(seconds: number): string {
  const mins = Math.max(1, Math.round(seconds / 60));
  if (mins >= 60 && mins % 60 === 0) {
    const hrs = mins / 60;
    return `${hrs} hour${hrs === 1 ? '' : 's'}`;
  }
  return `${mins} minute${mins === 1 ? '' : 's'}`;
}

export const INACTIVITY_TIMEOUT_SECONDS = getInactivityTimeoutSeconds();

const revokedTokenIds = new Map<string, number>();
const idleExpiredTokenIds = new Map<string, number>();
const sessionLastActivity = new Map<string, { lastActiveAt: number; exp: number }>();

function pruneTokenMap<T extends number | { exp: number }>(map: Map<string, T>) {
  const nowSec = Math.floor(Date.now() / 1000);
  for (const [jti, val] of map.entries()) {
    const exp = typeof val === 'number' ? val : val.exp;
    if (exp < nowSec) map.delete(jti);
  }
  if (map.size > 5000) {
    const excess = map.size - 5000;
    const keys = map.keys();
    for (let i = 0; i < excess; i++) {
      const k = keys.next().value;
      if (k) map.delete(k);
    }
  }
}

function recordSessionActivity(jti: string, exp: number, nowSec: number) {
  pruneTokenMap(sessionLastActivity);
  sessionLastActivity.set(jti, { lastActiveAt: nowSec, exp });
}

export function defaultTtlForRole(role: SessionPayload['role'], remember = false): number {
  if (remember) return 12 * 3600; // 12h rolling access cookie paired with 30-day rotating refresh cookie
  const idlePlusBuffer = getInactivityTimeoutSeconds() + 3600;
  if (role === 'admin') return Math.max(12 * 3600, idlePlusBuffer);
  if (role === 'driver') return Math.max(12 * 3600, idlePlusBuffer);
  return Math.max(24 * 3600, idlePlusBuffer);
}

export function signSessionToken(
  payload: Omit<SessionPayload, 'exp' | 'jti' | 'iat'>,
  ttlSeconds?: number
): string {
  const ttl = ttlSeconds ?? defaultTtlForRole(payload.role, Boolean(payload.remember));
  const nowSec = Math.floor(Date.now() / 1000);
  const jti = crypto.randomBytes(12).toString('hex');
  const fullPayload: SessionPayload = {
    ...payload,
    jti,
    iat: nowSec,
    exp: nowSec + ttl,
  };
  recordSessionActivity(jti, fullPayload.exp, nowSec);
  const encoded = Buffer.from(JSON.stringify(fullPayload)).toString('base64url');
  const sig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(encoded)
    .digest('base64url');
  return `gmg.${encoded}.${sig}`;
}

export function verifySessionTokenDetailed(
  token: string,
  options?: { touchIdle?: boolean; enforceIdle?: boolean }
): { payload: SessionPayload | null; idleExpired?: boolean } {
  if (!token.startsWith('gmg.')) return { payload: null };
  const parts = token.split('.');
  if (parts.length !== 3) return { payload: null };
  const [, encoded, sig] = parts;
  if (!encoded || !sig) return { payload: null };

  const expectedSig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(encoded)
    .digest('base64url');

  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return { payload: null };
  }

  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as SessionPayload;
    const nowSec = Math.floor(Date.now() / 1000);
    if (!parsed.exp || parsed.exp < nowSec) {
      return { payload: null };
    }
    if (parsed.jti && idleExpiredTokenIds.has(parsed.jti)) {
      const exp = idleExpiredTokenIds.get(parsed.jti)!;
      if (exp < nowSec) {
        idleExpiredTokenIds.delete(parsed.jti);
        return { payload: null };
      }
      return { payload: null, idleExpired: true };
    }
    if (parsed.jti && isTokenRevoked(parsed.jti)) {
      return { payload: null };
    }
    if (parsed.jti) {
      const activity = sessionLastActivity.get(parsed.jti);
      const enforceIdle = options?.enforceIdle !== false && !parsed.remember;
      const timeoutSec = getInactivityTimeoutSeconds();
      if (enforceIdle && activity && nowSec - activity.lastActiveAt > timeoutSec) {
        pruneTokenMap(revokedTokenIds);
        pruneTokenMap(idleExpiredTokenIds);
        revokedTokenIds.set(parsed.jti, parsed.exp);
        idleExpiredTokenIds.set(parsed.jti, parsed.exp);
        sessionLastActivity.delete(parsed.jti);
        return { payload: null, idleExpired: true };
      }
      if (options?.touchIdle !== false) {
        recordSessionActivity(parsed.jti, parsed.exp, nowSec);
      }
    }
    return { payload: parsed };
  } catch {
    return { payload: null };
  }
}

export function verifySessionToken(
  token: string,
  options?: { touchIdle?: boolean; enforceIdle?: boolean }
): SessionPayload | null {
  return verifySessionTokenDetailed(token, options).payload;
}

export function revokeSessionToken(token: string | null | undefined) {
  if (!token || !token.startsWith('gmg.')) return;
  const parsed = verifySessionToken(token, { touchIdle: false, enforceIdle: false });
  if (parsed?.jti) {
    pruneTokenMap(revokedTokenIds);
    revokedTokenIds.set(parsed.jti, parsed.exp);
    sessionLastActivity.delete(parsed.jti);
  }
}

export function isTokenRevoked(jti: string): boolean {
  const exp = revokedTokenIds.get(jti);
  if (!exp) return false;
  if (exp < Math.floor(Date.now() / 1000)) {
    revokedTokenIds.delete(jti);
    return false;
  }
  return true;
}

export interface ActionChallengePayload {
  email: string;
  name?: string;
  role?: 'admin' | 'driver' | 'customer';
  purpose: 'admin-otp-resend' | 'resend-confirmation' | 'sensitive-reauth';
  userId?: number;
  sv?: number;
  exp: number;
}

export function signActionChallengeToken(
  payload: Omit<ActionChallengePayload, 'exp'>,
  ttlSeconds = 600
): string {
  const fullPayload: ActionChallengePayload = {
    ...payload,
    exp: Math.floor(Date.now() / 1000) + ttlSeconds,
  };
  const encoded = Buffer.from(JSON.stringify(fullPayload)).toString('base64url');
  const sig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(`action:${encoded}`)
    .digest('base64url');
  return `act.${encoded}.${sig}`;
}

export function verifyActionChallengeToken(
  token: string,
  expectedPurpose: ActionChallengePayload['purpose']
): ActionChallengePayload | null {
  if (!token || !token.startsWith('act.')) return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [, encoded, sig] = parts;
  if (!encoded || !sig) return null;

  const expectedSig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(`action:${encoded}`)
    .digest('base64url');

  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return null;
  }

  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as ActionChallengePayload;
    if (!parsed.exp || parsed.exp < Math.floor(Date.now() / 1000)) return null;
    if (parsed.purpose !== expectedPurpose || !parsed.email) return null;
    return parsed;
  } catch {
    return null;
  }
}

export interface GoogleOAuthStatePayload {
  nonce: string;
  actorEmail: string;
  redirectUri: string;
  returnOrigin: string;
  returnTab: string;
  exp: number;
}

export function signGoogleOAuthState(
  payload: Omit<GoogleOAuthStatePayload, 'nonce' | 'exp'>,
  ttlSeconds = 600
): string {
  const fullPayload: GoogleOAuthStatePayload = {
    ...payload,
    nonce: crypto.randomBytes(16).toString('base64url'),
    exp: Math.floor(Date.now() / 1000) + ttlSeconds,
  };
  const encoded = Buffer.from(JSON.stringify(fullPayload)).toString('base64url');
  const sig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(`gstate:${encoded}`)
    .digest('base64url');
  return `gst.${encoded}.${sig}`;
}

export function verifyGoogleOAuthState(state: string): GoogleOAuthStatePayload | null {
  if (!state || !state.startsWith('gst.')) return null;
  const parts = state.split('.');
  if (parts.length !== 3) return null;
  const [, encoded, sig] = parts;
  if (!encoded || !sig) return null;

  const expectedSig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(`gstate:${encoded}`)
    .digest('base64url');

  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return null;
  }

  try {
    const parsed = JSON.parse(
      Buffer.from(encoded, 'base64url').toString('utf8')
    ) as GoogleOAuthStatePayload;
    if (!parsed.exp || parsed.exp < Math.floor(Date.now() / 1000)) return null;
    if (!parsed.actorEmail || !parsed.redirectUri || !parsed.returnOrigin) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function generateRefreshTokenSecret(): string {
  return crypto.randomBytes(48).toString('base64url');
}

export function hashRefreshToken(rawToken: string): string {
  return crypto
    .createHmac('sha256', getSessionSecret())
    .update(`refresh:${rawToken}`)
    .digest('hex');
}

/* ---------------- BOUNDED RATE LIMITING & ACCOUNT LOCKOUT ---------------- */

interface RateBucket {
  count: number;
  resetAt: number;
}

interface LockoutEntry {
  failures: number;
  windowResetAt: number;
  lockedUntil: number;
}

const MAX_BUCKETS = 5000;
const loginAttempts = new Map<string, RateBucket>();
const ipLoginAttempts = new Map<string, RateBucket>();
const accountLockouts = new Map<string, LockoutEntry>();
const trackAttempts = new Map<string, RateBucket>();
const apiFloodBuckets = new Map<string, RateBucket>();
const publicWriteBuckets = new Map<string, RateBucket>();
const resendCooldowns = new Map<string, number>();

export function checkResendCooldown(key: string, cooldownSeconds = 60): {
  allowed: boolean;
  retryAfterSec: number;
} {
  const now = Date.now();
  const nextAllowedAt = resendCooldowns.get(key) || 0;
  if (nextAllowedAt > now) {
    return {
      allowed: false,
      retryAfterSec: Math.max(1, Math.ceil((nextAllowedAt - now) / 1000)),
    };
  }
  return { allowed: true, retryAfterSec: 0 };
}

export function markResendCooldown(key: string, cooldownSeconds = 60) {
  const now = Date.now();
  if (resendCooldowns.size >= MAX_BUCKETS) {
    for (const [k, exp] of resendCooldowns.entries()) {
      if (exp <= now) resendCooldowns.delete(k);
    }
    if (resendCooldowns.size >= MAX_BUCKETS) {
      const oldest = resendCooldowns.keys().next().value;
      if (oldest) resendCooldowns.delete(oldest);
    }
  }
  resendCooldowns.set(key, now + cooldownSeconds * 1000);
}

function pruneRateMap<T extends { resetAt?: number; windowResetAt?: number; lockedUntil?: number }>(
  map: Map<string, T>
) {
  if (map.size < MAX_BUCKETS) return;
  const now = Date.now();
  for (const [k, v] of map.entries()) {
    const expiry = Math.max(v.resetAt ?? 0, v.windowResetAt ?? 0, v.lockedUntil ?? 0);
    if (expiry <= now) map.delete(k);
  }
  if (map.size >= MAX_BUCKETS) {
    const excess = map.size - Math.floor(MAX_BUCKETS * 0.8);
    const iter = map.keys();
    for (let i = 0; i < excess; i++) {
      const k = iter.next().value;
      if (k) map.delete(k);
    }
  }
}

function checkBucket(
  map: Map<string, RateBucket>,
  key: string,
  maxCount: number,
  windowMs: number
): { allowed: boolean; retryAfterSec: number } {
  const now = Date.now();
  const existing = map.get(key);
  if (existing && existing.resetAt > now) {
    if (existing.count >= maxCount) {
      return { allowed: false, retryAfterSec: Math.max(1, Math.ceil((existing.resetAt - now) / 1000)) };
    }
    existing.count += 1;
    return { allowed: true, retryAfterSec: 0 };
  }
  pruneRateMap(map);
  map.set(key, { count: 1, resetAt: now + windowMs });
  return { allowed: true, retryAfterSec: 0 };
}

export function loginRateLimiter(req: Request, res: Response, next: NextFunction) {
  const ip = req.ip || req.socket.remoteAddress || 'unknown';
  const email = typeof req.body?.email === 'string' ? req.body.email.toLowerCase().trim() : '';
  const challengeHint =
    !email && typeof req.body?.token === 'string'
      ? `tok:${req.body.token.slice(0, 12)}`
      : !email && typeof req.body?.otpChallengeToken === 'string'
      ? `chal:${req.body.otpChallengeToken.slice(0, 16)}`
      : '';
  const pairIdentifier = email || challengeHint || req.path;

  // Per-IP global auth cap (prevents credential-stuffing across many emails)
  const ipCheck = checkBucket(ipLoginAttempts, ip, 25, 15 * 60 * 1000);
  if (!ipCheck.allowed) {
    res.setHeader('Retry-After', String(ipCheck.retryAfterSec));
    return res.status(429).json({
      error: `Too many authentication attempts from this network. Please try again in ${Math.ceil(
        ipCheck.retryAfterSec / 60
      )} minute(s).`,
    });
  }

  // Per-IP+identifier cap
  const pairCheck = checkBucket(loginAttempts, `${ip}:${pairIdentifier}`, 10, 15 * 60 * 1000);
  if (!pairCheck.allowed) {
    res.setHeader('Retry-After', String(pairCheck.retryAfterSec));
    return res.status(429).json({
      error: `Too many authentication attempts. Please try again in ${Math.ceil(
        pairCheck.retryAfterSec / 60
      )} minute(s).`,
    });
  }

  next();
}

export function resetLoginRateLimit(req: Request, emailOverride?: string) {
  const ip = req.ip || req.socket.remoteAddress || 'unknown';
  const email = (
    emailOverride ??
    (typeof req.body?.email === 'string' ? req.body.email.toLowerCase().trim() : '')
  )
    .toLowerCase()
    .trim();
  loginAttempts.delete(`${ip}:${email}`);
  if (email) accountLockouts.delete(email);
}

export function checkAccountLockout(email: string): { locked: boolean; retryAfterSec: number } {
  const clean = email.toLowerCase().trim();
  if (!clean) return { locked: false, retryAfterSec: 0 };
  const entry = accountLockouts.get(clean);
  if (!entry) return { locked: false, retryAfterSec: 0 };
  const now = Date.now();
  if (entry.lockedUntil > now) {
    return {
      locked: true,
      retryAfterSec: Math.max(1, Math.ceil((entry.lockedUntil - now) / 1000)),
    };
  }
  if (entry.windowResetAt <= now) {
    accountLockouts.delete(clean);
  }
  return { locked: false, retryAfterSec: 0 };
}

export function recordFailedLoginAttempt(email: string): {
  justLocked: boolean;
  failures: number;
  lockDurationMin: number;
} {
  const clean = email.toLowerCase().trim();
  if (!clean) return { justLocked: false, failures: 0, lockDurationMin: 0 };

  const now = Date.now();
  const windowMs = 15 * 60 * 1000;
  const lockDurationMs = 15 * 60 * 1000;
  const maxFailuresBeforeLock = 5;

  pruneRateMap(accountLockouts);
  const existing = accountLockouts.get(clean);

  if (!existing || existing.windowResetAt <= now) {
    accountLockouts.set(clean, {
      failures: 1,
      windowResetAt: now + windowMs,
      lockedUntil: 0,
    });
    return { justLocked: false, failures: 1, lockDurationMin: 15 };
  }

  existing.failures += 1;
  if (existing.failures >= maxFailuresBeforeLock && existing.lockedUntil <= now) {
    existing.lockedUntil = now + lockDurationMs;
    return { justLocked: true, failures: existing.failures, lockDurationMin: 15 };
  }

  return { justLocked: false, failures: existing.failures, lockDurationMin: 15 };
}

export function getActiveLockedAccountCount(): number {
  const now = Date.now();
  let count = 0;
  for (const entry of accountLockouts.values()) {
    if (entry.lockedUntil > now) count += 1;
  }
  return count;
}

export function trackRateLimiter(req: Request, res: Response, next: NextFunction) {
  const ip = req.ip || req.socket.remoteAddress || 'unknown';
  const check = checkBucket(trackAttempts, ip, 30, 5 * 60 * 1000);
  if (!check.allowed) {
    res.setHeader('Retry-After', String(check.retryAfterSec));
    return res.status(429).json({
      error: 'Too many tracking lookups. Please wait a few minutes and try again.',
    });
  }
  next();
}

export function apiRateLimiter(req: Request, res: Response, next: NextFunction) {
  if (req.path === '/health') return next();
  const ip = req.ip || req.socket.remoteAddress || 'unknown';
  const check = checkBucket(apiFloodBuckets, ip, 180, 60 * 1000);
  if (!check.allowed) {
    res.setHeader('Retry-After', String(check.retryAfterSec));
    return res.status(429).json({
      error: 'Rate limit exceeded. Please slow down and try again shortly.',
    });
  }
  next();
}

export function publicWriteRateLimiter(req: Request, res: Response, next: NextFunction) {
  const ip = req.ip || req.socket.remoteAddress || 'unknown';
  const check = checkBucket(publicWriteBuckets, `${ip}:${req.path}`, 20, 5 * 60 * 1000);
  if (!check.allowed) {
    res.setHeader('Retry-After', String(check.retryAfterSec));
    return res.status(429).json({
      error: 'Too many submissions. Please wait a few minutes before submitting again.',
    });
  }
  next();
}

/* ---------------- PATH CONFINEMENT & FILE UPLOAD MALWARE SCANNING ---------------- */

export function resolveSafeUploadPath(baseDir: string, filename: string): string | null {
  if (!filename || filename.includes('\0') || filename.includes('/') || filename.includes('\\')) {
    return null;
  }
  const safeBase = path.resolve(baseDir);
  const cleanName = path.basename(filename);
  if (cleanName !== filename || cleanName === '.' || cleanName === '..') {
    return null;
  }
  const resolved = path.resolve(safeBase, cleanName);
  if (!resolved.startsWith(safeBase + path.sep)) {
    return null;
  }
  return resolved;
}

export interface FileInspectionResult {
  safe: boolean;
  detectedMime?: string;
  detectedExt?: string;
  reason?: string;
}

const SUSPICIOUS_SCRIPT_PATTERNS = [
  /<script[\s>]/i,
  /<\?php/i,
  /<svg[\s>]/i,
  /<!doctype\s+html/i,
  /<html[\s>]/i,
  /<iframe[\s>]/i,
  /<object[\s>]/i,
  /javascript\s*:/i,
  /\bon(load|error|click|mouseover)\s*=/i,
];

const SUSPICIOUS_PDF_PATTERNS = [
  /\/JavaScript\b/i,
  /\/JS\b/i,
  /\/Launch\b/i,
  /\/OpenAction\b/i,
  /\/RichMedia\b/i,
];

const EICAR_TEST_SIGNATURE =
  'X5O!P%@AP[4\\PZX54(P^)7CC)7}$EICAR-STANDARD-ANTIVIRUS-TEST-FILE!$H+H*';

const BLOCKED_DOCX_ENTRY_PATTERNS = [
  /vbaProject\.bin/i,
  /vbaData\.xml/i,
  /\.(exe|dll|bat|cmd|ps1|vbs|vbe|js|jse|wsf|wsh|scr|jar|msi|sh|php|html?|svg|activeX)$/i,
];

function inspectDocxZipBuffer(buf: Buffer): { valid: boolean; reason?: string } {
  if (buf.length < 22) {
    return { valid: false, reason: 'Invalid DOCX archive structure.' };
  }
  const minOffset = Math.max(0, buf.length - 65557);
  let eocdOffset = -1;
  for (let i = buf.length - 22; i >= minOffset; i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) {
      eocdOffset = i;
      break;
    }
  }
  if (eocdOffset === -1) {
    return { valid: false, reason: 'DOCX file is missing ZIP central directory footer.' };
  }

  const totalEntries = buf.readUInt16LE(eocdOffset + 10);
  const cdSize = buf.readUInt32LE(eocdOffset + 12);
  const cdOffset = buf.readUInt32LE(eocdOffset + 16);

  if (totalEntries === 0 || totalEntries > 5000 || cdOffset + cdSize > eocdOffset) {
    return { valid: false, reason: 'DOCX file structure failed archive bounds verification.' };
  }

  let offset = cdOffset;
  let hasContentTypes = false;
  let hasWordDocument = false;
  let totalUncompressedBytes = 0;

  for (let idx = 0; idx < totalEntries; idx++) {
    if (offset + 46 > eocdOffset || buf.readUInt32LE(offset) !== 0x02014b50) {
      return { valid: false, reason: 'DOCX central directory header is malformed.' };
    }
    const uncompressedSize = buf.readUInt32LE(offset + 24);
    const nameLen = buf.readUInt16LE(offset + 28);
    const extraLen = buf.readUInt16LE(offset + 30);
    const commentLen = buf.readUInt16LE(offset + 32);
    const headerEnd = offset + 46 + nameLen + extraLen + commentLen;
    if (headerEnd > eocdOffset) {
      return { valid: false, reason: 'DOCX archive entry exceeds directory boundary.' };
    }

    totalUncompressedBytes += uncompressedSize;
    if (totalUncompressedBytes > 100 * 1024 * 1024) {
      return { valid: false, reason: 'DOCX uncompressed content exceeds safety threshold.' };
    }

    const entryName = buf.subarray(offset + 46, offset + 46 + nameLen).toString('utf8');
    if (
      !entryName ||
      entryName.includes('\0') ||
      entryName.startsWith('/') ||
      entryName.startsWith('\\') ||
      entryName.includes('..') ||
      /^[a-zA-Z]:/.test(entryName)
    ) {
      return { valid: false, reason: 'DOCX archive contains unsafe entry path.' };
    }

    for (const rx of BLOCKED_DOCX_ENTRY_PATTERNS) {
      if (rx.test(entryName)) {
        return { valid: false, reason: 'DOCX archive contains blocked macro or executable content.' };
      }
    }

    if (entryName === '[Content_Types].xml') hasContentTypes = true;
    if (entryName === 'word/document.xml') hasWordDocument = true;

    offset = headerEnd;
  }

  if (!hasContentTypes || !hasWordDocument) {
    return {
      valid: false,
      reason: 'File signature does not match a valid Microsoft Word (.docx) document.',
    };
  }

  return { valid: true };
}

export function inspectUploadedBuffer(
  buf: Buffer,
  originalFilename: string,
  allowPdf: boolean,
  options?: { allowDocx?: boolean }
): FileInspectionResult {
  if (!buf || buf.length === 0) {
    return { safe: false, reason: 'Empty file uploaded.' };
  }

  // Block EICAR standard antivirus test payload and malware markers immediately
  const headText = buf.subarray(0, Math.min(buf.length, 4096)).toString('latin1');
  if (headText.includes(EICAR_TEST_SIGNATURE)) {
    return { safe: false, reason: 'Malware test signature (EICAR) detected and blocked.' };
  }

  const ext = path.extname(originalFilename || '').toLowerCase();
  const isZipMagic =
    buf.length >= 4 &&
    buf[0] === 0x50 &&
    buf[1] === 0x4b &&
    buf[2] === 0x03 &&
    buf[3] === 0x04;

  // Block known executable & archive binary headers immediately (PE/MZ, ELF, Mach-O, Shebang, ZIP/JAR/DOCM)
  if (
    (buf[0] === 0x4d && buf[1] === 0x5a) || // MZ (EXE/DLL)
    (buf[0] === 0x7f && buf[1] === 0x45 && buf[2] === 0x4c && buf[3] === 0x46) || // ELF
    (buf[0] === 0x23 && buf[1] === 0x21) || // #! script
    (isZipMagic && !(options?.allowDocx && ext === '.docx'))
  ) {
    return { safe: false, reason: 'Executable or archive payload rejected by malware scanner.' };
  }

  if (options?.allowDocx && ext === '.docx') {
    if (!isZipMagic) {
      return {
        safe: false,
        reason: 'File signature does not match a valid DOCX document.',
      };
    }
    const docxCheck = inspectDocxZipBuffer(buf);
    if (!docxCheck.valid) {
      return { safe: false, reason: docxCheck.reason || 'Invalid or unsafe DOCX document.' };
    }
    return {
      safe: true,
      detectedMime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      detectedExt: '.docx',
    };
  }

  let detectedMime: string | null = null;
  let validExts: string[] = [];

  if (allowPdf && buf.subarray(0, 5).toString('ascii') === '%PDF-') {
    detectedMime = 'application/pdf';
    validExts = ['.pdf'];
  } else if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    detectedMime = 'image/jpeg';
    validExts = ['.jpg', '.jpeg'];
  } else if (
    buf.length >= 8 &&
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  ) {
    detectedMime = 'image/png';
    validExts = ['.png'];
  } else if (
    buf.length >= 12 &&
    buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buf.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    detectedMime = 'image/webp';
    validExts = ['.webp'];
  }

  if (!detectedMime) {
    return {
      safe: false,
      reason: allowPdf
        ? options?.allowDocx
          ? 'File signature does not match a valid PDF, JPG, PNG, or DOCX file.'
          : 'File signature does not match a valid PDF, JPG, PNG, or WEBP file.'
        : 'File signature does not match a valid JPG, PNG, or WEBP image.',
    };
  }

  if (ext && !validExts.includes(ext)) {
    return {
      safe: false,
      reason: `File extension (${ext}) does not match detected file signature (${detectedMime}).`,
    };
  }

  // Inspect full uploaded buffer (up to 10MB Multer limit) for embedded HTML/PHP/script polyglots or risky PDF actions
  const inspectSlice = buf.subarray(0, Math.min(buf.length, 10 * 1024 * 1024)).toString('latin1');
  for (const rx of SUSPICIOUS_SCRIPT_PATTERNS) {
    if (rx.test(inspectSlice)) {
      return {
        safe: false,
        reason: 'Embedded active script or HTML content detected inside uploaded file.',
      };
    }
  }

  if (detectedMime === 'application/pdf') {
    for (const rx of SUSPICIOUS_PDF_PATTERNS) {
      if (rx.test(inspectSlice)) {
        return {
          safe: false,
          reason: 'PDF contains active script or auto-launch actions and was blocked for safety.',
        };
      }
    }
  }

  return {
    safe: true,
    detectedMime,
    detectedExt: validExts[0],
  };
}

export function inspectUploadedFileOnDisk(
  filePath: string,
  originalFilename: string,
  allowPdf: boolean,
  options?: { allowDocx?: boolean }
): FileInspectionResult {
  try {
    const buf = fs.readFileSync(filePath);
    return inspectUploadedBuffer(buf, originalFilename, allowPdf, options);
  } catch {
    return { safe: false, reason: 'Unable to read uploaded file for security verification.' };
  }
}

export function isClamAvEnabled(): boolean {
  return process.env.ENABLE_CLAMAV === 'true';
}

export async function scanFileWithClamAv(filePath: string): Promise<{
  clean: boolean;
  scanned: boolean;
  reason?: string;
}> {
  if (!isClamAvEnabled()) {
    return { clean: true, scanned: false };
  }
  try {
    await execFileAsync('clamdscan', ['--no-summary', '--fdpass', filePath], {
      timeout: 15000,
    });
    return { clean: true, scanned: true };
  } catch (err: any) {
    // Exit code 1 means virus signature detected; other errors indicate scanner failure
    if (err && typeof err.code === 'number' && err.code === 1) {
      return {
        clean: false,
        scanned: true,
        reason: 'Malware signature detected by ClamAV antivirus scanner.',
      };
    }
    return {
      clean: false,
      scanned: true,
      reason: 'Antivirus scanner check could not verify this file safely.',
    };
  }
}

/* ---------------- INPUT VALIDATION & SANITIZATION ---------------- */

export function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

export function cleanString(val: unknown, maxLen = 500): string {
  if (typeof val !== 'string') return '';
  return val.replace(/\0/g, '').trim().slice(0, maxLen);
}

export function cleanSingleLineString(val: unknown, maxLen = 500): string {
  if (typeof val !== 'string') return '';
  return val.replace(/[\0\r\n]+/g, ' ').trim().slice(0, maxLen);
}

export function isSafeImageOrAssetUrl(url: string): boolean {
  const trimmed = url.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function isStrongPassword(password: string): boolean {
  if (typeof password !== 'string' || password.length < 8 || password.length > 128) {
    return false;
  }
  return /[A-Z]/.test(password) && /[a-z]/.test(password) && /\d/.test(password);
}

export function hashResetToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

export function sha256Hex(input: string | Buffer): string {
  return crypto.createHash('sha256').update(input).digest('hex');
}

/* ---------------- ENCRYPTED BACKUP HELPERS (AES-256-GCM) ---------------- */

function getBackupEncryptionKey(): Buffer {
  const raw =
    process.env.BACKUP_ENCRYPTION_KEY ||
    process.env.SESSION_SECRET ||
    EPHEMERAL_SESSION_SECRET;
  return crypto.createHash('sha256').update(`gmg-backup:${raw}`).digest();
}

export interface EncryptedBackupEnvelope {
  format: 'gmg-encrypted-backup-v1';
  algorithm: 'aes-256-gcm';
  createdAt: string;
  integritySha256: string;
  ivBase64: string;
  authTagBase64: string;
  ciphertextBase64: string;
}

export function encryptBackupPayload(plaintextJson: string): EncryptedBackupEnvelope {
  const key = getBackupEncryptionKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(plaintextJson, 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return {
    format: 'gmg-encrypted-backup-v1',
    algorithm: 'aes-256-gcm',
    createdAt: new Date().toISOString(),
    integritySha256: sha256Hex(plaintextJson),
    ivBase64: iv.toString('base64'),
    authTagBase64: authTag.toString('base64'),
    ciphertextBase64: encrypted.toString('base64'),
  };
}

export function decryptBackupPayload(envelope: EncryptedBackupEnvelope): {
  valid: boolean;
  plaintext?: string;
  error?: string;
} {
  try {
    if (
      envelope?.format !== 'gmg-encrypted-backup-v1' ||
      envelope?.algorithm !== 'aes-256-gcm'
    ) {
      return { valid: false, error: 'Unsupported encrypted backup format.' };
    }
    const key = getBackupEncryptionKey();
    const iv = Buffer.from(envelope.ivBase64, 'base64');
    const authTag = Buffer.from(envelope.authTagBase64, 'base64');
    if (iv.length !== 12 || authTag.length !== 16) {
      return { valid: false, error: 'Invalid AES-256-GCM IV or authentication tag length.' };
    }
    const ciphertext = Buffer.from(envelope.ciphertextBase64, 'base64');
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv, { authTagLength: 16 });
    decipher.setAuthTag(authTag);
    const decrypted = Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString('utf8');
    if (sha256Hex(decrypted) !== envelope.integritySha256) {
      return { valid: false, error: 'Backup SHA-256 integrity checksum mismatch.' };
    }
    return { valid: true, plaintext: decrypted };
  } catch {
    return { valid: false, error: 'Backup decryption or authentication tag verification failed.' };
  }
}

/* ---------------- COOKIE & CSRF HELPERS ---------------- */

export const SESSION_COOKIE_NAME = 'gmg_session';
export const REFRESH_COOKIE_NAME = 'gmg_refresh';

export function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!cookieHeader) return out;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key) {
      try {
        out[key] = decodeURIComponent(val);
      } catch {
        out[key] = val;
      }
    }
  }
  return out;
}

function resolveCookieFlags(res: Response): string {
  const req = res.req;
  const forwardedProto = String(req?.headers?.['x-forwarded-proto'] || '')
    .split(',')[0]
    .trim()
    .toLowerCase();
  const isHttps =
    Boolean(req?.secure) ||
    forwardedProto === 'https' ||
    process.env.NODE_ENV === 'production';
  return isHttps ? 'HttpOnly; Secure; SameSite=None; Partitioned' : 'HttpOnly; SameSite=Lax';
}

function appendSetCookie(res: Response, cookieLine: string) {
  const existing = res.getHeader('Set-Cookie');
  if (!existing) {
    res.setHeader('Set-Cookie', cookieLine);
    return;
  }
  const list = Array.isArray(existing) ? existing.map(String) : [String(existing)];
  const cookieKey = cookieLine.split('=')[0];
  const filtered = list.filter((entry) => !entry.startsWith(`${cookieKey}=`));
  res.setHeader('Set-Cookie', [...filtered, cookieLine]);
}

export function setSessionCookie(res: Response, token: string, ttlSeconds = 86400) {
  appendSetCookie(
    res,
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}; Path=/; Max-Age=${ttlSeconds}; ${resolveCookieFlags(res)}`
  );
}

export function clearSessionCookie(res: Response) {
  appendSetCookie(
    res,
    `${SESSION_COOKIE_NAME}=; Path=/; Max-Age=0; ${resolveCookieFlags(res)}`
  );
}

export function setRefreshCookie(
  res: Response,
  rawToken: string,
  ttlSeconds = PERSISTENT_SESSION_TTL_SECONDS
) {
  appendSetCookie(
    res,
    `${REFRESH_COOKIE_NAME}=${encodeURIComponent(rawToken)}; Path=/; Max-Age=${ttlSeconds}; ${resolveCookieFlags(res)}`
  );
}

export function clearRefreshCookie(res: Response) {
  appendSetCookie(
    res,
    `${REFRESH_COOKIE_NAME}=; Path=/; Max-Age=0; ${resolveCookieFlags(res)}`
  );
}

export function verifyCsrfForCookieAuth(req: Request): boolean {
  if (!['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method.toUpperCase())) {
    return true;
  }
  if (req.headers['x-requested-with'] === 'XMLHttpRequest') {
    return true;
  }
  const origin = req.headers.origin;
  const host = (req.headers['x-forwarded-host'] || req.headers.host || '') as string;
  if (origin && host) {
    try {
      const originHost = new URL(origin).host;
      return originHost === host.split(',')[0].trim();
    } catch {
      return false;
    }
  }
  return false;
}

/* ---------------- FIELD-LEVEL SECRET ENCRYPTION (TOTP / SENSITIVE TOKENS) ---------------- */

function getFieldEncryptionKey(): Buffer {
  const raw =
    process.env.BACKUP_ENCRYPTION_KEY ||
    process.env.SESSION_SECRET ||
    EPHEMERAL_SESSION_SECRET;
  return crypto.createHash('sha256').update(`gmg-field:${raw}`).digest();
}

export function encryptSecretValue(plaintext: string): string {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', getFieldEncryptionKey(), iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return `v1:${iv.toString('base64url')}:${authTag.toString('base64url')}:${encrypted.toString('base64url')}`;
}

export function decryptSecretValue(stored: string | null | undefined): string | null {
  if (!stored || !stored.startsWith('v1:')) return null;
  const parts = stored.split(':');
  if (parts.length !== 4) return null;
  try {
    const iv = Buffer.from(parts[1], 'base64url');
    const authTag = Buffer.from(parts[2], 'base64url');
    if (iv.length !== 12 || authTag.length !== 16) return null;
    const ciphertext = Buffer.from(parts[3], 'base64url');
    const decipher = crypto.createDecipheriv('aes-256-gcm', getFieldEncryptionKey(), iv, {
      authTagLength: 16,
    });
    decipher.setAuthTag(authTag);
    return Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString('utf8');
  } catch {
    return null;
  }
}

/* ---------------- BOT PROTECTION (CLOUDFLARE TURNSTILE) ---------------- */

export function readCleanTurnstileEnv(name: string): string {
  return readCleanEnvSecret(name);
}

export function getTurnstileSiteKeyEnv(): string {
  return readCleanTurnstileEnv('VITE_TURNSTILE_SITE_KEY') || readCleanTurnstileEnv('TURNSTILE_SITE_KEY');
}

export function isTurnstileConfigured(): boolean {
  if (readCleanTurnstileEnv('TURNSTILE_ENABLED').toLowerCase() === 'false') {
    return false;
  }
  return Boolean(readCleanTurnstileEnv('TURNSTILE_SECRET_KEY') && getTurnstileSiteKeyEnv());
}

export function getRequestEffectiveHostname(req: Request): string {
  const forwardedHost = String(req.headers['x-forwarded-host'] || '')
    .split(',')[0]
    .trim()
    .toLowerCase();
  const hostHeader = String(req.headers.host || '')
    .split(',')[0]
    .trim()
    .toLowerCase();
  const rawHost = forwardedHost || String(req.hostname || '').trim().toLowerCase() || hostHeader;
  return rawHost.replace(/:\d+$/, '').trim();
}

function parseHostnameFromUrl(rawUrl: string): string {
  const trimmed = (rawUrl || '').trim();
  if (!trimmed) return '';
  try {
    const withScheme = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
    return new URL(withScheme).hostname.toLowerCase().replace(/:\d+$/, '');
  } catch {
    return '';
  }
}

export function getTurnstileAllowedHostnames(): string[] {
  const raw = readCleanTurnstileEnv('TURNSTILE_ALLOWED_HOSTNAMES');
  if (!raw) return [];
  return Array.from(
    new Set(
      raw
        .split(/[\s,;]+/)
        .map((item) => item.trim().toLowerCase().replace(/^https?:\/\//, '').split('/')[0].replace(/:\d+$/, ''))
        .filter(Boolean)
    )
  );
}

export function isTurnstileActiveForHost(hostname: string): boolean {
  if (!isTurnstileConfigured()) {
    return false;
  }
  const cleanHost = (hostname || '').trim().toLowerCase().replace(/:\d+$/, '');
  if (
    process.env.NODE_ENV !== 'production' ||
    !cleanHost ||
    cleanHost === 'localhost' ||
    cleanHost === '127.0.0.1' ||
    cleanHost.endsWith('.run.app')
  ) {
    return false;
  }

  const explicitHosts = getTurnstileAllowedHostnames();
  if (explicitHosts.length > 0) {
    return explicitHosts.includes(cleanHost);
  }

  // If the deployment's canonical APP_URL or FRONTEND_URL is a custom domain (not *.onrender.com),
  // Render's default service subdomain (*.onrender.com) won't be in the custom domain's Turnstile Allowed Hostnames.
  if (cleanHost.endsWith('.onrender.com')) {
    const configuredPrimaryHosts = [
      parseHostnameFromUrl(process.env.APP_URL || ''),
      parseHostnameFromUrl(process.env.FRONTEND_URL || ''),
    ].filter(
      (h) =>
        Boolean(h) &&
        h !== 'localhost' &&
        h !== '127.0.0.1' &&
        !h.endsWith('.run.app') &&
        !h.endsWith('.onrender.com')
    );
    if (configuredPrimaryHosts.length > 0 && !configuredPrimaryHosts.includes(cleanHost)) {
      return false;
    }
  }

  return true;
}

export function isTurnstileActiveForRequest(req: Request): boolean {
  return isTurnstileActiveForHost(getRequestEffectiveHostname(req));
}

export async function verifyTurnstile(req: Request, res: Response, next: NextFunction) {
  const secret = readCleanTurnstileEnv('TURNSTILE_SECRET_KEY');
  if (!secret || !isTurnstileActiveForRequest(req)) {
    return next();
  }

  const token = String(
    req.body?.cfTurnstileToken || req.headers['x-turnstile-token'] || ''
  ).trim();

  const requestHost = getRequestEffectiveHostname(req);

  if (!token) {
    return res.status(400).json({
      error: 'Human verification check is required. Please complete the challenge and try again.',
      turnstileResetRequired: true,
    });
  }

  try {
    // Omit remoteip across multi-hop Netlify/Render reverse proxies to avoid false IP mismatch rejections.
    const formData = new URLSearchParams({
      secret,
      response: token,
    });
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    const resp = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      body: formData,
      signal: controller.signal,
    });
    clearTimeout(timer);
    const result = (await resp.json()) as {
      success?: boolean;
      'error-codes'?: string[];
      hostname?: string;
    };
    if (!result.success) {
      const codes = Array.isArray(result['error-codes']) ? result['error-codes'] : [];
      console.warn('[Turnstile] siteverify rejected:', {
        host: requestHost || undefined,
        widgetHost: result.hostname || undefined,
        codes,
      });

      if (codes.includes('invalid-input-secret') || codes.includes('missing-input-secret')) {
        return res.status(503).json({
          error: 'Security verification service configuration error. Please try again later or contact support.',
          turnstileResetRequired: true,
        });
      }

      if (codes.includes('timeout-or-duplicate')) {
        return res.status(403).json({
          error:
            'Security check expired or was already used on a previous submit. The check has been refreshed—please wait for the checkmark and try again.',
          turnstileResetRequired: true,
        });
      }

      if (codes.includes('invalid-input-response')) {
        return res.status(403).json({
          error: 'Bot verification token was invalid or expired. Please complete the refreshed check and try again.',
          turnstileResetRequired: true,
        });
      }

      return res.status(403).json({
        error: `Bot verification failed${codes.length ? ` (${codes.join(', ')})` : ''}. Please refresh the challenge and try again.`,
        turnstileResetRequired: true,
      });
    }
    const explicitHosts = getTurnstileAllowedHostnames();
    const verifiedHostname = (result.hostname || '').trim().toLowerCase();
    if (explicitHosts.length > 0 && verifiedHostname && !explicitHosts.includes(verifiedHostname)) {
      console.warn('[Turnstile] hostname mismatch:', {
        expected: explicitHosts,
        got: verifiedHostname,
      });
      return res.status(403).json({
        error: 'Bot verification failed for this domain. Please refresh the challenge and try again.',
        turnstileResetRequired: true,
      });
    }
    next();
  } catch {
    return res.status(503).json({
      error: 'Unable to verify bot protection challenge right now. Please try again shortly.',
      turnstileResetRequired: true,
    });
  }
}

/* ---------------- SSRF-SAFE EXTERNAL WEBHOOK VALIDATION ---------------- */

export function isSafeExternalWebhookUrl(rawUrl: string): boolean {
  const trimmed = (rawUrl || '').trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    if (
      !host ||
      host === 'localhost' ||
      host.endsWith('.local') ||
      host.endsWith('.internal') ||
      host === '0.0.0.0' ||
      host === '::1' ||
      host.startsWith('127.') ||
      host.startsWith('10.') ||
      host.startsWith('192.168.') ||
      host.startsWith('169.254.') ||
      /^172\.(1[6-9]|2\d|3[01])\./.test(host) ||
      /^100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\./.test(host) ||
      host.startsWith('fc') ||
      host.startsWith('fd') ||
      host.startsWith('fe80')
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

/* ---------------- WEBAUTHN PASSKEY CHALLENGE TOKENS ---------------- */

export interface WebAuthnChallengePayload {
  challenge: string;
  purpose: 'register' | 'login';
  userId?: number;
  portalRole?: 'admin' | 'driver' | 'customer';
  jti: string;
  exp: number;
}

const usedWebAuthnChallenges = new Map<string, number>();

function pruneUsedWebAuthnChallenges() {
  const nowSec = Math.floor(Date.now() / 1000);
  for (const [jti, exp] of usedWebAuthnChallenges.entries()) {
    if (exp < nowSec) usedWebAuthnChallenges.delete(jti);
  }
  if (usedWebAuthnChallenges.size > 5000) {
    const excess = usedWebAuthnChallenges.size - 5000;
    const iter = usedWebAuthnChallenges.keys();
    for (let i = 0; i < excess; i++) {
      const k = iter.next().value;
      if (k) usedWebAuthnChallenges.delete(k);
    }
  }
}

export function signWebAuthnChallenge(
  payload: Omit<WebAuthnChallengePayload, 'jti' | 'exp'>,
  ttlSeconds = 300
): string {
  const fullPayload: WebAuthnChallengePayload = {
    ...payload,
    jti: crypto.randomBytes(12).toString('hex'),
    exp: Math.floor(Date.now() / 1000) + ttlSeconds,
  };
  const encoded = Buffer.from(JSON.stringify(fullPayload)).toString('base64url');
  const sig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(`webauthn:${encoded}`)
    .digest('base64url');
  return `wac.${encoded}.${sig}`;
}

export function verifyWebAuthnChallenge(
  token: string,
  expectedPurpose: 'register' | 'login'
): WebAuthnChallengePayload | null {
  if (!token || !token.startsWith('wac.')) return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [, encoded, sig] = parts;
  if (!encoded || !sig) return null;

  const expectedSig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(`webauthn:${encoded}`)
    .digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return null;
  }

  try {
    const parsed = JSON.parse(
      Buffer.from(encoded, 'base64url').toString('utf8')
    ) as WebAuthnChallengePayload;
    const nowSec = Math.floor(Date.now() / 1000);
    if (!parsed.exp || parsed.exp < nowSec) return null;
    if (parsed.purpose !== expectedPurpose || !parsed.challenge || !parsed.jti) return null;
    if (usedWebAuthnChallenges.has(parsed.jti)) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function revokeWebAuthnChallenge(payload: WebAuthnChallengePayload) {
  pruneUsedWebAuthnChallenges();
  usedWebAuthnChallenges.set(payload.jti, payload.exp);
}
