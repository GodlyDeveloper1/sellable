// Embeddable SVG badge: the latest verdict for a mint as recorded on Solana mainnet.
// Token teams put it on their site; anyone can click through and re-check it live.
import { latestVerdict } from '../lib/chain.js';
import { isMint } from '../lib/analyze.js';

const TONE = { SELLABLE: ['#1f3dff', '#ffffff'], THIN: ['#ffd400', '#0b0b0b'], TRAP: ['#ff2a1f', '#ffffff'], NONE: ['#ffffff', '#0b0b0b'] };
const money = (n) => (n >= 1e9 ? '$' + (n / 1e9).toFixed(2) + 'B' : n >= 1e6 ? '$' + (n / 1e6).toFixed(2) + 'M' : n >= 1e3 ? '$' + (n / 1e3).toFixed(1) + 'K' : '$' + Math.round(n));

export default async function handler(req, res) {
  const mint = String(req.query.mint || '');
  const v = isMint(mint) ? await latestVerdict(mint).catch(() => null) : null;
  const grade = v ? v.grade : 'NONE';
  const [bg, fg] = TONE[grade];
  const right = v ? `${grade} ${v.score} · ${money(v.sellable_market_cap_usd)} sellable` : 'not verified on-chain';
  const w = 112 + right.length * 7.4;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${Math.round(w)}" height="40" viewBox="0 0 ${Math.round(w)} 40" role="img" aria-label="Sellable: ${right}">
<rect x="1.5" y="1.5" width="${Math.round(w) - 3}" height="37" fill="#fff" stroke="#0b0b0b" stroke-width="3"/>
<rect x="1.5" y="1.5" width="104" height="37" fill="#0b0b0b"/>
<path d="M20 8 31 13v19H9V13z" fill="#ffd400"/><circle cx="20" cy="15" r="2.4" fill="#0b0b0b"/><path d="M12 27 28 21" stroke="#ff2a1f" stroke-width="3"/>
<text x="38" y="25" font-family="Montserrat,Arial,sans-serif" font-weight="900" font-size="12" letter-spacing="1.6" fill="#ffd400">SELLABLE</text>
<rect x="105.5" y="1.5" width="${Math.round(w) - 107}" height="37" fill="${bg}"/>
<text x="117" y="25" font-family="Montserrat,Arial,sans-serif" font-weight="800" font-size="12.5" fill="${fg}">${right}</text>
<line x1="105.5" y1="1.5" x2="105.5" y2="38.5" stroke="#0b0b0b" stroke-width="3"/>
</svg>`;
  res.setHeader('Content-Type', 'image/svg+xml');
  res.setHeader('Cache-Control', 's-maxage=60, stale-while-revalidate=600');
  res.status(200).send(svg);
}
