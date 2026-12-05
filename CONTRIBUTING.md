# Contributing to Wren

Thanks for helping. This guide covers how the repository is put together, how to rebuild the site, and what a good change looks like.

## How the frontend is built

The site is three self-contained HTML files: `index.html` (landing), `app.html` (the app) and `docs.html` (documentation). They have no bundler and no npm dependencies. `app.html` is produced by a chain of small, idempotent Python patch scripts, each of which owns one marked block of the file:

| Step | Script | Owns |
|---|---|---|
| 1 | `theme/apply_theme.py` | Cream and gold theme tokens, the temple background |
| 2 | `brand/apply_logo.py` | Wren mark, favicon, wordmark |
| 3 | `brand/apply_chains.py` | Chain logos and badges |
| 4 | `live/apply_live.py` | `/* LIVE:START */ … /* LIVE:END */`: live data, launchpads, honeypot screen, token pages |
| 5 | `parity/apply_parity.py` | `/* PARITY:… */` and `/* BACKEND:… */`: Home, Markets, Developers, All chains, server client |
| 6 | `embed_app.py` | Links `index.html` to `app.html` and `docs.html` (no embedded copies) |

Run them all with:

```bash
./scripts/build.sh
```

The build is deterministic: running it twice produces byte-identical files. CI rebuilds and fails if the committed `app.html` or `index.html` differ from the build output, so **always commit the rebuilt HTML together with your source change**.

### Where to edit

- Live data, chains, launchpads: `live/live.js`, `live/launchpads.js`
- Honeypot screening: `live/safety.js`
- Token page, chart, trades, RPC swap streaming: `live/tokenpage.js`
- Home, Markets, Developers, All chains, navigation: `parity/parity.js`
- Sign-in and server-backed pages: `parity/backend.js`
- Styles: `live/live.css`, `parity/parity.css`
- Documentation: `docs.html` directly (it is a single file with every page embedded)

Do not hand-edit the generated blocks inside `app.html`; the next build overwrites them.

## Working on the server

```bash
cd server
npm install
cp .env.example .env              # then set WREN_MASTER_KEY=$(openssl rand -hex 32)
npm test                          # node:test, every network and LLM call is mocked
node --env-file=.env src/index.js
```

New endpoints need tests in `server/test/`. Tests must never reach a real RPC, aggregator or the Anthropic API: the test helpers throw on any unmocked outbound request.

## Rules that keep Wren safe

1. **No public CORS proxies.** Every source the browser calls must allow CORS on its own. If a source does not, it belongs in the server.
2. **No secrets in code, tests or fixtures.** Keys come from environment variables. Test keys must be obviously fake.
3. **Unknown is not safe.** A token the honeypot screen cannot check is labelled as unscanned, never as passed.
4. **Nothing signs by default.** Server signing stays behind `WREN_ENABLE_SIGNING`, spend limits and a fresh confirm token. API keys and agent runs can never move funds.
5. **Show nothing rather than a guess.** When a live source fails, the page says so and keeps its last good figures.

## Checking your change

- Open the touched pages from the file system (`file:///…/app.html#/markets`) and over HTTP.
- Check them at 390px wide in light and dark mode, with no sideways scroll.
- Keep an eye on the browser console. GeckoTerminal rate-limits at about 30 requests a minute, and its 429 replies carry no CORS header, so they show up as CORS errors; the app retries them.

## Commit style

Short imperative subject lines, for example `Add HyperEVM to the radar` or `Fix V4 orientation check on Base`. Explain the why in the body when it is not obvious.
