(function () {
  // Never clutter embedded storefront preview iframes or printed receipts
  if (window.self !== window.top) return;

  const MAP = {
    kost: { id: 'prod-27', name: 'Ddev KostPro v1.0', idr: 'Rp 89.000', usd: '$15', gumroad: 'https://dekamayoo.gumroad.com/l/xnialb' },
    resto: { id: 'prod-28', name: 'Ddev RestoPOS v1.0', idr: 'Rp 99.000', usd: '$15', gumroad: 'https://dekamayoo.gumroad.com/l/rzdyr' },
    kasir: { id: 'prod-1', name: 'Kasir POS Excel', idr: 'Rp 69.000', usd: '$12', gumroad: 'https://dekamayoo.gumroad.com/l/tjhaab' },
    invoice: { id: 'prod-18', name: 'Invoice Pro PDF', idr: 'Rp 59.000', usd: '$9', gumroad: 'https://dekamayoo.gumroad.com/l/fitgrv' },
    laundry: { id: 'prod-20', name: 'Kasir Laundry POS', idr: 'Rp 85.000', usd: '$15', gumroad: 'https://dekamayoo.gumroad.com/l/saixeo' }
  };

  const m = window.location.pathname.match(/\/demo\/([^/]+)\//);
  const key = m ? m[1] : '';
  const item = MAP[key];
  if (!item) return;

  try {
    if (sessionStorage.getItem('ddev_demo_cta_closed_' + key) === '1') return;
  } catch (e) {}

  const isEn = new URLSearchParams(window.location.search).get('lang') === 'en' ||
    document.documentElement.lang === 'en';

  const style = document.createElement('style');
  style.textContent =
    '@media print{#ddev-demo-cta{display:none!important}}' +
    '#ddev-demo-cta{position:fixed;right:16px;bottom:16px;z-index:9990;display:flex;align-items:center;gap:10px;flex-wrap:wrap;max-width:calc(100vw - 32px);padding:10px 12px;border-radius:14px;background:#0b1020;color:#f8fafc;border:1px solid #334155;box-shadow:0 12px 30px rgba(2,6,23,.35);font-family:system-ui,-apple-system,sans-serif;font-size:13px}' +
    '#ddev-demo-cta .dc-meta{line-height:1.25}' +
    '#ddev-demo-cta .dc-title{font-weight:800;font-size:13px;color:#fff}' +
    '#ddev-demo-cta .dc-sub{font-size:11.5px;color:#cbd5e1}' +
    '#ddev-demo-cta a{display:inline-flex;align-items:center;min-height:36px;padding:0 12px;border-radius:9px;font-weight:700;font-size:12.5px;text-decoration:none;white-space:nowrap}' +
    '#ddev-demo-cta .dc-buy{background:#2563eb;color:#fff}' +
    '#ddev-demo-cta .dc-gum{background:#1e293b;color:#e2e8f0;border:1px solid #475569}' +
    '#ddev-demo-cta .dc-close{background:transparent;border:none;color:#94a3b8;cursor:pointer;min-width:30px;min-height:30px;font-size:16px;line-height:1;padding:0 4px}';
  document.head.appendChild(style);

  const bar = document.createElement('aside');
  bar.id = 'ddev-demo-cta';
  bar.setAttribute('aria-label', isEn ? 'Get Source Code' : 'Beli Source Code');

  const meta = document.createElement('div');
  meta.className = 'dc-meta';
  const title = document.createElement('div');
  title.className = 'dc-title';
  title.textContent = item.name + ' (' + (isEn ? item.usd : item.idr) + ')';
  const sub = document.createElement('div');
  sub.className = 'dc-sub';
  sub.textContent = isEn ? '100% Open Source • Pay once' : '100% Open Source • Bayar 1x';
  meta.appendChild(title);
  meta.appendChild(sub);

  const buy = document.createElement('a');
  buy.className = 'dc-buy';
  buy.href = 'https://asetkode-store.pages.dev/' + (isEn ? 'en/' : '') + '?product=' + item.id;
  buy.textContent = isEn ? 'Get .ZIP (Polar)' : 'Beli .ZIP (QRIS)';

  const gum = document.createElement('a');
  gum.className = 'dc-gum';
  gum.href = item.gumroad;
  gum.target = '_blank';
  gum.rel = 'noopener';
  gum.textContent = 'Gumroad';

  const close = document.createElement('button');
  close.type = 'button';
  close.className = 'dc-close';
  close.setAttribute('aria-label', isEn ? 'Dismiss' : 'Tutup');
  close.textContent = '×';
  close.addEventListener('click', function () {
    bar.remove();
    try { sessionStorage.setItem('ddev_demo_cta_closed_' + key, '1'); } catch (e) {}
  });

  bar.appendChild(meta);
  bar.appendChild(buy);
  bar.appendChild(gum);
  bar.appendChild(close);
  document.body.appendChild(bar);
})();
