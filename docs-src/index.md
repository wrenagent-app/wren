---
route: ""
title: Wren
---
**Wren** is an onchain AI trading terminal. These docs cover the **Wren MCP server** (`@wrenagent/mcp`), which brings Wren into Claude, Cursor and any other MCP client, and the **Wren app** at [wrenagent.app](https://wrenagent.app).

The MCP server gives your AI client:

- **Live market data** for Elysium, Base, Robinhood Chain, Solana, HyperEVM, BNB Chain, Ethereum, Arbitrum, Polygon, Avalanche and Optimism.
- **A honeypot check** to run before buying a token.
- **Your Wren memory, vault and agents**, shared with the app.

None of the tools can sign a transaction or move funds.

## Start here

| Page | What it covers |
|---|---|
| [Getting started](#/getting-started) | From zero to your first tool call in two minutes |
| [Install](#/install) | The installer, Claude Code, and manual setup for other clients |
| [Tools](#/tools) | Every tool, with inputs and outputs |
| [CLI](#/cli) | `wren install`, `login`, `logout`, `status` |
| [Configuration](#/configuration) | Environment variables and config files |
| [Security](#/security) | What a key can do, and what nothing can do |

## Two tiers

| Tier | Needs | Tools |
|---|---|---|
| Market | Nothing | `get_token`, `newest_tokens`, `check_token` |
| Account | A Wren API key | `whoami`, memory, vault and agent tools |

Market tools call public data sources directly from your machine. Account tools call the Wren server with your API key. What they save appears on the Memory, Vault and Agents pages of the app.

> Package: [`@wrenagent/mcp` on npm](https://www.npmjs.com/package/@wrenagent/mcp). Source: [`mcp/` on GitHub](https://github.com/wrenagent-app/wren/tree/main/mcp).
