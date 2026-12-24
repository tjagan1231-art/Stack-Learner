import react from '@vitejs/plugin-react'
import { createReadStream, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'
import { catalog } from './src/lab/catalog.mjs'

// Python Lab loads Pyodide from the app's own origin (no CDN), from a versioned folder so upgrades never mix files.
const pyodideDir = fileURLToPath(new URL('./node_modules/pyodide/', import.meta.url))
const pyodideVersion = JSON.parse(readFileSync(`${pyodideDir}package.json`, 'utf8')).version
const PYODIDE_PATH = `vendor/pyodide-${pyodideVersion}/`
const PYODIDE_FILES = { 'pyodide.asm.mjs': 'text/javascript', 'pyodide.asm.wasm': 'application/wasm', 'python_stdlib.zip': 'application/zip', 'pyodide-lock.json': 'application/json' }

function vendorPyodide() {
  return {
    name: 'stack-vendor-pyodide',
    configureServer(server) {
      server.middlewares.use((request, response, next) => {
        const name = request.url?.split('?')[0].split(`/${PYODIDE_PATH}`)[1]
        if (!name || !PYODIDE_FILES[name]) return next()
        response.setHeader('Content-Type', PYODIDE_FILES[name])
        createReadStream(`${pyodideDir}${name}`).pipe(response)
      })
    },
    generateBundle() {
      for (const name of Object.keys(PYODIDE_FILES)) this.emitFile({ type: 'asset', fileName: `${PYODIDE_PATH}${name}`, source: readFileSync(`${pyodideDir}${name}`) })
    },
  }
}

// Same policy as public/_headers and vercel.json. 'wasm-unsafe-eval' allows WebAssembly compilation only, not JS eval.
export const CSP =
  "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self' https://*.supabase.co wss://*.supabase.co; worker-src 'self'; manifest-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'; upgrade-insecure-requests"

// https://vite.dev/config/
export default defineConfig({
  base: './',
  define: { __PYODIDE_PATH__: JSON.stringify(PYODIDE_PATH) },
  optimizeDeps: { exclude: ['@electric-sql/pglite', 'pyodide'] },
  worker: { format: 'es' },
  plugins: [
    react(),
    {
      name: 'stack-practice-catalog',
      apply: 'build',
      // Evaluate the same projection as Node tests at build time. The full banks load with Lab and its workers.
      load(id) {
        if (id.endsWith('/src/lab/catalog.mjs')) return `export const catalog = ${JSON.stringify(catalog)}`
      },
    },
    vendorPyodide(),
    VitePWA({
      registerType: 'prompt',
      includeAssets: [
        'brand/stack.svg',
        'brand/stack-dark.svg',
        'favicon.svg',
        'icon-192.png',
        'icon-512.png',
        'apple-touch-icon.png',
        'resource-status.json',
      ],
      manifest: {
        name: 'Stack - Data Engineering Mastery',
        short_name: 'Stack',
        description: 'Data engineering practice graded on real PostgreSQL and Python, evidence-based readiness and interview preparation.',
        theme_color: '#0D2421',
        background_color: '#0D2421',
        display: 'standalone',
        start_url: './',
        scope: './',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: 'icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,png,woff,woff2,json}'],
        // The SQL and Python engines (about 30 MB) are cached on first use instead of at install time.
        globIgnores: ['**/vendor/**', '**/*.wasm', '**/*.data', 'icon-1024.png'],
        runtimeCaching: [
          {
            urlPattern: /\/vendor\/pyodide-[^/]+\/|\.(?:wasm|data)$/,
            handler: 'CacheFirst',
            options: { cacheName: 'stack-engines', expiration: { maxEntries: 20 } },
          },
        ],
        maximumFileSizeToCacheInBytes: 4000000,
        navigateFallback: 'index.html',
        cleanupOutdatedCaches: true,
        importScripts: ['push-sw.js'],
      },
    }),
  ],
  // Dev server stays on this computer; use `npm run preview` (built files only) for phone testing on Wi-Fi.
  server: { port: 5173, strictPort: true },
  preview: {
    host: '0.0.0.0',
    port: 4173,
    strictPort: true,
    headers: { 'Content-Security-Policy': CSP, 'X-Content-Type-Options': 'nosniff', 'Cross-Origin-Opener-Policy': 'same-origin' },
  },
})
