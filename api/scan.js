import { analyze, isMint } from '../lib/analyze.js';
import { latestVerdict } from '../lib/chain.js';

export default async function handler(req, res) {
  const mint = String(req.query.mint || '').trim();
  if (!isMint(mint)) return res.status(400).json({ error: 'Pass ?mint=<Solana token mint address>' });
  try {
    const [v, onchain] = await Promise.all([analyze(mint), latestVerdict(mint).catch(() => null)]);
    res.setHeader('Cache-Control', 's-maxage=60, stale-while-revalidate=300');
    res.status(200).json({ ...v, onchain_verdict: onchain });
  } catch (e) {
    res.status(e.message.includes('not found') ? 404 : 502).json({ error: e.message });
  }
}
