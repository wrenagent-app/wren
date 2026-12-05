---
route: tools/agents
title: Agent tools
group: Tools
---
These tools need an API key.

An agent in Wren is a record: a name, a goal, a status, an optional schedule, and a log of notes. The server stores agents but does not run them. Your MCP client, or you, does the work and writes notes back. Agents can never move funds.

| Tool | Inputs | Notes |
|---|---|---|
| `agent_list` | none | Every agent, most recently updated first |
| `agent_create` | `name`, `goal` (optional), `schedule` (optional free text, for example `every 4h`) | |
| `agent_note` | `id`, `text`, `kind` (`note`, `learning` or `run`) | Adds to the agent's log |
| `agent_notes` | `id` | The log, newest first |

A typical loop: ask your client to "check the newest Base pools for honeypots and log what you find to my Watcher agent". It calls `newest_tokens`, then `check_token`, then `agent_note`.
