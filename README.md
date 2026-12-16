# VeilRoute BNB

**Network-Layer Private RPC, Testnet Burner Signer & Research Agent for BNB Smart Chain over the Nym 3-Hop Sphinx Mixnet**

- **Live Production App:** https://veilroute-bnb.pages.dev
- **Live Demo Video Pitch (2:40 · 1080p):** https://youtu.be/lItx2iQOhVo
- **Product Announcement on X:** https://x.com/webinstudio/status/2133034675094638831
- **Full Verified Routing Report:** [ROUTING_REPORT.md](./ROUTING_REPORT.md)
- **Machine-Readable Audit Artifact:** [web/src/data/verified-routing-report.json](./web/src/data/verified-routing-report.json)
- **Nym Mixnet SDK:** `@nymproject/mix-fetch@3.1.2` (`@nymproject/mix-tunnel@0.3.7` · Rust/WASM smolmix + Loopix Poisson cover traffic)
- **Target Networks:** BNB Smart Chain Testnet (Chain ID `97`, full inspect / local burner sign / mixnet broadcast / research agent) & BNB Smart Chain Mainnet (Chain ID `56`, read-only inspect)

![VeilRoute BNB — Live 3-Hop Sphinx Topology & Connected Mixnet Console](./docs/screenshots/01-desktop-hero-topology.png)

---

## Executive Summary (Rubric-Aligned)

Every standard BNB Chain wallet, dApp, or research agent leaks the user's real IP address, ISP, and request correlation metadata directly to RPC providers (`bsc-testnet-dataseed.bnbchain.org`, `bsc-dataseed.bnbchain.org`) and price oracles (`coins.llama.fi`) before a transaction is even signed.

**VeilRoute BNB** closes this metadata leak end-to-end across **both Node.js and the live browser** without proxies, centralized VPNs, or clearnet RPC fallbacks:

1. **Zero-Bypass Verified Routing (`PASS · bypassHosts = 0`):** Independently audited in Node `v24.22.1` via `node:diagnostics_channel` (`net.client.socket`) across 5 live BNB Chain flows (`viem` v2 + `ethers` v6 + DeFiLlama) with **zero** direct TCP sockets outside Nym topology/gateway bootstrap.
2. **Defense-in-Depth Browser Isolation (HTTP CSP + Fail-Closed Leak Guard):** Production Cloudflare Pages serves a strict HTTP `Content-Security-Policy` whose `connect-src` directive **explicitly omits** `bsc-testnet-dataseed.bnbchain.org`, `bsc-dataseed.bnbchain.org`, and `coins.llama.fi`, paired with a startup fail-closed `window.fetch` / `XMLHttpRequest` Leak Guard (`0` fallbacks, interactive red-team self-test panel).
3. **Real In-Browser 3-Hop Sphinx Mixnet (`smolmix` WASM):** Lazy-loads `@nymproject/mix-fetch@3.1.2` in an unmodified Blob ESM Web Worker (`worker-src 'self' blob:`) with a bounded concurrency semaphore (`MAX_CONCURRENT = 3`) so RPC bursts never stall the tunnel.
4. **Honest Threat Model & Privacy Hygiene:** Clearly separates what the Nym Mixnet hides from what destination RPCs and on-chain ledgers still observe, keeps local burner keys strictly in tab memory, and automatically redacts any direct client IP (`203.0.113.7`) in UI and exports.

---

## Live Production HTTP CSP & Cross-Origin Isolation Proof

Verified directly against `https://veilroute-bnb.pages.dev` via `curl -sI`:

```http
HTTP/1.1 200 OK
content-security-policy: default-src 'self'; script-src 'self' 'wasm-unsafe-eval' blob:; worker-src 'self' blob:; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; img-src 'self' data: blob:; connect-src 'self' wss: https://validator.nymtech.net https://api.ipify.org https://icanhazip.com https://checkip.amazonaws.com;
cross-origin-embedder-policy: credentialless
cross-origin-opener-policy: same-origin
referrer-policy: strict-origin-when-cross-origin
x-content-type-options: nosniff
```

- **Routed Destinations Omitted from `connect-src`:** `bsc-testnet-dataseed.bnbchain.org`, `bsc-dataseed.bnbchain.org`, and `coins.llama.fi` cannot be contacted directly by browser `fetch` or `XHR` — the browser kernel itself refuses the connection and emits an enforced `securitypolicyviolation` event.
- **Required Nym Bootstrap & WASM Worker Permissions:** `wss:` (runtime entry gateway WebSocket), `https://validator.nymtech.net` (topology & IPR exit discovery), `worker-src 'self' blob:` and `'wasm-unsafe-eval'` (`smolmix` Rust/WASM worker), plus `COOP: same-origin` and `COEP: credentialless`.

---

## Verified Routing Report Summary

Full auditable report: [ROUTING_REPORT.md](./ROUTING_REPORT.md) (generated live on Node `v24.22.1` via [`verifier/verify-routing-report.mjs`](./verifier/verify-routing-report.mjs)).

### 1. Source IP Proof (`https://api.ipify.org`)

| Environment | Mixnet IPR Exit IP | Direct Clearnet IP | Result |
| :--- | :--- | :--- | :---: |
| **Node v24.22.1 Verifier** | `213.218.160.12` | `203.0.113.7 (redacted per Nym privacy checklist)` | **PASS** (`ipsDiffer: true`) |
| **Live Browser QA (`veilroute-bnb.pages.dev`)** | `38.180.185.82` (`7,149 ms`) | Not transmitted (redaction toggle ON by default) | **PASS** |

### 2. Bypass Check (`net.client.socket` + Browser Leak Guard & CSP)

- **Node.js `node:diagnostics_channel` (`net.client.socket`):** **`PASS`** (`bypassHosts = []`). Only Nym tunnel bootstrap hosts opened TCP sockets during setup (`validator.nymtech.net:443` × 3, `nym-exit.no-node1.oceanus.li:9001` × 2), and **0** new non-tunnel TCP sockets opened across all 5 BNB Chain flows.
- **Live Browser Red-Team Self-Tests (Headless Chromium on `https://veilroute-bnb.pages.dev`):**
  - `Attempt direct fetch() to BSC RPC` → **BLOCKED** by fail-closed Leak Guard (`[BLOCK] fetch · bsc-testnet-dataseed.bnbchain.org`)
  - `Attempt XMLHttpRequest to DeFiLlama` → **BLOCKED** by fail-closed Leak Guard (`[BLOCK] XHR · coins.llama.fi`)
  - `Test browser CSP enforcement` → **BLOCKED** by Chromium HTTP CSP (`[CSP] Blocked connect-src · https://veilroute.invalid`, `HTTP policy matches · connect-src restricted`)

### 3. Uncached 3-Run Median Latency (Node v24.22.1, BSC Testnet 97 + DeFiLlama)

- **Node Tunnel Setup:** `10,627 ms` · **Cold First Mixnet RPC Call:** `6,192 ms`
- **Live Browser Tunnel Setup (Chromium WASM):** `12,577 ms`

| Flow | Destination Host | Mixnet Median (ms) | Mixnet Runs (ms) | Direct Median (ms) | Direct Runs (ms) | Verified Result |
| :--- | :--- | ---: | :--- | ---: | :--- | :--- |
| `viem` `eth_blockNumber` | `bsc-testnet-dataseed.bnbchain.org` | **810** | `901, 632, 810` | 54 | `188, 54, 52` | `148727931` |
| `viem` `eth_getBalance` | `bsc-testnet-dataseed.bnbchain.org` | **723** | `614, 723, 755` | 49 | `49, 53, 49` | `56871072825222588976203` |
| `viem` `eth_call` BEP-20 `totalSupply` | `bsc-testnet-dataseed.bnbchain.org` | **735** | `735, 970, 628` | 48 | `50, 47, 48` | `11235720000000` |
| `ethers` v6 `eth_getCode` (`mixGetUrl`) | `bsc-testnet-dataseed.bnbchain.org` | **2,250** | `2250, 2532, 1699` | 72 | `187, 60, 72` | `8966 hex chars` |
| DeFiLlama BNB/USD Price Oracle | `coins.llama.fi` | **998** | `6213, 537, 998` | 48 | `143, 47, 48` | `$431.16` |

---

## Architecture & Engineering Highlights

```text
Browser Tab (React 19 + viem v2, cacheTime: 0, ccipRead: false)
  ├── Fail-Closed Leak Guard (wraps window.fetch & XMLHttpRequest at startup)
  ├── HTTP Content-Security-Policy (omits BSC RPC & DeFiLlama from connect-src)
  ├── Bounded Semaphore Queue (MAX_CONCURRENT = 3, zero clearnet fallback)
  └── Lazy-Loaded @nymproject/mix-fetch@3.1.2 (unmodified smolmix Blob ESM Worker)
        └── WSS (Sphinx-encrypted packets + Loopix Poisson cover traffic)
              └── Entry Gateway → Mix Layer 1 → Mix Layer 2 → Mix Layer 3 → IPR Exit
                    ├── HTTPS JSON-RPC → bsc-testnet-dataseed.bnbchain.org (Chain 97)
                    ├── HTTPS JSON-RPC → bsc-dataseed.bnbchain.org (Chain 56, read-only)
                    ├── HTTPS Oracle   → coins.llama.fi (DeFiLlama BNB/USD)
                    └── HTTPS Echo     → api.ipify.org (positive exit IP proof)
```

### Key Implementation Modules

- [`verifier/verify-routing-report.mjs`](./verifier/verify-routing-report.mjs) — Independent Node.js v24 live mixnet auditor using `node:diagnostics_channel` (`net.client.socket`), `viem` custom transport (`mixFetch`), `ethers` v6 `FetchRequest` (`mixGetUrl`), DeFiLlama HTTPS oracle, and Echo IP verification; writes `ROUTING_REPORT.md` and `web/src/data/verified-routing-report.json`.
- [`web/src/guard.ts`](./web/src/guard.ts) — Fail-closed `installLeakGuard()` wrapper for `window.fetch` and `XMLHttpRequest.prototype.open`, plus strict CSP header directive matcher `matchesPolicy()`.
- [`web/src/queue.ts`](./web/src/queue.ts) — Bounded concurrency semaphore (`MAX_CONCURRENT = 3`) preventing in-flight mixnet queue exhaustion during multi-call RPC batches.
- [`web/src/runtime.ts`](./web/src/runtime.ts) — Lazy WASM mixnet lifecycle (`ensureTunnel`, `boundedMixFetch`, tunnel health monitor, one-shot `disconnect`), same-origin HEAD CSP verifier, `securitypolicyviolation` listener, and live telemetry store.
- [`web/src/chain.ts`](./web/src/chain.ts) & [`web/src/signer.ts`](./web/src/signer.ts) — `viem` v2 BSC Testnet (97) & read-only Mainnet (56) clients routed strictly through `boundedMixFetch`, BEP-20 inspector, 3-step Private BNB Research Agent, and in-memory EIP-1559 burner wallet / raw EIP-1193 signer (never delegates broadcasting to browser extensions).
- [`web/public/_headers`](./web/public/_headers) & [`web/scripts/verify-build.mjs`](./web/scripts/verify-build.mjs) — Cloudflare Pages HTTP CSP/COOP/COEP headers and automated post-build verifier checking relative asset paths, unmodified smolmix worker byte integrity, and served HTTP headers.

---

## Threat Model — What Nym Hides vs What the Destination Still Sees

| Layer | Protected by VeilRoute BNB + Nym Mixnet | Still Visible / Residual Risk |
| :--- | :--- | :--- |
| **Network Identity** | Hides the user's real IP address, ISP, and geographic location from BSC RPC nodes (`bnbchain.org`) and DeFiLlama (`coins.llama.fi`). | The Nym entry gateway sees the client IP connecting over WSS, and the static site host / Google Fonts see initial page loads. |
| **Traffic Correlation** | 3-hop Sphinx onion encryption + Loopix Poisson cover traffic breaks direct TCP/TLS flow linking between multiple RPC/oracle queries. | Coarse request timing bursts and payload sizes at the exit/destination are not eliminated by network mixing alone. |
| **Application & On-Chain Layer** | Burner keys stay strictly in tab memory (no `localStorage`, no extension RPC broadcasting); direct client IP is never exported unredacted. | RPC servers and public BNB Chain blocks still see queried wallet addresses, contract calldata, transaction senders, and on-chain history. Use fresh burner accounts, query jitter, and separate sessions for operational privacy. |

---

## Live Production Walkthrough (Verified in Headless Chromium)

All screenshots below were captured live against `https://veilroute-bnb.pages.dev` during real Rust/WASM 3-hop Nym Mixnet execution (`0` uncaught runtime errors, `overflowX = false` at `1440×900` and `390×844`).

### 1. Live BSC Testnet Inspector via `@nymproject/mix-fetch`
Real `eth_blockNumber`, `eth_getBalance`, `eth_getTransactionCount`, and BEP-20 `eth_call` (`USDCMock` `totalSupply`, `decimals`, `symbol`) executed over the live 3-hop Sphinx tunnel (`Block 148,731,533`, `Total supply 11235720`, `6 REQUESTS · 0 BLOCKED`):

![Live BSC Testnet Inspector via Nym Mixnet](./docs/screenshots/02-desktop-wallet-mixnet-live.png)

### 2. Private BNB Research Agent (Multi-Host Mixnet Flow) & Testnet Burner Signing
3-step research workflow combining DeFiLlama BNB/USD (`coins.llama.fi`, `$430.91`) with BSC Testnet block, gas price, and contract bytecode inspection (`4482 bytes`) completely through Nym Mixnet — alongside verified local EIP-1559 burner signing (`eth_estimateGas` + raw RLP):

![Private BNB Research Agent 3-Step Mixnet Flow](./docs/screenshots/03-desktop-agent-burner.png)

### 3. Defense-in-Depth Leak Guard & Enforced HTTP CSP Red-Team Panel
All 3 interactive bypass checks (`fetch()` to BSC RPC, `XHR` to DeFiLlama, and enforced Chromium `connect-src` CSP probe to `https://veilroute.invalid`) confirmed `BLOCKED`, with matching live HTTP `Content-Security-Policy` verification:

![Leak Guard & HTTP CSP Enforcement Panel](./docs/screenshots/04-desktop-leak-guard-csp.png)

### 4. Node v24 Uncached Benchmark & Live Mixnet Exit IP Proof
Side-by-side 5-flow median latency chart paired with live browser Nym Exit IP proof (`38.180.185.82` via `api.ipify.org`) and default-ON direct IP redaction (`203.0.113.7`):

![Latency Benchmark & Live Mixnet Exit IP Proof](./docs/screenshots/05-desktop-latency-benchmark.png)

### 5. Auditable Nym Routing Report & Mobile Responsive Layout (`390×844`)

| Auditable Routing Report & Export | Responsive Mobile Topology (`390×844`) |
| :---: | :---: |
| ![Auditable Routing Report](./docs/screenshots/06-desktop-routing-report.png) | ![Mobile 390px S-Curve Topology](./docs/screenshots/07-mobile-390.png) |

---

## Reproduction & Verification Commands

Tested on **Node.js v24.22.1** (Windows PowerShell & POSIX shells).

### 1. Reproduce Live Node.js Mixnet Routing Report & Zero-Bypass Audit

```bash
cd verifier
npm ci
node verify-routing-report.mjs
```

Outputs fresh live measurements and updates `ROUTING_REPORT.md` and `web/src/data/verified-routing-report.json` with automatic direct client IP redaction (`203.0.113.7`).

### 2. Run Web Unit Tests, Typecheck, Production Build & Header/Worker Verifier

```bash
cd web
npm ci
node --test          # 8/8 unit tests (Leak Guard, CSP matcher, semaphore, viem/signer flow)
npx tsc --noEmit     # 0 TypeScript errors
npm run build        # 0 Vite warnings; copies unmodified smolmix ESM worker
npm run verify       # Verifies relative paths, worker byte identity, and HTTP CSP/COOP/COEP
npm run preview      # Serves dist/ locally with production _headers
```

### 3. Verify Live Cloudflare Pages Headers

```bash
curl -sI https://veilroute-bnb.pages.dev
```

---

## Repository Layout

```text
veilroute-bnb/
├── ROUTING_REPORT.md                 # Full live Node v24 verified routing & latency report
├── README.md                         # Architecture, live proofs, threat model & reproduction guide
├── docs/screenshots/                 # 7 live headless Chromium QA screenshots (desktop + 390px mobile)
├── verifier/
│   ├── package.json                  # @nymproject/mix-fetch@3.1.2, viem, ethers v6
│   └── verify-routing-report.mjs     # Live 5-flow mixnet benchmarker + net.client.socket bypass auditor
└── web/
    ├── public/_headers               # Production HTTP CSP (omits BSC RPC & DeFiLlama), COOP, COEP
    ├── scripts/verify-build.mjs      # Post-build asset, worker integrity & HTTP header verifier
    ├── test/                         # 8 deterministic unit & integration tests (node --test)
    └── src/
        ├── data/verified-routing-report.json
        ├── guard.ts                  # Fail-closed fetch/XHR Leak Guard & CSP directive matcher
        ├── queue.ts                  # Bounded semaphore (MAX_CONCURRENT = 3)
        ├── runtime.ts                # Lazy Nym WASM tunnel, boundedMixFetch, CSP violation listener
        ├── chain.ts                  # viem v2 BSC Testnet (97) & read-only Mainnet (56) + DeFiLlama
        ├── signer.ts                 # In-memory EIP-1559 burner wallet & raw EIP-1193 signer
        ├── Topology.tsx              # Interactive 3-hop Sphinx SVG topology (desktop + mobile)
        ├── Wallet.tsx                # Inspector, Burner wallet, Research agent & Live packet stream
        ├── Audit.tsx                 # Leak Guard checks, IP & Latency proof, Routing report & exports
        └── main.tsx                  # Console shell & telemetry bar
```

---

## License

MIT
