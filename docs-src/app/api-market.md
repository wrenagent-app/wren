---
route: app/api-market
title: API and usage
---
## API page

Developers → API shows the live status of the Wren server (version, AI, scheduled agents, signing), the limits it applies (requests a minute, the daily AI allowance, API keys), every endpoint under `/api`, and a ready `curl` command. The limits are read live from `GET /plans`, so a self-hosted server shows its own. The full reference is in [server/README.md](https://github.com/wrenagent-app/wren/blob/main/server/README.md).

## API keys

Create keys in Settings. A key starts with `wren_sk_`, is shown once, and acts as your account for memory, vault and agents. A key can never sign a transaction. You can hold up to 8.

Settings lists how many requests each key made today (UTC). You can give a key a daily request limit when you create it, or later with **Limit**. Once a key reaches its limit, it is refused with `429 key_daily_limit` until 00:00 UTC. This caps the damage of a leaked key or a script stuck in a loop. Every response to a key carries `x-wren-key-used-today`.

## Billing and usage

Wren is free during the beta: no payment, no balance, nothing to top up. The AI terminal and scheduled agent runs share one daily allowance per account (50 messages by default, reset at 00:00 UTC). Holding $WREN raises it: see [$WREN holder tiers](#/app/wren). Billing shows the price and the limits of each plan as the server reports them, with your current plan marked. Billing → Usage shows today's AI messages, today's requests for each API key against its limit, and the last 30 days.
