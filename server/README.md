# Wren server

Backend API for the Wren crypto AI terminal (`../app.html`). Node 22, Express 5, SQLite (better-sqlite3).

- Wallet sign-in (EIP-4361 / SIWE). The server only receives the wallet address and its signature, never an email or a password.
- Per-user memory facts, a versioned document vault, persistent agents, API keys for the MCP client.
- AI terminal chat streamed as Server-Sent Events from the Anthropic Messages API, with read-only market tools.
- A custodial app wallet (Base + Robinhood Chain share one EVM key; Solana has its own key). Signing is **off** by default.

## Run locally

```bash
cd server
npm install
cp .env.example .env
# put a fresh key in .env:  WREN_MASTER_KEY=$(openssl rand -hex 32)
node --env-file=.env src/index.js        # or: npm start (with the env vars exported)
curl http://127.0.0.1:8787/api/health
npm test                                  # node:test, all network/LLM calls mocked
```

The server refuses to start without `WREN_MASTER_KEY`. The SQLite file and its folder are created on start, and migrations run automatically (table `schema_migrations`).

## Environment variables

| Variable | Default | Purpose |
|---|---|---|
| `NODE_ENV` | `development` | `production` turns on secure cookies and trusts one proxy hop. |
| `PORT` / `HOST` | `8787` / `127.0.0.1` | Listen address. Use `HOST=0.0.0.0` in containers. |
| `WREN_DB` | `./data/wren.db` | SQLite file path. |
| `WREN_MASTER_KEY` | **required** | 32-byte hex key (AES-256-GCM) that encrypts custodial private keys. Keep it in a secret manager. If you lose it, the custodial keys cannot be recovered. If it leaks, so do the keys. |
| `ANTHROPIC_API_KEY` | empty | Needed for `/api/terminal/chat`. Without it the chat endpoint returns 503. Spaces, line breaks, zero-width characters and surrounding quotes are removed. A key with any other character outside printable ASCII (often the "…" of a shortened copy) counts as not set: `/api/health` shows `ai.problem: "key_invalid_characters"`, and chat returns 503 `ai_key_invalid`. |
| `WREN_MODEL` | `claude-sonnet-5-5` | Model used by the terminal. |
| `WREN_MAX_TOKENS` | `16000` | `max_tokens` per model turn. |
| `WREN_REFUSAL_FALLBACK` | `default` | Sends the server-side refusal fallback (`fallbacks: "default"`, beta `server-side-fallback-2026-07-01`) for models that support it. Set `off` to disable. |
| `WREN_CHAT_PER_DAY` | `50` | AI terminal requests per user per UTC day. Returns 429 `daily_limit` when used up; `0` turns it off. |
| `WREN_MAX_TOOL_ROUNDS` | `6` | Maximum number of model/tool round-trips per chat request. |
| `WREN_MEMORY_CONTEXT_COUNT` | `8` | Number of memories prepended when `memory: true`. |
| `WREN_FRONTEND_ORIGIN` | `http://localhost:5173,http://127.0.0.1:5173` | Comma-separated browser origins allowed by CORS and for cookie auth. Required when `NODE_ENV=production`: the server will not start without it. |
| `WREN_ALLOW_NULL_ORIGIN` | `true`, or `false` in production | Allows `Origin: null` (pages opened from `file://`). These clients must use the bearer token, because cookies are ignored for `null`. |
| `WREN_SIWE_DOMAINS` | hosts of `WREN_FRONTEND_ORIGIN` | Domains accepted in the signed SIWE message. |
| `WREN_NONCE_TTL_SEC` | `600` | Nonce lifetime. It is also the maximum age of `Issued At`. |
| `WREN_SESSION_TTL_SEC` | `604800` | Session lifetime (7 days). |
| `WREN_COOKIE_SECURE` | `true` in production | Sets `Secure` and `SameSite=None` on the session cookie. Requires HTTPS. |
| `WREN_COOKIE_NAME` | `wren_session` | Session cookie name. |
| `WREN_TRUST_PROXY` | `1` in production | Express `trust proxy` setting, used to get the real client IP for rate limits. |
| `WREN_ENABLE_SIGNING` | `false` | Must be exactly `true` to enable the wallet send and swap endpoints. |
| `WREN_MAX_TX_USD` | `50` | Per-transaction USD limit. |
| `WREN_MAX_DAILY_USD` | `200` | USD limit over a rolling 24 hours, per user. |
| `WREN_CONFIRM_TTL_SEC` | `120` | Lifetime of a quote's confirm token. |
| `WREN_REQUIRE_WALLET_SIGNATURE` | `true` | Every send or swap must also be signed (`personal_sign`) by the wallet the user signed in with. Leave it on: without it, a stolen session token can move funds. |
| `WREN_KYBER_ROUTER` | `0x6131B5fae19EA4f9D964eAc0408E4408b66337b5` | The only contract Base swaps may call (KyberSwap MetaAggregationRouterV2). |
| `WREN_SLIPPAGE_BPS` | `100` | Swap slippage tolerance. |
| `WREN_MAX_PRICE_IMPACT_PCT` | `10` | A swap quote is refused when what you receive, priced independently, is worth this many percent less than what you pay. |
| `WREN_RPC_BASE` / `WREN_RPC_ROBINHOOD` / `WREN_RPC_SOLANA` | public RPCs (see `.env.example`) | Chain RPC endpoints. |
| `WREN_GECKO_API`, `WREN_DEXSCREENER_API`, `WREN_MONTRA_API`, `WREN_KYBER_API`, `WREN_JUPITER_API` | public endpoints | Upstream data and aggregator APIs. None of them needs a key. |
| `WREN_RL_AUTH_PER_MIN` / `WREN_RL_CHAT_PER_MIN` / `WREN_RL_WALLET_PER_MIN` / `WREN_RL_GENERAL_PER_MIN` | `20` / `20` / `30` / `300` | Rate limits per user, or per IP when not signed in. |
| `WREN_RL_MEDIA_PER_MIN` | `600` | Rate limit for `/api/ipfs` and `/api/ipfs-meta` (token logos), per IP. |
| `WREN_RL_RPC_PER_MIN` | `240` | Rate limit for `/api/rpc/rh`, the Robinhood Chain RPC relay the Stake page and the Privy wallet use when a browser cannot reach the public RPC, per IP. |
| `PINATA_JWT` | empty | A [Pinata](https://pinata.cloud) API key (JWT) with the `org:files:write` scope. It switches on pump.fun launches on the Launch page: the server hands out one-time links that upload the token image and metadata straight from the browser to public IPFS. Unset, `/api/launch/pin` returns 503 and the app shows pump.fun as Coming soon. |
| `WREN_RL_PIN_PER_MIN` / `WREN_PIN_PER_DAY` | `6` / `500` | Upload links per IP per minute, and for the whole server per UTC day (`0` turns the daily cap off). A launch uses two. |
| `WREN_AGENT_RUNS` | `true` | Runs scheduled agents while the AI is configured. `false` turns the runner off; agents are then stored only. |
| `WREN_AGENT_TICK_MS` | `60000` | How often the runner looks for agents that are due. |
| `WREN_AGENT_RUNS_PER_TICK` | `3` | Maximum agents run per tick. |
| `WREN_TOKEN_ADDRESS` | zero address | The $WREN contract on Robinhood Chain. Holder tiers stay off until this is a real address. |
| `WREN_STAKING_ADDRESS` | zero address | The WrenStaking contract on Robinhood Chain. When set, $WREN a user has staked there counts toward their tier. |
| `WREN_TIER_HOLDER_MIN` / `WREN_TIER_CORE_MIN` | `100000` / `1000000` | Whole $WREN needed for the Holder and Core tiers. |
| `WREN_TIER_HOLDER_AI_PER_DAY` / `WREN_TIER_CORE_AI_PER_DAY` | `200` / `0` | Daily AI allowance per tier (`0` = no limit). Free uses `WREN_CHAT_PER_DAY`. |
| `WREN_TIER_FREE_AGENTS` / `WREN_TIER_HOLDER_AGENTS` / `WREN_TIER_CORE_AGENTS` | `2` / `10` / `25` | Agents per account (archived agents do not count). |
| `WREN_TIER_FREE_MIN_INTERVAL_H` | `12` | Fastest agent schedule on Free, in hours. Holder and Core can run hourly. |
| `WREN_TIER_CACHE_SEC` | `300` | How long a balance is cached. |
| `WREN_LOG_LEVEL` | `info` | `debug`, `info`, `warn`, `error` or `silent`. |

Never commit `.env`; it is listed in `.gitignore`.

## Deploy on Railway

The repository ships a `Dockerfile` and `railway.json` in this folder.

1. In Railway, create a project with **Deploy from GitHub repo** and pick this repository.
2. In the service settings, set **Root Directory** to `/server` and **Railway Config File** to `/server/railway.json`. Railway then builds the `Dockerfile` and health-checks `/api/health`.
3. Add a **Volume** to the service, mounted at `/data`. The SQLite file is `/data/wren.db`.
4. Set the variables below, then deploy.
5. Under **Networking**, add the custom domain `api.wrenagent.app` with target port `8787`, and create the CNAME and TXT records Railway shows at your DNS provider.

| Variable | Value |
|---|---|
| `WREN_MASTER_KEY` | Output of `openssl rand -hex 32`, or Railway's generator `${{secret(64, "abcdef0123456789")}}`. Keep a copy offline; without it the custodial keys cannot be recovered. |
| `PORT` | `8787`, the port the custom domain targets. |
| `ANTHROPIC_API_KEY` | Your Anthropic API key, for the AI terminal. Leave it unset to run without the AI terminal. |
| `WREN_FRONTEND_ORIGIN` | `https://wrenagent.app,https://www.wrenagent.app` |
| `WREN_SIWE_DOMAINS` | `wrenagent.app,www.wrenagent.app` |
| `WREN_ALLOW_NULL_ORIGIN` | `false` |
| `WREN_CHAT_PER_DAY` | `50` (AI terminal messages per user per UTC day; `0` turns the limit off) |
| `WREN_ENABLE_SIGNING` | `true` only once you accept the custodial-wallet risk; the per-transaction and daily USD limits still apply. |
| `PINATA_JWT` | Optional. A Pinata key with `org:files:write`, for pump.fun launches on the Launch page. Leave it unset to keep pump.fun off. |

`NODE_ENV=production`, `HOST=0.0.0.0` and `WREN_DB=/data/wren.db` are set in the image. Railway injects its own `PORT` unless you set one, so set it to the port the domain targets.

On wrenagent.app the app uses `https://api.wrenagent.app/api` by default; a URL saved in Settings overrides it.

## Deploy notes

- The server runs on any Node 22 host: a VM, Fly, Render, Railway or a container. Run `npm ci --omit=dev && node src/index.js` and keep the SQLite file on a **persistent volume**.
- Run it **behind HTTPS** (a reverse proxy or the platform's TLS). Set `NODE_ENV=production`, `WREN_COOKIE_SECURE=true`, `WREN_FRONTEND_ORIGIN=https://your-frontend`, `WREN_SIWE_DOMAINS=your-frontend-host`, and set `WREN_TRUST_PROXY` to the number of proxy hops.
- Turn off response buffering for `/api/terminal/chat` on your proxy so SSE streams through. The server sends `X-Accel-Buffering: no` for nginx.
- Run a single instance. SQLite and the in-memory rate limiter are per process.
- Back up the DB together with `WREN_MASTER_KEY`, but store them separately.
- Leave `WREN_ENABLE_SIGNING` off until the custodial wallet has been reviewed. Every attempt, including refused ones, is written to `wallet_log` and can be read at `GET /api/wallet/history`.

## Security model (short)

- Sessions: a random `wren_st_…` token. It is sent as an HttpOnly cookie (`path=/api`) and also returned in the body for `file://` clients. Only its SHA-256 hash is stored.
- Cookies are honoured only when the request's `Origin` is absent or listed in `WREN_FRONTEND_ORIGIN`. Writes must be `Content-Type: application/json`, so HTML-form CSRF gets 415.
- API keys (`wren_sk_` + 32 base62 characters) are shown once. Only their SHA-256 hash is stored, and a user can have at most 8 active keys. A key acts as the account for everything **except** managing API keys and the wallet signing endpoints. An MCP client or an agent holding a key can therefore never move funds.
- Agents are records the server stores: goal, status, schedule and notes. While the AI is configured, the server runs active agents with a schedule (see Agents below). A run is one model call with read-only market tools only. All model tools are read-only market lookups. Signing endpoints also refuse any request that carries `X-Wren-Agent-Run`, which agent and scheduled runners should send.
- Custodial keys are encrypted with AES-256-GCM using a per-row random 12-byte IV, a full 16-byte tag and AAD `wren-wallet:<userId>:<family>`. They are never returned by any endpoint and are never logged.
- Moving funds needs three things: a wallet sign-in session, a fresh quote's confirm token, and a signature of that quote by the sign-in wallet. Swap transactions from aggregators are verified before signing (see *Swap checks*).
- Helmet security headers are set. Logs are structured JSON and redact keys such as token, signature, secret and authorization.

---

## API reference

Base URL: `https://<host>/api`. Every request and response body is JSON unless stated otherwise. Errors use this shape:

```json
{ "error": "machine_code", "message": "Human readable text" }
```

Common error codes: `bad_request` (400), `unauthorized` (401), `session_required` (403), `not_found` (404), `rate_limited` (429), `unsupported_media_type` (415).

### Authentication options

1. **Cookie** (frontend served from an allowed origin): call `fetch(url, { credentials: 'include' })`. The cookie is set by `/auth/verify`.
2. **Bearer session token** (required for `file://` pages, whose Origin is `null`, and for other non-browser clients): store `token` from `/auth/verify` and send `Authorization: Bearer wren_st_…`.
3. **API key** (MCP client): send `Authorization: Bearer wren_sk_…`.

#### Calling from a `file://` page

```js
const API = 'https://api.example.com/api';
let token = localStorage.getItem('wren_token');            // or keep it in memory only
const call = (path, opts = {}) => fetch(API + path, {
  ...opts,
  headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}), ...opts.headers },
}).then(async (r) => { const j = await r.json(); if (!r.ok) throw Object.assign(new Error(j.message), j); return j; });

// sign-in with an injected wallet (window.ethereum)
const [address] = await ethereum.request({ method: 'eth_requestAccounts' });
const { nonce } = await call('/auth/nonce');
const message = [
  'app.example.com wants you to sign in with your Ethereum account:',   // must be in WREN_SIWE_DOMAINS
  ethers.getAddress(address), '',                                        // EIP-55 checksummed
  'Sign in to Wren.', '',
  'URI: https://app.example.com',
  'Version: 1',
  'Chain ID: 8453',
  `Nonce: ${nonce}`,
  `Issued At: ${new Date().toISOString()}`,
  `Expiration Time: ${new Date(Date.now() + 10 * 60e3).toISOString()}`,
].join('\n');
const signature = await ethereum.request({ method: 'personal_sign', params: [message, address] });
({ token } = await call('/auth/verify', { method: 'POST', body: JSON.stringify({ message, signature }) }));
```

A `file://` page has no host of its own, so the `domain` line must be one of `WREN_SIWE_DOMAINS`, for example your production frontend host. Cookies are ignored for `Origin: null`, so a `file://` page always uses the bearer token.

### Health

| Method | Path | Auth | Response |
|---|---|---|---|
| GET | `/health` | none | `{ ok, version, time, ai: { configured, model, perDay }, agentRuns, tiers, signingEnabled }`. `agentRuns` is true when scheduled agents run on this server; `tiers` is true when $WREN holder tiers apply.
| GET | `/token` | none | `{ enabled, token: { address, chain } \| null, tiers: Tier[], standard }`. `Tier` is `{ id, name, min, aiPerDay, maxAgents, minIntervalH }`; `aiPerDay: 0` means no limit. `standard` is what everyone gets while tiers are off. |
| GET | `/plans` | none | `{ pricing: { price, currency, paid, note }, tiers: <same as /token>, ai: { configured, perDay, counts }, agentRuns, rateLimits: { generalPerMin, chatPerMin, walletPerMin, authPerMin }, apiKeys: { max, dailyLimitMax, canSign: false }, free: string[] }`. What this server charges and the limits it applies, as configured. The Billing and API pages read it. | |

### Media

| Method | Path | Auth | Response |
|---|---|---|---|
| GET | `/ipfs/:cid[/file]` | none | The image at that CID: PNG, JPEG, GIF, WebP or AVIF, with a one-year immutable cache header. `400` for something that is not a CID, `404` when no gateway returns a raster image (SVG is refused). |
| GET | `/ipfs-meta/:cid` | none | `{ "image": "…" }`: the image link from token metadata JSON stored on IPFS (an `ipfs://` or `https://` URL), read through the same gateways. Nothing else from the JSON is returned. `{ "image": null }` when there is no usable link or no gateway answered, `400` for something that is not a CID. Same rate limit as `/ipfs`. |

Token logos from launchpads are often stored on IPFS, and the public gateways rate-limit browsers. The app asks this endpoint instead: the server fetches each file once from Pinata, ipfs.io or dweb.link (in that order, no redirects, 3 MB cap), keeps up to 64 MB in memory and remembers misses for 10 minutes.

### Launch uploads

| Method | Path | Auth | Response |
|---|---|---|---|
| GET | `/launch/pin` | none | `{ "enabled": bool, "kinds": { "image": { maxBytes, types }, "metadata": { maxBytes, types } } }`. `enabled` is true when `PINATA_JWT` is set. |
| POST | `/launch/pin` | none | Body `{ "kind": "image" \| "metadata" }`. Returns `{ url, kind, maxBytes, types, expiresInSec }`: a Pinata upload link that expires in 60 seconds and takes one public file of that kind (images: PNG, JPEG, GIF or WebP up to 4 MB; metadata: JSON up to 16 KB). The browser posts the file to `url` as `multipart/form-data` with `file` and `network=public`. `503 pin_off` without a key, `429` over the per-IP or daily limit, `502 pin_unavailable` when Pinata does not answer. |

pump.fun no longer accepts metadata uploads from other sites, so the Launch page needs its own IPFS pinning for Solana launches. The key never reaches the browser and the file never passes through this server. No session is needed, because a Solana wallet cannot sign in to Wren; the per-IP and daily limits keep an open endpoint from running up the Pinata account. Uploaded files are public and unmoderated, as on any IPFS pinning service.

### Auth

| Method | Path | Body | Response |
|---|---|---|---|
| GET | `/auth/nonce` | – | `{ nonce, expiresAt }`. Single use, valid for 10 minutes. |
| POST | `/auth/verify` | `{ message, signature }` | `{ token, tokenType: "Bearer", expiresAt, user: { id, address }, isNew, wallet: { base, rh, sol } }` and the `Set-Cookie: wren_session` header. On failure: 401 `siwe_invalid` (bad signature, unknown or used nonce, domain not allowed, expired, too old). |
| POST | `/auth/logout` | – | `{ ok: true }`. Deletes the current session and clears the cookie. |
| GET | `/me` | – | `{ user: { id, address }, auth: { kind: "session" \| "api_key", via: "cookie" \| "bearer" }, wallet: { base, rh, sol }, signingEnabled, usage: { day, aiUsedToday, aiPerDay, resetsAt, recent: [{ day, count }] } }`. `usage` counts AI terminal messages and agent runs (last 30 days); `usage.aiPerDay` is the caller's own allowance. `tier: { enabled, current: Tier, next: Tier \| null, balance: { amount, checkedAt, addresses, error } }` shows the $WREN tier. Returns 401 when not signed in. |

Checks run on `message`: the EIP-4361 format, `Version: 1`, a domain in `WREN_SIWE_DOMAINS`, a server-issued nonce (consumed on first use), `Issued At` no more than 5 minutes in the future and no older than the nonce TTL, and `Expiration Time` / `Not Before` when present. The address recovered with ethers `verifyMessage` must equal the address in the message. The first sign-in creates the custodial wallets.

### Memory (facts)

Memory objects look like this: `{ id, text, tags: string[], source, createdAt, updatedAt }`. `source` defaults to `"app"` for sessions and `"mcp"` for API keys.

| Method | Path | Body / query | Response |
|---|---|---|---|
| GET | `/memory` | `?q=words&tag=x&limit=50&offset=0` | `{ items: Memory[], total, limit, offset }`. `q` matches every word against the text or tags. `tag` is an exact match. |
| POST | `/memory` | `{ text, tags?, source? }` | 201 `Memory`. `text` can be up to 4000 characters. `tags` can hold up to 20 entries, stored lowercase. |
| GET | `/memory/:id` | – | `Memory` |
| PATCH | `/memory/:id` | `{ text?, tags? }` | `Memory` |
| DELETE | `/memory/:id` | – | `{ ok: true }` |

### Vault (documents with full version history)

| Method | Path | Body / query | Response |
|---|---|---|---|
| GET | `/vault` | `?q=title&limit&offset` | `{ items: [{ id, title, version, createdAt, updatedAt }] }` |
| POST | `/vault` | `{ title, content }` | 201 `{ id, title, version: 1, createdAt, updatedAt, content }` |
| GET | `/vault/:id` | – | Current version: `{ id, title, version, createdAt, updatedAt, content }` |
| PUT | `/vault/:id` | `{ title?, content?, note?, baseVersion? }` | Saves a **new version** and returns it. If `baseVersion` is sent and is no longer current, returns 409 `version_conflict` with `currentVersion`. |
| GET | `/vault/:id/versions` | – | `{ id, currentVersion, versions: [{ version, title, source, note, createdAt, size }] }`, newest first. |
| GET | `/vault/:id/versions/:version` | – | `{ id, version, title, source, note, createdAt, size, content }` |
| POST | `/vault/:id/restore` | `{ version }` | Copies that version forward as a new version (history is never rewritten) and returns the new current document. |
| DELETE | `/vault/:id` | – | `{ ok: true }`. Deletes the document and all of its versions. |

### Agents

Agent objects look like this: `{ id, name, goal, status: "active"|"paused"|"archived", schedule: string|null, scheduleIntervalMs, lastRunAt, lastRunStatus, nextRunAt?, canMoveFunds: false, createdAt, updatedAt, notes? }`. `nextRunAt` is set only when the server runs agents. Note objects look like this: `{ id, kind: "note"|"learning"|"run", text, createdAt }`.

| Method | Path | Body | Response |
|---|---|---|---|
| GET | `/agents` | – | `{ items: Agent[], maxAgents, minIntervalH }` (the caller's tier limits; `maxAgents: null` = no limit) |
| POST | `/agents` | `{ name, goal?, status?, schedule? }` | 201 `Agent` (with `notes: []`) |
| GET | `/agents/:id` | – | `Agent` with its latest 200 `notes` |
| PATCH | `/agents/:id` | `{ name?, goal?, status?, schedule? (null clears it) }` | `Agent` |
| DELETE | `/agents/:id` | – | `{ ok: true }` |
| POST | `/agents/:id/run` | – | Runs the agent once now: `{ status, text, agent }`. 503 `ai_unavailable` without the AI, 409 `busy` while it runs, 429 `daily_limit` when the allowance is used up. |
| GET | `/agents/:id/notes` | – | `{ items: Note[] }` |
| POST | `/agents/:id/notes` | `{ text, kind? }` | 201 `Note`. Use this for the notes and learnings log. |

`schedule` must be one of `hourly`, `every Nh` (1 to 168), `daily`, `twice a day`, `every N days` (1 to 7) or `weekly`; anything else gets 400. `null` or `""` clears it. With $WREN tiers on, a schedule faster than the caller's tier gets 403 `tier_schedule`, and a new agent past the tier's count gets 403 `agent_limit`.

While the AI is configured (and `WREN_AGENT_RUNS` is not `false`), the server checks every minute for active agents whose interval has passed since their last run. Each run sends the goal and the latest 6 notes to the model with the read-only tools `get_token` and `newest_tokens`, saves the report as a `run` note, and sets `lastRunAt` and `lastRunStatus`. A run counts toward the same daily allowance as the terminal (`WREN_CHAT_PER_DAY`); when it is used up the run is skipped and a note says so. Agent and scheduled runs cannot move funds (see the security model above).

### API keys (session only)

| Method | Path | Body | Response |
|---|---|---|---|
| GET | `/keys` | – | `{ items: [{ id, name, prefix, last4, display, createdAt, lastUsedAt, revokedAt, dailyLimit, usedToday }], max: 8, dailyLimitMax, ratePerMin }`. Lists active keys only. |
| POST | `/keys` | `{ name?, dailyLimit? }` | 201 `{ …same fields, key: "wren_sk_…", warning }`. **The `key` is shown only in this response.** Returns 409 `key_limit` when 8 keys are already active. |
| PATCH | `/keys/:id` | `{ name?, dailyLimit? }` | The updated key. `dailyLimit: null` removes the limit. |
| GET | `/keys/:id/usage` | – | `{ key, recent: [{ day, count }] }`, the last 30 UTC days. |
| DELETE | `/keys/:id` | – | `{ ok: true }`. Revokes the key immediately. |

Every request made with a key is counted for that key per UTC day, and the response carries `x-wren-key-used-today` (and `x-wren-key-daily-limit` when the key has one). `dailyLimit` is a whole number from 1 to 1,000,000. Once a key reaches it, its requests get 429 `key_daily_limit` until 00:00 UTC; refused requests are not counted. The per-minute rate limit applies to every key as well.

### Usage

| Method | Path | Body | Response |
|---|---|---|---|
| GET | `/usage` | – | `{ day, tier: { enabled, id, name } \| null, ai: { used, perDay, remaining, recent }, keys: [{ …key fields, recent }], ratePerMin }`. With a session it lists every active key; with an API key, only that key. |

Requests made with an API key get 403 `session_required` on these endpoints.

### Terminal chat (SSE)

`POST /terminal/chat`. Rate limited (20/min by default).

Request body:

```json
{ "messages": [{ "role": "user", "content": "What's new on Base?" }], "chain": "base", "memory": true }
```

- `messages`: up to 100 `{ role: "user"|"assistant", content: string }` entries. The last one must be from the user.
- `chain` (optional): `ely`, `base`, `rh`, `sol` or `hyp`. Tells the model which chain the user is viewing.
- `memory` (optional): when `true`, the user's most relevant memories (term overlap with the last message) are added to the system prompt.

If `ANTHROPIC_API_KEY` is not set, the endpoint returns **503** `{ error: "ai_unavailable", message }`. If it holds a character that cannot be sent in an HTTP header, it returns **503** `{ error: "ai_key_invalid", message }`. Validation errors return a normal JSON 400. Otherwise the response is `Content-Type: text/event-stream` with these events:

| event | data |
|---|---|
| `meta` | `{ model, memoriesUsed, chain }` |
| `text` | `{ text }`, a text delta. Append it to the assistant message. |
| `tool_use` | `{ id, name, input }`, sent when the model calls `get_token` or `newest_tokens` |
| `tool_result` | `{ id, name, ok, error? }` |
| `refusal` | `{ message, category }` |
| `error` | `{ message, status? }` |
| `done` | `{ stopReason, usage: { input_tokens, output_tokens } }`. Always the last event, unless the stream ended with an `error` event. |

`EventSource` cannot send POST requests, so read the stream with `fetch`:

```js
const res = await fetch(API + '/terminal/chat', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }, body: JSON.stringify({ messages, chain, memory: true }) });
if (!res.ok) throw new Error((await res.json()).message);           // 400 / 401 / 429 / 503
const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
let buf = '';
for (;;) {
  const { value, done } = await reader.read(); if (done) break;
  buf += value; let i;
  while ((i = buf.indexOf('\n\n')) >= 0) {
    const chunk = buf.slice(0, i); buf = buf.slice(i + 2);
    const ev = /^event: (.*)$/m.exec(chunk)?.[1]; const data = JSON.parse(/^data: (.*)$/m.exec(chunk)?.[1] || 'null');
    if (ev === 'text') appendToAssistant(data.text);
  }
}
```

Model tools (read-only):
- `get_token(chain, address)`: GeckoTerminal token and top pools, DexScreener pairs, and Montra data for Elysium.
- `newest_tokens(chain)`: Montra `?sort=new` for Elysium; GeckoTerminal `new_pools` for the other chains.

### Wallet

| Method | Path | Body | Response |
|---|---|---|---|
| GET | `/wallet` | – | `{ addresses: { base, rh, sol }, balances: [{ chain, name, chainId, symbol, raw, balance } \| { …, error }], signingEnabled, limits: { perTxUsd, dailyUsd, usedTodayUsd }, readOnlyChains: ["ely","hyp"], swap: { base: "kyberswap", sol: "jupiter", rh: "kyberswap" } }` |
| GET | `/wallet/history` | `?limit=50` | `{ items: [{ id, kind, chain, status: "quoted"\|"refused"\|"pending"\|"signed"\|"broadcast"\|"unknown"\|"failed", usd, detail, txHash, createdAt }] }` |
| POST | `/wallet/send/quote` | `{ chain: "base"\|"rh"\|"sol", to, amount: "0.01", token?: "0x…"\|"<mint>" }` | `{ confirmToken, confirmMessage, walletSignatureRequired, expiresAt, chain, from, to, token, symbol, amount, usd, priceUsd, limits }` |
| POST | `/wallet/send` | `{ confirm: true, confirmToken, walletSignature }` | `{ status: "broadcast", chain, txHash, explorer, usd, limits }` |
| POST | `/wallet/swap/quote` | `{ chain: "base"\|"rh"\|"sol", from: "native"\|token, to: "native"\|token, amount }` | `{ confirmToken, confirmMessage, walletSignatureRequired, expiresAt, chain, from, to, amount, usd, slippageBps, aggregator, route, amountOutRaw, amountOut, minAmountOut, fromSymbol, toSymbol, priceImpactPct, gasUsd, …, limits }` |
| POST | `/wallet/swap` | `{ confirm: true, confirmToken, walletSignature }` | `{ status: "broadcast", chain, txHash, txHashes, explorer, usd, limits }` |

Rules for the four POST endpoints. Each attempt is logged.
1. If `WREN_ENABLE_SIGNING` is not `true`, the response is **403 `signing_disabled`**.
2. A wallet sign-in session is required. API keys and requests with `X-Wren-Agent-Run` get 403.
3. Elysium (`ely`), HyperEVM (`hyp`), BNB Chain (`bnb`), Ethereum (`eth`), Arbitrum (`arb`), Polygon (`poly`), Avalanche (`avax`) and Optimism (`op`) return **403 `read_only_chain`**. Swaps on Base and Robinhood Chain go through KyberSwap and on Solana through Jupiter; the built transaction is checked against the quote before signing.
4. The USD value comes from the GeckoTerminal price. For swaps it is the higher of that price and the aggregator's own valuation. Assets that cannot be priced are refused with 422 `unpriced`. A swap's output is also priced independently: the aggregator's quoted output must be worth at least the input value minus `WREN_MAX_PRICE_IMPACT_PCT`, otherwise **422 `price_impact`**; an output token without a price is refused with **422 `unpriced_output`**. This keeps a wrong or compromised aggregator from setting the minimum output the later checks rely on. Limits: **403 `limit_per_tx`** above `WREN_MAX_TX_USD`, and **403 `limit_daily`** when rolling-24h spend plus this amount would exceed `WREN_MAX_DAILY_USD`. Limits are checked at quote time and again at confirm time.
5. Execution requires `confirm: true` plus the `confirmToken` from a quote. The token is single use, bound to the user, the action and its exact parameters, and expires after `WREN_CONFIRM_TTL_SEC` (120 s). Otherwise the response is 400 `confirm_required` or 403 `confirm_invalid`.
6. Execution also requires `walletSignature`: the `personal_sign` of the quote's `confirmMessage` by the wallet the user signed in with. The message states the action, the amount, the recipient or tokens, for swaps the minimum you receive, the USD value and the expiry. Token symbols read from a contract are cleaned first (no control or line-break characters, at most 16 characters), so a token cannot push the real details out of view. A missing or wrong signature returns **403 `wallet_signature_required`** and leaves the quote usable. A stolen session token alone therefore cannot move funds.
7. Swap transactions come from the aggregator and are checked before the key signs them. A failed check returns **502 `swap_rejected`** and nothing is signed. See *Swap checks* below.
8. Transaction ids are computed and logged (`signed`) before broadcasting. If the node rejects the transaction with a known reason (nonce too low, insufficient funds, underpriced, failed simulation and similar), the attempt is `failed` (502 `broadcast_failed`) and does not count toward the daily limit. Any other answer, and any unclear result (timeout, network or 5xx error), is `unknown` (502 `broadcast_unknown`) and **does** count, because it may have reached the chain.

#### Swap checks

The server does not trust the aggregator's transaction. Before signing it verifies:

- **Base (KyberSwap):** the call goes to the pinned router (`WREN_KYBER_ROUTER`); the calldata decodes as the router's `swap` or `swapSimpleMode`; input and output tokens and the input amount match the quote; the output goes to this wallet; the minimum output is at least the quoted output minus the slippage setting (plus 0.5% drift); there are no fee receivers and no permit; the native value matches. The ERC-20 approval is for the exact amount and only to the pinned router. Gas is capped at 2,000,000.
- **Solana (Jupiter):** lookup tables are read from our own RPC. Only these programs may appear: Compute Budget, System (only wrapping SOL into this wallet's wSOL account), SPL Token (only sync and closing the wSOL account back to this wallet), Associated Token Account (only for this wallet, only for the swap's input, output or wSOL mint, each at most once) and Jupiter v6 (exactly one `route` or `shared_accounts_route`). The swap's authority, source and destination are this wallet's own token accounts; amount, slippage and platform fee (none) match the quote. The priority fee is capped at 0.005 SOL, and the wallet must be the only signer.

Sends cover native ETH on Base and Robinhood Chain, ERC-20 `transfer`, native SOL, and SPL `transferChecked` (the recipient's associated token account is created idempotently; Token-2022 is supported). Swaps use KyberSwap on Base (keyless; an ERC-20 approve for the exact amount is sent first if needed) and Jupiter on Solana (keyless `lite-api.jup.ag`).
