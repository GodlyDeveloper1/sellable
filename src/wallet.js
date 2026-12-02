// Phantom-only signing. No private keys ever touch this app or a terminal.
import { Buffer } from 'buffer';
import { Connection, PublicKey, Transaction, TransactionInstruction } from '@solana/web3.js';
import { MEMO_PROGRAM } from '../lib/verdict-memo.js';

globalThis.Buffer = globalThis.Buffer || Buffer;

export const FEE_SOL = 0.000005; // one signature, base fee, no priority fee
const MAX_TX_BYTES = 1232;

export function phantom() {
  const p = window.phantom?.solana || window.solana;
  return p && p.isPhantom ? p : null;
}

export async function connectWallet() {
  const p = phantom();
  if (!p) {
    window.open('https://phantom.app/', '_blank');
    throw new Error('Phantom is not installed');
  }
  const { publicKey } = await p.connect();
  return publicKey.toBase58();
}

/** Build memo transactions, packing as many verdict memos as fit in each (10 fit in one 1232-byte tx). */
function buildTxs(owner, memos, blockhash) {
  const txs = [];
  let tx = null;
  for (const m of memos) {
    const ix = new TransactionInstruction({
      programId: new PublicKey(MEMO_PROGRAM),
      keys: [{ pubkey: owner, isSigner: true, isWritable: false }],
      data: Buffer.from(m, 'utf8'),
    });
    if (!tx) tx = new Transaction({ feePayer: owner, recentBlockhash: blockhash });
    tx.add(ix);
    let size;
    try {
      size = tx.serialize({ requireAllSignatures: false, verifySignatures: false }).length;
    } catch {
      size = Infinity; // web3.js throws once the packet limit is exceeded
    }
    if (size > MAX_TX_BYTES) {
      tx.instructions.pop();
      txs.push(tx);
      tx = new Transaction({ feePayer: owner, recentBlockhash: blockhash }).add(ix);
    }
  }
  if (tx && tx.instructions.length) txs.push(tx);
  return txs;
}

export function plan(memos) {
  // estimate before asking the wallet: 1 tx per 10 memos
  const txCount = Math.max(1, Math.ceil(memos.length / 10));
  return { txCount, feeSol: +(txCount * FEE_SOL).toFixed(6) };
}

/** Write memos to Solana mainnet. Returns signatures. */
export async function writeMemos(memos, rpcUrl) {
  const p = phantom();
  if (!p) throw new Error('Phantom is not installed');
  if (!p.publicKey) await p.connect();
  const owner = new PublicKey(p.publicKey.toBase58());
  const conn = new Connection(rpcUrl, 'confirmed');
  const { blockhash, lastValidBlockHeight } = await conn.getLatestBlockhash('confirmed');
  const txs = buildTxs(owner, memos, blockhash);
  const sigs = [];
  for (const tx of txs) {
    const { signature } = await p.signAndSendTransaction(tx);
    sigs.push(signature);
  }
  // wait for confirmation (best effort)
  await Promise.all(
    sigs.map((signature) => conn.confirmTransaction({ signature, blockhash, lastValidBlockHeight }, 'confirmed').catch(() => null))
  );
  return sigs;
}
