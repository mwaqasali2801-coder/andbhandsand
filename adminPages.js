window.AdminPages = (() => {
  const esc = (s) =>
    String(s ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  const fmt = (n) => `PKR ${Math.round(Number(n || 0)).toLocaleString('en-PK')}`;

  let revChart = null;
  let statusChart = null;

  function downloadFile(content, filename, mime) {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  function animateCountUp(el, target, prefix = '') {
    if (!el) return;
    if (!window.gsap) {
      el.textContent = `${prefix}${Math.round(target).toLocaleString('en-PK')}`;
      return;
    }
    const obj = { val: 0 };
    window.gsap.to(obj, {
      val: Number(target || 0),
      duration: 0.7,
      ease: 'power2.out',
      onUpdate: () => {
        el.textContent = `${prefix}${Math.round(obj.val).toLocaleString('en-PK')}`;
      },
    });
  }

  // 1. DASHBOARD
  async function renderDashboard(root) {
    let range = '30d';
    const load = async () => {
      root.innerHTML = `<div class="kpi-grid">${Array(6).fill('<div class="skeleton" style="height:96px"></div>').join('')}</div>`;
      const data = await window.AdminApi.get(`/api/admin/dashboard?range=${range}`);
      const k = data.kpis;

      root.innerHTML = `
        <div class="kpi-grid">
          <div class="kpi-card"><span class="kpi-label">Total Sales</span><span class="kpi-val tabular" id="kpi-sales">PKR 0</span></div>
          <div class="kpi-card"><span class="kpi-label">Orders</span><span class="kpi-val tabular" id="kpi-orders">0</span></div>
          <div class="kpi-card"><span class="kpi-label">Customers</span><span class="kpi-val tabular" id="kpi-cust">0</span></div>
          <div class="kpi-card"><span class="kpi-label">Products</span><span class="kpi-val tabular" id="kpi-prod">0</span></div>
          <div class="kpi-card"><span class="kpi-label">Low Stock</span><span class="kpi-val tabular" id="kpi-low" style="color:var(--warning)">0</span></div>
          <div class="kpi-card"><span class="kpi-label">Pending Orders</span><span class="kpi-val tabular" id="kpi-pend" style="color:var(--green-deep)">0</span></div>
        </div>

        <div class="charts-grid">
          <div class="card">
            <div class="card-head">
              <h3>Revenue Trend</h3>
              <div style="display:flex;gap:6px">
                <button type="button" class="btn btn-sm ${range === '7d' ? 'btn-primary' : 'btn-outline'} js-range" data-range="7d">7 Days</button>
                <button type="button" class="btn btn-sm ${range === '30d' ? 'btn-primary' : 'btn-outline'} js-range" data-range="30d">30 Days</button>
                <button type="button" class="btn btn-sm ${range === '12m' ? 'btn-primary' : 'btn-outline'} js-range" data-range="12m">12 Months</button>
              </div>
            </div>
            <canvas id="dash-rev-chart" height="130"></canvas>
          </div>

          <div class="card">
            <div class="card-head"><h3>Orders by Status</h3></div>
            <canvas id="dash-status-chart" height="190"></canvas>
          </div>
        </div>

        <div class="charts-grid" style="grid-template-columns:1.25fr 1fr">
          <div class="card">
            <div class="card-head"><h3>Recent Orders</h3></div>
            <div class="table-wrap">
              <table class="data-table">
                <thead><tr><th>Order</th><th>Customer</th><th>Total</th><th>Status</th></tr></thead>
                <tbody>
                  ${data.recentOrders
                    .map(
                      (o) => `
                    <tr class="js-open-order" data-id="${esc(o._id)}" style="cursor:pointer">
                      <td><strong class="tabular">${esc(o.orderId)}</strong></td>
                      <td>${esc(o.customerName)}</td>
                      <td class="tabular">${fmt(o.total)}</td>
                      <td><span class="status-pill status-${esc(o.status)}">${esc(o.status)}</span></td>
                    </tr>`
                    )
                    .join('')}
                </tbody>
              </table>
            </div>
          </div>

          <div class="card">
            <div class="card-head"><h3>Top Selling &amp; Low Stock</h3></div>
            <div style="display:flex;flex-direction:column;gap:10px">
              ${data.topSelling
                .map(
                  (p) => `
                <div style="display:flex;justify-content:space-between;padding:8px 0;border-bottom:1px solid var(--gray-300)">
                  <div><strong>${esc(p.title)}</strong><div class="muted" style="font-size:12px">${esc(p.brandName)} · Stock: ${p.stock}</div></div>
                  <strong class="tabular">${p.soldCount || 0} sold</strong>
                </div>`
                )
                .join('')}
            </div>
          </div>
        </div>
      `;

      animateCountUp(document.getElementById('kpi-sales'), k.totalSales, 'PKR ');
      animateCountUp(document.getElementById('kpi-orders'), k.totalOrders);
      animateCountUp(document.getElementById('kpi-cust'), k.totalCustomers);
      animateCountUp(document.getElementById('kpi-prod'), k.totalProducts);
      animateCountUp(document.getElementById('kpi-low'), k.lowStockCount);
      animateCountUp(document.getElementById('kpi-pend'), k.pendingOrders);

      if (window.Chart) {
        if (revChart) revChart.destroy();
        if (statusChart) statusChart.destroy();

        const revCtx = document.getElementById('dash-rev-chart')?.getContext('2d');
        if (revCtx) {
          revChart = new window.Chart(revCtx, {
            type: 'line',
            data: {
              labels: data.revenueSeries.labels,
              datasets: [
                {
                  label: 'Revenue (PKR)',
                  data: data.revenueSeries.values,
                  borderColor: '#16A34A',
                  backgroundColor: 'rgba(22, 163, 74, 0.14)',
                  fill: true,
                  tension: 0.35,
                },
              ],
            },
            options: { responsive: true, plugins: { legend: { display: false } } },
          });
        }

        const stCtx = document.getElementById('dash-status-chart')?.getContext('2d');
        if (stCtx) {
          const labels = Object.keys(data.statusCounts || {});
          const vals = Object.values(data.statusCounts || {});
          statusChart = new window.Chart(stCtx, {
            type: 'doughnut',
            data: {
              labels,
              datasets: [
                {
                  data: vals,
                  backgroundColor: ['#16A34A', '#0B7A35', '#4ADE80', '#BBF7D0', '#111713', '#D97706', '#DC2626'],
                },
              ],
            },
            options: { responsive: true },
          });
        }
      }

      root.querySelectorAll('.js-range').forEach((b) =>
        b.addEventListener('click', () => {
          range = b.dataset.range;
          load();
        })
      );
      root.querySelectorAll('.js-open-order').forEach((row) =>
        row.addEventListener('click', () => openOrderDrawer(row.dataset.id, load))
      );
    };
    await load();
  }

  // 2. PRODUCTS
  async function renderProducts(root, prefillQuery = '') {
    let state = { q: prefillQuery, status: '', page: 1 };
    let selectedIds = new Set();

    const [brandsRes, catsRes] = await Promise.all([
      window.AdminApi.get('/api/admin/brands'),
      window.AdminApi.get('/api/admin/categories'),
    ]);

    const openProductModal = (product = null) => {
      const isEdit = Boolean(product);
      let images = [...(product?.images || [])];
      let variants = [...(product?.variants || [])];

      const bodyHtml = `
        <form id="prod-form">
          <div class="form-grid">
            <div class="form-field full"><label>Title</label><input class="input" id="pf-title" required value="${esc(product?.title || '')}" /></div>
            <div class="form-field">
              <label>Brand</label>
              <select class="input" id="pf-brand">
                ${(brandsRes.items || [])
                  .map((b) => `<option value="${esc(b.name)}" data-bid="${esc(b._id)}" ${product?.brandName === b.name ? 'selected' : ''}>${esc(b.name)}</option>`)
                  .join('')}
              </select>
            </div>
            <div class="form-field">
              <label>Category</label>
              <select class="input" id="pf-cat">
                ${(catsRes.items || [])
                  .map((c) => `<option value="${esc(c.name)}" data-cid="${esc(c._id)}" ${product?.categoryName === c.name ? 'selected' : ''}>${esc(c.name)}</option>`)
                  .join('')}
              </select>
            </div>
            <div class="form-field"><label>Price (PKR)</label><input type="number" class="input" id="pf-price" required value="${product?.price ?? ''}" /></div>
            <div class="form-field"><label>Compare-At Price (PKR)</label><input type="number" class="input" id="pf-compare" value="${product?.compareAtPrice ?? 0}" /></div>
            <div class="form-field"><label>Cost Price (PKR)</label><input type="number" class="input" id="pf-cost" value="${product?.costPrice ?? 0}" /></div>
            <div class="form-field"><label>SKU</label><input class="input" id="pf-sku" required value="${esc(product?.sku || '')}" /></div>
            <div class="form-field"><label>Total Stock</label><input type="number" class="input" id="pf-stock" required value="${product?.stock ?? 10}" /></div>
            <div class="form-field"><label>Low Stock Threshold</label><input type="number" class="input" id="pf-low" value="${product?.lowStockThreshold ?? 5}" /></div>
            <div class="form-field">
              <label>Condition</label>
              <select class="input" id="pf-cond">
                <option value="New" ${product?.condition === 'New' ? 'selected' : ''}>New</option>
                <option value="Open Box" ${product?.condition === 'Open Box' ? 'selected' : ''}>Open Box</option>
                <option value="Used" ${product?.condition === 'Used' ? 'selected' : ''}>Used</option>
              </select>
            </div>
            <div class="form-field">
              <label>PTA Status</label>
              <select class="input" id="pf-pta">
                <option value="PTA Approved" ${product?.ptaStatus === 'PTA Approved' ? 'selected' : ''}>PTA Approved</option>
                <option value="Non-PTA" ${product?.ptaStatus === 'Non-PTA' ? 'selected' : ''}>Non-PTA</option>
                <option value="Factory Unlocked" ${product?.ptaStatus === 'Factory Unlocked' ? 'selected' : ''}>Factory Unlocked</option>
              </select>
            </div>
            <div class="form-field"><label>RAM</label><input class="input" id="pf-ram" value="${esc(product?.specs?.ram || '8GB')}" /></div>
            <div class="form-field"><label>Storage</label><input class="input" id="pf-storage" value="${esc(product?.specs?.storage || '256GB')}" /></div>
            <div class="form-field"><label>Display</label><input class="input" id="pf-display" value="${esc(product?.specs?.display || '')}" /></div>
            <div class="form-field"><label>Camera</label><input class="input" id="pf-camera" value="${esc(product?.specs?.camera || '')}" /></div>
            <div class="form-field"><label>Battery</label><input class="input" id="pf-battery" value="${esc(product?.specs?.battery || '')}" /></div>
            <div class="form-field"><label>Processor</label><input class="input" id="pf-proc" value="${esc(product?.specs?.processor || '')}" /></div>
            <div class="form-field"><label>OS</label><input class="input" id="pf-os" value="${esc(product?.specs?.os || '')}" /></div>
            <div class="form-field">
              <label>Status</label>
              <select class="input" id="pf-status">
                <option value="active" ${product?.status !== 'draft' ? 'selected' : ''}>Active</option>
                <option value="draft" ${product?.status === 'draft' ? 'selected' : ''}>Draft</option>
              </select>
            </div>
            <div class="form-field full"><label>Description</label><textarea class="input" id="pf-desc" rows="3">${esc(product?.description || '')}</textarea></div>
            <div class="form-field full"><label>Tags (comma separated)</label><input class="input" id="pf-tags" value="${esc((product?.tags || []).join(', '))}" /></div>
            <div class="form-field full" style="flex-direction:row;gap:18px;flex-wrap:wrap">
              <label style="display:flex;align-items:center;gap:6px"><input type="checkbox" id="pf-feat" ${product?.featured ? 'checked' : ''} /> Featured</label>
              <label style="display:flex;align-items:center;gap:6px"><input type="checkbox" id="pf-trend" ${product?.trending ? 'checked' : ''} /> Trending</label>
              <label style="display:flex;align-items:center;gap:6px"><input type="checkbox" id="pf-new" ${product?.isNewArrival ? 'checked' : ''} /> New Arrival</label>
            </div>

            <!-- Images -->
            <div class="form-field full">
              <label>Product Images (Upload or paste URL)</label>
              <div class="dropzone" id="pf-dropzone">
                <i class="fa-solid fa-cloud-arrow-up text-green" style="font-size:22px"></i>
                <p style="margin:6px 0 0">Drop JPG/PNG/WebP images here or click to upload</p>
                <input type="file" id="pf-file-input" multiple accept="image/*" class="hidden" />
              </div>
              <div style="display:flex;gap:8px;margin-top:8px">
                <input class="input" id="pf-img-url" placeholder="/src/assets/images/... or https://..." />
                <button type="button" class="btn btn-outline btn-sm" id="pf-add-url">Add URL</button>
              </div>
              <div class="img-preview-grid" id="pf-img-grid"></div>
            </div>

            <!-- Variants -->
            <div class="form-field full">
              <div style="display:flex;justify-content:space-between;align-items:center">
                <label>Variants</label>
                <button type="button" class="btn btn-outline btn-sm" id="pf-add-var">+ Add Variant</button>
              </div>
              <div id="pf-variants-list" style="display:grid;gap:8px;margin-top:6px"></div>
            </div>
          </div>
          <div style="display:flex;justify-content:flex-end;gap:10px;margin-top:20px">
            <button type="submit" class="btn btn-primary">${isEdit ? 'Save Changes' : 'Create Smartphone'}</button>
          </div>
        </form>
      `;

      window.AdminApp.openModal(isEdit ? `Edit ${product.title}` : 'Add New Smartphone', bodyHtml);

      const renderImgs = () => {
        const g = document.getElementById('pf-img-grid');
        if (!g) return;
        g.innerHTML = images
          .map(
            (url, idx) => `
          <div class="img-thumb-box">
            <img src="${esc(url)}" alt="preview" />
            <div class="img-thumb-actions">
              <button type="button" class="btn-text js-img-left" data-i="${idx}" title="Move left">←</button>
              <button type="button" class="btn-text js-img-del" data-i="${idx}" style="color:var(--danger)" title="Remove">×</button>
            </div>
          </div>`
          )
          .join('');
        g.querySelectorAll('.js-img-left').forEach((b) =>
          b.addEventListener('click', () => {
            const i = Number(b.dataset.i);
            if (i > 0) {
              [images[i - 1], images[i]] = [images[i], images[i - 1]];
              renderImgs();
            }
          })
        );
        g.querySelectorAll('.js-img-del').forEach((b) =>
          b.addEventListener('click', () => {
            images.splice(Number(b.dataset.i), 1);
            renderImgs();
          })
        );
      };
      renderImgs();

      const renderVars = () => {
        const vList = document.getElementById('pf-variants-list');
        if (!vList) return;
        vList.innerHTML = variants
          .map(
            (v, idx) => `
          <div style="display:grid;grid-template-columns:1fr 64px 1fr 1fr 1fr 70px 36px;gap:6px;align-items:center">
            <input class="input jsv-color" data-i="${idx}" value="${esc(v.color || '')}" placeholder="Color" />
            <input type="color" class="input jsv-hex" data-i="${idx}" value="${esc(v.colorHex || '#111111')}" style="padding:2px;height:36px" />
            <input class="input jsv-stor" data-i="${idx}" value="${esc(v.storage || '256GB')}" placeholder="Storage" />
            <input class="input jsv-ram" data-i="${idx}" value="${esc(v.ram || '8GB')}" placeholder="RAM" />
            <input type="number" class="input jsv-price" data-i="${idx}" value="${v.price || 0}" placeholder="Price" />
            <input type="number" class="input jsv-stock" data-i="${idx}" value="${v.stock || 0}" placeholder="Stock" />
            <button type="button" class="icon-btn jsv-del" data-i="${idx}"><i class="fa-solid fa-trash"></i></button>
          </div>`
          )
          .join('');
        vList.querySelectorAll('.jsv-del').forEach((b) =>
          b.addEventListener('click', () => {
            variants.splice(Number(b.dataset.i), 1);
            renderVars();
          })
        );
      };
      renderVars();

      document.getElementById('pf-add-var')?.addEventListener('click', () => {
        variants.push({
          color: 'Obsidian Black',
          colorHex: '#18181B',
          storage: '256GB',
          ram: '8GB',
          price: Number(document.getElementById('pf-price')?.value || 0),
          stock: 5,
        });
        renderVars();
      });

      const dz = document.getElementById('pf-dropzone');
      const fi = document.getElementById('pf-file-input');
      dz?.addEventListener('click', () => fi?.click());
      dz?.addEventListener('dragover', (e) => {
        e.preventDefault();
        dz.classList.add('dragover');
      });
      dz?.addEventListener('dragleave', () => dz.classList.remove('dragover'));
      const handleFiles = async (files) => {
        if (!files?.length) return;
        try {
          const res = await window.AdminApi.upload(files);
          images.push(...res.urls);
          renderImgs();
          window.AdminApp.toast('Images uploaded');
        } catch (err) {
          window.AdminApp.toast(err.message, 'error');
        }
      };
      dz?.addEventListener('drop', (e) => {
        e.preventDefault();
        dz.classList.remove('dragover');
        handleFiles(e.dataTransfer.files);
      });
      fi?.addEventListener('change', (e) => handleFiles(e.target.files));

      document.getElementById('pf-add-url')?.addEventListener('click', () => {
        const u = document.getElementById('pf-img-url')?.value?.trim();
        if (u) {
          images.push(u);
          document.getElementById('pf-img-url').value = '';
          renderImgs();
        }
      });

      document.getElementById('prod-form')?.addEventListener('submit', async (e) => {
        e.preventDefault();
        const collectedVariants = Array.from(document.querySelectorAll('#pf-variants-list > div')).map((row, idx) => ({
          _id: variants[idx]?._id,
          color: row.querySelector('.jsv-color').value,
          colorHex: row.querySelector('.jsv-hex').value,
          storage: row.querySelector('.jsv-stor').value,
          ram: row.querySelector('.jsv-ram').value,
          price: Number(row.querySelector('.jsv-price').value),
          stock: Number(row.querySelector('.jsv-stock').value),
        }));
        const bSel = document.getElementById('pf-brand');
        const cSel = document.getElementById('pf-cat');

        const payload = {
          title: document.getElementById('pf-title').value,
          brandName: bSel.value,
          brandId: bSel.selectedOptions[0]?.dataset.bid || '',
          categoryName: cSel.value,
          categoryId: cSel.selectedOptions[0]?.dataset.cid || '',
          price: Number(document.getElementById('pf-price').value),
          compareAtPrice: Number(document.getElementById('pf-compare').value || 0),
          costPrice: Number(document.getElementById('pf-cost').value || 0),
          sku: document.getElementById('pf-sku').value,
          stock: Number(document.getElementById('pf-stock').value),
          lowStockThreshold: Number(document.getElementById('pf-low').value || 5),
          condition: document.getElementById('pf-cond').value,
          ptaStatus: document.getElementById('pf-pta').value,
          specs: {
            ram: document.getElementById('pf-ram').value,
            storage: document.getElementById('pf-storage').value,
            display: document.getElementById('pf-display').value,
            camera: document.getElementById('pf-camera').value,
            battery: document.getElementById('pf-battery').value,
            processor: document.getElementById('pf-proc').value,
            os: document.getElementById('pf-os').value,
          },
          status: document.getElementById('pf-status').value,
          description: document.getElementById('pf-desc').value,
          tags: document.getElementById('pf-tags').value.split(',').map((t) => t.trim()).filter(Boolean),
          featured: document.getElementById('pf-feat').checked,
          trending: document.getElementById('pf-trend').checked,
          isNewArrival: document.getElementById('pf-new').checked,
          images,
          variants: collectedVariants,
        };

        try {
          if (isEdit) {
            await window.AdminApi.put(`/api/admin/products/${product._id}`, payload);
            window.AdminApp.toast('Smartphone updated');
          } else {
            await window.AdminApi.post('/api/admin/products', payload);
            window.AdminApp.toast('Smartphone created');
          }
          window.AdminApp.closeModal();
          load();
        } catch (err) {
          window.AdminApp.toast(err.message, 'error');
        }
      });
    };

    window.AdminApp._openNewProductModal = () => openProductModal(null);

    const load = async () => {
      const qs = new URLSearchParams({
        q: state.q,
        status: state.status,
        page: String(state.page),
        limit: '15',
      });
      const res = await window.AdminApi.get(`/api/admin/products?${qs.toString()}`);

      root.innerHTML = `
        <div class="card">
          <div class="card-head">
            <div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center">
              <input type="search" id="p-search" class="input" style="width:240px" value="${esc(state.q)}" placeholder="Search title or SKU..." />
              <select id="p-status" class="input" style="width:140px">
                <option value="">All Status</option>
                <option value="active" ${state.status === 'active' ? 'selected' : ''}>Active</option>
                <option value="draft" ${state.status === 'draft' ? 'selected' : ''}>Draft</option>
              </select>
              <button type="button" class="btn btn-outline btn-sm" id="p-bulk-active">Set Active</button>
              <button type="button" class="btn btn-outline btn-sm" id="p-bulk-draft">Set Draft</button>
              <button type="button" class="btn btn-danger btn-sm" id="p-bulk-del">Delete Selected</button>
            </div>
            <button type="button" class="btn btn-primary btn-sm" id="p-add-btn">+ Add Phone</button>
          </div>
          <div class="table-wrap">
            <table class="data-table">
              <thead><tr><th><input type="checkbox" id="p-sel-all" /></th><th>Phone</th><th>Brand</th><th>Price</th><th>Stock</th><th>Status</th><th>Actions</th></tr></thead>
              <tbody>
                ${res.items
                  .map(
                    (p) => `
                  <tr>
                    <td><input type="checkbox" class="p-cb" value="${esc(p._id)}" ${selectedIds.has(String(p._id)) ? 'checked' : ''} /></td>
                    <td><strong>${esc(p.title)}</strong><div class="muted" style="font-size:12px">${esc(p.sku)} · ${esc(p.condition)}</div></td>
                    <td>${esc(p.brandName)}</td>
                    <td class="tabular">${fmt(p.price)}</td>
                    <td class="tabular">${p.stock}</td>
                    <td><span class="status-pill status-${esc(p.status)}">${esc(p.status)}</span></td>
                    <td>
                      <button type="button" class="btn btn-outline btn-sm js-p-edit" data-id="${esc(p._id)}">Edit</button>
                      <button type="button" class="btn btn-outline btn-sm js-p-dup" data-id="${esc(p._id)}">Duplicate</button>
                      <button type="button" class="btn btn-danger btn-sm js-p-del" data-id="${esc(p._id)}" data-title="${esc(p.title)}">Delete</button>
                    </td>
                  </tr>`
                  )
                  .join('')}
              </tbody>
            </table>
          </div>
          <div style="display:flex;justify-content:space-between;align-items:center;margin-top:14px">
            <span class="muted tabular">Page ${res.pagination.page} of ${res.pagination.pages} (${res.pagination.total} phones)</span>
            <div style="display:flex;gap:8px">
              <button type="button" class="btn btn-outline btn-sm" id="p-prev" ${res.pagination.page <= 1 ? 'disabled' : ''}>Prev</button>
              <button type="button" class="btn btn-outline btn-sm" id="p-next" ${res.pagination.page >= res.pagination.pages ? 'disabled' : ''}>Next</button>
            </div>
          </div>
        </div>
      `;

      document.getElementById('p-add-btn')?.addEventListener('click', () => openProductModal(null));
      document.getElementById('p-search')?.addEventListener('change', (e) => {
        state.q = e.target.value;
        state.page = 1;
        load();
      });
      document.getElementById('p-status')?.addEventListener('change', (e) => {
        state.status = e.target.value;
        state.page = 1;
        load();
      });
      document.getElementById('p-prev')?.addEventListener('click', () => { state.page--; load(); });
      document.getElementById('p-next')?.addEventListener('click', () => { state.page++; load(); });

      document.getElementById('p-sel-all')?.addEventListener('change', (e) => {
        res.items.forEach((p) => (e.target.checked ? selectedIds.add(String(p._id)) : selectedIds.delete(String(p._id))));
        load();
      });
      root.querySelectorAll('.p-cb').forEach((cb) =>
        cb.addEventListener('change', (e) => {
          if (e.target.checked) selectedIds.add(cb.value);
          else selectedIds.delete(cb.value);
        })
      );

      document.getElementById('p-bulk-active')?.addEventListener('click', async () => {
        if (!selectedIds.size) return;
        await window.AdminApi.post('/api/admin/products/bulk-status', { ids: [...selectedIds], status: 'active' });
        selectedIds.clear();
        load();
      });
      document.getElementById('p-bulk-draft')?.addEventListener('click', async () => {
        if (!selectedIds.size) return;
        await window.AdminApi.post('/api/admin/products/bulk-status', { ids: [...selectedIds], status: 'draft' });
        selectedIds.clear();
        load();
      });
      document.getElementById('p-bulk-del')?.addEventListener('click', () => {
        if (!selectedIds.size) return;
        window.AdminApp.confirmAction(`Delete ${selectedIds.size} selected smartphone(s)?`, async () => {
          await window.AdminApi.post('/api/admin/products/bulk-delete', { ids: [...selectedIds] });
          selectedIds.clear();
          load();
        });
      });

      root.querySelectorAll('.js-p-edit').forEach((b) =>
        b.addEventListener('click', () => {
          const prod = res.items.find((x) => String(x._id) === b.dataset.id);
          if (prod) openProductModal(prod);
        })
      );
      root.querySelectorAll('.js-p-dup').forEach((b) =>
        b.addEventListener('click', async () => {
          await window.AdminApi.post(`/api/admin/products/${b.dataset.id}/duplicate`, {});
          window.AdminApp.toast('Duplicated as draft');
          load();
        })
      );
      root.querySelectorAll('.js-p-del').forEach((b) =>
        b.addEventListener('click', () => {
          window.AdminApp.confirmAction(`Delete "${b.dataset.title}"?`, async () => {
            await window.AdminApi.del(`/api/admin/products/${b.dataset.id}`);
            window.AdminApp.toast('Product deleted');
            load();
          });
        })
      );
    };
    await load();
  }

  // 3. CATEGORIES & BRANDS
  async function renderCategoriesAndBrands(root) {
    const load = async () => {
      const [cats, brands] = await Promise.all([
        window.AdminApi.get('/api/admin/categories'),
        window.AdminApi.get('/api/admin/brands'),
      ]);
      root.innerHTML = `
        <div class="charts-grid" style="grid-template-columns:1fr 1fr">
          <div class="card">
            <div class="card-head"><h3>Categories</h3></div>
            <form id="cat-add-form" style="display:flex;gap:8px;margin-bottom:14px">
              <input class="input" id="cat-name" placeholder="Category name" required />
              <input type="number" class="input" id="cat-order" value="0" style="width:80px" />
              <button type="submit" class="btn btn-primary btn-sm">Add</button>
            </form>
            <table class="data-table">
              <thead><tr><th>Name</th><th>Order</th><th>Action</th></tr></thead>
              <tbody>
                ${cats.items
                  .map(
                    (c) => `<tr><td><strong>${esc(c.name)}</strong></td><td class="tabular">${c.order}</td><td><button type="button" class="btn btn-danger btn-sm js-cat-del" data-id="${esc(c._id)}">Delete</button></td></tr>`
                  )
                  .join('')}
              </tbody>
            </table>
          </div>

          <div class="card">
            <div class="card-head"><h3>Brands</h3></div>
            <form id="brand-add-form" style="display:flex;gap:8px;margin-bottom:14px">
              <input class="input" id="brand-name" placeholder="Brand name" required />
              <input type="number" class="input" id="brand-order" value="0" style="width:80px" />
              <button type="submit" class="btn btn-primary btn-sm">Add</button>
            </form>
            <table class="data-table">
              <thead><tr><th>Name</th><th>Order</th><th>Action</th></tr></thead>
              <tbody>
                ${brands.items
                  .map(
                    (b) => `<tr><td><strong>${esc(b.name)}</strong></td><td class="tabular">${b.order}</td><td><button type="button" class="btn btn-danger btn-sm js-brand-del" data-id="${esc(b._id)}">Delete</button></td></tr>`
                  )
                  .join('')}
              </tbody>
            </table>
          </div>
        </div>
      `;

      document.getElementById('cat-add-form')?.addEventListener('submit', async (e) => {
        e.preventDefault();
        await window.AdminApi.post('/api/admin/categories', {
          name: document.getElementById('cat-name').value,
          order: Number(document.getElementById('cat-order').value || 0),
        });
        load();
      });
      document.getElementById('brand-add-form')?.addEventListener('submit', async (e) => {
        e.preventDefault();
        await window.AdminApi.post('/api/admin/brands', {
          name: document.getElementById('brand-name').value,
          order: Number(document.getElementById('brand-order').value || 0),
        });
        load();
      });
      root.querySelectorAll('.js-cat-del').forEach((b) =>
        b.addEventListener('click', async () => {
          await window.AdminApi.del(`/api/admin/categories/${b.dataset.id}`);
          load();
        })
      );
      root.querySelectorAll('.js-brand-del').forEach((b) =>
        b.addEventListener('click', async () => {
          await window.AdminApi.del(`/api/admin/brands/${b.dataset.id}`);
          load();
        })
      );
    };
    await load();
  }

  // ORDER DETAIL DRAWER
  async function openOrderDrawer(id, onUpdated) {
    const drawer = document.getElementById('order-drawer');
    const bd = document.getElementById('order-drawer-backdrop');
    const body = document.getElementById('order-drawer-body');
    const title = document.getElementById('order-drawer-title');
    if (!drawer || !body) return;

    const { order } = await window.AdminApi.get(`/api/admin/orders/${id}`);
    title.textContent = `Order ${order.orderId}`;
    const phoneDigits = String(order.customerPhone || '').replace(/\D/g, '');
    const waText = `Assalam-o-Alaikum ${order.customerName}, your Memon Phones order ${order.orderId} is currently ${order.status}. Total: ${fmt(order.total)}.`;

    body.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:14px">
        <span class="status-pill status-${esc(order.status)}">${esc(order.status)}</span>
        <span class="status-pill status-${esc(order.paymentStatus)}">${esc(order.paymentMethod)} · ${esc(order.paymentStatus)}</span>
      </div>

      <div style="background:var(--gray-100);padding:14px;border-radius:12px;margin-bottom:14px">
        <div><strong>${esc(order.customerName)}</strong> (${esc(order.customerPhone)})</div>
        <div class="muted">${esc(order.address)}, ${esc(order.city)}</div>
        ${order.notes ? `<div style="margin-top:6px;font-size:12.5px">Note: ${esc(order.notes)}</div>` : ''}
      </div>

      <div style="margin-bottom:16px">
        <h4 style="margin-bottom:8px">Items</h4>
        ${(order.items || [])
          .map(
            (i) => `
          <div style="display:flex;justify-content:space-between;padding:6px 0;border-bottom:1px solid var(--gray-300)">
            <span>${esc(i.title)} ${i.variantLabel ? `(${esc(i.variantLabel)})` : ''} × ${i.qty}</span>
            <strong class="tabular">${fmt(i.price * i.qty)}</strong>
          </div>`
          )
          .join('')}
        <div style="display:flex;justify-content:space-between;margin-top:10px;font-size:16px">
          <strong>Total</strong><strong class="tabular">${fmt(order.total)}</strong>
        </div>
      </div>

      <div style="display:grid;gap:10px;margin-bottom:16px">
        <div style="display:flex;gap:8px">
          <select id="od-status" class="input">
            ${['Pending', 'Confirmed', 'Packed', 'Shipped', 'Delivered', 'Cancelled', 'Returned']
              .map((s) => `<option value="${s}" ${order.status === s ? 'selected' : ''}>${s}</option>`)
              .join('')}
          </select>
          <button type="button" class="btn btn-primary btn-sm" id="od-save-status">Update Status</button>
        </div>

        <div style="display:flex;gap:8px">
          <input class="input" id="od-tracking" value="${esc(order.trackingNumber || '')}" placeholder="Courier tracking number" />
          <button type="button" class="btn btn-outline btn-sm" id="od-save-track">Save Tracking</button>
        </div>

        <div style="display:flex;gap:8px;flex-wrap:wrap">
          <button type="button" class="btn btn-outline btn-sm" id="od-mark-paid">Mark Paid</button>
          <button type="button" class="btn btn-outline btn-sm" id="od-print-inv">Print Invoice</button>
          <a href="https://wa.me/${esc(phoneDigits)}?text=${encodeURIComponent(waText)}" target="_blank" rel="noreferrer" class="btn btn-outline btn-sm">
            <i class="fa-brands fa-whatsapp"></i> WhatsApp Customer
          </a>
        </div>

        <div>
          <label style="font-size:12px;font-weight:700">Admin Notes</label>
          <textarea class="input" id="od-notes" rows="2">${esc(order.adminNotes || '')}</textarea>
          <button type="button" class="btn btn-outline btn-sm" id="od-save-notes" style="margin-top:6px">Save Notes</button>
        </div>
      </div>

      <div>
        <h4 style="margin-bottom:8px">Timeline</h4>
        ${(order.statusHistory || [])
          .map(
            (h) => `<div style="font-size:12.5px;padding:6px 0;border-bottom:1px solid var(--gray-300)">
              <strong>${esc(h.status)}</strong> · ${esc(h.note)} <span class="muted">(${new Date(h.at).toLocaleString()} by ${esc(h.by)})</span>
            </div>`
          )
          .join('')}
      </div>
    `;

    drawer.classList.remove('hidden');
    bd.classList.remove('hidden');

    document.getElementById('od-save-status')?.addEventListener('click', async () => {
      await window.AdminApi.put(`/api/admin/orders/${order._id}/status`, {
        status: document.getElementById('od-status').value,
      });
      window.AdminApp.toast('Order status updated');
      openOrderDrawer(order._id, onUpdated);
      onUpdated?.();
    });
    document.getElementById('od-save-track')?.addEventListener('click', async () => {
      await window.AdminApi.put(`/api/admin/orders/${order._id}/tracking`, {
        trackingNumber: document.getElementById('od-tracking').value,
      });
      window.AdminApp.toast('Tracking saved');
      onUpdated?.();
    });
    document.getElementById('od-mark-paid')?.addEventListener('click', async () => {
      await window.AdminApi.put(`/api/admin/orders/${order._id}/payment`, { paymentStatus: 'Paid' });
      window.AdminApp.toast('Marked as Paid');
      openOrderDrawer(order._id, onUpdated);
      onUpdated?.();
    });
    document.getElementById('od-save-notes')?.addEventListener('click', async () => {
      await window.AdminApi.put(`/api/admin/orders/${order._id}/notes`, {
        adminNotes: document.getElementById('od-notes').value,
      });
      window.AdminApp.toast('Notes saved');
    });
    document.getElementById('od-print-inv')?.addEventListener('click', () => {
      const invHtml = `
        <div id="printable-invoice" style="padding:12px">
          <div style="display:flex;justify-content:space-between;border-bottom:2px solid #0A0A0A;padding-bottom:12px;margin-bottom:16px">
            <div><strong style="font-size:20px">MEMON PHONES</strong><div class="muted">Official Tax &amp; Warranty Invoice</div></div>
            <div style="text-align:right"><strong class="tabular">${esc(order.orderId)}</strong><div>${new Date(order.createdAt).toLocaleDateString()}</div></div>
          </div>
          <p><strong>Bill To:</strong> ${esc(order.customerName)} · ${esc(order.customerPhone)}<br/>${esc(order.address)}, ${esc(order.city)}</p>
          <table class="data-table">
            <thead><tr><th>Item</th><th>Qty</th><th>Unit</th><th>Total</th></tr></thead>
            <tbody>${(order.items || []).map((i) => `<tr><td>${esc(i.title)}</td><td>${i.qty}</td><td class="tabular">${fmt(i.price)}</td><td class="tabular">${fmt(i.price * i.qty)}</td></tr>`).join('')}</tbody>
          </table>
          <div style="text-align:right;margin-top:16px;font-size:17px"><strong>Grand Total: ${fmt(order.total)}</strong></div>
          <div style="margin-top:18px;text-align:right"><button type="button" class="btn btn-primary btn-sm" id="inv-print-trigger">Print Now</button></div>
        </div>
      `;
      window.AdminApp.openModal(`Invoice ${order.orderId}`, invHtml);
      document.getElementById('inv-print-trigger')?.addEventListener('click', () => window.print());
    });
  }

  // 4. ORDERS
  async function renderOrders(root, prefillQuery = '') {
    let state = { q: prefillQuery, status: '', paymentMethod: '', page: 1 };
    const load = async () => {
      const qs = new URLSearchParams({
        q: state.q,
        status: state.status,
        paymentMethod: state.paymentMethod,
        page: String(state.page),
      });
      const res = await window.AdminApi.get(`/api/admin/orders?${qs.toString()}`);

      root.innerHTML = `
        <div class="card">
          <div class="card-head">
            <div style="display:flex;gap:8px;flex-wrap:wrap">
              <input class="input" id="o-q" style="width:220px" value="${esc(state.q)}" placeholder="Order ID, customer, phone..." />
              <select class="input" id="o-st" style="width:140px">
                <option value="">All Status</option>
                ${['Pending', 'Confirmed', 'Packed', 'Shipped', 'Delivered', 'Cancelled', 'Returned']
                  .map((s) => `<option value="${s}" ${state.status === s ? 'selected' : ''}>${s}</option>`)
                  .join('')}
              </select>
              <select class="input" id="o-pm" style="width:160px">
                <option value="">All Payments</option>
                ${['COD', 'Bank Transfer', 'Easypaisa/JazzCash', 'WhatsApp']
                  .map((p) => `<option value="${p}" ${state.paymentMethod === p ? 'selected' : ''}>${p}</option>`)
                  .join('')}
              </select>
            </div>
            <button type="button" class="btn btn-outline btn-sm" id="o-export">Export CSV</button>
          </div>
          <div class="table-wrap">
            <table class="data-table">
              <thead><tr><th>Order ID</th><th>Date</th><th>Customer</th><th>City</th><th>Payment</th><th>Total</th><th>Status</th><th>Action</th></tr></thead>
              <tbody>
                ${res.items
                  .map(
                    (o) => `
                  <tr>
                    <td><strong class="tabular">${esc(o.orderId)}</strong></td>
                    <td class="tabular">${new Date(o.createdAt).toLocaleDateString()}</td>
                    <td>${esc(o.customerName)}<div class="muted" style="font-size:12px">${esc(o.customerPhone)}</div></td>
                    <td>${esc(o.city)}</td>
                    <td>${esc(o.paymentMethod)} · <span class="muted">${esc(o.paymentStatus)}</span></td>
                    <td class="tabular"><strong>${fmt(o.total)}</strong></td>
                    <td><span class="status-pill status-${esc(o.status)}">${esc(o.status)}</span></td>
                    <td><button type="button" class="btn btn-outline btn-sm js-o-view" data-id="${esc(o._id)}">Manage</button></td>
                  </tr>`
                  )
                  .join('')}
              </tbody>
            </table>
          </div>
        </div>
      `;

      document.getElementById('o-q')?.addEventListener('change', (e) => { state.q = e.target.value; load(); });
      document.getElementById('o-st')?.addEventListener('change', (e) => { state.status = e.target.value; load(); });
      document.getElementById('o-pm')?.addEventListener('change', (e) => { state.paymentMethod = e.target.value; load(); });
      document.getElementById('o-export')?.addEventListener('click', async () => {
        const csv = await window.AdminApi.get('/api/admin/orders/export');
        downloadFile(csv, 'memon-orders.csv', 'text/csv');
      });
      root.querySelectorAll('.js-o-view').forEach((b) =>
        b.addEventListener('click', () => openOrderDrawer(b.dataset.id, load))
      );
    };
    await load();
  }

  // 5. CUSTOMERS
  async function renderCustomers(root) {
    let q = '';
    const load = async () => {
      const res = await window.AdminApi.get(`/api/admin/customers?q=${encodeURIComponent(q)}`);
      root.innerHTML = `
        <div class="card">
          <div class="card-head">
            <input class="input" id="c-q" style="width:260px" value="${esc(q)}" placeholder="Search customer..." />
            <button type="button" class="btn btn-outline btn-sm" id="c-export">Export CSV</button>
          </div>
          <div class="table-wrap">
            <table class="data-table">
              <thead><tr><th>Name</th><th>Email</th><th>Phone</th><th>Orders</th><th>Total Spent</th><th>Status</th><th>Action</th></tr></thead>
              <tbody>
                ${res.items
                  .map(
                    (c) => `
                  <tr>
                    <td><strong>${esc(c.name)}</strong></td>
                    <td>${esc(c.email)}</td>
                    <td>${esc(c.phone)}</td>
                    <td class="tabular">${c.totalOrders || 0}</td>
                    <td class="tabular">${fmt(c.totalSpent || 0)}</td>
                    <td><span class="status-pill ${c.blocked ? 'status-Cancelled' : 'status-active'}">${c.blocked ? 'Blocked' : 'Active'}</span></td>
                    <td>
                      <button type="button" class="btn btn-outline btn-sm js-c-prof" data-id="${esc(c._id)}">History</button>
                      <button type="button" class="btn btn-outline btn-sm js-c-blk" data-id="${esc(c._id)}">${c.blocked ? 'Unblock' : 'Block'}</button>
                    </td>
                  </tr>`
                  )
                  .join('')}
              </tbody>
            </table>
          </div>
        </div>
      `;
      document.getElementById('c-q')?.addEventListener('change', (e) => { q = e.target.value; load(); });
      document.getElementById('c-export')?.addEventListener('click', async () => {
        const csv = await window.AdminApi.get('/api/admin/customers/export');
        downloadFile(csv, 'memon-customers.csv', 'text/csv');
      });
      root.querySelectorAll('.js-c-blk').forEach((b) =>
        b.addEventListener('click', async () => {
          await window.AdminApi.put(`/api/admin/customers/${b.dataset.id}/block`, {});
          load();
        })
      );
      root.querySelectorAll('.js-c-prof').forEach((b) =>
        b.addEventListener('click', async () => {
          const data = await window.AdminApi.get(`/api/admin/customers/${b.dataset.id}`);
          window.AdminApp.openModal(
            `${data.customer.name} — Orders`,
            data.orders.length
              ? data.orders
                  .map((o) => `<div style="padding:8px 0;border-bottom:1px solid var(--gray-300)"><strong class="tabular">${esc(o.orderId)}</strong> · ${esc(o.status)} · ${fmt(o.total)}</div>`)
                  .join('')
              : '<p class="muted">No orders yet.</p>'
          );
        })
      );
    };
    await load();
  }

  // 6. INVENTORY
  async function renderInventory(root) {
    let filter = 'all';
    const load = async () => {
      const res = await window.AdminApi.get(`/api/admin/inventory?filter=${filter}`);
      root.innerHTML = `
        <div class="charts-grid" style="grid-template-columns:1.3fr 1fr">
          <div class="card">
            <div class="card-head">
              <h3>Stock Overview</h3>
              <div style="display:flex;gap:6px">
                <button type="button" class="btn btn-sm ${filter === 'all' ? 'btn-primary' : 'btn-outline'} js-inv-f" data-f="all">All</button>
                <button type="button" class="btn btn-sm ${filter === 'low' ? 'btn-primary' : 'btn-outline'} js-inv-f" data-f="low">Low Stock</button>
                <button type="button" class="btn btn-sm ${filter === 'out' ? 'btn-primary' : 'btn-outline'} js-inv-f" data-f="out">Out of Stock</button>
              </div>
            </div>
            <table class="data-table">
              <thead><tr><th>Device</th><th>SKU</th><th>Stock</th><th>Save</th></tr></thead>
              <tbody>
                ${res.products
                  .map(
                    (p) => `
                  <tr>
                    <td><strong>${esc(p.title)}</strong></td>
                    <td class="tabular">${esc(p.sku)}</td>
                    <td><input type="number" class="input js-inv-val" data-id="${esc(p._id)}" value="${p.stock}" style="width:90px" /></td>
                    <td><button type="button" class="btn btn-primary btn-sm js-inv-save" data-id="${esc(p._id)}">Save</button></td>
                  </tr>`
                  )
                  .join('')}
              </tbody>
            </table>
          </div>
          <div class="card">
            <div class="card-head"><h3>Adjustment History</h3></div>
            <div style="max-height:520px;overflow-y:auto">
              ${res.logs
                .map(
                  (l) => `
                <div style="padding:8px 0;border-bottom:1px solid var(--gray-300);font-size:12.5px">
                  <strong>${esc(l.productTitle)}</strong> (${l.change > 0 ? `+${l.change}` : l.change}) → <span class="tabular">${l.newStock}</span>
                  <div class="muted">${esc(l.reason)} · ${esc(l.by)} · ${new Date(l.createdAt).toLocaleString()}</div>
                </div>`
                )
                .join('')}
            </div>
          </div>
        </div>
      `;
      root.querySelectorAll('.js-inv-f').forEach((b) => b.addEventListener('click', () => { filter = b.dataset.f; load(); }));
      root.querySelectorAll('.js-inv-save').forEach((b) =>
        b.addEventListener('click', async () => {
          const val = Number(root.querySelector(`.js-inv-val[data-id="${b.dataset.id}"]`)?.value || 0);
          await window.AdminApi.put(`/api/admin/inventory/${b.dataset.id}/stock`, { stock: val });
          window.AdminApp.toast('Stock updated');
          load();
        })
      );
    };
    await load();
  }

  // 7. COUPONS & DEAL
  async function renderCouponsAndDeal(root) {
    const load = async () => {
      const [couponsRes, dealRes, prodRes] = await Promise.all([
        window.AdminApi.get('/api/admin/coupons'),
        window.AdminApi.get('/api/admin/deal'),
        window.AdminApi.get('/api/admin/products?limit=50'),
      ]);
      const deal = dealRes.dealOfTheDay || {};

      root.innerHTML = `
        <div class="charts-grid" style="grid-template-columns:1.3fr 1fr">
          <div class="card">
            <div class="card-head"><h3>Promo Coupons</h3></div>
            <form id="cp-add-form" class="form-grid" style="margin-bottom:16px">
              <input class="input" id="cp-code" placeholder="Code (e.g. EID10)" required />
              <select class="input" id="cp-type"><option value="percentage">Percentage (%)</option><option value="fixed">Fixed (PKR)</option></select>
              <input type="number" class="input" id="cp-val" placeholder="Value" required />
              <input type="number" class="input" id="cp-min" placeholder="Min order (PKR)" value="0" />
              <input type="number" class="input" id="cp-lim" placeholder="Usage limit (0 = unlimited)" value="100" />
              <input type="date" class="input" id="cp-exp" />
              <button type="submit" class="btn btn-primary btn-sm full">Create Coupon</button>
            </form>
            <table class="data-table">
              <thead><tr><th>Code</th><th>Discount</th><th>Used</th><th>Active</th><th>Delete</th></tr></thead>
              <tbody>
                ${couponsRes.items
                  .map(
                    (c) => `
                  <tr>
                    <td><strong class="tabular">${esc(c.code)}</strong></td>
                    <td class="tabular">${c.type === 'percentage' ? `${c.value}%` : fmt(c.value)}</td>
                    <td class="tabular">${c.usedCount || 0} / ${c.usageLimit || '∞'}</td>
                    <td><button type="button" class="btn btn-outline btn-sm js-cp-tog" data-id="${esc(c._id)}" data-act="${c.active}">${c.active ? 'Active' : 'Off'}</button></td>
                    <td><button type="button" class="btn btn-danger btn-sm js-cp-del" data-id="${esc(c._id)}">Delete</button></td>
                  </tr>`
                  )
                  .join('')}
              </tbody>
            </table>
          </div>

          <form class="card" id="deal-form">
            <div class="card-head"><h3>Deal of the Day</h3></div>
            <div class="form-grid" style="grid-template-columns:1fr">
              <div class="form-field">
                <label>Featured Phone</label>
                <select class="input" id="dl-prod">
                  ${prodRes.items.map((p) => `<option value="${esc(p._id)}" ${String(deal.productId) === String(p._id) ? 'selected' : ''}>${esc(p.title)} (${fmt(p.price)})</option>`).join('')}
                </select>
              </div>
              <div class="form-field"><label>Deal Price (PKR)</label><input type="number" class="input" id="dl-price" value="${deal.dealPrice || 0}" required /></div>
              <div class="form-field"><label>Ends At</label><input type="datetime-local" class="input" id="dl-ends" value="${deal.endsAt ? new Date(deal.endsAt).toISOString().slice(0, 16) : ''}" required /></div>
              <label style="display:flex;align-items:center;gap:8px;font-weight:700"><input type="checkbox" id="dl-active" ${deal.active ? 'checked' : ''} /> Active on Storefront</label>
              <button type="submit" class="btn btn-primary">Save Deal of the Day</button>
            </div>
          </form>
        </div>
      `;

      document.getElementById('cp-add-form')?.addEventListener('submit', async (e) => {
        e.preventDefault();
        await window.AdminApi.post('/api/admin/coupons', {
          code: document.getElementById('cp-code').value,
          type: document.getElementById('cp-type').value,
          value: Number(document.getElementById('cp-val').value),
          minOrder: Number(document.getElementById('cp-min').value || 0),
          usageLimit: Number(document.getElementById('cp-lim').value || 0),
          expiresAt: document.getElementById('cp-exp').value || null,
        });
        window.AdminApp.toast('Coupon created');
        load();
      });

      root.querySelectorAll('.js-cp-tog').forEach((b) =>
        b.addEventListener('click', async () => {
          await window.AdminApi.put(`/api/admin/coupons/${b.dataset.id}`, { active: b.dataset.act !== 'true' });
          load();
        })
      );
      root.querySelectorAll('.js-cp-del').forEach((b) =>
        b.addEventListener('click', async () => {
          await window.AdminApi.del(`/api/admin/coupons/${b.dataset.id}`);
          load();
        })
      );

      document.getElementById('deal-form')?.addEventListener('submit', async (e) => {
        e.preventDefault();
        await window.AdminApi.put('/api/admin/deal', {
          productId: document.getElementById('dl-prod').value,
          dealPrice: Number(document.getElementById('dl-price').value),
          endsAt: new Date(document.getElementById('dl-ends').value).toISOString(),
          active: document.getElementById('dl-active').checked,
        });
        window.AdminApp.toast('Deal of the Day updated');
      });
    };
    await load();
  }

  // 8. REVIEWS
  async function renderReviews(root) {
    const load = async () => {
      const res = await window.AdminApi.get('/api/admin/reviews');
      root.innerHTML = `
        <div class="card">
          <div class="card-head"><h3>Customer Reviews (${res.items.length})</h3></div>
          <table class="data-table">
            <thead><tr><th>Phone</th><th>Customer</th><th>Rating</th><th>Comment</th><th>Status</th><th>Actions</th></tr></thead>
            <tbody>
              ${res.items
                .map(
                  (r) => `
                <tr>
                  <td><strong>${esc(r.productTitle)}</strong></td>
                  <td>${esc(r.customerName)}</td>
                  <td class="tabular">${r.rating} ★</td>
                  <td>${esc(r.comment)}</td>
                  <td><span class="status-pill status-${esc(r.status)}">${esc(r.status)}</span></td>
                  <td>
                    <button type="button" class="btn btn-outline btn-sm js-rv-st" data-id="${esc(r._id)}" data-st="approved">Approve</button>
                    <button type="button" class="btn btn-outline btn-sm js-rv-st" data-id="${esc(r._id)}" data-st="hidden">Hide</button>
                    <button type="button" class="btn btn-danger btn-sm js-rv-del" data-id="${esc(r._id)}">Delete</button>
                  </td>
                </tr>`
                )
                .join('')}
            </tbody>
          </table>
        </div>
      `;
      root.querySelectorAll('.js-rv-st').forEach((b) =>
        b.addEventListener('click', async () => {
          await window.AdminApi.put(`/api/admin/reviews/${b.dataset.id}/status`, { status: b.dataset.st });
          load();
        })
      );
      root.querySelectorAll('.js-rv-del').forEach((b) =>
        b.addEventListener('click', async () => {
          await window.AdminApi.del(`/api/admin/reviews/${b.dataset.id}`);
          load();
        })
      );
    };
    await load();
  }

  // 9. CONTENT & BANNERS
  async function renderContent(root) {
    const load = async () => {
      const data = await window.AdminApi.get('/api/admin/content');
      root.innerHTML = `
        <div class="charts-grid" style="grid-template-columns:1fr 1fr;margin-bottom:20px">
          <form class="card" id="ann-form">
            <div class="card-head"><h3>Announcement Messages</h3></div>
            <p class="muted" style="font-size:12.5px">One message per line.</p>
            <textarea class="input" id="ann-lines" rows="4">${esc((data.announcementMessages || []).join('\n'))}</textarea>
            <button type="submit" class="btn btn-primary btn-sm" style="margin-top:10px">Save Announcements</button>
          </form>

          <form class="card" id="mq-form">
            <div class="card-head"><h3>Marquee Strips</h3></div>
            <label style="font-size:12px;font-weight:700">Primary Green Strip (comma separated)</label>
            <input class="input" id="mq-1" value="${esc((data.marqueePrimary || []).join(', '))}" style="margin-bottom:10px" />
            <label style="font-size:12px;font-weight:700">Secondary Dark Strip (comma separated)</label>
            <input class="input" id="mq-2" value="${esc((data.marqueeSecondary || []).join(', '))}" />
            <button type="submit" class="btn btn-primary btn-sm" style="margin-top:10px">Save Marquees</button>
          </form>
        </div>

        <div class="card">
          <div class="card-head">
            <h3>Hero Slides, Collections, Testimonials &amp; Gallery</h3>
          </div>
          <form id="ban-add-form" class="form-grid" style="margin-bottom:18px">
            <select class="input" id="bn-type">
              <option value="hero">Hero Slide</option>
              <option value="collection">Featured Collection</option>
              <option value="testimonial">Testimonial</option>
              <option value="gallery">Gallery Tile</option>
            </select>
            <input class="input" id="bn-title" placeholder="Title / Author" required />
            <input class="input" id="bn-sub" placeholder="Subtitle / Quote" />
            <input class="input" id="bn-img" placeholder="Image URL (e.g. /src/assets/images/...)" />
            <input class="input" id="bn-link" placeholder="Button link (/shop)" value="/shop" />
            <button type="submit" class="btn btn-primary btn-sm">Add Content Block</button>
          </form>
          <table class="data-table">
            <thead><tr><th>Type</th><th>Title</th><th>Subtitle</th><th>Action</th></tr></thead>
            <tbody>
              ${data.banners
                .map(
                  (b) => `
                <tr>
                  <td><strong>${esc(b.type)}</strong></td>
                  <td>${esc(b.title)}</td>
                  <td>${esc(b.subtitle)}</td>
                  <td><button type="button" class="btn btn-danger btn-sm js-bn-del" data-id="${esc(b._id)}">Delete</button></td>
                </tr>`
                )
                .join('')}
            </tbody>
          </table>
        </div>
      `;

      document.getElementById('ann-form')?.addEventListener('submit', async (e) => {
        e.preventDefault();
        const messages = document.getElementById('ann-lines').value.split('\n').map((s) => s.trim()).filter(Boolean);
        await window.AdminApi.put('/api/admin/content/announcements', { messages });
        window.AdminApp.toast('Announcements saved');
      });

      document.getElementById('mq-form')?.addEventListener('submit', async (e) => {
        e.preventDefault();
        await window.AdminApi.put('/api/admin/content/marquees', {
          marqueePrimary: document.getElementById('mq-1').value.split(',').map((s) => s.trim()).filter(Boolean),
          marqueeSecondary: document.getElementById('mq-2').value.split(',').map((s) => s.trim()).filter(Boolean),
        });
        window.AdminApp.toast('Marquees updated');
      });

      document.getElementById('ban-add-form')?.addEventListener('submit', async (e) => {
        e.preventDefault();
        const type = document.getElementById('bn-type').value;
        const sub = document.getElementById('bn-sub').value;
        await window.AdminApi.post('/api/admin/content/banners', {
          type,
          title: document.getElementById('bn-title').value,
          subtitle: sub,
          image: document.getElementById('bn-img').value,
          buttonLink: document.getElementById('bn-link').value,
          meta: type === 'testimonial' ? { quote: sub } : {},
        });
        load();
      });

      root.querySelectorAll('.js-bn-del').forEach((b) =>
        b.addEventListener('click', async () => {
          await window.AdminApi.del(`/api/admin/content/banners/${b.dataset.id}`);
          load();
        })
      );
    };
    await load();
  }

  // 10. NEWSLETTER & MESSAGES
  async function renderMessages(root) {
    const load = async () => {
      const [subs, msgs] = await Promise.all([
        window.AdminApi.get('/api/admin/subscribers'),
        window.AdminApi.get('/api/admin/messages'),
      ]);
      root.innerHTML = `
        <div class="charts-grid" style="grid-template-columns:1.35fr 1fr">
          <div class="card">
            <div class="card-head"><h3>Contact Inbox (${msgs.items.length})</h3></div>
            <table class="data-table">
              <thead><tr><th>From</th><th>Message</th><th>Status</th><th>Action</th></tr></thead>
              <tbody>
                ${msgs.items
                  .map(
                    (m) => `
                  <tr>
                    <td><strong>${esc(m.name)}</strong><div class="muted" style="font-size:12px">${esc(m.email)} · ${esc(m.phone)}</div></td>
                    <td><strong>${esc(m.subject)}</strong><div>${esc(m.message)}</div></td>
                    <td><span class="status-pill ${m.read ? 'status-draft' : 'status-active'}">${m.read ? 'Read' : 'Unread'}</span></td>
                    <td>
                      <button type="button" class="btn btn-outline btn-sm js-msg-read" data-id="${esc(m._id)}">${m.read ? 'Unread' : 'Mark Read'}</button>
                      <button type="button" class="btn btn-danger btn-sm js-msg-del" data-id="${esc(m._id)}">Delete</button>
                    </td>
                  </tr>`
                  )
                  .join('')}
              </tbody>
            </table>
          </div>
          <div class="card">
            <div class="card-head">
              <h3>Subscribers (${subs.items.length})</h3>
              <button type="button" class="btn btn-outline btn-sm" id="sub-export">Export CSV</button>
            </div>
            <table class="data-table">
              <thead><tr><th>Email</th><th>Action</th></tr></thead>
              <tbody>
                ${subs.items
                  .map((s) => `<tr><td>${esc(s.email)}</td><td><button type="button" class="btn btn-danger btn-sm js-sub-del" data-id="${esc(s._id)}">Remove</button></td></tr>`)
                  .join('')}
              </tbody>
            </table>
          </div>
        </div>
      `;
      document.getElementById('sub-export')?.addEventListener('click', async () => {
        const csv = await window.AdminApi.get('/api/admin/subscribers/export');
        downloadFile(csv, 'memon-subscribers.csv', 'text/csv');
      });
      root.querySelectorAll('.js-msg-read').forEach((b) =>
        b.addEventListener('click', async () => {
          await window.AdminApi.put(`/api/admin/messages/${b.dataset.id}/read`, {});
          load();
        })
      );
      root.querySelectorAll('.js-msg-del').forEach((b) =>
        b.addEventListener('click', async () => {
          await window.AdminApi.del(`/api/admin/messages/${b.dataset.id}`);
          load();
        })
      );
      root.querySelectorAll('.js-sub-del').forEach((b) =>
        b.addEventListener('click', async () => {
          await window.AdminApi.del(`/api/admin/subscribers/${b.dataset.id}`);
          load();
        })
      );
    };
    await load();
  }

  // 11. REPORTS & PROFIT (OWNER)
  async function renderReports(root) {
    let dateFrom = '';
    let dateTo = '';
    const load = async () => {
      const qs = new URLSearchParams();
      if (dateFrom) qs.set('dateFrom', dateFrom);
      if (dateTo) qs.set('dateTo', dateTo);
      const r = await window.AdminApi.get(`/api/admin/reports?${qs.toString()}`);

      root.innerHTML = `
        <div class="card" style="margin-bottom:18px">
          <div class="card-head">
            <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">
              <input type="date" class="input" id="rep-from" value="${esc(dateFrom)}" style="width:160px" />
              <input type="date" class="input" id="rep-to" value="${esc(dateTo)}" style="width:160px" />
              <button type="button" class="btn btn-primary btn-sm" id="rep-apply">Filter</button>
            </div>
            <div style="display:flex;gap:8px">
              <button type="button" class="btn btn-outline btn-sm" id="rep-export">Export CSV</button>
              <button type="button" class="btn btn-outline btn-sm" id="rep-print">Print</button>
            </div>
          </div>
          <div class="kpi-grid" style="grid-template-columns:repeat(4,1fr);margin-bottom:0">
            <div class="kpi-card"><span class="kpi-label">Orders</span><span class="kpi-val tabular">${r.summary.orderCount}</span></div>
            <div class="kpi-card"><span class="kpi-label">Gross Revenue</span><span class="kpi-val tabular">${fmt(r.summary.revenue)}</span></div>
            <div class="kpi-card"><span class="kpi-label">Est. Cost</span><span class="kpi-val tabular">${fmt(r.summary.cost)}</span></div>
            <div class="kpi-card"><span class="kpi-label">Net Profit (${r.summary.marginPercent}%)</span><span class="kpi-val tabular" style="color:var(--green)">${fmt(r.summary.profit)}</span></div>
          </div>
        </div>

        <div class="charts-grid" style="grid-template-columns:1fr 1fr">
          <div class="card">
            <h3 style="margin-bottom:12px">Sales &amp; Profit by Brand</h3>
            <table class="data-table">
              <thead><tr><th>Brand</th><th>Units</th><th>Revenue</th><th>Profit</th></tr></thead>
              <tbody>${r.byBrand.map((b) => `<tr><td><strong>${esc(b.brand)}</strong></td><td class="tabular">${b.qty}</td><td class="tabular">${fmt(b.revenue)}</td><td class="tabular">${fmt(b.profit)}</td></tr>`).join('')}</tbody>
            </table>
          </div>
          <div class="card">
            <h3 style="margin-bottom:12px">By Payment Method</h3>
            <table class="data-table">
              <thead><tr><th>Method</th><th>Orders</th><th>Total</th></tr></thead>
              <tbody>${r.byPayment.map((p) => `<tr><td><strong>${esc(p.method)}</strong></td><td class="tabular">${p.count}</td><td class="tabular">${fmt(p.total)}</td></tr>`).join('')}</tbody>
            </table>
          </div>
        </div>
      `;

      document.getElementById('rep-apply')?.addEventListener('click', () => {
        dateFrom = document.getElementById('rep-from').value;
        dateTo = document.getElementById('rep-to').value;
        load();
      });
      document.getElementById('rep-export')?.addEventListener('click', async () => {
        const csv = await window.AdminApi.get('/api/admin/reports/export');
        downloadFile(csv, 'memon-sales-profit-report.csv', 'text/csv');
      });
      document.getElementById('rep-print')?.addEventListener('click', () => window.print());
    };
    await load();
  }

  // 12. SETTINGS & STAFF (OWNER)
  async function renderSettings(root) {
    const load = async () => {
      const [data, me] = await Promise.all([
        window.AdminApi.get('/api/admin/settings'),
        window.AdminApi.get('/api/admin/auth/me'),
      ]);
      const s = data.settings || {};
      const pm = s.paymentMethods || {};

      root.innerHTML = `
        <div class="charts-grid" style="grid-template-columns:1.2fr 1fr">
          <form class="card" id="set-form">
            <div class="card-head"><h3>Store Configuration</h3></div>
            <div class="form-grid">
              <div class="form-field"><label>Store Name</label><input class="input" id="st-name" value="${esc(s.storeName || '')}" /></div>
              <div class="form-field"><label>WhatsApp (no +)</label><input class="input" id="st-wa" value="${esc(s.whatsapp || '')}" /></div>
              <div class="form-field"><label>Phone</label><input class="input" id="st-phone" value="${esc(s.phone || '')}" /></div>
              <div class="form-field"><label>Email</label><input class="input" id="st-email" value="${esc(s.email || '')}" /></div>
              <div class="form-field full"><label>Showroom Address</label><input class="input" id="st-addr" value="${esc(s.address || '')}" /></div>
              <div class="form-field"><label>Flat Shipping (PKR)</label><input type="number" class="input" id="st-ship" value="${s.shippingFlat ?? 350}" /></div>
              <div class="form-field"><label>Free Shipping Over (PKR)</label><input type="number" class="input" id="st-free" value="${s.freeShippingThreshold ?? 50000}" /></div>
              <div class="form-field"><label>Tax Rate (%)</label><input type="number" class="input" id="st-tax" value="${s.taxRate ?? 0}" /></div>
              <div class="form-field"><label>Accent Color</label><input type="color" class="input" id="st-accent" value="${esc(s.accentColor || '#16A34A')}" style="height:40px" /></div>
              <div class="form-field full"><label>Bank Transfer Details</label><input class="input" id="st-bank" value="${esc(s.bankDetails || '')}" /></div>
              <div class="form-field full"><label>Easypaisa / JazzCash Details</label><input class="input" id="st-wallet" value="${esc(s.mobileWalletDetails || '')}" /></div>
              <div class="form-field full" style="flex-direction:row;gap:14px;flex-wrap:wrap">
                <label><input type="checkbox" id="pm-cod" ${pm.cod ? 'checked' : ''} /> COD</label>
                <label><input type="checkbox" id="pm-bank" ${pm.bankTransfer ? 'checked' : ''} /> Bank Transfer</label>
                <label><input type="checkbox" id="pm-ew" ${pm.easypaisaJazzcash ? 'checked' : ''} /> Easypaisa/JazzCash</label>
                <label><input type="checkbox" id="pm-wa" ${pm.whatsapp ? 'checked' : ''} /> WhatsApp Pay</label>
              </div>
            </div>
            <button type="submit" class="btn btn-primary" style="margin-top:16px">Save Store Settings</button>
          </form>

          <div style="display:flex;flex-direction:column;gap:18px">
            <div class="card">
              <div class="card-head"><h3>Security &amp; Sessions</h3></div>
              <form id="pw-change-form" style="display:grid;gap:8px;margin-bottom:14px">
                <input type="password" class="input" id="pw-cur" placeholder="Current password" required />
                <input type="password" class="input" id="pw-new" placeholder="New password (8+ chars)" minlength="8" required />
                <button type="submit" class="btn btn-dark btn-sm">Change Password</button>
              </form>
              <div style="display:flex;gap:8px;flex-wrap:wrap">
                <button type="button" class="btn btn-outline btn-sm" id="tog-2fa-btn">2FA: ${me.user.twoFactorEnabled ? 'ON' : 'OFF'}</button>
                <button type="button" class="btn btn-danger btn-sm" id="logout-all-btn">Log Out Everywhere (${me.user.sessions?.length || 1})</button>
              </div>
            </div>

            <div class="card">
              <div class="card-head"><h3>Staff Accounts</h3></div>
              <form id="staff-add-form" style="display:grid;gap:8px;margin-bottom:12px">
                <input class="input" id="sf-name" placeholder="Staff name" required />
                <input type="email" class="input" id="sf-email" placeholder="Staff email" required />
                <input type="password" class="input" id="sf-pass" placeholder="Temporary password" minlength="8" required />
                <button type="submit" class="btn btn-primary btn-sm">Add Staff Member</button>
              </form>
              ${data.staff
                .map(
                  (u) => `
                <div style="display:flex;justify-content:space-between;align-items:center;padding:6px 0;border-bottom:1px solid var(--gray-300)">
                  <div><strong>${esc(u.name)}</strong> (${esc(u.role)})<div class="muted" style="font-size:12px">${esc(u.email)}</div></div>
                  ${String(u._id) !== String(me.user._id) ? `<button type="button" class="btn btn-danger btn-sm js-sf-del" data-id="${esc(u._id)}">Remove</button>` : '<span class="muted">You</span>'}
                </div>`
                )
                .join('')}
            </div>

            <div class="card">
              <div class="card-head"><h3>Backup &amp; Demo Data</h3></div>
              <div style="display:flex;gap:8px;flex-wrap:wrap">
                <button type="button" class="btn btn-outline btn-sm" id="bk-export">Export JSON Backup</button>
                <label class="btn btn-outline btn-sm" style="cursor:pointer">Restore JSON <input type="file" id="bk-restore" accept=".json" class="hidden" /></label>
                <button type="button" class="btn btn-danger btn-sm" id="bk-reset">Reset to Demo Data</button>
              </div>
            </div>
          </div>
        </div>
      `;

      document.getElementById('set-form')?.addEventListener('submit', async (e) => {
        e.preventDefault();
        await window.AdminApi.put('/api/admin/settings', {
          storeName: document.getElementById('st-name').value,
          whatsapp: document.getElementById('st-wa').value,
          phone: document.getElementById('st-phone').value,
          email: document.getElementById('st-email').value,
          address: document.getElementById('st-addr').value,
          shippingFlat: Number(document.getElementById('st-ship').value),
          freeShippingThreshold: Number(document.getElementById('st-free').value),
          taxRate: Number(document.getElementById('st-tax').value),
          accentColor: document.getElementById('st-accent').value,
          bankDetails: document.getElementById('st-bank').value,
          mobileWalletDetails: document.getElementById('st-wallet').value,
          paymentMethods: {
            cod: document.getElementById('pm-cod').checked,
            bankTransfer: document.getElementById('pm-bank').checked,
            easypaisaJazzcash: document.getElementById('pm-ew').checked,
            whatsapp: document.getElementById('pm-wa').checked,
          },
        });
        window.AdminApp.toast('Settings saved');
      });

      document.getElementById('pw-change-form')?.addEventListener('submit', async (e) => {
        e.preventDefault();
        try {
          await window.AdminApi.post('/api/admin/auth/change-password', {
            currentPassword: document.getElementById('pw-cur').value,
            newPassword: document.getElementById('pw-new').value,
          });
          window.AdminApp.toast('Password changed');
          e.target.reset();
        } catch (err) {
          window.AdminApp.toast(err.message, 'error');
        }
      });

      document.getElementById('tog-2fa-btn')?.addEventListener('click', async () => {
        const res = await window.AdminApi.post('/api/admin/auth/toggle-2fa', {});
        window.AdminApp.toast(`2FA ${res.twoFactorEnabled ? 'enabled' : 'disabled'}`);
        load();
      });

      document.getElementById('logout-all-btn')?.addEventListener('click', async () => {
        await window.AdminApi.post('/api/admin/auth/logout-all', {});
        window.location.reload();
      });

      document.getElementById('staff-add-form')?.addEventListener('submit', async (e) => {
        e.preventDefault();
        try {
          await window.AdminApi.post('/api/admin/staff', {
            name: document.getElementById('sf-name').value,
            email: document.getElementById('sf-email').value,
            password: document.getElementById('sf-pass').value,
            role: 'staff',
          });
          window.AdminApp.toast('Staff account added');
          load();
        } catch (err) {
          window.AdminApp.toast(err.message, 'error');
        }
      });

      root.querySelectorAll('.js-sf-del').forEach((b) =>
        b.addEventListener('click', async () => {
          await window.AdminApi.del(`/api/admin/staff/${b.dataset.id}`);
          load();
        })
      );

      document.getElementById('bk-export')?.addEventListener('click', async () => {
        const raw = await window.AdminApi.get('/api/admin/backup');
        downloadFile(raw, 'memon-phones-backup.json', 'application/json');
      });

      document.getElementById('bk-restore')?.addEventListener('change', async (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        const text = await file.text();
        await window.AdminApi.post('/api/admin/restore', JSON.parse(text));
        window.AdminApp.toast('Backup restored');
      });

      document.getElementById('bk-reset')?.addEventListener('click', () => {
        window.AdminApp.confirmAction('Reset catalog and orders back to demo data?', async () => {
          await window.AdminApi.post('/api/admin/reset-demo', {});
          window.AdminApp.toast('Demo data restored');
        });
      });
    };
    await load();
  }

  // 13. ACTIVITY LOG
  async function renderActivity(root) {
    const res = await window.AdminApi.get('/api/admin/activity-logs');
    root.innerHTML = `
      <div class="card">
        <div class="card-head"><h3>Admin Activity Log</h3></div>
        <div class="table-wrap">
          <table class="data-table">
            <thead><tr><th>When</th><th>User</th><th>Action</th><th>Entity</th><th>Details</th><th>IP</th></tr></thead>
            <tbody>
              ${res.items
                .map(
                  (a) => `
                <tr>
                  <td class="tabular">${new Date(a.createdAt).toLocaleString()}</td>
                  <td><strong>${esc(a.userName)}</strong> (${esc(a.userRole)})</td>
                  <td><code>${esc(a.action)}</code></td>
                  <td>${esc(a.entity)}</td>
                  <td>${esc(a.details)}</td>
                  <td class="tabular">${esc(a.ip)}</td>
                </tr>`
                )
                .join('')}
            </tbody>
          </table>
        </div>
      </div>
    `;
  }

  return {
    renderDashboard,
    renderProducts,
    renderCategoriesAndBrands,
    renderOrders,
    renderCustomers,
    renderInventory,
    renderCouponsAndDeal,
    renderReviews,
    renderContent,
    renderMessages,
    renderReports,
    renderSettings,
    renderActivity,
    openOrderDrawer,
  };
})();
