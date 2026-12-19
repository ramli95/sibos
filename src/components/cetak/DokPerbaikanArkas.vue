<script setup>
// Daftar perbaikan BKU ARKAS satu bulan (panduan input ulang agar BKU sama dengan rekening koran).
import KopSurat from './KopSurat.vue'
import { rupiah } from '@/utils/format'
import { namaBulan, tglPendek } from '@/utils/rekon/cocok'

const props = defineProps({
  profil: { type: Object, required: true },
  panduan: { type: Object, required: true }, // panduanArkas()
  semua: Boolean, // tampilkan juga baris yang sudah sesuai
  selesai: { type: Object, default: () => new Set() },
})
const AKSI = { ok: 'Sesuai', tanggal: 'Ubah tanggal', nilai: 'Ubah nilai', admin: 'Tambah admin', tambah: 'Input baru', hapus: 'Periksa/hapus', pindah: 'Pindah bulan' }
</script>

<template>
  <div class="pa">
    <KopSurat :profil="props.profil" />
    <div class="judul">DAFTAR PERBAIKAN BKU ARKAS</div>
    <div class="sub">Agar sesuai rekening koran — Bulan {{ namaBulan(props.panduan.bulan) }}</div>
    <p>Saldo akhir menurut rekening koran: <b>{{ props.panduan.saldoBank != null ? rupiah(props.panduan.saldoBank) : '-' }}</b>; menurut BKU ARKAS: <b>{{ props.panduan.saldoArkas != null ? rupiah(props.panduan.saldoArkas) : '-' }}</b>.</p>
    <table class="t">
      <thead><tr><th class="no">No</th><th>Tgl bank</th><th>Rekening koran</th><th class="kanan">Nilai bank</th><th>Di BKU ARKAS</th><th>Tindakan</th><th class="cek">✓</th></tr></thead>
      <tbody>
        <tr v-for="(x, i) in props.panduan.baris.filter((y) => props.semua || y.aksi !== 'ok')" :key="x.kunci">
          <td class="no">{{ i + 1 }}</td>
          <td class="nw">{{ tglPendek(x.tglBank) || '—' }}</td>
          <td>{{ x.uraianBank || '—' }}</td>
          <td class="kanan">{{ x.nilaiBank != null ? rupiah(x.nilaiBank) : '' }}</td>
          <td><div v-for="(a, k) in x.arkas" :key="k">{{ a.bukti }} {{ tglPendek(a.tanggal) }} {{ rupiah(a.nilai) }}</div><span v-if="!x.arkas.length">—</span></td>
          <td><b>{{ AKSI[x.aksi] }}:</b> {{ x.langkah.join(' ') }}</td>
          <td class="cek">{{ props.selesai.has(x.kunci) ? '✓' : '' }}</td>
        </tr>
      </tbody>
    </table>
  </div>
</template>

<style scoped>
.pa { color: #000; }
.judul { margin-top: 0.3cm; text-align: center; font-weight: bold; text-decoration: underline; }
.sub { text-align: center; margin-bottom: 0.2cm; }
p { margin: 0.15cm 0; }
.t { width: 100%; border-collapse: collapse; font-size: 0.82em; }
.t th, .t td { border: 1px solid #000; padding: 2px 4px; vertical-align: top; text-align: left; }
.t th { background: #eee; }
.no { width: 0.8cm; text-align: center; }
.cek { width: 0.8cm; text-align: center; }
.nw { white-space: nowrap; }
.kanan, .t .kanan { text-align: right; white-space: nowrap; }
.t .no, .t .cek { text-align: center; }
</style>
