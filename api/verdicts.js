import { publishedVerdicts, PUBLISHER } from '../lib/chain.js';

export default async function handler(req, res) {
  try {
    const all = await publishedVerdicts();
    const list = req.query.mint ? all.filter((v) => v.mint === req.query.mint) : all;
    const totals = {
      mints: new Set(list.map((v) => v.mint)).size,
      transactions: new Set(list.map((v) => v.signature)).size,
      displayed_usd: list.reduce((a, v) => a + v.displayed_value_usd, 0),
      sellable_usd: list.reduce((a, v) => a + v.sellable_market_cap_usd, 0),
      traps: list.filter((v) => v.grade === 'TRAP').length,
      thin: list.filter((v) => v.grade === 'THIN').length,
      sellable: list.filter((v) => v.grade === 'SELLABLE').length,
      latest_slot: list[0]?.slot ?? null,
    };
    res.setHeader('Cache-Control', 's-maxage=15, stale-while-revalidate=60');
    res.status(200).json({ publisher: PUBLISHER || null, read_at: new Date().toISOString(), count: list.length, totals, verdicts: list.slice(0, 200) });
  } catch (e) {
    res.status(502).json({ error: e.message });
  }
}
