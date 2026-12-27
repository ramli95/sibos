/**
 * SIBOS Penghubung — Google Apps Script
 * Dipasang di akun Bendahara (pemilik folder Drive SIBOS).
 * Tugas: unggah berkas ke Drive, cadangan otomatis harian/mingguan ke Google Sheets & JSON,
 * penghapusan log aktivitas lebih dari 6 bulan, dan pengingat KGB H-30 setiap pagi (lonceng SIBOS).
 * v10 (Des 2026): database pindah dari Firebase ke Supabase. Reset password kini di SIBOS (fungsi database),
 *   notifikasi push dihapus. Kunci rahasia Supabase disimpan di Script Properties: SUPABASE_KUNCI_RAHASIA.
 *   Cadangan harian juga menjaga proyek Supabase gratis tetap aktif (tidak "tertidur").
 * v11 (Gelombang 2): Bendahara Pembantu & Bendahara Kas boleh mengunggah berkas; pengingat KGB melewati pegawai
 *   nonaktif, guru bantu instansi lain, dan yang sudah mencapai MKG maksimal (32 tahun).
 * v12 (Gelombang 4): aksi 'ambil' — SIBOS mengambil isi berkas Drive (PDF/JPG di folder SIBOS) agar bisa
 *   langsung dicetak dari jendela Preview tanpa membuka Google Drive.
 * v13: peran Tata Usaha boleh mengunggah berkas (surat masuk & surat bertanda tangan Paket Kegiatan).
 * v14: unggah tanpa dokumen ganda — berkas lama yang digantikan (m.ganti) dan berkas bernama sama di folder
 *   tujuan (m.timpa) dipindah ke Sampah Drive (masih bisa dipulihkan 30 hari). Aksi 'folder': tautan folder
 *   Drive satu transaksi.
 * v15: aksi 'jurnal' — Jurnal Dana BOS di Google Sheets (satu spreadsheet per tahun anggaran, lembar "🏆 SIMAKDA" dan
 *   "📈 TAX") diperbarui otomatis dari SIBOS. Kolom di kanan "ID SIBOS" milik Bendahara dan tidak ditimpa.
 * v17: jurnal menerima daftar 'lembar' (urut) → lembar "🏪 Rekanan", "📦 Transaksi Rekanan", "🛒 SIPLah"; kolom panjang dibungkus.
 * v16: jurnal + lembar "📈 Ototax" (rekap pajak otomatis berupa rumus atas lembar TAX: per Dibayar Oleh, per bulan,
 *   ketentuan, perlu dilengkapi) dan "📖 Ketentuan" (Aturan Tarif SIBOS).
 * v18 (28 Des 2026): cadangan tidak lagi gagal "statement timeout". Dulu isi gambar semua foto ikut diambil (±59 dari 64 MB)
 *   lalu dibuang; kini hanya keterangan & tautannya (gambar ikut hanya bila belum ada di Drive), diambil sedikit demi sedikit dan dicoba ulang bila server lambat.
 *   Cadangan JSON mingguan yang terlewat dibuat pada malam berikutnya. Notifikasi gagal cukup satu dan padam sendiri setelah berhasil.
 */
const KONFIG = {
  SUPABASE_URL: 'https://lunnjocblmrebhitakps.supabase.co',
  SUPABASE_KUNCI_PUBLIK: 'sb_publishable_fcAMovhqPw69EFi17ByAeQ_xelv-iLH',
  FOLDER_INDUK: '12G033COl3Cny9yenJOvxgQ16ilwaeM7p',
  ZONA: 'Asia/Makassar',
  SIMPAN_JSON: 12,
  SIMPAN_LOG_BULAN: 6,
};
const VERSI = 18;
const MKG_MAKS = 32;
// Koleksi yang tidak ikut cadangan: catatan pribadi milik masing-masing bendahara
const KECUALI_CADANGAN = ['catatan_pribadi'];
const POLA_WAKTU = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,6})?Z$/;

/* ======================= PINTU MASUK ======================= */

function doGet() {
  return balas({ ok: true, layanan: 'SIBOS Penghubung', versi: VERSI, database: 'Supabase' });
}

function doPost(e) {
  try {
    const m = JSON.parse(e.postData.contents);
    const p = periksaToken(m.idToken);
    switch (m.aksi) {
      case 'ping':
        return balas({
          ok: true,
          folder: DriveApp.getFolderById(KONFIG.FOLDER_INDUK).getName(),
          pemilik: Session.getEffectiveUser().getEmail(),
          pengguna: p.nama,
          versi: VERSI,
        });
      case 'unggah':
        return balas(unggah(m, p));
      case 'ambil':
        return balas(ambil(m, p));
      case 'folder':
        return balas(tautanFolder(m, p));
      case 'cadangkan':
        wajibAdmin(p);
        return balas(cadangkan('manual', p.email));
      case 'jurnal':
        wajibAdmin(p);
        return balas(tulisJurnal(m));
      case 'cek_kgb':
        wajibAdmin(p);
        return balas({ ok: true, hasil: pengingatKgb(true) });
      case 'reset_password':
        throw new Error('Reset password kini langsung dari SIBOS. Muat ulang halaman SIBOS lalu ulangi.');
      default:
        throw new Error('Aksi tidak dikenal: ' + m.aksi);
    }
  } catch (err) {
    return balas({ ok: false, pesan: String((err && err.message) || err) });
  }
}

function balas(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}

/* ======================= KEAMANAN ======================= */

// Memastikan permintaan berasal dari pengguna SIBOS yang sedang login (token Supabase) dan aktif
function periksaToken(idToken) {
  if (!idToken) throw new Error('Belum login.');
  const r = UrlFetchApp.fetch(KONFIG.SUPABASE_URL + '/auth/v1/user', {
    method: 'get', muteHttpExceptions: true,
    headers: { apikey: KONFIG.SUPABASE_KUNCI_PUBLIK, Authorization: 'Bearer ' + idToken },
  });
  if (r.getResponseCode() !== 200) throw new Error('Sesi login tidak sah atau kedaluwarsa. Silakan masuk ulang.');
  const u = JSON.parse(r.getContentText());
  const uid = (u.app_metadata && u.app_metadata.uid_sibos) || u.id;
  const prof = bacaDok('pengguna/' + uid);
  if (!prof || prof.aktif !== true) throw new Error('Akun tidak aktif.');
  return { uid: uid, email: u.email, nama: prof.nama, peran: prof.peran || [] };
}

function wajibAdmin(p) {
  if (p.peran.indexOf('bendahara') < 0) throw new Error('Hanya Bendahara (Admin) yang dapat melakukan ini.');
}

/* ======================= UNGGAH BERKAS ======================= */

function unggah(m, p) {
  const boleh = ['bendahara', 'bendahara_pembantu', 'bendahara_kas', 'tim_bos', 'pengurus_barang', 'tata_usaha'];
  if (!p.peran.some(function (x) { return boleh.indexOf(x) >= 0; })) throw new Error('Peran Anda tidak diizinkan mengunggah berkas.');
  if (!m.base64 || !m.nama) throw new Error('Berkas kosong.');
  const jalur = (m.jalur || []).map(function (s) { return String(s).replace(/[\\/]/g, '-').trim(); }).filter(String);

  const kunci = LockService.getScriptLock();
  kunci.waitLock(20000);
  let folder;
  try {
    folder = DriveApp.getFolderById(KONFIG.FOLDER_INDUK);
    jalur.forEach(function (n) { folder = ambilFolder(folder, n); });
  } finally {
    kunci.releaseLock();
  }
  const blob = Utilities.newBlob(Utilities.base64Decode(m.base64), m.mime || 'application/octet-stream', m.nama);
  const f = folder.createFile(blob);
  f.setDescription('Diunggah lewat SIBOS oleh ' + p.nama + ' (' + p.email + ')');
  let dibuang = 0;
  // Berkas lama yang digantikan (jenis dokumen sama) → Sampah
  (m.ganti || []).forEach(function (id) {
    try {
      if (!id || id === f.getId()) return;
      const lama = DriveApp.getFileById(String(id));
      if (diDalamSibos(lama) && !lama.isTrashed()) { lama.setTrashed(true); dibuang++; }
    } catch (e) { /* berkas sudah tidak ada */ }
  });
  // Berkas bernama sama di folder yang sama → Sampah (unggah ulang dokumen yang sama)
  if (m.timpa) {
    const it = folder.getFilesByName(m.nama);
    while (it.hasNext()) {
      const x = it.next();
      if (x.getId() !== f.getId() && !x.isTrashed()) { x.setTrashed(true); dibuang++; }
    }
  }
  return { ok: true, id_berkas_drive: f.getId(), tautan: f.getUrl(), nama: f.getName(), folder: jalur.join('/'), tautan_folder: folder.getUrl(), dibuang: dibuang };
}

/* ======================= TAUTAN FOLDER TRANSAKSI ======================= */

// Tautan folder Drive satu transaksi (dibuat bila belum ada), untuk tombol "Folder Drive" di rincian belanja.
function tautanFolder(m, p) {
  const jalur = (m.jalur || []).map(function (s) { return String(s).replace(/[\\/]/g, '-').trim(); }).filter(String);
  if (!jalur.length) throw new Error('Jalur folder kosong.');
  const kunci = LockService.getScriptLock();
  kunci.waitLock(20000);
  let folder;
  try {
    folder = DriveApp.getFolderById(KONFIG.FOLDER_INDUK);
    jalur.forEach(function (n) { folder = ambilFolder(folder, n); });
  } finally {
    kunci.releaseLock();
  }
  return { ok: true, id_folder: folder.getId(), tautan: folder.getUrl(), folder: jalur.join('/') };
}

/* ======================= AMBIL BERKAS (untuk cetak) ======================= */

// Hanya berkas yang berada di dalam folder SIBOS (FOLDER_INDUK beserta subfoldernya), maksimal 20 MB.
function ambil(m, p) {
  if (!m.id) throw new Error('Id berkas kosong.');
  const f = DriveApp.getFileById(String(m.id));
  if (!diDalamSibos(f)) throw new Error('Berkas ini tidak berada di folder Drive SIBOS.');
  if (f.getSize() > 20 * 1024 * 1024) throw new Error('Berkas lebih dari 20 MB, buka langsung di Drive untuk mencetak.');
  const blob = f.getBlob();
  return { ok: true, nama: f.getName(), mime: blob.getContentType(), base64: Utilities.base64Encode(blob.getBytes()) };
}

function diDalamSibos(f) {
  const antre = [];
  const it = f.getParents();
  while (it.hasNext()) antre.push(it.next());
  let langkah = 0;
  while (antre.length && langkah < 60) {
    const d = antre.shift();
    langkah++;
    if (d.getId() === KONFIG.FOLDER_INDUK) return true;
    const it2 = d.getParents();
    while (it2.hasNext()) antre.push(it2.next());
  }
  return false;
}

function ambilFolder(induk, nama) {
  const it = induk.getFoldersByName(nama);
  return it.hasNext() ? it.next() : induk.createFolder(nama);
}

/* ======================= CADANGAN ======================= */

function cadanganHarian() {
  const minggu = Number(Utilities.formatDate(new Date(), KONFIG.ZONA, 'u')) === 7;
  cadangkan(minggu || jsonTerlewat() ? 'mingguan' : 'harian', 'otomatis');
  // Setelah data tercadang, log aktivitas yang lebih tua dari 6 bulan dihapus
  try { hapusLogLama(); } catch (e) { kabariAdmin('Pembersihan log gagal', String(e.message || e)); }
}

/* ======================= JURNAL DANA BOS (GOOGLE SHEETS) ======================= */

// m: { tahun, simakda: { judul, ringkas: [[...]], kolom: [{ judul, jenis, lebar }], baris: [[...]] }, tax: {...} }
function tulisJurnal(m) {
  const tahun = Number(m.tahun);
  if (!tahun || tahun < 2020 || tahun > 2100) throw new Error('Tahun jurnal tidak sah.');
  const kunci = LockService.getScriptLock();
  kunci.waitLock(30000);
  try {
    const prop = PropertiesService.getScriptProperties();
    const kunciProp = 'JURNAL_' + tahun;
    let ss = null;
    const idLama = prop.getProperty(kunciProp);
    if (idLama) { try { const f = DriveApp.getFileById(idLama); if (!f.isTrashed()) ss = SpreadsheetApp.openById(idLama); } catch (e) { ss = null; } }
    if (!ss) {
      const folder = ambilFolder(DriveApp.getFolderById(KONFIG.FOLDER_INDUK), 'Jurnal');
      ss = ambilSpreadsheet(folder, '📈 Jurnal SIBOS ' + tahun);
      try { ss.setSpreadsheetLocale('id_ID'); } catch (e) { try { ss.setSpreadsheetLocale('in_ID'); } catch (e2) { /* biarkan bawaan */ } }
      ss.setSpreadsheetTimeZone(KONFIG.ZONA);
      prop.setProperty(kunciProp, ss.getId());
    }
    const waktu = Utilities.formatDate(new Date(), KONFIG.ZONA, 'dd MMM yyyy HH:mm');
    const daftar = Array.isArray(m.lembar) && m.lembar.length ? m.lembar : [m.simakda, m.tax, m.ototax, m.ketentuan];
    daftar.forEach(function (L, i) {
      if (!L || !L.judul) return;
      if (L.jenis === 'rumus') tulisLembarRumus(ss, L, i, waktu);
      else tulisLembarJurnal(ss, L, i, waktu);
    });
    // Lembar bawaan yang kosong dibuang
    ss.getSheets().forEach(function (sh) {
      if (/^(Sheet|Lembar)\s?\d+$/.test(sh.getName()) && sh.getLastRow() === 0 && ss.getSheets().length > 1) ss.deleteSheet(sh);
    });
    return { ok: true, id: ss.getId(), url: ss.getUrl(), nama: ss.getName(), waktu: waktu, versi: VERSI };
  } finally {
    kunci.releaseLock();
  }
}

function nilaiJurnal(v, jenis) {
  if (jenis === 'tanggal') {
    const t = String(v || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
    return t ? new Date(Number(t[1]), Number(t[2]) - 1, Number(t[3])) : '';
  }
  if (jenis === 'centang') return v === true;
  if (jenis === 'uang' || jenis === 'angka' || jenis === 'persen') return v === '' || v == null ? '' : Number(v) || 0;
  return v == null ? '' : String(v);
}

function tulisLembarJurnal(ss, L, urutan, waktu) {
  let sh = ss.getSheetByName(L.judul);
  const baru = !sh;
  if (baru) sh = ss.insertSheet(L.judul, urutan);
  const nK = L.kolom.length;
  const nR = (L.ringkas || []).length;
  const kepala = nR + 1;
  const awal = nR + 2;
  const n = L.baris.length;

  // Kolom milik Bendahara (kanan "ID SIBOS") disimpan per ID agar ikut barisnya
  const lastRow = sh.getLastRow();
  const lastCol = sh.getLastColumn();
  const milik = {};
  if (!baru && lastCol > nK && lastRow >= awal) {
    const id = sh.getRange(awal, nK, lastRow - awal + 1, 1).getValues();
    const isi = sh.getRange(awal, nK + 1, lastRow - awal + 1, lastCol - nK).getValues();
    id.forEach(function (r, i) { if (r[0]) milik[String(r[0])] = isi[i]; });
    sh.getRange(awal, nK + 1, lastRow - awal + 1, lastCol - nK).clearContent();
  }
  // Bersihkan bagian yang dikelola SIBOS
  const maks = Math.max(sh.getMaxRows(), awal + n);
  if (sh.getMaxRows() < awal + n) sh.insertRowsAfter(sh.getMaxRows(), awal + n - sh.getMaxRows());
  if (sh.getMaxColumns() < nK) sh.insertColumnsAfter(sh.getMaxColumns(), nK - sh.getMaxColumns());
  const area = sh.getRange(1, 1, maks, nK);
  area.clearContent();
  area.clearDataValidations();

  // Ringkasan & kepala
  if (nR) {
    const ring = L.ringkas.map(function (r) { const x = r.slice(0, nK); while (x.length < nK) x.push(''); return x; });
    sh.getRange(1, 1, nR, nK).setValues(ring).setFontWeight('bold');
  }
  sh.getRange(kepala, 1, 1, nK).setValues([L.kolom.map(function (k) { return k.judul; })])
    .setFontWeight('bold').setBackground('#F6B26B').setHorizontalAlignment('center').setVerticalAlignment('middle').setWrap(true);
  sh.getRange(1, 1).setNote('Diperbarui otomatis dari SIBOS: ' + waktu + '. Kolom A–' + kolomHuruf(nK) + ' ditulis ulang setiap pembaruan; tambahkan kolom/rumus Anda sendiri di kanan kolom ID SIBOS.');

  // Isi
  if (n) {
    const data = L.baris.map(function (r) { return L.kolom.map(function (k, j) { return nilaiJurnal(r[j], k.jenis); }); });
    sh.getRange(awal, 1, n, nK).setValues(data);
    L.kolom.forEach(function (k, j) {
      const r = sh.getRange(awal, j + 1, n, 1);
      if (k.jenis === 'tanggal') r.setNumberFormat('dd mmmm yyyy');
      else if (k.jenis === 'uang') r.setNumberFormat('"Rp"#,##0;-"Rp"#,##0;"Rp"0');
      else if (k.jenis === 'persen') r.setNumberFormat('0%');
      else if (k.jenis === 'centang') r.setDataValidation(SpreadsheetApp.newDataValidation().requireCheckbox().build());
      else if (k.jenis === 'teks') r.setNumberFormat('@');
    });
    // Kolom milik Bendahara dikembalikan ke baris yang ID-nya sama
    if (lastCol > nK) {
      const lebar = lastCol - nK;
      const balik = L.baris.map(function (r) { const x = milik[String(r[nK - 1])]; return x || new Array(lebar).fill(''); });
      sh.getRange(awal, nK + 1, n, lebar).setValues(balik);
    }
  }
  // Kolom teks panjang (alamat, rincian) dibungkus; ditulis setiap pembaruan agar baris baru ikut
  L.kolom.forEach(function (k, j) { if (k.bungkus || (baru && /^Kegiatan/.test(k.judul))) sh.getRange(awal, j + 1, Math.max(n, 1), 1).setWrap(true).setVerticalAlignment('top'); });
  if (baru) {
    L.kolom.forEach(function (k, j) { sh.setColumnWidth(j + 1, Math.max(40, Math.round((k.lebar || 12) * 7.5))); });
    sh.setFrozenRows(kepala);
    sh.setRowHeight(kepala, 42);
    sh.hideColumns(nK);
  }
}

// Lembar rekap berupa rumus (📈 Ototax): ditulis ulang per blok. Rumus memakai sintaks bahasa Inggris & koma
// (setFormulas selalu begitu, apa pun lokal spreadsheet).
function tulisLembarRumus(ss, R, urutan, waktu) {
  let sh = ss.getSheetByName(R.judul);
  const baru = !sh;
  if (baru) sh = ss.insertSheet(R.judul, urutan);
  sh.clear();
  sh.clearConditionalFormatRules();
  (R.blok || []).forEach(function (b) {
    const nR = b.nilai.length;
    const nK = b.nilai.reduce(function (m, r) { return Math.max(m, r.length); }, 0);
    const grid = b.nilai.map(function (r) { const x = r.slice(); while (x.length < nK) x.push(''); return x; });
    const r = sh.getRange(b.a1).offset(0, 0, nR, nK);
    if (b.rumus) r.setFormulas(grid);
    else {
      if (b.teks || b.kepala) r.setNumberFormat('@');
      r.setValues(grid);
    }
    if (b.tebal) r.setFontWeight('bold');
    if (b.kepala) r.setFontWeight('bold').setBackground('#F6B26B').setHorizontalAlignment('center').setWrap(true);
    if (b.uang) sh.getRange(b.uang).setNumberFormat('"Rp"#,##0;-"Rp"#,##0;"-"');
    if (b.persen) sh.getRange(b.persen).setNumberFormat('0.0%');
    if (b.tanggal) sh.getRange(b.tanggal).setNumberFormat('dd mmmm yyyy');
  });
  sh.getRange(1, 1).setNote('Diperbarui dari SIBOS: ' + waktu + '. Lembar ini berupa rumus atas lembar 📈 TAX.');
  if (R.lebar) Object.keys(R.lebar).forEach(function (k) { sh.setColumnWidth(sh.getRange(k + '1').getColumn(), R.lebar[k]); });
}

function kolomHuruf(n) {
  let s = '';
  while (n > 0) { const m = (n - 1) % 26; s = String.fromCharCode(65 + m) + s; n = Math.floor((n - 1) / 26); }
  return s;
}

/* ======================= PENGINGAT KGB ======================= */

// Dijalankan setiap pagi. KGB jatuh tempo = TMT KGB terakhir + 2 tahun (data Kepegawaian).
// Pegawai yang jatuh temponya 0–30 hari lagi (atau sudah lewat ≤ 60 hari) dikabarkan sekali per jatuh tempo
// kepada semua Bendahara (lonceng SIBOS). Catatan yang sudah dikabarkan disimpan di sistem/kgb.
function pengingatHarian() {
  try { pengingatKgb(false); } catch (e) { kabariAdmin('Pengingat KGB gagal', String(e.message || e)); }
}

function pengingatKgb(paksa) {
  const hariIni = Utilities.formatDate(new Date(), KONFIG.ZONA, 'yyyy-MM-dd');
  const status = bacaDok('sistem/kgb') || {};
  const sudah = status.dikabari || {};
  const docs = ambilKoleksi('pegawai').map(function (x) { const d = x.data; d.id = x.id; return d; });
  const dasar = {};
  ambilKoleksi('gaji_dasar').forEach(function (x) { dasar[x.id] = x.data || {}; });
  const daftar = [];
  docs.forEach(function (p) {
    if (p.aktif === false || ['PNS', 'PPPK'].indexOf(p.status_kepegawaian) < 0 || !p.tmt_kgb_terakhir) return;
    if (p.status_aktif && p.status_aktif !== 'aktif' && (!p.tanggal_nonaktif || hariIni >= p.tanggal_nonaktif)) return; // pensiun/pindah/meninggal
    if ((p.instansi_induk || 'pemkot') !== 'pemkot') return; // guru bantu: KGB diurus instansi induk
    const mkg = dasar[p.id] && dasar[p.id].mkg;
    if (mkg !== undefined && mkg !== null && mkg !== '' && Number(mkg) + 2 > MKG_MAKS) return; // KGB sudah maksimal
    const t = String(p.tmt_kgb_terakhir).slice(0, 10).split('-');
    if (t.length !== 3) return;
    const jatuh = (Number(t[0]) + 2) + '-' + t[1] + '-' + t[2];
    const sisa = Math.round((new Date(jatuh + 'T00:00:00Z') - new Date(hariIni + 'T00:00:00Z')) / 864e5);
    if (sisa > 30 || sisa < -60) return;
    if (!paksa && sudah[p.id] === jatuh) return;
    daftar.push({ id: p.id, nama: p.nama, jatuh: jatuh, sisa: sisa });
  });
  if (daftar.length) {
    daftar.sort(function (a, b) { return a.sisa - b.sisa; });
    const teks = daftar.slice(0, 5).map(function (x) {
      return x.nama + ' (' + (x.sisa > 0 ? 'H-' + x.sisa : x.sisa === 0 ? 'hari ini' : 'lewat ' + (-x.sisa) + ' hari') + ')';
    }).join(', ') + (daftar.length > 5 ? ', dan ' + (daftar.length - 5) + ' lainnya' : '');
    kabariAdmin('KGB jatuh tempo: ' + daftar.length + ' pegawai', teks + '. Siapkan surat pengantar usulan KGB.',
      { jenis: 'peringatan', ikon: 'TrendingUp', tautan: '/gaji/kgb' });
    daftar.forEach(function (x) { sudah[x.id] = x.jatuh; });
  }
  tulisDok('sistem/kgb', { dikabari: sudah, terakhir_dicek: new Date(), jumlah_terakhir: daftar.length });
  Logger.log('Pengingat KGB: ' + daftar.length + ' pegawai');
  return { jumlah: daftar.length, pegawai: daftar };
}

/* ======================= PEMBERSIHAN LOG ======================= */

function hapusLogLama() {
  const batas = new Date();
  batas.setMonth(batas.getMonth() - KONFIG.SIMPAN_LOG_BULAN);
  const total = Number(sb('post', 'rpc/sibos_hapus_log_lama', { p_batas: batas.toISOString() })) || 0;
  tulisDok('sistem/cadangan', { log_dihapus_terakhir: total, log_dibersihkan: new Date(), log_batas: batas });
  Logger.log('Log dihapus: ' + total + ' (sebelum ' + batas.toISOString() + ')');
  return total;
}

// Cadangan JSON terakhir lebih dari 7 hari lalu (mis. cadangan hari Minggu gagal) → dibuat malam ini juga
function jsonTerlewat() {
  try {
    const s = bacaDok('sistem/cadangan') || {};
    return !s.terakhir_json || new Date() - new Date(s.terakhir_json) > 7.5 * 864e5;
  } catch (e) { return false; }
}

const JUDUL_GAGAL = 'Cadangan SIBOS gagal';
// Kalimat yang bisa dimengerti untuk galat server; galat lain ditampilkan apa adanya
function jelaskanGalat(pesan) {
  if (/57014|statement timeout/.test(pesan)) return 'Database terlalu lama menjawab, sudah dicoba beberapa kali. Dicoba lagi otomatis besok pukul 23.00 WITA, atau tekan Cadangkan sekarang di Pengaturan → Drive & Cadangan.';
  return pesan;
}

function cadangkan(jenis, oleh) {
  const mulai = new Date();
  try {
    const induk = DriveApp.getFolderById(KONFIG.FOLDER_INDUK);
    const folderCadangan = ambilFolder(induk, 'Cadangan');
    const tahun = Utilities.formatDate(mulai, KONFIG.ZONA, 'yyyy');
    const ss = ambilSpreadsheet(folderCadangan, 'SIBOS Cadangan ' + tahun);

    // Kelompokkan per nama koleksi (subkoleksi digabung per namanya, mis. semua "bagian" RKAS)
    const kelompok = {};
    ambilSemuaDokumen().forEach(function (b) {
      const p = b.jalur.split('/');
      const id = p.length > 2 ? p[p.length - 2] : p[0];
      if (KECUALI_CADANGAN.indexOf(p[0]) >= 0) return;
      (kelompok[id] = kelompok[id] || []).push({ jalur: b.jalur, data: b.data || {}, diperbarui: b.diperbarui });
    });

    const semua = {};
    let jumlah = 0;
    Object.keys(kelompok).sort().forEach(function (id) {
      const docs = kelompok[id];
      semua[id] = docs;
      jumlah += docs.length;
      if (id === 'bagian') tulisLembar(ss, 'rkas_uraian', ratakanButir(docs));
      else if (id === 'potong') tulisLembar(ss, 'ssh_item', ratakanButir(docs));
      else if (id === 'foto') tulisLembar(ss, 'belanja_foto', docs);
      else tulisLembar(ss, id, docs);
    });
    tulisRingkasan(ss, semua, mulai, jenis, oleh);

    let tautanJson = '';
    if (jenis === 'mingguan' || jenis === 'manual') tautanJson = simpanJson(folderCadangan, semua, mulai);

    const hasil = {
      terakhir: new Date(), status: 'berhasil', jenis: jenis, oleh: oleh, pesan: '',
      jumlah_dokumen: jumlah, jumlah_koleksi: Object.keys(semua).length, tautan_sheet: ss.getUrl(),
    };
    if (tautanJson) { hasil.tautan_json = tautanJson; hasil.terakhir_json = new Date(); }
    tulisDok('sistem/cadangan', hasil);
    try { padamkanNotifikasi(JUDUL_GAGAL); } catch (e) { Logger.log('Notifikasi lama belum dipadamkan: ' + e); }
    return { ok: true, terakhir: hasil.terakhir, jumlah_dokumen: jumlah, tautan_sheet: hasil.tautan_sheet };
  } catch (err) {
    const pesan = String((err && err.message) || err);
    try {
      tulisDok('sistem/cadangan', { terakhir_gagal: new Date(), status: 'gagal', jenis: jenis, oleh: oleh, pesan: pesan });
      kabariAdmin(JUDUL_GAGAL, jelaskanGalat(pesan), { kunci: 'cadangan-gagal', tautan: '/pengaturan/drive' });
    } catch (e2) { /* abaikan */ }
    if (oleh === 'otomatis') {
      MailApp.sendEmail(Session.getEffectiveUser().getEmail(), 'SIBOS: cadangan otomatis gagal', 'Cadangan ' + jenis + ' gagal pada ' + mulai + '.\n\nPesan: ' + pesan);
    }
    throw err;
  }
}

function ambilSpreadsheet(folder, nama) {
  const it = folder.getFilesByName(nama);
  if (it.hasNext()) return SpreadsheetApp.openById(it.next().getId());
  const ss = SpreadsheetApp.create(nama);
  DriveApp.getFileById(ss.getId()).moveTo(folder);
  return ss;
}

function tulisLembar(ss, nama, docs) {
  let sh = ss.getSheetByName(nama);
  if (!sh) sh = ss.insertSheet(nama);
  sh.clear();
  const kolom = [];
  docs.forEach(function (d) { Object.keys(d.data).forEach(function (k) { if (kolom.indexOf(k) < 0) kolom.push(k); }); });
  const header = ['jalur', 'diperbarui'].concat(kolom);
  const baris = docs.map(function (d) {
    return [d.jalur, d.diperbarui].concat(kolom.map(function (k) { return keSel(d.data[k]); }));
  });
  sh.getRange(1, 1, 1, header.length).setValues([header]).setFontWeight('bold').setBackground('#1E3A8A').setFontColor('#FFFFFF');
  if (baris.length) sh.getRange(2, 1, baris.length, header.length).setNumberFormat('@').setValues(baris);
  sh.setFrozenRows(1);
}

function ratakanButir(docs) {
  const hasil = [];
  docs.forEach(function (d) {
    (d.data.butir || []).forEach(function (b, i) { hasil.push({ jalur: d.jalur + '#' + (i + 1), data: b, diperbarui: d.diperbarui }); });
  });
  return hasil;
}

// Satu sel Google Sheets paling banyak 50.000 karakter. Gambar (logo/tanda tangan base64) tidak ditulis ke Sheets
// — isi lengkapnya tetap ada di cadangan JSON mingguan. Teks lain yang terlalu panjang dipotong dengan penanda.
const BATAS_SEL = 45000;
function keSel(v) {
  if (v === null || v === undefined) return '';
  if (v instanceof Date) return Utilities.formatDate(v, KONFIG.ZONA, 'yyyy-MM-dd HH:mm:ss');
  if (typeof v === 'string' && POLA_WAKTU.test(v)) return Utilities.formatDate(new Date(v), KONFIG.ZONA, 'yyyy-MM-dd HH:mm:ss');
  const s = typeof v === 'object' ? JSON.stringify(v) : String(v);
  if (/^data:[a-z]+\/[a-z0-9.+-]+;base64,/i.test(s)) return '[gambar ' + Math.round(s.length / 1024) + ' KB — lengkap di cadangan JSON]';
  if (s.length > BATAS_SEL) return s.slice(0, BATAS_SEL) + ' …[terpotong, ' + s.length + ' karakter — lengkap di cadangan JSON]';
  return s;
}

function tulisRingkasan(ss, semua, waktu, jenis, oleh) {
  let sh = ss.getSheetByName('Ringkasan');
  if (!sh) sh = ss.insertSheet('Ringkasan', 0);
  sh.clear();
  const baris = [['Koleksi', 'Jumlah dokumen']].concat(Object.keys(semua).map(function (k) { return [k, semua[k].length]; }));
  sh.getRange(1, 1).setValue('Cadangan SIBOS — ' + Utilities.formatDate(waktu, KONFIG.ZONA, 'dd/MM/yyyy HH:mm') + ' WITA (' + jenis + ', ' + oleh + ')').setFontWeight('bold');
  sh.getRange(3, 1, baris.length, 2).setValues(baris);
  sh.getRange(3, 1, 1, 2).setFontWeight('bold').setBackground('#1E3A8A').setFontColor('#FFFFFF');
  const awal = ss.getSheetByName('Sheet1') || ss.getSheetByName('Lembar1');
  if (awal && ss.getSheets().length > 1) ss.deleteSheet(awal);
}

function simpanJson(folderCadangan, semua, waktu) {
  const folder = ambilFolder(folderCadangan, 'JSON');
  const nama = 'SIBOS-cadangan-' + Utilities.formatDate(waktu, KONFIG.ZONA, 'yyyy-MM-dd-HHmm') + '.json';
  const f = folder.createFile(nama, JSON.stringify({ dibuat: waktu, proyek: KONFIG.SUPABASE_URL, data: semua }), 'application/json');
  // Simpan 12 versi terakhir; yang lebih lama dipindah ke Sampah (masih bisa dipulihkan 30 hari)
  const daftar = [];
  const it = folder.getFiles();
  while (it.hasNext()) daftar.push(it.next());
  daftar.sort(function (a, b) { return b.getDateCreated() - a.getDateCreated(); });
  daftar.slice(KONFIG.SIMPAN_JSON).forEach(function (x) { x.setTrashed(true); });
  return f.getUrl();
}

/* ======================= PENYIAPAN (jalankan sekali) ======================= */

function siapkan() {
  if (!kunciRahasia()) throw new Error('Isi dulu Script Properties: SUPABASE_KUNCI_RAHASIA (Project Settings → Properti skrip).');
  const induk = DriveApp.getFolderById(KONFIG.FOLDER_INDUK);
  const tahun = Utilities.formatDate(new Date(), KONFIG.ZONA, 'yyyy');
  ambilFolder(induk, 'Kepegawaian');
  ambilFolder(induk, 'Cadangan');
  ambilFolder(ambilFolder(induk, tahun), 'Pajak');
  const sekolah = bacaDok('sekolah/profil');
  if (!sekolah) throw new Error('Profil sekolah belum ada di Supabase. Jalankan Pindah Data di SIBOS dulu.');
  pasangPemicu();
  const h = cadangkan('manual', 'siapkan');
  Logger.log('BERHASIL. Sekolah: ' + sekolah.nama_arkas + ' | ' + h.jumlah_dokumen + ' dokumen dicadangkan | ' + h.tautan_sheet);
}

function pasangPemicu() {
  ScriptApp.getProjectTriggers().forEach(function (t) { ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('cadanganHarian').timeBased().everyDays(1).atHour(23).nearMinute(0).inTimezone(KONFIG.ZONA).create();
  ScriptApp.newTrigger('pengingatHarian').timeBased().everyDays(1).atHour(7).nearMinute(0).inTimezone(KONFIG.ZONA).create();
}

/* ======================= SUPABASE REST ======================= */

function kunciRahasia() {
  return PropertiesService.getScriptProperties().getProperty('SUPABASE_KUNCI_RAHASIA') || '';
}

// Panggilan REST dengan kunci rahasia (melewati RLS; hanya dipakai di server Apps Script ini)
function sb(metode, jalur, isi, tambahanHeader) {
  const kunci = kunciRahasia();
  if (!kunci) throw new Error('Kunci rahasia Supabase belum diisi di Script Properties (SUPABASE_KUNCI_RAHASIA).');
  const h = { apikey: kunci };
  if (kunci.indexOf('eyJ') === 0) h.Authorization = 'Bearer ' + kunci; // kunci service_role lama (JWT)
  Object.keys(tambahanHeader || {}).forEach(function (k) { h[k] = tambahanHeader[k]; });
  const o = { method: metode || 'get', muteHttpExceptions: true, headers: h };
  if (isi !== undefined) { o.contentType = 'application/json'; o.payload = JSON.stringify(isi); }
  const r = UrlFetchApp.fetch(KONFIG.SUPABASE_URL + '/rest/v1/' + jalur, o);
  const kode = r.getResponseCode();
  if (kode >= 300) throw new Error('Supabase ' + kode + ': ' + r.getContentText().slice(0, 300));
  const teks = r.getContentText();
  return teks ? JSON.parse(teks) : null;
}

function bacaDok(jalur) {
  const r = sb('get', 'dokumen?select=data&jalur=eq.' + encodeURIComponent(jalur));
  return r && r.length ? r[0].data : null;
}

// Menggabungkan kolom ke dokumen (dibuat bila belum ada)
function tulisDok(jalur, data) {
  sb('post', 'rpc/sibos_tulis_layanan', { p_jalur: jalur, p_data: JSON.parse(JSON.stringify(data)), p_gabung: true });
}

function ambilKoleksi(koleksi) {
  const hasil = [];
  for (let dari = 0; ; dari += 1000) {
    const r = sb('get', 'dokumen?select=id,jalur,data&koleksi=eq.' + encodeURIComponent(koleksi) + '&order=jalur.asc&offset=' + dari + '&limit=1000') || [];
    r.forEach(function (x) { hasil.push(x); });
    if (r.length < 1000) break;
  }
  return hasil;
}

// Kolom foto belanja yang dicadangkan. Isi gambarnya (kolom "data", ±125 KB per foto) sengaja tidak diminta:
// aslinya sudah di Drive, dan mengambil semuanya membuat server membatalkan permintaan (statement timeout).
const KOLOM_FOTO = ['uid', 'waktu', 'tautan', 'urutan', 'id_drive', 'kelompok', 'keterangan'];

function ambilSemuaDokumen() {
  const hasil = ambilBertahap('jalur,data,diperbarui', '&koleksi=not.like.*%2Ffoto', 500);
  const pilih = 'jalur,diperbarui,' + KOLOM_FOTO.map(function (k) { return k + ':data-%3E' + k; }).join(',');
  ambilBertahap(pilih, '&koleksi=like.*%2Ffoto', 40).forEach(function (x) {
    const data = {};
    KOLOM_FOTO.forEach(function (k) { if (x[k] !== null && x[k] !== undefined) data[k] = x[k]; });
    // Belum punya salinan di Drive: gambarnya ikut dicadangkan (tersimpan di JSON)
    if (!data.id_drive) data.data = (bacaDok(x.jalur) || {}).data || '';
    hasil.push({ jalur: x.jalur, data: data, diperbarui: x.diperbarui });
  });
  return hasil;
}

// Mengambil baris berurutan menurut jalur, melanjutkan dari jalur terakhir. Bila server lambat (5xx/timeout),
// menunggu sebentar lalu mengulang dengan jumlah baris separuhnya.
function ambilBertahap(pilih, saring, ukuran) {
  const hasil = [];
  let akhir = '', gagal = 0;
  for (;;) {
    let r;
    try {
      r = sb('get', 'dokumen?select=' + pilih + saring + (akhir ? '&jalur=gt.' + encodeURIComponent(akhir) : '') + '&order=jalur.asc&limit=' + ukuran) || [];
    } catch (e) {
      gagal++;
      if (gagal > 5 || !/Supabase 5\d\d|57014|Timeout|timed out|Address unavailable/i.test(String(e.message || e))) throw e;
      Utilities.sleep(gagal * 3000);
      ukuran = Math.max(5, Math.floor(ukuran / 2));
      continue;
    }
    gagal = 0;
    r.forEach(function (x) { hasil.push(x); });
    if (r.length < ukuran) return hasil;
    akhir = r[r.length - 1].jalur;
  }
}

function idAcak() {
  return Utilities.getUuid().replace(/-/g, '').slice(0, 20);
}

function tambahLog(uid, aksi, keterangan, koleksi, id) {
  tulisDok('log_aktivitas/' + idAcak(), {
    uid: uid, aksi: aksi, keterangan: keterangan, koleksi: koleksi, id_dokumen: id,
    sebelum: null, sesudah: null, waktu: new Date(), perangkat: 'Apps Script',
  });
}

// Lonceng SIBOS untuk semua Bendahara aktif
// opsi: { jenis: 'galat'|'peringatan'|'info'|'sukses', ikon: nama ikon Lucide, tautan: rute SIBOS mis. '/gaji/kgb',
//         kunci: notifikasi berkunci sama diperbarui, tidak bertambah setiap hari }
function kabariAdmin(judul, isi, opsi) {
  const o = opsi || {};
  const filter = encodeURIComponent(JSON.stringify({ peran: ['bendahara'] }));
  (sb('get', 'dokumen?select=id,data&koleksi=eq.pengguna&data=cs.' + filter) || []).forEach(function (x) {
    if (x.data && x.data.aktif === false) return;
    tulisDok('notifikasi/' + (o.kunci ? o.kunci + '_' + x.id : idAcak()), {
      uid: x.id, jenis: o.jenis || 'galat', ikon: o.ikon || 'CloudUpload', judul: judul, isi: isi, tautan: o.tautan || null, waktu: new Date(), dibaca: false,
    });
  });
}

// Notifikasi berjudul sama yang belum dibaca ditandai dibaca (masalahnya sudah selesai)
function padamkanNotifikasi(judul) {
  const filter = encodeURIComponent(JSON.stringify({ judul: judul, dibaca: false }));
  (sb('get', 'dokumen?select=jalur&koleksi=eq.notifikasi&data=cs.' + filter) || []).forEach(function (x) { tulisDok(x.jalur, { dibaca: true }); });
}

/** Uji sambungan dari editor Apps Script: Jalankan → ujiSupabase, lalu lihat Log eksekusi */
function ujiSupabase() {
  const s = bacaDok('sekolah/profil');
  Logger.log(s ? 'Tersambung. Sekolah: ' + (s.nama_arkas || s.nama || '-') : 'Tersambung, tetapi profil sekolah belum ada (jalankan Pindah Data).');
}
