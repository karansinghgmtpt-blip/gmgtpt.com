import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import type { Request, Response, NextFunction } from 'express';

const EPHEMERAL_SESSION_SECRET = crypto.randomBytes(32).toString('hex');

export function getSessionSecret(): string {
  return process.env.SESSION_SECRET || EPHEMERAL_SESSION_SECRET;
}

export function isPersistentSecretConfigured(): boolean {
  return Boolean(process.env.SESSION_SECRET && process.env.SESSION_SECRET.length >= 16);
}

export async function hashPassword(password: string): Promise<string> {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = await new Promise<Buffer>((resolve, reject) => {
    crypto.scrypt(password, salt, 64, (err, key) => {
      if (err) reject(err);
      else resolve(key);
    });
  });
  return `${salt}:${derived.toString('hex')}`;
}

export async function verifyPassword(password: string, storedHash: string): Promise<boolean> {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, expectedHex] = parts;
  if (!salt || !expectedHex) return false;

  const derived = await new Promise<Buffer>((resolve, reject) => {
    crypto.scrypt(password, salt, 64, (err, key) => {
      if (err) reject(err);
      else resolve(key);
    });
  });
  const expectedBuf = Buffer.from(expectedHex, 'hex');
  if (derived.length !== expectedBuf.length) return false;
  return crypto.timingSafeEqual(derived, expectedBuf);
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
  jti?: string;
  pv?: string;
  iat?: number;
  exp: number;
}

const revokedTokenIds = new Map<string, number>();

function pruneRevokedTokens() {
  const nowSec = Math.floor(Date.now() / 1000);
  for (const [jti, exp] of revokedTokenIds.entries()) {
    if (exp < nowSec) revokedTokenIds.delete(jti);
  }
  if (revokedTokenIds.size > 5000) {
    const excess = revokedTokenIds.size - 5000;
    const keys = revokedTokenIds.keys();
    for (let i = 0; i < excess; i++) {
      const k = keys.next().value;
      if (k) revokedTokenIds.delete(k);
    }
  }
}

export function defaultTtlForRole(role: SessionPayload['role']): number {
  if (role === 'admin') return 4 * 3600; // 4h automatic expiration for admin sessions
  if (role === 'driver') return 12 * 3600; // 12h shift window for drivers
  return 24 * 3600; // 24h for customers
}

export function signSessionToken(
  payload: Omit<SessionPayload, 'exp' | 'jti' | 'iat'>,
  ttlSeconds?: number
): string {
  const ttl = ttlSeconds ?? defaultTtlForRole(payload.role);
  const nowSec = Math.floor(Date.now() / 1000);
  const fullPayload: SessionPayload = {
    ...payload,
    jti: crypto.randomBytes(12).toString('hex'),
    iat: nowSec,
    exp: nowSec + ttl,
  };
  const encoded = Buffer.from(JSON.stringify(fullPayload)).toString('base64url');
  const sig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(encoded)
    .digest('base64url');
  return `gmg.${encoded}.${sig}`;
}

export function verifySessionToken(token: string): SessionPayload | null {
  if (!token.startsWith('gmg.')) return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [, encoded, sig] = parts;
  if (!encoded || !sig) return null;

  const expectedSig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(encoded)
    .digest('base64url');

  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return null;
  }

  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as SessionPayload;
    const nowSec = Math.floor(Date.now() / 1000);
    if (!parsed.exp || parsed.exp < nowSec) {
      return null;
    }
    if (parsed.jti && isTokenRevoked(parsed.jti)) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function revokeSessionToken(token: string | null | undefined) {
  if (!token || !token.startsWith('gmg.')) return;
  const parsed = verifySessionToken(token);
  if (parsed?.jti) {
    pruneRevokedTokens();
    revokedTokenIds.set(parsed.jti, parsed.exp);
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
  purpose: 'admin-otp-resend' | 'resend-confirmation';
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

  // Per-IP+email cap
  const pairCheck = checkBucket(loginAttempts, `${ip}:${email}`, 10, 15 * 60 * 1000);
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

export function resetLoginRateLimit(req: Request) {
  const ip = req.ip || req.socket.remoteAddress || 'unknown';
  const email = typeof req.body?.email === 'string' ? req.body.email.toLowerCase().trim() : '';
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

export function inspectUploadedBuffer(
  buf: Buffer,
  originalFilename: string,
  allowPdf: boolean
): FileInspectionResult {
  if (!buf || buf.length === 0) {
    return { safe: false, reason: 'Empty file uploaded.' };
  }

  // Block known executable & archive binary headers immediately (PE/MZ, ELF, Mach-O, Shebang, ZIP/JAR/DOCM)
  if (
    (buf[0] === 0x4d && buf[1] === 0x5a) || // MZ (EXE/DLL)
    (buf[0] === 0x7f && buf[1] === 0x45 && buf[2] === 0x4c && buf[3] === 0x46) || // ELF
    (buf[0] === 0x23 && buf[1] === 0x21) || // #! script
    (buf[0] === 0x50 && buf[1] === 0x4b && buf[2] === 0x03 && buf[3] === 0x04) // ZIP/APK/JAR
  ) {
    return { safe: false, reason: 'Executable or archive payload rejected by malware scanner.' };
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
        ? 'File signature does not match a valid PDF, JPG, PNG, or WEBP file.'
        : 'File signature does not match a valid JPG, PNG, or WEBP image.',
    };
  }

  const ext = path.extname(originalFilename || '').toLowerCase();
  if (ext && !validExts.includes(ext)) {
    return {
      safe: false,
      reason: `File extension (${ext}) does not match detected file signature (${detectedMime}).`,
    };
  }

  // Inspect printable ASCII window for embedded HTML/PHP/script polyglots or risky PDF actions
  const inspectSlice = buf.subarray(0, Math.min(buf.length, 512 * 1024)).toString('latin1');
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
  allowPdf: boolean
): FileInspectionResult {
  try {
    const buf = fs.readFileSync(filePath);
    return inspectUploadedBuffer(buf, originalFilename, allowPdf);
  } catch {
    return { safe: false, reason: 'Unable to read uploaded file for security verification.' };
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
    const ciphertext = Buffer.from(envelope.ciphertextBase64, 'base64');
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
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

export function setSessionCookie(res: Response, token: string, ttlSeconds = 86400) {
  res.setHeader(
    'Set-Cookie',
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(
      token
    )}; Path=/; Max-Age=${ttlSeconds}; HttpOnly; Secure; SameSite=None; Partitioned`
  );
}

export function clearSessionCookie(res: Response) {
  res.setHeader(
    'Set-Cookie',
    `${SESSION_COOKIE_NAME}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=None; Partitioned`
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
