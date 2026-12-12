// Sellable engine: displayed value (CoinGecko) vs value you can actually realise (live Solana quotes).
import { cgToken, cgTokenInfo, cgTokenPools, cgPoolTrades, cgSearchPools, cgMode } from './coingecko.js';
import { quoteSell, usdToRaw, USDC } from './jupiter.js';

const num = (x) => (x === null || x === undefined || x === '' ? null : Number(x));
const LADDER = [100, 1_000, 10_000, 100_000, 1_000_000];
const DEPTH_HAIRCUT = 0.1; // "exit depth" = biggest single sale that loses at most 10%

export function isMint(s) {
  return typeof s === 'string' && /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(s);
}

/* ---------------- exit ladder + depth ---------------- */
async function exitLadder(mint, price, decimals) {
  const quotes = await Promise.all(LADDER.map((usd) => quoteSell(mint, usdToRaw(usd, price, decimals))));
  return LADDER.map((usd, i) => {
    const q = quotes[i];
    const got = q ? q.usd : 0;
    return { sell_usd: usd, receive_usd: round(got, 2), haircut_pct: round((1 - got / usd) * 100, 2), route: q?.route || [] };
  });
}

async function exitDepth(mint, price, decimals, ladder) {
  const ok = (r) => r.receive_usd > 0 && r.haircut_pct <= DEPTH_HAIRCUT * 100;
  let lo = 0, hi = null;
  for (const r of ladder) {
    if (ok(r)) lo = r.sell_usd;
    else { hi = r.sell_usd; break; }
  }
  if (hi === null) return { usd: lo, capped: true }; // deeper than $1M
  if (lo === 0) lo = 1;
  // geometric bisection, 4 more quotes
  for (let i = 0; i < 4; i++) {
    const mid = Math.sqrt(lo * hi);
    const q = await quoteSell(mint, usdToRaw(mid, price, decimals));
    const h = q ? 1 - q.usd / mid : 1;
    if (q && h <= DEPTH_HAIRCUT) lo = mid; else hi = mid;
  }
  return { usd: lo <= 1 ? 0 : round(lo, 0), capped: false };
}

/* ---------------- sellable market cap ---------------- */
// What every holder together would receive if the whole (circulating) supply hit the market right now.
// Aggregator routing for huge sizes can be worse than for smaller ones, so we quote several
// fractions of supply (plus any ladder quotes already taken) and keep the best achievable exit.
async function sellableCap(mint, price, decimals, supplyTokens, reserveUsd, ladder = []) {
  const fractions = [1, 0.1, 0.01];
  const qs = await Promise.all(fractions.map((f) => quoteSell(mint, usdToRaw(supplyTokens * f * price, price, decimals))));
  let best = { usd: 0, method: 'no_route_reserve_estimate' };
  qs.forEach((q, i) => {
    if (q && q.usd > best.usd) best = { usd: q.usd, method: `best_quote_${fractions[i] * 100}pct_supply` };
  });
  for (const r of ladder) if (r.receive_usd > best.usd) best = { usd: r.receive_usd, method: `best_quote_$${r.sell_usd}_sale` };
  if (best.usd > 0) return { usd: round(best.usd, 0), method: best.method };
  // no route at all: upper bound is the quote side of the pools (~half of reserves)
  return { usd: round((reserveUsd || 0) / 2, 0), method: 'no_route_reserve_estimate' };
}

/* ---------------- wash / fake volume ---------------- */
export function washAnalysis(trades) {
  const rows = (trades?.data || []).map((t) => t.attributes);
  if (!rows.length) return null;
  const wallets = new Map();
  const sizeHits = new Map();
  let total = 0;
  for (const t of rows) {
    const v = num(t.volume_in_usd) || 0;
    total += v;
    const w = wallets.get(t.tx_from_address) || { buy: 0, sell: 0, n: 0 };
    if (t.kind === 'buy') w.buy += v; else w.sell += v;
    w.n++;
    wallets.set(t.tx_from_address, w);
    const key = t.tx_from_address + ':' + v.toFixed(2);
    sizeHits.set(key, (sizeHits.get(key) || 0) + 1);
  }
  if (total <= 0) return null;
  // Round-trip volume: same wallet both bought and sold in the window.
  let roundTrip = 0;
  for (const w of wallets.values()) roundTrip += 2 * Math.min(w.buy, w.sell);
  // Robotic repeats: same wallet, same dollar size, 3+ times.
  let repeat = 0;
  for (const t of rows) {
    const v = num(t.volume_in_usd) || 0;
    if (v > 1 && sizeHits.get(t.tx_from_address + ':' + v.toFixed(2)) >= 3) repeat += v;
  }
  const sorted = [...wallets.values()].map((w) => w.buy + w.sell).sort((a, b) => b - a);
  const top3 = sorted.slice(0, 3).reduce((a, b) => a + b, 0);
  const washPct = Math.min(1, Math.max(roundTrip, repeat) / total);
  return {
    sample_trades: rows.length,
    sample_volume_usd: round(total, 0),
    unique_wallets: wallets.size,
    round_trip_pct: round((roundTrip / total) * 100, 1),
    repeat_size_pct: round((repeat / total) * 100, 1),
    top3_wallet_share_pct: round((top3 / total) * 100, 1),
    suspected_wash_pct: round(washPct * 100, 1),
    window_from: rows[rows.length - 1]?.block_timestamp,
    window_to: rows[0]?.block_timestamp,
  };
}

/* ---------------- same-name impostors ---------------- */
async function sameName(mint, symbol, name) {
  if (!symbol) return null;
  let res;
  try { res = await cgSearchPools(symbol); } catch { return null; }
  if (!res) return null;
  const tokens = new Map();
  for (const inc of res.included || []) {
    if (inc.type !== 'token') continue;
    const a = inc.attributes;
    const sameSym = (a.symbol || '').toLowerCase() === symbol.toLowerCase();
    const sameName = name && (a.name || '').toLowerCase() === name.toLowerCase();
    if (sameSym || sameName) tokens.set(a.address, { address: a.address, name: a.name, symbol: a.symbol, coingecko_coin_id: a.coingecko_coin_id || null, liquidity_usd: 0 });
  }
  for (const p of res.data || []) {
    const baseId = p.relationships?.base_token?.data?.id || '';
    const addr = baseId.replace(/^solana_/, '');
    if (tokens.has(addr)) tokens.get(addr).liquidity_usd += num(p.attributes.reserve_in_usd) || 0;
  }
  if (!tokens.has(mint)) tokens.set(mint, { address: mint, name, symbol, coingecko_coin_id: null, liquidity_usd: 0, unseen: true });
  const list = [...tokens.values()].sort(
    (a, b) => (b.coingecko_coin_id ? 1 : 0) - (a.coingecko_coin_id ? 1 : 0) || b.liquidity_usd - a.liquidity_usd
  );
  const real = list[0];
  return {
    same_name_tokens: list.length,
    likely_real: real.address,
    this_is_likely_real: real.address === mint,
    candidates: list.slice(0, 6).map((t) => ({ ...t, liquidity_usd: round(t.liquidity_usd, 0) })),
  };
}

/* ---------------- verdict ---------------- */
function scoreIt(v) {
  const reasons = [];
  let s = 0;
  // depth: $0→0 … $1M→60 (log scale)
  const d = v.exit_depth_usd;
  s += d > 0 ? Math.min(60, Math.max(0, (Math.log10(d) / 6) * 60)) : 0;
  // realisation of displayed value on-chain: ≥10% → 25.
  // Tokens with a CoinGecko coin page usually also trade on centralised exchanges,
  // so a low on-chain ratio is not held against them.
  const ratio = v.sellable_ratio;
  s += v.coingecko_coin_id ? Math.max(15, Math.min(25, (ratio / 0.1) * 25)) : Math.min(25, (ratio / 0.1) * 25);
  if (ratio < 0.05) reasons.push(`Only ${fmtPct(ratio)} of the displayed ${v.displayed_label} can be sold on Solana right now`);
  if (d < 1000) reasons.push(d === 0 ? 'Even a $100 sale loses over 10%' : `Any sale above ~$${d.toLocaleString()} loses over 10%`);
  // CoinGecko's own pool/holder quality score
  s += ((v.gt_score || 0) / 100) * 15;

  // Round-trip volume also includes arbitrage bots, so only heavy churn is penalised.
  const w = v.wash?.suspected_wash_pct ?? 0;
  if (w >= 50) reasons.push(`${w}% of recent volume came from wallets trading both sides (wash or bots)`);
  s -= (Math.max(0, w - 40) / 60) * 30;
  if (v.turnover_x > 50) reasons.push(`24h volume is ${v.turnover_x}× the pool liquidity`);

  const f = v.flags;
  if (f.freeze_authority) { s -= 30; reasons.push('Issuer can freeze your tokens (freeze authority on)'); }
  if (f.mint_authority) { s -= 20; reasons.push('Issuer can still mint more supply'); }
  if (f.honeypot) { s = 0; reasons.push('Flagged as a honeypot'); }
  if (v.impostor && !v.impostor.this_is_likely_real) {
    s = Math.min(s, 10);
    reasons.push(`${v.impostor.same_name_tokens} tokens share this name; this is probably not the real one`);
  }
  s = Math.round(Math.max(0, Math.min(100, s)));
  const grade = s >= 65 ? 'SELLABLE' : s >= 35 ? 'THIN' : 'TRAP';
  return { score: s, grade, reasons };
}

export async function analyze(mint) {
  if (!isMint(mint)) throw new Error('Not a Solana mint address');
  const [tok, info, pools] = await Promise.all([cgToken(mint), cgTokenInfo(mint).catch(() => null), cgTokenPools(mint)]);
  if (!tok?.data) throw new Error('Token not found on CoinGecko');
  const a = tok.data.attributes;
  const ia = info?.data?.attributes || {};
  const price = num(a.price_usd);
  const decimals = num(a.decimals) ?? 0;
  const mcap = num(a.market_cap_usd);
  const fdv = num(a.fdv_usd);
  const displayed = mcap || fdv || 0;
  const displayedLabel = mcap ? 'market cap' : 'FDV';
  const supplyTokens = price ? displayed / price : 0;
  const reserve = num(a.total_reserve_in_usd) || 0;

  const poolRows = (pools?.data || []).map((p) => ({
    address: p.attributes.address,
    name: p.attributes.name,
    dex: p.relationships?.dex?.data?.id,
    reserve_usd: round(num(p.attributes.reserve_in_usd) || 0, 0),
    volume_24h_usd: round(num(p.attributes.volume_usd?.h24) || 0, 0),
    tx_24h: p.attributes.transactions?.h24,
  }));
  const topPool = poolRows[0];
  const volume24 = poolRows.reduce((x, p) => x + p.volume_24h_usd, 0) || num(a.volume_usd?.h24) || 0;

  const [ladder, trades, impostor] = await Promise.all([
    exitLadder(mint, price, decimals),
    topPool ? cgPoolTrades(topPool.address).catch(() => null) : null,
    sameName(mint, a.symbol, a.name),
  ]);
  const [cap, depth] = await Promise.all([
    sellableCap(mint, price, decimals, supplyTokens, reserve, ladder),
    exitDepth(mint, price, decimals, ladder),
  ]);
  const wash = washAnalysis(trades);

  const v = {
    mint,
    name: a.name,
    symbol: a.symbol,
    image: a.image_url && a.image_url !== 'missing.png' ? a.image_url : null,
    coingecko_coin_id: a.coingecko_coin_id || null,
    price_usd: price,
    displayed_value_usd: round(displayed, 0),
    displayed_label: displayedLabel,
    sellable_market_cap_usd: cap.usd,
    sellable_method: cap.method,
    sellable_ratio: displayed ? Math.min(1, cap.usd / displayed) : 0,
    exit_depth_usd: depth.usd,
    exit_depth_capped: depth.capped,
    exit_ladder: ladder,
    liquidity_usd: round(reserve, 0),
    volume_24h_usd: round(volume24, 0),
    turnover_x: reserve ? round(volume24 / reserve, 1) : null,
    pools: poolRows.slice(0, 5),
    wash,
    impostor,
    flags: {
      mint_authority: ia.mint_authority === 'yes',
      freeze_authority: ia.freeze_authority === 'yes',
      honeypot: ia.is_honeypot === 'yes',
      gt_verified: !!ia.gt_verified,
    },
    gt_score: ia.gt_score ? round(ia.gt_score, 1) : null,
    holders: ia.holders?.count ?? null,
    top10_holder_pct: num(ia.holders?.distribution_percentage?.top_10),
    data_source: `CoinGecko on-chain API (${cgMode()}) + Jupiter live quotes`,
    checked_at: new Date().toISOString(),
  };
  Object.assign(v, scoreIt(v));
  return v;
}

/* Light scan for leaderboards: displayed vs sellable + $1k haircut. ~2 quotes per token. */
export async function quickScan(t) {
  const { mint, price, decimals, displayed, label, name, symbol, image, reserve, volume24 } = t;
  if (mint === USDC || !price) return null;
  const supplyTokens = displayed / price;
  const k = await quoteSell(mint, usdToRaw(1000, price, decimals));
  const cap = await sellableCap(mint, price, decimals, supplyTokens, reserve, k ? [{ sell_usd: 1000, receive_usd: k.usd }] : []);
  return {
    mint, name, symbol, image,
    displayed_value_usd: round(displayed, 0),
    displayed_label: label,
    sellable_market_cap_usd: cap.usd,
    sellable_ratio: displayed ? Math.min(1, cap.usd / displayed) : 0,
    haircut_1k_pct: k ? round((1 - k.usd / 1000) * 100, 1) : 100,
    liquidity_usd: round(reserve, 0),
    volume_24h_usd: round(volume24, 0),
    turnover_x: reserve ? round(volume24 / reserve, 1) : null,
  };
}

function round(x, d) {
  const m = 10 ** d;
  return Math.round((x || 0) * m) / m;
}
function fmtPct(r) {
  return r < 0.001 ? '<0.1%' : (r * 100).toFixed(r < 0.1 ? 1 : 0) + '%';
}

/* Risk-only check for a holding row: exit depth, fake volume and token controls.
   Skips the whole-supply quotes and copycat search that a full verdict runs. */
export async function risk(mint) {
  if (!isMint(mint)) throw new Error('Not a Solana mint address');
  const [tok, info, pools] = await Promise.all([cgToken(mint), cgTokenInfo(mint).catch(() => null), cgTokenPools(mint)]);
  if (!tok?.data) throw new Error('Token not found on CoinGecko');
  const a = tok.data.attributes;
  const ia = info?.data?.attributes || {};
  const price = num(a.price_usd);
  const decimals = num(a.decimals) ?? 0;
  const top = pools?.data?.[0]?.attributes?.address;
  const [ladder, trades] = await Promise.all([exitLadder(mint, price, decimals), top ? cgPoolTrades(top).catch(() => null) : null]);
  const depth = await exitDepth(mint, price, decimals, ladder);
  const wash = washAnalysis(trades);
  return {
    mint,
    exit_depth_usd: depth.usd,
    exit_depth_capped: depth.capped,
    suspected_wash_pct: wash ? wash.suspected_wash_pct : null,
    flags: {
      mint_authority: ia.mint_authority === 'yes',
      freeze_authority: ia.freeze_authority === 'yes',
      honeypot: ia.is_honeypot === 'yes',
    },
    checked_at: new Date().toISOString(),
  };
}
