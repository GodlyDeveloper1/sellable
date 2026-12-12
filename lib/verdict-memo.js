// Compact on-chain verdict format, written with the SPL Memo program.
// SELLABLE1 <mint> <grade> <score> <displayedUsd> <sellableUsd> <depthUsd> <washPct> <unix>
export const MEMO_PROGRAM = 'MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr';
export const TAG = 'SELLABLE1';

export function encodeVerdict(v) {
  const n = (x) => Math.round(Number(x) || 0);
  return [
    TAG,
    v.mint,
    v.grade,
    n(v.score),
    n(v.displayed_value_usd),
    n(v.sellable_market_cap_usd),
    n(v.exit_depth_usd),
    Math.round(Number(v.wash?.suspected_wash_pct ?? v.suspected_wash_pct ?? 0)),
    Math.floor(Date.parse(v.checked_at || Date.now()) / 1000),
  ].join(' ');
}

/** Parse every verdict out of a memo string (RPC joins multiple memos with "; "). */
export function decodeVerdicts(memoField) {
  if (!memoField) return [];
  const out = [];
  const re = /SELLABLE1 ([1-9A-HJ-NP-Za-km-z]{32,44}) (SELLABLE|THIN|TRAP) (\d+) (\d+) (\d+) (\d+) (\d+) (\d+)/g;
  let m;
  while ((m = re.exec(memoField))) {
    out.push({
      mint: m[1], grade: m[2], score: +m[3],
      displayed_value_usd: +m[4], sellable_market_cap_usd: +m[5],
      exit_depth_usd: +m[6], suspected_wash_pct: +m[7],
      checked_at: new Date(+m[8] * 1000).toISOString(),
      raw: m[0],
    });
  }
  return out;
}
