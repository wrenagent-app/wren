---
route: app/terminal
title: Terminal
---
The Terminal answers in two ways.

**Built-in commands** work for everyone, with or without the AI:

| Command | Answer |
|---|---|
| `help` | The list of commands |
| `new base` | Newest launches on a chain, screened for honeypots |
| `trending solana` | What is moving on a chain right now |
| `price AERO` | Prices across chains for a symbol or name |
| a contract address | A honeypot check, with a link to the token page |
| `compare AERO and BRETT` | Two tokens side by side |
| `watchlist` | Opens your Watchlist |
| `health base` | Opens the chain page |

Chains: `base`, `robinhood`, `solana`, `elysium`, `hyperevm`.

**AI chat** is used when the Wren server has its AI switched on (`ANTHROPIC_API_KEY`). The model calls the same read-only market tools (`get_token`, `newest_tokens`) and can use your saved memories when you turn on Memory. Each message counts toward the daily allowance shown on Billing → Usage.

The Terminal is read-only: it never signs, sends, swaps, buys or sells.
