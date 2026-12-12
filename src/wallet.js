// Browser-wallet signing only. No private keys ever touch this app or a terminal.
import { Buffer } from 'buffer';
import { Connection, PublicKey, Transaction, TransactionInstruction } from '@solana/web3.js';
import { MEMO_PROGRAM } from '../lib/verdict-memo.js';

globalThis.Buffer = globalThis.Buffer || Buffer;

export const FEE_SOL = 0.000005; // one signature, base fee, no priority fee
const MAX_TX_BYTES = 1232;

export const WALLETS = [
  { id: 'phantom', name: 'Phantom', icon: 'https://phantom.app/img/phantom-icon-purple.png', url: 'https://phantom.app/', get: () => (window.phantom?.solana?.isPhantom ? window.phantom.solana : null) },
  { id: 'solflare', name: 'Solflare', icon: 'https://solflare.com/favicon.ico', url: 'https://solflare.com/', get: () => (window.solflare?.isSolflare ? window.solflare : null) },
  { id: 'backpack', name: 'Backpack', icon: 'https://backpack.app/favicon.ico', url: 'https://backpack.app/', get: () => window.backpack?.solana || window.backpack || null },
];

let active = null; // { id, provider, address }

// Installed wallets announce themselves (with their own icon) over the Wallet Standard events.
// Using those icons avoids hotlinking logos from wallet websites, which some block.
export const standardIcons = {};
try {
  const api = { register: (...ws) => { ws.forEach((w) => w?.name && (standardIcons[w.name.toLowerCase()] = w.icon)); return () => {}; } };
  window.addEventListener('wallet-standard:register-wallet', ({ detail }) => { try { detail(api); } catch {} });
  window.dispatchEvent(new CustomEvent('wallet-standard:app-ready', { detail: api }));
} catch {}
export const iconFor = (w) => standardIcons[w.id] || w.icon;

export const connected = () => active;

export async function connect(id) {
  const w = WALLETS.find((x) => x.id === id);
  const p = w?.get();
  if (!p) {
    window.open(w.url, '_blank', 'noopener');
    throw new Error(`${w.name} is not installed`);
  }
  const r = await p.connect();
  const pk = r?.publicKey || p.publicKey;
  active = { id, name: w.name, provider: p, address: pk.toString() };
  try { localStorage.setItem('sellable.wallet', id); } catch {}
  return active;
}

export async function disconnect() {
  try { await active?.provider.disconnect?.(); } catch {}
  active = null;
  try { localStorage.removeItem('sellable.wallet'); } catch {}
}

/** Pack as many verdict memos as fit in each transaction (about 10 per 1232-byte tx). */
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
    try { size = tx.serialize({ requireAllSignatures: false, verifySignatures: false }).length; } catch { size = Infinity; }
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
  const txCount = Math.max(1, Math.ceil(memos.length / 10));
  return { txCount, feeSol: +(txCount * FEE_SOL).toFixed(6) };
}

/** Write memos to Solana mainnet with the connected wallet. Returns signatures. */
export async function writeMemos(memos, rpcUrl) {
  if (!active) throw new Error('Connect a wallet first');
  const p = active.provider;
  const owner = new PublicKey(active.address);
  const conn = new Connection(rpcUrl, 'confirmed');
  const { blockhash, lastValidBlockHeight } = await conn.getLatestBlockhash('confirmed');
  const sigs = [];
  for (const tx of buildTxs(owner, memos, blockhash)) {
    let sig;
    if (p.signAndSendTransaction) {
      const r = await p.signAndSendTransaction(tx);
      sig = typeof r === 'string' ? r : r.signature;
    } else {
      const signed = await p.signTransaction(tx);
      sig = await conn.sendRawTransaction(signed.serialize());
    }
    sigs.push(sig);
  }
  await Promise.all(sigs.map((signature) => conn.confirmTransaction({ signature, blockhash, lastValidBlockHeight }, 'confirmed').catch(() => null)));
  return sigs;
}
