---
route: troubleshooting
title: Troubleshooting
---
## The tools do not show up

- Restart the client completely after installing.
- Check that Node.js 20 or newer is installed: `node --version`.
- Run the server by hand. It should start and wait silently for input:

```bash
npx -y -p @wrenagent/mcp@0.1.0 wren-mcp
```

Press Ctrl+C to stop it.

## "No Wren API key"

Account tools need a key. Create one on [Connect MCP](https://wrenagent.app/app.html#/connect), then run `wren login`. Market tools work without one.

## "responded 401"

The key was revoked or mistyped. Create a new key and run `wren login` again. `wren status` shows whether the saved key is accepted.

## "responded 429"

You are sending requests faster than the server's rate limit. Wait a minute and try again.

## A market source shows an error

Each source is called separately. If one is down, the others still answer, and the failed one shows `{ "error": … }` in its place. `check_token` returns `unknown` only when no source answered.

## Still stuck

Open an [issue on GitHub](https://github.com/wrenagent-app/wren/issues) with your client, operating system and the output of `wren status`. Never include your API key.
