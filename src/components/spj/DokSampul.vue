<script setup>
// Sampul SPJ / kwitansi besar format sekolah (mengikuti sheet "Sampul" Jurnal Dana BOS):
// pita kiri bertuliskan instansi (tegak), KWITANSI, kode rekening, lunas tanggal, nomor buku kas (BNU ARKAS),
// banyaknya uang (kotak), untuk pembayaran "Pengembangan <SNP>, yaitu: …", tanda tangan KS, Bendahara, penerima.
import { computed } from 'vue'
import { rupiah, terbilang, tanggalPanjang } from '@/utils/format'
import { NAMA_KODE_ARKAS, KOMPONEN_ARKAS } from '@/config/kodeArkas'
import { teksSumberDana, penerimaKwitansi, snpKomponen } from '@/utils/belanja'
import { formatNip } from '@/utils/validasi'

const props = defineProps({
  b: { type: Object, required: true }, k: { type: Object, required: true },
  grup: { type: Object, required: true }, // { bnu, baris: [{ uraian, kode_kegiatan, kode_rekening, jumlah }] }
  namaKeg: { type: Function, default: () => '' },
})
// Biaya admin transfer ikut dijumlah di sampul (terbayar sekali saat transfer CMS)
const admin = computed(() => props.grup.admin || 0)
const ongkir = computed(() => props.grup.ongkir || 0)
const total = computed(() => props.grup.baris.reduce((s, x) => s + x.jumlah, 0) + ongkir.value + admin.value)
// Nomor Kode Rekening (Pengaturan → Cetak): kode rekening belanja RKAS (bawaan), kegiatan / rekening, kode kegiatan (program.komponen.kegiatan),
// atau format SNP Jurnal lama "1.<nomor SNP>" (mis. 1.5 = Sarana dan Prasarana)
const kodeSatu = (x) => {
  const snpNo = Number(String(x.kode_kegiatan || '').split('.')[0]) || ''
  switch (props.k.kodeSampul) {
    case 'kegiatan_rekening': return `${x.kode_kegiatan} / ${x.kode_rekening}`
    case 'kegiatan': return x.kode_kegiatan
    case 'snp': return snpNo ? `1.${snpNo}` : (props.b.kode_asli || '')
    default: return x.kode_rekening || props.b.kode_asli || ''
  }
}
const kode = computed(() => [...new Set(props.grup.baris.map(kodeSatu).filter(Boolean))])
// Daftar dijadikan kalimat agar sampul tetap satu halaman: "A, B, dan C"
const kalimat = (d) => (d.length < 2 ? d.join('') : d.length === 2 ? d.join(' dan ') : `${d.slice(0, -1).join(', ')}, dan ${d[d.length - 1]}`)
const kodeTeks = computed(() => kalimat(kode.value))
const tglLunas = computed(() => props.b.tgl_lunas || props.b.tgl_kwitansi)
const tglNota = computed(() => props.b.tgl_invoice || props.b.tgl_terima || props.b.tgl_kegiatan || props.b.tgl_kwitansi || props.b.tgl_lunas)
const snp = computed(() => {
  const nama = [...new Set(props.grup.baris.map((x) => { const s = String(x.kode_kegiatan || '').split('.')[0]; return NAMA_KODE_ARKAS[s] || props.namaKeg(s) || '' }).filter(Boolean))]
  return nama.length ? `Pengembangan ${nama.join(' dan ')}` : ''
})
// Gelombang 3 (no. 34): standar SNP, komponen BOSP, sumber dana & tahap tampil di sampul (saran Dinas Pendidikan)
const kodeKeg = computed(() => [...new Set(props.grup.baris.map((x) => String(x.kode_kegiatan || '')))].filter(Boolean))
const sumberTeks = computed(() => teksSumberDana(props.b))
const sk = computed(() => snpKomponen(props.b, kodeKeg.value.length ? kodeKeg.value : null))
const snpTeks = computed(() => sk.value.snp.split('; ').filter(Boolean))
const komponenTeks = computed(() => sk.value.komponen.split('; ').filter(Boolean))
const pembayaranTeks = computed(() => {
  const d = pembayaran.value
  const isi = d.length > 1 ? d.map((t, i) => `${i + 1}) ${t}`).join('; ') : d[0] || ''
  const tambah = [ongkir.value && `biaya pengiriman Rp ${rupiah(ongkir.value, { tanpaRp: true })},-`, admin.value && `biaya admin transfer bank Rp ${rupiah(admin.value, { tanpaRp: true })},-`].filter(Boolean)
  return `${snp.value ? `${snp.value}, yaitu: ` : ''}${isi}${tambah.length ? `, termasuk ${tambah.join(' dan ')}` : ''}`
})
const pembayaran = computed(() => {
  // Satu transaksi (meski beberapa rekening) = satu nama pekerjaan; BNU gabungan beberapa transaksi = daftar nama
  const nama = [...new Set(props.grup.baris.map((x) => x.uraian).filter(Boolean))]
  return nama.length > 1 ? nama : [props.b.uraian_pembayaran || props.b.nama_pekerjaan]
})
// "Dua juta tujuh ratus ribu rupiah" → "Dua Juta Tujuh Ratus Ribu Rupiah"
const uang = computed(() => terbilang(total.value).replace(/\b\w/g, (h) => h.toUpperCase()))
const sekolahPendek = computed(() => props.k.sekolah.nama.replace(/^UPT\s+SPF\s+/i, ''))
// Nama huruf kapital, gelar tetap sesuai pedoman penulisan (mis. S.Pd., M.Pd.) — bukan S.PD.
const besar = (p) => {
  const n = String(p?.nama || '')
  const i = n.indexOf(',')
  return i > 0 ? n.slice(0, i).toUpperCase() + n.slice(i) : n.toUpperCase()
}
const ks = computed(() => props.k.ks(tglLunas.value))
const bend = computed(() => props.k.bendahara(tglLunas.value))
const penerima = computed(() => {
  // Perantara (belanja maupun honor) menandatangani sebagai penerima dana BOSP
  if (props.k.perantara) return { nama: props.k.perantara.nama, sub: props.k.perantara.nip ? `NIP. ${formatNip(props.k.perantara.nip)}` : props.k.perantara.jabatan }
  if (props.b.jenis !== 'honor') return { nama: props.k.penyedia.nama, sub: '' }
  const x = penerimaKwitansi(props.b)
  return { nama: x.nama, sub: x.sub || (x.nip ? `NIP. ${formatNip(x.nip)}` : '') }
})
</script>

<template>
  <table class="sampul">
    <tr>
      <td class="pita">
        <div class="pita-teks">PEMERINTAH KOTA MAKASSAR<br />BENDAHARA DANA BOS {{ sekolahPendek.toUpperCase() }}</div>
      </td>
      <td class="isi">
        <div class="judul-sampul">SPJ BOSP TAHUN {{ b.tahun || String(tglLunas || '').slice(0, 4) }}</div>
        <table class="isian lebar">
          <tr><td class="lb">Nomor Kode Rekening</td><td class="tt">:</td><td>{{ kodeTeks }}</td></tr>
          <tr><td class="lb">Lunas Tanggal</td><td class="tt">:</td><td>{{ tanggalPanjang(tglLunas) }}</td></tr>
          <tr><td class="lb">Nomor Buku Kas</td><td class="tt">:</td><td>{{ grup.bnu }}</td></tr>
          <tr><td class="lb">Standar (SNP)</td><td class="tt">:</td><td><template v-for="(x, i) in snpTeks" :key="x">{{ x }}<br v-if="i < snpTeks.length - 1" /></template><template v-if="!snpTeks.length">—</template></td></tr>
          <tr><td class="lb">Komponen BOSP</td><td class="tt">:</td><td><template v-for="(x, i) in komponenTeks" :key="x">{{ x }}<br v-if="i < komponenTeks.length - 1" /></template><template v-if="!komponenTeks.length">—</template></td></tr>
          <tr><td class="lb">Sumber Dana</td><td class="tt">:</td><td>{{ sumberTeks }}</td></tr>
          <tr><td class="lb">Sudah Terima Dari</td><td class="tt">:</td><td>Bendahara BOSP {{ k.sekolah.nama }}</td></tr>
          <tr class="jarak"><td class="lb" style="vertical-align: middle">Banyaknya Uang</td><td class="tt" style="vertical-align: middle">:</td><td><div class="kotak-uang miring">{{ uang }}</div></td></tr>
          <tr class="jarak"><td class="lb">Untuk Pembayaran</td><td class="tt">:</td>
            <td style="text-align: justify">{{ pembayaranTeks }}</td>
          </tr>
        </table>

        <div class="blok-ttd" style="margin-top: 1.4cm">
          <div>Setuju Dibayar:</div>
          <div>Kepala {{ sekolahPendek }}</div>
          <div>Kota Makassar</div>
          <div class="ruang-ttd"><img v-if="k.pakaiGambar && ks.ttd" :src="ks.ttd" alt="" /></div>
          <div class="tebal nama-ttd">{{ besar(ks) }}</div>
          <div v-if="ks.pangkat">Pangkat: {{ ks.pangkat }}</div>
          <div v-if="ks.nip">NIP. {{ formatNip(ks.nip) }}</div>
        </div>

        <table class="dua-ttd">
          <tr>
            <td class="blok-ttd">
              <div>Bendahara BOSP</div>
              <div>{{ sekolahPendek }}</div>
              <div>Kota Makassar</div>
              <div class="ruang-ttd"><img v-if="k.pakaiGambar && bend.ttd" :src="bend.ttd" alt="" /></div>
              <div class="tebal nama-ttd">{{ besar(bend) }}</div>
              <div v-if="bend.nip">NIP. {{ formatNip(bend.nip) }}</div>
            </td>
            <td>
              <div>{{ k.sekolah.kota }}, {{ tanggalPanjang(tglNota) }}</div>
              <div>Yang Menerima,</div>
              <div>&nbsp;</div>
              <div class="ruang-ttd"><span v-if="b.jenis !== 'honor' && total > 5000000" class="meterai" style="position: absolute; left: 0; top: 0.3cm">Meterai<br />Rp 10.000</span></div>
              <div class="tebal nama-ttd">{{ besar(penerima) }}</div>
              <div v-if="penerima.sub">{{ penerima.sub }}</div>
            </td>
          </tr>
        </table>

        <table class="terbilang-rp">
          <tr><td style="padding-right: 0.3cm">Terbilang Rp.</td><td><div class="kotak-rp tebal">{{ rupiah(total, { tanpaRp: true }) }},00</div></td></tr>
        </table>
      </td>
    </tr>
  </table>
</template>

<style scoped>
.sampul { width: 100%; height: 25cm; border-collapse: collapse; margin-top: 1cm; }
.pita { width: 2.4cm; border: 2px solid #000; position: relative; padding: 0; }
.pita-teks {
  position: absolute; left: 50%; top: 50%; width: 25cm; transform: translate(-50%, -50%) rotate(-90deg);
  text-align: center; font-weight: bold; font-size: 1.55em; line-height: 1.15; white-space: nowrap; letter-spacing: 0.01em;
}
.isi { vertical-align: top; padding: 0.3cm 0 0 0.6cm; }
.judul-sampul { text-align: center; font-weight: bold; font-size: 1.5em; margin: 0.2cm 0 0.7cm; }
.lebar { width: 100%; }
.lebar td { padding: 3px 3px; }
.lebar .lb { width: 4.2cm; }
.jarak td { padding-top: 0.35cm; }
.kotak-uang { border: 1px solid #000; padding: 0.3cm 0.2cm; }
/* Blok tanda tangan digeser ke kanan: ruang untuk stempel di sisi kiri tanda tangan */
.blok-ttd { padding-left: 1.6cm; }
.ruang-ttd { height: 2.1cm; position: relative; }
.ruang-ttd img { position: absolute; left: 0; top: 0.1cm; height: 1.9cm; object-fit: contain; }
.dua-ttd { width: 100%; table-layout: fixed; border-collapse: collapse; margin-top: 1cm; }
.dua-ttd td { vertical-align: top; width: 50%; }
.dua-ttd td + td { padding-left: 1.2cm; }
.terbilang-rp { margin-top: 1cm; border-collapse: collapse; }
.terbilang-rp td { vertical-align: middle; }
.kotak-rp { border: 1px solid #000; background: #f1f1f1; padding: 0.3cm 0.25cm; min-width: 4.4cm; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
</style>
