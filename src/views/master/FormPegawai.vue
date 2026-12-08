<script setup>
import { reactive, ref, computed, watch } from 'vue'
import {
  periksaNip, periksaNik, periksaNpwp, formatNpwp, normalWa, hanyaAngka,
  STATUS_KEPEGAWAIAN, PANGKAT_PNS, GOLONGAN_PPPK,
} from '@/utils/validasi'
import { KOLOM_PEGAWAI_UMUM, KOLOM_PEGAWAI_RAHASIA } from '@/services/master'
import Ikon from '@/components/Ikon.vue'
import Laci from '@/components/Laci.vue'
import InputAngka from '@/components/InputAngka.vue'
import PratinjauDrive from '@/components/PratinjauDrive.vue'
import { STATUS_AKTIF, INSTANSI, STATUS_DAPODIK, JENIS_ASN, JENIS_SK, gajiDiSekolah, masihAktif, riwayatDenganTerkini } from '@/utils/pegawai'
import { unggahBerkas } from '@/services/penghubung'
import { gajiPokokTabel } from '@/config/tabelGaji'
import { SKEMA_GAJI } from '@/config/gaji'
import { rupiah, tanggalPanjang } from '@/utils/format'
import { useNotifikasi } from '@/stores/notifikasi'

// dasar: isi gaji_dasar/{id} (hanya Bendahara) — diubah di tab Dasar Gaji dan ikut tersimpan bersama data pegawai
const props = defineProps({ pegawai: Object, bolehUbah: Boolean, lihatRahasia: Boolean, menyimpan: Boolean, dasar: { type: Object, default: null } })
const notif = useNotifikasi()
const emit = defineEmits(['tutup', 'simpan', 'hapus'])

const kosong = Object.fromEntries([...KOLOM_PEGAWAI_UMUM, ...KOLOM_PEGAWAI_RAHASIA].map((k) => [k, '']))
const f = reactive({ ...kosong, aktif: true, terima_tpg: false, status_kepegawaian: 'PNS', status_aktif: 'aktif', instansi_induk: 'pemkot', rekening_lain: [], berkas_kp: null, berkas_kgb: null, berkas_sk_penugasan: null, sk_penugasan_tanggal: '', sk_penugasan_tmt: '', anak_tanggungan: [], riwayat_sk: [], nama_pasangan: '', ...(props.pegawai || {}) })
if (!Array.isArray(f.anak_tanggungan)) f.anak_tanggungan = []
if (!Array.isArray(f.riwayat_sk)) f.riwayat_sk = []
if (!f.status_aktif) f.status_aktif = f.aktif === false ? 'berhenti' : 'aktif'
if (!Array.isArray(f.rekening_lain)) f.rekening_lain = []
// Dasar gaji (gaji_dasar) — skema, MKG, gaji pokok
const g = reactive({ skema: '', mkg: '', mkg_bulan: '', gaji_pokok: '', gaji_tetap: '', tunjangan_tetap: '', pot_bpjs_tetap: '', tj_fungsional: '', taperum: '', potongan_lain: '', ket_potongan_lain: '', ...(props.dasar || {}) })
const tab = ref('identitas')

// 4 tab: Identitas (+kontak) · Kepegawaian · Keluarga & Pajak · Gaji & Rekening
const bolehGaji = computed(() => !!props.dasar && ['PNS', 'PPPK'].includes(f.status_kepegawaian) && gajiDiSekolah(f))
const tabs = computed(() => [
  { kunci: 'identitas', judul: 'Profil', ikon: 'UserRound', warna: 'text-sky-500' },
  { kunci: 'kepegawaian', judul: 'Kepegawaian', ikon: 'Briefcase', warna: 'text-amber-500' },
  ...(props.lihatRahasia ? [
    { kunci: 'keluarga', judul: 'Keluarga', ikon: 'HeartHandshake', warna: 'text-rose-500' },
    { kunci: 'gaji', judul: bolehGaji.value ? 'Skema Gaji' : 'Rekening', ikon: bolehGaji.value ? 'Calculator' : 'Landmark', warna: 'text-emerald-500' },
  ] : []),
])

// --- NIP: validasi + isi otomatis tanggal lahir & jenis kelamin ---
const cekNip = computed(() => periksaNip(f.nip, { tanggalLahir: f.tanggal_lahir, jenisKelamin: f.jenis_kelamin }))
watch(() => f.nip, (v) => {
  const r = periksaNip(v)
  if (r.kosong || hanyaAngka(v).length !== 18) return
  if (!f.tanggal_lahir && r.tanggal_lahir) f.tanggal_lahir = r.tanggal_lahir
  if (!f.jenis_kelamin && r.jenis_kelamin) f.jenis_kelamin = r.jenis_kelamin
})

const asn = computed(() => ['PNS', 'PPPK'].includes(f.status_kepegawaian))
const pilihanDapodik = computed(() => (f.status_dapodik && !STATUS_DAPODIK.includes(f.status_dapodik) ? [...STATUS_DAPODIK, f.status_dapodik] : STATUS_DAPODIK))
const nonaktif = computed(() => f.status_aktif !== 'aktif')
watch(() => f.status_kepegawaian, (st) => { if (!(JENIS_ASN[st] || []).includes(f.jenis_asn)) f.jenis_asn = JENIS_ASN[st]?.[0] || '' }, { immediate: true })
// Skema gaji bawaan mengikuti jenis ASN (CPNS 80%, PPPK paruh waktu nominal tetap) — tetap bisa diubah
watch(() => f.jenis_asn, (j, lama) => {
  if (!props.dasar || (g.skema && lama !== undefined && g.skema !== (lama === 'CPNS' ? 'cpns80' : lama === 'PPPK Paruh Waktu' ? 'tetap' : 'normal'))) return
  g.skema = j === 'CPNS' ? 'cpns80' : j === 'PPPK Paruh Waktu' ? 'tetap' : 'normal'
}, { immediate: true })
const tabelGp = computed(() => (asn.value && g.mkg !== '' && g.mkg != null ? gajiPokokTabel(f.status_kepegawaian, f.golongan, Number(g.mkg)) : null))

/* ---------- Riwayat karier (semua SK yang pernah dicatat) ---------- */
const riwayat = computed(() => riwayatDenganTerkini(f, g.mkg === '' ? null : Number(g.mkg)))
const hapusRiwayat = (x) => { f.riwayat_sk = f.riwayat_sk.filter((y) => y.id !== x.id) }
const tambahLama = reactive({ buka: false, jenis: 'kp', nomor: '', tanggal: '', tmt: '', golongan: '', berkas: null })
async function unggahLama(e) {
  const file = e.target.files?.[0]
  e.target.value = ''
  if (!file) return
  unggah.value = 'lama'
  try {
    const h = await unggahBerkas(file, ['Kepegawaian', f.nama || 'Pegawai'], `${JENIS_SK[tambahLama.jenis].singkat} ${f.nama || ''} ${file.name}`.trim())
    tambahLama.berkas = { id_berkas_drive: h.id_berkas_drive, tautan: h.tautan, nama: h.nama }
  } catch (err) { notif.kabari(err.message, 'galat') } finally { unggah.value = '' }
}
function simpanLama() {
  if (!tambahLama.nomor && !tambahLama.berkas) return notif.kabari('Isi nomor SK atau unggah berkasnya.', 'galat')
  f.riwayat_sk = [...f.riwayat_sk, { id: `${tambahLama.jenis}-${Date.now().toString(36)}`, jenis: tambahLama.jenis, nomor: tambahLama.nomor, tanggal: tambahLama.tanggal, tmt: tambahLama.tmt,
    golongan: tambahLama.golongan || f.golongan, berkas: tambahLama.berkas, dicatat: new Date().toISOString().slice(0, 10) }]
  Object.assign(tambahLama, { buka: false, nomor: '', tanggal: '', tmt: '', golongan: '', berkas: null })
}

/* ---------- Anak tanggungan ---------- */
const tambahAnak = () => f.anak_tanggungan.push({ nama: '', tanggal_lahir: '', status: 'Anak kandung' })

/* ---------- Rekening tambahan ---------- */
const tambahRekening = () => f.rekening_lain.push({ bank: '', no_rekening: '', atas_nama: f.atas_nama_rekening || '' })
function jadikanUtama(i) {
  const r = f.rekening_lain[i]
  f.rekening_lain.splice(i, 1, { bank: f.bank, no_rekening: f.no_rekening, atas_nama: f.atas_nama_rekening })
  Object.assign(f, { bank: r.bank, no_rekening: r.no_rekening, atas_nama_rekening: r.atas_nama })
  f.rekening_lain = f.rekening_lain.filter((x) => x.bank || x.no_rekening)
}

/* ---------- Berkas SK KP & KGB (Google Drive) ---------- */
const unggah = ref('')
const lihatBerkas = ref(null)
async function pilihBerkas(kunci, e) {
  const file = e.target.files?.[0]
  e.target.value = ''
  if (!file) return
  unggah.value = kunci
  try {
    const jenis = kunci === 'berkas_kp' ? 'SK Pangkat' : kunci === 'berkas_sk_penugasan' ? 'SK Penugasan' : 'SK KGB'
    const h = await unggahBerkas(file, ['Kepegawaian', f.nama || 'Pegawai'], `${jenis} ${f.nama || ''} ${file.name}`.trim())
    f[kunci] = { id_berkas_drive: h.id_berkas_drive, tautan: h.tautan, nama: h.nama, diunggah: new Date().toISOString().slice(0, 10) }
    notif.kabari(`${jenis} terunggah ke Drive. Tekan Simpan agar tercatat.`)
  } catch (err) { notif.kabari(err.message, 'galat') } finally { unggah.value = '' }
}
const pilihanGolongan = computed(() => f.status_kepegawaian === 'PNS' ? Object.keys(PANGKAT_PNS) : f.status_kepegawaian === 'PPPK' ? GOLONGAN_PPPK : [])
watch(() => f.golongan, (g) => { if (f.status_kepegawaian === 'PNS' && PANGKAT_PNS[g]) f.pangkat = PANGKAT_PNS[g] })

const galatNik = computed(() => periksaNik(f.nik))
const galatNpwp = computed(() => periksaNpwp(f.npwp))
const wajibHonorer = computed(() => {
  if (asn.value) return []
  const kurang = []
  if (!hanyaAngka(f.nik)) kurang.push('NIK')
  if (!hanyaAngka(f.npwp)) kurang.push('NPWP')
  if (!f.nuptk) kurang.push('NUPTK')
  if (!f.status_dapodik) kurang.push('Status Dapodik')
  if (!f.sk_penugasan) kurang.push('SK penugasan')
  if (!f.berkas_sk_penugasan?.tautan) kurang.push('Berkas SK penugasan (unggah)')
  if (!f.no_rekening) kurang.push('Rekening')
  return kurang
})

const sah = computed(() => !!f.nama.trim() && cekNip.value.sah && (!props.lihatRahasia || (!galatNik.value && !galatNpwp.value)))

function simpan() {
  if (!sah.value) return
  if (nonaktif.value && !f.tanggal_nonaktif) { notif.kabari('Isi tanggal mulai nonaktif.', 'galat'); tab.value = 'kepegawaian'; return }
  const data = { ...f, nama: f.nama.trim(), nip: hanyaAngka(f.nip), nik: hanyaAngka(f.nik), npwp: formatNpwp(f.npwp), no_wa: normalWa(f.no_wa),
    anak: f.anak === '' ? '' : Number(f.anak), jiwa: f.jiwa === '' ? '' : Number(f.jiwa),
    tanggal_nonaktif: nonaktif.value ? f.tanggal_nonaktif : '', ket_nonaktif: nonaktif.value ? f.ket_nonaktif : '',
    rekening_lain: f.rekening_lain.filter((x) => x.bank || x.no_rekening).map((x) => ({ ...x, no_rekening: hanyaAngka(x.no_rekening) })),
    anak_tanggungan: f.anak_tanggungan.filter((x) => x.nama) }
  if (props.lihatRahasia) data.riwayat_sk = riwayatDenganTerkini(data, g.mkg === '' ? null : Number(g.mkg))
  data.aktif = masihAktif(data)
  const n = (v) => (v === '' || v == null ? null : Number(v))
  const dasar = props.dasar ? { ...g, mkg: n(g.mkg), mkg_bulan: n(g.mkg_bulan) ?? 0, gaji_pokok: n(g.gaji_pokok) ?? tabelGp.value?.gaji_pokok ?? null, gaji_tetap: n(g.gaji_tetap),
    tunjangan_tetap: n(g.tunjangan_tetap), pot_bpjs_tetap: n(g.pot_bpjs_tetap), tj_fungsional: n(g.tj_fungsional), taperum: n(g.taperum), potongan_lain: n(g.potongan_lain) } : null
  emit('simpan', data, dasar)
}

const judul = computed(() => props.pegawai?.id ? (props.bolehUbah ? 'Ubah data pegawai' : 'Data pegawai') : 'Tambah pegawai')
</script>

<template>
  <Laci :judul="judul" :subjudul="props.pegawai?.nama" ikon="IdCard" warna="from-blue-500 to-indigo-600" @tutup="emit('tutup')">
    <div class="sticky top-0 z-10 grid gap-1 border-b border-slate-200 bg-white px-3 py-2 dark:border-slate-700 dark:bg-[#161D2B]" :style="{ gridTemplateColumns: `repeat(${tabs.length}, minmax(0, 1fr))` }" role="tablist">
      <button v-for="t in tabs" :key="t.kunci" role="tab" :aria-selected="tab === t.kunci" @click="tab = t.kunci"
              :class="['flex h-full min-h-[2.75rem] min-w-0 flex-col items-center justify-center gap-1 rounded-lg px-1.5 py-2 text-center text-xs font-semibold leading-tight transition sm:flex-row sm:gap-1.5 sm:text-sm',
                       tab === t.kunci ? 'bg-rose-50 text-rose-800 ring-1 ring-rose-200 dark:bg-rose-400/15 dark:text-rose-200 dark:ring-rose-400/30' : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800']">
        <Ikon :nama="t.ikon" :ukuran="16" :class="['shrink-0', tab === t.kunci ? '' : t.warna]" /> <span class="min-w-0 truncate">{{ t.judul }}</span>
      </button>
    </div>

    <fieldset :disabled="!props.bolehUbah" class="space-y-4 p-5">
      <!-- Identitas -->
      <template v-if="tab === 'identitas'">
        <div class="grid gap-4 sm:grid-cols-[110px_1fr_140px]">
          <div><label class="label" for="gd">Gelar depan</label><input id="gd" v-model="f.gelar_depan" class="masukan" placeholder="Drs." /></div>
          <div><label class="label" for="nm">Nama lengkap <span class="text-merah">*</span></label><input id="nm" v-model="f.nama" class="masukan" required /></div>
          <div><label class="label" for="gl">Gelar belakang</label><input id="gl" v-model="f.gelar" class="masukan" placeholder="S.Pd., M.Pd." /></div>
        </div>
        <div>
          <label class="label" for="nip">NIP <span class="font-normal text-slate-400">(18 digit; kosongkan untuk honorer)</span></label>
          <input id="nip" v-model="f.nip" class="masukan kode" inputmode="numeric" placeholder="19951115 202012 1 007" />
          <ul v-if="!cekNip.sah" class="mt-1.5 space-y-0.5 text-xs text-rose-600 dark:text-rose-400">
            <li v-for="g in cekNip.galat" :key="g" class="flex gap-1"><Ikon nama="CircleX" :ukuran="13" class="mt-0.5" />{{ g }}</li>
          </ul>
          <p v-else-if="!cekNip.kosong" class="mt-1.5 flex items-center gap-1 text-xs text-emerald-600 dark:text-emerald-400">
            <Ikon nama="BadgeCheck" :ukuran="13" /> NIP sah · TMT {{ cekNip.tmt }}
          </p>
        </div>
        <div class="grid gap-4 sm:grid-cols-3">
          <div>
            <span class="label">Jenis kelamin</span>
            <div class="flex gap-2">
              <label v-for="[v, l] in [['L', 'Laki-laki'], ['P', 'Perempuan']]" :key="v"
                     :class="['flex flex-1 cursor-pointer items-center justify-center rounded-xl border px-2 py-2.5 text-sm font-semibold',
                              f.jenis_kelamin === v ? (v === 'L' ? 'border-biru bg-biru/10 text-biru' : 'border-biru bg-biru/10 text-biru') : 'border-slate-300 dark:border-slate-600']">
                <input v-model="f.jenis_kelamin" type="radio" :value="v" class="sr-only" />{{ l }}
              </label>
            </div>
          </div>
          <div><label class="label" for="tpl">Tempat lahir</label><input id="tpl" v-model="f.tempat_lahir" class="masukan" /></div>
          <div><label class="label" for="tl">Tanggal lahir</label><input id="tl" v-model="f.tanggal_lahir" type="date" class="masukan" /></div>
        </div>
        <div v-if="props.lihatRahasia" class="grid gap-4 sm:grid-cols-2">
          <div>
            <label class="label" for="nik">NIK</label><input id="nik" v-model="f.nik" class="masukan kode" inputmode="numeric" maxlength="20" />
            <p v-if="galatNik" class="mt-1 text-xs text-rose-600">{{ galatNik }}</p>
          </div>
          <div><label class="label" for="nuptk">NUPTK</label><input id="nuptk" v-model="f.nuptk" class="masukan kode" inputmode="numeric" /></div>
        </div>
        <div v-else><label class="label" for="nuptk2">NUPTK</label><input id="nuptk2" v-model="f.nuptk" class="masukan kode" /></div>
        <section class="space-y-3 rounded-2xl border border-emerald-200 bg-emerald-50/50 p-3.5 dark:border-emerald-900 dark:bg-emerald-950/20">
          <h3 class="flex items-center gap-2 text-sm font-bold text-emerald-700 dark:text-emerald-300"><Ikon nama="Phone" :ukuran="16" /> Kontak</h3>
          <div class="grid gap-3 sm:grid-cols-2">
            <div><label class="label" for="wa">No. WhatsApp</label><input id="wa" v-model="f.no_wa" class="masukan kode" inputmode="tel" placeholder="0812…" /></div>
            <div><label class="label" for="em">Email</label><input id="em" v-model="f.email" type="email" class="masukan" /></div>
          </div>
          <div v-if="props.lihatRahasia"><label class="label" for="al">Alamat</label><textarea id="al" v-model="f.alamat" rows="2" class="masukan" /></div>
        </section>
      </template>

      <!-- Kepegawaian -->
      <template v-else-if="tab === 'kepegawaian'">
        <div>
          <span class="label">Status kepegawaian</span>
          <div class="grid grid-cols-3 gap-2">
            <label v-for="(s, i) in STATUS_KEPEGAWAIAN" :key="s"
                   :class="['flex cursor-pointer items-center justify-center rounded-xl border px-2 py-2.5 text-sm font-bold',
                            f.status_kepegawaian === s ? 'border-biru bg-biru text-white' : 'border-slate-300 dark:border-slate-600']">
              <input v-model="f.status_kepegawaian" type="radio" :value="s" class="sr-only" />{{ s }}
            </label>
          </div>
        </div>
        <div v-if="asn" class="grid grid-cols-2 gap-2">
          <label v-for="j in JENIS_ASN[f.status_kepegawaian]" :key="j"
                 :class="['flex cursor-pointer items-center justify-center rounded-xl border px-2 py-2 text-sm font-semibold', f.jenis_asn === j ? 'border-biru bg-biru/10 text-biru' : 'border-slate-300 dark:border-slate-600']">
            <input v-model="f.jenis_asn" type="radio" :value="j" class="sr-only" />{{ j }}
          </label>
        </div>
        <div class="grid gap-4 sm:grid-cols-2">
          <div><label class="label" for="jb">Jabatan</label><input id="jb" v-model="f.jabatan" class="masukan" placeholder="Guru Mata Pelajaran IPA" /></div>
          <div>
            <label class="label" for="gol">Golongan</label>
            <select v-if="pilihanGolongan.length" id="gol" v-model="f.golongan" class="masukan"><option value="">—</option><option v-for="x in pilihanGolongan" :key="x">{{ x }}</option></select>
            <input v-else id="gol" v-model="f.golongan" class="masukan" placeholder="—" />
          </div>
          <div>
            <label class="label" for="pk">Pangkat</label>
            <select v-if="f.status_kepegawaian === 'PNS'" id="pk" v-model="f.golongan" class="masukan">
              <option value="">—</option><option v-for="(pk, gl) in PANGKAT_PNS" :key="gl" :value="gl">{{ pk }} ({{ gl }})</option>
            </select>
            <input v-else id="pk" v-model="f.pangkat" class="masukan" />
          </div>
          <div>
            <label class="label" for="dp">Status Dapodik</label>
            <select id="dp" v-model="f.status_dapodik" class="masukan"><option value="">—</option><option v-for="x in pilihanDapodik" :key="x">{{ x }}</option></select>
          </div>
          <div><label class="label" for="ins">Instansi induk</label>
            <select id="ins" v-model="f.instansi_induk" class="masukan"><option v-for="(l, k) in INSTANSI" :key="k" :value="k">{{ l }}</option></select></div>
          <div v-if="asn"><label class="label" for="sk">SK penugasan di sekolah</label><input id="sk" v-model="f.sk_penugasan" class="masukan" placeholder="Nomor SK" /></div>
        </div>

        <!-- SK Penugasan / SK Honor (wajib untuk Honorer: dilampirkan di setiap SPJ pembayaran honor) -->
        <div v-if="!asn" class="space-y-3 rounded-2xl border border-amber-200 bg-amber-50/60 p-4 dark:border-amber-900 dark:bg-amber-950/20">
          <p class="flex items-center gap-2 font-semibold"><Ikon nama="FileBadge" :ukuran="17" class="text-amber-600" /> SK Penugasan / SK Honor <span class="lencana bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-200">wajib</span></p>
          <p class="text-xs text-slate-600 dark:text-slate-400">Berkas ini otomatis tersedia di rincian setiap pembayaran honor (tombol "SK Honor") untuk dilampirkan di SPJ.</p>
          <div class="grid gap-3 sm:grid-cols-2">
            <div class="sm:col-span-2"><label class="label" for="sk">Nomor SK</label><input id="sk" v-model="f.sk_penugasan" class="masukan kode" placeholder="800/…/UPT.SPF.SMPN.19/…/2026" /></div>
            <div><label class="label" for="sk-tg">Tanggal SK</label><input id="sk-tg" v-model="f.sk_penugasan_tanggal" type="date" class="masukan" /></div>
            <div><label class="label" for="sk-tmt">TMT / berlaku mulai</label><input id="sk-tmt" v-model="f.sk_penugasan_tmt" type="date" class="masukan" /></div>
          </div>
          <div class="flex flex-wrap items-center gap-2">
            <button v-if="f.berkas_sk_penugasan?.tautan" type="button" class="tombol-garis bg-white py-1.5 text-sm dark:bg-slate-900" @click="lihatBerkas = { b: f.berkas_sk_penugasan, j: 'SK Penugasan' }"><Ikon nama="Eye" :ukuran="15" class="text-biru" /> Lihat berkas</button>
            <label class="tombol-garis cursor-pointer bg-white py-1.5 text-sm dark:bg-slate-900"><Ikon :nama="unggah === 'berkas_sk_penugasan' ? 'RefreshCw' : 'Upload'" :ukuran="15" :class="unggah === 'berkas_sk_penugasan' && 'animate-spin'" /> {{ f.berkas_sk_penugasan?.tautan ? 'Ganti' : 'Unggah' }} PDF/JPG
              <input type="file" accept="application/pdf,image/*" class="sr-only" :disabled="!!unggah" @change="pilihBerkas('berkas_sk_penugasan', $event)" /></label>
            <span v-if="!f.berkas_sk_penugasan?.tautan" class="text-xs font-semibold text-amber-700 dark:text-amber-300">Belum diunggah</span>
          </div>
        </div>
        <p v-if="!gajiDiSekolah(f)" class="flex gap-2 rounded-xl bg-blue-50 p-3 text-sm text-blue-800 dark:bg-blue-950/40 dark:text-blue-200">
          <Ikon nama="Info" :ukuran="16" class="mt-0.5 shrink-0" />Tetap terdata sebagai pegawai sekolah, tetapi gaji, SKPG, dan KGB-nya diurus instansi induk, jadi tidak muncul di menu Gaji & KGB.
        </p>

        <!-- SK terakhir -->
        <div v-if="asn" class="space-y-3">
          <section class="rounded-2xl border border-blue-200 bg-blue-50/60 p-3.5 dark:border-blue-900 dark:bg-blue-950/20">
            <h3 class="mb-2.5 flex items-center gap-2 text-sm font-bold text-biru dark:text-blue-300"><Ikon nama="Award" :ukuran="16" /> SK Pangkat / Golongan / Jabatan terakhir</h3>
            <div class="grid gap-2.5 sm:grid-cols-2">
              <div class="sm:col-span-2"><label class="label" for="kpn">Nomor SK</label><input id="kpn" v-model="f.sk_kp_nomor" class="masukan" placeholder="800/…/BKPSDM/2024" /></div>
              <div><label class="label" for="kpt">Tanggal SK</label><input id="kpt" v-model="f.sk_kp_tanggal" type="date" class="masukan" /></div>
              <div><label class="label" for="kptmt">TMT</label><input id="kptmt" v-model="f.sk_kp_tmt" type="date" class="masukan" /></div>
            </div>
            <div v-if="props.lihatRahasia" class="mt-2.5 flex flex-wrap items-center gap-2">
              <button v-if="f.berkas_kp?.tautan" type="button" class="tombol-garis bg-white py-1.5 text-sm dark:bg-slate-900" @click="lihatBerkas = { b: f.berkas_kp, j: 'SK Pangkat terakhir' }"><Ikon nama="Eye" :ukuran="15" class="text-biru" /> Lihat berkas</button>
              <label class="tombol-garis cursor-pointer bg-white py-1.5 text-sm dark:bg-slate-900"><Ikon :nama="unggah === 'berkas_kp' ? 'RefreshCw' : 'Upload'" :ukuran="15" :class="unggah === 'berkas_kp' && 'animate-spin'" /> {{ f.berkas_kp?.tautan ? 'Ganti' : 'Unggah' }} PDF/JPG
                <input type="file" accept="application/pdf,image/*" class="sr-only" :disabled="!!unggah" @change="pilihBerkas('berkas_kp', $event)" /></label>
            </div>
          </section>
          <section class="rounded-2xl border border-teal-200 bg-teal-50/60 p-3.5 dark:border-teal-900 dark:bg-teal-950/20">
            <h3 class="mb-2.5 flex items-center gap-2 text-sm font-bold text-teal-700 dark:text-teal-300"><Ikon nama="TrendingUp" :ukuran="16" /> SK KGB terakhir</h3>
            <div class="grid gap-2.5 sm:grid-cols-2">
              <div class="sm:col-span-2"><label class="label" for="kgn">Nomor SK / Surat Pemberitahuan</label><input id="kgn" v-model="f.sk_kgb_nomor" class="masukan" /></div>
              <div><label class="label" for="kgt">Tanggal SK</label><input id="kgt" v-model="f.sk_kgb_tanggal" type="date" class="masukan" /></div>
              <div><label class="label" for="kgb">TMT KGB</label><input id="kgb" v-model="f.tmt_kgb_terakhir" type="date" class="masukan" /></div>
            </div>
            <div v-if="props.dasar" class="mt-2.5 grid grid-cols-2 gap-2.5">
              <div><label class="label" for="mkgt">Masa kerja (tahun)</label><input id="mkgt" v-model="g.mkg" type="number" min="0" max="40" class="masukan angka" /></div>
              <div><label class="label" for="mkgb">Masa kerja (bulan)</label><input id="mkgb" v-model="g.mkg_bulan" type="number" min="0" max="11" class="masukan angka" /></div>
            </div>
            <div v-if="props.lihatRahasia" class="mt-2.5 flex flex-wrap items-center gap-2">
              <button v-if="f.berkas_kgb?.tautan" type="button" class="tombol-garis bg-white py-1.5 text-sm dark:bg-slate-900" @click="lihatBerkas = { b: f.berkas_kgb, j: 'SK KGB terakhir' }"><Ikon nama="Eye" :ukuran="15" class="text-teal-600" /> Lihat berkas</button>
              <label class="tombol-garis cursor-pointer bg-white py-1.5 text-sm dark:bg-slate-900"><Ikon :nama="unggah === 'berkas_kgb' ? 'RefreshCw' : 'Upload'" :ukuran="15" :class="unggah === 'berkas_kgb' && 'animate-spin'" /> {{ f.berkas_kgb?.tautan ? 'Ganti' : 'Unggah' }} PDF/JPG
                <input type="file" accept="application/pdf,image/*" class="sr-only" :disabled="!!unggah" @change="pilihBerkas('berkas_kgb', $event)" /></label>
            </div>
          </section>
        </div>

        <section v-if="asn && props.lihatRahasia" class="rounded-2xl border border-violet-200 bg-violet-50/50 p-3.5 dark:border-violet-900 dark:bg-violet-950/20">
          <div class="mb-2 flex items-center gap-2">
            <h3 class="flex flex-1 items-center gap-2 text-sm font-bold text-violet-700 dark:text-violet-300"><Ikon nama="History" :ukuran="16" /> Riwayat karier ({{ riwayat.length }} SK)</h3>
            <button type="button" class="tombol-garis bg-white py-1 text-xs dark:bg-slate-900" @click="tambahLama.buka = !tambahLama.buka"><Ikon nama="CirclePlus" :ukuran="14" class="text-violet-600" /> SK lama</button>
          </div>
          <div v-if="tambahLama.buka" class="mb-3 grid gap-2 rounded-xl bg-white p-3 sm:grid-cols-2 dark:bg-slate-900">
            <select v-model="tambahLama.jenis" class="masukan" aria-label="Jenis SK"><option v-for="(x, k) in JENIS_SK" :key="k" :value="k">{{ x.label }}</option></select>
            <input v-model="tambahLama.nomor" class="masukan" placeholder="Nomor SK" aria-label="Nomor SK lama" />
            <label class="text-xs text-slate-500">Tanggal SK<input v-model="tambahLama.tanggal" type="date" class="masukan mt-1" /></label>
            <label class="text-xs text-slate-500">TMT<input v-model="tambahLama.tmt" type="date" class="masukan mt-1" /></label>
            <input v-model="tambahLama.golongan" class="masukan" placeholder="Golongan saat itu" aria-label="Golongan saat itu" />
            <label class="tombol-garis cursor-pointer justify-center"><Ikon :nama="unggah === 'lama' ? 'RefreshCw' : tambahLama.berkas ? 'CircleCheck' : 'Upload'" :ukuran="15" :class="unggah === 'lama' && 'animate-spin'" /> {{ tambahLama.berkas ? 'Berkas terunggah' : 'Unggah PDF/JPG' }}
              <input type="file" accept="application/pdf,image/*" class="sr-only" :disabled="!!unggah" @change="unggahLama" /></label>
            <button type="button" class="tombol-utama justify-center sm:col-span-2" @click="simpanLama"><Ikon nama="Plus" :ukuran="16" /> Masukkan ke riwayat</button>
          </div>
          <ol v-if="riwayat.length" class="relative space-y-2 border-l-2 border-violet-200 pl-4 dark:border-violet-800">
            <li v-for="x in riwayat" :key="x.id || x.jenis + x.nomor" class="relative rounded-xl bg-white p-2.5 text-sm shadow-sm dark:bg-slate-900">
              <span class="absolute -left-[1.4rem] top-3.5 h-3 w-3 rounded-full border-2 border-white bg-violet-500 dark:border-slate-900" />
              <div class="flex flex-wrap items-center gap-2">
                <span :class="['lencana', x.jenis === 'kp' ? 'bg-blue-50 text-biru dark:bg-blue-950/40' : 'bg-teal-50 text-teal-700 dark:bg-teal-950/40']"><Ikon :nama="JENIS_SK[x.jenis]?.ikon" :ukuran="11" /> {{ JENIS_SK[x.jenis]?.singkat }}</span>
                <b class="min-w-0 flex-1 truncate">{{ x.nomor || 'Tanpa nomor' }}</b>
                <button v-if="x.berkas?.tautan" type="button" class="tombol-garis px-2 py-1 text-xs" @click="lihatBerkas = { b: x.berkas, j: `${JENIS_SK[x.jenis]?.label} ${x.nomor || ''}` }"><Ikon nama="Eye" :ukuran="13" /> Lihat</button>
                <button v-if="x.id && f.riwayat_sk.some((y) => y.id === x.id)" type="button" class="grid h-7 w-7 place-items-center rounded-lg text-rose-500 hover:bg-rose-50" :aria-label="`Hapus riwayat ${x.nomor}`" @click="hapusRiwayat(x)"><Ikon nama="Trash2" :ukuran="14" /></button>
              </div>
              <p class="mt-0.5 text-xs text-slate-500">TMT {{ x.tmt ? tanggalPanjang(x.tmt) : '—' }} · SK {{ x.tanggal ? tanggalPanjang(x.tanggal) : '—' }}{{ x.golongan ? ` · ${x.golongan}` : '' }}{{ x.mkg != null && x.mkg !== '' ? ` · MKG ${x.mkg} th` : '' }}</p>
            </li>
          </ol>
          <p v-else class="text-xs text-slate-500">Belum ada SK tercatat. SK yang diisi/diunggah di atas otomatis masuk riwayat saat disimpan.</p>
        </section>

        <label class="flex cursor-pointer items-center gap-3 rounded-xl border border-slate-200 p-3 dark:border-slate-700">
          <input v-model="f.terima_tpg" type="checkbox" class="h-5 w-5 accent-biru" />
          <span><b class="block text-sm">Menerima TPG (tunjangan profesi)</b><span class="text-xs text-slate-500">Penerima TPG tidak boleh menerima honor dari BOSP.</span></span>
        </label>

        <!-- Status keaktifan -->
        <section :class="['rounded-2xl border p-3.5', nonaktif ? 'border-rose-200 bg-rose-50/60 dark:border-rose-900 dark:bg-rose-950/20' : 'border-emerald-200 bg-emerald-50/50 dark:border-emerald-900 dark:bg-emerald-950/20']">
          <h3 class="mb-2.5 flex items-center gap-2 text-sm font-bold"><Ikon :nama="STATUS_AKTIF[f.status_aktif]?.ikon || 'UserCheck'" :ukuran="16" /> Status bertugas</h3>
          <div class="grid gap-2.5 sm:grid-cols-3">
            <div><label class="label" for="sta">Status</label><select id="sta" v-model="f.status_aktif" class="masukan"><option v-for="(x, k) in STATUS_AKTIF" :key="k" :value="k">{{ x.label }}</option></select></div>
            <template v-if="nonaktif">
              <div><label class="label" for="tna">Mulai tanggal <span class="text-merah">*</span></label><input id="tna" v-model="f.tanggal_nonaktif" type="date" class="masukan" /></div>
              <div><label class="label" for="kna">Keterangan / nomor SK</label><input id="kna" v-model="f.ket_nonaktif" class="masukan" placeholder="Mis. SK Pensiun …" /></div>
            </template>
          </div>
          <p v-if="nonaktif" class="mt-2 text-xs text-slate-600 dark:text-slate-300">Data tetap tersimpan di kelompok <b>Nonaktif</b>. Mulai {{ f.tanggal_nonaktif ? tanggalPanjang(f.tanggal_nonaktif) : 'tanggal itu' }}, namanya tidak muncul lagi sebagai penerima dana BOS, gaji, maupun KGB.</p>
        </section>
        <div v-if="!asn && wajibHonorer.length && props.lihatRahasia" class="flex gap-2 rounded-xl bg-amber-50 p-3 text-sm text-amber-800 dark:bg-amber-900/30 dark:text-amber-200">
          <Ikon nama="TriangleAlert" :ukuran="17" class="mt-0.5" /><span>Honorer wajib dilengkapi: <b>{{ wajibHonorer.join(', ') }}</b>.</span>
        </div>
      </template>

      <!-- Keluarga & Pajak -->
      <template v-else-if="tab === 'keluarga'">
        <div class="grid gap-4 sm:grid-cols-3">
          <div>
            <label class="label" for="sk2">Status kawin</label>
            <select id="sk2" v-model="f.status_kawin" class="masukan"><option value="">—</option><option>Belum Kawin</option><option>Kawin</option><option>Cerai Hidup</option><option>Cerai Mati</option></select>
          </div>
          <div><label class="label" for="an">Jumlah anak</label><input id="an" v-model="f.anak" type="number" min="0" class="masukan angka" /></div>
          <div><label class="label" for="jw">Jumlah jiwa</label><input id="jw" v-model="f.jiwa" type="number" min="0" class="masukan angka" /></div>
        </div>
        <div v-if="['Kawin', 'Cerai Mati'].includes(f.status_kawin)"><label class="label" for="psg">Nama suami/istri <span class="font-normal text-slate-400">(tidak wajib)</span></label><input id="psg" v-model="f.nama_pasangan" class="masukan" /></div>
        <section class="rounded-2xl border border-pink-200 bg-pink-50/50 p-3.5 dark:border-pink-900 dark:bg-pink-950/20">
          <h3 class="mb-2 flex items-center gap-2 text-sm font-bold text-pink-700 dark:text-pink-300"><Ikon nama="Baby" :ukuran="16" /> Anak yang masuk tanggungan <span class="font-normal text-slate-500">(tidak wajib)</span></h3>
          <div v-for="(a, i) in f.anak_tanggungan" :key="i" class="mb-2 grid grid-cols-[1fr_auto] gap-2 sm:grid-cols-[1fr_10rem_10rem_auto]">
            <input v-model="a.nama" class="masukan col-span-2 sm:col-span-1" placeholder="Nama anak" :aria-label="`Nama anak ${i + 1}`" />
            <input v-model="a.tanggal_lahir" type="date" class="masukan" :aria-label="`Tanggal lahir anak ${i + 1}`" />
            <select v-model="a.status" class="masukan" :aria-label="`Status anak ${i + 1}`"><option>Anak kandung</option><option>Anak tiri</option><option>Anak angkat</option></select>
            <button type="button" class="grid h-11 w-11 place-items-center rounded-xl text-rose-500 hover:bg-rose-50" :aria-label="`Hapus anak ${i + 1}`" @click="f.anak_tanggungan.splice(i, 1)"><Ikon nama="Trash2" :ukuran="16" /></button>
          </div>
          <button type="button" class="tombol-garis bg-white text-sm dark:bg-slate-900" @click="tambahAnak"><Ikon nama="CirclePlus" :ukuran="15" class="text-pink-600" /> Tambah anak</button>
          <p class="mt-1.5 text-xs text-slate-500">Tunjangan anak dihitung maksimal 2 anak sesuai aturan gaji ASN.</p>
        </section>
        <div>
          <label class="label" for="npwp">NPWP pribadi</label><input id="npwp" v-model="f.npwp" class="masukan kode" placeholder="15 atau 16 digit" />
          <p v-if="galatNpwp" class="mt-1 text-xs text-rose-600">{{ galatNpwp }}</p>
          <p class="mt-1 text-xs text-slate-500">Dipakai untuk PPh 21 honor & bukti potong.</p>
        </div>
        <div class="flex gap-2 rounded-xl bg-slate-50 p-3 text-xs text-slate-600 dark:bg-slate-900/50 dark:text-slate-300">
          <Ikon nama="Lock" :ukuran="15" class="text-biru" /> Data di tab ini dan tab rekening hanya dapat dilihat Bendahara (Admin).
        </div>
      </template>

      <!-- Gaji & Rekening (Bendahara) -->
      <template v-else-if="tab === 'gaji'">
        <template v-if="bolehGaji">
        <div>
          <span class="label">Skema gaji</span>
          <div class="grid gap-2 sm:grid-cols-3">
            <label v-for="(x, k) in SKEMA_GAJI" :key="k"
                   :class="['cursor-pointer rounded-xl border p-3', g.skema === k ? 'border-biru bg-biru/5 dark:bg-blue-950/30' : 'border-slate-300 dark:border-slate-600']">
              <input v-model="g.skema" type="radio" :value="k" class="sr-only" />
              <span class="flex items-center gap-2 text-sm font-bold"><Ikon :nama="x.ikon" :ukuran="16" class="text-biru" /> {{ x.label }}</span>
              <span class="mt-0.5 block text-xs text-slate-500">{{ x.ket }}</span>
            </label>
          </div>
        </div>
        <template v-if="g.skema !== 'tetap'">
          <div class="grid gap-3 sm:grid-cols-3">
            <div><label class="label" for="dmkg">MKG (tahun)</label><input id="dmkg" v-model="g.mkg" type="number" min="0" max="40" class="masukan angka" /></div>
            <div><label class="label" for="dmkb">MKG (bulan)</label><input id="dmkb" v-model="g.mkg_bulan" type="number" min="0" max="11" class="masukan angka" /></div>
            <div><label class="label" for="dgp">Gaji pokok {{ g.skema === 'cpns80' ? '(100%)' : '' }}</label><InputAngka id="dgp" v-model="g.gaji_pokok" :desimal="0" class="masukan angka" :placeholder="tabelGp ? rupiah(tabelGp.gaji_pokok, { tanpaRp: true }) : 'Isi MKG'" /></div>
          </div>
          <p class="text-xs text-slate-500">Kosongkan gaji pokok agar diambil dari tabel gaji ({{ f.golongan || 'golongan belum diisi' }}, MKG {{ g.mkg || '—' }}): <b>{{ tabelGp ? rupiah(tabelGp.gaji_pokok) : '—' }}</b>.
            <template v-if="g.skema === 'cpns80'"> CPNS menerima 80%: <b>{{ rupiah(Math.round((Number(g.gaji_pokok) || tabelGp?.gaji_pokok || 0) * 0.8)) }}</b>.</template></p>
          <div class="grid gap-3 sm:grid-cols-3">
            <div><label class="label" for="dtf">Tunjangan fungsional</label><InputAngka id="dtf" v-model="g.tj_fungsional" :desimal="0" class="masukan angka" placeholder="Bawaan" /></div>
            <div><label class="label" for="dtp">Taperum</label><InputAngka id="dtp" v-model="g.taperum" :desimal="0" class="masukan angka" /></div>
            <div><label class="label" for="dpl">Potongan lain</label><InputAngka id="dpl" v-model="g.potongan_lain" :desimal="0" class="masukan angka" /></div>
          </div>
        </template>
        <template v-else>
          <div class="grid gap-3 sm:grid-cols-3">
            <div><label class="label" for="dgt">Gaji per bulan <span class="text-merah">*</span></label><InputAngka id="dgt" v-model="g.gaji_tetap" :desimal="0" class="masukan angka" /></div>
            <div><label class="label" for="dtt">Tunjangan tetap</label><InputAngka id="dtt" v-model="g.tunjangan_tetap" :desimal="0" class="masukan angka" placeholder="0" /></div>
            <div><label class="label" for="dbt">Potongan BPJS Kesehatan</label><InputAngka id="dbt" v-model="g.pot_bpjs_tetap" :desimal="0" class="masukan angka" placeholder="0" /></div>
            <div><label class="label" for="dpl2">Potongan lain</label><InputAngka id="dpl2" v-model="g.potongan_lain" :desimal="0" class="masukan angka" placeholder="0" /></div>
            <div class="sm:col-span-2"><label class="label" for="dkp">Keterangan potongan lain</label><input id="dkp" v-model="g.ket_potongan_lain" class="masukan" /></div>
          </div>
          <p class="text-xs text-slate-500">Nominal ditentukan sendiri sesuai keputusan daerah. Tunjangan keluarga, beras, dan iuran wajib ASN tidak dihitung.</p>
        </template>
        <p class="flex gap-2 rounded-xl bg-slate-50 p-3 text-xs text-slate-600 dark:bg-slate-900/50 dark:text-slate-300">
          <Ikon nama="Info" :ukuran="15" class="shrink-0 text-biru" /> Tunjangan keluarga, beras, PPh, dan tunjangan kinerja diatur lengkap di Kepegawaian → Dasar Gaji.
        </p>
        </template>
          <section class="rounded-2xl border border-blue-200 bg-blue-50/60 p-3.5 dark:border-blue-900 dark:bg-blue-950/20">
            <h3 class="mb-2.5 flex items-center gap-2 text-sm font-bold text-biru dark:text-blue-300"><Ikon nama="Landmark" :ukuran="16" /> Rekening utama <span class="font-normal text-slate-500">(dipakai di dokumen & transfer)</span></h3>
            <div class="grid gap-2.5 sm:grid-cols-3">
              <div><label class="label" for="bk">Bank</label><input id="bk" v-model="f.bank" class="masukan" placeholder="Bank Sulselbar" /></div>
              <div><label class="label" for="rk">No. rekening</label><input id="rk" v-model="f.no_rekening" class="masukan kode" inputmode="numeric" /></div>
              <div><label class="label" for="an2">Atas nama</label><input id="an2" v-model="f.atas_nama_rekening" class="masukan" /></div>
            </div>
          </section>
          <section v-for="(r, i) in f.rekening_lain" :key="i" class="rounded-2xl border border-slate-200 bg-slate-50/70 p-3.5 dark:border-slate-700 dark:bg-slate-900/40">
            <div class="mb-2 flex items-center gap-2">
              <h3 class="flex-1 text-sm font-bold">Rekening lain {{ i + 1 }}</h3>
              <button type="button" class="tombol-garis py-1 text-xs" @click="jadikanUtama(i)"><Ikon nama="Star" :ukuran="13" /> Jadikan utama</button>
              <button type="button" class="tombol px-2 py-1 text-rose-600" :aria-label="`Hapus rekening lain ${i + 1}`" @click="f.rekening_lain.splice(i, 1)"><Ikon nama="Trash2" :ukuran="15" /></button>
            </div>
            <div class="grid gap-2.5 sm:grid-cols-3">
              <input v-model="r.bank" class="masukan" placeholder="Bank" :aria-label="`Bank rekening lain ${i + 1}`" />
              <input v-model="r.no_rekening" class="masukan kode" inputmode="numeric" placeholder="No. rekening" :aria-label="`Nomor rekening lain ${i + 1}`" />
              <input v-model="r.atas_nama" class="masukan" placeholder="Atas nama" :aria-label="`Atas nama rekening lain ${i + 1}`" />
            </div>
          </section>
          <button type="button" class="tombol-garis" @click="tambahRekening"><Ikon nama="CirclePlus" :ukuran="16" class="text-biru" /> Tambah rekening bank lain</button>
      </template>


    </fieldset>

    <template v-if="props.bolehUbah" #kaki>
      <button class="tombol-utama" :disabled="!sah || props.menyimpan" @click="simpan">
        <Ikon :nama="props.menyimpan ? 'RefreshCw' : 'Save'" :ukuran="17" :class="props.menyimpan && 'animate-spin'" /> Simpan
      </button>
      <button class="tombol-garis" @click="emit('tutup')">Batal</button>
      <button v-if="props.pegawai?.id" class="tombol ml-auto text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40" @click="emit('hapus')"><Ikon nama="Trash2" :ukuran="16" /> Hapus</button>
      <p v-if="!f.nama.trim()" class="w-full text-xs text-slate-500">Nama wajib diisi.</p>
    </template>
    <PratinjauDrive v-if="lihatBerkas" :berkas="lihatBerkas.b" :judul="`${lihatBerkas.j} · ${f.nama}`" @tutup="lihatBerkas = null" />
  </Laci>
</template>
