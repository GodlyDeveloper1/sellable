import './style.css';
import { encodeVerdict } from '../lib/verdict-memo.js';

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const usd = (n) => {
  n = Number(n) || 0;
  const t = (x, d) => x.toFixed(d).replace(/\.0+$|(\.\d*?)0+$/, '$1');
  if (n >= 1e9) return '$' + t(n / 1e9, 2) + 'B';
  if (n >= 1e6) return '$' + t(n / 1e6, 2) + 'M';
  if (n >= 1e4) return '$' + t(n / 1e3, 1) + 'K';
  return '$' + n.toLocaleString(undefined, { maximumFractionDigits: n < 10 ? 2 : 0 });
};
const full = (n) => '$' + Math.round(Number(n) || 0).toLocaleString();
const pct = (r) => (r < 0.0001 ? '<0.01%' : (r * 100).toFixed(r < 0.01 ? 2 : r < 0.1 ? 1 : 0) + '%');
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const solscan = (sig) => `https://solscan.io/tx/${sig}`;

let CONFIG = { publisher: null, rpc: 'https://solana-rpc.publicnode.com' };
let current = null;
let board = null;
let wallet = null;

function toast(html, ms = 5000) {
  const t = $('#toast');
  t.innerHTML = html;
  t.classList.add('show');
  clearTimeout(toast.h);
  toast.h = setTimeout(() => t.classList.remove('show'), ms);
}

async function api(path) {
  const r = await fetch(path);
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || `Request failed (${r.status})`);
  return j;
}

/* ---------------- scroll effects ---------------- */
const io = new IntersectionObserver(
  (entries) => entries.forEach((e) => e.isIntersecting && (e.target.classList.add('in'), io.unobserve(e.target))),
  { threshold: 0.15 }
);
const watch = (root = document) => $$('.reveal, .wipe', root).forEach((el) => io.observe(el));

function countUp(el, to, fmt = full, ms = 1400) {
  const start = performance.now();
  const step = (t) => {
    const k = Math.max(0, Math.min(1, (t - start) / ms));
    const e = 1 - Math.pow(1 - k, 4);
    el.textContent = fmt(to * e);
    if (k < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

window.addEventListener('scroll', () => {
  const h = document.documentElement;
  $('#progress').style.width = (h.scrollTop / (h.scrollHeight - h.clientHeight)) * 100 + '%';
}, { passive: true });

// sticky "how it works" number changes colour with each step
const COLORS = { yellow: ['#ffd400', '#0b0b0b'], blue: ['#1f3dff', '#ffffff'], red: ['#ff2a1f', '#ffffff'], ink: ['#0b0b0b', '#ffd400'] };
const stepIO = new IntersectionObserver(
  (entries) => entries.forEach((e) => {
    if (!e.isIntersecting) return;
    const n = $('#howNum');
    const [bg, fg] = COLORS[e.target.dataset.color];
    n.textContent = e.target.dataset.step;
    n.style.background = bg;
    n.style.color = fg;
  }),
  { threshold: 0.55 }
);
$$('.step').forEach((s) => stepIO.observe(s));

/* ---------------- hero price tag ---------------- */
function setHero(t) {
  const tag = $('#heroTag');
  tag.classList.remove('go');
  void tag.offsetWidth;
  $('#heroSym').textContent = (t.symbol || '').toUpperCase();
  $('#heroShown').textContent = full(t.displayed_value_usd);
  countUp($('#heroReal'), t.sellable_market_cap_usd);
  $('#heroRatio').textContent = pct(t.sellable_ratio);
  tag.classList.add('go');
}
$('#heroTag').classList.add('go');

/* ---------------- scan ---------------- */
async function scan(mint) {
  mint = mint.trim();
  if (!mint) return;
  history.replaceState(null, '', '?mint=' + mint);
  const box = $('#result');
  box.className = 'bento';
  box.innerHTML = `<div class="skeleton"><span class="bars"><i></i><i></i><i></i></span> Quoting real exits across Solana…</div>`;
  $('#scan').scrollIntoView({ behavior: 'smooth' });
  try {
    current = await api('/api/scan?mint=' + encodeURIComponent(mint));
    render(current);
  } catch (e) {
    box.innerHTML = `<div class="tile t-red span-12"><h4>Couldn't scan</h4><p class="big">${esc(e.message)}</p></div>`;
  }
}

const gradeTone = { SELLABLE: 't-blue', THIN: 't-yellow', TRAP: 't-red' };

function render(v) {
  const box = $('#result');
  const C = 2 * Math.PI * 48;
  const maxBar = Math.max(v.displayed_value_usd, 1);
  const washOn = Math.round(v.wash?.suspected_wash_pct ?? 0);
  const imp = v.impostor;
  const tiles = [];

  tiles.push(`
  <div class="tile ${gradeTone[v.grade]} span-5" style="animation-delay:0s">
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
    <div class="ladder">${v.exit_ladder
      .map((r) => {
        const got = Math.max(0, r.receive_usd);
        const bad = r.haircut_pct > 10;
        return `<div class="lrow"><span>Sell ${usd(r.sell_usd)}</span><span class="lb"><i data-w="${Math.min(100, (got / r.sell_usd) * 100)}"></i></span><span class="hc ${bad ? 'bad' : ''}">get ${usd(got)}</span></div>`;
      })
      .join('')}</div>
    <p class="sub">Bars show how much of each sale reaches your wallet. Red means you lose over 10%.</p>
  </div>`);

  tiles.push(`
  <div class="tile t-yellow span-5" style="animation-delay:.24s">
    <h4>Exit depth</h4>
    <p class="big" data-count="${v.exit_depth_usd}">$0</p>
    <p class="sub">The biggest single sale that loses no more than 10%${v.exit_depth_capped ? ' (over $1M)' : ''}. Size your position below this.</p>
  </div>`);

  if (v.wash) {
    tiles.push(`
    <div class="tile ${washOn >= 50 ? 't-red' : ''} span-6" style="animation-delay:.32s">
      <h4>Volume that isn't real demand</h4>
      <p class="big">${washOn}%</p>
      <div class="dotgrid">${Array.from({ length: 100 }, (_, i) => `<i class="${i < washOn ? 'on' : ''}"></i>`).join('')}</div>
      <p class="sub">Of the last ${v.wash.sample_trades} trades in the top pool, ${v.wash.round_trip_pct}% of volume came from wallets that both bought and sold; ${v.wash.repeat_size_pct}% were identical repeated sizes; top 3 wallets did ${v.wash.top3_wallet_share_pct}%. 24h volume is ${v.turnover_x ?? '–'}× liquidity.</p>
    </div>`);
  }

  if (imp) {
    tiles.push(`
    <div class="tile ${imp.this_is_likely_real ? 't-blue' : 't-red'} span-6" style="animation-delay:.4s">
      <h4>Same-name check · ${imp.same_name_tokens} token${imp.same_name_tokens > 1 ? 's' : ''} called ${esc(v.symbol)}</h4>
      <p class="big" style="font-size:clamp(30px,3.4vw,48px)">${imp.this_is_likely_real ? 'This is the real one' : 'Probably a copy'}</p>
      <ul class="cands">${imp.candidates
        .map((c) => `<li class="${c.address === v.mint ? 'me' : ''}"><code>${esc(c.address)}</code><span>${c.address === imp.likely_real ? '<span class="badge">REAL</span> ' : ''}${usd(c.liquidity_usd)} liq${c.coingecko_coin_id ? ' · CG listed' : ''}</span></li>`)
        .join('')}</ul>
    </div>`);
  }

  const f = v.flags;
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

  const oc = v.onchain_verdict;
  tiles.push(`
  <div class="tile t-ink span-6" style="animation-delay:.56s">
    <h4>Record this verdict on Solana mainnet</h4>
    ${oc ? `<p class="sub">Last recorded: <b>${oc.grade} ${oc.score}/100</b> on ${new Date(oc.checked_at).toLocaleString()} · <a href="${solscan(oc.signature)}" target="_blank" rel="noopener">view tx</a></p>` : '<p class="sub">Not recorded yet.</p>'}
    <p class="sub">Writes one Memo with the grade, score, displayed and sellable value. Signed in Phantom. Cost: <b>0.000005 SOL</b>.</p>
    <p style="margin-top:16px"><button class="btn" id="stampOne">Stamp on Solana</button></p>
    <span class="sig" id="stampOut"></span>
  </div>`);

  box.innerHTML = tiles.join('');
  box.insertAdjacentHTML('beforeend', `<p class="sub span-12" style="grid-column:span 12;font-size:12px;font-weight:600">Data provided by <a href="https://www.coingecko.com/en/api" target="_blank" rel="noopener">CoinGecko</a> on-chain API · quotes by Jupiter · checked ${new Date(v.checked_at).toLocaleTimeString()}</p>`);

  requestAnimationFrame(() =>
    setTimeout(() => {
      $$('[data-w]', box).forEach((el) => (el.style.width = Math.max(0, Math.min(100, +el.dataset.w)) + '%'));
      $$('.ring .fg', box).forEach((c) => (c.style.strokeDashoffset = c.dataset.to));
      $$('[data-count]', box).forEach((el) => countUp(el, +el.dataset.count));
    }, 120)
  );
  setHero(v);
  $('#stampOne').onclick = () => stamp([v], $('#stampOut'));
}

/* ---------------- board ---------------- */
async function loadBoard() {
  try {
    board = await api('/api/trending');
  } catch (e) {
    $('#boardRows').innerHTML = `<li class="loading">Couldn't load the board: ${esc(e.message)}</li>`;
    return;
  }
  const toks = board.tokens;
  if (!toks.length) return;
  const max = Math.max(...toks.map((t) => t.displayed_value_usd));
  $('#boardTotal').innerHTML = `Trending now: <s>${usd(board.totals.displayed_usd)}</s> displayed. <b>${usd(board.totals.sellable_usd)}</b> actually sellable.`;
  $('#boardRows').innerHTML = toks
    .map(
      (t, i) => `
    <li class="brow reveal" data-mint="${esc(t.mint)}">
      <span class="rank">${String(i + 1).padStart(2, '0')}</span>
      <span class="tok">${t.image ? `<img src="${esc(t.image)}" alt="" loading="lazy">` : ''}<span><b>${esc(t.symbol)}</b><small>${esc(t.name)}</small></span></span>
      <span class="bars"><div class="k" data-w="${(t.displayed_value_usd / max) * 100}"></div><div class="c ${t.sellable_ratio < 0.01 ? 'red' : ''}" data-w="${(t.sellable_market_cap_usd / max) * 100}"></div></span>
      <span class="nums"><b>${pct(t.sellable_ratio)}</b>${usd(t.displayed_value_usd)} → ${usd(t.sellable_market_cap_usd)}</span>
    </li>`
    )
    .join('');
  watch($('#boardRows'));
  const barIO = new IntersectionObserver((es) => es.forEach((e) => {
    if (!e.isIntersecting) return;
    $$('[data-w]', e.target).forEach((el) => (el.style.width = el.dataset.w + '%'));
    barIO.unobserve(e.target);
  }), { threshold: 0.3 });
  $$('.brow').forEach((r) => { barIO.observe(r); r.onclick = () => scan(r.dataset.mint); });

  // ticker + hero rotation + try chips
  const items = toks.map((t) => `<span>${esc(t.symbol)} <s>${usd(t.displayed_value_usd)}</s> shown · <b>${usd(t.sellable_market_cap_usd)}</b> real</span>`).join('');
  $('#ticker').innerHTML = items + items;
  $('#tryChips').innerHTML = toks.slice(0, 4).map((t) => `<button class="chip" data-mint="${esc(t.mint)}">${esc(t.symbol)}</button>`).join('');
  const worst = [...toks].sort((a, b) => a.sellable_ratio - b.sellable_ratio);
  let k = 0;
  if (!current) setHero(worst[0]);
  setInterval(() => { if (!current) setHero(worst[++k % Math.min(5, worst.length)]); }, 6000);
  $('#stampBoard').disabled = false;
}

/* ---------------- on-chain ledger ---------------- */
async function loadLedger() {
  try {
    const j = await api('/api/verdicts');
    $('#publisherAddr').textContent = j.publisher || 'not set (add PUBLISHER_ADDRESS)';
    if (!j.verdicts.length) {
      $('#ledgerList').innerHTML = '<li class="dim">No verdicts recorded yet. Scan a token and stamp it.</li>';
      return;
    }
    $('#ledgerList').innerHTML = j.verdicts
      .slice(0, 40)
      .map(
        (v) => `<li class="lv reveal"><span class="g ${v.grade}">${v.grade} ${v.score}</span><code>${esc(v.mint)}</code><span>${usd(v.displayed_value_usd)} shown → <b>${usd(v.sellable_market_cap_usd)}</b> sellable</span><a href="${solscan(v.signature)}" target="_blank" rel="noopener">${new Date(v.checked_at).toLocaleDateString()} · tx ↗</a></li>`
      )
      .join('');
    watch($('#ledgerList'));
  } catch (e) {
    $('#ledgerList').innerHTML = `<li class="dim">Couldn't read Solana: ${esc(e.message)}</li>`;
  }
}

/* ---------------- wallet + stamping ---------------- */
async function ensureWallet() {
  const w = await import('./wallet.js');
  if (!wallet) {
    wallet = await w.connectWallet();
    const b = $('#walletBtn');
    b.textContent = wallet.slice(0, 4) + '…' + wallet.slice(-4);
    b.classList.add('on');
  }
  return w;
}

async function stamp(verdicts, outEl) {
  try {
    const w = await ensureWallet();
    const memos = verdicts.map(encodeVerdict);
    const { txCount, feeSol } = w.plan(memos);
    if (!confirm(`Write ${memos.length} verdict${memos.length > 1 ? 's' : ''} to Solana mainnet?\n\n${txCount} transaction${txCount > 1 ? 's' : ''} · network fee ≈ ${feeSol} SOL\nYou'll approve in Phantom.`)) return;
    if (outEl) outEl.textContent = 'Waiting for Phantom…';
    const sigs = await w.writeMemos(memos, CONFIG.rpc);
    const links = sigs.map((s) => `<a href="${solscan(s)}" target="_blank" rel="noopener">${s.slice(0, 10)}…</a>`).join(' ');
    if (outEl) outEl.innerHTML = 'Recorded: ' + links;
    toast('Verdict written to Solana mainnet · ' + links, 8000);
    if (CONFIG.publisher && wallet !== CONFIG.publisher)
      toast(`Recorded from your wallet. The public ledger lists the publisher wallet only.<br>${links}`, 9000);
    setTimeout(loadLedger, 4000);
  } catch (e) {
    if (outEl) outEl.textContent = e.message;
    toast(esc(e.message));
  }
}

/* ---------------- wire up ---------------- */
$('#scanForm').addEventListener('submit', (e) => { e.preventDefault(); scan($('#mintInput').value); });
document.addEventListener('click', (e) => {
  const c = e.target.closest('.chip[data-mint]');
  if (c) { $('#mintInput').value = c.dataset.mint; scan(c.dataset.mint); }
  const cp = e.target.closest('.copy');
  if (cp) { navigator.clipboard.writeText($('#' + cp.dataset.copy).textContent.trim()); cp.textContent = 'Copied'; setTimeout(() => (cp.textContent = 'Copy'), 1500); }
});
$('#walletBtn').onclick = () => ensureWallet().catch((e) => toast(esc(e.message)));
$('#stampBoard').onclick = () =>
  board && stamp(board.tokens.map((t) => ({ ...t, grade: t.sellable_ratio < 0.01 ? 'TRAP' : t.sellable_ratio < 0.05 ? 'THIN' : 'SELLABLE', score: Math.round(Math.min(100, t.sellable_ratio * 400)), exit_depth_usd: 0, checked_at: board.generated_at })), null);

$('#mcpCmd').textContent = `claude mcp add --transport http sellable ${location.origin}/api/mcp`;

(async () => {
  watch();
  CONFIG = await api('/api/config').catch(() => CONFIG);
  const q = new URLSearchParams(location.search).get('mint');
  if (q) { $('#mintInput').value = q; scan(q); }
  loadBoard();
  loadLedger();
})();
