import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { createRequire } from 'node:module'
import { parsePolicy } from '../src/guard.ts'
import { routedHosts } from '../src/config.ts'
import { preview } from 'vite'

const require = createRequire(import.meta.url)
const read = (file) => readFileSync(file, 'utf8')
const headers = read('dist/_headers')
assert.equal(headers, read('public/_headers'))
const expected = `/*
  Content-Security-Policy: default-src 'self'; script-src 'self' 'wasm-unsafe-eval' blob:; worker-src 'self' blob:; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; img-src 'self' data: blob:; connect-src 'self' wss: https://validator.nymtech.net https://api.ipify.org https://icanhazip.com https://checkip.amazonaws.com;
  Cross-Origin-Opener-Policy: same-origin
  Cross-Origin-Embedder-Policy: credentialless`
assert.equal(headers.trim().replaceAll('\r', ''), expected)
const policy = parsePolicy(headers.split('Content-Security-Policy: ')[1].split('\n')[0])
for (const host of routedHosts) assert(!policy.get('connect-src').join(' ').includes(host))
const html = read('dist/index.html')
const paths = [...html.matchAll(/(?:src|href)="([^"]+)"/g)]
  .map((m) => m[1])
  .filter((p) => !p.startsWith('https:'))
assert(paths.some((p) => p.startsWith('./assets/index-')))
for (const path of paths) {
  assert(path.startsWith('./'))
  readFileSync('dist/' + path)
}
const manifest = JSON.parse(read('dist/.vite/manifest.json'))
const entry = manifest['index.html']
const nym = entry.dynamicImports.find((dep) => dep.includes('@nymproject/mix-fetch'))
assert(nym && manifest[nym].isDynamicEntry)
assert(!entry.imports.includes(nym))
assert(!/smolmix|nym-mix-fetch/.test(html))
const files = readdirSync('dist/assets')
const worker = files.find((file) => file.startsWith('smolmix-'))
assert(worker)
assert(read('dist/' + manifest[nym].file).includes('./' + worker))
const sdk = require
  .resolve('@nymproject/mix-tunnel/package.json')
  .replace(/package\.json$/, 'dist/esm/index.js')
assert(readFileSync(sdk).equals(readFileSync('dist/assets/' + worker)))
assert(!read('dist/' + entry.file).includes(worker))
const mod = await import('../dist/' + manifest[nym].file)
for (const fn of ['mixFetch', 'getTunnelState', 'setupMixTunnel', 'disconnectMixTunnel'])
  assert.equal(typeof mod[fn], 'function')
console.log(
  'Verified exact headers, relative paths, lazy Nym import, SDK exports and identical worker bytes.',
)

const server = await preview({ preview: { port: 0, host: '127.0.0.1', open: false }, logLevel: 'error' })
try {
  const base = 'http://127.0.0.1:' + server.httpServer.address().port
  for (const [path, method] of [
    ['/', 'GET'],
    ['/', 'HEAD'],
    ['/assets/' + worker, 'HEAD'],
  ]) {
    const response = await fetch(base + path, { method })
    assert.equal(response.status, 200)
    for (const line of expected.split('\n').slice(1)) {
      const split = line.indexOf(':')
      assert.equal(response.headers.get(line.slice(0, split).trim()), line.slice(split + 1).trim())
    }
    if (method === 'GET') assert.equal(await response.text(), html)
    if (path !== '/') assert.match(response.headers.get('content-type'), /javascript/)
  }
  console.log('Preview HTTP GET and HEAD returned the exact CSP, COOP and COEP. Worker MIME type verified.')
} finally {
  await server.close()
}
