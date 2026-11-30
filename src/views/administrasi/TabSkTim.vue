<script setup>
// Administrasi → SK Tim BOS: nomor manual, anggota dipilih dari Data Pegawai/pengguna (pangkat/golongan terisi otomatis),
// dasar hukum & tugas tim dapat diubah. Tersimpan per tahun di sekolah/sk_tim_bos_<tahun>. Cetak F4 sesuai format sekolah.
import { ref, reactive, computed, onMounted, watch } from 'vue'
import { useAuth } from '@/stores/auth'
import { useNotifikasi } from '@/stores/notifikasi'
import { PEJABAT_CONTOH } from '@/config/sekolahAwal'
import { MENGINGAT_AWAL, TUGAS_AWAL, memperhatikanAwal } from '@/config/skTim'
import { modePratinjau } from '@/services/supabase'
import { muatPegawai } from '@/services/master'
import { muatPejabat, pejabatPada } from '@/services/pejabat'
import { muatSatu, simpanSatu } from '@/services/catatan'
import Ikon from '@/components/Ikon.vue'
import CetakSurat from '@/components/cetak/CetakSurat.vue'
import DokSkTimBos from '@/components/cetak/DokSkTimBos.vue'

const props = defineProps({ tahun: { type: Number, required: true } })
const auth = useAuth()
const notif = useNotifikasi()
const pegawai = ref([])
const pejabat = ref([])
const memuat = ref(true)
const cetak = ref(false)
const PERAN_TIM = ['Penanggung Jawab', 'Bendahara', 'Anggota']
const sk = reactive({ nomor: '', tanggal: '', tahun: props.tahun, kota: 'Makassar', mengingat: [], memperhatikan: '', tugas: [], anggota: [] })
const kepsek = computed(() => pejabatPada(pejabat.value, 'kepala_sekolah', sk.tanggal))
const nm = (p) => (p ? [p.gelar_depan, p.nama].filter(Boolean).join(' ') + (p.gelar ? ', ' + p.gelar : '') : '')
const pgk = (p) => (p ? [p.pangkat, p.golongan].filter(Boolean).join(' / ') : '')
const cariPegawai = (nip, nama) => pegawai.value.find((x) => (nip && x.nip === nip) || (nama && x.nama === nama))

function susunAwal() {
  const ks = kepsek.value
  const bend = pejabatPada(pejabat.value, 'bendahara_bosp', sk.tanggal)
  Object.assign(sk, {
    mengingat: [...MENGINGAT_AWAL], memperhatikan: memperhatikanAwal(sk.tahun), tugas: [...TUGAS_AWAL],
    anggota: [
      { peran: 'Penanggung Jawab', nama: nm(ks), nip: ks?.nip || '', pangkat: pgk(cariPegawai(ks?.nip, ks?.nama)) || ks?.pangkat || '', unsur: 'Kepala Sekolah' },
      { peran: 'Bendahara', nama: nm(bend), nip: bend?.nip || '', pangkat: pgk(cariPegawai(bend?.nip, bend?.nama)), unsur: 'Guru' },
      { peran: 'Anggota', nama: '', nip: '', pangkat: '', unsur: 'Guru' },
      { peran: 'Anggota', nama: '', nip: '', pangkat: '-', unsur: 'Komite Sekolah' },
      { peran: 'Anggota', nama: '', nip: '', pangkat: '-', unsur: 'Orang tua/ wali peserta didik di luar Komite Sekolah' },
    ],
  })
}
async function muat() {
  memuat.value = true
  try {
    const [pg, pj, simpan] = await Promise.all([
      modePratinjau ? import('@/services/contohBelanja').then((m) => m.PEGAWAI) : muatPegawai({ denganRahasia: false }).catch(() => []),
      modePratinjau ? PEJABAT_CONTOH : muatPejabat().catch(() => []),
      muatSatu('sekolah', `sk_tim_bos_${props.tahun}`).catch(() => null),
    ])
    pegawai.value = pg.filter((p) => p.aktif !== false); pejabat.value = pj
    Object.assign(sk, { nomor: '', tanggal: `${props.tahun}-01-01`, tahun: props.tahun, kota: 'Makassar' })
    if (simpan) {
      Object.assign(sk, simpan)
      if (!sk.mengingat?.length) sk.mengingat = [...MENGINGAT_AWAL]
      if (!sk.tugas?.length) sk.tugas = [...TUGAS_AWAL]
      if (!sk.memperhatikan) sk.memperhatikan = memperhatikanAwal(sk.tahun)
      sk.anggota = (sk.anggota || []).map((a) => ({ pangkat: pgk(cariPegawai(a.nip, a.nama)), ...a }))
    } else susunAwal()
  } finally { memuat.value = false }
}
onMounted(muat)
watch(() => props.tahun, muat)

function pilihPegawai(a, id) {
  const p = pegawai.value.find((x) => x.id === id)
  if (p) Object.assign(a, { nama: nm(p), nip: p.nip || '', pangkat: pgk(p) || '-', unsur: a.unsur || (/guru/i.test(p.jabatan || '') ? 'Guru' : p.jabatan || '') })
}
const geser = (arr, i, d) => { const j = i + d; if (j < 0 || j >= arr.length) return; [arr[i], arr[j]] = [arr[j], arr[i]] }
async function simpan() {
  try {
    const { id, ...isi } = { ...sk }
    await simpanSatu('sekolah', `sk_tim_bos_${sk.tahun}`, JSON.parse(JSON.stringify(isi)), `Menyimpan SK Tim BOS TA ${sk.tahun}`)
    notif.kabari('SK Tim BOS disimpan.')
  } catch (e) { notif.kabari(e.message, 'galat') }
}
const bukaDasar = ref(false)
</script>

<template>
  <div class="space-y-5">
    <div v-if="memuat" class="kartu p-8 text-center text-sm text-slate-500"><Ikon nama="RefreshCw" class="inline animate-spin" /> Memuat…</div>
    <template v-else>
      <section class="kartu space-y-3 p-4 sm:p-5">
        <h2 class="flex items-center gap-2 font-bold"><span class="grid h-8 w-8 place-items-center rounded-lg ikon-chip-tosca"><Ikon nama="UsersRound" :ukuran="17" /></span> SK Tim BOSP Tahun {{ sk.tahun }}</h2>
        <div class="grid gap-3 sm:grid-cols-3">
          <div class="sm:col-span-2"><label class="label" for="sk-no">Nomor SK (diisi manual)</label><input id="sk-no" v-model="sk.nomor" class="masukan kode" placeholder="001a/421.6/UPT.SPF.SMPN.19/I/2026" /></div>
          <div><label class="label" for="sk-tg">Tanggal ditetapkan</label><input id="sk-tg" v-model="sk.tanggal" type="date" class="masukan" /></div>
        </div>
        <div><label class="label" for="sk-mp">Memperhatikan</label><textarea id="sk-mp" v-model="sk.memperhatikan" rows="2" class="masukan" /></div>
      </section>

      <section class="kartu space-y-3 p-4 sm:p-5">
        <h3 class="flex items-center gap-2 font-bold"><Ikon nama="Users" :ukuran="17" class="text-biru" /> Susunan tim (lampiran)</h3>
        <div v-for="(a, i) in sk.anggota" :key="i" class="space-y-2 rounded-xl border border-slate-200 p-3 dark:border-slate-700">
          <div class="flex flex-wrap items-center gap-2">
            <span class="grid h-7 w-7 place-items-center rounded-lg bg-slate-100 text-xs font-bold dark:bg-slate-800">{{ i + 1 }}</span>
            <select v-model="a.peran" class="masukan w-auto py-1.5 text-sm" :aria-label="`Jabatan dalam tim ${i + 1}`"><option v-for="p in PERAN_TIM" :key="p">{{ p }}</option></select>
            <select class="masukan min-w-[10rem] flex-1 py-1.5 text-sm" :aria-label="`Ambil dari Data Pegawai ${i + 1}`" @change="pilihPegawai(a, $event.target.value); $event.target.value = ''">
              <option value="">Ambil dari Data Pegawai…</option><option v-for="p in pegawai" :key="p.id" :value="p.id">{{ nm(p) }}{{ p.jabatan ? ' — ' + p.jabatan : '' }}</option></select>
            <span class="ml-auto flex gap-1">
              <button class="tombol px-2 py-1" :aria-label="`Naikkan ${i + 1}`" @click="geser(sk.anggota, i, -1)"><Ikon nama="ArrowUp" :ukuran="15" /></button>
              <button class="tombol px-2 py-1" :aria-label="`Turunkan ${i + 1}`" @click="geser(sk.anggota, i, 1)"><Ikon nama="ArrowDown" :ukuran="15" /></button>
              <button class="tombol px-2 py-1 text-rose-600" :aria-label="`Hapus ${i + 1}`" @click="sk.anggota.splice(i, 1)"><Ikon nama="Trash2" :ukuran="15" /></button>
            </span>
          </div>
          <div class="grid gap-2 sm:grid-cols-[1.4fr_1fr_1.2fr]">
            <input v-model="a.nama" class="masukan py-1.5 text-sm" placeholder="Nama & gelar" :aria-label="`Nama ${i + 1}`" />
            <input v-model="a.pangkat" class="masukan py-1.5 text-sm" placeholder="Pangkat / Golongan (atau -)" :aria-label="`Pangkat ${i + 1}`" />
            <input v-model="a.unsur" class="masukan py-1.5 text-sm" placeholder="Keterangan (Guru, Komite Sekolah…)" :aria-label="`Keterangan ${i + 1}`" />
          </div>
        </div>
        <div class="flex flex-wrap gap-2">
          <button class="tombol-garis px-3 py-1.5 text-sm" @click="sk.anggota.push({ peran: 'Anggota', nama: '', nip: '', pangkat: '', unsur: '' })"><Ikon nama="Plus" :ukuran="15" class="text-biru" /> Anggota</button>
          <button class="tombol-garis px-3 py-1.5 text-sm" @click="bukaDasar = !bukaDasar"><Ikon nama="Scale" :ukuran="15" class="text-[#22A08D]" /> Dasar hukum &amp; tugas tim</button>
          <button class="tombol-garis px-3 py-1.5 text-sm" @click="susunAwal"><Ikon nama="Undo2" :ukuran="15" class="text-slate-500" /> Isian bawaan</button>
        </div>
      </section>

      <section v-if="bukaDasar" class="kartu space-y-4 p-4 sm:p-5">
        <div>
          <p class="label">Mengingat (satu butir per kotak)</p>
          <div v-for="(m, i) in sk.mengingat" :key="`m${i}`" class="mb-1.5 flex gap-2"><span class="w-6 pt-2 text-right text-xs text-slate-500">{{ i + 1 }}.</span>
            <textarea v-model="sk.mengingat[i]" rows="2" class="masukan flex-1 text-sm" /><button class="tombol px-2 text-rose-600" aria-label="Hapus butir" @click="sk.mengingat.splice(i, 1)"><Ikon nama="X" :ukuran="15" /></button></div>
          <button class="tombol-garis px-3 py-1.5 text-xs" @click="sk.mengingat.push('')"><Ikon nama="Plus" :ukuran="14" /> Butir</button>
        </div>
        <div>
          <p class="label">Tugas tim (Diktum Ketiga)</p>
          <div v-for="(t, i) in sk.tugas" :key="`t${i}`" class="mb-1.5 flex gap-2"><span class="w-6 pt-2 text-right text-xs text-slate-500">{{ 'abcdefghijklmnop'[i] }}.</span>
            <textarea v-model="sk.tugas[i]" rows="2" class="masukan flex-1 text-sm" /><button class="tombol px-2 text-rose-600" aria-label="Hapus tugas" @click="sk.tugas.splice(i, 1)"><Ikon nama="X" :ukuran="15" /></button></div>
          <button class="tombol-garis px-3 py-1.5 text-xs" @click="sk.tugas.push('')"><Ikon nama="Plus" :ukuran="14" /> Tugas</button>
        </div>
      </section>

      <div class="bilah-melayang sticky bottom-20 z-10 flex flex-wrap items-center justify-end gap-2 p-3 lg:bottom-4">
        <button class="tombol-garis bg-white dark:bg-slate-900" @click="cetak = true"><Ikon nama="ScanEye" :ukuran="17" class="text-biru" /> Preview SK</button>
        <button v-if="auth.isAdmin" class="tombol-simpan" @click="simpan"><Ikon nama="Save" :ukuran="17" /> Simpan</button>
      </div>
    </template>

    <CetakSurat v-if="cetak" :judul="`SK Tim BOSP TA ${sk.tahun}`" @tutup="cetak = false">
      <template #default="{ profil }"><DokSkTimBos :profil="profil" :sk="sk" :kepsek="kepsek" /></template>
    </CetakSurat>
  </div>
</template>
