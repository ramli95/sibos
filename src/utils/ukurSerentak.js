// Pengukuran tata letak lembar cetak dikumpulkan dalam satu bingkai: semua dibaca dulu, baru semua ditulis.
// Bila tiap lembar mengukur lalu mengubah dirinya sendiri, peramban menata ulang seluruh dokumen sekali per lembar;
// pada paket ratusan lembar layar bisa beku lebih dari satu menit.
let antre = new Map(), jadwal = 0
function jalankan() {
  const daftar = [...antre.values()]
  antre = new Map(); jadwal = 0
  const hasil = daftar.map(([baca]) => baca())
  daftar.forEach(([, tulis], i) => { if (hasil[i] != null) tulis(hasil[i]) })
}
/** kunci: penanda pengukur (yang sama cukup sekali) · baca(): nilai atau null · tulis(nilai) */
export function ukurSerentak(kunci, baca, tulis) {
  antre.set(kunci, [baca, tulis])
  jadwal ||= requestAnimationFrame(jalankan)
}
