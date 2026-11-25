import type { Request, Response, NextFunction } from 'express';
import { adminAuth } from '../lib/firebase-admin.ts';
import { verifySessionToken } from '../lib/security.ts';
import { upsertFirebaseUser, getUserById } from '../db/repository.ts';

export interface AuthUser {
  id: number;
  uid: string;
  email: string;
  name: string;
  role: 'admin' | 'driver' | 'customer';
  otpVerified?: boolean;
}

export interface AuthRequest extends Request {
  user?: AuthUser;
}

const INITIAL_OWNER_EMAIL = (process.env.OWNER_EMAIL || 'karansinghgmtpt@gmail.com').toLowerCase();

async function resolveUserFromToken(token: string): Promise<AuthUser | null> {
  // 1. Check server-signed session token (drivers, customers, or OTP-verified admins)
  if (token.startsWith('gmg.')) {
    const payload = verifySessionToken(token);
    if (!payload) return null;
    const dbUser = await getUserById(payload.userId);
    if (!dbUser || !dbUser.isActive) return null;
    return {
      id: dbUser.id,
      uid: dbUser.uid,
      email: dbUser.email,
      name: dbUser.name,
      role: dbUser.role as AuthUser['role'],
      otpVerified: payload.otpVerified,
    };
  }

  // 2. Otherwise verify Firebase ID token
  const decoded = await adminAuth.verifyIdToken(token);
  const email = (decoded.email || '').toLowerCase();
  if (!email) return null;

  const isOwnerEmail = email === INITIAL_OWNER_EMAIL;
  const dbUser = await upsertFirebaseUser({
    uid: decoded.uid,
    email,
    name: decoded.name || email.split('@')[0] || 'User',
    defaultRole: isOwnerEmail ? 'admin' : 'customer',
  });

  if (!dbUser.isActive) return null;

  return {
    id: dbUser.id,
    uid: dbUser.uid,
    email: dbUser.email,
    name: dbUser.name,
    role: dbUser.role as AuthUser['role'],
    otpVerified: true,
  };
}

export const requireAuth = async (req: AuthRequest, res: Response, next: NextFunction) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Unauthorized: Missing authentication token' });
  }

  const token = authHeader.slice('Bearer '.length).trim();
  try {
    const user = await resolveUserFromToken(token);
    if (!user) {
      return res.status(401).json({ error: 'Unauthorized: Invalid or expired session' });
    }
    req.user = user;
    next();
  } catch (error) {
    console.error('Authentication verification failed:', error);
    return res.status(401).json({ error: 'Unauthorized: Invalid token' });
  }
};

export const optionalAuth = async (req: AuthRequest, _res: Response, next: NextFunction) => {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice('Bearer '.length).trim();
    try {
      const user = await resolveUserFromToken(token);
      if (user) req.user = user;
    } catch {
      // Ignore optional token failure
    }
  }
  next();
};

export const requireRole = (...roles: Array<'admin' | 'driver' | 'customer'>) => {
  return (req: AuthRequest, res: Response, next: NextFunction) => {
    if (!req.user) {
      return res.status(401).json({ error: 'Unauthorized' });
    }
    if (!roles.includes(req.user.role)) {
      return res.status(403).json({ error: 'Forbidden: Insufficient permissions' });
    }
    next();
  };
};
