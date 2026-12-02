// CoinGecko on-chain API client. The key never leaves the server.
// Swap Demo -> Analyst by changing COINGECKO_API_KEY and COINGECKO_PLAN in .env.

const PLAN = (process.env.COINGECKO_PLAN || 'demo').toLowerCase(); // demo | pro
const KEY = process.env.COINGECKO_API_KEY || '';

const BASES = {
  pro: 'https://pro-api.coingecko.com/api/v3/onchain',
  demo: 'https://api.coingecko.com/api/v3/onchain',
  // Keyless fallback: CoinGecko's own public on-chain API (GeckoTerminal), 30 calls/min.
  public: 'https://api.geckoterminal.com/api/v2',
};

export function cgMode() {
  if (!KEY) return 'public';
  return PLAN === 'pro' || PLAN === 'analyst' ? 'pro' : 'demo';
}

const cache = new Map();

export async function cg(path, { ttl = 60_000 } = {}) {
  const mode = cgMode();
  const url = BASES[mode] + path;
  const hit = cache.get(url);
  if (hit && Date.now() - hit.t < ttl) return hit.v;
  const headers = { accept: 'application/json' };
  if (mode === 'pro') headers['x-cg-pro-api-key'] = KEY;
  if (mode === 'demo') headers['x-cg-demo-api-key'] = KEY;

  let lastErr;
  for (let attempt = 0; attempt < 3; attempt++) {
    const r = await fetch(url, { headers });
    if (r.status === 429) {
      lastErr = new Error('CoinGecko rate limit (429)');
      await new Promise((res) => setTimeout(res, 1500 * (attempt + 1)));
      continue;
    }
    if (r.status === 404) return null;
    if (!r.ok) throw new Error(`CoinGecko ${r.status} on ${path}`);
    const v = await r.json();
    cache.set(url, { t: Date.now(), v });
    if (cache.size > 500) cache.delete(cache.keys().next().value);
    return v;
  }
  throw lastErr;
}

const N = 'solana';
export const cgToken = (mint) => cg(`/networks/${N}/tokens/${mint}`);
export const cgTokenInfo = (mint) => cg(`/networks/${N}/tokens/${mint}/info`, { ttl: 600_000 });
export const cgTokenPools = (mint) => cg(`/networks/${N}/tokens/${mint}/pools?page=1`);
export const cgPoolTrades = (pool) => cg(`/networks/${N}/pools/${pool}/trades`, { ttl: 30_000 });
export const cgTokensMulti = (mints) => cg(`/networks/${N}/tokens/multi/${mints.join(',')}`);
export const cgTrendingPools = () => cg(`/networks/${N}/trending_pools?include=base_token&page=1`, { ttl: 180_000 });
export const cgSearchPools = (q) =>
  cg(`/search/pools?query=${encodeURIComponent(q)}&network=${N}&include=base_token&page=1`, { ttl: 300_000 });
