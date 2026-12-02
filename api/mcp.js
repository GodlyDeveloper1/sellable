// Sellable MCP server (stateless Streamable HTTP). Trading agents call `check_sellable` before buying.
//   claude mcp add --transport http sellable https://<your-app>.vercel.app/api/mcp
import { analyze, isMint } from '../lib/analyze.js';
import { trendingBoard } from '../lib/trending.js';
import { latestVerdict, PUBLISHER } from '../lib/chain.js';

const TOOLS = [
  {
    name: 'check_sellable',
    description:
      'Before buying a Solana token, check what you could actually sell it for. Returns displayed market cap vs Sellable Market Cap (best live exit across all Solana DEXes), the exit ladder at $100/$1k/$10k/$100k/$1M, exit depth (largest sale losing ≤10%), suspected wash volume, freeze/mint authority, same-name impostors, a 0–100 score and a SELLABLE / THIN / TRAP grade, plus the latest verdict recorded on Solana mainnet.',
    inputSchema: {
      type: 'object',
      properties: { mint: { type: 'string', description: 'Solana token mint address' } },
      required: ['mint'],
    },
  },
  {
    name: 'max_safe_size',
    description: 'Largest USD position in a Solana token you could exit in one sale while losing at most `max_loss_pct` (default 10%).',
    inputSchema: {
      type: 'object',
      properties: { mint: { type: 'string' }, max_loss_pct: { type: 'number', default: 10 } },
      required: ['mint'],
    },
  },
  {
    name: 'trending_reality_check',
    description: "Today's trending Solana tokens on CoinGecko, each with displayed value vs what is actually sellable.",
    inputSchema: { type: 'object', properties: { limit: { type: 'number', default: 8 } } },
  },
];

async function callTool(name, args = {}) {
  if (name === 'check_sellable') {
    if (!isMint(args.mint)) throw new Error('mint must be a Solana mint address');
    const [v, onchain] = await Promise.all([analyze(args.mint), latestVerdict(args.mint).catch(() => null)]);
    const summary =
      `${v.symbol}: ${v.grade} (${v.score}/100). Displayed ${v.displayed_label} $${v.displayed_value_usd.toLocaleString()}, ` +
      `sellable $${v.sellable_market_cap_usd.toLocaleString()} (${(v.sellable_ratio * 100).toFixed(2)}%). ` +
      `Exit depth at ≤10% loss: $${v.exit_depth_usd.toLocaleString()}. ` +
      (v.reasons.length ? 'Risks: ' + v.reasons.join('; ') + '.' : 'No major exit risks found.');
    return { summary, verdict: { ...v, onchain_verdict: onchain, publisher: PUBLISHER || null } };
  }
  if (name === 'max_safe_size') {
    if (!isMint(args.mint)) throw new Error('mint must be a Solana mint address');
    const v = await analyze(args.mint);
    const lim = Number(args.max_loss_pct ?? 10);
    const fits = v.exit_ladder.filter((r) => r.receive_usd > 0 && r.haircut_pct <= lim);
    const best = lim === 10 ? v.exit_depth_usd : fits.length ? fits[fits.length - 1].sell_usd : 0;
    return {
      summary: `Largest single exit in ${v.symbol} losing ≤${lim}%: about $${best.toLocaleString()}.`,
      max_position_usd: best,
      exit_ladder: v.exit_ladder,
    };
  }
  if (name === 'trending_reality_check') {
    const b = await trendingBoard(Math.min(12, args.limit || 8));
    return {
      summary: b.tokens
        .map((t) => `${t.symbol}: $${t.displayed_value_usd.toLocaleString()} shown, $${t.sellable_market_cap_usd.toLocaleString()} sellable`)
        .join('\n'),
      ...b,
    };
  }
  throw new Error('Unknown tool ' + name);
}

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Headers', 'content-type, mcp-session-id, mcp-protocol-version');
  if (req.method === 'OPTIONS') return res.status(204).end();
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST JSON-RPC to this endpoint' });

  const msg = typeof req.body === 'string' ? JSON.parse(req.body) : req.body;
  const reply = (result) => res.status(200).json({ jsonrpc: '2.0', id: msg.id, result });
  const fail = (code, message) => res.status(200).json({ jsonrpc: '2.0', id: msg.id ?? null, error: { code, message } });

  try {
    switch (msg.method) {
      case 'initialize':
        return reply({
          protocolVersion: msg.params?.protocolVersion || '2025-06-18',
          capabilities: { tools: {} },
          serverInfo: { name: 'sellable', version: '1.0.0' },
          instructions: 'Call check_sellable with a Solana mint before buying any long-tail token. Data: CoinGecko on-chain API + Jupiter quotes.',
        });
      case 'notifications/initialized':
        return res.status(202).end();
      case 'ping':
        return reply({});
      case 'tools/list':
        return reply({ tools: TOOLS });
      case 'tools/call': {
        const out = await callTool(msg.params?.name, msg.params?.arguments);
        return reply({
          content: [{ type: 'text', text: out.summary + '\n\n' + JSON.stringify(out, null, 2) }],
          structuredContent: out,
        });
      }
      default:
        return fail(-32601, 'Method not found');
    }
  } catch (e) {
    if (msg.method === 'tools/call') return reply({ isError: true, content: [{ type: 'text', text: e.message }] });
    return fail(-32603, e.message);
  }
}
