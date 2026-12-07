import { Router } from 'express';
import { z } from 'zod';
import { Repo } from '../config/repo.ts';
import { optionalCustomer } from '../middleware/auth.ts';
import { orderLimiter } from '../middleware/rateLimiters.ts';
import { validateBody } from '../middleware/validate.ts';
import { calculateOrderPricing, validateCouponForSubtotal } from '../utils/pricing.ts';
import { generateNextOrderId } from '../utils/orderId.ts';
import { logStockChange } from '../utils/activity.ts';
import { sendOrderConfirmationEmail } from '../utils/mailer.ts';

export function createPublicRouter(emitToAdmins: (event: string, data: any) => void) {
  const router = Router();

  // GET /api/products
  router.get('/products', async (req, res, next) => {
    try {
      const {
        brand,
        category,
        priceMin,
        priceMax,
        ram,
        storage,
        condition,
        availability,
        sort = 'featured',
        q,
        featured,
        trending,
        newArrival,
        page = '1',
        limit = '24',
      } = req.query as Record<string, string>;

      let products = await Repo.products.find({ status: 'active' });

      if (brand) {
        const brandList = brand.split(',').map((b) => b.trim().toLowerCase());
        products = products.filter(
          (p) =>
            brandList.includes(String(p.brandName || '').toLowerCase()) ||
            brandList.includes(String(p.brandId || '').toLowerCase())
        );
      }

      if (category) {
        const catLower = category.trim().toLowerCase();
        const cats = await Repo.categories.find({});
        const matchedCat = cats.find(
          (c) => String(c.slug).toLowerCase() === catLower || String(c.name).toLowerCase() === catLower
        );
        products = products.filter(
          (p) =>
            String(p.categoryName || '').toLowerCase() === catLower ||
            (matchedCat && String(p.categoryId) === String(matchedCat._id))
        );
      }

      if (priceMin !== undefined && priceMin !== '') {
        const min = Number(priceMin);
        if (!isNaN(min)) products = products.filter((p) => Number(p.price) >= min);
      }
      if (priceMax !== undefined && priceMax !== '') {
        const max = Number(priceMax);
        if (!isNaN(max)) products = products.filter((p) => Number(p.price) <= max);
      }

      if (ram) {
        const ramLower = ram.trim().toLowerCase();
        products = products.filter(
          (p) =>
            String(p.specs?.ram || '').toLowerCase() === ramLower ||
            (Array.isArray(p.variants) &&
              p.variants.some((v: any) => String(v.ram || '').toLowerCase() === ramLower))
        );
      }

      if (storage) {
        const stLower = storage.trim().toLowerCase();
        products = products.filter(
          (p) =>
            String(p.specs?.storage || '').toLowerCase() === stLower ||
            (Array.isArray(p.variants) &&
              p.variants.some((v: any) => String(v.storage || '').toLowerCase() === stLower))
        );
      }

      if (condition) {
        const condList = condition.split(',').map((c) => c.trim().toLowerCase());
        products = products.filter((p) => condList.includes(String(p.condition || '').toLowerCase()));
      }

      if (availability === 'in_stock') {
        products = products.filter((p) => Number(p.stock) > 0);
      } else if (availability === 'out_of_stock') {
        products = products.filter((p) => Number(p.stock) <= 0);
      }

      if (featured === 'true') products = products.filter((p) => Boolean(p.featured));
      if (trending === 'true') products = products.filter((p) => Boolean(p.trending));
      if (newArrival === 'true') products = products.filter((p) => Boolean(p.isNewArrival));

      if (q && q.trim()) {
        const term = q.trim().toLowerCase();
        products = products.filter(
          (p) =>
            String(p.title || '').toLowerCase().includes(term) ||
            String(p.brandName || '').toLowerCase().includes(term) ||
            String(p.categoryName || '').toLowerCase().includes(term) ||
            String(p.description || '').toLowerCase().includes(term) ||
            (Array.isArray(p.tags) && p.tags.some((t: string) => t.toLowerCase().includes(term)))
        );
      }

      products.sort((a, b) => {
        if (sort === 'price_asc') return Number(a.price) - Number(b.price);
        if (sort === 'price_desc') return Number(b.price) - Number(a.price);
        if (sort === 'newest') return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
        if (sort === 'best_selling') return Number(b.soldCount || 0) - Number(a.soldCount || 0);
        return (Number(b.featured) - Number(a.featured)) || (Number(b.trending) - Number(a.trending));
      });

      const pageNum = Math.max(1, Number(page) || 1);
      const limitNum = Math.min(60, Math.max(1, Number(limit) || 24));
      const total = products.length;
      const start = (pageNum - 1) * limitNum;
      const items = products.slice(start, start + limitNum);

      res.json({
        items,
        pagination: {
          page: pageNum,
          limit: limitNum,
          total,
          pages: Math.max(1, Math.ceil(total / limitNum)),
        },
      });
    } catch (err) {
      next(err);
    }
  });

  // GET /api/products/:slug
  router.get('/products/:slug', async (req, res, next) => {
    try {
      const slug = req.params.slug;
      let product = await Repo.products.findOne({ slug, status: 'active' });
      if (!product) {
        product = await Repo.products.findById(slug);
      }
      if (!product || product.status !== 'active') {
        res.status(404).json({ error: 'Product not found.' });
        return;
      }

      const reviews = await Repo.reviews.find(
        { productId: String(product._id), status: 'approved' },
        { sort: { createdAt: -1 } }
      );

      const settings = await Repo.settings.findOne({ key: 'store' });
      const deal = settings?.dealOfTheDay;
      let dealPrice: number | null = null;
      if (
        deal?.active &&
        String(deal.productId) === String(product._id) &&
        (!deal.endsAt || new Date(deal.endsAt).getTime() > Date.now())
      ) {
        dealPrice = Number(deal.dealPrice);
      }

      res.json({ product, reviews, dealPrice });
    } catch (err) {
      next(err);
    }
  });

  // GET /api/products/:id/related
  router.get('/products/:id/related', async (req, res, next) => {
    try {
      const product = await Repo.products.findById(req.params.id);
      if (!product) {
        res.json({ items: [] });
        return;
      }
      const all = await Repo.products.find({ status: 'active' });
      const related = all
        .filter((p) => String(p._id) !== String(product._id))
        .sort((a, b) => {
          const aScore =
            (a.brandName === product.brandName ? 2 : 0) +
            (a.categoryName === product.categoryName ? 1 : 0);
          const bScore =
            (b.brandName === product.brandName ? 2 : 0) +
            (b.categoryName === product.categoryName ? 1 : 0);
          return bScore - aScore;
        })
        .slice(0, 4);

      res.json({ items: related });
    } catch (err) {
      next(err);
    }
  });

  // GET /api/categories
  router.get('/categories', async (_req, res, next) => {
    try {
      const items = await Repo.categories.find({ active: true }, { sort: { order: 1 } });
      res.json({ items });
    } catch (err) {
      next(err);
    }
  });

  // GET /api/brands
  router.get('/brands', async (_req, res, next) => {
    try {
      const items = await Repo.brands.find({ active: true }, { sort: { order: 1 } });
      res.json({ items });
    } catch (err) {
      next(err);
    }
  });

  // GET /api/content
  router.get('/content', async (_req, res, next) => {
    try {
      const [banners, settings] = await Promise.all([
        Repo.banners.find({ active: true }, { sort: { order: 1 } }),
        Repo.settings.findOne({ key: 'store' }),
      ]);

      let dealProduct: any = null;
      const deal = settings?.dealOfTheDay;
      if (deal?.active && deal?.productId) {
        dealProduct = await Repo.products.findById(deal.productId);
      }

      res.json({
        heroSlides: banners.filter((b) => b.type === 'hero'),
        collections: banners.filter((b) => b.type === 'collection'),
        testimonials: banners.filter((b) => b.type === 'testimonial'),
        gallery: banners.filter((b) => b.type === 'gallery'),
        announcementMessages: settings?.announcementMessages || [],
        marqueePrimary: settings?.marqueePrimary || [],
        marqueeSecondary: settings?.marqueeSecondary || [],
        dealOfTheDay: deal?.active && dealProduct ? { ...deal, product: dealProduct } : null,
      });
    } catch (err) {
      next(err);
    }
  });

  // GET /api/settings/public
  router.get('/settings/public', async (_req, res, next) => {
    try {
      const s = (await Repo.settings.findOne({ key: 'store' })) || {};
      res.json({
        storeName: s.storeName || 'Memon Phones',
        tagline: s.tagline || '',
        phone: s.phone || '',
        whatsapp: s.whatsapp || '923001234567',
        email: s.email || '',
        address: s.address || '',
        social: s.social || {},
        currency: s.currency || 'PKR',
        taxRate: s.taxRate || 0,
        shippingFlat: s.shippingFlat ?? 350,
        freeShippingThreshold: s.freeShippingThreshold ?? 50000,
        cityRates: s.cityRates || [],
        paymentMethods: s.paymentMethods || { cod: true, bankTransfer: true, easypaisaJazzcash: true, whatsapp: true },
        bankDetails: s.bankDetails || '',
        mobileWalletDetails: s.mobileWalletDetails || '',
        accentColor: s.accentColor || '#16A34A',
      });
    } catch (err) {
      next(err);
    }
  });

  // GET /api/search
  router.get('/search', async (req, res, next) => {
    try {
      const q = String(req.query.q || '').trim().toLowerCase();
      if (!q) {
        const trending = await Repo.products.find({ status: 'active', trending: true }, { limit: 5 });
        res.json({ items: trending });
        return;
      }
      const all = await Repo.products.find({ status: 'active' });
      const matched = all
        .filter(
          (p) =>
            String(p.title || '').toLowerCase().includes(q) ||
            String(p.brandName || '').toLowerCase().includes(q) ||
            String(p.categoryName || '').toLowerCase().includes(q) ||
            (Array.isArray(p.tags) && p.tags.some((t: string) => t.toLowerCase().includes(q)))
        )
        .slice(0, 8);
      res.json({ items: matched });
    } catch (err) {
      next(err);
    }
  });

  // POST /api/coupons/validate
  router.post(
    '/coupons/validate',
    validateBody(
      z.object({
        code: z.string().min(1).max(40),
        subtotal: z.number().min(0),
        customerKey: z.string().optional().default(''),
      })
    ),
    async (req, res, next) => {
      try {
        const { code, subtotal, customerKey } = req.body;
        const result = await validateCouponForSubtotal(code, subtotal, customerKey);
        if (!result.valid) {
          res.status(400).json({ error: result.message || 'Invalid coupon' });
          return;
        }
        res.json({
          valid: true,
          code: result.coupon.code,
          type: result.coupon.type,
          value: result.coupon.value,
          discount: result.discount,
        });
      } catch (err) {
        next(err);
      }
    }
  );

  // POST /api/orders
  const createOrderSchema = z.object({
    customerName: z.string().min(2).max(120),
    customerEmail: z.string().email().optional().or(z.literal('')).default(''),
    customerPhone: z.string().min(7).max(30),
    address: z.string().min(5).max(300),
    city: z.string().min(2).max(80),
    notes: z.string().max(500).optional().default(''),
    paymentMethod: z.enum(['COD', 'Bank Transfer', 'Easypaisa/JazzCash', 'WhatsApp']).default('COD'),
    couponCode: z.string().max(40).optional().default(''),
    items: z
      .array(
        z.object({
          productId: z.string().min(1),
          variantId: z.string().optional(),
          qty: z.number().int().min(1).max(20),
        })
      )
      .min(1),
  });

  router.post('/orders', orderLimiter, optionalCustomer, validateBody(createOrderSchema), async (req, res, next) => {
    const decremented: { productId: string; variantId: string; qty: number }[] = [];
    try {
      const body = req.body;
      const loggedCustomer = (req as any).customer;
      const customerKey = (body.customerEmail || body.customerPhone || '').toLowerCase().trim();

      const pricing = await calculateOrderPricing({
        items: body.items,
        city: body.city,
        couponCode: body.couponCode,
        customerKey,
      });

      const orderId = await generateNextOrderId();

      // Atomically decrement stock for each item (and rollback on failure)
      for (const item of pricing.items) {
        const currentProduct = await Repo.products.findById(item.productId);
        if (!currentProduct) throw new Error(`Product ${item.title} not found.`);

        if (item.variantId) {
          const updated = await Repo.products.findOneAndUpdate(
            {
              _id: item.productId,
              variants: { $elemMatch: { _id: item.variantId, stock: { $gte: item.qty } } },
            },
            {
              $inc: {
                'variants.$.stock': -item.qty,
                stock: -item.qty,
                soldCount: item.qty,
              },
            },
            { new: true }
          );

          if (!updated) {
            // Local fallback atomic variant update
            const variant = (currentProduct.variants || []).find(
              (v: any) => String(v._id) === String(item.variantId)
            );
            if (!variant || Number(variant.stock) < item.qty) {
              throw new Error(`Insufficient stock for ${item.title} (${item.variantLabel}).`);
            }
            const nextVariants = currentProduct.variants.map((v: any) =>
              String(v._id) === String(item.variantId)
                ? { ...v, stock: Number(v.stock) - item.qty }
                : v
            );
            const nextTotalStock = Math.max(0, Number(currentProduct.stock) - item.qty);
            await Repo.products.findByIdAndUpdate(item.productId, {
              $set: { variants: nextVariants, stock: nextTotalStock },
              $inc: { soldCount: item.qty },
            });
          }
        } else {
          const updated = await Repo.products.findOneAndUpdate(
            { _id: item.productId, stock: { $gte: item.qty } },
            { $inc: { stock: -item.qty, soldCount: item.qty } },
            { new: true }
          );
          if (!updated) {
            throw new Error(`Insufficient stock for ${item.title}.`);
          }
        }

        decremented.push({ productId: item.productId, variantId: item.variantId, qty: item.qty });
        await logStockChange({
          productId: item.productId,
          productTitle: item.title,
          variantLabel: item.variantLabel,
          previousStock: Number(currentProduct.stock),
          change: -item.qty,
          newStock: Math.max(0, Number(currentProduct.stock) - item.qty),
          reason: `Order ${orderId}`,
          orderId,
          by: body.customerName,
        });
      }

      // Increment coupon usage if applied
      if (pricing.couponDoc) {
        const usedBy = Array.isArray(pricing.couponDoc.usedBy) ? [...pricing.couponDoc.usedBy] : [];
        const existingEntry = usedBy.find((u: any) => u.key === customerKey);
        if (existingEntry) existingEntry.count += 1;
        else if (customerKey) usedBy.push({ key: customerKey, count: 1 });

        await Repo.coupons.findByIdAndUpdate(pricing.couponDoc._id, {
          $inc: { usedCount: 1 },
          $set: { usedBy },
        });
      }

      // Upsert/update customer stats if customer exists or logged in
      let customerId = loggedCustomer?._id ? String(loggedCustomer._id) : null;
      if (!customerId && body.customerEmail) {
        const existingCustomer = await Repo.customers.findOne({
          email: body.customerEmail.toLowerCase().trim(),
        });
        if (existingCustomer) customerId = String(existingCustomer._id);
      }
      if (customerId) {
        await Repo.customers.findByIdAndUpdate(customerId, {
          $inc: { totalOrders: 1, totalSpent: pricing.total },
        });
      }

      const order = await Repo.orders.create({
        orderId,
        customerId,
        customerName: body.customerName,
        customerEmail: body.customerEmail,
        customerPhone: body.customerPhone,
        address: body.address,
        city: body.city,
        notes: body.notes,
        items: pricing.items,
        subtotal: pricing.subtotal,
        discount: pricing.discount,
        couponCode: pricing.couponCode,
        shippingCost: pricing.shippingCost,
        tax: pricing.tax,
        total: pricing.total,
        paymentMethod: body.paymentMethod,
        paymentStatus: 'Pending',
        status: 'Pending',
        trackingNumber: '',
        adminNotes: '',
        statusHistory: [
          {
            status: 'Pending',
            note: 'Order placed via storefront checkout',
            at: new Date().toISOString(),
            by: body.customerName,
          },
        ],
      });

      emitToAdmins('order:new', {
        orderId: order.orderId,
        customerName: order.customerName,
        total: order.total,
        paymentMethod: order.paymentMethod,
        createdAt: order.createdAt,
        order,
      });

      sendOrderConfirmationEmail(order).catch(() => {});

      res.status(201).json({ order });
    } catch (err: any) {
      // Rollback decremented stock if error happened mid-loop
      for (const d of decremented) {
        await Repo.products.findByIdAndUpdate(d.productId, {
          $inc: { stock: d.qty, soldCount: -d.qty },
        });
      }
      res.status(400).json({ error: err?.message || 'Unable to place order.' });
    }
  });

  // GET /api/orders/track
  router.get('/orders/track', async (req, res, next) => {
    try {
      const orderId = String(req.query.orderId || '').trim().toUpperCase();
      const phone = String(req.query.phone || '').replace(/\D/g, '');
      if (!orderId || phone.length < 7) {
        res.status(400).json({ error: 'Please provide both Order ID and phone number.' });
        return;
      }

      const order = await Repo.orders.findOne({ orderId });
      if (!order) {
        res.status(404).json({ error: 'No matching order found.' });
        return;
      }

      const orderPhoneDigits = String(order.customerPhone || '').replace(/\D/g, '');
      if (!orderPhoneDigits.endsWith(phone.slice(-7))) {
        res.status(404).json({ error: 'Order ID and phone number do not match.' });
        return;
      }

      res.json({
        order: {
          orderId: order.orderId,
          customerName: order.customerName,
          city: order.city,
          items: order.items,
          subtotal: order.subtotal,
          discount: order.discount,
          shippingCost: order.shippingCost,
          total: order.total,
          paymentMethod: order.paymentMethod,
          paymentStatus: order.paymentStatus,
          status: order.status,
          trackingNumber: order.trackingNumber,
          statusHistory: order.statusHistory,
          createdAt: order.createdAt,
        },
      });
    } catch (err) {
      next(err);
    }
  });

  // POST /api/reviews
  router.post(
    '/reviews',
    validateBody(
      z.object({
        productId: z.string().min(1),
        customerName: z.string().min(2).max(80),
        customerEmail: z.string().email().optional().or(z.literal('')).default(''),
        rating: z.number().int().min(1).max(5),
        title: z.string().max(120).optional().default(''),
        comment: z.string().min(5).max(1000),
      })
    ),
    async (req, res, next) => {
      try {
        const product = await Repo.products.findById(req.body.productId);
        if (!product) {
          res.status(404).json({ error: 'Product not found.' });
          return;
        }
        const review = await Repo.reviews.create({
          productId: String(product._id),
          productTitle: product.title,
          customerName: req.body.customerName,
          customerEmail: req.body.customerEmail,
          rating: req.body.rating,
          title: req.body.title,
          comment: req.body.comment,
          status: 'approved',
        });

        const approved = await Repo.reviews.find({ productId: String(product._id), status: 'approved' });
        const avg =
          approved.reduce((acc, r) => acc + Number(r.rating), 0) / Math.max(1, approved.length);
        await Repo.products.findByIdAndUpdate(String(product._id), {
          $set: { ratingAvg: Number(avg.toFixed(1)), ratingCount: approved.length },
        });

        res.status(201).json({ review });
      } catch (err) {
        next(err);
      }
    }
  );

  // POST /api/subscribe
  router.post(
    '/subscribe',
    validateBody(z.object({ email: z.string().email() })),
    async (req, res, next) => {
      try {
        const email = req.body.email.toLowerCase().trim();
        const existing = await Repo.subscribers.findOne({ email });
        if (!existing) {
          await Repo.subscribers.create({ email });
        }
        res.status(201).json({ message: 'Subscribed to Memon Phones updates.' });
      } catch (err) {
        next(err);
      }
    }
  );

  // POST /api/contact
  router.post(
    '/contact',
    validateBody(
      z.object({
        name: z.string().min(2).max(100),
        email: z.string().email(),
        phone: z.string().max(30).optional().default(''),
        subject: z.string().max(140).optional().default('General Inquiry'),
        message: z.string().min(5).max(2000),
      })
    ),
    async (req, res, next) => {
      try {
        const msg = await Repo.messages.create({
          ...req.body,
          read: false,
        });
        emitToAdmins('message:new', msg);
        res.status(201).json({ message: 'Message received. Our team will respond shortly.' });
      } catch (err) {
        next(err);
      }
    }
  );

  return router;
}
