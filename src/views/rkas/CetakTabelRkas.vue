<script setup>
// Cetak tabel ringkas RKAS (F4, Times New Roman): porsi per SNP/komponen/kegiatan, perbandingan versi, review draf.
// kolom: [{ judul, kanan?, tengah?, lebar? }], baris: [{ sel: [...], tebal?, tingkat? (1 snp, 2 komponen, 3 kegiatan) }], jumlah: [...] (opsional)
import { ref, computed, onMounted } from 'vue'
import { modePratinjau } from '@/services/supabase'
import { muatProfilSekolah } from '@/services/cetak'
import { muatPejabat, pejabatPada } from '@/services/pejabat'
import { PEJABAT_AWAL } from '@/config/sekolahAwal'
import { useRkas } from '@/stores/rkas'
import { rupiah } from '@/utils/format'
import JendelaCetak from '@/components/cetak/JendelaCetak.vue'
import KopSurat from '@/components/cetak/KopSurat.vue'
import BlokTandaTangan from '@/components/cetak/BlokTandaTangan.vue'
import Ikon from '@/components/Ikon.vue'

const props = defineProps({
  judul: { type: String, required: true },
  sub: { type: String, default: '' },
  kolom: { type: Array, required: true },
  baris: { type: Array, required: true },
  jumlah: { type: Array, default: null },
  catatan: { type: String, default: '' },
  mendatar: { type: Boolean, default: true },
  ttd: { type: Boolean, default: true },
})
const emit = defineEmits(['tutup'])
const rkas = useRkas()
const profil = ref(null)
const pejabat = ref([])
const pakaiKop = ref(true)
const pakaiTtd = ref(props.ttd)
onMounted(async () => {
  profil.value = await muatProfilSekolah()
  pejabat.value = modePratinjau ? PEJABAT_AWAL : await muatPejabat().catch(() => [])
})
const v = computed(() => rkas.versi)
const n = (x) => rupiah(x, { tanpaRp: true })
const tampil = (x) => (typeof x === 'number' ? n(x) : x ?? '')
const tglDok = computed(() => new Date().toISOString().slice(0, 10))
const tandaTangan = computed(() => ({
  kiri: { label: 'Kepala Sekolah', pejabat: pejabatPada(pejabat.value, 'kepala_sekolah', tglDok.value) },
  tengah: { label: 'Komite Sekolah', pejabat: pejabatPada(pejabat.value, 'ketua_komite', tglDok.value) },
  kanan: { label: 'Bendahara Sekolah', pejabat: pejabatPada(pejabat.value, 'bendahara_bosp', tglDok.value) },
}))
const namaBerkas = computed(() => `RKAS ${rkas.tahun} - ${props.judul} ${props.sub}`.replace(/\s+/g, ' ').trim())
</script>

<template>
  <JendelaCetak :judul="`${judul}${sub ? ' · ' + sub : ''}`" :nama-berkas="namaBerkas" :orientasi="mendatar ? 'landscape' : 'portrait'" @tutup="emit('tutup')">
    <template #alat>
      <button type="button" :class="['tb-ikon', pakaiKop && 'tb-nyala']" :aria-pressed="pakaiKop" :title="pakaiKop ? 'Kop ditampilkan (klik untuk sembunyikan)' : 'Tampilkan kop'" aria-label="Kop surat" @click="pakaiKop = !pakaiKop"><Ikon nama="School" :ukuran="18" /></button>
      <button type="button" :class="['tb-ikon', pakaiTtd && 'tb-nyala']" :aria-pressed="pakaiTtd" :title="pakaiTtd ? 'Tanda tangan ditampilkan (klik untuk sembunyikan)' : 'Tampilkan tanda tangan'" aria-label="Tanda tangan" @click="pakaiTtd = !pakaiTtd"><Ikon nama="PenLine" :ukuran="18" /></button>
    </template>
    <div v-if="profil" class="dok-rkas">
      <KopSurat v-if="pakaiKop" :profil="profil" />
      <div class="judul">{{ judul }}</div>
      <div class="sub">Tahun Anggaran {{ rkas.tahun }}<template v-if="sub"> · {{ sub }}</template></div>
      <table class="identitas">
        <tr><td>Nama Sekolah</td><td>:</td><td>{{ profil.nama_arkas || 'UPT SPF SMP NEGERI 19 MAKASSAR' }}</td><td class="kanan">NPSN : {{ profil.npsn || '40307324' }}</td></tr>
        <tr><td>Versi RKAS</td><td>:</td><td>{{ v?.nama }}</td><td class="kanan">Sumber Dana : BOSP Reguler</td></tr>
      </table>
      <table class="tabel">
        <thead><tr><th v-for="(k, i) in kolom" :key="i" :style="k.lebar ? { width: k.lebar } : null">{{ k.judul }}</th></tr></thead>
        <tbody>
          <tr v-for="(b, i) in baris" :key="i" :class="[b.tebal && 'tebal', b.tingkat && `t${b.tingkat}`]">
            <td v-for="(x, j) in b.sel" :key="j" :class="kolom[j]?.kanan ? 'kanan' : kolom[j]?.tengah ? 'tengah' : ''">{{ tampil(x) }}</td>
          </tr>
          <tr v-if="!baris.length"><td :colspan="kolom.length" class="tengah">Tidak ada data.</td></tr>
          <tr v-if="jumlah" class="tebal">
            <td v-for="(x, j) in jumlah" :key="j" :class="kolom[j]?.kanan ? 'kanan' : 'tengah'">{{ tampil(x) }}</td>
          </tr>
        </tbody>
      </table>
      <p v-if="catatan" class="catatan">{{ catatan }}</p>
      <BlokTandaTangan v-if="pakaiTtd" v-bind="tandaTangan" :tanggal="tglDok" tempat="Kec. Manggala" />
    </div>
  </JendelaCetak>
</template>

<style scoped>
.dok-rkas { color: #000; }
.judul { margin-top: 0.35cm; text-align: center; font-weight: bold; font-size: 1.1em; text-transform: uppercase; }
.sub { text-align: center; margin-bottom: 0.25cm; }
.identitas { margin-bottom: 0.2cm; font-size: 0.9em; width: 100%; }
.identitas td { padding: 0 4px 0 0; vertical-align: top; }
.identitas td:first-child { width: 3cm; }
.identitas td:nth-child(2) { width: 0.3cm; }
.tabel { width: 100%; border-collapse: collapse; font-size: 0.82em; }
.tabel th, .tabel td { border: 1px solid #000; padding: 2px 4px; vertical-align: top; }
.tabel th { background: #eee; text-align: center; font-weight: bold; vertical-align: middle; }
.tabel thead { display: table-header-group; }
.tabel tr { page-break-inside: avoid; break-inside: avoid; }
.tebal td { font-weight: bold; }
.t1 td { background: #ffd7d7; } .t2 td { background: #d5ffd5; } .t3 td { background: #ffffe1; }
.t1 td, .t2 td, .t3 td { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
.tengah { text-align: center; }
.kanan { text-align: right; white-space: nowrap; }
.catatan { margin-top: 0.2cm; font-size: 0.85em; }
@media print { .tabel th { background: #eee !important; -webkit-print-color-adjust: exact; print-color-adjust: exact; } }
</style>
