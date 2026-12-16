import { useState } from 'react'
import {
  ShieldCheck,
  ShieldAlert,
  Download,
  Globe,
  Activity,
  FileCheck2,
  Fingerprint,
  LockKeyhole,
  BookOpen,
} from 'lucide-react'
import { startup, ECHOS, type Chain } from './config'
import {
  baseline,
  hostRows,
  threats,
  markdown,
  exportAudit,
  median,
  normalizeIP,
  REDACTED,
  type Proof,
  type BrowserAudit,
  type Echo,
} from './report'
import {
  run,
  checkGuard,
  checkCSP,
  headerMatches,
  expectedCSP,
  useRuntime,
  ensureTunnel,
  boundedMixFetch,
  PublicError,
  log,
} from './runtime'
import { benchmarkCalls } from './chain'
import { Stream } from './Wallet'

function Inventory() {
  return (
    <>
      <div className="scroll">
        <table>
          <thead>
            <tr>
              <th>Outbound flow</th>
              <th>Destination</th>
              <th>Route</th>
              <th>Exception rationale</th>
            </tr>
          </thead>
          <tbody>
            {hostRows.map((row, i) => (
              <tr key={i}>
                <td>{row.flow}</td>
                <td>
                  <code>{row.host}</code>
                </td>
                <td>
                  {row.route === 'mixnet' ? (
                    <b className="tiny mint">MIXNET</b>
                  ) : (
                    <b className="tiny amber">CLEARNET EXCEPTION</b>
                  )}
                </td>
                <td>{row.reason || '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p>
        The first eight flows come from the Node audit. Additional rows cover the browser. Same-origin
        assets and the HTTP header check also contact the site host.
      </p>
    </>
  )
}
export function Security() {
  const r = useRuntime()
  return (
    <div className="stack">
      <div className="grid12">
        <section className="panel pad stack">
          <h2>
            <ShieldAlert className="mint" />
            Leak Guard checks <span className="tiny red ml-auto">{r.blocked + r.cspBlocks} BLOCKED</span>
          </h2>
          <p>
            The leak count covers protected hosts through the installed fetch and XHR hooks. The fetch
            assertion is pre-aborted and XHR only opens. The CSP check requires the expected header and an
            enforced connect-src event for a reserved .invalid address.
          </p>
          {[
            'Attempt direct fetch() to BSC RPC',
            'Attempt XMLHttpRequest to DeFiLlama',
            'Test browser CSP enforcement',
          ].map((text, i) => (
            <button
              key={text}
              className="secondary justify-between"
              disabled={!!r.busy}
              onClick={() =>
                run('Policy check', () => (i === 2 ? checkCSP() : checkGuard(i === 0 ? 'fetch' : 'XHR')))
              }
            >
              {text}
              {[r.fetchTest, r.xhrTest, r.cspTest][i] ? (
                <b className="mint tiny">BLOCKED</b>
              ) : (
                <span className="tiny subtle">RUN</span>
              )}
            </button>
          ))}
        </section>
        <Stream audit />
      </div>
      <section className="panel pad stack">
        <h2>
          <ShieldCheck className="mint" />
          HTTP Content-Security-Policy
        </h2>
        <p className={headerMatches() ? 'mint' : 'amber'}>
          {!r.checked
            ? 'Checking response…'
            : headerMatches()
              ? 'Header matches the build on a same-origin HEAD request.'
              : r.header
                ? 'Response differs from the expected policy.'
                : 'No verified HTTP header. Showing the expected build policy only.'}
        </p>
        <pre>{r.header || expectedCSP}</pre>
        <p>
          Both BSC hosts and coins.llama.fi are omitted from the expected connect-src. Blob workers run
          smolmix. The gateway is selected at runtime over WSS.
        </p>
        <h3>Resolved startup configuration</h3>
        <pre>{JSON.stringify(startup, null, 2)}</pre>
      </section>
      <section className="panel pad stack">
        <h2>Outbound host inventory</h2>
        <Inventory />
      </section>
    </div>
  )
}

async function echo(mixed: boolean, first?: string): Promise<Echo> {
  if (mixed) await ensureTunnel()
  const urls = first ? [first, ...ECHOS.filter((url) => url !== first)] : ECHOS
  for (const service of urls) {
    try {
      const start = performance.now()
      const response = await (mixed ? boundedMixFetch : fetch)(service, {
        signal: AbortSignal.timeout(25000),
        credentials: 'omit',
        redirect: 'error',
        cache: 'no-store',
        referrerPolicy: 'no-referrer',
      })
      if (response.ok) {
        const ip = normalizeIP(await response.text())
        if (ip) {
          const ms = Math.round(performance.now() - start)
          log(
            'ECHO',
            (mixed ? 'Exit' : 'Opt-in direct') + ' · ' + new URL(service).host + ' · ' + ms + ' ms',
            mixed ? 'mint' : 'amber',
          )
          return { ip, service, ms }
        }
      }
    } catch {
      /* Try only the other documented echo services on the same path. */
    }
  }
  throw new PublicError('No valid IP from the three echo services on this path.')
}
type Timings = BrowserAudit['timings']
function Chart({ times }: { times: Timings }) {
  const max = Math.max(...baseline.latency.map((r) => r.mixnetMedianMs))
  return (
    <div className="chart">
      <div className="chart-label">
        <span>Testnet flow</span>
        <span className="mint">Nym</span>
        <span className="amber">Direct</span>
        <span>Browser</span>
      </div>
      {baseline.latency.map((r, i) => {
        const runs = times[r.id] ?? []
        return (
          <div key={r.id} className="chart-row">
            <span>
              {
                ['eth_blockNumber', 'eth_getBalance', 'eth_call · totalSupply', 'eth_getCode', 'BNB / USD'][
                  i
                ]
              }
            </span>
            <b className="mint">{r.mixnetMedianMs}</b>
            <b className="amber">{r.directMedianMs}</b>
            <b>{runs.length === 3 ? median(runs) : runs.length ? runs.length + '/3' : '—'}</b>
            <div className="bars">
              <i style={{ width: (r.mixnetMedianMs / max) * 100 + '%' }} />
              <i style={{ width: (r.directMedianMs / max) * 100 + '%' }} />
            </div>
          </div>
        )
      })}
    </div>
  )
}
export function ProofPanel({
  audit,
  setProof,
  setTimes,
  chain,
}: {
  audit: BrowserAudit
  setProof: (proof: Proof) => void
  setTimes: (timings: Timings) => void
  chain: Chain
}) {
  const { busy } = useRuntime()
  const { mix, direct } = audit.proof
  const [redact, hide] = useState(true)
  const [optIn, consent] = useState(false)
  const pass = mix && direct && mix.ip !== direct.ip
  async function benchmark() {
    await ensureTunnel()
    const calls = benchmarkCalls()
    setTimes({})
    await calls[0]()
    const results: Timings = {}
    for (const [i, call] of calls.entries()) {
      const id = baseline.latency[i].id
      const times: number[] = []
      for (let j = 0; j < 3; j++) {
        const start = performance.now()
        await call()
        times.push(Math.round(performance.now() - start))
        results[id] = [...times]
        setTimes({ ...results })
      }
    }
  }
  return (
    <div className="grid12 proof">
      <section className="panel pad stack">
        <h2>
          <Activity className="mint" />
          Latency benchmark
        </h2>
        <p>
          Node v{baseline.nodeVersion} · median of 3 warm runs in ms. Browser runs use viem for all RPC
          reads, including the ethers v6 baseline’s code lookup.
        </p>
        <Chart times={audit.timings} />
        <button
          disabled={!!busy || chain === 56}
          className="primary"
          onClick={() => run('Benchmark', benchmark)}
        >
          {busy === 'Benchmark' ? 'Measuring 5 flows…' : 'Run Live Browser Mixnet Benchmark'}
        </button>
        {chain === 56 && <p>Switch to testnet to run the verified flows.</p>}
      </section>
      <section className="panel pad stack">
        <h2>
          <Fingerprint className="mint" />
          Source IP proof
        </h2>
        <p>
          Compare the exit and client addresses observed by api.ipify.org, with icanhazip.com and
          checkip.amazonaws.com as fallbacks.
        </p>
        <div className="address-box">
          Mixnet exit IP
          <strong className="mint">
            {redact && mix && direct && mix.ip === direct.ip ? REDACTED + ' (redacted)' : mix?.ip || '—'}
          </strong>
          {mix && (
            <small>
              {mix.service} · {mix.ms} ms
            </small>
          )}
        </div>
        <button
          className="primary"
          disabled={!!busy}
          onClick={() =>
            run('Mixnet echo', async () => {
              const result = await echo(true)
              setProof({ mix: result })
            })
          }
        >
          <LockKeyhole />
          Check mixnet exit IP
        </button>
        <div className="address-box">
          Direct client IP
          <strong className="amber">
            {direct ? (redact ? REDACTED + ' (redacted)' : direct.ip) : '—'}
          </strong>
          {direct && (
            <small>
              {direct.service} · {direct.ms} ms
            </small>
          )}
        </div>
        <label className="option">
          <input type="checkbox" checked={optIn} onChange={(e) => consent(e.target.checked)} />
          Allow direct echo to see my client IP
        </label>
        <label className="option">
          <input type="checkbox" checked={redact} onChange={(e) => hide(e.target.checked)} />
          Redact direct IP ({REDACTED})
        </label>
        <button
          className="secondary"
          disabled={!optIn || !!busy || !mix}
          onClick={() =>
            run('Direct echo', async () => {
              consent(false)
              setProof({ mix, direct: await echo(false, mix?.service) })
            })
          }
        >
          <Globe />
          Compare via direct clearnet
        </button>
        {mix && direct && (
          <>
            <strong className={pass ? 'mint' : 'red'}>
              {pass ? 'PASS · Source IPs differ' : 'FAIL · Source IPs match'}
            </strong>
            {mix.service !== direct.service && (
              <p className="amber">
                Different echo providers answered. Address-family differences can affect this comparison.
              </p>
            )}
          </>
        )}
        <p>Run the mixnet check first. Direct IPs are always redacted in exports.</p>
      </section>
    </div>
  )
}

function download(name: string, content: string, mime: string) {
  const url = URL.createObjectURL(new Blob([content], { type: mime + ';charset=utf-8' }))
  const link = document.createElement('a')
  link.href = url
  link.download = name
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
export function Report({ audit }: { audit: BrowserAudit }) {
  const data = exportAudit(audit)
  const { browser, bypassCheck, sourceIpProof } = data
  return (
    <article className="panel pad stack report">
      <h2>
        <FileCheck2 className="mint" />
        Nym routing report
      </h2>
      <p>
        {baseline.generatedAt} · Node v{baseline.nodeVersion} · {baseline.nymSdk} · {baseline.chain}
      </p>
      <div className="actions">
        <button
          className="primary"
          onClick={() => download('ROUTING_REPORT.md', markdown(audit), 'text/markdown')}
        >
          <Download />
          Download ROUTING_REPORT.md
        </button>
        <button
          className="secondary"
          onClick={() => download('routing-audit.json', JSON.stringify(data, null, 2), 'application/json')}
        >
          <Download />
          Download routing-audit.json
        </button>
      </div>
      <h3>01　Outbound flows</h3>
      <Inventory />
      <h3>02　Source IP proof</h3>
      <p>
        Node · {sourceIpProof.echoService} · exit {sourceIpProof.mixnetExitIp} · direct{' '}
        {sourceIpProof.directClientIpRedacted} · <b className="mint">{sourceIpProof.result}</b>
      </p>
      <p>
        Browser · exit {browser.proof.mix?.ip ?? 'not measured'} · direct{' '}
        {browser.proof.direct ? REDACTED + ' (redacted)' : 'not measured'} · {browser.proof.result}
      </p>
      <h3>03　Bypass check</h3>
      <p>
        Node net.client.socket · <b className="mint">{bypassCheck.result}</b> · zero new TCP connections
        outside Nym bootstrap and gateway hosts during all five flows.
      </p>
      <pre>{bypassCheck.connections.map((c) => c.target + ' × ' + c.count).join('\n')}</pre>
      <p>{bypassCheck.limits}</p>
      <p>
        Browser · false means unconfirmed. The CSP check requires a blocked connect-src event for
        veilroute.invalid and a matching HTTP header.
      </p>
      <pre>{JSON.stringify(browser.security, null, 2)}</pre>
      <h3>04　Median latency</h3>
      <p>
        Node setup {baseline.tunnelSetupMs} ms · cold first call {baseline.coldFirstRequestMs} ms · three
        warm runs per flow (ms). Browser results use viem for eth_getCode.
      </p>
      <div className="scroll">
        <table>
          <thead>
            <tr>
              {[
                'Flow',
                'Nym median',
                'Nym runs',
                'Direct median',
                'Direct runs',
                'Verified sample',
                'Browser runs',
              ].map((label) => (
                <th key={label}>{label}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {data.latency.map((r) => (
              <tr key={r.id}>
                <td>{r.flow}</td>
                <td className="mint">{r.mixnetMedianMs}</td>
                <td>{r.mixnetRunsMs.join(', ')}</td>
                <td>{r.directMedianMs}</td>
                <td>{r.directRunsMs.join(', ')}</td>
                <td>{r.sample}</td>
                <td>{audit.timings[r.id]?.join(', ') ?? '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <h3>
        <BookOpen />
        05　Threat model
      </h3>
      {threats.map(([title, body]) => (
        <p key={title}>
          <strong>{title}</strong>
          <br />
          {body}
        </p>
      ))}
    </article>
  )
}
