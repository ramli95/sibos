// Keadaan setiap bulan untuk Buku Kas → Tutup Buku: status, ringkasan, daftar periksa, dan kelengkapan bundel.
import { computed, watch } from 'vue'
import { useKas } from '@/stores/kas'
import { useBelanja } from '@/stores/belanja'
import { useRkas } from '@/stores/rkas'
import { useRekon } from '@/stores/rekon'
import { useRingkasReviu } from './reviu'
import { ringkasanBulan, calonBank, cocokkanKoran } from '@/utils/bku'
import { transaksiBulan } from '@/utils/bulanBuku'
import { isiBundel, kurangBundel } from '@/utils/bundel'
import { riwayatSetoran, idBerkas } from '@/utils/dokPajak'
import { saldoLuar } from '@/utils/rekonsiliasi'
import { rupiah, keIso, NAMA_BULAN } from '@/utils/format'

export const STATUS_BULAN = {
  ditutup: { judul: 'Ditutup', ikon: 'Lock', kelas: 'ikon-chip-sukses' },
  terbuka: { judul: 'Belum ditutup', ikon: 'LockOpen', kelas: 'ikon-chip-kuning' },
  dibuka: { judul: 'Dibuka kembali', ikon: 'LockOpen', kelas: 'ikon-chip-peringatan' },
  nanti: { judul: 'Belum berjalan', ikon: 'Clock', kelas: 'bg-slate-100 text-slate-500 dark:bg-slate-800' },
}
const angka = (v) => (v === '' || v == null ? null : Number(v))
export const idBulan = (tahun, m) => `${tahun}-${String(m + 1).padStart(2, '0')}`

export function useBulanBuku() {
  const kas = useKas(), belanja = useBelanja(), rkas = useRkas(), rekon = useRekon()
  const reviu = useRingkasReviu({ kas, belanja, rkas })
  reviu.muat().catch(() => {})
  watch(() => kas.tahun, (t) => rekon.muat(t).catch(() => {}), { immediate: true })

  const calon = computed(() => calonBank(kas.baris))
  const tglLunas = computed(() => new Map(belanja.daftar.map((b) => [b.id, b.tgl_lunas])))
  const riwayat = computed(() => riwayatSetoran(kas.setoran, kas.kewajiban, belanja.daftar))
  const saldoDok = computed(() => new Map((rekon.hasilSemua?.saldo || []).map((s) => [s.bulan, s])))
  const adaBerkas = (r) => !!idBerkas(r.dokumen.bukti_bayar)

  const semua = computed(() => NAMA_BULAN.map((nama, m) => {
    const kini = new Date(), id = idBulan(kas.tahun, m), tb = kas.tutupBulan(id) || {}, awal = `${id}-01`, akhir = keIso(new Date(kas.tahun, m + 1, 0))
    const nanti = kas.tahun > kini.getFullYear() || (kas.tahun === kini.getFullYear() && m > kini.getMonth())
    const status = tb.status === 'ditutup' ? 'ditutup' : nanti ? 'nanti' : tb.status === 'dibuka' ? 'dibuka' : 'terbuka'
    const dalam = (iso) => iso && iso >= awal && iso <= akhir
    const r = ringkasanBulan(kas.baris, m, kas.tahun), koran = kas.koran.find((k) => k.id === id) || null, luar = saldoLuar(tb, saldoDok.value.get(id))
    const setoran = riwayat.value.filter((x) => String(x.tanggal).startsWith(id)), sendiri = setoran.filter((x) => x.kelompok !== 'siplah'), siplah = setoran.filter((x) => x.kelompok === 'siplah')
    const bundel = isiBundel({ bundel: tb.bundel, koran: !!koran, pajak: { jumlah: sendiri.length, berkas: sendiri.filter(adaBerkas).length }, siplah: { jumlah: siplah.length, berkas: siplah.filter(adaBerkas).length } })
    return {
      m, id, nama, tb, awal, akhir, status, r, koran, koranLuar: saldoDok.value.get(id)?.koran ?? null, luar, sendiri, siplah, bundel, kurang: kurangBundel(bundel),
      trx: transaksiBulan({ baris: kas.baris, kewajiban: kas.kewajiban, tahun: kas.tahun, bulan: m }), periksa: periksa({ id, akhir, dalam, r, koran, luar }),
    }
  }))

  /** Daftar periksa sebelum menutup buku */
  function periksa({ akhir, dalam, r, koran, luar }) {
    const draf = belanja.daftar.filter((b) => b.status !== 'lunas' && dalam(b.tgl_pesanan || b.tgl_kegiatan || b.tgl_terima)).length
    const terutang = kas.terutang.filter((p) => p.tgl_pungut <= akhir)
    const belumCocok = koran ? cocokkanKoran(koran.mutasi || [], calon.value).filter((x) => !x.pasangan && x.cara !== 'abaikan').length : 0
    const temuan = reviu.terbuka.value.filter((t) => t.prioritas === 'tinggi' && (t.tautan || []).some((x) => dalam(tglLunas.value.get(x.id)))).length
    const saldo = (nama, v, ikon) => { const s = angka(v) == null ? null : angka(v) - r.saldo_akhir; return { judul: `Saldo sama dengan ${nama}`, ok: s === 0, ket: s == null ? `Isi saldo ${nama}` : s === 0 ? 'Cocok' : `Selisih ${rupiah(s)}`, ikon } } // saldo BKU: bank + tunai, seperti ARKAS
    return [
      { judul: 'Transaksi bulan ini sudah Lunas', ok: !draf, ket: draf ? `${draf} masih Draf/Dipesan/Diterima` : 'Tidak ada transaksi tertunda', ke: '/belanja/semua', ikon: 'ListChecks' },
      { judul: 'Semua belanja ber-BNU ARKAS', ok: !r.tanpa_bnu, ket: r.tanpa_bnu ? `${r.tanpa_bnu} baris belum ber-BNU` : 'Lengkap', ke: '/buku-kas/bku', ikon: 'Hash' },
      { judul: 'Pajak sudah disetor', ok: !terutang.length, ket: terutang.length ? `${terutang.length} kewajiban ${rupiah(terutang.reduce((s, p) => s + p.nilai, 0))}` : 'Tidak ada pajak terutang', ke: '/pajak/terutang', ikon: 'ReceiptText' },
      { judul: 'Rekening koran dicocokkan', ok: !!koran && !belumCocok && koran.saldo_akhir === r.saldo_bank, ke: '/buku-kas/koran', ikon: 'FileSearch',
        ket: !koran ? 'Belum diimpor' : belumCocok ? `${belumCocok} mutasi belum berpasangan` : koran.saldo_akhir === r.saldo_bank ? 'Saldo koran = buku bank' : `Selisih ${rupiah(koran.saldo_akhir - r.saldo_bank)}` },
      saldo('ARKAS', luar.arkas, 'ClipboardList'), saldo('SIMAKDA', luar.simakda, 'Landmark'),
      { judul: 'Reviu SPJ bulan ini', ok: reviu.siap.value && !temuan, ket: !reviu.siap.value ? 'Memeriksa…' : temuan ? `${temuan} potensi temuan prioritas tinggi belum ditindaklanjuti` : 'Tidak ada temuan prioritas tinggi', ke: '/laporan/reviu', ikon: 'ScanSearch' },
    ]
  }
  return { semua }
}
