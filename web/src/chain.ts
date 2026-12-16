import { createPublicClient, http, isAddress, formatEther, formatUnits, parseAbi, type Address } from 'viem'
import { bsc, bscTestnet } from 'viem/chains'
import { RPC, PRICE, DEAD, USDC, type Chain } from './config.ts'
import { boundedMixFetch, PublicError } from './runtime.ts'

export function client(chain: Chain) {
  const rpcUrl = RPC[chain]
  return createPublicClient({
    chain: chain === 97 ? bscTestnet : bsc,
    cacheTime: 0,
    ccipRead: false,
    transport: http(rpcUrl, {
      fetchFn: boundedMixFetch,
      timeout: 60_000,
      retryCount: 0,
      methods:
        chain === 56
          ? { include: ['eth_blockNumber', 'eth_getBalance', 'eth_getTransactionCount', 'eth_call'] }
          : undefined,
    }),
  })
}
export function addressOf(value: string): Address {
  if (!isAddress(value)) throw new PublicError('Enter a valid 20-byte address. Check mixed-case checksums.')
  return value
}
const abi = parseAbi([
  'function totalSupply() view returns (uint256)',
  'function decimals() view returns (uint8)',
  'function symbol() view returns (string)',
])
export async function inspect(chain: Chain, address: Address) {
  const rpc = client(chain)
  const contract = { abi, address }
  const [block, balance, nonce] = await Promise.all([
    rpc.getBlockNumber(),
    rpc.getBalance({ address }),
    rpc.getTransactionCount({ address }),
  ])
  const [supply, decimals, symbol] = await Promise.allSettled([
    rpc.readContract({ ...contract, functionName: 'totalSupply' }),
    rpc.readContract({ ...contract, functionName: 'decimals' }),
    rpc.readContract({ ...contract, functionName: 'symbol' }),
  ])
  return {
    Block: block.toLocaleString('en-US'),
    Balance: formatEther(balance) + (chain === 97 ? ' tBNB' : ' BNB'),
    Nonce: String(nonce),
    'Total supply':
      supply.status === 'fulfilled' && decimals.status === 'fulfilled'
        ? formatUnits(supply.value, decimals.value)
        : 'Unavailable',
    Decimals: decimals.status === 'fulfilled' ? String(decimals.value) : 'Unavailable',
    Symbol: symbol.status === 'fulfilled' ? symbol.value : 'Unavailable',
  }
}
export async function price() {
  const response = await boundedMixFetch(PRICE, { signal: AbortSignal.timeout(60_000) })
  if (!response.ok) throw new PublicError('DeFiLlama unavailable.')
  const value = (await response.json())?.coins?.['coingecko:binancecoin']?.price
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0)
    throw new PublicError('No valid BNB/USD quote.')
  return value
}
export async function research(address: Address, step: (index: number) => void) {
  step(1)
  const usd = await price()
  step(2)
  const rpc = client(97)
  const [block, gas, code] = await Promise.all([
    rpc.getBlockNumber(),
    rpc.getGasPrice(),
    rpc.getCode({ address }),
  ])
  step(3)
  const bytes = code ? (code.length - 2) / 2 : 0
  return {
    'BNB / USD': '$' + usd.toFixed(2),
    Block: block.toLocaleString('en-US'),
    'Gas price': formatUnits(gas, 9) + ' gwei',
    '21,000 gas · USD equivalent': '$' + (Number(formatEther(gas * 21000n)) * usd).toFixed(6),
    Bytecode: bytes + ' bytes',
    'Risk signal': bytes
      ? 'Executable code present. Contract behavior and permissions are unverified.'
      : 'No runtime code returned. Verify the address and network.',
  }
}
export function benchmarkCalls() {
  const rpc = client(97)
  return [
    () => rpc.getBlockNumber(),
    () => rpc.getBalance({ address: DEAD }),
    () => rpc.readContract({ abi, address: USDC, functionName: 'totalSupply' }),
    async () => {
      if (!(await rpc.getCode({ address: USDC })))
        throw new PublicError('No testnet contract code returned.')
    },
    price,
  ]
}
