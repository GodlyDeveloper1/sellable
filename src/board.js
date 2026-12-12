// Reality board rows (used on Home as a teaser and on /board in full).
import { $, $$, esc, usd, pct, api, watch, stamp } from './core.js';

let cache = null;
export const getBoard = () => (cache ||= api('/api/trending'));

export function rows(toks, el) {
  const max = Math.max(...toks.map((t) => t.displayed_value_usd), 1);
  el.innerHTML = toks.map((t, i) => `
    <li class="brow reveal" data-mint="${esc(t.mint)}" tabindex="0">
      <span class="rank">${String(i + 1).padStart(2, '0')}</span>
      <span class="tok">${t.image ? `<img src="${esc(t.image)}" alt="" loading="lazy">` : ''}<span><b>${esc(t.symbol)}</b><small>${esc(t.name)}</small></span></span>
      <span class="bars"><div class="k" data-w="${(t.displayed_value_usd / max) * 100}"></div><div class="c ${t.sellable_ratio < 0.01 ? 'red' : ''}" data-w="${(t.sellable_market_cap_usd / max) * 100}"></div></span>
      <span class="nums"><b>${pct(t.sellable_ratio)}</b>${usd(t.displayed_value_usd)} → ${usd(t.sellable_market_cap_usd)}</span>
    </li>`).join('');
  watch(el);
  const barIO = new IntersectionObserver((es) => es.forEach((e) => {
    if (!e.isIntersecting) return;
    $$('[data-w]', e.target).forEach((b) => (b.style.width = b.dataset.w + '%'));
    barIO.unobserve(e.target);
  }), { threshold: 0.3 });
  $$('.brow', el).forEach((r) => {
    barIO.observe(r);
    const go = () => (location.href = '/check?mint=' + r.dataset.mint);
    r.onclick = go;
    r.onkeydown = (e) => e.key === 'Enter' && go();
  });
}

export const totalsLine = (b) =>
  `Trending now: <s>${usd(b.totals.displayed_usd)}</s> displayed. <b>${usd(b.totals.sellable_usd)}</b> actually sellable.`;

export function ticker(b) {
  const items = b.tokens.map((t) => `<span>${esc(t.symbol)} <s>${usd(t.displayed_value_usd)}</s> shown · <b>${usd(t.sellable_market_cap_usd)}</b> real</span>`).join('');
  $$('.ticker-track').forEach((el) => (el.innerHTML = items + items));
}

export async function initBoard() {
  let b;
  try { b = await getBoard(); } catch (e) {
    $('#boardRows').innerHTML = `<li class="loading">Couldn't load the board: ${esc(e.message)}</li>`;
    return;
  }
  $('#boardTotal').innerHTML = totalsLine(b);
  $('#boardTime').textContent = new Date(b.generated_at).toLocaleTimeString();
  ticker(b);
  const sorts = {
    worst: (a, c) => a.sellable_ratio - c.sellable_ratio,
    trending: () => 0,
    displayed: (a, c) => c.displayed_value_usd - a.displayed_value_usd,
  };
  const draw = (k) => rows([...b.tokens].sort(sorts[k]), $('#boardRows'));
  $$('.board-ctrl button').forEach((btn) => (btn.onclick = () => {
    $$('.board-ctrl button').forEach((x) => x.setAttribute('aria-pressed', x === btn));
    draw(btn.dataset.sort);
  }));
  draw('trending');
  const btn = $('#stampBoard');
  btn.disabled = false;
  // Board stamps carry a quick score (realisation only); grade uses the same cut-offs as a full check.
  btn.onclick = () => stamp(b.tokens.map((t) => {
    const score = Math.round(Math.min(100, t.sellable_ratio * 400));
    return { ...t, score, grade: score >= 65 ? 'SELLABLE' : score >= 35 ? 'THIN' : 'TRAP', exit_depth_usd: 0, checked_at: b.generated_at };
  }), $('#stampOut'));
}
