window.UI = (() => {
  function esc(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function toast(message, type = 'success') {
    const root = document.getElementById('toast-root');
    if (!root) return;
    const el = document.createElement('div');
    el.className = 'toast';
    const icon = type === 'error' ? 'fa-circle-exclamation' : 'fa-circle-check';
    el.innerHTML = `<i class="fa-solid ${icon} text-green"></i><span>${esc(message)}</span>`;
    root.appendChild(el);
    setTimeout(() => {
      el.style.opacity = '0';
      el.style.transform = 'translateY(8px)';
      setTimeout(() => el.remove(), 220);
    }, 3200);
  }

  function productCard(p) {
    const img1 = p.images?.[0] || '/src/assets/images/phone_obsidian_pro_1796646734664.jpg';
    const img2 = p.images?.[1] || img1;
    const wish = window.Store.isWishlisted(p._id);
    const hasDiscount = Number(p.compareAtPrice) > Number(p.price);
    const badge = hasDiscount
      ? `Save ${Math.round(((p.compareAtPrice - p.price) / p.compareAtPrice) * 100)}%`
      : p.isNewArrival
        ? 'New'
        : '';

    return `
      <article class="product-card reveal-item" data-id="${esc(p._id)}">
        <div class="product-media">
          ${badge ? `<span class="product-tag">${esc(badge)}</span>` : ''}
          <div class="product-quick-actions">
            <button type="button" class="card-circle-btn js-quick-view" data-slug="${esc(p.slug)}" aria-label="Quick view ${esc(p.title)}">
              <i class="fa-regular fa-eye"></i>
            </button>
            <button type="button" class="card-circle-btn js-wishlist ${wish ? 'active' : ''}" data-id="${esc(p._id)}" aria-label="Toggle wishlist">
              <i class="${wish ? 'fa-solid' : 'fa-regular'} fa-heart"></i>
            </button>
          </div>
          <a href="/product/${esc(p.slug)}" data-link>
            <img src="${esc(img1)}" alt="${esc(p.title)}" class="img-primary" loading="lazy" referrerpolicy="no-referrer" />
            <img src="${esc(img2)}" alt="${esc(p.title)} alternate view" class="img-secondary" loading="lazy" referrerpolicy="no-referrer" />
          </a>
        </div>
        <div class="product-body">
          <div class="product-meta-line">
            <span>${esc(p.brandName)}</span>
            <span aria-hidden="true">·</span>
            <span>${esc(p.condition)}</span>
            <span aria-hidden="true">·</span>
            <span>${esc(p.ptaStatus || 'PTA Approved')}</span>
          </div>
          <a href="/product/${esc(p.slug)}" class="product-title" data-link>${esc(p.title)}</a>
          <div class="product-rating">
            <i class="fa-solid fa-star"></i>
            <span class="tabular">${esc(p.ratingAvg || 4.8)}</span>
            <span style="color:var(--gray-600)">(${esc(p.ratingCount || 0)} reviews)</span>
          </div>
          <div class="product-price-row">
            <span class="price-current tabular">${window.Store.formatPKR(p.price)}</span>
            ${
              hasDiscount
                ? `<span class="price-compare tabular">${window.Store.formatPKR(p.compareAtPrice)}</span>`
                : ''
            }
          </div>
          <button
            type="button"
            class="btn btn-primary btn-sm product-add-btn js-add-cart"
            data-id="${esc(p._id)}"
            ${Number(p.stock) <= 0 ? 'disabled' : ''}
          >
            ${Number(p.stock) <= 0 ? 'Out of Stock' : 'Add to Bag'}
          </button>
        </div>
      </article>
    `;
  }

  function updateHeaderCounts() {
    const cartCount = window.Store.getCartCount();
    const wishCount = window.Store.getWishlist().length;
    const cartEl = document.getElementById('cart-count');
    const drawerEl = document.getElementById('drawer-cart-count');
    const mbnEl = document.getElementById('mbn-cart-count');
    const wishEl = document.getElementById('wishlist-count');
    if (cartEl) cartEl.textContent = String(cartCount);
    if (drawerEl) drawerEl.textContent = String(cartCount);
    if (mbnEl) mbnEl.textContent = String(cartCount);
    if (wishEl) wishEl.textContent = String(wishCount);
  }

  function renderCartDrawer() {
    updateHeaderCounts();
    const items = window.Store.getCart();
    const listEl = document.getElementById('cart-drawer-items');
    const subEl = document.getElementById('drawer-subtotal');
    const freeText = document.getElementById('free-ship-text');
    const freeFill = document.getElementById('free-ship-fill');
    const discRow = document.getElementById('drawer-discount-row');
    const discEl = document.getElementById('drawer-discount');
    const tagEl = document.getElementById('drawer-coupon-tag');
    if (!listEl) return;

    const settings = window.Store.getSettings();
    const threshold = Number(settings.freeShippingThreshold ?? 50000);
    const subtotal = window.Store.getCartSubtotal();
    const pct = threshold > 0 ? Math.min(100, Math.round((subtotal / threshold) * 100)) : 100;

    if (freeFill) freeFill.style.width = `${pct}%`;
    if (freeText) {
      freeText.textContent =
        subtotal >= threshold
          ? 'You unlocked FREE express delivery across Pakistan.'
          : `Add ${window.Store.formatPKR(threshold - subtotal)} more for FREE nationwide delivery.`;
    }

    if (!items.length) {
      listEl.innerHTML = `
        <div style="text-align:center;padding:48px 16px;color:var(--gray-600)">
          <i class="fa-solid fa-bag-shopping" style="font-size:34px;color:var(--green);margin-bottom:12px"></i>
          <p style="margin:0 0 14px;font-weight:600;color:var(--ink)">Your shopping bag is empty</p>
          <a href="/shop" class="btn btn-primary btn-sm" data-link>Browse Smartphones</a>
        </div>
      `;
    } else {
      listEl.innerHTML = items
        .map(
          (item, idx) => `
          <div class="cart-item-row">
            <img src="${esc(item.image || '/src/assets/images/phone_obsidian_pro_1796646734664.jpg')}" alt="${esc(item.title)}" referrerpolicy="no-referrer" />
            <div>
              <div style="display:flex;justify-content:space-between;gap:8px">
                <a href="/product/${esc(item.slug)}" style="font-weight:700;font-size:14px" data-link>${esc(item.title)}</a>
                <button type="button" class="icon-btn js-cart-remove" data-idx="${idx}" style="width:28px;height:28px" aria-label="Remove item">
                  <i class="fa-solid fa-trash-can" style="font-size:12px"></i>
                </button>
              </div>
              ${item.variantLabel ? `<div style="font-size:12px;color:var(--gray-600)">${esc(item.variantLabel)}</div>` : ''}
              <div style="display:flex;align-items:center;justify-content:space-between;margin-top:8px">
                <div class="qty-stepper">
                  <button type="button" class="js-cart-qty" data-idx="${idx}" data-delta="-1">-</button>
                  <span>${item.qty}</span>
                  <button type="button" class="js-cart-qty" data-idx="${idx}" data-delta="1">+</button>
                </div>
                <strong class="tabular">${window.Store.formatPKR(item.price * item.qty)}</strong>
              </div>
            </div>
          </div>
        `
        )
        .join('');
    }

    if (subEl) subEl.textContent = window.Store.formatPKR(subtotal);

    const coupon = window.Store.getCoupon();
    if (coupon && subtotal > 0 && discRow && discEl && tagEl) {
      discRow.classList.remove('hidden');
      tagEl.textContent = coupon.code;
      discEl.textContent = `-${window.Store.formatPKR(coupon.discount)}`;
    } else if (discRow) {
      discRow.classList.add('hidden');
    }
  }

  function openCartDrawer() {
    renderCartDrawer();
    document.getElementById('cart-backdrop')?.classList.add('open');
    document.getElementById('cart-drawer')?.classList.add('open');
  }

  function closeCartDrawer() {
    document.getElementById('cart-backdrop')?.classList.remove('open');
    document.getElementById('cart-drawer')?.classList.remove('open');
  }

  function openMobileDrawer() {
    document.getElementById('mobile-drawer-backdrop')?.classList.add('open');
    document.getElementById('mobile-drawer')?.classList.add('open');
  }

  function closeMobileDrawer() {
    document.getElementById('mobile-drawer-backdrop')?.classList.remove('open');
    document.getElementById('mobile-drawer')?.classList.remove('open');
  }

  function openSearchOverlay() {
    const overlay = document.getElementById('search-overlay');
    const input = document.getElementById('live-search-input');
    if (!overlay) return;
    overlay.classList.add('open');
    setTimeout(() => input?.focus(), 60);
    runLiveSearch('');
  }

  function closeSearchOverlay() {
    document.getElementById('search-overlay')?.classList.remove('open');
  }

  async function runLiveSearch(q) {
    const resultsEl = document.getElementById('live-search-results');
    if (!resultsEl) return;
    try {
      const data = await window.Api.get(`/api/search?q=${encodeURIComponent(q)}`);
      if (!data.items?.length) {
        resultsEl.innerHTML = `<p style="color:var(--gray-600);padding:12px">No phones matched "${esc(q)}".</p>`;
        return;
      }
      resultsEl.innerHTML = data.items
        .map(
          (p) => `
          <a href="/product/${esc(p.slug)}" class="search-hit" data-link>
            <img src="${esc(p.images?.[0] || '')}" alt="${esc(p.title)}" referrerpolicy="no-referrer" />
            <div style="flex:1">
              <div style="font-weight:700">${esc(p.title)}</div>
              <div style="font-size:12px;color:var(--gray-600)">${esc(p.brandName)} · ${esc(p.specs?.storage || '')} · ${esc(p.ptaStatus || 'PTA Approved')}</div>
            </div>
            <strong class="tabular">${window.Store.formatPKR(p.price)}</strong>
          </a>
        `
        )
        .join('');
    } catch {
      resultsEl.innerHTML = '';
    }
  }

  async function openQuickView(slug) {
    const modal = document.getElementById('quick-view-modal');
    const body = document.getElementById('qv-body');
    if (!modal || !body) return;
    body.innerHTML = `<div class="skeleton" style="height:280px"></div>`;
    modal.classList.add('open');
    try {
      const { product } = await window.Api.get(`/api/products/${encodeURIComponent(slug)}`);
      const v0 = product.variants?.[0] || null;
      const activePrice = v0 ? v0.price : product.price;
      body.innerHTML = `
        <div class="pdp-grid" style="gap:24px">
          <div class="pdp-main-img">
            <img src="${esc(product.images?.[0] || '')}" alt="${esc(product.title)}" referrerpolicy="no-referrer" />
          </div>
          <div>
            <div class="product-meta-line" style="margin-bottom:8px">
              <span>${esc(product.brandName)}</span> · <span>${esc(product.condition)}</span> · <span>${esc(product.ptaStatus)}</span>
            </div>
            <h2 style="font-size:24px;margin-bottom:10px">${esc(product.title)}</h2>
            <div class="price-current tabular" id="qv-price" style="font-size:22px;margin-bottom:14px">${window.Store.formatPKR(activePrice)}</div>
            <p style="font-size:14px;color:var(--gray-600);margin-bottom:16px">${esc(product.description)}</p>
            ${
              product.variants?.length
                ? `<div class="variant-swatches" id="qv-variants">
                    ${product.variants
                      .map(
                        (v, i) => `
                        <button type="button" class="variant-chip ${i === 0 ? 'active' : ''}" data-vid="${esc(v._id)}" data-price="${v.price}">
                          <span class="swatch-dot" style="background:${esc(v.colorHex || '#111')}"></span>
                          <span>${esc(v.color)} · ${esc(v.storage)}</span>
                        </button>`
                      )
                      .join('')}
                  </div>`
                : ''
            }
            <div style="display:flex;gap:10px;margin-top:18px;flex-wrap:wrap">
              <button type="button" class="btn btn-primary" id="qv-add-btn">Add to Bag</button>
              <a href="/product/${esc(product.slug)}" class="btn btn-outline" data-link id="qv-full-link">Full Specifications</a>
            </div>
          </div>
        </div>
      `;

      let selectedVariant = v0;
      body.querySelectorAll('.variant-chip').forEach((chip) => {
        chip.addEventListener('click', () => {
          body.querySelectorAll('.variant-chip').forEach((c) => c.classList.remove('active'));
          chip.classList.add('active');
          selectedVariant = product.variants.find((v) => String(v._id) === chip.dataset.vid);
          const pEl = document.getElementById('qv-price');
          if (pEl && selectedVariant) pEl.textContent = window.Store.formatPKR(selectedVariant.price);
        });
      });

      document.getElementById('qv-add-btn')?.addEventListener('click', (e) => {
        window.Store.addToCart(product, selectedVariant, 1);
        window.Motion.flyToCart(e.currentTarget);
        modal.classList.remove('open');
        openCartDrawer();
        toast(`${product.title} added to bag`);
      });

      document.getElementById('qv-full-link')?.addEventListener('click', () => {
        modal.classList.remove('open');
      });
    } catch (err) {
      body.innerHTML = `<p>${esc(err.message)}</p>`;
    }
  }

  function bindGlobalUi() {
    document.getElementById('cart-open-btn')?.addEventListener('click', openCartDrawer);
    document.getElementById('mbn-cart-btn')?.addEventListener('click', openCartDrawer);
    document.getElementById('cart-close-btn')?.addEventListener('click', closeCartDrawer);
    document.getElementById('cart-backdrop')?.addEventListener('click', closeCartDrawer);
    document.getElementById('drawer-view-cart')?.addEventListener('click', closeCartDrawer);
    document.getElementById('drawer-checkout')?.addEventListener('click', closeCartDrawer);

    document.getElementById('mobile-menu-open')?.addEventListener('click', openMobileDrawer);
    document.getElementById('mobile-menu-close')?.addEventListener('click', closeMobileDrawer);
    document.getElementById('mobile-drawer-backdrop')?.addEventListener('click', closeMobileDrawer);

    document.getElementById('search-open-btn')?.addEventListener('click', openSearchOverlay);
    document.getElementById('search-close-btn')?.addEventListener('click', closeSearchOverlay);
    document.getElementById('search-overlay')?.addEventListener('click', (e) => {
      if (e.target.id === 'search-overlay') closeSearchOverlay();
    });

    document.getElementById('qv-close')?.addEventListener('click', () => {
      document.getElementById('quick-view-modal')?.classList.remove('open');
    });

    let searchDebounce;
    document.getElementById('live-search-input')?.addEventListener('input', (e) => {
      clearTimeout(searchDebounce);
      searchDebounce = setTimeout(() => runLiveSearch(e.target.value), 200);
    });

    document.getElementById('drawer-coupon-apply')?.addEventListener('click', async () => {
      const code = document.getElementById('drawer-coupon-input')?.value?.trim();
      if (!code) return;
      try {
        const res = await window.Api.post('/api/coupons/validate', {
          code,
          subtotal: window.Store.getCartSubtotal(),
        });
        window.Store.setCoupon(res);
        toast(`Coupon ${res.code} applied!`);
      } catch (err) {
        toast(err.message, 'error');
      }
    });

    document.addEventListener('click', async (e) => {
      const qtyBtn = e.target.closest('.js-cart-qty');
      if (qtyBtn) {
        const idx = Number(qtyBtn.dataset.idx);
        const delta = Number(qtyBtn.dataset.delta);
        const cur = window.Store.getCart()[idx]?.qty || 1;
        window.Store.updateCartQty(idx, cur + delta);
        return;
      }

      const remBtn = e.target.closest('.js-cart-remove');
      if (remBtn) {
        window.Store.removeFromCart(Number(remBtn.dataset.idx));
        return;
      }

      const qvBtn = e.target.closest('.js-quick-view');
      if (qvBtn) {
        openQuickView(qvBtn.dataset.slug);
        return;
      }

      const wishBtn = e.target.closest('.js-wishlist');
      if (wishBtn) {
        const added = window.Store.toggleWishlist(wishBtn.dataset.id);
        wishBtn.classList.toggle('active', added);
        wishBtn.innerHTML = `<i class="${added ? 'fa-solid' : 'fa-regular'} fa-heart"></i>`;
        toast(added ? 'Saved to wishlist' : 'Removed from wishlist');
        return;
      }

      const addBtn = e.target.closest('.js-add-cart');
      if (addBtn) {
        const id = addBtn.dataset.id;
        try {
          const { product } = await window.Api.get(`/api/products/${encodeURIComponent(id)}`);
          const v = product.variants?.[0] || null;
          window.Store.addToCart(product, v, 1);
          window.Motion.flyToCart(addBtn);
          renderCartDrawer();
          toast(`${product.title} added to bag`);
        } catch (err) {
          toast(err.message, 'error');
        }
      }
    });

    window.addEventListener('memon:cart-changed', renderCartDrawer);
    window.addEventListener('memon:wishlist-changed', updateHeaderCounts);
    renderCartDrawer();
  }

  return {
    esc,
    toast,
    productCard,
    updateHeaderCounts,
    renderCartDrawer,
    openCartDrawer,
    closeCartDrawer,
    closeMobileDrawer,
    closeSearchOverlay,
    bindGlobalUi,
  };
})();
