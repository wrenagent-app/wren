---
route: getting-started
title: Getting started
---
You need Node.js 20 or newer and an MCP client such as Claude Desktop, Claude Code, Cursor or Windsurf.

## 1. Install

```bash
npx -y -p @wrenagent/mcp@0.1.3 wren install
```

This adds Wren to every supported desktop client it finds. For Claude Code, run this instead:

```bash
claude mcp add wren -s user -- npx -y -p @wrenagent/mcp@0.1.3 wren-mcp
```

Restart your client.

## 2. Try a market tool

Ask your client something like:

- "Check this Base token for a honeypot: 0x…"
- "What are the newest pools on Solana?"
- "Show price and liquidity for USDC on Base."

These work right away. They need no account and no key.

## 3. Connect your account (optional)

The memory, vault and agent tools act as your Wren account.

1. Open [Connect MCP](https://wrenagent.app/app.html#/connect) in the app and sign in.
2. Create an API key. It is shown once.
3. Run:

```bash
npx -y -p @wrenagent/mcp@0.1.3 wren login
```

Paste the key when prompted. Then ask your client to "remember that I prefer Base over Solana". The fact appears on the app's Memory page, and the AI terminal can use it.
