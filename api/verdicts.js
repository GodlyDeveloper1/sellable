import { publishedVerdicts, PUBLISHER } from '../lib/chain.js';

export default async function handler(req, res) {
  try {
    let list = await publishedVerdicts();
    if (req.query.mint) list = list.filter((v) => v.mint === req.query.mint);
    res.setHeader('Cache-Control', 's-maxage=15, stale-while-revalidate=60');
    res.status(200).json({ publisher: PUBLISHER || null, count: list.length, verdicts: list.slice(0, 200) });
  } catch (e) {
    res.status(502).json({ error: e.message });
  }
}
