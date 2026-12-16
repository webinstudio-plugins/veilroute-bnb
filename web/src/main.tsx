import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { gsap } from 'gsap'
import {
  LayoutDashboard,
  ShieldCheck,
  Activity,
  FileText,
  Power,
  ChevronDown,
  LoaderCircle,
  RadioTower,
  X,
  Signal,
  RefreshCw,
} from 'lucide-react'
import { start, run, useRuntime, update, ensureTunnel, disconnect, headerMatches } from './runtime'
import type { Chain } from './config'
import type { BrowserAudit, Proof } from './report'
import { Bnb, Topology } from './Topology'
import { Wallet } from './Wallet'
import { Security, ProofPanel, Report } from './Audit'
import './style.css'

const tabs = ['Private workspace', 'Leak Guard', 'IP & latency', 'Routing report']
function Clock() {
  const [now, tick] = useState(new Date())
  useEffect(() => {
    const id = setInterval(() => tick(new Date()), 1000)
    return () => clearInterval(id)
  }, [])
  return (
    <span className="clock tiny">
      <Signal className="mint" />
      {now.toISOString().slice(11, 19)} UTC
    </span>
  )
}
function App() {
  const [tab, setTab] = useState(0)
  const [chain, setChain] = useState<Chain>(97)
  const [proof, setProof] = useState<Proof>({})
  const [timings, setTimes] = useState<BrowserAudit['timings']>({})
  const r = useRuntime()
  const { status, busy, error } = r
  const connected = status === 'ready'
  const stage = useRef<HTMLDivElement>(null)
  const audit: BrowserAudit = {
    proof,
    timings,
    headerMatch: headerMatches(),
    setupMs: r.setupMs,
    blocked: r.blocked,
    cspBlocks: r.cspBlocks,
    fetchTest: r.fetchTest,
    xhrTest: r.xhrTest,
    cspTest: r.cspTest,
  }
  const states = {
    idle: 'Idle / Standby',
    connecting: 'Bootstrapping topology…',
    ready: 'Mixnet connected · 3-hop Sphinx active',
    failed: 'Failed · Retry',
    closed: 'Disconnected',
    closing: 'Disconnecting…',
  }
  const message =
    status === 'connecting'
      ? 'Fetching Nym topology from validator.nymtech.net → Connecting to entry gateway → Handshaking IPR exit → Executing via 3-hop Sphinx…'
      : status === 'closed'
        ? 'Reload to reconnect. Reloading permanently clears local burner keys.'
        : busy
          ? busy + ' in progress' + (r.active ? ' · Executing via 3-hop Sphinx…' : '…')
          : ''
  function navigate(i: number) {
    setTab(i)
    window.scrollTo({ top: 0 })
  }
  useLayoutEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const ctx = gsap.context(() => {
      gsap.from('.telemetry, .nav, .topology, .baseline span', {
        opacity: 0,
        y: 6,
        stagger: 0.045,
        duration: 0.35,
        ease: 'power2.out',
        clearProps: 'transform,opacity',
      })
    })
    return () => ctx.revert()
  }, [])
  useLayoutEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const motion = gsap.fromTo(
      stage.current,
      { opacity: 0.4, y: 7 },
      { y: 0, opacity: 1, duration: 0.24, clearProps: 'transform,opacity' },
    )
    return () => {
      motion.kill()
    }
  }, [tab])
  return (
    <>
      <header>
        <div className="frame telemetry">
          <div className="brand">
            <img src="./mark.svg" alt="" />
            <div>
              <h1>
                VeilRoute <span>BNB</span>
              </h1>
              <small>Nym 3-Hop Sphinx Mixnet · viem · BNB Chain 97 / 56</small>
            </div>
          </div>
          <div className="flags">
            <span
              className={
                'status ' +
                (connected ? 'mint' : status === 'failed' ? 'red' : status === 'connecting' ? 'amber' : '')
              }
            >
              <i className="dot" />
              {states[status]}
            </span>
            <button
              className={'guard ' + (r.guardReady && !r.observedLeaks ? '' : 'red')}
              title="Status covers the page's guarded fetch and XHR calls. View checks and limits."
              onClick={() => navigate(1)}
            >
              <ShieldCheck />
              Leak Guard{' '}
              {r.guardReady ? (
                <>
                  <b>FAIL-CLOSED ON</b> · {r.observedLeaks} Leaks
                </>
              ) : (
                <b>HOOKS CHANGED</b>
              )}
            </button>
          </div>
          <div className="controls">
            <label className="chain">
              <Bnb />
              <select
                aria-label="Chain"
                value={chain}
                disabled={!!busy}
                onChange={(e) => {
                  setChain(Number(e.target.value) as Chain)
                  update({ error: '' })
                }}
              >
                <option value={97}>BSC Testnet (97)</option>
                <option value={56}>BNB Mainnet (56)</option>
              </select>
              <ChevronDown />
            </label>
            <button
              className={'connect ' + (connected ? 'secondary' : 'primary')}
              disabled={!!busy || !!r.active}
              onClick={() => {
                if (status === 'closed') {
                  if (confirm('Reload and permanently clear all in-memory keys?')) location.reload()
                  return
                }
                if (connected) {
                  void run('Disconnect', disconnect)
                  return
                }
                void run('Connect', async () => {
                  await ensureTunnel()
                })
              }}
            >
              {status === 'connecting' ? (
                <LoaderCircle className="spin" />
              ) : status === 'failed' ? (
                <RefreshCw />
              ) : (
                <Power />
              )}
              {connected
                ? 'Disconnect'
                : status === 'closed'
                  ? 'Reload session'
                  : status === 'failed'
                    ? 'Retry connection'
                    : status === 'connecting'
                      ? 'Connecting…'
                      : 'Connect Live Nym Mixnet'}
            </button>
          </div>
        </div>
      </header>
      <main className="frame">
        <div className="nav flex items-center justify-between">
          <nav>
            {[LayoutDashboard, ShieldCheck, Activity, FileText].map((Icon, i) => (
              <button key={i} aria-pressed={tab === i} onClick={() => navigate(i)}>
                <Icon />
                {tabs[i]}
              </button>
            ))}
          </nav>
          <Clock />
        </div>
        {(message || error) && (
          <div className={'notice ' + (error ? 'red' : 'mint')} role="status">
            {busy && <LoaderCircle className="spin" />}
            {error || message}
            {error && (
              <button className="icon" aria-label="Dismiss error" onClick={() => update({ error: '' })}>
                <X />
              </button>
            )}
          </div>
        )}
        <Topology chain={chain} onAudit={() => navigate(2)} />
        <div ref={stage}>
          <div hidden={tab !== 0}>
            <Wallet chain={chain} />
          </div>
          <div hidden={tab !== 1}>
            <Security />
          </div>
          <div hidden={tab !== 2}>
            <ProofPanel audit={audit} setTimes={setTimes} setProof={setProof} chain={chain} />
          </div>
          <div hidden={tab !== 3}>
            <Report audit={audit} />
          </div>
        </div>
        <footer>
          <span>
            <RadioTower /> Nym mix-fetch 3.1.2
          </span>
          <span>Illustrated route · End-to-end request timing · 3 concurrent calls max</span>
        </footer>
      </main>
    </>
  )
}
start()
createRoot(document.getElementById('root')!).render(<App />)
