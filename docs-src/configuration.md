---
route: configuration
title: Configuration
---
Settings are read from the environment first, then from `~/.wren/config.json`, which `wren login` writes.

| Variable | Default | Purpose |
|---|---|---|
| `WREN_API_KEY` | from `wren login` | API key for the account tools. |
| `WREN_API_URL` | `https://api.wrenagent.app/api` | Wren server. Change it to use a self-hosted server. |
| `WREN_HOME` | `~/.wren` | Folder for `config.json`. |

The market tools call these public sources directly. None of them needs a key.

| Source | Used for |
|---|---|
| GeckoTerminal | Prices, pools, newest pools on every chain |
| DexScreener | Pairs, liquidity and volume (all chains except Elysium) |
| Montra | Elysium launches and token data |
| GoPlus | Contract-risk checks on Base, Robinhood Chain and Solana |
| honeypot.is | Buy and sell simulation on Base |

## Self-hosting

The Wren server is open source in [`server/`](https://github.com/wrenagent-app/wren/tree/main/server). Run your own, create a key in an app that points at it (Settings → Server), and set `WREN_API_URL` to its `/api` URL.
