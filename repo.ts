import type { Model } from 'mongoose';
import { isMongoConnected } from './db.ts';
import { LocalCollection, exportLocalSnapshot, importLocalSnapshot } from './localStore.ts';
import { UserModel } from '../models/User.ts';
import { ProductModel } from '../models/Product.ts';
import { CategoryModel } from '../models/Category.ts';
import { BrandModel } from '../models/Brand.ts';
import { OrderModel } from '../models/Order.ts';
import { CustomerModel } from '../models/Customer.ts';
import { CouponModel } from '../models/Coupon.ts';
import { ReviewModel } from '../models/Review.ts';
import { BannerModel } from '../models/Banner.ts';
import { SettingModel } from '../models/Setting.ts';
import { SubscriberModel } from '../models/Subscriber.ts';
import { MessageModel } from '../models/Message.ts';
import { StockLogModel } from '../models/StockLog.ts';
import { ActivityLogModel } from '../models/ActivityLog.ts';

export interface QueryOptions {
  sort?: Record<string, 1 | -1>;
  skip?: number;
  limit?: number;
}

function normalizeDoc(doc: any): any {
  if (!doc) return null;
  const plain = typeof doc.toObject === 'function' ? doc.toObject() : { ...doc };
  if (plain._id) plain._id = String(plain._id);
  if (Array.isArray(plain.variants)) {
    plain.variants = plain.variants.map((v: any) => ({ ...v, _id: v._id ? String(v._id) : undefined }));
  }
  if (Array.isArray(plain.addresses)) {
    plain.addresses = plain.addresses.map((a: any) => ({ ...a, _id: a._id ? String(a._id) : undefined }));
  }
  return plain;
}

class Repository {
  private model: Model<any>;
  private local: LocalCollection;

  constructor(name: string, model: Model<any>) {
    this.model = model;
    this.local = new LocalCollection(name);
  }

  async find(filter: Record<string, any> = {}, options: QueryOptions = {}): Promise<any[]> {
    if (isMongoConnected()) {
      let q = this.model.find(filter);
      if (options.sort) q = q.sort(options.sort);
      if (options.skip) q = q.skip(options.skip);
      if (options.limit) q = q.limit(options.limit);
      const rows = await q.lean().exec();
      return rows.map(normalizeDoc);
    }
    return this.local.find(filter, options);
  }

  async findOne(filter: Record<string, any>): Promise<any | null> {
    if (isMongoConnected()) {
      const row = await this.model.findOne(filter).lean().exec();
      return normalizeDoc(row);
    }
    return this.local.findOne(filter);
  }

  async findById(id: string): Promise<any | null> {
    if (isMongoConnected()) {
      try {
        const row = await this.model.findById(id).lean().exec();
        return normalizeDoc(row);
      } catch {
        return null;
      }
    }
    return this.local.findById(id);
  }

  async countDocuments(filter: Record<string, any> = {}): Promise<number> {
    if (isMongoConnected()) {
      return this.model.countDocuments(filter).exec();
    }
    return this.local.countDocuments(filter);
  }

  async create(doc: Record<string, any>): Promise<any> {
    if (isMongoConnected()) {
      const created = await this.model.create(doc);
      return normalizeDoc(created);
    }
    return this.local.create(doc);
  }

  async insertMany(docs: Record<string, any>[]): Promise<any[]> {
    if (isMongoConnected()) {
      const created = await this.model.insertMany(docs);
      return created.map(normalizeDoc);
    }
    return this.local.insertMany(docs);
  }

  async findOneAndUpdate(
    filter: Record<string, any>,
    update: Record<string, any>,
    options: { new?: boolean; upsert?: boolean } = { new: true }
  ): Promise<any | null> {
    if (isMongoConnected()) {
      const updated = await this.model
        .findOneAndUpdate(filter, update, {
          new: options.new !== false,
          upsert: Boolean(options.upsert),
        })
        .lean()
        .exec();
      return normalizeDoc(updated);
    }
    return this.local.findOneAndUpdate(filter, update, options);
  }

  async findByIdAndUpdate(
    id: string,
    update: Record<string, any>,
    options: { new?: boolean } = { new: true }
  ): Promise<any | null> {
    if (isMongoConnected()) {
      try {
        const updated = await this.model
          .findByIdAndUpdate(id, update, { new: options.new !== false })
          .lean()
          .exec();
        return normalizeDoc(updated);
      } catch {
        return null;
      }
    }
    return this.local.findByIdAndUpdate(id, update, options);
  }

  async updateMany(filter: Record<string, any>, update: Record<string, any>): Promise<number> {
    if (isMongoConnected()) {
      const res = await this.model.updateMany(filter, update).exec();
      return res.modifiedCount || 0;
    }
    return this.local.updateMany(filter, update);
  }

  async deleteOne(filter: Record<string, any>): Promise<boolean> {
    if (isMongoConnected()) {
      const res = await this.model.deleteOne(filter).exec();
      return (res.deletedCount || 0) > 0;
    }
    return this.local.deleteOne(filter);
  }

  async deleteMany(filter: Record<string, any> = {}): Promise<number> {
    if (isMongoConnected()) {
      const res = await this.model.deleteMany(filter).exec();
      return res.deletedCount || 0;
    }
    return this.local.deleteMany(filter);
  }
}

export const Repo = {
  users: new Repository('users', UserModel),
  products: new Repository('products', ProductModel),
  categories: new Repository('categories', CategoryModel),
  brands: new Repository('brands', BrandModel),
  orders: new Repository('orders', OrderModel),
  customers: new Repository('customers', CustomerModel),
  coupons: new Repository('coupons', CouponModel),
  reviews: new Repository('reviews', ReviewModel),
  banners: new Repository('banners', BannerModel),
  settings: new Repository('settings', SettingModel),
  subscribers: new Repository('subscribers', SubscriberModel),
  messages: new Repository('messages', MessageModel),
  stockLogs: new Repository('stockLogs', StockLogModel),
  activityLogs: new Repository('activityLogs', ActivityLogModel),
};

export async function exportDatabaseBackup(): Promise<Record<string, any[]>> {
  if (!isMongoConnected()) {
    return exportLocalSnapshot();
  }
  const [
    users,
    products,
    categories,
    brands,
    orders,
    customers,
    coupons,
    reviews,
    banners,
    settings,
    subscribers,
    messages,
    stockLogs,
    activityLogs,
  ] = await Promise.all([
    Repo.users.find(),
    Repo.products.find(),
    Repo.categories.find(),
    Repo.brands.find(),
    Repo.orders.find(),
    Repo.customers.find(),
    Repo.coupons.find(),
    Repo.reviews.find(),
    Repo.banners.find(),
    Repo.settings.find(),
    Repo.subscribers.find(),
    Repo.messages.find(),
    Repo.stockLogs.find(),
    Repo.activityLogs.find(),
  ]);
  return {
    users,
    products,
    categories,
    brands,
    orders,
    customers,
    coupons,
    reviews,
    banners,
    settings,
    subscribers,
    messages,
    stockLogs,
    activityLogs,
  };
}

export async function restoreDatabaseBackup(snapshot: Record<string, any[]>): Promise<void> {
  if (!isMongoConnected()) {
    importLocalSnapshot(snapshot);
    return;
  }
  const map: [string, Repository][] = [
    ['products', Repo.products],
    ['categories', Repo.categories],
    ['brands', Repo.brands],
    ['orders', Repo.orders],
    ['customers', Repo.customers],
    ['coupons', Repo.coupons],
    ['reviews', Repo.reviews],
    ['banners', Repo.banners],
    ['settings', Repo.settings],
    ['subscribers', Repo.subscribers],
    ['messages', Repo.messages],
    ['stockLogs', Repo.stockLogs],
    ['activityLogs', Repo.activityLogs],
  ];
  for (const [key, repo] of map) {
    if (Array.isArray(snapshot[key])) {
      await repo.deleteMany({});
      if (snapshot[key].length > 0) {
        await repo.insertMany(snapshot[key]);
      }
    }
  }
}
