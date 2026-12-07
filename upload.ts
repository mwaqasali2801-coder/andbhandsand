import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import multer from 'multer';
import sharp from 'sharp';
import { v2 as cloudinary } from 'cloudinary';

export const UPLOAD_DIR = path.resolve(process.cwd(), 'uploads');
if (!fs.existsSync(UPLOAD_DIR)) {
  fs.mkdirSync(UPLOAD_DIR, { recursive: true });
}

const ALLOWED_MIMES = new Set(['image/jpeg', 'image/jpg', 'image/png', 'image/webp']);

export const uploadMiddleware = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024, files: 8 },
  fileFilter: (_req, file, cb) => {
    if (!ALLOWED_MIMES.has(file.mimetype)) {
      cb(new Error('Only JPG, PNG, and WebP images up to 5MB are allowed.'));
      return;
    }
    cb(null, true);
  },
});

export async function processAndSaveImage(file: Express.Multer.File): Promise<string> {
  const filename = `${Date.now()}-${crypto.randomBytes(6).toString('hex')}.webp`;
  let outputBuffer = file.buffer;

  try {
    outputBuffer = await sharp(file.buffer)
      .rotate()
      .resize(1400, 1400, { fit: 'inside', withoutEnlargement: true })
      .webp({ quality: 86 })
      .toBuffer();
  } catch {
    outputBuffer = file.buffer;
  }

  if (process.env.CLOUDINARY_URL) {
    try {
      const uploadedUrl = await new Promise<string>((resolve, reject) => {
        const stream = cloudinary.uploader.upload_stream(
          { folder: 'memon-phones', resource_type: 'image', format: 'webp' },
          (err, result) => {
            if (err || !result) return reject(err || new Error('Cloudinary upload failed'));
            resolve(result.secure_url);
          }
        );
        stream.end(outputBuffer);
      });
      return uploadedUrl;
    } catch (err) {
      console.warn('[Upload] Cloudinary fallback to local disk:', (err as Error).message);
    }
  }

  const targetPath = path.resolve(UPLOAD_DIR, filename);
  if (!targetPath.startsWith(UPLOAD_DIR + path.sep)) {
    throw new Error('Invalid upload path.');
  }
  await fs.promises.writeFile(targetPath, outputBuffer);
  return `/uploads/${filename}`;
}

export async function removeUploadedFile(urlPath: string): Promise<void> {
  if (!urlPath || !urlPath.startsWith('/uploads/')) return;
  const fileName = path.basename(urlPath);
  const resolved = path.resolve(UPLOAD_DIR, fileName);
  if (!resolved.startsWith(UPLOAD_DIR + path.sep)) return;
  if (fs.existsSync(resolved)) {
    await fs.promises.unlink(resolved).catch(() => {});
  }
}
