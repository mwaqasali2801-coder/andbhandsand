import mongoose, { Schema } from 'mongoose';

const BrandSchema = new Schema(
  {
    name: { type: String, required: true, trim: true },
    slug: { type: String, required: true, unique: true, index: true },
    logo: { type: String, default: '' },
    order: { type: Number, default: 0, index: true },
    active: { type: Boolean, default: true },
  },
  { timestamps: true }
);

export const BrandModel = mongoose.models.Brand || mongoose.model('Brand', BrandSchema);
