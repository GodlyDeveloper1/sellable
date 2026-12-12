// Token check: scan a mint and render the verdict bento.
import { $, $$, esc, usd, full, pct, api, countUp, solscan, stamp } from './core.js';
import { starBtn } from './watch.js';

const gradeTone = { SELLABLE: 't-blue', THIN: 't-yellow', TRAP: 't-red' };

export async function scan(mint) {
  mint = mint.trim();
  if (!mint) return;
  history.replaceState(null, '', '/check?mint=' + mint);
  const box = $('#result');
  box.className = 'bento';
  box.innerHTML = `<div class="skeleton"><span class="bars"><i></i><i></i><i></i></span> Quoting real exits across Solana…</div>`;
  box.scrollIntoView({ behavior: 'smooth', block: 'start' });
  try {
    render(await api('/api/scan?mint=' + encodeURIComponent(mint)));
  } catch (e) {
    box.innerHTML = `<div class="tile t-red span-12"><h4>Couldn't scan</h4><p class="big" style="font-size:clamp(28px,3vw,44px)">${esc(e.message)}</p></div>`;
  }
}

export function render(v) {
  const box = $('#result');
  const C = 2 * Math.PI * 48;
  const maxBar = Math.max(v.displayed_value_usd, 1);
  const washOn = Math.round(v.wash?.suspected_wash_pct ?? 0);
  const imp = v.impostor;
  const f = v.flags;
  const oc = v.onchain_verdict;
  const tiles = [];

  tiles.push(`
  <div class="tile ${gradeTone[v.grade]} span-5">
    <div class="who">${v.image ? `<img src="${esc(v.image)}" alt="">` : ''}<div><p class="nm">${esc(v.symbol)}</p><p class="mint">${esc(v.mint)}</p></div></div>
    <svg class="ring" viewBox="0 0 120 120"><circle class="bg" cx="60" cy="60" r="48"/><circle class="fg" cx="60" cy="60" r="48" stroke-dasharray="${C}" stroke-dashoffset="${C}" data-to="${C * (1 - v.score / 100)}"/><text x="60" y="60">${v.score}</text></svg>
    <p class="grade">${v.grade}</p>
    <ul class="reasons">${(v.reasons.length ? v.reasons : ['No major exit risks found']).map((r) => `<li>${esc(r)}</li>`).join('')}</ul>
  </div>`);

  tiles.push(`
  <div class="tile span-7" style="animation-delay:.08s">
    <h4>Displayed vs actually sellable</h4>
    <div class="vs">
      <div class="row"><p>Displayed ${esc(v.displayed_label)} <b>${full(v.displayed_value_usd)}</b></p><div class="barbox"><div class="fill k" data-w="100"></div></div></div>
      <div class="row"><p>Sellable market cap <b>${full(v.sellable_market_cap_usd)}</b></p><div class="barbox"><div class="fill b" data-w="${(v.sellable_market_cap_usd / maxBar) * 100}"></div></div></div>
    </div>
    <p class="ratio-note">If every holder sold on Solana right now, they'd get <b>${pct(v.sellable_ratio)}</b> of the displayed number.</p>
  </div>`);

  tiles.push(`
  <div class="tile t-ink span-7" style="animation-delay:.16s">
    <h4>Exit ladder · live Jupiter quotes</h4>
    <div class="ladder">${v.exit_ladder.map((r) => {
      const got = Math.max(0, r.receive_usd);
      return `<div class="lrow"><span>Sell ${usd(r.sell_usd)}</span><span class="lb"><i data-w="${Math.min(100, (got / r.sell_usd) * 100)}"></i></span><span class="hc ${r.haircut_pct > 10 ? 'bad' : ''}">get ${usd(got)}</span></div>`;
    }).join('')}</div>
    <p class="sub">Bars show how much of each sale reaches your wallet. Red means you lose over 10%.</p>
  </div>`);

  tiles.push(`
  <div class="tile t-yellow span-5" style="animation-delay:.24s">
    <h4>Exit depth</h4>
    <p class="big" data-count="${v.exit_depth_usd}">${full(v.exit_depth_usd)}</p>
    <p class="sub">The biggest single sale that loses no more than 10%${v.exit_depth_capped ? ' (over $1M)' : ''}. Size your position below this.</p>
  </div>`);

  if (v.wash) tiles.push(`
    <div class="tile ${washOn >= 50 ? 't-red' : ''} span-6" style="animation-delay:.32s">
      <h4>Volume that isn't real demand</h4>
      <p class="big">${washOn}%</p>
      <div class="dotgrid">${Array.from({ length: 100 }, (_, i) => `<i class="${i < washOn ? 'on' : ''}"></i>`).join('')}</div>
      <p class="sub">Of the last ${v.wash.sample_trades} trades in the top pool, ${v.wash.round_trip_pct}% of volume came from wallets that both bought and sold; ${v.wash.repeat_size_pct}% were identical repeated sizes; top 3 wallets did ${v.wash.top3_wallet_share_pct}%. 24h volume is ${v.turnover_x ?? '–'}× liquidity.</p>
    </div>`);

  if (imp) tiles.push(`
    <div class="tile ${imp.this_is_likely_real ? 't-blue' : 't-red'} span-6" style="animation-delay:.4s">
      <h4>Same-name check · ${imp.same_name_tokens} token${imp.same_name_tokens > 1 ? 's' : ''} called ${esc(v.symbol)}</h4>
      <p class="big" style="font-size:clamp(30px,3.4vw,48px)">${imp.this_is_likely_real ? 'This is the real one' : 'Probably a copy'}</p>
      <ul class="cands">${imp.candidates.map((c) => `<li class="${c.address === v.mint ? 'me' : ''}"><code>${esc(c.address)}</code><span>${c.address === imp.likely_real ? '<span class="badge">REAL</span> ' : ''}${usd(c.liquidity_usd)} liq${c.coingecko_coin_id ? ' · CG listed' : ''}</span></li>`).join('')}</ul>
    </div>`);

  tiles.push(`
  <div class="tile span-6" style="animation-delay:.48s">
    <h4>Token controls · CoinGecko token info</h4>
    <div class="flags">
      <span class="flag ${f.freeze_authority ? 'bad' : 'good'}">Freeze authority ${f.freeze_authority ? 'ON' : 'off'}</span>
      <span class="flag ${f.mint_authority ? 'bad' : 'good'}">Mint authority ${f.mint_authority ? 'ON' : 'off'}</span>
      <span class="flag ${f.honeypot ? 'bad' : ''}">Honeypot ${f.honeypot ? 'YES' : 'not flagged'}</span>
      ${v.gt_score != null ? `<span class="flag">GT score ${v.gt_score}</span>` : ''}
      ${v.holders != null ? `<span class="flag">${Number(v.holders).toLocaleString()} holders</span>` : ''}
      ${v.top10_holder_pct != null ? `<span class="flag ${v.top10_holder_pct > 50 ? 'bad' : ''}">Top 10 hold ${v.top10_holder_pct.toFixed(1)}%</span>` : ''}
    </div>
    <p class="sub">Liquidity ${full(v.liquidity_usd)} across ${v.pools.length} pool${v.pools.length === 1 ? '' : 's'} · 24h volume ${full(v.volume_24h_usd)}</p>
  </div>`);

  tiles.push(`
  <div class="tile t-ink span-6" style="animation-delay:.56s">
    <h4>Record this verdict on Solana mainnet</h4>
    ${oc ? `<p class="sub">Last recorded: <b>${oc.grade} ${oc.score}/100</b> on ${new Date(oc.checked_at).toLocaleString()} · <a href="${solscan(oc.signature)}" target="_blank" rel="noopener">view tx</a></p>` : '<p class="sub">Not recorded yet.</p>'}
    <p class="sub">Writes one Memo with the grade, score, displayed and sellable value. Signed in your wallet. Cost: <b>0.000005 SOL</b>.</p>
    <p style="margin-top:16px;display:flex;gap:10px;flex-wrap:wrap"><button class="btn" id="stampOne">Stamp on Solana</button><a class="ghost" style="background:transparent;color:inherit;border-color:currentColor" href="/api/badge?mint=${esc(v.mint)}" target="_blank" rel="noopener">Badge</a>${starBtn(v)}</p>
    <span class="sig" id="stampOut"></span>
  </div>`);

  box.innerHTML = tiles.join('') +
    `<p class="sub" style="grid-column:span 12;font-size:12px;font-weight:600">Data provided by <a href="https://www.coingecko.com/en/api" target="_blank" rel="noopener">CoinGecko</a> on-chain API · quotes by Jupiter · checked ${new Date(v.checked_at).toLocaleTimeString()} · <a href="/methodology">how this is computed</a></p>`;

  requestAnimationFrame(() => setTimeout(() => {
    $$('[data-w]', box).forEach((el) => (el.style.width = Math.max(0, Math.min(100, +el.dataset.w)) + '%'));
    $$('.ring .fg', box).forEach((c) => (c.style.strokeDashoffset = c.dataset.to));
    $$('[data-count]', box).forEach((el) => countUp(el, +el.dataset.count));
  }, 120));
  $('#stampOne').onclick = () => stamp([v], $('#stampOut'));
}

export function initCheck() {
  $('#scanForm').addEventListener('submit', (e) => { e.preventDefault(); scan($('#mintInput').value); });
  document.addEventListener('click', (e) => {
    const c = e.target.closest('.chip[data-mint]');
    if (c) { $('#mintInput').value = c.dataset.mint; scan(c.dataset.mint); }
  });
  const q = new URLSearchParams(location.search).get('mint');
  if (q) { $('#mintInput').value = q; scan(q); }
  api('/api/trending').then((b) => {
    $('#tryChips').innerHTML = b.tokens.slice(0, 5).map((t) => `<button class="chip" data-mint="${esc(t.mint)}">${esc(t.symbol)}</button>`).join('');
  }).catch(() => {});
}
