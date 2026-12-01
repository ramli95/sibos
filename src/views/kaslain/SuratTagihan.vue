<script setup>
// Tagihan kolektif: surat pemberitahuan tagihan resmi (F4, satu surat per orang) + pesan WhatsApp per orang.
// Bisa semua orang yang menunggak, pilih beberapa, atau satu orang; gabungan beberapa pos (arisan, zakat, sosial …).
import { ref, computed } from 'vue'
import { pakaiKasLain } from './pakaiKasLain'
import { useAuth } from '@/stores/auth'
import { labelPeriode, labelDompet, rincianWa, jumlah } from '@/utils/kasLain'
import { rupiah, romawi, keIso } from '@/utils/format'
import Ikon from '@/components/Ikon.vue'
import Lembar from './Lembar.vue'
import KirimWaKas from './KirimWaKas.vue'
import CetakSurat from '@/components/cetak/CetakSurat.vue'
import DokSuratTagihan from '@/components/cetak/DokSuratTagihan.vue'

const props = defineProps({ orangAwal: { type: Object, default: null } })
const emit = defineEmits(['tutup'])
const auth = useAuth()
const kl = pakaiKasLain()
const { tagihan, orang, posUrut, namaPos, dompetAktif } = kl

const bulanIni = keIso().slice(0, 7)
const posPilih = ref(posUrut.value.map((p) => p.id))
const sampai = ref(bulanIni)
const tanggal = ref(keIso())
const nomorPola = ref(`…/KAS/${romawi(new Date().getMonth() + 1)}/${new Date().getFullYear()}`)
const mengetahui = ref(false)
const tunai = ref(auth.pengguna?.nama || '')
const rekeningId = ref(dompetAktif.value.find((d) => d.jenis === 'rekening' && d.utama)?.id || '')

const kunci = (t) => t.orang?.id || `nama:${t.orang?.nama}`
const daftar = computed(() => {
  const m = new Map()
  tagihan.value.filter((t) => t.status !== 'lunas' && posPilih.value.includes(t.pos_id) && String(t.periode) <= sampai.value).forEach((t) => {
    const k = kunci(t)
    if (!m.has(k)) m.set(k, { k, nama: t.orang?.nama, id: t.orang?.id, no: t.orang?.no_wa || orang.value.find((o) => o.id === t.orang?.id)?.no_wa || '', tagihan: [] })
    m.get(k).tagihan.push(t)
  })
  return [...m.values()].map((o) => ({ ...o, tagihan: o.tagihan.sort((a, b) => String(a.periode).localeCompare(String(b.periode))), sisa: jumlah(o.tagihan, 'sisa') })).sort((a, b) => a.nama.localeCompare(b.nama))
})
const awalPilih = props.orangAwal ? [props.orangAwal.id || `nama:${props.orangAwal.nama}`] : null
const dipilih = ref(awalPilih)
const terpilih = computed(() => daftar.value.filter((o) => !dipilih.value || dipilih.value.includes(o.k)))
function centang(k) { const s = new Set(dipilih.value || daftar.value.map((o) => o.k)); s.has(k) ? s.delete(k) : s.add(k); dipilih.value = [...s] }
const dicentang = (k) => !dipilih.value || dipilih.value.includes(k)

const cetak = ref(false)
const surat = computed(() => terpilih.value.map((o, i) => ({
  nomor: nomorPola.value.replace('…', String(i + 1).padStart(3, '0')), tanggal: tanggal.value, kepada: o.nama, mengetahui: mengetahui.value,
  rincian: o.tagihan.map((t) => ({ pos: namaPos(t.pos_id), periode: labelPeriode(t.periode), tagihan: t.nominal, dibayar: t.dibayar, sisa: t.sisa })),
  bayar: { tunai: tunai.value, rekening: rekeningId.value ? labelDompet(kl.cariDompet(rekeningId.value)) : '' },
  pengelola: { nama: auth.pengguna?.nama || '', nip: auth.pengguna?.nip || '', jabatan: 'Pengelola Kas' },
})))

// WhatsApp per orang; tanda centang setelah dibuka
const wa = ref(null)
const terkirim = ref(new Set())
function bukaWa(o) {
  const rek = rekeningId.value ? labelDompet(kl.cariDompet(rekeningId.value)) : ''
  wa.value = { o, data: () => ({ nama: o.nama, rincian: rincianWa(o.tagihan, namaPos), sisa: rupiah(o.sisa), pesan: rek ? `\nPembayaran dapat ditransfer ke ${rek}${tunai.value ? ` atau tunai kepada ${tunai.value}` : ''}.` : '' }) }
}
function tutupWa() { if (wa.value) terkirim.value = new Set([...terkirim.value, wa.value.o.k]); wa.value = null }
</script>

<template>
  <Lembar judul="Tagihan kolektif" sub="Surat resmi + WhatsApp" ikon="BellRing" chip="ikon-chip-peringatan" lebar="max-w-3xl" @tutup="emit('tutup')">
    <div>
      <p class="label">Jenis iuran yang ditagih</p>
      <div class="flex flex-wrap gap-2">
        <label v-for="p in posUrut" :key="p.id" :class="['flex cursor-pointer items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold', posPilih.includes(p.id) ? 'border-biru bg-biru/10 text-biru dark:text-blue-300' : 'border-slate-200 dark:border-slate-700']">
          <input v-model="posPilih" type="checkbox" :value="p.id" class="sr-only" /><Ikon :nama="p.ikon || 'WalletCards'" :ukuran="14" /> {{ p.nama }}</label>
      </div>
    </div>
    <div class="grid gap-3 sm:grid-cols-3">
      <div><label class="label" for="stg-sampai">Tunggakan sampai bulan</label><input id="stg-sampai" v-model="sampai" type="month" class="masukan" /></div>
      <div><label class="label" for="stg-tgl">Tanggal surat</label><input id="stg-tgl" v-model="tanggal" type="date" class="masukan" /></div>
      <div><label class="label" for="stg-no">Pola nomor (… = urut)</label><input id="stg-no" v-model="nomorPola" class="masukan kode" /></div>
    </div>
    <div class="grid gap-3 sm:grid-cols-2">
      <div><label class="label" for="stg-tunai">Bayar tunai kepada</label><input id="stg-tunai" v-model="tunai" class="masukan" placeholder="Nama pengelola" /></div>
      <div><label class="label" for="stg-rek">Rekening tujuan transfer</label>
        <select id="stg-rek" v-model="rekeningId" class="masukan"><option value="">— tanpa rekening —</option><option v-for="d in dompetAktif.filter((x) => x.jenis === 'rekening')" :key="d.id" :value="d.id">{{ labelDompet(d) }}</option></select></div>
    </div>
    <label class="flex items-center gap-2 text-sm"><input v-model="mengetahui" type="checkbox" class="h-4 w-4 accent-[#1A62E8]" /> Tambahkan "Mengetahui, Kepala Sekolah"</label>

    <div class="rounded-2xl border border-slate-200 dark:border-slate-700">
      <div class="flex flex-wrap items-center gap-2 border-b border-slate-100 p-2 text-xs dark:border-slate-800">
        <b class="flex-1">{{ terpilih.length }} dari {{ daftar.length }} orang · {{ rupiah(jumlah(terpilih, 'sisa')) }}</b>
        <button class="tombol-garis px-2.5 py-1 text-xs" @click="dipilih = null"><Ikon nama="CheckCheck" :ukuran="13" /> Semua</button>
        <button class="tombol-garis px-2.5 py-1 text-xs" @click="dipilih = []">Kosongkan</button>
      </div>
      <ul class="max-h-80 divide-y divide-slate-100 overflow-y-auto dark:divide-slate-800">
        <li v-for="o in daftar" :key="o.k" class="flex items-center gap-2 px-3 py-2 text-sm">
          <input type="checkbox" class="h-4 w-4 shrink-0 accent-[#1A62E8]" :checked="dicentang(o.k)" :aria-label="`Pilih ${o.nama}`" @change="centang(o.k)" />
          <span class="min-w-0 flex-1"><b class="block truncate">{{ o.nama }}</b><span class="block truncate text-xs text-slate-500">{{ o.tagihan.map((t) => `${namaPos(t.pos_id)} ${labelPeriode(t.periode)}`).join(' · ') }}</span></span>
          <b class="angka shrink-0 text-rose-600">{{ rupiah(o.sisa) }}</b>
          <button :class="['grid h-8 w-8 shrink-0 place-items-center rounded-lg', terkirim.has(o.k) ? 'bg-emerald-600 text-white' : 'bg-emerald-50 text-emerald-600 dark:bg-emerald-900/30']" :aria-label="`WhatsApp ${o.nama}`" :title="terkirim.has(o.k) ? 'Sudah dibuka' : 'Kirim WA'" @click="bukaWa(o)"><Ikon :nama="terkirim.has(o.k) ? 'CheckCheck' : 'MessageCircle'" :ukuran="15" /></button>
        </li>
        <li v-if="!daftar.length" class="p-6 text-center text-sm text-emerald-600"><Ikon nama="PartyPopper" class="mx-auto mb-1" /> Tidak ada tunggakan pada pilihan ini.</li>
      </ul>
    </div>
    <p class="text-xs text-slate-500">WhatsApp dibuka satu per satu (tombol hijau tiap nama). Pesan bisa dibintangi di WA agar tidak tenggelam.</p>
    <template #kaki>
      <button class="tombol-garis" @click="emit('tutup')">Tutup</button>
      <button class="tombol-utama" :disabled="!terpilih.length" @click="cetak = true"><Ikon nama="ScanEye" :ukuran="17" /> Preview {{ terpilih.length }} surat</button>
    </template>
  </Lembar>

  <KirimWaKas v-if="wa" :nama="wa.o.nama" :no="wa.o.no" :jenis="['tagih']" :acuan="`tagihan-kolektif:${wa.o.k}`" :data="wa.data" @tutup="tutupWa" />
  <CetakSurat v-if="cetak" :judul="`Surat Tagihan Iuran ${tanggal}`" @tutup="cetak = false">
    <template #default="{ profil, pejabat }">
      <div v-for="(s, i) in surat" :key="i" :style="i ? 'break-before: page; page-break-before: always' : ''">
        <DokSuratTagihan :profil="profil" :s="s" :kepsek="pejabat('kepala_sekolah', s.tanggal)" />
      </div>
    </template>
  </CetakSurat>
</template>
