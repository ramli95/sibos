// Teks berformat (tebal, miring, garis bawah, daftar bernomor, simbol) dari EditorTeks → HTML aman untuk dokumen cetak.
// Teks lama (polos) tetap didukung: baris baru menjadi <br>.
const BOLEH = new Set(['B', 'STRONG', 'I', 'EM', 'U', 'OL', 'UL', 'LI', 'P', 'BR', 'DIV', 'SPAN', 'SUB', 'SUP', 'BLOCKQUOTE'])
const lolos = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
export const adaTag = (s) => /<\/?[a-z][\s\S]*?>/i.test(String(s || ''))

export function htmlAman(s = '') {
  const t = String(s || '')
  if (!t.trim()) return ''
  if (!adaTag(t)) return lolos(t).replace(/\n/g, '<br>')
  if (typeof DOMParser === 'undefined') return lolos(t.replace(/<[^>]+>/g, ''))
  const doc = new DOMParser().parseFromString(`<div>${t}</div>`, 'text/html')
  const bersih = (el) => {
    ;[...el.childNodes].forEach((n) => {
      if (n.nodeType === 3) return
      if (n.nodeType !== 1 || !BOLEH.has(n.tagName)) {
        if (n.nodeType === 1 && !/^(SCRIPT|STYLE|IFRAME|OBJECT)$/.test(n.tagName)) { bersih(n); n.replaceWith(...n.childNodes) } else n.remove()
        return
      }
      const rata = n.style?.textAlign
      const indent = n.style?.marginLeft || n.style?.paddingLeft
      ;[...n.attributes].forEach((a) => n.removeAttribute(a.name))
      const gaya = [rata && /^(left|right|center|justify)$/.test(rata) ? `text-align:${rata}` : '', indent && /^\d+(\.\d+)?(px|em|cm)$/.test(indent) ? `margin-left:${indent}` : ''].filter(Boolean).join(';')
      if (gaya) n.setAttribute('style', gaya)
      bersih(n)
    })
  }
  const akar = doc.body.firstChild
  bersih(akar)
  return akar.innerHTML
}

/** Teks polos (untuk ringkasan) */
export const teksPolos = (s = '') => String(s || '').replace(/<br\s*\/?>/gi, '\n').replace(/<\/(p|div|li)>/gi, '\n').replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').trim()
