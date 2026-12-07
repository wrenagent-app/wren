---
route: tools
title: Tools
group: Tools
---
Wren exposes 15 tools. Every tool returns JSON as text. When a tool fails, its result is marked as an error and the text explains why.

| Tool | Key | Read-only | Page |
|---|---|---|---|
| `get_token` | no | yes | [Market](#/tools/market) |
| `newest_tokens` | no | yes | [Market](#/tools/market) |
| `check_token` | no | yes | [Market](#/tools/market) |
| `whoami` | yes | yes | [Memory & vault](#/tools/memory-vault) |
| `memory_add`, `memory_search`, `memory_delete` | yes | no | [Memory & vault](#/tools/memory-vault) |
| `vault_list`, `vault_get`, `vault_save`, `vault_versions` | yes | no | [Memory & vault](#/tools/memory-vault) |
| `agent_list`, `agent_create`, `agent_note`, `agent_notes` | yes | no | [Agents](#/tools/agents) |

Chains are given by id: `ely` (Elysium), `base` (Base), `rh` (Robinhood Chain), `sol` (Solana), `hyp` (HyperEVM), `bnb` (BNB Chain), `eth` (Ethereum), `arb` (Arbitrum), `poly` (Polygon), `avax` (Avalanche), `op` (Optimism). The six newest ids work with `@wrenagent/mcp` releases after 0.1.2.
