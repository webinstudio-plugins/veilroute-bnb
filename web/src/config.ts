export type Chain = 97 | 56
export const RPC = {
  97: 'https://bsc-testnet-dataseed.bnbchain.org',
  56: 'https://bsc-dataseed.bnbchain.org',
}
export const PRICE = 'https://coins.llama.fi/prices/current/coingecko:binancecoin'
export const USDC = '0xF468c93b4F9c5Fc72698d0674B7C5c61ceD124DC'
export const DEAD = '0x000000000000000000000000000000000000dEaD'
export const ECHOS = ['https://api.ipify.org', 'https://icanhazip.com', 'https://checkip.amazonaws.com']
export const MAX_CONCURRENT = 3
export const FAIL_CLOSED = true
export const routedHosts = [RPC[97], RPC[56], PRICE].map((url) => new URL(url).hostname)
export const startup = {
  failClosed: FAIL_CLOSED,
  routedHosts,
  clearnetExceptions: [
    'validator.nymtech.net',
    'wss://<entry-gateway>:9001',
    ...ECHOS.map((url) => new URL(url).hostname),
    'fonts.googleapis.com',
    'fonts.gstatic.com',
  ],
  maxConcurrent: MAX_CONCURRENT,
  coverTraffic: 'active',
  pacing: 'Loopix Poisson',
}
