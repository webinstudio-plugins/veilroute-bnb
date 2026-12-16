import baseline from './data/verified-routing-report.json' with { type: 'json' }
import { ECHOS, startup, routedHosts } from './config.ts'

export { baseline }
export const REDACTED = '203.0.113.7'
export const hostRows = [
  ...baseline.outboundFlows,
  {
    flow: 'Inspector, agent, testnet gas, nonce and signed broadcast',
    host: routedHosts[0],
    route: 'mixnet',
    reason: '',
  },
  { flow: 'BNB Mainnet 56 · read-only inspector', host: routedHosts[1], route: 'mixnet', reason: '' },
  ...ECHOS.map((url) => ({
    flow: 'Mixnet exit IP proof',
    host: new URL(url).hostname,
    route: 'mixnet',
    reason: '',
  })),
  ...ECHOS.slice(1).map((url) => ({
    flow: 'Opt-in direct echo fallback',
    host: new URL(url).hostname,
    route: 'clearnet',
    reason: baseline.outboundFlows[7].reason,
  })),
  ...['fonts.googleapis.com', 'fonts.gstatic.com'].map((host) => ({
    flow: 'Interface typography',
    host,
    route: 'clearnet',
    reason: 'Google Fonts loads at startup and sees the client IP. No wallet or agent data is sent.',
  })),
]
export const threats = [
  [
    'Hidden by Nym Mixnet',
    'RPC and oracle destinations see an exit IP. The mixnet obscures the client IP, ISP, geographic origin and device-level TCP/TLS linkage across requests.',
  ],
  [
    'What the destination still sees',
    'Request timing, JSON-RPC payloads, queried addresses and signed transaction senders remain visible. Separate sessions, query jitter and burner accounts can reduce linkability.',
  ],
  [
    'What Nym cannot do',
    'Nym cannot hide public on-chain history, remove application identifiers, prevent all timing correlation or protect a compromised device. A shared address can link queries.',
  ],
  [
    'Trust boundaries',
    'The entry gateway sees the client IP. Bootstrap, font hosts, the site host and any opted-in direct echo also see it. HTTPS protects payloads in transit. Wallet extensions can make independent network requests outside this page.',
  ],
  [
    'Browser limits',
    'The JS guard covers window.fetch and XMLHttpRequest. HTTP CSP restricts other page connections. Dynamic gateways require a broad wss: allowance. Worker internals and third-party frames are outside the page guard. The diagram illustrates routing stages. The SDK does not expose individual hop timings.',
  ],
]
export function normalizeIP(raw: string) {
  const ip = raw.trim()
  if (
    /^\d{1,3}(\.\d{1,3}){3}$/.test(ip) &&
    ip.split('.').every((n) => Number(n) <= 255 && String(Number(n)) === n)
  )
    return ip
  if (ip.includes(':') && /^[a-f\d:.]+$/i.test(ip)) {
    try {
      const canonical = new URL('https://[' + ip + ']/').hostname.slice(1, -1)
      const mapped = canonical.match(/^::ffff:([a-f\d]+):([a-f\d]+)$/)
      if (mapped)
        return mapped
          .slice(1)
          .map((n) => parseInt(n, 16))
          .flatMap((n) => [n >> 8, n & 255])
          .join('.')
      return canonical
    } catch {
      return null
    }
  }
  return null
}
export type Echo = { ip: string; service: string; ms: number }
export type Proof = { mix?: Echo; direct?: Echo }
export type BrowserAudit = {
  proof: Proof
  timings: Record<string, number[]>
  fetchTest: boolean
  xhrTest: boolean
  cspTest: boolean
  blocked: number
  cspBlocks: number
  headerMatch: boolean
  setupMs: number
}
export function median(times: number[]) {
  const sorted = [...times].sort((a, b) => a - b)
  return sorted[Math.floor(sorted.length / 2)]
}
export function exportAudit(input: BrowserAudit) {
  const { mix, direct } = input.proof
  const differ = mix && direct ? normalizeIP(mix.ip) !== normalizeIP(direct.ip) : null
  const safeService = (url: string) => (ECHOS.includes(url) ? url : 'unknown')
  // Construct a strict allowlist. UI visibility, raw errors, logs and keys never enter exports.
  const browser = {
    setupMs: input.setupMs || null,
    config: startup,
    proof: {
      mix: mix
        ? {
            ip: differ === false ? REDACTED : normalizeIP(mix.ip),
            service: safeService(mix.service),
            ms: mix.ms,
          }
        : null,
      direct: direct ? { ip: REDACTED, service: safeService(direct.service), ms: direct.ms } : null,
      ipsDiffer: differ,
      result: differ === null ? 'Incomplete' : differ ? 'PASS' : 'FAIL',
    },
    security: {
      fetchBlocked: input.fetchTest,
      xhrBlocked: input.xhrTest,
      headerMatches: input.headerMatch,
      enforcedCspProbe: input.cspTest,
      guardBlocks: input.blocked,
      cspBlocks: input.cspBlocks,
    },
    latency: baseline.latency.flatMap((row, index) => {
      const times = input.timings[row.id]
      return times?.length
        ? [
            {
              id: row.id,
              flow: index === 3 ? 'viem eth_getCode (USDCMock)' : row.flow,
              mixnetRunsMs: times,
              mixnetMedianMs: times.length === 3 ? median(times) : null,
            },
          ]
        : []
    }),
  }
  return { ...baseline, browser, inventory: hostRows, threatModel: Object.fromEntries(threats) }
}
export function markdown(input: BrowserAudit) {
  const data = exportAudit(input)
  const { browser, sourceIpProof: p, bypassCheck: b } = data
  const { proof, security: s } = browser
  return [
    '# Routing Report · VeilRoute BNB',
    '',
    data.generatedAt + ' · Node v' + data.nodeVersion + ' · ' + data.nymSdk + ' · ' + data.chain,
    '',
    'Tunnel setup ' + data.tunnelSetupMs + ' ms · cold first call ' + data.coldFirstRequestMs + ' ms.',
    '## 1. Outbound Flows',
    '',
    '| Flow | Destination | Route | Reason for clearnet |',
    '|---|---|---|---|',
    ...hostRows.map(
      (row) => '| ' + row.flow + ' | `' + row.host + '` | ' + row.route + ' | ' + row.reason + ' |',
    ),
    '',
    'The first eight rows describe the Node audit. Additional rows describe browser routes. The site origin also serves assets and header checks.',
    '## 2. Source IP Proof',
    '',
    'Node · ' +
      p.echoService +
      ' · mixnet ' +
      p.mixnetExitIp +
      ' · direct ' +
      p.directClientIpRedacted +
      ' · ' +
      p.result,
    '',
    'Browser · ' +
      proof.result +
      ' · mixnet ' +
      (proof.mix ? proof.mix.ip + ' via ' + proof.mix.service + ' (' + proof.mix.ms + ' ms)' : 'not run') +
      ' · direct ' +
      (proof.direct
        ? REDACTED + ' (redacted) via ' + proof.direct.service + ' (' + proof.direct.ms + ' ms)'
        : 'not run'),
    '## 3. Bypass Check',
    '',
    'Node net.client.socket · ' +
      b.result +
      ' · ' +
      b.bypassHosts.length +
      ' unexpected hosts across five flows.',
    '',
    ...b.connections.map((c) => '- ' + c.target + ' × ' + c.count),
    '',
    b.limits,
    '',
    'Browser checks (false means unconfirmed)',
    '',
    '```json',
    JSON.stringify(s, null, 2),
    '```',
    '',
    'Expected HTTP CSP omits ' +
      routedHosts.join(', ') +
      " from connect-src and permits wss:, validator.nymtech.net, opt-in echo hosts and worker-src 'self' blob:. The enforcement probe uses veilroute.invalid.",
    '## 4. Median Latency',
    '',
    'Node · three warm runs per flow. All timings in ms.',
    '',
    '| Flow | Mixnet median | Mixnet runs | Direct median | Direct runs | Verified sample |',
    '|---|---:|---|---:|---|---|',
    ...data.latency.map(
      (r) =>
        '| ' +
        [
          r.flow,
          r.mixnetMedianMs,
          r.mixnetRunsMs.join(', '),
          r.directMedianMs,
          r.directRunsMs.join(', '),
          r.sample,
        ].join(' | ') +
        ' |',
    ),
    '',
    'Browser · mixnet only · setup ' + (browser.setupMs ? browser.setupMs + ' ms' : 'not measured'),
    '',
    ...browser.latency.map(
      (row) =>
        '- ' +
        row.flow +
        ' · runs ' +
        row.mixnetRunsMs.join(', ') +
        ' ms · median ' +
        (row.mixnetMedianMs === null ? 'pending' : row.mixnetMedianMs + ' ms'),
    ),
    '',
    '## 5. Threat Model',
    '',
    ...threats.map(([title, body]) => '### ' + title + '\n\n' + body + '\n'),
  ].join('\n')
}
