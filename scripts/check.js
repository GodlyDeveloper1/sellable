// Quick end-to-end check from Terminal:  npm run check  (optionally: npm run check -- <mint>)
import { readFileSync, existsSync } from 'node:fs';
if (existsSync('.env')) {
  for (const line of readFileSync('.env', 'utf8').split('\n')) {
    const m = line.match(/^\s*([A-Z_]+)\s*=\s*(.*)\s*$/);
    if (m && !(m[1] in process.env)) process.env[m[1]] = m[2];
  }
}
const { analyze } = await import('../lib/analyze.js');
const { cgMode } = await import('../lib/coingecko.js');
const mint = process.argv[2] || 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263';
console.log(`CoinGecko mode: ${cgMode()}  (key ${process.env.COINGECKO_API_KEY ? 'loaded from .env' : 'not set'})`);
const v = await analyze(mint);
console.log(`\n${v.symbol}  ${v.grade} ${v.score}/100`);
console.log(`Displayed ${v.displayed_label}: $${v.displayed_value_usd.toLocaleString()}`);
console.log(`Sellable market cap:  $${v.sellable_market_cap_usd.toLocaleString()}  (${(v.sellable_ratio * 100).toFixed(3)}%)`);
console.log(`Exit depth (<=10% loss): $${v.exit_depth_usd.toLocaleString()}`);
for (const r of v.exit_ladder) console.log(`  sell $${r.sell_usd.toLocaleString().padEnd(9)} -> get $${r.receive_usd.toLocaleString()}`);
if (v.wash) console.log(`Round-trip volume: ${v.wash.suspected_wash_pct}%`);
if (v.impostor) console.log(`Same-name tokens: ${v.impostor.same_name_tokens}, this is real: ${v.impostor.this_is_likely_real}`);
console.log('Reasons:', v.reasons.join(' | ') || 'none');
