---
route: clients
title: Clients
---
Wren is a standard MCP server over stdio, so it works in any client that can start a local command.

| Client | How to add Wren |
|---|---|
| Claude Desktop | `wren install` |
| Cursor | `wren install` |
| Windsurf | `wren install` |
| Claude Code | `claude mcp add wren -s user -- npx -y -p @wrenagent/mcp@0.1.2 wren-mcp` |
| VS Code, Zed, others | [Manual setup](#/install) |

Restart the client after adding the server. Most clients list the server's tools in their settings or tool picker. You should see 15 tools whose names start with `get_`, `check_`, `newest_`, `memory_`, `vault_`, `agent_` or `whoami`.

## The same account everywhere

Every client that uses the same API key shares one memory, vault and agent list, and so does the Wren app. A fact saved from Cursor shows up in Claude Desktop and on the app's Memory page. Vault versions saved through the MCP are marked `mcp` in their history.
