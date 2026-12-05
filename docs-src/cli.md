---
route: cli
title: CLI
---
The package ships two commands:

- `wren-mcp` is the MCP server your client starts.
- `wren` is a helper for setup.

Run `wren` with `npx`:

```bash
npx -y -p @wrenagent/mcp@0.1.1 wren <command>
```

| Command | What it does |
|---|---|
| `install` | Adds Wren to Claude Desktop, Cursor and Windsurf, and prints the Claude Code command. |
| `login` | Asks for an API key, checks it with the server, and saves it to `~/.wren/config.json` with file mode 600. `--api <url>` points it at a self-hosted server. |
| `logout` | Removes the saved key. |
| `status` | Shows the server URL and the account the key belongs to. |
| `version` | Prints the version. |

`login` reads `WREN_API_KEY` if it is set, so it can also run without a prompt.
