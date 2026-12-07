import { Router } from 'express';
import { z } from 'zod';
import { Repo } from '../config/repo.ts';
import { generateObjectId } from '../config/localStore.ts';
import { requireAdmin, verifyCsrf } from '../middleware/auth.ts';
import { processAndSaveImage, removeUploadedFile, uploadMiddleware } from '../middleware/upload.ts';
import { validateBody } from '../middleware/validate.ts';
import { logAdminActivity, logStockChange } from '../utils/activity.ts';
import { slugify } from '../utils/slugify.ts';

export function createAdminCatalogRouter() {
  const router = Router();
  router.use(requireAdmin, verifyCsrf);

  // ---------------- UPLOADS ----------------
  router.post('/uploads', uploadMiddleware.array('images', 8), async (req, res, next) => {
    try {
      const files = (req.files as Express.Multer.File[]) || [];
      if (files.length === 0) {
        res.status(400).json({ error: 'No image files provided.' });
        return;
      }
      const urls = await Promise.all(files.map((f) => processAndSaveImage(f)));
      await logAdminActivity({
        user: (req as any).adminUser,
        action: 'UPLOAD_IMAGES',
        entity: 'Media',
        details: `Uploaded ${urls.length} image(s)`,
        ip: req.ip,
      });
      res.status(201).json({ urls });
    } catch (err) {
      next(err);
    }
  });

  // ---------------- PRODUCTS ----------------
  router.get('/products', async (req, res, next) => {
    try {
      const { q, brand, category, status, page = '1', limit = '25' } = req.query as Record<string, string>;
      let items = await Repo.products.find({}, { sort: { createdAt: -1 } });

      if (q && q.trim()) {
        const term = q.trim().toLowerCase();
        items = items.filter(
          (p) =>
            String(p.title).toLowerCase().includes(term) ||
            String(p.sku).toLowerCase().includes(term) ||
            String(p.brandName).toLowerCase().includes(term)
        );
      }
      if (brand) items = items.filter((p) => String(p.brandName).toLowerCase() === brand.toLowerCase());
      if (category) items = items.filter((p) => String(p.categoryName).toLowerCase() === category.toLowerCase());
      if (status) items = items.filter((p) => p.status === status);

      const pageNum = Math.max(1, Number(page) || 1);
      const limitNum = Math.min(100, Math.max(1, Number(limit) || 25));
      const total = items.length;
      const sliced = items.slice((pageNum - 1) * limitNum, pageNum * limitNum);

      res.json({
        items: sliced,
        pagination: { page: pageNum, limit: limitNum, total, pages: Math.max(1, Math.ceil(total / limitNum)) },
      });
    } catch (err) {
      next(err);
    }
  });

  const productSchema = z.object({
    title: z.string().min(2).max(160),
    slug: z.string().optional(),
    brandId: z.string().optional().default(''),
    brandName: z.string().min(1),
    categoryId: z.string().optional().default(''),
    categoryName: z.string().min(1),
    description: z.string().optional().default(''),
    price: z.number().min(0),
    compareAtPrice: z.number().min(0).optional().default(0),
    costPrice: z.number().min(0).optional().default(0),
    sku: z.string().min(1).max(60),
    stock: z.number().int().min(0),
    lowStockThreshold: z.number().int().min(0).optional().default(5),
    condition: z.enum(['New', 'Used', 'Open Box']).default('New'),
    ptaStatus: z.enum(['PTA Approved', 'Non-PTA', 'Factory Unlocked']).default('PTA Approved'),
    specs: z
      .object({
        ram: z.string().optional().default(''),
        storage: z.string().optional().default(''),
        display: z.string().optional().default(''),
        camera: z.string().optional().default(''),
        battery: z.string().optional().default(''),
        processor: z.string().optional().default(''),
        os: z.string().optional().default(''),
      })
      .optional()
      .default({
        ram: '',
        storage: '',
        display: '',
        camera: '',
        battery: '',
        processor: '',
        os: '',
      }),
    variants: z
      .array(
        z.object({
          _id: z.string().optional(),
          color: z.string().min(1),
          colorHex: z.string().optional().default('#0A0A0A'),
          storage: z.string().min(1),
          ram: z.string().optional().default('8GB'),
          price: z.number().min(0),
          stock: z.number().int().min(0),
          sku: z.string().optional().default(''),
        })
      )
      .optional()
      .default([]),
    images: z.array(z.string()).optional().default([]),
    tags: z.array(z.string()).optional().default([]),
    featured: z.boolean().optional().default(false),
    trending: z.boolean().optional().default(false),
    isNewArrival: z.boolean().optional().default(false),
    status: z.enum(['active', 'draft']).default('active'),
  });

  router.post('/products', validateBody(productSchema), async (req, res, next) => {
    try {
      const data = req.body;
      let slug = slugify(data.slug || data.title) || `phone-${Date.now()}`;
      const dup = await Repo.products.findOne({ slug });
      if (dup) slug = `${slug}-${Date.now().toString().slice(-4)}`;

      const variants = (data.variants || []).map((v: any) => ({
        ...v,
        _id: v._id || generateObjectId(),
      }));

      const product = await Repo.products.create({
        ...data,
        slug,
        variants,
        soldCount: 0,
        ratingAvg: 5,
        ratingCount: 0,
      });

      await logAdminActivity({
        user: (req as any).adminUser,
        action: 'CREATE_PRODUCT',
        entity: 'Product',
        entityId: String(product._id),
        details: product.title,
        ip: req.ip,
      });

      res.status(201).json({ product });
    } catch (err) {
      next(err);
    }
  });

  router.put('/products/:id', validateBody(productSchema.partial()), async (req, res, next) => {
    try {
      const existing = await Repo.products.findById(req.params.id);
      if (!existing) {
        res.status(404).json({ error: 'Product not found.' });
        return;
      }
      const data = { ...req.body };
      if (Array.isArray(data.variants)) {
        data.variants = data.variants.map((v: any) => ({
          ...v,
          _id: v._id || generateObjectId(),
        }));
      }

      const updated = await Repo.products.findByIdAndUpdate(req.params.id, { $set: data });
      if (data.stock !== undefined && Number(data.stock) !== Number(existing.stock)) {
        await logStockChange({
          productId: String(existing._id),
          productTitle: existing.title,
          previousStock: Number(existing.stock),
          change: Number(data.stock) - Number(existing.stock),
          newStock: Number(data.stock),
          reason: 'Product Edit',
          by: (req as any).adminUser?.name,
        });
      }

      await logAdminActivity({
        user: (req as any).adminUser,
        action: 'UPDATE_PRODUCT',
        entity: 'Product',
        entityId: String(existing._id),
        details: updated?.title || existing.title,
        ip: req.ip,
      });

      res.json({ product: updated });
    } catch (err) {
      next(err);
    }
  });

  router.post('/products/:id/duplicate', async (req, res, next) => {
    try {
      const src = await Repo.products.findById(req.params.id);
      if (!src) {
        res.status(404).json({ error: 'Product not found.' });
        return;
      }
      const copy = { ...src };
      delete copy._id;
      delete copy.createdAt;
      delete copy.updatedAt;
      copy.title = `${src.title} (Copy)`;
      copy.slug = `${src.slug}-copy-${Date.now().toString().slice(-4)}`;
      copy.sku = `${src.sku}-COPY`;
      copy.status = 'draft';
      copy.soldCount = 0;
      copy.variants = (src.variants || []).map((v: any) => ({ ...v, _id: generateObjectId() }));

      const created = await Repo.products.create(copy);
      await logAdminActivity({
        user: (req as any).adminUser,
        action: 'DUPLICATE_PRODUCT',
        entity: 'Product',
        entityId: String(created._id),
        details: created.title,
        ip: req.ip,
      });
      res.status(201).json({ product: created });
    } catch (err) {
      next(err);
    }
  });

  router.post(
    '/products/bulk-delete',
    validateBody(z.object({ ids: z.array(z.string()).min(1) })),
    async (req, res, next) => {
      try {
        const count = await Repo.products.deleteMany({ _id: { $in: req.body.ids } });
        await logAdminActivity({
          user: (req as any).adminUser,
          action: 'BULK_DELETE_PRODUCTS',
          entity: 'Product',
          details: `Deleted ${count} product(s)`,
          ip: req.ip,
        });
        res.json({ deleted: count });
      } catch (err) {
        next(err);
      }
    }
  );

  router.post(
    '/products/bulk-status',
    validateBody(z.object({ ids: z.array(z.string()).min(1), status: z.enum(['active', 'draft']) })),
    async (req, res, next) => {
      try {
        const updated = await Repo.products.updateMany(
          { _id: { $in: req.body.ids } },
          { $set: { status: req.body.status } }
        );
        await logAdminActivity({
          user: (req as any).adminUser,
          action: 'BULK_STATUS_PRODUCTS',
          entity: 'Product',
          details: `Set ${updated} product(s) to ${req.body.status}`,
          ip: req.ip,
        });
        res.json({ updated });
      } catch (err) {
        next(err);
      }
    }
  );

  router.put(
    '/products/:id/images/reorder',
    validateBody(z.object({ images: z.array(z.string()) })),
    async (req, res, next) => {
      try {
        const updated = await Repo.products.findByIdAndUpdate(req.params.id, {
          $set: { images: req.body.images },
        });
        res.json({ product: updated });
      } catch (err) {
        next(err);
      }
    }
  );

  router.delete('/products/:id/images', async (req, res, next) => {
    try {
      const url = String(req.query.url || '');
      const existing = await Repo.products.findById(req.params.id);
      if (!existing) {
        res.status(404).json({ error: 'Product not found.' });
        return;
      }
      const nextImages = (existing.images || []).filter((img: string) => img !== url);
      const updated = await Repo.products.findByIdAndUpdate(req.params.id, {
        $set: { images: nextImages },
      });
      await removeUploadedFile(url);
      res.json({ product: updated });
    } catch (err) {
      next(err);
    }
  });

  router.delete('/products/:id', async (req, res, next) => {
    try {
      const existing = await Repo.products.findById(req.params.id);
      if (!existing) {
        res.status(404).json({ error: 'Product not found.' });
        return;
      }
      await Repo.products.deleteOne({ _id: req.params.id });
      await logAdminActivity({
        user: (req as any).adminUser,
        action: 'DELETE_PRODUCT',
        entity: 'Product',
        entityId: req.params.id,
        details: existing.title,
        ip: req.ip,
      });
      res.json({ ok: true });
    } catch (err) {
      next(err);
    }
  });

  // ---------------- CATEGORIES ----------------
  router.get('/categories', async (_req, res, next) => {
    try {
      const items = await Repo.categories.find({}, { sort: { order: 1 } });
      res.json({ items });
    } catch (err) {
      next(err);
    }
  });

  router.post(
    '/categories',
    validateBody(
      z.object({
        name: z.string().min(1).max(80),
        description: z.string().optional().default(''),
        image: z.string().optional().default(''),
        order: z.number().int().optional().default(0),
        active: z.boolean().optional().default(true),
      })
    ),
    async (req, res, next) => {
      try {
        const slug = slugify(req.body.name) || `cat-${Date.now()}`;
        const category = await Repo.categories.create({ ...req.body, slug });
        await logAdminActivity({
          user: (req as any).adminUser,
          action: 'CREATE_CATEGORY',
          entity: 'Category',
          entityId: String(category._id),
          details: category.name,
          ip: req.ip,
        });
        res.status(201).json({ category });
      } catch (err) {
        next(err);
      }
    }
  );

  router.put('/categories/:id', async (req, res, next) => {
    try {
      const data = { ...req.body };
      if (data.name) data.slug = slugify(data.name);
      const category = await Repo.categories.findByIdAndUpdate(req.params.id, { $set: data });
      res.json({ category });
    } catch (err) {
      next(err);
    }
  });

  router.delete('/categories/:id', async (req, res, next) => {
    try {
      await Repo.categories.deleteOne({ _id: req.params.id });
      res.json({ ok: true });
    } catch (err) {
      next(err);
    }
  });

  // ---------------- BRANDS ----------------
  router.get('/brands', async (_req, res, next) => {
    try {
      const items = await Repo.brands.find({}, { sort: { order: 1 } });
      res.json({ items });
    } catch (err) {
      next(err);
    }
  });

  router.post(
    '/brands',
    validateBody(
      z.object({
        name: z.string().min(1).max(80),
        logo: z.string().optional().default(''),
        order: z.number().int().optional().default(0),
        active: z.boolean().optional().default(true),
      })
    ),
    async (req, res, next) => {
      try {
        const slug = slugify(req.body.name) || `brand-${Date.now()}`;
        const brand = await Repo.brands.create({ ...req.body, slug });
        await logAdminActivity({
          user: (req as any).adminUser,
          action: 'CREATE_BRAND',
          entity: 'Brand',
          entityId: String(brand._id),
          details: brand.name,
          ip: req.ip,
        });
        res.status(201).json({ brand });
      } catch (err) {
        next(err);
      }
    }
  );

  router.put('/brands/:id', async (req, res, next) => {
    try {
      const data = { ...req.body };
      if (data.name) data.slug = slugify(data.name);
      const brand = await Repo.brands.findByIdAndUpdate(req.params.id, { $set: data });
      res.json({ brand });
    } catch (err) {
      next(err);
    }
  });

  router.delete('/brands/:id', async (req, res, next) => {
    try {
      await Repo.brands.deleteOne({ _id: req.params.id });
      res.json({ ok: true });
    } catch (err) {
      next(err);
    }
  });

  // ---------------- INVENTORY ----------------
  router.get('/inventory', async (req, res, next) => {
    try {
      const filter = String(req.query.filter || 'all');
      let products = await Repo.products.find({}, { sort: { stock: 1 } });
      if (filter === 'low') {
        products = products.filter(
          (p) => Number(p.stock) > 0 && Number(p.stock) <= Number(p.lowStockThreshold ?? 5)
        );
      } else if (filter === 'out') {
        products = products.filter((p) => Number(p.stock) <= 0);
      }
      const logs = await Repo.stockLogs.find({}, { sort: { createdAt: -1 }, limit: 60 });
      res.json({ products, logs });
    } catch (err) {
      next(err);
    }
  });

  router.put(
    '/inventory/:id/stock',
    validateBody(z.object({ stock: z.number().int().min(0), reason: z.string().optional().default('Inline Inventory Edit') })),
    async (req, res, next) => {
      try {
        const existing = await Repo.products.findById(req.params.id);
        if (!existing) {
          res.status(404).json({ error: 'Product not found.' });
          return;
        }
        const newStock = Number(req.body.stock);
        const prevStock = Number(existing.stock || 0);
        const updated = await Repo.products.findByIdAndUpdate(req.params.id, {
          $set: { stock: newStock },
        });
        await logStockChange({
          productId: String(existing._id),
          productTitle: existing.title,
          previousStock: prevStock,
          change: newStock - prevStock,
          newStock,
          reason: req.body.reason,
          by: (req as any).adminUser?.name,
        });
        await logAdminActivity({
          user: (req as any).adminUser,
          action: 'UPDATE_STOCK',
          entity: 'Product',
          entityId: String(existing._id),
          details: `${existing.title}: ${prevStock} -> ${newStock}`,
          ip: req.ip,
        });
        res.json({ product: updated });
      } catch (err) {
        next(err);
      }
    }
  );

  // ---------------- COUPONS & DEAL OF THE DAY ----------------
  router.get('/coupons', async (_req, res, next) => {
    try {
      const items = await Repo.coupons.find({}, { sort: { createdAt: -1 } });
      res.json({ items });
    } catch (err) {
      next(err);
    }
  });

  router.post(
    '/coupons',
    validateBody(
      z.object({
        code: z.string().min(2).max(40),
        type: z.enum(['percentage', 'fixed']),
        value: z.number().min(1),
        minOrder: z.number().min(0).optional().default(0),
        usageLimit: z.number().int().min(0).optional().default(0),
        perCustomerLimit: z.number().int().min(0).optional().default(1),
        expiresAt: z.string().optional().nullable(),
        active: z.boolean().optional().default(true),
      })
    ),
    async (req, res, next) => {
      try {
        const code = req.body.code.toUpperCase().trim();
        const coupon = await Repo.coupons.create({ ...req.body, code, usedCount: 0, usedBy: [] });
        await logAdminActivity({
          user: (req as any).adminUser,
          action: 'CREATE_COUPON',
          entity: 'Coupon',
          entityId: String(coupon._id),
          details: code,
          ip: req.ip,
        });
        res.status(201).json({ coupon });
      } catch (err) {
        next(err);
      }
    }
  );

  router.put('/coupons/:id', async (req, res, next) => {
    try {
      const data = { ...req.body };
      if (data.code) data.code = String(data.code).toUpperCase().trim();
      const coupon = await Repo.coupons.findByIdAndUpdate(req.params.id, { $set: data });
      res.json({ coupon });
    } catch (err) {
      next(err);
    }
  });

  router.delete('/coupons/:id', async (req, res, next) => {
    try {
      await Repo.coupons.deleteOne({ _id: req.params.id });
      res.json({ ok: true });
    } catch (err) {
      next(err);
    }
  });

  router.get('/deal', async (_req, res, next) => {
    try {
      const s = await Repo.settings.findOne({ key: 'store' });
      res.json({ dealOfTheDay: s?.dealOfTheDay || { productId: '', dealPrice: 0, endsAt: '', active: false } });
    } catch (err) {
      next(err);
    }
  });

  router.put(
    '/deal',
    validateBody(
      z.object({
        productId: z.string(),
        dealPrice: z.number().min(0),
        endsAt: z.string(),
        active: z.boolean(),
      })
    ),
    async (req, res, next) => {
      try {
        const s = await Repo.settings.findOneAndUpdate(
          { key: 'store' },
          { $set: { dealOfTheDay: req.body } },
          { new: true, upsert: true }
        );
        await logAdminActivity({
          user: (req as any).adminUser,
          action: 'UPDATE_DEAL_OF_DAY',
          entity: 'Setting',
          details: `Deal active=${req.body.active}, price=${req.body.dealPrice}`,
          ip: req.ip,
        });
        res.json({ dealOfTheDay: s?.dealOfTheDay });
      } catch (err) {
        next(err);
      }
    }
  );

  // ---------------- REVIEWS ----------------
  router.get('/reviews', async (_req, res, next) => {
    try {
      const items = await Repo.reviews.find({}, { sort: { createdAt: -1 } });
      res.json({ items });
    } catch (err) {
      next(err);
    }
  });

  router.put(
    '/reviews/:id/status',
    validateBody(z.object({ status: z.enum(['pending', 'approved', 'hidden']) })),
    async (req, res, next) => {
      try {
        const review = await Repo.reviews.findByIdAndUpdate(req.params.id, {
          $set: { status: req.body.status },
        });
        if (review?.productId) {
          const approved = await Repo.reviews.find({ productId: review.productId, status: 'approved' });
          const avg = approved.length
            ? approved.reduce((a, r) => a + Number(r.rating), 0) / approved.length
            : 4.8;
          await Repo.products.findByIdAndUpdate(review.productId, {
            $set: { ratingAvg: Number(avg.toFixed(1)), ratingCount: approved.length },
          });
        }
        res.json({ review });
      } catch (err) {
        next(err);
      }
    }
  );

  router.delete('/reviews/:id', async (req, res, next) => {
    try {
      await Repo.reviews.deleteOne({ _id: req.params.id });
      res.json({ ok: true });
    } catch (err) {
      next(err);
    }
  });

  // ---------------- CONTENT & BANNERS ----------------
  router.get('/content', async (_req, res, next) => {
    try {
      const [banners, settings] = await Promise.all([
        Repo.banners.find({}, { sort: { order: 1 } }),
        Repo.settings.findOne({ key: 'store' }),
      ]);
      res.json({
        banners,
        announcementMessages: settings?.announcementMessages || [],
        marqueePrimary: settings?.marqueePrimary || [],
        marqueeSecondary: settings?.marqueeSecondary || [],
      });
    } catch (err) {
      next(err);
    }
  });

  router.post(
    '/content/banners',
    validateBody(
      z.object({
        type: z.enum(['hero', 'collection', 'testimonial', 'gallery']),
        title: z.string().min(1),
        subtitle: z.string().optional().default(''),
        buttonText: z.string().optional().default('Shop Now'),
        buttonLink: z.string().optional().default('/shop'),
        image: z.string().optional().default(''),
        badge: z.string().optional().default(''),
        order: z.number().int().optional().default(0),
        active: z.boolean().optional().default(true),
        meta: z.record(z.string(), z.any()).optional().default({}),
      })
    ),
    async (req, res, next) => {
      try {
        const banner = await Repo.banners.create(req.body);
        await logAdminActivity({
          user: (req as any).adminUser,
          action: 'CREATE_BANNER',
          entity: 'Banner',
          entityId: String(banner._id),
          details: `${banner.type}: ${banner.title}`,
          ip: req.ip,
        });
        res.status(201).json({ banner });
      } catch (err) {
        next(err);
      }
    }
  );

  router.put('/content/banners/:id', async (req, res, next) => {
    try {
      const banner = await Repo.banners.findByIdAndUpdate(req.params.id, { $set: req.body });
      res.json({ banner });
    } catch (err) {
      next(err);
    }
  });

  router.delete('/content/banners/:id', async (req, res, next) => {
    try {
      await Repo.banners.deleteOne({ _id: req.params.id });
      res.json({ ok: true });
    } catch (err) {
      next(err);
    }
  });

  router.put(
    '/content/announcements',
    validateBody(z.object({ messages: z.array(z.string()) })),
    async (req, res, next) => {
      try {
        const s = await Repo.settings.findOneAndUpdate(
          { key: 'store' },
          { $set: { announcementMessages: req.body.messages } },
          { new: true, upsert: true }
        );
        res.json({ announcementMessages: s?.announcementMessages || [] });
      } catch (err) {
        next(err);
      }
    }
  );

  router.put(
    '/content/marquees',
    validateBody(
      z.object({
        marqueePrimary: z.array(z.string()),
        marqueeSecondary: z.array(z.string()),
      })
    ),
    async (req, res, next) => {
      try {
        const s = await Repo.settings.findOneAndUpdate(
          { key: 'store' },
          {
            $set: {
              marqueePrimary: req.body.marqueePrimary,
              marqueeSecondary: req.body.marqueeSecondary,
            },
          },
          { new: true, upsert: true }
        );
        res.json({
          marqueePrimary: s?.marqueePrimary || [],
          marqueeSecondary: s?.marqueeSecondary || [],
        });
      } catch (err) {
        next(err);
      }
    }
  );

  return router;
}
