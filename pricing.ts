import { Repo } from '../config/repo.ts';

export interface OrderItemInput {
  productId: string;
  variantId?: string;
  qty: number;
}

export interface ComputedOrderItem {
  productId: string;
  title: string;
  slug: string;
  image: string;
  variantLabel: string;
  variantId: string;
  price: number;
  costPrice: number;
  qty: number;
}

export interface OrderPricingResult {
  items: ComputedOrderItem[];
  subtotal: number;
  discount: number;
  couponCode: string;
  shippingCost: number;
  tax: number;
  total: number;
  couponDoc?: any;
}

export async function validateCouponForSubtotal(
  codeRaw: string,
  subtotal: number,
  customerKey: string
): Promise<{ valid: boolean; discount: number; message?: string; coupon?: any }> {
  const code = String(codeRaw || '').trim().toUpperCase();
  if (!code) return { valid: false, discount: 0, message: 'Coupon code is required.' };

  const coupon = await Repo.coupons.findOne({ code });
  if (!coupon || !coupon.active) {
    return { valid: false, discount: 0, message: 'Invalid or inactive coupon code.' };
  }

  if (coupon.expiresAt && new Date(coupon.expiresAt).getTime() < Date.now()) {
    return { valid: false, discount: 0, message: 'This coupon has expired.' };
  }

  if (coupon.minOrder && subtotal < Number(coupon.minOrder)) {
    return {
      valid: false,
      discount: 0,
      message: `Minimum order of PKR ${Number(coupon.minOrder).toLocaleString()} required for this coupon.`,
    };
  }

  if (coupon.usageLimit > 0 && Number(coupon.usedCount || 0) >= Number(coupon.usageLimit)) {
    return { valid: false, discount: 0, message: 'Coupon usage limit reached.' };
  }

  if (customerKey && coupon.perCustomerLimit > 0 && Array.isArray(coupon.usedBy)) {
    const entry = coupon.usedBy.find((u: any) => u.key === customerKey);
    if (entry && Number(entry.count || 0) >= Number(coupon.perCustomerLimit)) {
      return { valid: false, discount: 0, message: 'You have already used this coupon.' };
    }
  }

  let discount = 0;
  if (coupon.type === 'percentage') {
    discount = Math.round((subtotal * Number(coupon.value)) / 100);
  } else {
    discount = Math.round(Number(coupon.value));
  }
  discount = Math.min(discount, subtotal);

  return { valid: true, discount, coupon };
}

export async function calculateOrderPricing(params: {
  items: OrderItemInput[];
  city: string;
  couponCode?: string;
  customerKey?: string;
}): Promise<OrderPricingResult> {
  const settings = (await Repo.settings.findOne({ key: 'store' })) || {};
  const deal = settings.dealOfTheDay || {};
  const dealActive =
    Boolean(deal.active) &&
    Boolean(deal.productId) &&
    Number(deal.dealPrice) > 0 &&
    (!deal.endsAt || new Date(deal.endsAt).getTime() > Date.now());

  const computedItems: ComputedOrderItem[] = [];
  let subtotal = 0;

  for (const input of params.items) {
    const qty = Math.max(1, Math.floor(Number(input.qty || 1)));
    const product = await Repo.products.findById(input.productId);
    if (!product || product.status !== 'active') {
      throw new Error(`Product not available: ${input.productId}`);
    }

    let unitPrice = Number(product.price);
    let availableStock = Number(product.stock || 0);
    let variantLabel = '';
    let variantId = '';

    if (input.variantId && Array.isArray(product.variants) && product.variants.length > 0) {
      const variant = product.variants.find((v: any) => String(v._id) === String(input.variantId));
      if (!variant) {
        throw new Error(`Selected variant not found for ${product.title}`);
      }
      unitPrice = Number(variant.price || product.price);
      availableStock = Number(variant.stock ?? product.stock ?? 0);
      variantLabel = [variant.color, variant.storage, variant.ram].filter(Boolean).join(' · ');
      variantId = String(variant._id);
    }

    if (dealActive && String(deal.productId) === String(product._id) && !variantId) {
      unitPrice = Math.min(unitPrice, Number(deal.dealPrice));
    }

    if (availableStock < qty) {
      throw new Error(`Insufficient stock for ${product.title}${variantLabel ? ` (${variantLabel})` : ''}. Only ${availableStock} left.`);
    }

    subtotal += unitPrice * qty;
    computedItems.push({
      productId: String(product._id),
      title: product.title,
      slug: product.slug,
      image: Array.isArray(product.images) && product.images[0] ? product.images[0] : '',
      variantLabel,
      variantId,
      price: unitPrice,
      costPrice: Number(product.costPrice || Math.round(unitPrice * 0.82)),
      qty,
    });
  }

  let discount = 0;
  let appliedCouponCode = '';
  let couponDoc: any = undefined;

  if (params.couponCode && params.couponCode.trim()) {
    const check = await validateCouponForSubtotal(
      params.couponCode,
      subtotal,
      params.customerKey || ''
    );
    if (!check.valid) {
      throw new Error(check.message || 'Invalid coupon');
    }
    discount = check.discount;
    appliedCouponCode = check.coupon.code;
    couponDoc = check.coupon;
  }

  const afterDiscount = Math.max(0, subtotal - discount);
  const freeThreshold = Number(settings.freeShippingThreshold ?? 50000);
  let shippingCost = Number(settings.shippingFlat ?? 350);

  if (Array.isArray(settings.cityRates)) {
    const match = settings.cityRates.find(
      (c: any) => String(c.city).toLowerCase() === String(params.city || '').trim().toLowerCase()
    );
    if (match) shippingCost = Number(match.rate);
  }

  if (freeThreshold > 0 && afterDiscount >= freeThreshold) {
    shippingCost = 0;
  }

  const taxRate = Number(settings.taxRate || 0);
  const tax = taxRate > 0 ? Math.round((afterDiscount * taxRate) / 100) : 0;
  const total = afterDiscount + shippingCost + tax;

  return {
    items: computedItems,
    subtotal,
    discount,
    couponCode: appliedCouponCode,
    shippingCost,
    tax,
    total,
    couponDoc,
  };
}
