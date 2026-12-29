import { defineStore } from 'pinia'
import { pesanRamah } from '@/utils/pesanGalat'
import { ref, computed } from 'vue'
import { collection, query, where, orderBy, limit, onSnapshot, doc, updateDoc, writeBatch } from '@/services/basisdata'
import { db, modePratinjau } from '@/services/supabase'
import { rapikanLonceng } from '@/utils/pengingat'

// Notifikasi lonceng (koleksi `notifikasi`, per pengguna) + pesan singkat (toast).
export const useNotifikasi = defineStore('notifikasi', () => {
  const mentah = ref([]) // isi koleksi apa adanya
  const pengingatKini = ref(null) // pengingat yang berlaku sekarang (dihitung Dasbor)
  const daftar = computed(() => rapikanLonceng(mentah.value, pengingatKini.value))
  const toast = ref([])
  let berhenti = null

  const belumDibaca = computed(() => daftar.value.filter((n) => !n.dibaca).length)

  function mulai(uid) {
    hentikan()
    if (modePratinjau) {
      mentah.value = [
        { id: 'a', jenis: 'info', ikon: 'Sparkles', judul: 'Selamat datang di SIBOS', isi: 'Fase 1 — Fondasi sudah siap dipakai.', waktu: new Date(), dibaca: false },
        { id: 'b', jenis: 'sukses', ikon: 'CloudUpload', judul: 'Cadangan berhasil', isi: '128 dokumen dicadangkan ke Google Drive.', waktu: new Date(Date.now() - 864e5), dibaca: true },
      ]
      return
    }
    berhenti = onSnapshot(query(collection(db, 'notifikasi'), where('uid', '==', uid), orderBy('waktu', 'desc'), limit(100)), (s) => {
      mentah.value = s.docs.map((d) => ({ id: d.id, ...d.data(), waktu: d.data().waktu?.toDate?.() || null }))
        .sort((a, b) => (b.waktu || 0) - (a.waktu || 0))
    }, () => {})
  }
  function hentikan() { berhenti?.(); berhenti = null; mentah.value = []; pengingatKini.value = null }

  const bacaLokal = (isi) => { const id = new Set(isi.map((n) => n.id)); mentah.value = mentah.value.map((n) => (id.has(n.id) ? { ...n, dibaca: true } : n)) }
  async function tandai(n) {
    if (n.dibaca) return
    bacaLokal([n])
    if (!modePratinjau) await updateDoc(doc(db, 'notifikasi', n.id), { dibaca: true }).catch(() => {})
  }
  async function tandaiSemua() {
    const belum = daftar.value.filter((n) => !n.dibaca)
    bacaLokal(belum)
    if (modePratinjau || !belum.length) return
    const b = writeBatch(db)
    belum.slice(0, 400).forEach((n) => b.update(doc(db, 'notifikasi', n.id), { dibaca: true }))
    await b.commit().catch(() => {})
  }

  function kabari(pesan, jenis = 'sukses') {
    pesan = pesanRamah(pesan)
    const id = Date.now() + Math.random()
    toast.value.push({ id, pesan, jenis })
    setTimeout(() => (toast.value = toast.value.filter((t) => t.id !== id)), 4500)
  }

  return { daftar, mentah, pengingatKini, toast, belumDibaca, mulai, hentikan, tandai, tandaiSemua, kabari }
})
