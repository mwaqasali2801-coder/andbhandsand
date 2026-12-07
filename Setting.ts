import mongoose, { Schema } from 'mongoose';

const SettingSchema = new Schema(
  {
    key: { type: String, default: 'store', unique: true, index: true },
    storeName: { type: String, default: 'Memon Phones' },
    tagline: { type: String, default: '100% Original PTA-Approved Smartphones' },
    phone: { type: String, default: '+92 300 1234567' },
    whatsapp: { type: String, default: '923001234567' },
    email: { type: String, default: 'support@memonphones.pk' },
    address: { type: String, default: 'Suite 14, Star City Mall, Saddar, Karachi, Pakistan' },
    social: {
      instagram: { type: String, default: 'https://instagram.com/memonphones' },
      facebook: { type: String, default: 'https://facebook.com/memonphones' },
      tiktok: { type: String, default: 'https://tiktok.com/@memonphones' },
      youtube: { type: String, default: 'https://youtube.com/@memonphones' },
    },
    currency: { type: String, default: 'PKR' },
    taxRate: { type: Number, default: 0 },
    shippingFlat: { type: Number, default: 350 },
    freeShippingThreshold: { type: Number, default: 50000 },
    cityRates: {
      type: [
        new Schema(
          {
            city: { type: String, required: true },
            rate: { type: Number, required: true },
          },
          { _id: false }
        ),
      ],
      default: [
        { city: 'Karachi', rate: 250 },
        { city: 'Lahore', rate: 350 },
        { city: 'Islamabad', rate: 350 },
        { city: 'Rawalpindi', rate: 350 },
        { city: 'Faisalabad', rate: 400 },
        { city: 'Multan', rate: 400 },
      ],
    },
    paymentMethods: {
      cod: { type: Boolean, default: true },
      bankTransfer: { type: Boolean, default: true },
      easypaisaJazzcash: { type: Boolean, default: true },
      whatsapp: { type: Boolean, default: true },
    },
    bankDetails: {
      type: String,
      default: 'Meezan Bank · Account Title: Memon Phones · IBAN: PK12MEZN0002310104589123',
    },
    mobileWalletDetails: {
      type: String,
      default: 'Easypaisa / JazzCash · 0300-1234567 · Title: Memon Phones',
    },
    accentColor: { type: String, default: '#16A34A' },
    announcementMessages: {
      type: [String],
      default: [
        'Free delivery across Pakistan on orders over PKR 50,000',
        '1 Year Official Warranty & PTA Verification Included',
        'Easy Monthly Installments Available on Flagship Devices',
      ],
    },
    marqueePrimary: {
      type: [String],
      default: [
        'NEW ARRIVALS',
        '100% ORIGINAL',
        'PTA APPROVED',
        '1 YEAR WARRANTY',
        'FREE DELIVERY',
        'EASY INSTALLMENTS',
      ],
    },
    marqueeSecondary: {
      type: [String],
      default: ['iPHONE', 'SAMSUNG', 'XIAOMI', 'OPPO', 'VIVO', 'INFINIX', 'TECNO', 'REALME'],
    },
    dealOfTheDay: {
      productId: { type: String, default: '' },
      dealPrice: { type: Number, default: 0 },
      endsAt: { type: String, default: '' },
      active: { type: Boolean, default: true },
    },
    orderCounter: { type: Number, default: 10025 },
  },
  { timestamps: true }
);

export const SettingModel = mongoose.models.Setting || mongoose.model('Setting', SettingSchema);
