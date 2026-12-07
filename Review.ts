import mongoose, { Schema } from 'mongoose';

const ReviewSchema = new Schema(
  {
    productId: { type: String, required: true, index: true },
    productTitle: { type: String, default: '' },
    customerName: { type: String, required: true, trim: true },
    customerEmail: { type: String, default: '', lowercase: true, trim: true },
    rating: { type: Number, required: true, min: 1, max: 5 },
    title: { type: String, default: '' },
    comment: { type: String, required: true },
    status: { type: String, enum: ['pending', 'approved', 'hidden'], default: 'approved', index: true },
  },
  { timestamps: true }
);

export const ReviewModel = mongoose.models.Review || mongoose.model('Review', ReviewSchema);
