// Watchlist kept in this browser only (localStorage). Nothing is sent anywhere.
import { esc, toast } from './core.js';

const K = 'sellable.watch';
export const list = () => { try { return JSON.parse(localStorage.getItem(K)) || []; } catch { return []; } };
const save = (l) => { try { localStorage.setItem(K, JSON.stringify(l)); } catch {} };
export const has = (mint) => list().some((t) => t.mint === mint);
export function add(t) {
  if (has(t.mint)) return;
  const l = list();
  l.unshift({ mint: t.mint, symbol: t.symbol || '', image: t.image || null, added: Date.now(), last: null });
  save(l);
}
export function remove(mint) { save(list().filter((t) => t.mint !== mint)); }
export function setLast(mint, last, meta = {}) {
  const l = list();
  const t = l.find((x) => x.mint === mint);
  if (t) { t.last = last; Object.assign(t, meta); save(l); }
}

const STAR = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z"/></svg>';
export const starBtn = (t) =>
  `<button class="iconbtn ${has(t.mint) ? 'on' : ''}" data-watch="${esc(t.mint)}" data-sym="${esc(t.symbol || '')}" data-img="${esc(t.image || '')}" aria-pressed="${has(t.mint)}" title="Add to watchlist" aria-label="Add ${esc(t.symbol || 'token')} to watchlist">${STAR}</button>`;

document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-watch]');
  if (!b) return;
  const mint = b.dataset.watch;
  const on = !has(mint);
  on ? add({ mint, symbol: b.dataset.sym, image: b.dataset.img || null }) : remove(mint);
  document.querySelectorAll(`[data-watch="${mint}"]`).forEach((x) => { x.classList.toggle('on', on); x.setAttribute('aria-pressed', on); });
  toast(on ? `${esc(b.dataset.sym || 'Token')} added to your <a href="/watchlist">watchlist</a>` : 'Removed from watchlist', 3000);
});
