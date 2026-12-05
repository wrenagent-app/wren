# @wrenagent/mcp

The [Wren](https://wrenagent.app) MCP server. It gives Claude, Cursor and any MCP client:

- **Live onchain market data** for Elysium, Base, Robinhood Chain, Solana and HyperEVM.
- **A honeypot check** you can run before buying a token.
- **Your Wren memory, vault and agents**, shared with the Wren app.

None of the tools can sign, send, swap or move funds.

## Install

```bash
npx -y -p @wrenagent/mcp@0.1.0 wren install
```

This adds Wren to Claude Desktop, Cursor and Windsurf if they are installed. Restart the client afterwards.

**Claude Code**

```bash
claude mcp add wren -s user -- npx -y -p @wrenagent/mcp@0.1.0 wren-mcp
```

**Any other client:** add a stdio server named `wren` that runs `npx -y -p @wrenagent/mcp@0.1.0 wren-mcp`.

The install commands pin an exact version, so a new release never runs on your machine until you choose to update.

## Sign in (memory, vault and agents)

The market and honeypot tools work without an account. The memory, vault and agent tools need an API key:

1. Open [wrenagent.app → Connect MCP](https://wrenagent.app/app.html#/connect), sign in, and create a key.
2. Run:

   ```bash
   npx -y -p @wrenagent/mcp@0.1.0 wren login
   ```

The key is saved to `~/.wren/config.json` with file mode 600. Instead of logging in, you can set `WREN_API_KEY` in the client's MCP entry. `wren status` shows the account the MCP is signed in as, and `wren logout` removes the saved key.

## Tools

| Tool | Key needed | What it does |
|---|---|---|
| `get_token` | no | Price, market cap, liquidity, volume and top pools for one token (GeckoTerminal, DexScreener, and Montra on Elysium). |
| `newest_tokens` | no | The newest pools or launches on a chain. |
| `check_token` | no | Honeypot and contract-risk screen. Base: GoPlus plus a honeypot.is sell simulation. Robinhood Chain and Solana: GoPlus. The verdict is `risky`, `caution`, `no_flags` or `unknown`. |
| `whoami` | yes | The Wren account the key belongs to. |
| `memory_add` / `memory_search` / `memory_delete` | yes | Facts saved here show up on the Memory page and in the Wren AI terminal. |
| `vault_list` / `vault_get` / `vault_save` / `vault_versions` | yes | Versioned documents. Every save keeps the previous version. |
| `agent_list` / `agent_create` / `agent_note` / `agent_notes` | yes | Agent records with a goal, a schedule and notes. |

## Configuration

| Variable | Default | Purpose |
|---|---|---|
| `WREN_API_KEY` | from `wren login` | API key for the account tools. |
| `WREN_API_URL` | `https://api.wrenagent.app/api` | Wren server. Point it at your own server if you self-host. |
| `WREN_HOME` | `~/.wren` | Where `wren login` stores its config. |

## Safety

- `check_token` is an automated screen. `no_flags` is not a guarantee, and nothing these tools return is financial advice.
- An API key can read and write your memory, vault and agents. It can never manage API keys or move funds from the app wallet. Revoke a key on the Connect MCP page at any time.

## License

MIT
