// Rekonsiliasi dokumen: berkas hasil baca, pilihan bulan, hasil pencocokan & tanda "sudah diperbaiki".
// Dipakai bersama oleh semua tab menu Rekonsiliasi agar berpindah tab tidak memuat/menghitung ulang.
import { defineStore } from 'pinia'
import { ref, computed, shallowRef } from 'vue'
import { useKas } from './kas'
import { useRkas } from './rkas'
import { useNotifikasi } from './notifikasi'
import { useBelanja } from './belanja'
import { useAuth } from './auth'
import { muatDokRekon, simpanDokRekon, hapusDokRekon, muatKoranLama, tandaiKoranDisatukan, muatTandaRekon, simpanTandaRekon, muatRiwayatRekon, simpanRiwayatRekon, muatAturRekon, simpanAturRekon } from '@/services/rekonDokumen'
import { JENIS_DOK, bacaDokumen, ringkasDok, gabungDok, koranDariBukuKas, peranBerkas } from '@/utils/rekon/muat'
import { rekonsiliasi, kunciPasangan } from '@/utils/rekon/cocok'
import { rekonPajak } from '@/utils/rekon/pajak'
import { indeksSibos, tautTemuan } from '@/utils/rekon/sibos'
import { itemSibos } from '@/utils/rekon/barang'
import { tanggalRealisasi } from '@/utils/belanja'

export const useRekon = defineStore('rekon', () => {
  const kas = useKas()
  const rkasStore = useRkas()
  const notif = useNotifikasi()
  const belanja = useBelanja()

  const tahun = ref(null)
  const berkas = shallowRef([]) // [{ id, jenis_dok, nama, diunggah, hasil }]
  const memuat = ref(false)
  const sibuk = ref('')
  const kemajuan = ref('')
  const pakaiRkasSibos = ref(true)
  const selesai = ref(new Set())
  const pilihBulan = ref([])
  const riwayat = ref([]) // jejak hasil pencocokan per unggahan
  const atur = ref({ manual: [], tolak: [], kecuali: [] }) // pasangan manual, pasangan ditolak, temuan dikecualikan

  async function muat(t = kas.tahun, { segar = false } = {}) {
    if (tahun.value === t && !segar) return
    memuat.value = true
    try {
      const [d, s, rw, at] = await Promise.all([muatDokRekon(t), muatTandaRekon(t).catch(() => []), muatRiwayatRekon(t).catch(() => []), muatAturRekon(t).catch(() => null), kas.muat({ tahun: t })]) // kas: rekening koran
      atur.value = at || { manual: [], tolak: [], kecuali: [] }
      berkas.value = d.filter((b) => b.jenis_dok !== 'koran')
      await satukanKoran(d.filter((b) => b.jenis_dok === 'koran' && !b.disatukan)).catch((e) => notif.kabari('Rekening koran belum disatukan: ' + e.message, 'galat'))
      selesai.value = new Set(s)
      riwayat.value = rw
      tahun.value = t
      pilihBulan.value = []
      if (!rw.length && hasilSemua.value?.temuan.length) await catatRiwayat('awal')
    } catch (e) { notif.kabari('Gagal memuat dokumen rekonsiliasi: ' + e.message, 'galat') } finally { memuat.value = false }
  }

  // Dulu rekening koran di sini disimpan terpisah dari Buku Kas. Bulan yang lebih baru dipindahkan sekali saja; dokumen lamanya hanya ditandai.
  let menyatukan = false
  async function satukanKoran(lama) {
    if (!lama.length || menyatukan || !useAuth().isAdmin) return
    menyatukan = true
    const ms = (w) => Number(new Date(typeof w?.toDate === 'function' ? w.toDate() : w || 0)) || 0
    try {
      for (const b of lama) {
        const waktu = new Map(kas.koran.map((k) => [k.id, ms(k.diperbarui)]))
        await kas.terimaKoran(b.hasil, b.nama, { tanya: false, hanya: (x) => !x.sama && (waktu.get(x.id) || 0) < ms(b.diunggah) })
        await tandaiKoranDisatukan(b.id)
      }
    } finally { menyatukan = false }
  }

  /** Dipanggil Buku Kas → Rekening Koran, tanpa memuat semua dokumen rekonsiliasi */
  const satukanKoranLama = async (t) => satukanKoran(tahun.value === t ? [] : await muatKoranLama(t))

  // Rekening koran: satu simpanan dengan Buku Kas, dikelompokkan per berkas asalnya
  const berkasKoran = computed(() => {
    const per = new Map()
    kas.koran.forEach((k) => { const n = k.nama_berkas || 'Rekening koran'; per.set(n, [...(per.get(n) || []), k]) })
    return [...per].map(([nama, k]) => ({ id: `koran-${nama}`, jenis_dok: 'koran', nama, bulan: k.map((x) => x.id), hasil: koranDariBukuKas(k) })).filter((b) => b.hasil)
  })
  const berkasJenis = (j) => (j === 'koran' ? berkasKoran.value : berkas.value.filter((b) => b.jenis_dok === j))
  const rkasSibos = computed(() => (rkasStore.uraian?.length ? { uraian: rkasStore.uraian, total: rkasStore.uraian.reduce((s, u) => s + (Number(u.jumlah) || 0), 0) } : null))
  const isiBerkas = (j) => berkasJenis(j).map((b) => ({ ...b.hasil, _id: b.id, _diunggah: b.diunggah }))
  /** { [id berkas]: { dipakai:[bulan], diganti:[bulan] } } */
  const peran = computed(() => Object.assign({}, ...['arkas', 'simakda', 'jurnal', 'bhm', 'bhp', 'objek'].map((j) => peranBerkas(j, isiBerkas(j)))))
  /** Item belanja lunas tahun ini (untuk cek barang modal tiga arah) */
  const sibosBarang = computed(() => {
    const thn = String(tahun.value ?? kas.tahun)
    const b = (belanja.daftar || []).filter((x) => String(tanggalRealisasi(x)).startsWith(thn))
    return b.length ? itemSibos(b, tanggalRealisasi) : null
  })
  const dok = computed(() => {
    const g = (j) => gabungDok(j, isiBerkas(j))
    return {
      koran: koranDariBukuKas(kas.koran),
      arkas: g('arkas'), simakda: g('simakda'), jurnal: g('jurnal'), bmd: g('bmd'), bhm: g('bhm'), bhp: g('bhp'), objek: g('objek'), sibosBarang: sibosBarang.value,
      rkas: g('rkas') || (pakaiRkasSibos.value ? rkasSibos.value : null),
    }
  })
  /** Hasil untuk semua bulan (dipakai ringkasan) dan untuk bulan terpilih */
  const hasilSemua = computed(() => {
    const d = dok.value
    if (!d.koran && !d.arkas && !d.simakda && !d.jurnal && !d.bhm && !d.bhp && !d.objek) return null
    try { return rekonsiliasi(d, null, atur.value) } catch (e) { console.error(e); return null }
  })
  const hasil = computed(() => {
    if (!pilihBulan.value.length) return hasilSemua.value
    try { return rekonsiliasi(dok.value, pilihBulan.value, atur.value) } catch (e) { console.error(e); return null }
  })
  const semuaBulan = computed(() => (hasilSemua.value ? [...new Set(Object.values(hasilSemua.value.cakup).flat())].sort() : []))
  const hitung = computed(() => {
    const t = hasil.value?.temuan || []
    const k = kecuali.value
    const per = (j) => t.filter((x) => x.tingkat === j && !selesai.value.has(x.kunci) && !k.has(x.kunci)).length
    return { penting: per('penting'), periksa: per('periksa'), info: per('info'), selesai: t.filter((x) => selesai.value.has(x.kunci)).length, kecuali: t.filter((x) => k.has(x.kunci) && !selesai.value.has(x.kunci)).length, total: t.length }
  })

  /* Aturan pengguna: pasangan manual, penolakan pasangan otomatis, pengecualian temuan */
  const kecuali = computed(() => new Map((atur.value.kecuali || []).map((x) => [x.kunci, x])))
  async function ubahAtur(baru, ket, pesan) {
    const lama = atur.value
    atur.value = { ...lama, ...baru }
    try {
      await simpanAturRekon(tahun.value ?? kas.tahun, atur.value, ket)
      if (pesan) notif.kabari(pesan)
      await catatRiwayat(ket.replace(/^Rekonsiliasi: /, ''))
    } catch (e) { atur.value = lama; notif.kabari('Gagal menyimpan: ' + e.message, 'galat') }
  }
  const samaPasangan = (x, pasangan, a, b) => x.pasangan === pasangan && kunciPasangan(x.a, x.b) === kunciPasangan(a, b)
  const pasangManual = (pasangan, a, b, catatan = '') => ubahAtur({ manual: [...atur.value.manual.filter((x) => !samaPasangan(x, pasangan, a, b)), { pasangan, a, b, catatan, waktu: new Date().toISOString() }] }, 'Rekonsiliasi: pasangan manual', 'Pasangan manual disimpan.')
  const hapusManual = (m) => ubahAtur({ manual: atur.value.manual.filter((x) => !samaPasangan(x, m.pasangan, m.a, m.b)) }, 'Rekonsiliasi: hapus pasangan manual', 'Pasangan manual dihapus.')
  const tolakPasangan = (pasangan, a, b, ket = '') => ubahAtur({ tolak: [...atur.value.tolak.filter((x) => !samaPasangan(x, pasangan, a, b)), { pasangan, a, b, ket, waktu: new Date().toISOString() }] }, 'Rekonsiliasi: lepas pasangan otomatis', 'Pasangan dilepas — kedua transaksi kini tampil tanpa pasangan.')
  const batalTolak = (m) => ubahAtur({ tolak: atur.value.tolak.filter((x) => !samaPasangan(x, m.pasangan, m.a, m.b)) }, 'Rekonsiliasi: batal lepas pasangan')
  const kecualikan = (t, alasan) => ubahAtur({ kecuali: [...atur.value.kecuali.filter((x) => x.kunci !== t.kunci), { kunci: t.kunci, alasan, pesan: t.pesan.slice(0, 200), waktu: new Date().toISOString() }] }, 'Rekonsiliasi: kecualikan temuan')
  const batalKecuali = (kunci) => ubahAtur({ kecuali: atur.value.kecuali.filter((x) => x.kunci !== kunci) }, 'Rekonsiliasi: batal pengecualian')

  /* Rekonsiliasi pajak & tautan ke transaksi SIBOS */
  const sibosPajak = computed(() => {
    const thn = String(tahun.value ?? kas.tahun)
    const lunas = (belanja.daftar || []).filter((b) => b.status === 'lunas' && String(tanggalRealisasi(b)).startsWith(thn))
    return lunas.length ? { kewajiban: kas.kewajiban || [], bulan: [...new Set(lunas.map((b) => String(tanggalRealisasi(b)).slice(0, 7)))] } : null
  })
  const pajak = computed(() => {
    const d = dok.value
    if (!d.arkas && !d.simakda && !sibosPajak.value) return null
    try { return rekonPajak(d, sibosPajak.value) } catch (e) { console.error(e); return null }
  })
  const indeks = computed(() => indeksSibos((belanja.daftar || []).filter((b) => String(tanggalRealisasi(b)).startsWith(String(tahun.value ?? kas.tahun)))))
  const tautan = (t) => tautTemuan(t, indeks.value)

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

  /** PDF aslinya ikut disimpan ke bundel bulanan (Tutup Buku); berjalan di belakang agar pembacaan tidak menunggu Drive */
  async function simpanKeBundel(daftar, t) {
    const { simpanAsliDariBaca } = await import('@/services/bundel')
    const bulan = new Set(), gagal = []
    for (const x of daftar) try { (await simpanAsliDariBaca({ ...x, tahun: t, tutup: kas.tutupBulan })).forEach((b) => bulan.add(b)) } catch (e) { gagal.push(`${x.file.name}: ${e.message}`) }
    if (bulan.size) { await kas.segarkanTutup().catch(() => {}); notif.kabari(`Berkas aslinya tersimpan di bundel ${bulan.size} bulan.`) }
    if (gagal.length) notif.kabari(`Isinya sudah terbaca, tetapi berkas aslinya belum masuk Drive. ${gagal.join('; ')}`, 'peringatan')
  }

  async function unggah(files, jenisPaksa = null, konfirmasiJenis = null) {
    const nama = [], asli = []
    for (const f of files) {
      sibuk.value = jenisPaksa || 'semua'
      kemajuan.value = `Membaca ${f.name}…`
      try {
        const r = await bacaDokumen(f, { jenis: jenisPaksa, tahun: tahun.value ?? kas.tahun, kemajuan: (i, n) => { kemajuan.value = `Membaca ${f.name} (halaman ${i}/${n})…` } })
        if (jenisPaksa && r.tebakan && r.tebakan !== jenisPaksa && konfirmasiJenis && !(await konfirmasiJenis(f, r.tebakan))) continue
        if (r.jenis === 'koran') await kas.terimaKoran(r.hasil, f.name)
        else { const d = await simpanDokRekon(tahun.value ?? kas.tahun, r.jenis, f.name, r.hasil); berkas.value = [...berkas.value.filter((b) => b.id !== d.id), d] }
        nama.push(f.name); asli.push({ file: f, jenis: r.jenis, hasil: r.hasil })
        const rg = ringkasDok(r.jenis, r.hasil)
        notif.kabari(`${JENIS_DOK[r.jenis].judul}: ${rg.baris} baris terbaca${rg.peringatan ? `, ${rg.peringatan} catatan pembacaan` : ''}.`)
      } catch (err) { notif.kabari(`${f.name}: ${err.message}`, 'galat') }
    }
    sibuk.value = ''; kemajuan.value = ''
    if (asli.length && useAuth().isAdmin) simpanKeBundel(asli, tahun.value ?? kas.tahun)
    if (nama.length) {
      const lama = riwayat.value.length ? riwayat.value.at(-1).kunci?.length : null
      await catatRiwayat(nama.length > 1 ? `${nama.length} berkas` : nama[0])
      const p = perubahan.value
      if (p && lama != null && (p.teratasi || p.baru)) notif.kabari(`Dibanding sebelumnya: ${p.teratasi} temuan teratasi, ${p.baru} temuan baru.`)
    }
  }
  async function hapus(b) {
    if (b.jenis_dok === 'koran') await kas.lepasKoran(b.bulan)
    else { await hapusDokRekon(b.id, b.nama); berkas.value = berkas.value.filter((x) => x.id !== b.id) }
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

  return { atur, kecuali, pasangManual, hapusManual, tolakPasangan, batalTolak, kecualikan, batalKecuali, pajak, sibosPajak, tautan, riwayat, sebelumnya, kunciBaru, perubahan, peran, catatRiwayat, tahun, berkas, memuat, sibuk, simpanKeBundel, kemajuan, pakaiRkasSibos, selesai, pilihBulan, berkasJenis, rkasSibos, dok, hasil, hasilSemua, semuaBulan, hitung, muat, unggah, hapus, satukanKoranLama, alihSelesai, alihBulan }
})
