(function () {
  'use strict';

  var STORAGE_KEY = 'ddev_restopos_state_v1';
  var UNLOCK_SESS_KEY = 'ddev_restopos_admin_unlocked_v1';
  var THEME_KEY = 'ddev_restopos_theme_v1';
  var LANG_KEY = 'ddev_restopos_lang_v1';

  function esc(val) {
    return String(val == null ? '' : val).replace(/[&<>"']/g, function (ch) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch];
    });
  }

  function hashPin(pin) {
    var s = 'DDV_RESTO_SALT_2026|' + String(pin || '');
    var h = 0x811c9dc5;
    for (var i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = (h + (h << 1) + (h << 4) + (h << 7) + (h << 8) + (h << 24)) >>> 0;
    }
    var h2 = 0x9e3779b9;
    for (var j = s.length - 1; j >= 0; j--) {
      h2 ^= s.charCodeAt(j);
      h2 = (h2 * 2654435761) >>> 0;
    }
    return h.toString(16).padStart(8, '0') + h2.toString(16).padStart(8, '0');
  }

  function computeVerifyCode(tx) {
    var payload = [tx.id, tx.tableLabel, Number(tx.total) || 0, tx.payMethod || '', tx.paidAt || ''].join('|');
    var h = 2166136261;
    for (var i = 0; i < payload.length; i++) {
      h ^= payload.charCodeAt(i);
      h = Math.imul(h, 16777619) >>> 0;
    }
    return 'VRF-' + h.toString(16).toUpperCase().padStart(8, '0');
  }

  function clampNum(v, min, max) {
    var n = Number(v);
    if (!Number.isFinite(n)) n = min || 0;
    if (min != null && n < min) n = min;
    if (max != null && n > max) n = max;
    return n;
  }

  function fmtMoney(n) {
    return 'Rp ' + Math.round(Number(n) || 0).toLocaleString('id-ID');
  }

  function uid(prefix) {
    return prefix + '-' + Math.random().toString(36).slice(2, 7).toUpperCase();
  }

  function nowIsoDate(offsetDays) {
    var d = new Date();
    d.setDate(d.getDate() + (offsetDays || 0));
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }

  function timeHhMm(ts) {
    var d = new Date(ts || Date.now());
    return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
  }

  function playKdsChime() {
    if (!state.kdsSound) return;
    try {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      var ctx = new AC();
      var osc = ctx.createOscillator();
      var gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(880, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(1174, ctx.currentTime + 0.14);
      gain.gain.setValueAtTime(0.08, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.25);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.26);
    } catch (e) {}
  }

  // Deterministic high-contrast matrix SVG for table QR cards (offline visual preview + exact URL printed below)
  function renderQrSvg(urlText) {
    var seed = 2166136261;
    for (var k = 0; k < urlText.length; k++) {
      seed ^= urlText.charCodeAt(k);
      seed = Math.imul(seed, 16777619) >>> 0;
    }
    var n = 21;
    var cells = [];
    function inFinder(r, c) {
      return (r < 7 && c < 7) || (r < 7 && c >= n - 7) || (r >= n - 7 && c < 7);
    }
    function finderDot(r, c) {
      var lr = r >= n - 7 ? r - (n - 7) : r;
      var lc = c >= n - 7 ? c - (n - 7) : c;
      if (lr === 0 || lr === 6 || lc === 0 || lc === 6) return true;
      if (lr >= 2 && lr <= 4 && lc >= 2 && lc <= 4) return true;
      return false;
    }
    var s = seed || 123456789;
    for (var r = 0; r < n; r++) {
      for (var c = 0; c < n; c++) {
        var dark = false;
        if (inFinder(r, c)) {
          dark = finderDot(r, c);
        } else if (r === 6 || c === 6) {
          dark = ((r + c) % 2 === 0);
        } else {
          s = (Math.imul(1664525, s) + 1013904223) >>> 0;
          dark = ((s >>> 24) & 1) === 1;
        }
        if (dark) cells.push('<rect x="' + c + '" y="' + r + '" width="1" height="1" fill="#0f172a"/>');
      }
    }
    return '<svg viewBox="-1 -1 23 23" width="160" height="160" style="background:#fff;border:1px solid #cbd5e1;border-radius:8px;">' + cells.join('') + '</svg>';
  }

  var I18N = {
    id: {
      tab_pos: 'Kasir & Order',
      tab_tables: 'Denah Meja & QR',
      tab_kds: 'Layar Dapur (KDS)',
      tab_qrmenu: 'Menu QR Pelanggan',
      tab_reports: 'Menu & Laporan',
      tab_settings: 'Pengaturan',
      lock_banner: 'Mode Terkunci (Kasir / QR Pelanggan): Edit harga menu, pajak, void transaksi, dan pengaturan outlet dilindungi PIN Admin.',
      btn_unlock_pin: 'Buka PIN Admin',
      mode_dinein: 'Dine-In (Meja)',
      mode_takeaway: 'Takeaway',
      mode_ojol: 'Ojol / Delivery',
      qrmenu_heading: 'Self-Order Menu Meja (Mode Pelanggan)',
      qrmenu_sub: 'Pelanggan memilih menu dari HP lalu mengirim langsung ke antrean Dapur tanpa akses kasir/admin.',
      theme_light: 'Terang',
      theme_dark: 'Gelap',
      send_kitchen: 'Kirim ke Dapur',
      pay_split: 'Bayar / Split'
    },
    en: {
      tab_pos: 'POS & Orders',
      tab_tables: 'Tables & QR',
      tab_kds: 'Kitchen Display',
      tab_qrmenu: 'Customer QR Menu',
      tab_reports: 'Menu & Reports',
      tab_settings: 'Settings',
      lock_banner: 'Locked Mode (Cashier / Guest QR): Menu pricing, tax settings, voiding bills & backups are Admin PIN protected.',
      btn_unlock_pin: 'Unlock Admin PIN',
      mode_dinein: 'Dine-In (Table)',
      mode_takeaway: 'Takeaway',
      mode_ojol: 'Delivery / App',
      qrmenu_heading: 'Table Self-Order Menu (Guest Mode)',
      qrmenu_sub: 'Guests browse & send orders directly to Kitchen Display without cashier/admin privileges.',
      theme_light: 'Light',
      theme_dark: 'Dark',
      send_kitchen: 'Send to Kitchen',
      pay_split: 'Pay / Split Bill'
    }
  };

  function buildSeedData() {
    var menu = [
      { id: 'MN-01', name: 'Nasi Goreng Kampung Spesial', cat: 'Makanan Utama', station: 'Dapur', price: 34000, available: true, desc: 'Telur mata sapi, ayam suwir & acar' },
      { id: 'MN-02', name: 'Ayam Bakar Madu Sambal Korek', cat: 'Makanan Utama', station: 'Dapur', price: 38000, available: true, desc: 'Nasi hangat, lalapan & sambal' },
      { id: 'MN-03', name: 'Rice Bowl Beef Teriyaki', cat: 'Makanan Utama', station: 'Dapur', price: 42000, available: true, desc: 'Daging sapi iris, wijen & scramble egg' },
      { id: 'MN-04', name: 'Mie Tektek Kuah Pedas', cat: 'Makanan Utama', station: 'Dapur', price: 29000, available: true, desc: 'Sayur sawi, bakso & kerupuk' },
      { id: 'MN-05', name: 'Spaghetti Carbonara Creamy', cat: 'Makanan Utama', station: 'Dapur', price: 44000, available: true, desc: 'Smoked beef, keju parmesan & garlic bread' },
      { id: 'MN-06', name: 'Kopi Susu Gula Aren Senja', cat: 'Kopi & Minuman', station: 'Bar', price: 24000, available: true, desc: 'Espresso arabika house blend + susu segar' },
      { id: 'MN-07', name: 'Matcha Latte Creamy Iced', cat: 'Kopi & Minuman', station: 'Bar', price: 28000, available: true, desc: 'Pure Uji Matcha + fresh milk' },
      { id: 'MN-08', name: 'Caramel Macchiato Iced', cat: 'Kopi & Minuman', station: 'Bar', price: 29000, available: true, desc: 'Espresso, vanila & caramel drizzle' },
      { id: 'MN-09', name: 'Lemon Tea Lychee Segar', cat: 'Kopi & Minuman', station: 'Bar', price: 21000, available: true, desc: 'Buah leci asli + daun mint' },
      { id: 'MN-10', name: 'Americano Single Origin', cat: 'Kopi & Minuman', station: 'Bar', price: 20000, available: true, desc: 'Hot atau Iced' },
      { id: 'MN-11', name: 'Kentang Goreng Truffle Mayo', cat: 'Snack & Dessert', station: 'Dapur', price: 26000, available: true, desc: 'Porsi sharing renyah' },
      { id: 'MN-12', name: 'Pisang Goreng Keju Cokelat', cat: 'Snack & Dessert', station: 'Dapur', price: 23000, available: true, desc: 'Topping melimpah' },
      { id: 'MN-13', name: 'Mix Platter Sosis & Nugget', cat: 'Snack & Dessert', station: 'Dapur', price: 36000, available: true, desc: 'Kentang, sosis bratwurst & onion ring' },
      { id: 'MN-14', name: 'Croissant Butter Almond', cat: 'Snack & Dessert', station: 'Dapur', price: 28000, available: false, desc: 'Stok batch hari ini habis (86)' },
      { id: 'MN-15', name: 'Paket Nongkrong Berdua', cat: 'Paket Hemat', station: 'Dapur', price: 98000, available: true, desc: '2 Makanan Utama + 2 Kopi Susu Aren' },
      { id: 'MN-16', name: 'Paket Rame Meeting (4 Org)', cat: 'Paket Hemat', station: 'Dapur', price: 185000, available: true, desc: '4 Rice Bowl + 1 Mix Platter + 4 Iced Tea' }
    ];

    var tables = [
      { id: 'M-01', name: 'Meja M-01', zone: 'Indoor Utama', seats: 4, status: 'occupied', guestName: 'Kak Riko', openedAt: Date.now() - 28 * 60000, openItems: [{ menuId: 'MN-01', qty: 2, note: 'Sedang', sent: true }, { menuId: 'MN-06', qty: 2, note: 'Less Ice', sent: true }], discountPct: 0 },
      { id: 'M-02', name: 'Meja M-02', zone: 'Indoor Utama', seats: 2, status: 'vacant', guestName: '', openedAt: 0, openItems: [], discountPct: 0 },
      { id: 'M-03', name: 'Meja M-03', zone: 'Indoor Utama', seats: 4, status: 'billing', guestName: 'Ibu Nita', openedAt: Date.now() - 52 * 60000, openItems: [{ menuId: 'MN-03', qty: 1, note: '', sent: true }, { menuId: 'MN-07', qty: 2, note: 'No Sugar', sent: true }, { menuId: 'MN-11', qty: 1, note: '', sent: true }], discountPct: 10 },
      { id: 'M-04', name: 'Meja M-04', zone: 'Indoor Utama', seats: 4, status: 'vacant', guestName: '', openedAt: 0, openItems: [], discountPct: 0 },
      { id: 'M-05', name: 'Meja M-05', zone: 'Indoor Utama', seats: 2, status: 'vacant', guestName: '', openedAt: 0, openItems: [], discountPct: 0 },
      { id: 'T-01', name: 'Terrace T-01', zone: 'Terrace Outdoor', seats: 4, status: 'vacant', guestName: '', openedAt: 0, openItems: [], discountPct: 0 },
      { id: 'T-02', name: 'Terrace T-02', zone: 'Terrace Outdoor', seats: 4, status: 'vacant', guestName: '', openedAt: 0, openItems: [], discountPct: 0 },
      { id: 'T-03', name: 'Terrace T-03', zone: 'Terrace Outdoor', seats: 6, status: 'vacant', guestName: '', openedAt: 0, openItems: [], discountPct: 0 },
      { id: 'VIP-1', name: 'VIP Room 1', zone: 'VIP Room', seats: 8, status: 'occupied', guestName: 'Tim Agency', openedAt: Date.now() - 14 * 60000, openItems: [{ menuId: 'MN-16', qty: 1, note: 'Sambal pisah', sent: true }, { menuId: 'MN-08', qty: 2, note: '', sent: true }], discountPct: 0 },
      { id: 'VIP-2', name: 'VIP Room 2', zone: 'VIP Room', seats: 8, status: 'vacant', guestName: '', openedAt: 0, openItems: [], discountPct: 0 }
    ];

    var kdsTickets = [
      { id: 'KDS-104', tableLabel: 'VIP Room 1', mode: 'Dine-In', guest: 'Tim Agency', status: 'queue', createdAt: Date.now() - 5 * 60000, items: [{ name: 'Paket Rame Meeting (4 Org)', qty: 1, station: 'Dapur', note: 'Sambal pisah' }, { name: 'Caramel Macchiato Iced', qty: 2, station: 'Bar', note: '' }] },
      { id: 'KDS-103', tableLabel: 'Takeaway #12', mode: 'Takeaway', guest: 'Mbak Sari', status: 'cooking', createdAt: Date.now() - 9 * 60000, items: [{ name: 'Ayam Bakar Madu Sambal Korek', qty: 2, station: 'Dapur', note: 'Pedas' }, { name: 'Kopi Susu Gula Aren Senja', qty: 1, station: 'Bar', note: '' }] },
      { id: 'KDS-102', tableLabel: 'Meja M-01', mode: 'Dine-In', guest: 'Kak Riko', status: 'ready', createdAt: Date.now() - 14 * 60000, items: [{ name: 'Nasi Goreng Kampung Spesial', qty: 2, station: 'Dapur', note: 'Sedang' }] },
      { id: 'KDS-101', tableLabel: 'Meja M-03', mode: 'Dine-In', guest: 'Ibu Nita', status: 'done', createdAt: Date.now() - 38 * 60000, items: [{ name: 'Rice Bowl Beef Teriyaki', qty: 1, station: 'Dapur', note: '' }, { name: 'Matcha Latte Creamy Iced', qty: 2, station: 'Bar', note: 'No Sugar' }] }
    ];

    var today = nowIsoDate(0);
    var transactions = [
      { id: 'ORD-8805', date: today, time: '14:15', mode: 'Dine-In', tableLabel: 'Meja M-04', guest: 'Bpk. Doni', payMethod: 'QRIS', subtotal: 142000, discountAmt: 0, serviceAmt: 7100, taxAmt: 14910, total: 164010, paidCash: 164010, changeAmt: 0, items: [{ name: 'Paket Nongkrong Berdua', qty: 1, price: 98000 }, { name: 'Spaghetti Carbonara Creamy', qty: 1, price: 44000 }] },
      { id: 'ORD-8804', date: today, time: '13:40', mode: 'Ojol', tableLabel: 'GoFood #419', guest: 'Driver Gojek', payMethod: 'Ojol / Transfer', subtotal: 76000, discountAmt: 0, serviceAmt: 0, taxAmt: 7600, total: 83600, paidCash: 83600, changeAmt: 0, items: [{ name: 'Ayam Bakar Madu Sambal Korek', qty: 2, price: 38000 }] },
      { id: 'ORD-8803', date: today, time: '12:55', mode: 'Dine-In', tableLabel: 'Terrace T-01', guest: 'Lia & Friends', payMethod: 'Tunai', subtotal: 95000, discountAmt: 9500, serviceAmt: 4275, taxAmt: 8978, total: 98753, paidCash: 100000, changeAmt: 1247, items: [{ name: 'Rice Bowl Beef Teriyaki', qty: 1, price: 42000 }, { name: 'Kopi Susu Gula Aren Senja', qty: 1, price: 24000 }, { name: 'Caramel Macchiato Iced', qty: 1, price: 29000 }] },
      { id: 'ORD-8802', date: today, time: '11:20', mode: 'Takeaway', tableLabel: 'Takeaway #09', guest: 'Andre', payMethod: 'QRIS', subtotal: 48000, discountAmt: 0, serviceAmt: 0, taxAmt: 4800, total: 52800, paidCash: 52800, changeAmt: 0, items: [{ name: 'Kopi Susu Gula Aren Senja', qty: 2, price: 24000 }] },
      { id: 'ORD-8801', date: nowIsoDate(-1), time: '19:45', mode: 'Dine-In', tableLabel: 'VIP Room 2', guest: 'Keluarga H. Budi', payMethod: 'Kartu Debit', subtotal: 256000, discountAmt: 25600, serviceAmt: 11520, taxAmt: 24192, total: 266112, paidCash: 266112, changeAmt: 0, items: [{ name: 'Paket Rame Meeting (4 Org)', qty: 1, price: 185000 }, { name: 'Pisang Goreng Keju Cokelat', qty: 2, price: 23000 }, { name: 'Lemon Tea Lychee Segar', qty: 1, price: 25000 }] }
    ];

    return {
      settings: {
        restoName: 'Kopi & Dapur Senja',
        address: 'Jl. Kemang Timur No. 14, Jakarta Selatan',
        phone: '021-798-4410 • @kopisenja.id',
        taxPct: 10,
        servicePct: 5,
        thermalWidth: '80',
        pinHash: hashPin('2026')
      },
      kdsSound: true,
      menu: menu,
      tables: tables,
      kdsTickets: kdsTickets,
      transactions: transactions
    };
  }

  function loadState() {
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        var parsed = JSON.parse(raw);
        if (parsed && parsed.settings && Array.isArray(parsed.menu) && Array.isArray(parsed.tables)) {
          if (!parsed.settings.pinHash) parsed.settings.pinHash = hashPin('2026');
          if (!Array.isArray(parsed.kdsTickets)) parsed.kdsTickets = [];
          if (!Array.isArray(parsed.transactions)) parsed.transactions = [];
          return parsed;
        }
      }
    } catch (e) {}
    var seed = buildSeedData();
    saveState(seed);
    return seed;
  }

  function saveState(st) {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(st)); } catch (e) {}
  }

  var state = loadState();
  var activeTab = 'pos';
  var posMode = 'dinein'; // dinein | takeaway | ojol
  var selectedTableId = state.tables[0] ? state.tables[0].id : '';
  var activeCat = 'ALL';
  var draftCart = []; // used for takeaway / ojol
  var draftGuest = '';
  var draftDiscountPct = 0;

  var qrTableId = state.tables[0] ? state.tables[0].id : 'M-01';
  var qrCart = [];

  var lang = (function () {
    try {
      var qp = new URLSearchParams(window.location.search || '').get('lang');
      if (qp === 'en' || qp === 'id') return qp;
      var saved = localStorage.getItem(LANG_KEY);
      if (saved === 'en' || saved === 'id') return saved;
    } catch (e) {}
    return 'id';
  })();

  function isAdminUnlocked() {
    try {
      var qp = new URLSearchParams(window.location.search || '');
      if (qp.get('mode') === 'menu' && sessionStorage.getItem(UNLOCK_SESS_KEY) == null) {
        sessionStorage.setItem(UNLOCK_SESS_KEY, '0');
      }
      var v = sessionStorage.getItem(UNLOCK_SESS_KEY);
      if (v === null) {
        sessionStorage.setItem(UNLOCK_SESS_KEY, '1');
        return true;
      }
      return v === '1';
    } catch (e) {
      return true;
    }
  }

  function setAdminUnlocked(val) {
    try { sessionStorage.setItem(UNLOCK_SESS_KEY, val ? '1' : '0'); } catch (e) {}
    renderAll();
  }

  function showToast(msg, isErr) {
    var wrap = document.getElementById('toastWrap');
    if (!wrap) return;
    while (wrap.children.length >= 2) wrap.removeChild(wrap.firstChild);
    var el = document.createElement('div');
    el.className = 'toast' + (isErr ? ' toast-err' : '');
    el.textContent = msg;
    wrap.appendChild(el);
    setTimeout(function () {
      if (el.parentNode) el.parentNode.removeChild(el);
    }, 2400);
  }

  function openModal(title, bodyHtml, footHtml, isSm) {
    document.getElementById('modalTitle').textContent = title;
    document.getElementById('modalBody').innerHTML = bodyHtml;
    document.getElementById('modalFoot').innerHTML = footHtml || '';
    document.getElementById('modalBox').className = 'modal' + (isSm ? ' modal-sm' : '');
    document.getElementById('modalBackdrop').classList.remove('hidden');
  }

  function closeModal() {
    document.getElementById('modalBackdrop').classList.add('hidden');
  }

  function openPinModal(onOk) {
    openModal(
      lang === 'en' ? 'Admin PIN Required' : 'Masukkan PIN Admin',
      '<p style="margin:0;font-size:12.5px;color:var(--text-subtle);">Masukkan PIN Admin untuk mengubah harga menu, diskon >20%, pajak, atau membatalkan transaksi. <em>(Default: 2026)</em></p>' +
      '<form id="pinForm"><div class="field"><label>PIN Admin</label><input type="password" id="pinModalInp" class="input" autocomplete="off" required /></div></form>',
      '<button type="button" class="btn" id="pinCancelBtn">Batal</button>' +
      '<button type="submit" form="pinForm" class="btn btn-primary">Buka Kunci</button>',
      true
    );
    setTimeout(function () {
      var inp = document.getElementById('pinModalInp');
      if (inp) inp.focus();
    }, 30);
    document.getElementById('pinCancelBtn').onclick = closeModal;
    document.getElementById('pinForm').onsubmit = function (e) {
      e.preventDefault();
      var val = document.getElementById('pinModalInp').value;
      if (hashPin(val) === state.settings.pinHash) {
        setAdminUnlocked(true);
        closeModal();
        showToast(lang === 'en' ? 'Admin unlocked.' : 'Akses Admin aktif.');
        if (typeof onOk === 'function') onOk();
      } else {
        showToast(lang === 'en' ? 'Wrong PIN.' : 'PIN Admin salah!', true);
      }
    };
  }

  function requireAdmin(cb) {
    if (isAdminUnlocked()) return true;
    openPinModal(cb);
    return false;
  }

  // Authoritative server-style calculation helper (never trusts client prices)
  function calcOrderTotals(items, discountPct, mode) {
    var subtotal = 0;
    var detailed = [];
    (items || []).forEach(function (it) {
      var m = state.menu.find(function (x) { return x.id === it.menuId; });
      if (!m) return;
      var q = clampNum(it.qty, 1, 999);
      var line = (Number(m.price) || 0) * q;
      subtotal += line;
      detailed.push({ menuId: m.id, name: m.name, station: m.station, price: Number(m.price) || 0, qty: q, note: it.note || '', lineTotal: line });
    });
    var dPct = clampNum(discountPct, 0, isAdminUnlocked() ? 100 : 20);
    var discountAmt = Math.round(subtotal * (dPct / 100));
    var afterDisc = Math.max(0, subtotal - discountAmt);
    var svcPct = mode === 'dinein' ? clampNum(state.settings.servicePct, 0, 20) : 0;
    var serviceAmt = Math.round(afterDisc * (svcPct / 100));
    var taxPct = clampNum(state.settings.taxPct, 0, 25);
    var taxAmt = Math.round((afterDisc + serviceAmt) * (taxPct / 100));
    var grandTotal = afterDisc + serviceAmt + taxAmt;
    return {
      items: detailed,
      subtotal: subtotal,
      discountPct: dPct,
      discountAmt: discountAmt,
      servicePct: svcPct,
      serviceAmt: serviceAmt,
      taxPct: taxPct,
      taxAmt: taxAmt,
      total: grandTotal
    };
  }

  function getActiveTable() {
    return state.tables.find(function (t) { return t.id === selectedTableId; }) || state.tables[0] || null;
  }

  function getCurrentCartRef() {
    if (posMode === 'dinein') {
      var t = getActiveTable();
      if (!t) return { items: [], guest: '', discountPct: 0 };
      if (!Array.isArray(t.openItems)) t.openItems = [];
      return { items: t.openItems, guest: t.guestName || '', discountPct: t.discountPct || 0, table: t };
    }
    return { items: draftCart, guest: draftGuest, discountPct: draftDiscountPct, table: null };
  }

  function addItemToCart(menuId, customNote) {
    var m = state.menu.find(function (x) { return x.id === menuId; });
    if (!m || !m.available) {
      showToast('Menu sedang habis (86)!', true);
      return;
    }
    var ref = getCurrentCartRef();
    var note = String(customNote || '').trim();
    var existing = ref.items.find(function (x) { return x.menuId === menuId && (x.note || '') === note; });
    if (existing) existing.qty += 1;
    else ref.items.push({ menuId: menuId, qty: 1, note: note, sent: false });

    if (ref.table) {
      if (ref.table.status === 'vacant') {
        ref.table.status = 'occupied';
        ref.table.openedAt = Date.now();
      }
      saveState(state);
    }
    renderPos();
    renderTables();
  }

  function renderAdminChrome() {
    var unlocked = isAdminUnlocked();
    document.getElementById('topBrandName').textContent = state.settings.restoName || 'Ddev RestoPOS';
    document.getElementById('adminLockLabel').textContent = unlocked
      ? (lang === 'en' ? 'Admin Active' : 'Admin Aktif')
      : (lang === 'en' ? 'Locked' : 'Terkunci');
    document.getElementById('lockNoticeBar').classList.toggle('hidden', unlocked);
    document.querySelectorAll('.admin-only-btn').forEach(function (el) {
      el.classList.toggle('hidden', !unlocked);
    });
    var activeKds = state.kdsTickets.filter(function (k) { return k.status !== 'done'; }).length;
    var badge = document.getElementById('kdsQueueBadge');
    badge.textContent = String(activeKds);
    badge.classList.toggle('hidden', activeKds === 0);
  }

  function renderPos() {
    document.querySelectorAll('#orderModeStrip .mode-pill').forEach(function (b) {
      b.classList.toggle('active', b.getAttribute('data-mode') === posMode);
    });

    var strip = document.getElementById('posTableStrip');
    if (posMode === 'dinein') {
      strip.classList.remove('hidden');
      strip.innerHTML = state.tables.map(function (t) {
        var sel = t.id === selectedTableId ? ' selected' : '';
        var cnt = (t.openItems || []).reduce(function (s, i) { return s + i.qty; }, 0);
        return '<button type="button" class="tchip st-' + esc(t.status) + sel + '" data-act="sel-table" data-id="' + esc(t.id) + '">' +
          esc(t.name) + (cnt ? ' <span class="mono">(' + cnt + ')</span>' : '') +
        '</button>';
      }).join('');
    } else {
      strip.classList.add('hidden');
    }

    var cats = ['ALL'].concat(Array.from(new Set(state.menu.map(function (m) { return m.cat; }))));
    document.getElementById('posCategoryRow').innerHTML = cats.map(function (c) {
      return '<button type="button" class="cat-btn' + (activeCat === c ? ' active' : '') + '" data-act="sel-cat" data-id="' + esc(c) + '">' + esc(c === 'ALL' ? (lang === 'en' ? 'All Menu' : 'Semua Menu') : c) + '</button>';
    }).join('');

    var q = (document.getElementById('menuSearchInput').value || '').trim().toLowerCase();
    var filteredMenu = state.menu.filter(function (m) {
      if (activeCat !== 'ALL' && m.cat !== activeCat) return false;
      if (q && [m.name, m.cat, m.desc].join(' ').toLowerCase().indexOf(q) === -1) return false;
      return true;
    });

    document.getElementById('posMenuGrid').innerHTML = filteredMenu.map(function (m) {
      var disabled = !m.available ? ' disabled' : '';
      var badge = !m.available
        ? '<span class="pill pill-danger">Habis (86)</span>'
        : '<span class="pill pill-neutral">' + esc(m.station) + '</span>';
      return '<button type="button" class="menu-card" data-act="add-menu" data-id="' + esc(m.id) + '"' + disabled + '>' +
        '<div style="display:flex;justify-content:space-between;align-items:center;gap:4px;"><span class="menu-tag">' + esc(m.cat) + '</span>' + badge + '</div>' +
        '<div class="menu-title">' + esc(m.name) + '</div>' +
        '<div class="menu-desc">' + esc(m.desc) + '</div>' +
        '<div class="menu-foot"><span class="menu-price mono">' + fmtMoney(m.price) + '</span>' + (m.available ? '<span class="pill pill-primary">+ Tambah</span>' : '') + '</div>' +
      '</button>';
    }).join('');

    // Render Right Cart
    var ref = getCurrentCartRef();
    var tbl = ref.table;
    document.getElementById('cartHeaderTitle').textContent = posMode === 'dinein' && tbl
      ? (tbl.name + ' (Open Bill)')
      : (posMode === 'takeaway' ? 'Order Takeaway' : 'Order Ojol / Delivery');
    document.getElementById('cartHeaderSub').textContent = posMode === 'dinein' && tbl
      ? (tbl.zone + ' • Kapasitas ' + tbl.seats + ' kursi')
      : (lang === 'en' ? 'Add items & send to kitchen or pay' : 'Tambahkan item lalu kirim ke dapur atau bayar');

    document.getElementById('cartGuestInput').value = ref.guest || '';
    document.getElementById('cartDiscountInput').value = String(ref.discountPct || 0);

    var calc = calcOrderTotals(ref.items, ref.discountPct, posMode);
    var cartWrap = document.getElementById('cartItemsWrap');
    if (!calc.items.length) {
      cartWrap.innerHTML = '<div style="text-align:center;padding:24px 10px;color:var(--text-subtle);font-size:12.5px;">Belum ada item dipilih. Klik kartu menu di sebelah kiri.</div>';
    } else {
      cartWrap.innerHTML = ref.items.map(function (it, idx) {
        var m = state.menu.find(function (x) { return x.id === it.menuId; });
        if (!m) return '';
        return '<div class="cart-row">' +
          '<div style="min-width:0;flex:1;">' +
            '<div style="font-weight:700;font-size:12.5px;">' + esc(m.name) + (it.sent ? ' <span class="pill pill-success" style="font-size:10px;padding:1px 5px;">Dapur</span>' : '') + '</div>' +
            '<div class="mono" style="font-size:11.5px;color:var(--text-subtle);">' + fmtMoney(m.price) + (it.note ? ' • ' + esc(it.note) : '') + '</div>' +
          '</div>' +
          '<div class="qty-box">' +
            '<button type="button" class="qty-btn" data-act="cart-dec" data-idx="' + idx + '">-</button>' +
            '<span class="mono" style="min-width:20px;text-align:center;font-weight:800;">' + it.qty + '</span>' +
            '<button type="button" class="qty-btn" data-act="cart-inc" data-idx="' + idx + '">+</button>' +
            '<button type="button" class="qty-btn" data-act="cart-note" data-idx="' + idx + '" title="Catatan Dapur">N</button>' +
          '</div>' +
        '</div>';
      }).join('');
    }

    document.getElementById('cartTotalsBox').innerHTML =
      '<div class="totals-row"><span>Subtotal</span><span class="mono">' + fmtMoney(calc.subtotal) + '</span></div>' +
      (calc.discountAmt > 0 ? '<div class="totals-row" style="color:var(--success);"><span>Diskon (' + calc.discountPct + '%)</span><span class="mono">-' + fmtMoney(calc.discountAmt) + '</span></div>' : '') +
      (calc.serviceAmt > 0 ? '<div class="totals-row"><span>Service Charge (' + calc.servicePct + '%)</span><span class="mono">' + fmtMoney(calc.serviceAmt) + '</span></div>' : '') +
      '<div class="totals-row"><span>Pajak PB1 (' + calc.taxPct + '%)</span><span class="mono">' + fmtMoney(calc.taxAmt) + '</span></div>' +
      '<div class="totals-row totals-grand"><span>TOTAL</span><span class="mono">' + fmtMoney(calc.total) + '</span></div>';

    document.getElementById('printOpenBillBtn').classList.toggle('hidden', calc.items.length === 0);
  }

  function renderTables() {
    var zSel = document.getElementById('tableZoneFilter');
    var curZ = zSel.value || 'ALL';
    var zones = Array.from(new Set(state.tables.map(function (t) { return t.zone; })));
    zSel.innerHTML = '<option value="ALL">Semua Area</option>' + zones.map(function (z) {
      return '<option value="' + esc(z) + '"' + (curZ === z ? ' selected' : '') + '>' + esc(z) + '</option>';
    }).join('');
    var stFilter = document.getElementById('tableStatusFilter').value || 'ALL';

    var list = state.tables.filter(function (t) {
      if (zSel.value !== 'ALL' && t.zone !== zSel.value) return false;
      if (stFilter !== 'ALL' && t.status !== stFilter) return false;
      return true;
    });

    var unlocked = isAdminUnlocked();
    document.getElementById('floorGrid').innerHTML = list.map(function (t) {
      var stLabel = t.status === 'vacant' ? 'Kosong' : (t.status === 'billing' ? 'Minta Bill' : 'Terisi');
      var stClass = t.status === 'vacant' ? 'pill-neutral' : (t.status === 'billing' ? 'pill-danger' : 'pill-primary');
      var calc = calcOrderTotals(t.openItems, t.discountPct, 'dinein');
      var mins = t.openedAt ? Math.max(1, Math.round((Date.now() - t.openedAt) / 60000)) : 0;

      return '<article class="table-card st-' + esc(t.status) + '">' +
        '<div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;">' +
          '<div><div style="font-size:15.5px;font-weight:800;">' + esc(t.name) + '</div><div style="font-size:11.5px;color:var(--text-subtle);">' + esc(t.zone) + ' &bull; ' + t.seats + ' kursi</div></div>' +
          '<span class="pill ' + stClass + '">' + stLabel + '</span>' +
        '</div>' +
        (calc.items.length
          ? '<div style="background:var(--surface-2);padding:8px 10px;border-radius:8px;font-size:12px;"><div><strong>' + esc(t.guestName || 'Tamu Meja') + '</strong> (' + mins + ' mnt)</div><div class="mono" style="font-weight:800;color:var(--primary-text);margin-top:2px;">' + fmtMoney(calc.total) + ' (' + calc.items.length + ' menu)</div></div>'
          : '<div style="font-size:12px;color:var(--text-subtle);">Siap menerima tamu baru</div>') +
        '<div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:auto;">' +
          '<button type="button" class="btn btn-primary btn-xs" data-act="open-table-pos" data-id="' + esc(t.id) + '">Buka Order</button>' +
          '<button type="button" class="btn btn-xs" data-act="show-qr" data-id="' + esc(t.id) + '">QR Menu</button>' +
          (calc.items.length ? '<button type="button" class="btn btn-xs" data-act="move-table" data-id="' + esc(t.id) + '">Pindah</button>' : '') +
          (unlocked && !calc.items.length ? '<button type="button" class="btn btn-xs" data-act="del-table" data-id="' + esc(t.id) + '">Hapus</button>' : '') +
        '</div>' +
      '</article>';
    }).join('');
  }

  function renderKds() {
    var station = document.getElementById('kdsStationFilter').value || 'ALL';
    document.getElementById('kdsSoundBtn').textContent = 'Bel Notifikasi: ' + (state.kdsSound ? 'Aktif' : 'Mati');

    var cols = [
      { key: 'queue', title: 'Antrean Masuk (Queue)', pill: 'pill-primary', nextLbl: 'Mulai Masak →', nextKey: 'cooking' },
      { key: 'cooking', title: 'Sedang Dimasak', pill: 'pill-warning', nextLbl: 'Siap Saji →', nextKey: 'ready' },
      { key: 'ready', title: 'Siap Diantar / Selesai', pill: 'pill-success', nextLbl: 'Tandai Diantar', nextKey: 'done' }
    ];

    document.getElementById('kdsBoard').innerHTML = cols.map(function (col) {
      var tickets = state.kdsTickets.filter(function (tk) {
        if (tk.status !== col.key) return false;
        if (station === 'ALL') return true;
        return tk.items.some(function (it) { return it.station === station; });
      });

      var body = !tickets.length
        ? '<div style="text-align:center;color:var(--text-subtle);font-size:12px;padding:24px 8px;">Tidak ada tiket.</div>'
        : tickets.map(function (tk) {
            var filteredItems = station === 'ALL' ? tk.items : tk.items.filter(function (i) { return i.station === station; });
            var mins = Math.max(1, Math.round((Date.now() - (tk.createdAt || Date.now())) / 60000));
            return '<div class="kds-ticket st-' + esc(tk.status) + '">' +
              '<div style="display:flex;justify-content:space-between;align-items:center;">' +
                '<div><strong>' + esc(tk.tableLabel) + '</strong> <span class="mono" style="font-size:11px;color:var(--text-subtle);">(' + esc(tk.id) + ')</span></div>' +
                '<span class="pill ' + (mins > 12 ? 'pill-danger' : col.pill) + '">' + mins + ' mnt</span>' +
              '</div>' +
              (tk.guest ? '<div style="font-size:11.5px;color:var(--text-subtle);">Tamu: ' + esc(tk.guest) + ' • ' + esc(tk.mode) + '</div>' : '') +
              '<ul class="kds-item-list">' +
                filteredItems.map(function (it) {
                  return '<li><strong>' + it.qty + 'x</strong> ' + esc(it.name) + (it.note ? ' <span style="color:var(--primary-text);font-weight:700;">(' + esc(it.note) + ')</span>' : '') + '</li>';
                }).join('') +
              '</ul>' +
              '<button type="button" class="btn btn-primary btn-xs" data-act="kds-next" data-id="' + esc(tk.id) + '" data-next="' + esc(col.nextKey) + '">' + col.nextLbl + '</button>' +
            '</div>';
          }).join('');

      return '<div class="kds-col">' +
        '<div class="kds-col-head"><span>' + col.title + '</span><span class="pill ' + col.pill + '">' + tickets.length + '</span></div>' +
        body +
      '</div>';
    }).join('');
  }

  function renderQrMenuTab() {
    var sel = document.getElementById('qrTableSelect');
    sel.innerHTML = state.tables.map(function (t) {
      return '<option value="' + esc(t.id) + '"' + (t.id === qrTableId ? ' selected' : '') + '>' + esc(t.name) + '</option>';
    }).join('');
    var tbl = state.tables.find(function (t) { return t.id === qrTableId; }) || state.tables[0];
    document.getElementById('qrChosenTableLabel').textContent = tbl ? tbl.name : 'M-01';

    document.getElementById('qrCustomerMenuGrid').innerHTML = state.menu.map(function (m) {
      return '<button type="button" class="menu-card" data-act="qr-add" data-id="' + esc(m.id) + '"' + (!m.available ? ' disabled' : '') + '>' +
        '<div style="display:flex;justify-content:space-between;"><span class="menu-tag">' + esc(m.cat) + '</span>' + (!m.available ? '<span class="pill pill-danger">' + (lang === 'en' ? 'Sold Out' : 'Habis') + '</span>' : '') + '</div>' +
        '<div class="menu-title">' + esc(m.name) + '</div>' +
        '<div class="menu-desc">' + esc(m.desc) + '</div>' +
        '<div class="menu-foot"><span class="menu-price mono">' + fmtMoney(m.price) + '</span>' + (m.available ? '<span class="pill pill-primary">' + (lang === 'en' ? '+ Select' : '+ Pilih') + '</span>' : '') + '</div>' +
      '</button>';
    }).join('');

    var wrap = document.getElementById('qrCustomerCartWrap');
    var calc = calcOrderTotals(qrCart, 0, 'dinein');
    if (!calc.items.length) {
      wrap.innerHTML = '<div style="text-align:center;color:var(--text-subtle);padding:18px;font-size:12.5px;">' + (lang === 'en' ? 'Select items to order straight from your table.' : 'Pilih menu favorit Anda untuk dipesan dari meja.') + '</div>';
    } else {
      wrap.innerHTML = qrCart.map(function (it, idx) {
        var m = state.menu.find(function (x) { return x.id === it.menuId; });
        if (!m) return '';
        return '<div class="cart-row"><div><strong>' + esc(m.name) + '</strong><div class="mono" style="font-size:11.5px;color:var(--text-subtle);">' + fmtMoney(m.price) + '</div></div>' +
          '<div class="qty-box"><button type="button" class="qty-btn" data-act="qr-dec" data-idx="' + idx + '">-</button><span class="mono" style="min-width:20px;text-align:center;font-weight:800;">' + it.qty + '</span><button type="button" class="qty-btn" data-act="qr-inc" data-idx="' + idx + '">+</button></div></div>';
      }).join('');
    }
    document.getElementById('qrCustomerTotals').innerHTML =
      '<div class="totals-row"><span>Subtotal</span><span class="mono">' + fmtMoney(calc.subtotal) + '</span></div>' +
      '<div class="totals-row"><span>' + (lang === 'en' ? 'Service & Tax' : 'Service &amp; PB1') + '</span><span class="mono">' + fmtMoney(calc.serviceAmt + calc.taxAmt) + '</span></div>' +
      '<div class="totals-row totals-grand"><span>' + (lang === 'en' ? 'Estimated Total' : 'Estimasi Total') + '</span><span class="mono">' + fmtMoney(calc.total) + '</span></div>';

    var activeBill = tbl ? calcOrderTotals(tbl.openItems, tbl.discountPct, 'dinein') : null;
    document.getElementById('qrTableStatusBox').innerHTML = activeBill && activeBill.items.length
      ? (lang === 'en' ? 'Current Table Open Bill: ' : 'Open Bill meja saat ini: ') + '<strong class="mono">' + fmtMoney(activeBill.total) + '</strong> (' + activeBill.items.length + (lang === 'en' ? ' items sent).' : ' item di dapur/meja).')
      : (lang === 'en' ? 'No active open bill on this table yet.' : 'Belum ada tagihan aktif di meja ini.');
  }

  function renderReports() {
    var today = nowIsoDate(0);
    var todayTx = state.transactions.filter(function (t) { return t.date === today; });
    var todayRev = todayTx.reduce(function (s, t) { return s + (Number(t.total) || 0); }, 0);
    var allRev = state.transactions.reduce(function (s, t) { return s + (Number(t.total) || 0); }, 0);
    var openTotal = state.tables.reduce(function (s, tb) {
      return s + calcOrderTotals(tb.openItems, tb.discountPct, 'dinein').total;
    }, 0);

    document.getElementById('reportKpis').innerHTML =
      '<div class="card"><div style="font-size:12px;color:var(--text-subtle);font-weight:700;">Omzet Lunas Hari Ini</div><div class="kpi-val mono" style="color:var(--success);">' + fmtMoney(todayRev) + '</div><div style="font-size:11.5px;color:var(--text-subtle);">' + todayTx.length + ' transaksi selesai</div></div>' +
      '<div class="card"><div style="font-size:12px;color:var(--text-subtle);font-weight:700;">Meja Masih Open Bill</div><div class="kpi-val mono" style="color:var(--primary-text);">' + fmtMoney(openTotal) + '</div><div style="font-size:11.5px;color:var(--text-subtle);">' + state.tables.filter(function (t) { return (t.openItems || []).length > 0; }).length + ' meja aktif</div></div>' +
      '<div class="card"><div style="font-size:12px;color:var(--text-subtle);font-weight:700;">Total Akumulasi Penjualan</div><div class="kpi-val mono">' + fmtMoney(allRev) + '</div><div style="font-size:11.5px;color:var(--text-subtle);">' + state.transactions.length + ' transaksi tercatat</div></div>' +
      '<div class="card"><div style="font-size:12px;color:var(--text-subtle);font-weight:700;">Menu Aktif / Habis (86)</div><div class="kpi-val mono">' + state.menu.filter(function (m) { return m.available; }).length + ' / ' + state.menu.length + '</div><div style="font-size:11.5px;color:var(--text-subtle);">' + state.menu.filter(function (m) { return !m.available; }).length + ' menu habis</div></div>';

    var unlocked = isAdminUnlocked();
    document.getElementById('txHistoryBody').innerHTML = state.transactions.map(function (tx) {
      return '<tr>' +
        '<td><strong>' + esc(tx.id) + '</strong><br><span style="font-size:11.5px;color:var(--text-subtle);">' + esc(tx.tableLabel) + '</span></td>' +
        '<td class="mono nowrap">' + esc(tx.date) + ' ' + esc(tx.time) + '</td>' +
        '<td><span class="pill pill-neutral">' + esc(tx.payMethod) + '</span></td>' +
        '<td class="mono nowrap"><strong>' + fmtMoney(tx.total) + '</strong></td>' +
        '<td class="nowrap"><button type="button" class="btn btn-xs" data-act="print-tx" data-id="' + esc(tx.id) + '">Struk</button>' +
        (unlocked ? ' <button type="button" class="btn btn-xs" data-act="void-tx" data-id="' + esc(tx.id) + '" title="Void">&times;</button>' : '') + '</td>' +
      '</tr>';
    }).join('');

    document.getElementById('menuMgmtBody').innerHTML = state.menu.map(function (m) {
      return '<tr>' +
        '<td><strong>' + esc(m.name) + '</strong><br><span style="font-size:11px;color:var(--text-subtle);">' + esc(m.cat) + '</span></td>' +
        '<td>' + esc(m.station) + '</td>' +
        '<td class="mono nowrap">' + fmtMoney(m.price) + '</td>' +
        '<td>' + (m.available ? '<span class="pill pill-success">Tersedia</span>' : '<span class="pill pill-danger">Habis (86)</span>') + '</td>' +
        '<td class="nowrap">' +
          '<button type="button" class="btn btn-xs" data-act="toggle-stock" data-id="' + esc(m.id) + '">' + (m.available ? 'Set 86' : 'Aktifkan') + '</button>' +
          (unlocked ? ' <button type="button" class="btn btn-xs" data-act="edit-menu" data-id="' + esc(m.id) + '">Edit</button>' : '') +
        '</td>' +
      '</tr>';
    }).join('');
  }

  function renderSettings() {
    var s = state.settings;
    document.getElementById('setRestoName').value = s.restoName || '';
    document.getElementById('setRestoAddr').value = s.address || '';
    document.getElementById('setRestoPhone').value = s.phone || '';
    document.getElementById('setThermalWidth').value = String(s.thermalWidth || '80');
    document.getElementById('setTaxPct').value = Number(s.taxPct) || 0;
    document.getElementById('setServicePct').value = Number(s.servicePct) || 0;
  }

  function renderAll() {
    renderAdminChrome();
    renderPos();
    renderTables();
    renderKds();
    renderQrMenuTab();
    renderReports();
    renderSettings();
  }

  function switchTab(tabId) {
    activeTab = tabId;
    document.querySelectorAll('.top-tabs .tab-btn').forEach(function (b) {
      b.classList.toggle('active', b.getAttribute('data-tab') === tabId);
    });
    document.querySelectorAll('.tab-panel').forEach(function (p) {
      p.classList.toggle('hidden', p.id !== 'tab-' + tabId);
    });
  }

  // ===== KITCHEN & PAYMENT ACTIONS =====
  function sendToKitchen(itemsList, tableLabel, modeLabel, guest, isQrCustomer) {
    if (!itemsList || !itemsList.length) {
      showToast('Pilih menu minimal 1 item.', true);
      return;
    }
    var pendingForKitchen = itemsList.filter(function (i) { return !i.sent; });
    var batch = pendingForKitchen.length ? pendingForKitchen : itemsList;
    var resolved = batch.map(function (it) {
      var m = state.menu.find(function (x) { return x.id === it.menuId; });
      return m ? { name: m.name, qty: it.qty, station: m.station, note: it.note || '' } : null;
    }).filter(Boolean);

    if (!resolved.length) return;
    itemsList.forEach(function (i) { i.sent = true; });

    state.kdsTickets.unshift({
      id: uid('KDS'),
      tableLabel: tableLabel,
      mode: modeLabel,
      guest: guest || '',
      status: 'queue',
      createdAt: Date.now(),
      items: resolved
    });
    saveState(state);
    playKdsChime();
    renderAll();
    showToast((isQrCustomer ? 'Pesanan QR ' : 'Tiket Dapur ') + tableLabel + ' masuk antrean KDS.');
  }

  function openPayModal() {
    var ref = getCurrentCartRef();
    var calc = calcOrderTotals(ref.items, ref.discountPct, posMode);
    if (!calc.items.length) {
      showToast('Tambahkan menu terlebih dahulu.', true);
      return;
    }
    var tableLbl = posMode === 'dinein' && ref.table
      ? ref.table.name
      : (posMode === 'takeaway' ? 'Takeaway' : 'Ojol / Delivery');

    openModal(
      'Pembayaran & Split Bill — ' + tableLbl,
      '<div class="card" style="background:var(--surface-2);padding:12px;">' +
        '<div style="display:flex;justify-content:space-between;align-items:center;"><span>Total Tagihan</span><strong class="mono" style="font-size:20px;color:var(--primary-text);">' + fmtMoney(calc.total) + '</strong></div>' +
        '<div style="font-size:11.5px;color:var(--text-subtle);margin-top:4px;">' + calc.items.length + ' menu &bull; Subtotal ' + fmtMoney(calc.subtotal) + ' + Pajak/Service ' + fmtMoney(calc.serviceAmt + calc.taxAmt) + '</div>' +
      '</div>' +
      '<form id="payBillForm" class="form-grid">' +
        '<div class="field"><label>Metode Pembayaran</label><select class="select" id="payMethSel"><option value="QRIS">QRIS Dinamis / Statis</option><option value="Tunai">Tunai / Cash</option><option value="Kartu Debit">Kartu Debit / EDC</option><option value="Ojol / Transfer">Ojol / Transfer</option></select></div>' +
        '<div class="field"><label>Split Bill (Bagi Rata)</label><select class="select" id="splitCountSel"><option value="1">Bayar Penuh (1 Orang)</option><option value="2">Split 2 Orang</option><option value="3">Split 3 Orang</option><option value="4">Split 4 Orang</option></select></div>' +
        '<div class="field field-full hidden" id="cashInputWrap"><label>Uang Tunai Diterima (Rp)</label><input type="number" min="0" step="1000" class="input" id="cashTenderedInp" value="' + calc.total + '" /><div id="cashChangeTxt" class="mono" style="font-size:12.5px;font-weight:700;margin-top:4px;">Kembalian: Rp 0</div></div>' +
        '<div class="field field-full" id="splitResultWrap" style="font-size:12px;color:var(--text-muted);"></div>' +
      '</form>',
      '<button type="button" class="btn" id="payCancelBtn">Batal</button>' +
      '<button type="submit" form="payBillForm" class="btn btn-primary">Selesaikan &amp; Cetak Struk</button>'
    );

    var methSel = document.getElementById('payMethSel');
    var cashWrap = document.getElementById('cashInputWrap');
    var cashInp = document.getElementById('cashTenderedInp');
    var splitSel = document.getElementById('splitCountSel');

    function updatePayPreview() {
      cashWrap.classList.toggle('hidden', methSel.value !== 'Tunai');
      var paid = clampNum(cashInp.value, 0);
      var chg = paid - calc.total;
      var chgEl = document.getElementById('cashChangeTxt');
      chgEl.style.color = chg >= 0 ? 'var(--success)' : 'var(--danger)';
      chgEl.textContent = chg >= 0 ? ('Kembalian: ' + fmtMoney(chg)) : ('Kurang Bayar: ' + fmtMoney(Math.abs(chg)));

      var nSplit = parseInt(splitSel.value, 10) || 1;
      document.getElementById('splitResultWrap').textContent = nSplit > 1
        ? ('Tagihan per orang (' + nSplit + ' pax): ' + fmtMoney(Math.ceil(calc.total / nSplit)))
        : '';
    }
    methSel.onchange = updatePayPreview;
    cashInp.oninput = updatePayPreview;
    splitSel.onchange = updatePayPreview;
    document.getElementById('payCancelBtn').onclick = closeModal;

    document.getElementById('payBillForm').onsubmit = function (e) {
      e.preventDefault();
      var method = methSel.value;
      var cashPaid = method === 'Tunai' ? clampNum(cashInp.value, 0) : calc.total;
      if (method === 'Tunai' && cashPaid < calc.total) {
        showToast('Nominal tunai kurang dari total tagihan!', true);
        return;
      }

      var hasUnsent = ref.items.some(function (i) { return !i.sent; });
      if (hasUnsent) {
        sendToKitchen(ref.items, tableLbl, posMode === 'dinein' ? 'Dine-In' : posMode, ref.guest, false);
      }

      var splitCount = parseInt(splitSel.value, 10) || 1;
      var tx = {
        id: uid('ORD'),
        date: nowIsoDate(0),
        time: timeHhMm(),
        mode: posMode === 'dinein' ? 'Dine-In' : (posMode === 'takeaway' ? 'Takeaway' : 'Ojol'),
        tableLabel: tableLbl + (splitCount > 1 ? ' (Split ' + splitCount + 'x)' : ''),
        guest: ref.guest || 'Tamu',
        payMethod: method,
        subtotal: calc.subtotal,
        discountAmt: calc.discountAmt,
        serviceAmt: calc.serviceAmt,
        taxAmt: calc.taxAmt,
        total: calc.total,
        paidCash: cashPaid,
        changeAmt: Math.max(0, cashPaid - calc.total),
        paidAt: new Date().toISOString(),
        items: calc.items.map(function (x) { return { name: x.name, qty: x.qty, price: x.price }; })
      };
      state.transactions.unshift(tx);

      if (ref.table) {
        ref.table.openItems = [];
        ref.table.status = 'vacant';
        ref.table.guestName = '';
        ref.table.openedAt = 0;
        ref.table.discountPct = 0;
      } else {
        draftCart = [];
        draftGuest = '';
        draftDiscountPct = 0;
      }

      saveState(state);
      closeModal();
      renderAll();
      openReceiptModal(tx);
      showToast('Transaksi ' + tx.id + ' Lunas!');
    };
  }

  function openReceiptModal(txOrId) {
    var tx = typeof txOrId === 'string'
      ? state.transactions.find(function (t) { return t.id === txOrId; })
      : txOrId;
    if (!tx) return;
    var s = state.settings;
    var vrf = computeVerifyCode(tx);
    var is58 = String(s.thermalWidth) === '58';

    openModal(
      'Struk Pembayaran ' + tx.id,
      '<div class="thermal-paper' + (is58 ? ' w-58' : '') + '">' +
        '<div class="thermal-head">' +
          '<div style="font-size:15px;font-weight:800;">' + esc(s.restoName) + '</div>' +
          '<div style="font-size:11px;color:#475569;">' + esc(s.address) + '</div>' +
          '<div style="font-size:11px;color:#475569;">' + esc(s.phone) + '</div>' +
        '</div>' +
        '<div class="thermal-line"><span>No: <strong class="mono">' + esc(tx.id) + '</strong></span><span class="mono">' + esc(tx.date) + ' ' + esc(tx.time) + '</span></div>' +
        '<div class="thermal-line"><span>Order: ' + esc(tx.tableLabel) + '</span><span>Tamu: ' + esc(tx.guest) + '</span></div>' +
        '<div class="thermal-div"></div>' +
        tx.items.map(function (it) {
          return '<div class="thermal-line"><span>' + it.qty + 'x ' + esc(it.name) + '</span><span class="mono">' + fmtMoney(it.price * it.qty) + '</span></div>';
        }).join('') +
        '<div class="thermal-div"></div>' +
        '<div class="thermal-line"><span>Subtotal</span><span class="mono">' + fmtMoney(tx.subtotal) + '</span></div>' +
        (tx.discountAmt > 0 ? '<div class="thermal-line"><span>Diskon</span><span class="mono">-' + fmtMoney(tx.discountAmt) + '</span></div>' : '') +
        (tx.serviceAmt > 0 ? '<div class="thermal-line"><span>Service Charge</span><span class="mono">' + fmtMoney(tx.serviceAmt) + '</span></div>' : '') +
        '<div class="thermal-line"><span>Pajak PB1</span><span class="mono">' + fmtMoney(tx.taxAmt) + '</span></div>' +
        '<div class="thermal-line" style="font-size:14px;font-weight:800;margin-top:4px;"><span>TOTAL</span><span class="mono">' + fmtMoney(tx.total) + '</span></div>' +
        '<div class="thermal-line"><span>Bayar (' + esc(tx.payMethod) + ')</span><span class="mono">' + fmtMoney(tx.paidCash) + '</span></div>' +
        (tx.changeAmt > 0 ? '<div class="thermal-line"><span>Kembalian</span><span class="mono">' + fmtMoney(tx.changeAmt) + '</span></div>' : '') +
        '<div class="thermal-div"></div>' +
        '<div style="text-align:center;font-size:10.5px;color:#334155;">' +
          'Kode Verifikasi: <strong class="mono">' + esc(vrf) + '</strong><br>Terima kasih atas kunjungan Anda!' +
        '</div>' +
      '</div>',
      '<button type="button" class="btn" id="recCloseBtn">Tutup</button>' +
      '<button type="button" class="btn btn-primary" id="recPrintBtn">Cetak Thermal (' + esc(s.thermalWidth || 80) + 'mm)</button>',
      true
    );
    document.getElementById('recCloseBtn').onclick = closeModal;
    document.getElementById('recPrintBtn').onclick = function () { window.print(); };
  }

  function openTableQrModal(tableId) {
    var t = state.tables.find(function (x) { return x.id === tableId; });
    if (!t) return;
    var base = window.location.href.split('?')[0];
    var qrUrl = base + '?table=' + encodeURIComponent(t.id) + '&mode=menu';
    openModal(
      'Kartu QR Menu — ' + t.name,
      '<div class="qr-card-preview">' +
        '<div style="font-size:13px;font-weight:800;color:#475569;text-transform:uppercase;">' + esc(state.settings.restoName) + '</div>' +
        '<div style="font-size:22px;font-weight:800;margin:4px 0 10px;">' + esc(t.name) + '</div>' +
        renderQrSvg(qrUrl) +
        '<div style="font-size:12px;color:#475569;margin-top:10px;">Scan atau buka link untuk pesan langsung ke dapur:</div>' +
        '<div class="mono" style="font-size:10.5px;word-break:break-all;background:#f1f5f9;padding:6px;border-radius:6px;margin-top:6px;">' + esc(qrUrl) + '</div>' +
      '</div>',
      '<button type="button" class="btn" id="qrTestOpenBtn">Uji Mode Pelanggan</button>' +
      '<button type="button" class="btn btn-primary" id="qrPrintBtn">Cetak Kartu Meja</button>',
      true
    );
    document.getElementById('qrTestOpenBtn').onclick = function () {
      qrTableId = t.id;
      setAdminUnlocked(false);
      closeModal();
      switchTab('qrmenu');
      renderQrMenuTab();
    };
    document.getElementById('qrPrintBtn').onclick = function () { window.print(); };
  }

  function openMenuModal(menuId) {
    if (!requireAdmin()) return;
    var m = menuId ? state.menu.find(function (x) { return x.id === menuId; }) : null;
    openModal(
      m ? ('Edit Menu: ' + m.name) : 'Tambah Menu Baru',
      '<form id="menuItemForm" class="form-grid">' +
        '<div class="field field-full"><label>Nama Menu *</label><input class="input" id="fMnName" value="' + esc(m ? m.name : '') + '" required /></div>' +
        '<div class="field"><label>Kategori</label><select class="select" id="fMnCat"><option>Makanan Utama</option><option>Kopi & Minuman</option><option>Snack & Dessert</option><option>Paket Hemat</option></select></div>' +
        '<div class="field"><label>Stasiun KDS</label><select class="select" id="fMnStation"><option value="Dapur">Dapur Makanan</option><option value="Bar">Bar Minuman</option></select></div>' +
        '<div class="field"><label>Harga Jual (Rp) *</label><input type="number" min="0" step="500" class="input" id="fMnPrice" value="' + esc(m ? m.price : 25000) + '" required /></div>' +
        '<div class="field"><label>Deskripsi Singkat</label><input class="input" id="fMnDesc" value="' + esc(m ? m.desc : '') + '" /></div>' +
      '</form>',
      (m ? '<button type="button" class="btn btn-danger" id="delMnBtn" style="margin-right:auto;">Hapus</button>' : '') +
      '<button type="button" class="btn" id="cancelMnBtn">Batal</button>' +
      '<button type="submit" form="menuItemForm" class="btn btn-primary">Simpan Menu</button>'
    );
    if (m) {
      document.getElementById('fMnCat').value = m.cat;
      document.getElementById('fMnStation').value = m.station;
      document.getElementById('delMnBtn').onclick = function () {
        state.menu = state.menu.filter(function (x) { return x.id !== m.id; });
        saveState(state);
        closeModal();
        renderAll();
        showToast('Menu dihapus.');
      };
    }
    document.getElementById('cancelMnBtn').onclick = closeModal;
    document.getElementById('menuItemForm').onsubmit = function (e) {
      e.preventDefault();
      var obj = {
        id: m ? m.id : uid('MN'),
        name: document.getElementById('fMnName').value.trim(),
        cat: document.getElementById('fMnCat').value,
        station: document.getElementById('fMnStation').value,
        price: clampNum(document.getElementById('fMnPrice').value, 0),
        desc: document.getElementById('fMnDesc').value.trim(),
        available: m ? m.available : true
      };
      if (!obj.name) return;
      if (m) Object.assign(m, obj);
      else state.menu.push(obj);
      saveState(state);
      closeModal();
      renderAll();
      showToast('Menu berhasil disimpan.');
    };
  }

  function downloadBlob(content, filename, mime) {
    var blob = new Blob([content], { type: mime });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(function () {
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    }, 250);
  }

  function exportCsv() {
    var rows = ['Order ID,Tanggal,Waktu,Order / Meja,Metode,Subtotal,Diskon,Service,Pajak,Total,Kembalian'];
    state.transactions.forEach(function (t) {
      rows.push([t.id, t.date, t.time, t.tableLabel, t.payMethod, t.subtotal, t.discountAmt, t.serviceAmt, t.taxAmt, t.total, t.changeAmt].map(function (v) {
        return '"' + String(v).replace(/"/g, '""') + '"';
      }).join(','));
    });
    downloadBlob('\ufeff' + rows.join('\r\n'), 'Laporan-RestoPOS-' + nowIsoDate(0) + '.csv', 'text/csv;charset=utf-8;');
    showToast('Laporan CSV (UTF-8 BOM) berhasil diunduh.');
  }

  function xmlRow(arr) {
    return '<Row>' + arr.map(function (c) {
      var tp = (typeof c === 'number' && Number.isFinite(c)) ? 'Number' : 'String';
      return '<Cell><Data ss:Type="' + tp + '">' + esc(c) + '</Data></Cell>';
    }).join('') + '</Row>';
  }

  function exportExcelWorkbook() {
    var rev = state.transactions.reduce(function (s, t) { return s + (Number(t.total) || 0); }, 0);
    var s1 = xmlRow(['Outlet', state.settings.restoName]) + xmlRow(['Tanggal Export', nowIsoDate(0)]) + xmlRow(['Total Transaksi', state.transactions.length]) + xmlRow(['Total Penjualan Lunas (Rp)', rev]);
    var s2 = xmlRow(['Order ID', 'Tanggal', 'Waktu', 'Meja / Channel', 'Metode', 'Subtotal', 'Service', 'Pajak', 'Total']) + state.transactions.map(function (t) {
      return xmlRow([t.id, t.date, t.time, t.tableLabel, t.payMethod, Number(t.subtotal), Number(t.serviceAmt), Number(t.taxAmt), Number(t.total)]);
    }).join('');
    var s3 = xmlRow(['ID Menu', 'Nama Menu', 'Kategori', 'Stasiun', 'Harga', 'Status']) + state.menu.map(function (m) {
      return xmlRow([m.id, m.name, m.cat, m.station, Number(m.price), m.available ? 'Tersedia' : 'Habis (86)']);
    }).join('');
    var xml = '<?xml version="1.0" encoding="UTF-8"?><?mso-application progid="Excel.Sheet"?>' +
      '<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">' +
      '<Worksheet ss:Name="Ringkasan"><Table>' + s1 + '</Table></Worksheet>' +
      '<Worksheet ss:Name="Transaksi"><Table>' + s2 + '</Table></Worksheet>' +
      '<Worksheet ss:Name="Menu_Stok"><Table>' + s3 + '</Table></Worksheet>' +
      '</Workbook>';
    downloadBlob(xml, 'Laporan-RestoPOS-' + nowIsoDate(0) + '.xls', 'application/vnd.ms-excel;charset=utf-8;');
    showToast('Workbook Excel multi-sheet berhasil diunduh.');
  }

  function applyTheme(t) {
    document.documentElement.setAttribute('data-theme', t);
    try { localStorage.setItem(THEME_KEY, t); } catch (e) {}
    document.getElementById('themeBtn').textContent = t === 'dark' ? I18N[lang].theme_light : I18N[lang].theme_dark;
  }

  function applyLang(l) {
    lang = l === 'en' ? 'en' : 'id';
    try { localStorage.setItem(LANG_KEY, lang); } catch (e) {}
    var dict = I18N[lang] || I18N.id;
    document.querySelectorAll('[data-i18n]').forEach(function (el) {
      var k = el.getAttribute('data-i18n');
      if (dict[k]) el.textContent = dict[k];
    });
    document.getElementById('sendToKitchenBtn').textContent = dict.send_kitchen;
    document.getElementById('payBillBtn').textContent = dict.pay_split;
    document.getElementById('menuSearchInput').placeholder = lang === 'en' ? 'Search menu items...' : 'Cari menu makanan / kopi...';
    document.getElementById('qrSubmitOrderBtn').textContent = lang === 'en' ? 'Send Order to Kitchen Now' : 'Kirim Pesanan ke Dapur Sekarang';
    applyTheme(document.documentElement.getAttribute('data-theme') || 'light');
    renderAll();
  }

  function bindEvents() {
    document.querySelectorAll('.top-tabs .tab-btn').forEach(function (b) {
      b.addEventListener('click', function () {
        switchTab(b.getAttribute('data-tab'));
      });
    });

    document.querySelectorAll('#orderModeStrip .mode-pill').forEach(function (b) {
      b.addEventListener('click', function () {
        posMode = b.getAttribute('data-mode');
        renderPos();
      });
    });

    document.addEventListener('click', function (e) {
      var actEl = e.target.closest('[data-act]');
      if (!actEl) return;
      var act = actEl.getAttribute('data-act');
      var id = actEl.getAttribute('data-id');
      var idx = parseInt(actEl.getAttribute('data-idx'), 10);

      if (act === 'sel-table') { selectedTableId = id; renderPos(); }
      else if (act === 'sel-cat') { activeCat = id; renderPos(); }
      else if (act === 'add-menu') addItemToCart(id, '');
      else if (act === 'cart-inc') {
        var ref = getCurrentCartRef();
        if (ref.items[idx]) { ref.items[idx].qty += 1; ref.items[idx].sent = false; if (ref.table) saveState(state); renderPos(); renderTables(); }
      } else if (act === 'cart-dec') {
        var ref2 = getCurrentCartRef();
        if (ref2.items[idx]) {
          if (ref2.items[idx].sent && !requireAdmin()) return;
          ref2.items[idx].qty -= 1;
          if (ref2.items[idx].qty <= 0) ref2.items.splice(idx, 1);
          if (ref2.table && !ref2.items.length) { ref2.table.status = 'vacant'; ref2.table.openedAt = 0; }
          if (ref2.table) saveState(state);
          renderPos(); renderTables();
        }
      } else if (act === 'cart-note') {
        var ref3 = getCurrentCartRef();
        var item = ref3.items[idx];
        if (!item) return;
        openModal('Catatan Khusus Dapur', '<form id="noteForm"><div class="field"><label>Catatan (Misal: Pedas, Tanpa Es, Pisah Kuah)</label><input class="input" id="itemNoteInp" value="' + esc(item.note || '') + '" /></div></form>', '<button type="submit" form="noteForm" class="btn btn-primary">Simpan</button>', true);
        document.getElementById('noteForm').onsubmit = function (ev) {
          ev.preventDefault();
          item.note = document.getElementById('itemNoteInp').value.trim();
          if (ref3.table) saveState(state);
          closeModal(); renderPos();
        };
      } else if (act === 'open-table-pos') {
        posMode = 'dinein'; selectedTableId = id; switchTab('pos'); renderPos();
      } else if (act === 'show-qr') {
        openTableQrModal(id);
      } else if (act === 'move-table') {
        var src = state.tables.find(function (t) { return t.id === id; });
        var vacs = state.tables.filter(function (t) { return t.id !== id && t.status === 'vacant' && !(t.openItems || []).length; });
        if (!src || !vacs.length) { showToast('Tidak ada meja kosong tujuan.', true); return; }
        openModal('Pindah Meja dari ' + src.name, '<form id="mvForm"><div class="field"><label>Pilih Meja Tujuan</label><select class="select" id="mvDestSel">' + vacs.map(function (v) { return '<option value="' + esc(v.id) + '">' + esc(v.name) + '</option>'; }).join('') + '</select></div></form>', '<button type="submit" form="mvForm" class="btn btn-primary">Pindahkan Meja</button>', true);
        document.getElementById('mvForm').onsubmit = function (ev) {
          ev.preventDefault();
          var dest = state.tables.find(function (t) { return t.id === document.getElementById('mvDestSel').value; });
          if (!dest) return;
          dest.openItems = src.openItems; dest.guestName = src.guestName; dest.discountPct = src.discountPct; dest.openedAt = src.openedAt; dest.status = src.status;
          src.openItems = []; src.guestName = ''; src.discountPct = 0; src.openedAt = 0; src.status = 'vacant';
          if (selectedTableId === src.id) selectedTableId = dest.id;
          saveState(state); closeModal(); renderAll(); showToast('Meja dipindahkan ke ' + dest.name);
        };
      } else if (act === 'del-table') {
        if (!requireAdmin()) return;
        state.tables = state.tables.filter(function (t) { return t.id !== id; });
        if (selectedTableId === id && state.tables[0]) selectedTableId = state.tables[0].id;
        saveState(state); renderAll(); showToast('Meja dihapus.');
      } else if (act === 'kds-next') {
        var tk = state.kdsTickets.find(function (x) { return x.id === id; });
        var nxt = actEl.getAttribute('data-next');
        if (tk && nxt) {
          tk.status = nxt;
          if (nxt === 'ready') {
            var matchedTbl = state.tables.find(function (t) { return t.name === tk.tableLabel; });
            if (matchedTbl) matchedTbl.status = 'occupied';
          }
          saveState(state); renderAll();
        }
      } else if (act === 'qr-add') {
        var menu = state.menu.find(function (x) { return x.id === id; });
        if (!menu || !menu.available) { showToast('Menu habis!', true); return; }
        var ex = qrCart.find(function (x) { return x.menuId === id; });
        if (ex) ex.qty += 1; else qrCart.push({ menuId: id, qty: 1, note: 'Order QR' });
        renderQrMenuTab();
      } else if (act === 'qr-inc') {
        if (qrCart[idx]) { qrCart[idx].qty += 1; renderQrMenuTab(); }
      } else if (act === 'qr-dec') {
        if (qrCart[idx]) { qrCart[idx].qty -= 1; if (qrCart[idx].qty <= 0) qrCart.splice(idx, 1); renderQrMenuTab(); }
      } else if (act === 'print-tx') {
        openReceiptModal(id);
      } else if (act === 'void-tx') {
        if (!requireAdmin()) return;
        state.transactions = state.transactions.filter(function (x) { return x.id !== id; });
        saveState(state); renderAll(); showToast('Transaksi di-void.');
      } else if (act === 'toggle-stock') {
        if (!requireAdmin()) return;
        var itemM = state.menu.find(function (x) { return x.id === id; });
        if (itemM) { itemM.available = !itemM.available; saveState(state); renderAll(); }
      } else if (act === 'edit-menu') {
        openMenuModal(id);
      }
    });

    document.getElementById('menuSearchInput').oninput = renderPos;
    document.getElementById('cartGuestInput').oninput = function () {
      var ref = getCurrentCartRef();
      if (ref.table) { ref.table.guestName = this.value; saveState(state); } else draftGuest = this.value;
    };
    document.getElementById('cartDiscountInput').onchange = function () {
      var val = clampNum(this.value, 0, 100);
      if (val > 20 && !isAdminUnlocked()) {
        this.value = String(getCurrentCartRef().discountPct || 0);
        openPinModal();
        return;
      }
      var ref = getCurrentCartRef();
      if (ref.table) { ref.table.discountPct = val; saveState(state); } else draftDiscountPct = val;
      renderPos();
    };
    document.getElementById('clearDraftCartBtn').onclick = function () {
      var ref = getCurrentCartRef();
      if (ref.table) {
        if (ref.items.some(function (i) { return i.sent; }) && !requireAdmin()) return;
        ref.table.openItems = []; ref.table.status = 'vacant'; ref.table.openedAt = 0; ref.table.guestName = ''; ref.table.discountPct = 0;
        saveState(state);
      } else { draftCart = []; draftGuest = ''; draftDiscountPct = 0; }
      renderAll();
    };

    document.getElementById('sendToKitchenBtn').onclick = function () {
      var ref = getCurrentCartRef();
      var lbl = posMode === 'dinein' && ref.table ? ref.table.name : (posMode === 'takeaway' ? 'Takeaway' : 'Ojol');
      sendToKitchen(ref.items, lbl, posMode === 'dinein' ? 'Dine-In' : posMode, ref.guest, false);
    };
    document.getElementById('payBillBtn').onclick = openPayModal;
    document.getElementById('printOpenBillBtn').onclick = function () {
      var ref = getCurrentCartRef();
      var calc = calcOrderTotals(ref.items, ref.discountPct, posMode);
      openReceiptModal({
        id: 'OPEN-BILL', date: nowIsoDate(0), time: timeHhMm(),
        tableLabel: posMode === 'dinein' && ref.table ? ref.table.name : posMode,
        guest: ref.guest || 'Tamu', payMethod: 'BELUM LUNAS',
        subtotal: calc.subtotal, discountAmt: calc.discountAmt, serviceAmt: calc.serviceAmt, taxAmt: calc.taxAmt, total: calc.total,
        paidCash: 0, changeAmt: 0, items: calc.items.map(function (x) { return { name: x.name, qty: x.qty, price: x.price }; })
      });
    };

    document.getElementById('tableZoneFilter').onchange = renderTables;
    document.getElementById('tableStatusFilter').onchange = renderTables;
    document.getElementById('addTableBtn').onclick = function () {
      if (!requireAdmin()) return;
      openModal('Tambah Meja Baru', '<form id="tblForm" class="form-grid"><div class="field"><label>Kode / Nama Meja *</label><input class="input" id="fTblName" placeholder="Meja M-06" required /></div><div class="field"><label>Area / Zona *</label><input class="input" id="fTblZone" value="Indoor Utama" required /></div><div class="field"><label>Kapasitas Kursi</label><input type="number" min="1" max="20" class="input" id="fTblSeats" value="4" required /></div></form>', '<button type="submit" form="tblForm" class="btn btn-primary">Tambah Meja</button>', true);
      document.getElementById('tblForm').onsubmit = function (ev) {
        ev.preventDefault();
        var nm = document.getElementById('fTblName').value.trim();
        if (!nm) return;
        if (state.tables.some(function (t) { return t.name.toLowerCase() === nm.toLowerCase(); })) {
          showToast('Nama meja sudah ada!', true); return;
        }
        state.tables.push({ id: uid('M'), name: nm, zone: document.getElementById('fTblZone').value.trim() || 'Indoor', seats: clampNum(document.getElementById('fTblSeats').value, 1, 20), status: 'vacant', guestName: '', openedAt: 0, openItems: [], discountPct: 0 });
        saveState(state); closeModal(); renderAll(); showToast('Meja ' + nm + ' ditambahkan.');
      };
    };

    document.getElementById('kdsStationFilter').onchange = renderKds;
    document.getElementById('kdsSoundBtn').onclick = function () { state.kdsSound = !state.kdsSound; saveState(state); renderKds(); };
    document.getElementById('clearDoneKdsBtn').onclick = function () {
      state.kdsTickets = state.kdsTickets.filter(function (k) { return k.status !== 'done'; });
      saveState(state); renderKds(); showToast('Tiket selesai dibersihkan.');
    };

    document.getElementById('qrTableSelect').onchange = function () { qrTableId = this.value; renderQrMenuTab(); };
    document.getElementById('qrSubmitOrderBtn').onclick = function () {
      if (!qrCart.length) { showToast('Pilih minimal 1 menu dahulu.', true); return; }
      var tbl = state.tables.find(function (t) { return t.id === qrTableId; });
      if (!tbl) return;
      if (!Array.isArray(tbl.openItems)) tbl.openItems = [];
      qrCart.forEach(function (qItem) {
        var m = state.menu.find(function (x) { return x.id === qItem.menuId && x.available; });
        if (!m) return;
        var ex = tbl.openItems.find(function (x) { return x.menuId === qItem.menuId && !x.sent; });
        if (ex) ex.qty += qItem.qty; else tbl.openItems.push({ menuId: qItem.menuId, qty: qItem.qty, note: 'QR Order', sent: false });
      });
      if (tbl.status === 'vacant') { tbl.status = 'occupied'; tbl.openedAt = Date.now(); }
      var guestNm = document.getElementById('qrGuestNameInput').value.trim();
      if (guestNm) tbl.guestName = guestNm;
      sendToKitchen(tbl.openItems, tbl.name, 'QR Self-Order', guestNm || tbl.guestName, true);
      qrCart = [];
      renderQrMenuTab();
    };

    document.getElementById('addMenuBtn').onclick = function () { openMenuModal(null); };
    document.getElementById('exportCsvBtn').onclick = exportCsv;
    document.getElementById('exportXlsBtn').onclick = exportExcelWorkbook;
    document.getElementById('shiftReportBtn').onclick = function () {
      var today = nowIsoDate(0);
      var txs = state.transactions.filter(function (t) { return t.date === today; });
      var byMethod = {};
      var total = 0;
      txs.forEach(function (t) { byMethod[t.payMethod] = (byMethod[t.payMethod] || 0) + (Number(t.total) || 0); total += Number(t.total) || 0; });
      openModal('Laporan Tutup Shift Harian (' + today + ')', '<div class="thermal-paper"><div class="thermal-head"><strong>' + esc(state.settings.restoName) + '</strong><div>REKAP SHIFT HARIAN</div><div class="mono">' + today + '</div></div>' + Object.keys(byMethod).map(function (k) { return '<div class="thermal-line"><span>' + esc(k) + '</span><span class="mono">' + fmtMoney(byMethod[k]) + '</span></div>'; }).join('') + '<div class="thermal-div"></div><div class="thermal-line" style="font-weight:800;font-size:14px;"><span>TOTAL OMZET (' + txs.length + ' trx)</span><span class="mono">' + fmtMoney(total) + '</span></div></div>', '<button type="button" class="btn" id="shiftCloseBtn">Tutup</button><button type="button" class="btn btn-primary" id="shiftPrintBtn">Cetak Shift</button>', true);
      document.getElementById('shiftCloseBtn').onclick = closeModal;
      document.getElementById('shiftPrintBtn').onclick = function () { window.print(); };
    };

    document.getElementById('restoSettingsForm').onsubmit = function (e) {
      e.preventDefault();
      if (!requireAdmin()) return;
      state.settings.restoName = document.getElementById('setRestoName').value.trim() || 'RestoPOS';
      state.settings.address = document.getElementById('setRestoAddr').value.trim();
      state.settings.phone = document.getElementById('setRestoPhone').value.trim();
      state.settings.thermalWidth = document.getElementById('setThermalWidth').value;
      state.settings.taxPct = clampNum(document.getElementById('setTaxPct').value, 0, 25);
      state.settings.servicePct = clampNum(document.getElementById('setServicePct').value, 0, 20);
      saveState(state); renderAll(); showToast('Pengaturan outlet disimpan.');
    };
    document.getElementById('changePinForm').onsubmit = function (e) {
      e.preventDefault();
      if (!requireAdmin()) return;
      var oldP = document.getElementById('oldPinInp').value;
      var newP = document.getElementById('newPinInp').value;
      if (hashPin(oldP) !== state.settings.pinHash) { showToast('PIN lama salah!', true); return; }
      if (newP.length < 4) { showToast('PIN minimal 4 karakter.', true); return; }
      state.settings.pinHash = hashPin(newP); saveState(state);
      document.getElementById('oldPinInp').value = ''; document.getElementById('newPinInp').value = '';
      showToast('PIN Admin diperbarui.');
    };
    document.getElementById('backupJsonBtn').onclick = function () { downloadBlob(JSON.stringify(state, null, 2), 'Backup-RestoPOS-' + nowIsoDate(0) + '.json', 'application/json'); };
    document.getElementById('restoreJsonInp').onchange = function (e) {
      if (!requireAdmin()) { e.target.value = ''; return; }
      var file = e.target.files && e.target.files[0];
      if (!file) return;
      var r = new FileReader();
      r.onload = function () {
        try {
          var p = JSON.parse(String(r.result || '{}'));
          if (!p.settings || !Array.isArray(p.menu) || !Array.isArray(p.tables)) throw new Error('Invalid JSON');
          if (!p.settings.pinHash) p.settings.pinHash = hashPin('2026');
          state = p; saveState(state); renderAll(); showToast('Restore berhasil.');
        } catch (err) { showToast('File JSON tidak valid!', true); }
      };
      r.readAsText(file); e.target.value = '';
    };
    document.getElementById('resetRestoBtn').onclick = function () {
      if (!requireAdmin()) return;
      state = buildSeedData(); saveState(state); renderAll(); showToast('Data awal dipulihkan.');
    };

    document.getElementById('adminLockBtn').onclick = function () {
      if (isAdminUnlocked()) { setAdminUnlocked(false); showToast('Mode Admin dikunci.'); }
      else openPinModal();
    };
    document.getElementById('bannerPinBtn').onclick = function () { openPinModal(); };
    document.getElementById('themeBtn').onclick = function () {
      var cur = document.documentElement.getAttribute('data-theme') || 'light';
      applyTheme(cur === 'dark' ? 'light' : 'dark');
    };
    document.getElementById('langBtn').onclick = function () { applyLang(lang === 'id' ? 'en' : 'id'); };
    document.getElementById('modalCloseBtn').onclick = closeModal;
    document.getElementById('modalBackdrop').onclick = function (e) { if (e.target === this) closeModal(); };
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && !document.getElementById('modalBackdrop').classList.contains('hidden')) closeModal();
    });
  }

  function init() {
    var theme = 'light';
    try { theme = localStorage.getItem(THEME_KEY) || 'light'; } catch (e) {}
    applyTheme(theme);
    bindEvents();
    applyLang(lang);
    try {
      var qp = new URLSearchParams(window.location.search || '');
      if (qp.get('table')) {
        var found = state.tables.find(function (t) { return t.id.toLowerCase() === qp.get('table').toLowerCase(); });
        if (found) { selectedTableId = found.id; qrTableId = found.id; }
      }
      if (qp.get('mode') === 'menu') { switchTab('qrmenu'); renderQrMenuTab(); }
    } catch (e) {}
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
