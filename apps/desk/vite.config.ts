import { defineConfig, type Plugin } from 'vite'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
import { resolve } from 'path'
import Vue from '@vitejs/plugin-vue'
import VueJSX from '@vitejs/plugin-vue-jsx'
import { plugin as VueMarkdown, Mode } from 'vite-plugin-markdown';
import VueI18n from '@intlify/unplugin-vue-i18n/vite'
// import { visualizer } from 'rollup-plugin-visualizer'

const base = process.env.VITE_DESK_BASE || '/'
const require = createRequire(import.meta.url)

// 从主站现有标志生成 Desk 专用地址，绕开旧图标缓存，不更换扩展或其他站点的资源。
const deskBrandFiles = {
  'desk-brand-favicon.png': 'favicon.png',
  'desk-brand-touch-180.png': 'apple-touch-icon.png',
  'desk-brand-app-192.png': 'app-icon-192.png',
  'desk-brand-app-512.png': 'logo-lines-mark.png',
} as const

function deskBranding(): Plugin {
  const readBrand = (name: keyof typeof deskBrandFiles) =>
    readFileSync(fileURLToPath(new URL('./brand/' + deskBrandFiles[name], import.meta.url)))
  return {
    name: 'desk-branding',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const path = req.url?.split('?')[0]
        const name = (Object.keys(deskBrandFiles) as (keyof typeof deskBrandFiles)[])
          .find(file => path === base + file)
        if (!name || !['GET', 'HEAD'].includes(req.method ?? '')) return next()
        const body = readBrand(name)
        res.setHeader('Content-Type', 'image/png')
        res.setHeader('Content-Length', body.length)
        res.end(req.method === 'HEAD' ? undefined : body)
      })
    },
    generateBundle() {
      for (const fileName of Object.keys(deskBrandFiles) as (keyof typeof deskBrandFiles)[]) {
        this.emitFile({ type: 'asset', fileName, source: readBrand(fileName) })
      }
    },
  }
}

// Tesseract requests canonical language filenames; serve only these same-origin assets.
const ocrAssets: Plugin = {
  name: 'desk-ocr-language-assets',
  configureServer(server) {
    server.middlewares.use((req, res, next) => {
      const path = req.url?.split('?')[0] || ''
      const lang = ['chi_sim', 'eng'].find(item =>
        path === base + 'assets/ocr-language-v2/' + item + '.traineddata.gz'
      )
      if (!lang || !['GET', 'HEAD'].includes(req.method ?? '')) return next()
      const body = readFileSync(require.resolve('@tesseract.js-data/' + lang + '/4.0.0_best_int/' + lang + '.traineddata.gz'))
      res.setHeader('Content-Type', 'application/gzip')
      res.setHeader('Content-Length', body.length)
      res.end(req.method === 'HEAD' ? undefined : body)
    })
  },
  generateBundle() {
    this.emitFile({
      type: 'asset',
      fileName: 'assets/ocr-language-v2/THIRD-PARTY-NOTICES.txt',
      source: [
        'Tesseract.js 7.0.0 and Tesseract.js-core 7.0.0 (Apache-2.0).',
        'Language data packages: @tesseract.js-data/chi_sim and @tesseract.js-data/eng 1.0.0.',
        readFileSync(require.resolve('tesseract.js/LICENSE.md'), 'utf8'),
        readFileSync(require.resolve('tesseract.js-core/LICENSE'), 'utf8'),
      ].join('\n\n'),
    })
    this.emitFile({
      type: 'asset',
      fileName: 'assets/worker.min.js.LICENSE.txt',
      source: readFileSync(require.resolve('tesseract.js/dist/worker.min.js.LICENSE.txt')),
    })
    for (const lang of ['chi_sim', 'eng']) {
      const filename = lang + '.traineddata.gz'
      this.emitFile({
        type: 'asset',
        fileName: 'assets/ocr-language-v2/' + filename,
        source: readFileSync(require.resolve('@tesseract.js-data/' + lang + '/4.0.0_best_int/' + filename)),
      })
    }
  },
}

// https://vitejs.dev/config/
export default defineConfig({
  base,
  resolve: {
    alias: {
      '@': resolve(__dirname, 'src'),
      'vue-i18n': 'vue-i18n/dist/vue-i18n.runtime.esm-bundler.js'
    }
  },
  optimizeDeps: {
    include: [
      'vue',
      'vue-i18n',
      'pinia',
      'pinia-plugin-persistedstate',
      'vue-grid-layout',
      'element-plus',
      'vuedraggable',
      '@howdyjs/to-control',
      '@howdyjs/mouse-menu',
      'dayjs'
    ]
  },
  css: {
    preprocessorOptions: {
      scss: {
        charset: false,
        additionalData: '@use "@/assets/element-variables" as *;'
        // additionalData: "@import '@/assets/variables.scss';"
      }
    }
  },
  plugins: [
    deskBranding(),
    ocrAssets,
    Vue({ include: [/\.vue$/] }),
    VueJSX(),
    VueMarkdown({
      mode: [Mode.HTML, Mode.TOC, Mode.VUE]
    }),
    VueI18n({ include: resolve(__dirname, 'src/lang/locales/**') })
    // visualizer()
  ],
  build: {
    outDir: 'dist-desk',
    reportCompressedSize: false
  },
  server: {
    host: '127.0.0.1',
    port: 5222
  }
})
