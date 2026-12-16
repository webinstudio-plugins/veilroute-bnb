# VeilRoute BNB

A React 19 and Vite console for BSC Testnet (97) and read-only BNB Mainnet (56). The app imports `src/data/verified-routing-report.json` directly. The original Node report and its generating script are in the parent workspace.

## Local production preview

Use Node 24 and PowerShell from this directory.

```powershell
npm.cmd ci
node --test
npx.cmd tsc --noEmit
npm.cmd run build
npm.cmd run verify
npm.cmd run preview
```

The preview server uses the headers from `public/_headers`. The development server runs with `npm.cmd run dev` and does not install those production headers. On Cloudflare Pages, use the web directory as the project root, build with `npm run build` and publish `dist`. Other hosts must send equivalent HTTP headers. Do not open the HTML with a file URL.

## Evidence and controls

- The node diagram is interactive. It shows the conceptual Sphinx path for each request. Packet log timings measure end-to-end responses. Individual relay identities and latencies are unavailable.
- The first private operation loads the Nym module and its self-contained ESM worker distribution. The build copies this large file without modifying or minifying it. The mixnet has a three-request limit and no RPC or price fallback. Disconnecting ends the one-shot session. A reload clears the local signer.
- The testnet builder estimates gas, signs a type-2 transfer and shows the raw bytes before a separate broadcast action. It defaults to a zero-value self-transfer. Use only tBNB for gas. An injected EIP-1193 wallet must support raw signing. The app never requests extension broadcasting. Wallets have independent network activity.
- Leak Guard records protected fetch and XHR calls. Its checks use a pre-aborted request and an XHR without sending. The HTTP check requires a matching policy and an enforced violation on a reserved .invalid address. No test sends a direct RPC or oracle request. The page guard cannot observe every connection made by a browser or extension.
- Direct echo is opt-in for each comparison. Direct IPs are always masked in the report and both exports. The browser benchmark uses one warm-up and three measurements per flow, with viem for code lookup. The original Node data includes ethers v6 for that flow and a separate direct baseline.
- The startup configuration lists the clearnet exceptions. The site host and Google Fonts can see page visits. Nym cannot hide wallet addresses or on-chain history in RPC payloads. A different source IP is evidence for that echo request only.

## Verification scope

`node --test` includes a deterministic application flow using real viem encoding, local signing and a simulated SDK boundary. It never sends a transaction. `npm.cmd run verify` checks the built files, module graph, byte identity and response headers using a temporary loopback preview server. These checks do not measure real browser mixnet connectivity or visually inspect the interface.
