(function () {
  const langBtn = document.getElementById('bioLangBtn');
  const themeBtn = document.getElementById('bioThemeBtn');
  let isEn = new URLSearchParams(window.location.search).get('lang') === 'en';

  function applyTheme(t) {
    document.documentElement.setAttribute('data-theme', t === 'dark' ? 'dark' : 'light');
    try { localStorage.setItem('asetkode_theme', t === 'dark' ? 'dark' : 'light'); } catch (e) {}
  }

  function applyLang() {
    document.documentElement.lang = isEn ? 'en' : 'id';
    if (langBtn) langBtn.textContent = isEn ? 'EN' : 'ID';
    document.getElementById('bioPill').textContent = isEn
      ? 'LIVE BROWSER DEMO • ONE-TIME LICENSE'
      : 'LIVE DEMO BROWSER • BAYAR 1X SELAMANYA';
    document.getElementById('bioTitle').textContent = isEn
      ? 'Try Every App Live Before You Buy'
      : 'Coba Langsung Aplikasinya Sebelum Beli';
    document.getElementById('bioLead').textContent = isEn
      ? '100% unencrypted open source code, zero monthly fees, runs directly in your browser.'
      : 'Semua produk 100% open source tanpa enkripsi, tanpa langganan bulanan, & langsung jalan di browser.';
    document.getElementById('bioSecReels').textContent = isEn
      ? 'Featured Video Reels & Demos'
      : 'Demo Video Reels & Unggulan';
    document.getElementById('bioSecFree').textContent = isEn
      ? 'Free Open-Source Tools (MIT)'
      : 'Tools & Template Gratis (MIT)';
    document.getElementById('bioSecMore').textContent = isEn
      ? 'Full Catalog & Global Store'
      : 'Katalog Lengkap & Checkout Global';

    document.querySelectorAll('[data-id-price]').forEach((el) => {
      el.textContent = isEn ? el.dataset.enPrice : el.dataset.idPrice;
    });
    document.querySelectorAll('[data-id-copy]').forEach((el) => {
      el.textContent = isEn ? el.dataset.enCopy : el.dataset.idCopy;
    });
    document.querySelectorAll('[data-qris-link]').forEach((el) => {
      const pid = el.dataset.qrisLink;
      el.href = (isEn ? '../en/?product=' : '../?product=') + pid;
      el.textContent = isEn ? el.dataset.enCta : el.dataset.idCta;
    });
    document.querySelectorAll('[data-demo-link]').forEach((el) => {
      const dir = el.dataset.demoLink;
      el.href = '../demo/' + dir + '/' + (isEn ? '?lang=en' : '');
    });
  }

  try {
    applyTheme(localStorage.getItem('asetkode_theme') || 'light');
  } catch (e) {}

  if (themeBtn) {
    themeBtn.addEventListener('click', () => {
      const cur = document.documentElement.getAttribute('data-theme');
      applyTheme(cur === 'dark' ? 'light' : 'dark');
    });
  }
  if (langBtn) {
    langBtn.addEventListener('click', () => {
      isEn = !isEn;
      applyLang();
    });
  }
  if (isEn) applyLang();
})();
