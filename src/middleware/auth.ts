import type { Request, Response, NextFunction } from 'express';
import { adminAuth } from '../lib/firebase-admin.ts';
import {
  REFRESH_COOKIE_NAME,
  SESSION_COOKIE_NAME,
  clearRefreshCookie,
  clearSessionCookie,
  formatIdleDurationLabel,
  getInactivityTimeoutSeconds,
  parseCookies,
  passwordVersionTag,
  verifyCsrfForCookieAuth,
  verifySessionTokenDetailed,
} from '../lib/security.ts';
import { recordSecurityEvent } from '../lib/securityMonitor.ts';
import { describeDbConnectionError, hasDatabaseConfig } from '../db/index.ts';
import { upsertFirebaseUser, getUserById } from '../db/repository.ts';
import {
  ensureAdminCacheHydrated,
  getAuthorizedAdminEmails,
  getOwnerEmail,
  getOwnerUserId,
  getOwnerUserIds,
  isAuthorizedAdminEmail,
  isOwnerEmailAddress,
  isOwnerUser,
  isPrimaryOwnerEmail,
  parseAdminEmailList,
  PRIMARY_OWNER_EMAIL,
} from '../lib/ownerAccess.ts';

export {
  getAuthorizedAdminEmails,
  getOwnerEmail,
  getOwnerUserId,
  getOwnerUserIds,
  isAuthorizedAdminEmail,
  isOwnerEmailAddress,
  isOwnerUser,
  isPrimaryOwnerEmail,
  parseAdminEmailList,
  PRIMARY_OWNER_EMAIL,
};

export interface AuthUser {
  id: number;
  uid: string;
  email: string;
  name: string;
  role: 'admin' | 'driver' | 'customer';
  isOwner: boolean;
  status: 'active' | 'pending' | 'blocked';
  otpVerified?: boolean;
  sessionVersion?: number;
  rememberSession?: boolean;
}

export interface AuthRequest extends Request {
  user?: AuthUser;
}

async function resolveUserFromToken(
  token: string
): Promise<{ user: AuthUser | null; idleExpired?: boolean; sessionRevoked?: boolean }> {
  await ensureAdminCacheHydrated();

  // 1. Check server-signed session token (drivers, customers, or authorized admins)
  if (token.startsWith('gmg.')) {
    const { payload, idleExpired } = verifySessionTokenDetailed(token);
    if (!payload) return { user: null, idleExpired };
    const dbUser = await getUserById(payload.userId);
    if (!dbUser || !dbUser.isActive || dbUser.status !== 'active') return { user: null };
    if (payload.pv && payload.pv !== passwordVersionTag(dbUser.passwordHash)) {
      return { user: null, sessionRevoked: true };
    }
    const currentSv = dbUser.sessionVersion ?? 1;
    if (typeof payload.sv === 'number' && payload.sv !== currentSv) {
      return { user: null, sessionRevoked: true };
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
        sessionVersion: currentSv,
        rememberSession: Boolean(payload.remember),
      },
    };
  }

  // 2. Otherwise verify Firebase ID token
  const decoded = await adminAuth.verifyIdToken(token);
  const email = (decoded.email || '').trim().toLowerCase();
  if (!email) return { user: null };

  const isAuthorizedAdminToken = isOwnerEmailAddress(email) && Boolean(decoded.email_verified);

  const dbUser = await upsertFirebaseUser({
    uid: decoded.uid,
    email,
    name: decoded.name || email.split('@')[0] || 'User',
    defaultRole: isAuthorizedAdminToken ? 'admin' : 'customer',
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
      sessionVersion: dbUser.sessionVersion ?? 1,
      rememberSession: false,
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

export function extractRefreshCookie(req: Request): string | null {
  const cookies = parseCookies(req.headers.cookie);
  const token = cookies[REFRESH_COOKIE_NAME];
  return token && token.length >= 20 ? token : null;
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
    const { user, idleExpired, sessionRevoked } = await resolveUserFromToken(token);
    if (!user) {
      if (idleExpired) {
        clearSessionCookie(res);
        const label = formatIdleDurationLabel(getInactivityTimeoutSeconds());
        return res.status(401).json({
          error: `Your session expired after ${label} of inactivity. Please sign in again.`,
          idleExpired: true,
        });
      }
      if (sessionRevoked) {
        clearSessionCookie(res);
        clearRefreshCookie(res);
        return res.status(401).json({
          error: 'This session was signed out from security settings. Please sign in again.',
          sessionRevoked: true,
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
