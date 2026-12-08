---
route: app/wren
title: $WREN holder tiers
---
Holding $WREN raises your limits in Wren. Holding is enough: nothing is sent or locked, and the Wren server only reads your balance with `balanceOf` on Robinhood Chain.

## Contract

The official $WREN contract on Robinhood Chain (chain 4663):

```
0xE6041D83aceD0923951586959500e006CC4F9c66
```

ERC-20, 18 decimals, 1,000,000,000 supply. It is shown on the landing page, the $WREN page and the Stake page. Any other address is not $WREN.

## Tiers

| Tier | $WREN held | AI messages | Agents | Fastest schedule |
|---|---|---|---|---|
| Free | 0 | 50 a day | 2 | every 12 hours |
| Holder | 100,000 or more | 200 a day | 10 | hourly |
| Core | 1,000,000 or more | no daily limit | 25 | hourly |

AI messages are the AI terminal and agent runs together. Markets, honeypot checks, the Watchlist and the MCP market tools are free for everyone, whatever you hold.

## How your balance is read

- The wallet you sign in with and your Wren app wallet both count.
- $WREN those wallets have [staked](#/app/stake) counts too, once the server knows the staking contract (`WREN_STAKING_ADDRESS`).
- The balance is refreshed every few minutes. Buy, sell or move $WREN and your tier follows.
- If the chain cannot be read, you count as Free until it can, and the $WREN page says so.

## Status

The tiers switch on once the $WREN contract is set on the server (`WREN_TOKEN_ADDRESS`). Until then everyone gets the standard limits: the server's daily AI allowance, any number of agents and hourly schedules. The $WREN page in the app shows which applies.

## Limits in practice

- Creating a third agent on Free returns `agent_limit`; archive or delete one, or move up a tier.
- A schedule faster than your tier allows returns `tier_schedule`. An existing agent with a faster schedule runs at your tier's pace instead.
- When the daily AI allowance is used up, the terminal answers `daily_limit` and scheduled runs are skipped with a note, until 00:00 UTC.

Holding $WREN for a tier pays no reward, yield or APR. [Staking](#/app/stake) is separate and optional: it shares pools the Wren team funds, with no fixed rate.
