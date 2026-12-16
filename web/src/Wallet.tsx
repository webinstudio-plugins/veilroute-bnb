import { useEffect, useRef, useState } from 'react'
import {
  Bot,
  Wallet as WalletIcon,
  ScanSearch,
  Flame,
  Braces,
  Check,
  LockKeyhole,
  KeyRound,
  ArrowRight,
  Terminal,
  Pause,
  Play,
  Trash2,
  Copy,
  ShieldCheck,
} from 'lucide-react'
import { inspect, research, addressOf } from './chain'
import { DEAD, USDC, type Chain } from './config'
import { clearStream, run, useRuntime, ensureTunnel } from './runtime'
import type { Signer, signTransfer } from './signer'

function Results({ data }: { data: Record<string, string> }) {
  return (
    <dl className="results">
      {Object.entries(data).map(([k, v]) => (
        <div key={k}>
          <dt>{k}</dt>
          <dd>{v}</dd>
        </div>
      ))}
    </dl>
  )
}
function Inspector({ chain }: { chain: Chain }) {
  const { busy } = useRuntime()
  const [preset, pick] = useState(chain === 97 ? 0 : 1)
  const [address, setAddress] = useState<string>(chain === 97 ? USDC : DEAD)
  const [data, setData] = useState<Record<string, string>>()
  const [copied, copy] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  function change(index: number, value: string) {
    pick(index)
    setAddress(value)
    setData(undefined)
    copy(false)
  }
  return (
    <form
      className="stack"
      onSubmit={(e) => {
        e.preventDefault()
        void run('Query', async () => {
          const target = addressOf(address)
          setData(undefined)
          await ensureTunnel()
          setData(await inspect(chain, target))
        })
      }}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2>Address &amp; BEP-20 inspector</h2>
        <span className="tiny subtle">
          <ShieldCheck /> {chain === 97 ? 'NO WALLET REQUIRED' : 'READ ONLY'}
        </span>
      </div>
      <div className="presets">
        {['USDCMock', 'Dead Burn Vault', 'Custom address'].map((name, i) =>
          i === 0 && chain === 56 ? null : (
            <button
              key={name}
              type="button"
              disabled={!!busy}
              aria-pressed={preset === i}
              onClick={() => {
                change(i, [USDC, DEAD, ''][i])
                if (i === 2) input.current?.focus()
              }}
            >
              <span className={'coin c' + i}>{i === 0 ? '$' : i === 1 ? <Flame /> : <Braces />}</span>
              <span>
                {name}
                <small>{['0xF468…24DC', '0x0000…dEaD', 'Enter 0x…'][i]}</small>
              </span>
              {preset === i && <Check className="mint tick" />}
            </button>
          ),
        )}
      </div>
      <label>
        Wallet or contract address
        <span className="input-wrap">
          <input
            required
            ref={input}
            disabled={!!busy}
            spellCheck={false}
            placeholder="0x…"
            value={address}
            onChange={(e) => change(2, e.target.value.trim())}
          />
          <button
            className="icon"
            type="button"
            aria-label="Copy address"
            disabled={!address}
            onClick={() =>
              run('Copy', async () => {
                await navigator.clipboard.writeText(address)
                copy(true)
                setTimeout(() => copy(false), 1800)
              })
            }
          >
            {copied ? <Check className="mint" /> : <Copy />}
          </button>
        </span>
      </label>
      <button className="primary" disabled={!!busy}>
        <LockKeyhole />
        {busy === 'Query' ? 'Querying via Nym…' : 'Query via Nym Mixnet'}
        <ArrowRight />
      </button>
      {data && (
        <>
          <Results data={data} />
          {Object.values(data).includes('Unavailable') && (
            <p>Some BEP-20 reads failed. Ordinary accounts may have no token interface.</p>
          )}
        </>
      )}
    </form>
  )
}
function Burner() {
  const { busy } = useRuntime()
  const [signer, setSigner] = useState<Signer>()
  const [recipient, setRecipient] = useState('')
  const [amount, setAmount] = useState('0')
  const [signed, setSigned] = useState<Awaited<ReturnType<typeof signTransfer>>>()
  const [hash, setHash] = useState('')
  function reset() {
    setSigned(undefined)
    setHash('')
  }
  return (
    <div className="stack">
      <h2>Testnet transaction builder</h2>
      <p>
        Burner keys stay in this tab’s memory. Reloading loses access. Use test funds only. Extensions can
        expose your IP through their own RPC. This app only asks them for a raw signature.
      </p>
      {!signer ? (
        <div className="actions">
          <button
            className="primary"
            disabled={!!busy}
            onClick={() =>
              run('Generate', async () => {
                const m = await import('./signer')
                const account = m.generate()
                setSigner(account)
                setRecipient(account.address)
              })
            }
          >
            <KeyRound />
            Generate Local Burner Key
          </button>
          <button
            className="secondary"
            disabled={!!busy}
            onClick={() =>
              run('Wallet connection', async () => {
                const account = await (await import('./signer')).extension()
                setSigner(account)
                setRecipient(account.address)
              })
            }
          >
            Connect EIP-1193 wallet
          </button>
        </div>
      ) : (
        <>
          <Results data={{ 'Sender · BSC 97': signer.address }} />
          <p>Fund this address with tBNB for gas. The default transfer sends zero tBNB to yourself.</p>
          <label>
            Recipient
            <input
              value={recipient}
              disabled={!!busy}
              onChange={(e) => {
                reset()
                setRecipient(e.target.value.trim())
              }}
            />
          </label>
          <label>
            Amount in tBNB
            <input
              value={amount}
              inputMode="decimal"
              disabled={!!busy}
              onChange={(e) => {
                reset()
                setAmount(e.target.value)
              }}
            />
          </label>
          <div className="actions">
            <button
              className="primary"
              disabled={!!busy}
              onClick={() =>
                run('Signing', async () => {
                  reset()
                  await ensureTunnel()
                  setSigned(await (await import('./signer')).signTransfer(signer, recipient, amount))
                })
              }
            >
              Estimate gas &amp; sign locally
            </button>
            <button
              className="secondary"
              disabled={!!busy}
              onClick={() => {
                if (confirm('Clear the signer? Any local key will be permanently lost.')) {
                  reset()
                  setSigner(undefined)
                }
              }}
            >
              Clear signer
            </button>
          </div>
          {signed && (
            <>
              <Results
                data={{
                  'Gas limit': signed.gas,
                  Nonce: String(signed.nonce),
                  'Maximum fee': signed.fee + ' tBNB',
                  'Signed RLP · EIP-1559': signed.raw,
                }}
              />
              {hash ? (
                <Results data={{ 'Submitted transaction hash': hash }} />
              ) : (
                <button
                  className="primary"
                  disabled={!!busy}
                  onClick={() =>
                    run('Broadcast', async () => {
                      setHash(await (await import('./signer')).broadcast(signed.raw))
                    })
                  }
                >
                  Broadcast signed transaction via Nym · 97
                </button>
              )}
            </>
          )}
        </>
      )}
    </div>
  )
}
function Agent() {
  const { busy } = useRuntime()
  const [target, setTarget] = useState<string>(USDC)
  const [step, setStep] = useState(0)
  const [result, setResult] = useState<Record<string, string>>()
  return (
    <div className="stack">
      <h2>Private BNB research agent</h2>
      <label>
        Testnet contract
        <input
          value={target}
          disabled={!!busy}
          onChange={(e) => {
            setTarget(e.target.value.trim())
            setResult(undefined)
            setStep(0)
          }}
        />
      </label>
      <ol className="steps">
        {[
          'Fetch BNB/USD from DeFiLlama',
          'Read block, gas price and bytecode on BSC 97',
          'Calculate transfer cost and flag contract code',
        ].map((label, i) => (
          <li key={i} className={step > i ? 'mint' : ''}>
            0{i + 1}　{label}
            {step === i + 1 && busy === 'Agent' ? '…' : ''}
          </li>
        ))}
      </ol>
      <button
        className="primary"
        disabled={!!busy}
        onClick={() =>
          run('Agent', async () => {
            const address = addressOf(target)
            setStep(0)
            setResult(undefined)
            await ensureTunnel()
            setResult(await research(address, setStep))
          })
        }
      >
        <Bot />
        Run Private BNB Agent (3-Step Mixnet Flow)
      </button>
      {result && <Results data={result} />}
      <p>
        The USD estimate uses the mainnet BNB price for comparison. Testnet tokens have no market value.
        Bytecode presence alone cannot establish safety.
      </p>
    </div>
  )
}
export function Stream({ audit = false }: { audit?: boolean }) {
  const runtime = useRuntime()
  const [snapshot, pause] = useState<typeof runtime.logs>()
  const rows = audit ? runtime.audit : (snapshot ?? runtime.logs)
  const consoleBox = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const box = consoleBox.current
    if (box) box.scrollTop = box.scrollHeight
  }, [rows])
  return (
    <section className="panel stream">
      <div className="panel-head flex items-center justify-between">
        <h2>
          <Terminal className="mint" />
          {audit ? 'Security & startup log' : 'Live packet stream'}
        </h2>
        {!audit && (
          <div className="flex items-center gap-2">
            <button
              className="icon"
              aria-label={snapshot ? 'Resume' : 'Pause stream'}
              onClick={() => pause(snapshot ? undefined : rows)}
            >
              {snapshot ? <Play /> : <Pause />}
            </button>
            <button
              className="icon"
              aria-label="Clear stream"
              onClick={() => {
                pause(undefined)
                clearStream()
              }}
            >
              <Trash2 />
            </button>
          </div>
        )}
      </div>
      <div role="log" className="terminal" ref={consoleBox}>
        {rows.map((row) => (
          <div key={row.id}>
            <time>{row.time.slice(0, 8)}</time>
            <b className={row.tone}>[{row.tag}]</b>
            <span>{row.text}</span>
          </div>
        ))}
        <span className="cursor">
          ▸ <i />
        </span>
      </div>
      <div className="stream-foot tiny">
        <span>
          <i className="dot mint" />
          {snapshot ? 'PAUSED' : audit ? 'AUDIT LOG' : 'LISTENING'}
        </span>
        <span>{runtime.packet} REQUESTS</span>
        <span>{runtime.blocked + runtime.cspBlocks} BLOCKED</span>
      </div>
    </section>
  )
}
export function Wallet({ chain }: { chain: Chain }) {
  const [sub, switchTo] = useState(0)
  return (
    <div className="grid12">
      <section className="panel tools">
        <div className="subnav">
          {[ScanSearch, WalletIcon, Bot].map((Icon, i) => (
            <button key={i} aria-pressed={sub === i} onClick={() => switchTo(i)}>
              <Icon />
              {['Inspector', 'Burner wallet', 'Research agent'][i]}
            </button>
          ))}
        </div>
        <div className="pad">
          <div hidden={sub !== 0}>
            <Inspector key={chain} chain={chain} />
          </div>
          <div hidden={chain !== 97 || sub !== 1}>
            <Burner />
          </div>
          <div hidden={chain !== 97 || sub !== 2}>
            <Agent />
          </div>
          {chain === 56 && sub !== 0 && (
            <p>BNB Mainnet is read-only. Switch to BSC Testnet (97) to use this tool.</p>
          )}
        </div>
      </section>
      <Stream />
    </div>
  )
}
