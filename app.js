/**
 * Ddev Kit Headless Storefront — Pure Monochrome (Hitam Putih) Edition
 * - Auto-syncs products from https://asetkode.blogspot.com/ via JSONP (zero CORS issues)
 * - Built-in Interactive Live Demo Simulator (Desktop / Tablet / Mobile viewports)
 * - Multi-item Shopping Cart with transparent individual unit pricing
 * - Interactive ROI Calculator & Instant QRIS/VA Checkout Simulator
 */

// ================= 0. CENTRALIZED SITE & BRAND CONFIGURATION =================
// Ubah konfigurasi di bawah ini saat ganti nama brand, pasang domain baru, atau aktifkan payment gateway.
const SITE_CONFIG = {
  brandName: 'Ddev Kit',
  brandBadge: 'STORE',
  orderEmail: 'dekamayooo@gmail.com',
  paymentMode: 'mayar', // otomatis membuka link Mayar bila tersedia di data-payment-url, atau fallback email jika masih mailto:
  bloggerOrigin: 'https://asetkode.blogspot.com',
  onlyReadyProducts: true, // true = hanya tampilkan produk yang sudah punya paket .ZIP & demo siap kirim
  readyIds: [],
  enableBloggerSync: false,
  usdStoreUrl: 'https://polar.sh/ddev-studio',
  gasWebAppUrl: 'https://script.google.com/macros/s/AKfycbyOP0ljBzNyNmHFR9V3S7nwusTeIHFvpH2iQ0VfZMT8yauk2wJ_vJY5ApIGYwF5Dp_5/exec'
};

const STORAGE_LOCALE_KEY = 'ddev_locale_v1';
const IS_EN_SUBPATH = /^\/en(\/|$)/i.test((typeof window !== 'undefined' && window.location && window.location.pathname) || '');
function normalizeLocalDemoUrl(url) {
  const raw = String(url || '').trim();
  const m = raw.match(/^https?:\/\/(?:[a-z0-9-]+\.)?asetkode-store\.pages\.dev\/(demo\/.*)$/i);
  return m ? m[1] : raw;
}
function resolveSmallThumbUrl(url) {
  return resolveStoreAssetUrl(String(url || '').replace(/screenshot\.webp$/i, 'thumb-480.webp'));
}
function resolveStoreAssetUrl(url) {
  const raw = normalizeLocalDemoUrl(url);
  if (!raw || raw.startsWith('#') || raw.startsWith('/') || /^(https?:|data:|mailto:)/i.test(raw)) return raw;
  return (IS_EN_SUBPATH ? '../' : '') + raw;
}
function detectInitialLocale() {
  try {
    const qp = new URLSearchParams(window.location.search).get('lang');
    if (qp === 'en' || qp === 'id') {
      localStorage.setItem(STORAGE_LOCALE_KEY, qp);
      return qp;
    }
    if (IS_EN_SUBPATH) return 'en';
    const saved = localStorage.getItem(STORAGE_LOCALE_KEY);
    if (saved === 'en' || saved === 'id') return saved;
    const tz = (Intl.DateTimeFormat().resolvedOptions().timeZone || '');
    const isIndoTz = /^(Asia\/(Jakarta|Pontianak|Makassar|Ujung_Pandang|Jayapura|Bali))$/i.test(tz);
    const navLang = (navigator.language || 'id').toLowerCase();
    if (!isIndoTz && !navLang.startsWith('id') && !navLang.startsWith('ms')) return 'en';
  } catch (e) {}
  return 'id';
}
let currentLocale = detectInitialLocale();

function parseUsdPriceNum(str) {
  const m = String(str || '').replace(/,/g, '').match(/(\d+(?:\.\d+)?)/);
  return m ? parseFloat(m[1]) : 0;
}

function formatUsd(num) {
  const v = Number(num) || 0;
  return Math.abs(v - Math.round(v)) < 0.005 ? ('$' + Math.round(v)) : ('$' + v.toFixed(2));
}

function idrToCleanUsdNum(idrNum) {
  const n = Number(idrNum) || 0;
  if (!n) return 0;
  if (n <= 45000) return 7;
  if (n <= 60000) return 9;
  if (n <= 80000) return 12;
  if (n <= 92000) return 14;
  if (n <= 105000) return 15;
  if (n <= 130000) return 19;
  if (n <= 180000) return 25;
  if (n <= 260000) return 49;
  return Math.max(5, Math.round(n / 16000));
}

const CATEGORY_EN_MAP = {
  'Aplikasi': 'Web App',
  'Aplikasi Web': 'Web App',
  'Source Code': 'Source Code',
  'Web App': 'Web App',
  'JavaScript': 'JavaScript',
  'Template': 'Template',
  'Python': 'Python',
  'PHP': 'PHP',
  'Desain Web': 'UI Design',
  'Program': 'Software',
  'Blogger': 'Blogger XML'
};

function localizeCategoryTag(cat, isEn) {
  if (!isEn) return cat;
  return CATEGORY_EN_MAP[cat] || cat;
}

function getProdDisplay(p) {
  const isEn = currentLocale === 'en';
  const idrNum = parsePriceNum(p.price);
  const usdNum = parseUsdPriceNum(p.priceUsd) || idrToCleanUsdNum(idrNum);
  const oldUsdNum = parseUsdPriceNum(p.oldPriceUsd) || (usdNum ? Math.round(usdNum * 2) + 1 : 0);
  return {
    isEn,
    title: (isEn && p.titleEn) ? p.titleEn : p.title,
    summary: (isEn && p.summaryEn) ? p.summaryEn : p.summary,
    features: (isEn && Array.isArray(p.featuresEn) && p.featuresEn.length) ? p.featuresEn : (p.features || []),
    deliverables: (isEn && Array.isArray(p.deliverablesEn) && p.deliverablesEn.length) ? p.deliverablesEn : [],
    price: isEn ? formatUsd(usdNum) : p.price,
    oldPrice: isEn ? (oldUsdNum > usdNum ? formatUsd(oldUsdNum) : '') : (p.oldPrice || ''),
    priceNum: isEn ? usdNum : idrNum,
    usdNum
  };
}

function localizeDemoUrl(url) {
  const raw = resolveStoreAssetUrl(url);
  if (!raw || raw.startsWith('#') || currentLocale !== 'en') return raw;
  if (raw.includes('demo/')) {
    return raw + (raw.includes('?') ? '&' : '?') + 'lang=en';
  }
  return raw;
}

const BLOGGER_ORIGIN = SITE_CONFIG.bloggerOrigin;
const STORAGE_CART_KEY = 'asetkode_pro_cart_v1';
const STORAGE_WISHLIST_KEY = 'asetkode_wishlist_v1';
const STORAGE_THEME_KEY = 'asetkode_bw_theme_v2';

// Built-in fallback catalog (synced with asetkode.blogspot.com)
const FALLBACK_PRODUCTS = [];

const CATALOG_PAGE_SIZE = 20;
let productsState = [...FALLBACK_PRODUCTS];
let activeCategory = 'all';
let searchQuery = '';
let sortMode = 'newest';
let currentCatalogPage = 1;
let cartState = [];
let currentDemoProduct = null;

function parsePriceNum(str) {
  if (!str) return 0;
  const digits = String(str).replace(/[^0-9]/g, '');
  return digits ? parseInt(digits, 10) : 0;
}

function formatRupiah(num) {
  return 'Rp ' + Number(num || 0).toLocaleString('id-ID');
}

function getDiscountPercent(priceStr, oldPriceStr) {
  const p = parsePriceNum(priceStr);
  const old = parsePriceNum(oldPriceStr);
  if (p > 0 && old > p) {
    return Math.round(((old - p) / old) * 100);
  }
  return 0;
}

function inferDemoType(title, categories) {
  const t = (title || '').toLowerCase();
  const c = (categories || []).join(' ').toLowerCase();
  if (t.includes('kasir') || t.includes('pos') || t.includes('inventori')) return 'pos';
  if (t.includes('e-commerce') || t.includes('toko online') || t.includes('katalog')) return 'ecom';
  if (t.includes('dashboard') || t.includes('analytics') || t.includes('admin')) return 'dashboard';
  if (t.includes('landing') || t.includes('saas') || t.includes('agency')) return 'saas';
  if (c.includes('python') || t.includes('bot') || t.includes('scraper')) return 'bot';
  return 'saas';
}

// ================= 1. BLOGGER CLOUD JSONP SYNC =================
window.__asetkodeBloggerCallback = function (data) {
  try {
    const entries = (data && data.feed && data.feed.entry) || [];
    if (!entries.length) return;

    const syncedProducts = entries.map((entry, idx) => {
      const title = entry.title && entry.title.$t ? entry.title.$t : 'Produk Digital #' + (idx + 1);
      const rawHtml = (entry.content && entry.content.$t) || (entry.summary && entry.summary.$t) || '';
      const categories = (entry.category || []).map((c) => c.term).filter(Boolean);
      const altLink = (entry.link || []).find((l) => l.rel === 'alternate');
      const postUrl = altLink ? altLink.href : BLOGGER_ORIGIN;

      const parser = new DOMParser();
      const doc = parser.parseFromString(rawHtml, 'text/html');
      const metaEl = doc.querySelector('.product-meta-data');
      const firstImg = doc.querySelector('img');
      const descEl = doc.querySelector('.product-description p') || doc.querySelector('p');
      const featEls = doc.querySelectorAll('.product-features li');

      const rawDemoAttr = (metaEl && metaEl.getAttribute('data-demo-url')) || postUrl;
      const fbMatch = FALLBACK_PRODUCTS.find((f) => f.title.toLowerCase() === title.toLowerCase() || (f.demoUrl && normalizeLocalDemoUrl(rawDemoAttr).includes(f.demoUrl)));
      const price = (fbMatch && fbMatch.price) || (metaEl && metaEl.getAttribute('data-price')) || 'Rp 99.000';
      const oldPrice = (fbMatch && fbMatch.oldPrice) || (metaEl && metaEl.getAttribute('data-old-price')) || '';
      const priceUsd = (fbMatch && fbMatch.priceUsd) || (metaEl && metaEl.getAttribute('data-price-usd')) || '';
      const oldPriceUsd = (fbMatch && fbMatch.oldPriceUsd) || (metaEl && metaEl.getAttribute('data-old-price-usd')) || '';
      const usdPaymentUrl = (fbMatch && fbMatch.usdPaymentUrl) || (metaEl && metaEl.getAttribute('data-usd-url')) || '#checkout-usd';
      const explicitTitleEn = (metaEl && metaEl.getAttribute('data-title-en')) || '';
      const paymentUrl = (fbMatch && fbMatch.paymentUrl) || (metaEl && metaEl.getAttribute('data-payment-url')) || postUrl;
      const demoUrl = normalizeLocalDemoUrl((fbMatch && fbMatch.demoUrl) || rawDemoAttr);
      const version = (fbMatch && fbMatch.version) || (metaEl && metaEl.getAttribute('data-version')) || 'v1.0';
      const stack = (fbMatch && fbMatch.stack) || (metaEl && metaEl.getAttribute('data-stack')) || (categories.join(' • ') || 'Full Source Code');
      const license = (fbMatch && fbMatch.license) || (metaEl && metaEl.getAttribute('data-license')) || 'Personal & Komersial';
      const openMode = (metaEl && metaEl.getAttribute('data-open-mode')) || 'modal';

      let features = Array.from(featEls).map((li) => li.textContent.trim()).filter(Boolean);
      if (!features.length) {
        features = (fbMatch && fbMatch.features) || [
          '100% Full Source Code Tanpa Enkripsi (Siap Kustomisasi)',
          'Database SQL Lengkap + Dokumentasi Panduan Instalasi',
          'Pengiriman Otomatis Detik Itu Juga via Email & Web',
          'Lisensi Penggunaan Personal & Proyek Komersial'
        ];
      }

      const summaryText = descEl
        ? descEl.textContent.trim().slice(0, 175)
        : 'Source code dan karya digital siap pakai lengkap dengan dokumentasi instalasi dan database.';

      const explicitDescEn = metaEl ? metaEl.getAttribute('data-desc-en') || '' : '';
      const featuresEn = Array.from(doc.querySelectorAll('.ddev-prose-en ul li')).map((li) => li.textContent.trim()).filter(Boolean);
      const deliverablesEn = Array.from(doc.querySelectorAll('.ddev-prose-en ol li')).map((li) => li.textContent.trim()).filter(Boolean);

      const mergedCats = Array.from(new Set([...(fbMatch && Array.isArray(fbMatch.categories) ? fbMatch.categories : []), ...categories]));
      return {
        id: (fbMatch && fbMatch.id) || ('blogger-prod-' + idx),
        title,
        titleEn: explicitTitleEn || (fbMatch && fbMatch.titleEn) || '',
        categories: mergedCats.length ? mergedCats : ['Source Code'],
        price,
        oldPrice,
        priceUsd: priceUsd || (fbMatch && fbMatch.priceUsd) || '',
        oldPriceUsd: oldPriceUsd || (fbMatch && fbMatch.oldPriceUsd) || '',
        usdPaymentUrl,
        paymentUrl,
        demoUrl,
        postUrl,
        version,
        stack,
        license,
        openMode,
        demoType: (fbMatch && fbMatch.demoType) || (demoUrl.includes('demo/') ? 'live_frame' : inferDemoType(title, categories)),
        thumbnailUrl: (fbMatch && fbMatch.thumbnailUrl) || (firstImg ? firstImg.src : 'https://images.unsplash.com/photo-1555066931-4365d14bab8c?auto=format&fit=crop&w=900&q=80'),
        summary: summaryText,
        summaryEn: explicitDescEn || (fbMatch && fbMatch.summaryEn) || '',
        features,
        featuresEn: featuresEn.length ? featuresEn : (fbMatch && fbMatch.featuresEn) || [],
        deliverablesEn: deliverablesEn.length ? deliverablesEn : (fbMatch && fbMatch.deliverablesEn) || []
      };
    });

    if (syncedProducts.length > 0) {
      const syncedIds = new Set(syncedProducts.map((p) => p.id));
      const missingFallbacks = FALLBACK_PRODUCTS.filter((fb) => !syncedIds.has(fb.id));
      productsState = [...missingFallbacks, ...syncedProducts];
      renderProductsGrid();
      const statusEl = document.getElementById('catalogStatusText');
      if (statusEl) {
        statusEl.textContent = currentLocale === 'en'
          ? `Live Synced (${productsState.length} active products)`
          : `Terhubung Live (${productsState.length} produk aktif)`;
      }
    }
  } catch (err) {
    console.warn('Blogger feed parse warning (using fallback catalog):', err);
  }
};

function syncFromBloggerCloud() {
  const readyCount = getReadyCatalogBase().length;
  const statusEl = document.getElementById('catalogStatusText');
  if (statusEl) {
    statusEl.textContent = readyCount === 0
      ? (currentLocale === 'en' ? 'Clean catalog — Product #1 launching soon' : 'Katalog bersih — Produk #1 segera dirilis')
      : (currentLocale === 'en'
        ? `Catalog Ready (${readyCount} curated apps ready to download)`
        : `Katalog Siap (${readyCount} produk unggulan siap diunduh)`);
  }
  if (!SITE_CONFIG.enableBloggerSync) return;

  const script = document.createElement('script');
  script.src = `${BLOGGER_ORIGIN}/feeds/posts/default?alt=json-in-script&max-results=50&callback=__asetkodeBloggerCallback`;
  script.async = true;
  script.onerror = () => {
    if (statusEl) {
      statusEl.textContent = currentLocale === 'en'
        ? `Catalog Ready (${productsState.length} curated apps ready to download)`
        : `Katalog Siap (${productsState.length} produk unggulan siap diunduh)`;
    }
  };
  document.body.appendChild(script);
}

function matchesProductCategory(item, cat) {
  if (!cat || cat === 'all') return true;
  if (cat === '__saved__') return wishlistState.includes(item.id);
  const cats = (item.categories || []).map((c) => String(c).toLowerCase());
  const stack = String(item.stack || '').toLowerCase();
  const key = String(cat).toLowerCase();
  if (cats.includes(key)) return true;
  if (key === 'web app') return cats.some((c) => c === 'aplikasi' || c === 'aplikasi web' || c === 'web app');
  if (key === 'php') return cats.some((c) => c.includes('php') || c.includes('laravel')) || stack.includes('php') || stack.includes('laravel');
  if (key === 'python') return stack.includes('python');
  if (key === 'javascript') return stack.includes('javascript') || stack.includes('vanilla js') || stack.includes('modular js');
  if (key === 'blogger') return stack.includes('blogger') || cats.some((c) => c.includes('blogger'));
  if (key === 'desain web') return cats.some((c) => c.includes('desain') || c.includes('ui'));
  return false;
}

function getReadyCatalogBase() {
  return productsState.filter((item) => {
    if (!SITE_CONFIG.onlyReadyProducts) return true;
    const isReadyId = Array.isArray(SITE_CONFIG.readyIds) && SITE_CONFIG.readyIds.includes(item.id);
    const hasLocalDemo = Boolean(item.demoUrl && item.demoUrl.includes('demo/'));
    return isReadyId || hasLocalDemo;
  });
}

function updateFilterChipCounts() {
  const ready = getReadyCatalogBase();
  const isEn = currentLocale === 'en';
  const labels = {
    all: isEn ? 'All Products' : 'Semua Karya',
    'Web App': 'Web App',
    'Source Code': 'Source Code',
    PHP: 'PHP & Laravel',
    Python: 'Python',
    JavaScript: 'JavaScript',
    'Desain Web': isEn ? 'Web Design' : 'Desain Web',
    Template: isEn ? 'Templates / UI' : 'Template / UI',
    Blogger: 'Blogger XML'
  };
  document.querySelectorAll('#filterBar .filter-chip').forEach((chip) => {
    const cat = chip.getAttribute('data-cat');
    if (!cat || cat === '__saved__') return;
    const cnt = cat === 'all' ? ready.length : ready.filter((item) => matchesProductCategory(item, cat)).length;
    const baseLbl = labels[cat] || cat;
    chip.textContent = `${baseLbl} (${cnt})`;
  });
}

// ================= 2. RENDER PRODUCT CATALOG GRID =================
function renderProductsGrid() {
  const grid = document.getElementById('productGrid');
  if (!grid) return;

  updateFilterChipCounts();

  let list = getReadyCatalogBase().filter((item) => {
    const matchesCat = matchesProductCategory(item, activeCategory);

    const q = searchQuery.trim().toLowerCase();
    const matchesSearch =
      !q ||
      item.title.toLowerCase().includes(q) ||
      (item.titleEn && item.titleEn.toLowerCase().includes(q)) ||
      item.summary.toLowerCase().includes(q) ||
      (item.summaryEn && item.summaryEn.toLowerCase().includes(q)) ||
      item.stack.toLowerCase().includes(q) ||
      item.categories.some((c) => c.toLowerCase().includes(q));

    return matchesCat && matchesSearch;
  });

  list = [...list].sort((a, b) => {
    if (sortMode === 'price-asc') return parsePriceNum(a.price) - parsePriceNum(b.price);
    if (sortMode === 'price-desc') return parsePriceNum(b.price) - parsePriceNum(a.price);
    if (sortMode === 'disc-desc') {
      return getDiscountPercent(b.price, b.oldPrice) - getDiscountPercent(a.price, a.oldPrice);
    }
    return 0;
  });

  if (list.length === 0) {
    const isEnEmpty = currentLocale === 'en';
    const isCatalogEmpty = getReadyCatalogBase().length === 0;
    if (isCatalogEmpty) {
      grid.innerHTML = `
        <div style="grid-column: 1 / -1; text-align:center; padding:64px 24px; background:var(--bg-surface); border:1px dashed var(--border-strong); border-radius:16px;">
          <span class="brand-badge" style="margin-bottom:12px; display:inline-block;">${isEnEmpty ? 'REBUILDING FROM #1' : 'REBUILD DARI #1'}</span>
          <h3 style="font-size:1.15rem; font-weight:800; margin-bottom:8px;">${isEnEmpty ? 'Product #1 Launching Soon' : 'Produk #1 Segera Dirilis'}</h3>
          <p style="font-size:0.88rem; color:var(--text-secondary); max-width:480px; margin:0 auto;">${isEnEmpty ? 'The catalog has been reset to rebuild every product from scratch with strict UI/UX craft and verified functionality.' : 'Katalog sedang disusun ulang dari awal untuk menghadirkan produk dengan standar UI/UX rapi dan fungsionalitas teruji.'}</p>
        </div>
      `;
    } else {
      grid.innerHTML = `
        <div style="grid-column: 1 / -1; text-align:center; padding:56px 20px; background:var(--bg-surface); border:1px dashed var(--border-strong); border-radius:16px;">
          <h3 style="font-size:1.1rem; font-weight:800; margin-bottom:6px;">${isEnEmpty ? 'No Products Found' : 'Produk Tidak Ditemukan'}</h3>
          <p style="font-size:0.86rem; color:var(--text-secondary); margin-bottom:16px;">${isEnEmpty ? 'Try another search keyword or show all categories.' : 'Coba gunakan kata kunci lain atau tampilkan semua kategori.'}</p>
          <button type="button" class="btn btn-primary" data-act="reset-filter">${isEnEmpty ? 'Show All Products' : 'Tampilkan Semua Karya'}</button>
        </div>
      `;
    }
    renderCatalogPagination(0, 1, 0, 0);
    return;
  }

  const totalItems = list.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / CATALOG_PAGE_SIZE));
  currentCatalogPage = Math.min(Math.max(1, currentCatalogPage), totalPages);
  const startIdx = (currentCatalogPage - 1) * CATALOG_PAGE_SIZE;
  const pagedList = list.slice(startIdx, startIdx + CATALOG_PAGE_SIZE);

  grid.innerHTML = pagedList
    .map((p, idx) => {
      const disp = getProdDisplay(p);
      const disc = getDiscountPercent(p.price, p.oldPrice);
      const inCart = cartState.some((c) => c.id === p.id);
      const isSaved = wishlistState.includes(p.id);
      const primaryCat = localizeCategoryTag((p.categories && p.categories[0]) || 'Web App', disp.isEn);
      const stackLine = p.stack
        .split('+')
        .map((s) => s.trim())
        .filter(Boolean)
        .slice(0, 2)
        .join(' · ');
      const shortVer = String(p.version || 'v1.0').split(' ')[0];
      const cartTitle = inCart ? (disp.isEn ? 'Remove from Cart' : 'Hapus dari Keranjang') : (disp.isEn ? 'Add to Cart' : 'Tambah ke Keranjang');

      const lgThumb = resolveStoreAssetUrl(p.thumbnailUrl);
      const smThumb = resolveSmallThumbUrl(p.thumbnailUrl);
      return `
        <article class="product-card" data-id="${p.id}">
          <div class="card-thumb">
            <img src="${smThumb}" srcset="${smThumb} 480w, ${lgThumb} 960w" sizes="(max-width: 640px) 46vw, 320px" alt="${disp.title}" width="480" height="300" loading="${idx < 2 ? 'eager' : 'lazy'}" decoding="async" />
            <div class="card-hover-overlay">
              <button type="button" class="overlay-btn primary" data-act="open-demo" data-id="${p.id}">
                Live Demo
              </button>
              <button type="button" class="overlay-btn" data-act="open-detail" data-id="${p.id}">
                ${disp.isEn ? 'Details' : 'Detail'}
              </button>
            </div>
          </div>

          <div class="card-body">
            <div class="card-eyebrow">
              <span>${primaryCat}</span>
              <span class="card-eyebrow-meta">
                <span class="card-ver-tag">${shortVer}</span>
                <button type="button" class="save-heart-btn ${isSaved ? 'saved' : ''}" data-act="toggle-wishlist" data-id="${p.id}" title="${disp.isEn ? 'Save product' : 'Simpan produk'}" aria-label="${disp.isEn ? 'Save product' : 'Simpan produk'}">${isSaved ? '♥' : '♡'}</button>
              </span>
            </div>
            <h3 class="card-title"><button type="button" class="title-link-btn" data-act="open-detail" data-id="${p.id}">${disp.title}</button></h3>
            <p class="card-desc">${disp.summary}</p>
            <div class="card-stack-line" title="${p.stack}">${stackLine || 'HTML5 · JS'}</div>

            <div class="card-footer">
              <div class="price-row">
                <div class="price-group">
                  <span class="price-current">${disp.price}</span>
                  ${disp.oldPrice ? `<span class="price-old">${disp.oldPrice}</span>` : ''}
                  ${disc > 0 ? `<span class="price-disc-tag">-${disc}%</span>` : ''}
                </div>
              </div>

              <div class="card-actions">
                <button type="button" class="btn-card" data-act="open-demo" data-id="${p.id}" title="${disp.isEn ? 'Launch Interactive Demo' : 'Coba Live Demo'}">
                  Demo
                </button>
                <button type="button" class="btn-card buy" data-act="buy" data-id="${p.id}">
                  ${disp.isEn ? 'Buy' : 'Beli'}
                </button>
                <button type="button" class="btn-card btn-card-cart ${inCart ? 'in-cart' : ''}" data-act="toggle-cart" data-id="${p.id}" title="${cartTitle}" aria-label="${cartTitle}">
                  ${inCart
                    ? '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg>'
                    : '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="9" cy="21" r="1"/><circle cx="20" cy="21" r="1"/><path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6"/></svg>'}
                </button>
              </div>
            </div>
          </div>
        </article>
      `;
    })
    .join('');
  renderCatalogPagination(totalItems, totalPages, startIdx, pagedList.length);
  renderFeaturedCarousel();
  if (typeof window.observeMotionTargets === 'function') {
    window.observeMotionTargets('#productGrid .product-card');
  }
}

function renderCatalogPagination(totalItems, totalPages, startIdx, pageCount) {
  let pagEl = document.getElementById('catalogPagination');
  if (!pagEl) {
    const grid = document.getElementById('productGrid');
    if (!grid || !grid.parentNode) return;
    pagEl = document.createElement('div');
    pagEl.id = 'catalogPagination';
    pagEl.className = 'catalog-pagination';
    grid.parentNode.insertBefore(pagEl, grid.nextSibling);
  }
  if (!totalItems || totalPages <= 1) {
    pagEl.style.display = 'none';
    pagEl.innerHTML = '';
    return;
  }
  pagEl.style.display = 'flex';
  const isEn = currentLocale === 'en';
  const fromNum = startIdx + 1;
  const toNum = startIdx + pageCount;
  const infoText = isEn
    ? `Showing ${fromNum}–${toNum} of ${totalItems} products (Page ${currentCatalogPage} of ${totalPages})`
    : `Menampilkan ${fromNum}–${toNum} dari ${totalItems} produk (Halaman ${currentCatalogPage} dari ${totalPages})`;
  const pageButtons = Array.from({ length: totalPages }, (_, idx) => {
    const pNum = idx + 1;
    return `<button type="button" class="page-btn ${pNum === currentCatalogPage ? 'active' : ''}" data-act="goto-page" data-page="${pNum}">${pNum}</button>`;
  }).join('');
  pagEl.innerHTML = `
    <div class="catalog-page-info">${infoText}</div>
    <div class="catalog-page-controls">
      <button type="button" class="page-btn" ${currentCatalogPage <= 1 ? 'disabled' : ''} data-act="goto-page" data-page="${currentCatalogPage - 1}">${isEn ? '← Previous' : '← Sebelumnya'}</button>
      ${pageButtons}
      <button type="button" class="page-btn next-cta" ${currentCatalogPage >= totalPages ? 'disabled' : ''} data-act="goto-page" data-page="${currentCatalogPage + 1}">${isEn ? 'View Next Page →' : 'Lihat Halaman Selanjutnya →'}</button>
    </div>
  `;
}

window.openCustomConsultModal = function () {
  const isEn = currentLocale === 'en';
  const modal = document.getElementById('detailModal');
  const titleEl = document.getElementById('detailModalTitle');
  const bodyEl = document.getElementById('detailModalBody');
  if (!modal || !bodyEl) return;

  const email = SITE_CONFIG.orderEmail || 'dekamayooo@gmail.com';
  if (titleEl) titleEl.textContent = isEn ? 'Custom Project Consultation' : 'Konsultasi Custom Project & Modifikasi';

  bodyEl.innerHTML = `
    <div style="display:grid; gap:14px; max-width:620px; margin:0 auto;">
      <p style="font-size:0.9rem; color:var(--text-secondary); line-height:1.6;">
        ${isEn
          ? 'Describe your custom web app, feature modification, or branding needs below. Send directly via <strong>Gmail Web</strong> or copy the formatted brief.'
          : 'Tuliskan kebutuhan aplikasi khusus, modifikasi fitur, atau kustomisasi logo/domain Anda. Kirim langsung lewat <strong>Gmail Web</strong> atau salin format brief ke clipboard.'}
      </p>
      <div style="display:grid; grid-template-columns:1fr 1fr; gap:10px;">
        <div>
          <label for="custConsultName" style="display:block; font-size:0.78rem; font-weight:700; margin-bottom:4px;">${isEn ? 'Your Name' : 'Nama Anda'}</label>
          <input id="custConsultName" type="text" autocomplete="name" placeholder="${isEn ? 'e.g. Alex / Acme Studio' : 'Misal: Budi / Toko Maju'}" style="width:100%; padding:10px 12px; border-radius:10px; border:1px solid var(--border-strong); background:var(--bg-surface); color:var(--text-primary);" />
        </div>
        <div>
          <label for="custConsultContact" style="display:block; font-size:0.78rem; font-weight:700; margin-bottom:4px;">${isEn ? 'Email / WhatsApp' : 'Email / No. WhatsApp'}</label>
          <input id="custConsultContact" type="text" autocomplete="email" placeholder="${isEn ? 'you@domain.com' : '0812xxx / email@domain.com'}" style="width:100%; padding:10px 12px; border-radius:10px; border:1px solid var(--border-strong); background:var(--bg-surface); color:var(--text-primary);" />
        </div>
      </div>
      <div>
        <label for="custConsultType" style="display:block; font-size:0.78rem; font-weight:700; margin-bottom:4px;">${isEn ? 'Project Type' : 'Jenis Kebutuhan'}</label>
        <select id="custConsultType" style="width:100%; padding:10px 12px; border-radius:10px; border:1px solid var(--border-strong); background:var(--bg-surface); color:var(--text-primary);">
          <option value="${isEn ? 'Customize Existing Ddev Kit App' : 'Modifikasi Aplikasi Ddev Kit'}">${isEn ? 'Customize Existing Ddev Kit App' : 'Modifikasi Aplikasi Ddev Kit (Logo/Fitur)'}</option>
          <option value="${isEn ? 'Build Custom Web / POS / Booking App' : 'Pembuatan Sistem Web / POS / Travel Baru'}">${isEn ? 'Build Custom Web / POS / Booking App' : 'Pembuatan Sistem Web / POS / Travel Baru'}</option>
          <option value="${isEn ? 'Custom Blogger XML Theme / Integration' : 'Integrasi Payment Gateway / API / Blogger'}">${isEn ? 'Custom Blogger XML Theme / API Integration' : 'Integrasi Payment Gateway / API / Blogger'}</option>
        </select>
      </div>
      <div>
        <label for="custConsultNotes" style="display:block; font-size:0.78rem; font-weight:700; margin-bottom:4px;">${isEn ? 'Feature & Requirement Details' : 'Detail Fitur / Deskripsi Singkat'}</label>
        <textarea id="custConsultNotes" rows="4" placeholder="${isEn ? 'Describe features, deadline, or target budget...' : 'Ceritakan fitur yang diinginkan, estimasi waktu, atau produk referensi...'}" style="width:100%; padding:10px 12px; border-radius:10px; border:1px solid var(--border-strong); background:var(--bg-surface); color:var(--text-primary); resize:vertical;"></textarea>
      </div>
      <div style="display:flex; flex-wrap:wrap; gap:10px; padding-top:4px;">
        <button type="button" class="btn btn-primary" id="custSendGmailBtn">${isEn ? 'Open Gmail Web & Send →' : 'Kirim via Gmail Web →'}</button>
        <button type="button" class="btn btn-ghost" id="custCopyBriefBtn">${isEn ? 'Copy Email & Brief' : 'Salin Brief & Email'}</button>
        <a id="custMailtoFallback" class="btn btn-ghost" href="mailto:${email}">${isEn ? 'Default Mail App' : 'Aplikasi Email'}</a>
      </div>
      <div style="font-size:0.78rem; color:var(--text-muted);">
        ${isEn ? 'Direct admin email:' : 'Email admin langsung:'} <strong>${email}</strong>
      </div>
    </div>
  `;

  const buildConsultText = () => {
    const nm = (document.getElementById('custConsultName')?.value || '').trim() || '-';
    const ct = (document.getElementById('custConsultContact')?.value || '').trim() || '-';
    const tp = document.getElementById('custConsultType')?.value || 'Custom Project';
    const nt = (document.getElementById('custConsultNotes')?.value || '').trim() || '-';
    const subj = `Custom Project Inquiry: ${tp} - Ddev Kit`;
    const body = isEn
      ? `Hi Ddev Kit Team,\n\nI would like to request a custom project:\n- Name: ${nm}\n- Contact: ${ct}\n- Type: ${tp}\n- Details:\n${nt}\n\nLooking forward to your quote and timeline.`
      : `Halo Tim Ddev Kit,\n\nSaya ingin konsultasi pembuatan/modifikasi custom project:\n- Nama: ${nm}\n- Kontak: ${ct}\n- Jenis Kebutuhan: ${tp}\n- Detail Kebutuhan:\n${nt}\n\nMohon info estimasi biaya dan waktu pengerjaannya. Terima kasih!`;
    return { subj, body };
  };

  const syncMailto = () => {
    const { subj, body } = buildConsultText();
    const link = document.getElementById('custMailtoFallback');
    if (link) link.href = `mailto:${email}?subject=${encodeURIComponent(subj)}&body=${encodeURIComponent(body)}`;
  };
  ['custConsultName', 'custConsultContact', 'custConsultType', 'custConsultNotes'].forEach((id) => {
    const el = document.getElementById(id);
    if (el) el.addEventListener('input', syncMailto);
  });
  syncMailto();

  document.getElementById('custSendGmailBtn')?.addEventListener('click', () => {
    const { subj, body } = buildConsultText();
    const gmailUrl = `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(email)}&su=${encodeURIComponent(subj)}&body=${encodeURIComponent(body)}`;
    window.open(gmailUrl, '_blank', 'noopener');
  });

  document.getElementById('custCopyBriefBtn')?.addEventListener('click', () => {
    const { subj, body } = buildConsultText();
    const full = `To: ${email}\nSubject: ${subj}\n\n${body}`;
    if (navigator.clipboard) {
      navigator.clipboard.writeText(full).then(() => {
        showToast(isEn ? 'Brief & email copied!' : 'Brief & email admin tersalin!');
      });
    }
  });

  modal.classList.add('open');
};

window.goToCatalogPage = function (pageNum) {
  currentCatalogPage = Math.max(1, Number(pageNum) || 1);
  renderProductsGrid();
  const kat = document.getElementById('katalog');
  if (kat) kat.scrollIntoView({ behavior: 'smooth', block: 'start' });
};

const FEATURED_CAROUSEL_IDS = [];
let spotlightPicks = [];
let spotlightActiveIdx = 0;

function getSpotlightPicks() {
  const picks = [];
  FEATURED_CAROUSEL_IDS.forEach((id) => {
    const found = productsState.find((p) => p.id === id);
    if (found) picks.push(found);
  });
  productsState.forEach((p) => {
    if (picks.length < 10 && !picks.some((x) => x.id === p.id)) picks.push(p);
  });
  return picks;
}

function renderSpotlightSlide(animate = false) {
  const slideEl = document.getElementById('spotlightSlide');
  const dotsEl = document.getElementById('spotlightDots');
  const counterEl = document.getElementById('carouselCounter');
  const wrapEl = document.getElementById('spotlightSectionWrap');
  if (wrapEl) wrapEl.style.display = spotlightPicks.length ? '' : 'none';
  if (!slideEl || !spotlightPicks.length) {
    if (slideEl) slideEl.innerHTML = '';
    if (dotsEl) dotsEl.innerHTML = '';
    if (counterEl) counterEl.textContent = '00 / 00';
    return;
  }

  const total = spotlightPicks.length;
  spotlightActiveIdx = ((spotlightActiveIdx % total) + total) % total;
  const p = spotlightPicks[spotlightActiveIdx];
  const curSpotKey = `${p.id}|${currentLocale}`;

  if (counterEl) {
    counterEl.textContent = `${String(spotlightActiveIdx + 1).padStart(2, '0')} / ${String(total).padStart(2, '0')}`;
  }
  if (dotsEl) {
    dotsEl.innerHTML = spotlightPicks
      .map((item, idx) => {
        const itemDisp = getProdDisplay(item);
        return `<button type="button" role="tab" class="s-dot ${idx === spotlightActiveIdx ? 'active' : ''}" data-idx="${idx}" aria-label="${itemDisp.title}" aria-selected="${idx === spotlightActiveIdx ? 'true' : 'false'}"></button>`;
      })
      .join('');
    dotsEl.querySelectorAll('.s-dot').forEach((btn) => {
      btn.addEventListener('click', () => {
        spotlightActiveIdx = Number(btn.getAttribute('data-idx')) || 0;
        renderSpotlightSlide(true);
      });
      btn.addEventListener('keydown', (e) => {
        if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
        e.preventDefault();
        const nextIdx = (spotlightActiveIdx + (e.key === 'ArrowRight' ? 1 : -1) + total) % total;
        spotlightActiveIdx = nextIdx;
        renderSpotlightSlide(true);
        const focusBtn = dotsEl.querySelector(`.s-dot[data-idx="${nextIdx}"]`);
        if (focusBtn) focusBtn.focus();
      });
    });
  }

  const existingMedia = slideEl.querySelector('.spotlight-media');
  const existingContent = slideEl.querySelector('.spotlight-content');
  const sameProdExisting = !animate && slideEl.dataset.spotKey && slideEl.dataset.spotKey.split('|')[0] === p.id && existingMedia && existingContent && existingMedia.querySelector('img');
  if (!animate && slideEl.dataset.spotKey === curSpotKey && existingMedia && existingMedia.querySelector('img')) {
    return;
  }
  slideEl.dataset.spotKey = curSpotKey;
  const disp = getProdDisplay(p);
  const cat = localizeCategoryTag((p.categories && p.categories[0]) || 'Web App', disp.isEn);
  const disc = getDiscountPercent(p.price, p.oldPrice);
  const stackText = String(p.stack || '')
    .split('+')
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, 3)
    .join(' • ') || 'HTML5 • JS';

  const isNew = spotlightActiveIdx === 0;
  const tagLabel = isNew
    ? (disp.isEn ? 'NEW RELEASE' : 'RILIS TERBARU')
    : spotlightActiveIdx <= 2
      ? (disp.isEn ? 'BEST SELLER' : 'PRODUK UNGGULAN')
      : (disp.isEn ? `SPOTLIGHT #${spotlightActiveIdx + 1}` : `SOROTAN #${spotlightActiveIdx + 1}`);

  const contentInnerHtml = `
      <div class="spotlight-eyebrow">
        <span class="spotlight-pill ${isNew ? 'is-new' : ''}">${tagLabel}</span>
        <span class="spotlight-stack">${stackText}</span>
      </div>
      <h2 class="spotlight-title"><button type="button" class="title-link-btn" data-act="open-detail" data-id="${p.id}">${disp.title}</button></h2>
      <p class="spotlight-desc">${disp.summary}</p>
      <div class="spotlight-metrics">
        <div>
          <div class="spotlight-metric-val is-price">
            <span>${disp.price}</span>
            ${disp.oldPrice ? `<span class="spotlight-old-price">${disp.oldPrice}</span>` : ''}
          </div>
          <div class="spotlight-metric-lbl">${disc > 0 ? (disp.isEn ? `One-Time License • Save ${disc}%` : `Sekali Bayar • Hemat ${disc}%`) : (disp.isEn ? 'One-Time Commercial License' : 'Lisensi Sekali Bayar Selamanya')}</div>
        </div>
        <div>
          <div class="spotlight-metric-val">100% Open Code</div>
          <div class="spotlight-metric-lbl">${disp.isEn ? 'Full .ZIP + Interactive Demo' : 'File .ZIP Lengkap & Live Demo'}</div>
        </div>
      </div>
      <div class="spotlight-actions">
        <button type="button" class="spotlight-btn-demo" data-act="open-demo" data-id="${p.id}">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><polygon points="6 4 20 12 6 20 6 4"/></svg>
          <span>Preview Live Demo</span>
        </button>
        <button type="button" class="spotlight-btn-buy" data-act="buy" data-id="${p.id}">
          ${disp.isEn ? 'Buy Source Code' : 'Beli Source Code'}
        </button>
      </div>
  `;

  if (sameProdExisting) {
    // Preserve SSR/loaded <img> node across ID<->EN switch so Chrome never discards the LCP element
    existingMedia.setAttribute('aria-label', `${cat}: Preview Live Demo ${disp.title}`);
    existingContent.innerHTML = contentInnerHtml;
    return;
  }

  slideEl.classList.remove('is-animating');
  if (animate) void slideEl.offsetWidth;

  slideEl.innerHTML = `
    <button type="button" class="spotlight-media" data-act="open-demo" data-id="${p.id}" aria-label="${cat}: Preview Live Demo ${disp.title}">
      <img src="${resolveSmallThumbUrl(p.thumbnailUrl)}" srcset="${resolveSmallThumbUrl(p.thumbnailUrl)} 480w, ${resolveStoreAssetUrl(p.thumbnailUrl)} 960w" sizes="(max-width: 640px) 92vw, 560px" alt="${disp.title}" width="480" height="300" loading="eager" fetchpriority="high" decoding="async" />
    </button>
    <div class="spotlight-content">${contentInnerHtml}</div>
  `;

  if (animate) slideEl.classList.add('is-animating');
}

function renderFeaturedCarousel() {
  spotlightPicks = getSpotlightPicks();
  renderSpotlightSlide(false);
}

function initFeaturedCarouselControls() {
  const section = document.getElementById('featuredCarouselSection');
  const prev = document.getElementById('carouselPrevBtn');
  const next = document.getElementById('carouselNextBtn');
  if (!section) return;

  if (prev) prev.addEventListener('click', () => {
    spotlightActiveIdx -= 1;
    renderSpotlightSlide(true);
  });
  if (next) next.addEventListener('click', () => {
    spotlightActiveIdx += 1;
    renderSpotlightSlide(true);
  });

  let paused = false;
  section.addEventListener('mouseenter', () => { paused = true; });
  section.addEventListener('mouseleave', () => { paused = false; });
  section.addEventListener('touchstart', () => { paused = true; }, { passive: true });
  section.addEventListener('touchend', () => { paused = false; }, { passive: true });
  setInterval(() => {
    if (paused || !spotlightPicks.length) return;
    spotlightActiveIdx += 1;
    renderSpotlightSlide(true);
  }, 5000);
}

window.resetCatalogFilter = function () {
  activeCategory = 'all';
  searchQuery = '';
  currentCatalogPage = 1;
  const searchInput = document.getElementById('searchInput');
  if (searchInput) searchInput.value = '';
  document.querySelectorAll('#filterBar .filter-chip').forEach((btn) => {
    btn.classList.toggle('active', btn.getAttribute('data-cat') === 'all');
  });
  renderProductsGrid();
};

// ================= 3. INTERACTIVE LIVE DEMO SIMULATOR (MONOCHROME) =================
window.openLiveDemoById = function (productId) {
  const prod = productsState.find((p) => p.id === productId);
  if (!prod) return;
  currentDemoProduct = prod;
  const disp = getProdDisplay(prod);

  const modal = document.getElementById('demoSimModal');
  const titleEl = document.getElementById('demoSimTitle');
  const stageEl = document.getElementById('demoViewportStage');
  const buyBtn = document.getElementById('demoSimBuyBtn');

  if (titleEl) titleEl.textContent = `Interactive Preview: ${disp.title}`;
  if (buyBtn) {
    buyBtn.textContent = disp.isEn ? `Buy Source Code (${disp.price})` : `Beli Source Code (${disp.price})`;
    buyBtn.onclick = () => {
      closeModal('demoSimModal');
      openInstantCheckoutById(prod.id);
    };
  }

  if (stageEl) {
    stageEl.style.width = '100%';
    stageEl.innerHTML = buildInteractiveDemoHTML(prod);
  }

  document.querySelectorAll('.vp-btn').forEach((b) => {
    b.classList.toggle('active', b.getAttribute('data-vp') === '100%');
  });

  if (modal) modal.classList.add('open');
  bindPosSimulatorEvents();
};

function buildInteractiveDemoHTML(prod) {
  const type = prod.demoType || inferDemoType(prod.title, prod.categories);
  const disp = getProdDisplay(prod);

  if (type === 'live_frame' || (prod.demoUrl && prod.demoUrl.includes('demo/'))) {
    const targetDemoUrl = localizeDemoUrl(prod.demoUrl);
    return `
      <div style="width:100%; height:620px; position:relative; background:#09090b;">
        <div style="background:#09090b; color:#fff; padding:10px 18px; display:flex; justify-content:space-between; align-items:center; border-bottom:1px solid #27272a;">
          <div style="display:flex; align-items:center; gap:8px; min-width:0;">
            <span style="display:inline-block; width:8px; height:8px; flex-shrink:0; border-radius:50%; background:#10b981;"></span>
            <span style="font-size:0.8rem; font-weight:700; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">LIVE PREVIEW: ${disp.title}</span>
          </div>
          <a href="${targetDemoUrl}" target="_blank" rel="noopener" style="background:#fff; color:#09090b; padding:4px 12px; border-radius:6px; font-size:0.75rem; font-weight:700; text-decoration:none; white-space:nowrap; flex-shrink:0;">${disp.isEn ? 'Open Fullscreen ↗' : 'Buka Layar Penuh ↗'}</a>
        </div>
        <iframe src="${targetDemoUrl}" style="width:100%; height:calc(100% - 41px); border:0; background:#fff;" allow="autoplay; clipboard-write"></iframe>
      </div>
    `;
  }

  if (type === 'pos') {
    const isEnPos = disp.isEn;
    return `
      <div style="font-family:'Plus Jakarta Sans',sans-serif; background:#fafafa; min-height:540px; color:#09090b;">
        <div style="background:#09090b; color:#fff; padding:14px 22px; display:flex; justify-content:space-between; align-items:center;">
          <div style="display:flex; align-items:center; gap:10px;">
            <span style="background:#ffffff; color:#09090b; padding:4px 10px; border-radius:6px; font-weight:800; font-size:0.76rem; font-family:'JetBrains Mono',monospace;">POS CASHIER PRO v2.4</span>
            <span style="font-size:0.82rem; color:#a1a1aa;">${isEnPos ? 'Main Branch • Staff: Admin Demo' : 'Cabang Utama • Kasir: Admin Demo'}</span>
          </div>
          <span style="font-size:0.74rem; background:#27272a; color:#fafafa; padding:4px 10px; border-radius:99px; font-weight:700;">● Thermal Printer Ready</span>
        </div>

        <div style="display:grid; grid-template-columns: 1.5fr 1fr; gap:18px; padding:20px;">
          <div>
            <div style="margin-bottom:12px; display:flex; justify-content:space-between; align-items:center;">
              <strong style="font-size:0.92rem;">${isEnPos ? 'Click Menu Items to Add to Receipt:' : 'Klik Menu untuk Tambah ke Struk Kasir:'}</strong>
              <span style="font-size:0.74rem; color:#71717a;">${isEnPos ? 'Real-Time Interactive Preview' : 'Simulasi Interaktif Real-Time'}</span>
            </div>
            <div style="display:grid; grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); gap:10px;">
              <button type="button" class="pos-sim-item" data-name="Iced Palm Latte" data-price="18000" data-usd="3" style="background:#fff; border:1px solid #e4e4e7; border-radius:10px; padding:12px; text-align:left; cursor:pointer;">
                <div style="font-weight:700; font-size:0.84rem; color:#09090b;">${isEnPos ? 'Iced Palm Latte' : 'Kopi Susu Aren'}</div>
                <div style="color:#52525b; font-weight:800; font-size:0.8rem; margin-top:4px; font-family:'JetBrains Mono',monospace;">${isEnPos ? '$3.00' : 'Rp 18.000'}</div>
              </button>
              <button type="button" class="pos-sim-item" data-name="Butter Croissant" data-price="24000" data-usd="4" style="background:#fff; border:1px solid #e4e4e7; border-radius:10px; padding:12px; text-align:left; cursor:pointer;">
                <div style="font-weight:700; font-size:0.84rem; color:#09090b;">${isEnPos ? 'Butter Croissant' : 'Croissant Butter'}</div>
                <div style="color:#52525b; font-weight:800; font-size:0.8rem; margin-top:4px; font-family:'JetBrains Mono',monospace;">${isEnPos ? '$4.00' : 'Rp 24.000'}</div>
              </button>
              <button type="button" class="pos-sim-item" data-name="Matcha Latte Ice" data-price="22000" data-usd="4" style="background:#fff; border:1px solid #e4e4e7; border-radius:10px; padding:12px; text-align:left; cursor:pointer;">
                <div style="font-weight:700; font-size:0.84rem; color:#09090b;">Matcha Latte Ice</div>
                <div style="color:#52525b; font-weight:800; font-size:0.8rem; margin-top:4px; font-family:'JetBrains Mono',monospace;">${isEnPos ? '$4.00' : 'Rp 22.000'}</div>
              </button>
              <button type="button" class="pos-sim-item" data-name="Beef Burger Deluxe" data-price="35000" data-usd="6" style="background:#fff; border:1px solid #e4e4e7; border-radius:10px; padding:12px; text-align:left; cursor:pointer;">
                <div style="font-weight:700; font-size:0.84rem; color:#09090b;">Beef Burger Deluxe</div>
                <div style="color:#52525b; font-weight:800; font-size:0.8rem; margin-top:4px; font-family:'JetBrains Mono',monospace;">${isEnPos ? '$6.00' : 'Rp 35.000'}</div>
              </button>
              <button type="button" class="pos-sim-item" data-name="French Fries Crispy" data-price="16000" data-usd="3" style="background:#fff; border:1px solid #e4e4e7; border-radius:10px; padding:12px; text-align:left; cursor:pointer;">
                <div style="font-weight:700; font-size:0.84rem; color:#09090b;">French Fries Crispy</div>
                <div style="color:#52525b; font-weight:800; font-size:0.8rem; margin-top:4px; font-family:'JetBrains Mono',monospace;">${isEnPos ? '$3.00' : 'Rp 16.000'}</div>
              </button>
              <button type="button" class="pos-sim-item" data-name="Mineral Water" data-price="8000" data-usd="1" style="background:#fff; border:1px solid #e4e4e7; border-radius:10px; padding:12px; text-align:left; cursor:pointer;">
                <div style="font-weight:700; font-size:0.84rem; color:#09090b;">Mineral Water</div>
                <div style="color:#52525b; font-weight:800; font-size:0.8rem; margin-top:4px; font-family:'JetBrains Mono',monospace;">${isEnPos ? '$1.00' : 'Rp 8.000'}</div>
              </button>
            </div>
          </div>

          <div style="background:#fff; border:1px solid #e4e4e7; border-radius:12px; padding:16px; display:flex; flex-direction:column; justify-content:space-between;">
            <div>
              <div style="font-weight:800; font-size:0.9rem; padding-bottom:10px; border-bottom:1px dashed #d4d4d8; display:flex; justify-content:space-between;">
                <span>${isEnPos ? 'Receipt #INV-8092' : 'Struk Transaksi #INV-8092'}</span>
                <button type="button" id="posResetBtn" style="font-size:0.72rem; color:#52525b; text-decoration:underline; background:none; border:none; cursor:pointer; font-weight:700;">Reset</button>
              </div>
              <div id="posReceiptList" style="margin:12px 0; max-height:210px; overflow-y:auto; font-size:0.82rem;">
                <div style="display:flex; justify-content:space-between; padding:6px 0; border-bottom:1px solid #f4f4f5;">
                  <span>1x ${isEnPos ? 'Iced Palm Latte' : 'Kopi Susu Aren'}</span>
                  <strong>${isEnPos ? '$3.00' : 'Rp 18.000'}</strong>
                </div>
                <div style="display:flex; justify-content:space-between; padding:6px 0; border-bottom:1px solid #f4f4f5;">
                  <span>1x ${isEnPos ? 'Butter Croissant' : 'Croissant Butter'}</span>
                  <strong>${isEnPos ? '$4.00' : 'Rp 24.000'}</strong>
                </div>
              </div>
            </div>
            <div style="border-top:2px solid #09090b; padding-top:12px;">
              <div style="display:flex; justify-content:space-between; font-size:0.98rem; font-weight:800; margin-bottom:12px; font-family:'JetBrains Mono',monospace;">
                <span>${isEnPos ? 'Total Bill:' : 'Total Tagihan:'}</span>
                <span id="posTotalVal">${isEnPos ? '$7.00' : 'Rp 42.000'}</span>
              </div>
              <button type="button" id="posPrintBtn" style="width:100%; background:#09090b; color:#fff; border:none; padding:11px; border-radius:8px; font-weight:800; cursor:pointer;">
                ${isEnPos ? 'Checkout &amp; Print Thermal Receipt' : 'Bayar QRIS &amp; Cetak Struk Thermal'}
              </button>
            </div>
          </div>
        </div>
      </div>
    `;
  }

  if (type === 'dashboard' || type === 'ecom') {
    const isEnDash = disp.isEn;
    return `
      <div style="font-family:'Plus Jakarta Sans',sans-serif; background:#09090b; min-height:540px; color:#fafafa; padding:22px;">
        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:20px; padding-bottom:14px; border-bottom:1px solid #27272a;">
          <div>
            <span style="background:#27272a; color:#fafafa; padding:4px 10px; border-radius:6px; font-size:0.72rem; font-weight:800; font-family:'JetBrains Mono',monospace;">LIVE INTERACTIVE DASHBOARD</span>
            <h3 style="font-size:1.12rem; font-weight:800; margin-top:6px;">${disp.title}</h3>
          </div>
          <div style="font-size:0.78rem; color:#a1a1aa; font-weight:700;">● Real-Time Analytics Active</div>
        </div>

        <div style="display:grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap:14px; margin-bottom:22px;">
          <div style="background:#18181b; border:1px solid #27272a; padding:16px; border-radius:12px;">
            <div style="font-size:0.74rem; color:#a1a1aa;">${isEnDash ? 'Monthly Revenue' : 'Total Pendapatan Bulan Ini'}</div>
            <div style="font-size:1.3rem; font-weight:800; color:#fafafa; margin-top:4px; font-family:'JetBrains Mono',monospace;">${isEnDash ? '$4,890.00' : 'Rp 48.920.000'}</div>
            <div style="font-size:0.72rem; color:#a1a1aa; margin-top:4px;">${isEnDash ? '▲ +28.4% vs last month' : '▲ +28.4% vs bulan lalu'}</div>
          </div>
          <div style="background:#18181b; border:1px solid #27272a; padding:16px; border-radius:12px;">
            <div style="font-size:0.74rem; color:#a1a1aa;">${isEnDash ? 'Paid Orders' : 'Pesanan Lunas (QRIS/VA)'}</div>
            <div style="font-size:1.3rem; font-weight:800; color:#fafafa; margin-top:4px; font-family:'JetBrains Mono',monospace;">342 Orders</div>
            <div style="font-size:0.72rem; color:#a1a1aa; margin-top:4px;">${isEnDash ? 'Checkout Conversion 94.2%' : 'Konversi Checkout 94.2%'}</div>
          </div>
          <div style="background:#18181b; border:1px solid #27272a; padding:16px; border-radius:12px;">
            <div style="font-size:0.74rem; color:#a1a1aa;">${isEnDash ? 'Active Users' : 'Pelanggan Aktif'}</div>
            <div style="font-size:1.3rem; font-weight:800; color:#fafafa; margin-top:4px; font-family:'JetBrains Mono',monospace;">1,284 Users</div>
            <div style="font-size:0.72rem; color:#a1a1aa; margin-top:4px;">${isEnDash ? 'Commercial License Included' : 'Lisensi Termasuk Source Code'}</div>
          </div>
        </div>

        <div style="background:#18181b; border:1px solid #27272a; border-radius:12px; padding:18px;">
          <div style="font-weight:700; font-size:0.86rem; margin-bottom:12px;">${isEnDash ? 'Latest Automated Transactions' : 'Transaksi Otomatis Terbaru'}</div>
          <div style="display:grid; gap:8px; font-size:0.8rem; font-family:'JetBrains Mono',monospace;">
            <div style="display:flex; justify-content:space-between; padding:10px 12px; background:#09090b; border:1px solid #27272a; border-radius:8px;">
              <span>#ORD-9921 • ${isEnDash ? 'Polar / Card Checkout' : 'Pembayaran QRIS Otomatis'}</span>
              <span style="color:#fafafa; font-weight:700;">${isEnDash ? 'PAID • $25.00' : 'LUNAS • Rp 169.000'}</span>
            </div>
            <div style="display:flex; justify-content:space-between; padding:10px 12px; background:#09090b; border:1px solid #27272a; border-radius:8px;">
              <span>#ORD-9920 • ${isEnDash ? 'Apple Pay / Stripe' : 'Virtual Account BCA'}</span>
              <span style="color:#fafafa; font-weight:700;">${isEnDash ? 'PAID • $14.00' : 'LUNAS • Rp 149.000'}</span>
            </div>
            <div style="display:flex; justify-content:space-between; padding:10px 12px; background:#09090b; border:1px solid #27272a; border-radius:8px;">
              <span>#ORD-9919 • PayPal Express</span>
              <span style="color:#fafafa; font-weight:700;">${isEnDash ? 'PAID • $12.00' : 'LUNAS • Rp 89.000'}</span>
            </div>
          </div>
        </div>
      </div>
    `;
  }

  if (type === 'bot') {
    const isEnBot = disp.isEn;
    return `
      <div style="font-family:'JetBrains Mono',monospace; background:#09090b; min-height:540px; color:#e4e4e7; padding:24px;">
        <div style="background:#18181b; border:1px solid #27272a; border-radius:12px; padding:18px;">
          <div style="color:#ffffff; font-weight:700; margin-bottom:12px;">$ python main_automation_bot.py --mode=production</div>
          <div style="font-size:0.8rem; line-height:1.75; color:#a1a1aa;">
            <div>[09:00:01] Initializing <strong style="color:#fff;">${disp.title}</strong>...</div>
            <div>[09:00:02] ✓ Loaded config.json &amp; multi-thread worker pool (8 threads)</div>
            <div>[09:00:03] ✓ Fetching target data &amp; running automation pipeline...</div>
            <div style="color:#fafafa;">[09:00:04] → Processed 250 records → Exported to /output/report_export.xlsx</div>
            <div style="color:#ffffff;">[09:00:05] ✓ Telegram Webhook Notification Sent: "Daily Job Completed (250 Rows)"</div>
            <div style="margin-top:16px; padding:12px; background:#09090b; border:1px solid #3f3f46; border-radius:8px; color:#fafafa;">
              ✓ ${isEnBot ? 'Full Python Source Code (.py) + requirements.txt + SETUP_GUIDE_EN_ID.md included in download.' : 'Full Source Code Python (.py) + Requirements.txt + Panduan Instalasi disertakan di dalam paket download.'}
            </div>
          </div>
        </div>
      </div>
    `;
  }

  return `
    <div style="font-family:'Plus Jakarta Sans',sans-serif; background:#09090b; min-height:540px; color:#fff; padding:36px 24px; text-align:center;">
      <span style="background:#27272a; color:#fafafa; padding:6px 14px; border-radius:99px; font-size:0.74rem; font-weight:800; font-family:'JetBrains Mono',monospace;">LIGHTHOUSE SCORE 99/100 • UI TEMPLATE</span>
      <h2 style="font-size:1.95rem; font-weight:800; max-width:640px; margin:16px auto 12px; line-height:1.2;">${disp.title}</h2>
      <p style="color:#a1a1aa; max-width:540px; margin:0 auto 24px; font-size:0.92rem;">${disp.summary}</p>
      <div style="display:flex; justify-content:center; gap:12px; flex-wrap:wrap; margin-bottom:32px;">
        <span style="background:#ffffff; color:#09090b; padding:10px 20px; border-radius:8px; font-weight:800; font-size:0.84rem;">Responsive Desktop, Tablet &amp; Mobile</span>
        <span style="background:#18181b; border:1px solid #27272a; padding:10px 20px; border-radius:8px; font-weight:700; font-size:0.84rem;">Clean Unencrypted Code</span>
      </div>
      <div style="max-width:760px; margin:0 auto; border-radius:14px; overflow:hidden; border:1px solid #27272a;">
        <img src="${resolveStoreAssetUrl(prod.thumbnailUrl)}" alt="${disp.title}" style="width:100%; max-height:320px; object-fit:cover; display:block; filter:grayscale(100%);" />
      </div>
    </div>
  `;
}

function bindPosSimulatorEvents() {
  const isEnPos = currentLocale === 'en';
  let currentTotal = isEnPos ? 7 : 42000;
  const listEl = document.getElementById('posReceiptList');
  const totalEl = document.getElementById('posTotalVal');
  const resetBtn = document.getElementById('posResetBtn');
  const printBtn = document.getElementById('posPrintBtn');

  document.querySelectorAll('.pos-sim-item').forEach((btn) => {
    btn.addEventListener('click', () => {
      const name = btn.getAttribute('data-name');
      const unitAmt = isEnPos ? parseFloat(btn.getAttribute('data-usd') || '3') : parseInt(btn.getAttribute('data-price') || '0', 10);
      currentTotal += unitAmt;
      if (listEl) {
        const row = document.createElement('div');
        row.style.cssText = 'display:flex; justify-content:space-between; padding:6px 0; border-bottom:1px solid #f4f4f5;';
        row.innerHTML = `<span>1x ${name}</span><strong>${isEnPos ? ('$' + unitAmt.toFixed(2)) : formatRupiah(unitAmt)}</strong>`;
        listEl.appendChild(row);
        listEl.scrollTop = listEl.scrollHeight;
      }
      if (totalEl) totalEl.textContent = isEnPos ? ('$' + currentTotal.toFixed(2)) : formatRupiah(currentTotal);
    });
  });

  if (resetBtn) {
    resetBtn.addEventListener('click', () => {
      currentTotal = 0;
      if (listEl) {
        listEl.innerHTML = isEnPos
          ? '<div style="color:#71717a; padding:12px 0; text-align:center;">Click items on the left to test live POS checkout.</div>'
          : '<div style="color:#71717a; padding:12px 0; text-align:center;">Klik item di sebelah kiri untuk simulasi transaksi kasir.</div>';
      }
      if (totalEl) totalEl.textContent = isEnPos ? '$0.00' : 'Rp 0';
    });
  }

  if (printBtn) {
    printBtn.addEventListener('click', () => {
      printBtn.textContent = isEnPos ? '✓ Receipt Printed! Ready to Purchase Full Source Code' : '✓ Struk Tercetak! Silakan Beli Source Code Ini';
    });
  }
}

// ================= 4. PRODUCT DETAIL & FILE INSPECTOR MODAL =================
window.openDetailById = function (productId) {
  const prod = productsState.find((p) => p.id === productId);
  if (!prod) return;
  const disp = getProdDisplay(prod);

  const modal = document.getElementById('detailModal');
  const titleEl = document.getElementById('detailModalTitle');
  const bodyEl = document.getElementById('detailModalBody');

  if (titleEl) titleEl.textContent = disp.title;
  if (bodyEl) {
    const disc = getDiscountPercent(prod.price, prod.oldPrice);
    bodyEl.innerHTML = `
      <div style="display:grid; grid-template-columns: repeat(auto-fit, minmax(280px, 1fr)); gap:22px; align-items:start;">
        <div>
          <div style="border-radius:12px; overflow:hidden; border:1px solid var(--border-color); background:var(--bg-elevated); aspect-ratio:16/10; margin-bottom:16px;">
            <img src="${resolveStoreAssetUrl(prod.thumbnailUrl)}" alt="${disp.title}" style="width:100%; height:100%; object-fit:cover; display:block;" />
          </div>
          <div style="background:#09090b; border:1px solid #27272a; border-radius:12px; padding:14px; color:#fafafa;">
            <div style="font-size:0.74rem; font-weight:800; color:#a1a1aa; margin-bottom:8px; font-family:var(--font-mono);">${disp.isEn ? 'WHAT\x27S INCLUDED (.ZIP BUNDLE):' : 'ISI PAKET UNDUHAN (.ZIP):'}</div>
            <ul class="zip-tree">
              <li class="zip-row"><span>/full-source-code/ (${prod.stack})</span><span class="zip-badge">Unlocked</span></li>
              ${Array.isArray(disp.deliverables) && disp.deliverables.length > 0
                ? disp.deliverables.map((dItem) => `<li class="zip-row"><span>${escAiHtml(dItem)}</span><span class="zip-badge">Included</span></li>`).join('')
                : `<li class="zip-row"><span>${/mysql|sql|php/i.test(prod.stack || '') ? '/database/database.sql' : (disp.isEn ? '/LICENSE_COMMERCIAL.txt' : '/LISENSI.txt')}</span><span class="zip-badge">Ready</span></li>
                   <li class="zip-row"><span>${disp.isEn ? 'SETUP_GUIDE_EN_ID.md' : 'PANDUAN.md'}</span><span class="zip-badge">${disp.isEn ? 'English + ID' : 'Bahasa ID'}</span></li>`
              }
            </ul>
          </div>
        </div>

        <div>
          <div style="display:flex; align-items:center; gap:10px; flex-wrap:wrap; margin-bottom:10px;">
            <span class="spotlight-pill">${localizeCategoryTag(prod.categories[0] || 'Web App', disp.isEn)}</span>
            <span style="font-family:var(--font-mono); font-size:0.74rem; color:var(--text-muted);">${prod.version}${prod.categories.length > 1 ? ' · ' + prod.categories.slice(1, 3).map((c) => localizeCategoryTag(c, disp.isEn)).join(' · ') : ''}</span>
          </div>

          <p style="font-size:0.9rem; color:var(--text-secondary); margin-bottom:16px; line-height:1.65;">
            ${disp.summary}
          </p>

          <div style="margin-bottom:18px;">
            <div style="font-size:0.82rem; font-weight:800; margin-bottom:8px;">${disp.isEn ? 'Key Features Included:' : 'Fitur Unggulan yang Anda Dapatkan:'}</div>
            <ul style="list-style:none; display:grid; gap:7px; font-size:0.84rem; color:var(--text-secondary);">
              ${disp.features.map((f) => `<li>✓ ${f}</li>`).join('')}
            </ul>
          </div>

          <div style="background:var(--bg-elevated); border:1px solid var(--border-color); border-radius:12px; padding:16px;">
            <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; margin-bottom:14px;">
              <div>
                <div style="font-size:0.74rem; color:var(--text-muted);">${disp.isEn ? 'Full Source Code &amp; Commercial License:' : 'Harga Lisensi &amp; Source Code:'}</div>
                <div style="display:flex; align-items:baseline; gap:8px;">
                  <span class="price-current" style="font-size:1.5rem;">${disp.price}</span>
                  ${disp.oldPrice ? `<span class="price-old">${disp.oldPrice}</span>` : ''}
                </div>
              </div>
              ${disc > 0 ? `<span class="discount-pill" style="position:static;">${disp.isEn ? 'SAVE' : 'HEMAT'} ${disc}%</span>` : ''}
            </div>

            <div style="display:grid; grid-template-columns: 1fr 1fr; gap:10px; margin-bottom:10px;">
              <button type="button" class="btn btn-ghost" data-act="open-demo" data-id="${prod.id}">
                Live Demo
              </button>
              <button type="button" class="btn btn-primary" data-act="buy" data-id="${prod.id}">
                ${disp.isEn ? 'Buy &amp; Download' : 'Beli &amp; Download'}
              </button>
            </div>
            <div style="display:grid; grid-template-columns: repeat(3, 1fr); gap:8px; margin-bottom:12px;">
              <button type="button" class="btn btn-ghost" style="padding:8px 8px; font-size:0.76rem;" data-act="toggle-cart" data-id="${prod.id}">
                ${cartState.some((c) => c.id === prod.id) ? (disp.isEn ? '✓ In Cart' : '✓ Di Keranjang') : (disp.isEn ? '+ Add Cart' : '+ Keranjang')}
              </button>
              <button type="button" class="btn btn-ghost" style="padding:8px 8px; font-size:0.76rem;" data-act="toggle-wishlist-detail" data-id="${prod.id}">
                ${wishlistState.includes(prod.id) ? (disp.isEn ? '♥ Saved' : '♥ Disimpan') : (disp.isEn ? '♡ Save' : '♡ Simpan')}
              </button>
              <button type="button" class="btn btn-ghost" style="padding:8px 8px; font-size:0.76rem;" data-act="copy-link" data-id="${prod.id}">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/></svg>
                <span>${disp.isEn ? 'Copy' : 'Salin'}</span>
              </button>
            </div>
            <ul style="list-style:none; border-top:1px solid var(--border-color); padding-top:10px; display:grid; gap:4px; font-size:0.74rem; color:var(--text-secondary);">
              <li>✓ ${disp.isEn ? 'Full .ZIP &amp; setup guide delivered to your email' : 'File .ZIP lengkap &amp; panduan dikirim ke email'}</li>
              <li>✓ ${disp.isEn ? '100% open source code (unencrypted, commercial rights)' : '100% kode sumber terbuka (bebas enkripsi, lisensi komersial)'}</li>
              <li>✓ ${disp.isEn ? 'Installation help &amp; bug fix guarantee' : 'Gratis bantuan instalasi &amp; garansi file berjalan'}</li>
            </ul>
          </div>
        </div>
      </div>
      ${buildRelatedProductsHtml(prod, disp.isEn)}
    `;
  }

  if (modal) modal.classList.add('open');
};

// ================= 5. SHOPPING CART (TRANSPARENT INDIVIDUAL PRICING) =================
function loadCartFromStorage() {
  try {
    const raw = localStorage.getItem(STORAGE_CART_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) || [];
      cartState = Array.isArray(parsed) ? parsed.filter((c) => c && c.id !== 'vip-bundle-all') : [];
    }
  } catch (e) {
    cartState = [];
  }
  updateCartUI();
}

function saveCartToStorage() {
  try {
    localStorage.setItem(STORAGE_CART_KEY, JSON.stringify(cartState));
  } catch (e) {}
  updateCartUI();
  renderProductsGrid();
}

window.toggleCartItemById = function (productId) {
  const prod = productsState.find((p) => p.id === productId);
  if (!prod) return;

  const existingIdx = cartState.findIndex((c) => c.id === productId);
  if (existingIdx >= 0) {
    cartState.splice(existingIdx, 1);
    showToast(currentLocale === 'en' ? 'Removed from cart.' : 'Produk dihapus dari keranjang.');
  } else {
    cartState.push({
      id: prod.id,
      title: prod.title,
      titleEn: prod.titleEn || prod.title,
      price: prod.price,
      priceNum: parsePriceNum(prod.price),
      priceUsdNum: parseUsdPriceNum(prod.priceUsd) || idrToCleanUsdNum(parsePriceNum(prod.price)),
      stack: prod.stack,
      paymentUrl: prod.paymentUrl,
      usdPaymentUrl: prod.usdPaymentUrl || '#checkout-usd'
    });
    showToast(currentLocale === 'en' ? 'Added to cart!' : 'Ditambahkan ke keranjang!');
    openCartDrawer();
  }
  saveCartToStorage();
};

window.removeCartItemById = function (productId) {
  cartState = cartState.filter((c) => c.id !== productId);
  showToast(currentLocale === 'en' ? 'Item removed from cart.' : 'Item dihapus dari keranjang.');
  saveCartToStorage();
};

function updateCartUI() {
  const badge = document.getElementById('cartCountBadge');
  const listEl = document.getElementById('cartItemsContainer');
  const hintEl = document.getElementById('cartBundleHint');
  const totalEl = document.getElementById('cartTotalPrice');

  if (badge) badge.textContent = String(cartState.length);
  if (!listEl) return;

  if (cartState.length === 0) {
    listEl.innerHTML = currentLocale === 'en'
      ? `
      <div style="text-align:center; padding:48px 16px; color:var(--text-secondary);">
        <div style="font-weight:800; font-size:0.95rem; margin-bottom:4px; color:var(--text-primary);">Your Cart is Empty</div>
        <p style="font-size:0.8rem;">Pick any source code or web app you need with transparent individual pricing.</p>
      </div>
    `
      : `
      <div style="text-align:center; padding:48px 16px; color:var(--text-secondary);">
        <div style="font-weight:800; font-size:0.95rem; margin-bottom:4px; color:var(--text-primary);">Keranjang Anda Masih Kosong</div>
        <p style="font-size:0.8rem;">Pilih source code atau aplikasi yang Anda butuhkan dengan harga satuan transparan.</p>
      </div>
    `;
    if (hintEl) hintEl.textContent = '';
    if (totalEl) totalEl.textContent = currentLocale === 'en' ? '$0' : 'Rp 0';
    return;
  }

  const isEn = currentLocale === 'en';
  listEl.innerHTML = cartState
    .map(
      (item) => {
        const unitUsd = item.priceUsdNum || idrToCleanUsdNum(item.priceNum);
        const dispTitle = (isEn && item.titleEn) ? item.titleEn : item.title;
        const dispPrice = isEn ? formatUsd(unitUsd) : item.price;
        return `
      <div class="cart-item">
        <div>
          <div class="cart-item-title">${dispTitle}</div>
          <div style="font-size:0.74rem; color:var(--text-muted); margin-bottom:4px;">${item.stack}</div>
          <div class="cart-item-price">${dispPrice}</div>
        </div>
        <button type="button" class="close-x" data-act="remove-cart" data-id="${item.id}" title="${isEn ? 'Remove' : 'Hapus'}" aria-label="${isEn ? 'Remove' : 'Hapus'}">×</button>
      </div>
    `;
      }
    )
    .join('');

  const finalTotal = cartState.reduce((acc, item) => acc + (isEn ? (item.priceUsdNum || idrToCleanUsdNum(item.priceNum)) : (item.priceNum || 0)), 0);
  const fmtTotal = isEn ? formatUsd : formatRupiah;

  if (hintEl) {
    hintEl.textContent = isEn
      ? `✓ Transparent pricing (${cartState.length} ${cartState.length === 1 ? 'item' : 'items'}) • .ZIP & license delivered via email`
      : `✓ Harga satuan transparan (${cartState.length} produk) • File .ZIP dikirim via email setelah lunas`;
  }

  if (totalEl) totalEl.textContent = fmtTotal(finalTotal);
}

function openCartDrawer() {
  const backdrop = document.getElementById('cartBackdrop');
  if (backdrop) backdrop.classList.add('open');
}

// ================= 6. INSTANT CHECKOUT MODAL & MONOCHROME QRIS GATEWAY =================
window.openInstantCheckoutById = function (productId) {
  const prod = productsState.find((p) => p.id === productId);
  if (!prod) return;
  const disp = getProdDisplay(prod);
  launchCheckoutGateway({
    title: disp.title,
    price: disp.price,
    paymentUrl: disp.isEn ? (prod.usdPaymentUrl || SITE_CONFIG.usdStoreUrl || '#checkout-usd') : prod.paymentUrl,
    stack: prod.stack,
    isUsd: disp.isEn
  });
};

function buildOrderMailtoUrl(title, price, details) {
  const email = SITE_CONFIG.orderEmail;
  const subject = `Order ${title} (${price})`;
  const body =
    `Halo Admin ${SITE_CONFIG.brandName},\n\n` +
    `Saya ingin membeli:\n` +
    `- Produk: ${title}\n` +
    (details ? `- Rincian: ${details}\n` : '') +
    `- Total Harga: ${price}\n\n` +
    `Mohon info nomor rekening / QRIS untuk pembayaran. Terima kasih.`;
  return `mailto:${email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

function buildGmailComposeUrl(mailtoUrl) {
  const raw = String(mailtoUrl || '');
  const withoutScheme = raw.replace(/^mailto:/i, '');
  const qIdx = withoutScheme.indexOf('?');
  const email = qIdx >= 0 ? withoutScheme.slice(0, qIdx) : withoutScheme;
  const params = new URLSearchParams(qIdx >= 0 ? withoutScheme.slice(qIdx + 1) : '');
  const subject = params.get('subject') || `Order ${SITE_CONFIG.brandName}`;
  const body = params.get('body') || '';
  return `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(email)}&su=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

function launchCheckoutGateway(order) {
  const modal = document.getElementById('checkoutModal');
  const titleEl = document.getElementById('checkoutModalTitle');
  const priceEl = document.getElementById('checkoutModalPrice');
  const iframe = document.getElementById('checkoutIframe');
  const extLink = document.getElementById('checkoutExternalLink');

  const isUsdMode = Boolean(order.isUsd || currentLocale === 'en');
  if (titleEl) titleEl.textContent = (isUsdMode ? 'Order: ' : 'Pemesanan: ') + order.title;
  if (priceEl) priceEl.textContent = isUsdMode && !String(order.price).includes('USD') ? `${order.price} USD` : order.price;

  const isPlaceholder = !order.paymentUrl || order.paymentUrl.startsWith('#') || order.paymentUrl.includes('example.com');
  const isHttpPayLink = Boolean(order.paymentUrl && order.paymentUrl.startsWith('http') && !isPlaceholder);

  if (isUsdMode) {
    const subj = `International Order (${order.price} USD): ${order.title}`;
    const body = `Hello ${SITE_CONFIG.brandName},\n\nI would like to purchase:\n- Product: ${order.title}\n- Total: ${order.price} USD\n\nPlease assist with checkout / .ZIP delivery. Thank you.`;
    const gmailHref = `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(SITE_CONFIG.orderEmail)}&su=${encodeURIComponent(subj)}&body=${encodeURIComponent(body)}`;
    const mailHref = `mailto:${SITE_CONFIG.orderEmail}?subject=${encodeURIComponent(subj)}&body=${encodeURIComponent(body)}`;
    const hasMultiPolar = Array.isArray(order.polarItems) && order.polarItems.length > 1;
    const directPayHref = hasMultiPolar ? (order.polarItems[0].url || SITE_CONFIG.usdStoreUrl) : (isHttpPayLink ? order.paymentUrl : (SITE_CONFIG.usdStoreUrl || gmailHref));
    if (isHttpPayLink && !hasMultiPolar) {
      try { window.open(order.paymentUrl, '_blank', 'noopener'); } catch (e) {}
    }
    if (extLink) {
      extLink.href = directPayHref;
      extLink.textContent = (isHttpPayLink || hasMultiPolar) ? 'Open Polar.sh Checkout ↗' : 'Request USD Payment Link via Gmail ↗';
    }
    if (iframe) {
      iframe.removeAttribute('src');
      iframe.srcdoc = buildGlobalUsdCheckoutHTML({ ...order, gmailHref, mailHref, directPayUrl: isHttpPayLink ? order.paymentUrl : '' });
    }
    if (modal) modal.classList.add('open');
    return;
  }

  const forceEmailMode = SITE_CONFIG.paymentMode === 'email' && !isHttpPayLink;
  const effectiveUrl =
    forceEmailMode
      ? (order.paymentUrl && order.paymentUrl.startsWith('mailto:')
          ? order.paymentUrl
          : buildOrderMailtoUrl(order.title, order.price, order.stack))
      : order.paymentUrl;

  const isMailto = effectiveUrl.startsWith('mailto:');
  if (extLink) {
    const qrisHelpHref = `mailto:${SITE_CONFIG.orderEmail}?subject=${encodeURIComponent('Bantuan Order QRIS: ' + order.title)}`;
    extLink.href = isMailto ? buildGmailComposeUrl(effectiveUrl) : (isHttpPayLink ? effectiveUrl : qrisHelpHref);
    extLink.textContent = isMailto ? 'Buka di Gmail Web ↗' : (isHttpPayLink ? 'Buka Halaman Pembayaran Penuh ↗' : 'Bantuan Order via Email ↗');
  }

  if (iframe) {
    if (!window._ddevCheckoutMsgBound) {
      window._ddevCheckoutMsgBound = true;
      window.addEventListener('message', (ev) => {
        const frameEl = document.getElementById('checkoutIframe');
        const pEl = document.getElementById('checkoutModalPrice');
        if (frameEl && pEl && ev.source === frameEl.contentWindow && ev.data && ev.data.type === 'ddev-qris-price' && ev.data.priceText) {
          pEl.textContent = String(ev.data.priceText);
        }
      });
    }
    if (isMailto) {
      iframe.removeAttribute('src');
      iframe.srcdoc = buildEmailOrderHTML({ ...order, paymentUrl: effectiveUrl });
    } else if (isPlaceholder) {
      iframe.removeAttribute('src');
      iframe.srcdoc = buildBuiltInPaymentGatewayHTML(order);
    } else {
      iframe.removeAttribute('srcdoc');
      iframe.src = effectiveUrl;
    }
  }

  if (modal) modal.classList.add('open');
}

function escAiHtml(str) {
  return String(str || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function buildGlobalUsdCheckoutHTML(order) {
  const esc = escAiHtml;
  return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
  <style>*{box-sizing:border-box;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;}body{margin:0;padding:24px;background:#f8fafc;color:#0f172a;display:flex;align-items:center;justify-content:center;min-height:100vh;}.card{width:100%;max-width:480px;background:#fff;border:1px solid #e2e8f0;border-radius:16px;padding:24px;box-shadow:0 12px 30px rgba(15,23,42,.06);}.badge{display:inline-block;background:#eff6ff;color:#1d4ed8;font-size:12px;font-weight:700;padding:4px 10px;border-radius:999px;margin-bottom:10px;}h2{margin:0 0 6px;font-size:19px;}.price{font-size:24px;font-weight:800;color:#059669;margin-bottom:12px;}.pills{display:flex;flex-wrap:wrap;gap:6px;margin-bottom:16px;}.pill{font-size:12px;font-weight:700;padding:4px 10px;border:1px solid #cbd5e1;border-radius:8px;background:#f8fafc;color:#334155;}.btn{display:block;text-align:center;text-decoration:none;padding:12px 16px;border-radius:10px;font-weight:700;font-size:14px;margin-bottom:10px;}.btn-primary{background:#1d4ed8;color:#fff;}.btn-sec{background:#fff;color:#0f172a;border:1px solid #cbd5e1;}.note{font-size:12px;color:#64748b;line-height:1.5;background:#f1f5f9;padding:12px;border-radius:10px;}</style></head>
  <body><div class="card"><span class="badge">GLOBAL USD CHECKOUT</span><h2>${esc(order.title)}</h2><div class="price">${esc(order.price)} USD</div><div class="pills"><span class="pill">Polar.sh Ready</span><span class="pill">Visa / Mastercard</span><span class="pill">Apple Pay</span><span class="pill">PayPal</span></div>${Array.isArray(order.polarItems) && order.polarItems.length > 1
  ? `${order.polarItems.map((it, idx) => `<a class="btn btn-primary" href="${esc(it.url)}" target="_blank" rel="noopener" style="margin-bottom:8px;text-align:left;display:flex;justify-content:space-between;"><span>${idx + 1}. ${esc(it.title)}</span><strong>${esc(it.price)} ↗</strong></a>`).join('')}<a class="btn btn-sec" href="${esc(order.gmailHref)}" target="_blank" rel="noopener" style="margin-top:4px;">Need Combined Invoice / Help? Email Us</a>`
  : (order.directPayUrl
      ? `<a class="btn btn-primary" href="${esc(order.directPayUrl)}" target="_blank" rel="noopener">Proceed to Polar.sh Secure Checkout ↗</a><a class="btn btn-sec" href="${esc(order.gmailHref)}" target="_blank" rel="noopener">Need Invoice / Custom Help? Email Us</a>`
      : `<a class="btn btn-primary" href="${esc(order.gmailHref)}" target="_blank" rel="noopener">Request USD Checkout Link (Polar.sh / Card / PayPal) ↗</a><a class="btn btn-sec" href="${esc(order.mailHref)}">Open Default Email Client</a>`)}<div class="note">Includes full open-source <code>.ZIP</code> package, documentation guide, and commercial project license delivered to your inbox.</div></div></body></html>`;
}

function buildEmailOrderHTML(order) {
  const raw = String(order.paymentUrl || '');
  const withoutScheme = raw.replace(/^mailto:/i, '');
  const qIdx = withoutScheme.indexOf('?');
  const email = qIdx >= 0 ? withoutScheme.slice(0, qIdx) : withoutScheme;
  const params = new URLSearchParams(qIdx >= 0 ? withoutScheme.slice(qIdx + 1) : '');
  const subject = params.get('subject') || `Order ${order.title}`;
  const body = params.get('body') || `Halo Admin, saya ingin membeli ${order.title} (${order.price}).`;
  const gmailUrl = `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(email)}&su=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
  const esc = escAiHtml;

  return `<!DOCTYPE html>
<html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<style>
  *{box-sizing:border-box;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;}
  body{margin:0;padding:24px;background:#f8fafc;color:#0f172a;display:flex;align-items:center;justify-content:center;min-height:100vh;}
  .card{width:100%;max-width:480px;background:#fff;border:1px solid #e2e8f0;border-radius:16px;padding:24px;box-shadow:0 12px 30px rgba(15,23,42,.06);}
  .badge{display:inline-block;background:#dbeafe;color:#1d4ed8;font-size:12px;font-weight:700;padding:4px 10px;border-radius:999px;margin-bottom:10px;}
  h2{margin:0 0 6px;font-size:19px;}
  .price{font-size:22px;font-weight:800;color:#2563eb;margin-bottom:14px;}
  .box{background:#f1f5f9;border-radius:10px;padding:12px 14px;font-size:13px;line-height:1.5;margin-bottom:16px;}
  .email-row{display:flex;align-items:center;justify-content:space-between;gap:8px;background:#fff;border:1px solid #cbd5e1;border-radius:8px;padding:8px 10px;margin-top:8px;font-weight:700;}
  .copy-btn{border:none;background:#0f172a;color:#fff;border-radius:6px;padding:5px 10px;font-size:12px;cursor:pointer;font-weight:600;}
  .actions{display:flex;flex-direction:column;gap:10px;}
  .btn{display:block;text-align:center;text-decoration:none;padding:12px 16px;border-radius:10px;font-weight:700;font-size:14px;}
  .btn-gmail{background:#ea4335;color:#fff;}
  .btn-mail{background:#2563eb;color:#fff;}
  .note{margin-top:12px;font-size:12px;color:#64748b;text-align:center;}
</style></head>
<body>
  <div class="card">
    <span class="badge">Order Resmi via Email</span>
    <h2>${esc(order.title)}</h2>
    <div class="price">${esc(order.price)}</div>
    <div class="box">
      <div>Kirim email pemesanan ke admin untuk mendapatkan detail pembayaran (Transfer / QRIS) dan file produk ZIP dikirim langsung ke email Anda.</div>
      <div class="email-row">
        <span id="admEmail">${esc(email)}</span>
        <button class="copy-btn" type="button" data-copy-email="${esc(email)}">Salin</button>
      </div>
    </div>
    <div class="actions">
      <a class="btn btn-gmail" href="${esc(gmailUrl)}" target="_blank" rel="noopener">Kirim via Gmail Web</a>
      <a class="btn btn-mail" href="${esc(raw)}">Buka Aplikasi Email (Mailto)</a>
    </div>
    <div class="note">Format pesan &amp; subjek order sudah terisi otomatis.</div>
  </div>
  <script src="${esc(new URL(resolveStoreAssetUrl('checkout-frame.js?v=20261205b'), (typeof window !== 'undefined' && window.location ? window.location.href : 'https://asetkode-store.pages.dev/')).href)}"></script>
</body></html>`;
}

function buildBuiltInPaymentGatewayHTML(order) {
  const esc = escAiHtml;
  const subj = `Konfirmasi Bayar QRIS (${order.price}): ${order.title}`;
  const itemSummaryLine = (Array.isArray(order.items) && order.items.length > 1)
    ? `- Rincian: ${order.stack || order.items.map((x) => x.name).join(', ')}\n`
    : '';
  const baseBody = `Halo Admin ${SITE_CONFIG.brandName},\n\nSaya sudah melakukan pembayaran QRIS untuk:\n- Produk: ${order.title}\n${itemSummaryLine}- Total: ${order.price}\n`;
  const mailHref = `mailto:${SITE_CONFIG.orderEmail}?subject=${encodeURIComponent(subj)}&body=${encodeURIComponent(baseBody + 'Mohon kirimkan file .ZIP ke email ini. Terima kasih!')}`;
  const gmailHref = `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(SITE_CONFIG.orderEmail)}&su=${encodeURIComponent(subj)}&body=${encodeURIComponent(baseBody + 'Mohon kirimkan file .ZIP ke email ini. Terima kasih!')}`;
  const baseOrigin = (typeof window !== 'undefined' && window.location ? window.location.href : 'https://asetkode-store.pages.dev/');
  const qrisAbsUrl = new URL(resolveStoreAssetUrl('qris-ddev-studio.jpg'), baseOrigin).href;
  const frameJsUrl = new URL(resolveStoreAssetUrl('checkout-frame.js?v=20261205b'), baseOrigin).href;
  const gasUrl = String(SITE_CONFIG.gasWebAppUrl || '').trim();
  const basePriceNum = parsePriceNum(order.price);
  const orderItems = Array.isArray(order.items) && order.items.length
    ? order.items
    : [{ id: order.id || 'prod', name: order.title, price: basePriceNum, quantity: 1 }];
  const payloadJson = JSON.stringify({
    gasUrl: gasUrl,
    orderTitle: order.title,
    orderItems: orderItems,
    baseBody: baseBody,
    orderEmailTo: SITE_CONFIG.orderEmail,
    subj: subj
  }).replace(/</g, '\\u003c');

  return `<!DOCTYPE html>
    <html lang="id">
    <head>
      <meta charset="UTF-8" />
      <meta name="viewport" content="width=device-width, initial-scale=1.0" />
      <link href="https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@600;700&family=Plus+Jakarta+Sans:wght@500;600;700;800&display=swap" rel="stylesheet" />
      <style>
        * { box-sizing: border-box; margin: 0; padding: 0; font-family: 'Plus Jakarta Sans', sans-serif; }
        body { background: #fafafa; color: #09090b; padding: 12px; }
        .card { max-width: 480px; margin: 0 auto; background: #fff; border: 1px solid #e4e4e7; border-radius: 16px; padding: 16px 18px; box-shadow: 0 10px 25px rgba(0,0,0,0.06); text-align: center; }
        .badge { display: inline-block; background: #dcfce7; color: #166534; font-size: 10.5px; font-weight: 800; padding: 3px 9px; border-radius: 99px; margin-bottom: 8px; font-family: 'JetBrains Mono', monospace; }
        .title { font-size: 14.5px; font-weight: 800; margin-bottom: 3px; }
        .price { font-size: 20px; font-weight: 800; color: #059669; margin-bottom: 10px; font-family: 'JetBrains Mono', monospace; }
        .qris-box { display: inline-block; border: 1px solid #d4d4d8; border-radius: 10px; padding: 6px; background: #fff; margin-bottom: 6px; }
        .qris-box img { max-width: 168px; max-height: 225px; width: auto; height: auto; display: block; border-radius: 6px; }
        .qris-merchant { font-size: 11px; color: #3f3f46; background: #f4f4f5; border: 1px solid #e4e4e7; border-radius: 8px; padding: 5px 8px; margin-bottom: 9px; line-height: 1.4; }
        input { width: 100%; padding: 10px 13px; border: 1px solid #d4d4d8; border-radius: 9px; font-size: 13.5px; margin-bottom: 10px; outline: none; }
        input:focus { border-color: #1d4ed8; }
        .btn { display: block; width: 100%; background: #1d4ed8; color: #fff; text-decoration: none; border: none; padding: 11px 12px; border-radius: 9px; font-size: 13.5px; font-weight: 800; cursor: pointer; margin-bottom: 7px; }
        .btn-dark { background: #09090b; }
        .btn-sec { display: block; width: 100%; background: #fff; color: #09090b; text-decoration: none; border: 1px solid #cbd5e1; padding: 10px; border-radius: 9px; font-size: 13px; font-weight: 700; margin-bottom: 10px; cursor: pointer; }
        .note { font-size: 11.5px; color: #52525b; background: #f4f4f5; padding: 8px 10px; border-radius: 9px; line-height: 1.45; }
        .alert { font-size: 11.5px; color: #92400e; background: #fef3c7; border: 1px solid #fde68a; padding: 8px 10px; border-radius: 9px; margin-bottom: 8px; display: none; text-align: left; }
        .dl-btn { display: block; width: 100%; background: #059669; color: #fff; padding: 11px; border-radius: 9px; text-decoration: none; font-weight: 800; font-size: 13.5px; margin-bottom: 8px; }
        .exact-box { background: #ecfdf5; border: 1.5px solid #6ee7b7; border-radius: 10px; padding: 9px 11px; margin-bottom: 8px; display: none; }
        .exact-top { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-bottom: 4px; font-size: 10.5px; font-weight: 700; color: #065f46; }
        .exact-row { display: flex; align-items: center; justify-content: center; gap: 8px; flex-wrap: wrap; }
        .exact-amt { font-size: 22px; font-weight: 800; color: #047857; font-family: 'JetBrains Mono', monospace; }
        .copy-amt-btn { background: #047857; color: #fff; border: none; padding: 4px 9px; border-radius: 7px; font-size: 11px; font-weight: 700; cursor: pointer; }
        .exact-sub { font-size: 11px; color: #065f46; margin-top: 3px; }
        .wait-pill { font-size: 11.5px; color: #1e40af; background: #eff6ff; border: 1px solid #bfdbfe; padding: 8px 10px; border-radius: 9px; line-height: 1.45; margin-bottom: 7px; display: none; text-align: left; }
        .btn-green { background: #059669; }
      </style>
    </head>
    <body>
      <div class="card">
        <div id="stepMayarForm">
          <span class="badge">CHECKOUT INDONESIA • QRIS / MAYAR</span>
          <div class="title">${esc(order.title)}</div>
          <div class="price">${esc(order.price)}</div>
          <form id="mayarInitForm">
            <input type="text" id="custName" aria-label="Nama Lengkap" autocomplete="name" placeholder="Nama Lengkap Anda" required />
            <input type="email" id="custEmail" aria-label="Email aktif penerima file ZIP" autocomplete="email" inputmode="email" placeholder="Email aktif penerima file (.ZIP)" required />
            <button type="submit" class="btn" id="mayarCreateBtn">Lanjut Pembayaran QRIS / Instan →</button>
          </form>
          <div class="note">Pembayaran 100% lewat web. File <code>.ZIP</code> + panduan instalasi langsung dikirim ke email Anda &amp; tampil di halaman ini.</div>
        </div>

        <div id="stepMayarWait" style="display:none;">
          <span class="badge">INVOICE MAYAR AKTIF</span>
          <div class="title" id="waitOrderLabel">Menunggu Pembayaran</div>
          <div class="price">${esc(order.price)}</div>
          <a href="#" id="mayarPayAnchor" class="btn" target="_blank" rel="noopener">Buka Halaman Bayar Mayar ↗</a>
          <div class="note" id="waitStatusNote">Sedang memantau status pembayaran otomatis setiap 5 detik... Begitu lunas, tombol unduh <code>.ZIP</code> langsung muncul di sini.</div>
        </div>

        <div id="stepQrisFallback" style="display:none;">
          <span class="badge">PEMBAYARAN QRIS • SEMUA BANK &amp; E-WALLET</span>
          <div class="title">${esc(order.title)}</div>
          <div id="qrisDefaultPrice" class="price">${esc(order.price)}</div>
          <div id="qrisExactBox" class="exact-box">
            <div class="exact-top">
              <span id="qrisOrderBadge">Order ID: -</span>
              <span>KODE UNIK OTOMATIS</span>
            </div>
            <div class="exact-row">
              <span id="qrisExactPrice" class="exact-amt">${esc(order.price)}</span>
              <button type="button" id="copyExactAmtBtn" class="copy-amt-btn" data-copy-amt="">Salin Nominal</button>
            </div>
            <div id="qrisBreakdown" class="exact-sub">Bayar persis sampai 3 digit terakhir agar mudah terverifikasi.</div>
          </div>
          <div id="qrisReasonAlert" class="alert"></div>
          <div class="qris-box">
            <img src="${esc(qrisAbsUrl)}" alt="QRIS Resmi Ddev Kit — Ddev Studio, Service" width="168" height="225" />
          </div>
          <div class="qris-merchant">
            Merchant QRIS resmi <strong>Ddev Kit</strong>: <strong>Ddev Studio, Service</strong> &bull; NMID <code>ID1026643644580</code>
          </div>
          <div id="qrisWebConfirmWrap" style="display:none;">
            <button type="button" id="qrisConfirmPaidBtn" class="btn btn-green">✓ Saya Sudah Bayar QRIS</button>
            <div id="qrisWaitBox" class="wait-pill"></div>
          </div>
          <div id="qrisEmailFallbackWrap">
            <input type="email" id="buyerEmail" aria-label="Email penerima file ZIP" autocomplete="email" inputmode="email" placeholder="Masukkan Email penerima file (.ZIP) Anda" />
            <a id="qrisGmailBtn" class="btn btn-dark" href="${esc(gmailHref)}" target="_blank" rel="noopener">Sudah Scan Bayar? Konfirmasi via Gmail ↗</a>
            <a class="btn-sec" href="${esc(mailHref)}">Buka Aplikasi Email Lain</a>
          </div>
          <div class="note">
            Scan via DANA, GoPay, OVO, ShopeePay, atau m-Banking tepat <strong>sampai 3 digit terakhir</strong>. Verifikasi &plusmn;5&ndash;15 menit (08.00&ndash;22.00 WIB); link <code>.ZIP</code> tetap otomatis dikirim ke email Anda meski halaman ditutup.
          </div>
        </div>

        <div id="stepPaidSuccess" style="display:none;">
          <span class="badge">✓ PEMBAYARAN LUNAS</span>
          <div class="title">Terima Kasih! Paket .ZIP Anda Siap Diunduh</div>
          <div id="paidLinksWrap" style="margin:14px 0;"></div>
          <div class="note">Salinan link download juga otomatis dikirim ke email Anda.</div>
        </div>
      </div>
      <script type="application/json" id="checkoutPayload">${payloadJson}</script>
      <script src="${esc(frameJsUrl)}"></script>
    </body>
    </html>`;
}

// ================= 8. MODAL, THEME & TOOLBAR EVENTS =================
let lastModalFocusEl = null;

function initModalFocusRestore() {
  document.querySelectorAll('.backdrop').forEach((bd) => {
    new MutationObserver(() => {
      if (bd.classList.contains('open')) {
        if (document.activeElement && !bd.contains(document.activeElement)) {
          lastModalFocusEl = document.activeElement;
        }
        const closeBtn = bd.querySelector('.close-x');
        if (closeBtn) setTimeout(() => closeBtn.focus(), 10);
      }
    }).observe(bd, { attributes: true, attributeFilter: ['class'] });
  });
}

window.closeModal = function (id) {
  const el = document.getElementById(id);
  const wasOpen = el && el.classList.contains('open');
  if (el) el.classList.remove('open');
  if (id === 'checkoutModal') {
    const iframe = document.getElementById('checkoutIframe');
    if (iframe) {
      iframe.src = 'about:blank';
      iframe.removeAttribute('srcdoc');
    }
  }
  if (wasOpen && lastModalFocusEl && typeof lastModalFocusEl.focus === 'function') {
    const target = lastModalFocusEl;
    lastModalFocusEl = null;
    setTimeout(() => target.focus(), 10);
  }
};

function syncThemeBtnTitle() {
  const btn = document.getElementById('themeBtn');
  if (!btn) return;
  const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
  const isEn = currentLocale === 'en';
  btn.setAttribute('title', isDark
    ? (isEn ? 'Switch to Light Mode' : 'Ganti ke Mode Terang')
    : (isEn ? 'Switch to Dark Mode' : 'Ganti ke Mode Gelap'));
}

function initThemeToggle() {
  const saved = localStorage.getItem(STORAGE_THEME_KEY) || 'light';
  document.documentElement.setAttribute('data-theme', saved);
  syncThemeBtnTitle();

  const btn = document.getElementById('themeBtn');
  if (btn) {
    btn.addEventListener('click', () => {
      const current = document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light';
      const next = current === 'dark' ? 'light' : 'dark';
      document.documentElement.setAttribute('data-theme', next);
      localStorage.setItem(STORAGE_THEME_KEY, next);
      syncThemeBtnTitle();
    });
  }
}

function showToast(message) {
  const stack = document.getElementById('toastStack');
  if (!stack) return;
  const el = document.createElement('div');
  el.className = 'toast-item';
  el.textContent = message;
  stack.appendChild(el);
  setTimeout(() => {
    el.style.opacity = '0';
    el.style.transition = 'opacity 0.2s ease';
    setTimeout(() => el.remove(), 220);
  }, 2400);
}

function applySiteBranding() {
  document.querySelectorAll('[data-brand-name]').forEach((el) => {
    el.textContent = SITE_CONFIG.brandName;
  });
  document.querySelectorAll('[data-brand-badge]').forEach((el) => {
    el.textContent = SITE_CONFIG.brandBadge;
  });
  document.querySelectorAll('[data-order-email]').forEach((el) => {
    el.textContent = SITE_CONFIG.orderEmail;
  });
  document.querySelectorAll('[data-order-mailto]').forEach((el) => {
    el.setAttribute('href', `mailto:${SITE_CONFIG.orderEmail}`);
  });
  document.querySelectorAll('[data-blogger-link]').forEach((el) => {
    el.setAttribute('href', SITE_CONFIG.bloggerOrigin + '/');
  });
  const yearEl = document.getElementById('footerYear');
  if (yearEl) yearEl.textContent = String(new Date().getFullYear());
}

function initFaqAccordion() {
  initModalFocusRestore();
  document.querySelectorAll('#faqList .faq-q').forEach((btn) => {
    const item = btn.closest('.faq-item');
    btn.setAttribute('aria-expanded', item && item.classList.contains('open') ? 'true' : 'false');
    btn.addEventListener('click', () => {
      if (!item) return;
      const wasOpen = item.classList.contains('open');
      document.querySelectorAll('#faqList .faq-item').forEach((el) => {
        el.classList.remove('open');
        const qBtn = el.querySelector('.faq-q');
        if (qBtn) qBtn.setAttribute('aria-expanded', 'false');
      });
      if (!wasOpen) {
        item.classList.add('open');
        btn.setAttribute('aria-expanded', 'true');
      }
    });
  });
}

window.openLegalModal = function (type) {
  const modal = document.getElementById('detailModal');
  const titleEl = document.getElementById('detailModalTitle');
  const bodyEl = document.getElementById('detailModalBody');
  if (!modal || !titleEl || !bodyEl) return;

  const isEn = currentLocale === 'en';
  const docs = isEn ? {
    about: {
      title: `About ${SITE_CONFIG.brandName}`,
      html: `
        <h3 style="margin-bottom:10px;">Production-Ready Web Apps &amp; Source Code Templates</h3>
        <p style="margin-bottom:12px;color:var(--text-secondary);"><strong>${SITE_CONFIG.brandName}</strong> builds ready-to-launch web applications, POS &amp; business software, Python automation scripts, and modern UI templates for businesses, freelancers, and developers.</p>
        <p style="margin-bottom:12px;color:var(--text-secondary);">Every product in our catalog is pre-tested and paired with an <strong>Interactive Live Demo</strong> right in your browser before purchase.</p>
        <p style="color:var(--text-secondary);">Official contact &amp; customer support: <strong>${SITE_CONFIG.orderEmail}</strong></p>
      `
    },
    terms: {
      title: 'Terms, Conditions & Product License',
      html: `
        <h3 style="margin-bottom:10px;">Personal &amp; Commercial License Terms</h3>
        <ul style="padding-left:18px;display:flex;flex-direction:column;gap:8px;color:var(--text-secondary);">
          <li>You receive <strong>100% Open Unencrypted Source Code</strong> with documentation and setup guides.</li>
          <li>Free to modify and deploy for personal apps, internal business operations, and unlimited commercial client websites.</li>
          <li><strong>Not permitted:</strong> Reselling, redistributing, or publishing the raw source template as a competing starter kit or template marketplace product.</li>
          <li>One-time purchase with zero recurring subscription fees.</li>
        </ul>
      `
    },
    refund: {
      title: 'Refund Policy & File Guarantee',
      html: `
        <h3 style="margin-bottom:10px;">Digital Goods Policy</h3>
        <ul style="padding-left:18px;display:flex;flex-direction:column;gap:8px;color:var(--text-secondary);">
          <li>Because products are instant downloadable digital source code bundles (<code>.ZIP</code>), delivered orders are generally final (non-refundable).</li>
          <li>Please test the <strong>Interactive Live Demo</strong> prior to checkout to make sure the app meets your project requirements.</li>
          <li><strong>File &amp; Support Guarantee:</strong> If your <code>.ZIP</code> archive is corrupted or you experience initial setup issues, we will re-send your bundle and assist directly via <strong>${SITE_CONFIG.orderEmail}</strong>.</li>
        </ul>
      `
    }
  } : {
    about: {
      title: `Tentang ${SITE_CONFIG.brandName}`,
      html: `
        <h3 style="margin-bottom:10px;">Solusi Produk Digital &amp; Source Code Siap Pakai</h3>
        <p style="margin-bottom:12px;color:var(--text-secondary);"><strong>${SITE_CONFIG.brandName}</strong> menyediakan berbagai aplikasi web, program bisnis (Kasir POS &amp; Antrian), serta template desain web modern yang siap pakai untuk UMKM, freelancer, dan developer.</p>
        <p style="margin-bottom:12px;color:var(--text-secondary);">Setiap produk yang tampil di katalog kami telah melalui uji coba dan dilengkapi <strong>Interactive Live Demo</strong> sehingga Anda dapat melihat kualitasnya sebelum membeli.</p>
        <p style="color:var(--text-secondary);">Kontak resmi &amp; dukungan pelanggan: <strong>${SITE_CONFIG.orderEmail}</strong></p>
      `
    },
    terms: {
      title: 'Syarat, Ketentuan & Lisensi Produk',
      html: `
        <h3 style="margin-bottom:10px;">Ketentuan Lisensi Personal &amp; Komersial</h3>
        <ul style="padding-left:18px;display:flex;flex-direction:column;gap:8px;color:var(--text-secondary);">
          <li>Pembeli mendapatkan <strong>100% Full Source Code terbuka</strong> tanpa enkripsi beserta panduan penggunaan.</li>
          <li>Anda bebas menggunakan dan memodifikasi source code untuk kebutuhan pribadi, bisnis sendiri, maupun proyek klien komersial.</li>
          <li><strong>Dilarang</strong> menjual ulang, membagikan gratis secara publik, atau mendistribusikan file mentah produk ini sebagai produk template/source code saingan.</li>
          <li>Pembayaran bersifat 1 kali bayar (tanpa biaya langganan bulanan).</li>
        </ul>
      `
    },
    refund: {
      title: 'Kebijakan Pengembalian Dana (Refund) & Bantuan',
      html: `
        <h3 style="margin-bottom:10px;">Kebijakan Produk Digital</h3>
        <ul style="padding-left:18px;display:flex;flex-direction:column;gap:8px;color:var(--text-secondary);">
          <li>Karena produk berupa file digital (source code <code>.ZIP</code>) yang tidak dapat ditarik kembali setelah dikirim, pembelian yang sudah dikirim bersifat final (non-refundable).</li>
          <li>Silakan uji coba <strong>Live Demo</strong> terlebih dahulu sebelum melakukan pemesanan agar yakin sesuai kebutuhan Anda.</li>
          <li><strong>Garansi File &amp; Dukungan:</strong> Jika file <code>.ZIP</code> rusak/korup atau terdapat kendala saat instalasi awal mengikuti panduan, tim kami akan mengirimkan ulang file dan membantu via email <strong>${SITE_CONFIG.orderEmail}</strong>.</li>
        </ul>
      `
    }
  };

  const doc = docs[type] || docs.about;
  titleEl.textContent = doc.title;
  bodyEl.innerHTML = `<div style="font-size:0.92rem;line-height:1.7;">${doc.html}</div>`;
  modal.classList.add('open');
};

function setLocalizedInner(el, isEn, enHtml) {
  if (!el) return;
  if (!el.dataset.idHtml) el.dataset.idHtml = el.innerHTML;
  el.innerHTML = isEn ? enHtml : el.dataset.idHtml;
}

function applyStorefrontLocaleUI() {
  const isEn = currentLocale === 'en';
  document.documentElement.lang = isEn ? 'en' : 'id';
  const flagEl = document.getElementById('langCurrencyFlag');
  const lblEl = document.getElementById('langCurrencyLabel');
  if (flagEl) flagEl.textContent = isEn ? '🇺🇸' : '🇮🇩';
  if (lblEl) lblEl.textContent = isEn ? 'USD' : 'IDR';

  setLocalizedInner(
    document.querySelector('.promo-ribbon-inner'),
    isEn,
    '<span class="promo-pill">PROMO</span><span>Save up to <strong>50%</strong> per app • One-Time USD Payment via Polar.sh</span>'
  );

  const searchInput = document.getElementById('searchInput');
  if (searchInput) searchInput.placeholder = isEn ? 'Search POS, travel, PHP, Python...' : 'Cari kasir, travel, python...';

  const navCatalog = document.querySelector('.nav-menu a[href="#katalog"]');
  if (navCatalog) navCatalog.textContent = isEn ? 'Catalog' : 'Katalog';
  const navOrder = document.querySelector('.nav-menu a[href="#cara-order"]');
  if (navOrder) navOrder.textContent = isEn ? 'How to Buy' : 'Cara Order';
  const navFree = document.querySelector('.nav-menu a[href*="free/"]');
  if (navFree) {
    const freeLbl = navFree.querySelector('.nav-free-text');
    if (freeLbl) freeLbl.textContent = isEn ? 'Free' : 'Gratis';
    else navFree.textContent = isEn ? 'Free' : 'Gratis';
    navFree.setAttribute('href', resolveStoreAssetUrl('free/') + (isEn ? '?lang=en' : ''));
  }

  const cartSpan = document.querySelector('#openCartBtn span:not(.cart-count-pill)');
  if (cartSpan) cartSpan.textContent = isEn ? 'Cart' : 'Keranjang';

  const appCount = Array.isArray(SITE_CONFIG.readyIds) ? SITE_CONFIG.readyIds.length : 0;
  const heroStatusText = document.getElementById('heroStatusText');
  if (heroStatusText) {
    heroStatusText.textContent = appCount === 0
      ? (isEn ? 'Rebuilt from Scratch • Zero AI-Slop • Tested Craft' : 'Dibangun Ulang dari Nol • Zero AI-Slop • Kualitas Teruji')
      : (isEn ? 'Try Live Demo in Browser • Instant Polar.sh Card / PayPal + .ZIP' : 'Coba Live Demo • Checkout QRIS & Kirim .ZIP Otomatis');
  }

  setLocalizedInner(
    document.querySelector('.hero-title'),
    isEn,
    'Production Web Apps &amp; Templates <span class="hero-accent">Ready to Ship</span>'
  );
  setLocalizedInner(
    document.querySelector('.hero-desc'),
    isEn,
    appCount === 0
      ? 'Catalog is being rebuilt cleanly from <strong>Product #1</strong> with strict UI/UX standards and verified bug-free functionality.'
      : 'Test every <strong>interactive Live Demo</strong> directly in your browser. 100% unencrypted source code, pay once with zero subscriptions, and download the complete <code>.ZIP</code> package.'
  );
  const heroCatalogCta = document.querySelector('.hero-cta-row a[href="#katalog"]');
  if (heroCatalogCta) heroCatalogCta.textContent = isEn ? (appCount === 0 ? 'View Catalog →' : 'Browse All Products →') : (appCount === 0 ? 'Lihat Katalog →' : 'Lihat Semua Produk →');
  const heroFreeCta = document.querySelector('.hero-cta-row a[href*="free/"]');
  if (heroFreeCta) {
    const heroFreeTxt = heroFreeCta.querySelector('.hero-free-text');
    if (heroFreeTxt) heroFreeTxt.textContent = isEn ? 'Free Products (MIT)' : 'Produk Gratis (MIT)';
    heroFreeCta.setAttribute('href', resolveStoreAssetUrl('free/') + (isEn ? '?lang=en' : ''));
  }
  const heroOrderCta = document.querySelector('.hero-cta-row a[href="#cara-order"]');
  if (heroOrderCta) heroOrderCta.textContent = isEn ? 'How to Buy →' : 'Cara Order →';

  const openPill = document.getElementById('catalogOpenPill');
  const co1 = document.getElementById('coStat1');
  const coP = document.getElementById('coStatPriceNum');
  const co2 = document.getElementById('coStat2');
  const co3 = document.getElementById('coStat3');
  const coFreeLink = document.getElementById('coStatFreeLink');
  if (openPill) {
    openPill.textContent = appCount === 0
      ? (isEn ? 'NEW CATALOG • PRODUCT #1 SOON' : 'KATALOG BARU • PRODUK #1 SEGERA HADIR')
      : (isEn ? ('OFFICIAL CATALOG • ' + appCount + ' PRO APPS') : ('KATALOG RESMI • ' + appCount + ' APLIKASI PRO'));
  }
  if (co1) co1.textContent = isEn ? 'Ready-to-Run Apps' : 'Aplikasi Siap Pakai';
  if (coP) coP.textContent = isEn ? '$7+ USD' : 'Rp 39rb+';
  if (co2) co2.textContent = isEn ? 'One-Time License' : 'Sekali Bayar Selamanya';
  if (co3) co3.textContent = isEn ? 'Try MIT Free Tools →' : 'Coba Versi MIT Gratis →';
  if (coFreeLink) coFreeLink.setAttribute('href', resolveStoreAssetUrl('free/') + (isEn ? '?lang=en' : ''));

  const filterAllChip = document.querySelector('#filterBar [data-cat="all"]');
  if (filterAllChip) filterAllChip.textContent = isEn ? 'All Products' : 'Semua Karya';
  const filterDesignChip = document.querySelector('#filterBar [data-cat="Desain Web"]');
  if (filterDesignChip) filterDesignChip.textContent = isEn ? 'Web Design' : 'Desain Web';
  const filterTplChip = document.querySelector('#filterBar [data-cat="Template"]');
  if (filterTplChip) filterTplChip.textContent = isEn ? 'Templates / UI' : 'Template / UI';

  const sortLbl = document.querySelector('label[for="sortSelect"]');
  if (sortLbl) sortLbl.textContent = isEn ? 'Sort:' : 'Urutkan:';
  const sortOpts = document.querySelectorAll('#sortSelect option');
  if (sortOpts[0]) sortOpts[0].textContent = isEn ? 'Newest' : 'Terbaru';
  if (sortOpts[1]) sortOpts[1].textContent = isEn ? 'Lowest Price' : 'Harga Terendah';
  if (sortOpts[2]) sortOpts[2].textContent = isEn ? 'Highest Price' : 'Harga Tertinggi';
  if (sortOpts[3]) sortOpts[3].textContent = isEn ? 'Biggest Discount' : 'Diskon Terbesar';

  setLocalizedInner(
    document.getElementById('keunggulan'),
    isEn,
    '<div class="section-header"><h2>Why Ddev Kit?</h2></div><div class="bento-grid">' +
    '<div class="bento-box"><div style="font-family:var(--font-mono); font-size:0.74rem; font-weight:800; margin-bottom:6px; color:var(--text-muted);">01 / LIVE DEMO</div><h3 style="font-size:0.96rem; font-weight:800; margin-bottom:4px;">Test Before Buying</h3><p style="font-size:0.83rem; color:var(--text-secondary);">Preview Desktop &amp; Mobile workflows live in browser.</p></div>' +
    '<div class="bento-box"><div style="font-family:var(--font-mono); font-size:0.74rem; font-weight:800; margin-bottom:6px; color:var(--text-muted);">02 / PAY PER APP</div><h3 style="font-size:0.96rem; font-weight:800; margin-bottom:4px;">Transparent Individual Pricing</h3><p style="font-size:0.83rem; color:var(--text-secondary);">Buy only the tools you need from $7 USD with lifetime access.</p></div>' +
    '<div class="bento-box"><div style="font-family:var(--font-mono); font-size:0.74rem; font-weight:800; margin-bottom:6px; color:var(--text-muted);">03 / UNLOCKED .ZIP</div><h3 style="font-size:0.96rem; font-weight:800; margin-bottom:4px;">100% Open &amp; Licensed</h3><p style="font-size:0.83rem; color:var(--text-secondary);">No obfuscation, includes sample data &amp; commercial rights.</p></div></div>'
  );

  setLocalizedInner(
    document.getElementById('cara-order'),
    isEn,
    '<div class="section-header"><h2>How to Buy in 3 Steps</h2></div><div class="steps-grid">' +
    '<div class="step-card"><span class="step-num">01</span><h3>Try Demo &amp; Pick</h3><p>Test any <strong>Live Demo</strong>, then click <strong>Buy Now</strong> or add to Cart.</p></div>' +
    '<div class="step-card"><span class="step-num">02</span><h3>Pay via Polar.sh</h3><p>Fast USD checkout with Visa, Mastercard, or Apple Pay.</p></div>' +
    '<div class="step-card"><span class="step-num">03</span><h3>Get .ZIP Package</h3><p>Full source code &amp; setup guide delivered to your email.</p></div></div>'
  );

  setLocalizedInner(
    document.querySelector('#faq .section-header'),
    isEn,
    '<span class="brand-badge" style="font-size:0.72rem; padding:4px 12px;">FAQ</span><h2>Frequently Asked Questions</h2>'
  );
  const faqQs = document.querySelectorAll('#faqList .faq-q span:first-child');
  const faqAs = document.querySelectorAll('#faqList .faq-a');
  if (faqQs[0]) setLocalizedInner(faqQs[0], isEn, 'Is the source code 100% open and editable?');
  if (faqAs[0]) setLocalizedInner(faqAs[0], isEn, 'Yes. Every package ships as unencrypted open source code without obfuscators or license keys, ready to customize for personal or client projects.');
  if (faqQs[1]) setLocalizedInner(faqQs[1], isEn, 'Can non-developers run these web apps easily?');
  if (faqAs[1]) setLocalizedInner(faqAs[1], isEn, 'Absolutely. Flagship tools like POS Cashier, Invoice Pro, Laundry POS, and Booking Manager are Zero-Config browser apps that run offline or host free on Cloudflare Pages.');
  if (faqQs[2]) setLocalizedInner(faqQs[2], isEn, 'How do I pay in USD and receive my .ZIP files?');
  if (faqAs[2]) setLocalizedInner(faqAs[2], isEn, 'Click <strong>Buy</strong> or checkout from your Cart. Pay securely via global checkout (Polar.sh / Card / Apple Pay) — your <code>.ZIP</code> package is sent automatically to your email (support: <strong data-order-email>dekamayooo@gmail.com</strong>).');
  if (faqQs[3]) setLocalizedInner(faqQs[3], isEn, 'Are there any monthly or annual fees?');
  if (faqAs[3]) setLocalizedInner(faqAs[3], isEn, 'Never. You pay <strong>once</strong> for lifetime source code access and commercial usage rights.');

  setLocalizedInner(
    document.querySelector('.site-footer .footer-grid > div:nth-child(1) p'),
    isEn,
    'Production-ready web apps, automation scripts, Blogger XML themes, and UI kits crafted to ship business &amp; developer projects faster.'
  );
  setLocalizedInner(document.querySelector('.site-footer .footer-grid > div:nth-child(2) h3, .site-footer .footer-grid > div:nth-child(2) h4'), isEn, 'Quick Links');
  const fLinks1 = document.querySelectorAll('.site-footer .footer-grid > div:nth-child(2) a');
  if (fLinks1[0]) fLinks1[0].textContent = isEn ? 'Product Catalog' : 'Katalog Produk';
  if (fLinks1[1]) fLinks1[1].textContent = isEn ? 'Why Ddev Kit' : 'Keunggulan Toko';
  if (fLinks1[2]) fLinks1[2].textContent = isEn ? 'How to Order' : 'Cara Pemesanan';
  if (fLinks1[3]) fLinks1[3].textContent = 'FAQ';
  if (fLinks1[4] && fLinks1[4].hasAttribute('data-blogger-link')) {
    fLinks1[4].textContent = isEn ? 'Blog & Articles ↗' : 'Blog & Artikel ↗';
  }
  setLocalizedInner(document.querySelector('.site-footer .footer-grid > div:nth-child(3) h3, .site-footer .footer-grid > div:nth-child(3) h4'), isEn, 'Contact & Legal');
  const fLinks2 = document.querySelectorAll('.site-footer .footer-grid > div:nth-child(3) a');
  if (fLinks2[1]) fLinks2[1].textContent = isEn ? 'About Us' : 'Tentang Kami';
  if (fLinks2[2]) fLinks2[2].textContent = isEn ? 'Terms & Commercial License' : 'Syarat, Ketentuan & Lisensi';
  if (fLinks2[3]) fLinks2[3].textContent = isEn ? 'Refund Policy & Support' : 'Kebijakan Refund & Bantuan';

  const cartDrawerTitle = document.querySelector('#cartBackdrop .modal-top-title');
  if (cartDrawerTitle) cartDrawerTitle.textContent = isEn ? 'Your Shopping Cart' : 'Keranjang Belanja Anda';
  const cartTotalLbl = document.querySelector('#cartBackdrop .cart-footer > div:nth-child(2) > span:first-child');
  if (cartTotalLbl) cartTotalLbl.textContent = isEn ? 'Total Payment:' : 'Total Pembayaran:';
  const checkoutCartBtn = document.getElementById('checkoutCartBtn');
  if (checkoutCartBtn) checkoutCartBtn.textContent = isEn ? '⚡ Global Checkout (USD / Card / PayPal)' : '⚡ Checkout Sekarang (Mayar / QRIS)';
  const checkoutNotice = document.getElementById('checkoutModalNotice');
  setLocalizedInner(checkoutNotice, isEn, 'Your <code>.ZIP</code> package &amp; setup guide will be sent via email after payment');
  const checkoutNewTabSpan = document.querySelector('#checkoutModal .modal-window > .modal-top:last-child span');
  setLocalizedInner(checkoutNewTabSpan, isEn, 'Need fullscreen or open in a new tab?');
  const footerRight = document.querySelector('.footer-bottom > div:last-child');
  setLocalizedInner(footerRight, isEn, '100% Open Source Code • One-Time Payment');

  const savedFilterBtn = document.getElementById('savedFilterBtn');
  if (savedFilterBtn) {
    const cnt = wishlistState.length;
    savedFilterBtn.innerHTML = isEn
      ? `♥ Saved (<span id="savedCountNum">${cnt}</span>)`
      : `♥ Disimpan (<span id="savedCountNum">${cnt}</span>)`;
  }
  const customBanner = document.getElementById('customOrderSection');
  if (customBanner) {
    const h3 = customBanner.querySelector('h3');
    const p = customBanner.querySelector('p');
    const a = document.getElementById('customOrderBtn');
    if (h3) h3.textContent = isEn ? 'Need Custom Software or Tailored Features?' : 'Butuh Custom Program atau Modifikasi Fitur Khusus?';
    if (p) p.textContent = isEn
      ? 'Our team can customize branding, integrate APIs, or build bespoke web systems for your business.'
      : 'Tim Ddev Kit siap bantu penyesuaian logo, domain, atau pembuatan sistem web khusus bisnis Anda.';
    if (a) {
      const txtEl = a.querySelector('.custom-order-text');
      if (txtEl) txtEl.textContent = isEn ? 'Request Custom Project' : 'Konsultasi Custom Project';
      else a.textContent = isEn ? 'Request Custom Project' : 'Konsultasi Custom Project';
    }
  }
  const bttBtn = document.getElementById('backToTopBtn');
  if (bttBtn) {
    bttBtn.title = isEn ? 'Back to Top' : 'Kembali ke Atas';
    bttBtn.setAttribute('aria-label', bttBtn.title);
  }

  const aiLauncherLbl = document.getElementById('aiLauncherLabel');
  if (aiLauncherLbl) aiLauncherLbl.textContent = isEn ? 'AI Assistant' : 'Asisten AI';
  const aiHeadTitle = document.getElementById('aiHeadTitle');
  if (aiHeadTitle) aiHeadTitle.textContent = isEn ? 'Ddev Kit AI Assistant' : 'Asisten AI Ddev Kit';
  const aiHeadSub = document.getElementById('aiHeadSub');
  if (aiHeadSub) aiHeadSub.textContent = isEn ? 'Product Finder, Live Demos & USD Checkout' : 'Bantu Pilih Produk, Demo & Cara Bayar';
  const aiIn = document.getElementById('aiChatInput');
  if (aiIn) aiIn.placeholder = isEn ? 'Ask about apps, live demos, USD checkout, or license...' : 'Tanya produk, live demo, Order ID (DDV-...), atau cara bayar...';
  const aiSendBtn = document.getElementById('aiChatSendBtn');
  if (aiSendBtn) aiSendBtn.textContent = isEn ? 'Send' : 'Kirim';
  const chipLabelsId = ['💳 Cara Bayar', '📦 Rekomendasi', '💰 Daftar Harga'];
  const chipLabelsEn = ['💳 How to Pay', '📦 Best Apps', '💰 Price Range'];
  document.querySelectorAll('.js-ai-chip').forEach((chip, idx) => {
    chip.textContent = isEn ? (chipLabelsEn[idx] || chip.textContent) : (chipLabelsId[idx] || chip.textContent);
  });

  const statusEl = document.getElementById('catalogStatusText');
  if (statusEl) {
    const readyCount = getReadyCatalogBase().length;
    if (readyCount === 0) {
      statusEl.textContent = isEn ? 'Clean catalog — Product #1 launching soon' : 'Katalog bersih — Produk #1 segera dirilis';
    } else if (isEn && statusEl.textContent.indexOf('asetkode.blogspot.com') !== -1) {
      statusEl.textContent = `Live Synced with asetkode.blogspot.com (${productsState.length} active products)`;
    } else if (!isEn && statusEl.textContent.indexOf('Live Synced') !== -1) {
      statusEl.textContent = `Terhubung Live dengan asetkode.blogspot.com (${productsState.length} produk aktif)`;
    }
  }

  renderProductsGrid();
  updateCartUI();
  syncThemeBtnTitle();
  if (typeof window.observeMotionTargets === 'function') {
    window.observeMotionTargets('.bento-box, .step-card, .custom-service-banner, .faq-item', Boolean(ddevMotionObserver));
  }
}

// ================= WISHLIST, DEEP LINK & RELATED PRODUCTS =================
let wishlistState = [];
function loadWishlistFromStorage() {
  try {
    const raw = localStorage.getItem(STORAGE_WISHLIST_KEY);
    if (raw) wishlistState = JSON.parse(raw) || [];
  } catch (e) { wishlistState = []; }
  updateWishlistCounter();
}

function updateWishlistCounter() {
  const cnt = wishlistState.length;
  const hNum = document.getElementById('headerSavedNum');
  const fNum = document.getElementById('savedCountNum');
  if (hNum) hNum.textContent = cnt;
  if (fNum) fNum.textContent = cnt;
}

window.toggleWishlistById = function (productId) {
  const isEn = currentLocale === 'en';
  const idx = wishlistState.indexOf(productId);
  if (idx >= 0) {
    wishlistState.splice(idx, 1);
    showToast(isEn ? 'Removed from saved list.' : 'Dihapus dari daftar disimpan.');
  } else {
    wishlistState.push(productId);
    showToast(isEn ? 'Saved to wishlist!' : 'Produk disimpan ke wishlist!');
  }
  try { localStorage.setItem(STORAGE_WISHLIST_KEY, JSON.stringify(wishlistState)); } catch (e) {}
  updateWishlistCounter();
  renderProductsGrid();
};

window.copyProductLinkById = function (productId) {
  const isEn = currentLocale === 'en';
  const base = window.location.origin + window.location.pathname;
  const shareUrl = `${base}?product=${encodeURIComponent(productId)}`;
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(shareUrl).then(() => {
      showToast(isEn ? 'Product link copied to clipboard!' : 'Link produk berhasil disalin!');
    }).catch(() => {
      showToast(shareUrl);
    });
  } else {
    showToast(shareUrl);
  }
};

function buildRelatedProductsHtml(prod, isEn) {
  const cats = prod.categories || [];
  const related = productsState.filter((p) =>
    p.id !== prod.id && p.categories.some((c) => cats.includes(c))
  ).slice(0, 3);
  if (!related.length) return '';
  return `
    <div style="margin-top:20px; padding-top:16px; border-top:1px solid var(--border-color);">
      <div style="font-size:0.84rem; font-weight:800;">${isEn ? 'Related Products You May Like:' : 'Produk Terkait Lainnya:'}</div>
      <div class="related-mini-grid">
        ${related.map((r) => {
          const d = getProdDisplay(r);
          return `
            <button type="button" class="related-mini-card" data-act="open-detail" data-id="${r.id}">
              <div style="font-size:0.78rem; font-weight:800; line-height:1.35; margin-bottom:4px;">${escAiHtml(d.title)}</div>
              <div style="font-size:0.76rem; font-weight:800; color:#059669; font-family:var(--font-mono);">${escAiHtml(d.price)}</div>
            </button>
          `;
        }).join('')}
      </div>
    </div>
  `;
}

function initBackToTopAndSavedBtn() {
  const btt = document.getElementById('backToTopBtn');
  if (btt) {
    window.addEventListener('scroll', () => {
      btt.classList.toggle('visible', window.scrollY > 360);
    }, { passive: true });
    btt.addEventListener('click', () => {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
  }
  const hSaved = document.getElementById('headerSavedBtn');
  const sChip = document.getElementById('savedFilterBtn');
  if (hSaved && sChip) {
    hSaved.addEventListener('click', () => {
      sChip.click();
      sChip.scrollIntoView({ behavior: 'smooth', block: 'center' });
    });
  }
}

// ================= FLOATING BILINGUAL AI ASSISTANT =================
let aiAssistantBooted = false;
let aiChatHistoryState = [];
let aiServerGeminiFlag = null;

// Deduplicated into top-level escAiHtml() above

function addAiChatMessage(role, htmlText, actionButtons) {
  const aiMessages = document.getElementById('aiChatMessages');
  if (!aiMessages) return null;
  const box = document.createElement('div');
  box.className = 'ai-msg ' + (role === 'user' ? 'ai-msg-user' : 'ai-msg-bot');
  box.innerHTML = '<div>' + htmlText + '</div>';

  if (Array.isArray(actionButtons) && actionButtons.length > 0) {
    const actWrap = document.createElement('div');
    actWrap.className = 'ai-msg-actions';
    actionButtons.forEach((btnCfg) => {
      if (btnCfg.href) {
        const a = document.createElement('a');
        a.className = 'ai-msg-btn' + (btnCfg.primary ? ' ai-msg-btn-primary' : '');
        a.href = btnCfg.href;
        a.target = '_blank';
        a.rel = 'noopener';
        a.textContent = btnCfg.label;
        actWrap.appendChild(a);
      } else {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'ai-msg-btn' + (btnCfg.primary ? ' ai-msg-btn-primary' : '');
        b.textContent = btnCfg.label;
        b.addEventListener('click', btnCfg.onClick);
        actWrap.appendChild(b);
      }
    });
    box.appendChild(actWrap);
  }

  aiMessages.appendChild(box);
  aiMessages.scrollTop = aiMessages.scrollHeight;
  return box;
}

function buildStorefrontAiFallback(userText) {
  const q = String(userText || '').toLowerCase().trim();
  const isEn = currentLocale === 'en';
  const supportEmail = SITE_CONFIG.orderEmail || 'dekamayooo@gmail.com';
  const emailMatch = userText.match(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/);

  // 1. Keluhan / Refund
  if (/(refund|pengembalian|uang\s+kembali|corrupt|broken|rusak|kendala|\berror\b|gagal\s+jalan|not\s+working)/i.test(q)) {
    return {
      html: isEn
        ? `We're sorry for any issue! Digital <code>.ZIP</code> purchases include full setup assistance — if a package is corrupted or fails after troubleshooting, we'll process a refund.<br/><br/>Please email your Order ID + screenshot to <strong>${escAiHtml(supportEmail)}</strong>.`
        : `Mohon maaf atas kendalanya. Semua pembelian <code>.ZIP</code> disertai <strong>bantuan setup penuh</strong> — dan jika file terbukti rusak/gagal berjalan setelah dibantu tim kami, <strong>refund kami proses</strong>.<br/><br/>Kirim Order ID + tangkapan layar kendala ke <strong>${escAiHtml(supportEmail)}</strong>.`,
      actions: [
        {
          label: isEn ? '✉️ Contact Support / Refund' : '✉️ Ajukan Bantuan / Refund',
          href: `mailto:${encodeURIComponent(supportEmail)}?subject=${encodeURIComponent('Support / Refund Request - ' + SITE_CONFIG.brandName)}`,
          primary: true
        },
        {
          label: isEn ? 'Read Refund Policy' : 'Kebijakan Refund',
          primary: false,
          onClick: () => { if (window.openLegalModal) window.openLegalModal('refund'); }
        }
      ]
    };
  }

  // 2. Sapaan / Terima kasih
  if (/^((halo|hai|hi|hey|hello|good\s+(morning|afternoon|evening)|selamat\s+(pagi|siang|sore|malam)|permisi)(\s+(admin|min|there))?)[!.?\s]*$/i.test(q)) {
    return {
      html: isEn
        ? 'Hello! How can I help you today? Ask about any of our <strong>25 live-demo apps</strong>, individual USD pricing ($7–$25), or checkout via <strong>Polar.sh</strong>.'
        : 'Halo! Ada yang bisa saya bantu? Anda bisa tanya rekomendasi <strong>aplikasi/source code</strong>, daftar harga satuan, cara bayar <strong>QRIS / Polar.sh</strong>, atau cek status <strong>Order ID (<code>DDV-...</code>)</strong>.',
      actions: []
    };
  }
  if (/^(terima\s*kasih|makasih|thanks|thank\s+you|thx|ok|oke|siap|sip|got\s+it)[!.?\s]*$/i.test(q)) {
    return {
      html: isEn
        ? 'You\'re welcome! Feel free to ask anytime if you need help picking an app or checking out.'
        : 'Sama-sama! Kalau nanti butuh rekomendasi aplikasi atau bantuan setup, langsung chat di sini ya.',
      actions: []
    };
  }

  // 3. Klaim .ZIP / Status Order
  if (/(klaim|claim|kirim\s+ulang|belum\s+(masuk|terima|dapat)|download\s+link|cek\s+(status|order)|track\s+order|already\s+paid|sudah\s+(bayar|transfer)|USD-\d{4,8}-\d{2,4})/i.test(q) || emailMatch) {
    return {
      html: isEn
        ? `After payment via <strong>Polar.sh</strong> (USD) or QRIS, your Google Drive <code>.ZIP</code> link is emailed automatically. If you haven't received it, email <strong>${escAiHtml(supportEmail)}</strong> with your payment receipt or Order ID (e.g. <code>USD-...</code> / <code>DDV-...</code>).`
        : `Setelah pembayaran selesai, link <code>.ZIP</code> dikirim otomatis ke email Anda. Anda bisa mengetikkan <strong>Order ID (<code>DDV-...</code> / <code>USD-...</code>)</strong> di chat ini atau kirim bukti pembayaran ke <strong>${escAiHtml(supportEmail)}</strong>.`,
      actions: [{
        label: isEn ? '✉️ Send Proof to Support' : '✉️ Kirim Bukti ke Admin',
        href: `mailto:${encodeURIComponent(supportEmail)}?subject=${encodeURIComponent('Order / Download Support - ' + SITE_CONFIG.brandName)}`,
        primary: true
      }]
    };
  }

  // 4. Cara bayar (ID QRIS/Mayar & Global Polar.sh)
  if (/(cara\s+bayar|pembayaran|how\s+to\s+pay|payment|\bmayar\b|\bqris\b|\bpolar\b|visa|mastercard|apple\s+pay|\busd\b|dana|gopay|ovo)/i.test(q)) {
    return {
      html: isEn
        ? 'Global buyers pay securely in <strong>USD</strong> via <strong>Polar.sh</strong> (Visa, Mastercard, Apple Pay). Click <strong>Buy Now</strong> or checkout from your Cart, and your Google Drive <code>.ZIP</code> link is delivered automatically after payment.'
        : 'Pembayaran bisa lewat:<br/>&#8226; <strong>Indonesia (IDR):</strong> Scan <strong>QRIS Ddev Kit</strong> (DANA, GoPay, OVO, ShopeePay, m-Banking) lewat tombol <strong>Beli Instan</strong> + konfirmasi email (gateway otomatis Mayar juga disiapkan).<br/>&#8226; <strong>Global (USD):</strong> Kartu/Apple Pay otomatis via <strong>Polar.sh</strong>.',
      actions: []
    };
  }

  // 5. Pertanyaan Bundling / Diskon / Kisaran Harga (Semua produk harga satuan)
  if (/(bundle|bundling|vip|hemat|diskon|discount|promo|249|\$49|all\s+2[45]|2[45]\s+produk|berapa\s+harga|kisaran\s+harga|daftar\s+harga|paling\s+murah|termurah|cheapest|price\s+range|how\s+much)/i.test(q)) {
    return {
      html: isEn
        ? 'All 25 products at <strong>Ddev Kit</strong> are sold individually at transparent unit prices ranging from <strong>$7 to $25 USD</strong> (one-time payment, lifetime access, commercial license — no bundle packages). Pick any tool you need from the catalog!'
        : 'Seluruh 25 produk di <strong>Ddev Kit</strong> dijual dengan <strong>harga satuan transparan mulai Rp 39.000 hingga Rp 169.000</strong> (sekali bayar selamanya, tanpa paket bundling & tanpa biaya langganan). Silakan pilih langsung produk yang sesuai kebutuhan Anda!',
      actions: [{
        label: isEn ? '📋 Browse Catalog' : '📋 Lihat Katalog Produk',
        primary: true,
        onClick: () => {
          toggleAiChatWindow(false);
          const kat = document.getElementById('katalog');
          if (kat) kat.scrollIntoView({ behavior: 'smooth' });
        }
      }]
    };
  }

  // 6. Instalasi / Teknis
  if (/(how\s+to\s+(install|run|setup)|cara\s+(install|instal|pasang|pakai|jalankan|setup)|butuh\s+(xampp|server|hosting)|setup\s+guide|installation|\bxampp\b|\blaragon\b|\bcpanel\b|\.bat\b|panduan|beginner|pemula)/i.test(q)) {
    return {
      html: isEn
        ? 'Every download includes clean source code + <code>SETUP_GUIDE_EN_ID.md</code> / <code>PANDUAN.md</code>:<br/>&#8226; <strong>POS / Web Apps:</strong> Zero-Config launcher (<code>.bat</code> / browser-ready).<br/>&#8226; <strong>PHP 8 Apps:</strong> Includes <code>.sql</code> schema ready for XAMPP/Laragon/cPanel.<br/>&#8226; <strong>Python Tools:</strong> Step-by-step setup guide included.'
        : 'Setiap paket dilengkapi <code>PANDUAN.md</code>:<br/>&#8226; <strong>Kasir &amp; Web Zero-Config:</strong> Tinggal klik file pembuka (<code>.bat</code>) langsung jalan di browser.<br/>&#8226; <strong>PHP 8:</strong> Lengkap file database <code>.sql</code> untuk XAMPP/Laragon/cPanel.<br/>&#8226; <strong>Python Script:</strong> Tinggal ikuti panduan instalasi langkah demi langkah.',
      actions: []
    };
  }

  // 7. Lisensi Komersial
  if (/(lisensi|license|commercial|komersial|subscription|langganan|open\s+source|client|klien)/i.test(q)) {
    return {
      html: isEn
        ? 'All packages are <strong>one-time purchase</strong> (no recurring fees) with <strong>100% unencrypted source code</strong> and a personal + commercial client-project license.'
        : 'Semua produk sistemnya <strong>1x bayar selamanya</strong> (tanpa langganan) dengan <strong>100% source code terbuka tanpa enkripsi</strong> dan boleh dipakai untuk proyek bisnis sendiri maupun klien komersial.',
      actions: [{
        label: isEn ? 'Read Terms & License' : 'Syarat & Lisensi',
        primary: false,
        onClick: () => { if (window.openLegalModal) window.openLegalModal('terms'); }
      }]
    };
  }

  // 8. Rekomendasi umum
  if (/(rekomendasi|rekomen|recommend|best\s+app|popular|catalog|katalog|daftar\s+produk|list|what\s+do\s+you\s+sell|jual\s+apa)/i.test(q)) {
    const picks = productsState.slice(0, 4);
    const listHtml = picks.map((p) => {
      const disp = getProdDisplay(p);
      return `&#8226; <strong>${escAiHtml(disp.title)}</strong> (${escAiHtml(disp.price)})`;
    }).join('<br/>');
    const first = picks[0];
    const acts = first ? [
      {
        label: isEn ? '▶ Test Flagship Demo' : '▶ Coba Demo Terlaris',
        primary: false,
        onClick: () => { toggleAiChatWindow(false); window.openLiveDemoById(first.id); }
      },
      {
        label: isEn ? '⚡ Buy Now' : '⚡ Beli Sekarang',
        primary: true,
        onClick: () => { toggleAiChatWindow(false); window.openInstantCheckoutById(first.id); }
      }
    ] : [];
    return {
      html: (isEn
        ? `Here are our top-selling tools right now:<br/><br/>${listHtml}<br/><br/>Tell me what you want to build (e.g. <em>POS cashier, Python scraper, admin dashboard, or booking app</em>) for a tailored pick!`
        : `Berikut beberapa produk unggulan <strong>Ddev Kit</strong>:<br/><br/>${listHtml}<br/><br/>Sebutkan kebutuhan Anda (misalnya <em>kasir toko, web UMKM, absensi QR, antrian, atau bot Python</em>) agar saya pilihkan yang paling pas!`),
      actions: acts
    };
  }

  // 9. Smart Keyword + Synonym Search across all 24 products
  const syn = [
    [/toko|warung|kasir|pos|struk|stok|gudang|cashier|inventory|retail/i, 'kasir pos inventaris warehouse'],
    [/cafe|kafe|kuliner|restoran|umkm|company|bisnis|agency|sme/i, 'umkm cafe agency profile'],
    [/nikah|pernikahan|wedding|event|undangan|invitation/i, 'undangan wedding'],
    [/keuangan|pengeluaran|budget|finance|finansial|expense/i, 'finansial budget expense'],
    [/pdf|ocr|word|convert|dokumen/i, 'pdf converter ocr'],
    [/scraping|crawl|scraper|excel|sheets/i, 'scraper excel sheets'],
    [/absen|kehadiran|attendance|pegawai|karyawan|siswa/i, 'absensi attendance qr'],
    [/antri|antrian|queue|loket|klinik/i, 'antrian queue'],
    [/telegram|bot|notif|tagihan|billing|reminder/i, 'bot telegram tagihan responder'],
    [/payment|midtrans|checkout|qris|mayar/i, 'payment gateway ecommerce'],
    [/bio|biolink|linktree|portofolio|portfolio/i, 'biolink portfolio'],
    [/dashboard|admin|grafik|analytics|ui\s*kit|saas|component/i, 'dashboard ui kit components'],
    [/invoice|faktur|kwitansi|quotation|receipt/i, 'invoice quotation'],
    [/booking|reservasi|appointment|jadwal|salon|laundry/i, 'booking laundry']
  ];
  let expanded = q;
  syn.forEach(([re, words]) => { if (re.test(q)) expanded += ' ' + words; });
  const stop = { yang:1, dan:1, atau:1, ada:1, bisa:1, untuk:1, buat:1, mau:1, cari:1, butuh:1, dengan:1, dari:1, ini:1, itu:1, apa:1, the:1, and:1, for:1, with:1, best:1, app:1, apps:1, web:1, source:1, code:1 };
  const kw = expanded.split(/[^a-z0-9]+/).filter((w) => w.length >= 3 && !stop[w]);
  const scored = productsState.map((p) => {
    const disp = getProdDisplay(p);
    const titleLow = disp.title.toLowerCase();
    const hay = `${p.title} ${p.titleEn || ''} ${p.summary} ${p.summaryEn || ''} ${p.stack} ${(p.categories || []).join(' ')}`.toLowerCase();
    let score = 0;
    kw.forEach((k) => {
      if (titleLow.includes(k)) score += 3;
      else if (hay.includes(k)) score += 1;
    });
    return { p, disp, score };
  }).filter((x) => x.score > 0).sort((a, b) => b.score - a.score);

  if (scored.length > 0) {
    const picks = scored.slice(0, 2);
    const lines = picks.map((x) => `&#8226; <strong>${escAiHtml(x.disp.title)}</strong> (${escAiHtml(x.disp.price)})`).join('<br/>');
    const first = picks[0].p;
    return {
      html: (isEn ? 'Best matches for your request:<br/><br/>' : 'Produk yang paling cocok dengan kebutuhan Anda:<br/><br/>') + lines,
      actions: [
        {
          label: isEn ? '▶ Live Demo' : '▶ Coba Live Demo',
          primary: false,
          onClick: () => { toggleAiChatWindow(false); window.openLiveDemoById(first.id); }
        },
        {
          label: isEn ? '⚡ Buy Now' : '⚡ Beli Sekarang',
          primary: true,
          onClick: () => { toggleAiChatWindow(false); window.openInstantCheckoutById(first.id); }
        }
      ]
    };
  }

  return {
    html: isEn
      ? `I didn't find an exact match for that query. You can ask about specific tools (<em>POS cashier, Python scraper, admin dashboard, laundry, booking</em>), individual pricing (<strong>$7–$25 USD</strong>), or <strong>USD checkout via Polar.sh</strong>.<br/><br/>Need human help? Contact <strong>${escAiHtml(supportEmail)}</strong>.`
      : `Maaf, saya belum menemukan jawaban spesifik untuk pertanyaan tersebut. Coba tanya soal produk tertentu (<em>kasir POS, bot Python, web UMKM, absensi QR, UI kit</em>), harga satuan (<strong>Rp 39rb–169rb</strong>), <strong>cara bayar QRIS/Polar</strong>, atau cek Order ID <code>DDV-...</code>.<br/><br/>Atau hubungi admin di <strong>${escAiHtml(supportEmail)}</strong>.`,
    actions: [{
      label: isEn ? '✉️ Contact Admin' : '✉️ Hubungi Admin',
      href: `mailto:${encodeURIComponent(supportEmail)}?subject=${encodeURIComponent('Question - ' + SITE_CONFIG.brandName)}`,
      primary: false
    }]
  };
}

function sendToAiAssistant(rawText) {
  const text = String(rawText || '').trim();
  if (!text) return;
  const isEn = currentLocale === 'en';
  addAiChatMessage('user', escAiHtml(text), []);

  const gasUrl = String(SITE_CONFIG.gasWebAppUrl || '').trim();
  const orderIdMatch = text.match(/(?:DDV|USD)-[A-Z0-9]{4,10}-[A-Z0-9]{2,10}/i);

  // 1. Live Order ID status check
  if (orderIdMatch && gasUrl) {
    const oid = orderIdMatch[0].toUpperCase();
    const emailMatch = text.match(/[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/i);
    const emailQ = emailMatch ? `&email=${encodeURIComponent(emailMatch[0].toLowerCase())}` : '';
    const typingEl = addAiChatMessage('bot', `<em>${isEn ? 'Checking order' : 'Mengecek status pesanan'} ${escAiHtml(oid)}...</em>`, []);
    fetch(`${gasUrl}?action=status&orderId=${encodeURIComponent(oid)}${emailQ}`)
      .then((r) => r.json())
      .then((st) => {
        if (typingEl && typingEl.parentNode) typingEl.parentNode.removeChild(typingEl);
        if (!st || !st.ok) {
          addAiChatMessage('bot', isEn
            ? `Order <code>${escAiHtml(oid)}</code> was not found. Check the ID or contact <strong>${escAiHtml(SITE_CONFIG.orderEmail)}</strong>.`
            : `Pesanan <code>${escAiHtml(oid)}</code> tidak ditemukan. Pastikan format Order ID benar atau hubungi <strong>${escAiHtml(SITE_CONFIG.orderEmail)}</strong>.`, []);
          return;
        }
        const prodTagEn = st.productTitle ? ` (<strong>${escAiHtml(st.productTitle)}</strong>)` : '';
        const prodTagId = st.productTitle ? ` untuk <strong>${escAiHtml(st.productTitle)}</strong>` : '';
        if (st.status === 'PAID') {
          const btns = (st.downloadLinks || [])
            .filter((d) => /^https:\/\//i.test(String(d && d.url || '').trim()))
            .map((d) => ({
              label: (isEn ? '⬇ Download: ' : '⬇ Unduh: ') + String(d.name || 'File').slice(0, 32),
              href: String(d.url).trim(),
              primary: true
            }));
          const msgHtml = btns.length > 0
            ? (isEn
              ? `Order <code>${escAiHtml(oid)}</code>${prodTagEn} is <strong>PAID</strong>! Download your files below:`
              : `Pesanan <code>${escAiHtml(oid)}</code>${prodTagId} sudah <strong>LUNAS (PAID)</strong>! Silakan unduh lewat tombol di bawah:`)
            : (isEn
              ? `Order <code>${escAiHtml(oid)}</code>${prodTagEn} is <strong>PAID</strong>! Download links were emailed to you — include your checkout email with <code>${escAiHtml(oid)}</code> here to unlock links directly.`
              : `Pesanan <code>${escAiHtml(oid)}</code>${prodTagId} sudah <strong>LUNAS (PAID)</strong>! Link <code>.ZIP</code> dikirim ke email Anda — ketik <code>${escAiHtml(oid)} email@anda.com</code> jika ingin memunculkan link di sini.`);
          addAiChatMessage('bot', msgHtml, btns);
        } else {
          addAiChatMessage('bot', isEn
            ? `Order <code>${escAiHtml(oid)}</code> is currently <strong>PENDING PAYMENT</strong>.`
            : `Pesanan <code>${escAiHtml(oid)}</code> saat ini masih berstatus <strong>MENUNGGU PEMBAYARAN (PENDING)</strong>.`, []);
        }
      })
      .catch(() => {
        if (typingEl && typingEl.parentNode) typingEl.parentNode.removeChild(typingEl);
        addAiChatMessage('bot', isEn
          ? `Could not verify order right now. Please contact <strong>${escAiHtml(SITE_CONFIG.orderEmail)}</strong>.`
          : `Gagal mengecek status sekarang. Hubungi <strong>${escAiHtml(SITE_CONFIG.orderEmail)}</strong>.`, []);
      });
    return;
  }

  // 1b. Route authoritative pricing/bundle/payment/refund/license intents locally so replies are 100% accurate with action buttons
  if (/(cara\s+bayar|pembayaran|how\s+to\s+pay|payment|\bmayar\b|\bqris\b|\bpolar\b|visa|mastercard|apple\s+pay|\busd\b|bundle|bundling|vip|hemat|diskon|discount|promo|249|\$49|berapa\s+harga|kisaran\s+harga|paling\s+murah|termurah|cheapest|price\s+range|how\s+much|refund|pengembalian|lisensi|license|how\s+to\s+(install|run|setup)|cara\s+(install|instal|pasang|pakai|setup)|USD-\d{4,8}-\d{2,4}|klaim|claim|kirim\s+ulang|belum\s+(masuk|terima|dapat))/i.test(text)) {
    const directRes = buildStorefrontAiFallback(text);
    const hasDemoAsk = /\b(demo|trial|preview|coba)\b/i.test(text);
    const demoLead = hasDemoAsk
      ? (isEn ? 'Yes! Every app includes an interactive <strong>Live Demo</strong> button you can test in your browser first.<br/><br/>' : 'Tentu! Hampir semua produk punya tombol <strong>Live Demo</strong> yang bisa dicoba langsung di browser.<br/><br/>')
      : '';
    aiChatHistoryState.push({ role: 'user', text });
    addAiChatMessage('bot', demoLead + directRes.html, directRes.actions);
    return;
  }

  // 2. Try live Gemini LLM on Apps Script (Indonesian or natural bilingual prompt), else local smart fallback
  if (gasUrl && aiServerGeminiFlag !== false) {
    const typingEl = addAiChatMessage('bot', `<em>${isEn ? 'AI Assistant is typing...' : 'Asisten sedang mengetik...'}</em>`, []);
    const enPricesHint = isEn
      ? '[IMPORTANT FOR EN/GLOBAL USER: Reply in English ONLY. All 25 apps are sold individually ONLY ($7-$25 USD one-time payment per app; NO bundle packages and NO multi-item cart discounts). Global payment is via Polar.sh (Visa, Mastercard, Apple Pay) — NEVER mention IDR/Rupiah/QRIS/Virtual Account/Mayar to USD buyers.] '
      : '[Catatan: Semua 25 produk dijual dengan harga satuan Rp 39.000–Rp 169.000. Tidak ada paket bundling atau diskon tambahan keranjang.] ';
    fetch(gasUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({
        action: 'chat',
        message: enPricesHint + text,
        history: aiChatHistoryState.slice(-6),
        pageTitle: document.title
      })
    })
      .then((r) => r.json())
      .then((data) => {
        if (typingEl && typingEl.parentNode) typingEl.parentNode.removeChild(typingEl);
        if (data && data.mode === 'gemini' && data.reply) {
          const stalePattern = /vip(\s+all-access)?\s+bundle|paket\s+bundling|rp\s*249\.?000|\$49\b|diskon\s+(?:keranjang\s+)?(?:15|20)%|(?:15|20)%\s+(?:automatic\s+|bundle\s+)?discount/i;
          const wrongEnCurrency = isEn && /(\bRp\s*\d|Rupiah|\bQRIS\b|Virtual Account|Mayar)/i.test(data.reply);
          if (stalePattern.test(data.reply) || wrongEnCurrency) {
            const safeFb = buildStorefrontAiFallback(text);
            aiChatHistoryState.push({ role: 'user', text });
            addAiChatMessage('bot', safeFb.html, safeFb.actions);
            return;
          }
          const normalizedReply = data.reply;
          aiServerGeminiFlag = true;
          aiChatHistoryState.push({ role: 'user', text });
          aiChatHistoryState.push({ role: 'model', text: normalizedReply });
          const formatted = escAiHtml(normalizedReply)
            .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
            .replace(/(^|[^*])\*([^*\n]+)\*/g, '$1<em>$2</em>')
            .replace(/`([^`]+)`/g, '<code>$1</code>')
            .replace(/\n/g, '<br/>');
          addAiChatMessage('bot', formatted, []);
          return;
        }
        if (data && data.mode === 'local_fallback') aiServerGeminiFlag = false;
        const fb = buildStorefrontAiFallback(text);
        aiChatHistoryState.push({ role: 'user', text });
        addAiChatMessage('bot', fb.html, fb.actions);
      })
      .catch(() => {
        if (typingEl && typingEl.parentNode) typingEl.parentNode.removeChild(typingEl);
        const fb = buildStorefrontAiFallback(text);
        addAiChatMessage('bot', fb.html, fb.actions);
      });
    return;
  }

  // 3. Fast bilingual local fallback
  const fb = buildStorefrontAiFallback(text);
  aiChatHistoryState.push({ role: 'user', text });
  addAiChatMessage('bot', fb.html, fb.actions);
}

function toggleAiChatWindow(forceOpen) {
  const aiWindow = document.getElementById('aiChatWindow');
  const aiInput = document.getElementById('aiChatInput');
  if (!aiWindow) return;
  const shouldOpen = typeof forceOpen === 'boolean' ? forceOpen : !aiWindow.classList.contains('open');
  aiWindow.classList.toggle('open', shouldOpen);
  aiWindow.setAttribute('aria-hidden', shouldOpen ? 'false' : 'true');
  if (shouldOpen && !aiAssistantBooted) {
    aiAssistantBooted = true;
    const isEn = currentLocale === 'en';
    addAiChatMessage(
      'bot',
      isEn
        ? 'Hi! I\'m the <strong>Ddev Kit AI Assistant</strong>. Ask me to recommend an app, check individual USD pricing ($7–$25), or explain <strong>USD checkout via Polar.sh</strong>.'
        : 'Halo! Saya <strong>Asisten AI Ddev Kit</strong>. Saya bisa bantu carikan source code yang pas, cek harga satuan, jelaskan cara bayar <strong>QRIS / Polar.sh</strong>, atau cek status <strong>Order ID (<code>DDV-...</code>)</strong>.',
      []
    );
  }
  if (shouldOpen && aiInput) aiInput.focus();
}

function initAiAssistantWidget() {
  const launcher = document.getElementById('aiChatLauncher');
  const closeBtn = document.getElementById('closeAiChatBtn');
  const form = document.getElementById('aiChatForm');
  const input = document.getElementById('aiChatInput');
  if (launcher) launcher.addEventListener('click', () => toggleAiChatWindow());
  if (closeBtn) closeBtn.addEventListener('click', () => toggleAiChatWindow(false));
  document.querySelectorAll('.js-ai-chip').forEach((chip) => {
    chip.addEventListener('click', () => {
      const prompt = currentLocale === 'en'
        ? (chip.getAttribute('data-prompt-en') || chip.textContent)
        : (chip.getAttribute('data-prompt-id') || chip.textContent);
      sendToAiAssistant(prompt);
    });
  });
  if (form && input) {
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const val = input.value;
      input.value = '';
      sendToAiAssistant(val);
    });
  }
}

let ddevMotionObserver = null;

function initMotionSystem() {
  const nav = document.querySelector('.navbar');
  if (nav) {
    const syncNavScroll = () => {
      nav.classList.toggle('is-scrolled', window.scrollY > 12);
    };
    window.addEventListener('scroll', syncNavScroll, { passive: true });
    syncNavScroll();
  }

  const reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reduced || !('IntersectionObserver' in window)) return;

  document.documentElement.classList.add('has-motion');
  ddevMotionObserver = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        entry.target.classList.add('is-visible');
        ddevMotionObserver.unobserve(entry.target);
      });
    },
    { threshold: 0.01, rootMargin: '80px 0px 80px 0px' }
  );

  const checkVisibleReveals = () => {
    const vh = window.innerHeight || 900;
    const pending = [...document.querySelectorAll('.reveal-item:not(.is-visible)')];
    if (!pending.length) return;
    const visible = pending.filter((el) => el.getBoundingClientRect().top < vh + 60);
    visible.forEach((el) => {
      el.classList.add('is-visible');
      if (ddevMotionObserver) ddevMotionObserver.unobserve(el);
    });
  };
  window.addEventListener('scroll', checkVisibleReveals, { passive: true });
  window.addEventListener('resize', checkVisibleReveals, { passive: true });

  window.observeMotionTargets('.bento-box, .step-card, .custom-service-banner, .faq-item, #productGrid .product-card');
}

window.observeMotionTargets = function (selector, immediate = false) {
  const nodes = document.querySelectorAll(selector);
  if (!nodes.length) return;
  const reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (immediate || reduced || !ddevMotionObserver) {
    nodes.forEach((el) => el.classList.add('is-visible'));
    return;
  }
  const vh = window.innerHeight || 900;
  // Batch ALL geometric reads BEFORE any DOM class/style writes to avoid forced reflows
  const pending = [];
  nodes.forEach((el, idx) => {
    if (el.classList.contains('is-visible')) return;
    pending.push({ el, idx, inView: el.getBoundingClientRect().top < vh + 60 });
  });
  pending.forEach(({ el, idx, inView }) => {
    el.classList.add('reveal-item');
    el.style.setProperty('--reveal-delay', `${Math.min((idx % 4) * 30, 90)}ms`);
    if (inView) {
      requestAnimationFrame(() => el.classList.add('is-visible'));
    } else {
      ddevMotionObserver.observe(el);
    }
  });
};

document.addEventListener('DOMContentLoaded', () => {
  const gfLink = document.getElementById('gfontLink');
  if (gfLink && gfLink.media !== 'all') gfLink.media = 'all';
  applySiteBranding();
  initThemeToggle();
  initFeaturedCarouselControls();
  initFaqAccordion();
  loadCartFromStorage();
  loadWishlistFromStorage();
  initBackToTopAndSavedBtn();
  initAiAssistantWidget();
  applyStorefrontLocaleUI();
  initMotionSystem();
  syncFromBloggerCloud();

  const productGridEl = document.getElementById('productGrid');
  if (productGridEl) {
    productGridEl.addEventListener('error', (e) => {
      const img = e.target;
      if (img && img.tagName === 'IMG' && !img.dataset.fallbackApplied) {
        img.dataset.fallbackApplied = '1';
        img.src = 'https://images.unsplash.com/photo-1555066931-4365d14bab8c?auto=format&fit=crop&w=900&q=80';
      }
    }, true);
  }

  document.addEventListener('click', (e) => {
    const btn = e.target && e.target.closest ? e.target.closest('[data-act]') : null;
    if (!btn || btn.disabled) return;
    const act = btn.getAttribute('data-act');
    const id = btn.getAttribute('data-id') || '';
    if (act === 'reset-filter') {
      window.resetCatalogFilter();
    } else if (act === 'toggle-wishlist') {
      e.stopPropagation();
      window.toggleWishlistById(id);
    } else if (act === 'toggle-wishlist-detail') {
      window.toggleWishlistById(id);
      window.openDetailById(id);
    } else if (act === 'open-demo') {
      if (btn.closest('#detailModal')) window.closeModal('detailModal');
      window.openLiveDemoById(id);
    } else if (act === 'open-detail') {
      window.openDetailById(id);
    } else if (act === 'buy') {
      if (btn.closest('#detailModal')) window.closeModal('detailModal');
      window.openInstantCheckoutById(id);
    } else if (act === 'toggle-cart') {
      const fromDetail = Boolean(btn.closest('#detailModal'));
      if (fromDetail && !cartState.some((c) => c.id === id)) window.closeModal('detailModal');
      window.toggleCartItemById(id);
      if (fromDetail && document.getElementById('detailModal')?.classList.contains('open')) window.openDetailById(id);
    } else if (act === 'copy-link') {
      window.copyProductLinkById(id);
    } else if (act === 'remove-cart') {
      window.removeCartItemById(id);
    } else if (act === 'goto-page') {
      const pNum = parseInt(btn.getAttribute('data-page'), 10);
      if (!Number.isNaN(pNum)) window.goToCatalogPage(pNum);
    }
  });
  try {
    const deepProd = new URLSearchParams(window.location.search).get('product');
    if (deepProd && productsState.some((p) => p.id === deepProd)) {
      window.openDetailById(deepProd);
    }
  } catch (e) {}

  const langBtn = document.getElementById('langCurrencyBtn');
  if (langBtn) {
    langBtn.addEventListener('click', () => {
      currentLocale = currentLocale === 'id' ? 'en' : 'id';
      try { localStorage.setItem(STORAGE_LOCALE_KEY, currentLocale); } catch (e) {}
      applyStorefrontLocaleUI();
    });
  }

  document.querySelectorAll('#filterBar .filter-chip').forEach((chip) => {
    chip.addEventListener('click', () => {
      document.querySelectorAll('#filterBar .filter-chip').forEach((c) => c.classList.remove('active'));
      chip.classList.add('active');
      activeCategory = chip.getAttribute('data-cat') || 'all';
      currentCatalogPage = 1;
      renderProductsGrid();
    });
  });

  const searchInput = document.getElementById('searchInput');
  if (searchInput) {
    searchInput.addEventListener('input', (e) => {
      searchQuery = e.target.value || '';
      currentCatalogPage = 1;
      renderProductsGrid();
    });
  }

  const sortSelect = document.getElementById('sortSelect');
  if (sortSelect) {
    sortSelect.addEventListener('change', (e) => {
      sortMode = e.target.value || 'newest';
      currentCatalogPage = 1;
      renderProductsGrid();
    });
  }

  document.querySelectorAll('.vp-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.vp-btn').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      const vp = btn.getAttribute('data-vp') || '100%';
      const stage = document.getElementById('demoViewportStage');
      if (stage) stage.style.width = vp;
    });
  });

  const openCartBtn = document.getElementById('openCartBtn');
  if (openCartBtn) openCartBtn.addEventListener('click', openCartDrawer);

  const closeCartBtn = document.getElementById('closeCartBtn');
  if (closeCartBtn) closeCartBtn.addEventListener('click', () => closeModal('cartBackdrop'));

  const cartBackdrop = document.getElementById('cartBackdrop');
  if (cartBackdrop) {
    cartBackdrop.addEventListener('click', (e) => {
      if (e.target === cartBackdrop) closeModal('cartBackdrop');
    });
  }

  const checkoutCartBtn = document.getElementById('checkoutCartBtn');
  if (checkoutCartBtn) {
    checkoutCartBtn.addEventListener('click', () => {
      if (!cartState.length) return;
      const isEn = currentLocale === 'en';
      const totalStr = document.getElementById('cartTotalPrice').textContent;
      const titles = cartState.map((c) => {
        const t = isEn ? (c.titleEn || c.title) : c.title;
        const p = isEn ? formatUsd(c.priceUsdNum || idrToCleanUsdNum(c.priceNum)) : c.price;
        return `${t} (${p})`;
      }).join(', ');
      const singleTitle = isEn ? (cartState[0].titleEn || cartState[0].title) : cartState[0].title;
      const orderTitle =
        cartState.length === 1
          ? singleTitle
          : (isEn ? `Cart Order (${cartState.length} Products)` : `Pesanan Keranjang (${cartState.length} Produk)`);
      closeModal('cartBackdrop');
      const polarItemsList = isEn ? cartState.map((c) => ({
        title: c.titleEn || c.title,
        price: formatUsd(c.priceUsdNum || idrToCleanUsdNum(c.priceNum)),
        url: c.usdPaymentUrl || SITE_CONFIG.usdStoreUrl
      })) : [];
      const orderItems = cartState.map((c) => ({
        id: c.id,
        name: isEn ? (c.titleEn || c.title) : c.title,
        price: isEn ? (c.priceUsdNum || idrToCleanUsdNum(c.priceNum)) : (c.priceNum || parsePriceNum(c.price)),
        quantity: 1
      }));
      launchCheckoutGateway({
        title: orderTitle,
        price: totalStr,
        items: orderItems,
        paymentUrl: isEn
          ? (cartState.length === 1 ? (cartState[0].usdPaymentUrl || SITE_CONFIG.usdStoreUrl) : (polarItemsList[0]?.url || SITE_CONFIG.usdStoreUrl))
          : (cartState.length === 1 ? cartState[0].paymentUrl : '#checkout-mayar'),
        polarItems: polarItemsList,
        stack: titles,
        isUsd: isEn
      });
    });
  }

  const closeDemoSimBtn = document.getElementById('closeDemoSimBtn');
  if (closeDemoSimBtn) closeDemoSimBtn.addEventListener('click', () => closeModal('demoSimModal'));

  const closeDetailModalBtn = document.getElementById('closeDetailModalBtn');
  if (closeDetailModalBtn) closeDetailModalBtn.addEventListener('click', () => closeModal('detailModal'));

  const closeCheckoutBtn = document.getElementById('closeCheckoutBtn');
  if (closeCheckoutBtn) closeCheckoutBtn.addEventListener('click', () => closeModal('checkoutModal'));

  const customOrderBtn = document.getElementById('customOrderBtn');
  if (customOrderBtn) {
    customOrderBtn.addEventListener('click', (e) => {
      e.preventDefault();
      window.openCustomConsultModal();
    });
  }

  document.querySelectorAll('[data-legal]').forEach((link) => {
    link.addEventListener('click', (e) => {
      e.preventDefault();
      if (typeof window.openLegalModal === 'function') {
        window.openLegalModal(link.getAttribute('data-legal') || 'about');
      }
    });
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      ['demoSimModal', 'detailModal', 'cartBackdrop', 'checkoutModal'].forEach(closeModal);
      toggleAiChatWindow(false);
    }
  });
});

