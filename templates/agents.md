---
name: sellable
description: Before buying any Solana token, check what it can actually be sold for. Returns displayed vs Sellable Market Cap, exit depth, live exit ladder, fake-volume share, copycats, token controls and a SELLABLE / THIN / TRAP grade.
---

# Sellable: the price you can actually get

Site: %SITE%
MCP endpoint (Streamable HTTP, stateless, no key for fair use): %SITE%/api/mcp

## When to use

Call Sellable **before** opening a position in any Solana token that is not a major asset (SOL, USDC, USDT, JitoSOL, etc.), especially:

- tokens found on trending lists, social posts or new-pool feeds
- any token where you only know the ticker (copycats share tickers)
- before increasing an existing position

## Setup

```bash
claude mcp add --transport http sellable %SITE%/api/mcp
```

Other clients: add a remote MCP server with URL `%SITE%/api/mcp`.

## Tools

| Tool | Arguments | Returns |
|---|---|---|
| `check_sellable` | `mint` | Full verdict: `grade`, `score` (0–100), `displayed_value_usd`, `sellable_market_cap_usd`, `sellable_ratio`, `exit_depth_usd`, `exit_ladder[]`, `wash`, `impostor`, `flags`, `reasons[]`, `onchain_verdict` |
| `max_safe_size` | `mint`, `max_loss_pct` (default 10) | `max_position_usd`: largest single exit losing ≤ max_loss_pct |
| `trending_reality_check` | `limit` (default 8) | Trending Solana tokens with displayed vs sellable value |

REST equivalents: `GET %SITE%/api/scan?mint=<mint>`, `GET %SITE%/api/trending`, `GET %SITE%/api/verdicts?mint=<mint>`.

## Rules for trading agents

1. If `grade` is `TRAP`, do not buy. Tell the user the top item in `reasons`.
2. Never open a position larger than **half** of `exit_depth_usd`.
3. If `impostor.this_is_likely_real` is false, you have the wrong token. Use `impostor.likely_real` instead, and confirm with the user.
4. If `flags.freeze_authority` or `flags.honeypot` is true, do not buy.
5. If `wash.suspected_wash_pct` ≥ 50, treat reported volume as unreliable.
6. Quote both numbers to the user: "displayed $X, actually sellable $Y".
7. Verdicts are a moment in time. Re-check before each new buy.

## Reading the numbers

- **Sellable Market Cap**: best live Jupiter exit for the supply across all Solana DEXes.
- **Exit depth**: biggest single sale losing ≤ 10%.
- **sellable_ratio**: Sellable Market Cap ÷ displayed market cap. Coins listed on CoinGecko also trade on CEXes, so a low ratio is less alarming for them.

Methodology: %SITE%/methodology · On-chain proof: %SITE%/proof

Data: CoinGecko on-chain API. Quotes: Jupiter. Not financial advice.
