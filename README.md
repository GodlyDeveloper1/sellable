# SELLABLE: the price you can actually get

**Long Tail: CoinGecko API Hackathon on Solana · Track: Trading & Financial Markets**

Every chart shows a market cap. For most long-tail Solana tokens that number can't be sold: pools are thin, volume is churned by the same wallets, and copycat tokens share the same ticker. **Sellable shows the real exit value for any Solana token**: what you'd actually receive if you sold $100, $1k, $10k, $100k, $1M, or if every holder sold at once.

- **Sellable Market Cap**: the best live exit for the whole supply across every Solana DEX, next to the displayed market cap.
- **Exit depth**: the biggest single sale that loses ≤10%. Size your position below it.
- **Fake volume**: share of recent volume from wallets trading both sides, robotic repeat sizes, top-wallet concentration, volume/liquidity turnover.
- **Which one is real?** Every token sharing the ticker, ranked by CoinGecko listing and liquidity.
- **Token controls**: freeze authority, mint authority, honeypot flag, holders, top-10 concentration.
- **Reality board**: today's trending Solana tokens, "$X displayed, $Y actually sellable".
- **On Solana**: verdicts are written to mainnet with the Memo program and read back from chain.
- **For agents**: an MCP server so trading agents call `check_sellable` before they buy.

> **Live app: https://sellable-lovat.vercel.app** · Demo video: https://youtu.be/AHbQ4behiQ4

## The site

A launch-ready product site, not a one-page demo. Shared nav and footer on every page.

| Page | What it's for |
|---|---|
| [Home](https://sellable-lovat.vercel.app) | The problem story (horizontal scroll), live stats, reality board teaser |
| [Dashboard](https://sellable-lovat.vercel.app/dashboard) | Connect any Solana wallet (or paste an address, read-only): every token's displayed value vs what its exact balance would sell for, % kept, exit depth, fake volume, token controls, sorted by biggest gap; stamp a verdict; share-card image |
| [Watchlist](https://sellable-lovat.vercel.app/watchlist) | Saved tokens (this browser only), re-quoted each visit with the change since last time |
| [Check a token](https://sellable-lovat.vercel.app/check) | The scanner: full verdict for any mint |
| [Reality board](https://sellable-lovat.vercel.app/board) | Trending Solana tokens, displayed vs sellable, stamp the board on Solana |
| [For traders](https://sellable-lovat.vercel.app/traders) | Sizing positions under exit depth |
| [For token teams & launchpads](https://sellable-lovat.vercel.app/teams) | How a project proves its liquidity is real + live on-chain badge |
| [For AI agents](https://sellable-lovat.vercel.app/agents) | MCP setup, [/agents.md](https://sellable-lovat.vercel.app/agents.md) skill file, [/llms.txt](https://sellable-lovat.vercel.app/llms.txt) |
| [Pricing](https://sellable-lovat.vercel.app/pricing) | Free for people; Pro API and partner plans |
| [Methodology](https://sellable-lovat.vercel.app/methodology) | Every formula and its limits |
| [Proof](https://sellable-lovat.vercel.app/proof) | Verdicts read back from Solana mainnet, with tx links and live counters |
| [FAQ](https://sellable-lovat.vercel.app/faq) · [About](https://sellable-lovat.vercel.app/about) · [Contact](https://sellable-lovat.vercel.app/contact) · [Terms](https://sellable-lovat.vercel.app/terms) · [Privacy](https://sellable-lovat.vercel.app/privacy) | |

## Screenshots

| | |
|---|---|
| ![Home: live displayed vs sellable](docs/hero.jpg) | ![Token check: BONK verdict, exit ladder, exit depth](docs/scan.jpg) |
| ![Reality board: trending Solana tokens](docs/board.jpg) | ![Proof: verdicts read back from Solana mainnet](docs/proof.jpg) |

## How CoinGecko API is used

All market data comes from the CoinGecko on-chain API (`network = solana`). The key stays on the server.

| Endpoint | Used for |
|---|---|
| `GET /onchain/networks/solana/tokens/{mint}` | Displayed price, market cap / FDV, decimals, total reserves, 24h volume |
| `GET /onchain/networks/solana/tokens/{mint}/info` | Mint & freeze authority, honeypot flag, GT score, holder count & distribution |
| `GET /onchain/networks/solana/tokens/{mint}/pools` | Every pool, its DEX, reserves, 24h volume and transactions |
| `GET /onchain/networks/solana/pools/{pool}/trades` | Last 300 trades: round-trip wallets, repeat sizes, wallet concentration |
| `GET /onchain/search/pools?query={symbol}&network=solana&include=base_token` | Same-name / copycat token detection |
| `GET /onchain/networks/solana/trending_pools?include=base_token` | Reality board token list |
| `GET /onchain/networks/solana/tokens/multi/{mints}` | Batch prices / supply for the board |

Plan switching is one setting: `COINGECKO_PLAN=demo` uses `api.coingecko.com` with `x-cg-demo-api-key`; `COINGECKO_PLAN=pro` uses `pro-api.coingecko.com` with `x-cg-pro-api-key` (Analyst). With no key, it falls back to CoinGecko's keyless public on-chain API.

## How Solana is used

1. **Live Solana liquidity**: every exit number is a real Jupiter swap quote routed across all Solana DEXes (Raydium, Orca, Meteora, Pump AMM…), not a model.
2. **Verdicts on mainnet**: "Stamp on Solana" writes a compact verdict with the SPL **Memo program**, signed in the user's wallet (Phantom, Solflare or Backpack, chosen from a picker):
   `SELLABLE1 <mint> <grade> <score> <displayedUsd> <sellableUsd> <depthUsd> <washPct> <unix>`
   Ten verdicts fit in one transaction, so a whole board costs **0.000005 SOL** (one base fee). No custom program was deployed, so there's no rent and nothing to trust but the chain.
3. **Reading from chain**: `/api/verdicts` and the MCP tool read verdicts with one `getSignaturesForAddress` call on the publisher wallet (`PUBLISHER_ADDRESS`). Any wallet, app or agent can do the same without this website.

## For AI agents (MCP)

```bash
claude mcp add --transport http sellable https://sellable-lovat.vercel.app/api/mcp
```

Tools: `check_sellable(mint)`, `max_safe_size(mint, max_loss_pct)`, `trending_reality_check(limit)`.

REST: `GET /api/scan?mint=…` · `GET /api/trending` · `GET /api/verdicts?mint=…` · `GET /api/badge?mint=…` (SVG of the latest on-chain verdict)

Agent files: `/agents.md` (skill file with buying rules) and `/llms.txt`.

## Run it locally

Requires Node 20+.

```bash
git clone https://github.com/GodlyDeveloper1/sellable.git
cd sellable
npm install
cp .env.example .env        # then open .env and paste your CoinGecko key
npm run check               # prints a full verdict for BONK from the terminal
npx vercel dev              # app + API on http://localhost:3000
```

### Environment (`.env.example`)

| Variable | Meaning |
|---|---|
| `COINGECKO_API_KEY` | Demo or Analyst key. Never commit it. |
| `COINGECKO_PLAN` | `demo` or `pro` |
| `PUBLISHER_ADDRESS` | Public address of the wallet whose memos form the official ledger (public key only) |
| `SOLANA_RPC_URL` / `PUBLIC_SOLANA_RPC_URL` | Mainnet RPC (default: keyless publicnode) |

## How the numbers are computed

- **Exit ladder**: Jupiter quotes `{mint} → USDC` for $100…$1M worth at CoinGecko's price. Haircut = 1 − received ÷ sold.
- **Exit depth**: geometric bisection between the last ladder step under 10% loss and the first above it (4 extra quotes).
- **Sellable Market Cap**: best quote across selling 100%, 10% and 1% of supply (and the ladder). Huge orders can route worse than smaller ones, so the max is the honest achievable exit. Falls back to half of pool reserves if no route exists.
- **Score (0–100)**: exit depth (log, 60) + on-chain realisation (25; CoinGecko-listed coins also trade on CEXes, so they get a floor) + GT score (15) − heavy churn − freeze authority (30) − mint authority (20). Honeypot → 0. Probable copycat → capped at 10. Grades: SELLABLE ≥ 65, THIN ≥ 35, TRAP < 35.

## Built during the hackathon

All code in this repo was written from 1 Dec 2026 for Long Tail.

---

Market data provided by [CoinGecko](https://www.coingecko.com/en/api). Quotes by Jupiter. Not financial advice.
