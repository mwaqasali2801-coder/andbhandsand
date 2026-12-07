window.Pages = (() => {
  const esc = (s) => window.UI.esc(s);
  const fmt = (n) => window.Store.formatPKR(n);

  function buildMarquee(items, direction = 'forward', dark = false) {
    const safeItems = items && items.length ? items : ['MEMON PHONES', 'PTA APPROVED', '1 YEAR WARRANTY'];
    const sep = dark ? '·' : '<i class="fa-solid fa-star-of-life" style="font-size:10px"></i>';
    const groupHtml = safeItems
      .map((item) => `<span class="marquee-item"><span>${esc(item)}</span>${sep}</span>`)
      .join('');
    return `
      <div class="marquee-band ${dark ? 'marquee-band--dark' : 'marquee-band--green'}" data-scroll-section>
        <div class="marquee-track" data-direction="${direction}">
          <div class="marquee-group">${groupHtml}</div>
          <div class="marquee-group" aria-hidden="true">${groupHtml}</div>
          <div class="marquee-group" aria-hidden="true">${groupHtml}</div>
          <div class="marquee-group" aria-hidden="true">${groupHtml}</div>
        </div>
      </div>
    `;
  }

  async function renderHome(main) {
    main.innerHTML = `<div class="container section"><div class="skeleton" style="height:440px"></div></div>`;
    const [content, brandsRes, trendingRes] = await Promise.all([
      window.Api.get('/api/content'),
      window.Api.get('/api/brands'),
      window.Api.get('/api/products?trending=true&limit=8'),
    ]);

    window.Store.setContent(content);
    const slides = content.heroSlides?.length
      ? content.heroSlides
      : [
          {
            title: 'Titanium Flagships. Officially PTA Approved.',
            subtitle: '100% original smartphones with 1-year warranty and nationwide express delivery.',
            buttonText: 'Shop Now',
            buttonLink: '/shop',
            image: '/src/assets/images/hero_flagship_showcase_1796646733906.jpg',
            badge: 'New Arrivals',
          },
        ];

    const deal = content.dealOfTheDay;
    const brands = brandsRes.items || [];
    const trending = trendingRes.items || [];
    const collections = content.collections || [];
    const testimonials = content.testimonials || [];
    const gallery = content.gallery || [];

    main.innerHTML = `
      <!-- Hero Slider -->
      <section class="hero-section" data-scroll-section>
        <div class="hero-blob hero-blob--1" data-scroll data-scroll-speed="1"></div>
        <div class="hero-blob hero-blob--2" data-scroll data-scroll-speed="-1"></div>
        <div class="container hero-grid">
          <div>
            <div class="hero-kicker hero-stagger" id="hero-badge">${esc(slides[0].badge || 'Official Store')}</div>
            <h1 class="hero-title hero-stagger" id="hero-title">${esc(slides[0].title)}</h1>
            <p class="hero-sub hero-stagger" id="hero-sub">${esc(slides[0].subtitle)}</p>
            <div class="hero-cta-row hero-stagger">
              <a href="${esc(slides[0].buttonLink || '/shop')}" class="btn btn-primary" id="hero-cta" data-link>
                ${esc(slides[0].buttonText || 'Shop Now')} <i class="fa-solid fa-arrow-right"></i>
              </a>
              <a href="/track" class="btn btn-outline" data-link>Track Order</a>
            </div>
            ${
              slides.length > 1
                ? `<div class="hero-dots">
                    ${slides
                      .map(
                        (_, i) =>
                          `<button type="button" class="hero-dot ${i === 0 ? 'active' : ''}" data-slide="${i}" aria-label="Slide ${i + 1}"></button>`
                      )
                      .join('')}
                  </div>`
                : ''
            }
          </div>
          <div class="hero-media-frame hero-float" data-scroll data-scroll-speed="0.8">
            <img src="${esc(slides[0].image)}" alt="${esc(slides[0].title)}" id="hero-image" referrerpolicy="no-referrer" />
          </div>
        </div>
      </section>

      <!-- Marquee 1 -->
      ${buildMarquee(content.marqueePrimary, 'forward', false)}

      <!-- Brand Tiles -->
      <section class="section" data-scroll-section>
        <div class="container">
          <div class="section-head">
            <div>
              <div class="section-kicker">Official Lineup</div>
              <h2 class="section-title">Shop by Brand</h2>
            </div>
            <a href="/shop" class="btn btn-outline btn-sm" data-link>All Brands</a>
          </div>
          <div class="brand-tiles-row reveal-grid">
            ${brands
              .map(
                (b) => `
              <a href="/shop?brand=${encodeURIComponent(b.name)}" class="brand-tile reveal-item" data-link>
                <div class="brand-circle"><i class="fa-solid fa-mobile-screen-button"></i></div>
                <span class="brand-tile-name">${esc(b.name)}</span>
              </a>`
              )
              .join('')}
          </div>
        </div>
      </section>

      <!-- Featured Collections -->
      <section class="section section--alt" data-scroll-section>
        <div class="container">
          <div class="section-head">
            <div>
              <div class="section-kicker">Curated Series</div>
              <h2 class="section-title">Featured Collections</h2>
            </div>
          </div>
          <div class="collections-grid reveal-grid">
            ${collections
              .map(
                (c) => `
              <a href="${esc(c.buttonLink || '/shop')}" class="collection-card reveal-item" data-link>
                <img src="${esc(c.image)}" alt="${esc(c.title)}" loading="lazy" referrerpolicy="no-referrer" />
                <div class="collection-scrim">
                  <h3>${esc(c.title)}</h3>
                  <p>${esc(c.subtitle)}</p>
                  <span class="collection-cta">${esc(c.buttonText || 'Explore')} <i class="fa-solid fa-arrow-right"></i></span>
                </div>
              </a>`
              )
              .join('')}
          </div>
        </div>
      </section>

      <!-- Trending Phones -->
      <section class="section" data-scroll-section>
        <div class="container">
          <div class="section-head">
            <div>
              <div class="section-kicker">Most Requested</div>
              <h2 class="section-title">Trending Smartphones</h2>
            </div>
            <a href="/shop" class="btn btn-outline btn-sm" data-link>View All Phones</a>
          </div>
          <div class="products-grid reveal-grid">
            ${trending.map((p) => window.UI.productCard(p)).join('')}
          </div>
        </div>
      </section>

      <!-- Marquee 2 (Opposite Direction) -->
      ${buildMarquee(content.marqueeSecondary, 'reverse', true)}

      <!-- Deal of the Day -->
      ${
        deal && deal.product
          ? `
        <section class="section" data-scroll-section>
          <div class="container">
            <div class="deal-banner">
              <div>
                <div class="deal-kicker">Deal of the Day</div>
                <h2>${esc(deal.product.title)}</h2>
                <p style="color:rgba(255,255,255,0.78);margin:0 0 14px">${esc(deal.product.description)}</p>
                <div style="display:flex;align-items:baseline;gap:14px">
                  <span class="tabular" style="font-size:28px;font-weight:800;color:var(--green-lime)">${fmt(deal.dealPrice)}</span>
                  <span class="tabular" style="text-decoration:line-through;color:rgba(255,255,255,0.5)">${fmt(deal.product.price)}</span>
                </div>
                <div class="deal-countdown" id="deal-countdown" data-ends="${esc(deal.endsAt)}">
                  <div class="cd-box"><span class="cd-val" id="cd-h">00</span><span class="cd-lbl">Hours</span></div>
                  <div class="cd-box"><span class="cd-val" id="cd-m">00</span><span class="cd-lbl">Mins</span></div>
                  <div class="cd-box"><span class="cd-val" id="cd-s">00</span><span class="cd-lbl">Secs</span></div>
                </div>
                <div style="display:flex;gap:12px;flex-wrap:wrap">
                  <a href="/product/${esc(deal.product.slug)}" class="btn btn-primary" data-link>Claim Deal Now</a>
                </div>
              </div>
              <div class="deal-media">
                <img src="${esc(deal.product.images?.[0] || '')}" alt="${esc(deal.product.title)}" referrerpolicy="no-referrer" />
              </div>
            </div>
          </div>
        </section>`
          : ''
      }

      <!-- Why Choose Us -->
      <section class="section section--alt" data-scroll-section>
        <div class="container">
          <div class="section-head">
            <div>
              <div class="section-kicker">The Memon Standard</div>
              <h2 class="section-title">Why Choose Memon Phones</h2>
            </div>
          </div>
          <div class="trust-grid reveal-grid">
            <div class="trust-box reveal-item">
              <div class="trust-icon"><i class="fa-solid fa-shield-halved"></i></div>
              <h3>100% Original Devices</h3>
              <p>Factory-sealed and DIRBS-verified IMEI units sourced directly from authorized distributors.</p>
            </div>
            <div class="trust-box reveal-item">
              <div class="trust-icon"><i class="fa-solid fa-award"></i></div>
              <h3>1 Year Official Warranty</h3>
              <p>Complete brand warranty coverage plus 7-day replacement protection on every handset.</p>
            </div>
            <div class="trust-box reveal-item">
              <div class="trust-icon"><i class="fa-solid fa-truck-fast"></i></div>
              <h3>Fast Insured Delivery</h3>
              <p>Same-day courier in Karachi and 24–48 hour tracked nationwide shipping via TCS &amp; Leopards.</p>
            </div>
            <div class="trust-box reveal-item">
              <div class="trust-icon"><i class="fa-solid fa-headset"></i></div>
              <h3>24/7 WhatsApp Support</h3>
              <p>Speak directly with our smartphone specialists before ordering or during setup.</p>
            </div>
          </div>
        </div>
      </section>

      <!-- Testimonials -->
      ${
        testimonials.length
          ? `<section class="section" data-scroll-section>
              <div class="container">
                <div class="section-head">
                  <div>
                    <div class="section-kicker">Customer Stories</div>
                    <h2 class="section-title">Trusted Across Pakistan</h2>
                  </div>
                </div>
                <div class="testimonials-grid reveal-grid">
                  ${testimonials
                    .map(
                      (t) => `
                    <div class="testimonial-card reveal-item">
                      <div class="product-rating">
                        <i class="fa-solid fa-star"></i><i class="fa-solid fa-star"></i><i class="fa-solid fa-star"></i><i class="fa-solid fa-star"></i><i class="fa-solid fa-star"></i>
                      </div>
                      <p class="testimonial-quote">"${esc(t.meta?.quote || t.subtitle)}"</p>
                      <div class="testimonial-author">${esc(t.title)} · ${esc(t.subtitle)}</div>
                    </div>`
                    )
                    .join('')}
                </div>
              </div>
            </section>`
          : ''
      }

      <!-- Gallery & Newsletter -->
      <section class="section section--alt" data-scroll-section>
        <div class="container">
          ${
            gallery.length
              ? `<div class="section-head">
                  <div>
                    <div class="section-kicker">@memonphones</div>
                    <h2 class="section-title">In The Studio</h2>
                  </div>
                </div>
                <div class="gallery-grid" style="margin-bottom:48px">
                  ${gallery
                    .map(
                      (g) => `
                    <a href="/shop" class="gallery-tile" data-link>
                      <img src="${esc(g.image)}" alt="${esc(g.title)}" loading="lazy" referrerpolicy="no-referrer" />
                    </a>`
                    )
                    .join('')}
                </div>`
              : ''
          }
          <div class="newsletter-box">
            <div>
              <h3 style="font-size:24px;margin-bottom:6px">Get Flash Drop Alerts &amp; Exclusive PKR Deals</h3>
              <p style="margin:0;color:var(--gray-600)">Join 12,000+ buyers receiving early restock notifications and coupon codes.</p>
            </div>
            <form class="newsletter-form" id="newsletter-form">
              <input type="email" id="newsletter-email" required placeholder="Enter your email address" />
              <button type="submit" class="btn btn-primary">Subscribe</button>
            </form>
          </div>
        </div>
      </section>
    `;

    // Hero slide crossfade rotation
    let activeSlide = 0;
    const setSlide = (idx) => {
      activeSlide = idx % slides.length;
      const s = slides[activeSlide];
      const titleEl = document.getElementById('hero-title');
      const subEl = document.getElementById('hero-sub');
      const badgeEl = document.getElementById('hero-badge');
      const ctaEl = document.getElementById('hero-cta');
      const imgEl = document.getElementById('hero-image');
      if (!titleEl || !imgEl) return;
      document.querySelectorAll('.hero-dot').forEach((d, i) => d.classList.toggle('active', i === activeSlide));
      if (window.gsap) {
        window.gsap.to([titleEl, subEl, imgEl], {
          opacity: 0,
          duration: 0.2,
          onComplete: () => {
            titleEl.textContent = s.title;
            subEl.textContent = s.subtitle;
            if (badgeEl) badgeEl.textContent = s.badge || 'Official Store';
            if (ctaEl) {
              ctaEl.href = s.buttonLink || '/shop';
              ctaEl.innerHTML = `${esc(s.buttonText || 'Shop Now')} <i class="fa-solid fa-arrow-right"></i>`;
            }
            imgEl.src = s.image;
            window.gsap.to([titleEl, subEl, imgEl], { opacity: 1, duration: 0.3 });
          },
        });
      }
    };

    document.querySelectorAll('.hero-dot').forEach((dot) => {
      dot.addEventListener('click', () => setSlide(Number(dot.dataset.slide)));
    });
    if (window._heroTimer) clearInterval(window._heroTimer);
    if (slides.length > 1) {
      window._heroTimer = setInterval(() => setSlide(activeSlide + 1), 6000);
    }

    // Countdown timer
    const cdEl = document.getElementById('deal-countdown');
    if (window._cdTimer) clearInterval(window._cdTimer);
    if (cdEl) {
      const targetMs = new Date(cdEl.dataset.ends).getTime();
      const tick = () => {
        const diff = Math.max(0, targetMs - Date.now());
        const hrs = Math.floor(diff / 3600000);
        const mins = Math.floor((diff % 3600000) / 60000);
        const secs = Math.floor((diff % 60000) / 1000);
        const hEl = document.getElementById('cd-h');
        const mEl = document.getElementById('cd-m');
        const sEl = document.getElementById('cd-s');
        if (hEl) hEl.textContent = String(hrs).padStart(2, '0');
        if (mEl) mEl.textContent = String(mins).padStart(2, '0');
        if (sEl) sEl.textContent = String(secs).padStart(2, '0');
      };
      tick();
      window._cdTimer = setInterval(tick, 1000);
    }

    document.getElementById('newsletter-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const email = document.getElementById('newsletter-email')?.value;
      try {
        const res = await window.Api.post('/api/subscribe', { email });
        window.UI.toast(res.message || 'Subscribed!');
        e.target.reset();
      } catch (err) {
        window.UI.toast(err.message, 'error');
      }
    });
  }

  async function renderShop(main, params = {}) {
    const queryParams = new URLSearchParams(window.location.search);
    const initialCategory = params.slug || queryParams.get('category') || '';
    const state = {
      brand: queryParams.get('brand') || '',
      category: initialCategory,
      priceMax: queryParams.get('priceMax') || '',
      ram: '',
      storage: '',
      condition: '',
      availability: '',
      sort: queryParams.get('sort') || 'featured',
      featured: queryParams.get('featured') || '',
      newArrival: queryParams.get('newArrival') || '',
      q: queryParams.get('q') || '',
      page: 1,
      view: 'grid',
    };

    const [brandsRes, catsRes] = await Promise.all([
      window.Api.get('/api/brands'),
      window.Api.get('/api/categories'),
    ]);

    main.innerHTML = `
      <section class="section" data-scroll-section>
        <div class="container">
          <div class="section-head">
            <div>
              <div class="section-kicker">Smartphone Catalog</div>
              <h1 class="section-title">${state.category ? esc(state.category.replace(/-/g, ' ')) : 'All Smartphones'}</h1>
            </div>
            <span id="shop-count-label" class="tabular" style="color:var(--gray-600);font-weight:600">Loading...</span>
          </div>

          <div class="shop-layout">
            <aside class="filter-sidebar">
              <div class="filter-group">
                <h4>Search</h4>
                <input type="search" id="f-q" class="text-input" style="width:100%" value="${esc(state.q)}" placeholder="Model or keyword..." />
              </div>

              <div class="filter-group">
                <h4>Brand</h4>
                <div class="filter-options">
                  <label><input type="radio" name="f-brand" value="" ${!state.brand ? 'checked' : ''} /> All Brands</label>
                  ${(brandsRes.items || [])
                    .map(
                      (b) =>
                        `<label><input type="radio" name="f-brand" value="${esc(b.name)}" ${
                          state.brand.toLowerCase() === b.name.toLowerCase() ? 'checked' : ''
                        } /> ${esc(b.name)}</label>`
                    )
                    .join('')}
                </div>
              </div>

              <div class="filter-group">
                <h4>Collection</h4>
                <select id="f-category" class="select-input" style="width:100%">
                  <option value="">All Collections</option>
                  ${(catsRes.items || [])
                    .map(
                      (c) =>
                        `<option value="${esc(c.slug)}" ${
                          state.category === c.slug ? 'selected' : ''
                        }>${esc(c.name)}</option>`
                    )
                    .join('')}
                </select>
              </div>

              <div class="filter-group">
                <h4>Max Price: <span id="f-price-val" class="tabular">Any</span></h4>
                <input type="range" id="f-price" min="40000" max="700000" step="10000" value="700000" style="width:100%;accent-color:var(--green)" />
              </div>

              <div class="filter-group">
                <h4>RAM &amp; Storage</h4>
                <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">
                  <select id="f-ram" class="select-input">
                    <option value="">Any RAM</option>
                    <option value="6GB">6GB</option>
                    <option value="8GB">8GB</option>
                    <option value="12GB">12GB</option>
                    <option value="16GB">16GB</option>
                  </select>
                  <select id="f-storage" class="select-input">
                    <option value="">Any Storage</option>
                    <option value="128GB">128GB</option>
                    <option value="256GB">256GB</option>
                    <option value="512GB">512GB</option>
                    <option value="1TB">1TB</option>
                  </select>
                </div>
              </div>

              <div class="filter-group">
                <h4>Condition</h4>
                <select id="f-condition" class="select-input" style="width:100%">
                  <option value="">Any Condition</option>
                  <option value="New">Brand New</option>
                  <option value="Open Box">Open Box</option>
                  <option value="Used">Pre-Owned</option>
                </select>
              </div>

              <div class="filter-group">
                <label style="display:flex;align-items:center;gap:8px;font-size:13px;font-weight:600;cursor:pointer">
                  <input type="checkbox" id="f-stock" /> In Stock Only
                </label>
              </div>

              <button type="button" class="btn btn-outline btn-sm" id="f-reset">Reset Filters</button>
            </aside>

            <div>
              <div class="shop-toolbar">
                <div class="shop-toolbar-controls">
                  <select id="f-sort" class="select-input">
                    <option value="featured" ${state.sort === 'featured' ? 'selected' : ''}>Sort: Featured</option>
                    <option value="price_asc">Price: Low to High</option>
                    <option value="price_desc">Price: High to Low</option>
                    <option value="newest">Newest Arrivals</option>
                    <option value="best_selling">Best Selling</option>
                  </select>
                </div>
                <div class="shop-toolbar-controls">
                  <button type="button" class="icon-btn" id="view-grid-btn" aria-label="Grid view"><i class="fa-solid fa-grip"></i></button>
                  <button type="button" class="icon-btn" id="view-list-btn" aria-label="List view"><i class="fa-solid fa-list"></i></button>
                </div>
              </div>

              <div class="products-grid" id="shop-products-grid">
                ${Array(6).fill('<div class="skeleton" style="height:360px"></div>').join('')}
              </div>

              <div style="text-align:center;margin-top:32px" id="shop-pagination"></div>
            </div>
          </div>
        </div>
      </section>
    `;

    async function loadProducts(append = false) {
      const grid = document.getElementById('shop-products-grid');
      if (!grid) return;
      if (!append) {
        grid.innerHTML = Array(6).fill('<div class="skeleton" style="height:360px"></div>').join('');
      }
      const qs = new URLSearchParams();
      if (state.brand) qs.set('brand', state.brand);
      if (state.category) qs.set('category', state.category);
      if (state.priceMax && Number(state.priceMax) < 700000) qs.set('priceMax', state.priceMax);
      if (state.ram) qs.set('ram', state.ram);
      if (state.storage) qs.set('storage', state.storage);
      if (state.condition) qs.set('condition', state.condition);
      if (state.availability) qs.set('availability', state.availability);
      if (state.featured) qs.set('featured', state.featured);
      if (state.newArrival) qs.set('newArrival', state.newArrival);
      if (state.q) qs.set('q', state.q);
      qs.set('sort', state.sort);
      qs.set('page', String(state.page));
      qs.set('limit', '12');

      const res = await window.Api.get(`/api/products?${qs.toString()}`);
      const countEl = document.getElementById('shop-count-label');
      if (countEl) countEl.textContent = `${res.pagination.total} device(s)`;

      if (!res.items.length && !append) {
        grid.innerHTML = `
          <div class="panel-card" style="grid-column:1/-1;text-align:center;padding:48px">
            <h3>No smartphones matched these filters</h3>
            <p style="color:var(--gray-600)">Try adjusting price, RAM, or brand filters.</p>
          </div>
        `;
      } else {
        const html = res.items.map((p) => window.UI.productCard(p)).join('');
        if (append) grid.insertAdjacentHTML('beforeend', html);
        else grid.innerHTML = html;
      }

      const pagEl = document.getElementById('shop-pagination');
      if (pagEl) {
        pagEl.innerHTML =
          res.pagination.page < res.pagination.pages
            ? `<button type="button" class="btn btn-outline" id="shop-load-more">Load More Phones</button>`
            : '';
        document.getElementById('shop-load-more')?.addEventListener('click', () => {
          state.page += 1;
          loadProducts(true);
        });
      }

      grid.classList.toggle('products-grid--list', state.view === 'list');
      window.Motion.animateEntrance();
      window.Motion.refreshScroll(false);
    }

    let qTimer;
    document.getElementById('f-q')?.addEventListener('input', (e) => {
      clearTimeout(qTimer);
      qTimer = setTimeout(() => {
        state.q = e.target.value;
        state.page = 1;
        loadProducts();
      }, 220);
    });
    document.querySelectorAll('input[name="f-brand"]').forEach((r) =>
      r.addEventListener('change', (e) => {
        state.brand = e.target.value;
        state.page = 1;
        loadProducts();
      })
    );
    document.getElementById('f-category')?.addEventListener('change', (e) => {
      state.category = e.target.value;
      state.page = 1;
      loadProducts();
    });
    document.getElementById('f-price')?.addEventListener('input', (e) => {
      const val = Number(e.target.value);
      state.priceMax = val < 700000 ? String(val) : '';
      const lbl = document.getElementById('f-price-val');
      if (lbl) lbl.textContent = val < 700000 ? fmt(val) : 'Any';
    });
    document.getElementById('f-price')?.addEventListener('change', () => {
      state.page = 1;
      loadProducts();
    });
    ['f-ram', 'f-storage', 'f-condition', 'f-sort'].forEach((id) => {
      document.getElementById(id)?.addEventListener('change', (e) => {
        state[id.replace('f-', '')] = e.target.value;
        state.page = 1;
        loadProducts();
      });
    });
    document.getElementById('f-stock')?.addEventListener('change', (e) => {
      state.availability = e.target.checked ? 'in_stock' : '';
      state.page = 1;
      loadProducts();
    });
    document.getElementById('f-reset')?.addEventListener('click', () => {
      window.Router.navigate('/shop');
    });
    document.getElementById('view-grid-btn')?.addEventListener('click', () => {
      state.view = 'grid';
      document.getElementById('shop-products-grid')?.classList.remove('products-grid--list');
    });
    document.getElementById('view-list-btn')?.addEventListener('click', () => {
      state.view = 'list';
      document.getElementById('shop-products-grid')?.classList.add('products-grid--list');
    });

    await loadProducts();
  }

  async function renderProductDetail(main, params) {
    main.innerHTML = `<div class="container section"><div class="skeleton" style="height:480px"></div></div>`;
    const { product, reviews, dealPrice } = await window.Api.get(
      `/api/products/${encodeURIComponent(params.slug)}`
    );
    const relatedRes = await window.Api.get(`/api/products/${encodeURIComponent(product._id)}/related`);
    const settings = window.Store.getSettings();
    const waNum = settings.whatsapp || '923001234567';

    let selectedVariant = product.variants?.[0] || null;
    let qty = 1;
    const basePrice = dealPrice || (selectedVariant ? selectedVariant.price : product.price);
    const activeStock = selectedVariant ? selectedVariant.stock : product.stock;

    main.innerHTML = `
      <section class="section" data-scroll-section>
        <div class="container">
          <div class="product-meta-line" style="margin-bottom:20px">
            <a href="/" data-link>Home</a> / <a href="/shop" data-link>Shop</a> / <span>${esc(product.title)}</span>
          </div>

          <div class="pdp-grid">
            <div class="pdp-gallery">
              <div class="pdp-main-img">
                <img src="${esc(product.images?.[0] || '')}" alt="${esc(product.title)}" id="pdp-main-img" referrerpolicy="no-referrer" />
              </div>
              <div class="pdp-thumbs">
                ${(product.images || [])
                  .map(
                    (img, idx) => `
                  <button type="button" class="pdp-thumb ${idx === 0 ? 'active' : ''}" data-img="${esc(img)}">
                    <img src="${esc(img)}" alt="${esc(product.title)} view ${idx + 1}" referrerpolicy="no-referrer" />
                  </button>`
                  )
                  .join('')}
              </div>
            </div>

            <div>
              <div class="product-meta-line" style="margin-bottom:10px">
                <span>${esc(product.brandName)}</span> · <span>${esc(product.condition)}</span> · <span>${esc(product.ptaStatus)}</span> · <span>SKU: ${esc(product.sku)}</span>
              </div>
              <h1 style="font-size:clamp(1.75rem,3vw,2.5rem);margin-bottom:12px">${esc(product.title)}</h1>
              <div class="product-rating" style="margin-bottom:16px">
                <i class="fa-solid fa-star"></i>
                <strong class="tabular">${esc(product.ratingAvg || 4.8)}</strong>
                <span style="color:var(--gray-600)">(${esc(reviews.length)} verified reviews)</span>
              </div>

              <div style="display:flex;align-items:baseline;gap:14px;margin-bottom:18px">
                <span class="tabular" id="pdp-price" style="font-size:30px;font-weight:800">${fmt(basePrice)}</span>
                ${
                  Number(product.compareAtPrice) > Number(basePrice)
                    ? `<span class="tabular" style="font-size:16px;text-decoration:line-through;color:var(--gray-600)">${fmt(product.compareAtPrice)}</span>`
                    : ''
                }
              </div>

              <p id="pdp-stock-line" style="font-size:14px;font-weight:700;color:${activeStock > 0 ? 'var(--green-deep)' : '#b91c1c'};margin-bottom:18px">
                ${activeStock > 0 ? `In Stock (${activeStock} unit(s) ready to ship)` : 'Currently Out of Stock'}
              </p>

              ${
                product.variants?.length
                  ? `<div>
                      <div style="font-size:13px;font-weight:700">Select Configuration</div>
                      <div class="variant-swatches" id="pdp-variants">
                        ${product.variants
                          .map(
                            (v, i) => `
                          <button type="button" class="variant-chip ${i === 0 ? 'active' : ''}" data-vid="${esc(v._id)}">
                            <span class="swatch-dot" style="background:${esc(v.colorHex || '#111')}"></span>
                            <span>${esc(v.color)} · ${esc(v.storage)} (${esc(v.ram)})</span>
                          </button>`
                          )
                          .join('')}
                      </div>
                    </div>`
                  : ''
              }

              <div style="display:flex;align-items:center;gap:12px;flex-wrap:wrap;margin:20px 0">
                <div class="qty-stepper">
                  <button type="button" id="pdp-qty-dec">-</button>
                  <span id="pdp-qty-val">1</span>
                  <button type="button" id="pdp-qty-inc">+</button>
                </div>
                <button type="button" class="btn btn-primary" id="pdp-add-cart" ${activeStock <= 0 ? 'disabled' : ''}>Add to Bag</button>
                <button type="button" class="btn btn-dark" id="pdp-buy-now" ${activeStock <= 0 ? 'disabled' : ''}>Buy Now</button>
                <button type="button" class="icon-btn js-wishlist ${window.Store.isWishlisted(product._id) ? 'active' : ''}" data-id="${esc(product._id)}" style="border:1px solid var(--gray-300)" aria-label="Wishlist">
                  <i class="${window.Store.isWishlisted(product._id) ? 'fa-solid' : 'fa-regular'} fa-heart"></i>
                </button>
              </div>

              <div style="background:var(--green-soft);border:1px solid var(--green-mint);border-radius:14px;padding:16px;margin-bottom:18px;font-size:13px">
                <div><strong>Estimated Delivery:</strong> Same day in Karachi · 24–48 hrs across Lahore, Islamabad &amp; major cities.</div>
                <div style="margin-top:6px"><strong>Warranty:</strong> 1-Year Official Warranty + 7-Day Replacement Guarantee.</div>
              </div>

              <a
                href="https://wa.me/${esc(waNum)}?text=${encodeURIComponent(`Assalam-o-Alaikum Memon Phones, I want to ask about ${product.title} (${fmt(basePrice)}).`)}"
                target="_blank"
                rel="noreferrer"
                class="btn btn-outline btn-full"
              >
                <i class="fa-brands fa-whatsapp text-green" style="font-size:18px"></i> Ask about this phone on WhatsApp
              </a>
            </div>
          </div>

          <!-- Tabs -->
          <div class="tabs-nav">
            <button type="button" class="tab-btn active" data-tab="desc">Description</button>
            <button type="button" class="tab-btn" data-tab="specs">Specifications</button>
            <button type="button" class="tab-btn" data-tab="reviews">Reviews (${reviews.length})</button>
          </div>

          <div id="tab-desc" class="tab-panel">
            <p style="max-width:72ch">${esc(product.description)}</p>
          </div>

          <div id="tab-specs" class="tab-panel hidden">
            <table class="specs-table">
              <tbody>
                <tr><th>RAM</th><td>${esc(product.specs?.ram || '—')}</td></tr>
                <tr><th>Storage</th><td>${esc(product.specs?.storage || '—')}</td></tr>
                <tr><th>Display</th><td>${esc(product.specs?.display || '—')}</td></tr>
                <tr><th>Camera</th><td>${esc(product.specs?.camera || '—')}</td></tr>
                <tr><th>Battery &amp; Charging</th><td>${esc(product.specs?.battery || '—')}</td></tr>
                <tr><th>Processor</th><td>${esc(product.specs?.processor || '—')}</td></tr>
                <tr><th>Operating System</th><td>${esc(product.specs?.os || '—')}</td></tr>
                <tr><th>PTA Status</th><td>${esc(product.ptaStatus || 'PTA Approved')}</td></tr>
              </tbody>
            </table>
          </div>

          <div id="tab-reviews" class="tab-panel hidden">
            <div class="checkout-grid">
              <div style="display:flex;flex-direction:column;gap:14px">
                ${
                  reviews.length
                    ? reviews
                        .map(
                          (r) => `
                        <div class="panel-card">
                          <div class="product-rating" style="margin-bottom:6px">
                            ${'<i class="fa-solid fa-star"></i>'.repeat(Number(r.rating))}
                            <strong>${esc(r.title || 'Verified Purchase')}</strong>
                          </div>
                          <p style="margin:0 0 8px">${esc(r.comment)}</p>
                          <div style="font-size:12px;color:var(--gray-600)">${esc(r.customerName)} · ${new Date(r.createdAt).toLocaleDateString()}</div>
                        </div>`
                        )
                        .join('')
                    : '<p style="color:var(--gray-600)">No reviews yet. Be the first to review this phone.</p>'
                }
              </div>
              <form class="panel-card" id="review-form">
                <h3 style="margin-bottom:14px">Write a Review</h3>
                <div class="form-grid">
                  <div class="form-field full"><label>Your Name</label><input type="text" id="rev-name" required /></div>
                  <div class="form-field">
                    <label>Rating</label>
                    <select id="rev-rating">
                      <option value="5">5 Stars</option>
                      <option value="4">4 Stars</option>
                      <option value="3">3 Stars</option>
                      <option value="2">2 Stars</option>
                      <option value="1">1 Star</option>
                    </select>
                  </div>
                  <div class="form-field"><label>Headline</label><input type="text" id="rev-title" placeholder="Great phone!" /></div>
                  <div class="form-field full"><label>Review</label><textarea id="rev-comment" rows="3" required></textarea></div>
                </div>
                <button type="submit" class="btn btn-primary" style="margin-top:14px">Submit Review</button>
              </form>
            </div>
          </div>

          ${
            relatedRes.items?.length
              ? `<div style="margin-top:64px">
                  <h2 class="section-title" style="margin-bottom:24px">Related Smartphones</h2>
                  <div class="products-grid reveal-grid">
                    ${relatedRes.items.map((p) => window.UI.productCard(p)).join('')}
                  </div>
                </div>`
              : ''
          }
        </div>
      </section>

      <div class="sticky-pdp-bar" id="sticky-pdp-bar">
        <div class="container" style="display:flex;align-items:center;justify-content:space-between;gap:12px">
          <div>
            <strong>${esc(product.title)}</strong>
            <span class="tabular text-green" style="margin-left:12px;font-weight:800" id="sticky-pdp-price">${fmt(basePrice)}</span>
          </div>
          <button type="button" class="btn btn-primary btn-sm" id="sticky-add-btn">Add to Bag</button>
        </div>
      </div>
    `;

    // Thumbnails
    document.querySelectorAll('.pdp-thumb').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('.pdp-thumb').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        const mainImg = document.getElementById('pdp-main-img');
        if (mainImg) mainImg.src = btn.dataset.img;
      });
    });

    // Variants
    document.querySelectorAll('#pdp-variants .variant-chip').forEach((chip) => {
      chip.addEventListener('click', () => {
        document.querySelectorAll('#pdp-variants .variant-chip').forEach((c) => c.classList.remove('active'));
        chip.classList.add('active');
        selectedVariant = product.variants.find((v) => String(v._id) === chip.dataset.vid);
        const price = selectedVariant ? selectedVariant.price : product.price;
        const stock = selectedVariant ? selectedVariant.stock : product.stock;
        const pEl = document.getElementById('pdp-price');
        const spEl = document.getElementById('sticky-pdp-price');
        const sEl = document.getElementById('pdp-stock-line');
        if (pEl) pEl.textContent = fmt(price);
        if (spEl) spEl.textContent = fmt(price);
        if (sEl) {
          sEl.textContent = stock > 0 ? `In Stock (${stock} unit(s) ready to ship)` : 'Out of Stock';
        }
      });
    });

    document.getElementById('pdp-qty-dec')?.addEventListener('click', () => {
      qty = Math.max(1, qty - 1);
      document.getElementById('pdp-qty-val').textContent = String(qty);
    });
    document.getElementById('pdp-qty-inc')?.addEventListener('click', () => {
      qty = Math.min(10, qty + 1);
      document.getElementById('pdp-qty-val').textContent = String(qty);
    });

    const addAction = (goCheckout, el) => {
      window.Store.addToCart(product, selectedVariant, qty);
      if (goCheckout) {
        window.Router.navigate('/checkout');
      } else {
        window.Motion.flyToCart(el);
        window.UI.openCartDrawer();
        window.UI.toast(`${product.title} added to bag`);
      }
    };
    document.getElementById('pdp-add-cart')?.addEventListener('click', (e) => addAction(false, e.currentTarget));
    document.getElementById('sticky-add-btn')?.addEventListener('click', (e) => addAction(false, e.currentTarget));
    document.getElementById('pdp-buy-now')?.addEventListener('click', (e) => addAction(true, e.currentTarget));

    // Tabs
    document.querySelectorAll('.tab-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('.tab-btn').forEach((b) => b.classList.remove('active'));
        document.querySelectorAll('.tab-panel').forEach((p) => p.classList.add('hidden'));
        btn.classList.add('active');
        document.getElementById(`tab-${btn.dataset.tab}`)?.classList.remove('hidden');
        window.Motion.refreshScroll(false);
      });
    });

    // Review form
    document.getElementById('review-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      try {
        await window.Api.post('/api/reviews', {
          productId: product._id,
          customerName: document.getElementById('rev-name').value,
          rating: Number(document.getElementById('rev-rating').value),
          title: document.getElementById('rev-title').value,
          comment: document.getElementById('rev-comment').value,
        });
        window.UI.toast('Review submitted! Thank you.');
        renderProductDetail(main, params);
      } catch (err) {
        window.UI.toast(err.message, 'error');
      }
    });

    // Sticky bar on scroll
    const stickyBar = document.getElementById('sticky-pdp-bar');
    if (window._stickyHandler) window.removeEventListener('scroll', window._stickyHandler);
    window._stickyHandler = () => {
      if (stickyBar) stickyBar.classList.toggle('visible', window.scrollY > 420);
    };
    window.addEventListener('scroll', window._stickyHandler);
  }

  async function renderCartPage(main) {
    const items = window.Store.getCart();
    const subtotal = window.Store.getCartSubtotal();
    main.innerHTML = `
      <section class="section" data-scroll-section>
        <div class="container">
          <h1 class="section-title" style="margin-bottom:28px">Shopping Bag</h1>
          ${
            !items.length
              ? `<div class="panel-card" style="text-align:center;padding:56px">
                  <h3>Your shopping bag is empty</h3>
                  <p style="color:var(--gray-600);margin-bottom:20px">Explore our PTA-approved smartphones and flagship deals.</p>
                  <a href="/shop" class="btn btn-primary" data-link>Shop Smartphones</a>
                </div>`
              : `<div class="checkout-grid">
                  <div class="panel-card" style="display:flex;flex-direction:column;gap:16px">
                    ${items
                      .map(
                        (item, idx) => `
                        <div class="cart-item-row" style="grid-template-columns:96px 1fr">
                          <img src="${esc(item.image)}" alt="${esc(item.title)}" style="width:96px;height:78px" referrerpolicy="no-referrer" />
                          <div>
                            <div style="display:flex;justify-content:space-between">
                              <a href="/product/${esc(item.slug)}" style="font-weight:700;font-size:16px" data-link>${esc(item.title)}</a>
                              <button type="button" class="icon-btn js-cart-remove" data-idx="${idx}"><i class="fa-solid fa-trash-can"></i></button>
                            </div>
                            <div style="font-size:13px;color:var(--gray-600);margin-bottom:8px">${esc(item.variantLabel || 'Standard Edition')}</div>
                            <div style="display:flex;align-items:center;justify-content:space-between">
                              <div class="qty-stepper">
                                <button type="button" class="js-cart-qty" data-idx="${idx}" data-delta="-1">-</button>
                                <span>${item.qty}</span>
                                <button type="button" class="js-cart-qty" data-idx="${idx}" data-delta="1">+</button>
                              </div>
                              <strong class="tabular" style="font-size:16px">${fmt(item.price * item.qty)}</strong>
                            </div>
                          </div>
                        </div>`
                      )
                      .join('')}
                  </div>
                  <div class="panel-card">
                    <h3 style="margin-bottom:16px">Order Summary</h3>
                    <div class="cart-row" style="margin-bottom:12px"><span>Subtotal</span><span class="tabular">${fmt(subtotal)}</span></div>
                    <p style="font-size:13px;color:var(--gray-600)">Shipping &amp; promo discounts calculated at checkout.</p>
                    <a href="/checkout" class="btn btn-primary btn-full" style="margin-top:16px" data-link>Proceed to Checkout</a>
                  </div>
                </div>`
          }
        </div>
      </section>
    `;
  }

  async function renderCheckout(main) {
    const items = window.Store.getCart();
    if (!items.length) {
      window.Router.navigate('/cart');
      return;
    }

    const settings = window.Store.getSettings();
    const user = window.Store.getCustomerUser();
    const coupon = window.Store.getCoupon();
    const pm = settings.paymentMethods || { cod: true, bankTransfer: true, easypaisaJazzcash: true, whatsapp: true };

    const computeShipping = (city, subtotal, discount) => {
      const net = Math.max(0, subtotal - discount);
      const freeThreshold = Number(settings.freeShippingThreshold ?? 50000);
      if (freeThreshold > 0 && net >= freeThreshold) return 0;
      const match = (settings.cityRates || []).find((c) => c.city.toLowerCase() === city.toLowerCase());
      return match ? Number(match.rate) : Number(settings.shippingFlat ?? 350);
    };

    const subtotal = window.Store.getCartSubtotal();
    let discount = coupon ? Number(coupon.discount || 0) : 0;
    let activeCouponCode = coupon ? coupon.code : '';

    main.innerHTML = `
      <section class="section" data-scroll-section>
        <div class="container">
          <h1 class="section-title" style="margin-bottom:28px">Checkout</h1>
          <div class="checkout-grid" id="checkout-container">
            <form class="panel-card" id="checkout-form">
              <h3 style="margin-bottom:16px">Contact &amp; Delivery Details</h3>
              <div class="form-grid">
                <div class="form-field"><label>Full Name</label><input type="text" id="co-name" required value="${esc(user?.name || '')}" /></div>
                <div class="form-field"><label>Phone Number (WhatsApp)</label><input type="tel" id="co-phone" required value="${esc(user?.phone || '')}" placeholder="0300-1234567" /></div>
                <div class="form-field full"><label>Email (Optional for order updates)</label><input type="email" id="co-email" value="${esc(user?.email || '')}" /></div>
                <div class="form-field full"><label>Street Address</label><input type="text" id="co-address" required value="${esc(user?.addresses?.[0]?.address || '')}" /></div>
                <div class="form-field">
                  <label>City</label>
                  <select id="co-city">
                    <option value="Karachi">Karachi</option>
                    <option value="Lahore">Lahore</option>
                    <option value="Islamabad">Islamabad</option>
                    <option value="Rawalpindi">Rawalpindi</option>
                    <option value="Faisalabad">Faisalabad</option>
                    <option value="Multan">Multan</option>
                    <option value="Peshawar">Peshawar</option>
                    <option value="Quetta">Quetta</option>
                    <option value="Other">Other City</option>
                  </select>
                </div>
                <div class="form-field">
                  <label>Payment Method</label>
                  <select id="co-payment">
                    ${pm.cod ? '<option value="COD">Cash on Delivery (COD)</option>' : ''}
                    ${pm.bankTransfer ? '<option value="Bank Transfer">Bank Transfer</option>' : ''}
                    ${pm.easypaisaJazzcash ? '<option value="Easypaisa/JazzCash">Easypaisa / JazzCash</option>' : ''}
                    ${pm.whatsapp ? '<option value="WhatsApp">Pay via WhatsApp</option>' : ''}
                  </select>
                </div>
                <div class="form-field full" id="co-pay-info" style="font-size:13px;color:var(--gray-600)"></div>
                <div class="form-field full"><label>Order Notes</label><textarea id="co-notes" rows="2" placeholder="Delivery instructions, preferred call time..."></textarea></div>
              </div>
              <button type="submit" class="btn btn-primary btn-full" style="margin-top:20px" id="co-submit">Place Order</button>
            </form>

            <div class="panel-card">
              <h3 style="margin-bottom:16px">Order Summary</h3>
              <div style="display:flex;flex-direction:column;gap:12px;margin-bottom:18px">
                ${items
                  .map(
                    (i) => `
                  <div style="display:flex;justify-content:space-between;font-size:14px">
                    <span>${esc(i.title)} × ${i.qty}</span>
                    <strong class="tabular">${fmt(i.price * i.qty)}</strong>
                  </div>`
                  )
                  .join('')}
              </div>
              <div class="coupon-inline" style="margin-bottom:16px">
                <input type="text" id="co-coupon-input" value="${esc(activeCouponCode)}" placeholder="Promo code (MEMON5)" />
                <button type="button" class="btn btn-dark btn-sm" id="co-coupon-btn">Apply</button>
              </div>
              <div style="display:flex;flex-direction:column;gap:8px;border-top:1px solid var(--gray-300);padding-top:14px">
                <div class="cart-row"><span>Subtotal</span><span class="tabular">${fmt(subtotal)}</span></div>
                <div class="cart-row"><span>Discount</span><span class="tabular text-green" id="co-discount">-${fmt(discount)}</span></div>
                <div class="cart-row"><span>Shipping</span><span class="tabular" id="co-shipping">PKR 0</span></div>
                <div class="cart-row" style="font-size:18px;border-top:1px solid var(--gray-300);padding-top:10px">
                  <span>Total</span><span class="tabular" id="co-total">PKR 0</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>
    `;

    const updateTotals = () => {
      const city = document.getElementById('co-city')?.value || 'Karachi';
      const ship = computeShipping(city, subtotal, discount);
      const total = Math.max(0, subtotal - discount) + ship;
      document.getElementById('co-discount').textContent = `-${fmt(discount)}`;
      document.getElementById('co-shipping').textContent = ship === 0 ? 'FREE' : fmt(ship);
      document.getElementById('co-total').textContent = fmt(total);

      const method = document.getElementById('co-payment')?.value;
      const infoEl = document.getElementById('co-pay-info');
      if (infoEl) {
        if (method === 'Bank Transfer') infoEl.textContent = settings.bankDetails || '';
        else if (method === 'Easypaisa/JazzCash') infoEl.textContent = settings.mobileWalletDetails || '';
        else infoEl.textContent = '';
      }
    };
    updateTotals();

    document.getElementById('co-city')?.addEventListener('change', updateTotals);
    document.getElementById('co-payment')?.addEventListener('change', updateTotals);

    document.getElementById('co-coupon-btn')?.addEventListener('click', async () => {
      const code = document.getElementById('co-coupon-input')?.value?.trim();
      if (!code) return;
      try {
        const res = await window.Api.post('/api/coupons/validate', { code, subtotal });
        discount = res.discount;
        activeCouponCode = res.code;
        window.Store.setCoupon(res);
        updateTotals();
        window.UI.toast(`Coupon ${res.code} applied!`);
      } catch (err) {
        window.UI.toast(err.message, 'error');
      }
    });

    document.getElementById('checkout-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const btn = document.getElementById('co-submit');
      btn.disabled = true;
      btn.textContent = 'Placing Order...';
      try {
        const res = await window.Api.post('/api/orders', {
          customerName: document.getElementById('co-name').value,
          customerPhone: document.getElementById('co-phone').value,
          customerEmail: document.getElementById('co-email').value,
          address: document.getElementById('co-address').value,
          city: document.getElementById('co-city').value,
          paymentMethod: document.getElementById('co-payment').value,
          notes: document.getElementById('co-notes').value,
          couponCode: activeCouponCode,
          items: items.map((i) => ({ productId: i.productId, variantId: i.variantId || undefined, qty: i.qty })),
        });

        const order = res.order;
        window.Store.clearCart();
        const waNum = settings.whatsapp || '923001234567';
        const waMsg = `Assalam-o-Alaikum Memon Phones! I just placed order ${order.orderId} for ${fmt(order.total)} (${order.paymentMethod}). Name: ${order.customerName}, City: ${order.city}.`;

        document.getElementById('checkout-container').innerHTML = `
          <div class="panel-card" style="grid-column:1/-1;max-width:640px;margin:0 auto;text-align:center;padding:48px">
            <div class="success-check"><i class="fa-solid fa-check"></i></div>
            <h2>Order Confirmed!</h2>
            <p style="color:var(--gray-600);margin:10px 0 20px">Your order <strong class="tabular">${esc(order.orderId)}</strong> has been placed for <strong>${fmt(order.total)}</strong>.</p>
            <div style="display:flex;gap:12px;justify-content:center;flex-wrap:wrap">
              <a href="/track?orderId=${encodeURIComponent(order.orderId)}" class="btn btn-primary" data-link>Track Order</a>
              <a href="https://wa.me/${esc(waNum)}?text=${encodeURIComponent(waMsg)}" target="_blank" rel="noreferrer" class="btn btn-outline">
                <i class="fa-brands fa-whatsapp text-green"></i> Confirm on WhatsApp
              </a>
            </div>
          </div>
        `;
      } catch (err) {
        window.UI.toast(err.message, 'error');
        btn.disabled = false;
        btn.textContent = 'Place Order';
      }
    });
  }

  async function renderTrack(main) {
    const qs = new URLSearchParams(window.location.search);
    const preId = qs.get('orderId') || '';

    main.innerHTML = `
      <section class="section" data-scroll-section>
        <div class="container" style="max-width:860px">
          <h1 class="section-title" style="margin-bottom:10px">Track Your Order</h1>
          <p style="color:var(--gray-600);margin-bottom:24px">Enter your Memon Phones Order ID and the phone number used at checkout.</p>
          <form class="panel-card" id="track-form" style="display:flex;gap:12px;flex-wrap:wrap">
            <input type="text" id="tr-id" class="text-input" value="${esc(preId)}" placeholder="Order ID (e.g. MP-10023)" required style="flex:1;min-width:200px" />
            <input type="tel" id="tr-phone" class="text-input" placeholder="Phone Number (e.g. 0300-4411223)" required style="flex:1;min-width:200px" />
            <button type="submit" class="btn btn-primary">Track Order</button>
          </form>
          <div id="track-result" style="margin-top:24px"></div>
        </div>
      </section>
    `;

    document.getElementById('track-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const out = document.getElementById('track-result');
      try {
        const orderId = document.getElementById('tr-id').value;
        const phone = document.getElementById('tr-phone').value;
        const { order } = await window.Api.get(
          `/api/orders/track?orderId=${encodeURIComponent(orderId)}&phone=${encodeURIComponent(phone)}`
        );
        const stages = ['Pending', 'Confirmed', 'Packed', 'Shipped', 'Delivered'];
        const curIdx = stages.indexOf(order.status);

        out.innerHTML = `
          <div class="panel-card">
            <div style="display:flex;justify-content:space-between;flex-wrap:wrap;gap:12px">
              <div>
                <h3 class="tabular">${esc(order.orderId)}</h3>
                <div style="font-size:13px;color:var(--gray-600)">${esc(order.customerName)} · ${esc(order.city)} · ${esc(order.paymentMethod)}</div>
              </div>
              <div style="text-align:right">
                <strong class="tabular" style="font-size:18px">${fmt(order.total)}</strong>
                <div style="font-size:13px;color:var(--green-deep);font-weight:700">${esc(order.status)}</div>
              </div>
            </div>
            ${
              order.trackingNumber
                ? `<p style="margin-top:12px;font-size:13px"><strong>Courier Tracking:</strong> <span class="tabular">${esc(order.trackingNumber)}</span></p>`
                : ''
            }
            <div class="timeline">
              ${stages
                .map(
                  (st, i) => `
                <div class="timeline-step ${curIdx >= i ? 'done' : ''}">
                  <i class="fa-solid ${curIdx >= i ? 'fa-circle-check' : 'fa-circle'}" style="display:block;margin-bottom:6px"></i>
                  ${st}
                </div>`
                )
                .join('')}
            </div>
          </div>
        `;
      } catch (err) {
        out.innerHTML = `<div class="panel-card" style="color:#b91c1c">${esc(err.message)}</div>`;
      }
    });
  }

  async function renderAccount(main) {
    let profile = null;
    try {
      profile = await window.Api.get('/api/customers/me');
      window.Store.setCustomerSession(window.Store.getCustomerToken(), profile.customer);
    } catch {
      profile = null;
    }

    if (!profile) {
      main.innerHTML = `
        <section class="section" data-scroll-section>
          <div class="container" style="max-width:920px">
            <div class="checkout-grid" style="grid-template-columns:1fr 1fr">
              <form class="panel-card" id="cust-login-form">
                <h2 style="margin-bottom:16px">Customer Sign In</h2>
                <div class="form-grid" style="grid-template-columns:1fr">
                  <div class="form-field"><label>Email</label><input type="email" id="cl-email" required /></div>
                  <div class="form-field"><label>Password</label><input type="password" id="cl-pass" required /></div>
                </div>
                <button type="submit" class="btn btn-primary btn-full" style="margin-top:16px">Sign In</button>
              </form>

              <form class="panel-card" id="cust-reg-form">
                <h2 style="margin-bottom:16px">Create Account</h2>
                <div class="form-grid" style="grid-template-columns:1fr">
                  <div class="form-field"><label>Full Name</label><input type="text" id="cr-name" required /></div>
                  <div class="form-field"><label>Phone</label><input type="tel" id="cr-phone" required /></div>
                  <div class="form-field"><label>Email</label><input type="email" id="cr-email" required /></div>
                  <div class="form-field"><label>Password</label><input type="password" id="cr-pass" minlength="6" required /></div>
                </div>
                <button type="submit" class="btn btn-dark btn-full" style="margin-top:16px">Register</button>
              </form>
            </div>
          </div>
        </section>
      `;

      document.getElementById('cust-login-form')?.addEventListener('submit', async (e) => {
        e.preventDefault();
        try {
          const res = await window.Api.post('/api/customers/login', {
            email: document.getElementById('cl-email').value,
            password: document.getElementById('cl-pass').value,
          });
          window.Store.setCustomerSession(res.token, res.customer);
          window.UI.toast('Welcome back!');
          renderAccount(main);
        } catch (err) {
          window.UI.toast(err.message, 'error');
        }
      });

      document.getElementById('cust-reg-form')?.addEventListener('submit', async (e) => {
        e.preventDefault();
        try {
          const res = await window.Api.post('/api/customers/register', {
            name: document.getElementById('cr-name').value,
            phone: document.getElementById('cr-phone').value,
            email: document.getElementById('cr-email').value,
            password: document.getElementById('cr-pass').value,
          });
          window.Store.setCustomerSession(res.token, res.customer);
          window.UI.toast('Account created!');
          renderAccount(main);
        } catch (err) {
          window.UI.toast(err.message, 'error');
        }
      });
      return;
    }

    const { customer, orders, wishlistProducts } = profile;
    main.innerHTML = `
      <section class="section" data-scroll-section>
        <div class="container">
          <div class="section-head">
            <div>
              <div class="section-kicker">Customer Portal</div>
              <h1 class="section-title">Welcome, ${esc(customer.name)}</h1>
            </div>
            <button type="button" class="btn btn-outline btn-sm" id="cust-logout-btn">Sign Out</button>
          </div>

          <div class="checkout-grid">
            <div class="panel-card">
              <h3 style="margin-bottom:16px">Order History</h3>
              ${
                orders.length
                  ? orders
                      .map(
                        (o) => `
                      <div style="padding:14px 0;border-bottom:1px solid var(--gray-300);display:flex;justify-content:space-between;align-items:center">
                        <div>
                          <strong class="tabular">${esc(o.orderId)}</strong>
                          <div style="font-size:13px;color:var(--gray-600)">${new Date(o.createdAt).toLocaleDateString()} · ${esc(o.status)}</div>
                        </div>
                        <strong class="tabular">${fmt(o.total)}</strong>
                      </div>`
                      )
                      .join('')
                  : '<p style="color:var(--gray-600)">No orders placed yet.</p>'
              }
            </div>

            <div class="panel-card">
              <h3 style="margin-bottom:16px">Saved Addresses</h3>
              ${(customer.addresses || [])
                .map(
                  (a) => `
                  <div style="padding:10px 0;border-bottom:1px solid var(--gray-300);display:flex;justify-content:space-between">
                    <div><strong>${esc(a.label)}</strong>: ${esc(a.address)}, ${esc(a.city)} (${esc(a.phone)})</div>
                    <button type="button" class="icon-btn js-del-addr" data-id="${esc(a._id)}"><i class="fa-solid fa-trash"></i></button>
                  </div>`
                )
                .join('')}
              <form id="addr-form" style="margin-top:16px;display:grid;gap:10px">
                <input type="text" id="ad-label" class="text-input" placeholder="Label (Home / Office)" required />
                <input type="text" id="ad-addr" class="text-input" placeholder="Street address" required />
                <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">
                  <input type="text" id="ad-city" class="text-input" placeholder="City" required />
                  <input type="tel" id="ad-phone" class="text-input" placeholder="Phone" required />
                </div>
                <button type="submit" class="btn btn-primary btn-sm">Add Address</button>
              </form>
            </div>
          </div>

          <div style="margin-top:44px">
            <h2 class="section-title" style="margin-bottom:20px">Saved Wishlist</h2>
            <div class="products-grid">
              ${
                wishlistProducts.length
                  ? wishlistProducts.map((p) => window.UI.productCard(p)).join('')
                  : '<p style="color:var(--gray-600)">No wishlist items yet.</p>'
              }
            </div>
          </div>
        </div>
      </section>
    `;

    document.getElementById('cust-logout-btn')?.addEventListener('click', async () => {
      await window.Api.post('/api/customers/logout', {});
      window.Store.setCustomerSession(null, null);
      renderAccount(main);
    });

    document.getElementById('addr-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      await window.Api.post('/api/customers/addresses', {
        label: document.getElementById('ad-label').value,
        address: document.getElementById('ad-addr').value,
        city: document.getElementById('ad-city').value,
        phone: document.getElementById('ad-phone').value,
      });
      renderAccount(main);
    });

    document.querySelectorAll('.js-del-addr').forEach((btn) => {
      btn.addEventListener('click', async () => {
        await window.Api.del(`/api/customers/addresses/${btn.dataset.id}`);
        renderAccount(main);
      });
    });
  }

  async function renderContact(main) {
    const s = window.Store.getSettings();
    main.innerHTML = `
      <section class="section" data-scroll-section>
        <div class="container">
          <h1 class="section-title" style="margin-bottom:28px">Contact Memon Phones</h1>
          <div class="checkout-grid">
            <form class="panel-card" id="contact-form">
              <h3 style="margin-bottom:16px">Send a Message</h3>
              <div class="form-grid">
                <div class="form-field"><label>Name</label><input type="text" id="ct-name" required /></div>
                <div class="form-field"><label>Phone</label><input type="tel" id="ct-phone" /></div>
                <div class="form-field full"><label>Email</label><input type="email" id="ct-email" required /></div>
                <div class="form-field full"><label>Subject</label><input type="text" id="ct-subject" placeholder="Warranty, Bulk Order, Device Inquiry" /></div>
                <div class="form-field full"><label>Message</label><textarea id="ct-msg" rows="4" required></textarea></div>
              </div>
              <button type="submit" class="btn btn-primary" style="margin-top:16px">Send Message</button>
            </form>
            <div class="panel-card">
              <h3 style="margin-bottom:16px">Flagship Showroom</h3>
              <p><strong>Address:</strong> ${esc(s.address || 'Star City Mall, Saddar, Karachi')}</p>
              <p><strong>Phone:</strong> ${esc(s.phone || '+92 300 1234567')}</p>
              <p><strong>Email:</strong> ${esc(s.email || 'support@memonphones.pk')}</p>
              <a href="https://wa.me/${esc(s.whatsapp || '923001234567')}" target="_blank" rel="noreferrer" class="btn btn-primary" style="margin-top:12px">
                <i class="fa-brands fa-whatsapp"></i> Chat on WhatsApp
              </a>
            </div>
          </div>
        </div>
      </section>
    `;

    document.getElementById('contact-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      try {
        const res = await window.Api.post('/api/contact', {
          name: document.getElementById('ct-name').value,
          phone: document.getElementById('ct-phone').value,
          email: document.getElementById('ct-email').value,
          subject: document.getElementById('ct-subject').value,
          message: document.getElementById('ct-msg').value,
        });
        window.UI.toast(res.message);
        e.target.reset();
      } catch (err) {
        window.UI.toast(err.message, 'error');
      }
    });
  }

  return {
    renderHome,
    renderShop,
    renderProductDetail,
    renderCartPage,
    renderCheckout,
    renderTrack,
    renderAccount,
    renderContact,
  };
})();
