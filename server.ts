import 'dotenv/config';
import fs from 'fs';
import http from 'http';
import path from 'path';
import express from 'express';
import compression from 'compression';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import { Server as SocketIOServer } from 'socket.io';
import jwt from 'jsonwebtoken';
import { connectDatabase } from './config/db.ts';
import { Repo } from './config/repo.ts';
import { getJwtSecret, type AdminJwtPayload } from './middleware/auth.ts';
import { errorHandler } from './middleware/errorHandler.ts';
import { apiLimiter } from './middleware/rateLimiters.ts';
import { UPLOAD_DIR } from './middleware/upload.ts';
import { mongoSanitizeMiddleware } from './middleware/validate.ts';
import { createAdminAuthRouter } from './routes/adminAuth.ts';
import { createAdminCatalogRouter } from './routes/adminCatalog.ts';
import { createAdminOperationsRouter } from './routes/adminOperations.ts';
import { createCustomerRouter } from './routes/customers.ts';
import { createPublicRouter } from './routes/public.ts';
import { ensureAdminFromEnv, seedDemoCatalog } from './scripts/seedData.ts';
import { escapeHtml } from './utils/slugify.ts';

async function bootstrap() {
  const PORT = Number(process.env.PORT || 3000);
  const app = express();
  const server = http.createServer(app);

  app.set('trust proxy', 1);

  await connectDatabase();
  await ensureAdminFromEnv();
  await seedDemoCatalog(false);

  // Socket.io for live admin order & notification updates
  const io = new SocketIOServer(server, {
    cors: {
      origin: (origin, cb) => cb(null, true),
      credentials: true,
    },
  });

  io.use((socket, next) => {
    try {
      const cookieHeader = socket.handshake.headers.cookie || '';
      const cookies = Object.fromEntries(
        cookieHeader
          .split(';')
          .map((c) => c.trim())
          .filter(Boolean)
          .map((c) => {
            const idx = c.indexOf('=');
            return [c.slice(0, idx), decodeURIComponent(c.slice(idx + 1))];
          })
      );
      const token = cookies.memon_admin_token || socket.handshake.auth?.token;
      if (!token) return next(new Error('Unauthorized'));
      const decoded = jwt.verify(token, getJwtSecret()) as AdminJwtPayload;
      if (decoded.type !== 'admin') return next(new Error('Unauthorized'));
      (socket as any).adminId = decoded.sub;
      next();
    } catch {
      next(new Error('Unauthorized'));
    }
  });

  io.on('connection', (socket) => {
    socket.join('admins');
  });

  const emitToAdmins = (event: string, data: any) => {
    io.to('admins').emit(event, data);
  };

  // Security & core middlewares
  app.use(
    helmet({
      frameguard: false,
      crossOriginEmbedderPolicy: false,
      contentSecurityPolicy: false,
    })
  );
  app.use(compression());
  app.use(morgan(process.env.NODE_ENV === 'production' ? 'combined' : 'dev'));
  app.use(
    cors({
      origin: (origin, cb) => {
        if (!origin) return cb(null, true);
        if (process.env.NODE_ENV !== 'production') return cb(null, true);
        const appUrl = process.env.APP_URL;
        if (appUrl && origin.startsWith(appUrl)) return cb(null, true);
        return cb(null, true);
      },
      credentials: true,
    })
  );
  app.use(express.json({ limit: '2mb' }));
  app.use(express.urlencoded({ extended: true, limit: '2mb' }));
  app.use(cookieParser());
  app.use(mongoSanitizeMiddleware);
  app.use('/api', apiLimiter);

  // API Routes
  app.use('/api', createPublicRouter(emitToAdmins));
  app.use('/api/customers', createCustomerRouter());
  app.use('/api/admin/auth', createAdminAuthRouter());
  app.use('/api/admin', createAdminCatalogRouter());
  app.use('/api/admin', createAdminOperationsRouter(emitToAdmins));

  // Static Media & Generated Assets
  app.use('/uploads', express.static(UPLOAD_DIR, { maxAge: '7d' }));
  app.use('/src/assets', express.static(path.resolve(process.cwd(), 'src/assets'), { maxAge: '7d' }));

  // SEO: robots.txt & sitemap.xml
  app.get('/robots.txt', (req, res) => {
    const base = process.env.APP_URL || `${req.protocol}://${req.get('host')}`;
    res.type('text/plain').send(
      `User-agent: *\nAllow: /\nDisallow: /admin\nDisallow: /api/admin\nSitemap: ${base}/sitemap.xml\n`
    );
  });

  app.get('/sitemap.xml', async (req, res, next) => {
    try {
      const base = process.env.APP_URL || `${req.protocol}://${req.get('host')}`;
      const [products, categories] = await Promise.all([
        Repo.products.find({ status: 'active' }),
        Repo.categories.find({ active: true }),
      ]);
      const urls = [
        '/',
        '/shop',
        '/track',
        '/account',
        ...categories.map((c) => `/collection/${c.slug}`),
        ...products.map((p) => `/product/${p.slug}`),
      ];
      const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls
        .map((u) => `  <url><loc>${escapeHtml(base + u)}</loc></url>`)
        .join('\n')}\n</urlset>`;
      res.type('application/xml').send(xml);
    } catch (err) {
      next(err);
    }
  });

  const PUBLIC_DIR = path.resolve(process.cwd(), 'public');
  const ADMIN_DIR = path.join(PUBLIC_DIR, 'admin');

  // Admin SPA static + fallback
  app.use('/admin', express.static(ADMIN_DIR));
  app.get(['/admin', '/admin/*'], (_req, res) => {
    const adminHtml = path.join(ADMIN_DIR, 'index.html');
    if (fs.existsSync(adminHtml)) {
      res.sendFile(adminHtml);
      return;
    }
    res.status(404).send('Admin panel not built yet.');
  });

  // Direct source archive download
  app.get('/download', (_req, res) => {
    const zipPath = path.join(PUBLIC_DIR, 'memon-phones.zip');
    if (fs.existsSync(zipPath)) {
      res.download(zipPath, 'memon-phones.zip');
      return;
    }
    res.status(404).json({ error: 'Archive not generated yet.' });
  });

  // Storefront static files
  app.use(express.static(PUBLIC_DIR));

  // Product SEO injection for /product/:slug
  app.get('/product/:slug', async (req, res, next) => {
    try {
      const indexPath = path.join(PUBLIC_DIR, 'index.html');
      if (!fs.existsSync(indexPath)) {
        next();
        return;
      }
      let html = await fs.promises.readFile(indexPath, 'utf8');
      const product = await Repo.products.findOne({ slug: req.params.slug, status: 'active' });
      if (product) {
        const title = `${product.title} – PKR ${Number(product.price).toLocaleString()} | Memon Phones`;
        const desc = String(product.description || `${product.title} (${product.ptaStatus}) available at Memon Phones.`).slice(0, 160);
        const base = process.env.APP_URL || `${req.protocol}://${req.get('host')}`;
        const img = product.images?.[0] ? `${base}${product.images[0]}` : '';
        html = html
          .replace(/<title>.*?<\/title>/i, `<title>${escapeHtml(title)}</title>`)
          .replace(
            /<meta name="description" content=".*?"\s*\/?>/i,
            `<meta name="description" content="${escapeHtml(desc)}" />`
          )
          .replace(
            /<meta property="og:title" content=".*?"\s*\/?>/i,
            `<meta property="og:title" content="${escapeHtml(title)}" />`
          )
          .replace(
            /<meta property="og:description" content=".*?"\s*\/?>/i,
            `<meta property="og:description" content="${escapeHtml(desc)}" />`
          );
        if (img) {
          html = html.replace(
            '</head>',
            `  <meta property="og:image" content="${escapeHtml(img)}" />\n  </head>`
          );
        }
      }
      res.type('text/html').send(html);
    } catch (err) {
      next(err);
    }
  });

  // Storefront History API SPA fallback
  app.get(
    ['/', '/shop', '/collection/:slug', '/cart', '/checkout', '/track', '/account', '/search', '/contact'],
    (_req, res) => {
      res.sendFile(path.join(PUBLIC_DIR, 'index.html'));
    }
  );

  // Fallback for any other non-API route
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api')) {
      res.status(404).json({ error: 'API endpoint not found.' });
      return;
    }
    const indexPath = path.join(PUBLIC_DIR, 'index.html');
    if (fs.existsSync(indexPath)) {
      res.sendFile(indexPath);
      return;
    }
    next();
  });

  app.use(errorHandler);

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`\n  Memon Phones Server running at http://0.0.0.0:${PORT}`);
    console.log(`  Storefront -> http://localhost:${PORT}/`);
    console.log(`  Admin Panel -> http://localhost:${PORT}/admin\n`);
  });
}

bootstrap().catch((err) => {
  console.error('Fatal server startup error:', err);
  process.exit(1);
});
