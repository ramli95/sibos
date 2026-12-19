// Rekonsiliasi dokumen: berkas hasil baca, pilihan bulan, hasil pencocokan & tanda "sudah diperbaiki".
// Dipakai bersama oleh semua tab menu Rekonsiliasi agar berpindah tab tidak memuat/menghitung ulang.
import { defineStore } from 'pinia'
import { ref, computed, shallowRef } from 'vue'
import { useKas } from './kas'
import { useRkas } from './rkas'
import { useNotifikasi } from './notifikasi'
import { muatDokRekon, simpanDokRekon, hapusDokRekon, muatTandaRekon, simpanTandaRekon, muatRiwayatRekon, simpanRiwayatRekon } from '@/services/rekonDokumen'
import { JENIS_DOK, bacaDokumen, ringkasDok, gabungDok, koranDariBukuKas, peranBerkas } from '@/utils/rekon/muat'
import { rekonsiliasi } from '@/utils/rekon/cocok'

export const useRekon = defineStore('rekon', () => {
  const kas = useKas()
  const rkasStore = useRkas()
  const notif = useNotifikasi()

  const tahun = ref(null)
  const berkas = shallowRef([]) // [{ id, jenis_dok, nama, diunggah, hasil }]
  const memuat = ref(false)
  const sibuk = ref('')
  const kemajuan = ref('')
  const pakaiBukuKas = ref(true)
  const pakaiRkasSibos = ref(true)
  const selesai = ref(new Set())
  const pilihBulan = ref([])
  const riwayat = ref([]) // jejak hasil pencocokan per unggahan

  async function muat(t = kas.tahun, { segar = false } = {}) {
    if (tahun.value === t && !segar) return
    memuat.value = true
    try {
      const [d, s, rw] = await Promise.all([muatDokRekon(t), muatTandaRekon(t).catch(() => []), muatRiwayatRekon(t).catch(() => [])])
      berkas.value = d
      selesai.value = new Set(s)
      riwayat.value = rw
      tahun.value = t
      pilihBulan.value = []
      if (!rw.length && hasilSemua.value?.temuan.length) await catatRiwayat('awal')
    } catch (e) { notif.kabari('Gagal memuat dokumen rekonsiliasi: ' + e.message, 'galat') } finally { memuat.value = false }
  }

  const berkasJenis = (j) => berkas.value.filter((b) => b.jenis_dok === j)
  const koranBukuKas = computed(() => koranDariBukuKas(kas.koran))
  const rkasSibos = computed(() => (rkasStore.uraian?.length ? { uraian: rkasStore.uraian, total: rkasStore.uraian.reduce((s, u) => s + (Number(u.jumlah) || 0), 0) } : null))
  const isiBerkas = (j) => berkasJenis(j).map((b) => ({ ...b.hasil, _id: b.id, _diunggah: b.diunggah }))
  /** { [id berkas]: { dipakai:[bulan], diganti:[bulan] } } */
  const peran = computed(() => Object.assign({}, ...['koran', 'arkas', 'simakda', 'jurnal'].map((j) => peranBerkas(j, isiBerkas(j)))))
  const dok = computed(() => {
    const g = (j) => gabungDok(j, isiBerkas(j))
    return {
      koran: g('koran') || (pakaiBukuKas.value ? koranBukuKas.value : null),
      arkas: g('arkas'), simakda: g('simakda'), jurnal: g('jurnal'), bmd: g('bmd'),
      rkas: g('rkas') || (pakaiRkasSibos.value ? rkasSibos.value : null),
    }
  })
  /** Hasil untuk semua bulan (dipakai ringkasan) dan untuk bulan terpilih */
  const hasilSemua = computed(() => {
    const d = dok.value
    if (!d.koran && !d.arkas && !d.simakda && !d.jurnal) return null
    try { return rekonsiliasi(d) } catch (e) { console.error(e); return null }
  })
  const hasil = computed(() => {
    if (!pilihBulan.value.length) return hasilSemua.value
    try { return rekonsiliasi(dok.value, pilihBulan.value) } catch (e) { console.error(e); return null }
  })
  const semuaBulan = computed(() => (hasilSemua.value ? [...new Set(Object.values(hasilSemua.value.cakup).flat())].sort() : []))
  const hitung = computed(() => {
    const t = hasil.value?.temuan || []
    const per = (k) => t.filter((x) => x.tingkat === k && !selesai.value.has(x.kunci)).length
    return { penting: per('penting'), periksa: per('periksa'), info: per('info'), selesai: t.filter((x) => selesai.value.has(x.kunci)).length, total: t.length }
  })

  /* Riwayat: setiap unggah/hapus dicatat → temuan yang hilang (teratasi) & yang baru terlihat */
  const sebelumnya = computed(() => riwayat.value.at(-2) || null)
  const kunciBaru = computed(() => {
    const lalu = sebelumnya.value
    if (!lalu) return new Set()
    const k = new Set(lalu.kunci || [])
    return new Set((hasilSemua.value?.temuan || []).map((t) => t.kunci).filter((x) => !k.has(x)))
  })
  const perubahan = computed(() => {
    const lalu = sebelumnya.value, kini = riwayat.value.at(-1)
    if (!lalu || !kini) return null
    const a = new Set(lalu.kunci || []), b = new Set(kini.kunci || [])
    return { teratasi: [...a].filter((x) => !b.has(x)).length, baru: [...b].filter((x) => !a.has(x)).length, waktu: kini.waktu, pemicu: kini.pemicu }
  })
  async function catatRiwayat(pemicu) {
    const t = hasilSemua.value?.temuan || []
    const kunci = t.map((x) => x.kunci).sort()
    const akhir = riwayat.value.at(-1)
    if (akhir && akhir.kunci?.join() === kunci.join()) return // tidak ada perubahan
    const n = (k) => t.filter((x) => x.tingkat === k).length
    riwayat.value = [...riwayat.value, { waktu: new Date().toISOString(), pemicu, penting: n('penting'), periksa: n('periksa'), info: n('info'), kunci }].slice(-20)
    await simpanRiwayatRekon(tahun.value ?? kas.tahun, riwayat.value).catch((e) => notif.kabari('Riwayat rekonsiliasi gagal disimpan: ' + e.message, 'galat'))
  }

  async function unggah(files, jenisPaksa = null, konfirmasiJenis = null) {
    const nama = []
    for (const f of files) {
      sibuk.value = jenisPaksa || 'semua'
      kemajuan.value = `Membaca ${f.name}…`
      try {
        const r = await bacaDokumen(f, { jenis: jenisPaksa, kemajuan: (i, n) => { kemajuan.value = `Membaca ${f.name} (halaman ${i}/${n})…` } })
        if (jenisPaksa && r.tebakan && r.tebakan !== jenisPaksa && konfirmasiJenis && !(await konfirmasiJenis(f, r.tebakan))) continue
        const d = await simpanDokRekon(tahun.value ?? kas.tahun, r.jenis, f.name, r.hasil)
        berkas.value = [...berkas.value.filter((b) => b.id !== d.id), d]
        nama.push(f.name)
        const rg = ringkasDok(r.jenis, r.hasil)
        notif.kabari(`${JENIS_DOK[r.jenis].judul}: ${rg.baris} baris terbaca${rg.peringatan ? `, ${rg.peringatan} catatan pembacaan` : ''}.`)
      } catch (err) { notif.kabari(`${f.name}: ${err.message}`, 'galat') }
    }
    sibuk.value = ''; kemajuan.value = ''
    if (nama.length) {
      const lama = riwayat.value.length ? riwayat.value.at(-1).kunci?.length : null
      await catatRiwayat(nama.length > 1 ? `${nama.length} berkas` : nama[0])
      const p = perubahan.value
      if (p && lama != null && (p.teratasi || p.baru)) notif.kabari(`Dibanding sebelumnya: ${p.teratasi} temuan teratasi, ${p.baru} temuan baru.`)
    }
  }
  async function hapus(b) {
    await hapusDokRekon(b.id, b.nama)
    berkas.value = berkas.value.filter((x) => x.id !== b.id)
    await catatRiwayat(`hapus ${b.nama}`)
  }

  let tunda = null
  function alihSelesai(t) {
    const s = new Set(selesai.value)
    if (s.has(t.kunci)) s.delete(t.kunci); else s.add(t.kunci)
    selesai.value = s
    clearTimeout(tunda)
    tunda = setTimeout(() => simpanTandaRekon(tahun.value ?? kas.tahun, s).catch((e) => notif.kabari(e.message, 'galat')), 800)
  }
  function alihBulan(b) { const s = new Set(pilihBulan.value); if (s.has(b)) s.delete(b); else s.add(b); pilihBulan.value = [...s].sort() }

  return { riwayat, sebelumnya, kunciBaru, perubahan, peran, catatRiwayat, tahun, berkas, memuat, sibuk, kemajuan, pakaiBukuKas, pakaiRkasSibos, selesai, pilihBulan, berkasJenis, koranBukuKas, rkasSibos, dok, hasil, hasilSemua, semuaBulan, hitung, muat, unggah, hapus, alihSelesai, alihBulan }
})
