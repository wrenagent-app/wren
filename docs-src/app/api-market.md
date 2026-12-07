---
route: app/api-market
title: API and usage
---
## API page

Developers → API shows the live status of the Wren server (version, AI, scheduled agents, signing), every endpoint under `/api`, and a ready `curl` command. The full reference is in [server/README.md](https://github.com/wrenagent-app/wren/blob/main/server/README.md).

## API keys

Create keys in Settings. A key starts with `wren_sk_`, is shown once, and acts as your account for memory, vault and agents. A key can never sign a transaction. You can hold up to 8.

## Billing and usage

Wren is free during the beta: no payment, no balance, nothing to top up. The AI terminal and scheduled agent runs share one daily allowance per account (50 messages by default, reset at 00:00 UTC). Holding $WREN raises it: see [$WREN holder tiers](#/app/wren). Billing → Usage shows today's count and the last 30 days.
