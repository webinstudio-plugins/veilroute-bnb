# Routing Report: VeilRoute BNB (BNB Smart Chain × Nym Mixnet)

- **Generated:** `2026-12-16T02:05:30.397Z`
- **Runtime:** Node `v24.22.1` · `@nymproject/mix-fetch@3.1.2 (@nymproject/mix-tunnel@0.3.7)`
- **Target Network:** BNB Smart Chain Testnet (Chain ID 97)
- **Tunnel Setup Time:** `10627 ms` (Cold first mixnet DNS+TCP+TLS RPC call: `6192 ms`)

## 1. Outbound Flows

| Flow | Destination Host | Route | Reason for Clearnet |
| :--- | :--- | :---: | :--- |
| viem eth_blockNumber (BSC Testnet 97) | `bsc-testnet-dataseed.bnbchain.org` | **mixnet** |  |
| viem eth_getBalance (BSC Testnet 97) | `bsc-testnet-dataseed.bnbchain.org` | **mixnet** |  |
| viem eth_call BEP-20 totalSupply (USDCMock) | `bsc-testnet-dataseed.bnbchain.org` | **mixnet** |  |
| ethers v6 eth_getCode via mixGetUrl (USDCMock) | `bsc-testnet-dataseed.bnbchain.org` | **mixnet** |  |
| DeFiLlama BNB/USD Price Oracle | `coins.llama.fi` | **mixnet** |  |
| Nym topology & exit discovery | `validator.nymtech.net` | **clearnet** | Required tunnel bootstrap: client fetches network topology before sending Sphinx packets. |
| Nym entry gateway WebSocket | `wss://<entry-gateway>:9001` | **clearnet** | Carries Sphinx-encrypted mixnet packets; gateway sees client IP but never sees RPC or oracle destinations. |
| Opt-in Direct Echo IP comparison | `api.ipify.org` | **clearnet** | User-triggered positive proof baseline only; strictly excluded from wallet/agent operational traffic. |

## 2. Source IP Seen by Echo Service (`https://api.ipify.org`)

| Path | Observed IP |
| :--- | :--- |
| **Mixnet (Nym IPR Exit)** | `213.218.160.12` |
| **Direct (Clearnet)** | `203.0.113.7 (redacted per Nym privacy checklist)` |

**Result:** **PASS** — the Nym IPR exit IP and direct client IP differ.

## 3. Bypass Check (Node.js `net.client.socket` + Browser Leak Guard & CSP)

| Host & Phase | New TCP Connections |
| :--- | ---: |
| `validator.nymtech.net:443 (setup)` | 3 |
| `nym-exit.no-node1.oceanus.li:9001 (setup)` | 2 |

**Result:** **PASS** — zero new TCP connections opened to any host outside Nym tunnel bootstrap/gateway during the entire 5-flow BNB Chain execution window.

**Browser Enforcement:** Production Cloudflare Pages deployment serves an HTTP `Content-Security-Policy` header whose `connect-src` directive **explicitly omits** `bsc-testnet-dataseed.bnbchain.org`, `bsc-dataseed.bnbchain.org`, and `coins.llama.fi`, while permitting `wss:`, `https://validator.nymtech.net`, and `worker-src 'self' blob:`. In addition, `installLeakGuard()` wraps `window.fetch` and `XMLHttpRequest.prototype.open` fail-closed at startup.

**Limits:** Node net.client.socket observes new TCP sockets on the main thread (tunnel hosts allowed after setup; reused keep-alive sockets and UDP do not appear). Browser enforcement uses HTTP Content-Security-Policy omitting routed hosts from connect-src plus runtime window.fetch and XMLHttpRequest Leak Guard.

## 4. Latency (Median of 3 Warm Runs)

| Flow | Mixnet Median (ms) | Mixnet Runs (ms) | Direct Median (ms) | Direct Runs (ms) | Sample Verified Result |
| :--- | ---: | :--- | ---: | :--- | :--- |
| viem eth_blockNumber (BSC Testnet 97) | **810** | `901, 632, 810` | 54 | `188, 54, 52` | `148727931` |
| viem eth_getBalance (BSC Testnet 97) | **723** | `614, 723, 755` | 49 | `49, 53, 49` | `56871072825222588976203` |
| viem eth_call BEP-20 totalSupply (USDCMock) | **735** | `735, 970, 628` | 48 | `50, 47, 48` | `11235720000000` |
| ethers v6 eth_getCode via mixGetUrl (USDCMock) | **2250** | `2250, 2532, 1699` | 72 | `187, 60, 72` | `8966 hex chars` |
| DeFiLlama BNB/USD Price Oracle (HTTPS) | **998** | `6213, 537, 998` | 48 | `143, 47, 48` | `$431.16` |

## 5. Threat Model — What the Destination Still Sees

- **Hidden by Nym Mixnet:** The user's real IP address, ISP/geographic correlation across queries, and TCP/TLS metadata linking multiple RPC/oracle requests to one device.
- **Still Visible to Destination:** Request timing patterns, JSON-RPC payloads, and on-chain identifiers inside the payload itself (such as queried wallet addresses or signed transaction senders). Application-layer hygiene (query jitter, separate sessions, burner accounts) remains complementary.
