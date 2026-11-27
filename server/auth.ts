import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import bcrypt from 'bcryptjs';
import { db } from './db.ts';

export type UserRole = 'CITIZEN' | 'OFFICER' | 'ADMIN';

export interface AuthenticatedUser {
  id: number;
  fullName: string;
  email: string;
  mobile: string;
  role: UserRole;
  departmentId: number | null;
  departmentName: string | null;
  address: string | null;
  city: string | null;
  pincode: string | null;
  active: boolean;
  createdAt: string;
}

export interface AuthRequest extends Request {
  user?: AuthenticatedUser;
  sessionToken?: string;
}

export const SESSION_COOKIE_NAME = 'civicshield_session';
const SESSION_TTL_HOURS = 24;

export function hashToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

export async function hashPassword(plain: string): Promise<string> {
  return bcrypt.hash(plain, 10);
}

export async function verifyPassword(plain: string, hashed: string): Promise<boolean> {
  if (!hashed || !hashed.startsWith('$2')) {
    return false;
  }
  return bcrypt.compare(plain, hashed);
}

export function createSession(userId: number): { rawToken: string; expiresAt: string } {
  const rawToken = crypto.randomBytes(32).toString('hex');
  const tokenHash = hashToken(rawToken);
  const expiresAtDate = new Date(Date.now() + SESSION_TTL_HOURS * 60 * 60 * 1000);
  const expiresAt = expiresAtDate.toISOString().slice(0, 19).replace('T', ' ');

  db.prepare(`
    INSERT INTO sessions (user_id, token_hash, expires_at, revoked)
    VALUES (?, ?, ?, 0)
  `).run(userId, tokenHash, expiresAt);

  return { rawToken, expiresAt };
}

export function revokeSession(rawToken: string): void {
  if (!rawToken) return;
  const tokenHash = hashToken(rawToken);
  db.prepare('UPDATE sessions SET revoked = 1 WHERE token_hash = ?').run(tokenHash);
}

export function revokeAllUserSessions(userId: number): void {
  db.prepare('UPDATE sessions SET revoked = 1 WHERE user_id = ?').run(userId);
}

function isRequestHttps(req: Request): boolean {
  const forwardedProto = req.headers['x-forwarded-proto'];
  if (typeof forwardedProto === 'string' && forwardedProto.split(',')[0].trim() === 'https') {
    return true;
  }
  if (req.secure) {
    return true;
  }
  const origin = req.headers.origin;
  if (typeof origin === 'string' && origin.startsWith('https://')) {
    return true;
  }
  const referer = req.headers.referer;
  if (typeof referer === 'string' && referer.startsWith('https://')) {
    return true;
  }
  return false;
}

export function extractSessionToken(req: Request): string {
  const cookieToken = req.cookies?.[SESSION_COOKIE_NAME];
  if (typeof cookieToken === 'string' && cookieToken.trim()) {
    return cookieToken.trim();
  }
  const authHeader = req.headers.authorization;
  if (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
    const bearer = authHeader.slice(7).trim();
    if (bearer) {
      return bearer;
    }
  }
  return '';
}

export function setSessionCookie(req: Request, res: Response, rawToken: string): void {
  const https = isRequestHttps(req);
  res.cookie(SESSION_COOKIE_NAME, rawToken, {
    httpOnly: true,
    secure: https,
    sameSite: https ? 'none' : 'lax',
    path: '/',
    maxAge: SESSION_TTL_HOURS * 60 * 60 * 1000,
  });
}

export function clearSessionCookie(req: Request, res: Response): void {
  const https = isRequestHttps(req);
  res.clearCookie(SESSION_COOKIE_NAME, {
    httpOnly: true,
    secure: https,
    sameSite: https ? 'none' : 'lax',
    path: '/',
  });
}

export function requireAuth(req: AuthRequest, res: Response, next: NextFunction): void {
  const rawToken = extractSessionToken(req);

  if (!rawToken) {
    res.status(401).json({ error: 'Authentication required. Please sign in.' });
    return;
  }

  const tokenHash = hashToken(rawToken);
  const row = db
    .prepare(`
      SELECT
        u.id,
        u.full_name AS fullName,
        u.email,
        u.mobile,
        u.role,
        u.department_id AS departmentId,
        d.department_name AS departmentName,
        u.address,
        u.city,
        u.pincode,
        u.active,
        u.created_at AS createdAt
      FROM sessions s
      JOIN users u ON u.id = s.user_id
      LEFT JOIN departments d ON d.id = u.department_id
      WHERE s.token_hash = ?
        AND s.revoked = 0
        AND s.expires_at > datetime('now')
    `)
    .get(tokenHash) as (Omit<AuthenticatedUser, 'active'> & { active: number }) | undefined;

  if (!row) {
    clearSessionCookie(req, res);
    res.status(401).json({ error: 'Session expired or invalid. Please sign in again.' });
    return;
  }

  if (row.active !== 1) {
    revokeSession(rawToken);
    clearSessionCookie(req, res);
    res.status(403).json({ error: 'Your account has been deactivated. Contact administration.' });
    return;
  }

  req.user = {
    ...row,
    active: true,
  };
  req.sessionToken = rawToken;
  next();
}

export function requireRole(...allowedRoles: UserRole[]) {
  return (req: AuthRequest, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }

    if (!allowedRoles.includes(req.user.role)) {
      res.status(403).json({
        error: `Access denied. Required role: ${allowedRoles.join(' or ')}.`,
      });
      return;
    }

    next();
  };
}
