// Watchlist: tokens saved in this browser, re-quoted on each visit, with the change since last time.
import { $, esc, usd, pct, api, toast } from './core.js';
import * as watch from './watch.js';

const isMint = (s) => /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(s);
const ago = (t) => {
  const s = (Date.now() - t) / 1000;
  return s < 3600 ? Math.max(1, Math.round(s / 60)) + 'm ago' : s < 86400 ? Math.round(s / 3600) + 'h ago' : Math.round(s / 86400) + 'd ago';
};

function delta(now, before, kind) {
  if (before == null) return '<span class="delta flat">first visit</span>';
  if (kind === 'pp') {
    const d = (now - before) * 100;
    if (Math.abs(d) < 0.05) return '<span class="delta flat">no change</span>';
    return `<span class="delta ${d > 0 ? 'up' : 'down'}">${d > 0 ? '▲' : '▼'} ${Math.abs(d).toFixed(2)} pts</span>`;
  }
  if (!before) return '<span class="delta flat">—</span>';
  const d = (now / before - 1) * 100;
  if (Math.abs(d) < 0.5) return '<span class="delta flat">no change</span>';
  return `<span class="delta ${d > 0 ? 'up' : 'down'}">${d > 0 ? '▲' : '▼'} ${Math.abs(d).toFixed(1)}%</span>`;
}

function rowShell(t) {
  return `<div class="hrow wrow" data-mint="${esc(t.mint)}">
    <div class="htok">${t.image ? `<img src="${esc(t.image)}" alt="" loading="lazy">` : '<span class="ph"></span>'}<div><b>${esc(t.symbol || t.mint.slice(0, 6))}</b><small>${esc(t.mint.slice(0, 4))}…${esc(t.mint.slice(-4))}</small></div></div>
    <div class="hnum" data-sell><span class="lab-m">Sellable value</span><span class="sk"></span></div>
    <div class="hnum" data-kept><span class="lab-m">% kept</span><span class="sk"></span></div>
    <div class="hnum" data-depth><span class="lab-m">Exit depth</span><span class="sk"></span></div>
    <div class="hnum" data-grade><span class="lab-m">Grade</span><span class="sk"></span></div>
    <div class="hacts"><a class="ghost sm" href="/check?mint=${esc(t.mint)}">Full verdict</a><button class="iconbtn" data-remove="${esc(t.mint)}" title="Remove" aria-label="Remove from watchlist"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18"/></svg></button></div>
  </div>`;
}

async function render() {
  const items = watch.list();
  const box = $('#watchOut');
  if (!items.length) {
    box.innerHTML = `<div class="state"><div class="glyph"><svg viewBox="0 0 24 24"><path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z"/></svg></div>
      <h3>Your watchlist is empty</h3><p>Paste a mint above, or tap the star on any token in your dashboard or on a token check. Saved in this browser only.</p></div>`;
    return;
  }
  box.innerHTML = `<div class="holdings"><div class="hrow wrow head"><span>Token</span><span>Sellable value</span><span>% kept</span><span>Exit depth</span><span>Grade</span><span></span></div>${items.map(rowShell).join('')}</div>
    <p class="lab" style="margin-top:16px">Changes compare with your last visit · saved in this browser only · data: CoinGecko on-chain API + Jupiter</p>`;
  const queue = [...items];
  const work = async () => {
    while (queue.length) {
      const t = queue.shift();
      const el = box.querySelector(`.hrow[data-mint="${t.mint}"]`);
      try {
        const v = await api('/api/scan?mint=' + t.mint);
        const last = t.last;
        el.querySelector('.htok b').textContent = v.symbol;
        if (v.image && !t.image) el.querySelector('.htok .ph')?.replaceWith(Object.assign(document.createElement('img'), { src: v.image, alt: '' }));
        el.querySelector('[data-sell]').innerHTML = `<span class="lab-m">Sellable value</span><span class="real" style="color:var(--acc)">${usd(v.sellable_market_cap_usd)}</span><small>${delta(v.sellable_market_cap_usd, last?.sell, '%')}</small>`;
        el.querySelector('[data-kept]').innerHTML = `<span class="lab-m">% kept</span>${pct(v.sellable_ratio)}<small>${delta(v.sellable_ratio, last?.kept, 'pp')}</small>`;
        el.querySelector('[data-depth]').innerHTML = `<span class="lab-m">Exit depth</span>${usd(v.exit_depth_usd)}<small>${delta(v.exit_depth_usd, last?.depth, '%')}</small>`;
        el.querySelector('[data-grade]').innerHTML = `<span class="lab-m">Grade</span><span class="flag ${v.grade === 'TRAP' ? 'bad' : v.grade === 'SELLABLE' ? 'good' : ''}">${v.grade} ${v.score}</span>${last ? `<small>last seen ${ago(last.t)}</small>` : ''}`;
        watch.setLast(t.mint, { sell: v.sellable_market_cap_usd, kept: v.sellable_ratio, depth: v.exit_depth_usd, t: Date.now() }, { symbol: v.symbol, image: v.image });
      } catch (e) {
        el.querySelector('[data-sell]').innerHTML = `<span class="lab-m">Sellable value</span><span style="color:var(--red)">${esc(e.message)}</span>`;
        ['[data-kept]', '[data-depth]', '[data-grade]'].forEach((s) => (el.querySelector(s).innerHTML = '—'));
      }
    }
  };
  await Promise.all([work(), work()]);
}

export function initWatchlist() {
  render();
  $('#watchForm').onsubmit = (e) => {
    e.preventDefault();
    const m = $('#watchMint').value.trim();
    if (!isMint(m)) return toast('Paste a Solana token mint address');
    if (watch.has(m)) return toast('Already on your watchlist');
    watch.add({ mint: m });
    $('#watchMint').value = '';
    render();
  };
  document.addEventListener('click', (e) => {
    const r = e.target.closest('[data-remove]');
    if (r) { watch.remove(r.dataset.remove); r.closest('.hrow').remove(); if (!watch.list().length) render(); }
  });
}
