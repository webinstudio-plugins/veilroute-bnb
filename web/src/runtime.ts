import { useSyncExternalStore } from 'react'
import { ECHOS, PRICE, RPC, startup, routedHosts } from './config.ts'
import { installLeakGuard, matchesPolicy, BlockedRequest } from './guard.ts'
import { semaphore } from './queue.ts'
declare const __CSP__: string

type Status = 'idle' | 'connecting' | 'ready' | 'failed' | 'closed' | 'closing'
type Entry = { id: number; time: string; tag: string; text: string; tone: string }
export const expectedCSP = __CSP__
const initial = {
  status: 'idle' as Status,
  packet: 0,
  active: 0,
  destination: '',
  blocked: 0,
  cspBlocks: 0,
  guardReady: false,
  observedLeaks: 0,
  logs: [] as Entry[],
  audit: [] as Entry[],
  header: '',
  checked: false,
  setupMs: 0,
  fetchTest: false,
  xhrTest: false,
  cspTest: false,
  busy: '',
  error: '',
}
let state = initial
const listeners = new Set<() => void>()
const subscribe = (fn: () => void) => {
  listeners.add(fn)
  return () => {
    listeners.delete(fn)
  }
}
export function useRuntime() {
  return useSyncExternalStore(subscribe, () => state)
}
export function update(patch: Partial<typeof initial>) {
  state = { ...state, ...patch }
  listeners.forEach((fn) => fn())
}
let sequence = 0
export function log(tag: string, text: string, tone = 'mint', security = false) {
  const entry = { id: ++sequence, time: new Date().toISOString().slice(11, 23), tag, text, tone }
  update({
    logs: [...state.logs.slice(-199), entry],
    audit: security ? [...state.audit.slice(-199), entry] : state.audit,
  })
}
export function clearStream() {
  update({ logs: [] })
}
export function run(label: string, task: () => Promise<void>) {
  if (state.busy) return
  update({ busy: label, error: '' })
  return task()
    .catch((error: unknown) => {
      // Never print raw viem errors. They can contain signed payloads or RPC parameters.
      const message =
        error instanceof PublicError
          ? error.message
          : state.status === 'failed'
            ? 'Tunnel unavailable. Retry or reload to start a fresh session.'
            : label + ' failed. Check the network, inputs and testnet funds. No direct fallback was used.'
      log('ERROR', message, 'red')
      update({ error: message })
    })
    .finally(() => update({ busy: '' }))
}
export class PublicError extends Error {}
export function headerMatches() {
  return matchesPolicy(state.header, expectedCSP)
}

export async function inspectHeaders() {
  try {
    const response = await fetch(location.href, { method: 'HEAD', cache: 'no-store', redirect: 'error' })
    if (!response.ok) throw new Error()
    update({ header: response.headers.get('content-security-policy') ?? '', checked: true })
    log(
      'CSP',
      headerMatches()
        ? 'HTTP policy matches · connect-src restricted'
        : state.header
          ? 'HTTP policy differs from build'
          : 'No HTTP CSP found · JS guard only',
      headerMatches() ? 'mint' : 'amber',
      true,
    )
  } catch {
    update({ header: '', checked: true })
    log('CSP', 'HTTP policy could not be verified', 'amber', true)
  }
}
const probe = 'https://veilroute.invalid'
export function start() {
  const intact = installLeakGuard(window, (via, host, blocked) => {
    update(blocked ? { blocked: state.blocked + 1 } : { observedLeaks: state.observedLeaks + 1 })
    log(blocked ? 'BLOCK' : 'LEAK', via + ' · ' + host, 'red', true)
  })
  update({ guardReady: intact() })
  window.setInterval(() => {
    if (!intact() && state.guardReady) {
      update({ guardReady: false })
      log('GUARD', 'Guard hooks changed · reload to restore protection', 'red', true)
    }
  }, 2000)
  console.info('[VeilRoute] Startup audit', startup)
  log('INIT', 'VeilRoute BNB initialized', 'slate', true)
  log('GUARD', 'Leak Guard installed · fail-closed', 'mint', true)
  log(
    'ROUTE',
    startup.routedHosts.length + ' protected hosts · max concurrency ' + startup.maxConcurrent,
    'mint',
    true,
  )
  const now = new Date().toISOString().slice(11, 23)
  update({
    audit: [
      ...state.audit,
      { id: ++sequence, time: now, tag: 'CONFIG', tone: 'mint', text: JSON.stringify(startup) },
    ],
  })
  log('NYM', 'Tunnel on standby · awaiting connection', 'slate', true)
  document.addEventListener('securitypolicyviolation', (event) => {
    const enforced = event.disposition === 'enforce'
    let origin = ''
    try {
      origin = new URL(event.blockedURI).origin
    } catch {
      origin = 'local resource'
    }
    if (event.isTrusted && enforced && event.effectiveDirective === 'connect-src') {
      update({
        cspBlocks: state.cspBlocks + 1,
        cspTest: state.cspTest || (origin === probe && matchesPolicy(event.originalPolicy, expectedCSP)),
      })
    }
    log(
      'CSP',
      (enforced ? 'Blocked ' : 'Report only ') + event.effectiveDirective + ' · ' + origin,
      enforced ? 'red' : 'amber',
      true,
    )
  })
  void inspectHeaders()
}

// Check the installed guard before any transport can dispatch. XHR never calls send.
export async function checkGuard(via: 'fetch' | 'XHR') {
  update(via === 'fetch' ? { fetchTest: false } : { xhrTest: false })
  try {
    if (via === 'fetch') await fetch(RPC[97], { signal: AbortSignal.abort() })
    else new XMLHttpRequest().open('GET', PRICE)
  } catch (e) {
    if (e instanceof BlockedRequest) {
      update(via === 'fetch' ? { fetchTest: true } : { xhrTest: true })
      return
    }
  }
  throw new PublicError('Guard assertion failed. No request was sent.')
}
export async function checkCSP() {
  update({ cspTest: false })
  await inspectHeaders()
  if (!headerMatches())
    throw new PublicError(
      'Expected HTTP policy absent. Probe skipped. Use the production preview or Pages.',
    )
  try {
    await fetch(probe, {
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      signal: AbortSignal.timeout(3000),
    })
  } catch {
    /* Only an enforced CSP event counts. */
  }
  await new Promise((resolve) => setTimeout(resolve, 500))
  if (!state.cspTest) throw new PublicError('No matching enforced connect-src event. CSP test unconfirmed.')
}

type Sdk = typeof import('@nymproject/mix-fetch')
let tunnelPromise: Promise<Sdk> | undefined
let monitor: number | undefined
function failed() {
  window.clearInterval(monitor)
  tunnelPromise = undefined
  update({ status: 'failed' })
  log('NYM', 'Tunnel unavailable · direct fallback disabled', 'red', true)
}
export function ensureTunnel(): Promise<Sdk> {
  if (state.status === 'closed' || state.status === 'closing')
    return Promise.reject(new PublicError('Reload to reconnect. This clears in-memory keys.'))
  if (!tunnelPromise) {
    const start = performance.now()
    update({ status: 'connecting', setupMs: 0 })
    log('NYM', 'Loading smolmix WASM · topology → gateway → IPR', 'amber')
    tunnelPromise = import('@nymproject/mix-fetch')
      .then(async (sdk) => {
        await sdk.setupMixTunnel({ connectTimeoutMs: 30_000, dnsTimeoutMs: 20_000 })
        if ((await sdk.getTunnelState()).state !== 'ready') throw new Error('Tunnel not ready')
        const setupMs = Math.round(performance.now() - start)
        update({ status: 'ready', setupMs })
        log('NYM', '3-hop Sphinx ready · ' + setupMs + ' ms', 'mint', true)
        monitor = window.setInterval(async () => {
          try {
            const status = await sdk.getTunnelState()
            if (state.status === 'ready' && status.state !== 'ready') failed()
          } catch {
            if (state.status === 'ready') failed()
          }
        }, 5000)
        return sdk
      })
      .catch((e) => {
        failed()
        throw e
      })
  }
  return tunnelPromise
}
export async function disconnect() {
  if (!tunnelPromise || state.active) return
  window.clearInterval(monitor)
  update({ status: 'closing' })
  try {
    await (await tunnelPromise).disconnectMixTunnel()
  } catch {
    throw new PublicError('Teardown unconfirmed. Reload to end the session.')
  } finally {
    update({ status: 'closed' })
    log('NYM', 'Session closed · reload to reconnect', 'slate', true)
  }
}

const schedule = semaphore()
export const boundedMixFetch: typeof fetch = async (input, init) => {
  const url = new URL(input instanceof Request ? input.url : String(input))
  const host = url.hostname
  if (url.protocol !== 'https:' || (!routedHosts.includes(host) && !ECHOS.includes(url.origin)))
    throw new PublicError('Unsupported mixnet destination.')
  const sdk = await ensureTunnel()
  return schedule(async () => {
    init?.signal?.throwIfAborted()
    if (state.status !== 'ready') throw new PublicError('Tunnel is offline.')
    const method =
      typeof init?.body === 'string'
        ? JSON.parse(init.body).method
        : host === 'coins.llama.fi'
          ? 'BNB/USD'
          : 'IP echo'
    const id = state.packet + 1
    const start = performance.now()
    update({ packet: id, destination: host, active: state.active + 1 })
    log('TX', '#' + id + ' ' + method + ' → ' + host)
    log('PATH', 'WASM → WSS → L1 → L2 → L3 → IPR', 'slate')
    try {
      const res = await sdk.mixFetch(input, init)
      const elapsed = Math.round(performance.now() - start)
      log(
        'RX',
        '#' + id + ' ' + method + ' · HTTP ' + res.status + ' · ' + elapsed + ' ms',
        res.ok ? 'mint' : 'red',
      )
      return res
    } catch (e) {
      log('DROP', '#' + id + ' ' + method + ' · ' + Math.round(performance.now() - start) + ' ms', 'red')
      throw e
    } finally {
      update({ active: state.active - 1 })
    }
  })
}
