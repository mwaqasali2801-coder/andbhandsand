window.Store = (() => {
  const CART_KEY = 'memon_cart_v1';
  const WISHLIST_KEY = 'memon_wishlist_v1';
  const COUPON_KEY = 'memon_coupon_v1';

  let customerToken = null;
  let customerUser = null;
  let publicSettings = null;
  let contentCache = null;

  function loadJson(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch {
      return fallback;
    }
  }

  function saveJson(key, val) {
    try {
      localStorage.setItem(key, JSON.stringify(val));
    } catch {
      // ignore storage quota errors
    }
  }

  function getCart() {
    return loadJson(CART_KEY, []);
  }

  function setCart(items) {
    saveJson(CART_KEY, items);
    window.dispatchEvent(new CustomEvent('memon:cart-changed'));
  }

  function addToCart(product, variant = null, qty = 1) {
    const items = getCart();
    const variantId = variant?._id ? String(variant._id) : '';
    const existing = items.find(
      (i) => i.productId === String(product._id) && i.variantId === variantId
    );
    const price = variant ? Number(variant.price || product.price) : Number(product.price);
    const variantLabel = variant
      ? [variant.color, variant.storage, variant.ram].filter(Boolean).join(' · ')
      : '';

    if (existing) {
      existing.qty += qty;
      existing.price = price;
    } else {
      items.push({
        productId: String(product._id),
        slug: product.slug,
        title: product.title,
        image: product.images?.[0] || '',
        variantId,
        variantLabel,
        price,
        qty,
      });
    }
    setCart(items);
  }

  function updateCartQty(index, qty) {
    const items = getCart();
    if (!items[index]) return;
    if (qty <= 0) {
      items.splice(index, 1);
    } else {
      items[index].qty = qty;
    }
    setCart(items);
  }

  function removeFromCart(index) {
    const items = getCart();
    items.splice(index, 1);
    setCart(items);
  }

  function clearCart() {
    setCart([]);
    setCoupon(null);
  }

  function getCartSubtotal() {
    return getCart().reduce((sum, item) => sum + Number(item.price) * Number(item.qty), 0);
  }

  function getCartCount() {
    return getCart().reduce((sum, item) => sum + Number(item.qty), 0);
  }

  function getCoupon() {
    return loadJson(COUPON_KEY, null);
  }

  function setCoupon(coupon) {
    saveJson(COUPON_KEY, coupon);
    window.dispatchEvent(new CustomEvent('memon:cart-changed'));
  }

  function getWishlist() {
    return loadJson(WISHLIST_KEY, []);
  }

  function toggleWishlist(productId) {
    const id = String(productId);
    const list = getWishlist();
    const idx = list.indexOf(id);
    if (idx >= 0) list.splice(idx, 1);
    else list.push(id);
    saveJson(WISHLIST_KEY, list);
    if (customerUser) {
      window.Api.post(`/api/customers/wishlist/${id}`, {}).catch(() => {});
    }
    window.dispatchEvent(new CustomEvent('memon:wishlist-changed'));
    return idx === -1;
  }

  function isWishlisted(productId) {
    return getWishlist().includes(String(productId));
  }

  function formatPKR(amount) {
    return `PKR ${Math.round(Number(amount || 0)).toLocaleString('en-PK')}`;
  }

  function setCustomerSession(token, user) {
    customerToken = token || null;
    customerUser = user || null;
  }

  return {
    getCart,
    addToCart,
    updateCartQty,
    removeFromCart,
    clearCart,
    getCartSubtotal,
    getCartCount,
    getCoupon,
    setCoupon,
    getWishlist,
    toggleWishlist,
    isWishlisted,
    formatPKR,
    setCustomerSession,
    getCustomerToken: () => customerToken,
    getCustomerUser: () => customerUser,
    setSettings: (s) => {
      publicSettings = s;
    },
    getSettings: () => publicSettings || {},
    setContent: (c) => {
      contentCache = c;
    },
    getContent: () => contentCache || {},
  };
})();
