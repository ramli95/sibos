<script setup>
// Rekonsiliasi → Saldo & Input (gabungan Uji Paralel dan Tandai): saldo akhir tiap bulan di SIBOS, ARKAS, SIMAKDA, dan bank,
// serta transaksi yang belum diinput. Saldo ARKAS/SIMAKDA diambil dari BKU yang diunggah; bulan tanpa dokumen diisi tangan
// dan disimpan di tutup_buku, sama dengan yang dipakai Buku Kas → Tutup Buku.
import InputAngka from '@/components/InputAngka.vue'
import { ref, computed, watch } from 'vue'
import { useKas } from '@/stores/kas'
import { useBelanja } from '@/stores/belanja'
import { useRekon } from '@/stores/rekon'
import { useAuth } from '@/stores/auth'
import { useNotifikasi } from '@/stores/notifikasi'
import { simpanTutupBuku } from '@/services/kas'
import { tandaiInput } from '@/services/belanja'
import { bnuTransaksi } from '@/utils/belanja'
import { terbuktiDiArkas } from '@/utils/samakanBnu'
import { rekonBulan, idBulan } from '@/utils/rekonsiliasi'
import { rupiah, tanggalPendek, keIso, NAMA_BULAN } from '@/utils/format'
import { konfirmasi } from '@/utils/konfirmasi'
import Ikon from '@/components/Ikon.vue'

const kas = useKas()
const belanja = useBelanja()
const rekon = useRekon()
const auth = useAuth()
const notif = useNotifikasi()
const kini = new Date()
const bulan = ref(kini.getFullYear() === kas.tahun ? Math.max(0, kini.getMonth() - (kini.getDate() <= 10 ? 1 : 0)) : 11)

const saldoDok = computed(() => new Map((rekon.hasilSemua?.saldo || []).map((s) => [s.bulan, s])))
const semua = computed(() => NAMA_BULAN.map((nama, i) => { const id = idBulan(kas.tahun, i); return { nama, i, ...rekonBulan({ baris: kas.baris, belanja: belanja.daftar, koran: kas.koran, tutup: kas.tutupBulan(id), dok: saldoDok.value.get(id), tahun: kas.tahun, bulan: i }) } }))
const tampil = computed(() => semua.value.filter((m) => m.ada_mutasi || m.transaksi.length || m.arkas != null || m.simakda != null || m.koran != null))
const r = computed(() => semua.value[bulan.value])
const SUMBER = [['arkas', 'ARKAS'], ['simakda', 'SIMAKDA'], ['koran', 'Rek. koran']]
const NADA = { cocok: 'bg-emerald-500', selisih: 'bg-amber-500', belum: 'bg-slate-300 dark:bg-slate-600' }
const warna = (s) => (s == null ? 'text-slate-400' : s === 0 ? 'text-emerald-600 dark:text-emerald-400' : 'font-bold text-rose-600 dark:text-rose-400')
const sudah = (m, j) => m.transaksi.length - (j === 'arkas' ? m.belumArkas : m.belumSimakda)
const ringkas = computed(() => SUMBER.map(([k, l]) => { const d = tampil.value.filter((m) => m.selisih[k] != null); return [l, d.filter((m) => m.selisih[k] === 0).length, d.length] }).filter((x) => x[2]))

/* ---------- Saldo yang belum ada dokumennya ---------- */
const isi = ref({ saldo_arkas: '', saldo_simakda: '', catatan: '' })
watch([bulan, () => kas.tutup], () => { const t = kas.tutupBulan(r.value.id) || {}; isi.value = { saldo_arkas: t.saldo_arkas ?? '', saldo_simakda: t.saldo_simakda ?? '', catatan: t.catatan || '' } }, { immediate: true })
async function simpan() {
  const id = r.value.id, data = { catatan: isi.value.catatan, status: kas.tutupBulan(id)?.status || 'terbuka' }
  for (const k of ['arkas', 'simakda']) if (!r.value.dariDokumen[k]) { const v = isi.value[`saldo_${k}`]; data[`saldo_${k}`] = v === '' || v == null ? null : Number(v) }
  try {
    await simpanTutupBuku(id, data, `Saldo ${NAMA_BULAN[bulan.value]} ${kas.tahun}: ARKAS ${data.saldo_arkas ?? r.value.arkas ?? '-'}, SIMAKDA ${data.saldo_simakda ?? r.value.simakda ?? '-'}`)
    await kas.segarkan()
    notif.kabari('Saldo tersimpan.')
  } catch (e) { notif.kabari(e.code === 'permission-denied' ? 'Ditolak: akun Anda tidak berhak menyimpan data ini.' : e.message, 'galat') }
}

/* ---------- Tanda sudah diinput ---------- */
const sibuk = ref('')
async function tandai(daftar, jenis, isSudah) {
  if (!daftar.length) return
  sibuk.value = jenis
  try { (await tandaiInput(daftar, jenis, isSudah ? keIso() : '')).forEach((b) => belanja.ganti(b)) } catch (e) { notif.kabari(e.message, 'galat') } finally { sibuk.value = '' }
}
const terbukti = computed(() => terbuktiDiArkas(belanja.daftar, rekon.dok).filter((b) => !b.input_arkas))
async function tandaiTerbukti() {
  const d = terbukti.value
  if (!(await konfirmasi(`Tandai ${d.length} transaksi sudah diinput ke ARKAS? Nomor BNU dan nilainya sama dengan dokumen ARKAS yang diunggah.`, { nada: 'info', ya: 'Tandai', judul: 'Tandai dari dokumen ARKAS' }))) return
  await tandai(d, 'arkas', true)
  notif.kabari(`${d.length} transaksi ditandai sudah masuk ARKAS.`)
}
</script>

<template>
  <div class="space-y-5">
    <section class="kartu overflow-hidden" data-tur="rekon-bulan">
      <div class="flex flex-wrap items-center gap-3 border-b border-slate-100 p-4 dark:border-slate-800">
        <span class="grid h-10 w-10 place-items-center rounded-xl ikon-chip-tosca"><Ikon nama="Scale" :ukuran="19" /></span>
        <div class="min-w-0 flex-1"><h2 class="judul-bagian">Saldo akhir bulan</h2>
          <p class="text-xs text-slate-500">Sama dengan SIBOS: <template v-for="([l, n, dari], i) in ringkas" :key="l"><template v-if="i"> · </template>{{ l }} <b :class="n === dari ? 'text-emerald-600' : 'text-rose-600'">{{ n }}/{{ dari }}</b></template><template v-if="!ringkas.length">belum ada pembanding</template></p></div>
        <button v-if="auth.isAdmin && terbukti.length" type="button" class="tombol-utama" :disabled="!!sibuk" @click="tandaiTerbukti"><Ikon :nama="sibuk ? 'RefreshCw' : 'CopyCheck'" :ukuran="17" :class="sibuk && 'animate-spin'" /> Tandai {{ terbukti.length }} yang ada di ARKAS</button>
      </div>

      <!-- Layar lebar -->
      <div class="hidden overflow-x-auto md:block">
        <table class="w-full text-sm">
          <thead class="bg-slate-50 text-xs text-slate-500 dark:bg-slate-800/60"><tr>
            <th class="px-3 py-2.5 text-left">Bulan</th><th class="px-3 py-2.5 text-right">Belanja</th><th class="px-3 py-2.5 text-right">Saldo SIBOS</th>
            <th v-for="[k, l] in SUMBER" :key="k" class="px-3 py-2.5 text-right">{{ l }}</th><th class="px-3 py-2.5 text-center">Input ARKAS</th><th class="px-3 py-2.5 text-center">Input SIMAKDA</th></tr></thead>
          <tbody class="divide-y divide-slate-100 dark:divide-slate-800">
            <tr v-for="m in tampil" :key="m.i" :class="['cursor-pointer align-top', bulan === m.i ? 'bg-biru/8 dark:bg-blue-400/10' : 'hover:bg-slate-50 dark:hover:bg-slate-800/40']" @click="bulan = m.i">
              <td class="whitespace-nowrap px-3 py-2.5 font-semibold"><button type="button" class="flex items-center gap-2" :aria-pressed="bulan === m.i"><span :class="['h-2 w-2 rounded-full', NADA[m.status]]" />{{ m.nama }}</button></td>
              <td class="angka whitespace-nowrap px-3 py-2.5 text-right">{{ rupiah(m.belanja, { tanpaRp: true }) }}</td>
              <td class="angka whitespace-nowrap px-3 py-2.5 text-right font-bold">{{ rupiah(m.saldo.bku, { tanpaRp: true }) }}</td>
              <td v-for="[k] in SUMBER" :key="k" :class="['angka whitespace-nowrap px-3 py-2.5 text-right', warna(m.selisih[k])]">{{ m[k] == null ? '—' : rupiah(m[k], { tanpaRp: true }) }}<span v-if="m.selisih[k]" class="block text-[11px]">{{ m.selisih[k] > 0 ? '+' : '' }}{{ rupiah(m.selisih[k], { tanpaRp: true }) }}</span></td>
              <td v-for="j in ['arkas', 'simakda']" :key="j" class="px-3 py-2.5 text-center"><span v-if="m.transaksi.length" :class="['lencana angka', sudah(m, j) === m.transaksi.length ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300' : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300']">{{ sudah(m, j) }}/{{ m.transaksi.length }}</span></td>
            </tr>
          </tbody>
        </table>
      </div>
      <!-- HP -->
      <ul class="divide-y divide-slate-100 dark:divide-slate-800 md:hidden">
        <li v-for="m in tampil" :key="m.i"><button type="button" :class="['w-full px-4 py-3 text-left text-sm', bulan === m.i && 'bg-biru/8 dark:bg-blue-400/10']" :aria-pressed="bulan === m.i" @click="bulan = m.i">
          <span class="flex items-center gap-2"><span :class="['h-2 w-2 rounded-full', NADA[m.status]]" /><b class="flex-1">{{ m.nama }}</b><b class="angka">{{ rupiah(m.saldo.bku) }}</b></span>
          <span class="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 pl-4 text-xs"><span v-for="[k, l] in SUMBER" :key="k" :class="warna(m.selisih[k])">{{ l }} {{ m.selisih[k] == null ? '—' : m.selisih[k] === 0 ? 'sama' : `${m.selisih[k] > 0 ? '+' : ''}${rupiah(m.selisih[k], { tanpaRp: true })}` }}</span>
            <span v-if="m.transaksi.length" class="text-slate-500">Input {{ sudah(m, 'arkas') }}/{{ m.transaksi.length }} · {{ sudah(m, 'simakda') }}/{{ m.transaksi.length }}</span></span></button></li>
      </ul>
      <p v-if="!tampil.length" class="p-8 text-center text-sm text-slate-500">Belum ada transaksi tahun ini.</p>
      <p class="border-t border-slate-100 px-4 py-2.5 text-xs text-slate-500 dark:border-slate-800">Hijau = sama dengan SIBOS, merah = berbeda beserta selisihnya. ARKAS dan SIMAKDA diambil dari BKU di tab <RouterLink to="/rekonsiliasi/dokumen" class="font-semibold text-biru">Dokumen</RouterLink>.</p>
    </section>

    <section v-if="auth.isAdmin" class="kartu grid gap-3 p-4 sm:grid-cols-[1fr_1fr_2fr_auto] sm:items-end" data-tur="rekon-saldo">
      <div v-for="[k, l] in SUMBER.slice(0, 2)" :key="k"><label class="label" :for="`r-${k}`">Saldo {{ l }} {{ NAMA_BULAN[bulan] }}</label>
        <p v-if="r.dariDokumen[k]" :id="`r-${k}`" class="flex items-center gap-1.5 rounded-xl bg-slate-50 px-3.5 py-2.5 text-sm dark:bg-slate-800/60"><b class="angka">{{ rupiah(r[k]) }}</b><Ikon nama="FileCheck" :ukuran="15" class="ml-auto text-emerald-600" /><span class="text-xs text-slate-500">dari BKU</span></p>
        <InputAngka v-else :id="`r-${k}`" v-model="isi[`saldo_${k}`]" class="masukan angka" :placeholder="`BKU ${l} belum diunggah`" /></div>
      <div><label class="label" for="r-cat">Catatan selisih</label><input id="r-cat" v-model="isi.catatan" class="masukan" placeholder="mis. bunga Oktober belum dicatat di SIMAKDA" /></div>
      <button class="tombol-utama" @click="simpan"><Ikon nama="Save" :ukuran="17" /> Simpan</button>
    </section>

    <!-- Status input transaksi -->
    <section class="kartu overflow-hidden" data-tur="rekon-input">
      <div class="flex flex-wrap items-center gap-3 border-b border-slate-100 p-4 dark:border-slate-800">
        <span class="grid h-10 w-10 place-items-center rounded-xl ikon-chip"><Ikon nama="ListChecks" :ukuran="19" /></span>
        <div class="min-w-0 flex-1"><h2 class="judul-bagian">Transaksi lunas {{ NAMA_BULAN[bulan] }} {{ kas.tahun }}</h2>
          <p class="text-xs text-slate-500">{{ r.transaksi.length }} transaksi · belum ARKAS <b>{{ r.belumArkas }}</b> · belum SIMAKDA <b>{{ r.belumSimakda }}</b></p></div>
        <template v-if="auth.isAdmin && r.transaksi.length">
          <button class="tombol-garis px-3 py-1.5 text-xs" :disabled="!!sibuk || !r.belumArkas" @click="tandai(r.transaksi.filter((b) => !b.input_arkas), 'arkas', true)"><Ikon :nama="sibuk === 'arkas' ? 'RefreshCw' : 'CopyCheck'" :ukuran="14" :class="['text-[#B7820A]', sibuk === 'arkas' && 'animate-spin']" /> Semua ARKAS</button>
          <button class="tombol-garis px-3 py-1.5 text-xs" :disabled="!!sibuk || !r.belumSimakda" @click="tandai(r.transaksi.filter((b) => !b.input_simakda), 'simakda', true)"><Ikon :nama="sibuk === 'simakda' ? 'RefreshCw' : 'CopyCheck'" :ukuran="14" :class="['text-[#167A6B]', sibuk === 'simakda' && 'animate-spin']" /> Semua SIMAKDA</button>
        </template>
      </div>
      <p v-if="!r.transaksi.length" class="p-8 text-center text-sm text-slate-500">Tidak ada transaksi lunas bulan ini.</p>
      <ul v-else class="divide-y divide-slate-100 dark:divide-slate-800">
        <li v-for="b in r.transaksi" :key="b.id" class="flex items-center gap-3 px-4 py-2.5 text-sm">
          <div class="min-w-0 flex-1"><RouterLink :to="`/belanja/lihat/${b.id}`" class="block font-semibold leading-snug hover:text-biru">{{ b.nama_pekerjaan }}</RouterLink>
            <p class="text-xs text-slate-500">{{ tanggalPendek(b.tgl_lunas) }} · <span class="kode">{{ bnuTransaksi(b) || 'tanpa BNU' }}</span> · <b class="angka text-slate-700 dark:text-slate-200">{{ rupiah(b.total) }}</b></p></div>
          <button v-for="[j, l] in SUMBER.slice(0, 2)" :key="j" type="button" :disabled="!auth.isAdmin || !!sibuk" :aria-pressed="!!b[`input_${j}`]" :aria-label="`${b.nama_pekerjaan} sudah diinput ke ${l}`" :title="b[`input_${j}`] ? `Ditandai ${tanggalPendek(b[`input_${j}`])}` : 'Belum diinput'" class="flex w-14 shrink-0 flex-col items-center gap-0.5 text-[10px] font-semibold text-slate-500" @click="tandai([b], j, !b[`input_${j}`])">
            <span :class="['grid h-7 w-7 place-items-center rounded-lg transition', b[`input_${j}`] ? 'bg-emerald-500 text-white' : 'border border-slate-300 text-slate-300 hover:border-emerald-500 dark:border-slate-600']"><Ikon nama="Check" :ukuran="15" /></span>{{ l }}
          </button>
        </li>
      </ul>
    </section>
  </div>
</template>
