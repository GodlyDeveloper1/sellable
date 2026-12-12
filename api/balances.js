// Reads a wallet's SPL token balances for the dashboard.
// The address arrives in the POST body (never in a URL), is used for this one RPC read,
// and is not stored or logged. Response is no-store.
const PROGRAMS = ['TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA', 'TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb'];
const NODES = [process.env.SOLANA_BALANCE_RPC_URL, 'https://api.mainnet-beta.solana.com'].filter(Boolean);
const isAddr = (s) => typeof s === 'string' && /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(s);

async function rpc(url, method, params) {
  // cap each read so a wallet with an enormous number of token accounts fails cleanly instead of timing out
  const r = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }), signal: AbortSignal.timeout(12000) });
  const len = Number(r.headers.get('content-length') || 0);
  if (len > 25_000_000) throw new Error('This wallet holds too many token accounts to read here');
  const j = await r.json().catch(() => ({ error: { message: `HTTP ${r.status}` } }));
  if (j.error) throw new Error(j.error.message || 'RPC error');
  return j.result;
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST { owner }' });
  const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {};
  if (!isAddr(body.owner)) return res.status(400).json({ error: 'Not a Solana address' });
  let lastErr;
  for (const url of NODES) {
    try {
      const results = await Promise.all(PROGRAMS.map((p) => rpc(url, 'getTokenAccountsByOwner', [body.owner, { programId: p }, { encoding: 'jsonParsed', commitment: 'confirmed' }])));
      const m = new Map(), frozen = [];
      for (const r of results) for (const acc of r.value) {
        const i = acc.account.data.parsed.info;
        const amt = BigInt(i.tokenAmount.amount);
        if (amt === 0n) continue;
        if (i.state === 'frozen') frozen.push(i.mint);
        const prev = m.get(i.mint);
        m.set(i.mint, { mint: i.mint, amount: ((prev ? BigInt(prev.amount) : 0n) + amt).toString(), decimals: i.tokenAmount.decimals });
      }
      return res.status(200).json({ holdings: [...m.values()], frozen });
    } catch (e) {
      lastErr = e.name === 'TimeoutError' ? new Error('This wallet holds too many token accounts to read in time') : e;
      if (/too many/.test(lastErr.message)) break;
    }
  }
  const tooMany = /too many/.test(lastErr?.message || '');
  res.status(tooMany ? 413 : 502).json({ error: tooMany ? lastErr.message + '.' : 'Solana RPC refused the balance lookup' + (lastErr ? ` (${lastErr.message})` : '') + '. Try again in a moment.' });
}
