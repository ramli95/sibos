// Nama penanda tangan wajib satu baris (nama + gelar tidak boleh turun/terpotong).
// Bila terlalu panjang untuk kolomnya, ukuran huruf nama itu saja yang dikecilkan sedikit demi sedikit (paling kecil 50%; bila masih tidak muat, nama turun baris di dalam kolomnya).
// Ruang stempel di kiri kolom dikurangi lebih dulu sebelum huruf dikecilkan.
export const PEMILIH_NAMA_TTD = '.nama-ttd, .ttd .nama, .ttd-kolom .nama, .kw-ttd .nm, .ttd .nm, .ttd b.u, .ttd .tebal-nama'

// Lebar teks diukur dengan Range (berlaku untuk <span> inline maupun <div>), lalu dikembalikan ke skala asli
// bila pratinjau sedang diperkecil (transform: scale) di layar HP.
function lebarTeks(el) {
  const r = document.createRange()
  r.selectNodeContents(el)
  return r.getBoundingClientRect().width
}

export function pasNamaTtd(akar) {
  if (!akar) return
  akar.querySelectorAll(PEMILIH_NAMA_TTD).forEach((el) => {
    const td = el.closest('td') || el.parentElement
    if (!td) return
    el.style.whiteSpace = 'nowrap'
    el.style.fontSize = ''
    if (td.dataset.paddingAsli !== undefined) { td.style.paddingLeft = td.dataset.paddingAsli; delete td.dataset.paddingAsli }
    const skala = td.getBoundingClientRect().width / (td.offsetWidth || 1) || 1
    const lebarIsi = () => {
      const g = getComputedStyle(td)
      return td.clientWidth - parseFloat(g.paddingLeft) - parseFloat(g.paddingRight)
    }
    const muat = () => lebarTeks(el) / skala <= lebarIsi() + 0.5
    if (muat()) return
    // 1) kurangi ruang stempel (padding kiri) sampai separuhnya
    const pl = parseFloat(getComputedStyle(td).paddingLeft)
    if (pl > 8) {
      td.dataset.paddingAsli = td.style.paddingLeft || ''
      td.style.paddingLeft = `${Math.max(pl / 2, pl - (lebarTeks(el) / skala - lebarIsi()))}px`
      if (muat()) return
    }
    // 2) kecilkan huruf nama saja (paling kecil 50%; bila masih tidak muat, nama turun baris di dalam kolomnya)
    const asal = parseFloat(getComputedStyle(el).fontSize)
    for (let f = 0.97; f >= 0.5; f -= 0.03) {
      el.style.fontSize = `${(asal * f).toFixed(2)}px`
      if (muat()) return
    }
    // 3) nama sangat panjang: tetap di dalam kolomnya (turun baris) agar tidak menggeser kolom di sampingnya
    el.style.fontSize = `${(asal * 0.75).toFixed(2)}px`
    el.style.whiteSpace = 'normal'
  })
}
