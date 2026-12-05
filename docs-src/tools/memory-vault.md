---
route: tools/memory-vault
title: Memory & vault tools
group: Tools
---
These tools need an API key. They act on your Wren account, and the app shows what they save.

## whoami

Returns the account behind the key: `user.address`, and `auth.kind` (`api_key`).

## Memory

Short facts the AI terminal recalls when its Memory toggle is on.

| Tool | Inputs | Notes |
|---|---|---|
| `memory_add` | `text` (up to 4000 characters), `tags` (optional, up to 12) | Returns the new memory with its `id` |
| `memory_search` | `query`, `tag`, `limit` (all optional) | Matches every word of `query`. With no query it lists the newest. Returns `items` and `total`. |
| `memory_delete` | `id` | |

## Vault

Versioned documents. Saving never overwrites: every save adds a version.

| Tool | Inputs | Notes |
|---|---|---|
| `vault_list` | `query` (matches titles), `limit` | Newest first |
| `vault_get` | `id` | The current version, with `content` |
| `vault_save` | `title` and `content` to create; `id` with `content`, `title` or `note` to add a version | |
| `vault_versions` | `id` | Every version, with its `source` (`mcp` or `app`) and `note` |
