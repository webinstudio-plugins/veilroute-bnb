import { test } from 'node:test'
import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'
import { encodeAbiParameters, parseTransaction } from 'viem'
import { RPC, USDC, PRICE } from '../src/config.ts'

// Replace only the SDK boundary. Exercise real viem transport, ABI decoding,
// type-2 signing, signature recovery and raw RPC serialization without a network.
globalThis.__CSP__ = ''
globalThis.window = globalThis
const setup = [],
  requests = []
let retries = 1
const results = {
  eth_chainId: '0x61',
  eth_getBalance: '0xde0b6b3a7640000',
  eth_getTransactionCount: '0x0',
  eth_blockNumber: '0xff',
  eth_getCode: '0x1234',
  eth_estimateGas: '0x5208',
  eth_gasPrice: '0x3b9aca00',
  eth_sendRawTransaction: '0x' + 'ab'.repeat(32),
}
globalThis.fakeNym = {
  async setupMixTunnel(options) {
    setup.push(options)
    if (retries-- > 0) throw new Error('temporary failure')
  },
  async disconnectMixTunnel() {},
  async getTunnelState() {
    return { state: 'ready' }
  },
  async mixFetch(url, init) {
    if (String(url) === PRICE) {
      requests.push({ url, method: 'oracle' })
      return Response.json({ coins: { 'coingecko:binancecoin': { price: 500 } } })
    }
    const { id, method, params } = JSON.parse(init.body)
    requests.push({ url, method, params })
    let result = results[method]
    if (method === 'eth_call') {
      const [type, value] = {
        '0x18160ddd': ['uint256', 123000000n],
        '0x313ce567': ['uint8', 6],
        '0x95d89b41': ['string', 'USDC'],
      }[params[0].data]
      result = encodeAbiParameters([{ type }], [value])
    }
    assert(result, 'unexpected method ' + method)
    return Response.json({ id, jsonrpc: '2.0', result })
  },
}
const mock =
  'data:text/javascript,' +
  encodeURIComponent(
    'export const {mixFetch,setupMixTunnel,disconnectMixTunnel,getTunnelState}=globalThis.fakeNym',
  )
registerHooks({
  resolve(specifier, context, next) {
    return specifier === '@nymproject/mix-fetch'
      ? { url: mock, shortCircuit: true }
      : next(specifier, context)
  },
})
const { ensureTunnel, disconnect } = await import('../src/runtime.ts')
const { inspect, research, benchmarkCalls, client } = await import('../src/chain.ts')
const { generate, signTransfer, broadcast } = await import('../src/signer.ts')
test('end-to-end app flows with an in-memory mixnet transport', async (t) => {
  t.after(async () => {
    await disconnect()
  })
  t.mock.method(globalThis, 'fetch', () => {
    throw new Error('unexpected direct fetch')
  })
  const first = ensureTunnel()
  assert.equal(ensureTunnel(), first)
  await assert.rejects(first, /temporary failure/)
  await Promise.all([ensureTunnel(), ensureTunnel()])
  assert.equal(setup.length, 2)
  assert.deepEqual(setup[1], { connectTimeoutMs: 30000, dnsTimeoutMs: 20000 })
  const data = await inspect(56, USDC)
  assert.equal(data.Balance, '1 BNB')
  assert.equal(data['Total supply'], '123')
  assert.equal(data.Symbol, 'USDC')
  await assert.rejects(client(56).request({ method: 'eth_sendRawTransaction', params: ['0x'] }))
  assert.equal(requests.length, 6)
  assert(requests.every((r) => r.url === new URL(RPC[56]).href))
  requests.length = 0
  const steps = []
  const summary = await research(USDC, (n) => steps.push(n))
  assert.deepEqual(steps, [1, 2, 3])
  assert.equal(requests[0].method, 'oracle')
  assert.equal(summary.Bytecode, '2 bytes')
  assert.equal(summary['21,000 gas · USD equivalent'], '$0.010500')
  for (const call of benchmarkCalls()) await call()
  const signer = generate()
  const tx = await signTransfer(signer, signer.address, '0')
  assert(tx.raw.startsWith('0x02'))
  assert.equal(parseTransaction(tx.raw).chainId, 97)
  assert(requests.some((r) => r.method === 'eth_estimateGas'))
  assert(!requests.some((r) => r.method === 'eth_sendRawTransaction'))
  await broadcast(tx.raw)
  assert.equal(requests.at(-1).method, 'eth_sendRawTransaction')
  assert.equal(requests.at(-1).params[0], tx.raw)
  assert(requests.every((r) => r.url === new URL(RPC[97]).href || r.url === PRICE))
  const foreign = await signer.sign({
    type: 'eip1559',
    chainId: 56,
    nonce: 0,
    to: signer.address,
    value: 0n,
    gas: 21000n,
    maxFeePerGas: 1n,
    maxPriorityFeePerGas: 1n,
  })
  assert.throws(() => broadcast(foreign), /Only testnet/)
  assert.equal(globalThis.fetch.mock.callCount(), 0)
})
