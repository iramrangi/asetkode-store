(function () {
  function initCopyButtons() {
    document.querySelectorAll('.copy-btn[data-copy-email]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var email = btn.getAttribute('data-copy-email') || '';
        if (navigator.clipboard && email) {
          navigator.clipboard.writeText(email).catch(function () {});
        }
        btn.textContent = 'Tersalin!';
        setTimeout(function () {
          btn.textContent = 'Salin';
        }, 1800);
      });
    });

    var copyAmtBtn = document.getElementById('copyExactAmtBtn');
    if (copyAmtBtn) {
      copyAmtBtn.addEventListener('click', function () {
        var amt = copyAmtBtn.getAttribute('data-copy-amt') || '';
        if (navigator.clipboard && amt) {
          navigator.clipboard.writeText(amt).catch(function () {});
        }
        copyAmtBtn.textContent = 'Tersalin!';
        setTimeout(function () {
          copyAmtBtn.textContent = 'Salin Nominal';
        }, 1800);
      });
    }
  }

  function formatRupiah(num) {
    return 'Rp ' + Number(num || 0).toLocaleString('id-ID');
  }

  function initPaymentGateway(cfg) {
    var gasUrl = String(cfg.gasUrl || '');
    var orderTitle = String(cfg.orderTitle || '');
    var orderItems = Array.isArray(cfg.orderItems) ? cfg.orderItems : [];
    var baseBody = String(cfg.baseBody || '');
    var orderEmailTo = String(cfg.orderEmailTo || '');
    var subj = String(cfg.subj || '');
    var activeOrderId = '';
    var activeStatusToken = '';

    function syncGmailHref(val) {
      var v = String(val || '').trim();
      var btn = document.getElementById('qrisGmailBtn');
      if (!btn) return;
      var b = baseBody + (v ? '- Email Penerima .ZIP: ' + v + '\n' : '') + '\nTerlampir bukti bayar QRIS saya. Terima kasih!';
      btn.href = 'https://mail.google.com/mail/?view=cm&fs=1&to=' + encodeURIComponent(orderEmailTo) + '&su=' + encodeURIComponent(subj) + '&body=' + encodeURIComponent(b);
    }

    var pollTimer = null;
    function showPaidLinks(downloadLinks) {
      if (pollTimer) clearInterval(pollTimer);
      var w1 = document.getElementById('stepMayarWait');
      var w2 = document.getElementById('stepQrisFallback');
      var w3 = document.getElementById('stepMayarForm');
      if (w1) w1.style.display = 'none';
      if (w2) w2.style.display = 'none';
      if (w3) w3.style.display = 'none';
      var paidEl = document.getElementById('stepPaidSuccess');
      if (paidEl) paidEl.style.display = 'block';
      var wrap = document.getElementById('paidLinksWrap');
      if (wrap) {
        wrap.innerHTML = (downloadLinks || []).map(function (d) {
          var safeUrl = /^https:\/\//i.test(String(d.url || '').trim()) ? String(d.url).trim() : '#';
          var safeName = String(d.name || 'File .ZIP').replace(/[&<>"]/g, function (ch) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[ch]; });
          var safeHref = safeUrl.replace(/[&<>"]/g, function (ch) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[ch]; });
          return '<a class="dl-btn" href="' + safeHref + '" target="_blank" rel="noopener">⬇ Unduh: ' + safeName + '</a>';
        }).join('');
      }
    }

    function startStatusPolling(oid, statusToken) {
      if (!gasUrl || !oid) return;
      if (pollTimer) clearInterval(pollTimer);
      var sigQ = statusToken ? ('&sig=' + encodeURIComponent(statusToken)) : '';
      pollTimer = setInterval(function () {
        fetch(gasUrl + '?action=status&orderId=' + encodeURIComponent(oid) + sigQ)
          .then(function (r) { return r.json(); })
          .then(function (st) {
            if (st && st.status === 'PAID') {
              showPaidLinks(st.downloadLinks);
            }
          })
          .catch(function () {});
      }, 5000);
    }

    function switchToQris(optsOrEmail, legacyReason) {
      var opts = (optsOrEmail && typeof optsOrEmail === 'object')
        ? optsOrEmail
        : { email: String(optsOrEmail || ''), reason: String(legacyReason || '') };

      document.getElementById('stepMayarForm').style.display = 'none';
      document.getElementById('stepMayarWait').style.display = 'none';
      document.getElementById('stepQrisFallback').style.display = 'block';

      var emInput = document.getElementById('buyerEmail');
      if (emInput && opts.email) {
        emInput.value = opts.email;
        syncGmailHref(opts.email);
      }

      var al = document.getElementById('qrisReasonAlert');
      if (al) {
        if (opts.reason) {
          al.textContent = opts.reason;
          al.style.display = 'block';
        } else {
          al.style.display = 'none';
        }
      }

      var exactBox = document.getElementById('qrisExactBox');
      var defPrice = document.getElementById('qrisDefaultPrice');
      var webConfirmWrap = document.getElementById('qrisWebConfirmWrap');
      var emailFallbackWrap = document.getElementById('qrisEmailFallbackWrap');

      if (opts.orderId && opts.exactAmount) {
        activeOrderId = String(opts.orderId);
        activeStatusToken = String(opts.statusToken || '');
        if (defPrice) defPrice.style.display = 'none';
        if (exactBox) exactBox.style.display = 'block';
        var ordBadge = document.getElementById('qrisOrderBadge');
        if (ordBadge) ordBadge.textContent = 'Order: ' + activeOrderId;
        var amtStr = formatRupiah(opts.exactAmount);
        var amtEl = document.getElementById('qrisExactPrice');
        if (amtEl) amtEl.textContent = amtStr;
        try {
          if (window.parent && window.parent !== window) {
            window.parent.postMessage({ type: 'ddev-qris-price', priceText: amtStr }, '*');
          }
        } catch (err) {}
        var copyBtn = document.getElementById('copyExactAmtBtn');
        if (copyBtn) copyBtn.setAttribute('data-copy-amt', String(opts.exactAmount));
        var brk = document.getElementById('qrisBreakdown');
        if (brk && opts.baseAmount && opts.uniqueCode) {
          brk.textContent = 'Harga ' + formatRupiah(opts.baseAmount) + ' + Kode Unik ' + opts.uniqueCode + ' (bayar persis 3 digit terakhir)';
        }
        if (webConfirmWrap) webConfirmWrap.style.display = 'block';
        if (emailFallbackWrap) emailFallbackWrap.style.display = 'none';
        startStatusPolling(activeOrderId, activeStatusToken);
      } else {
        if (defPrice) defPrice.style.display = 'block';
        if (exactBox) exactBox.style.display = 'none';
        if (webConfirmWrap) webConfirmWrap.style.display = 'none';
        if (emailFallbackWrap) emailFallbackWrap.style.display = 'block';
      }
    }

    var buyerEmailEl = document.getElementById('buyerEmail');
    if (buyerEmailEl) {
      buyerEmailEl.addEventListener('input', function () {
        syncGmailHref(this.value);
      });
    }

    var confirmPaidBtn = document.getElementById('qrisConfirmPaidBtn');
    if (confirmPaidBtn) {
      confirmPaidBtn.addEventListener('click', function () {
        if (!gasUrl || !activeOrderId || !activeStatusToken) return;
        confirmPaidBtn.disabled = true;
        confirmPaidBtn.textContent = 'Mengirim Konfirmasi...';
        var waitBox = document.getElementById('qrisWaitBox');

        fetch(gasUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'text/plain;charset=utf-8' },
          body: JSON.stringify({
            action: 'confirm_qris',
            orderId: activeOrderId,
            sig: activeStatusToken
          })
        })
          .then(function (r) { return r.json(); })
          .then(function (res) {
            if (res && res.status === 'PAID') {
              startStatusPolling(activeOrderId, activeStatusToken);
              return;
            }
            if (res && res.ok) {
              confirmPaidBtn.textContent = '✓ Konfirmasi Terkirim';
              if (waitBox) {
                waitBox.textContent = 'Konfirmasi masuk! Sedang mengecek status tiap 5 detik (verifikasi ±5–15 menit di 08.00–22.00 WIB). Link .ZIP tetap otomatis dikirim ke email Anda meski halaman ditutup.';
                waitBox.style.display = 'block';
              }
              startStatusPolling(activeOrderId, activeStatusToken);
            } else {
              confirmPaidBtn.disabled = false;
              confirmPaidBtn.textContent = '✓ Saya Sudah Bayar QRIS';
              if (waitBox) {
                waitBox.textContent = (res && res.error) ? res.error : 'Gagal mengirim konfirmasi. Silakan coba klik lagi.';
                waitBox.style.display = 'block';
              }
            }
          })
          .catch(function () {
            confirmPaidBtn.disabled = false;
            confirmPaidBtn.textContent = '✓ Saya Sudah Bayar QRIS';
            if (waitBox) {
              waitBox.textContent = 'Koneksi terganggu. Silakan coba klik lagi dalam beberapa detik.';
              waitBox.style.display = 'block';
            }
          });
      });
    }

    var initForm = document.getElementById('mayarInitForm');
    if (initForm) {
      initForm.addEventListener('submit', function (e) {
        e.preventDefault();
        var name = document.getElementById('custName').value.trim();
        var email = document.getElementById('custEmail').value.trim();
        var phoneEl = document.getElementById('custPhone');
        var phone = phoneEl ? phoneEl.value.trim() : '';
        var btn = document.getElementById('mayarCreateBtn');
        if (!gasUrl) {
          switchToQris({ email: email, reason: '' });
          return;
        }
        btn.disabled = true;
        btn.textContent = 'Menyiapkan Tagihan...';
        fetch(gasUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'text/plain;charset=utf-8' },
          body: JSON.stringify({
            action: 'create',
            customerName: name,
            customerEmail: email,
            customerPhone: phone,
            productTitle: orderTitle,
            items: orderItems
          })
        })
          .then(function (r) { return r.json(); })
          .then(function (res) {
            if (res && res.ok && res.paymentUrl) {
              document.getElementById('stepMayarForm').style.display = 'none';
              document.getElementById('stepMayarWait').style.display = 'block';
              document.getElementById('waitOrderLabel').textContent = 'Order ID: ' + res.orderId;
              document.getElementById('mayarPayAnchor').href = res.paymentUrl;
              try { window.open(res.paymentUrl, '_blank', 'noopener'); } catch (err) {}
              startStatusPolling(res.orderId, res.statusToken || '');
            } else if (res && res.ok && res.mode === 'qris') {
              switchToQris({
                email: email,
                orderId: res.orderId,
                statusToken: res.statusToken || '',
                baseAmount: res.baseAmount,
                uniqueCode: res.uniqueCode,
                exactAmount: res.exactAmount
              });
            } else {
              switchToQris({
                email: email,
                reason: (res && res.error) ? res.error : 'Silakan bayar cepat via QRIS resmi di bawah ini.'
              });
            }
          })
          .catch(function () {
            switchToQris({
              email: email,
              reason: 'Koneksi ke server terganggu — silakan bayar via QRIS di bawah ini.'
            });
          });
      });
    }
  }

  function boot() {
    initCopyButtons();
    var payloadEl = document.getElementById('checkoutPayload');
    if (payloadEl) {
      try {
        var cfg = JSON.parse(payloadEl.textContent || '{}');
        initPaymentGateway(cfg);
      } catch (e) {}
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
