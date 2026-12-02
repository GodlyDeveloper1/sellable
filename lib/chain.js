// Read published verdicts straight from Solana mainnet: one getSignaturesForAddress call
// on the publisher wallet returns every memo it has written.
import { decodeVerdicts } from './verdict-memo.js';

const RPC = process.env.SOLANA_RPC_URL || 'https://solana-rpc.publicnode.com';
export const PUBLISHER = process.env.PUBLISHER_ADDRESS || '';

async function rpc(method, params) {
  const r = await fetch(RPC, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
  });
  const j = await r.json();
  if (j.error) throw new Error(j.error.message);
  return j.result;
}

let memo = { t: 0, v: [] };

export async function publishedVerdicts() {
  if (!PUBLISHER) return [];
  if (Date.now() - memo.t < 20_000) return memo.v;
  const sigs = await rpc('getSignaturesForAddress', [PUBLISHER, { limit: 1000, commitment: 'confirmed' }]);
  const out = [];
  for (const s of sigs || []) {
    if (s.err || !s.memo) continue;
    for (const v of decodeVerdicts(s.memo)) out.push({ ...v, signature: s.signature, slot: s.slot });
  }
  memo = { t: Date.now(), v: out };
  return out;
}

export async function latestVerdict(mint) {
  const all = await publishedVerdicts();
  return all.find((v) => v.mint === mint) || null; // newest first
}
