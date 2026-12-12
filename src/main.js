import './style.css';
import './site.css';
import './theme.css';
import './app.css';
import { $, $$, esc, usd, full, pct, api, boot, countUp, solscan, CONFIG, configReady } from './core.js';
import { getBoard, rows, totalsLine, ticker, initBoard } from './board.js';
import './watch.js';

boot();
const page = document.body.dataset.page;

/* ---------- 3D scenes ---------- */
let heroScene = null, pendingRatio = null;
// phones: skip the decorative page-hero scenes and run a lighter hero scene
const small = innerWidth < 761;
const scenes = $$('[data-3d]').filter((el) => !(small && el.dataset['3d'] === 'mini'));
if (scenes.length) {
  const start = () => import('./scene3d.js').then((m) => scenes.forEach((el) => {
    try {
      const s = m.mount(el, { mode: el.dataset['3d'], lite: small });
      if (el.dataset['3d'] === 'hero') { heroScene = s; if (pendingRatio != null) s.set(pendingRatio); }
    } catch { el.remove(); }
  }));
  'requestIdleCallback' in window ? requestIdleCallback(start, { timeout: 800 }) : setTimeout(start, 200);
}

/* ---------- home ---------- */
function setHero(t) {
  const tag = $('#heroTag');
  tag.classList.remove('go');
  void tag.offsetWidth;
  $('#heroSym').textContent = (t.symbol || '').toUpperCase();
  $('#heroShown').textContent = full(t.displayed_value_usd);
  countUp($('#heroReal'), t.sellable_market_cap_usd);
  $('#heroRatio').textContent = pct(t.sellable_ratio);
  pendingRatio = t.sellable_ratio;
  heroScene?.set(t.sellable_ratio);
  tag.classList.add('go');
}

function story() {
  const sec = $('.story');
  if (!sec) return;
  const track = $('.story-track');
  const dots = $$('.story-progress i');
  const tick = () => {
    if (innerWidth <= 760) return;
    const r = sec.getBoundingClientRect();
    const k = Math.min(1, Math.max(0, -r.top / (r.height - innerHeight)));
    track.style.transform = `translate3d(${-k * (track.scrollWidth - innerWidth)}px,0,0)`;
    const i = Math.min(dots.length - 1, Math.floor(k * dots.length));
    dots.forEach((d, j) => d.classList.toggle('on', j <= i));
  };
  addEventListener('scroll', () => requestAnimationFrame(tick), { passive: true });
  addEventListener('resize', tick);
  tick();
}

function howSteps() {
  const COLORS = { yellow: ['#111310', '#c6ff3d'], blue: ['#111310', '#eceee6'], red: ['#170d0b', '#ff5a47'], ink: ['#c6ff3d', '#0a0b09'] };
  const n = $('#howNum');
  if (!n) return;
  const o = new IntersectionObserver((es) => es.forEach((e) => {
    if (!e.isIntersecting) return;
    const [bg, fg] = COLORS[e.target.dataset.color];
    n.textContent = e.target.dataset.step;
    n.style.background = bg;
    n.style.color = fg;
  }), { threshold: 0.55 });
  $$('.step').forEach((s) => o.observe(s));
}

async function home() {
  $('#heroTag').classList.add('go');
  story();
  howSteps();
  $('#scanForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const m = $('#mintInput').value.trim();
    if (m) location.href = '/check?mint=' + encodeURIComponent(m);
  });
  getBoard().then((b) => {
    const toks = b.tokens;
    $('#statShown').textContent = usd(b.totals.displayed_usd);
    $('#statReal').textContent = usd(b.totals.sellable_usd);
    $('#statPct').textContent = pct(b.totals.sellable_usd / Math.max(1, b.totals.displayed_usd));
    $('#boardTotal').innerHTML = totalsLine(b);
    rows(toks.slice(0, 5), $('#boardRows'));
    ticker(b);
    $('#tryChips').innerHTML = toks.slice(0, 4).map((t) => `<a class="chip" href="/check?mint=${esc(t.mint)}">${esc(t.symbol)}</a>`).join('');
    const worst = [...toks].sort((a, c) => a.sellable_ratio - c.sellable_ratio);
    let k = 0;
    setHero(worst[0]);
    setInterval(() => setHero(worst[++k % Math.min(5, worst.length)]), 6000);
  }).catch((e) => ($('#boardRows').innerHTML = `<li class="loading">Couldn't load the board: ${esc(e.message)}</li>`));
  api('/api/verdicts').then((j) => {
    $('#statOnchain').textContent = j.count.toLocaleString();
    $('#latestMemos').innerHTML = j.verdicts.slice(0, 3).map(memoRow).join('') || '<li class="memo">No verdicts recorded yet.</li>';
  }).catch(() => ($('#statOnchain').textContent = '—'));
}

/* ---------- proof ---------- */
const memoRow = (v) => `
  <li class="memo reveal in"><span class="g ${v.grade}">${v.grade} ${v.score}</span>
  <span>${usd(v.displayed_value_usd)} shown → <b>${usd(v.sellable_market_cap_usd)}</b> sellable<code>${esc(v.raw || v.mint)}</code></span>
  <a href="${solscan(v.signature)}" target="_blank" rel="noopener">${new Date(v.checked_at).toLocaleString()} · tx ↗</a></li>`;

async function proof() {
  await configReady;
  const pub = CONFIG.publisher;
  $('#pubKey').textContent = pub || 'not configured';
  if (pub) $('#pubLink').href = `https://solscan.io/account/${pub}`;
  $('#verifyCmd').textContent = `curl -s ${CONFIG.rpc} -H 'content-type: application/json' -d '{"jsonrpc":"2.0","id":1,"method":"getSignaturesForAddress","params":["${pub || '<PUBLISHER>'}",{"limit":20}]}' | jq '.result[].memo'`;
  try {
    const j = await api('/api/verdicts');
    const t = j.totals;
    // real values straight away: no count-up from zero
    $('#pVerdicts').textContent = j.count.toLocaleString();
    $('#pMints').textContent = t.mints.toLocaleString();
    $('#pShown').textContent = usd(t.displayed_usd);
    $('#pReal').textContent = usd(t.sellable_usd);
    $('#pTraps').textContent = `${t.traps} TRAP · ${t.thin} THIN · ${t.sellable} SELLABLE`;
    $('#pTxs').textContent = `${t.transactions} transaction${t.transactions === 1 ? '' : 's'}, latest slot ${t.latest_slot?.toLocaleString() ?? '—'}`;
    $('#pRead').textContent = new Date(j.read_at).toLocaleTimeString();
    $('#proofList').innerHTML = j.verdicts.slice(0, 60).map(memoRow).join('') || '<li class="memo">No verdicts recorded yet.</li>';
  } catch (e) {
    $('#proofList').innerHTML = `<li class="memo">Couldn't read Solana: ${esc(e.message)}</li>`;
  }
}

/* ---------- agents / teams ---------- */
function originize() {
  $$('[data-origin]').forEach((el) => (el.innerHTML = el.innerHTML.replaceAll('%ORIGIN%', location.origin)));
}

function teams() {
  originize();
  const form = $('#badgeForm');
  if (!form) return;
  const draw = (m) => {
    $('#badgeImg').src = '/api/badge?mint=' + encodeURIComponent(m);
    $('#badgeCode').textContent = `<a href="${location.origin}/check?mint=${m}"><img src="${location.origin}/api/badge?mint=${m}" alt="Sellable verdict" height="40"></a>`;
  };
  form.onsubmit = (e) => { e.preventDefault(); draw($('#badgeMint').value.trim()); };
  draw($('#badgeMint').value.trim());
}

function methodology() {
  const links = $$('.toc a');
  const o = new IntersectionObserver((es) => es.forEach((e) => {
    if (e.isIntersecting) links.forEach((a) => a.classList.toggle('on', a.getAttribute('href') === '#' + e.target.id));
  }), { rootMargin: '-30% 0px -60% 0px' });
  $$('.doc section[id], .doc h2[id]').forEach((s) => o.observe(s));
}

const routes = {
  home,
  check: () => import('./scan.js').then((m) => m.initCheck()),
  board: initBoard,
  proof,
  dashboard: () => import('./dashboard.js').then((m) => m.initDashboard()),
  watchlist: () => import('./watchlist.js').then((m) => m.initWatchlist()),
  agents: originize,
  teams,
  methodology,
};
routes[page]?.();
