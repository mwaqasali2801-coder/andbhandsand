window.Router = (() => {
  async function renderRoute(path, push = false) {
    if (push) {
      window.history.pushState({}, '', path);
    }

    window.UI.closeMobileDrawer();
    window.UI.closeSearchOverlay();

    const main = document.getElementById('app-main');
    if (!main) return;

    const url = new URL(window.location.href);
    const pathname = url.pathname;

    document.querySelectorAll('.main-nav .nav-link').forEach((link) => {
      const href = link.getAttribute('href');
      link.classList.toggle('active', href === pathname);
    });

    try {
      if (pathname === '/' || pathname === '') {
        await window.Pages.renderHome(main);
      } else if (pathname === '/shop' || pathname === '/search') {
        await window.Pages.renderShop(main);
      } else if (pathname.startsWith('/collection/')) {
        const slug = decodeURIComponent(pathname.replace('/collection/', ''));
        await window.Pages.renderShop(main, { slug });
      } else if (pathname.startsWith('/product/')) {
        const slug = decodeURIComponent(pathname.replace('/product/', ''));
        await window.Pages.renderProductDetail(main, { slug });
      } else if (pathname === '/cart') {
        await window.Pages.renderCartPage(main);
      } else if (pathname === '/checkout') {
        await window.Pages.renderCheckout(main);
      } else if (pathname === '/track') {
        await window.Pages.renderTrack(main);
      } else if (pathname === '/account') {
        await window.Pages.renderAccount(main);
      } else if (pathname === '/contact') {
        await window.Pages.renderContact(main);
      } else {
        await window.Pages.renderHome(main);
      }
    } catch (err) {
      main.innerHTML = `<div class="container section"><div class="panel-card"><h2>Unable to load page</h2><p>${window.UI.esc(err.message)}</p></div></div>`;
    }

    window.Motion.animateEntrance();
    window.Motion.refreshScroll(true);
  }

  function navigate(path) {
    renderRoute(path, true);
  }

  async function initShellData() {
    const yearEl = document.getElementById('footer-year');
    if (yearEl) yearEl.textContent = String(new Date().getFullYear());

    try {
      const [settings, content, brandsRes] = await Promise.all([
        window.Api.get('/api/settings/public'),
        window.Api.get('/api/content'),
        window.Api.get('/api/brands'),
      ]);

      window.Store.setSettings(settings);
      window.Store.setContent(content);

      if (settings.accentColor) {
        document.documentElement.style.setProperty('--green', settings.accentColor);
      }

      const taglineEl = document.getElementById('footer-tagline');
      if (taglineEl && settings.tagline) taglineEl.textContent = settings.tagline;

      const contactList = document.getElementById('footer-contact-list');
      if (contactList) {
        contactList.innerHTML = `
          <li><i class="fa-solid fa-location-dot"></i> <span>${window.UI.esc(settings.address || '')}</span></li>
          <li><i class="fa-solid fa-phone"></i> <span>${window.UI.esc(settings.phone || '')}</span></li>
          <li><i class="fa-solid fa-envelope"></i> <span>${window.UI.esc(settings.email || '')}</span></li>
        `;
      }

      const megaGrid = document.getElementById('mega-brands-grid');
      if (megaGrid) {
        megaGrid.innerHTML = (brandsRes.items || [])
          .map(
            (b) => `
          <a href="/shop?brand=${encodeURIComponent(b.name)}" class="mega-brand-card" data-link>
            <i class="fa-solid fa-mobile-screen text-green" style="font-size:20px"></i>
            <span>${window.UI.esc(b.name)}</span>
          </a>`
          )
          .join('');
      }

      window.Motion.startAnnouncementLoop(content.announcementMessages || []);
    } catch {
      // keep default shell text if API slow
    }
  }

  async function boot() {
    window.UI.bindGlobalUi();
    window.Motion.initLoader();
    window.Motion.initCustomCursor();
    window.Motion.initLocomotiveAndScrollTrigger();

    document.addEventListener('click', (e) => {
      const link = e.target.closest('a[data-link]');
      if (!link) return;
      const href = link.getAttribute('href');
      if (!href || href.startsWith('http') || href.startsWith('/admin')) return;
      e.preventDefault();
      navigate(href);
    });

    window.addEventListener('popstate', () => {
      renderRoute(window.location.pathname + window.location.search, false);
    });

    await initShellData();
    await renderRoute(window.location.pathname + window.location.search, false);
  }

  document.addEventListener('DOMContentLoaded', boot);

  return { navigate };
})();
