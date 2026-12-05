---
route: security
title: Security
---
## What no tool can do

None of the MCP tools can sign a transaction, send tokens, swap or move funds. The package has no wallet and never asks for a private key or seed phrase. Anything asking for one in Wren's name is not Wren.

## What an API key can do

An API key acts as your account for memory, vault and agents. It can:

- read, create and delete memories;
- read and save vault documents;
- read and create agents and their notes.

It cannot create or revoke API keys, and it cannot use the app wallet's send or swap endpoints. The server refuses those for any key.

You can have up to 8 active keys. Revoke a key on the [Connect MCP](https://wrenagent.app/app.html#/connect) page at any time. The server stores only a hash of each key.

## Where the key is stored

`wren login` saves the key in `~/.wren/config.json` with file mode 600, readable only by your user. If you put the key in a client's MCP config instead, that file holds it in plain text, so keep that file private too.

## Pinned versions

Install a pinned version (`@wrenagent/mcp@0.1.1`), not `@latest`. Releases are published from GitHub Actions with npm provenance. The npm package page links each version to the commit and workflow that built it.

## The honeypot check is a screen, not a guarantee

`check_token` combines automated sources. `no_flags` means none of them raised a problem. It does not mean a token is safe, and nothing the tools return is financial advice.

## Reporting a vulnerability

See [SECURITY.md](https://github.com/wrenagent-app/wren/blob/main/SECURITY.md).
