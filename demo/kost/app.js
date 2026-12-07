(function () {
  'use strict';

  var STORAGE_KEY = 'ddev_kostpro_state_v1';
  var UNLOCK_SESS_KEY = 'ddev_kostpro_admin_unlocked_v1';
  var THEME_KEY = 'ddev_kostpro_theme_v1';
  var LANG_KEY = 'ddev_kostpro_lang_v1';

  function esc(val) {
    return String(val == null ? '' : val).replace(/[&<>"']/g, function (ch) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch];
    });
  }

  function hashPin(pin) {
    var s = 'DDV_KP_SALT_2026|' + String(pin || '');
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

  function computeVerifyCode(inv) {
    var payload = [inv.id, inv.roomNo, inv.period, Number(inv.total) || 0, inv.status, inv.paidDate || ''].join('|');
    var h = 2166136261;
    for (var i = 0; i < payload.length; i++) {
      h ^= payload.charCodeAt(i);
      h = Math.imul(h, 16777619) >>> 0;
    }
    return 'VRF-' + h.toString(16).toUpperCase().padStart(8, '0');
  }

  function todayIso(offsetDays) {
    var d = new Date();
    d.setDate(d.getDate() + (offsetDays || 0));
    var y = d.getFullYear();
    var m = String(d.getMonth() + 1).padStart(2, '0');
    var day = String(d.getDate()).padStart(2, '0');
    return y + '-' + m + '-' + day;
  }

  function monthKey(offsetMonths) {
    var d = new Date();
    d.setDate(1);
    d.setMonth(d.getMonth() + (offsetMonths || 0));
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0');
  }

  function formatMonthLabel(ym, lang) {
    var parts = String(ym || '').split('-');
    if (parts.length !== 2) return ym;
    var mIdx = parseInt(parts[1], 10) - 1;
    var namesId = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
    var namesEn = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    var arr = lang === 'en' ? namesEn : namesId;
    return (arr[mIdx] || parts[1]) + ' ' + parts[0].slice(2);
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

  var I18N = {
    id: {
      nav_dashboard: 'Ringkasan',
      nav_rooms: 'Denah & Kamar',
      nav_tenants: 'Penghuni',
      nav_billing: 'Tagihan & Meteran',
      nav_finance: 'Kas & Laporan',
      nav_portal: 'Portal Cek Tagihan',
      nav_settings: 'Pengaturan & Backup',
      btn_gen_month: 'Buat Tagihan Bulan Ini',
      btn_checkin: '+ Check-In Penghuni',
      dash_due_title: 'Tagihan Perlu Tindak Lanjut',
      dash_cashflow_title: 'Arus Kas 6 Bulan Terakhir',
      btn_view_all: 'Lihat Semua',
      th_room_tenant: 'Kamar / Penghuni',
      th_due_date: 'Jatuh Tempo',
      th_total: 'Total',
      th_status: 'Status',
      th_action: 'Aksi',
      pill_rent_vs_exp: 'Sewa vs Beban',
      legend_income: 'Pemasukan Lunas',
      legend_expense: 'Pengeluaran',
      sub_dashboard: 'Pantau okupansi kamar, tagihan sewa & arus kas bulanan',
      sub_rooms: 'Kelola status kamar kosong, terisi, meteran & tarif sewa',
      sub_tenants: 'Direktori penghuni aktif, NIK, jatuh tempo & deposit jaminan',
      sub_billing: 'Tagihan bulanan, kalkulator kWh listrik / m3 air & cetak kwitansi',
      sub_finance: 'Buku kas operasional, laba bersih properti & ekspor Excel',
      sub_portal: 'Penghuni dapat cek tagihan & cetak kwitansi tanpa akses admin',
      sub_settings: 'Profil properti, tarif listrik/air, ganti PIN & backup JSON',
      portal_title: 'Portal Cek Tagihan Penghuni (Read-Only)',
      portal_desc: 'Penghuni dapat mengecek rincian sewa, meteran listrik/air & mencetak kwitansi lunas tanpa akses panel admin.',
      portal_badge: 'Verifikasi Kamar + HP',
      portal_lbl_room: 'Nomor Kamar / Unit',
      portal_lbl_phone: '4 Digit Terakhir No. HP Penghuni',
      portal_btn_check: 'Cek Tagihan & Kwitansi Saya',
      theme_light: 'Tema Terang',
      theme_dark: 'Tema Gelap'
    },
    en: {
      nav_dashboard: 'Overview',
      nav_rooms: 'Rooms & Floorplan',
      nav_tenants: 'Tenants',
      nav_billing: 'Billing & Meters',
      nav_finance: 'Cashbook & Export',
      nav_portal: 'Tenant Portal',
      nav_settings: 'Settings & Backup',
      btn_gen_month: 'Generate Monthly Bills',
      btn_checkin: '+ Tenant Check-In',
      dash_due_title: 'Invoices Requiring Action',
      dash_cashflow_title: '6-Month Cashflow Overview',
      btn_view_all: 'View All',
      th_room_tenant: 'Room / Tenant',
      th_due_date: 'Due Date',
      th_total: 'Total',
      th_status: 'Status',
      th_action: 'Action',
      pill_rent_vs_exp: 'Rent vs Expense',
      legend_income: 'Paid Rent',
      legend_expense: 'Expenses',
      sub_dashboard: 'Monitor unit occupancy, monthly rent billing & net cashflow',
      sub_rooms: 'Manage vacant/occupied rooms, utilities & monthly rates',
      sub_tenants: 'Active resident directory, ID numbers, due dates & security deposits',
      sub_billing: 'Monthly rent invoices, electric/water meter billing & PDF receipts',
      sub_finance: 'Operating expenses, net profit tracking & Excel workbook export',
      sub_portal: 'Residents can check bills & print receipts without admin privileges',
      sub_settings: 'Property profile, utility tariffs, Admin PIN & JSON backup',
      portal_title: 'Tenant Bill Self-Check Portal (Read-Only)',
      portal_desc: 'Residents can view rent breakdown, utility meter readings & print official receipts without admin access.',
      portal_badge: 'Unit + Phone Verify',
      portal_lbl_room: 'Room / Unit Number',
      portal_lbl_phone: 'Last 4 Digits of Phone Number',
      portal_btn_check: 'Check My Bills & Receipts',
      theme_light: 'Light Theme',
      theme_dark: 'Dark Theme'
    }
  };

  function buildSeedData() {
    var curYm = monthKey(0);
    var prevYm1 = monthKey(-1);
    var prevYm2 = monthKey(-2);
    var prevYm3 = monthKey(-3);
    var prevYm4 = monthKey(-4);
    var prevYm5 = monthKey(-5);

    var rooms = [
      { id: 'RM-101', roomNo: 'A-101', floor: 'Lantai 1', type: 'Standar AC + KM Dalam', rate: 1450000, depositDefault: 500000, status: 'occupied', lastElecMeter: 1240, lastWaterMeter: 84, notes: 'Springbed, Lemari, AC, WiFi' },
      { id: 'RM-102', roomNo: 'A-102', floor: 'Lantai 1', type: 'Standar AC + KM Dalam', rate: 1450000, depositDefault: 500000, status: 'occupied', lastElecMeter: 980, lastWaterMeter: 62, notes: 'Springbed, Meja Kerja, AC' },
      { id: 'RM-103', roomNo: 'A-103', floor: 'Lantai 1', type: 'Ekonomis Kipas', rate: 850000, depositDefault: 300000, status: 'occupied', lastElecMeter: 615, lastWaterMeter: 41, notes: 'Kasur Busa, Kipas, Lemari' },
      { id: 'RM-104', roomNo: 'A-104', floor: 'Lantai 1', type: 'Ekonomis Kipas', rate: 850000, depositDefault: 300000, status: 'vacant', lastElecMeter: 490, lastWaterMeter: 35, notes: 'Siap huni, baru cat ulang' },
      { id: 'RM-201', roomNo: 'B-201', floor: 'Lantai 2', type: 'Deluxe Balkon AC', rate: 1750000, depositDefault: 750000, status: 'occupied', lastElecMeter: 1510, lastWaterMeter: 112, notes: 'Balkon, Water Heater, TV, AC' },
      { id: 'RM-202', roomNo: 'B-202', floor: 'Lantai 2', type: 'Deluxe Balkon AC', rate: 1750000, depositDefault: 750000, status: 'occupied', lastElecMeter: 1380, lastWaterMeter: 95, notes: 'Balkon, Kulkas Mini, AC' },
      { id: 'RM-203', roomNo: 'B-203', floor: 'Lantai 2', type: 'Standar AC + KM Dalam', rate: 1450000, depositDefault: 500000, status: 'occupied', lastElecMeter: 820, lastWaterMeter: 58, notes: 'Menghadap taman dalam' },
      { id: 'RM-204', roomNo: 'B-204', floor: 'Lantai 2', type: 'Standar AC + KM Dalam', rate: 1450000, depositDefault: 500000, status: 'maintenance', lastElecMeter: 770, lastWaterMeter: 50, notes: 'Servis pipa & cuci AC minggu ini' },
      { id: 'RM-301', roomNo: 'P-01', floor: 'Paviliun & Ruko', type: 'Kontrakan 2 Kamar', rate: 2600000, depositDefault: 1500000, status: 'occupied', lastElecMeter: 2450, lastWaterMeter: 190, notes: 'Dapur, Ruang Tamu, Carport' },
      { id: 'RM-302', roomNo: 'P-02', floor: 'Paviliun & Ruko', type: 'Kontrakan 2 Kamar', rate: 2600000, depositDefault: 1500000, status: 'occupied', lastElecMeter: 2110, lastWaterMeter: 164, notes: 'Cocok keluarga / tim kerja' },
      { id: 'RM-303', roomNo: 'P-03', floor: 'Paviliun & Ruko', type: 'Studio Mini Pantry', rate: 1950000, depositDefault: 1000000, status: 'occupied', lastElecMeter: 1120, lastWaterMeter: 78, notes: 'Mini kitchen + meja makan' },
      { id: 'RM-304', roomNo: 'P-04', floor: 'Paviliun & Ruko', type: 'Kios Usaha Depan', rate: 3200000, depositDefault: 2000000, status: 'vacant', lastElecMeter: 900, lastWaterMeter: 45, notes: 'Rolling door menghadap jalan utama' }
    ];

    var tenants = [
      { id: 'TN-01', name: 'Raka Pratama', phone: '081234564412', nik: '3273011504960012', emergency: 'Ibu Sari (081299110022)', roomId: 'RM-101', checkInDate: todayIso(-120), checkOutDate: '', dueDay: 5, cycle: 'Bulanan', depositHeld: 500000, status: 'ACTIVE', notes: 'Karyawan IT' },
      { id: 'TN-02', name: 'Nadia Kusuma', phone: '085678901188', nik: '3174025809980004', emergency: 'Pak Hendra (081122334455)', roomId: 'RM-102', checkInDate: todayIso(-95), checkOutDate: '', dueDay: 10, cycle: 'Bulanan', depositHeld: 500000, status: 'ACTIVE', notes: 'Desainer Grafis' },
      { id: 'TN-03', name: 'Bagus Santoso', phone: '081398762201', nik: '3578042103010009', emergency: 'Rina (081355667788)', roomId: 'RM-103', checkInDate: todayIso(-60), checkOutDate: '', dueDay: 3, cycle: 'Bulanan', depositHeld: 300000, status: 'ACTIVE', notes: 'Mahasiswa tingkat akhir' },
      { id: 'TN-04', name: 'Citra Ayu Lestari', phone: '082144556677', nik: '3271036611950001', emergency: 'Bapak Agus (081288776655)', roomId: 'RM-201', checkInDate: todayIso(-180), checkOutDate: '', dueDay: 5, cycle: 'Bulanan', depositHeld: 750000, status: 'ACTIVE', notes: 'Akuntan' },
      { id: 'TN-05', name: 'Dimas Wijaya', phone: '081765432299', nik: '3374061207940007', emergency: 'Dewi (081900112233)', roomId: 'RM-202', checkInDate: todayIso(-75), checkOutDate: '', dueDay: 8, cycle: 'Bulanan', depositHeld: 750000, status: 'ACTIVE', notes: 'Freelancer' },
      { id: 'TN-06', name: 'Fajar Maulana', phone: '085211223344', nik: '3674010505990003', emergency: 'Ibu Wati (081344556611)', roomId: 'RM-203', checkInDate: todayIso(-45), checkOutDate: '', dueDay: 2, cycle: 'Bulanan', depositHeld: 500000, status: 'ACTIVE', notes: 'Barista' },
      { id: 'TN-07', name: 'Keluarga Bpk. Anton', phone: '081199887766', nik: '3275021908880015', emergency: 'Ibu Maya (081199887765)', roomId: 'RM-301', checkInDate: todayIso(-240), checkOutDate: '', dueDay: 5, cycle: 'Bulanan', depositHeld: 1500000, status: 'ACTIVE', notes: 'Sewa keluarga' },
      { id: 'TN-08', name: 'Hendra Gunawan', phone: '081822334455', nik: '3171050302920008', emergency: 'Rudi (081277665544)', roomId: 'RM-302', checkInDate: todayIso(-150), checkOutDate: '', dueDay: 12, cycle: 'Bulanan', depositHeld: 1500000, status: 'ACTIVE', notes: 'Kontrakan tim sales' },
      { id: 'TN-09', name: 'Sinta Permata', phone: '089655443321', nik: '3471084412970002', emergency: 'Yanti (089611223344)', roomId: 'RM-303', checkInDate: todayIso(-35), checkOutDate: '', dueDay: 6, cycle: 'Bulanan', depositHeld: 1000000, status: 'ACTIVE', notes: 'Analis lab' },
      { id: 'TN-10', name: 'Arif Rahman (Alumni)', phone: '081322119900', nik: '3273091101930011', emergency: 'Budi (081322119901)', roomId: 'RM-104', checkInDate: todayIso(-320), checkOutDate: todayIso(-18), dueDay: 5, cycle: 'Bulanan', depositHeld: 0, status: 'CHECKED_OUT', notes: 'Deposit dikembalikan penuh Rp 300.000' }
    ];

    var invoices = [
      { id: 'INV-2601', period: curYm, roomId: 'RM-101', roomNo: 'A-101', tenantId: 'TN-01', tenantName: 'Raka Pratama', tenantPhone: '081234564412', baseRent: 1450000, elecStart: 1180, elecEnd: 1240, elecRate: 1600, elecCost: 96000, waterStart: 78, waterEnd: 84, waterRate: 6000, waterCost: 36000, extraFee: 25000, penaltyFee: 0, total: 1607000, dueDate: todayIso(-1), paidDate: todayIso(-2), payMethod: 'QRIS', status: 'PAID', notes: 'Include iuran sampah & WiFi' },
      { id: 'INV-2602', period: curYm, roomId: 'RM-201', roomNo: 'B-201', tenantId: 'TN-04', tenantName: 'Citra Ayu Lestari', tenantPhone: '082144556677', baseRent: 1750000, elecStart: 1445, elecEnd: 1510, elecRate: 1600, elecCost: 104000, waterStart: 105, waterEnd: 112, waterRate: 6000, waterCost: 42000, extraFee: 25000, penaltyFee: 0, total: 1921000, dueDate: todayIso(-1), paidDate: todayIso(-1), payMethod: 'Transfer BCA', status: 'PAID', notes: 'Lunas tepat waktu' },
      { id: 'INV-2603', period: curYm, roomId: 'RM-301', roomNo: 'P-01', tenantId: 'TN-07', tenantName: 'Keluarga Bpk. Anton', tenantPhone: '081199887766', baseRent: 2600000, elecStart: 2330, elecEnd: 2450, elecRate: 1600, elecCost: 192000, waterStart: 176, waterEnd: 190, waterRate: 6000, waterCost: 84000, extraFee: 50000, penaltyFee: 0, total: 2926000, dueDate: todayIso(0), paidDate: todayIso(0), payMethod: 'Transfer BCA', status: 'PAID', notes: 'Paviliun P-01' },
      { id: 'INV-2604', period: curYm, roomId: 'RM-103', roomNo: 'A-103', tenantId: 'TN-03', tenantName: 'Bagus Santoso', tenantPhone: '081398762201', baseRent: 850000, elecStart: 580, elecEnd: 615, elecRate: 1600, elecCost: 56000, waterStart: 37, waterEnd: 41, waterRate: 6000, waterCost: 24000, extraFee: 15000, penaltyFee: 40000, total: 985000, dueDate: todayIso(-4), paidDate: '', payMethod: '', status: 'OVERDUE', notes: 'Telat 4 hari @ Rp 10.000/hari' },
      { id: 'INV-2605', period: curYm, roomId: 'RM-203', roomNo: 'B-203', tenantId: 'TN-06', tenantName: 'Fajar Maulana', tenantPhone: '085211223344', baseRent: 1450000, elecStart: 780, elecEnd: 820, elecRate: 1600, elecCost: 64000, waterStart: 53, waterEnd: 58, waterRate: 6000, waterCost: 30000, extraFee: 25000, penaltyFee: 50000, total: 1619000, dueDate: todayIso(-5), paidDate: '', payMethod: '', status: 'OVERDUE', notes: 'Sudah diingatkan pertama' },
      { id: 'INV-2606', period: curYm, roomId: 'RM-102', roomNo: 'A-102', tenantId: 'TN-02', tenantName: 'Nadia Kusuma', tenantPhone: '085678901188', baseRent: 1450000, elecStart: 935, elecEnd: 980, elecRate: 1600, elecCost: 72000, waterStart: 57, waterEnd: 62, waterRate: 6000, waterCost: 30000, extraFee: 25000, penaltyFee: 0, total: 1577000, dueDate: todayIso(3), paidDate: '', payMethod: '', status: 'UNPAID', notes: 'Jatuh tempo 3 hari lagi' },
      { id: 'INV-2607', period: curYm, roomId: 'RM-202', roomNo: 'B-202', tenantId: 'TN-05', tenantName: 'Dimas Wijaya', tenantPhone: '081765432299', baseRent: 1750000, elecStart: 1320, elecEnd: 1380, elecRate: 1600, elecCost: 96000, waterStart: 88, waterEnd: 95, waterRate: 6000, waterCost: 42000, extraFee: 25000, penaltyFee: 0, total: 1913000, dueDate: todayIso(2), paidDate: '', payMethod: '', status: 'UNPAID', notes: 'Menunggu konfirmasi transfer' },
      { id: 'INV-2608', period: curYm, roomId: 'RM-302', roomNo: 'P-02', tenantId: 'TN-08', tenantName: 'Hendra Gunawan', tenantPhone: '081822334455', baseRent: 2600000, elecStart: 2010, elecEnd: 2110, elecRate: 1600, elecCost: 160000, waterStart: 155, waterEnd: 164, waterRate: 6000, waterCost: 54000, extraFee: 50000, penaltyFee: 0, total: 2864000, dueDate: todayIso(5), paidDate: '', payMethod: '', status: 'UNPAID', notes: 'Kontrakan P-02' },
      { id: 'INV-2609', period: curYm, roomId: 'RM-303', roomNo: 'P-03', tenantId: 'TN-09', tenantName: 'Sinta Permata', tenantPhone: '089655443321', baseRent: 1950000, elecStart: 1070, elecEnd: 1120, elecRate: 1600, elecCost: 80000, waterStart: 72, waterEnd: 78, waterRate: 6000, waterCost: 36000, extraFee: 25000, penaltyFee: 0, total: 2091000, dueDate: todayIso(-1), paidDate: todayIso(0), payMethod: 'QRIS', status: 'PAID', notes: 'Lunas QRIS' },
      { id: 'INV-2511', period: prevYm1, roomId: 'RM-101', roomNo: 'A-101', tenantId: 'TN-01', tenantName: 'Raka Pratama', tenantPhone: '081234564412', baseRent: 1450000, elecStart: 1120, elecEnd: 1180, elecRate: 1600, elecCost: 96000, waterStart: 72, waterEnd: 78, waterRate: 6000, waterCost: 36000, extraFee: 25000, penaltyFee: 0, total: 1607000, dueDate: prevYm1 + '-05', paidDate: prevYm1 + '-04', payMethod: 'QRIS', status: 'PAID', notes: 'Bulan lalu' },
      { id: 'INV-2512', period: prevYm1, roomId: 'RM-301', roomNo: 'P-01', tenantId: 'TN-07', tenantName: 'Keluarga Bpk. Anton', tenantPhone: '081199887766', baseRent: 2600000, elecStart: 2210, elecEnd: 2330, elecRate: 1600, elecCost: 192000, waterStart: 163, waterEnd: 176, waterRate: 6000, waterCost: 78000, extraFee: 50000, penaltyFee: 0, total: 2920000, dueDate: prevYm1 + '-05', paidDate: prevYm1 + '-05', payMethod: 'Transfer BCA', status: 'PAID', notes: 'Bulan lalu' },
      { id: 'INV-2510', period: prevYm2, roomId: 'RM-201', roomNo: 'B-201', tenantId: 'TN-04', tenantName: 'Citra Ayu Lestari', tenantPhone: '082144556677', baseRent: 1750000, elecStart: 1380, elecEnd: 1445, elecRate: 1600, elecCost: 104000, waterStart: 98, waterEnd: 105, waterRate: 6000, waterCost: 42000, extraFee: 25000, penaltyFee: 0, total: 1921000, dueDate: prevYm2 + '-05', paidDate: prevYm2 + '-05', payMethod: 'Transfer BCA', status: 'PAID', notes: '' },
      { id: 'INV-2509', period: prevYm3, roomId: 'RM-302', roomNo: 'P-02', tenantId: 'TN-08', tenantName: 'Hendra Gunawan', tenantPhone: '081822334455', baseRent: 2600000, elecStart: 1900, elecEnd: 2010, elecRate: 1600, elecCost: 176000, waterStart: 145, waterEnd: 155, waterRate: 6000, waterCost: 60000, extraFee: 50000, penaltyFee: 0, total: 2886000, dueDate: prevYm3 + '-12', paidDate: prevYm3 + '-11', payMethod: 'QRIS', status: 'PAID', notes: '' },
      { id: 'INV-2508', period: prevYm4, roomId: 'RM-101', roomNo: 'A-101', tenantId: 'TN-01', tenantName: 'Raka Pratama', tenantPhone: '081234564412', baseRent: 1450000, elecStart: 1060, elecEnd: 1120, elecRate: 1600, elecCost: 96000, waterStart: 66, waterEnd: 72, waterRate: 6000, waterCost: 36000, extraFee: 25000, penaltyFee: 0, total: 1607000, dueDate: prevYm4 + '-05', paidDate: prevYm4 + '-05', payMethod: 'QRIS', status: 'PAID', notes: '' },
      { id: 'INV-2507', period: prevYm5, roomId: 'RM-201', roomNo: 'B-201', tenantId: 'TN-04', tenantName: 'Citra Ayu Lestari', tenantPhone: '082144556677', baseRent: 1750000, elecStart: 1315, elecEnd: 1380, elecRate: 1600, elecCost: 104000, waterStart: 92, waterEnd: 98, waterRate: 6000, waterCost: 36000, extraFee: 25000, penaltyFee: 0, total: 1915000, dueDate: prevYm5 + '-05', paidDate: prevYm5 + '-04', payMethod: 'Transfer BCA', status: 'PAID', notes: '' }
    ];

    var expenses = [
      { id: 'EXP-1', date: todayIso(-2), category: 'Internet & Kebersihan', desc: 'Tagihan WiFi Biznet 150 Mbps + Iuran Sampah RT', amount: 650000 },
      { id: 'EXP-2', date: todayIso(-5), category: 'Listrik & Air', desc: 'Token listrik koridor & pompa air sumur bor', amount: 420000 },
      { id: 'EXP-3', date: todayIso(-8), category: 'Perawatan & Servis', desc: 'Cuci 4 unit AC Lantai 2 & ganti seal keran B-204', amount: 380000 },
      { id: 'EXP-4', date: prevYm1 + '-18', category: 'Operasional Lain', desc: 'Insentif penjaga malam & kebersihan bulanan', amount: 850000 },
      { id: 'EXP-5', date: prevYm2 + '-14', category: 'Perawatan & Servis', desc: 'Cat ulang kamar A-104 pasca check-out', amount: 490000 }
    ];

    return {
      settings: {
        propName: 'Kost Griya Harmoni',
        address: 'Jl. Melati Indah No. 28, Kemang, Jakarta Selatan',
        ownerName: 'Ibu Ratna Kusumawati',
        bankInfo: 'BCA 8820-1122-33 a.n. Ratna K / QRIS Resmi',
        electricRate: 1600,
        waterRate: 6000,
        dailyPenalty: 10000,
        dueDay: 5,
        pinHash: hashPin('2026')
      },
      rooms: rooms,
      tenants: tenants,
      invoices: invoices,
      expenses: expenses
    };
  }

  function promoteOverdueInvoices(st) {
    var today = todayIso(0);
    var changed = false;
    (st.invoices || []).forEach(function (inv) {
      if (inv.status === 'UNPAID' && inv.dueDate && inv.dueDate < today) {
        inv.status = 'OVERDUE';
        changed = true;
      }
    });
    return changed;
  }

  function loadState() {
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        var parsed = JSON.parse(raw);
        if (parsed && parsed.settings && Array.isArray(parsed.rooms) && Array.isArray(parsed.tenants) && Array.isArray(parsed.invoices)) {
          if (!parsed.settings.pinHash) parsed.settings.pinHash = hashPin('2026');
          if (!Array.isArray(parsed.expenses)) parsed.expenses = [];
          if (promoteOverdueInvoices(parsed)) saveState(parsed);
          return parsed;
        }
      }
    } catch (e) {}
    var seed = buildSeedData();
    promoteOverdueInvoices(seed);
    saveState(seed);
    return seed;
  }

  function saveState(st) {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(st)); } catch (e) {}
  }

  var state = loadState();
  var activeTab = 'dashboard';
  var revealedNikIds = {};

  function getLang() {
    try {
      var qp = new URLSearchParams(window.location.search || '').get('lang');
      if (qp === 'en' || qp === 'id') return qp;
      var saved = localStorage.getItem(LANG_KEY);
      if (saved === 'en' || saved === 'id') return saved;
    } catch (e) {}
    return 'id';
  }
  var lang = getLang();

  function isAdminUnlocked() {
    try {
      var qp = new URLSearchParams(window.location.search || '').get('portal');
      if (qp === '1' && sessionStorage.getItem(UNLOCK_SESS_KEY) == null) {
        sessionStorage.setItem(UNLOCK_SESS_KEY, '0');
      }
      var flag = sessionStorage.getItem(UNLOCK_SESS_KEY);
      if (flag === null) {
        sessionStorage.setItem(UNLOCK_SESS_KEY, '1');
        return true;
      }
      return flag === '1';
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
    while (wrap.children.length >= 2) {
      wrap.removeChild(wrap.firstChild);
    }
    var el = document.createElement('div');
    el.className = 'toast' + (isErr ? ' toast-err' : '');
    el.textContent = msg;
    wrap.appendChild(el);
    setTimeout(function () {
      if (el.parentNode) el.parentNode.removeChild(el);
    }, 2400);
  }

  function requireAdmin() {
    if (isAdminUnlocked()) return true;
    openPinModal(function () {
      renderAll();
    });
    return false;
  }

  function activeTenantForRoom(roomId) {
    return state.tenants.find(function (t) {
      return t.roomId === roomId && t.status === 'ACTIVE';
    }) || null;
  }

  function unpaidInvoicesForRoom(roomId) {
    return state.invoices.filter(function (inv) {
      return inv.roomId === roomId && inv.status !== 'PAID';
    });
  }

  function effectiveRoomStatus(room) {
    if (room.status === 'maintenance') return 'maintenance';
    var t = activeTenantForRoom(room.id);
    if (!t || room.status === 'vacant') return 'vacant';
    var hasOverdue = state.invoices.some(function (inv) {
      return inv.roomId === room.id && inv.status === 'OVERDUE';
    });
    return hasOverdue ? 'overdue' : 'occupied';
  }

  function openModal(title, bodyHtml, footHtml, isLg) {
    var bd = document.getElementById('modalBackdrop');
    var box = document.getElementById('modalBox');
    document.getElementById('modalTitle').textContent = title;
    document.getElementById('modalBody').innerHTML = bodyHtml;
    document.getElementById('modalFoot').innerHTML = footHtml || '';
    box.className = 'modal' + (isLg ? ' modal-lg' : '');
    bd.classList.remove('hidden');
  }

  function closeModal() {
    document.getElementById('modalBackdrop').classList.add('hidden');
  }

  function openPinModal(onSuccess) {
    openModal(
      lang === 'en' ? 'Unlock Admin Access' : 'Buka Akses Admin (PIN)',
      '<p style="margin:0;color:var(--text-subtle);font-size:13px;">Masukkan PIN Admin untuk mengedit kamar, mencatat pembayaran lunas, atau mengubah tarif utilitas. <em>(PIN Default: 2026)</em></p>' +
      '<form id="pinUnlockForm">' +
      '<div class="field"><label for="pinUnlockInput">PIN Admin</label>' +
      '<input type="password" id="pinUnlockInput" class="input" autocomplete="off" placeholder="Masukkan PIN..." required /></div>' +
      '</form>',
      '<button type="button" class="btn" id="pinCancelBtn">Batal</button>' +
      '<button type="submit" form="pinUnlockForm" class="btn btn-primary">Verifikasi PIN</button>'
    );
    setTimeout(function () {
      var inp = document.getElementById('pinUnlockInput');
      if (inp) inp.focus();
    }, 30);
    document.getElementById('pinCancelBtn').onclick = closeModal;
    document.getElementById('pinUnlockForm').onsubmit = function (e) {
      e.preventDefault();
      var val = document.getElementById('pinUnlockInput').value;
      if (hashPin(val) === state.settings.pinHash) {
        setAdminUnlocked(true);
        closeModal();
        showToast(lang === 'en' ? 'Admin access unlocked.' : 'Akses Admin berhasil dibuka.');
        if (typeof onSuccess === 'function') onSuccess();
      } else {
        showToast(lang === 'en' ? 'Incorrect PIN.' : 'PIN Admin salah!', true);
      }
    };
  }

  function renderAdminChrome() {
    var unlocked = isAdminUnlocked();
    document.getElementById('adminStatusTxt').textContent = unlocked
      ? (lang === 'en' ? 'Admin Active' : 'Admin Aktif')
      : (lang === 'en' ? 'Locked (View)' : 'Terkunci');
    document.getElementById('toggleAdminLockBtn').textContent = unlocked
      ? (lang === 'en' ? 'Lock' : 'Kunci')
      : (lang === 'en' ? 'Unlock' : 'Buka');
    document.getElementById('lockedNoticeBar').classList.toggle('hidden', unlocked);

    document.querySelectorAll('.admin-only-btn').forEach(function (el) {
      el.classList.toggle('hidden', !unlocked);
    });
    document.getElementById('sidebarPropName').textContent = state.settings.propName || 'Ddev KostPro';

    var unpaidCount = state.invoices.filter(function (i) { return i.status !== 'PAID'; }).length;
    var badge = document.getElementById('navUnpaidBadge');
    badge.textContent = String(unpaidCount);
    badge.classList.toggle('hidden', unpaidCount === 0);
  }

  function renderDashboard() {
    var curYm = monthKey(0);
    var totalRooms = state.rooms.length;
    var occupiedRooms = state.rooms.filter(function (r) { return effectiveRoomStatus(r) === 'occupied' || effectiveRoomStatus(r) === 'overdue'; }).length;
    var vacantRooms = state.rooms.filter(function (r) { return effectiveRoomStatus(r) === 'vacant'; }).length;
    var occPct = totalRooms ? Math.round((occupiedRooms / totalRooms) * 100) : 0;

    var paidThisMonth = state.invoices
      .filter(function (i) { return i.status === 'PAID' && i.period === curYm; })
      .reduce(function (s, i) { return s + (Number(i.total) || 0); }, 0);

    var unpaidList = state.invoices.filter(function (i) { return i.status !== 'PAID'; });
    var unpaidSum = unpaidList.reduce(function (s, i) { return s + (Number(i.total) || 0); }, 0);
    var overdueCount = unpaidList.filter(function (i) { return i.status === 'OVERDUE'; }).length;

    var expThisMonth = state.expenses
      .filter(function (e) { return String(e.date || '').indexOf(curYm) === 0; })
      .reduce(function (s, e) { return s + (Number(e.amount) || 0); }, 0);
    var netMonth = paidThisMonth - expThisMonth;

    document.getElementById('dashboardKpis').innerHTML =
      '<div class="card kpi-card">' +
        '<div class="kpi-top"><span>' + (lang === 'en' ? 'Occupancy Rate' : 'Okupansi Kamar') + '</span><span class="kpi-icon"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 21h18"/><path d="M5 21V7l7-4 7 4v14"/></svg></span></div>' +
        '<div class="kpi-val mono">' + occupiedRooms + ' / ' + totalRooms + ' (' + occPct + '%)</div>' +
        '<div class="kpi-foot">' + vacantRooms + (lang === 'en' ? ' vacant unit(s) ready' : ' unit kosong siap huni') + '</div>' +
      '</div>' +
      '<div class="card kpi-card">' +
        '<div class="kpi-top"><span>' + (lang === 'en' ? 'Paid This Month' : 'Pemasukan Sewa Bulan Ini') + '</span><span class="kpi-icon"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2"><line x1="12" y1="1" x2="12" y2="23"/><path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/></svg></span></div>' +
        '<div class="kpi-val mono">' + fmtMoney(paidThisMonth) + '</div>' +
        '<div class="kpi-foot">' + (lang === 'en' ? 'Net after ops: ' : 'Laba bersih: ') + '<strong class="mono">' + fmtMoney(netMonth) + '</strong></div>' +
      '</div>' +
      '<div class="card kpi-card">' +
        '<div class="kpi-top"><span>' + (lang === 'en' ? 'Receivables / Unpaid' : 'Piutang / Belum Lunas') + '</span><span class="kpi-icon" style="background:var(--danger-soft);color:var(--danger);"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg></span></div>' +
        '<div class="kpi-val mono" style="color:var(--danger);">' + fmtMoney(unpaidSum) + '</div>' +
        '<div class="kpi-foot">' + unpaidList.length + ' invoice (' + overdueCount + (lang === 'en' ? ' overdue' : ' terlambat') + ')</div>' +
      '</div>' +
      '<div class="card kpi-card">' +
        '<div class="kpi-top"><span>' + (lang === 'en' ? 'Held Deposits' : 'Total Deposit Dipegang') + '</span><span class="kpi-icon" style="background:var(--indigo-soft);color:var(--indigo);"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg></span></div>' +
        '<div class="kpi-val mono">' + fmtMoney(state.tenants.filter(function (t) { return t.status === 'ACTIVE'; }).reduce(function (s, t) { return s + (Number(t.depositHeld) || 0); }, 0)) + '</div>' +
        '<div class="kpi-foot">' + state.tenants.filter(function (t) { return t.status === 'ACTIVE'; }).length + (lang === 'en' ? ' active tenants' : ' penghuni aktif') + '</div>' +
      '</div>';

    var dueRows = unpaidList.slice().sort(function (a, b) {
      return String(a.dueDate).localeCompare(String(b.dueDate));
    }).slice(0, 6);

    var dueBody = document.getElementById('dashDueBody');
    if (!dueRows.length) {
      dueBody.innerHTML = '<tr><td colspan="5" style="text-align:center;color:var(--text-subtle);">Seluruh tagihan bulan ini sudah lunas.</td></tr>';
    } else {
      dueBody.innerHTML = dueRows.map(function (inv) {
        var stPill = inv.status === 'OVERDUE'
          ? '<span class="pill pill-danger">' + (lang === 'en' ? 'Overdue' : 'Terlambat') + '</span>'
          : '<span class="pill pill-warning">' + (lang === 'en' ? 'Unpaid' : 'Belum Bayar') + '</span>';
        var actBtn = isAdminUnlocked()
          ? '<button type="button" class="btn btn-primary btn-xs" data-act="pay-inv" data-id="' + esc(inv.id) + '">' + (lang === 'en' ? 'Mark Paid' : 'Tandai Lunas') + '</button>'
          : '<button type="button" class="btn btn-xs" data-act="receipt" data-id="' + esc(inv.id) + '">' + (lang === 'en' ? 'View' : 'Lihat') + '</button>';
        return '<tr>' +
          '<td><strong>' + esc(inv.roomNo) + '</strong><br><span style="font-size:11.5px;color:var(--text-subtle);">' + esc(inv.tenantName) + '</span></td>' +
          '<td class="mono nowrap">' + esc(inv.dueDate) + '</td>' +
          '<td class="mono nowrap"><strong>' + fmtMoney(inv.total) + '</strong></td>' +
          '<td>' + stPill + '</td>' +
          '<td class="nowrap">' + actBtn + '</td>' +
        '</tr>';
      }).join('');
    }

    // 6-month chart
    var months = [];
    for (var m = -5; m <= 0; m++) months.push(monthKey(m));
    var maxVal = 1000000;
    var series = months.map(function (ym) {
      var income = state.invoices.filter(function (i) { return i.status === 'PAID' && i.period === ym; }).reduce(function (s, i) { return s + (Number(i.total) || 0); }, 0);
      var out = state.expenses.filter(function (e) { return String(e.date || '').indexOf(ym) === 0; }).reduce(function (s, e) { return s + (Number(e.amount) || 0); }, 0);
      if (income > maxVal) maxVal = income;
      if (out > maxVal) maxVal = out;
      return { ym: ym, income: income, out: out };
    });

    document.getElementById('cashflowChart').innerHTML = series.map(function (pt) {
      var hIn = Math.max(4, Math.round((pt.income / maxVal) * 116));
      var hOut = Math.max(4, Math.round((pt.out / maxVal) * 116));
      return '<div class="chart-col" title="' + esc(formatMonthLabel(pt.ym, lang) + ': +' + fmtMoney(pt.income) + ' / -' + fmtMoney(pt.out)) + '">' +
        '<div class="chart-bars">' +
          '<div class="bar-in" style="height:' + hIn + 'px;"></div>' +
          '<div class="bar-out" style="height:' + hOut + 'px;"></div>' +
        '</div>' +
        '<div class="chart-lbl">' + esc(formatMonthLabel(pt.ym, lang)) + '</div>' +
      '</div>';
    }).join('');
  }

  function renderRooms() {
    var floorSel = document.getElementById('roomFloorFilter');
    var curFloor = floorSel.value || 'ALL';
    var floors = Array.from(new Set(state.rooms.map(function (r) { return r.floor; })));
    floorSel.innerHTML = '<option value="ALL">Semua Lantai / Blok</option>' + floors.map(function (f) {
      return '<option value="' + esc(f) + '"' + (curFloor === f ? ' selected' : '') + '>' + esc(f) + '</option>';
    }).join('');

    var q = (document.getElementById('roomSearchInput').value || '').trim().toLowerCase();
    var stFilter = document.getElementById('roomStatusFilter').value || 'ALL';
    var unlocked = isAdminUnlocked();

    var list = state.rooms.filter(function (r) {
      var st = effectiveRoomStatus(r);
      var t = activeTenantForRoom(r.id);
      if (floorSel.value !== 'ALL' && r.floor !== floorSel.value) return false;
      if (stFilter !== 'ALL' && st !== stFilter) return false;
      if (q) {
        var hay = [r.roomNo, r.type, r.floor, r.notes, t ? t.name : ''].join(' ').toLowerCase();
        if (hay.indexOf(q) === -1) return false;
      }
      return true;
    });

    var grid = document.getElementById('roomGrid');
    if (!list.length) {
      grid.innerHTML = '<div class="card" style="grid-column:1/-1;text-align:center;color:var(--text-subtle);">Tidak ada unit kamar sesuai filter.</div>';
      return;
    }

    grid.innerHTML = list.map(function (r) {
      var st = effectiveRoomStatus(r);
      var t = activeTenantForRoom(r.id);
      var unpaid = unpaidInvoicesForRoom(r.id);
      var stLabel = st === 'occupied'
        ? (lang === 'en' ? 'Occupied' : 'Terisi')
        : (st === 'vacant' ? (lang === 'en' ? 'Vacant' : 'Kosong') : (st === 'overdue' ? (lang === 'en' ? 'Overdue' : 'Telat Bayar') : (lang === 'en' ? 'Maintenance' : 'Perbaikan')));
      var stClass = st === 'occupied' ? 'pill-primary' : (st === 'vacant' ? 'pill-neutral' : (st === 'overdue' ? 'pill-danger' : 'pill-warning'));

      var tenantBlock = t
        ? '<div class="room-tenant-box">' +
            '<div><strong>' + esc(t.name) + '</strong></div>' +
            '<div style="color:var(--text-subtle);font-size:11.5px;">' + (lang === 'en' ? 'Due day ' : 'Jatuh tempo tgl ') + esc(t.dueDay) + ' &bull; ' + (unpaid.length ? '<strong style="color:var(--danger);">' + unpaid.length + (lang === 'en' ? ' unpaid' : ' tagihan belum lunas') + '</strong>' : '<span style="color:var(--success);">' + (lang === 'en' ? 'Paid' : 'Lunas') + '</span>') + '</div>' +
          '</div>'
        : '<div class="room-tenant-box" style="color:var(--text-subtle);">' + esc(r.notes || (lang === 'en' ? 'Ready to rent' : 'Unit siap disewakan')) + '</div>';

      var actionBtns = '';
      if (unlocked) {
        if (!t && r.status !== 'maintenance') {
          actionBtns += '<button type="button" class="btn btn-primary btn-xs" data-act="checkin-room" data-id="' + esc(r.id) + '">Check-In</button>';
        } else if (t) {
          actionBtns += '<button type="button" class="btn btn-primary btn-xs" data-act="bill-room" data-id="' + esc(r.id) + '">' + (lang === 'en' ? '+ Invoice' : '+ Tagihan') + '</button>';
          actionBtns += '<button type="button" class="btn btn-xs" data-act="checkout-tenant" data-id="' + esc(t.id) + '">Check-Out</button>';
        }
        actionBtns += '<button type="button" class="btn btn-xs" data-act="edit-room" data-id="' + esc(r.id) + '">Edit</button>';
      }

      return '<article class="room-card st-' + esc(st) + '">' +
        '<div class="room-head">' +
          '<div><div class="room-num">' + esc(r.roomNo) + '</div><div class="room-meta">' + esc(r.floor) + ' &bull; ' + esc(r.type) + '</div></div>' +
          '<span class="pill ' + stClass + '">' + stLabel + '</span>' +
        '</div>' +
        '<div class="room-price mono">' + fmtMoney(r.rate) + '<span style="font-size:11.5px;font-weight:500;color:var(--text-subtle);"> / ' + (lang === 'en' ? 'month' : 'bulan') + '</span></div>' +
        tenantBlock +
        '<div style="font-size:11.5px;color:var(--text-subtle);">Meter terakhir: <span class="mono">' + esc(r.lastElecMeter) + ' kWh</span> &bull; <span class="mono">' + esc(r.lastWaterMeter) + ' m3</span></div>' +
        (actionBtns ? '<div class="room-actions">' + actionBtns + '</div>' : '') +
      '</article>';
    }).join('');
  }

  function maskNik(nik) {
    var s = String(nik || '').trim();
    if (!s) return '-';
    if (s.length <= 8) return '••••' + s.slice(-4);
    return s.slice(0, 4) + '••••••••' + s.slice(-4);
  }

  function renderTenants() {
    var q = (document.getElementById('tenantSearchInput').value || '').trim().toLowerCase();
    var st = document.getElementById('tenantStatusFilter').value || 'ACTIVE';
    var unlocked = isAdminUnlocked();

    var list = state.tenants.filter(function (t) {
      if (st !== 'ALL' && t.status !== st) return false;
      var rm = state.rooms.find(function (r) { return r.id === t.roomId; });
      if (q) {
        var hay = [t.name, t.phone, t.emergency, rm ? rm.roomNo : '', t.notes].join(' ').toLowerCase();
        if (hay.indexOf(q) === -1) return false;
      }
      return true;
    });

    var tbody = document.getElementById('tenantTableBody');
    if (!list.length) {
      tbody.innerHTML = '<tr><td colspan="7" style="text-align:center;color:var(--text-subtle);">Belum ada data penghuni sesuai filter.</td></tr>';
      return;
    }

    tbody.innerHTML = list.map(function (t) {
      var rm = state.rooms.find(function (r) { return r.id === t.roomId; });
      var nikShown = (unlocked && revealedNikIds[t.id]) ? esc(t.nik || '-') : maskNik(t.nik);
      var nikBtn = unlocked && t.nik
        ? ' <button type="button" class="btn btn-xs" data-act="toggle-nik" data-id="' + esc(t.id) + '">' + (revealedNikIds[t.id] ? 'Tutup' : 'Lihat') + '</button>'
        : '';
      var acts = '';
      if (unlocked && t.status === 'ACTIVE') {
        acts = '<button type="button" class="btn btn-xs" data-act="checkout-tenant" data-id="' + esc(t.id) + '">Check-Out / Refund</button>';
      }
      return '<tr>' +
        '<td><strong>' + esc(t.name) + '</strong><br><span class="mono" style="font-size:11.5px;color:var(--text-subtle);">' + esc(t.phone) + '</span>' + (t.emergency ? '<br><span style="font-size:11px;color:var(--text-subtle);">Darurat: ' + esc(t.emergency) + '</span>' : '') + '</td>' +
        '<td><strong>' + esc(rm ? rm.roomNo : t.roomId) + '</strong><br><span style="font-size:11.5px;color:var(--text-subtle);">' + esc(rm ? rm.floor : '') + '</span></td>' +
        '<td class="mono" style="font-size:12px;">Masuk: ' + esc(t.checkInDate) + '<br>Jatuh tempo tgl ' + esc(t.dueDay) + '</td>' +
        '<td class="mono"><strong>' + fmtMoney(t.depositHeld) + '</strong></td>' +
        '<td class="mono" style="font-size:12px;">' + nikShown + nikBtn + '</td>' +
        '<td>' + (t.status === 'ACTIVE' ? '<span class="pill pill-primary">Aktif</span>' : '<span class="pill pill-neutral">Check-Out</span>') + '</td>' +
        '<td>' + (acts || '<span style="color:var(--text-subtle);font-size:12px;">' + esc(t.checkOutDate || '-') + '</span>') + '</td>' +
      '</tr>';
    }).join('');
  }

  function renderBilling() {
    var periodSel = document.getElementById('billPeriodFilter');
    var curP = periodSel.value || 'ALL';
    var periods = Array.from(new Set(state.invoices.map(function (i) { return i.period; }))).sort().reverse();
    periodSel.innerHTML = '<option value="ALL">Semua Periode</option>' + periods.map(function (p) {
      return '<option value="' + esc(p) + '"' + (curP === p ? ' selected' : '') + '>' + esc(formatMonthLabel(p, lang)) + '</option>';
    }).join('');

    var q = (document.getElementById('billSearchInput').value || '').trim().toLowerCase();
    var st = document.getElementById('billStatusFilter').value || 'ALL';
    var unlocked = isAdminUnlocked();

    var list = state.invoices.filter(function (inv) {
      if (periodSel.value !== 'ALL' && inv.period !== periodSel.value) return false;
      if (st !== 'ALL' && inv.status !== st) return false;
      if (q) {
        var hay = [inv.id, inv.roomNo, inv.tenantName, inv.notes].join(' ').toLowerCase();
        if (hay.indexOf(q) === -1) return false;
      }
      return true;
    }).slice().sort(function (a, b) {
      var rank = { OVERDUE: 0, UNPAID: 1, PAID: 2 };
      return (rank[a.status] - rank[b.status]) || String(b.period).localeCompare(String(a.period));
    });

    var tbody = document.getElementById('billTableBody');
    if (!list.length) {
      tbody.innerHTML = '<tr><td colspan="7" style="text-align:center;color:var(--text-subtle);">Tidak ada tagihan sesuai filter.</td></tr>';
      return;
    }

    tbody.innerHTML = list.map(function (inv) {
      var elecUse = Math.max(0, (Number(inv.elecEnd) || 0) - (Number(inv.elecStart) || 0));
      var waterUse = Math.max(0, (Number(inv.waterEnd) || 0) - (Number(inv.waterStart) || 0));
      var stPill = inv.status === 'PAID'
        ? '<span class="pill pill-success">' + (lang === 'en' ? 'Paid' : 'Lunas') + ' (' + esc(inv.payMethod || 'Transfer') + ')</span>'
        : (inv.status === 'OVERDUE' ? '<span class="pill pill-danger">' + (lang === 'en' ? 'Overdue' : 'Terlambat') + '</span>' : '<span class="pill pill-warning">' + (lang === 'en' ? 'Unpaid' : 'Belum Bayar') + '</span>');

      var acts = '<button type="button" class="btn btn-xs" data-act="receipt" data-id="' + esc(inv.id) + '">' + (lang === 'en' ? 'Receipt' : 'Kwitansi') + '</button>';
      if (unlocked && inv.status !== 'PAID') {
        acts = '<button type="button" class="btn btn-primary btn-xs" data-act="pay-inv" data-id="' + esc(inv.id) + '">' + (lang === 'en' ? 'Paid' : 'Lunas') + '</button> ' +
               '<button type="button" class="btn btn-xs" data-act="copy-reminder" data-id="' + esc(inv.id) + '" title="Salin teks pengingat tagihan">' + (lang === 'en' ? 'Copy' : 'Salin') + '</button> ' + acts;
      }
      if (unlocked) {
        acts += ' <button type="button" class="btn btn-xs" data-act="del-inv" data-id="' + esc(inv.id) + '" title="Hapus">&times;</button>';
      }

      return '<tr>' +
        '<td class="mono nowrap"><strong>' + esc(inv.id) + '</strong><br><span style="font-size:11px;color:var(--text-subtle);">' + esc(inv.dueDate) + '</span></td>' +
        '<td><strong>' + esc(inv.roomNo) + '</strong> &bull; ' + esc(inv.tenantName) + '</td>' +
        '<td class="mono nowrap">' + esc(formatMonthLabel(inv.period, lang)) + '</td>' +
        '<td style="font-size:11.5px;">' + (lang === 'en' ? 'Rent ' : 'Sewa ') + fmtMoney(inv.baseRent) + '<br><span style="color:var(--text-subtle);">' + elecUse + ' kWh &bull; ' + waterUse + ' m3' + (inv.penaltyFee > 0 ? ' &bull; ' + (lang === 'en' ? 'Late ' : 'Denda ') + fmtMoney(inv.penaltyFee) : '') + '</span></td>' +
        '<td class="mono nowrap"><strong>' + fmtMoney(inv.total) + '</strong></td>' +
        '<td>' + stPill + '</td>' +
        '<td class="nowrap">' + acts + '</td>' +
      '</tr>';
    }).join('');
  }

  function renderFinance() {
    var totalIncome = state.invoices.filter(function (i) { return i.status === 'PAID'; }).reduce(function (s, i) { return s + (Number(i.total) || 0); }, 0);
    var totalExp = state.expenses.reduce(function (s, e) { return s + (Number(e.amount) || 0); }, 0);
    var net = totalIncome - totalExp;
    var curYm = monthKey(0);
    var curIncome = state.invoices.filter(function (i) { return i.status === 'PAID' && i.period === curYm; }).reduce(function (s, i) { return s + (Number(i.total) || 0); }, 0);

    document.getElementById('financeKpis').innerHTML =
      '<div class="card kpi-card"><div class="kpi-top">Total Pemasukan Sewa Lunas</div><div class="kpi-val mono" style="color:var(--success);">' + fmtMoney(totalIncome) + '</div><div class="kpi-foot">Akumulasi seluruh invoice PAID</div></div>' +
      '<div class="card kpi-card"><div class="kpi-top">Total Pengeluaran Operasional</div><div class="kpi-val mono" style="color:var(--warning);">' + fmtMoney(totalExp) + '</div><div class="kpi-foot">' + state.expenses.length + ' transaksi tercatat</div></div>' +
      '<div class="card kpi-card"><div class="kpi-top">Surplus / Laba Bersih Kas</div><div class="kpi-val mono">' + fmtMoney(net) + '</div><div class="kpi-foot">Pemasukan Lunas - Pengeluaran</div></div>' +
      '<div class="card kpi-card"><div class="kpi-top">Pemasukan Bulan Berjalan</div><div class="kpi-val mono">' + fmtMoney(curIncome) + '</div><div class="kpi-foot">Periode ' + esc(formatMonthLabel(curYm, lang)) + '</div></div>';

    var q = (document.getElementById('expSearchInput').value || '').trim().toLowerCase();
    var cat = document.getElementById('expCatFilter').value || 'ALL';
    var unlocked = isAdminUnlocked();

    var list = state.expenses.filter(function (e) {
      if (cat !== 'ALL' && e.category !== cat) return false;
      if (q && [e.category, e.desc].join(' ').toLowerCase().indexOf(q) === -1) return false;
      return true;
    }).slice().sort(function (a, b) { return String(b.date).localeCompare(String(a.date)); });

    var tbody = document.getElementById('expenseTableBody');
    if (!list.length) {
      tbody.innerHTML = '<tr><td colspan="5" style="text-align:center;color:var(--text-subtle);">Belum ada pengeluaran tercatat.</td></tr>';
      return;
    }
    tbody.innerHTML = list.map(function (e) {
      return '<tr>' +
        '<td class="mono">' + esc(e.date) + '</td>' +
        '<td><span class="pill pill-neutral">' + esc(e.category) + '</span></td>' +
        '<td>' + esc(e.desc) + '</td>' +
        '<td class="mono"><strong>' + fmtMoney(e.amount) + '</strong></td>' +
        '<td>' + (unlocked ? '<button type="button" class="btn btn-xs" data-act="del-exp" data-id="' + esc(e.id) + '">Hapus</button>' : '-') + '</td>' +
      '</tr>';
    }).join('');
  }

  function renderSettings() {
    var s = state.settings;
    document.getElementById('setPropName').value = s.propName || '';
    document.getElementById('setPropAddress').value = s.address || '';
    document.getElementById('setOwnerName').value = s.ownerName || '';
    document.getElementById('setBankInfo').value = s.bankInfo || '';
    document.getElementById('setElectricRate').value = Number(s.electricRate) || 0;
    document.getElementById('setWaterRate').value = Number(s.waterRate) || 0;
    document.getElementById('setDailyPenalty').value = Number(s.dailyPenalty) || 0;
    document.getElementById('setDueDay').value = Number(s.dueDay) || 5;
  }

  function renderAll() {
    renderAdminChrome();
    renderDashboard();
    renderRooms();
    renderTenants();
    renderBilling();
    renderFinance();
    renderSettings();
  }

  function switchTab(tabId) {
    activeTab = tabId;
    document.querySelectorAll('.nav-btn').forEach(function (b) {
      b.classList.toggle('active', b.getAttribute('data-tab') === tabId);
    });
    document.querySelectorAll('.tab-panel').forEach(function (p) {
      p.classList.toggle('hidden', p.id !== 'tab-' + tabId);
    });
    var activeBtn = document.querySelector('.nav-btn[data-tab="' + tabId + '"]');
    if (activeBtn) {
      var lblEl = activeBtn.querySelector('span[data-i18n]');
      document.getElementById('topbarTitle').textContent = lblEl ? lblEl.textContent.trim() : activeBtn.innerText.trim();
    }
    var subEl = document.getElementById('topbarSub');
    if (subEl && I18N[lang] && I18N[lang]['sub_' + tabId]) {
      subEl.textContent = I18N[lang]['sub_' + tabId];
    }
    document.getElementById('sidebar').classList.remove('open');
    document.getElementById('sidebarOverlay').classList.remove('open');
  }

  // ===== MODALS: ROOM CRUD =====
  function openRoomModal(roomId) {
    if (!requireAdmin()) return;
    var r = roomId ? state.rooms.find(function (x) { return x.id === roomId; }) : null;
    openModal(
      r ? ('Edit Kamar ' + r.roomNo) : 'Tambah Unit Kamar / Kontrakan',
      '<form id="roomForm" class="form-grid">' +
        '<div class="field"><label>Nomor Kamar *</label><input class="input" id="fRoomNo" value="' + esc(r ? r.roomNo : '') + '" placeholder="Misal: A-105" required /></div>' +
        '<div class="field"><label>Lantai / Blok *</label><input class="input" id="fRoomFloor" value="' + esc(r ? r.floor : 'Lantai 1') + '" required /></div>' +
        '<div class="field field-full"><label>Tipe &amp; Fasilitas Singkat</label><input class="input" id="fRoomType" value="' + esc(r ? r.type : 'Standar AC + KM Dalam') + '" required /></div>' +
        '<div class="field"><label>Harga Sewa / Bulan (Rp) *</label><input type="number" min="0" step="10000" class="input" id="fRoomRate" value="' + esc(r ? r.rate : 1500000) + '" required /></div>' +
        '<div class="field"><label>Deposit Default (Rp)</label><input type="number" min="0" step="50000" class="input" id="fRoomDep" value="' + esc(r ? r.depositDefault : 500000) + '" required /></div>' +
        '<div class="field"><label>Meter Listrik Awal (kWh)</label><input type="number" min="0" class="input" id="fRoomElec" value="' + esc(r ? r.lastElecMeter : 0) + '" required /></div>' +
        '<div class="field"><label>Meter Air Awal (m3)</label><input type="number" min="0" class="input" id="fRoomWater" value="' + esc(r ? r.lastWaterMeter : 0) + '" required /></div>' +
        '<div class="field"><label>Status Unit</label><select class="select" id="fRoomStatus">' +
          '<option value="vacant"' + (r && r.status === 'vacant' ? ' selected' : '') + '>Kosong (Siap Huni)</option>' +
          '<option value="occupied"' + (r && r.status === 'occupied' ? ' selected' : '') + '>Terisi</option>' +
          '<option value="maintenance"' + (r && r.status === 'maintenance' ? ' selected' : '') + '>Dalam Perbaikan</option>' +
        '</select></div>' +
        '<div class="field"><label>Catatan Fasilitas</label><input class="input" id="fRoomNotes" value="' + esc(r ? r.notes : '') + '" /></div>' +
      '</form>',
      (r ? '<button type="button" class="btn btn-danger" id="delRoomBtn" style="margin-right:auto;">Hapus Kamar</button>' : '') +
      '<button type="button" class="btn" id="cancelRoomBtn">Batal</button>' +
      '<button type="submit" form="roomForm" class="btn btn-primary">Simpan Kamar</button>'
    );
    document.getElementById('cancelRoomBtn').onclick = closeModal;
    if (r) {
      document.getElementById('delRoomBtn').onclick = function () {
        if (activeTenantForRoom(r.id)) {
          showToast('Kamar masih berpenghuni aktif. Lakukan Check-Out dulu!', true);
          return;
        }
        state.rooms = state.rooms.filter(function (x) { return x.id !== r.id; });
        saveState(state);
        closeModal();
        renderAll();
        showToast('Unit kamar dihapus.');
      };
    }
    document.getElementById('roomForm').onsubmit = function (e) {
      e.preventDefault();
      var obj = {
        id: r ? r.id : uid('RM'),
        roomNo: document.getElementById('fRoomNo').value.trim(),
        floor: document.getElementById('fRoomFloor').value.trim(),
        type: document.getElementById('fRoomType').value.trim(),
        rate: clampNum(document.getElementById('fRoomRate').value, 0),
        depositDefault: clampNum(document.getElementById('fRoomDep').value, 0),
        lastElecMeter: clampNum(document.getElementById('fRoomElec').value, 0),
        lastWaterMeter: clampNum(document.getElementById('fRoomWater').value, 0),
        status: document.getElementById('fRoomStatus').value,
        notes: document.getElementById('fRoomNotes').value.trim()
      };
      if (!obj.roomNo) return;
      var dupRoom = state.rooms.some(function (x) {
        return x.roomNo.toLowerCase() === obj.roomNo.toLowerCase() && (!r || x.id !== r.id);
      });
      if (dupRoom) {
        showToast('Nomor kamar "' + obj.roomNo + '" sudah ada!', true);
        return;
      }
      if (r) {
        Object.assign(r, obj);
      } else {
        state.rooms.push(obj);
      }
      saveState(state);
      closeModal();
      renderAll();
      showToast('Data kamar disimpan.');
    };
  }

  // ===== CHECK-IN =====
  function openCheckInModal(preselectedRoomId) {
    if (!requireAdmin()) return;
    var vacantRooms = state.rooms.filter(function (r) {
      return !activeTenantForRoom(r.id) && r.status !== 'maintenance';
    });
    if (!vacantRooms.length) {
      showToast('Semua kamar terisi atau sedang perbaikan.', true);
      return;
    }
    var opts = vacantRooms.map(function (r) {
      return '<option value="' + esc(r.id) + '"' + (r.id === preselectedRoomId ? ' selected' : '') + '>' + esc(r.roomNo + ' — ' + r.type + ' (' + fmtMoney(r.rate) + ')') + '</option>';
    }).join('');

    openModal(
      'Check-In Penghuni Baru',
      '<form id="checkInForm" class="form-grid">' +
        '<div class="field field-full"><label>Pilih Unit Kosong *</label><select class="select" id="ciRoomId">' + opts + '</select></div>' +
        '<div class="field"><label>Nama Lengkap Penghuni *</label><input class="input" id="ciName" required /></div>' +
        '<div class="field"><label>No. HP / WhatsApp *</label><input class="input" id="ciPhone" placeholder="08..." required /></div>' +
        '<div class="field"><label>No. KTP / NIK (Opsional)</label><input class="input" id="ciNik" /></div>' +
        '<div class="field"><label>Kontak Darurat</label><input class="input" id="ciEmergency" placeholder="Nama &amp; HP keluarga" /></div>' +
        '<div class="field"><label>Tanggal Masuk *</label><input type="date" class="input" id="ciDate" value="' + todayIso(0) + '" required /></div>' +
        '<div class="field"><label>Tanggal Jatuh Tempo (1-28) *</label><input type="number" min="1" max="28" class="input" id="ciDueDay" value="' + esc(state.settings.dueDay || 5) + '" required /></div>' +
        '<div class="field"><label>Uang Deposit Jaminan (Rp)</label><input type="number" min="0" step="50000" class="input" id="ciDeposit" value="' + esc(vacantRooms[0].depositDefault || 500000) + '" required /></div>' +
        '<div class="field" style="justify-content:flex-end;"><label style="display:flex;align-items:center;gap:7px;cursor:pointer;"><input type="checkbox" id="ciGenBill" checked /> Buat Tagihan Bulan Pertama Otomatis</label></div>' +
      '</form>',
      '<button type="button" class="btn" id="ciCancelBtn">Batal</button>' +
      '<button type="submit" form="checkInForm" class="btn btn-primary">Proses Check-In</button>'
    );
    document.getElementById('ciCancelBtn').onclick = closeModal;
    document.getElementById('ciRoomId').onchange = function () {
      var rm = state.rooms.find(function (x) { return x.id === this.value; }.bind(this));
      if (rm) document.getElementById('ciDeposit').value = Number(rm.depositDefault) || 0;
    };
    document.getElementById('checkInForm').onsubmit = function (e) {
      e.preventDefault();
      var roomId = document.getElementById('ciRoomId').value;
      var rm = state.rooms.find(function (x) { return x.id === roomId; });
      if (!rm || activeTenantForRoom(roomId)) {
        showToast('Kamar sudah terisi.', true);
        return;
      }
      var tenant = {
        id: uid('TN'),
        name: document.getElementById('ciName').value.trim(),
        phone: document.getElementById('ciPhone').value.trim(),
        nik: document.getElementById('ciNik').value.trim(),
        emergency: document.getElementById('ciEmergency').value.trim(),
        roomId: rm.id,
        checkInDate: document.getElementById('ciDate').value || todayIso(0),
        checkOutDate: '',
        dueDay: clampNum(document.getElementById('ciDueDay').value, 1, 28),
        cycle: 'Bulanan',
        depositHeld: clampNum(document.getElementById('ciDeposit').value, 0),
        status: 'ACTIVE',
        notes: ''
      };
      rm.status = 'occupied';
      state.tenants.unshift(tenant);

      if (document.getElementById('ciGenBill').checked) {
        var inv = {
          id: uid('INV'),
          period: monthKey(0),
          roomId: rm.id,
          roomNo: rm.roomNo,
          tenantId: tenant.id,
          tenantName: tenant.name,
          tenantPhone: tenant.phone,
          baseRent: rm.rate,
          elecStart: rm.lastElecMeter,
          elecEnd: rm.lastElecMeter,
          elecRate: state.settings.electricRate,
          elecCost: 0,
          waterStart: rm.lastWaterMeter,
          waterEnd: rm.lastWaterMeter,
          waterRate: state.settings.waterRate,
          waterCost: 0,
          extraFee: 0,
          penaltyFee: 0,
          total: rm.rate,
          dueDate: tenant.checkInDate,
          paidDate: '',
          payMethod: '',
          status: 'UNPAID',
          notes: 'Tagihan sewa bulan pertama (Check-In)'
        };
        state.invoices.unshift(inv);
      }

      saveState(state);
      closeModal();
      renderAll();
      showToast('Check-In ' + tenant.name + ' ke kamar ' + rm.roomNo + ' berhasil.');
    };
  }

  // ===== CHECK-OUT & DEPOSIT REFUND =====
  function openCheckOutModal(tenantId) {
    if (!requireAdmin()) return;
    var t = state.tenants.find(function (x) { return x.id === tenantId; });
    if (!t || t.status !== 'ACTIVE') return;
    var rm = state.rooms.find(function (x) { return x.id === t.roomId; });
    var unpaidTotal = unpaidInvoicesForRoom(t.roomId).reduce(function (s, i) { return s + (Number(i.total) || 0); }, 0);
    var dep = Number(t.depositHeld) || 0;

    openModal(
      'Check-Out & Pengembalian Deposit — ' + t.name,
      '<div class="card" style="background:var(--surface-2);padding:12px;">' +
        '<div><strong>Kamar:</strong> ' + esc(rm ? rm.roomNo : t.roomId) + ' &bull; <strong>Deposit Dipegang:</strong> <span class="mono">' + fmtMoney(dep) + '</span></div>' +
        '<div style="margin-top:4px;"><strong>Tunggakan Belum Lunas:</strong> <span class="mono" style="color:var(--danger);">' + fmtMoney(unpaidTotal) + '</span></div>' +
      '</div>' +
      '<form id="checkOutForm" class="form-grid">' +
        '<div class="field"><label>Tanggal Keluar</label><input type="date" class="input" id="coDate" value="' + todayIso(0) + '" required /></div>' +
        '<div class="field"><label>Potongan Kerusakan / Denda (Rp)</label><input type="number" min="0" step="10000" class="input" id="coDamage" value="0" /></div>' +
        '<div class="field field-full"><label>Sisa Deposit Dikembalikan / Kekurangan</label><div id="coSummaryTxt" class="mono" style="font-size:16px;font-weight:800;color:var(--primary-text);"></div></div>' +
        '<div class="field field-full"><label>Catatan Kondisi Kamar</label><input class="input" id="coNotes" placeholder="Kunci kembali lengkap, kondisi baik" /></div>' +
      '</form>',
      '<button type="button" class="btn" id="coCancelBtn">Batal</button>' +
      '<button type="submit" form="checkOutForm" class="btn btn-danger">Selesaikan Check-Out</button>'
    );

    function calcRefund() {
      var dmg = clampNum(document.getElementById('coDamage').value, 0);
      var net = dep - unpaidTotal - dmg;
      var el = document.getElementById('coSummaryTxt');
      if (net >= 0) {
        el.style.color = 'var(--success)';
        el.textContent = 'Kembalikan ke Penghuni: ' + fmtMoney(net);
      } else {
        el.style.color = 'var(--danger)';
        el.textContent = 'Kekurangan Masih Harus Dibayar Penghuni: ' + fmtMoney(Math.abs(net));
      }
      return net;
    }
    calcRefund();
    document.getElementById('coDamage').oninput = calcRefund;
    document.getElementById('coCancelBtn').onclick = closeModal;
    document.getElementById('checkOutForm').onsubmit = function (e) {
      e.preventDefault();
      var net = calcRefund();
      t.status = 'CHECKED_OUT';
      t.checkOutDate = document.getElementById('coDate').value || todayIso(0);
      t.notes = (document.getElementById('coNotes').value.trim() || 'Check-out selesai') + ' (Net deposit: ' + fmtMoney(net) + ')';
      t.depositHeld = 0;
      if (rm) rm.status = 'vacant';
      saveState(state);
      closeModal();
      renderAll();
      showToast('Check-Out ' + t.name + ' selesai. Kamar kembali Kosong.');
    };
  }

  // ===== BILLING & METER CALCULATOR =====
  function openCreateInvoiceModal(preRoomId) {
    if (!requireAdmin()) return;
    var activeTenants = state.tenants.filter(function (t) { return t.status === 'ACTIVE'; });
    if (!activeTenants.length) {
      showToast('Belum ada penghuni aktif untuk ditagih.', true);
      return;
    }
    var opts = activeTenants.map(function (t) {
      var rm = state.rooms.find(function (r) { return r.id === t.roomId; });
      return '<option value="' + esc(t.id) + '"' + (t.roomId === preRoomId ? ' selected' : '') + '>' + esc((rm ? rm.roomNo : t.roomId) + ' — ' + t.name) + '</option>';
    }).join('');

    openModal(
      'Buat Tagihan & Input Meteran Listrik/Air',
      '<form id="invForm" class="form-grid">' +
        '<div class="field field-full"><label>Penghuni &amp; Kamar *</label><select class="select" id="invTenantId">' + opts + '</select></div>' +
        '<div class="field"><label>Periode (YYYY-MM) *</label><input type="month" class="input" id="invPeriod" value="' + monthKey(0) + '" required /></div>' +
        '<div class="field"><label>Jatuh Tempo *</label><input type="date" class="input" id="invDue" value="' + todayIso(3) + '" required /></div>' +
        '<div class="field"><label>Sewa Pokok (Rp)</label><input type="number" min="0" step="10000" class="input" id="invRent" required /></div>' +
        '<div class="field"><label>Biaya Tambahan / Kebersihan (Rp)</label><input type="number" min="0" step="5000" class="input" id="invExtra" value="25000" /></div>' +
        '<div class="field"><label>Meter Listrik Awal (kWh)</label><input type="number" min="0" class="input" id="invElecStart" required /></div>' +
        '<div class="field"><label>Meter Listrik Akhir (kWh)</label><input type="number" min="0" class="input" id="invElecEnd" required /></div>' +
        '<div class="field"><label>Meter Air Awal (m3)</label><input type="number" min="0" class="input" id="invWaterStart" required /></div>' +
        '<div class="field"><label>Meter Air Akhir (m3)</label><input type="number" min="0" class="input" id="invWaterEnd" required /></div>' +
        '<div class="field"><label>Denda Telat (Rp)</label><input type="number" min="0" step="5000" class="input" id="invPenalty" value="0" /></div>' +
        '<div class="field"><label>Catatan</label><input class="input" id="invNote" placeholder="Sewa bulanan + utilitas" /></div>' +
        '<div class="field field-full" style="background:var(--surface-2);padding:10px;border-radius:9px;">' +
          '<div style="font-size:12px;color:var(--text-subtle);" id="invCalcBreakdown"></div>' +
          '<div class="mono" style="font-size:18px;font-weight:800;color:var(--primary-text);margin-top:4px;" id="invCalcTotal">Rp 0</div>' +
        '</div>' +
      '</form>',
      '<button type="button" class="btn" id="invCancelBtn">Batal</button>' +
      '<button type="submit" form="invForm" class="btn btn-primary">Simpan Tagihan</button>'
    );

    function loadTenantDefaults() {
      var tid = document.getElementById('invTenantId').value;
      var t = state.tenants.find(function (x) { return x.id === tid; });
      var rm = t ? state.rooms.find(function (r) { return r.id === t.roomId; }) : null;
      if (rm) {
        document.getElementById('invRent').value = rm.rate;
        document.getElementById('invElecStart').value = rm.lastElecMeter;
        document.getElementById('invElecEnd').value = rm.lastElecMeter + 35;
        document.getElementById('invWaterStart').value = rm.lastWaterMeter;
        document.getElementById('invWaterEnd').value = rm.lastWaterMeter + 4;
      }
      recalc();
    }

    function recalc() {
      var rent = clampNum(document.getElementById('invRent').value, 0);
      var extra = clampNum(document.getElementById('invExtra').value, 0);
      var pen = clampNum(document.getElementById('invPenalty').value, 0);
      var es = clampNum(document.getElementById('invElecStart').value, 0);
      var ee = clampNum(document.getElementById('invElecEnd').value, 0);
      var ws = clampNum(document.getElementById('invWaterStart').value, 0);
      var we = clampNum(document.getElementById('invWaterEnd').value, 0);
      var eu = Math.max(0, ee - es);
      var wu = Math.max(0, we - ws);
      var ec = eu * (Number(state.settings.electricRate) || 0);
      var wc = wu * (Number(state.settings.waterRate) || 0);
      var total = rent + extra + pen + ec + wc;
      document.getElementById('invCalcBreakdown').textContent =
        'Listrik ' + eu + ' kWh (' + fmtMoney(ec) + ') + Air ' + wu + ' m3 (' + fmtMoney(wc) + ') + Tambahan ' + fmtMoney(extra);
      document.getElementById('invCalcTotal').textContent = 'Total Tagihan: ' + fmtMoney(total);
      return { rent: rent, extra: extra, pen: pen, es: es, ee: ee, ws: ws, we: we, ec: ec, wc: wc, total: total };
    }

    ['invRent', 'invExtra', 'invPenalty', 'invElecStart', 'invElecEnd', 'invWaterStart', 'invWaterEnd'].forEach(function (id) {
      document.getElementById(id).oninput = recalc;
    });
    document.getElementById('invTenantId').onchange = loadTenantDefaults;
    document.getElementById('invCancelBtn').onclick = closeModal;
    loadTenantDefaults();

    document.getElementById('invForm').onsubmit = function (e) {
      e.preventDefault();
      var c = recalc();
      if (c.ee < c.es || c.we < c.ws) {
        showToast('Meteran akhir tidak boleh lebih kecil dari meteran awal!', true);
        return;
      }
      var tid = document.getElementById('invTenantId').value;
      var t = state.tenants.find(function (x) { return x.id === tid; });
      var rm = t ? state.rooms.find(function (r) { return r.id === t.roomId; }) : null;
      if (!t || !rm) return;

      rm.lastElecMeter = c.ee;
      rm.lastWaterMeter = c.we;

      state.invoices.unshift({
        id: uid('INV'),
        period: document.getElementById('invPeriod').value || monthKey(0),
        roomId: rm.id,
        roomNo: rm.roomNo,
        tenantId: t.id,
        tenantName: t.name,
        tenantPhone: t.phone,
        baseRent: c.rent,
        elecStart: c.es,
        elecEnd: c.ee,
        elecRate: state.settings.electricRate,
        elecCost: c.ec,
        waterStart: c.ws,
        waterEnd: c.we,
        waterRate: state.settings.waterRate,
        waterCost: c.wc,
        extraFee: c.extra,
        penaltyFee: c.pen,
        total: c.total,
        dueDate: document.getElementById('invDue').value || todayIso(3),
        paidDate: '',
        payMethod: '',
        status: 'UNPAID',
        notes: document.getElementById('invNote').value.trim()
      });
      saveState(state);
      closeModal();
      renderAll();
      showToast('Tagihan kamar ' + rm.roomNo + ' berhasil dibuat.');
    };
  }

  function generateMonthlyBills() {
    if (!requireAdmin()) return;
    var curYm = monthKey(0);
    var created = 0;
    state.tenants.forEach(function (t) {
      if (t.status !== 'ACTIVE') return;
      var exists = state.invoices.some(function (i) { return i.roomId === t.roomId && i.period === curYm; });
      if (exists) return;
      var rm = state.rooms.find(function (r) { return r.id === t.roomId; });
      if (!rm) return;
      var dueStr = curYm + '-' + String(clampNum(t.dueDay || state.settings.dueDay || 5, 1, 28)).padStart(2, '0');
      var isLate = dueStr < todayIso(0);
      state.invoices.unshift({
        id: uid('INV'),
        period: curYm,
        roomId: rm.id,
        roomNo: rm.roomNo,
        tenantId: t.id,
        tenantName: t.name,
        tenantPhone: t.phone,
        baseRent: rm.rate,
        elecStart: rm.lastElecMeter,
        elecEnd: rm.lastElecMeter,
        elecRate: state.settings.electricRate,
        elecCost: 0,
        waterStart: rm.lastWaterMeter,
        waterEnd: rm.lastWaterMeter,
        waterRate: state.settings.waterRate,
        waterCost: 0,
        extraFee: 25000,
        penaltyFee: 0,
        total: rm.rate + 25000,
        dueDate: dueStr,
        paidDate: '',
        payMethod: '',
        status: isLate ? 'OVERDUE' : 'UNPAID',
        notes: 'Generate otomatis periode ' + formatMonthLabel(curYm, lang)
      });
      created++;
    });
    saveState(state);
    renderAll();
    showToast(created > 0 ? ('Berhasil membuat ' + created + ' tagihan baru.') : 'Semua kamar aktif sudah memiliki tagihan bulan ini.');
  }

  function openPayModal(invId) {
    if (!requireAdmin()) return;
    var inv = state.invoices.find(function (i) { return i.id === invId; });
    if (!inv || inv.status === 'PAID') return;
    openModal(
      'Konfirmasi Pembayaran Lunas — ' + inv.id,
      '<div class="card" style="background:var(--surface-2);padding:12px;">' +
        '<div><strong>Kamar ' + esc(inv.roomNo) + '</strong> &bull; ' + esc(inv.tenantName) + '</div>' +
        '<div class="mono" style="font-size:20px;font-weight:800;color:var(--primary-text);margin-top:4px;">' + fmtMoney(inv.total) + '</div>' +
      '</div>' +
      '<form id="payForm" class="form-grid">' +
        '<div class="field"><label>Metode Pembayaran *</label><select class="select" id="payMethodSel"><option value="QRIS">QRIS Resmi</option><option value="Transfer Bank">Transfer Bank</option><option value="Tunai">Tunai / Cash</option></select></div>' +
        '<div class="field"><label>Tanggal Bayar *</label><input type="date" class="input" id="payDateInp" value="' + todayIso(0) + '" required /></div>' +
      '</form>',
      '<button type="button" class="btn" id="payCancelBtn">Batal</button>' +
      '<button type="submit" form="payForm" class="btn btn-primary">Konfirmasi Lunas &amp; Terbitkan Kwitansi</button>'
    );
    document.getElementById('payCancelBtn').onclick = closeModal;
    document.getElementById('payForm').onsubmit = function (e) {
      e.preventDefault();
      inv.status = 'PAID';
      inv.payMethod = document.getElementById('payMethodSel').value;
      inv.paidDate = document.getElementById('payDateInp').value || todayIso(0);
      saveState(state);
      closeModal();
      renderAll();
      openReceiptModal(inv.id);
      showToast('Invoice ' + inv.id + ' ditandai LUNAS.');
    };
  }

  function openReceiptModal(invId) {
    var inv = state.invoices.find(function (i) { return i.id === invId; });
    if (!inv) return;
    var s = state.settings;
    var elecUse = Math.max(0, (Number(inv.elecEnd) || 0) - (Number(inv.elecStart) || 0));
    var waterUse = Math.max(0, (Number(inv.waterEnd) || 0) - (Number(inv.waterStart) || 0));
    var vrf = computeVerifyCode(inv);

    var html =
      '<div class="receipt-paper">' +
        '<div class="receipt-head">' +
          '<div>' +
            '<div style="font-size:18px;font-weight:800;">' + esc(s.propName) + '</div>' +
            '<div style="font-size:11.5px;color:#475569;">' + esc(s.address) + '</div>' +
            '<div style="font-size:11.5px;color:#475569;">Pembayaran: ' + esc(s.bankInfo) + '</div>' +
          '</div>' +
          '<div style="text-align:right;">' +
            '<div style="font-size:14px;font-weight:800;">KWITANSI SEWA</div>' +
            '<div class="mono" style="font-size:12px;">' + esc(inv.id) + '</div>' +
            '<div style="margin-top:4px;font-size:12px;font-weight:800;color:' + (inv.status === 'PAID' ? '#059669' : '#dc2626') + ';">' + (inv.status === 'PAID' ? 'STATUS: LUNAS (' + esc(inv.paidDate) + ')' : 'STATUS: BELUM LUNAS') + '</div>' +
          '</div>' +
        '</div>' +
        '<div style="display:flex;justify-content:space-between;gap:12px;margin-bottom:10px;font-size:12.5px;">' +
          '<div><strong>Penghuni:</strong> ' + esc(inv.tenantName) + '<br><strong>Unit Kamar:</strong> ' + esc(inv.roomNo) + '</div>' +
          '<div style="text-align:right;"><strong>Periode:</strong> ' + esc(formatMonthLabel(inv.period, lang)) + '<br><strong>Jatuh Tempo:</strong> ' + esc(inv.dueDate) + '</div>' +
        '</div>' +
        '<table class="receipt-rows">' +
          '<thead><tr><th>Komponen Tagihan</th><th style="text-align:right;">Nominal</th></tr></thead>' +
          '<tbody>' +
            '<tr><td>Sewa Pokok Kamar ' + esc(inv.roomNo) + '</td><td class="mono" style="text-align:right;">' + fmtMoney(inv.baseRent) + '</td></tr>' +
            '<tr><td>Listrik (' + esc(inv.elecStart) + ' -> ' + esc(inv.elecEnd) + ' = ' + elecUse + ' kWh x ' + fmtMoney(inv.elecRate) + ')</td><td class="mono" style="text-align:right;">' + fmtMoney(inv.elecCost) + '</td></tr>' +
            '<tr><td>Air PDAM/Sumur (' + esc(inv.waterStart) + ' -> ' + esc(inv.waterEnd) + ' = ' + waterUse + ' m3 x ' + fmtMoney(inv.waterRate) + ')</td><td class="mono" style="text-align:right;">' + fmtMoney(inv.waterCost) + '</td></tr>' +
            (inv.extraFee > 0 ? '<tr><td>Biaya Kebersihan / WiFi / Tambahan</td><td class="mono" style="text-align:right;">' + fmtMoney(inv.extraFee) + '</td></tr>' : '') +
            (inv.penaltyFee > 0 ? '<tr><td>Denda Keterlambatan</td><td class="mono" style="text-align:right;">' + fmtMoney(inv.penaltyFee) + '</td></tr>' : '') +
          '</tbody>' +
        '</table>' +
        '<div class="receipt-total"><span>TOTAL TAGIHAN</span><span class="mono">' + fmtMoney(inv.total) + '</span></div>' +
        '<div class="receipt-verify">' +
          '<strong>Kode Verifikasi Keaslian:</strong> <span class="mono">' + esc(vrf) + '</span>' +
          (inv.payMethod ? ' &bull; Metode: ' + esc(inv.payMethod) : '') +
          '<br>Catatan Resmi: Kwitansi ini sah apabila nominal dan kode verifikasi cocok dengan catatan pembukuan serta mutasi rekening pengelola (' + esc(s.ownerName || s.propName) + ').' +
        '</div>' +
      '</div>';

    openModal(
      'Pratinjau Kwitansi ' + inv.id,
      html,
      '<button type="button" class="btn" id="recCloseBtn">Tutup</button>' +
      '<button type="button" class="btn btn-primary" id="recPrintBtn">Cetak / Simpan PDF</button>',
      true
    );
    document.getElementById('recCloseBtn').onclick = closeModal;
    document.getElementById('recPrintBtn').onclick = function () { window.print(); };
  }

  function copyReminder(invId) {
    var inv = state.invoices.find(function (i) { return i.id === invId; });
    if (!inv) return;
    var elecUse = Math.max(0, (Number(inv.elecEnd) || 0) - (Number(inv.elecStart) || 0));
    var waterUse = Math.max(0, (Number(inv.waterEnd) || 0) - (Number(inv.waterStart) || 0));
    var txt =
      'Halo Kak ' + inv.tenantName + ',\n' +
      'Berikut rincian tagihan ' + state.settings.propName + ' (Kamar ' + inv.roomNo + ') periode ' + formatMonthLabel(inv.period, lang) + ':\n' +
      '- No. Invoice: ' + inv.id + '\n' +
      '- Sewa Kamar: ' + fmtMoney(inv.baseRent) + '\n' +
      '- Listrik (' + elecUse + ' kWh): ' + fmtMoney(inv.elecCost) + '\n' +
      '- Air (' + waterUse + ' m3): ' + fmtMoney(inv.waterCost) + '\n' +
      (inv.extraFee > 0 ? '- Kebersihan/WiFi: ' + fmtMoney(inv.extraFee) + '\n' : '') +
      (inv.penaltyFee > 0 ? '- Denda Keterlambatan: ' + fmtMoney(inv.penaltyFee) + '\n' : '') +
      'Total Tagihan: ' + fmtMoney(inv.total) + ' (Jatuh tempo: ' + inv.dueDate + ')\n' +
      'Pembayaran: ' + state.settings.bankInfo + '\nTerima kasih.';

    function fallbackCopy(str) {
      try {
        var ta = document.createElement('textarea');
        ta.value = str;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.focus();
        ta.select();
        var ok = document.execCommand('copy');
        document.body.removeChild(ta);
        return ok;
      } catch (e) {
        return false;
      }
    }

    function showManualCopyModal() {
      openModal(
        lang === 'en' ? 'Copy Invoice Reminder' : 'Salin Pengingat Tagihan',
        '<textarea id="manualCopyArea" class="textarea" rows="8" readonly style="width:100%;resize:vertical;">' + esc(txt) + '</textarea>',
        '<button type="button" class="btn btn-primary" id="manualCopyCloseBtn">' + (lang === 'en' ? 'Done' : 'Tutup') + '</button>'
      );
      setTimeout(function () {
        var ta = document.getElementById('manualCopyArea');
        if (ta) { ta.focus(); ta.select(); }
      }, 30);
      document.getElementById('manualCopyCloseBtn').onclick = closeModal;
    }

    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(txt).then(function () {
        showToast(lang === 'en' ? 'Invoice reminder copied to clipboard.' : 'Teks pengingat tagihan disalin ke clipboard.');
      }).catch(function () {
        if (fallbackCopy(txt)) showToast(lang === 'en' ? 'Invoice reminder copied to clipboard.' : 'Teks pengingat tagihan disalin ke clipboard.');
        else showManualCopyModal();
      });
    } else if (fallbackCopy(txt)) {
      showToast(lang === 'en' ? 'Invoice reminder copied to clipboard.' : 'Teks pengingat tagihan disalin ke clipboard.');
    } else {
      showManualCopyModal();
    }
  }

  // ===== EXPENSES =====
  function openExpenseModal() {
    if (!requireAdmin()) return;
    openModal(
      'Catat Pengeluaran Operasional Properti',
      '<form id="expForm" class="form-grid">' +
        '<div class="field"><label>Tanggal *</label><input type="date" class="input" id="expDate" value="' + todayIso(0) + '" required /></div>' +
        '<div class="field"><label>Kategori *</label><select class="select" id="expCat"><option>Listrik & Air</option><option>Perawatan & Servis</option><option>Internet & Kebersihan</option><option>Operasional Lain</option></select></div>' +
        '<div class="field field-full"><label>Keterangan Pengeluaran *</label><input class="input" id="expDesc" placeholder="Misal: Beli token listrik koridor" required /></div>' +
        '<div class="field field-full"><label>Nominal (Rp) *</label><input type="number" min="0" step="1000" class="input" id="expAmount" required /></div>' +
      '</form>',
      '<button type="button" class="btn" id="expCancelBtn">Batal</button>' +
      '<button type="submit" form="expForm" class="btn btn-primary">Simpan Pengeluaran</button>'
    );
    document.getElementById('expCancelBtn').onclick = closeModal;
    document.getElementById('expForm').onsubmit = function (e) {
      e.preventDefault();
      state.expenses.unshift({
        id: uid('EXP'),
        date: document.getElementById('expDate').value || todayIso(0),
        category: document.getElementById('expCat').value,
        desc: document.getElementById('expDesc').value.trim(),
        amount: clampNum(document.getElementById('expAmount').value, 0)
      });
      saveState(state);
      closeModal();
      renderAll();
      showToast('Pengeluaran operasional berhasil dicatat.');
    };
  }

  // ===== PORTAL SELF-CHECK =====
  function handlePortalLookup(e) {
    e.preventDefault();
    var rInput = document.getElementById('portalRoomInput').value.trim().toLowerCase();
    var pLast4 = document.getElementById('portalPhoneLast4').value.replace(/\D/g, '');
    var wrap = document.getElementById('portalResultWrap');
    if (pLast4.length !== 4) {
      wrap.innerHTML = '<div class="pill pill-danger">Masukkan tepat 4 digit terakhir nomor HP Anda.</div>';
      return;
    }

    var rm = state.rooms.find(function (r) { return r.roomNo.toLowerCase() === rInput; });
    var t = rm ? activeTenantForRoom(rm.id) : null;
    var tenantLast4 = t ? String(t.phone || '').replace(/\D/g, '').slice(-4) : '';
    if (!rm || !t || tenantLast4 !== pLast4) {
      wrap.innerHTML = '<div class="notice-bar" style="margin-bottom:0;">Data kamar atau 4 digit terakhir nomor HP tidak cocok. Hubungi pengelola untuk bantuan.</div>';
      return;
    }

    var myInvs = state.invoices.filter(function (i) { return i.tenantId === t.id || i.roomId === rm.id; }).slice(0, 5);
    wrap.innerHTML =
      '<div class="card" style="background:var(--surface-2);">' +
        '<div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:10px;">' +
          '<div><strong>' + esc(t.name) + '</strong> &bull; Kamar <strong>' + esc(rm.roomNo) + '</strong></div>' +
          '<span class="pill pill-primary">Deposit: ' + fmtMoney(t.depositHeld) + '</span>' +
        '</div>' +
        '<div style="font-size:12px;color:var(--text-subtle);margin-bottom:10px;">Rekening Pembayaran Resmi: <strong>' + esc(state.settings.bankInfo) + '</strong></div>' +
        '<div class="table-wrap"><table><thead><tr><th>Invoice</th><th>Periode</th><th>Total</th><th>Status</th><th>Kwitansi</th></tr></thead><tbody>' +
        myInvs.map(function (inv) {
          var stP = inv.status === 'PAID' ? '<span class="pill pill-success">Lunas</span>' : (inv.status === 'OVERDUE' ? '<span class="pill pill-danger">Terlambat</span>' : '<span class="pill pill-warning">Belum Bayar</span>');
          return '<tr><td class="mono">' + esc(inv.id) + '</td><td class="mono">' + esc(inv.period) + '</td><td class="mono"><strong>' + fmtMoney(inv.total) + '</strong></td><td>' + stP + '</td><td><button type="button" class="btn btn-xs" data-act="receipt" data-id="' + esc(inv.id) + '">Cetak</button></td></tr>';
        }).join('') +
        '</tbody></table></div>' +
      '</div>';
  }

  // ===== EXPORTS: CSV UTF-8 BOM + MULTI-SHEET EXCEL WORKBOOK (.XLS) =====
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
    var header = ['Invoice ID', 'Periode', 'Kamar', 'Penghuni', 'Sewa Pokok', 'Listrik (kWh)', 'Biaya Listrik', 'Air (m3)', 'Biaya Air', 'Tambahan', 'Denda', 'Total', 'Jatuh Tempo', 'Status', 'Metode', 'Tgl Lunas'];
    var lines = [header.join(',')];
    state.invoices.forEach(function (i) {
      var eu = Math.max(0, (Number(i.elecEnd) || 0) - (Number(i.elecStart) || 0));
      var wu = Math.max(0, (Number(i.waterEnd) || 0) - (Number(i.waterStart) || 0));
      var row = [i.id, i.period, i.roomNo, i.tenantName, i.baseRent, eu, i.elecCost, wu, i.waterCost, i.extraFee, i.penaltyFee, i.total, i.dueDate, i.status, i.payMethod || '-', i.paidDate || '-'];
      lines.push(row.map(function (v) { return '"' + String(v).replace(/"/g, '""') + '"'; }).join(','));
    });
    downloadBlob('\ufeff' + lines.join('\r\n'), 'Laporan-Tagihan-' + todayIso(0) + '.csv', 'text/csv;charset=utf-8;');
    showToast('File CSV (UTF-8 BOM) berhasil diunduh.');
  }

  function xmlCell(val, type) {
    var t = type || 'String';
    return '<Cell><Data ss:Type="' + t + '">' + esc(val) + '</Data></Cell>';
  }

  function buildXmlSheet(name, rows) {
    return '<Worksheet ss:Name="' + esc(name) + '"><Table>' +
      rows.map(function (r) {
        return '<Row>' + r.map(function (c) {
          return (typeof c === 'number' && Number.isFinite(c)) ? xmlCell(c, 'Number') : xmlCell(c, 'String');
        }).join('') + '</Row>';
      }).join('') +
      '</Table></Worksheet>';
  }

  function exportMultiSheetExcel() {
    var paidSum = state.invoices.filter(function (i) { return i.status === 'PAID'; }).reduce(function (s, i) { return s + (Number(i.total) || 0); }, 0);
    var expSum = state.expenses.reduce(function (s, e) { return s + (Number(e.amount) || 0); }, 0);

    var s1 = [
      ['Properti', state.settings.propName],
      ['Tanggal Export', todayIso(0)],
      ['Total Unit Kamar', state.rooms.length],
      ['Penghuni Aktif', state.tenants.filter(function (t) { return t.status === 'ACTIVE'; }).length],
      ['Total Pemasukan Sewa Lunas (Rp)', paidSum],
      ['Total Pengeluaran Operasional (Rp)', expSum],
      ['Laba Bersih Kas (Rp)', paidSum - expSum]
    ];

    var s2 = [['Invoice ID', 'Periode', 'Kamar', 'Penghuni', 'Sewa Pokok', 'Listrik', 'Air', 'Tambahan', 'Denda', 'Total', 'Jatuh Tempo', 'Status', 'Tgl Lunas']].concat(
      state.invoices.map(function (i) {
        return [i.id, i.period, i.roomNo, i.tenantName, Number(i.baseRent), Number(i.elecCost), Number(i.waterCost), Number(i.extraFee), Number(i.penaltyFee), Number(i.total), i.dueDate, i.status, i.paidDate || '-'];
      })
    );

    var s3 = [['Kamar', 'Lantai', 'Tipe', 'Tarif Bulanan', 'Status', 'Penghuni Aktif', 'HP', 'Meter Listrik', 'Meter Air']].concat(
      state.rooms.map(function (r) {
        var t = activeTenantForRoom(r.id);
        return [r.roomNo, r.floor, r.type, Number(r.rate), effectiveRoomStatus(r), t ? t.name : '-', t ? t.phone : '-', Number(r.lastElecMeter), Number(r.lastWaterMeter)];
      })
    );

    var s4 = [['ID', 'Tanggal', 'Kategori', 'Keterangan', 'Nominal']].concat(
      state.expenses.map(function (e) { return [e.id, e.date, e.category, e.desc, Number(e.amount)]; })
    );

    var xml = '<?xml version="1.0" encoding="UTF-8"?><?mso-application progid="Excel.Sheet"?>' +
      '<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">' +
      buildXmlSheet('Ringkasan', s1) +
      buildXmlSheet('Tagihan', s2) +
      buildXmlSheet('Kamar_Penghuni', s3) +
      buildXmlSheet('Pengeluaran', s4) +
      '</Workbook>';

    downloadBlob(xml, 'Laporan-KostPro-' + todayIso(0) + '.xls', 'application/vnd.ms-excel;charset=utf-8;');
    showToast('Workbook Excel multi-sheet berhasil diunduh.');
  }

  function applyTheme(t) {
    document.documentElement.setAttribute('data-theme', t);
    try { localStorage.setItem(THEME_KEY, t); } catch (e) {}
    var btn = document.getElementById('themeToggleBtn');
    if (btn) btn.textContent = t === 'dark' ? I18N[lang].theme_light : I18N[lang].theme_dark;
  }

  function applyLang(l) {
    lang = l === 'en' ? 'en' : 'id';
    try { localStorage.setItem(LANG_KEY, lang); } catch (e) {}
    var dict = I18N[lang] || I18N.id;
    document.querySelectorAll('[data-i18n]').forEach(function (el) {
      var k = el.getAttribute('data-i18n');
      if (dict[k]) el.textContent = dict[k];
    });
    var t = document.documentElement.getAttribute('data-theme') || 'light';
    applyTheme(t);
    renderAll();
    switchTab(activeTab);
  }

  // ===== EVENT WIRING =====
  function bindEvents() {
    document.querySelectorAll('.nav-btn[data-tab]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        switchTab(btn.getAttribute('data-tab'));
      });
    });

    document.addEventListener('click', function (e) {
      var jump = e.target.closest('[data-jump-tab]');
      if (jump) {
        switchTab(jump.getAttribute('data-jump-tab'));
        return;
      }
      var actEl = e.target.closest('[data-act]');
      if (!actEl) return;
      var act = actEl.getAttribute('data-act');
      var id = actEl.getAttribute('data-id');
      if (act === 'edit-room') openRoomModal(id);
      else if (act === 'checkin-room') openCheckInModal(id);
      else if (act === 'bill-room') openCreateInvoiceModal(id);
      else if (act === 'checkout-tenant') openCheckOutModal(id);
      else if (act === 'pay-inv') openPayModal(id);
      else if (act === 'receipt') openReceiptModal(id);
      else if (act === 'copy-reminder') copyReminder(id);
      else if (act === 'toggle-nik') {
        if (!requireAdmin()) return;
        revealedNikIds[id] = !revealedNikIds[id];
        renderTenants();
      } else if (act === 'del-inv') {
        if (!requireAdmin()) return;
        state.invoices = state.invoices.filter(function (i) { return i.id !== id; });
        saveState(state);
        renderAll();
        showToast('Tagihan dihapus.');
      } else if (act === 'del-exp') {
        if (!requireAdmin()) return;
        state.expenses = state.expenses.filter(function (x) { return x.id !== id; });
        saveState(state);
        renderAll();
        showToast('Catatan pengeluaran dihapus.');
      }
    });

    document.getElementById('menuToggleBtn').onclick = function () {
      document.getElementById('sidebar').classList.add('open');
      document.getElementById('sidebarOverlay').classList.add('open');
    };
    document.getElementById('sidebarOverlay').onclick = function () {
      document.getElementById('sidebar').classList.remove('open');
      document.getElementById('sidebarOverlay').classList.remove('open');
    };

    document.getElementById('modalCloseBtn').onclick = closeModal;
    document.getElementById('modalBackdrop').onclick = function (e) {
      if (e.target === this) closeModal();
    };
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && !document.getElementById('modalBackdrop').classList.contains('hidden')) {
        closeModal();
      }
    });

    document.getElementById('toggleAdminLockBtn').onclick = function () {
      if (isAdminUnlocked()) {
        setAdminUnlocked(false);
        showToast('Mode Admin dikunci.');
      } else {
        openPinModal();
      }
    };
    document.getElementById('bannerUnlockBtn').onclick = function () { openPinModal(); };

    document.getElementById('themeToggleBtn').onclick = function () {
      var cur = document.documentElement.getAttribute('data-theme') || 'light';
      applyTheme(cur === 'dark' ? 'light' : 'dark');
    };
    document.getElementById('langToggleBtn').onclick = function () {
      applyLang(lang === 'id' ? 'en' : 'id');
    };

    ['roomSearchInput', 'roomFloorFilter', 'roomStatusFilter'].forEach(function (id) {
      document.getElementById(id).addEventListener('input', renderRooms);
      document.getElementById(id).addEventListener('change', renderRooms);
    });
    ['tenantSearchInput', 'tenantStatusFilter'].forEach(function (id) {
      document.getElementById(id).addEventListener('input', renderTenants);
      document.getElementById(id).addEventListener('change', renderTenants);
    });
    ['billSearchInput', 'billPeriodFilter', 'billStatusFilter'].forEach(function (id) {
      document.getElementById(id).addEventListener('input', renderBilling);
      document.getElementById(id).addEventListener('change', renderBilling);
    });
    ['expSearchInput', 'expCatFilter'].forEach(function (id) {
      document.getElementById(id).addEventListener('input', renderFinance);
      document.getElementById(id).addEventListener('change', renderFinance);
    });

    document.getElementById('addRoomBtn').onclick = function () { openRoomModal(null); };
    document.getElementById('addTenantBtn').onclick = function () { openCheckInModal(null); };
    document.getElementById('quickCheckinBtn').onclick = function () { openCheckInModal(null); };
    document.getElementById('newInvoiceBtn').onclick = function () { openCreateInvoiceModal(null); };
    document.getElementById('generatePeriodBtn').onclick = generateMonthlyBills;
    document.getElementById('quickGenerateBillBtn').onclick = generateMonthlyBills;
    document.getElementById('addExpenseBtn').onclick = openExpenseModal;
    document.getElementById('exportCsvBtn').onclick = exportCsv;
    document.getElementById('exportExcelMultiBtn').onclick = exportMultiSheetExcel;
    document.getElementById('portalLookupForm').onsubmit = handlePortalLookup;

    document.getElementById('settingsForm').onsubmit = function (e) {
      e.preventDefault();
      if (!requireAdmin()) return;
      state.settings.propName = document.getElementById('setPropName').value.trim() || 'KostPro';
      state.settings.address = document.getElementById('setPropAddress').value.trim();
      state.settings.ownerName = document.getElementById('setOwnerName').value.trim();
      state.settings.bankInfo = document.getElementById('setBankInfo').value.trim();
      state.settings.electricRate = clampNum(document.getElementById('setElectricRate').value, 0);
      state.settings.waterRate = clampNum(document.getElementById('setWaterRate').value, 0);
      state.settings.dailyPenalty = clampNum(document.getElementById('setDailyPenalty').value, 0);
      state.settings.dueDay = clampNum(document.getElementById('setDueDay').value, 1, 28);
      saveState(state);
      renderAll();
      showToast('Pengaturan properti berhasil disimpan.');
    };

    document.getElementById('changePinForm').onsubmit = function (e) {
      e.preventDefault();
      if (!requireAdmin()) return;
      var oldP = document.getElementById('oldPinInput').value;
      var newP = document.getElementById('newPinInput').value;
      if (hashPin(oldP) !== state.settings.pinHash) {
        showToast('PIN saat ini tidak cocok.', true);
        return;
      }
      if (newP.length < 4) {
        showToast('PIN baru minimal 4 karakter.', true);
        return;
      }
      state.settings.pinHash = hashPin(newP);
      saveState(state);
      document.getElementById('oldPinInput').value = '';
      document.getElementById('newPinInput').value = '';
      showToast('PIN Admin berhasil diperbarui.');
    };

    document.getElementById('backupJsonBtn').onclick = function () {
      downloadBlob(JSON.stringify(state, null, 2), 'Backup-KostPro-' + todayIso(0) + '.json', 'application/json');
      showToast('Backup JSON berhasil diunduh.');
    };

    document.getElementById('restoreJsonInput').onchange = function (e) {
      if (!requireAdmin()) { e.target.value = ''; return; }
      var file = e.target.files && e.target.files[0];
      if (!file) return;
      var reader = new FileReader();
      reader.onload = function () {
        try {
          var parsed = JSON.parse(String(reader.result || '{}'));
          if (!parsed.settings || !Array.isArray(parsed.rooms) || !Array.isArray(parsed.invoices)) {
            throw new Error('Struktur JSON tidak valid.');
          }
          if (!parsed.settings.pinHash) parsed.settings.pinHash = hashPin('2026');
          state = parsed;
          saveState(state);
          renderAll();
          showToast('Restore backup berhasil.');
        } catch (err) {
          showToast('Gagal restore: file JSON tidak valid.', true);
        }
      };
      reader.readAsText(file);
      e.target.value = '';
    };

    document.getElementById('resetDemoBtn').onclick = function () {
      if (!requireAdmin()) return;
      state = buildSeedData();
      saveState(state);
      renderAll();
      showToast('Data dikembalikan ke contoh awal.');
    };
  }

  function init() {
    var savedTheme = 'light';
    try { savedTheme = localStorage.getItem(THEME_KEY) || 'light'; } catch (e) {}
    applyTheme(savedTheme);
    bindEvents();
    applyLang(lang);
    try {
      var qp = new URLSearchParams(window.location.search || '');
      if (qp.get('portal') === '1') switchTab('portal');
    } catch (e) {}
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
