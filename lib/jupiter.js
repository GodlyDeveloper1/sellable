// Live Solana swap quotes from Jupiter's aggregator (routes across every Solana DEX).
// This is what a real seller would receive right now, not a model.

export const USDC = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v';
const JUP = process.env.JUPITER_QUOTE_URL || 'https://lite-api.jup.ag/swap/v1/quote';

/** Quote selling `rawAmount` base units of `mint` for USDC. Returns USD received, or null if no route. */
export async function quoteSell(mint, rawAmount) {
  if (mint === USDC) return { usd: Number(rawAmount) / 1e6, impact: 0, route: ['USDC'] };
  if (rawAmount <= 0n) return null;
  const u = `${JUP}?inputMint=${mint}&outputMint=${USDC}&amount=${rawAmount}&slippageBps=5000&restrictIntermediateTokens=true`;
  for (let attempt = 0; attempt < 3; attempt++) {
    const r = await fetch(u);
    if (r.status === 429) {
      await new Promise((res) => setTimeout(res, 800 * (attempt + 1)));
      continue;
    }
    if (!r.ok) return null; // no route / not tradable
    const q = await r.json();
    if (!q.outAmount) return null;
    return {
      usd: Number(q.outAmount) / 1e6,
      impact: Number(q.priceImpactPct || 0),
      route: (q.routePlan || []).map((p) => p.swapInfo?.label).filter(Boolean),
    };
  }
  return null;
}

/** Convert a USD size to raw token units at a given USD price. */
export function usdToRaw(usd, priceUsd, decimals) {
  if (!priceUsd || priceUsd <= 0) return 0n;
  const tokens = usd / priceUsd;
  // keep precision for tiny-priced tokens
  const scaled = tokens * 10 ** Math.min(decimals, 12);
  const raw = BigInt(Math.floor(scaled)) * 10n ** BigInt(Math.max(0, decimals - 12));
  return raw;
}
