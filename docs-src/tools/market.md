---
route: tools/market
title: Market tools
group: Tools
---
These tools need no key and are read-only.

## get_token

Live market data for one token.

| Input | Type | Notes |
|---|---|---|
| `chain` | chain id | One of the [11 chain ids](#/tools) |
| `address` | string | `0x…` contract, or a Solana mint |

The result has one entry per source under `sources`: `geckoterminal` (price, FDV, market cap, reserves, volume, top 3 pools), `dexscreener` (top 3 pairs), and `montra` on Elysium.

## newest_tokens

The newest pools on a chain from GeckoTerminal, or the newest launches from Montra on Elysium.

| Input | Type | Notes |
|---|---|---|
| `chain` | chain id | |
| `limit` | 1–50 | Default 20 |

## check_token

A honeypot and contract-risk screen. Run it before buying.

| Chain | Sources |
|---|---|
| Base | GoPlus, and a honeypot.is buy-and-sell simulation |
| BNB Chain, Ethereum | GoPlus, and a honeypot.is buy-and-sell simulation (`@wrenagent/mcp` 0.1.3 and later) |
| Robinhood Chain | GoPlus |
| Arbitrum, Polygon, Avalanche, Optimism | GoPlus (`@wrenagent/mcp` 0.1.3 and later) |
| Solana | GoPlus (mint, freeze and balance authorities) |
| Elysium, HyperEVM | No public source yet. The result points to the app, which runs its own bytecode check and sell simulation and measures the sell tax. |

The result has a `verdict`:

| Verdict | Meaning |
|---|---|
| `risky` | A honeypot-level problem was found, for example the sell fails, the sell tax is 10% or more, or the owner can change balances. Each problem is listed in `reasons`. |
| `caution` | Nothing blocks selling, but the deployer still holds powers such as an active mint or freeze authority, a pausable transfer, or unverified source code. Each one is listed in `cautions`. Large stablecoins often land here. |
| `no_flags` | At least one source answered and none raised anything. |
| `unknown` | No source answered. |

`no_flags` is not a guarantee.
