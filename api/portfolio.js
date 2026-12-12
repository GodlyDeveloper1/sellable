// Values a list of holdings. The browser reads balances from public Solana RPC and sends only
// { mint, amount, decimals } here, so the wallet address never reaches this server.
import { cgTokensMulti } from '../lib/coingecko.js';
import { quoteSell } from '../lib/jupiter.js';
import { isMint } from '../lib/analyze.js';

const MAX_PRICED = 15;
const r2 = (x) => Math.round((x || 0) * 100) / 100;

async function pool(items, n, fn) {
  const out = new Array(items.length);
  let i = 0;
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => {
    while (i < items.length) { const k = i++; out[k] = await fn(items[k]).catch(() => null); }
  }));
  return out;
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST { holdings: [{ mint, amount, decimals }] }' });
  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body || {};
    const holdings = (body.holdings || [])
      .filter((h) => isMint(h.mint) && /^\d+$/.test(String(h.amount)) && BigInt(h.amount) > 0n)
      .slice(0, 120);
    if (!holdings.length) return res.status(200).json({ tokens: [], unpriced: [], totals: { displayed_usd: 0, sellable_usd: 0 } });

    // prices + metadata, 30 mints per call
    const meta = new Map();
    for (let i = 0; i < holdings.length; i += 30) {
      const j = await cgTokensMulti(holdings.slice(i, i + 30).map((h) => h.mint)).catch(() => null);
      for (const t of j?.data || []) meta.set(t.attributes.address, t.attributes);
    }
    const rows = holdings.map((h) => {
      const a = meta.get(h.mint);
      const ui = Number(h.amount) / 10 ** (Number(h.decimals) || 0);
      const price = a?.price_usd ? Number(a.price_usd) : null;
      return {
        mint: h.mint, amount: String(h.amount), decimals: Number(h.decimals) || 0, balance: ui,
        symbol: a?.symbol || null, name: a?.name || null,
        image: a?.image_url && a.image_url !== 'missing.png' ? a.image_url : null,
        price_usd: price, displayed_usd: price ? r2(ui * price) : null,
      };
    });
    const priced = rows.filter((r) => r.displayed_usd >= 0.01).sort((a, b) => b.displayed_usd - a.displayed_usd);
    const top = priced.slice(0, MAX_PRICED);

    // live quote for selling the exact balance
    const quotes = await pool(top, 5, (r) => quoteSell(r.mint, BigInt(r.amount)));
    top.forEach((r, i) => {
      const q = quotes[i];
      r.sellable_usd = q ? r2(Math.min(q.usd, r.displayed_usd * 1.05)) : 0;
      r.kept = r.displayed_usd ? Math.min(1, r.sellable_usd / r.displayed_usd) : 0;
      r.gap_usd = r2(r.displayed_usd - r.sellable_usd);
      r.route = q?.route || [];
    });
    top.sort((a, b) => b.gap_usd - a.gap_usd);
    const totals = {
      displayed_usd: r2(top.reduce((s, r) => s + r.displayed_usd, 0)),
      sellable_usd: r2(top.reduce((s, r) => s + r.sellable_usd, 0)),
    };
    res.status(200).json({
      tokens: top,
      more_priced: priced.length - top.length,
      unpriced: rows.filter((r) => !(r.displayed_usd >= 0.01)).map(({ mint, balance, symbol }) => ({ mint, balance, symbol })),
      totals,
      checked_at: new Date().toISOString(),
    });
  } catch (e) {
    res.status(502).json({ error: e.message });
  }
}
