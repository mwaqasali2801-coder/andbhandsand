import mongoose, { Schema } from 'mongoose';

const BannerSchema = new Schema(
  {
    type: {
      type: String,
      enum: ['hero', 'collection', 'testimonial', 'gallery'],
      required: true,
      index: true,
    },
    title: { type: String, required: true },
    subtitle: { type: String, default: '' },
    buttonText: { type: String, default: 'Shop Now' },
    buttonLink: { type: String, default: '/shop' },
    image: { type: String, default: '' },
    badge: { type: String, default: '' },
    order: { type: Number, default: 0, index: true },
    active: { type: Boolean, default: true },
    meta: { type: Schema.Types.Mixed, default: {} },
  },
  { timestamps: true }
);

export const BannerModel = mongoose.models.Banner || mongoose.model('Banner', BannerSchema);
