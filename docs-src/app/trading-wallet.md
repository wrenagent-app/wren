---
route: app/trading-wallet
title: Wallet and trading
---
## Wallet

Signing in creates an app wallet on the Wren server: one EVM address (Base and Robinhood Chain) and one Solana address. The server holds the encrypted key. The Wallet page shows the addresses, live balances and the history of every attempt, including refused ones.

## Sending and swapping

The Wallet page has a Send and a Swap form for the app wallet. They only work when the server has signing switched on (`WREN_ENABLE_SIGNING`). **Signing is off on the hosted server today**: the forms are shown but disabled, and nothing can be sent or swapped.

When signing is on:

1. **Quote.** The server checks the amount against your limits and your balance and returns a quote. A swap quote shows what you pay, the estimated amount you receive, the minimum after slippage, the price impact, the route and an estimated network fee. A price impact worse than 3% is called out.
2. **Confirm.** Your sign-in wallet signs the exact confirmation text (free, no transaction). You can open that text under the quote before signing.
3. **Execute.** The server rebuilds the transaction, checks it against the quote (router, recipient, amounts, slippage), and only then signs and broadcasts it with the app wallet.

| Chain | Send | Swap |
|---|---|---|
| Base | ETH and ERC-20 | KyberSwap |
| Robinhood Chain | ETH and ERC-20 | KyberSwap |
| Solana | SOL and SPL | Jupiter |
| Elysium, HyperEVM | read-only | read-only |

Swap has quick picks for the token to receive: $WREN on Robinhood Chain and USDC on Base and Solana. Limits are per transaction and per day, and every attempt, including refused ones, is listed under Recent activity.

## Trading page

The Trade tab lists live markets on all five chains. Each token opens on its own market to trade there. Elysium tokens trade on Montra.
