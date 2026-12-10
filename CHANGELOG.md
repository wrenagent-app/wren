# Changelog

All notable changes to this project are listed here.

## [Unreleased]

### Added
- Launch: a **Trade tax** choice of 1% to 9% on every buy and sell. Pons (None or 1–9%, sent as `creatorTaxBps`, checked against `maxCreatorTaxBps()`, all paid to you), Clanker (1–9%, was fixed at 1%; the review shows Clanker's protocol share and yours) and flap.sh (None or 1–9%; a tax makes a `newTokenV6` tax token with a `…7777` address, the tax after flap.sh's protocol share paid to you). Montra keeps its own 1/2/3/5/10% trading fees. Each was simulated against mainnet with the tax set.
- Launch: an **Upload an image** button for Pons, Clanker and Montra, which store an image link. The file goes from the browser to public IPFS through the same one-time Pinata link as pump.fun, and its `https://ipfs.io/ipfs/…` link is filled in. Shown only when the server has `PINATA_JWT`. The image preview now loads `ipfs.io` links through the Wren API.
- Launch page (`#/launch`): create a token from your own wallet on Pons (Robinhood Chain), Clanker v5 (Base), flap.sh (BNB Chain), Montra (Elysium) or pump.fun (Solana). The page reads each launchpad's live terms, builds its own transaction, simulates it from your address and shows the fee, first buy, gas or SOL total and the new token's address before the wallet opens. Clanker and flap.sh need vanity addresses (`…cccc`, `…8888`); the page finds the salt in the browser. pump.fun launches are built by PumpPortal's Local Transaction API, then checked by the page (programs, `create_v2` fields, creator, priority fee, no existing token or stake account of yours touched) and simulated before signing; the token key is made in the tab. Wren adds no fee. Every launchpad is marked Beta until a real launch has gone through it. Docs: `docs.html#/app/launch`.
- Server: `GET`/`POST /api/launch/pin`, one-time Pinata upload links for pump.fun's image and metadata (pump.fun no longer accepts uploads from other sites). Off unless `PINATA_JWT` is set; no session needed; per-IP (`WREN_RL_PIN_PER_MIN`, default 6) and daily (`WREN_PIN_PER_DAY`, default 500) limits.
- Landing page: an "API reference" link in the footer, pointing to the hosted API's reference in `server/README.md`.
- Landing page: a live $WREN staking section (`#staking`) with total staked, rewards still to pay out and the pool's end date, read straight from Robinhood Chain (falling back to the Wren server's relay), plus a "$WREN staking is live" link in the hero and a Staking link in the nav.
- $WREN staking is live: WrenStaking is deployed on Robinhood Chain at `0xC8377DA83a2A3D521048c4C59db78EeB7741c615` and set in the app. Its runtime code matches `contracts/deploy/WrenStaking.json`. The deploy tool now says when the app already has a contract.
- $WREN staking: `contracts/src/WrenStaking.sol`, a single-token pool on Robinhood Chain (stake $WREN, earn $WREN) based on Synthetix StakingRewards. No lock and no fee. Rewards come only from pools the owner funds, paid out over 1 to 365 days and split by share of the total staked. The owner can never move stakes, earned rewards or scheduled rewards, and can only take back unallocated rewards. 14 Hardhat tests, including a randomized solvency run.
- Stake page (`#/stake`) for the deployed contract: reward pool, current rate, your stake and live rewards, Stake/Withdraw with 25/50/75/Max, Claim, and Withdraw all and claim. Transactions are signed by your own wallet (Privy or a browser wallet) with an approval for exactly the amount. The page compares the live contract code with the compiled source before enabling anything. The owner sees a panel to fund pools, set the pool length and handle unallocated rewards. Before the wallet opens, each transaction is simulated on Robinhood Chain and the wallet's ETH for gas is checked: a wallet without enough ETH gets the amount it needs, and nothing is sent.
- Deploy tool for the team at `#/stake/deploy`, deploying the committed bytecode from the owner's wallet. Until an address is set in the app, the Stake page keeps saying staking has not started.
- `contracts/deploy/WrenStaking.json` (bytecode, ABI, compiler settings) and `WrenStaking.input.json` (standard JSON input for explorer verification). CI recompiles and fails if they differ from the source.
- Server: with `WREN_STAKING_ADDRESS` set, $WREN staked from the sign-in wallet or the app wallet counts toward holder tiers. `/token` reports the staking contract.
- Docs: $WREN staking page (`docs.html#/app/stake`).
- Server: `POST /api/rpc/rh`, a Robinhood Chain JSON-RPC relay for browsers that cannot reach the public RPC (a blocker, or a CORS header the browser rejects). It relays a fixed list of read methods plus `eth_sendRawTransaction` for transactions the user's wallet already signed, needs no session, and has its own rate limit (`WREN_RL_RPC_PER_MIN`, default 240 per IP). The Stake page switches to it when the public RPC fails, and the Privy wallet sends its Robinhood Chain requests through it.

### Changed
- Launch: Clanker, flap.sh and Montra are Ready. Each had a real launch through the page, checked on chain:
  - Clanker: [`0xADCF004043355bf3C67f17f31c12cEBd738EcCCC`](https://basescan.org/tx/0x8739a6bac1c6effc9b672f22c256611e5e93320c215bcfb11b5ab0e0f12810ec), `createLaunch` with a 1% trade tax and `Wren` as the interface. The factory's `isLaunchToken` is true, and clanker.world lists it with its image and description.
  - flap.sh: [`0x95E572F7aFBfbfc59574a276505a966446598888`](https://bscscan.com/tx/0xd6092b5fac941e164403b0f0e1e3f187696d3d5928889d2746149af784457b91), `newTokenV7` with the metadata CID from flap.sh's upload.
  - Montra: [`0x3567E221eBcc8a40EF45F14561128806F88480B1`](https://elysium.kinetiq.xyz/tx/0x9fe36e8e26f847eaf1ff7791a06dd575dee657394d6236db503765d23ffc86a6), `launch` with the 1% trading fee.
  
  Each token has the name and symbol from the form and a supply of 1,000,000,000 (Montra's reads a few thousand wei under that). A Pons trade tax, a Clanker tax above 1% and a flap.sh tax token have not had a real launch yet, so the review still shows a Beta note when one is picked.
- Launch: Pons is Ready. The first real launch through the page created [`0x7b73e14b48B78dd43bebBD05918e9f0aD3153e9b`](https://robinhoodchain.blockscout.com/address/0x7b73e14b48B78dd43bebBD05918e9f0aD3153e9b) with `launchToken` on the factory: name, symbol, description, X link and creator fee recipient as entered, 1,000,000,000 supply, 0.0005 ETH launch fee. Its image was sent with the new Upload an image button and loads from IPFS.
- Launch: pump.fun is Ready. The first real launch through the page, from a Phantom wallet, created [`B1LckUeEdpA1Fok4rZctmsyHydchVup2xqLJXc2BW5CV`](https://solscan.io/token/B1LckUeEdpA1Fok4rZctmsyHydchVup2xqLJXc2BW5CV) as expected: a Token-2022 mint with no mint or freeze authority, on-chain name, symbol and IPFS link matching the form, and 0.006 SOL taken, as the review showed. Phantom added its own Lighthouse checks to the transaction, which the page handles; the docs now say so.
- The Privy wallet knows Robinhood Chain (chain 4663) as well as Base, so Privy users can stake.
- The $WREN page no longer says nothing is staked: holding is still enough for a tier, and staking is separate and optional.

### Fixed
- Launch: when a chain's public RPC answered without a result (for example while rate limited), the check could stop with "Cannot convert undefined to a BigInt". The page now retries once and otherwise says the RPC did not answer and nothing was sent.
- Landing page links now carry their real `href` in the HTML (docs, app, install, GitHub, npm and the rest) instead of `#` filled in by script, so link previews, research tools and readers without JavaScript can find the docs. `embed_app.py` writes them from `CONFIG.links` on every build.
- Stake page: the "sign in to Privy again" advice now shows only for Privy's own email wallet. When an external wallet connected through Privy (such as Bitget Wallet) refuses a transaction, the page shows that wallet's error and does not ask for an email sign-in.
- Staking deploy page: some wallet apps refused the deploy ("Transaction request failed", then "Authorization revoked"). The deploy now goes through the standard CREATE2 deployment proxy when Robinhood Chain has it, so the wallet sees an ordinary contract call. The owner, token and pool length are constructor arguments as before, and the deployed code is the same. After switching the wallet to Robinhood Chain, the page asks for its accounts again (for wallets that authorize a site per chain). A wallet's own refusal now says what to try next.
- Server: an `ANTHROPIC_API_KEY` holding a character that cannot go in an HTTP header (often the "…" of a shortened copy) made every Terminal message fail with a bare "chat failed". Spaces, line breaks, zero-width characters and quotes around the key are now removed. Any other such character turns the AI off with a clear reason: `/api/health` reports `ai.problem: "key_invalid_characters"`, and chat answers 503 `ai_key_invalid` saying to paste the full key again. Other SDK errors now name their cause after "chat failed".
- Staking deploy page: refuses the Wren app wallet as the contract owner. The server holds that key, and the owner tools on the Stake page are signed from your own wallet in the browser, so a pool owned by the app wallet could never be funded from the page.
- Stake page: when Privy refuses to sign with a stale session ("Authorization revoked"), the page says so and offers a "Sign in to Privy again" button instead of only showing the raw error. Errors from the chain itself (a revert, too little ETH) keep their own messages. Result messages scroll into view on phones.
- When a Privy wallet connected but the server sign-in did not finish, the header showed the wallet address as if signed in, while the Terminal answered only with built-in commands. With a server set, only a server session now counts as signed in: the header shows Sign in until it does.
- The Terminal says when the AI is on but you are not signed in, and offers a Sign in button in place of a dead end.
- Terminal lists show a short contract address when two tokens share a symbol, so copycat launches can be told apart.
- Built-in commands read "hottest", "popular", "pumping" and "gainers" as a request for trending tokens.
- HyperEVM has its own chain page (`#/chains/hyp`): chain 999, HYPE gas, hyperevmscan.io, live block, top tokens and the market board. The link went to All chains before.
- Token pages: when GeckoTerminal rate-limits the browser, the page says so and tries again after 20 seconds, instead of reporting that the token has no market. The symbol and price from the pool list show at once, in place of "$?" while the pool details load.
- IPFS metadata links that hold no CID (some launchpads write other ids after `/ipfs/`) are no longer sent to the Wren API or to three public gateways that all refuse them. Paths after a CID reach the Wren API encoded, so they are not mistaken for another route.
- The sign-in panel no longer says the Terminal can trade: trading from the app wallet is not live yet.
- Chain pages describe "Market data and read tools" in place of a doubled "Yes. Yes".

## [0.3.0] - 2026-12-08

### Added
- `@wrenagent/mcp` 0.1.3, on npm and in the official MCP Registry: market and honeypot tools accept all 11 chains (`bnb`, `eth`, `arb`, `poly`, `avax` and `op` join `ely`, `base`, `rh`, `sol` and `hyp`), and `create_agent` describes the schedules the server runs. The install commands on the site, in the README and in the docs pin 0.1.3.
- Privacy and Terms pages (`privacy.html`, `terms.html`), linked from the landing page, the docs and the app sidebar, and listed in `sitemap.xml`.
- A 404 page for the site, with links back to the landing page, the app and the docs.
- Markets → Chains lists HyperEVM (read-only), so the grid shows all 11 chains.
- Official logos for BNB Chain, Ethereum, Arbitrum, Polygon, Avalanche and Optimism, from the web3icons network set (MIT), in place of the drawn placeholders. The landing page logo strip uses the same marks.
- Six more chains, read-only: BNB Chain, Ethereum, Arbitrum, Polygon, Avalanche and Optimism. Each has a chain page with live block and gas from its public RPC, a market board, Trade and Token Radar listings (GeckoTerminal new pools), token pages with swaps read from the pool's logs, search and watchlist prices (DexScreener), and the honeypot screen (GoPlus on all six, plus a honeypot.is sell simulation on BNB Chain and Ethereum). The app holds no wallet on these chains and the server returns `403 read_only_chain` for any signing request. The server's `get_token`/`newest_tokens` and the MCP source accept the new ids (`bnb`, `eth`, `arb`, `poly`, `avax`, `op`); the published MCP package picks them up in its next release.
- Sell-tax measurement on Elysium and HyperEVM. The sell-path simulation now measures how much of a holder's transfer reaches the pool, using a probe contract placed with an `eth_call` state override (nothing is deployed). The tax shows on the token page and as a `Tax N%` tag in Token Radar, raises the risk score from 5%, and 50% or more is flagged as a honeypot. Base and Robinhood Chain verdicts also keep the sell tax reported by GoPlus or honeypot.is.
- Swaps on Robinhood Chain through KyberSwap, with the same checks as Base: pinned router, the built transaction checked against the quote, slippage cap and limits. Transaction links open on the Robinhood Chain Blockscout explorer.
- Swap quotes include the estimated amount out, the minimum after slippage, symbols, price impact, the route and an estimated network fee. The Wallet page shows them before you sign, warns above 3% price impact, and offers quick picks ($WREN on Robinhood Chain, USDC on Base and Solana). The Send and Swap forms are shown, disabled, when signing is off.
- `GET /plans`: the price, $WREN tiers, AI allowance, rate limits and API key limits, as the server is configured. The Billing and API pages read it instead of fixed text.
- Per-key usage and daily limits. Requests are counted per API key and UTC day (`x-wren-key-used-today` header), a key can get its own daily limit (`429 key_daily_limit` once reached), and `GET /usage` returns AI messages and requests per key. Settings shows each key's requests today and sets its limit; Billing → Usage shows them per key.
- Agents: signed-out visitors see three templates under the sign-in box. Creating from a template uses the fastest schedule the account's $WREN tier allows when the template's own schedule is faster.
- The $WREN contract on Robinhood Chain, `0xE6041D83aceD0923951586959500e006CC4F9c66`: on the landing CA pill, a contract card on the $WREN page (copy, token page, DexScreener) and the Stake page. The Stake page now lists the official token on Robinhood Chain (it said Elysium) and shows the staking contract as not deployed.
- $WREN holder tiers. The server reads the $WREN balance (sign-in wallet plus app wallet, `balanceOf` on Robinhood Chain) and sets the daily AI allowance, the agent count and the fastest schedule: Free (50 a day, 2 agents, every 12 hours), Holder at 100,000 (200 a day, 10 agents, hourly), Core at 1,000,000 (no daily limit, 25 agents, hourly). Off until `WREN_TOKEN_ADDRESS` is set. New `GET /api/token`; `/me` includes `tier`; `/health` reports `tiers`.
- A $WREN page in the app: the tier table, your balance and tier, and what the next tier needs. Billing → Usage names your tier.
- Terminal built-in commands. Without the AI (no server, or the server has no AI key yet) the Terminal still answers: newest launches and trending tokens per chain, price search, a honeypot check for a pasted contract address, compare, watchlist and help. With the AI on, the server chat is used as before.
- Watchlist (Markets → Watchlist, or **Watch** on any token page): live price, change since added and honeypot status, stored in the browser. Optional alerts when a watched token is flagged as a honeypot or moves 20% or more, while Wren is open.
- Installable app: web app manifest, app icons and a service worker (`sw.js`). Pages load network first, so releases show up on the next open; the last copy opens offline.
- Scheduled agents. While the server's AI is on, it runs active agents on their schedule (`hourly`, `every Nh`, `daily`, `every N days`, `weekly`) with read-only market tools and saves each report as a `run` note. `POST /api/agents/:id/run` and **Run now** run one at once. Runs share the daily AI allowance. New settings `WREN_AGENT_RUNS`, `WREN_AGENT_TICK_MS`, `WREN_AGENT_RUNS_PER_TICK`; `/health` reports `agentRuns`.
- `GET /api/me` includes `usage`: AI messages and agent runs today, the daily allowance and the last 30 days. Billing → Usage shows it.
- Developers → API shows the live server status and every endpoint; Developers → MCP tools lists the 15 MCP tools.
- **Install app** button in Settings (Android and desktop), with Add to Home Screen steps on iPhone.
- Server: `GET /api/ipfs/:cid` serves token logos stored on IPFS (raster images only, cached in memory, `WREN_RL_MEDIA_PER_MIN`). The app loads IPFS logos through it first, then public gateways, then falls back to a letter avatar.
- Wallet page: Send and Swap forms for the app wallet, usable when the server has signing on. The server quotes first, the app shows the confirmation text, the wallet you signed in with signs that text (free, no transaction), and only then does the server sign and broadcast. Swap covers Base and Solana; Robinhood Chain is send only.
- Wallet page: recent activity from `/wallet/history`, including refused and failed attempts.

### Changed
- No demonstration content left in the app. API Market, Skills, the sample trade board, the leaderboard, the approvals tab and the made-up billing figures are gone; each page shows live data or says plainly what is not available yet (Stake, recurring buys, signing on the hosted server). The ticker shows "RPC unreachable" instead of a guessed block.
- Agent templates create real agents; the Agents Activity, Graph and Automations tabs show your own data.
- Agent schedules are validated (400 for a format the runner does not understand).
- App docs rewritten from `docs-src/app` to describe the app as it is.
- Landing page: no invented example numbers.
- Faster pages. The landing page no longer carries copies of the app and the docs (about 842 KB → 45 KB compressed), and "Launch App" opens `app.html` as a normal page. Old `index.html#app` and `#docs` links redirect. The temple artwork and the Elysium logo are served as cacheable files instead of inline data (the app drops from about 433 KB to 93 KB compressed), and phones get a 1100px version of the artwork.
- Markets search shows results as you type.
- Touch screens get tap targets of at least about 36px for copy buttons, icon buttons, tabs, chart timeframes, the token page Back link and the footer links.
- App copy no longer says the custodial app wallet signs swaps, sends, stakes or revokes. Signing is off on the hosted server, so the Chains, Trade, Approvals, Stake and token pages now say trading from the app wallet is coming, and the token page links to the market instead.

### Fixed
- Chain RPCs: a request that fails on the network (Robinhood Chain's public RPC sometimes sends its CORS header twice, which the browser rejects) or with a 5xx is retried once. After an HTTP 429 the RPC host gets a cooldown of about 10 seconds that every call shares, and the last value is kept in the meantime. The Elysium block ticker skips background tabs and backs off to 10, 20, 40 and at most 60 seconds while the RPC fails, and shows "—" instead of "RPC unreachable" before its first answer.
- Solana token logos: the app reads pump.fun metadata through the new `GET /api/ipfs-meta/:cid` (the server reads the IPFS gateways and returns only the image link) before trying public gateways from the browser, which mostly failed on CORS.
- Sign-in text matched the old wallet-only flow ("No email, no password"). The app, README, SECURITY.md and the server README now say you sign in with email or a wallet through Privy, and that the Wren server only receives the wallet address and its signature.
- Token Radar on Solana no longer opens empty while the pump.fun stream connects: it fills with the newest Solana pools from GeckoTerminal until the stream has enough launches, and the pump.fun stream now starts when the Radar opens.
- Token Radar's Graduating filter explains an empty result (no launch between 70% and 99% of its curve) instead of suggesting looser filters.
- Token page: a rare error when the honeypot result arrived before the token details.
- Long addresses in Terminal messages no longer overflow the chat bubble on phones.
- Watchlist entries saved without a symbol now fill in their name and symbol instead of showing `$?`.
- Browser Back (and the phone back gesture) now returns to the previous page in the app, at the same scroll position. Before, every page change replaced the history entry, so Back left the app.
- Long install commands no longer push the copy button out of view on phones.
- The search button in the phone top bar no longer shrinks when the page title is long.
- The honeypot screen no longer sends the zero address (the placeholder contract) to the scanners.
- GeckoTerminal rate limits: after one, other requests wait for the cooldown instead of failing together, and each request retries up to twice.

### Security
- Swap quotes are checked against an independent price of the token received: a quote that loses more than `WREN_MAX_PRICE_IMPACT_PCT` (10%) of the value, or an output token with no price, is refused. Before, the aggregator's own quote set the minimum output the later checks used.
- The swap confirmation text the user signs states the minimum they receive, and token symbols are cleaned of control and line-break characters and cut to 16 characters.
- Jupiter transactions may only create token accounts for the swap's own mints, once each.
- A broadcast error counts as `failed` (outside the daily limit) only for known node rejections; any other error counts as `unknown`.

## [0.2.0] - 2026-12-05

### Added
- `@wrenagent/mcp` 0.1.2 adds `mcpName` and `mcp/server.json`, and the publish workflow lists each release in the official MCP Registry as `io.github.wrenagent-app/wren`. No functional changes.
- Hourly uptime check (`.github/workflows/uptime.yml`) for wrenagent.app and `api.wrenagent.app`. It opens an `uptime` issue when either is down and closes it when both answer again.
- `@wrenagent/mcp` 0.1.0 is on npm. The Connect and Developers pages show the real install commands, and the docs are rebuilt from `docs-src/` (`scripts/build_docs.py`) to cover the released package.
- The landing page now describes the trading terminal and the released MCP server: 5 chains, 15 tools, and no tool that moves funds.
- `@wrenagent/mcp` 0.1.0 in `mcp/`: an MCP server with live market data, a honeypot check, and memory, vault and agent tools backed by the Wren server. Includes `wren install`, `wren login` and a publish workflow.
- Server: Railway deployment, live at `https://api.wrenagent.app/api` (`server/Dockerfile`, `server/railway.json`, with a build stage for native modules) and a daily AI terminal limit per user (`WREN_CHAT_PER_DAY`, default 50). CI builds the image and checks `/api/health`.
- On wrenagent.app the app connects to `https://api.wrenagent.app/api` by default.
- The site is live at [wrenagent.app](https://wrenagent.app). App, docs and API examples link to the new domain.
- Sign in with Privy: email or any browser wallet. Without a server, the Wallet page shows the connected address and its live balances.
- Link previews: Open Graph and X card tags with a 1200×630 preview image, plus robots.txt and sitemap.xml.

### Security
- Custodial wallet hardening (signing stays off until `WREN_ENABLE_SIGNING=true`):
  - Swap transactions from KyberSwap and Jupiter are verified before signing: pinned router, decoded calldata (tokens, amount, receiver, minimum output, no fees or permit), and on Solana a program allowlist, own-account checks and a priority-fee cap. A failed check returns 502 `swap_rejected` and nothing is signed.
  - Every send or swap must be signed by the sign-in wallet (`walletSignature` over the quote's `confirmMessage`), so a stolen session token cannot move funds.
  - Transaction ids are logged before broadcasting; unclear broadcast results count toward the daily limit (`unknown`).
  - Recipients that would burn or strand funds are refused (zero address, the token contract, Solana token accounts and mints, programs).
  - Upstream error text is no longer passed to clients; full 16-byte GCM tags are required; production refuses to start without `WREN_FRONTEND_ORIGIN` and no longer allows `Origin: null` by default.
  - Confirm tokens now last 120 s (was 60 s) to leave time for the wallet signature.

### Changed
- The app no longer mentions a local MCP wallet, MCP launchpad tools or DeFi execution through the MCP. The Wallet, Chains, chain and token pages now say the MCP holds no wallet and is read-only on every chain, and that Elysium tokens trade on Montra.
- `@wrenagent/mcp` 0.1.1: published through npm trusted publishing (OIDC) from GitHub Actions; no npm token is stored anywhere. No functional changes from 0.1.0.
- Connect MCP no longer shows install commands for the unpublished MCP package. It shows the release status (#5) and what works in the app today; the docs carry a "Not released yet" notice. The token check credits wrenagent.app.
- CI actions moved to their Node 24 versions; Dependabot checks actions and server dependencies weekly.

## [0.1.0] - 2026-12-04

### Added
- **Home** page with a self-ticking "Get started" checklist and live market movers (Token Radar, Stocks, Crypto, Solana).
- **Markets** page with live token search by name or contract address across Elysium, Base, Robinhood Chain, Solana and HyperEVM.
- **Developers** hub, and new navigation: Home, Terminal, Markets, Agents, Wallet, Developers, Account, Docs.
- **All chains** overview with a KPI strip and per-chain cards: status, block, gas, sources and top tokens by 24h volume.
- **Launchpad filter** and holder counts on chain market boards.
- **Token Radar:** risk score, "Risk (highest first)" sort, and New / Graduating flags.
- **Real-time swaps on Base and Robinhood Chain**, read from pool logs on the chain RPC every 2.5 s. Covers Uniswap V2/V3/V4, Aerodrome and Pons V2 pools.
- **Honeypot screening on Elysium and HyperEVM:** Montra template bytecode check, plus a holder-to-pool transfer simulation.
- **Documentation site** (`docs.html`), 28 pages, linked from the landing page and the app.
- **Server** (`server/`):
  - Wallet sign-in (SIWE), Memory, versioned Vault, Agents and API keys.
  - Terminal chat over SSE with read-only market tools.
  - Custodial wallet with signing off by default.
- **Single-file mode:** `index.html` carries the app and the docs and switches between them without reloading.
- CI for server tests and build consistency, and a GitHub Pages deploy workflow.

### Fixed
- pump.fun images fall back across IPFS gateways when one fails.
- Token pages no longer crash when a token has no symbol yet.

## Earlier work

- Live newest tokens from Montra (Elysium), Bankr and Clanker (Base), Pons (Robinhood Chain) and pump.fun (Solana).
- Token pages with live candles and buys and sells.
- Pons Advisor token and wallet checks.
- Honeypot filtering on every live list.

[Unreleased]: https://github.com/wrenagent-app/wren/compare/v0.3.0...HEAD
[0.3.0]: https://github.com/wrenagent-app/wren/releases/tag/v0.3.0
[0.2.0]: https://github.com/wrenagent-app/wren/releases/tag/v0.2.0
[0.1.0]: https://github.com/wrenagent-app/wren/releases/tag/v0.1.0
