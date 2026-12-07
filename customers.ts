import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { Repo } from '../config/repo.ts';
import { generateObjectId } from '../config/localStore.ts';
import {
  clearCustomerCookie,
  requireCustomer,
  setCustomerCookie,
  signCustomerToken,
} from '../middleware/auth.ts';
import { loginLimiter } from '../middleware/rateLimiters.ts';
import { validateBody } from '../middleware/validate.ts';

export function createCustomerRouter() {
  const router = Router();

  router.post(
    '/register',
    loginLimiter,
    validateBody(
      z.object({
        name: z.string().min(2).max(80),
        email: z.string().email(),
        phone: z.string().min(7).max(30),
        password: z.string().min(6).max(100),
      })
    ),
    async (req, res, next) => {
      try {
        const email = req.body.email.toLowerCase().trim();
        const existing = await Repo.customers.findOne({ email });
        if (existing && existing.passwordHash) {
          res.status(409).json({ error: 'An account with this email already exists.' });
          return;
        }

        const passwordHash = await bcrypt.hash(req.body.password, 10);
        let customer: any;
        if (existing) {
          customer = await Repo.customers.findByIdAndUpdate(existing._id, {
            $set: { name: req.body.name, phone: req.body.phone, passwordHash },
          });
        } else {
          customer = await Repo.customers.create({
            name: req.body.name,
            email,
            phone: req.body.phone,
            passwordHash,
            addresses: [],
            wishlist: [],
            blocked: false,
            totalOrders: 0,
            totalSpent: 0,
          });
        }

        const token = signCustomerToken({
          sub: String(customer._id),
          email: customer.email,
          type: 'customer',
        });
        setCustomerCookie(req, res, token);

        res.status(201).json({
          token,
          customer: {
            _id: customer._id,
            name: customer.name,
            email: customer.email,
            phone: customer.phone,
            addresses: customer.addresses || [],
            wishlist: customer.wishlist || [],
          },
        });
      } catch (err) {
        next(err);
      }
    }
  );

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
        const customer = await Repo.customers.findOne({ email });
        if (!customer || !customer.passwordHash) {
          res.status(401).json({ error: 'Invalid email or password.' });
          return;
        }
        if (customer.blocked) {
          res.status(403).json({ error: 'This account has been suspended. Please contact support.' });
          return;
        }
        const ok = await bcrypt.compare(req.body.password, customer.passwordHash);
        if (!ok) {
          res.status(401).json({ error: 'Invalid email or password.' });
          return;
        }

        const token = signCustomerToken({
          sub: String(customer._id),
          email: customer.email,
          type: 'customer',
        });
        setCustomerCookie(req, res, token);

        res.json({
          token,
          customer: {
            _id: customer._id,
            name: customer.name,
            email: customer.email,
            phone: customer.phone,
            addresses: customer.addresses || [],
            wishlist: customer.wishlist || [],
          },
        });
      } catch (err) {
        next(err);
      }
    }
  );

  router.post('/logout', (req, res) => {
    clearCustomerCookie(req, res);
    res.json({ ok: true });
  });

  router.get('/me', requireCustomer, async (req, res, next) => {
    try {
      const c = (req as any).customer;
      const orders = await Repo.orders.find(
        {
          $or: [{ customerId: String(c._id) }, { customerEmail: c.email }],
        },
        { sort: { createdAt: -1 } }
      );
      const wishlistProducts =
        Array.isArray(c.wishlist) && c.wishlist.length > 0
          ? await Repo.products.find({ _id: { $in: c.wishlist }, status: 'active' })
          : [];

      res.json({
        customer: {
          _id: c._id,
          name: c.name,
          email: c.email,
          phone: c.phone,
          addresses: c.addresses || [],
          wishlist: c.wishlist || [],
        },
        orders,
        wishlistProducts,
      });
    } catch (err) {
      next(err);
    }
  });

  router.post('/wishlist/:productId', requireCustomer, async (req, res, next) => {
    try {
      const c = (req as any).customer;
      const pid = String(req.params.productId);
      const current = Array.isArray(c.wishlist) ? [...c.wishlist] : [];
      const idx = current.indexOf(pid);
      if (idx >= 0) current.splice(idx, 1);
      else current.push(pid);

      await Repo.customers.findByIdAndUpdate(String(c._id), { $set: { wishlist: current } });
      res.json({ wishlist: current });
    } catch (err) {
      next(err);
    }
  });

  router.post(
    '/addresses',
    requireCustomer,
    validateBody(
      z.object({
        label: z.string().min(1).max(40).default('Home'),
        address: z.string().min(5).max(300),
        city: z.string().min(2).max(80),
        phone: z.string().min(7).max(30),
        isDefault: z.boolean().optional().default(false),
      })
    ),
    async (req, res, next) => {
      try {
        const c = (req as any).customer;
        let addresses = Array.isArray(c.addresses) ? [...c.addresses] : [];
        if (req.body.isDefault) {
          addresses = addresses.map((a: any) => ({ ...a, isDefault: false }));
        }
        addresses.push({ _id: generateObjectId(), ...req.body });
        await Repo.customers.findByIdAndUpdate(String(c._id), { $set: { addresses } });
        res.status(201).json({ addresses });
      } catch (err) {
        next(err);
      }
    }
  );

  router.delete('/addresses/:addressId', requireCustomer, async (req, res, next) => {
    try {
      const c = (req as any).customer;
      const addresses = (c.addresses || []).filter(
        (a: any) => String(a._id) !== String(req.params.addressId)
      );
      await Repo.customers.findByIdAndUpdate(String(c._id), { $set: { addresses } });
      res.json({ addresses });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
