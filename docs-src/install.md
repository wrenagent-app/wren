---
route: install
title: Install
---
Always install a pinned version. The commands below pin `0.1.0`, so a new release never runs on your machine until you choose to update.

## Installer

```bash
npx -y -p @wrenagent/mcp@0.1.0 wren install
```

The installer looks for these clients and adds a `wren` entry to each one it finds:

| Client | Config file |
|---|---|
| Claude Desktop | macOS `~/Library/Application Support/Claude/claude_desktop_config.json`, Windows `%APPDATA%\Claude\claude_desktop_config.json`, Linux `~/.config/Claude/claude_desktop_config.json` |
| Cursor | `~/.cursor/mcp.json` |
| Windsurf | `~/.codeium/windsurf/mcp_config.json` |

The installer keeps every other server in the file and saves a backup next to it (`.bak`). It never rewrites a file that is not valid JSON.

## Claude Code

```bash
claude mcp add wren -s user -- npx -y -p @wrenagent/mcp@0.1.0 wren-mcp
```

## Manual setup

For VS Code, Zed or any other client, add a stdio server named `wren`:

```json
{
  "mcpServers": {
    "wren": {
      "command": "npx",
      "args": ["-y", "-p", "@wrenagent/mcp@0.1.0", "wren-mcp"]
    }
  }
}
```

To use the account tools without running `wren login`, add the key to the entry:

```json
"env": { "WREN_API_KEY": "wren_sk_…" }
```

## Update

Change `0.1.0` to the new version in your client config, or run the installer for the new version. The [changelog](https://github.com/wrenagent-app/wren/blob/main/CHANGELOG.md) lists what changed.
