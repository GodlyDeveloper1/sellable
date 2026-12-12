import { risk, isMint } from '../lib/analyze.js';

export default async function handler(req, res) {
  const mint = String(req.query.mint || '').trim();
  if (!isMint(mint)) return res.status(400).json({ error: 'Pass ?mint=<Solana token mint address>' });
  try {
    res.setHeader('Cache-Control', 's-maxage=120, stale-while-revalidate=600');
    res.status(200).json(await risk(mint));
  } catch (e) {
    res.status(e.message.includes('not found') ? 404 : 502).json({ error: e.message });
  }
}
