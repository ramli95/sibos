// Warna khas per menu (nada). Dipakai di ikon sidebar, judul halaman, dan tab aktif.
// Palet ARKAS (biru, tosca, kuning) menjadi warna utama; sisanya hanya pembeda ikon.
// Kelas ditulis utuh agar terbaca Tailwind.
export const NADA = {
  biru: {
    sidebar: 'text-[#9CC0FF]',
    chip: 'bg-blue-100 text-blue-700 dark:bg-blue-400/15 dark:text-blue-300',
    ikon: 'text-blue-600 dark:text-blue-300',
  },
  langit: {
    sidebar: 'text-[#8DD3F7]',
    chip: 'bg-sky-100 text-sky-700 dark:bg-sky-400/15 dark:text-sky-300',
    ikon: 'text-sky-600 dark:text-sky-300',
  },
  tosca: {
    sidebar: 'text-[#5FD3C0]',
    chip: 'bg-teal-100 text-teal-700 dark:bg-teal-400/15 dark:text-teal-300',
    ikon: 'text-teal-600 dark:text-teal-300',
  },
  hijau: {
    sidebar: 'text-[#7EE2A8]',
    chip: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-400/15 dark:text-emerald-300',
    ikon: 'text-emerald-600 dark:text-emerald-300',
  },
  kuning: {
    sidebar: 'text-[#F7C54D]',
    chip: 'bg-amber-100 text-amber-700 dark:bg-amber-400/15 dark:text-amber-300',
    ikon: 'text-amber-600 dark:text-amber-300',
  },
  jingga: {
    sidebar: 'text-[#FDBA74]',
    chip: 'bg-orange-100 text-orange-700 dark:bg-orange-400/15 dark:text-orange-300',
    ikon: 'text-orange-600 dark:text-orange-300',
  },
  ungu: {
    sidebar: 'text-[#C4B5FD]',
    chip: 'bg-violet-100 text-violet-700 dark:bg-violet-400/15 dark:text-violet-300',
    ikon: 'text-violet-600 dark:text-violet-300',
  },
  mawar: {
    sidebar: 'text-[#FDA4AF]',
    chip: 'bg-rose-100 text-rose-700 dark:bg-rose-400/15 dark:text-rose-300',
    ikon: 'text-rose-600 dark:text-rose-300',
  },
  abu: {
    sidebar: 'text-[#CBD5E1]',
    chip: 'bg-slate-200/70 text-slate-700 dark:bg-slate-400/15 dark:text-slate-300',
    ikon: 'text-slate-600 dark:text-slate-300',
  },
}

export const nada = (n) => NADA[n] || NADA.biru
