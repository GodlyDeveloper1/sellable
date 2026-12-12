TITLE
Sellable: the price you can actually get

ONE-LINER
Every chart shows a market cap; Sellable shows what you'd actually walk away with if you sold any Solana token, quoted live and recorded on Solana mainnet.

TRACK
Trading & Financial Markets

DESCRIPTION
Market cap is the most quoted number in crypto and the least honest one for long-tail tokens. It multiplies the last trade's price by the whole supply, as if every token could be sold at that price. On thin Solana pools they can't: a token showing $190M can have barely $130K of real exit.

Sellable replaces that number with one you can act on.

• Sellable Market Cap: the best live exit for the supply across every Solana DEX, shown next to the displayed market cap.
• Exit ladder: real Jupiter quotes for selling $100, $1k, $10k, $100k and $1M, with the haircut at each size.
• Exit depth: the biggest single sale that loses no more than 10%. Traders size positions below it.
• Fake volume: share of recent volume from wallets trading both sides, robotic repeat sizes and top-wallet concentration.
• Same-name check: every token sharing the ticker, ranked so you know which one is real.
• Token controls: freeze and mint authority, honeypot flag, holders, top-10 concentration.
• A 0 to 100 score and a SELLABLE / THIN / TRAP grade.

It is built as a real product, not a demo page: a home page with the problem story, a token checker, a live Reality Board of today's trending Solana tokens, pages for traders, for token teams and launchpads, and for AI agents, plus pricing, full methodology with formulas and limits, an on-chain Proof page, FAQ, about, contact, terms and privacy.

On Solana: verdicts are written to mainnet with the SPL Memo program, signed in the user's own wallet (Phantom, Solflare or Backpack from a picker). Ten verdicts fit in one transaction, so stamping the whole board costs one base fee. The Proof page and the API read them back with a single getSignaturesForAddress call, so any wallet, app or agent can verify them without trusting our server. Token teams can embed a live SVG badge that always shows their latest on-chain verdict.

For AI agents: an MCP server with check_sellable, max_safe_size and trending_reality_check, a skill file at /agents.md with buying rules (never buy a TRAP, never size above half the exit depth), and /llms.txt.

HOW THE COINGECKO API IS USED
All market data comes from the CoinGecko on-chain API on the Solana network. The key stays on the server.

• GET /onchain/networks/solana/tokens/{mint}: displayed price, market cap or FDV, decimals, total reserves, 24h volume.
• GET /onchain/networks/solana/tokens/{mint}/info: mint and freeze authority, honeypot flag, GT score, holder count and distribution.
• GET /onchain/networks/solana/tokens/{mint}/pools: every pool, its DEX, reserves, 24h volume and transactions.
• GET /onchain/networks/solana/pools/{pool}/trades: the last 300 trades, used for round-trip wallets, repeat sizes and wallet concentration.
• GET /onchain/search/pools?query={symbol}&network=solana: same-name and copycat detection.
• GET /onchain/networks/solana/trending_pools: the token list for the Reality Board.
• GET /onchain/networks/solana/tokens/multi/{mints}: batch prices and supply for the board.

CoinGecko supplies the displayed number and the context; Jupiter supplies the real sale quote; the gap between them is the product.

LINKS
Live app: https://sellable-lovat.vercel.app
Check a token: https://sellable-lovat.vercel.app/check
Reality board: https://sellable-lovat.vercel.app/board
Methodology: https://sellable-lovat.vercel.app/methodology
On-chain proof: https://sellable-lovat.vercel.app/proof
For AI agents: https://sellable-lovat.vercel.app/agents
MCP endpoint: https://sellable-lovat.vercel.app/api/mcp
Agent skill file: https://sellable-lovat.vercel.app/agents.md
GitHub: https://github.com/GodlyDeveloper1/sellable
Demo video: https://youtu.be/AHbQ4behiQ4
X: https://x.com/DiagurenDev

TEAM
Diaguren Labs, Lagos, Nigeria. Contact: godlydeveloper1@gmail.com
