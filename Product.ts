import mongoose, { Schema } from 'mongoose';

const VariantSchema = new Schema(
  {
    color: { type: String, required: true },
    colorHex: { type: String, default: '#0A0A0A' },
    storage: { type: String, required: true },
    ram: { type: String, default: '8GB' },
    price: { type: Number, required: true, min: 0 },
    stock: { type: Number, required: true, min: 0, default: 0 },
    sku: { type: String, default: '' },
  },
  { _id: true }
);

const ProductSchema = new Schema(
  {
    title: { type: String, required: true, trim: true, index: true },
    slug: { type: String, required: true, unique: true, index: true },
    brandId: { type: String, default: '', index: true },
    brandName: { type: String, required: true, index: true },
    categoryId: { type: String, default: '', index: true },
    categoryName: { type: String, required: true, index: true },
    description: { type: String, default: '' },
    price: { type: Number, required: true, min: 0, index: true },
    compareAtPrice: { type: Number, default: 0, min: 0 },
    costPrice: { type: Number, default: 0, min: 0 },
    sku: { type: String, required: true, index: true },
    stock: { type: Number, required: true, min: 0, default: 0 },
    lowStockThreshold: { type: Number, default: 5, min: 0 },
    condition: { type: String, enum: ['New', 'Used', 'Open Box'], default: 'New', index: true },
    ptaStatus: { type: String, enum: ['PTA Approved', 'Non-PTA', 'Factory Unlocked'], default: 'PTA Approved' },
    specs: {
      ram: { type: String, default: '' },
      storage: { type: String, default: '' },
      display: { type: String, default: '' },
      camera: { type: String, default: '' },
      battery: { type: String, default: '' },
      processor: { type: String, default: '' },
      os: { type: String, default: '' },
    },
    variants: { type: [VariantSchema], default: [] },
    images: { type: [String], default: [] },
    tags: { type: [String], default: [], index: true },
    featured: { type: Boolean, default: false, index: true },
    trending: { type: Boolean, default: false, index: true },
    isNewArrival: { type: Boolean, default: false, index: true },
    status: { type: String, enum: ['active', 'draft'], default: 'active', index: true },
    soldCount: { type: Number, default: 0, index: true },
    ratingAvg: { type: Number, default: 4.8 },
    ratingCount: { type: Number, default: 0 },
  },
  { timestamps: true }
);

export const ProductModel = mongoose.models.Product || mongoose.model('Product', ProductSchema);
