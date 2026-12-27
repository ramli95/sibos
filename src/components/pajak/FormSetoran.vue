<script setup>
// Catat/ubah setoran pajak (kode billing, NTPN, dokumen). Dipakai Pajak Terutang dan Riwayat Setoran.
// Dokumennya terhubung dengan Arsip ke Drive transaksi: berkas yang sudah ada di sana dipakai dan dibaca otomatis,
// dan yang diunggah di sini langsung tercatat di arsip transaksinya — satu berkas cukup diunggah sekali.
import { ref, reactive, computed, onMounted, onBeforeUnmount } from 'vue'
import { useKas } from '@/stores/kas'
import { useBelanja } from '@/stores/belanja'
import { useNotifikasi } from '@/stores/notifikasi'
import { simpanSetoran, hapusSetoran } from '@/services/kas'
import { catatArsipPajak, hapusArsip, muatBelanja } from '@/services/belanja'
import { modePratinjau } from '@/services/supabase'
import { unggahBerkas, ambilBerkas } from '@/services/penghubung'
import { bacaDokumenPajak } from '@/services/bacaDokumenPajak'
import { rapiNtpn } from '@/utils/bacaPajak'
import { dokUntukSetoran, berkasSama, berkasSetoran, lepasBerkasPajak } from '@/utils/dokPajak'
import { konfirmasi } from '@/utils/konfirmasi'
import { WARNA_PAJAK } from '@/config/pajak'
import { ASAL_SETORAN, DOKUMEN_SETORAN, dokSetoran, asalDariCara } from '@/config/setoranPajak'
import { rupiah, tanggalPendek, keIso } from '@/utils/format'
import Ikon from '@/components/Ikon.vue'
import Laci from '@/components/Laci.vue'
import PilihBulan from '@/components/PilihBulan.vue'
import PratinjauDrive from '@/components/PratinjauDrive.vue'
import IsianNtpn from './IsianNtpn.vue'

// Isi salah satu: kewajiban (setoran baru) atau setoran (ubah)
const props = defineProps({ kewajiban: { type: Array, default: () => [] }, setoran: { type: Object, default: null } })
const emit = defineEmits(['tutup', 'tersimpan', 'pajak'])
const kas = useKas()
const belanja = useBelanja()
const notif = useNotifikasi()

function awal() {
  if (props.setoran) {
    const s = JSON.parse(JSON.stringify(props.setoran))
    // Pajak yang jenisnya pernah diubah di belanja: butirnya mengikuti pajak yang sekarang
    const butir = (s.butir || []).map((x) => {
      const p = kas.kewajiban.find((k) => k.id_setoran === s.id && k.id_butir === x.id_pajak)
      return p ? { ...x, id_pajak: p.id, jenis: p.jenis, uraian: p.uraian } : { ...x, uraian: belanja.daftar.find((b) => b.id === x.id_belanja)?.nama_pekerjaan || 'Transaksi sudah dihapus' }
    })
    return { dari: 'bank', bnu: '', no_terima_simakda: '', ...s, dokumen: dokSetoran(s), butir }
  }
  const t = props.kewajiban, akhir = t.map((p) => p.tgl_pungut).sort().at(-1) || ''
  const asal = new Set(t.map((p) => (p.cara === 'luar' ? 'luar' : asalDariCara(p.cara_pajak))))
  return {
    tanggal: keIso() < akhir ? akhir : keIso(), kode_billing: '', ntpn: '', no_terima_simakda: '', bnu: '', masa: (akhir || keIso()).slice(0, 7), dari: asal.size === 1 ? [...asal][0] : 'bank', catatan: '', dokumen: {},
    butir: t.map((p) => ({ id_pajak: p.id, id_belanja: p.id_belanja, jenis: p.jenis, nilai: p.nilai, no_bupot: '', uraian: p.uraian })),
  }
}
const form = reactive(awal())
const total = computed(() => form.butir.reduce((s, x) => s + (Number(x.nilai) || 0), 0))
const jenis = computed(() => [...new Set(form.butir.map((x) => x.jenis))])
const idBelanja = computed(() => [...new Set(form.butir.map((x) => x.id_belanja))])
// Faktur hanya untuk PPN; bukti potong hanya untuk PPh yang dipotong
const dokPerlu = computed(() => DOKUMEN_SETORAN.filter((d) => form.dokumen[d.kunci]?.tautan || (d.kunci === 'faktur' ? jenis.value.includes('PPN') : d.kunci === 'bupot' ? jenis.value.some((j) => !['PPN', 'PPh 22'].includes(j)) : true)))
let ditutup = false
onBeforeUnmount(() => { ditutup = true })

/* ---------- Isi dibaca di perangkat: kode billing, NTPN, tanggal, nomor bukti potong ---------- */
const infoNtpn = ref(null)
const ntpnCocok = ref(false)
const hasilBaca = ref('')
const membaca = ref('')
const nominalBukti = ref(0) // nominal di bukti bayar bila berbeda dengan pajaknya
function terapkan(semua, label) {
  // PDF gabungan: ambil hanya halaman untuk setoran ini
  const hal = [...new Set(semua.map((x) => x.halaman))]
  const kode = String(form.kode_billing || '').replace(/\D/g, '')
  const pas = hal.length < 2 ? hal[0] : hal.find((n) => semua.some((x) => x.halaman === n && kode && x.h.kode_billing === kode)) || hal.find((n) => !kode && semua.some((x) => x.halaman === n && x.h.nominal === total.value))
  if (!pas) { hasilBaca.value = hal.length ? `Berkas ini memuat ${hal.length} setoran. Pakai tombol "Baca e-billing/NTPN" agar terbagi sendiri.` : ''; return [] }
  const isiHalaman = semua.filter((x) => x.halaman === pas)
  const terisi = [], beda = []
  const isi = (k, v, nama) => { if (!v) return; const kini = k === 'ntpn' ? rapiNtpn(form[k]) : String(form[k] || ''); if (!kini) { form[k] = v; terisi.push(nama) } else if (kini !== v) beda.push(nama) }
  for (const { h, ntpn } of isiHalaman) {
    if (['ebilling', 'bukti_bayar'].includes(h.jenis)) isi('kode_billing', h.kode_billing, 'kode billing')
    if (h.jenis === 'bukti_bayar') {
      if (h.ntpn && !rapiNtpn(form.ntpn)) { infoNtpn.value = ntpn; ntpnCocok.value = false }
      isi('ntpn', h.ntpn, 'NTPN')
      if (h.tanggal && h.tanggal !== form.tanggal && !form.id) { form.tanggal = h.tanggal; terisi.push('tanggal setor') } else if (h.tanggal && h.tanggal !== form.tanggal) beda.push(`tanggal setor (${tanggalPendek(h.tanggal)})`)
    }
    if (h.jenis === 'bupot' && h.no_bupot) { const x = form.butir.find((b) => !b.no_bupot && !['PPN', 'PPh 22'].includes(b.jenis) && (b.nilai === h.nominal || form.butir.length === 1)); if (x) { x.no_bupot = h.no_bupot; terisi.push('nomor bukti potong') } }
    if (h.nominal && ['ebilling', 'bukti_bayar'].includes(h.jenis) && h.nominal !== total.value) beda.push(`nominal (${rupiah(h.nominal)})`)
    if (h.jenis === 'bukti_bayar' && h.nominal) nominalBukti.value = h.nominal
  }
  const teks = [terisi.length && `Terisi dari ${label}: ${[...new Set(terisi)].join(', ')}.`, beda.length && `Berbeda dengan isian: ${[...new Set(beda)].join(', ')}.`].filter(Boolean).join(' ')
  if (teks) hasilBaca.value = teks
  return isiHalaman
}
const baca = (file) => bacaDokumenPajak(file, { kemajuan: (t) => { membaca.value = t }, henti: () => ditutup })

/* ---------- Berkas yang sudah ada di arsip transaksi ---------- */
const arsip = computed(() => dokUntukSetoran(form.butir, belanja.daftar, kas.setoran, form.id))
const tersedia = (k) => arsip.value[k].filter((x) => !berkasSama(x, form.dokumen[k]))
// Transaksi yang seluruh pajaknya ada di setoran ini → berkas arsipnya pasti milik setoran ini
const sendiri = computed(() => idBelanja.value.every((id) => kas.kewajiban.filter((p) => p.id_belanja === id && p.cara !== 'mitra').length <= form.butir.filter((x) => x.id_belanja === id).length))
const perluBaca = (k) => (k === 'ebilling' ? !form.kode_billing : k === 'bukti_bayar' ? !rapiNtpn(form.ntpn) || !form.kode_billing : k === 'bupot' ? form.butir.some((x) => !x.no_bupot) : false)
async function pakaiArsip(k, x, { otomatis = false } = {}) {
  const d = DOKUMEN_SETORAN.find((y) => y.kunci === k)
  if (!otomatis || sendiri.value) form.dokumen = { ...form.dokumen, [k]: berkasSetoran(x) }
  if (modePratinjau || !perluBaca(k)) return
  membaca.value = `Membaca ${d.label} dari arsip…`
  try {
    const isi = await ambilBerkas(berkasSetoran(x).id_berkas_drive)
    if (ditutup) return
    const semua = await baca(new File([isi], x.nama || 'berkas', { type: isi.type }))
    if (ditutup || !semua.length) return
    if (otomatis && !sendiri.value) { // beberapa pajak di transaksi ini: dipakai hanya bila nominalnya sama
      if (!semua.some((y) => y.h.nominal === total.value)) return
      form.dokumen = { ...form.dokumen, [k]: berkasSetoran(x) }
    }
    terapkan(semua, `arsip (${d.label})`)
  } catch { /* gagal mengambil/membaca tidak menghalangi pencatatan */ } finally { membaca.value = '' }
}
onMounted(async () => {
  for (const d of dokPerlu.value) {
    if (form.dokumen[d.kunci]?.tautan) continue
    for (const x of [...arsip.value[d.kunci]].reverse().slice(0, sendiri.value ? 1 : 4)) {
      if (ditutup || form.dokumen[d.kunci]?.tautan) break
      await pakaiArsip(d.kunci, x, { otomatis: true })
    }
  }
})

/* ---------- Unggah & lepas ---------- */
const mengunggah = ref('')
async function unggah(e, d) {
  const file = e.target.files?.[0]
  e.target.value = ''
  if (!file) return
  mengunggah.value = d.kunci
  let terbaca = []
  try { const semua = await baca(file); if (!ditutup && semua.length) terbaca = terapkan(semua, d.label) } catch { /* tidak terbaca: tetap diunggah */ } finally { membaca.value = '' }
  try {
    const nama = `${d.label} ${form.ntpn || form.kode_billing || ''} ${file.name}`.replace(/\s+/g, ' ').trim()
    const h = modePratinjau ? { id_berkas_drive: `contoh-${Date.now().toString(36)}`, tautan: '#', nama } : await unggahBerkas(file, [String(form.tanggal || keIso()).slice(0, 4), 'Pajak', d.folder], nama)
    const simpanan = { id_berkas_drive: h.id_berkas_drive, tautan: h.tautan, nama: h.nama || file.name }
    const lama = form.dokumen[d.kunci]
    // e-billing dan bukti bayar dalam satu berkas: keduanya memakai berkas yang sama
    const ikut = [...new Set(terbaca.map((x) => x.h.jenis))].filter((k) => k !== d.kunci && !form.dokumen[k]?.tautan && DOKUMEN_SETORAN.some((y) => y.kunci === k))
    form.dokumen = { ...form.dokumen, ...Object.fromEntries(ikut.map((k) => [k, simpanan])), [d.kunci]: simpanan }
    for (const k of [d.kunci, ...ikut]) (await catatArsipPajak(idBelanja.value, k, simpanan, { ganti: k === d.kunci ? lama : null })).forEach((b) => belanja.ganti(b))
    notif.kabari(`${d.label} terunggah dan masuk arsip transaksi.${form.id || form.ntpn ? ' Tekan Simpan setoran.' : ''}`)
  } catch (err) { notif.kabari(err.message, 'galat') } finally { mengunggah.value = '' }
}
async function lepas(d) {
  const berkas = form.dokumen[d.kunci]
  const punya = kas.setoran.filter((s) => s.id === form.id)
  const daftar = belanja.daftar.filter((b) => idBelanja.value.includes(b.id))
  const tempat = [...new Set(daftar.flatMap((b) => lepasBerkasPajak(b, berkas, punya).tempat))]
  if (tempat.length && !(await konfirmasi(`Lepas "${berkas.nama || d.label}"? Berkas ini dilepas dari: ${tempat.join(', ')}. Berkas di Drive tidak dihapus.`))) return
  try {
    if (tempat.length) for (const b of daftar) { kas.ubahSetoranLokal(await hapusArsip(b, 'setoran', d.kunci, berkas, { setoran: punya })); const baru = await muatBelanja(b.id); if (baru) belanja.ganti(baru) }
    const { [d.kunci]: _x, ...sisa } = form.dokumen
    form.dokumen = sisa
  } catch (e) { notif.kabari(e.message, 'galat') }
}

/* ---------- Simpan ---------- */
const menyimpan = ref(false)
async function simpan() {
  const f = form
  if (!f.tanggal) { notif.kabari('Isi tanggal setor.', 'galat'); return }
  if (!f.ntpn && !f.dokumen.bukti_bayar?.tautan && !(await konfirmasi('Belum ada NTPN atau bukti bayar. Catat sebagai sudah dibayar?', { nada: 'peringatan' }))) return
  if (f.ntpn && rapiNtpn(f.ntpn).length !== 16 && !(await konfirmasi('NTPN biasanya 16 karakter. Tetap simpan?'))) return
  if (f.kode_billing && String(f.kode_billing).replace(/\D/g, '').length !== 15 && !(await konfirmasi('Kode billing biasanya 15 digit. Tetap simpan?'))) return
  if (infoNtpn.value?.ragu?.length && !ntpnCocok.value && rapiNtpn(f.ntpn) === infoNtpn.value.teks && !(await konfirmasi('Huruf NTPN yang ditandai kuning belum dicocokkan dengan gambar. Tetap simpan?'))) return
  if (nominalBukti.value && f.dokumen.bukti_bayar?.tautan && nominalBukti.value !== total.value && !(await konfirmasi(`Bukti bayarnya ${rupiah(nominalBukti.value)}, sedangkan pajak yang dicatat ${rupiah(total.value)}. Tetap simpan?`, { nada: 'peringatan' }))) return
  menyimpan.value = true
  try {
    const { id, bukti: _b, ...isi } = JSON.parse(JSON.stringify(f))
    isi.bukti = null // digantikan dokumen.bukti_bayar
    isi.butir = isi.butir.map(({ uraian: _x, ...b }) => b)
    isi.ntpn = rapiNtpn(f.ntpn)
    isi.kode_billing = String(f.kode_billing || '').replace(/\D/g, '')
    await simpanSetoran(id || null, isi)
    notif.kabari(id ? 'Setoran diperbarui.' : `Setoran ${rupiah(total.value)} tercatat. Lihat di Riwayat Setoran.`)
    await kas.segarkan()
    emit('tersimpan')
    emit('tutup')
  } catch (e) { notif.kabari(e.message, 'galat') } finally { menyimpan.value = false }
}
async function hapus() {
  if (!(await konfirmasi('Hapus setoran ini? Pajaknya kembali ke daftar Belum dibayar. Berkas di arsip transaksi tetap ada.'))) return
  try { await hapusSetoran(props.setoran); await kas.segarkan(); emit('tersimpan'); emit('tutup') } catch (e) { notif.kabari(e.message, 'galat') }
}
const lihat = ref(null)
</script>

<template>
  <Laci :judul="form.id ? 'Ubah setoran pajak' : 'Catat setoran pajak'" :subjudul="`${form.butir.length} pajak · ${rupiah(total)}`" ikon="Landmark" lebar="max-w-2xl" @tutup="emit('tutup')">
    <div class="space-y-5 p-4 sm:p-5">
      <!-- Transaksi -->
      <section>
        <p class="label">Pajak yang disetor</p>
        <div class="divide-y divide-slate-100 rounded-xl border border-slate-200 dark:divide-slate-800 dark:border-slate-700">
          <div v-for="(x, i) in form.butir" :key="x.id_pajak" class="space-y-1.5 p-2.5">
            <div class="flex items-start gap-2 text-sm"><span :class="['lencana shrink-0', WARNA_PAJAK[x.jenis]]">{{ x.jenis }}</span>
              <RouterLink :to="`/belanja/lihat/${x.id_belanja}`" class="line-clamp-2 min-w-0 flex-1 font-semibold hover:text-biru" title="Buka transaksi">{{ x.uraian }}</RouterLink><b class="angka shrink-0">{{ rupiah(x.nilai) }}</b>
              <button v-if="form.butir.length > 1" type="button" class="rounded p-1 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40" :aria-label="`Keluarkan ${x.uraian}`" @click="form.butir.splice(i, 1)"><Ikon nama="X" :ukuran="15" /></button></div>
            <input v-if="x.jenis !== 'PPN' && x.jenis !== 'PPh 22'" v-model="x.no_bupot" class="masukan kode py-1.5 text-xs" placeholder="Nomor bukti potong e-Bupot (opsional)" :aria-label="`Nomor bukti potong ${x.uraian}`" />
          </div>
        </div>
      </section>

      <!-- Dokumen -->
      <section class="rounded-2xl border border-dashed border-slate-300 p-3 dark:border-slate-600">
        <p class="mb-2 flex items-center gap-2 text-sm font-semibold"><Ikon nama="Paperclip" :ukuran="16" class="text-biru" /> <span>Dokumen setoran <span class="font-normal text-slate-500">· terhubung ke arsip transaksi</span></span></p>
        <div class="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <div v-for="d in dokPerlu" :key="d.kunci" :class="['min-w-0 rounded-xl border p-2.5', form.dokumen[d.kunci]?.tautan ? 'border-emerald-300 bg-emerald-50/60 dark:border-emerald-800 dark:bg-emerald-950/20' : 'border-slate-200 dark:border-slate-700']">
            <div class="flex items-start gap-2">
              <span :class="['grid h-7 w-7 shrink-0 place-items-center rounded-lg', form.dokumen[d.kunci]?.tautan ? 'ikon-chip-sukses' : 'ikon-chip']"><Ikon :nama="form.dokumen[d.kunci]?.tautan ? 'Check' : d.ikon" :ukuran="15" /></span>
              <div class="min-w-0 flex-1"><p class="text-sm font-semibold">{{ d.label }}</p><p class="truncate text-[11px] text-slate-500" :title="form.dokumen[d.kunci]?.nama || d.ket">{{ form.dokumen[d.kunci]?.nama || d.ket }}</p></div>
            </div>
            <div class="mt-2 flex flex-wrap gap-1.5">
              <button v-if="form.dokumen[d.kunci]?.tautan" type="button" class="tombol-garis px-2 py-1 text-xs" @click="lihat = { ...form.dokumen[d.kunci], judul: d.label }"><Ikon nama="ScanEye" :ukuran="14" class="text-biru" /> Preview</button>
              <label class="tombol-garis cursor-pointer px-2 py-1 text-xs"><Ikon :nama="mengunggah === d.kunci ? 'RefreshCw' : 'Upload'" :ukuran="14" :class="mengunggah === d.kunci && 'animate-spin'" /> {{ form.dokumen[d.kunci]?.tautan ? 'Ganti' : 'Unggah' }}
                <input type="file" accept="application/pdf,image/*" class="sr-only" :disabled="!!mengunggah" @change="unggah($event, d)" /></label>
              <button v-if="form.dokumen[d.kunci]?.tautan" type="button" class="tombol px-2 py-1 text-xs text-rose-600" @click="lepas(d)"><Ikon nama="X" :ukuran="14" /> Lepas</button>
            </div>
            <button v-for="x in form.dokumen[d.kunci]?.tautan ? [] : tersedia(d.kunci)" :key="x.id" type="button" class="mt-1.5 flex w-full items-center gap-1.5 rounded-lg bg-teal-50 px-2 py-1 text-left text-[11px] font-semibold text-teal-800 hover:bg-teal-100 dark:bg-teal-950/30 dark:text-teal-200" @click="pakaiArsip(d.kunci, x)"><Ikon nama="Archive" :ukuran="12" class="shrink-0" /> <span class="min-w-0 flex-1 truncate">{{ x.nama }}</span> Pakai</button>
          </div>
        </div>
        <p v-if="membaca" class="mt-2 flex items-center gap-1.5 text-xs font-semibold text-biru"><Ikon nama="RefreshCw" :ukuran="13" class="animate-spin" /> {{ membaca }}</p>
        <p v-else-if="hasilBaca" class="mt-2 flex items-start gap-1.5 rounded-lg bg-blue-50 p-2 text-xs font-semibold text-blue-900 dark:bg-blue-950/40 dark:text-blue-200"><Ikon nama="ScanSearch" :ukuran="14" class="mt-px shrink-0" /> {{ hasilBaca }}</p>
        <p v-if="!form.id && !form.ntpn && !form.dokumen.bukti_bayar?.tautan" class="mt-2 text-xs text-slate-500">Belum dibayar? Unggah e-billing saja lalu tutup. Pajaknya tetap di daftar Belum dibayar.</p>
      </section>

      <div class="grid gap-3 sm:grid-cols-2">
        <div><label class="label" for="st-bil">Kode billing (15 digit)</label><input id="st-bil" v-model="form.kode_billing" inputmode="numeric" class="masukan kode" placeholder="0xxxxxxxxxxxxxx" /></div>
        <IsianNtpn id="st-ntpn" v-model="form.ntpn" v-model:cocok="ntpnCocok" :info="infoNtpn" />
        <div><label class="label" for="st-tgl">Tanggal setor</label><input id="st-tgl" v-model="form.tanggal" type="date" class="masukan" /></div>
        <div><label class="label" for="st-masa">Masa pajak</label><PilihBulan id="st-masa" v-model="form.masa" /></div>
        <div><label class="label" for="st-bnu">BNU ARKAS setor pajak</label><input id="st-bnu" v-model="form.bnu" class="masukan kode" placeholder="BNU …" /></div>
        <div><label class="label" for="st-sim">No. Terima SIMAKDA (opsional)</label><input id="st-sim" v-model="form.no_terima_simakda" class="masukan kode" placeholder="00016-1.01.0.00.0.00.01.0047-2026" /></div>
      </div>
      <div v-if="jenis.length > 1" class="grid gap-2 sm:grid-cols-2">
        <label v-for="j in jenis" :key="j" class="text-xs text-slate-500">BNU {{ j }}<input :value="form.bnu_jenis?.[j] || ''" class="masukan kode py-1.5" @input="form.bnu_jenis = { ...(form.bnu_jenis || {}), [j]: $event.target.value }" /></label>
      </div>
      <section>
        <p class="label">Dibayar dari</p>
        <div class="grid gap-2 sm:grid-cols-2">
          <label v-for="a in ASAL_SETORAN" :key="a.nilai" :class="['flex cursor-pointer gap-2.5 rounded-xl border p-2.5 text-sm transition', form.dari === a.nilai ? 'border-biru bg-blue-50 ring-1 ring-biru/40 dark:bg-blue-950/30' : 'border-slate-200 hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800/40']">
            <input v-model="form.dari" type="radio" :value="a.nilai" class="sr-only" />
            <Ikon :nama="a.ikon" :ukuran="18" :class="['mt-0.5 shrink-0', a.warna]" />
            <span><b>{{ a.label }}</b><span class="block text-xs text-slate-500">{{ a.ket }}</span></span>
          </label>
        </div>
        <p v-if="form.dari === 'tunai'" class="mt-1 text-xs text-amber-600">Setoran lama ini tercatat “Kas tunai sekolah”. Pilih salah satu di atas untuk memperbaruinya.</p>
      </section>
    </div>
    <template #kaki>
      <button class="tombol-utama" :disabled="menyimpan || !!mengunggah" @click="simpan"><Ikon :nama="menyimpan ? 'RefreshCw' : 'Save'" :ukuran="17" :class="menyimpan && 'animate-spin'" /> Simpan setoran</button>
      <button class="tombol-garis" @click="emit('tutup')">Tutup</button>
      <button v-if="idBelanja.length === 1" type="button" class="tombol text-biru" title="Ubah jenis atau nilai pajaknya" @click="emit('pajak', idBelanja[0])"><Ikon nama="Percent" :ukuran="16" /> <span class="hidden sm:inline">Ubah pajak</span></button>
      <button v-if="form.id" class="tombol ml-auto text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40" @click="hapus"><Ikon nama="Trash2" :ukuran="16" /> Hapus</button>
    </template>
    <PratinjauDrive v-if="lihat" :berkas="lihat" :judul="lihat.judul || 'Dokumen setoran pajak'" @tutup="lihat = null" />
  </Laci>
</template>
