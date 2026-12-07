import fs from 'fs';
import path from 'path';
import crypto from 'crypto';

const DATA_DIR = path.resolve(process.cwd(), '.data');
const DB_FILE = path.join(DATA_DIR, 'memon-db.json');

export type DocRecord = Record<string, any> & {
  _id: string;
  createdAt?: string;
  updatedAt?: string;
};

type StoreData = Record<string, DocRecord[]>;

let memoryCache: StoreData | null = null;

function ensureDataDir(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

function loadStore(): StoreData {
  if (memoryCache) return memoryCache;
  ensureDataDir();
  if (fs.existsSync(DB_FILE)) {
    try {
      const raw = fs.readFileSync(DB_FILE, 'utf8');
      memoryCache = JSON.parse(raw) as StoreData;
      return memoryCache;
    } catch {
      memoryCache = {};
      return memoryCache;
    }
  }
  memoryCache = {};
  return memoryCache;
}

function saveStore(data: StoreData): void {
  ensureDataDir();
  memoryCache = data;
  const tmpFile = `${DB_FILE}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify(data, null, 2), 'utf8');
  fs.renameSync(tmpFile, DB_FILE);
}

export function generateObjectId(): string {
  return crypto.randomBytes(12).toString('hex');
}

function getNestedValue(obj: any, keyPath: string): any {
  const parts = keyPath.split('.');
  let current = obj;
  for (const part of parts) {
    if (current == null) return undefined;
    current = current[part];
  }
  return current;
}

function matchesCondition(value: any, condition: any): boolean {
  if (condition instanceof RegExp) {
    return typeof value === 'string' && condition.test(value);
  }
  if (condition !== null && typeof condition === 'object' && !Array.isArray(condition)) {
    const ops = Object.keys(condition);
    const hasOps = ops.some((k) => k.startsWith('$'));
    if (hasOps) {
      for (const op of ops) {
        const target = condition[op];
        if (op === '$eq' && value !== target) return false;
        if (op === '$ne' && value === target) return false;
        if (op === '$gt' && !(Number(value) > Number(target))) return false;
        if (op === '$gte') {
          if (target instanceof Date || typeof value === 'string' && !isNaN(Date.parse(value)) && isNaN(Number(value))) {
            if (new Date(value).getTime() < new Date(target).getTime()) return false;
          } else if (!(Number(value) >= Number(target))) {
            return false;
          }
        }
        if (op === '$lt' && !(Number(value) < Number(target))) return false;
        if (op === '$lte') {
          if (target instanceof Date || typeof value === 'string' && !isNaN(Date.parse(value)) && isNaN(Number(value))) {
            if (new Date(value).getTime() > new Date(target).getTime()) return false;
          } else if (!(Number(value) <= Number(target))) {
            return false;
          }
        }
        if (op === '$in') {
          if (Array.isArray(value)) {
            if (!value.some((v) => target.includes(v))) return false;
          } else if (!Array.isArray(target) || !target.includes(value)) {
            return false;
          }
        }
        if (op === '$nin') {
          if (Array.isArray(target) && target.includes(value)) return false;
        }
        if (op === '$regex') {
          const flags = condition.$options || 'i';
          const rx = target instanceof RegExp ? target : new RegExp(String(target), flags);
          if (typeof value !== 'string' || !rx.test(value)) return false;
        }
        if (op === '$exists') {
          const exists = value !== undefined && value !== null;
          if (Boolean(target) !== exists) return false;
        }
      }
      return true;
    }
  }
  if (Array.isArray(value)) {
    return value.includes(condition);
  }
  return value === condition;
}

export function matchesFilter(doc: any, filter: Record<string, any> = {}): boolean {
  for (const [key, cond] of Object.entries(filter)) {
    if (key === '$or' && Array.isArray(cond)) {
      if (!cond.some((sub) => matchesFilter(doc, sub))) return false;
      continue;
    }
    if (key === '$and' && Array.isArray(cond)) {
      if (!cond.every((sub) => matchesFilter(doc, sub))) return false;
      continue;
    }
    if (key === '$expr') continue;
    const val = getNestedValue(doc, key);
    if (!matchesCondition(val, cond)) return false;
  }
  return true;
}

function applyUpdate(doc: any, update: Record<string, any>): any {
  const next = JSON.parse(JSON.stringify(doc));
  const hasOperators = Object.keys(update).some((k) => k.startsWith('$'));

  if (!hasOperators) {
    Object.assign(next, update);
  } else {
    if (update.$set) {
      for (const [k, v] of Object.entries(update.$set)) {
        setNestedValue(next, k, v);
      }
    }
    if (update.$inc) {
      for (const [k, v] of Object.entries(update.$inc)) {
        const cur = Number(getNestedValue(next, k) || 0);
        setNestedValue(next, k, cur + Number(v));
      }
    }
    if (update.$push) {
      for (const [k, v] of Object.entries(update.$push)) {
        const arr = getNestedValue(next, k);
        const list = Array.isArray(arr) ? arr : [];
        if (v && typeof v === 'object' && '$each' in (v as any)) {
          list.push(...(v as any).$each);
        } else {
          list.push(v);
        }
        setNestedValue(next, k, list);
      }
    }
    if (update.$pull) {
      for (const [k, v] of Object.entries(update.$pull)) {
        const arr = getNestedValue(next, k);
        if (Array.isArray(arr)) {
          setNestedValue(
            next,
            k,
            arr.filter((item) => {
              if (v && typeof v === 'object') {
                return !matchesFilter(item, v as Record<string, any>);
              }
              return item !== v;
            })
          );
        }
      }
    }
  }
  next.updatedAt = new Date().toISOString();
  return next;
}

function setNestedValue(obj: any, keyPath: string, value: any): void {
  const parts = keyPath.split('.');
  let current = obj;
  for (let i = 0; i < parts.length - 1; i++) {
    if (!current[parts[i]] || typeof current[parts[i]] !== 'object') {
      current[parts[i]] = {};
    }
    current = current[parts[i]];
  }
  current[parts[parts.length - 1]] = value;
}

export class LocalCollection {
  private name: string;

  constructor(name: string) {
    this.name = name;
  }

  private getRows(): DocRecord[] {
    const store = loadStore();
    if (!store[this.name]) {
      store[this.name] = [];
    }
    return store[this.name];
  }

  private setRows(rows: DocRecord[]): void {
    const store = loadStore();
    store[this.name] = rows;
    saveStore(store);
  }

  async find(
    filter: Record<string, any> = {},
    options: { sort?: Record<string, 1 | -1>; skip?: number; limit?: number } = {}
  ): Promise<DocRecord[]> {
    let rows = this.getRows().filter((d) => matchesFilter(d, filter));
    if (options.sort) {
      const sortEntries = Object.entries(options.sort);
      rows = [...rows].sort((a, b) => {
        for (const [field, dir] of sortEntries) {
          const av = getNestedValue(a, field);
          const bv = getNestedValue(b, field);
          if (av === bv) continue;
          if (av == null) return 1;
          if (bv == null) return -1;
          if (av < bv) return -1 * dir;
          if (av > bv) return 1 * dir;
        }
        return 0;
      });
    }
    if (options.skip) rows = rows.slice(options.skip);
    if (options.limit) rows = rows.slice(0, options.limit);
    return JSON.parse(JSON.stringify(rows));
  }

  async findOne(filter: Record<string, any>): Promise<DocRecord | null> {
    const found = this.getRows().find((d) => matchesFilter(d, filter));
    return found ? JSON.parse(JSON.stringify(found)) : null;
  }

  async findById(id: string): Promise<DocRecord | null> {
    return this.findOne({ _id: String(id) });
  }

  async countDocuments(filter: Record<string, any> = {}): Promise<number> {
    return this.getRows().filter((d) => matchesFilter(d, filter)).length;
  }

  async create(doc: Record<string, any>): Promise<DocRecord> {
    const now = new Date().toISOString();
    const record: DocRecord = {
      ...JSON.parse(JSON.stringify(doc)),
      _id: doc._id ? String(doc._id) : generateObjectId(),
      createdAt: doc.createdAt || now,
      updatedAt: doc.updatedAt || now,
    };
    const rows = this.getRows();
    rows.push(record);
    this.setRows(rows);
    return JSON.parse(JSON.stringify(record));
  }

  async insertMany(docs: Record<string, any>[]): Promise<DocRecord[]> {
    const now = new Date().toISOString();
    const rows = this.getRows();
    const inserted: DocRecord[] = docs.map((doc) => ({
      ...JSON.parse(JSON.stringify(doc)),
      _id: doc._id ? String(doc._id) : generateObjectId(),
      createdAt: doc.createdAt || now,
      updatedAt: doc.updatedAt || now,
    }));
    rows.push(...inserted);
    this.setRows(rows);
    return JSON.parse(JSON.stringify(inserted));
  }

  async findOneAndUpdate(
    filter: Record<string, any>,
    update: Record<string, any>,
    options: { new?: boolean; upsert?: boolean } = { new: true }
  ): Promise<DocRecord | null> {
    const rows = this.getRows();
    const idx = rows.findIndex((d) => matchesFilter(d, filter));
    if (idx === -1) {
      if (options.upsert) {
        const base: Record<string, any> = {};
        for (const [k, v] of Object.entries(filter)) {
          if (!k.startsWith('$') && (typeof v !== 'object' || v === null)) {
            base[k] = v;
          }
        }
        const created = applyUpdate(
          { ...base, _id: generateObjectId(), createdAt: new Date().toISOString() },
          update
        );
        rows.push(created);
        this.setRows(rows);
        return JSON.parse(JSON.stringify(created));
      }
      return null;
    }
    const prev = rows[idx];
    const next = applyUpdate(prev, update);
    rows[idx] = next;
    this.setRows(rows);
    return JSON.parse(JSON.stringify(options.new === false ? prev : next));
  }

  async findByIdAndUpdate(
    id: string,
    update: Record<string, any>,
    options: { new?: boolean } = { new: true }
  ): Promise<DocRecord | null> {
    return this.findOneAndUpdate({ _id: String(id) }, update, options);
  }

  async updateMany(filter: Record<string, any>, update: Record<string, any>): Promise<number> {
    const rows = this.getRows();
    let count = 0;
    for (let i = 0; i < rows.length; i++) {
      if (matchesFilter(rows[i], filter)) {
        rows[i] = applyUpdate(rows[i], update);
        count++;
      }
    }
    if (count > 0) this.setRows(rows);
    return count;
  }

  async deleteOne(filter: Record<string, any>): Promise<boolean> {
    const rows = this.getRows();
    const idx = rows.findIndex((d) => matchesFilter(d, filter));
    if (idx === -1) return false;
    rows.splice(idx, 1);
    this.setRows(rows);
    return true;
  }

  async deleteMany(filter: Record<string, any> = {}): Promise<number> {
    const rows = this.getRows();
    if (Object.keys(filter).length === 0) {
      const len = rows.length;
      this.setRows([]);
      return len;
    }
    const kept = rows.filter((d) => !matchesFilter(d, filter));
    const removed = rows.length - kept.length;
    this.setRows(kept);
    return removed;
  }
}

export function exportLocalSnapshot(): StoreData {
  return JSON.parse(JSON.stringify(loadStore()));
}

export function importLocalSnapshot(snapshot: StoreData): void {
  saveStore(JSON.parse(JSON.stringify(snapshot)));
}
