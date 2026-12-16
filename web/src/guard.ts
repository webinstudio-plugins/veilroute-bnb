import { FAIL_CLOSED, routedHosts } from './config.ts'

export class BlockedRequest extends Error {}
export type GuardScope = Pick<typeof globalThis, 'fetch' | 'XMLHttpRequest'> & {
  location: { href: string }
}
export function installLeakGuard(
  scope: GuardScope,
  record: (via: string, host: string, blocked: boolean) => void,
) {
  function check(via: string, input: RequestInfo | URL) {
    const url = new URL(input instanceof Request ? input.url : String(input), scope.location.href)
    const host = url.hostname.replace(/\.+$/, '')
    if (routedHosts.some((h) => host === h || host.endsWith('.' + h))) {
      record(via, host, FAIL_CLOSED)
      if (FAIL_CLOSED) throw new BlockedRequest('Direct ' + via + ' blocked for ' + host)
    }
    return input instanceof Request ? input : url.href
  }
  const nativeFetch = scope.fetch.bind(scope)
  const guardedFetch: typeof fetch = async (input, init) => nativeFetch(check('fetch', input), init)
  scope.fetch = guardedFetch
  const proto = scope.XMLHttpRequest.prototype
  const original = proto.open
  const guardedOpen = function (
    this: XMLHttpRequest,
    method: string,
    url: string | URL,
    ...args: unknown[]
  ) {
    Reflect.apply(original, this, [method, check('XHR', url), ...args])
  }
  proto.open = guardedOpen
  return () => scope.fetch === guardedFetch && proto.open === guardedOpen
}

export function parsePolicy(raw: string) {
  const entries = new Map<string, string[]>()
  for (const item of raw.split(';')) {
    const [key, ...values] = item.trim().split(/\s+/)
    if (key && !entries.has(key.toLowerCase())) entries.set(key.toLowerCase(), values)
  }
  return entries
}

export function matchesPolicy(actual: string, expected: string) {
  const a = parsePolicy(actual)
  const b = parsePolicy(expected)
  return (
    a.size === b.size &&
    b.size > 0 &&
    [...b].every(([key, values]) => a.has(key) && a.get(key)!.sort().join(' ') === values.sort().join(' '))
  )
}
