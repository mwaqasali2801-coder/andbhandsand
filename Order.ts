import mongoose, { Schema } from 'mongoose';

const OrderItemSchema = new Schema(
  {
    productId: { type: String, required: true },
    title: { type: String, required: true },
    slug: { type: String, default: '' },
    image: { type: String, default: '' },
    variantLabel: { type: String, default: '' },
    variantId: { type: String, default: '' },
    price: { type: Number, required: true },
    costPrice: { type: Number, default: 0 },
    qty: { type: Number, required: true, min: 1 },
  },
  { _id: false }
);

const StatusHistorySchema = new Schema(
  {
    status: { type: String, required: true },
    note: { type: String, default: '' },
    at: { type: Date, default: Date.now },
    by: { type: String, default: 'System' },
  },
  { _id: false }
);

const OrderSchema = new Schema(
  {
    orderId: { type: String, required: true, unique: true, index: true },
    customerId: { type: String, default: null, index: true },
    customerName: { type: String, required: true, trim: true },
    customerEmail: { type: String, default: '', lowercase: true, trim: true },
    customerPhone: { type: String, required: true, trim: true, index: true },
    address: { type: String, required: true },
    city: { type: String, required: true },
    notes: { type: String, default: '' },
    items: { type: [OrderItemSchema], required: true },
    subtotal: { type: Number, required: true },
    discount: { type: Number, default: 0 },
    couponCode: { type: String, default: '' },
    shippingCost: { type: Number, default: 0 },
    tax: { type: Number, default: 0 },
    total: { type: Number, required: true },
    paymentMethod: {
      type: String,
      enum: ['COD', 'Bank Transfer', 'Easypaisa/JazzCash', 'WhatsApp'],
      default: 'COD',
    },
    paymentStatus: { type: String, enum: ['Pending', 'Paid', 'Refunded'], default: 'Pending' },
    status: {
      type: String,
      enum: ['Pending', 'Confirmed', 'Packed', 'Shipped', 'Delivered', 'Cancelled', 'Returned'],
      default: 'Pending',
      index: true,
    },
    trackingNumber: { type: String, default: '' },
    adminNotes: { type: String, default: '' },
    statusHistory: { type: [StatusHistorySchema], default: [] },
  },
  { timestamps: true }
);

export const OrderModel = mongoose.models.Order || mongoose.model('Order', OrderSchema);
