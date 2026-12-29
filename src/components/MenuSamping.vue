<script setup>
import { ref, watch, nextTick, onMounted } from 'vue'
import { useRoute } from 'vue-router'
import { MENU } from '@/config/menu'
import { nada } from '@/config/nada'
import { useAuth } from '@/stores/auth'
import { useTampilan } from '@/stores/tampilan'
import Ikon from './Ikon.vue'
import LogoSibos from './LogoSibos.vue'
import PilihTema from './PilihTema.vue'

// ringkas = hanya ikon (sidebar sembunyi otomatis); tombolSemat = tampilkan tombol tetap/otomatis (desktop)
const props = defineProps({ ringkas: Boolean, tombolSemat: Boolean })
const emit = defineEmits(['pilih'])
const route = useRoute()
const auth = useAuth()
const tampilan = useTampilan()
// Semua grup tertutup; hanya grup halaman aktif yang terbuka. Membuka satu grup menutup grup lain.
const terbuka = ref({})
function bukaTutup(judul) {
  const buka = !terbuka.value[judul]
  terbuka.value = buka ? { [judul]: true } : {}
}

const terlihat = (m) => auth.punyaPeran(...(m.peran || []))
const aktif = (ke) => ke && route.path.startsWith(ke)
// Halaman tanpa submenu sendiri (mis. /belanja/baru) tetap menyalakan grupnya: cukup ruas pertama alamatnya sama
const ruas = (p) => String(p || '').split('/')[1]
const grupAktif = (m) => m.anak?.some((a) => ruas(a.ke) === ruas(route.path))
// Grup yang berisi halaman aktif selalu terbuka
watch(() => route.path, () => { const g = MENU.find(grupAktif); if (g) terbuka.value = { [g.judul]: true } }, { immediate: true })

// Posisi gulir menu diingat (sidebar otomatis menciut/melebar, pindah halaman, laci HP dibuka ulang),
// jadi menu tidak melompat kembali ke atas. Bila menu aktif tidak terlihat, digulir secukupnya ke sana.
const KUNCI_GULIR = 'sibos.gulirMenu'
const gulir = ref(null)
const ambilGulir = () => { try { return Number(sessionStorage.getItem(KUNCI_GULIR)) || 0 } catch { return 0 } }
function catatGulir() { if (!props.ringkas && gulir.value) try { sessionStorage.setItem(KUNCI_GULIR, String(gulir.value.scrollTop)) } catch { /* abaikan */ } }
async function pulihkanGulir() {
  await nextTick()
  const el = gulir.value
  if (!el || props.ringkas) return
  el.scrollTop = ambilGulir()
  const a = el.querySelector('[data-menu-aktif="1"]')
  if (a) {
    const k = el.getBoundingClientRect(), b = a.getBoundingClientRect()
    if (b.top < k.top || b.bottom > k.bottom) a.scrollIntoView({ block: 'nearest' })
  }
}
onMounted(pulihkanGulir)
watch(() => props.ringkas, (r) => { if (!r) pulihkanGulir() })
watch(() => route.path, () => setTimeout(pulihkanGulir, 50))
</script>

<template>
  <nav class="flex h-full flex-col bg-gradient-to-b from-navy to-navy-tua text-blue-50 dark:from-[#12235A] dark:to-[#0C1840]" aria-label="Menu utama">
    <div :class="['flex items-center gap-3 pb-4 pt-5', props.ringkas ? 'justify-center px-2' : 'px-5']">
      <LogoSibos :ukuran="props.ringkas ? 40 : 42" transparan animasi />
      <div v-if="!props.ringkas" class="min-w-0 flex-1 leading-tight">
        <div class="text-lg font-extrabold tracking-wider">SIBOS</div>
        <div class="truncate text-[11px] text-blue-200/80">UPT SPF SMP Negeri 19 Makassar</div>
      </div>
      <button v-if="props.tombolSemat && !props.ringkas" type="button" @click="tampilan.alihSidebar()"
              :title="tampilan.sidebar === 'tetap' ? 'Sembunyikan otomatis' : 'Sematkan sidebar'"
              class="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-blue-100/80 transition hover:bg-white/10 hover:text-white">
        <Ikon :nama="tampilan.sidebar === 'tetap' ? 'PanelLeftClose' : 'Pin'" :ukuran="17" />
      </button>
    </div>

    <div ref="gulir" :class="['gulir-halus flex-1 space-y-0.5 overflow-y-auto pb-4', props.ringkas ? 'px-2' : 'px-3']" @scroll.passive="catatGulir">
      <template v-for="m in MENU" :key="m.judul">
        <template v-if="terlihat(m)">
          <!-- Menu langsung -->
          <RouterLink v-if="m.ke" :to="m.ke" :data-menu-aktif="aktif(m.ke) ? 1 : null" @click="emit('pilih')" :title="props.ringkas ? m.judul : null"
                      :class="['group relative flex items-center gap-3 rounded-xl py-2 text-sm font-medium transition', props.ringkas ? 'justify-center px-0' : 'px-2.5',
                               aktif(m.ke) ? ['bg-white/[0.13] font-semibold text-white', props.ringkas ? '' : 'before:absolute before:-left-3 before:top-2 before:bottom-2 before:w-1 before:rounded-r-full before:bg-kuning'] : 'text-blue-50/80 hover:bg-white/[0.07] hover:text-white']">
            <span :class="['grid h-8 w-8 shrink-0 place-items-center rounded-lg transition', aktif(m.ke) ? 'bg-white text-navy shadow-sm' : ['bg-white/[0.06]', nada(m.nada).sidebar]]">
              <Ikon :nama="m.ikon" :ukuran="17" />
            </span>
            <span v-if="!props.ringkas" class="truncate">{{ m.judul }}</span>
          </RouterLink>

          <!-- Grup dengan submenu -->
          <div v-else-if="m.anak">
            <button type="button" @click="bukaTutup(m.judul)" :aria-expanded="!!terbuka[m.judul]" :title="props.ringkas ? m.judul : null"
                    :class="['flex w-full items-center gap-3 rounded-xl py-2 text-sm font-medium transition hover:bg-white/[0.07] hover:text-white', props.ringkas ? 'justify-center px-0' : 'px-2.5',
                             grupAktif(m) ? (props.ringkas ? 'bg-white/[0.13] text-white' : 'font-semibold text-white') : 'text-blue-50/80']">
              <span :class="['grid h-8 w-8 shrink-0 place-items-center rounded-lg transition', grupAktif(m) && props.ringkas ? 'bg-white text-navy' : ['bg-white/[0.06]', nada(m.nada).sidebar]]"><Ikon :nama="m.ikon" :ukuran="17" /></span>
              <template v-if="!props.ringkas">
                <span class="flex-1 text-left">{{ m.judul }}</span>
                <Ikon nama="ChevronDown" :ukuran="16" :class="['text-blue-200/60 transition', terbuka[m.judul] ? 'rotate-180' : '']" />
              </template>
            </button>
            <div v-show="terbuka[m.judul] && !props.ringkas" class="mb-1.5 ml-[26px] mt-0.5 space-y-px border-l border-white/[0.12] pl-2.5">
              <template v-for="a in m.anak" :key="a.judul">
                <template v-if="!terlihat(a)" />
                <RouterLink v-else-if="a.ke" :to="a.ke" :data-menu-aktif="aktif(a.ke) ? 1 : null" @click="emit('pilih')"
                            :class="['flex items-center gap-2.5 rounded-lg px-2.5 py-[7px] text-[13px] transition',
                                     aktif(a.ke) ? 'bg-white/[0.13] font-semibold text-white' : 'text-blue-50/70 hover:bg-white/[0.07] hover:text-white']">
                  <Ikon :nama="a.ikon" :ukuran="15" :class="aktif(a.ke) ? 'text-kuning' : 'text-blue-200/70'" /> {{ a.judul }}
                </RouterLink>
                <div v-else class="flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13px] text-blue-50/40" :title="`Tersedia di Fase ${a.fase}`">
                  <Ikon :nama="a.ikon" :ukuran="15" /> <span class="flex-1">{{ a.judul }}</span>
                  <span class="rounded bg-white/10 px-1.5 text-[10px] font-semibold">F{{ a.fase }}</span>
                </div>
              </template>
            </div>
          </div>

          <!-- Menu fase berikutnya -->
          <div v-else :class="['flex items-center gap-3 rounded-xl py-2 text-sm text-blue-50/40', props.ringkas ? 'justify-center' : 'px-3']" :title="`${m.judul} — tersedia di Fase ${m.fase}`">
            <span :class="['grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-white/5 opacity-60']"><Ikon :nama="m.ikon" :ukuran="17" /></span>
            <template v-if="!props.ringkas">
              <span class="flex-1">{{ m.judul }}</span>
              <span class="rounded-md bg-white/10 px-1.5 py-0.5 text-[10px] font-semibold">Fase {{ m.fase }}</span>
            </template>
          </div>
        </template>
      </template>
    </div>

    <div :class="['border-t border-white/10', props.ringkas ? 'p-2' : 'p-4']">
      <PilihTema gelap-latar :ringkas="props.ringkas" />
    </div>
  </nav>
</template>
