window.AdminApi = (() => {
  let memoryToken = null;

  function getCookie(name) {
    const parts = document.cookie.split(';').map((c) => c.trim());
    for (const p of parts) {
      if (p.startsWith(`${name}=`)) return decodeURIComponent(p.slice(name.length + 1));
    }
    return '';
  }

  async function request(url, options = {}) {
    const isForm = options.body instanceof FormData;
    const headers = {
      'X-Requested-With': 'XMLHttpRequest',
      ...(options.headers || {}),
    };
    if (!isForm) {
      headers['Content-Type'] = 'application/json';
    }
    const csrf = getCookie('memon_csrf_token');
    if (csrf) headers['X-CSRF-Token'] = csrf;
    if (memoryToken) headers['Authorization'] = `Bearer ${memoryToken}`;

    const res = await fetch(url, {
      ...options,
      headers,
      credentials: 'include',
    });

    if (res.status === 401 && !url.includes('/auth/')) {
      window.dispatchEvent(new CustomEvent('memon:admin-unauthorized'));
    }

    const contentType = res.headers.get('content-type') || '';
    if (contentType.includes('text/csv') || contentType.includes('application/json') && url.includes('/backup')) {
      if (!res.ok) throw new Error('Export failed');
      return res.text();
    }

    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || `Request failed (${res.status})`);
    }
    return data;
  }

  return {
    setToken: (t) => {
      memoryToken = t || null;
    },
    getToken: () => memoryToken,
    get: (url) => request(url),
    post: (url, body) => request(url, { method: 'POST', body: JSON.stringify(body || {}) }),
    put: (url, body) => request(url, { method: 'PUT', body: JSON.stringify(body || {}) }),
    del: (url) => request(url, { method: 'DELETE' }),
    upload: (files) => {
      const fd = new FormData();
      for (const f of files) fd.append('images', f);
      return request('/api/admin/uploads', { method: 'POST', body: fd });
    },
  };
})();
