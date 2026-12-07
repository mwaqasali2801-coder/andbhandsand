import crypto from 'crypto';
import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { Repo } from '../config/repo.ts';
import {
  clearAdminCookies,
  requireAdmin,
  setAdminCookies,
  signAdminToken,
  verifyCsrf,
} from '../middleware/auth.ts';
import { loginLimiter } from '../middleware/rateLimiters.ts';
import { validateBody } from '../middleware/validate.ts';
import { logAdminActivity } from '../utils/activity.ts';
import { sendMail } from '../utils/mailer.ts';

export function createAdminAuthRouter() {
  const router = Router();

  function sanitizeAdminUser(user: any) {
    return {
      _id: user._id,
      name: user.name,
      email: user.email,
      role: user.role,
      mustChangePassword: Boolean(user.mustChangePassword),
      twoFactorEnabled: Boolean(user.twoFactorEnabled),
      sessions: (user.sessions || []).map((s: any) => ({
        id: s.id,
        userAgent: s.userAgent,
        ip: s.ip,
        createdAt: s.createdAt,
      })),
    };
  }

  // Check if initial owner setup is needed
  router.get('/status', async (_req, res, next) => {
    try {
      const adminCount = await Repo.users.countDocuments({});
      res.json({
        initialized: adminCount > 0,
      });
    } catch (err) {
      next(err);
    }
  });

  // One-time first-run owner claim (only works when 0 admin accounts exist)
  router.post(
    '/setup',
    loginLimiter,
    validateBody(
      z.object({
        name: z.string().min(2).max(80),
        email: z.string().email(),
        password: z.string().min(8).max(120),
      })
    ),
    async (req, res, next) => {
      try {
        const existingCount = await Repo.users.countDocuments({});
        if (existingCount > 0) {
          res.status(403).json({ error: 'Owner account is already initialized.' });
          return;
        }

        const email = req.body.email.toLowerCase().trim();
        const passwordHash = await bcrypt.hash(req.body.password, 12);
        const sid = crypto.randomBytes(16).toString('hex');
        const user = await Repo.users.create({
          name: req.body.name.trim(),
          email,
          passwordHash,
          role: 'owner',
          mustChangePassword: false,
          twoFactorEnabled: false,
          failedAttempts: 0,
          sessions: [
            {
              id: sid,
              userAgent: String(req.headers['user-agent'] || ''),
              ip: req.ip || '',
              createdAt: new Date().toISOString(),
            },
          ],
          active: true,
        });

        const token = signAdminToken({ sub: String(user._id), role: 'owner', sid, type: 'admin' });
        setAdminCookies(req, res, token);

        await logAdminActivity({
          user,
          action: 'OWNER_SETUP',
          entity: 'User',
          entityId: String(user._id),
          details: 'Initial owner account created',
          ip: req.ip,
        });

        res.status(201).json({ token, user: sanitizeAdminUser(user) });
      } catch (err) {
        next(err);
      }
    }
  );

  // Admin Login (with 5-attempt lockout & optional 2FA)
  router.post(
    '/login',
    loginLimiter,
    validateBody(
      z.object({
        email: z.string().email(),
        password: z.string().min(1),
      })
    ),
    async (req, res, next) => {
      try {
        const email = req.body.email.toLowerCase().trim();
        const user = await Repo.users.findOne({ email });
        if (!user || !user.active) {
          res.status(401).json({ error: 'Invalid credentials.' });
          return;
        }

        if (user.lockedUntil && new Date(user.lockedUntil).getTime() > Date.now()) {
          const mins = Math.ceil((new Date(user.lockedUntil).getTime() - Date.now()) / 60000);
          res.status(423).json({ error: `Account temporarily locked due to failed attempts. Try again in ${mins} minute(s).` });
          return;
        }

        const ok = await bcrypt.compare(req.body.password, user.passwordHash);
        if (!ok) {
          const nextAttempts = Number(user.failedAttempts || 0) + 1;
          const lockedUntil =
            nextAttempts >= 5 ? new Date(Date.now() + 15 * 60 * 1000).toISOString() : null;
          await Repo.users.findByIdAndUpdate(String(user._id), {
            $set: { failedAttempts: nextAttempts, lockedUntil },
          });
          res.status(401).json({
            error:
              nextAttempts >= 5
                ? '5 failed attempts reached. Account locked for 15 minutes.'
                : `Invalid credentials (${5 - nextAttempts} attempts left).`,
          });
          return;
        }

        // Check 2FA
        if (user.twoFactorEnabled) {
          const code = String(Math.floor(100000 + Math.random() * 900000));
          await Repo.users.findByIdAndUpdate(String(user._id), {
            $set: {
              failedAttempts: 0,
              lockedUntil: null,
              twoFactorCode: code,
              twoFactorExpires: new Date(Date.now() + 10 * 60 * 1000).toISOString(),
            },
          });

          const sent = await sendMail({
            to: user.email,
            subject: 'Memon Phones Admin Verification Code',
            html: `<p>Your 2FA verification code is <strong>${code}</strong>. Valid for 10 minutes.</p>`,
          });

          res.json({
            requires2FA: true,
            email: user.email,
            previewCode: sent ? undefined : code,
          });
          return;
        }

        const sid = crypto.randomBytes(16).toString('hex');
        const nextSessions = [
          ...(user.sessions || []).slice(-9),
          {
            id: sid,
            userAgent: String(req.headers['user-agent'] || ''),
            ip: req.ip || '',
            createdAt: new Date().toISOString(),
          },
        ];

        const updated = await Repo.users.findByIdAndUpdate(String(user._id), {
          $set: { failedAttempts: 0, lockedUntil: null, sessions: nextSessions },
        });

        const token = signAdminToken({
          sub: String(user._id),
          role: user.role,
          sid,
          type: 'admin',
        });
        setAdminCookies(req, res, token);

        await logAdminActivity({
          user,
          action: 'ADMIN_LOGIN',
          entity: 'User',
          entityId: String(user._id),
          details: 'Signed in to admin panel',
          ip: req.ip,
        });

        res.json({ token, user: sanitizeAdminUser(updated || user) });
      } catch (err) {
        next(err);
      }
    }
  );

  // Verify 2FA
  router.post(
    '/verify-2fa',
    loginLimiter,
    validateBody(
      z.object({
        email: z.string().email(),
        code: z.string().min(6).max(6),
      })
    ),
    async (req, res, next) => {
      try {
        const user = await Repo.users.findOne({ email: req.body.email.toLowerCase().trim() });
        if (
          !user ||
          !user.twoFactorCode ||
          user.twoFactorCode !== req.body.code ||
          !user.twoFactorExpires ||
          new Date(user.twoFactorExpires).getTime() < Date.now()
        ) {
          res.status(401).json({ error: 'Invalid or expired 2FA code.' });
          return;
        }

        const sid = crypto.randomBytes(16).toString('hex');
        const nextSessions = [
          ...(user.sessions || []).slice(-9),
          {
            id: sid,
            userAgent: String(req.headers['user-agent'] || ''),
            ip: req.ip || '',
            createdAt: new Date().toISOString(),
          },
        ];
        const updated = await Repo.users.findByIdAndUpdate(String(user._id), {
          $set: { twoFactorCode: null, twoFactorExpires: null, sessions: nextSessions },
        });

        const token = signAdminToken({ sub: String(user._id), role: user.role, sid, type: 'admin' });
        setAdminCookies(req, res, token);
        res.json({ token, user: sanitizeAdminUser(updated || user) });
      } catch (err) {
        next(err);
      }
    }
  );

  router.post('/forgot-password', loginLimiter, validateBody(z.object({ email: z.string().email() })), async (req, res, next) => {
    try {
      const user = await Repo.users.findOne({ email: req.body.email.toLowerCase().trim() });
      if (user) {
        const resetToken = crypto.randomBytes(24).toString('hex');
        await Repo.users.findByIdAndUpdate(String(user._id), {
          $set: {
            resetToken,
            resetTokenExpires: new Date(Date.now() + 30 * 60 * 1000).toISOString(),
          },
        });
        await sendMail({
          to: user.email,
          subject: 'Memon Phones Password Reset',
          html: `<p>Use this reset token in the Admin Reset form: <strong>${resetToken}</strong> (expires in 30 mins).</p>`,
        });
      }
      res.json({ message: 'If that admin email exists, a reset token has been dispatched.' });
    } catch (err) {
      next(err);
    }
  });

  router.post(
    '/reset-password',
    loginLimiter,
    validateBody(z.object({ token: z.string().min(10), newPassword: z.string().min(8).max(120) })),
    async (req, res, next) => {
      try {
        const user = await Repo.users.findOne({ resetToken: req.body.token });
        if (!user || !user.resetTokenExpires || new Date(user.resetTokenExpires).getTime() < Date.now()) {
          res.status(400).json({ error: 'Invalid or expired reset token.' });
          return;
        }
        const passwordHash = await bcrypt.hash(req.body.newPassword, 12);
        await Repo.users.findByIdAndUpdate(String(user._id), {
          $set: {
            passwordHash,
            mustChangePassword: false,
            resetToken: null,
            resetTokenExpires: null,
            sessions: [],
          },
        });
        res.json({ message: 'Password updated. Please sign in.' });
      } catch (err) {
        next(err);
      }
    }
  );

  router.get('/me', requireAdmin, (req, res) => {
    const user = (req as any).adminUser;
    res.json({
      user: sanitizeAdminUser(user),
      currentSessionId: (req as any).adminSessionId,
    });
  });

  router.post('/logout', requireAdmin, verifyCsrf, async (req, res, next) => {
    try {
      const user = (req as any).adminUser;
      const sid = (req as any).adminSessionId;
      const sessions = (user.sessions || []).filter((s: any) => s.id !== sid);
      await Repo.users.findByIdAndUpdate(String(user._id), { $set: { sessions } });
      clearAdminCookies(req, res);
      res.json({ ok: true });
    } catch (err) {
      next(err);
    }
  });

  router.post('/logout-all', requireAdmin, verifyCsrf, async (req, res, next) => {
    try {
      const user = (req as any).adminUser;
      await Repo.users.findByIdAndUpdate(String(user._id), { $set: { sessions: [] } });
      clearAdminCookies(req, res);
      await logAdminActivity({
        user,
        action: 'LOGOUT_ALL_SESSIONS',
        entity: 'User',
        entityId: String(user._id),
        ip: req.ip,
      });
      res.json({ ok: true });
    } catch (err) {
      next(err);
    }
  });

  router.post(
    '/change-password',
    requireAdmin,
    verifyCsrf,
    validateBody(
      z.object({
        currentPassword: z.string().min(1),
        newPassword: z.string().min(8).max(120),
      })
    ),
    async (req, res, next) => {
      try {
        const user = (req as any).adminUser;
        const ok = await bcrypt.compare(req.body.currentPassword, user.passwordHash);
        if (!ok) {
          res.status(400).json({ error: 'Current password is incorrect.' });
          return;
        }
        const passwordHash = await bcrypt.hash(req.body.newPassword, 12);
        await Repo.users.findByIdAndUpdate(String(user._id), {
          $set: { passwordHash, mustChangePassword: false },
        });
        await logAdminActivity({
          user,
          action: 'CHANGE_PASSWORD',
          entity: 'User',
          entityId: String(user._id),
          ip: req.ip,
        });
        res.json({ ok: true, message: 'Password updated successfully.' });
      } catch (err) {
        next(err);
      }
    }
  );

  router.post('/toggle-2fa', requireAdmin, verifyCsrf, async (req, res, next) => {
    try {
      const user = (req as any).adminUser;
      const nextVal = !Boolean(user.twoFactorEnabled);
      await Repo.users.findByIdAndUpdate(String(user._id), { $set: { twoFactorEnabled: nextVal } });
      await logAdminActivity({
        user,
        action: nextVal ? 'ENABLE_2FA' : 'DISABLE_2FA',
        entity: 'User',
        entityId: String(user._id),
        ip: req.ip,
      });
      res.json({ twoFactorEnabled: nextVal });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
