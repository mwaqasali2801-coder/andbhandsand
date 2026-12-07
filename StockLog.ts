import mongoose, { Schema } from 'mongoose';

const StockLogSchema = new Schema(
  {
    productId: { type: String, required: true, index: true },
    productTitle: { type: String, required: true },
    variantLabel: { type: String, default: '' },
    previousStock: { type: Number, required: true },
    change: { type: Number, required: true },
    newStock: { type: Number, required: true },
    reason: { type: String, default: 'Manual Adjustment' },
    orderId: { type: String, default: '' },
    by: { type: String, default: 'System' },
  },
  { timestamps: true }
);

export const StockLogModel = mongoose.models.StockLog || mongoose.model('StockLog', StockLogSchema);
