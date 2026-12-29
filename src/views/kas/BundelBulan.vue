<script setup>
// Bundel laporan satu bulan: sampul, daftar kelengkapan, rekening koran, laporan ARKAS & SIMAKDA, pajak, penutupan kas, dan lampiran,
// berurutan dalam satu popup pratinjau → cetak, PDF, atau Drive. Bagian yang punya cetakan asli (bank/ARKAS/SIMAKDA) bisa memakai berkas aslinya.
import { ref, reactive, computed, watch } from 'vue'
import { useKas } from '@/stores/kas'
import { useAuth } from '@/stores/auth'
import { useNotifikasi } from '@/stores/notifikasi'
import { susunDokumen } from '@/views/cetak/susunCetak'
import { pakaiCetak } from '@/views/cetak/pakaiCetak'
import { periodeCetak } from '@/config/pusatCetak'
import { KELOMPOK_BUNDEL, bisaAsli, isiBundel } from '@/utils/bundel'
import { ambilAsli, unggahAsli, unggahLampiran, simpanBundel, pecahKoran, folderBulan } from '@/services/bundel'
import { AKUN_SIMAKDA, paguAkun } from '@/utils/simakda'
import { useRkas } from '@/stores/rkas'
import { idBerkas } from '@/utils/dokPajak'
import { namaPejabat } from '@/services/pejabat'
import { konfirmasi } from '@/utils/konfirmasi'
import { rupiah, tanggalPendek, NAMA_BULAN } from '@/utils/format'
import Ikon from '@/components/Ikon.vue'
import PratinjauCetak from '@/views/cetak/PratinjauCetak.vue'
import DokBuku from '@/components/cetak/DokBuku.vue'
import DokSampulBulan from '@/components/cetak/DokSampulBulan.vue'
import DokKelengkapan from '@/components/cetak/DokKelengkapan.vue'

const props = defineProps({ b: { type: Object, required: true } })
const kas = useKas()
const rkas = useRkas()
const auth = useAuth()
const notif = useNotifikasi()
const { profil, cetak, siap, muatData, pejabat, konteks } = pakaiCetak()
muatData().catch((e) => notif.kabari(e.message, 'galat'))

const per = computed(() => periodeCetak(`b${props.b.m + 1}`, kas.tahun))
const catatan = computed(() => props.b.tb.bundel || {})
const tanggal = ref(catatan.value.tanggal || props.b.akhir)
const nomor = ref(catatan.value.nomor || '')
const pembatas = ref(!!catatan.value.pembatas)
watch(() => catatan.value, (c) => { tanggal.value = c.tanggal || props.b.akhir; nomor.value = c.nomor || ''; pembatas.value = !!c.pembatas })
const ks = computed(() => pejabat('kepala_sekolah', tanggal.value))
const bendahara = computed(() => pejabat('bendahara_bosp', tanggal.value))
const ttd = computed(() => ({ kiri: { label: 'Mengetahui, Kepala Sekolah', pejabat: ks.value }, kanan: { label: 'Bendahara BOSP', pejabat: bendahara.value } }))

/* ---------- Dokumen buatan SIBOS ---------- */
const x = computed(() => (siap.value ? konteks(tanggal.value) : null))
const akun = computed(() => { const p = paguAkun(rkas.uraian); return AKUN_SIMAKDA.filter((a) => p[a.kode]) })
function susunLaporan(b) {
  if (!x.value) return []
  const opsi = { nomor: nomor.value, rekening: '', susunan: 'snp' }
  // Buku Subrincian Objek SIMAKDA: satu buku per akun yang ada transaksinya
  if (b.kunci === 'simakda-objek') return akun.value.map((a) => ({ ...susunDokumen('simakda', 'objek', x.value, per.value, { ...opsi, akun: a.kode }), id: `simakda-objek-${a.kode}` })).filter((d) => d.komponen && !d.kosong)
  return [susunDokumen(b.format, b.dok, x.value, per.value, opsi)].filter(Boolean)
}
const laporan = computed(() => new Map(props.b.bundel.filter((b) => b.format).map((b) => [b.kunci, susunLaporan(b)])))
const kosong = computed(() => new Set([...laporan.value].filter(([, d]) => siap.value && d.every((y) => y.kosong)).map(([k]) => k)))
const berkasBukti = (d) => d.filter((r) => idBerkas(r.dokumen.bukti_bayar))
const isi = computed(() => isiBundel({ bundel: catatan.value, koran: !!props.b.koran, kosong: kosong.value,
  pajak: { jumlah: props.b.sendiri.length, berkas: berkasBukti(props.b.sendiri).length }, siplah: { jumlah: props.b.siplah.length, berkas: berkasBukti(props.b.siplah).length } }))
const kelompok = computed(() => KELOMPOK_BUNDEL.map((k) => ({ ...k, isi: isi.value.filter((b) => b.kelompok === k.kunci) })))
const ikut = computed(() => isi.value.filter((b) => b.pakai && (b.status !== 'nihil' || b.format))) // laporan tanpa transaksi tetap dicetak (nihil)
const kurang = computed(() => isi.value.filter((b) => b.pakai && b.status === 'kurang'))

const lembar = reactive({}) // jumlah lembar per bagian, terisi saat bundel dibuka; dipakai Daftar Kelengkapan
watch(isi, (d) => d.forEach((b) => { if (b.asli?.lembar) lembar[b.kunci] = b.asli.lembar }), { immediate: true })
const teks = (judul, k) => ({ judul, ...k })
const buku = (id, judul, isiBuku, orientasi = 'portrait') => ({ id, judul, namaBerkas: `${judul} ${per.value.berkas}`, orientasi, komponen: DokBuku, props: { profil: profil.value, judul, subjudul: `Dana BOSP Reguler ${per.value.label}`, tanggal: tanggal.value, ttd: ttd.value, kecil: true, ...isiBuku } })

function dokumenBagian(b) {
  if (!profil.value) return []
  const id = b.kunci, namaBerkas = `${b.judul} ${per.value.berkas}`
  const tegak = cetak.value.portrait, tinggi = `${(33 - Number(tegak.atas) - Number(tegak.bawah) - 0.15).toFixed(2)}cm`
  if (id === 'sampul') return [{ id, judul: b.judul, namaBerkas, orientasi: 'portrait', komponen: DokSampulBulan, props: { profil: profil.value, bulan: props.b.nama, tahun: kas.tahun, tinggi, ks: ks.value, bendahara: bendahara.value,
    ringkasan: [['Saldo awal bulan', props.b.r.saldo_awal], ['Penerimaan', props.b.r.masuk], ['Pengeluaran', props.b.r.keluar], ['Saldo akhir bulan', props.b.r.saldo_akhir]] } }]
  if (id === 'kelengkapan') return [{ id, judul: b.judul, namaBerkas, orientasi: 'portrait', komponen: DokKelengkapan, props: { profil: profil.value, periode: per.value.label, lembar, ttd: ttd.value, tanggal: tanggal.value,
    kelompok: kelompok.value.filter((k) => k.huruf).map((k) => ({ ...k, isi: k.isi.filter((y) => y.pakai) })).filter((k) => k.isi.length) } }]
  if (b.asli) return [{ id, judul: b.judul, namaBerkas, ambil: () => ambilAsli(b.asli) }]
  if (id === 'koran') return props.b.koran ? [buku(id, 'Daftar Mutasi Rekening Koran', { baris: props.b.koran.mutasi || [], kolom: [
    teks('Tanggal', { nilai: (m) => tanggalPendek(m.tanggal), lebar: '2.1cm', rata: 'tengah' }), teks('Uraian', { nilai: (m) => m.uraian }),
    teks('Debet', { nilai: (m) => m.debit, lebar: '2.6cm', uang: true, jumlah: true }), teks('Kredit', { nilai: (m) => m.kredit, lebar: '2.6cm', uang: true, jumlah: true }), teks('Saldo', { nilai: (m) => m.saldo, lebar: '2.8cm', uang: true })],
    ringkasan: [['Saldo awal', props.b.koran.saldo_awal], ['Saldo akhir', props.b.koran.saldo_akhir]] })] : []
  const setoran = [...props.b.sendiri, ...props.b.siplah].sort((a, c) => a.tanggal.localeCompare(c.tanggal))
  if (id === 'pajak-daftar') return setoran.length ? [buku(id, 'Daftar Setoran Pajak', { baris: setoran, kolom: [
    teks('Tanggal', { nilai: (s) => tanggalPendek(s.tanggal), lebar: '2.1cm', rata: 'tengah' }), teks('Transaksi', { nilai: (s) => s.transaksi.map((t) => t.nama).join('; ') }), teks('Jenis Pajak', { nilai: (s) => s.jenis.join(', '), lebar: '2cm' }),
    teks('Kode Billing', { nilai: (s) => s.kode_billing || '-', lebar: '3cm', kode: true }), teks('NTPN / Bukti', { nilai: (s) => (s.kelompok === 'siplah' ? `Invoice SIPLah ${s.nomor}`.trim() : s.ntpn || '-'), lebar: '4.4cm' }), teks('Nilai (Rp)', { nilai: (s) => s.total, lebar: '2.4cm', uang: true, jumlah: true })] }, 'landscape')] : []
  if (id === 'pajak-bukti' || id === 'pajak-siplah') {
    const ada = berkasBukti(id === 'pajak-bukti' ? props.b.sendiri : props.b.siplah).sort((a, c) => a.tanggal.localeCompare(c.tanggal))
    return ada.length ? [{ id, judul: b.judul, namaBerkas, ambil: () => gabungBukti(ada) }] : []
  }
  return laporan.value.get(id) || []
}
// Bukti setor diambil dari Drive, disusun urut tanggal pada kertas F4 dengan keterangan di kakinya
const simpananBukti = new Map()
function gabungBukti(daftar) {
  const kunci = daftar.map((r) => idBerkas(r.dokumen.bukti_bayar)).join()
  if (!simpananBukti.has(kunci)) {
    const janji = (async () => {
      const { gabungKePdf } = await import('@/utils/gabungBerkas'), berkas = []
      for (const r of daftar) berkas.push({ blob: await ambilAsli(r.dokumen.bukti_bayar), kaki: `${(r.transaksi[0]?.nama || '').slice(0, 70)} · ${r.jenis.join(', ')} ${rupiah(r.total)} · ${tanggalPendek(r.tanggal)}${r.ntpn ? ` · NTPN ${r.ntpn}` : r.nomor ? ` · Invoice ${r.nomor}` : ''}` })
      return gabungKePdf(berkas)
    })()
    janji.catch(() => simpananBukti.delete(kunci))
    simpananBukti.set(kunci, janji)
  }
  return simpananBukti.get(kunci)
}

/* ---------- Popup ---------- */
const lihat = ref('') // '' tertutup · 'semua' · kunci bagian
const dokumen = computed(() => {
  if (!lihat.value || !siap.value) return []
  if (lihat.value !== 'semua') return dokumenBagian(isi.value.find((b) => b.kunci === lihat.value) || {})
  const tegak = cetak.value.portrait, tinggi = `${(33 - Number(tegak.atas) - Number(tegak.bawah) - 0.15).toFixed(2)}cm`
  return kelompok.value.flatMap((k) => {
    const bagian = k.isi.filter((b) => ikut.value.includes(b)), d = bagian.flatMap((b) => dokumenBagian(b).map((y) => ({ ...y, bagian: b.kunci })))
    if (!d.length || !k.huruf || !pembatas.value) return d
    return [{ id: `pembatas-${k.kunci}`, judul: k.judul, orientasi: 'portrait', komponen: DokSampulBulan, props: { profil: profil.value, bulan: props.b.nama, tahun: kas.tahun, tinggi, bagian: { huruf: k.huruf, judul: k.judul, isi: bagian.map((b) => b.judul) } } }, ...d]
  })
})
const namaPaket = computed(() => `Bundel Laporan BOSP ${per.value.berkas}`)
function catatLembar(h) {
  const per2 = {}
  dokumen.value.forEach((d) => { if (h[d.id]) per2[d.bagian || d.id] = (per2[d.bagian || d.id] || 0) + h[d.id] })
  if (lihat.value === 'semua') Object.entries(per2).forEach(([k, n]) => { if (lembar[k] !== n) lembar[k] = n })
}
async function tersimpan(h) {
  if (lihat.value !== 'semua' || !auth.isAdmin) return
  await ubah({ arsip: { nama: h.nama, tautan: h.tautan, id_berkas_drive: h.id_berkas_drive || '', waktu: new Date().toISOString() } }, `Mengarsipkan ${namaPaket.value} ke Drive`)
}

/* ---------- Simpan pilihan ---------- */
async function ubah(data, ket) { try { await simpanBundel(props.b.id, data, ket); await kas.segarkanTutup() } catch (e) { notif.kabari(e.message, 'galat') } }
const alih = (b) => ubah({ pakai: { [b.kunci]: !b.pakai } }, `${b.pakai ? 'Mengeluarkan' : 'Memasukkan'} ${b.judul} ${b.pakai ? 'dari' : 'ke'} bundel ${per.value.berkas}`)
const simpanAturan = () => ubah({ tanggal: tanggal.value === props.b.akhir ? null : tanggal.value, nomor: nomor.value.trim(), pembatas: pembatas.value }, `Mengatur bundel ${per.value.berkas}`)

/* ---------- Unggah berkas asli & lampiran ---------- */
const pilihBerkas = ref(null)
const tujuan = ref(null) // bagian yang dipilih, atau 'lain'
const mengunggah = ref('')
function pilih(b) { tujuan.value = b; pilihBerkas.value.click() }
async function terima(e) {
  const files = [...(e.target.files || [])], b = tujuan.value
  e.target.value = ''
  if (!files.length) return
  mengunggah.value = b.kunci
  try {
    if (b.kunci === 'lain') { for (const f of files) await unggahLampiran({ file: f, id: props.b.id, judul: f.name.replace(/\.[a-z0-9]+$/i, '').replace(/[_-]+/g, ' ').trim(), lain: kas.tutupBulan(props.b.id)?.bundel?.lain || [] }).then(() => kas.segarkanTutup()) }
    else if (b.kunci === 'koran' && /\.pdf$/i.test(files[0].name)) await terimaKoranAsli(files[0], b)
    else await unggahAsli({ file: files[0], id: props.b.id, kunci: b.kunci, lama: b.asli })
    await kas.segarkanTutup()
    notif.kabari('Berkas tersimpan di Drive dan masuk bundel.')
  } catch (err) { notif.kabari(`Gagal mengunggah: ${err.message}`, 'galat') } finally { mengunggah.value = '' }
}
/** PDF rekening koran beberapa bulan: halamannya dibagi per bulan, sekalian untuk bulan lain bila disetujui */
async function terimaKoranAsli(file, b) {
  const daftar = await pecahKoran(file, kas.tahun).catch(() => []), ini = daftar.find((d) => d.id === props.b.id), lain = daftar.filter((d) => d.id !== props.b.id)
  if (daftar.length && !ini) throw new Error(`berkas ini memuat ${daftar.map((d) => NAMA_BULAN[Number(d.id.slice(5)) - 1]).join(', ')}, bukan ${props.b.nama}.`)
  await unggahAsli({ file: ini?.file || file, id: props.b.id, kunci: 'koran', lama: b.asli })
  if (lain.length && await konfirmasi(`Berkas ini juga memuat ${lain.map((d) => NAMA_BULAN[Number(d.id.slice(5)) - 1]).join(', ')}. Masukkan halamannya ke bundel bulan-bulan itu juga?`, { judul: 'Pakai untuk bulan lain', ya: 'Masukkan', tidak: `Hanya ${props.b.nama}` }))
    for (const d of lain) await unggahAsli({ file: d.file, id: d.id, kunci: 'koran', lama: kas.tutupBulan(d.id)?.bundel?.asli?.koran })
}
async function lepas(b) {
  if (!(await konfirmasi(b.lampiran ? `Keluarkan ${b.judul} dari bundel?` : `Lepas berkas asli ${b.judul}? Bagian ini kembali memakai buatan SIBOS.`, { judul: 'Lepas berkas', ya: 'Lepas', nada: 'peringatan' }))) return
  if (b.lampiran) await ubah({ lain: (catatan.value.lain || []).filter((y) => y.kunci !== b.kunci) }, `Mengeluarkan lampiran ${b.judul} dari bundel`)
  else { delete lembar[b.kunci]; await ubah({ asli: { [b.kunci]: null } }, `Melepas berkas asli ${b.judul} dari bundel`) }
}
const GAYA = { siap: ['CircleCheck', 'text-emerald-600'], nihil: ['Minus', 'text-slate-400'], kurang: ['TriangleAlert', 'text-amber-600'] }
const bisaLihat = (b) => !!b.asli || !!b.format || b.kelompok === 'awal' || (b.kunci === 'koran' ? !!props.b.koran : b.kunci === 'pajak-bukti' ? !!berkasBukti(props.b.sendiri).length : b.kunci === 'pajak-siplah' ? !!berkasBukti(props.b.siplah).length : b.status !== 'nihil')
</script>

<template>
  <div class="space-y-4">
    <section class="kartu space-y-3 p-4 sm:p-5" data-tur="tutup-bundel">
      <div class="flex flex-wrap items-center gap-3">
        <div class="min-w-0 flex-1 basis-60">
          <p class="font-bold">{{ ikut.length }} bagian masuk bundel {{ b.nama }}</p>
          <p :class="['text-sm', kurang.length ? 'text-amber-700 dark:text-amber-300' : 'text-emerald-700 dark:text-emerald-300']">{{ kurang.length ? `Belum lengkap: ${kurang.map((k) => k.judul).join(', ')}` : 'Semua bagian lengkap' }}</p>
        </div>
        <button type="button" class="tombol-utama" :disabled="!siap" @click="lihat = 'semua'"><Ikon :nama="siap ? 'ScanEye' : 'RefreshCw'" :ukuran="18" :class="!siap && 'animate-spin'" /> Pratinjau & cetak bundel</button>
      </div>
      <div class="grid gap-3 border-t border-slate-100 pt-3 dark:border-slate-800 sm:grid-cols-[minmax(0,13rem)_minmax(0,1fr)_auto]">
        <div><label class="label" for="bd-tgl">Tanggal tanda tangan</label><input id="bd-tgl" v-model="tanggal" type="date" class="masukan" :disabled="!auth.isAdmin" @change="simpanAturan" /><p class="mt-1 flex items-center gap-1 text-xs text-slate-500"><Ikon nama="UserCheck" :ukuran="13" class="shrink-0" /> <span class="truncate">{{ namaPejabat(ks) || 'Kepala sekolah belum diatur' }}</span></p></div>
        <div><label class="label" for="bd-nomor">Nomor SPTJM</label><input id="bd-nomor" v-model="nomor" class="masukan" placeholder="421/600/UPT.SPF.SMPN.19/VI/2026" :disabled="!auth.isAdmin" @change="simpanAturan" /></div>
        <label class="flex items-center gap-2 text-sm font-semibold sm:pt-7 sm:self-start"><input v-model="pembatas" type="checkbox" class="h-5 w-5 accent-biru" :disabled="!auth.isAdmin" @change="simpanAturan" /> Lembar pembatas</label>
      </div>
      <p v-if="catatan.arsip" class="flex items-center gap-2 text-xs text-slate-500"><Ikon nama="FileCheck" :ukuran="15" class="shrink-0 text-emerald-600" /> <a :href="catatan.arsip.tautan" target="_blank" rel="noopener" class="truncate text-biru underline">{{ catatan.arsip.nama }}</a> <span class="shrink-0">di Drive, {{ tanggalPendek(String(catatan.arsip.waktu).slice(0, 10)) }}</span></p>
    </section>

    <div class="grid items-start gap-4 xl:grid-cols-2">
    <section v-for="k in kelompok" :key="k.kunci" :class="['kartu min-w-0 overflow-hidden', k.nada]">
      <h3 class="flex items-center gap-3 border-b border-slate-100 px-4 py-3 font-bold dark:border-slate-800"><span class="grid h-9 w-9 shrink-0 place-items-center rounded-xl sorot-chip"><Ikon :nama="k.ikon" :ukuran="18" /></span> <span class="min-w-0 flex-1">{{ k.judul }}</span>
        <button v-if="k.kunci === 'lain' && auth.isAdmin" type="button" class="tombol-garis px-3 py-1.5 text-xs" :disabled="!!mengunggah" @click="pilih({ kunci: 'lain' })"><Ikon :nama="mengunggah === 'lain' ? 'RefreshCw' : 'Paperclip'" :ukuran="15" :class="['text-biru', mengunggah === 'lain' && 'animate-spin']" /> Tambah lampiran</button></h3>
      <ul class="divide-y divide-slate-100 dark:divide-slate-800">
        <li v-for="x2 in k.isi" :key="x2.kunci" class="flex items-center gap-3 px-4 py-2.5">
          <input type="checkbox" class="h-5 w-5 shrink-0 accent-biru" :checked="x2.pakai" :disabled="!auth.isAdmin" :aria-label="`Ikutkan ${x2.judul}`" @change="alih(x2)" />
          <div :class="['min-w-0 flex-1', !x2.pakai && 'opacity-50']"><p class="flex items-start gap-1.5 text-sm font-semibold"><Ikon :nama="GAYA[x2.status][0]" :ukuran="16" :class="['mt-0.5 shrink-0', GAYA[x2.status][1]]" /> {{ x2.judul }}</p>
            <p v-if="x2.ket || lembar[x2.kunci]" class="pl-[1.4rem] text-xs text-slate-500">{{ [x2.ket, lembar[x2.kunci] && `${lembar[x2.kunci]} lembar`].filter(Boolean).join(' · ') }}</p></div>
          <div class="flex shrink-0 items-center gap-1.5">
            <template v-if="auth.isAdmin && bisaAsli(x2)">
              <button type="button" class="tombol-garis px-2.5 py-1.5 text-xs" :disabled="!!mengunggah" :title="x2.asli ? 'Ganti berkas asli' : 'Pakai berkas asli'" @click="pilih(x2)"><Ikon :nama="mengunggah === x2.kunci ? 'RefreshCw' : 'FileUp'" :ukuran="15" :class="['text-biru', mengunggah === x2.kunci && 'animate-spin']" /> <span class="max-sm:sr-only">{{ x2.asli ? 'Ganti' : 'Berkas asli' }}</span></button>
            </template>
            <button v-if="auth.isAdmin && x2.asli" type="button" class="tombol-garis px-2.5 py-1.5 text-rose-600" :aria-label="`Lepas berkas ${x2.judul}`" title="Lepas berkas" @click="lepas(x2)"><Ikon nama="Unlink" :ukuran="15" /></button>
            <button type="button" class="tombol-garis px-2.5 py-1.5 text-xs" :disabled="!siap || !bisaLihat(x2)" :aria-label="`Pratinjau ${x2.judul}`" @click="lihat = x2.kunci"><Ikon nama="ScanEye" :ukuran="15" class="text-biru" /> <span class="max-sm:sr-only">Lihat</span></button>
          </div>
        </li>
      </ul>
    </section>
    </div>
    <input ref="pilihBerkas" type="file" accept=".pdf,.jpg,.jpeg,.png" class="hidden" :multiple="tujuan?.kunci === 'lain'" @change="terima" />

    <PratinjauCetak v-if="lihat" :dokumen="dokumen" :cetak="cetak" :judul="lihat === 'semua' ? namaPaket : isi.find((y) => y.kunci === lihat)?.judul || ''" :nama-paket="namaPaket" :jalur-drive="folderBulan(b.id)" :memuat="!siap" pesan-kosong="Belum ada isi untuk bagian ini." @tutup="lihat = ''" @hitung="catatLembar" @tersimpan="tersimpan" />
  </div>
</template>
