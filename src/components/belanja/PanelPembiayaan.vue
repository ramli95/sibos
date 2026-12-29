<script setup>
// Gelombang 3 (no. 32, 56, 25, 34): sumber dana, tahap, cara bayar, biaya admin bank, dan pembayaran dua kali (panjar + pelunasan).
// Dipakai di formulir belanja dan honor. f = objek reaktif formulir.
import InputTanggal from '@/components/InputTanggal.vue'
import { ref, computed, onMounted } from 'vue'
import { muatReferensi } from '@/services/referensi'
import { tahapTransaksi, CARA_BAYAR, SUMBER_DANA_AWAL } from '@/utils/belanja'
import { rupiah } from '@/utils/format'
import InputAngka from '@/components/InputAngka.vue'
import Ikon from '@/components/Ikon.vue'
import { CARA_PAJAK_BELANJA } from '@/config/setoranPajak'

const props = defineProps({ f: { type: Object, required: true }, total: { type: Number, default: 0 }, bagian: { type: String, default: 'semua' }, adaPajak: { type: Boolean, default: true }, pajakMitra: { type: Boolean, default: false } }) // bagian: dana | bayar | semua
// Cara untuk pajak di luar SIPLah; transaksi SIPLah lama yang tersimpan 'siplah' dianggap Dibayar Rekanan
const caraLain = computed(() => (props.f.cara === 'siplah' && (!props.f.cara_pajak || props.f.cara_pajak === 'siplah') ? 'titip' : props.f.cara_pajak || 'potong'))
const f = props.f
const acuanTgl = computed(() => f.tgl_kegiatan || f.tgl_terima || f.tgl_lunas || f.tgl_pesanan || '')
const sumber = ref([])
onMounted(async () => {
  try { sumber.value = (await muatReferensi('sumber_dana')).butir.filter((x) => x.aktif !== false || x.kode === f.sumber_dana) } catch { sumber.value = [{ kode: SUMBER_DANA_AWAL, nama: 'BOSP Reguler' }] }
  if (!f.sumber_dana) f.sumber_dana = SUMBER_DANA_AWAL
})
const tahapOtomatis = computed(() => tahapTransaksi({ ...f, tahap: '' }))
const ADMIN = [1500, 2000, 2500, 2900, 6500]
const sisa = computed(() => Math.max(0, props.total - (Number(f.pembayaran?.panjar) || 0)))
</script>

<template>
  <div class="space-y-4">
    <div v-if="bagian !== 'bayar'" class="grid gap-3 sm:grid-cols-3">
      <div><label class="label" for="sd">Sumber dana</label>
        <select id="sd" v-model="f.sumber_dana" class="masukan"><option v-for="s in sumber" :key="s.kode" :value="s.kode">{{ s.nama }}</option></select>
        <p v-if="sumber.length < 2" class="mt-1 text-[11px] text-slate-500">Kinerja/Afirmasi/Daerah diaktifkan di Referensi → Sumber Dana.</p></div>
      <div><label class="label" for="th">Tahap penyaluran</label>
        <select id="th" v-model="f.tahap" class="masukan"><option value="">Otomatis (Tahap {{ tahapOtomatis }})</option><option :value="1">Tahap 1</option><option :value="2">Tahap 2</option></select></div>
      <div><span class="label">Cara bayar</span>
        <div class="grid grid-cols-2 gap-1.5">
          <label v-for="(c, k) in CARA_BAYAR" :key="k" :class="['flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border px-2 py-2.5 text-sm font-semibold', f.cara_bayar === k ? 'border-biru bg-biru/5 text-biru dark:bg-blue-950/30 dark:text-blue-300' : 'border-slate-300 dark:border-slate-600']">
            <input v-model="f.cara_bayar" type="radio" :value="k" class="sr-only" /><Ikon :nama="c.ikon" :ukuran="16" /> {{ k === 'bank' ? 'Bank' : 'Tunai' }}
          </label>
        </div></div>
    </div>

    <template v-if="bagian !== 'dana'">
      <!-- 1. Biaya admin bank -->
      <div v-if="f.cara_bayar !== 'tunai'" class="rounded-xl border border-slate-200 p-3 dark:border-slate-700">
        <label class="flex cursor-pointer items-center gap-3"><input v-model="f.biaya_admin.ada" type="checkbox" class="h-5 w-5 accent-biru" />
          <span><b class="text-sm">Biaya Admin</b><span class="block text-xs text-slate-500">Transfer ke bank selain Bank Sulselbar. Tidak masuk pesanan, tetapi ikut terdebit dari rekening BOSP.</span></span></label>
        <div v-if="f.biaya_admin.ada" class="mt-3 flex flex-wrap items-center gap-2">
          <button v-for="n in ADMIN" :key="n" type="button" :class="['rounded-lg border px-2.5 py-1 text-xs font-semibold', Number(f.biaya_admin.nilai) === n ? 'border-biru bg-biru text-white' : 'border-slate-300 dark:border-slate-600']" @click="f.biaya_admin.nilai = n">{{ rupiah(n) }}</button>
          <InputAngka v-model="f.biaya_admin.nilai" class="masukan angka w-32 py-1.5" aria-label="Biaya admin lainnya" />
        </div>
      </div>
      <!-- Biaya pengiriman: ditanggung sekolah masuk nilai transaksi; ditanggung toko hanya dicantumkan -->
      <div v-if="f.ongkir" class="rounded-xl border border-slate-200 p-3 dark:border-slate-700">
        <label class="flex cursor-pointer items-center gap-3"><input v-model="f.ongkir.ada" type="checkbox" class="h-5 w-5 accent-biru" />
          <span><b class="text-sm">Biaya Pengiriman</b><span class="block text-xs text-slate-500">Ongkos kirim barang. Ditanggung sekolah ikut dibayar & tercantum di sampul, kwitansi, proforma, dan invoice.</span></span></label>
        <div v-if="f.ongkir.ada" class="mt-3 flex flex-wrap items-center gap-2">
          <InputAngka v-model="f.ongkir.nilai" class="masukan angka w-36 py-1.5" aria-label="Nilai biaya pengiriman" />
          <div class="flex gap-0.5 rounded-xl border border-slate-200 bg-slate-100/80 p-0.5 dark:border-slate-700 dark:bg-slate-800/60" role="group" aria-label="Ditanggung oleh">
            <button v-for="[k, l] in [['sekolah', 'Ditanggung sekolah'], ['toko', 'Ditanggung toko']]" :key="k" type="button" :aria-pressed="f.ongkir.ditanggung === k" @click="f.ongkir.ditanggung = k"
                    :class="['rounded-lg px-2.5 py-1 text-xs font-semibold transition', f.ongkir.ditanggung === k ? 'bg-white text-biru shadow-kartu dark:bg-slate-700' : 'text-slate-500']">{{ l }}</button>
          </div>
          <span class="text-xs text-slate-500">{{ f.ongkir.ditanggung === 'sekolah' ? 'Masuk nilai transaksi.' : 'Hanya dicantumkan, tidak menambah nilai transaksi.' }}</span>
        </div>
      </div>
      <!-- 2. Panjar & pelunasan -->
      <div class="rounded-xl border border-slate-200 p-3 dark:border-slate-700">
        <label class="flex cursor-pointer items-center gap-3"><input v-model="f.pembayaran.bertahap" type="checkbox" class="h-5 w-5 accent-biru" />
          <span><b class="text-sm">Panjar &amp; Pelunasan</b><span class="block text-xs text-slate-500">Dibayar 2 kali. Kwitansi besar tetap satu; kwitansi kecil dibuat dua (pembayaran I dan II).</span></span></label>
        <div v-if="f.pembayaran.bertahap" class="mt-3 grid gap-3 sm:grid-cols-3">
          <div><label class="label text-xs" for="pj-n">Nilai panjar</label><InputAngka id="pj-n" v-model="f.pembayaran.panjar" class="masukan angka" /></div>
          <div><label class="label text-xs" for="pj-t">Tanggal panjar</label><InputTanggal id="pj-t" v-model="f.pembayaran.tgl_panjar" :acuan="acuanTgl" /></div>
          <div><span class="label text-xs">Pelunasan (tgl lunas)</span><p class="masukan angka bg-slate-50 dark:bg-slate-800">{{ rupiah(sisa) }}</p></div>
        </div>
      </div>
      <!-- 3. Cara pembayaran pajak — hanya bila transaksi dikenai pajak; pilihan sama dengan Ubah setoran pajak -->
      <div v-if="adaPajak || pajakMitra" class="rounded-xl border border-slate-200 p-3 dark:border-slate-700">
        <p class="mb-2 flex items-center gap-2 text-sm font-bold"><Ikon nama="Percent" :ukuran="15" class="text-violet-600" /> Cara pembayaran pajak</p>
        <p v-if="f.cara === 'siplah'" class="mb-2 rounded-lg bg-violet-50 p-2 text-xs text-violet-800 dark:bg-violet-950/30 dark:text-violet-200">Boleh lebih dari satu: PPN &amp; PPh 22 SIPLah otomatis <b>Dipotong SIPLah</b> (tanggal invoice, bukti = invoice). Pajak lain (mis. PPh 23) pilih salah satu cara di bawah.</p>
        <div class="grid gap-2 sm:grid-cols-2">
          <template v-for="c in CARA_PAJAK_BELANJA" :key="c.nilai">
            <!-- SIPLah: "Dipotong SIPLah" tercentang tetap untuk PPN & PPh 22 SIPLah -->
            <div v-if="f.cara === 'siplah' && c.nilai === 'siplah'" :class="['flex gap-2.5 rounded-xl border p-2.5 text-sm', pajakMitra ? 'border-violet-400 bg-violet-50 ring-1 ring-violet-300 dark:bg-violet-950/30' : 'border-slate-200 opacity-60 dark:border-slate-700']">
              <Ikon :nama="pajakMitra ? 'SquareCheck' : 'Square'" :ukuran="17" class="mt-0.5 shrink-0 text-violet-600" />
              <span><b>{{ c.label }}</b><span class="block text-xs text-slate-500">Otomatis untuk PPN &amp; PPh 22 SIPLah</span></span>
            </div>
            <label v-else-if="f.cara !== 'siplah' || adaPajak" :class="['flex cursor-pointer gap-2.5 rounded-xl border p-2.5 text-sm transition', caraLain === c.nilai ? 'border-violet-400 bg-violet-50 ring-1 ring-violet-300 dark:bg-violet-950/30' : 'border-slate-200 hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800/40']">
              <input v-model="f.cara_pajak" type="radio" :value="c.nilai" class="sr-only" />
              <Ikon :nama="f.cara === 'siplah' ? (caraLain === c.nilai ? 'SquareCheck' : 'Square') : c.ikon" :ukuran="17" :class="['mt-0.5 shrink-0', f.cara === 'siplah' ? 'text-violet-600' : c.warna]" />
              <span><b>{{ c.label }}</b><span class="block text-xs text-slate-500">{{ f.cara === 'siplah' ? 'Untuk pajak di luar SIPLah (PPh 23, dll.)' : c.ket }}</span></span>
            </label>
          </template>
        </div>
      </div>
    </template>
  </div>
</template>
