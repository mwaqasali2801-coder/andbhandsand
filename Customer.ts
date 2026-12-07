import mongoose, { Schema } from 'mongoose';

const AddressSchema = new Schema(
  {
    label: { type: String, default: 'Home' },
    address: { type: String, required: true },
    city: { type: String, required: true },
    phone: { type: String, required: true },
    isDefault: { type: Boolean, default: false },
  },
  { _id: true }
);

const CustomerSchema = new Schema(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true, index: true },
    phone: { type: String, default: '', trim: true, index: true },
    passwordHash: { type: String, default: '' },
    addresses: { type: [AddressSchema], default: [] },
    wishlist: { type: [String], default: [] },
    blocked: { type: Boolean, default: false },
    totalOrders: { type: Number, default: 0 },
    totalSpent: { type: Number, default: 0 },
  },
  { timestamps: true }
);

export const CustomerModel = mongoose.models.Customer || mongoose.model('Customer', CustomerSchema);
