import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { createRequire } from 'node:module'

const headers = Object.fromEntries(
  readFileSync('public/_headers', 'utf8')
    .trim()
    .split('\n')
    .slice(1)
    .map((line) => {
      const i = line.indexOf(':')
      return [line.slice(0, i).trim(), line.slice(i + 1).trim()]
    }),
)

// This pinned ESM distribution is self-contained. Keep the embedded worker byte
// identical and out of the minifier. Only the lazy mix-fetch chunk imports it.
function nymAsset(): Plugin {
  const require = createRequire(import.meta.url)
  const source = readFileSync(
    require.resolve('@nymproject/mix-tunnel/package.json').replace(/package\.json$/, 'dist/esm/index.js'),
  )
  const hash = createHash('sha256').update(source).digest('hex').slice(0, 12)
  const file = 'smolmix-' + hash + '.js'
  return {
    name: 'nym-worker-asset',
    apply: 'build',
    buildStart() {
      this.emitFile({ type: 'asset', fileName: 'assets/' + file, source })
    },
    config() {
      return {
        build: {
          rollupOptions: {
            external: ['@nymproject/mix-tunnel'],
            output: { paths: { '@nymproject/mix-tunnel': './' + file } },
          },
        },
      }
    },
  }
}

export default defineConfig({
  base: './',
  define: { __CSP__: JSON.stringify(headers['Content-Security-Policy']) },
  plugins: [react(), tailwindcss(), nymAsset()],
  optimizeDeps: { exclude: ['@nymproject/mix-tunnel', '@nymproject/mix-fetch'] },
  preview: { headers },
  build: {
    target: 'es2022',
    manifest: true,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('/@nymproject/mix-fetch/')) return 'nym-mix-fetch'
          if (id.includes('/gsap/')) return 'motion'
          if (/\/node_modules\/(react|react-dom|scheduler)\//.test(id)) return 'react'
        },
      },
    },
  },
})
