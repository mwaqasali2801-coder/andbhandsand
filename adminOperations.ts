import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { exportDatabaseBackup, Repo, restoreDatabaseBackup } from '../config/repo.ts';
import { requireAdmin, requireOwner, verifyCsrf } from '../middleware/auth.ts';
import { validateBody } from '../middleware/validate.ts';
import { seedDemoCatalog } from '../scripts/seedData.ts';
import { logAdminActivity, logStockChange } from '../utils/activity.ts';
import { toCsv } from '../utils/csv.ts';

export function createAdminOperationsRouter(emitToAdmins: (event: string, data: any) => void) {
  const router = Router();
  router.use(requireAdmin, verifyCsrf);

  // ---------------- DASHBOARD ----------------
  router.get('/dashboard', async (req, res, next) => {
    try {
      const range = String(req.query.range || '30d');
      const [orders, customers, products] = await Promise.all([
        Repo.orders.find({}, { sort: { createdAt: -1 } }),
        Repo.customers.find({}),
        Repo.products.find({}),
      ]);

      const validOrders = orders.filter((o) => !['Cancelled', 'Returned'].includes(o.status));
      const totalSales = validOrders.reduce((s, o) => s + Number(o.total || 0), 0);
      const pendingOrders = orders.filter((o) => o.status === 'Pending').length;
      const lowStockProducts = products.filter(
        (p) => Number(p.stock) <= Number(p.lowStockThreshold ?? 5)
      );

      // Revenue series
      const buckets: Record<string, number> = {};
      const now = new Date();
      if (range === '12m') {
        for (let i = 11; i >= 0; i--) {
          const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
          const key = d.toLocaleDateString('en-US', { month: 'short', year: '2-digit' });
          buckets[key] = 0;
        }
        for (const o of validOrders) {
          const d = new Date(o.createdAt);
          const key = d.toLocaleDateString('en-US', { month: 'short', year: '2-digit' });
          if (key in buckets) buckets[key] += Number(o.total || 0);
        }
      } else {
        const days = range === '7d' ? 7 : 30;
        for (let i = days - 1; i >= 0; i--) {
          const d = new Date(Date.now() - i * 86400000);
          const key = d.toISOString().slice(5, 10);
          buckets[key] = 0;
        }
        for (const o of validOrders) {
          const key = new Date(o.createdAt).toISOString().slice(5, 10);
          if (key in buckets) buckets[key] += Number(o.total || 0);
        }
      }

      const statusCounts: Record<string, number> = {};
      for (const o of orders) {
        statusCounts[o.status] = (statusCounts[o.status] || 0) + 1;
      }

      const topSelling = [...products]
        .sort((a, b) => Number(b.soldCount || 0) - Number(a.soldCount || 0))
        .slice(0, 5);

      res.json({
        kpis: {
          totalSales,
          totalOrders: orders.length,
          totalCustomers: customers.length,
          totalProducts: products.length,
          lowStockCount: lowStockProducts.length,
          pendingOrders,
        },
        revenueSeries: {
          labels: Object.keys(buckets),
          values: Object.values(buckets),
        },
        statusCounts,
        topSelling,
        recentOrders: orders.slice(0, 8),
        lowStockAlerts: lowStockProducts.slice(0, 8),
      });
    } catch (err) {
      next(err);
    }
  });

  // ---------------- ORDERS ----------------
  router.get('/orders', async (req, res, next) => {
    try {
      const { status, paymentMethod, dateFrom, dateTo, q, page = '1', limit = '25' } =
        req.query as Record<string, string>;
      let orders = await Repo.orders.find({}, { sort: { createdAt: -1 } });

      if (status) orders = orders.filter((o) => o.status === status);
      if (paymentMethod) orders = orders.filter((o) => o.paymentMethod === paymentMethod);
      if (dateFrom) {
        const from = new Date(dateFrom).getTime();
        orders = orders.filter((o) => new Date(o.createdAt).getTime() >= from);
      }
      if (dateTo) {
        const to = new Date(dateTo).getTime() + 86400000;
        orders = orders.filter((o) => new Date(o.createdAt).getTime() <= to);
      }
      if (q && q.trim()) {
        const term = q.trim().toLowerCase();
        orders = orders.filter(
          (o) =>
            String(o.orderId).toLowerCase().includes(term) ||
            String(o.customerName).toLowerCase().includes(term) ||
            String(o.customerPhone).toLowerCase().includes(term) ||
            String(o.city).toLowerCase().includes(term)
        );
      }

      const pageNum = Math.max(1, Number(page) || 1);
      const limitNum = Math.min(100, Math.max(1, Number(limit) || 25));
      const total = orders.length;
      const items = orders.slice((pageNum - 1) * limitNum, pageNum * limitNum);

      res.json({
        items,
        pagination: { page: pageNum, limit: limitNum, total, pages: Math.max(1, Math.ceil(total / limitNum)) },
      });
    } catch (err) {
      next(err);
    }
  });

  router.get('/orders/export', async (_req, res, next) => {
    try {
      const orders = await Repo.orders.find({}, { sort: { createdAt: -1 } });
      const csv = toCsv(
        ['Order ID', 'Date', 'Customer', 'Phone', 'City', 'Items', 'Total (PKR)', 'Payment', 'Pay Status', 'Status', 'Tracking'],
        orders.map((o) => [
          o.orderId,
          new Date(o.createdAt).toISOString().slice(0, 10),
          o.customerName,
          o.customerPhone,
          o.city,
          (o.items || []).map((i: any) => `${i.title} x${i.qty}`).join('; '),
          o.total,
          o.paymentMethod,
          o.paymentStatus,
          o.status,
          o.trackingNumber || '',
        ])
      );
      res.setHeader('Content-Type', 'text/csv');
      res.setHeader('Content-Disposition', 'attachment; filename="memon-orders.csv"');
      res.send(csv);
    } catch (err) {
      next(err);
    }
  });

  router.get('/orders/:id', async (req, res, next) => {
    try {
      const order = await Repo.orders.findById(req.params.id);
      if (!order) {
        res.status(404).json({ error: 'Order not found.' });
        return;
      }
      res.json({ order });
    } catch (err) {
      next(err);
    }
  });

  router.put(
    '/orders/:id/status',
    validateBody(
      z.object({
        status: z.enum(['Pending', 'Confirmed', 'Packed', 'Shipped', 'Delivered', 'Cancelled', 'Returned']),
        note: z.string().optional().default(''),
      })
    ),
    async (req, res, next) => {
      try {
        const order = await Repo.orders.findById(req.params.id);
        if (!order) {
          res.status(404).json({ error: 'Order not found.' });
          return;
        }
        const prevStatus = order.status;
        const nextStatus = req.body.status;

        const restockStatuses = new Set(['Cancelled', 'Returned']);
        if (!restockStatuses.has(prevStatus) && restockStatuses.has(nextStatus)) {
          // Restore stock atomically
          for (const item of order.items || []) {
            const p = await Repo.products.findById(item.productId);
            if (!p) continue;
            if (item.variantId && Array.isArray(p.variants)) {
              const nextVariants = p.variants.map((v: any) =>
                String(v._id) === String(item.variantId)
                  ? { ...v, stock: Number(v.stock || 0) + Number(item.qty) }
                  : v
              );
              await Repo.products.findByIdAndUpdate(String(p._id), {
                $set: { variants: nextVariants, stock: Number(p.stock || 0) + Number(item.qty) },
                $inc: { soldCount: -Number(item.qty) },
              });
            } else {
              await Repo.products.findByIdAndUpdate(String(p._id), {
                $inc: { stock: Number(item.qty), soldCount: -Number(item.qty) },
              });
            }
            await logStockChange({
              productId: String(p._id),
              productTitle: p.title,
              variantLabel: item.variantLabel,
              previousStock: Number(p.stock || 0),
              change: Number(item.qty),
              newStock: Number(p.stock || 0) + Number(item.qty),
              reason: `Order ${order.orderId} ${nextStatus}`,
              orderId: order.orderId,
              by: (req as any).adminUser?.name,
            });
          }
        }

        const history = Array.isArray(order.statusHistory) ? [...order.statusHistory] : [];
        history.push({
          status: nextStatus,
          note: req.body.note || `Status updated to ${nextStatus}`,
          at: new Date().toISOString(),
          by: (req as any).adminUser?.name || 'Admin',
        });

        const updated = await Repo.orders.findByIdAndUpdate(req.params.id, {
          $set: { status: nextStatus, statusHistory: history },
        });

        await logAdminActivity({
          user: (req as any).adminUser,
          action: 'UPDATE_ORDER_STATUS',
          entity: 'Order',
          entityId: order.orderId,
          details: `${prevStatus} -> ${nextStatus}`,
          ip: req.ip,
        });

        emitToAdmins('order:updated', updated);
        res.json({ order: updated });
      } catch (err) {
        next(err);
      }
    }
  );

  router.put(
    '/orders/:id/payment',
    validateBody(z.object({ paymentStatus: z.enum(['Pending', 'Paid', 'Refunded']) })),
    async (req, res, next) => {
      try {
        const updated = await Repo.orders.findByIdAndUpdate(req.params.id, {
          $set: { paymentStatus: req.body.paymentStatus },
        });
        await logAdminActivity({
          user: (req as any).adminUser,
          action: 'UPDATE_ORDER_PAYMENT',
          entity: 'Order',
          entityId: updated?.orderId || req.params.id,
          details: `Payment marked ${req.body.paymentStatus}`,
          ip: req.ip,
        });
        emitToAdmins('order:updated', updated);
        res.json({ order: updated });
      } catch (err) {
        next(err);
      }
    }
  );

  router.put(
    '/orders/:id/tracking',
    validateBody(z.object({ trackingNumber: z.string().max(100) })),
    async (req, res, next) => {
      try {
        const updated = await Repo.orders.findByIdAndUpdate(req.params.id, {
          $set: { trackingNumber: req.body.trackingNumber },
        });
        res.json({ order: updated });
      } catch (err) {
        next(err);
      }
    }
  );

  router.put(
    '/orders/:id/notes',
    validateBody(z.object({ adminNotes: z.string().max(1000) })),
    async (req, res, next) => {
      try {
        const updated = await Repo.orders.findByIdAndUpdate(req.params.id, {
          $set: { adminNotes: req.body.adminNotes },
        });
        res.json({ order: updated });
      } catch (err) {
        next(err);
      }
    }
  );

  // ---------------- CUSTOMERS ----------------
  router.get('/customers', async (req, res, next) => {
    try {
      const q = String(req.query.q || '').trim().toLowerCase();
      let items = await Repo.customers.find({}, { sort: { createdAt: -1 } });
      if (q) {
        items = items.filter(
          (c) =>
            String(c.name).toLowerCase().includes(q) ||
            String(c.email).toLowerCase().includes(q) ||
            String(c.phone).toLowerCase().includes(q)
        );
      }
      res.json({
        items: items.map(({ passwordHash: _ph, ...rest }) => rest),
      });
    } catch (err) {
      next(err);
    }
  });

  router.get('/customers/export', async (_req, res, next) => {
    try {
      const customers = await Repo.customers.find({}, { sort: { createdAt: -1 } });
      const csv = toCsv(
        ['Name', 'Email', 'Phone', 'Orders', 'Total Spent (PKR)', 'Status'],
        customers.map((c) => [
          c.name,
          c.email,
          c.phone,
          c.totalOrders || 0,
          c.totalSpent || 0,
          c.blocked ? 'Blocked' : 'Active',
        ])
      );
      res.setHeader('Content-Type', 'text/csv');
      res.setHeader('Content-Disposition', 'attachment; filename="memon-customers.csv"');
      res.send(csv);
    } catch (err) {
      next(err);
    }
  });

  router.get('/customers/:id', async (req, res, next) => {
    try {
      const customer = await Repo.customers.findById(req.params.id);
      if (!customer) {
        res.status(404).json({ error: 'Customer not found.' });
        return;
      }
      const orders = await Repo.orders.find(
        {
          $or: [{ customerId: String(customer._id) }, { customerEmail: customer.email }],
        },
        { sort: { createdAt: -1 } }
      );
      const { passwordHash: _ph, ...safe } = customer;
      res.json({ customer: safe, orders });
    } catch (err) {
      next(err);
    }
  });

  router.put('/customers/:id/block', async (req, res, next) => {
    try {
      const existing = await Repo.customers.findById(req.params.id);
      if (!existing) {
        res.status(404).json({ error: 'Customer not found.' });
        return;
      }
      const blocked = !Boolean(existing.blocked);
      const updated = await Repo.customers.findByIdAndUpdate(req.params.id, { $set: { blocked } });
      await logAdminActivity({
        user: (req as any).adminUser,
        action: blocked ? 'BLOCK_CUSTOMER' : 'UNBLOCK_CUSTOMER',
        entity: 'Customer',
        entityId: String(existing._id),
        details: existing.email,
        ip: req.ip,
      });
      res.json({ customer: updated });
    } catch (err) {
      next(err);
    }
  });

  // ---------------- SUBSCRIBERS & MESSAGES ----------------
  router.get('/subscribers', async (_req, res, next) => {
    try {
      const items = await Repo.subscribers.find({}, { sort: { createdAt: -1 } });
      res.json({ items });
    } catch (err) {
      next(err);
    }
  });

  router.get('/subscribers/export', async (_req, res, next) => {
    try {
      const subs = await Repo.subscribers.find({}, { sort: { createdAt: -1 } });
      const csv = toCsv(
        ['Email', 'Subscribed At'],
        subs.map((s) => [s.email, s.createdAt])
      );
      res.setHeader('Content-Type', 'text/csv');
      res.setHeader('Content-Disposition', 'attachment; filename="memon-subscribers.csv"');
      res.send(csv);
    } catch (err) {
      next(err);
    }
  });

  router.delete('/subscribers/:id', async (req, res, next) => {
    try {
      await Repo.subscribers.deleteOne({ _id: req.params.id });
      res.json({ ok: true });
    } catch (err) {
      next(err);
    }
  });

  router.get('/messages', async (_req, res, next) => {
    try {
      const items = await Repo.messages.find({}, { sort: { createdAt: -1 } });
      res.json({ items });
    } catch (err) {
      next(err);
    }
  });

  router.put('/messages/:id/read', async (req, res, next) => {
    try {
      const existing = await Repo.messages.findById(req.params.id);
      if (!existing) {
        res.status(404).json({ error: 'Message not found.' });
        return;
      }
      const nextRead = req.body?.read !== undefined ? Boolean(req.body.read) : !Boolean(existing.read);
      const updated = await Repo.messages.findByIdAndUpdate(req.params.id, { $set: { read: nextRead } });
      res.json({ message: updated });
    } catch (err) {
      next(err);
    }
  });

  router.delete('/messages/:id', async (req, res, next) => {
    try {
      await Repo.messages.deleteOne({ _id: req.params.id });
      res.json({ ok: true });
    } catch (err) {
      next(err);
    }
  });

  // ---------------- REPORTS (OWNER ONLY) ----------------
  router.get('/reports', requireOwner, async (req, res, next) => {
    try {
      const { dateFrom, dateTo } = req.query as Record<string, string>;
      let orders = await Repo.orders.find({}, { sort: { createdAt: -1 } });
      orders = orders.filter((o) => !['Cancelled', 'Returned'].includes(o.status));

      if (dateFrom) {
        const from = new Date(dateFrom).getTime();
        orders = orders.filter((o) => new Date(o.createdAt).getTime() >= from);
      }
      if (dateTo) {
        const to = new Date(dateTo).getTime() + 86400000;
        orders = orders.filter((o) => new Date(o.createdAt).getTime() <= to);
      }

      const products = await Repo.products.find({});
      const productMap = Object.fromEntries(products.map((p) => [String(p._id), p]));

      let revenue = 0;
      let cost = 0;
      const byProduct: Record<string, { title: string; qty: number; revenue: number; profit: number }> = {};
      const byBrand: Record<string, { brand: string; qty: number; revenue: number; profit: number }> = {};
      const byPayment: Record<string, { method: string; count: number; total: number }> = {};

      for (const o of orders) {
        revenue += Number(o.total || 0);
        const pm = o.paymentMethod || 'COD';
        if (!byPayment[pm]) byPayment[pm] = { method: pm, count: 0, total: 0 };
        byPayment[pm].count += 1;
        byPayment[pm].total += Number(o.total || 0);

        for (const item of o.items || []) {
          const itemRev = Number(item.price || 0) * Number(item.qty || 1);
          const itemCost = Number(item.costPrice || Math.round(item.price * 0.82)) * Number(item.qty || 1);
          cost += itemCost;
          const profit = itemRev - itemCost;

          if (!byProduct[item.productId]) {
            byProduct[item.productId] = { title: item.title, qty: 0, revenue: 0, profit: 0 };
          }
          byProduct[item.productId].qty += Number(item.qty || 1);
          byProduct[item.productId].revenue += itemRev;
          byProduct[item.productId].profit += profit;

          const brandName = productMap[item.productId]?.brandName || 'Other';
          if (!byBrand[brandName]) {
            byBrand[brandName] = { brand: brandName, qty: 0, revenue: 0, profit: 0 };
          }
          byBrand[brandName].qty += Number(item.qty || 1);
          byBrand[brandName].revenue += itemRev;
          byBrand[brandName].profit += profit;
        }
      }

      res.json({
        summary: {
          orderCount: orders.length,
          revenue,
          cost,
          profit: revenue - cost,
          marginPercent: revenue > 0 ? Number((((revenue - cost) / revenue) * 100).toFixed(1)) : 0,
        },
        byProduct: Object.values(byProduct).sort((a, b) => b.revenue - a.revenue),
        byBrand: Object.values(byBrand).sort((a, b) => b.revenue - a.revenue),
        byPayment: Object.values(byPayment),
      });
    } catch (err) {
      next(err);
    }
  });

  router.get('/reports/export', requireOwner, async (_req, res, next) => {
    try {
      const orders = await Repo.orders.find({}, { sort: { createdAt: -1 } });
      const valid = orders.filter((o) => !['Cancelled', 'Returned'].includes(o.status));
      const csv = toCsv(
        ['Order ID', 'Date', 'Customer', 'City', 'Payment', 'Subtotal', 'Discount', 'Shipping', 'Total', 'Estimated Cost', 'Net Profit'],
        valid.map((o) => {
          const estCost = (o.items || []).reduce(
            (s: number, i: any) => s + Number(i.costPrice || Math.round(i.price * 0.82)) * Number(i.qty || 1),
            0
          );
          return [
            o.orderId,
            new Date(o.createdAt).toISOString().slice(0, 10),
            o.customerName,
            o.city,
            o.paymentMethod,
            o.subtotal,
            o.discount,
            o.shippingCost,
            o.total,
            estCost,
            Number(o.total) - estCost,
          ];
        })
      );
      res.setHeader('Content-Type', 'text/csv');
      res.setHeader('Content-Disposition', 'attachment; filename="memon-sales-profit-report.csv"');
      res.send(csv);
    } catch (err) {
      next(err);
    }
  });

  // ---------------- SETTINGS, STAFF & BACKUP (OWNER ONLY) ----------------
  router.get('/settings', requireOwner, async (_req, res, next) => {
    try {
      const settings = await Repo.settings.findOne({ key: 'store' });
      const users = await Repo.users.find({}, { sort: { createdAt: 1 } });
      res.json({
        settings,
        staff: users.map(({ passwordHash: _ph, twoFactorCode: _tc, resetToken: _rt, ...u }) => u),
      });
    } catch (err) {
      next(err);
    }
  });

  router.put('/settings', requireOwner, async (req, res, next) => {
    try {
      const allowed = { ...req.body };
      delete allowed._id;
      delete allowed.key;
      const updated = await Repo.settings.findOneAndUpdate(
        { key: 'store' },
        { $set: allowed },
        { new: true, upsert: true }
      );
      await logAdminActivity({
        user: (req as any).adminUser,
        action: 'UPDATE_SETTINGS',
        entity: 'Setting',
        details: 'Updated store settings',
        ip: req.ip,
      });
      res.json({ settings: updated });
    } catch (err) {
      next(err);
    }
  });

  router.post(
    '/staff',
    requireOwner,
    validateBody(
      z.object({
        name: z.string().min(2).max(80),
        email: z.string().email(),
        password: z.string().min(8).max(120),
        role: z.enum(['staff', 'owner']).default('staff'),
      })
    ),
    async (req, res, next) => {
      try {
        const email = req.body.email.toLowerCase().trim();
        const exists = await Repo.users.findOne({ email });
        if (exists) {
          res.status(409).json({ error: 'A staff account with this email already exists.' });
          return;
        }
        const passwordHash = await bcrypt.hash(req.body.password, 12);
        const created = await Repo.users.create({
          name: req.body.name.trim(),
          email,
          passwordHash,
          role: req.body.role,
          mustChangePassword: true,
          twoFactorEnabled: false,
          failedAttempts: 0,
          sessions: [],
          active: true,
        });
        await logAdminActivity({
          user: (req as any).adminUser,
          action: 'ADD_STAFF',
          entity: 'User',
          entityId: String(created._id),
          details: `${created.email} (${created.role})`,
          ip: req.ip,
        });
        const { passwordHash: _ph, ...safe } = created;
        res.status(201).json({ staff: safe });
      } catch (err) {
        next(err);
      }
    }
  );

  router.delete('/staff/:id', requireOwner, async (req, res, next) => {
    try {
      const currentAdmin = (req as any).adminUser;
      if (String(currentAdmin._id) === String(req.params.id)) {
        res.status(400).json({ error: 'You cannot remove your own active account.' });
        return;
      }
      await Repo.users.deleteOne({ _id: req.params.id });
      await logAdminActivity({
        user: currentAdmin,
        action: 'REMOVE_STAFF',
        entity: 'User',
        entityId: req.params.id,
        ip: req.ip,
      });
      res.json({ ok: true });
    } catch (err) {
      next(err);
    }
  });

  router.get('/backup', requireOwner, async (req, res, next) => {
    try {
      const data = await exportDatabaseBackup();
      // Strip sensitive password hashes from users export
      if (Array.isArray(data.users)) {
        data.users = data.users.map(({ passwordHash: _ph, ...rest }) => rest);
      }
      await logAdminActivity({
        user: (req as any).adminUser,
        action: 'EXPORT_BACKUP',
        entity: 'System',
        ip: req.ip,
      });
      res.setHeader('Content-Type', 'application/json');
      res.setHeader('Content-Disposition', 'attachment; filename="memon-phones-backup.json"');
      res.send(JSON.stringify(data, null, 2));
    } catch (err) {
      next(err);
    }
  });

  router.post('/restore', requireOwner, async (req, res, next) => {
    try {
      const snapshot = req.body;
      if (!snapshot || typeof snapshot !== 'object') {
        res.status(400).json({ error: 'Invalid backup JSON payload.' });
        return;
      }
      // Preserve current admin users if backup stripped hashes
      const existingUsers = await Repo.users.find({});
      await restoreDatabaseBackup({ ...snapshot, users: existingUsers });
      await logAdminActivity({
        user: (req as any).adminUser,
        action: 'RESTORE_BACKUP',
        entity: 'System',
        ip: req.ip,
      });
      res.json({ ok: true, message: 'Database restored from backup.' });
    } catch (err) {
      next(err);
    }
  });

  router.post('/reset-demo', requireOwner, async (req, res, next) => {
    try {
      await seedDemoCatalog(true);
      await logAdminActivity({
        user: (req as any).adminUser,
        action: 'RESET_DEMO_DATA',
        entity: 'System',
        ip: req.ip,
      });
      res.json({ ok: true, message: 'Demo catalog and sample orders restored.' });
    } catch (err) {
      next(err);
    }
  });

  // ---------------- ACTIVITY LOGS ----------------
  router.get('/activity-logs', requireOwner, async (_req, res, next) => {
    try {
      const items = await Repo.activityLogs.find({}, { sort: { createdAt: -1 }, limit: 150 });
      res.json({ items });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
