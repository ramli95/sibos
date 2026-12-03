<script setup>
// Editor teks sederhana untuk notulen & hasil rapat: tebal, miring, garis bawah, daftar bernomor/berpoin,
// inden, rata, simbol, paragraf & baris baru (Shift+Enter). v-model = HTML (dibersihkan saat dicetak).
import { ref, onMounted, watch } from 'vue'
import { htmlAman } from '@/utils/teksKaya'
import Ikon from './Ikon.vue'

const props = defineProps({ modelValue: { type: String, default: '' }, placeholder: { type: String, default: 'Ketik di sini…' }, id: String, label: String })
const emit = defineEmits(['update:modelValue'])
const ed = ref(null)
const simbol = ref(false)
const aktif = ref({})
let terakhir = ''

const SIMBOL = ['•', '–', '—', '✓', '✔', '✗', '→', '←', '⇒', '±', '×', '÷', '≤', '≥', '≠', '≈', '°', '%', '½', '¼', '¾', '²', '³', '№', '§', '©', '®', '™', '“', '”', '‘', '’', '…', 'Rp']
const ALAT = [
  ['bold', 'Bold', 'Tebal (Ctrl+B)'], ['italic', 'Italic', 'Miring (Ctrl+I)'], ['underline', 'Underline', 'Garis bawah (Ctrl+U)'], ['strikeThrough', 'Strikethrough', 'Coret'],
  null,
  ['insertOrderedList', 'ListOrdered', 'Daftar bernomor'], ['insertUnorderedList', 'List', 'Daftar berpoin'], ['outdent', 'IndentDecrease', 'Kurangi inden'], ['indent', 'IndentIncrease', 'Tambah inden'],
  null,
  ['justifyLeft', 'AlignLeft', 'Rata kiri'], ['justifyCenter', 'AlignCenter', 'Rata tengah'], ['justifyFull', 'AlignJustify', 'Rata kiri-kanan'],
  null,
  ['undo', 'Undo2', 'Urungkan (Ctrl+Z)'], ['redo', 'Redo2', 'Ulangi (Ctrl+Y)'], ['removeFormat', 'RemoveFormatting', 'Hapus format'],
]

function isi(v) { if (ed.value && v !== terakhir) { ed.value.innerHTML = htmlAman(v); terakhir = v } }
onMounted(() => { isi(props.modelValue); try { document.execCommand('defaultParagraphSeparator', false, 'div') } catch {} })
watch(() => props.modelValue, isi)
function kirim() { terakhir = ed.value.innerHTML === '<br>' ? '' : ed.value.innerHTML; emit('update:modelValue', terakhir); cekAktif() }
function perintah(c, v = null) { ed.value.focus(); document.execCommand(c, false, v); kirim() }
function sisip(s) { perintah('insertText', s); simbol.value = false }
function cekAktif() { try { aktif.value = Object.fromEntries(['bold', 'italic', 'underline', 'strikeThrough', 'insertOrderedList', 'insertUnorderedList', 'justifyCenter', 'justifyFull'].map((c) => [c, document.queryCommandState(c)])) } catch {} }
// Tempel sebagai teks polos agar format dari Word/WhatsApp tidak merusak dokumen
function tempel(e) { e.preventDefault(); const t = e.clipboardData.getData('text/plain'); document.execCommand('insertText', false, t); kirim() }
</script>

<template>
  <div class="editor-teks flex min-h-0 flex-1 flex-col overflow-hidden rounded-xl border border-slate-300 bg-white focus-within:border-biru focus-within:ring-2 focus-within:ring-biru/20 dark:border-slate-600 dark:bg-slate-900">
    <div class="relative flex flex-wrap items-center gap-0.5 border-b border-slate-200 bg-slate-50 p-1 dark:border-slate-700 dark:bg-slate-800/60" role="toolbar" :aria-label="`Format ${label || 'teks'}`">
      <template v-for="(a, i) in ALAT" :key="i">
        <span v-if="!a" class="mx-0.5 h-5 w-px bg-slate-300 dark:bg-slate-600" />
        <button v-else type="button" :class="['grid h-8 w-8 place-items-center rounded-lg', aktif[a[0]] ? 'bg-biru text-white' : 'text-slate-600 hover:bg-white hover:text-biru dark:text-slate-300 dark:hover:bg-slate-700']" :title="a[2]" :aria-label="a[2]" @mousedown.prevent @click="perintah(a[0])"><Ikon :nama="a[1]" :ukuran="16" /></button>
      </template>
      <span class="mx-0.5 h-5 w-px bg-slate-300 dark:bg-slate-600" />
      <button type="button" :class="['flex h-8 items-center gap-1 rounded-lg px-2 text-xs font-semibold', simbol ? 'bg-biru text-white' : 'text-slate-600 hover:bg-white hover:text-biru dark:text-slate-300 dark:hover:bg-slate-700']" title="Sisipkan simbol" aria-label="Sisipkan simbol" @mousedown.prevent @click="simbol = !simbol"><Ikon nama="Omega" :ukuran="16" /> Simbol</button>
      <div v-if="simbol" class="absolute left-1 right-1 top-full z-20 mt-1 grid grid-cols-9 gap-1 rounded-xl border border-slate-200 bg-white p-2 shadow-angkat sm:left-auto sm:w-80 dark:border-slate-700 dark:bg-slate-900">
        <button v-for="s in SIMBOL" :key="s" type="button" class="grid h-8 place-items-center rounded-lg text-base hover:bg-biru/10 hover:text-biru" :title="`Sisipkan ${s}`" @mousedown.prevent @click="sisip(s)">{{ s }}</button>
      </div>
    </div>
    <div :id="id" ref="ed" class="isi-editor min-h-[10rem] flex-1 overflow-y-auto px-3.5 py-3 text-sm leading-relaxed outline-none" contenteditable="true" role="textbox" aria-multiline="true" :aria-label="label" :data-kosong="placeholder"
         @input="kirim" @keyup="cekAktif" @mouseup="cekAktif" @paste="tempel" @click="simbol = false" />
  </div>
</template>

<style>
.editor-teks .isi-editor:empty::before { content: attr(data-kosong); color: #94a3b8; }
.editor-teks .isi-editor ol { list-style: decimal; padding-left: 1.6rem; }
.editor-teks .isi-editor ul { list-style: disc; padding-left: 1.6rem; }
.editor-teks .isi-editor blockquote { margin-left: 1.5rem; }
</style>
