import fs from 'fs';
import path from 'path';
import JSZip from 'jszip';

const ROOT = process.cwd();
const OUT_ZIP = path.join(ROOT, 'public', 'memon-phones.zip');

const EXCLUDE_DIRS = new Set(['node_modules', '.data', 'dist', 'uploads', '.git', '.aistudio']);
const EXCLUDE_FILES = new Set(['.env', 'memon-phones.zip', 'memon-phones.tar.gz', 'bun.lock']);

function addDirToZip(zip: JSZip, dirPath: string, relBase = '') {
  const entries = fs.readdirSync(dirPath, { withFileTypes: true });
  for (const entry of entries) {
    if (EXCLUDE_FILES.has(entry.name)) continue;
    if (entry.isDirectory() && EXCLUDE_DIRS.has(entry.name)) continue;

    const full = path.join(dirPath, entry.name);
    const rel = relBase ? `${relBase}/${entry.name}` : entry.name;

    if (entry.isDirectory()) {
      addDirToZip(zip, full, rel);
    } else if (entry.isFile()) {
      const data = fs.readFileSync(full);
      zip.file(`memon-phones/${rel}`, data);
    }
  }
}

async function run() {
  const zip = new JSZip();
  addDirToZip(zip, ROOT);
  const buffer = await zip.generateAsync({
    type: 'nodebuffer',
    compression: 'DEFLATE',
    compressionOptions: { level: 9 },
  });
  await fs.promises.writeFile(OUT_ZIP, buffer);
  console.log(`[Archive] Created ${OUT_ZIP} (${(buffer.length / 1024).toFixed(1)} KB)`);
}

run().catch((err) => {
  console.error('[Archive] Failed:', err);
  process.exit(1);
});
