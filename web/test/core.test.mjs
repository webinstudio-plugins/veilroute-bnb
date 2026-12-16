import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { installLeakGuard, BlockedRequest, parsePolicy, matchesPolicy } from '../src/guard.ts'
import { semaphore } from '../src/queue.ts'
import { RPC, PRICE, MAX_CONCURRENT, ECHOS, routedHosts } from '../src/config.ts'
import { baseline, markdown, exportAudit, normalizeIP, REDACTED } from '../src/report.ts'

function guardFixture() {
  const log = [],
    sent = []
  class XHR {
    open(...args) {
      sent.push([this, ...args])
    }
  }
  const scope = {
    XMLHttpRequest: XHR,
    location: { href: 'https://app.invalid/' },
    fetch: async (url) => {
      sent.push(url)
    },
  }
  installLeakGuard(scope, (...args) => log.push(args))
  return { scope, log, sent }
}
test('fetch blocks all protected URL forms before transport and records only hosts', async () => {
  const { scope, log, sent } = guardFixture()
  for (const target of [
    RPC[97],
    new Request(RPC[56]),
    new URL(PRICE),
    '//COINS.LLAMA.FI.:443/private?q=secret',
    'https://sub.coins.llama.fi/',
  ]) {
    await assert.rejects(scope.fetch(target), BlockedRequest)
  }
  assert.equal(sent.length, 0)
  assert.equal(log.length, 5)
  assert.deepEqual(log[3], ['fetch', 'coins.llama.fi', true])
  await scope.fetch('/index.html')
  await scope.fetch(ECHOS[0])
  assert.deepEqual(sent, ['https://app.invalid/index.html', ECHOS[0] + '/'])
})
test('XHR open is fail closed and forwards original receiver and options for allowed hosts', () => {
  const { scope, log, sent } = guardFixture()
  const xhr = new scope.XMLHttpRequest()
  assert.throws(() => xhr.open('GET', PRICE), BlockedRequest)
  assert.deepEqual(log, [['XHR', 'coins.llama.fi', true]])
  xhr.open('GET', '/health', true)
  assert.deepEqual(sent, [[xhr, 'GET', 'https://app.invalid/health', true]])
})
test('semaphore has three slots, FIFO handoff and release on exceptions', async () => {
  const schedule = semaphore()
  const started = []
  let active = 0,
    peak = 0
  const result = await Promise.allSettled(
    Array.from({ length: 16 }, (_, i) =>
      schedule(async () => {
        started.push(i)
        peak = Math.max(peak, ++active)
        await new Promise((resolve) => setImmediate(resolve))
        active--
        if (i === 1) throw new Error('test')
        return i
      }),
    ),
  )
  assert.equal(MAX_CONCURRENT, 3)
  assert.equal(peak, 3)
  assert.deepEqual(
    started,
    Array.from({ length: 16 }, (_, i) => i),
  )
  assert.equal(result[1].status, 'rejected')
  assert.equal(result[15].value, 15)
  assert.throws(() => semaphore(0), RangeError)
})
test('CSP parser honors the first directive and rejects missing, broader or report-only rules', () => {
  const raw = readFileSync('public/_headers', 'utf8')
    .split('Content-Security-Policy: ')[1]
    .split('\n')[0]
    .trim()
  const policy = parsePolicy(raw)
  assert.deepEqual(policy.get('worker-src'), ["'self'", 'blob:'])
  assert.deepEqual(policy.get('connect-src'), ["'self'", 'wss:', 'https://validator.nymtech.net', ...ECHOS])
  assert.deepEqual(parsePolicy('CONNECT-SRC  a; connect-src *').get('connect-src'), ['a'])
  assert.equal(matchesPolicy(raw.replaceAll(';', ';\n'), raw), true)
  for (const host of routedHosts) {
    assert(!raw.includes(host))
    assert(!matchesPolicy(raw.replace('wss:', host + ' wss:'), raw))
  }
  assert(!matchesPolicy(raw.replace('wss:', '*'), raw))
  assert(!matchesPolicy('', raw))
})
test('canonical echo parsing rejects invalid IPs, HTML and embedded text', () => {
  assert.equal(normalizeIP('2001:0DB8::1\n'), '2001:db8::1')
  assert.equal(normalizeIP('203.0.113.15'), '203.0.113.15')
  assert.equal(normalizeIP('::ffff:203.0.113.15'), '203.0.113.15')
  for (const value of ['256.0.0.1', '12', '<html>', '::a::b', '127.0.0.1 extra'])
    assert.equal(normalizeIP(value), null)
})
const input = {
  proof: {},
  timings: { viem_block: [901, 700, 785] },
  blocked: 2,
  cspBlocks: 1,
  fetchTest: true,
  xhrTest: true,
  cspTest: true,
  headerMatch: true,
  setupMs: 100,
}
test('markdown and JSON preserve original flows, samples, individual runs and median metrics', () => {
  const text = markdown(input)
  const audit = exportAudit(input)
  assert.equal(audit.latency.length, 5)
  assert.equal(audit.browser.latency[0].mixnetMedianMs, 785)
  assert.equal(audit.browser.proof.result, 'Incomplete')
  assert.deepEqual(audit.latency, baseline.latency)
  for (const row of baseline.latency)
    for (const value of [row.flow, row.sample, row.mixnetRunsMs.join(', '), row.directRunsMs.join(', ')])
      assert(text.includes(value))
  for (const c of baseline.bypassCheck.connections) assert(text.includes(c.target))
  for (let i = 1; i <= 5; i++) assert(text.includes('## ' + i + '.'))
  assert(text.includes('What Nym cannot do'))
})
test('exports never include a direct IP, even with equal addresses, IPv6, or untrusted extra fields', () => {
  for (const ip of ['192.0.2.125', '2001:db8::1']) {
    for (const mixed of [ip, '192.0.2.222']) {
      const data = {
        ...input,
        logs: [ip],
        proof: {
          direct: { ip, service: ECHOS[1], ms: 80 },
          mix: { ip: mixed, service: ECHOS[0], ms: 100 },
        },
      }
      const audit = exportAudit(data)
      assert.equal(audit.browser.proof.direct.ip, REDACTED)
      assert.equal(audit.browser.proof.result, mixed === ip ? 'FAIL' : 'PASS')
      assert(!JSON.stringify(audit).includes(ip))
      assert(!markdown(data).includes(ip))
    }
  }
})
