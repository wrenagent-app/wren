# Security policy

Wren handles wallet sign-in, API keys and, when it is switched on, a custodial wallet. Please report problems privately.

## Reporting a vulnerability

Use **GitHub private vulnerability reporting** on this repository (Security tab, "Report a vulnerability"). Do not open a public issue, and do not include real private keys, seeds or session tokens in a report.

Please include the affected component (`app.html`, `server/`, a specific endpoint), steps to reproduce, and the impact you expect. You will get an acknowledgement as soon as a maintainer sees it.

## Supported versions

Only the latest commit on `main` is supported.

## Security model

### Frontend
- The app is static HTML. It reads public market data straight from the browser and holds no keys.
- With a server configured, the session is a bearer token kept in `localStorage`, scoped to the server you entered in Settings.
- Token names and symbols are chosen by whoever launched the token: they are always rendered as escaped text.

### Honeypot screen
- Base and Robinhood Chain: GoPlus `token_security`, plus a honeypot.is buy and sell simulation on Base.
- Solana: the mint account is read from the RPC (freeze authority, non-transferable, permanent delegate, transfer hook, transfer fee, frozen default state).
- Elysium and HyperEVM: Montra tokens are verified as exact clones of the launchpad template by their bytecode; other tokens get an `eth_call` simulation of a real holder transferring into the pool.
- The screen lowers risk, it does not remove it. A token that passed can still lose its value.

### Server
- **Sign-in:** EIP-4361 (SIWE) messages with single-use nonces, a domain allow-list and expiry checks. Email sign-in is handled by Privy in the browser; the Wren server only receives the wallet address and its signature, never an email or a password.
- **Sessions and API keys:** stored only as SHA-256 hashes. API keys use the `wren_sk_` prefix, are shown once, and are capped at 8 per user.
- **Custodial keys:** encrypted at rest with AES-256-GCM under `WREN_MASTER_KEY`. They are never returned by any endpoint.
- **Signing:** off unless `WREN_ENABLE_SIGNING=true`. When on:
  - Per-transaction and rolling 24-hour USD limits apply (defaults $50 and $200).
  - Each execution needs a single-use confirm token from a fresh quote, bound to the user and the exact parameters.
  - Every attempt is logged.
- **Read-only chains:** Elysium, HyperEVM, BNB Chain, Ethereum, Arbitrum, Polygon, Avalanche and Optimism are read-only on the server.
- **Who can move funds:** API keys and agent runs can never call the signing endpoints. Scheduled agents never move funds.

## Running a server responsibly

- Generate `WREN_MASTER_KEY` with `openssl rand -hex 32`, store it in your host's secret manager, and back it up. Losing it makes every custodial wallet unrecoverable.
- Serve the API over HTTPS only, and set `WREN_FRONTEND_ORIGIN` and `WREN_SIWE_DOMAINS` to your real frontend host.
- Running a custodial wallet for other people can carry legal obligations where you operate. Leave signing off unless you have checked those.
