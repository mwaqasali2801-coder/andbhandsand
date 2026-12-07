# Memon Phones — Full-Stack Smartphone E-Commerce Platform

Complete production-ready smartphone store featuring a **Customer Storefront** (`/`) and a **Protected Owner/Admin Console** (`/admin`) backed by Node.js, Express, MongoDB/Mongoose, Socket.io, Multer/Sharp image optimization, and Zod validation.

---

## 1. Local Setup & Running

### Prerequisites
- **Node.js 20+**
- **MongoDB** (local or MongoDB Atlas URI; if `MONGO_URI` is left blank in development, the server automatically uses a persistent local document store at `.data/memon-db.json` so you can test immediately).

### Steps
1. **Install dependencies:**
   ```bash
   npm install
   ```
2. **Create `.env` from `.env.example`:**
   ```bash
   cp .env.example .env
   ```
   Edit `.env` and fill in:
   - `MONGO_URI` (your MongoDB Atlas connection string)
   - `JWT_SECRET` (generate a long random string: `openssl rand -hex 32`)
   - `ADMIN_EMAIL` and `ADMIN_PASSWORD` (used by `npm run seed` to create your first Owner account; forces a password change on first login)
   - `STORE_WHATSAPP` (e.g., `923001234567`)
   - `APP_URL=https://yourdomain.com`
   - `NODE_ENV=production`
   - `COOKIE_SAMESITE=strict` (recommended when hosted directly on your own domain over HTTPS)

3. **Seed realistic demo smartphones, orders, coupons & owner account:**
   ```bash
   npm run seed
   ```
   *(If you skipped setting `ADMIN_PASSWORD` in `.env`, visiting `/admin` on first run will show a one-time **Create Owner Account** screen.)*

4. **Start the server:**
   ```bash
   npm run dev
   ```
   - Storefront: `http://localhost:3000/`
   - Admin Panel: `http://localhost:3000/admin`

---

## 2. Deployment Guide

### Option A (Recommended): Ubuntu 22.04/24.04 VPS + MongoDB Atlas + PM2 + Nginx + Free HTTPS

#### Step 1: DNS Records
In your domain registrar (Cloudflare, Namecheap, GoDaddy), add:
- **A Record**: Host `@` → Value `YOUR_VPS_IP`
- **CNAME Record**: Host `www` → Value `yourdomain.com`

#### Step 2: Server Preparation
```bash
sudo apt update && sudo apt upgrade -y
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
sudo apt install -y nodejs nginx git
sudo npm install -g pm2
```

#### Step 3: Upload Code, Configure `.env`, & Seed
```bash
git clone <your-repo-url> /var/www/memon-phones
cd /var/www/memon-phones
npm install
cp .env.example .env
nano .env   # Fill MONGO_URI, JWT_SECRET, ADMIN_EMAIL, ADMIN_PASSWORD, APP_URL, NODE_ENV=production
npm run seed
```

#### Step 4: Start with PM2
```bash
pm2 start "npm start" --name memon-phones
pm2 save
pm2 startup
```

#### Step 5: Nginx Reverse Proxy (`/etc/nginx/sites-available/memon-phones`)
```nginx
server {
    listen 80;
    server_name yourdomain.com www.yourdomain.com;

    gzip on;
    gzip_types text/plain text/css application/json application/javascript text/xml application/xml image/svg+xml;

    client_max_body_size 15M;

    location /uploads/ {
        alias /var/www/memon-phones/uploads/;
        expires 30d;
        add_header Cache-Control "public, immutable";
    }

    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
```
Enable and test Nginx:
```bash
sudo ln -s /etc/nginx/sites-available/memon-phones /etc/nginx/sites-enabled/
sudo nginx -t
sudo systemctl reload nginx
```

#### Step 6: Free HTTPS with Let's Encrypt (Certbot)
```bash
sudo apt install -y certbot python3-certbot-nginx
sudo certbot --nginx -d yourdomain.com -d www.yourdomain.com --redirect
```
Certbot automatically configures forced HTTP → HTTPS redirection and auto-renewal.

---

### Option B: Render or Railway
1. Connect your GitHub repository to **Render** (Web Service) or **Railway**.
2. Set **Build Command**: `npm install`
3. Set **Start Command**: `npm start`
4. Add environment variables from `.env.example` (`PORT=3000`, `MONGO_URI`, `JWT_SECRET`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `NODE_ENV=production`, `CLOUDINARY_URL` for persistent media uploads).
5. Run `npm run seed` once via the platform Shell tab.
6. Attach your custom domain and update DNS `CNAME` / `A` records as shown in the dashboard.

---

### Option C: cPanel ("Setup Node.js App")
1. Zip the project (excluding `node_modules` and `.data`) and upload to `/home/username/memon-phones`.
2. In cPanel → **Setup Node.js App** → **Create Application**:
   - **Node.js version**: `20.x` or `22.x`
   - **Application mode**: `Production`
   - **Application root**: `memon-phones`
   - **Application startup file**: `node_modules/tsx/dist/cli.mjs` (or set `package.json` `"start"` script and run via SSH).
3. Add all `.env` variables in the cPanel environment variable editor.
4. Click **Run NPM Install**, then run `npm run seed` via cPanel Terminal.

---

## 3. Backups & Future Updates

- **JSON Backups**: In `/admin` → **Settings & Staff** → **Export JSON Backup** to download a complete snapshot, or use `mongodump --uri="$MONGO_URI" --out=./backup` for MongoDB Atlas.
- **Updating the Site Later**:
  ```bash
  cd /var/www/memon-phones
  git pull
  npm install
  pm2 restart memon-phones
  ```
