<script setup>
// Administrasi → Surat Tanda Terima: bukti penyerahan dokumen (berkas perubahan RKAS, laporan, SPJ, dll.) ke dinas/instansi.
// Data penerima boleh dikosongkan agar diisi tangan oleh penerima. Nomor surat bisa dipilih dari Buku Agenda.
import { ref, computed, onMounted, watch } from 'vue'
import { konfirmasi } from '@/utils/konfirmasi'
import { useAuth } from '@/stores/auth'
import { useNotifikasi } from '@/stores/notifikasi'
import { muatSemua, simpanSatu, hapusSatu } from '@/services/catatan'
import { muatAgenda } from '@/services/belanja'
import { DOKUMEN_TANDA_TERIMA, tandaTerimaBaru } from '@/config/suratDinas'
import { keIso, tanggalPendek } from '@/utils/format'
import Ikon from '@/components/Ikon.vue'
import Laci from '@/components/Laci.vue'
import PilihTampilan from '@/components/PilihTampilan.vue'
import CetakSurat from '@/components/cetak/CetakSurat.vue'
import DokSuratTandaTerima from '@/components/cetak/DokSuratTandaTerima.vue'

const tampilan = ref('kartu')
const props = defineProps({ tahun: { type: Number, required: true } })
const auth = useAuth()
const notif = useNotifikasi()
const daftar = ref([])
const agenda = ref([])
const memuat = ref(true)
async function muat() {
  memuat.value = true
  try {
    const [d, a] = await Promise.all([muatSemua('surat_dinas', ['tahun', props.tahun]).catch(() => []), muatAgenda(props.tahun).catch(() => [])])
    daftar.value = d.filter((x) => x.jenis === 'tanda_terima').sort((a2, b) => String(b.tanggal).localeCompare(String(a2.tanggal)))
    agenda.value = a.filter((x) => x.nomor).sort((x, y) => String(y.tanggal).localeCompare(String(x.tanggal)))
  } finally { memuat.value = false }
}
onMounted(muat)
watch(() => props.tahun, muat)

const f = ref(null)
const baru = () => { f.value = tandaTerimaBaru(String(props.tahun) === keIso().slice(0, 4) ? keIso() : `${props.tahun}-01-02`, 'UPTD SPF SMP Negeri 19 Makassar') }
const ubah = (t) => { f.value = JSON.parse(JSON.stringify({ ...tandaTerimaBaru(t.tanggal, t.satdik), ...t })) }
function pilihAgenda(id) {
  const a = agenda.value.find((x) => x.id === id)
  if (!a) return
  Object.assign(f.value, { nomor_surat: a.nomor, tanggal_surat: a.tanggal })
  if (/perubahan/i.test(a.perihal || '')) f.value.dokumen = 'BERKAS PERUBAHAN RKAS'
  else if (/pergeseran/i.test(a.perihal || '')) f.value.dokumen = 'BERKAS PERGESERAN RKAS'
}
const menyimpan = ref(false)
async function simpan() {
  if (!f.value.dokumen.trim()) { notif.kabari('Isi nama dokumen yang diserahkan.', 'galat'); return }
  menyimpan.value = true
  try {
    const { id, ...isi } = f.value
    await simpanSatu('surat_dinas', id || null, { ...JSON.parse(JSON.stringify(isi)), tahun: Number(String(f.value.tanggal).slice(0, 4)) }, `${id ? 'Mengubah' : 'Membuat'} surat tanda terima ${f.value.dokumen}`)
    notif.kabari('Tanda terima tersimpan.'); f.value = null; await muat()
  } catch (e) { notif.kabari(e.message, 'galat') } finally { menyimpan.value = false }
}
async function hapus() {
  if (!(await konfirmasi('Hapus tanda terima ini?'))) return
  try { await hapusSatu('surat_dinas', f.value.id, `Menghapus surat tanda terima ${f.value.dokumen}`); f.value = null; await muat() } catch (e) { notif.kabari(e.message, 'galat') }
}
const cetak = ref(null)
const lengkap = (t) => !!t.penerima?.nama
</script>

<template>
  <div class="space-y-5">
    <div class="kartu flex flex-wrap items-center gap-3 p-3 sm:p-4">
      <span class="grid h-10 w-10 place-items-center rounded-xl ikon-chip-kuning"><Ikon nama="PackageCheck" :ukuran="19" /></span>
      <div class="min-w-0 flex-1"><h2 class="judul-bagian">Surat Tanda Terima {{ props.tahun }}</h2><p class="text-xs text-slate-500">Dibawa saat menyerahkan dokumen — bukti bahwa berkas sudah diterima instansi tujuan</p></div>
      <PilihTampilan v-model="tampilan" kunci="tandaTerima" />
      <button v-if="auth.bisa('surat')" class="tombol-utama" @click="baru"><Ikon nama="CirclePlus" :ukuran="17" /> Tanda terima baru</button>
    </div>
    <div v-if="memuat" class="kartu p-8 text-center text-sm text-slate-500"><Ikon nama="RefreshCw" class="inline animate-spin" /> Memuat…</div>
    <div v-else-if="!daftar.length" class="kartu flex flex-col items-center gap-2 p-10 text-center text-sm text-slate-500"><Ikon nama="PackageCheck" :ukuran="34" class="text-slate-300" /> Belum ada surat tanda terima tahun {{ props.tahun }}.</div>
    <div v-else-if="tampilan === 'baris'" class="kartu overflow-x-auto">
      <table class="w-full min-w-[720px] text-sm">
        <thead class="bg-slate-50 text-left text-xs uppercase text-slate-500 dark:bg-slate-800/60"><tr><th class="px-3 py-2">Dokumen</th><th class="px-3 py-2">Nomor surat</th><th class="px-3 py-2">Tanggal</th><th class="px-3 py-2">Penerima</th><th class="px-3 py-2 text-right">Aksi</th></tr></thead>
        <tbody>
          <tr v-for="t in daftar" :key="t.id" class="border-t border-slate-100 hover:bg-blue-50/40 dark:border-slate-800 dark:hover:bg-slate-800/50">
            <td class="px-3 py-2 font-semibold">{{ t.dokumen }}</td>
            <td class="kode px-3 py-2 text-xs">{{ t.nomor_surat || '-' }}</td>
            <td class="px-3 py-2 text-xs">{{ t.tanggal_surat ? tanggalPendek(t.tanggal_surat) : '-' }}</td>
            <td :class="['px-3 py-2 text-xs font-semibold', lengkap(t) ? 'text-emerald-600' : 'text-amber-600']">{{ lengkap(t) ? t.penerima.nama : 'Diisi tangan' }}</td>
            <td class="px-3 py-2"><div class="flex justify-end gap-1">
              <button class="tombol-garis px-2 py-1 text-xs" @click="cetak = t"><Ikon nama="ScanEye" :ukuran="14" class="text-biru" /> Preview</button>
              <button v-if="auth.bisa('surat')" class="tombol px-2 py-1 text-xs" :aria-label="`Ubah ${t.dokumen}`" @click="ubah(t)"><Ikon nama="Pencil" :ukuran="14" class="text-[#E3A414]" /></button>
            </div></td>
          </tr>
        </tbody>
      </table>
    </div>
    <div v-else class="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
      <article v-for="t in daftar" :key="t.id" class="kartu flex flex-col gap-2 p-4">
        <p class="text-sm font-bold">{{ t.dokumen }}</p>
        <p class="kode truncate text-xs text-slate-500">{{ t.nomor_surat || 'Tanpa nomor surat' }} · {{ t.tanggal_surat ? tanggalPendek(t.tanggal_surat) : '-' }}</p>
        <p :class="['flex items-center gap-1.5 text-xs font-semibold', lengkap(t) ? 'text-emerald-600' : 'text-amber-600']"><Ikon :nama="lengkap(t) ? 'CircleCheck' : 'Pencil'" :ukuran="13" /> {{ lengkap(t) ? `Diterima ${t.penerima.nama}` : 'Penerima diisi tangan' }}</p>
        <div class="mt-auto flex gap-1.5 border-t border-slate-100 pt-2 dark:border-slate-800">
          <button class="tombol-garis px-2.5 py-1 text-xs" @click="cetak = t"><Ikon nama="ScanEye" :ukuran="14" class="text-biru" /> Preview</button>
          <button v-if="auth.bisa('surat')" class="tombol ml-auto px-2 py-1 text-xs" @click="ubah(t)"><Ikon nama="Pencil" :ukuran="14" class="text-[#E3A414]" /> Ubah</button>
        </div>
      </article>
    </div>

    <Laci v-if="f" :judul="f.id ? 'Ubah tanda terima' : 'Surat tanda terima baru'" ikon="PackageCheck" @tutup="f = null">
      <div class="space-y-4 p-5">
        <div><label class="label" for="tt-dok">Dokumen yang diserahkan</label><input id="tt-dok" v-model="f.dokumen" class="masukan font-semibold uppercase" list="daftar-dok" /><datalist id="daftar-dok"><option v-for="d in DOKUMEN_TANDA_TERIMA" :key="d" :value="d" /></datalist></div>
        <div>
          <label class="label" for="tt-ag">Ambil nomor dari Buku Agenda (opsional)</label>
          <select id="tt-ag" class="masukan" @change="pilihAgenda($event.target.value); $event.target.value = ''"><option value="">Pilih surat…</option><option v-for="a in agenda.slice(0, 80)" :key="a.id" :value="a.id">{{ a.nomor }} — {{ a.perihal }}</option></select>
        </div>
        <div class="grid gap-3 sm:grid-cols-2">
          <div><label class="label" for="tt-no">Nomor surat</label><input id="tt-no" v-model="f.nomor_surat" class="masukan kode" placeholder="186/421/UPTD.SPF.SMPN.19/VII/2026" /></div>
          <div><label class="label" for="tt-tgs">Tanggal surat</label><input id="tt-tgs" v-model="f.tanggal_surat" type="date" class="masukan" /></div>
          <div class="sm:col-span-2"><label class="label" for="tt-sd">Satuan pendidikan</label><input id="tt-sd" v-model="f.satdik" class="masukan" /></div>
        </div>
        <div class="rounded-2xl border border-dashed border-slate-300 p-3 dark:border-slate-600">
          <p class="mb-2 flex items-center gap-2 text-sm font-bold"><Ikon nama="UserCheck" :ukuran="16" class="text-[#22A08D]" /> Penerima <span class="font-normal text-xs text-slate-500">— kosongkan bila ditulis tangan</span></p>
          <div class="grid gap-2 sm:grid-cols-2">
            <input v-model="f.penerima.nama" class="masukan py-1.5" placeholder="Nama" aria-label="Nama penerima" />
            <input v-model="f.penerima.nip" class="masukan kode py-1.5" placeholder="NIP" aria-label="NIP penerima" />
            <input v-model="f.penerima.jabatan" class="masukan py-1.5" placeholder="Jabatan" aria-label="Jabatan penerima" />
            <input v-model="f.penerima.unit" class="masukan py-1.5" placeholder="Unit kerja" aria-label="Unit kerja penerima" />
            <input v-model="f.penerima.telepon" class="masukan py-1.5" placeholder="No. telepon" aria-label="Telepon penerima" />
            <input v-model="f.tanggal_terima" type="date" class="masukan py-1.5" aria-label="Tanggal diterima (kosongkan bila ditulis tangan)" title="Tanggal diterima" />
          </div>
        </div>
        <div><label class="label" for="tt-tg">Tanggal dibuat</label><input id="tt-tg" v-model="f.tanggal" type="date" class="masukan w-auto" /></div>
      </div>
      <template #kaki>
        <button class="tombol-simpan" :disabled="menyimpan" @click="simpan"><Ikon :nama="menyimpan ? 'RefreshCw' : 'Save'" :ukuran="17" :class="menyimpan && 'animate-spin'" /> Simpan</button>
        <button class="tombol-garis" @click="cetak = f"><Ikon nama="ScanEye" :ukuran="17" class="text-biru" /> Preview</button>
        <button v-if="f.id" class="tombol ml-auto text-rose-600" @click="hapus"><Ikon nama="Trash2" :ukuran="16" /> Hapus</button>
      </template>
    </Laci>

    <CetakSurat v-if="cetak" :judul="`Tanda Terima ${cetak.dokumen}`" @tutup="cetak = null">
      <template #default="{ profil }"><DokSuratTandaTerima :profil="profil" :tt="cetak" /></template>
    </CetakSurat>
  </div>
</template>
