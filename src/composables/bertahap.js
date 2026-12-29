// Daftar panjang digambar bertahap: beberapa puluh baris dulu, sisanya menyusul saat digulir (lihat PemuatBertahap.vue).
// Tanpa ini, 500+ transaksi digambar sekaligus dan layar HP beku beberapa detik setiap kali daftar dibuka atau disaring.
import { ref, computed, watch } from 'vue'

/** sumber: ref/computed daftar · saringan: () => nilai pencarian & saringan; berubah → mulai lagi dari atas */
export function useBertahap(sumber, saringan = null, langkah = 40) {
  const batas = ref(langkah)
  if (saringan) watch(saringan, () => { batas.value = langkah })
  const tampil = computed(() => (sumber.value.length > batas.value ? sumber.value.slice(0, batas.value) : sumber.value))
  const sisa = computed(() => Math.max(0, sumber.value.length - batas.value))
  const lagi = () => { if (sisa.value) batas.value += langkah }
  return { tampil, sisa, lagi }
}
