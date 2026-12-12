// Dashboard: what a wallet's tokens show vs what they'd actually sell for.
// Balances are read in the browser from public Solana RPC. Only { mint, amount, decimals } go to
// our API for pricing, so the address itself never reaches the Sellable server.
import { $, $$, esc, usd, pct, api, CONFIG, configReady, toast, stamp, short } from './core.js';
import { starBtn } from './watch.js';

const PROGRAMS = ['TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA', 'TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb'];
const isAddr = (s) => /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(s);
const qty = (n) => n >= 1e9 ? (n / 1e9).toFixed(2) + 'B' : n >= 1e6 ? (n / 1e6).toFixed(2) + 'M' : n >= 1e3 ? (n / 1e3).toFixed(1) + 'K' : n.toLocaleString(undefined, { maximumFractionDigits: n < 1 ? 6 : 2 });
const money = (n) => (n == null ? '—' : n < 1 ? '$' + n.toFixed(2) : usd(n));

let current = null; // { owner, source: 'wallet' | 'address', data }
let runId = 0;

const out = () => $('#dashOut');
const glyph = (path) => `<div class="glyph"><svg viewBox="0 0 24 24">${path}</svg></div>`;

function showEmpty() {
  current = null;
  $('#viewing').innerHTML = '';
  out().innerHTML = `<div class="state gate reveal in">${glyph('<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>')}
    <h3>Connect a wallet to open your dashboard</h3>
    <p>Your holdings, what they'd actually sell for, exit depth, fake volume and token risks appear once a Solana wallet is connected. Viewing is read-only and needs no signature.</p>
    <div class="cta-row" style="justify-content:center;margin-top:6px"><button class="btn" data-connect>Connect wallet</button></div></div>`;
}

function showLoading(step) {
  out().innerHTML = `<div class="skeleton" style="grid-column:auto;border-radius:20px;margin-bottom:12px"><span class="bars"><i></i><i></i><i></i></span> ${esc(step)}</div>
    ${'<div class="skrow" style="margin-bottom:10px"></div>'.repeat(4)}`;
}

async function rpc(method, params) {
  await configReady;
  const r = await fetch(CONFIG.rpc, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }) });
  const j = await r.json();
  if (j.error) throw new Error(j.error.message);
  return j.result;
}

async function readBalances(owner) {
  const res = await Promise.all(PROGRAMS.map((p) => rpc('getTokenAccountsByOwner', [owner, { programId: p }, { encoding: 'jsonParsed', commitment: 'confirmed' }])));
  const m = new Map(), frozen = new Set();
  for (const r of res) for (const acc of r.value) {
    const i = acc.account.data.parsed.info;
    const amt = BigInt(i.tokenAmount.amount);
    if (amt === 0n) continue;
    if (i.state === 'frozen') frozen.add(i.mint);
    const prev = m.get(i.mint);
    m.set(i.mint, { mint: i.mint, amount: (prev ? BigInt(prev.amount) : 0n) + amt, decimals: i.tokenAmount.decimals });
  }
  return { holdings: [...m.values()].map((h) => ({ ...h, amount: h.amount.toString() })), frozen };
}

async function load(owner, source) {
  const id = ++runId;
  current = { owner, source };
  $('#viewing').innerHTML = `<span>${source === 'wallet' ? 'Your connected wallet' : 'Viewing read-only'}</span><code>${short(owner)}</code>${source === 'address' ? '<button class="linkbtn" data-clear>Clear</button>' : ''}<button class="linkbtn" data-refresh>Refresh</button>`;
  try {
    showLoading('Reading token balances from Solana…');
    const { holdings, frozen } = await readBalances(owner);
    if (id !== runId) return;
    if (!holdings.length) return showNothing('This wallet holds no SPL tokens.');
    showLoading(`Pricing ${holdings.length} token${holdings.length > 1 ? 's' : ''} with CoinGecko and quoting real exits on Jupiter…`);
    const r = await fetch('/api/portfolio', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ holdings }) });
    const data = await r.json();
    if (!r.ok) throw new Error(data.error || 'Pricing failed');
    if (id !== runId) return;
    data.frozen = frozen;
    current.data = data;
    if (!data.tokens.length) return showNothing('None of the tokens in this wallet have a market price on CoinGecko.', data.unpriced);
    render(data);
    enrich(data, id);
  } catch (e) {
    if (id !== runId) return;
    out().innerHTML = `<div class="state">${glyph('<circle cx="12" cy="12" r="9"/><path d="M12 7v6M12 17h.01"/>')}<h3>Couldn't load this wallet</h3><p>${esc(e.message)}</p><button class="btn" data-refresh>Try again</button></div>`;
  }
}

function showNothing(msg, unpriced = []) {
  out().innerHTML = `<div class="state">${glyph('<rect x="3" y="7" width="18" height="13" rx="3"/><path d="M8 7V5a4 4 0 0 1 8 0v2"/>')}<h3>Nothing to price</h3><p>${esc(msg)} Native SOL isn't counted: it's always sellable at market.</p></div>${unpricedList(unpriced)}`;
}

const unpricedList = (u = []) => u.length
  ? `<details class="unpriced"><summary>${u.length} token${u.length > 1 ? 's' : ''} with no market price (not counted)</summary>${u.slice(0, 40).map((t) => `<p><code>${esc(t.mint)}</code> · ${qty(t.balance)}</p>`).join('')}</details>`
  : '';

function render(d) {
  const t = d.totals;
  const kept = t.displayed_usd ? t.sellable_usd / t.displayed_usd : 0;
  const who = current.source === 'wallet' ? 'Your bag' : 'This bag';
  out().innerHTML = `
  <div class="summary">
    <div class="sum-main">
      <p class="sum-line">${who} shows <s>${money(t.displayed_usd)}</s>. You could actually get <b>${money(t.sellable_usd)}</b> (${pct(kept)}).</p>
      <div class="sum-bars">
        <div class="row"><span>Displayed</span><div class="track"><div class="fill k" data-w="100"></div></div></div>
        <div class="row"><span>Sellable now</span><div class="track"><div class="fill a" data-w="${Math.min(100, kept * 100)}"></div></div></div>
      </div>
      <div class="sum-actions"><button class="btn sm" id="shareBtn">Share my reality</button><button class="ghost sm" data-refresh>Refresh quotes</button></div>
    </div>
    <div class="risks">
      <div class="risk" id="rFreeze"><span class="n"><i class="sk" style="width:30px"></i></span><span>Can be frozen${d.frozen.size ? ` · ${d.frozen.size} frozen now` : ''}</span></div>
      <div class="risk" id="rMint"><span class="n"><i class="sk" style="width:30px"></i></span><span>Mintable (supply can grow)</span></div>
      <div class="risk" id="rWash"><span class="n"><i class="sk" style="width:30px"></i></span><span>Mostly fake volume</span></div>
      <div class="risk" id="rHoney"><span class="n"><i class="sk" style="width:30px"></i></span><span>Honeypot flagged</span></div>
    </div>
  </div>
  ${d.more_priced > 0 ? `<p class="lab" style="margin:0 0 10px">Showing the ${d.tokens.length} largest holdings · ${d.more_priced} smaller not shown</p>` : ''}
  <div class="holdings">
    <div class="hrow head"><span>Token</span><span>Displayed</span><span>Sellable now</span><span>% kept</span><span>Exit depth</span><span>Fake volume</span><span>Controls</span><span></span></div>
    ${d.tokens.map(row).join('')}
  </div>
  ${unpricedList(d.unpriced)}
  <p class="lab" style="margin-top:18px">Sorted by biggest gap · quotes for selling your exact balance · checked ${new Date(d.checked_at).toLocaleTimeString()} · data: CoinGecko on-chain API + Jupiter</p>`;
  requestAnimationFrame(() => setTimeout(() => $$('[data-w]', out()).forEach((el) => (el.style.width = el.dataset.w + '%')), 80));
  $('#shareBtn').onclick = () => share(d);
}

function row(r) {
  const low = r.kept < 0.9;
  return `<div class="hrow" data-mint="${esc(r.mint)}">
    <div class="htok">${r.image ? `<img src="${esc(r.image)}" alt="" loading="lazy">` : '<span class="ph"></span>'}<div><b>${esc(r.symbol || short(r.mint))}</b><small>${qty(r.balance)} ${esc(r.symbol || '')}</small></div></div>
    <div class="hnum"><span class="lab-m">Displayed</span>${money(r.displayed_usd)}</div>
    <div class="hnum real"><span class="lab-m">Sellable now</span>${money(r.sellable_usd)}</div>
    <div class="kept ${low ? 'low' : ''}"><span class="lab-m">% kept</span><b>${pct(r.kept)}</b><div class="track"><i data-w="${Math.min(100, r.kept * 100)}"></i></div></div>
    <div class="hnum" data-depth><span class="lab-m">Exit depth</span><span class="sk"></span></div>
    <div class="hnum" data-wash><span class="lab-m">Fake volume</span><span class="sk"></span></div>
    <div class="hflags" data-flags><span class="sk"></span></div>
    <div class="hacts"><a class="ghost sm" href="/check?mint=${esc(r.mint)}">Full verdict</a><button class="btn sm" data-stamp="${esc(r.mint)}">Stamp on Solana</button>${starBtn(r)}</div>
  </div>`;
}

async function enrich(d, id) {
  const counts = { freeze: 0, mint: 0, wash: 0, honey: 0 };
  const queue = [...d.tokens];
  const work = async () => {
    while (queue.length) {
      const t = queue.shift();
      const el = $(`.hrow[data-mint="${t.mint}"]`);
      let r = null;
      try { r = await api('/api/risk?mint=' + t.mint); } catch {}
      if (id !== runId || !el) return;
      if (!r) {
        el.querySelector('[data-depth]').innerHTML = '<span class="lab-m">Exit depth</span>—';
        el.querySelector('[data-wash]').innerHTML = '<span class="lab-m">Fake volume</span>—';
        el.querySelector('[data-flags]').innerHTML = '<span class="flag">No data</span>';
        continue;
      }
      const f = r.flags, w = r.suspected_wash_pct;
      if (f.freeze_authority) counts.freeze++;
      if (f.mint_authority) counts.mint++;
      if (w >= 50) counts.wash++;
      if (f.honeypot) counts.honey++;
      t.risk = r;
      el.querySelector('[data-depth]').innerHTML = `<span class="lab-m">Exit depth</span>${usd(r.exit_depth_usd)}${r.exit_depth_capped ? '+' : ''}<small>${r.exit_depth_usd >= t.displayed_usd ? 'covers your bag' : 'below your bag'}</small>`;
      el.querySelector('[data-wash]').innerHTML = `<span class="lab-m">Fake volume</span><span style="color:${w >= 50 ? 'var(--red)' : 'inherit'}">${w == null ? '—' : Math.round(w) + '%'}</span>`;
      el.querySelector('[data-flags]').innerHTML = [
        `<span class="flag ${f.freeze_authority ? 'bad' : 'good'}">Freeze ${f.freeze_authority ? 'on' : 'off'}</span>`,
        `<span class="flag ${f.mint_authority ? 'bad' : 'good'}">Mint ${f.mint_authority ? 'on' : 'off'}</span>`,
        f.honeypot ? '<span class="flag bad">Honeypot</span>' : '',
        d.frozen.has(t.mint) ? '<span class="flag bad">Your account is frozen</span>' : '',
      ].join('');
      paint(counts);
    }
  };
  await Promise.all([work(), work()]);
  if (id === runId) paint(counts);
}

function paint(c) {
  [['#rFreeze', c.freeze], ['#rMint', c.mint], ['#rWash', c.wash], ['#rHoney', c.honey]].forEach(([s, n]) => {
    const el = $(s);
    if (!el) return;
    el.querySelector('.n').textContent = n;
    el.classList.toggle('hot', n > 0);
  });
}

/* ---------- share card (no address, only totals) ---------- */
async function card(d) {
  const W = 1200, H = 675, c = document.createElement('canvas');
  c.width = W; c.height = H;
  const x = c.getContext('2d');
  await Promise.all(['300 96px Montserrat', '700 130px Montserrat', '800 22px Montserrat', '600 22px Montserrat'].map((f) => document.fonts.load(f).catch(() => {})));
  x.fillStyle = '#0a0b09'; x.fillRect(0, 0, W, H);
  x.fillStyle = 'rgba(236,240,228,.07)';
  for (let i = 14; i < W; i += 28) for (let j = 14; j < H; j += 28) x.fillRect(i, j, 2, 2);
  // mark
  x.save(); x.translate(64, 52); x.scale(0.62, 0.62); x.lineJoin = 'round';
  x.strokeStyle = '#c6ff3d'; x.lineWidth = 5; x.beginPath(); x.moveTo(32, 4); x.lineTo(58, 16); x.lineTo(58, 60); x.lineTo(6, 60); x.lineTo(6, 16); x.closePath(); x.stroke();
  x.lineWidth = 4; x.beginPath(); x.arc(32, 18, 5, 0, Math.PI * 2); x.stroke();
  x.strokeStyle = '#ff5a47'; x.lineWidth = 6; x.beginPath(); x.moveTo(14, 46); x.lineTo(50, 32); x.stroke(); x.restore();
  x.fillStyle = '#eceee6'; x.font = '800 22px Montserrat'; if ('letterSpacing' in x) x.letterSpacing = '6px'; x.fillText('SELLABLE', 116, 84);
  if ('letterSpacing' in x) x.letterSpacing = '3px';
  const t = d.totals, kept = t.displayed_usd ? t.sellable_usd / t.displayed_usd : 0;
  x.fillStyle = '#8d9287'; x.font = '800 20px Montserrat'; x.fillText('MY SOLANA BAG SHOWS', 64, 190);
  if ('letterSpacing' in x) x.letterSpacing = '-3px';
  x.fillStyle = '#eceee6'; x.font = '300 96px Montserrat';
  const shown = money(t.displayed_usd); x.fillText(shown, 60, 285);
  const sw = x.measureText(shown).width; x.fillStyle = '#ff5a47'; x.fillRect(56, 250, sw + 10, 7);
  if ('letterSpacing' in x) x.letterSpacing = '3px';
  x.fillStyle = '#c6ff3d'; x.font = '800 20px Montserrat'; x.fillText('I COULD ACTUALLY GET', 64, 372);
  if ('letterSpacing' in x) x.letterSpacing = '-4px';
  x.font = '700 130px Montserrat'; x.fillText(money(t.sellable_usd), 58, 496);
  if ('letterSpacing' in x) x.letterSpacing = '0px';
  // % pill
  const label = pct(kept);
  x.font = '800 26px Montserrat'; const pw = x.measureText(label).width + 28;
  x.fillStyle = kept < 0.9 ? '#ff5a47' : '#c6ff3d'; roundRect(x, 64, 530, pw, 46, 10); x.fill();
  x.fillStyle = kept < 0.9 ? '#ffffff' : '#0a0b09'; x.fillText(label, 78, 563);
  x.fillStyle = '#8d9287'; x.font = '600 22px Montserrat'; x.fillText('of what the charts say', 64 + pw + 16, 561);
  // bars
  const bx = 760, bw = 376;
  [['DISPLAYED', 1, '#3a3f36'], ['SELLABLE NOW', Math.max(0.015, Math.min(1, kept)), '#c6ff3d']].forEach(([l, k, col], i) => {
    const y = 210 + i * 120;
    x.fillStyle = '#8d9287'; x.font = '800 16px Montserrat'; if ('letterSpacing' in x) x.letterSpacing = '3px'; x.fillText(l, bx, y);
    x.fillStyle = '#171a15'; roundRect(x, bx, y + 18, bw, 26, 13); x.fill();
    x.fillStyle = col; roundRect(x, bx, y + 18, bw * k, 26, 13); x.fill();
  });
  if ('letterSpacing' in x) x.letterSpacing = '0px';
  x.fillStyle = '#8d9287'; x.font = '600 18px Montserrat';
  x.fillText(`${location.host} · ${new Date().toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })} · Data: CoinGecko + Jupiter quotes`, 64, 632);
  x.fillStyle = '#c6ff3d'; x.fillRect(64, 600, 120, 4);
  return c;
}
function roundRect(x, X, Y, w, h, r) { x.beginPath(); x.moveTo(X + r, Y); x.arcTo(X + w, Y, X + w, Y + h, r); x.arcTo(X + w, Y + h, X, Y + h, r); x.arcTo(X, Y + h, X, Y, r); x.arcTo(X, Y, X + w, Y, r); x.closePath(); }

async function share(d) {
  const c = await card(d);
  const url = c.toDataURL('image/png');
  const t = d.totals, kept = t.displayed_usd ? t.sellable_usd / t.displayed_usd : 0;
  const text = `My Solana bag shows ${money(t.displayed_usd)}. I could actually sell it for ${money(t.sellable_usd)} (${pct(kept)}).\n\nWhat's yours really worth? ${location.origin}`;
  const box = document.createElement('div');
  box.className = 'picker';
  box.setAttribute('role', 'dialog');
  box.setAttribute('aria-modal', 'true');
  box.innerHTML = `<div class="picker-card" style="width:min(640px,100%)"><div class="picker-head"><h3>Share my reality</h3><button class="x" data-no aria-label="Close">×</button></div>
    <div class="share-body"><img class="share-img" src="${url}" alt="Share card: displayed vs sellable totals">
    <p class="picker-note" style="padding:6px 0 14px">No address on the card, only totals. Download it, then attach it to your post.</p>
    <div class="cta-row" style="margin-top:0"><a class="btn sm" href="${url}" download="my-sellable-reality.png">Download PNG</a>
    <a class="ghost sm" target="_blank" rel="noopener" href="https://x.com/intent/post?text=${encodeURIComponent(text)}">Post on X</a>
    <button class="ghost sm" data-copy-text>Copy text</button></div></div></div>`;
  box.onclick = (e) => {
    if (e.target === box || e.target.closest('[data-no]')) box.remove();
    if (e.target.closest('[data-copy-text]')) { navigator.clipboard.writeText(text); toast('Post text copied', 2500); }
  };
  document.body.append(box);
}

/* ---------- wiring ---------- */
export function initDashboard() {
  showEmpty();
  $('#addrForm').onsubmit = (e) => {
    e.preventDefault();
    const a = $('#addrInput').value.trim();
    if (!isAddr(a)) return toast('That doesn\'t look like a Solana address');
    history.replaceState(null, '', '#w=' + a); // fragment only: never sent to any server
    load(a, 'address');
  };
  document.addEventListener('click', async (e) => {
    if (e.target.closest('[data-refresh]') && current) load(current.owner, current.source);
    if (e.target.closest('[data-clear]')) { history.replaceState(null, '', location.pathname); $('#addrInput').value = ''; runId++; useWallet(); }
    const s = e.target.closest('[data-stamp]');
    if (s) {
      const label = s.textContent;
      s.disabled = true; s.textContent = 'Preparing…';
      try {
        const v = await api('/api/scan?mint=' + s.dataset.stamp);
        s.textContent = label; s.disabled = false;
        await stamp([v], null);
      } catch (err) { toast(esc(err.message)); s.textContent = label; s.disabled = false; }
    }
  });
  addEventListener('wallet:change', (e) => {
    if (current?.source === 'address') return;
    e.detail ? load(e.detail.address, 'wallet') : (runId++, showEmpty());
  });
  const fromHash = () => {
    const h = location.hash.match(/w=([1-9A-HJ-NP-Za-km-z]{32,44})/);
    if (h && h[1] !== current?.owner) { $('#addrInput').value = h[1]; load(h[1], 'address'); }
  };
  addEventListener('hashchange', fromHash);
  fromHash();
}
function useWallet() {
  import('./wallet.js').then((m) => (m.connected() ? load(m.connected().address, 'wallet') : showEmpty()));
}
