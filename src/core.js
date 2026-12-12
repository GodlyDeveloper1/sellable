// Shared helpers + site shell behaviour (nav, motion, wallet picker, toasts).
export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const usd = (n) => {
  n = Number(n) || 0;
  const t = (x, d) => x.toFixed(d).replace(/\.0+$|(\.\d*?)0+$/, '$1');
  if (n >= 1e9) return '$' + t(n / 1e9, 2) + 'B';
  if (n >= 1e6) return '$' + t(n / 1e6, 2) + 'M';
  if (n >= 1e4) return '$' + t(n / 1e3, 1) + 'K';
  return '$' + n.toLocaleString(undefined, { maximumFractionDigits: n < 10 ? 2 : 0 });
};
export const full = (n) => '$' + Math.round(Number(n) || 0).toLocaleString();
export const pct = (r) => (r < 0.0001 ? '<0.01%' : (r * 100).toFixed(r < 0.01 ? 2 : r < 0.1 ? 1 : 0) + '%');
export const solscan = (sig) => `https://solscan.io/tx/${sig}`;

export let CONFIG = { publisher: null, rpc: 'https://solana-rpc.publicnode.com' };
export const configReady = fetch('/api/config').then((r) => r.json()).then((c) => (CONFIG = { ...CONFIG, ...c })).catch(() => CONFIG);

export async function api(path) {
  const r = await fetch(path);
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || `Request failed (${r.status})`);
  return j;
}

export function toast(html, ms = 5000) {
  const t = $('#toast');
  t.innerHTML = html;
  t.classList.add('show');
  clearTimeout(toast.h);
  toast.h = setTimeout(() => t.classList.remove('show'), ms);
}

export function countUp(el, to, fmt = full, ms = 1400) {
  const start = performance.now();
  const step = (t) => {
    const k = Math.max(0, Math.min(1, (t - start) / ms));
    el.textContent = fmt(to * (1 - Math.pow(1 - k, 4)));
    if (k < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

/* ---------- reveal on scroll (+ split headlines into words) ---------- */
const io = new IntersectionObserver(
  (es) => es.forEach((e) => e.isIntersecting && (e.target.classList.add('in'), io.unobserve(e.target))),
  { threshold: 0.15, rootMargin: '0px 0px -40px 0px' }
);
export const watch = (root = document) => $$('.reveal, .wipe, .split', root).forEach((el) => io.observe(el));
function splitWords() {
  $$('.split').forEach((el) => {
    if (el.dataset.done) return;
    el.dataset.done = 1;
    let i = 0;
    const walk = (node) => {
      [...node.childNodes].forEach((n) => {
        if (n.nodeType === 3) {
          const frag = document.createDocumentFragment();
          n.textContent.split(/(\s+)/).forEach((part) => {
            if (!part) return;
            if (/^\s+$/.test(part)) return frag.append(part);
            const w = document.createElement('span');
            w.className = 'w';
            w.innerHTML = `<span style="transition-delay:${(i++ * 0.05).toFixed(2)}s">${esc(part)}</span>`;
            frag.append(w);
          });
          n.replaceWith(frag);
        } else if (n.nodeType === 1) walk(n);
      });
    };
    walk(el);
  });
}

/* ---------- nav ---------- */
function shell() {
  const nav = $('.nav');
  let lastY = scrollY;
  addEventListener('scroll', () => {
    const h = document.documentElement;
    $('#progress').style.width = (h.scrollTop / Math.max(1, h.scrollHeight - h.clientHeight)) * 100 + '%';
    const y = scrollY;
    nav?.classList.toggle('hide', y > lastY && y > 300 && !document.body.classList.contains('menu-open'));
    lastY = y;
  }, { passive: true });

  if ($('#burger')) $('#burger').onclick = () => {
    const open = document.body.classList.toggle('menu-open');
    $('#burger').setAttribute('aria-expanded', open);
    $('#menu').setAttribute('aria-hidden', !open);
  };
  const drop = $('.drop');
  if (drop) {
    $('.drop-btn').onclick = () => {
      const o = drop.classList.toggle('open');
      $('.drop-btn').setAttribute('aria-expanded', o);
    };
    document.addEventListener('click', (e) => { if (!drop.contains(e.target)) drop.classList.remove('open'); });
  }

  // app: "More" sheet on phones
  const sheet = $('#moreSheet'), back = $('#sheetBack'), more = $('#moreBtn');
  if (sheet) {
    const set = (o) => { sheet.classList.toggle('open', o); back.hidden = !o; more.setAttribute('aria-expanded', o); sheet.setAttribute('aria-hidden', !o); };
    more.onclick = () => set(!sheet.classList.contains('open'));
    back.onclick = () => set(false);
    addEventListener('keydown', (e) => e.key === 'Escape' && set(false));
  }

  // curtain wipe on internal navigation
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  document.addEventListener('click', (e) => {
    const a = e.target.closest('a[href]');
    if (!a || reduce || e.metaKey || e.ctrlKey || e.shiftKey || a.target === '_blank') return;
    const url = new URL(a.href, location.href);
    if (url.origin !== location.origin || /\.(md|txt|png|svg|json)$/.test(url.pathname)) return;
    if (url.pathname === location.pathname) return;
    e.preventDefault();
    $('.curtain').classList.add('out');
    setTimeout(() => (location.href = url.href), 480);
  });
  addEventListener('pageshow', (e) => e.persisted && $('.curtain').classList.remove('out'));

  // copy buttons + tabs
  document.addEventListener('click', (e) => {
    const cp = e.target.closest('.copy');
    if (cp) {
      navigator.clipboard.writeText($('#' + cp.dataset.copy).textContent.trim());
      cp.textContent = 'Copied';
      setTimeout(() => (cp.textContent = 'Copy'), 1500);
    }
    const tab = e.target.closest('.tabs button');
    if (tab) {
      const group = tab.parentElement;
      $$('button', group).forEach((b) => b.setAttribute('aria-selected', b === tab));
      $$(`[data-tabs="${group.id}"]`).forEach((p) => (p.hidden = p.dataset.tab !== tab.dataset.tab));
    }
  });

  // 3D tilt on cards
  if (!reduce && matchMedia('(pointer:fine)').matches)
    $$('.card, .plan, .contact-grid a').forEach((c) => {
      c.classList.add('tilt');
      c.addEventListener('mousemove', (e) => {
        const r = c.getBoundingClientRect();
        const x = (e.clientX - r.left) / r.width - 0.5, y = (e.clientY - r.top) / r.height - 0.5;
        c.style.transform = `perspective(900px) rotateX(${(-y * 7).toFixed(2)}deg) rotateY(${(x * 9).toFixed(2)}deg) translateY(-4px)`;
      });
      c.addEventListener('mouseleave', () => (c.style.transform = ''));
    });

  // magnetic primary buttons
  if (!reduce && matchMedia('(pointer:fine)').matches)
    $$('.btn, .search button, .wallet-btn').forEach((b) => {
      b.addEventListener('mousemove', (e) => {
        const r = b.getBoundingClientRect();
        b.style.transform = `translate(${(e.clientX - r.left - r.width / 2) * 0.12}px, ${(e.clientY - r.top - r.height / 2) * 0.2}px)`;
      });
      b.addEventListener('mouseleave', () => (b.style.transform = ''));
    });
}

/* ---------- wallet picker ---------- */
let walletMod = null;
const loadWallet = async () => (walletMod ||= await import('./wallet.js'));

export const short = (a) => a.slice(0, 4) + '…' + a.slice(-4);
function setWalletBtn(w) {
  const b = $('#walletBtn');
  if (b) { b.textContent = w ? short(w.address) : 'Connect wallet'; b.classList.toggle('on', !!w); }
  $$('.wallet-slot').forEach((el) => (el.innerHTML = w
    ? `<span class="wdot"></span><span class="wtext"><b>${short(w.address)}</b><small>${esc(w.name)} · Solana mainnet</small></span><button class="linkbtn" data-disconnect>Disconnect</button>`
    : `<button class="btn sm" data-connect>Connect wallet</button>`));
  dispatchEvent(new CustomEvent('wallet:change', { detail: w || null }));
}

// connect from the app shell: after connecting, go to the dashboard
async function connectFlow() {
  try {
    await openPicker();
    if (document.body.dataset.page !== 'dashboard') location.href = '/dashboard';
  } catch {}
}
document.addEventListener('click', async (e) => {
  if (e.target.closest('[data-connect]')) connectFlow();
  if (e.target.closest('[data-disconnect]')) { const m = await loadWallet(); await m.disconnect(); setWalletBtn(null); }
});

export function openPicker() {
  return new Promise(async (resolve, reject) => {
    const m = await loadWallet();
    const box = $('#picker');
    $('#pickerList').innerHTML = m.WALLETS.map((w) => {
      const ok = !!w.get();
      return `<li><button data-w="${w.id}"><span class="wicon" data-l="${w.name[0]}"><img src="${m.iconFor(w)}" alt="" onerror="this.remove()"></span>${w.name}<span class="st ${ok ? 'ok' : ''}">${ok ? 'Detected' : 'Install'}</span></button></li>`;
    }).join('') + (m.connected() ? `<li><button data-w="__off">Disconnect ${esc(m.connected().name)}</button></li>` : '');
    box.hidden = false;
    const close = (err) => { box.hidden = true; box.onclick = null; err ? reject(err) : null; };
    box.onclick = async (e) => {
      if (e.target === box || e.target.closest('[data-close]')) return close(new Error('Wallet selection closed'));
      const btn = e.target.closest('[data-w]');
      if (!btn) return;
      if (btn.dataset.w === '__off') { await m.disconnect(); setWalletBtn(null); return close(new Error('Disconnected')); }
      try {
        const w = await m.connect(btn.dataset.w);
        setWalletBtn(w);
        box.hidden = true;
        box.onclick = null;
        resolve(m);
      } catch (err) { toast(esc(err.message)); }
    };
  });
}

export async function ensureWallet() {
  const m = await loadWallet();
  return m.connected() ? m : openPicker();
}

/** In-site confirm dialog (replaces the browser's confirm()). Resolves true/false. */
export function confirmModal({ title, rows = [], note = '', ok = 'Continue' }) {
  return new Promise((resolve) => {
    const box = document.createElement('div');
    box.className = 'picker';
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-modal', 'true');
    box.innerHTML = `<div class="picker-card">
      <div class="picker-head"><h3>${esc(title)}</h3><button class="x" data-no aria-label="Close">×</button></div>
      <dl class="confirm-rows">${rows.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>
      ${note ? `<p class="picker-note">${esc(note)}</p>` : ''}
      <div class="confirm-actions"><button class="ghost" data-no>Cancel</button><button class="btn" data-yes>${esc(ok)}</button></div>
    </div>`;
    const done = (v) => { box.remove(); removeEventListener('keydown', key); resolve(v); };
    const key = (e) => e.key === 'Escape' && done(false);
    box.onclick = (e) => {
      if (e.target === box || e.target.closest('[data-no]')) done(false);
      else if (e.target.closest('[data-yes]')) done(true);
    };
    addEventListener('keydown', key);
    document.body.append(box);
    box.querySelector('[data-yes]').focus();
  });
}

/** Record verdicts on Solana mainnet with a Memo transaction signed in the user's wallet. */
export async function stamp(verdicts, outEl, after) {
  try {
    const w = await ensureWallet();
    const { encodeVerdict } = await import('../lib/verdict-memo.js');
    const memos = verdicts.map(encodeVerdict);
    const { txCount, feeSol } = w.plan(memos);
    const ok = await confirmModal({
      title: `Stamp ${memos.length} verdict${memos.length > 1 ? 's' : ''} on Solana`,
      rows: [['Network', 'Solana mainnet'], ['Program', 'SPL Memo'], ['Transactions', String(txCount)], ['Network fee', `≈ ${feeSol} SOL`], ['Signing wallet', `${w.connected().name} · ${w.connected().address.slice(0, 4)}…${w.connected().address.slice(-4)}`]],
      note: "You'll approve it in your wallet. Verdicts are public and permanent once recorded.",
      ok: 'Stamp on Solana',
    });
    if (!ok) return;
    if (outEl) outEl.textContent = 'Waiting for your wallet…';
    await configReady;
    const sigs = await w.writeMemos(memos, CONFIG.rpc);
    const links = sigs.map((s) => `<a href="${solscan(s)}" target="_blank" rel="noopener">${s.slice(0, 10)}…</a>`).join(' ');
    if (outEl) outEl.innerHTML = 'Recorded: ' + links;
    const addr = w.connected().address;
    toast(CONFIG.publisher && addr !== CONFIG.publisher
      ? `Recorded from your wallet. The public Proof ledger lists the publisher wallet only.<br>${links}`
      : 'Verdict written to Solana mainnet · ' + links, 9000);
    after && setTimeout(after, 4000);
  } catch (e) {
    if (outEl) outEl.textContent = e.message;
    if (!/closed|Disconnected/.test(e.message)) toast(esc(e.message));
  }
}

export function boot() {
  splitWords();
  shell();
  watch();
  if ($('#walletBtn')) $('#walletBtn').onclick = connectFlow;
  setWalletBtn(null);
  // quietly restore a wallet the user already approved (no popup)
  (async () => {
    let id; try { id = localStorage.getItem('sellable.wallet'); } catch {}
    if (!id) return;
    const m = await loadWallet();
    const w = m.WALLETS.find((x) => x.id === id)?.get();
    if (!w) return;
    try { await w.connect({ onlyIfTrusted: true }); setWalletBtn(await m.connect(id)); } catch {}
  })();
}
