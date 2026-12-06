---
route: tools/agents
title: Agent tools
group: Tools
---
These tools need an API key.

An agent in Wren is a record: a name, a goal, a status, an optional schedule, and a log of notes. While the Wren server has its AI on, it runs every active agent that has a schedule: the model reads the goal and the latest notes, may call the read-only `get_token` and `newest_tokens`, and its report is saved as a `run` note. Your MCP client can also do the work and write notes back. Agents can never move funds.

| Tool | Inputs | Notes |
|---|---|---|
| `agent_list` | none | Every agent, most recently updated first |
| `agent_create` | `name`, `goal` (optional), `schedule` (optional: `hourly`, `every 6h`, `every 12h`, `daily`, `every 2 days` or `weekly`) | |
| `agent_note` | `id`, `text`, `kind` (`note`, `learning` or `run`) | Adds to the agent's log |
| `agent_notes` | `id` | The log, newest first |

A typical loop: ask your client to "check the newest Base pools for honeypots and log what you find to my Watcher agent". It calls `newest_tokens`, then `check_token`, then `agent_note`.
