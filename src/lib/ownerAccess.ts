export const PRIMARY_OWNER_EMAIL = 'karansinghgmtpt@gmail.com';

const EMAIL_FORMAT_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
let dbAuthorizedAdminEmails = new Set<string>();
let adminCacheHydrator: (() => Promise<void>) | null = null;
let adminCacheHydrated = false;
let lastAdminCacheSyncAt = 0;
const ADMIN_CACHE_TTL_MS = 15_000;

export function parseAdminEmailList(raw?: string | null): string[] {
  if (!raw) return [];
  const seen = new Set<string>();
  const result: string[] = [];
  for (const part of raw.split(/[\s,;]+/)) {
    const normalized = part.trim().toLowerCase();
    if (normalized && EMAIL_FORMAT_RE.test(normalized) && !seen.has(normalized)) {
      seen.add(normalized);
      result.push(normalized);
    }
  }
  return result;
}

export function registerAdminCacheHydrator(hydrator: () => Promise<void>): void {
  adminCacheHydrator = hydrator;
}

export function setDatabaseAuthorizedAdminEmails(emails: string[]): void {
  const next = new Set<string>();
  for (const email of emails) {
    const normalized = email.trim().toLowerCase();
    if (normalized && EMAIL_FORMAT_RE.test(normalized)) {
      next.add(normalized);
    }
  }
  dbAuthorizedAdminEmails = next;
  adminCacheHydrated = true;
  lastAdminCacheSyncAt = Date.now();
}

export function getDatabaseAuthorizedAdminEmails(): string[] {
  return Array.from(dbAuthorizedAdminEmails);
}

export async function ensureAdminCacheHydrated(force = false): Promise<void> {
  const stale = Date.now() - lastAdminCacheSyncAt > ADMIN_CACHE_TTL_MS;
  if ((force || !adminCacheHydrated || stale) && adminCacheHydrator) {
    try {
      await adminCacheHydrator();
    } catch {
      // Fall back to environment configuration if DB is not reachable yet
    }
  }
}

export function getEnvAuthorizedAdminEmails(): string[] {
  const seen = new Set<string>();
  const addAll = (items: string[]) => {
    for (const item of items) {
      const normalized = item.trim().toLowerCase();
      if (normalized && EMAIL_FORMAT_RE.test(normalized) && !seen.has(normalized)) {
        seen.add(normalized);
      }
    }
  };
  addAll([PRIMARY_OWNER_EMAIL]);
  addAll(parseAdminEmailList(process.env.OWNER_EMAIL));
  addAll(parseAdminEmailList(process.env.OWNER_EMAILS));
  addAll(parseAdminEmailList(process.env.AUTHORIZED_ADMIN_EMAILS));
  addAll(parseAdminEmailList(process.env.ADMIN_EMAILS));
  addAll(parseAdminEmailList(process.env.ADMIN_EMAIL));
  return Array.from(seen);
}

export function getAuthorizedAdminEmails(): string[] {
  const seen = new Set<string>(getEnvAuthorizedAdminEmails());
  for (const email of dbAuthorizedAdminEmails) {
    if (EMAIL_FORMAT_RE.test(email)) {
      seen.add(email);
    }
  }
  return Array.from(seen);
}

export function getOwnerEmail(): string {
  const configuredPrimary = parseAdminEmailList(process.env.OWNER_EMAIL)[0];
  return configuredPrimary || PRIMARY_OWNER_EMAIL;
}

export function getOwnerUserIds(): string[] {
  const raw = process.env.OWNER_USER_ID || '';
  return raw
    .split(/[\s,;]+/)
    .map((v) => v.trim())
    .filter(Boolean);
}

export function getOwnerUserId(): string {
  return getOwnerUserIds()[0] || '';
}

export function isPrimaryOwnerEmail(email?: string | null): boolean {
  if (!email) return false;
  return email.trim().toLowerCase() === PRIMARY_OWNER_EMAIL;
}

export function isOwnerEmailAddress(email?: string | null): boolean {
  if (!email) return false;
  const normalized = email.trim().toLowerCase();
  return getAuthorizedAdminEmails().includes(normalized);
}

export const isAuthorizedAdminEmail = isOwnerEmailAddress;

export function isOwnerUser(
  user?: {
    id?: number | string | null;
    uid?: string | null;
    email?: string | null;
    role?: string | null;
    isOwner?: boolean;
  } | null
): boolean {
  if (!user) return false;
  const role = (user.role || '').toLowerCase();
  if (role !== 'admin' && role !== 'owner') return false;
  const emailLower = (user.email || '').trim().toLowerCase();
  if (!isOwnerEmailAddress(emailLower)) return false;

  const configuredOwnerIds = getOwnerUserIds();
  if (configuredOwnerIds.length > 0) {
    const idMatches =
      user.id !== undefined &&
      user.id !== null &&
      configuredOwnerIds.includes(String(user.id));
    const uidMatches = Boolean(user.uid && configuredOwnerIds.includes(user.uid));
    const explicitlyInMultiAdminList =
      parseAdminEmailList(process.env.AUTHORIZED_ADMIN_EMAILS).includes(emailLower) ||
      parseAdminEmailList(process.env.ADMIN_EMAILS).includes(emailLower) ||
      parseAdminEmailList(process.env.OWNER_EMAILS).includes(emailLower) ||
      dbAuthorizedAdminEmails.has(emailLower) ||
      isPrimaryOwnerEmail(emailLower);

    if (!idMatches && !uidMatches && !explicitlyInMultiAdminList) {
      return false;
    }
  }
  return true;
}
