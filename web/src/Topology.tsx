import { useEffect, useRef, useState } from 'react'
import { gsap } from 'gsap'
import {
  Maximize2,
  Minimize2,
  Network,
  ShieldAlert,
  X,
  Activity,
  Radio,
  Boxes,
  ShieldCheck,
  Server,
  AppWindow,
} from 'lucide-react'
import { useRuntime } from './runtime'
import type { Chain } from './config'
import { baseline } from './report'

export function Bnb({ size = 18 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="currentColor" stroke="none" aria-hidden>
      <path d="M16 0 26 10 22 14 16 8 10 14 6 10ZM4 12 8 16 4 20 0 16ZM16 12 20 16 16 20 12 16ZM28 12 32 16 28 20 24 16ZM16 32 6 22 10 18 16 24 22 18 26 22Z" />
    </svg>
  )
}
const desktop = [86, 256, 433, 610, 787, 964, 1134].map((x) => [x, 86])
const mobile = [
  [82, 39],
  [280, 39],
  [310, 151],
  [180, 151],
  [50, 151],
  [82, 263],
  [280, 263],
]
const details = [
  'The local WASM worker builds Sphinx packets. RPC calls use viem with bounded mixFetch.',
  'A secure WebSocket carries encrypted packets. The entry gateway sees your source IP.',
  'The first mix processes one layer of Sphinx encryption and forwards the packet.',
  'The second mix adds randomized delay to reduce timing correlation.',
  'The third mix forwards the packet toward the exit. Cover traffic stays enabled.',
  'The IP packet router forwards the connection. Destination servers see the Nym exit IP.',
  'HTTPS protects data in transit. The destination still sees request contents and timing.',
]
function Cube() {
  return (
    <g fill="none" strokeLinejoin="round">
      {[37, 45].map((r) => (
        <path
          key={r}
          d={`M0 ${-r} ${r * 0.88} ${-r / 2} ${r * 0.88} ${r / 2} 0 ${r} ${-r * 0.88} ${r / 2} ${-r * 0.88} ${-r / 2}Z`}
          stroke="#4ae4b0"
          strokeOpacity=".28"
          strokeDasharray="2 4"
        />
      ))}
      <path
        d="M0 -32 28 -16 28 16 0 32 -28 16 -28 -16Z"
        fill="#08241f"
        stroke="#23daa4"
        strokeWidth="1.4"
      />
      <path d="M0 -32 28 -16 0 0 -28 -16Z" fill="url(#lid)" />
      <path d="M-28 -16 0 0 0 32 -28 16Z" fill="#10503f" />
      <g stroke="#2fd7a5" strokeWidth=".75" opacity=".63">
        {[1, 2, 3].map((n) => (
          <g key={n}>
            <path
              d={`M-28 ${n * 8 - 16} l28 16 28 -16 M${-28 + n * 7} ${-16 + n * 4}v32 M${28 - n * 7} ${-16 + n * 4}v32`}
            />
            <path d={`M${-28 + n * 7} ${-16 - n * 4}l28 16 M${28 - n * 7} ${-16 - n * 4}l-28 16`} />
          </g>
        ))}
      </g>
      <path d="M-28 -16 0 0 28 -16 M0 0V32" stroke="#85ffdb" strokeWidth="1.5" />
      <path d="M0 -9 8 -4 8 5 0 10 -8 5 -8 -4Z" fill="#12e2a0" filter="url(#glow)" />
      {[
        [0, 0],
        [-28, -16],
        [0, -32],
        [28, -16],
        [28, 16],
        [-28, 16],
        [0, 32],
      ].map(([x, y]) => (
        <circle key={x + ':' + y} cx={x} cy={y} r={x || y ? 1.9 : 3.4} fill="#a4ffe1" />
      ))}
    </g>
  )
}
function Glyph({ i, external }: { i: number; external: boolean }) {
  if (i > 1 && i < 5) return <Cube />
  const color = i === 6 ? '#F0B90B' : i === 0 ? '#c7d3e2' : '#34d4a3'
  const hex = 'M0 -31 27 -15.5 27 15.5 0 31 -27 15.5 -27 -15.5Z'
  const Icon = i === 0 ? AppWindow : i === 1 ? Radio : i === 5 ? Server : external ? Activity : Bnb
  return (
    <g color={color} stroke={color} fill="none" strokeWidth="1.5">
      {i === 0 ? (
        <rect width="62" height="56" x="-31" y="-28" rx="12" fill="#131c25" stroke="#435061" />
      ) : i === 6 ? (
        <>
          <circle r="36" strokeDasharray="2 5" strokeOpacity=".6" />
          <circle r="29" fill="#231e10" />
        </>
      ) : (
        <>
          <path d={hex} transform="scale(1.22)" strokeWidth="1" strokeOpacity=".34" />
          <path d={hex} fill="#0c211f" />
        </>
      )}
      <g transform="translate(-16 -16)">
        <Icon size={32} strokeWidth={1.6} />
      </g>
    </g>
  )
}
function Wire({ from, to, index }: { from: number[]; to: number[]; index: number }) {
  const [x, y] = from,
    [a, b] = to,
    dx = a - x,
    dy = b - y
  const path = (n: number) =>
    `M${x} ${y} C${x + dx * 0.33 + (dy ? n : 0)} ${y + dy * 0.33 + (dy ? 0 : n)} ${x + dx * 0.67 - (dy ? n : 0)} ${y + dy * 0.67 - (dy ? 0 : n)} ${a} ${b}`
  const color = index === 5 ? '#deb340' : '#32dfac'
  return (
    <g fill="none" stroke={color}>
      {index > 0 &&
        index < 5 &&
        [-7, -6, -5, -4, -3, -2, -1, 1, 2, 3, 4, 5, 6, 7].map((n) => (
          <path key={n} d={path(n * (dy ? 4 : 13))} strokeWidth=".8" opacity={0.31 - Math.abs(n) * 0.025} />
        ))}
      <path d={path(0)} strokeOpacity=".35" />
      <path d={path(0)} strokeDasharray="3 6" opacity=".8" />
      <g
        transform={`translate(${(a + x) / 2} ${(y + b) / 2}) rotate(${(Math.atan2(dy, dx) * 180) / Math.PI})`}
      >
        <path d="M-3 -4 2 0 -3 4" strokeWidth="1.8" />
      </g>
      {index > 0 &&
        index < 5 &&
        !dy &&
        [-1, 1].map((sign, k) => (
          <circle
            key={k}
            fill={color}
            cx={x + dx * (k ? 0.28 : 0.72)}
            cy={y + sign * (index % 2 ? 16 : 22)}
            r="1.5"
          />
        ))}
    </g>
  )
}
function Diagram({ chain }: { chain: Chain }) {
  const { packet, blocked, cspBlocks, destination, active } = useRuntime()
  const [compact, setCompact] = useState(() => matchMedia('(max-width: 720px)').matches)
  const [detail, setDetail] = useState(-1)
  const svg = useRef<SVGSVGElement>(null)
  const barrier = useRef<HTMLDivElement>(null)
  const positions = compact ? mobile : desktop
  const external = !!active && !!destination && !destination.includes('bnbchain.org')
  const names = [
    'Browser',
    'Entry gateway',
    'Mix layer 1',
    'Mix layer 2',
    'Mix layer 3',
    'IPR exit',
    external
      ? destination === 'coins.llama.fi'
        ? 'DeFiLlama'
        : 'IP echo'
      : chain === 97
        ? 'BSC Testnet'
        : 'BNB Mainnet',
  ]
  const subtitles = [
    'WASM',
    'WSS',
    'SPHINX',
    'SPHINX',
    'SPHINX',
    'NYM',
    external ? 'HTTPS' : 'CHAIN ' + chain,
  ]
  useEffect(() => {
    const media = matchMedia('(max-width: 720px)')
    const change = () => setCompact(media.matches)
    media.addEventListener('change', change)
    return () => media.removeEventListener('change', change)
  }, [])
  useEffect(() => {
    if (!packet || matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const ctx = gsap.context(() => {
      const timeline = gsap.timeline()
      const nodes = svg.current!.querySelectorAll('.aura')
      positions.forEach(([x, y], i) => {
        timeline
          .to('.packet', { x, y, duration: i ? 0.21 : 0, ease: 'none' }, Math.max(0, (i - 1) * 0.21))
          .fromTo(
            nodes[i],
            { opacity: 1 },
            { opacity: 0, duration: 0.55, immediateRender: false },
            i * 0.21,
          )
      })
      timeline.to('.packet', { opacity: 0, duration: 0.15 })
    }, svg)
    return () => ctx.revert()
  }, [packet, positions])
  useEffect(() => {
    if (blocked + cspBlocks === 0) return
    const tl = gsap.timeline()
    tl.set(barrier.current, { opacity: 1 }).to(barrier.current, {
      opacity: 0,
      duration: matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 0.5,
      delay: 1.4,
    })
    return () => {
      tl.kill()
    }
  }, [blocked, cspBlocks])
  return (
    <div className="diagram">
      <svg
        ref={svg}
        className="map"
        viewBox={compact ? '0 0 360 348' : '0 0 1220 184'}
        aria-label="Interactive illustration of Nym routing stages"
      >
        <defs>
          <linearGradient id="lid" x2="0" y2="1">
            <stop stopColor="#115444" />
            <stop offset="1" stopColor="#159f78" />
          </linearGradient>
          <radialGradient id="halo">
            <stop stopColor="#0edfa4" stopOpacity=".19" />
            <stop offset="1" stopColor="#0edfa4" stopOpacity="0" />
          </radialGradient>
          <filter id="glow" x="-100%" y="-100%" width="300%" height="300%">
            <feGaussianBlur stdDeviation="5" />
          </filter>
        </defs>
        {positions.slice(1).map((to, i) => (
          <Wire key={i} from={positions[i]} to={to} index={i} />
        ))}
        {!compact && (
          <g stroke="#33c799" fill="none" opacity=".8">
            <path d="M380 32V20H515M705 20H840V32" strokeDasharray="3 4" />
            <text
              x={610}
              y={24}
              textAnchor="middle"
              fill="#60e7ba"
              stroke="none"
              className="mono"
              fontSize="11"
              letterSpacing="2"
            >
              3-HOP SPHINX
            </text>
          </g>
        )}
        {positions.map(([x, y], i) => (
          <g
            key={i}
            transform={`translate(${x} ${y})`}
            className="stage"
            role="button"
            tabIndex={0}
            aria-label={names[i] + ' details'}
            aria-pressed={detail === i}
            onClick={() => setDetail(detail === i ? -1 : i)}
            onKeyDown={(e) => {
              if (['Enter', ' '].includes(e.key)) {
                e.preventDefault()
                setDetail(detail === i ? -1 : i)
              }
            }}
          >
            <circle r={compact ? 43 : 64} fill="url(#halo)" opacity={i === 0 || i === 6 ? 0 : 1} />
            <circle r="41" className="aura" opacity="0" stroke="#70ffca" fill="#13cd9144" />
            <g transform={compact ? 'scale(.78)' : undefined}>
              <Glyph i={i} external={external} />
            </g>
            <text
              y={compact ? 49 : 59}
              textAnchor="middle"
              fontSize={compact ? 12 : 15}
              fontWeight="600"
              fill={i === 6 ? '#f0b90b' : '#edf4f5'}
            >
              {names[i]}
            </text>
            <text
              y={compact ? 64 : 78}
              textAnchor="middle"
              fontSize={compact ? 9 : 11}
              className="mono"
              letterSpacing="1.4"
              fill="#96a5b6"
            >
              {subtitles[i]}
            </text>
          </g>
        ))}
        <g className="packet" transform="translate(-50 -50)">
          <circle r="12" fill="#24edb2" filter="url(#glow)" />
          <circle r="4" fill="white" />
        </g>
      </svg>
      {detail >= 0 && (
        <div className="detail">
          <b>{names[detail]}</b> {details[detail]}{' '}
          <button className="icon" aria-label="Close details" onClick={() => setDetail(-1)}>
            <X />
          </button>
        </div>
      )}
      <div className="barrier" ref={barrier}>
        <ShieldAlert /> Direct connection blocked
      </div>
    </div>
  )
}
export function Topology({ chain, onAudit }: { chain: Chain; onAudit: () => void }) {
  const [expanded, setExpanded] = useState(false)
  const { status, active } = useRuntime()
  const ready = status === 'ready'
  useEffect(() => {
    const close = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setExpanded(false)
    }
    window.addEventListener('keydown', close)
    return () => window.removeEventListener('keydown', close)
  }, [])
  return (
    <section className={'panel topology ' + (expanded ? 'expanded' : '')}>
      <div className="panel-head flex items-center justify-between">
        <h2>
          <Network className="mint" />
          Packet topology
        </h2>
        <div className="flex items-center gap-4">
          {active > 0 && <span className="tiny mint wide">{active} IN FLIGHT</span>}
          <span className="cover">
            <span className={'dot ' + (ready ? 'mint' : '')} /> Cover traffic{' '}
            <strong className={ready ? 'mint' : ''}>
              {ready ? 'Active' : 'Enabled'} <span className="wide">(Loopix Poisson)</span>
            </strong>
          </span>
          <button
            className="icon"
            aria-label={expanded ? 'Collapse topology' : 'Expand topology'}
            onClick={() => setExpanded(!expanded)}
          >
            {expanded ? <Minimize2 /> : <Maximize2 />}
          </button>
        </div>
      </div>
      <Diagram chain={chain} />
      <button
        className="baseline"
        onClick={() => {
          setExpanded(false)
          onAudit()
        }}
        title="Open the verified latency benchmarks"
      >
        <span className="baseline-label">
          <Boxes /> Node v24 baseline
        </span>
        <span>
          <Radio />
          Tunnel setup <b>{baseline.tunnelSetupMs.toLocaleString('en-US')} ms</b>
        </span>
        <span>
          <Activity />
          Cold first call <b>{baseline.coldFirstRequestMs.toLocaleString('en-US')} ms</b>
        </span>
        <span>
          <Server />
          Warm block <b>{baseline.latency[0].mixnetMedianMs} ms</b>
        </span>
        <span>
          <ShieldCheck />
          Bypass check <b className="mint">{baseline.bypassCheck.result}</b>
        </span>
      </button>
    </section>
  )
}
