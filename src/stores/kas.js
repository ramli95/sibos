import { pesanRamah } from '@/utils/pesanGalat'
// Pajak & Buku Kas per tahun. Dimuat sekali per tahun (hemat baca Spark), dihitung di peramban.
import { defineStore } from 'pinia'
import { ref, shallowRef, computed } from 'vue'
import { useBelanja } from './belanja'
import { muatAturanPajak, muatSetoran, muatKas, muatTutupBuku, muatKoran, simpanKoran, hapusKoran } from '@/services/kas'
import { daftarKewajiban } from '@/utils/pajak'
import { susunBaris, bukuDengan } from '@/utils/bku'
import { susunKoran } from '@/utils/koran'
import { ATURAN_PAJAK_AWAL } from '@/config/pajak'
import { konfirmasi } from '@/utils/konfirmasi'
import { NAMA_BULAN, tanggalPendek } from '@/utils/format'

const namaBulan = (id) => NAMA_BULAN[Number(id.slice(5, 7)) - 1]

export const useKas = defineStore('kas', () => {
  const belanja = useBelanja()
  const aturan = ref(ATURAN_PAJAK_AWAL)
  const setoran = shallowRef([])
  const kas = shallowRef([])
  const tutup = ref([])
  const koran = shallowRef([])
  const memuat = ref(false)
  const galat = ref('')
  let dimuat = null, berjalan = null

  // ikutBelanja: false bila daftar belanjanya disegarkan sendiri oleh pemanggil (lihat services/penyegar)
  async function muat({ segar = false, tahun, latar = false, ikutBelanja = true } = {}) {
    if (tahun) await belanja.muat({ tahun })
    else await belanja.muat()
    const t = belanja.tahun
    if (dimuat === t && !segar) return
    if (berjalan?.t === t && !segar) return berjalan.janji // dua halaman meminta bersamaan: cukup sekali muat
    const janji = ambil(t, { segar, latar, ikutBelanja })
    berjalan = { t, janji }
    await janji
    if (berjalan?.janji === janji) berjalan = null
  }
  async function ambil(t, { segar, latar, ikutBelanja }) {
    if (!latar) memuat.value = true
    galat.value = ''
    try {
      const [a, s, k, tb, kr] = await Promise.all([muatAturanPajak(), muatSetoran(t), muatKas(t), muatTutupBuku(t), muatKoran(t)])
      aturan.value = a; setoran.value = s; kas.value = k; tutup.value = tb; koran.value = kr
      if (segar && ikutBelanja) await belanja.muat({ segar: true, latar })
      dimuat = t
    } catch (e) { galat.value = pesanRamah(e.message) } finally { memuat.value = false }
  }
  const segarkan = () => muat({ segar: true })
  /** Muat ulang catatan tutup buku & bundel saja */
  const segarkanTutup = async () => { tutup.value = await muatTutupBuku(belanja.tahun) }
  /** Perbarui setoran di layar tanpa memuat ulang semuanya: daftar [{ id, …kolom yang berubah }] */
  const ubahSetoranLokal = (daftar) => { const p = new Map((daftar || []).map((s) => [s.id, s])); if (p.size) setoran.value = setoran.value.map((s) => (p.has(s.id) ? { ...s, ...p.get(s.id) } : s)) }

  /**
   * Rekening koran dari berkas mana pun (Buku Kas atau Rekonsiliasi) disimpan di satu tempat, per bulan; unggahan terakhir yang berlaku.
   * Bulan yang isinya kurang lengkap daripada yang tersimpan ditanyakan dulu (tanya: false = dilewati). Hasil: bulan yang tersimpan.
   */
  async function terimaKoran(hasil, nama, { tanya = true, hanya = () => true } = {}) {
    const semua = susunKoran(hasil, belanja.tahun, koran.value, nama)
    if (!semua.length) throw new Error(`Tidak ada mutasi tahun ${belanja.tahun}.`)
    const mundur = semua.filter((x) => x.mundur)
    const ganti = tanya && mundur.length > 0 && await konfirmasi(`${mundur.map((x) => `${namaBulan(x.id)} di berkas ini sampai ${tanggalPendek(x.sampai)} (${x.data.mutasi.length} mutasi), yang tersimpan sampai ${tanggalPendek(x.sampaiLama)}`).join('; ')}. Tetap ganti dengan berkas ini?`, { judul: 'Yang tersimpan lebih lengkap', ya: 'Tetap ganti', tidak: 'Biarkan', nada: 'peringatan' })
    const pakai = semua.filter((x) => (ganti || !x.mundur) && hanya(x))
    for (const x of pakai) await simpanKoran(x.id, x.data, `Rekening koran ${namaBulan(x.id)} ${belanja.tahun}: ${x.data.mutasi.length} mutasi`)
    const baru = new Set(pakai.map((x) => x.id))
    koran.value = [...koran.value.filter((k) => !baru.has(k.id)), ...pakai.map((x) => ({ id: x.id, ...x.data, tahun: belanja.tahun, bulan: Number(x.id.slice(5)), diperbarui: new Date().toISOString() }))].sort((a, b) => a.id.localeCompare(b.id))
    return pakai
  }
  async function lepasKoran(bulan) {
    for (const id of bulan) await hapusKoran(id)
    koran.value = koran.value.filter((k) => !bulan.includes(k.id))
  }

  const kewajiban = computed(() => daftarKewajiban(belanja.daftar, setoran.value))
  const terutang = computed(() => kewajiban.value.filter((p) => p.status === 'terutang'))
  const totalTerutang = computed(() => terutang.value.reduce((s, p) => s + p.nilai, 0))
  const baris = computed(() => susunBaris({ belanja: belanja.daftar, kewajiban: kewajiban.value, setoran: setoran.value, kas: kas.value }))
  const bku = computed(() => bukuDengan(baris.value, 'bku'))
  const bank = computed(() => bukuDengan(baris.value, 'bank'))
  const tunai = computed(() => bukuDengan(baris.value, 'tunai'))
  const saldoBank = computed(() => bank.value.at(-1)?.saldo || 0)
  const saldoTunai = computed(() => tunai.value.at(-1)?.saldo || 0)
  const tutupBulan = (id) => tutup.value.find((t) => t.id === id) || null

  return { sudahDimuat: () => dimuat != null, tahun: computed(() => belanja.tahun), aturan, setoran, kas, tutup, koran, memuat, galat, muat, segarkan, segarkanTutup, ubahSetoranLokal, terimaKoran, lepasKoran, kewajiban, terutang, totalTerutang, baris, bku, bank, tunai, saldoBank, saldoTunai, tutupBulan }
})
