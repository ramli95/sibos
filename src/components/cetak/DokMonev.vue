<script setup>
// Lembar Instrumen Monitoring & Evaluasi Dana BOSP (gabungan format Disdik Kota Makassar 2024, 2025 & KKP 2026),
// terisi otomatis dari SIBOS. F4, Times New Roman. Tanda tangan: Kepala Sekolah & Bendahara, Tim Monitoring Dinas.
import { computed } from 'vue'
import { KATEGORI_PTK, STATUS_PTK, SARPRAS, KELENGKAPAN, PERIKSA, CATATAN } from '@/config/monev'
import { rupiah, tanggalPanjang, NAMA_BULAN } from '@/utils/format'
import { formatNip } from '@/utils/validasi'

const props = defineProps({ f: { type: Object, required: true }, h: { type: Object, required: true }, profil: { type: Object, required: true }, pejabat: { type: Function, required: true } })
const ks = computed(() => props.pejabat('kepala_sekolah', props.f.tanggal) || {})
const bdh = computed(() => props.pejabat('bendahara_bosp', props.f.tanggal) || {})
const nm = (p) => (p?.nama ? p.nama + (p.gelar ? ', ' + p.gelar : '') : '……………………………')
const r = (n) => rupiah(n || 0, { tanpaRp: true })
const romawi = computed(() => (props.f.tahap === 1 ? 'I' : 'II'))
const J = (k) => props.f.jawab?.[k] || {}
const cek = (k, v) => (J(k).jawab === v ? '✓' : '')
const sarpras = (k) => props.f.sarpras_ubah?.[k] ?? props.h.sarpras[k] ?? 0
const tim = computed(() => { const t = (props.f.tim || []).filter((x) => x.nama); return t.length ? t : Array.from({ length: 4 }, () => ({})) })
const kinerja = computed(() => !!props.f.aspek?.kinerja)
const siswaJml = (k) => (Number(props.f.siswa?.[k]?.l) || 0) + (Number(props.f.siswa?.[k]?.p) || 0)
const P = computed(() => props.f.profil || {})
// Nomor urut lanjut antar kelompok daftar periksa
const awal = PERIKSA.map((_, i) => PERIKSA.slice(0, i).reduce((n, g) => n + g.butir.length, 0))
</script>

<template>
  <div class="monev">
    <div class="kepala">
      <div>PEMERINTAH KOTA {{ (profil.kota || 'Makassar').toUpperCase() }}</div>
      <div class="tebal">DINAS PENDIDIKAN</div>
      <div class="judul-utama">INSTRUMEN MONITORING DAN EVALUASI<br />DANA BANTUAN OPERASIONAL SATUAN PENDIDIKAN (BOSP)</div>
      <div class="tebal">TAHAP {{ romawi }} TAHUN ANGGARAN {{ f.tahun }}</div>
    </div>

    <h3>I. IDENTITAS SATUAN PENDIDIKAN</h3>
    <table class="id">
      <tr><td class="l">Nama Satuan Pendidikan</td><td class="t">:</td><td>{{ profil.nama_arkas || profil.nama_dokumen }}</td></tr>
      <tr><td class="l">NPSN</td><td class="t">:</td><td>{{ profil.npsn }}</td></tr>
      <tr><td class="l">Alamat / Kecamatan</td><td class="t">:</td><td>{{ profil.alamat }} / Kec. {{ profil.kecamatan }}</td></tr>
      <tr><td class="l">Kepala Sekolah / NIP</td><td class="t">:</td><td>{{ nm(ks) }}<template v-if="ks.nip"> / {{ formatNip(ks.nip) }}</template></td></tr>
      <tr><td class="l">Status / No. HP Kepala Sekolah</td><td class="t">:</td><td>{{ P.ks_status || '-' }} / {{ P.ks_hp || '-' }}</td></tr>
      <tr><td class="l">TMT Kepala Sekolah / di sekolah ini</td><td class="t">:</td><td>{{ P.ks_tmt ? tanggalPanjang(P.ks_tmt) : '-' }} / {{ P.ks_tmt_sekolah ? tanggalPanjang(P.ks_tmt_sekolah) : '-' }}</td></tr>
      <tr><td class="l">Bendahara BOSP / NIP</td><td class="t">:</td><td>{{ nm(bdh) }}<template v-if="bdh.nip"> / {{ formatNip(bdh.nip) }}</template></td></tr>
      <tr><td class="l">Aspek</td><td class="t">:</td><td>{{ ['BOSP Reguler', kinerja && 'BOSP Kinerja'].filter(Boolean).join(' dan ') }}</td></tr>
      <tr><td class="l">Tanggal Monitoring / No. Surat Tugas</td><td class="t">:</td><td>{{ f.tanggal ? tanggalPanjang(f.tanggal) : '……………' }} / {{ f.surat_tugas || '……………' }}</td></tr>
    </table>

    <h3>II. PROFIL SEKOLAH</h3>
    <table class="id">
      <tr><td class="l">No. Sertifikat Tanah</td><td class="t">:</td><td>{{ P.sertifikat_tanah || '-' }}</td></tr>
      <tr><td class="l">Luas Tanah / Bangunan</td><td class="t">:</td><td>{{ P.luas_tanah || '…' }} m² / {{ P.luas_bangunan || '…' }} m²</td></tr>
      <tr><td class="l">Jumlah Lantai / Status Tanah</td><td class="t">:</td><td>{{ P.lantai || '-' }} / {{ P.status_tanah || 'Milik Pemda' }}</td></tr>
      <tr><td class="l">Akreditasi Sekolah</td><td class="t">:</td><td>{{ P.akreditasi || '-' }}</td></tr>
      <tr><td class="l">Rehab Sekolah</td><td class="t">:</td><td>{{ P.rehab || 'Tidak ada' }}<template v-if="P.tahun_rehab"> (tahun {{ P.tahun_rehab }})</template></td></tr>
      <tr><td class="l">Izin Operasional (No. / Berlaku s.d.)</td><td class="t">:</td><td>{{ P.izin_nomor || '-' }} / {{ P.izin_berlaku ? tanggalPanjang(P.izin_berlaku) : '-' }}</td></tr>
      <tr><td class="l">Kurikulum</td><td class="t">:</td><td>{{ P.kurikulum || 'Kurikulum Merdeka (Kelas VII, VIII, IX)' }}</td></tr>
      <tr><td class="l">Regrouping</td><td class="t">:</td><td>{{ P.regrouping === 'ya' ? 'Ya' : 'Tidak' }}</td></tr>
    </table>
    <table class="tb">
      <thead><tr><th>Uraian</th><th>Kelas VII</th><th>Kelas VIII</th><th>Kelas IX</th><th>Jumlah</th></tr></thead>
      <tbody>
        <tr><td>Rombongan Belajar</td><td v-for="k in ['vii', 'viii', 'ix']" :key="k" class="c">{{ f.rombel?.[k] || 0 }}</td><td class="c b">{{ ['vii', 'viii', 'ix'].reduce((s, k) => s + (Number(f.rombel?.[k]) || 0), 0) }}</td></tr>
        <tr><td>Siswa Laki-laki</td><td v-for="k in ['vii', 'viii', 'ix']" :key="k" class="c">{{ f.siswa?.[k]?.l || 0 }}</td><td class="c b">{{ ['vii', 'viii', 'ix'].reduce((s, k) => s + (Number(f.siswa?.[k]?.l) || 0), 0) }}</td></tr>
        <tr><td>Siswa Perempuan</td><td v-for="k in ['vii', 'viii', 'ix']" :key="k" class="c">{{ f.siswa?.[k]?.p || 0 }}</td><td class="c b">{{ ['vii', 'viii', 'ix'].reduce((s, k) => s + (Number(f.siswa?.[k]?.p) || 0), 0) }}</td></tr>
        <tr class="b"><td>Jumlah Siswa</td><td v-for="k in ['vii', 'viii', 'ix']" :key="k" class="c">{{ siswaJml(k) }}</td><td class="c">{{ ['vii', 'viii', 'ix'].reduce((s, k) => s + siswaJml(k), 0) }}</td></tr>
      </tbody>
    </table>

    <h3>III. PENDIDIK DAN TENAGA KEPENDIDIKAN</h3>
    <table class="tb">
      <thead><tr><th style="width: 0.8cm">No</th><th>PTK</th><th v-for="s in STATUS_PTK" :key="s.kunci" style="width: 2.2cm">{{ s.nama }}</th><th style="width: 1.8cm">Jumlah</th></tr></thead>
      <tbody>
        <tr v-for="(k, i) in KATEGORI_PTK" :key="k.kunci"><td class="c">{{ i + 1 }}</td><td>{{ k.nama }}</td><td v-for="s in STATUS_PTK" :key="s.kunci" class="c">{{ h.ptk.tabel[k.kunci][s.kunci] || '-' }}</td><td class="c b">{{ h.ptk.tabel[k.kunci].jumlah }}</td></tr>
        <tr class="b"><td colspan="2" class="c">Jumlah</td><td v-for="s in STATUS_PTK" :key="s.kunci" class="c">{{ h.ptk.total[s.kunci] }}</td><td class="c">{{ h.ptk.total.jumlah }}</td></tr>
      </tbody>
    </table>
    <p class="kecil">Guru (termasuk Kepala Sekolah & Wakasek): PNS {{ h.ptk.guru.pns.n }} orang (L {{ h.ptk.guru.pns.L }}, P {{ h.ptk.guru.pns.P }}); PPPK {{ h.ptk.guru.pppk.n }} orang (L {{ h.ptk.guru.pppk.L }}, P {{ h.ptk.guru.pppk.P }}); Honorer {{ h.ptk.guru.honor.n }} orang (L {{ h.ptk.guru.honor.L }}, P {{ h.ptk.guru.honor.P }}).</p>

    <h3>IV. SARANA DAN PRASARANA</h3>
    <table class="tb dua">
      <thead><tr><th style="width: 0.8cm">No</th><th>Sarana dan Prasarana</th><th style="width: 2cm">Jumlah</th><th style="width: 0.8cm">No</th><th>Sarana dan Prasarana</th><th style="width: 2cm">Jumlah</th></tr></thead>
      <tbody>
        <tr v-for="i in Math.ceil(SARPRAS.length / 2)" :key="i">
          <td class="c">{{ i }}</td><td>{{ SARPRAS[i - 1].nama }}</td><td class="c">{{ sarpras(SARPRAS[i - 1].kunci) }}</td>
          <template v-if="SARPRAS[i - 1 + Math.ceil(SARPRAS.length / 2)]"><td class="c">{{ i + Math.ceil(SARPRAS.length / 2) }}</td><td>{{ SARPRAS[i - 1 + Math.ceil(SARPRAS.length / 2)].nama }}</td><td class="c">{{ sarpras(SARPRAS[i - 1 + Math.ceil(SARPRAS.length / 2)].kunci) }}</td></template>
          <template v-else><td /><td /><td /></template>
        </tr>
      </tbody>
    </table>

    <h3>V. PENYALURAN DANA DAN RINGKASAN KEUANGAN</h3>
    <table class="id">
      <tr><td class="l">Bank / Nomor Rekening BOSP</td><td class="t">:</td><td>{{ f.bank || '-' }} / {{ f.no_rekening || '-' }}</td></tr>
    </table>
    <table class="tb">
      <thead><tr><th style="width: 0.8cm">No</th><th>Penerimaan</th><th style="width: 4.5cm">Jumlah (Rp)</th></tr></thead>
      <tbody>
        <tr><td class="c">1</td><td>Sisa dana tahun sebelumnya (saldo awal)</td><td class="k">{{ r(h.saldoAwal) }}</td></tr>
        <tr><td class="c">2</td><td>BOSP Reguler Tahap I</td><td class="k">{{ r(h.terimaI) }}</td></tr>
        <tr><td class="c">3</td><td>BOSP Reguler Tahap II</td><td class="k">{{ r(h.terimaII) }}</td></tr>
        <tr v-if="kinerja"><td class="c">4</td><td>BOSP Kinerja</td><td class="k">{{ r(f.kinerja_nilai) }}</td></tr>
        <tr class="b"><td colspan="2" class="c">JUMLAH</td><td class="k">{{ r(h.saldoAwal + h.terimaI + h.terimaII + (kinerja ? Number(f.kinerja_nilai) || 0 : 0)) }}</td></tr>
      </tbody>
    </table>
    <p class="sub-j">Ringkasan keuangan periode {{ tanggalPanjang(h.keuangan.awal) }} s.d. {{ tanggalPanjang(h.keuangan.akhir) }}</p>
    <table class="tb">
      <tbody>
        <tr><td>Saldo awal periode</td><td class="k" style="width: 4.5cm">{{ r(h.keuangan.saldoAwal) }}</td></tr>
        <tr><td>Penerimaan Dana BOSP Tahap {{ romawi }}</td><td class="k">{{ r(h.keuangan.terima) }}</td></tr>
        <tr class="b"><td>Total dana tersedia</td><td class="k">{{ r(h.keuangan.tersedia) }}</td></tr>
        <tr><td>Total realisasi belanja (BKU)</td><td class="k">{{ r(h.keuangan.realisasi) }}</td></tr>
        <tr class="b"><td>Saldo akhir menurut BKU</td><td class="k">{{ r(h.keuangan.saldoBku) }}</td></tr>
        <tr><td>Saldo akhir menurut rekening koran</td><td class="k">{{ f.saldo_koran !== '' && f.saldo_koran != null ? r(f.saldo_koran) : '' }}</td></tr>
        <tr><td>Saldo kas tunai (cash opname)</td><td class="k">{{ r(h.keuangan.saldoTunai) }}</td></tr>
        <tr><td>Selisih (bila ada){{ f.ket_selisih ? ' — ' + f.ket_selisih : '' }}</td><td class="k">{{ f.saldo_koran !== '' && f.saldo_koran != null ? r(h.keuangan.saldoBank - Number(f.saldo_koran)) : '' }}</td></tr>
      </tbody>
    </table>

    <h3>VI. REALISASI PENGGUNAAN DANA BOSP PER BULAN</h3>
    <table class="tb kecil">
      <thead>
        <tr><th rowspan="2" style="width: 0.8cm">No</th><th rowspan="2">Bulan</th><th :colspan="h.jenisAda.filter((j) => j.kunci === 'pegawai' || j.kunci === 'barjas').length">Belanja Operasi</th><th :colspan="h.jenisAda.filter((j) => j.kunci !== 'pegawai' && j.kunci !== 'barjas').length">Belanja Modal</th><th rowspan="2" style="width: 2.8cm">Jumlah</th></tr>
        <tr><th v-for="j in h.jenisAda" :key="j.kunci" style="width: 2.6cm">{{ j.nama.replace('Belanja Modal ', '').replace('Belanja ', '') }}</th></tr>
      </thead>
      <tbody>
        <tr v-for="(x, i) in h.bulanan" :key="x.bulan"><td class="c">{{ i + 1 }}</td><td>{{ NAMA_BULAN[x.bulan] }}</td><td v-for="j in h.jenisAda" :key="j.kunci" class="k">{{ x[j.kunci] ? r(x[j.kunci]) : '-' }}</td><td class="k b">{{ r(x.jumlah) }}</td></tr>
        <tr class="b"><td colspan="2" class="c">JUMLAH</td><td v-for="j in h.jenisAda" :key="j.kunci" class="k">{{ r(h.bulanan.reduce((s, x) => s + x[j.kunci], 0)) }}</td><td class="k">{{ r(h.bulanan.reduce((s, x) => s + x.jumlah, 0)) }}</td></tr>
      </tbody>
    </table>

    <h3>VII. REKAPITULASI PENGGUNAAN DANA BOSP PER KOMPONEN</h3>
    <table class="tb kecil">
      <thead><tr><th style="width: 0.8cm">No</th><th>Komponen</th><th style="width: 3.2cm">Tahap I</th><th style="width: 3.2cm">Tahap II</th><th style="width: 3.2cm">Jumlah</th></tr></thead>
      <tbody>
        <tr v-for="(k, i) in h.komponen" :key="k.kode"><td class="c">{{ i + 1 }}</td><td>{{ k.nama }}</td><td class="k">{{ k.tahap1 ? r(k.tahap1) : '-' }}</td><td class="k">{{ k.tahap2 ? r(k.tahap2) : '-' }}</td><td class="k b">{{ r(k.tahap1 + k.tahap2) }}</td></tr>
        <tr class="b"><td colspan="2" class="c">JUMLAH</td><td class="k">{{ r(h.komponen.reduce((s, k) => s + k.tahap1, 0)) }}</td><td class="k">{{ r(h.komponen.reduce((s, k) => s + k.tahap2, 0)) }}</td><td class="k">{{ r(h.komponen.reduce((s, k) => s + k.tahap1 + k.tahap2, 0)) }}</td></tr>
      </tbody>
    </table>

    <h3>VIII. REKAPITULASI PEMUNGUTAN DAN PENYETORAN PAJAK</h3>
    <table class="tb">
      <tbody>
        <tr><td>a. Total pajak dipungut/dipotong tahun {{ f.tahun }}</td><td class="k" style="width: 4.5cm">{{ r(h.pajak.total) }}</td></tr>
        <tr><td>b. Pajak yang belum disetor (utang pajak)</td><td class="k">{{ r(h.pajak.terutang) }}</td></tr>
        <tr><td>c. Pembayaran utang pajak {{ f.tahun - 1 }} yang dibayarkan pada tahun {{ f.tahun }}</td><td class="k">{{ f.utang_lalu ? r(f.utang_lalu) : '-' }}</td></tr>
        <tr><td colspan="2" class="b">d. Realisasi penyetoran pajak {{ f.tahun }}</td></tr>
        <tr v-for="x in h.pajak.perBulan" :key="x.bulan"><td style="padding-left: 0.6cm">{{ NAMA_BULAN[x.bulan] }}</td><td class="k">{{ x.nilai ? r(x.nilai) : '-' }}</td></tr>
      </tbody>
    </table>

    <h3>IX. KELENGKAPAN DOKUMEN PELAPORAN</h3>
    <table class="tb">
      <thead><tr><th style="width: 0.8cm">No</th><th>Uraian</th><th style="width: 1.2cm">Ada</th><th style="width: 1.2cm">Tidak Ada</th><th style="width: 5cm">Keterangan</th></tr></thead>
      <tbody><tr v-for="(x, i) in KELENGKAPAN" :key="x.kode"><td class="c">{{ i + 1 }}</td><td>{{ x.teks }}</td><td class="c b">{{ cek(x.kode, 'ada') }}</td><td class="c b">{{ cek(x.kode, 'tidak') }}</td><td class="kecil">{{ J(x.kode).ket || '' }}</td></tr></tbody>
    </table>

    <h3>X. DAFTAR PERIKSA (WAWANCARA & KERTAS KERJA PEMERIKSAAN)</h3>
    <table class="tb">
      <thead><tr><th style="width: 0.8cm">No</th><th>Aspek yang Diperiksa</th><th style="width: 1.2cm">Ya</th><th style="width: 1.2cm">Tidak</th><th style="width: 5cm">Keterangan / Temuan</th></tr></thead>
      <tbody>
        <template v-for="(g, gi) in PERIKSA" :key="g.kunci">
          <tr class="grup"><td colspan="5">{{ g.judul }}</td></tr>
          <tr v-for="(x, j) in g.butir" :key="x.kode"><td class="c">{{ awal[gi] + j + 1 }}</td><td>{{ x.teks }}</td><td class="c b">{{ cek(x.kode, 'ya') }}</td><td class="c b">{{ cek(x.kode, 'tidak') }}</td><td class="kecil">{{ J(x.kode).ket || '' }}</td></tr>
        </template>
      </tbody>
    </table>

    <h3>XI. CATATAN HASIL PEMANTAUAN DAN EVALUASI</h3>
    <template v-for="(c, i) in CATATAN.filter((x) => !x.kinerja || kinerja)" :key="c.kunci">
      <p class="b" style="margin-top: 0.15cm">{{ 'abcdef'[i] }}. {{ c.judul }}:</p>
      <div class="catatan">{{ f.catatan?.[c.kunci] || '' }}</div>
    </template>

    <div class="ttd">
      <p class="kanan-tgl">{{ profil.kota || 'Makassar' }}, {{ f.tanggal ? tanggalPanjang(f.tanggal) : '……………… ' + f.tahun }}</p>
      <table class="ttd-tb">
        <tr>
          <td>Mengetahui dan menyetujui,<br />Kepala Sekolah<div class="ruang" /><b class="u">{{ nm(ks) }}</b><br />NIP {{ ks.nip ? formatNip(ks.nip) : '……………' }}
            <div style="margin-top: 0.5cm">Bendahara BOSP<div class="ruang" /><b class="u">{{ nm(bdh) }}</b><br />NIP {{ bdh.nip ? formatNip(bdh.nip) : '……………' }}</div></td>
          <td>Tim Monitoring/Verifikasi<br />Dinas Pendidikan Kota {{ profil.kota || 'Makassar' }}
            <ol class="tim"><li v-for="(t, i) in tim" :key="i">{{ t.nama || '……………………………' }}<template v-if="t.peran"> ({{ t.peran }})</template><span class="garis">……………………</span></li></ol></td>
        </tr>
      </table>
    </div>
  </div>
</template>

<style scoped>
.monev { color: #000; font-size: 11pt; line-height: 1.25; }
.kepala { text-align: center; margin-bottom: 0.3cm; border-bottom: 2px solid #000; padding-bottom: 0.2cm; }
.judul-utama { font-weight: bold; font-size: 12.5pt; margin: 0.15cm 0; }
.tebal, .b { font-weight: bold; }
h3 { font-size: 11pt; font-weight: bold; margin: 0.35cm 0 0.1cm; break-after: avoid; }
.sub-j { font-weight: bold; margin: 0.15cm 0 0.05cm; }
.id { border-collapse: collapse; margin-left: 0.3cm; }
.id td { padding: 0.5px 4px 0.5px 0; vertical-align: top; }
.id .l { width: 6.2cm; } .id .t { width: 0.3cm; }
.tb { width: 100%; border-collapse: collapse; margin: 0.1cm 0; }
.tb th, .tb td { border: 0.75pt solid #000; padding: 2px 4px; vertical-align: top; }
.tb th { background: #eee; text-align: center; font-weight: bold; vertical-align: middle; }
.tb tr { break-inside: avoid; }
.tb .grup td { background: #f3f3f3; font-weight: bold; }
.c { text-align: center; } .k { text-align: right; white-space: nowrap; }
.kecil { font-size: 9.5pt; }
.catatan { min-height: 1.6cm; border-bottom: 1px dotted #000; white-space: pre-line; padding: 0.05cm 0.2cm; text-align: justify; }
.ttd { margin-top: 0.5cm; break-inside: avoid; }
.kanan-tgl { text-align: right; margin-right: 1cm; }
.ttd-tb { width: 100%; border-collapse: collapse; }
.ttd-tb td { width: 50%; vertical-align: top; text-align: center; padding: 0 0.2cm; }
.ruang { height: 1.6cm; }
.u { text-decoration: underline; }
.tim { list-style: decimal; text-align: left; margin: 0.3cm 0 0 0.6cm; padding: 0; }
.tim li { margin-bottom: 0.55cm; }
.tim .garis { margin-left: 0.3cm; }
</style>
