<script setup>
// Satu gambar grafik untuk dicetak (SVG, Times New Roman). Bentuk: kolom (per bulan), garis (kumulatif/saldo), batang (per kelompok), porsi (bagian dari jumlah).
// Semua gaya ditulis sebagai atribut (bukan kelas CSS) supaya hasil cetak, PDF, dan gambar PNG sama. Corak membedakan seri saat dicetak hitam-putih.
import { computed, useId } from 'vue'
import { angkaSumbu, rupiah, persen } from '@/utils/format'

const props = defineProps({ g: { type: Object, required: true } })
const L = 640, TEKS = '#111827', SEDANG = '#4b5563', GARIS = '#d9dee6'
const uid = useId().replace(/[^\w-]/g, '')
const persenkah = computed(() => props.g.satuan === 'persen')
const angka = (n) => (persenkah.value ? persen(n, 1) : angkaSumbu(n))
const seri = computed(() => props.g.seri)
const isi = (i) => (seri.value[i].corak ? `url(#${uid}-${i})` : seri.value[i].warna)

/* ---------- Kepala: judul & keterangan warna ---------- */
const legenda = computed(() => {
  if (seri.value.length < 2 || props.g.tipe === 'porsi') return []
  let x = 0
  return seri.value.map((s, i) => { const h = { i, x, nama: s.nama }; x += 38 + s.nama.length * 5.7; return h })
})
const batasAda = computed(() => (props.g.batas || []).length > 0)
const xBatas = computed(() => { const a = legenda.value.at(-1); return a ? a.x + 30 + a.nama.length * 5.7 : 0 })
const KEPALA = computed(() => (legenda.value.length ? 42 : 26))

/* ---------- Skala: 3–5 garis bantu dengan angka bulat ---------- */
const semua = computed(() => [...props.g.nilai.flat(), ...(props.g.batas || [])].filter((n) => n != null))
const skala = computed(() => {
  const maks = Math.max(1, ...semua.value), min = Math.min(0, ...semua.value), kasar = (maks - min) / 4, p = 10 ** Math.floor(Math.log10(kasar))
  const langkah = [1, 2, 2.5, 5, 10].map((k) => k * p).find((k) => k >= kasar) || 10 * p
  const bawah = Math.floor(min / langkah) * langkah, atas = Math.ceil(maks / langkah) * langkah
  return { bawah, atas, garis: Array.from({ length: Math.round((atas - bawah) / langkah) + 1 }, (_, i) => bawah + i * langkah) }
})

/* ---------- Kolom & garis (sumbu mendatar = bulan/tahun) ---------- */
const KIRI = 46, KANAN = computed(() => (props.g.tipe === 'garis' ? 44 : 4))
const PLOT = computed(() => (props.g.tipe === 'garis' ? 104 : 132))
const slot = computed(() => (L - KIRI - KANAN.value) / props.g.label.length)
const y = (v) => KEPALA.value + PLOT.value * (1 - (v - skala.value.bawah) / (skala.value.atas - skala.value.bawah))
const lebarKolom = computed(() => Math.min(24, (slot.value * 0.72 - 2) / seri.value.length))
const xKolom = (s, i) => KIRI + slot.value * i + slot.value / 2 - (lebarKolom.value * seri.value.length + 2 * (seri.value.length - 1)) / 2 + s * (lebarKolom.value + 2)
function kolom(x, v, w) {
  const a = y(Math.max(v, 0)), b = y(Math.min(v, 0)), r = Math.min(4, w / 2, b - a)
  return b - a < 0.3 ? '' : v < 0 ? `M${x},${a}H${x + w}V${b}H${x}Z` : `M${x},${b}V${a + r}Q${x},${a} ${x + r},${a}H${x + w - r}Q${x + w},${a} ${x + w},${a + r}V${b}Z`
}
const tengah = (i) => KIRI + slot.value * (i + 0.5)
const puncak = (a) => a.reduce((m, n, i) => (n != null && n > (a[m] ?? -Infinity) ? i : m), 0)
// Angka hanya pada kolom tertinggi tiap seri (selengkapnya di tabel); sedikit kolom (per tahun) diberi angka semua.
// Dua angka pada bulan yang sama ditulis di sisi luar kolomnya masing-masing supaya tidak bertumpuk.
const tanda = computed(() => {
  const n = props.g.nilai, w = lebarKolom.value, buat = (s, i, sisi) => {
    const v = n[s][i], x = xKolom(s, i), atas = Math.min(...n.map((a) => y(a[i] || 0)))
    return { s, i, v, ...(sisi === 'kiri' ? { x: x - 3, y: y(v) + 9, rata: 'end' } : sisi === 'kanan' ? { x: x + w + 3, y: y(v) + 9, rata: 'start' } : { x: Math.min(L - 20, Math.max(KIRI + 18, x + w / 2)), y: atas - 4, rata: 'middle' }) }
  }
  if (slot.value > 100) return n.flatMap((a, s) => a.map((v, i) => (v == null ? null : buat(s, i, n.length < 2 ? '' : s ? 'kanan' : 'kiri')))).filter(Boolean)
  const p = n.map(puncak)
  if (n.length === 2 && p[0] === p[1] && n[0][p[0]] > 0) {
    const i = p[0], longgar = (j, v) => j < 0 || j > 11 ? false : n.every((a) => y(a[j] || 0) > y(v) + 14) // kolom sebelah cukup rendah
    return [longgar(i - 1, n[0][i]) && buat(0, i, 'kiri'), n[1][i] > 0 && longgar(i + 1, n[1][i]) && buat(1, i, 'kanan')].filter(Boolean)
  }
  return n.map((a, s) => buat(s, p[s], '')).filter((t) => t.v > 0)
})
const jalur = (a) => { let sambung = false; return a.map((v, i) => { if (v == null) { sambung = false; return '' } const t = `${sambung ? 'L' : 'M'}${tengah(i).toFixed(1)},${y(v).toFixed(1)}`; sambung = true; return t }).join('') }
const ujung = computed(() => { // angka di ujung garis; bila berdekatan, digeser agar tidak bertumpuk
  const u = props.g.nilai.map((a, s) => { const i = a.findLastIndex((v) => v != null); return i < 0 ? null : { s, x: tengah(i) + 8, y: y(a[i]) + 3.5, v: a[i] } }).filter(Boolean).sort((a, b) => a.y - b.y)
  if (u.length > 1 && Math.abs(u[0].x - u[1].x) < 40 && u[1].y - u[0].y < 12) { const t = (u[0].y + u[1].y) / 2; u[0].y = t - 6; u[1].y = t + 6 }
  return u
})

/* ---------- Batang mendatar (per kelompok) ---------- */
const X0 = 172, UJUNG = 50
const TB = computed(() => (seri.value.length > 2 ? 8 : props.g.label.length > 8 ? 9 : 10))
const tinggiBaris = computed(() => Math.max(props.g.ket ? 36 : 26, seri.value.length * (TB.value + 2) + (props.g.label.length > 8 ? 5 : 7)))
const x = (v) => X0 + (L - X0 - UJUNG) * (Math.max(0, v) / skala.value.atas)
function batang(v, a, h) { const w = x(v) - X0, r = Math.min(4, w, h / 2); return w < 0.3 ? '' : `M${X0},${a}H${X0 + w - r}Q${X0 + w},${a} ${X0 + w},${a + r}V${a + h - r}Q${X0 + w},${a + h} ${X0 + w - r},${a + h}H${X0}Z` }
const yBaris = (i) => KEPALA.value + 2 + i * tinggiBaris.value
const yBatang = (i, s) => yBaris(i) + (tinggiBaris.value - (seri.value.length * (TB.value + 2) - 2)) / 2 + s * (TB.value + 2)
const barisTeks = (t, n = 34) => { // paling banyak dua baris
  const h = ['']
  String(t || '').split(' ').forEach((k) => { if ((h.at(-1) + ' ' + k).trim().length > n && h.at(-1)) h.push(k); else h[h.length - 1] = (h.at(-1) + ' ' + k).trim() })
  return h.length > 2 ? [h[0], `${h.slice(1).join(' ').slice(0, n - 1)}…`] : h
}

/* ---------- Porsi (satu batang utuh) ---------- */
const jumlah = computed(() => props.g.nilai.reduce((s, a) => s + (a[0] || 0), 0))
const potongan = computed(() => {
  const ada = seri.value.map((s, i) => ({ ...s, i, v: props.g.nilai[i][0] || 0 })), n = ada.filter((p) => p.v > 0).length
  let a = 0
  return ada.map((p) => { const w = p.v > 0 ? (p.v / (jumlah.value || 1)) * (L - 2 * (n - 1)) : 0, h = { ...p, a, w }; a += w ? w + 2 : 0; return h })
})
const tinggi = computed(() => ({ kolom: KEPALA.value + PLOT.value + 20, garis: KEPALA.value + PLOT.value + 20, batang: KEPALA.value + 4 + props.g.label.length * tinggiBaris.value + 18, porsi: 86 })[props.g.tipe])
</script>

<template>
  <svg class="grafik" :viewBox="`0 0 ${L} ${tinggi}`" width="100%" xmlns="http://www.w3.org/2000/svg" role="img" :aria-label="g.judul" font-family="'Times New Roman', Times, serif" style="display: block">
    <defs>
      <template v-for="(s, i) in seri" :key="i">
        <pattern v-if="s.corak === 'garis'" :id="`${uid}-${i}`" width="4.5" height="4.5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="4.5" height="4.5" fill="#ffffff" /><rect width="4.5" height="4.5" :fill="s.warna" fill-opacity="0.22" /><rect width="1.7" height="4.5" :fill="s.warna" /></pattern>
        <pattern v-else-if="s.corak === 'titik'" :id="`${uid}-${i}`" width="5" height="5" patternUnits="userSpaceOnUse"><rect width="5" height="5" fill="#ffffff" /><rect width="5" height="5" :fill="s.warna" fill-opacity="0.35" /><circle cx="2.5" cy="2.5" r="1.4" :fill="s.warna" /></pattern>
      </template>
    </defs>
    <text x="0" y="13" font-size="13" font-weight="bold" :fill="TEKS">{{ g.judul }}</text>
    <g v-for="l in legenda" :key="l.i">
      <template v-if="g.tipe === 'garis'"><line :x1="l.x" :x2="l.x + 18" y1="27" y2="27" :stroke="seri[l.i].warna" stroke-width="2" :stroke-dasharray="seri[l.i].corak ? '5 3' : 'none'" /></template>
      <rect v-else :x="l.x" y="22" width="16" height="10" rx="2" :fill="isi(l.i)" />
      <text :x="l.x + 21" y="31" font-size="11" :fill="TEKS">{{ l.nama }}</text>
    </g>
    <g v-if="batasAda"><line :x1="xBatas + 8" :x2="xBatas + 8" y1="20" y2="34" :stroke="TEKS" stroke-width="1.5" stroke-dasharray="4 2.5" /><text :x="xBatas + 15" y="31" font-size="11" :fill="TEKS">Batas Juknis</text></g>

    <!-- Kolom & garis -->
    <template v-if="g.tipe === 'kolom' || g.tipe === 'garis'">
      <g v-for="n in skala.garis" :key="n"><line :x1="KIRI" :x2="L - KANAN" :y1="y(n)" :y2="y(n)" :stroke="GARIS" stroke-width="1" /><text :x="KIRI - 6" :y="y(n) + 3.5" text-anchor="end" font-size="10" :fill="SEDANG">{{ angka(n) }}</text></g>
      <text v-for="(t, i) in g.label" :key="t" :x="tengah(i)" :y="KEPALA + PLOT + 14" text-anchor="middle" font-size="11" :fill="TEKS">{{ t }}</text>
      <template v-if="g.tipe === 'kolom'">
        <g v-for="(a, s) in g.nilai" :key="s"><path v-for="(v, i) in a" :key="i" :d="kolom(xKolom(s, i), v || 0, lebarKolom)" :fill="isi(s)" /></g>
        <text v-for="t in tanda" :key="`${t.s}-${t.i}`" :x="t.x" :y="t.y" :text-anchor="t.rata" font-size="10.5" font-weight="bold" :fill="TEKS">{{ angka(t.v) }}</text>
      </template>
      <template v-else>
        <path v-if="seri.length === 1 && jalur(g.nilai[0])" :d="`${jalur(g.nilai[0])}L${tengah(g.nilai[0].findLastIndex((v) => v != null))},${y(Math.max(0, skala.bawah))}L${tengah(g.nilai[0].findIndex((v) => v != null))},${y(Math.max(0, skala.bawah))}Z`" :fill="seri[0].warna" fill-opacity="0.1" />
        <g v-for="(a, s) in g.nilai" :key="s">
          <path :d="jalur(a)" fill="none" :stroke="seri[s].warna" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" :stroke-dasharray="seri[s].corak ? '5 3' : 'none'" />
          <template v-for="(v, i) in a" :key="i"><circle v-if="v != null" :cx="tengah(i)" :cy="y(v)" r="3.6" :fill="seri[s].corak ? '#ffffff' : seri[s].warna" :stroke="seri[s].corak ? seri[s].warna : '#ffffff'" stroke-width="1.6" /></template>
        </g>
        <text v-for="u in ujung" :key="u.s" :x="u.x" :y="u.y" font-size="10.5" font-weight="bold" :fill="TEKS">{{ angka(u.v) }}</text>
      </template>
      <line :x1="KIRI" :x2="L - KANAN" :y1="y(Math.max(0, skala.bawah))" :y2="y(Math.max(0, skala.bawah))" :stroke="SEDANG" stroke-width="1" />
    </template>

    <!-- Batang mendatar -->
    <template v-else-if="g.tipe === 'batang'">
      <g v-for="n in skala.garis" :key="n"><line :x1="x(n)" :x2="x(n)" :y1="KEPALA" :y2="tinggi - 18" :stroke="GARIS" stroke-width="1" /><text :x="x(n)" :y="tinggi - 6" text-anchor="middle" font-size="10" :fill="SEDANG">{{ persenkah ? `${n}%` : angka(n) }}</text></g>
      <g v-for="(t, i) in g.label" :key="i">
        <text v-for="(b, j) in barisTeks(t)" :key="j" x="0" :y="yBaris(i) + tinggiBaris / 2 + 3.5 + (j - (barisTeks(t).length + (g.ket ? 1 : 0) - 1) / 2) * 11.5" font-size="11" :fill="TEKS">{{ b }}</text>
        <text v-if="g.ket" x="0" :y="yBaris(i) + tinggiBaris / 2 + 3.5 + (barisTeks(t).length - barisTeks(t).length / 2) * 11.5" font-size="10" font-style="italic" :fill="SEDANG">{{ g.ket[i] }}</text>
        <g v-for="(a, s) in g.nilai" :key="s">
          <path :d="batang(a[i] || 0, yBatang(i, s), TB)" :fill="isi(s)" />
          <text v-if="a[i] != null" :x="x(a[i]) + 5" :y="yBatang(i, s) + TB / 2 + 3.4" font-size="10" :fill="TEKS">{{ angka(a[i]) }}</text>
        </g>
        <line v-if="g.batas" :x1="x(g.batas[i])" :x2="x(g.batas[i])" :y1="yBaris(i) + 1" :y2="yBaris(i) + tinggiBaris - 1" :stroke="TEKS" stroke-width="1.5" stroke-dasharray="4 2.5" />
      </g>
      <line :x1="X0" :x2="X0" :y1="KEPALA" :y2="tinggi - 18" :stroke="SEDANG" stroke-width="1" />
    </template>

    <!-- Porsi -->
    <template v-else>
      <rect v-for="p in potongan.filter((q) => q.w > 0)" :key="p.i" :x="p.a" y="22" :width="p.w" height="24" :fill="isi(p.i)" />
      <g v-for="p in potongan" :key="`k${p.i}`" :transform="`translate(${(L / potongan.length) * p.i} 0)`">
        <rect y="56" width="14" height="10" rx="2" :fill="isi(p.i)" />
        <text x="19" y="65" font-size="11" :fill="TEKS">{{ p.nama }}</text>
        <text x="19" y="79" font-size="11" font-weight="bold" :fill="TEKS">{{ persen(jumlah ? (p.v / jumlah) * 100 : 0, 1) }}<tspan font-weight="normal">{{ ` · ${rupiah(p.v)}` }}</tspan></text>
      </g>
    </template>
  </svg>
</template>
