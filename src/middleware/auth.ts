import type { Request, Response, NextFunction } from 'express';
import { adminAuth } from '../lib/firebase-admin.ts';
import {
  SESSION_COOKIE_NAME,
  clearSessionCookie,
  parseCookies,
  passwordVersionTag,
  verifyCsrfForCookieAuth,
  verifySessionTokenDetailed,
} from '../lib/security.ts';
import { recordSecurityEvent } from '../lib/securityMonitor.ts';
import { describeDbConnectionError, hasDatabaseConfig } from '../db/index.ts';
import { upsertFirebaseUser, getUserById } from '../db/repository.ts';

export interface AuthUser {
  id: number;
  uid: string;
  email: string;
  name: string;
  role: 'admin' | 'driver' | 'customer';
  isOwner: boolean;
  status: 'active' | 'pending' | 'blocked';
  otpVerified?: boolean;
}

export interface AuthRequest extends Request {
  user?: AuthUser;
}

export function getOwnerEmail(): string {
  return (
    process.env.OWNER_EMAIL ||
    process.env.ADMIN_EMAIL ||
    'karansinghgmtpt@gmail.com'
  )
    .trim()
    .toLowerCase();
}

export function getOwnerUserId(): string {
  return (process.env.OWNER_USER_ID || '').trim();
}

export function isOwnerEmailAddress(email?: string | null): boolean {
  if (!email) return false;
  return email.trim().toLowerCase() === getOwnerEmail();
}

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
  if (!isOwnerEmailAddress(user.email)) return false;

  const configuredOwnerId = getOwnerUserId();
  if (configuredOwnerId) {
    const idMatches =
      user.id !== undefined &&
      user.id !== null &&
      String(user.id) === configuredOwnerId;
    const uidMatches = Boolean(user.uid && user.uid === configuredOwnerId);
    if (!idMatches && !uidMatches) return false;
  }
  return true;
}

async function resolveUserFromToken(
  token: string
): Promise<{ user: AuthUser | null; idleExpired?: boolean }> {
  // 1. Check server-signed session token (drivers, customers, or owner admin)
  if (token.startsWith('gmg.')) {
    const { payload, idleExpired } = verifySessionTokenDetailed(token);
    if (!payload) return { user: null, idleExpired };
    const dbUser = await getUserById(payload.userId);
    if (!dbUser || !dbUser.isActive || dbUser.status !== 'active') return { user: null };
    if (payload.pv && payload.pv !== passwordVersionTag(dbUser.passwordHash)) {
      return { user: null };
    }
    return {
      user: {
        id: dbUser.id,
        uid: dbUser.uid,
        email: dbUser.email,
        name: dbUser.name,
        role: dbUser.role as AuthUser['role'],
        isOwner: isOwnerUser(dbUser),
        status: dbUser.status as AuthUser['status'],
        otpVerified: payload.otpVerified,
      },
    };
  }

  // 2. Otherwise verify Firebase ID token
  const decoded = await adminAuth.verifyIdToken(token);
  const email = (decoded.email || '').trim().toLowerCase();
  if (!email) return { user: null };

  const configuredOwnerId = getOwnerUserId();
  const matchesOwnerEmail = isOwnerEmailAddress(email) && Boolean(decoded.email_verified);
  const matchesOwnerId = !configuredOwnerId || decoded.uid === configuredOwnerId;
  const isOwnerToken = matchesOwnerEmail && matchesOwnerId;

  const dbUser = await upsertFirebaseUser({
    uid: decoded.uid,
    email,
    name: decoded.name || email.split('@')[0] || 'User',
    defaultRole: isOwnerToken ? 'admin' : 'customer',
    emailVerified: Boolean(decoded.email_verified),
  });

  if (!dbUser.isActive || dbUser.status !== 'active') return { user: null };

  return {
    user: {
      id: dbUser.id,
      uid: dbUser.uid,
      email: dbUser.email,
      name: dbUser.name,
      role: dbUser.role as AuthUser['role'],
      isOwner: isOwnerUser(dbUser),
      status: dbUser.status as AuthUser['status'],
      otpVerified: true,
    },
  };
}

export function extractToken(req: Request): { token: string | null; viaCookie: boolean } {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const t = authHeader.slice('Bearer '.length).trim();
    if (t) return { token: t, viaCookie: false };
  }
  const cookies = parseCookies(req.headers.cookie);
  const cookieToken = cookies[SESSION_COOKIE_NAME];
  if (cookieToken) {
    return { token: cookieToken, viaCookie: true };
  }
  return { token: null, viaCookie: false };
}

export const requireAuth = async (req: AuthRequest, res: Response, next: NextFunction) => {
  const { token, viaCookie } = extractToken(req);
  if (!token) {
    return res.status(401).json({ error: 'Unauthorized: Missing authentication session' });
  }
  if (viaCookie && !verifyCsrfForCookieAuth(req)) {
    void recordSecurityEvent({
      severity: 'high',
      category: 'UNAUTHORIZED_ACCESS',
      action: 'CSRF_CHECK_FAILED',
      entityType: 'http',
      entityId: req.originalUrl,
      details: `${req.method} rejected by cookie CSRF protection`,
      ipAddress: req.ip,
    });
    return res.status(403).json({ error: 'Forbidden: Cross-site request check failed' });
  }

  try {
    const { user, idleExpired } = await resolveUserFromToken(token);
    if (!user) {
      if (idleExpired) {
        clearSessionCookie(res);
        return res.status(401).json({
          error: 'Your session expired after 15 minutes of inactivity. Please sign in again.',
          idleExpired: true,
        });
      }
      return res.status(401).json({ error: 'Unauthorized: Invalid or expired session' });
    }
    req.user = user;
    next();
  } catch (error: any) {
    console.error('Authentication verification failed:', error);
    const msg = String(error?.message || '').toLowerCase();
    const isDbError =
      !hasDatabaseConfig() ||
      msg.includes('database_not_configured') ||
      msg.includes('failed to retrieve user profile') ||
      msg.includes('failed to synchronize user account');
    if (isDbError) {
      return res.status(503).json({
        error: describeDbConnectionError(error),
        dbUnavailable: true,
      });
    }
    return res.status(401).json({ error: 'Unauthorized: Invalid token' });
  }
};

export const optionalAuth = async (req: AuthRequest, _res: Response, next: NextFunction) => {
  const { token, viaCookie } = extractToken(req);
  if (token && (!viaCookie || verifyCsrfForCookieAuth(req))) {
    try {
      const { user } = await resolveUserFromToken(token);
      if (user) req.user = user;
    } catch {
      // Ignore optional token failure
    }
  }
  next();
};

export const requireOwner = (req: AuthRequest, res: Response, next: NextFunction) => {
  if (!req.user) {
    return res.status(401).json({ error: 'Unauthorized: Missing authentication session' });
  }
  if (!isOwnerUser(req.user)) {
    void recordSecurityEvent({
      severity: 'high',
      category: 'UNAUTHORIZED_ACCESS',
      action: 'NON_OWNER_ADMIN_PORTAL_BLOCKED',
      actorEmail: req.user.email,
      actorRole: req.user.role,
      entityType: 'route',
      entityId: req.originalUrl,
      details: `Non-owner account (${req.user.email}, role=${req.user.role}) attempted ${req.method} on owner-only Admin Portal endpoint`,
      ipAddress: req.ip,
    });
    return res.status(403).json({
      error: 'Forbidden: Only the account owner can access the Admin Portal.',
    });
  }
  next();
};

export const requireRole = (...roles: Array<'admin' | 'driver' | 'customer'>) => {
  return (req: AuthRequest, res: Response, next: NextFunction) => {
    if (!req.user) {
      return res.status(401).json({ error: 'Unauthorized' });
    }
    if (!roles.includes(req.user.role) || (req.user.role === 'admin' && roles.includes('admin') && !isOwnerUser(req.user))) {
      void recordSecurityEvent({
        severity: roles.includes('admin') ? 'high' : 'medium',
        category: 'UNAUTHORIZED_ACCESS',
        action: 'FORBIDDEN_PORTAL_ACCESS',
        actorEmail: req.user.email,
        actorRole: req.user.role,
        entityType: 'route',
        entityId: req.originalUrl,
        details: `Role ${req.user.role} (isOwner=${req.user.isOwner}) attempted ${req.method} requiring [${roles.join(', ')}]`,
        ipAddress: req.ip,
      });
      return res.status(403).json({ error: 'Forbidden: Insufficient permissions for this portal' });
    }
    next();
  };
};
