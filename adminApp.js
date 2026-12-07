window.AdminApp = (() => {
  let currentUser = null;
  let activeTab = 'dashboard';
  let socket = null;
  let unreadNotifs = 0;

  const esc = (s) =>
    String(s ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');

  function toast(msg, type = 'success') {
    const root = document.getElementById('admin-toast-root');
    if (!root) return;
    const el = document.createElement('div');
    el.className = 'toast';
    if (type === 'error') el.style.borderColor = '#dc2626';
    el.textContent = msg;
    root.appendChild(el);
    setTimeout(() => el.remove(), 3500);
  }

  function openModal(title, html) {
    document.getElementById('admin-modal-title').textContent = title;
    document.getElementById('admin-modal-body').innerHTML = html;
    document.getElementById('admin-modal-backdrop').classList.remove('hidden');
  }

  function closeModal() {
    document.getElementById('admin-modal-backdrop').classList.add('hidden');
  }

  function confirmAction(message, onConfirm) {
    openModal(
      'Confirm Action',
      `<p style="margin:0 0 18px">${esc(message)}</p>
       <div style="display:flex;justify-content:flex-end;gap:10px">
         <button type="button" class="btn btn-outline btn-sm" id="conf-cancel">Cancel</button>
         <button type="button" class="btn btn-danger btn-sm" id="conf-ok">Confirm</button>
       </div>`
    );
    document.getElementById('conf-cancel')?.addEventListener('click', closeModal);
    document.getElementById('conf-ok')?.addEventListener('click', async () => {
      closeModal();
      await onConfirm();
    });
  }

  function connectSocket() {
    if (typeof window.io === 'undefined') return;
    if (socket) socket.disconnect();
    socket = window.io({
      auth: { token: window.AdminApi.getToken() },
      withCredentials: true,
    });

    socket.on('order:new', (payload) => {
      unreadNotifs += 1;
      const badge = document.getElementById('notif-badge');
      if (badge) {
        badge.textContent = String(unreadNotifs);
        badge.classList.remove('hidden');
      }
      const list = document.getElementById('notif-list');
      if (list) {
        if (unreadNotifs === 1) list.innerHTML = '';
        list.insertAdjacentHTML(
          'afterbegin',
          `<div class="notif-item"><strong>New Order ${esc(payload.orderId)}</strong><br/>${esc(payload.customerName)} · PKR ${Math.round(payload.total).toLocaleString()}</div>`
        );
      }
      toast(`New order ${payload.orderId} received!`);
      if (activeTab === 'dashboard' || activeTab === 'orders') {
        switchTab(activeTab);
      }
    });
  }

  async function switchTab(tab, prefillQuery = '') {
    activeTab = tab;
    document.querySelectorAll('.snav-item[data-tab]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.tab === tab);
    });
    const labels = {
      dashboard: 'Dashboard',
      products: 'Products',
      categories: 'Categories & Brands',
      orders: 'Orders',
      customers: 'Customers',
      inventory: 'Inventory',
      coupons: 'Coupons & Deal of the Day',
      reviews: 'Reviews',
      content: 'Banners & Content',
      messages: 'Newsletter & Inbox',
      reports: 'Reports & Profit',
      settings: 'Settings & Staff',
      activity: 'Activity Log',
    };
    document.getElementById('topbar-title').textContent = labels[tab] || 'Admin';

    const root = document.getElementById('admin-content');
    if (window.gsap) {
      window.gsap.fromTo(root, { opacity: 0, y: 10 }, { opacity: 1, y: 0, duration: 0.25 });
    }

    try {
      if (tab === 'dashboard') await window.AdminPages.renderDashboard(root);
      else if (tab === 'products') await window.AdminPages.renderProducts(root, prefillQuery);
      else if (tab === 'categories') await window.AdminPages.renderCategoriesAndBrands(root);
      else if (tab === 'orders') await window.AdminPages.renderOrders(root, prefillQuery);
      else if (tab === 'customers') await window.AdminPages.renderCustomers(root);
      else if (tab === 'inventory') await window.AdminPages.renderInventory(root);
      else if (tab === 'coupons') await window.AdminPages.renderCouponsAndDeal(root);
      else if (tab === 'reviews') await window.AdminPages.renderReviews(root);
      else if (tab === 'content') await window.AdminPages.renderContent(root);
      else if (tab === 'messages') await window.AdminPages.renderMessages(root);
      else if (tab === 'reports') await window.AdminPages.renderReports(root);
      else if (tab === 'settings') await window.AdminPages.renderSettings(root);
      else if (tab === 'activity') await window.AdminPages.renderActivity(root);
    } catch (err) {
      root.innerHTML = `<div class="card"><p style="color:var(--danger)">${esc(err.message)}</p></div>`;
    }
  }

  function enterShell(user) {
    currentUser = user;
    document.getElementById('admin-auth-screen').classList.add('hidden');
    document.getElementById('admin-shell').classList.remove('hidden');
    document.getElementById('admin-user-chip').textContent = `${user.name} (${user.role})`;

    document.querySelectorAll('.owner-only').forEach((el) => {
      el.classList.toggle('hidden', user.role !== 'owner');
    });

    connectSocket();
    switchTab('dashboard');

    if (user.mustChangePassword) {
      openModal(
        'Password Change Required',
        `<p class="muted">For security, please set a new personal password on your first login.</p>
         <form id="force-pw-form" style="display:grid;gap:10px">
           <input type="password" class="input" id="fp-cur" placeholder="Current password" required />
           <input type="password" class="input" id="fp-new" placeholder="New password (8+ chars)" minlength="8" required />
           <button type="submit" class="btn btn-primary">Update Password</button>
         </form>`
      );
      document.getElementById('force-pw-form')?.addEventListener('submit', async (e) => {
        e.preventDefault();
        try {
          await window.AdminApi.post('/api/admin/auth/change-password', {
            currentPassword: document.getElementById('fp-cur').value,
            newPassword: document.getElementById('fp-new').value,
          });
          toast('Password updated');
          closeModal();
        } catch (err) {
          toast(err.message, 'error');
        }
      });
    }
  }

  async function renderAuthScreen() {
    document.getElementById('admin-shell').classList.add('hidden');
    document.getElementById('admin-auth-screen').classList.remove('hidden');
    const box = document.getElementById('auth-form-container');

    const status = await window.AdminApi.get('/api/admin/auth/status');
    if (!status.initialized) {
      box.innerHTML = `
        <h2 style="text-align:center;margin-bottom:6px">Create Owner Account</h2>
        <p class="muted" style="text-align:center;font-size:13px;margin-bottom:18px">First-run setup: claim the primary Store Owner login for Memon Phones.</p>
        <form id="owner-setup-form" style="display:grid;gap:12px">
          <div class="form-field"><label>Owner Name</label><input class="input" id="su-name" required placeholder="e.g. Tariq Memon" /></div>
          <div class="form-field"><label>Owner Email</label><input type="email" class="input" id="su-email" required placeholder="owner@memonphones.pk" /></div>
          <div class="form-field"><label>Password (min 8 characters)</label><input type="password" class="input" id="su-pass" minlength="8" required /></div>
          <button type="submit" class="btn btn-primary">Create Owner &amp; Sign In</button>
        </form>
      `;
      document.getElementById('owner-setup-form')?.addEventListener('submit', async (e) => {
        e.preventDefault();
        try {
          const res = await window.AdminApi.post('/api/admin/auth/setup', {
            name: document.getElementById('su-name').value,
            email: document.getElementById('su-email').value,
            password: document.getElementById('su-pass').value,
          });
          window.AdminApi.setToken(res.token);
          enterShell(res.user);
        } catch (err) {
          toast(err.message, 'error');
        }
      });
      return;
    }

    box.innerHTML = `
      <h2 style="text-align:center;margin-bottom:6px">Admin Sign In</h2>
      <p class="muted" style="text-align:center;font-size:13px;margin-bottom:18px">Protected Store Operations Console</p>
      <form id="admin-login-form" style="display:grid;gap:12px">
        <div class="form-field"><label>Email</label><input type="email" class="input" id="lg-email" required /></div>
        <div class="form-field"><label>Password</label><input type="password" class="input" id="lg-pass" required /></div>
        <button type="submit" class="btn btn-primary">Sign In</button>
        <button type="button" class="btn-text" id="forgot-pw-link" style="font-size:12.5px">Forgot password?</button>
      </form>
    `;

    document.getElementById('admin-login-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      try {
        const res = await window.AdminApi.post('/api/admin/auth/login', {
          email: document.getElementById('lg-email').value,
          password: document.getElementById('lg-pass').value,
        });
        if (res.requires2FA) {
          box.innerHTML = `
            <h2 style="text-align:center;margin-bottom:8px">2FA Verification</h2>
            <p class="muted" style="text-align:center;font-size:13px">${res.previewCode ? `Verification code: <strong>${esc(res.previewCode)}</strong>` : 'Enter the 6-digit code sent to your email.'}</p>
            <form id="tfa-form" style="display:grid;gap:12px">
              <input class="input" id="tfa-code" maxlength="6" placeholder="6-digit code" required />
              <button type="submit" class="btn btn-primary">Verify &amp; Enter</button>
            </form>
          `;
          document.getElementById('tfa-form')?.addEventListener('submit', async (ev) => {
            ev.preventDefault();
            const v = await window.AdminApi.post('/api/admin/auth/verify-2fa', {
              email: res.email,
              code: document.getElementById('tfa-code').value,
            });
            window.AdminApi.setToken(v.token);
            enterShell(v.user);
          });
          return;
        }
        window.AdminApi.setToken(res.token);
        enterShell(res.user);
      } catch (err) {
        toast(err.message, 'error');
      }
    });

    document.getElementById('forgot-pw-link')?.addEventListener('click', () => {
      box.innerHTML = `
        <h2 style="text-align:center;margin-bottom:10px">Reset Password</h2>
        <form id="fp-req-form" style="display:grid;gap:10px;margin-bottom:14px">
          <input type="email" class="input" id="fp-email" placeholder="Admin email" required />
          <button type="submit" class="btn btn-primary btn-sm">Send Reset Token</button>
        </form>
        <form id="fp-res-form" style="display:grid;gap:10px">
          <input class="input" id="fp-tok" placeholder="Paste reset token" required />
          <input type="password" class="input" id="fp-npw" placeholder="New password (8+ chars)" minlength="8" required />
          <button type="submit" class="btn btn-dark btn-sm">Reset Password</button>
        </form>
      `;
      document.getElementById('fp-req-form')?.addEventListener('submit', async (e) => {
        e.preventDefault();
        const r = await window.AdminApi.post('/api/admin/auth/forgot-password', { email: document.getElementById('fp-email').value });
        toast(r.message);
      });
      document.getElementById('fp-res-form')?.addEventListener('submit', async (e) => {
        e.preventDefault();
        try {
          const r = await window.AdminApi.post('/api/admin/auth/reset-password', {
            token: document.getElementById('fp-tok').value,
            newPassword: document.getElementById('fp-npw').value,
          });
          toast(r.message);
          renderAuthScreen();
        } catch (err) {
          toast(err.message, 'error');
        }
      });
    });
  }

  function bindEvents() {
    document.querySelectorAll('.snav-item[data-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.getElementById('admin-sidebar')?.classList.remove('mobile-open');
        switchTab(btn.dataset.tab);
      });
    });

    document.getElementById('sidebar-collapse-btn')?.addEventListener('click', () => {
      document.getElementById('admin-sidebar')?.classList.toggle('collapsed');
    });
    document.getElementById('mobile-sidebar-btn')?.addEventListener('click', () => {
      document.getElementById('admin-sidebar')?.classList.toggle('mobile-open');
    });

    document.getElementById('admin-modal-close')?.addEventListener('click', closeModal);
    document.getElementById('order-drawer-close')?.addEventListener('click', () => {
      document.getElementById('order-drawer')?.classList.add('hidden');
      document.getElementById('order-drawer-backdrop')?.classList.add('hidden');
    });
    document.getElementById('order-drawer-backdrop')?.addEventListener('click', () => {
      document.getElementById('order-drawer')?.classList.add('hidden');
      document.getElementById('order-drawer-backdrop')?.classList.add('hidden');
    });

    document.getElementById('notif-bell-btn')?.addEventListener('click', () => {
      document.getElementById('notif-dropdown')?.classList.toggle('hidden');
      unreadNotifs = 0;
      document.getElementById('notif-badge')?.classList.add('hidden');
    });
    document.getElementById('notif-clear-btn')?.addEventListener('click', () => {
      document.getElementById('notif-list').innerHTML = '<p class="muted" style="padding:12px;margin:0">No new alerts.</p>';
    });

    document.getElementById('topbar-new-product-btn')?.addEventListener('click', async () => {
      if (activeTab !== 'products') await switchTab('products');
      window.AdminApp._openNewProductModal?.();
    });

    document.getElementById('admin-global-search')?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        const q = e.target.value.trim();
        if (!q) return;
        if (q.toUpperCase().startsWith('MP-')) switchTab('orders', q);
        else switchTab('products', q);
      }
    });

    // Keyboard shortcuts: / for search, N for new product
    document.addEventListener('keydown', (e) => {
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName)) return;
      if (e.key === '/') {
        e.preventDefault();
        document.getElementById('admin-global-search')?.focus();
      } else if (e.key.toLowerCase() === 'n' && currentUser) {
        e.preventDefault();
        document.getElementById('topbar-new-product-btn')?.click();
      }
    });

    document.getElementById('admin-logout-btn')?.addEventListener('click', async () => {
      await window.AdminApi.post('/api/admin/auth/logout', {}).catch(() => {});
      window.AdminApi.setToken(null);
      currentUser = null;
      if (socket) socket.disconnect();
      renderAuthScreen();
    });

    window.addEventListener('memon:admin-unauthorized', () => {
      if (currentUser) {
        currentUser = null;
        renderAuthScreen();
      }
    });
  }

  async function boot() {
    bindEvents();
    try {
      const me = await window.AdminApi.get('/api/admin/auth/me');
      enterShell(me.user);
    } catch {
      await renderAuthScreen();
    }
  }

  document.addEventListener('DOMContentLoaded', boot);

  return { toast, openModal, closeModal, confirmAction };
})();
