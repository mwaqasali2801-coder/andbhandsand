import crypto from 'crypto';
import jwt from 'jsonwebtoken';
import type { Request, Response, NextFunction } from 'express';
import { Repo } from '../config/repo.ts';

const RUNTIME_JWT_SECRET = crypto.randomBytes(32).toString('hex');

export function getJwtSecret(): string {
  return (process.env.JWT_SECRET || '').trim() || RUNTIME_JWT_SECRET;
}

export interface AdminJwtPayload {
  sub: string;
  role: 'owner' | 'staff';
  sid: string;
  type: 'admin';
}

export interface CustomerJwtPayload {
  sub: string;
  email: string;
  type: 'customer';
}

export function signAdminToken(payload: AdminJwtPayload): string {
  return jwt.sign(payload, getJwtSecret(), { expiresIn: '7d' });
}

export function signCustomerToken(payload: CustomerJwtPayload): string {
  return jwt.sign(payload, getJwtSecret(), { expiresIn: '30d' });
}

function getCookieOptions(req: Request, httpOnly: boolean, maxAgeMs: number) {
  const isHttps = req.secure || req.headers['x-forwarded-proto'] === 'https';
  const configuredSameSite = (process.env.COOKIE_SAMESITE || '').toLowerCase();
  const sameSite: 'strict' | 'lax' | 'none' =
    configuredSameSite === 'strict'
      ? 'strict'
      : isHttps
        ? 'none'
        : 'lax';

  const opts: Record<string, any> = {
    httpOnly,
    secure: isHttps,
    sameSite,
    maxAge: maxAgeMs,
    path: '/',
  };

  if (sameSite === 'none' && isHttps) {
    opts.partitioned = true;
  }

  const domain = (process.env.COOKIE_DOMAIN || '').trim();
  if (domain) {
    opts.domain = domain;
  }
  return opts;
}

export function setAdminCookies(req: Request, res: Response, token: string): void {
  const csrf = crypto.randomBytes(24).toString('hex');
  res.cookie('memon_admin_token', token, getCookieOptions(req, true, 7 * 24 * 60 * 60 * 1000));
  res.cookie('memon_csrf_token', csrf, getCookieOptions(req, false, 7 * 24 * 60 * 60 * 1000));
}

export function clearAdminCookies(req: Request, res: Response): void {
  const opts = getCookieOptions(req, true, 0);
  res.clearCookie('memon_admin_token', opts);
  res.clearCookie('memon_csrf_token', getCookieOptions(req, false, 0));
}

export function setCustomerCookie(req: Request, res: Response, token: string): void {
  res.cookie('memon_customer_token', token, getCookieOptions(req, true, 30 * 24 * 60 * 60 * 1000));
}

export function clearCustomerCookie(req: Request, res: Response): void {
  res.clearCookie('memon_customer_token', getCookieOptions(req, true, 0));
}

export async function requireAdmin(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const authHeader = req.headers.authorization;
    const bearer = authHeader?.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    const token = req.cookies?.memon_admin_token || bearer;

    if (!token) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }

    const decoded = jwt.verify(token, getJwtSecret()) as AdminJwtPayload;
    if (decoded.type !== 'admin' || !decoded.sub || !decoded.sid) {
      res.status(401).json({ error: 'Invalid session.' });
      return;
    }

    const user = await Repo.users.findById(decoded.sub);
    if (!user || !user.active) {
      res.status(401).json({ error: 'Account disabled or not found.' });
      return;
    }

    const hasSession = Array.isArray(user.sessions) && user.sessions.some((s: any) => s.id === decoded.sid);
    if (!hasSession) {
      res.status(401).json({ error: 'Session revoked. Please sign in again.' });
      return;
    }

    (req as any).adminUser = user;
    (req as any).adminSessionId = decoded.sid;
    next();
  } catch {
    res.status(401).json({ error: 'Session expired or invalid.' });
  }
}

export function requireOwner(req: Request, res: Response, next: NextFunction): void {
  const user = (req as any).adminUser;
  if (!user || user.role !== 'owner') {
    res.status(403).json({ error: 'Owner permissions required for this action.' });
    return;
  }
  next();
}

export function verifyCsrf(req: Request, res: Response, next: NextFunction): void {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) {
    next();
    return;
  }
  const csrfCookie = req.cookies?.memon_csrf_token;
  const csrfHeader = req.headers['x-csrf-token'];
  const requestedWith = req.headers['x-requested-with'];
  const origin = req.headers.origin;
  const expectedHost = (req.headers['x-forwarded-host'] || req.headers.host || '').toString();

  if (csrfCookie && csrfHeader && csrfCookie === csrfHeader) {
    next();
    return;
  }

  if (origin && expectedHost) {
    try {
      const originHost = new URL(origin).host;
      if (originHost === expectedHost && requestedWith === 'XMLHttpRequest') {
        next();
        return;
      }
    } catch {
      // fall through
    }
  }

  if (req.headers.authorization?.startsWith('Bearer ')) {
    next();
    return;
  }

  res.status(403).json({ error: 'CSRF validation failed.' });
}

export async function optionalCustomer(req: Request, _res: Response, next: NextFunction): Promise<void> {
  try {
    const authHeader = req.headers.authorization;
    const bearer = authHeader?.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    const token = req.cookies?.memon_customer_token || bearer;
    if (token) {
      const decoded = jwt.verify(token, getJwtSecret()) as CustomerJwtPayload;
      if (decoded.type === 'customer' && decoded.sub) {
        const customer = await Repo.customers.findById(decoded.sub);
        if (customer && !customer.blocked) {
          (req as any).customer = customer;
        }
      }
    }
  } catch {
    // optional
  }
  next();
}

export async function requireCustomer(req: Request, res: Response, next: NextFunction): Promise<void> {
  await optionalCustomer(req, res, () => {
    if (!(req as any).customer) {
      res.status(401).json({ error: 'Please sign in to your account.' });
      return;
    }
    next();
  });
}
