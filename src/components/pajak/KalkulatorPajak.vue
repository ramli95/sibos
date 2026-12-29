<script setup>
// Kalkulator pajak (menu Pajak → Kalkulator, dan halaman publik tanpa login): menghitung cepat pajak untuk menjawab pertanyaan atau memperkirakan pajak suatu transaksi
// (referensi kalkulator.pajak.go.id). Tarif dari Aturan Tarif SIBOS; "Prediksi transaksi" memakai mesin pajak
// yang sama dengan formulir belanja sehingga hasilnya konsisten.
import { ref, reactive, computed } from 'vue'
import { rapikanAturan, hitungPajak, pph21Penerima, baris, ppnDalam } from '@/utils/pajak'
import { KATEGORI_PPH21, PTKP, CARA_PAJAK } from '@/config/pajak'
import { hitungPpn, hitungPersen, grossUp, bulat, MODE_BULAT } from '@/utils/kalkulatorPajak'
import { rupiah } from '@/utils/format'
import { salinTeks } from '@/utils/salin'
import Ikon from '@/components/Ikon.vue'
import InputAngka from '@/components/InputAngka.vue'

const props = defineProps({ aturan: { type: Object, default: null } }) // null = tarif bawaan (dasar hukum terbaru)
const A = computed(() => rapikanAturan(props.aturan))
const tarifDari = (kunci, cadangan, npwp = true) => { const t = baris(kunci, A.value); return t ? Number(npwp ? t.tarif : t.tarif_tanpa_npwp ?? t.tarif) : cadangan }
const pct = (n) => `${String(Math.round(Number(n || 0) * 100) / 100).replace('.', ',')}%`

const JENIS = [
  { kunci: 'prediksi', judul: 'Prediksi Transaksi', ikon: 'Calculator', warna: 'ikon-chip' },
  { kunci: 'ppn', judul: 'PPN', ikon: 'Percent', warna: 'ikon-chip-sukses' },
  { kunci: 'pph21', judul: 'PPh 21', ikon: 'UsersRound', warna: 'ikon-chip-kuning' },
  { kunci: 'pph23', judul: 'PPh 23', ikon: 'Wrench', warna: 'ikon-chip-tosca' },
  { kunci: 'pph42', judul: 'PPh 4(2)', ikon: 'Building2', warna: 'ikon-chip-bahaya' },
  { kunci: 'lain', judul: 'PPh 22 & Final UMKM', ikon: 'ShoppingBag', warna: 'ikon-chip-peringatan' },
]
const jenis = ref('prediksi')

/* ---------------- Prediksi transaksi (mesin pajak formulir belanja) ---------------- */
const OBJEK = {
  barang: { label: 'Barang (ATK, alat, bahan)', item: { nama: 'barang', jenis: 'barang' } },
  buku: { label: 'Buku pelajaran / kitab suci (bebas PPN)', item: { nama: 'buku pelajaran', jenis: 'barang' } },
  jasa: { label: 'Jasa (servis, kebersihan, cetak, desain, EO)', item: { nama: 'jasa', jenis: 'jasa' } },
  konsumsi: { label: 'Konsumsi / makan-minum', item: { nama: 'konsumsi', jenis: 'konsumsi' } },
  sewa_alat: { label: 'Sewa alat/kendaraan/tenda/sound', item: { nama: 'sewa alat', jenis: 'jasa' } },
  sewa_gedung: { label: 'Sewa gedung/ruang/tanah', item: { nama: 'sewa gedung', jenis: 'jasa' } },
  konstruksi: { label: 'Jasa konstruksi (rehab/renovasi)', item: { nama: 'renovasi', jenis: 'jasa' } },
  konsultansi: { label: 'Konsultansi konstruksi (perencana/pengawas)', item: { nama: 'konsultan perencana', jenis: 'jasa' } },
}
const pr = reactive({ nilai: 5_000_000, objek: 'barang', termasuk: true, cara: 'non_siplah', bentuk: 'badan', pkp: true, npwp: true, umkm: false, usaha: 'umum' })
const prediksi = computed(() => {
  const v = Number(pr.nilai) || 0
  const tarifPpn = tarifDari('ppn', 11)
  // Formulir belanja menganggap harga PKP sudah termasuk PPN; bila belum, tambahkan PPN dulu
  const kenaPpn = pr.pkp && !['buku', 'konsumsi'].includes(pr.objek)
  const jumlah = kenaPpn && !pr.termasuk ? v + bulat((v * tarifPpn) / 100) : v
  const b = { jenis: 'pengadaan', cara: pr.cara === 'siplah' ? 'siplah' : 'non_siplah', item: [{ ...OBJEK[pr.objek].item, jumlah }], termasuk_ppn: kenaPpn,
    rekanan: { bentuk_usaha: pr.bentuk, status_pkp: pr.pkp, npwp: pr.npwp ? '1' : '', suket_umkm: pr.umkm, jenis_usaha: pr.usaha } }
  const pajak = hitungPajak(b, A.value)
  const bendahara = pajak.filter((p) => p.cara === 'potong' || p.cara === 'pungut')
  const mitra = pajak.filter((p) => p.cara === 'mitra')
  const potong = bendahara.reduce((s, p) => s + p.nilai, 0)
  return { jumlah, pajak, potong, mitra: mitra.reduce((s, p) => s + p.nilai, 0), bersih: jumlah - potong }
})

/* ---------------- PPN ---------------- */
const pn = reactive({ nilai: 2_220_000, termasuk: true, mode: A.value.batas.bulat_ppn === 'faktur' ? 'normal' : 'bawah', items: '', siplah: '', simakda: '' })
const ppn = computed(() => hitungPpn({ nilai: pn.nilai, termasuk: pn.termasuk, tarif: tarifDari('ppn', 11), mode: pn.mode, items: String(pn.items).split(/[\n;]+/).map((s) => Number(s.replace(/[^\d]/g, ''))) }))
const duaVersi = computed(() => { const v = pn.termasuk ? ppnDalam(pn.nilai, tarifDari('ppn', 11)) : null; return v && v.arkas !== v.faktur ? v : null })
const LABEL_METODE = computed(() => ({ dari_harga: 'PPN = harga × 11/111', langsung: pn.termasuk ? 'DPP = harga × 100/111, PPN = sisanya' : 'PPN = DPP × 11%', nilai_lain: '12% × DPP nilai lain 11/12' }))
const cocok = (n) => [pn.siplah, pn.simakda].filter((x) => x !== '' && x != null).some((x) => Number(x) === n)
const sumberCocok = (n) => [Number(pn.siplah) === n && pn.siplah !== '' ? 'SIPLah' : '', Number(pn.simakda) === n && pn.simakda !== '' ? 'SIMAKDA' : ''].filter(Boolean).join(' & ')

/* ---------------- PPh 21 ---------------- */
const KATEGORI21 = Object.entries(KATEGORI_PPH21).filter(([k]) => k !== 'bukan_objek')
const p21 = reactive({ kategori: 'bukan_pegawai', bruto: 1_000_000, golongan: 'III/a', ptkp: 'TK/0', gaji: '', hari: 1, npwp: true, gross: false })
const pph21 = computed(() => {
  const orang = { kategori_pph21: p21.kategori, golongan: p21.golongan, ptkp: p21.ptkp, gaji_bruto: Number(p21.gaji) || 0, hari: Number(p21.hari) || 1, npwp: p21.npwp ? '1' : '', status_kepegawaian: p21.kategori === 'pns_final' ? 'PNS' : '' }
  const f = (bruto) => pph21Penerima(orang, 'honor', bruto, A.value).nilai
  const bruto = p21.gross ? grossUp(p21.bruto, f).bruto : Number(p21.bruto) || 0
  const h = pph21Penerima(orang, 'honor', bruto, A.value)
  return { bruto, ...h, bersih: bruto - h.nilai }
})

/* ---------------- PPh 23 ---------------- */
const p23 = reactive({ objek: 'jasa', nilai: 3_000_000, termasuk: false, npwp: true })
const pph23 = computed(() => {
  const kunci = p23.objek === 'sewa' ? 'pph23_sewa' : 'pph23_jasa'
  const h = hitungPersen({ nilai: p23.nilai, tarif: tarifDari(kunci, p23.npwp ? 2 : 4, p23.npwp), termasukPpn: p23.termasuk, tarifPpn: tarifDari('ppn', 11) })
  return { ...h, dasar: baris(kunci, A.value)?.dasar || '', bersih: (Number(p23.nilai) || 0) - h.pajak }
})

/* ---------------- PPh 4(2) ---------------- */
const OBJEK42 = {
  sewa: { label: 'Sewa tanah/bangunan', tarif: () => tarifDari('pph42_sewa', 10), dasar: 'PP 34/2017' },
  kons_kecil: { label: 'Konstruksi — SBU kecil / SKK perseorangan', tarif: () => 1.75, dasar: 'PP 9/2022' },
  kons_besar: { label: 'Konstruksi — SBU menengah/besar', tarif: () => 2.65, dasar: 'PP 9/2022' },
  kons_tanpa: { label: 'Konstruksi — tanpa SBU/SKK', tarif: () => 4, dasar: 'PP 9/2022' },
  konsul: { label: 'Konsultansi konstruksi — ber-SBU/SKK', tarif: () => 3.5, dasar: 'PP 9/2022' },
  konsul_tanpa: { label: 'Konsultansi konstruksi — tanpa SBU/SKK', tarif: () => 6, dasar: 'PP 9/2022' },
}
const p42 = reactive({ objek: 'sewa', nilai: 5_000_000, termasuk: false })
const pph42 = computed(() => { const o = OBJEK42[p42.objek]; const h = hitungPersen({ nilai: p42.nilai, tarif: o.tarif(), termasukPpn: p42.termasuk, tarifPpn: tarifDari('ppn', 11) }); return { ...h, dasar: o.dasar, bersih: (Number(p42.nilai) || 0) - h.pajak } })

/* ---------------- PPh 22 & Final UMKM ---------------- */
const OBJEK_LAIN = {
  siplah: { label: 'PPh 22 SIPLah (dipungut mitra)', tarif: () => tarifDari('pph22_siplah', 0.5), dasar: 'PMK 58/2022', termasuk: true },
  bendahara: { label: 'PPh 22 pembelian barang oleh bendahara (sumber dana non-BOS)', tarif: (npwp) => (npwp ? 1.5 : 3), dasar: 'PMK 81/2024 — pembelian dengan Dana BOS dikecualikan', termasuk: true },
  umkm: { label: 'PPh Final UMKM 0,5% (penyedia ber-Suket PP 55/2022)', tarif: () => tarifDari('pph_final_umkm', 0.5), dasar: 'PP 55/2022; PMK 164/2023', termasuk: false },
}
const pl = reactive({ objek: 'siplah', nilai: 10_000_000, termasuk: true, npwp: true })
const lain = computed(() => { const o = OBJEK_LAIN[pl.objek]; return { ...hitungPersen({ nilai: pl.nilai, tarif: o.tarif(pl.npwp), termasukPpn: pl.termasuk, tarifPpn: tarifDari('ppn', 11) }), dasar: o.dasar } })

/* ---------------- Teks hasil untuk disalin ---------------- */
const teksHasil = computed(() => {
  const r = rupiah
  if (jenis.value === 'prediksi') {
    const x = prediksi.value
    return [`Perkiraan pajak transaksi ${r(x.jumlah)} — ${OBJEK[pr.objek].label}, ${pr.cara === 'siplah' ? 'SIPLah' : 'non-SIPLah'}, penyedia ${pr.bentuk === 'badan' ? 'badan usaha' : 'orang pribadi'}${pr.pkp ? ' PKP' : ''}${pr.npwp ? '' : ' tanpa NPWP'}${pr.umkm ? ' ber-Suket PP 55' : ''}:`,
      ...(x.pajak.length ? x.pajak.map((p) => `• ${p.jenis}${p.tarif != null ? ` ${pct(p.tarif)}` : ''} × ${r(p.dasar)} = ${r(p.nilai)} (${CARA_PAJAK[p.cara]?.label || p.cara}) — ${p.ket}`) : ['• Tidak ada pajak yang dipotong/dipungut.']),
      `Dibayarkan ke penyedia: ${r(x.bersih)}`].join('\n')
  }
  if (jenis.value === 'ppn') {
    const x = ppn.value
    return `PPN ${pn.termasuk ? `dari harga ${r(pn.nilai)} (termasuk PPN)` : `atas DPP ${r(pn.nilai)}`}: DPP ${r(x.dpp)}, PPN ${r(x.ppn)}, total ${r(x.total)} (${MODE_BULAT[pn.mode].label}).`
  }
  if (jenis.value === 'pph21') { const x = pph21.value; return `PPh 21 ${KATEGORI_PPH21[p21.kategori].label}: bruto ${r(x.bruto)}, PPh 21 ${r(x.nilai)} (efektif ${pct(x.tarif)}), diterima bersih ${r(x.bersih)}. ${x.alasan}.` }
  if (jenis.value === 'pph23') { const x = pph23.value; return `PPh 23 ${p23.objek === 'sewa' ? 'sewa harta' : 'jasa'}: ${pct(x.tarif)} × ${r(x.dpp)} = ${r(x.pajak)}; dibayar ke penyedia ${r(x.bersih)}.` }
  if (jenis.value === 'pph42') { const x = pph42.value; return `PPh 4(2) ${OBJEK42[p42.objek].label}: ${pct(x.tarif)} × ${r(x.dpp)} = ${r(x.pajak)} (final); dibayar ke penyedia ${r(x.bersih)}.` }
  const x = lain.value
  return `${OBJEK_LAIN[pl.objek].label}: ${pct(x.tarif)} × ${r(x.dpp)} = ${r(x.pajak)}.`
})
</script>

<template>
  <div class="space-y-4" data-tur="pajak-kalkulator">
    <div class="flex flex-wrap gap-2">
      <button v-for="j in JENIS" :key="j.kunci" type="button" :class="['flex items-center gap-2 rounded-xl border px-3 py-2 text-sm font-semibold transition', jenis === j.kunci ? 'border-biru bg-biru/10 text-biru' : 'border-slate-200 hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800']" @click="jenis = j.kunci">
        <span :class="['grid h-7 w-7 place-items-center rounded-lg', j.warna]"><Ikon :nama="j.ikon" :ukuran="15" /></span> {{ j.judul }}
      </button>
    </div>

    <div class="grid gap-4 lg:grid-cols-2">
      <!-- ================= Isian ================= -->
      <section class="kartu space-y-3 p-5">
        <template v-if="jenis === 'prediksi'">
          <div><label class="label" for="k-nilai">Nilai transaksi</label><InputAngka id="k-nilai" v-model="pr.nilai" class="masukan angka" /></div>
          <div><label class="label" for="k-objek">Yang dibeli</label>
            <select id="k-objek" v-model="pr.objek" class="masukan"><option v-for="(o, k) in OBJEK" :key="k" :value="k">{{ o.label }}</option></select></div>
          <div class="grid grid-cols-2 gap-3">
            <div><label class="label" for="k-cara">Cara belanja</label><select id="k-cara" v-model="pr.cara" class="masukan"><option value="non_siplah">Non-SIPLah</option><option value="siplah">SIPLah</option></select></div>
            <div><label class="label" for="k-bentuk">Penyedia</label><select id="k-bentuk" v-model="pr.bentuk" class="masukan"><option value="badan">Badan usaha (CV/PT/UD)</option><option value="orang_pribadi">Orang pribadi</option></select></div>
          </div>
          <div v-if="pr.objek === 'konsumsi'"><label class="label" for="k-usaha">Jenis usaha penyedia konsumsi</label>
            <select id="k-usaha" v-model="pr.usaha" class="masukan"><option value="katering">Katering/jasa boga (diantar)</option><option value="rumah_makan">Rumah makan/restoran</option><option value="umum">Toko umum</option></select></div>
          <div class="flex flex-wrap gap-x-5 gap-y-2 text-sm">
            <label class="flex items-center gap-2"><input v-model="pr.pkp" type="checkbox" class="h-4 w-4 accent-biru" /> PKP (memungut PPN)</label>
            <label v-if="pr.pkp" class="flex items-center gap-2"><input v-model="pr.termasuk" type="checkbox" class="h-4 w-4 accent-biru" /> Harga sudah termasuk PPN</label>
            <label class="flex items-center gap-2"><input v-model="pr.npwp" type="checkbox" class="h-4 w-4 accent-biru" /> Punya NPWP/NIK valid</label>
            <label class="flex items-center gap-2"><input v-model="pr.umkm" type="checkbox" class="h-4 w-4 accent-biru" /> Suket PP 55/2022 (UMKM)</label>
          </div>
        </template>

        <template v-else-if="jenis === 'ppn'">
          <div><label class="label" for="n-nilai">{{ pn.termasuk ? 'Harga (sudah termasuk PPN)' : 'DPP (belum termasuk PPN)' }}</label><InputAngka id="n-nilai" v-model="pn.nilai" class="masukan angka" /></div>
          <div class="flex flex-wrap gap-x-5 gap-y-2 text-sm">
            <label class="flex items-center gap-2"><input v-model="pn.termasuk" type="checkbox" class="h-4 w-4 accent-biru" /> Harga sudah termasuk PPN</label>
          </div>
          <div><label class="label" for="n-mode">Pembulatan</label>
            <select id="n-mode" v-model="pn.mode" class="masukan"><option v-for="(m, k) in MODE_BULAT" :key="k" :value="k">{{ m.label }}{{ m.ket ? ` — ${m.ket}` : '' }}</option></select></div>
          <div><label class="label" for="n-items">Nilai per barang (opsional, satu per baris)</label>
            <textarea id="n-items" v-model="pn.items" rows="3" class="masukan angka" placeholder="1.110.000&#10;555.000&#10;555.000" /></div>
          <div class="grid grid-cols-2 gap-3">
            <div><label class="label" for="n-siplah">PPN di SIPLah</label><InputAngka id="n-siplah" v-model="pn.siplah" class="masukan angka" /></div>
            <div><label class="label" for="n-simakda">PPN di SIMAKDA</label><InputAngka id="n-simakda" v-model="pn.simakda" class="masukan angka" /></div>
          </div>
        </template>

        <template v-else-if="jenis === 'pph21'">
          <div><label class="label" for="p-kat">Penerima</label>
            <select id="p-kat" v-model="p21.kategori" class="masukan"><option v-for="[k, v] in KATEGORI21" :key="k" :value="k">{{ v.label }}</option></select></div>
          <div><label class="label" for="p-bruto">{{ p21.gross ? 'Nilai bersih yang ingin diterima' : 'Penghasilan bruto' }}</label><InputAngka id="p-bruto" v-model="p21.bruto" class="masukan angka" /></div>
          <div v-if="p21.kategori === 'pns_final'"><label class="label" for="p-gol">Golongan</label>
            <select id="p-gol" v-model="p21.golongan" class="masukan"><option value="II/d">I–II</option><option value="III/a">III</option><option value="IV/a">IV</option></select></div>
          <div v-if="['pegawai_tetap', 'tidak_tetap_bulanan'].includes(p21.kategori)" class="grid grid-cols-2 gap-3">
            <div><label class="label" for="p-ptkp">Status PTKP</label><select id="p-ptkp" v-model="p21.ptkp" class="masukan"><option v-for="x in PTKP" :key="x">{{ x }}</option></select></div>
            <div v-if="p21.kategori === 'pegawai_tetap'"><label class="label" for="p-gaji">Gaji bulan itu</label><InputAngka id="p-gaji" v-model="p21.gaji" class="masukan angka" /></div>
          </div>
          <div v-if="p21.kategori === 'tidak_tetap_harian'"><label class="label" for="p-hari">Jumlah hari kerja</label><InputAngka id="p-hari" v-model="p21.hari" class="masukan angka" :desimal="0" /></div>
          <div class="flex flex-wrap gap-x-5 gap-y-2 text-sm">
            <label class="flex items-center gap-2"><input v-model="p21.npwp" type="checkbox" class="h-4 w-4 accent-biru" /> Punya NPWP/NIK valid</label>
            <label class="flex items-center gap-2"><input v-model="p21.gross" type="checkbox" class="h-4 w-4 accent-biru" /> Hitung dari nilai bersih (gross-up)</label>
          </div>
          <p class="text-xs text-slate-500">{{ KATEGORI_PPH21[p21.kategori].ket }}</p>
        </template>

        <template v-else-if="jenis === 'pph23'">
          <div><label class="label" for="t-objek">Objek</label>
            <select id="t-objek" v-model="p23.objek" class="masukan"><option value="jasa">Jasa (teknik, manajemen, perawatan, kebersihan, katering, cetak, EO)</option><option value="sewa">Sewa harta selain tanah/bangunan</option></select></div>
          <div><label class="label" for="t-nilai">Nilai</label><InputAngka id="t-nilai" v-model="p23.nilai" class="masukan angka" /></div>
          <div class="flex flex-wrap gap-x-5 gap-y-2 text-sm">
            <label class="flex items-center gap-2"><input v-model="p23.termasuk" type="checkbox" class="h-4 w-4 accent-biru" /> Nilai sudah termasuk PPN</label>
            <label class="flex items-center gap-2"><input v-model="p23.npwp" type="checkbox" class="h-4 w-4 accent-biru" /> Penyedia punya NPWP</label>
          </div>
        </template>

        <template v-else-if="jenis === 'pph42'">
          <div><label class="label" for="e-objek">Objek</label>
            <select id="e-objek" v-model="p42.objek" class="masukan"><option v-for="(o, k) in OBJEK42" :key="k" :value="k">{{ o.label }} ({{ pct(o.tarif()) }})</option></select></div>
          <div><label class="label" for="e-nilai">Nilai</label><InputAngka id="e-nilai" v-model="p42.nilai" class="masukan angka" /></div>
          <label class="flex items-center gap-2 text-sm"><input v-model="p42.termasuk" type="checkbox" class="h-4 w-4 accent-biru" /> Nilai sudah termasuk PPN</label>
        </template>

        <template v-else>
          <div><label class="label" for="l-objek">Jenis</label>
            <select id="l-objek" v-model="pl.objek" class="masukan"><option v-for="(o, k) in OBJEK_LAIN" :key="k" :value="k">{{ o.label }}</option></select></div>
          <div><label class="label" for="l-nilai">Nilai</label><InputAngka id="l-nilai" v-model="pl.nilai" class="masukan angka" /></div>
          <div class="flex flex-wrap gap-x-5 gap-y-2 text-sm">
            <label class="flex items-center gap-2"><input v-model="pl.termasuk" type="checkbox" class="h-4 w-4 accent-biru" /> Nilai sudah termasuk PPN</label>
            <label v-if="pl.objek === 'bendahara'" class="flex items-center gap-2"><input v-model="pl.npwp" type="checkbox" class="h-4 w-4 accent-biru" /> Penyedia punya NPWP</label>
          </div>
        </template>
      </section>

      <!-- ================= Hasil ================= -->
      <section class="kartu space-y-3 p-5" data-tur="pajak-kalkulator-hasil">
        <div class="flex items-center gap-2">
          <span class="grid h-9 w-9 place-items-center rounded-xl ikon-chip-sukses"><Ikon nama="Sigma" :ukuran="18" /></span>
          <p class="flex-1 font-bold">Hasil</p>
          <button class="tombol-garis !py-1.5 text-sm" @click="salinTeks(teksHasil, 'Hasil perhitungan disalin.')"><Ikon nama="Copy" :ukuran="15" class="text-biru" /> Salin</button>
        </div>

        <template v-if="jenis === 'prediksi'">
          <ul v-if="prediksi.pajak.length" class="divide-y divide-slate-100 dark:divide-slate-800">
            <li v-for="p in prediksi.pajak" :key="p.kunci" class="flex items-start gap-3 py-2 text-sm">
              <div class="min-w-0 flex-1"><p class="font-semibold">{{ p.jenis }}<span v-if="p.tarif != null" class="font-normal text-slate-500"> · {{ pct(p.tarif) }} × {{ rupiah(p.dasar) }}</span></p>
                <p class="text-xs text-slate-500">{{ p.ket }} · {{ CARA_PAJAK[p.cara]?.label || p.cara }}</p></div>
              <span class="angka font-bold">{{ rupiah(p.nilai) }}</span>
            </li>
          </ul>
          <p v-else class="rounded-xl bg-emerald-50 p-3 text-sm text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300">Tidak ada pajak yang dipotong/dipungut untuk transaksi ini.</p>
          <dl class="grid grid-cols-2 gap-2 text-sm">
            <div class="rounded-xl bg-slate-50 p-3 dark:bg-slate-800/60"><dt class="text-xs text-slate-500">Dipotong/dipungut bendahara</dt><dd class="angka text-lg font-bold text-amber-600">{{ rupiah(prediksi.potong) }}</dd></div>
            <div class="rounded-xl bg-slate-50 p-3 dark:bg-slate-800/60"><dt class="text-xs text-slate-500">Dibayarkan ke penyedia</dt><dd class="angka text-lg font-bold text-emerald-600">{{ rupiah(prediksi.bersih) }}</dd></div>
            <div v-if="prediksi.mitra" class="col-span-2 rounded-xl bg-slate-50 p-3 dark:bg-slate-800/60"><dt class="text-xs text-slate-500">Dipungut mitra SIPLah (sudah termasuk di nilai pesanan)</dt><dd class="angka font-bold text-sky-600">{{ rupiah(prediksi.mitra) }}</dd></div>
          </dl>
        </template>

        <template v-else-if="jenis === 'ppn'">
          <dl class="grid grid-cols-3 gap-2 text-sm">
            <div class="rounded-xl bg-slate-50 p-3 dark:bg-slate-800/60"><dt class="text-xs text-slate-500">DPP</dt><dd class="angka font-bold">{{ rupiah(ppn.dpp) }}</dd></div>
            <div class="rounded-xl bg-emerald-50 p-3 dark:bg-emerald-950/40"><dt class="text-xs text-slate-500">PPN</dt><dd class="angka text-lg font-bold text-emerald-700 dark:text-emerald-300">{{ rupiah(ppn.ppn) }}</dd></div>
            <div class="rounded-xl bg-slate-50 p-3 dark:bg-slate-800/60"><dt class="text-xs text-slate-500">Total</dt><dd class="angka font-bold">{{ rupiah(ppn.total) }}</dd></div>
          </dl>
          <p v-if="duaVersi" class="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-xl bg-sky-50 p-3 text-sm dark:bg-sky-950/30"><Ikon nama="Scale" :ukuran="16" class="text-sky-600" /> <span>ARKAS & SIMAKDA <b class="angka">{{ rupiah(duaVersi.arkas) }}</b></span><span>Faktur pajak <b class="angka">{{ rupiah(duaVersi.faktur) }}</b></span></p>
          <div class="overflow-x-auto">
            <table class="w-full text-sm">
              <thead><tr class="text-left text-xs text-slate-500"><th class="py-1.5 pr-2">Cara hitung</th><th class="py-1.5 pr-2">Pembulatan</th><th class="py-1.5 pr-2 text-right">DPP</th><th class="py-1.5 text-right">PPN</th></tr></thead>
              <tbody>
                <tr v-for="v in ppn.varian" :key="v.metode + v.mode" :class="['border-t border-slate-100 dark:border-slate-800', cocok(v.ppn) && 'bg-amber-50 dark:bg-amber-950/30']">
                  <td class="py-1.5 pr-2">{{ LABEL_METODE[v.metode] }}</td><td class="py-1.5 pr-2">{{ MODE_BULAT[v.mode].label }}</td>
                  <td class="angka py-1.5 pr-2 text-right">{{ rupiah(v.dpp) }}</td>
                  <td class="angka py-1.5 text-right font-semibold">{{ rupiah(v.ppn) }}<span v-if="cocok(v.ppn)" class="ml-1 lencana bg-amber-200 text-amber-900">{{ sumberCocok(v.ppn) }}</span></td>
                </tr>
                <tr v-for="v in ppn.perBarang || []" :key="'b' + v.mode" :class="['border-t border-slate-100 dark:border-slate-800', cocok(v.ppn) && 'bg-amber-50 dark:bg-amber-950/30']">
                  <td class="py-1.5 pr-2">Per barang lalu dijumlah</td><td class="py-1.5 pr-2">{{ MODE_BULAT[v.mode].label }}</td><td class="angka py-1.5 pr-2 text-right text-slate-400">{{ rupiah(v.jumlah) }}</td>
                  <td class="angka py-1.5 text-right font-semibold">{{ rupiah(v.ppn) }}<span v-if="cocok(v.ppn)" class="ml-1 lencana bg-amber-200 text-amber-900">{{ sumberCocok(v.ppn) }}</span></td>
                </tr>
              </tbody>
            </table>
          </div>
          <ul class="space-y-1.5 text-xs text-slate-500">
            <li class="flex gap-2"><Ikon nama="Info" :ukuran="14" class="mt-px shrink-0 text-biru" /> Selisih Rp1–beberapa rupiah antara SIPLah dan SIMAKDA biasanya karena cara pembulatan atau karena PPN dihitung per barang. Isi angka keduanya untuk melihat cara hitung mana yang dipakai.</li>
            <li class="flex gap-2"><Ikon nama="Info" :ukuran="14" class="mt-px shrink-0 text-biru" /> Bendahara tidak memungut PPN bila pembayaran (DPP) ≤ {{ rupiah(A.batas.ppn_instansi) }} dan tidak dipecah. Belanja SIPLah: PPN dipungut mitra.</li>
          </ul>
        </template>

        <template v-else-if="jenis === 'pph21'">
          <dl class="grid grid-cols-3 gap-2 text-sm">
            <div class="rounded-xl bg-slate-50 p-3 dark:bg-slate-800/60"><dt class="text-xs text-slate-500">Bruto</dt><dd class="angka font-bold">{{ rupiah(pph21.bruto) }}</dd></div>
            <div class="rounded-xl bg-amber-50 p-3 dark:bg-amber-950/40"><dt class="text-xs text-slate-500">PPh 21</dt><dd class="angka text-lg font-bold text-amber-700 dark:text-amber-300">{{ rupiah(pph21.nilai) }}</dd></div>
            <div class="rounded-xl bg-slate-50 p-3 dark:bg-slate-800/60"><dt class="text-xs text-slate-500">Diterima bersih</dt><dd class="angka font-bold text-emerald-600">{{ rupiah(pph21.bersih) }}</dd></div>
          </dl>
          <p class="text-sm">Tarif efektif <b class="angka">{{ pct(pph21.tarif) }}</b> — {{ pph21.alasan }}.</p>
          <p class="text-xs text-slate-500">Dasar: {{ KATEGORI_PPH21[p21.kategori].dasar }}</p>
        </template>

        <template v-else>
          <template v-for="(x, i) in [jenis === 'pph23' ? pph23 : jenis === 'pph42' ? pph42 : lain]" :key="i">
            <dl class="grid grid-cols-3 gap-2 text-sm">
              <div class="rounded-xl bg-slate-50 p-3 dark:bg-slate-800/60"><dt class="text-xs text-slate-500">Dasar (tanpa PPN)</dt><dd class="angka font-bold">{{ rupiah(x.dpp) }}</dd></div>
              <div class="rounded-xl bg-slate-50 p-3 dark:bg-slate-800/60"><dt class="text-xs text-slate-500">Tarif</dt><dd class="angka font-bold">{{ pct(x.tarif) }}</dd></div>
              <div class="rounded-xl bg-amber-50 p-3 dark:bg-amber-950/40"><dt class="text-xs text-slate-500">Pajak</dt><dd class="angka text-lg font-bold text-amber-700 dark:text-amber-300">{{ rupiah(x.pajak) }}</dd></div>
            </dl>
            <p v-if="x.bersih != null" class="text-sm">Dibayarkan ke penyedia <b class="angka">{{ rupiah(x.bersih) }}</b>.</p>
            <p class="text-xs text-slate-500">Dasar: {{ x.dasar }}</p>
          </template>
        </template>
      </section>
    </div>
  </div>
</template>
