<script setup>
// Editor pesan WhatsApp (no. 8): tombol format gaya WhatsApp + pratinjau gelembung chat seperti di aplikasi.
// Format yang dikenal WhatsApp: *tebal*, _miring_, ~coret~, ```monospace```, `kode`, daftar "- " / "1. ", kutipan "> ".
// (WhatsApp tidak punya garis bawah; tombol U tidak disediakan agar tampilan di HP penerima sama persis.)
import { ref, computed } from 'vue'
import Ikon from './Ikon.vue'

const model = defineModel({ type: String, default: '' })
const props = defineProps({ nama: { type: String, default: '' }, baris: { type: Number, default: 12 } })
const area = ref(null)
const mode = ref('dua') // dua | edit | asli (HP: pilih salah satu)

const ALAT = [
  { k: '*', ikon: 'Bold', j: 'Tebal (*teks*)' },
  { k: '_', ikon: 'Italic', j: 'Miring (_teks_)' },
  { k: '~', ikon: 'Strikethrough', j: 'Coret (~teks~)' },
  { k: '```', ikon: 'Code', j: 'Monospace (```teks```)' },
  { k: '- ', ikon: 'List', j: 'Daftar berpoin', baris: true },
  { k: '1. ', ikon: 'ListOrdered', j: 'Daftar bernomor', baris: true },
  { k: '> ', ikon: 'Quote', j: 'Kutipan', baris: true },
]
function bungkus(a) {
  const el = area.value
  if (!el) return
  const s = el.selectionStart
  const e = el.selectionEnd
  const t = model.value
  let baru
  let pos
  if (a.baris) {
    const awal = t.lastIndexOf('\n', s - 1) + 1
    const blok = t.slice(awal, e).split('\n').map((l, i) => (a.k === '1. ' ? `${i + 1}. ` : a.k) + l).join('\n')
    baru = t.slice(0, awal) + blok + t.slice(e)
    pos = awal + blok.length
  } else {
    const pilih = t.slice(s, e) || 'teks'
    baru = t.slice(0, s) + a.k + pilih + a.k + t.slice(e)
    pos = s + a.k.length + pilih.length + a.k.length
  }
  model.value = baru
  requestAnimationFrame(() => { el.focus(); el.setSelectionRange(pos, pos) })
}
function sisipEmoji(x) {
  const el = area.value
  const s = el?.selectionStart ?? model.value.length
  model.value = model.value.slice(0, s) + x + model.value.slice(s)
  requestAnimationFrame(() => { el?.focus(); el?.setSelectionRange(s + x.length, s + x.length) })
}
const EMOJI = ['🙏', '👍', '✅', '📌', '💰', '📄', '🗓️', '⚠️', '😊', '🤝']

// --- Pratinjau: ubah format WhatsApp menjadi HTML yang aman ---
const esc = (x) => x.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
function inline(x) {
  return x
    .replace(/```([\s\S]+?)```/g, '<code class="wa-mono">$1</code>')
    .replace(/`([^`\n]+)`/g, '<code class="wa-kode">$1</code>')
    .replace(/(^|[\s(])\*(?!\s)([^*\n]+?)\*(?=[\s.,!?:;)]|$)/g, '$1<b>$2</b>')
    .replace(/(^|[\s(])_(?!\s)([^_\n]+?)_(?=[\s.,!?:;)]|$)/g, '$1<i>$2</i>')
    .replace(/(^|[\s(])~(?!\s)([^~\n]+?)~(?=[\s.,!?:;)]|$)/g, '$1<s>$2</s>')
}
const html = computed(() => esc(model.value || '').split('\n').map((l) => {
  if (/^&gt; /.test(l)) return `<span class="wa-kutip">${inline(l.slice(5))}</span>`
  if (/^[-•] /.test(l)) return `<span class="wa-poin">• ${inline(l.slice(2))}</span>`
  return inline(l)
}).join('<br>'))
const jam = new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })
const jumlahHuruf = computed(() => (model.value || '').length)
</script>

<template>
  <div class="overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-700">
    <!-- Bilah alat -->
    <div class="flex flex-wrap items-center gap-1 border-b border-slate-200 bg-slate-50 p-1.5 dark:border-slate-700 dark:bg-slate-800/60">
      <button v-for="a in ALAT" :key="a.k" type="button" :title="a.j" :aria-label="a.j" class="grid h-8 w-8 place-items-center rounded-lg text-slate-600 hover:bg-white hover:text-[#008069] dark:text-slate-300 dark:hover:bg-slate-700" @click="bungkus(a)"><Ikon :nama="a.ikon" :ukuran="16" /></button>
      <span class="mx-1 h-5 w-px bg-slate-200 dark:bg-slate-700" />
      <button v-for="e in EMOJI" :key="e" type="button" class="hidden h-8 w-7 place-items-center rounded-lg text-base hover:bg-white sm:grid dark:hover:bg-slate-700" :aria-label="`Sisipkan ${e}`" @click="sisipEmoji(e)">{{ e }}</button>
      <div class="ml-auto flex gap-0.5 rounded-lg bg-slate-200/70 p-0.5 lg:hidden dark:bg-slate-700" role="group" aria-label="Tampilan editor">
        <button v-for="[k, l] in [['edit', 'Edit'], ['asli', 'Tampilan asli']]" :key="k" type="button" :class="['rounded-md px-2.5 py-1 text-xs font-semibold', (mode === k || (mode === 'dua' && k === 'edit')) ? 'bg-white text-[#008069] shadow dark:bg-slate-900' : 'text-slate-500']" @click="mode = k">{{ l }}</button>
      </div>
    </div>
    <div class="grid lg:grid-cols-2">
      <!-- Edit -->
      <div :class="['flex flex-col', mode === 'asli' && 'hidden lg:flex']">
        <textarea ref="area" v-model="model" :rows="props.baris" class="w-full flex-1 resize-y border-0 bg-white p-3 font-sans text-sm leading-relaxed outline-none focus:ring-0 dark:bg-slate-900" aria-label="Isi pesan WhatsApp" />
        <p class="border-t border-slate-100 px-3 py-1 text-[11px] text-slate-400 dark:border-slate-800">{{ jumlahHuruf }} karakter · pilih teks lalu klik B / I / S untuk memformat</p>
      </div>
      <!-- Tampilan asli -->
      <div :class="['wa-latar relative min-h-[16rem] p-3 lg:border-l lg:border-slate-200 dark:lg:border-slate-700', (mode === 'edit' || mode === 'dua') && 'hidden lg:block']">
        <div class="mb-2 flex items-center gap-2 rounded-xl bg-[#008069] px-3 py-2 text-white shadow">
          <span class="grid h-8 w-8 place-items-center rounded-full bg-white/25 text-sm font-bold">{{ (props.nama || '?').trim().charAt(0).toUpperCase() }}</span>
          <div class="min-w-0"><p class="truncate text-sm font-semibold">{{ props.nama || 'Penerima' }}</p><p class="text-[10px] text-white/75">tampilan di WhatsApp</p></div>
        </div>
        <div class="ml-auto max-w-[88%] rounded-lg rounded-tr-none bg-[#d9fdd3] px-2.5 pb-1 pt-1.5 text-[13.5px] leading-snug text-[#111b21] shadow-sm">
          <!-- eslint-disable-next-line vue/no-v-html -->
          <div class="wa-isi break-words" v-html="html || '<span class=&quot;opacity-50&quot;>Pesan kosong</span>'" />
          <p class="mt-0.5 flex items-center justify-end gap-1 text-[10.5px] text-[#667781]">{{ jam }} <Ikon nama="CheckCheck" :ukuran="14" class="text-[#53bdeb]" /></p>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.wa-latar { background-color: #efeae2; background-image: radial-gradient(rgba(0, 0, 0, 0.035) 1px, transparent 1px); background-size: 14px 14px; }
.wa-isi :deep(.wa-mono) { font-family: ui-monospace, Menlo, Consolas, monospace; font-size: 12.5px; }
.wa-isi :deep(.wa-kode) { font-family: ui-monospace, Menlo, Consolas, monospace; background: rgba(0, 0, 0, 0.06); border-radius: 4px; padding: 0 3px; font-size: 12.5px; }
.wa-isi :deep(.wa-kutip) { display: block; border-left: 3px solid rgba(0, 0, 0, 0.25); padding-left: 6px; color: #54656f; }
.wa-isi :deep(.wa-poin) { display: block; padding-left: 2px; }
</style>
