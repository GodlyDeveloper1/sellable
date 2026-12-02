import { cgTrendingPools, cgTokensMulti } from './coingecko.js';
import { quickScan } from './analyze.js';

const SKIP = new Set([
  'So11111111111111111111111111111111111111112', // SOL
  'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v', // USDC
  'Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB', // USDT
]);

let memo = { t: 0, v: null };

export async function trendingBoard(limit = 10) {
  if (memo.v && Date.now() - memo.t < 300_000) return memo.v;
  const tp = await cgTrendingPools();
  const mints = [];
  for (const p of tp?.data || []) {
    const id = p.relationships?.base_token?.data?.id?.replace(/^solana_/, '');
    if (id && !SKIP.has(id) && !mints.includes(id)) mints.push(id);
    if (mints.length >= limit) break;
  }
  if (!mints.length) return { tokens: [], generated_at: new Date().toISOString() };
  const multi = await cgTokensMulti(mints);
  const rows = (multi?.data || []).map((d) => {
    const a = d.attributes;
    const mc = Number(a.market_cap_usd) || 0;
    const fdv = Number(a.fdv_usd) || 0;
    return {
      mint: a.address,
      name: a.name,
      symbol: a.symbol,
      image: a.image_url && a.image_url !== 'missing.png' ? a.image_url : null,
      price: Number(a.price_usd) || 0,
      decimals: Number(a.decimals) || 0,
      displayed: mc || fdv,
      label: mc ? 'market cap' : 'FDV',
      reserve: Number(a.total_reserve_in_usd) || 0,
      volume24: Number(a.volume_usd?.h24) || 0,
    };
  });
  // keep trending order
  rows.sort((x, y) => mints.indexOf(x.mint) - mints.indexOf(y.mint));
  const out = [];
  for (let i = 0; i < rows.length; i += 3) {
    const batch = await Promise.all(rows.slice(i, i + 3).map((r) => quickScan(r).catch(() => null)));
    out.push(...batch.filter(Boolean));
  }
  const v = {
    tokens: out,
    totals: {
      displayed_usd: out.reduce((s, t) => s + t.displayed_value_usd, 0),
      sellable_usd: out.reduce((s, t) => s + t.sellable_market_cap_usd, 0),
    },
    generated_at: new Date().toISOString(),
  };
  memo = { t: Date.now(), v };
  return v;
}
