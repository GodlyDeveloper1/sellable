import { trendingBoard } from '../lib/trending.js';

export default async function handler(req, res) {
  try {
    const board = await trendingBoard(Math.min(12, Number(req.query.limit) || 10));
    res.setHeader('Cache-Control', 's-maxage=300, stale-while-revalidate=900');
    res.status(200).json(board);
  } catch (e) {
    res.status(502).json({ error: e.message });
  }
}
