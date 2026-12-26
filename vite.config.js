import { fileURLToPath, URL } from 'node:url'
import { readFileSync } from 'node:fs'
import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'

// base: di Vercel (sibos.vercel.app) aplikasi ada di akar domain → '/'.
// Di GitHub Pages (USERNAME.github.io/sibos/) workflow mengisi VITE_BASE = /nama-repo/.
const base = process.env.VITE_BASE || (process.env.VERCEL ? '/' : '/sibos/')

// Data huruf untuk pembaca gambar (OCR NTPN): disajikan dengan nama tetap karena Tesseract mencari "<folder>/eng.traineddata.gz"
const FOLDER_OCR = 'assets/ocr-eng-1.0.0'
function dataOcr() {
  const isi = () => readFileSync(fileURLToPath(new URL('./node_modules/@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz', import.meta.url)))
  return {
    name: 'sibos-data-ocr',
    configureServer(server) {
      server.middlewares.use((req, res, lanjut) => {
        if (!req.url?.includes(`/${FOLDER_OCR}/eng.traineddata.gz`)) return lanjut()
        res.setHeader('Content-Type', 'application/gzip')
        res.end(isi())
      })
    },
    generateBundle() { this.emitFile({ type: 'asset', fileName: `${FOLDER_OCR}/eng.traineddata.gz`, source: isi() }) },
  }
}

export default defineConfig({
  base,
  plugins: [
    vue(),
    tailwindcss(),
    dataOcr(),
    VitePWA({
      registerType: 'prompt',
      includeAssets: ['logo.svg', 'favicon-32.png', 'apple-touch-icon.png'],
      manifest: {
        name: 'SIBOS — Sistem Informasi Bantuan Operasional Sekolah',
        short_name: 'SIBOS',
        description: 'Pengelolaan dana BOSP UPT SPF SMP Negeri 19 Makassar',
        lang: 'id',
        theme_color: '#1E3A8A',
        background_color: '#1E3A8A',
        display: 'standalone',
        start_url: base,
        scope: base,
        icons: [
          { src: 'pwa-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'pwa-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,woff2}'],
        // huruf: cukup subset Latin yang disimpan untuk luring (aksara lain tidak dipakai SIBOS)
        // mesin pembaca gambar (OCR, ± 7 MB) tidak diunduh di awal; disimpan setelah pertama kali dipakai (runtimeCaching)
        globIgnores: ['**/*-{cyrillic,cyrillic-ext,greek,greek-ext,vietnamese}-wght-*.woff2', '**/tesseract-core*', '**/worker.min-*.js'],
        runtimeCaching: [{
          urlPattern: ({ url }) => /\/assets\/(tesseract-core|worker\.min|ocr-eng-)/.test(url.pathname),
          handler: 'CacheFirst',
          options: { cacheName: 'sibos-pembaca-gambar', expiration: { maxEntries: 8 } },
        }],
        navigateFallback: 'index.html',
      },
    }),
  ],
  define: { __FOLDER_OCR__: JSON.stringify(FOLDER_OCR) },
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  build: { chunkSizeWarningLimit: 1500 },
})
