import { generatePrivateKey, privateKeyToAccount } from 'viem/accounts'
import {
  formatEther,
  parseEther,
  toHex,
  parseTransaction,
  serializeTransaction,
  recoverTransactionAddress,
  type Hex,
  type Address,
  type TransactionSerializableEIP1559,
} from 'viem'
import { addressOf, client } from './chain.ts'
import { PublicError } from './runtime.ts'

type Provider = { request: (req: { method: string; params?: unknown[] }) => Promise<unknown> }
export type Signer = { address: Address; sign: (tx: TransactionSerializableEIP1559) => Promise<Hex> }
export function generate(): Signer {
  const account = privateKeyToAccount(generatePrivateKey())
  return { address: account.address, sign: (tx) => account.signTransaction(tx) }
}
export async function extension(): Promise<Signer> {
  const context = window as Window & { ethereum?: Provider; phantom?: { ethereum?: Provider } }
  const provider = context.ethereum ?? context.phantom?.ethereum
  if (!provider) throw new PublicError('No EIP-1193 wallet found. Generate a burner key instead.')
  const accounts = (await provider.request({ method: 'eth_requestAccounts' })) as string[]
  const address = addressOf(accounts[0])
  return {
    address,
    sign: async (tx) => {
      try {
        const raw = await provider.request({
          method: 'eth_signTransaction',
          params: [
            {
              type: '0x2',
              chainId: '0x61',
              from: address,
              to: tx.to,
              nonce: toHex(tx.nonce!),
              gas: toHex(tx.gas!),
              value: toHex(tx.value!),
              maxFeePerGas: toHex(tx.maxFeePerGas!),
              maxPriorityFeePerGas: toHex(tx.maxPriorityFeePerGas!),
            },
          ],
        })
        if (typeof raw === 'string' && raw.startsWith('0x02')) return raw as Hex
      } catch {
        /* Refusal or unsupported method. Never ask the extension to broadcast. */
      }
      throw new PublicError(
        'Raw signing declined or unsupported. Use the local burner. No extension broadcast was requested.',
      )
    },
  }
}
export async function signTransfer(signer: Signer, recipient: string, amount: string) {
  const to = addressOf(recipient)
  if (!/^\d+(\.\d{1,18})?$/.test(amount))
    throw new PublicError('Enter a nonnegative tBNB amount with up to 18 decimals.')
  const value = parseEther(amount)
  const rpc = client(97)
  if ((await rpc.getChainId()) !== 97) throw new PublicError('Chain mismatch. Signing blocked.')
  const [nonce, gasPrice, gas] = await Promise.all([
    rpc.getTransactionCount({ address: signer.address, blockTag: 'pending' }),
    rpc.getGasPrice(),
    rpc.estimateGas({ account: signer.address, to, value }),
  ])
  const tx = {
    chainId: 97,
    type: 'eip1559',
    nonce,
    gas,
    to,
    value,
    maxPriorityFeePerGas: gasPrice,
    maxFeePerGas: gasPrice * 2n,
  } as const
  const raw = await signer.sign(tx)
  const decoded = parseTransaction(raw)
  const sender = await recoverTransactionAddress({ serializedTransaction: raw as `0x02${string}` })
  if (
    decoded.type !== 'eip1559' ||
    sender.toLowerCase() !== signer.address.toLowerCase() ||
    serializeTransaction(tx, { r: decoded.r!, s: decoded.s!, yParity: decoded.yParity! }) !==
      raw.toLowerCase()
  )
    throw new PublicError('The signed transaction did not match the reviewed testnet transfer.')
  return { raw, gas: gas.toString(), nonce, fee: formatEther(gas * tx.maxFeePerGas) }
}
export function broadcast(raw: Hex) {
  if (parseTransaction(raw).chainId !== 97)
    throw new PublicError('Only testnet transactions are permitted.')
  return client(97).sendRawTransaction({ serializedTransaction: raw })
}
