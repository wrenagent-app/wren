---
route: app/trading-wallet
title: Wallet and trading
---
## Wallet

Signing in creates an app wallet on the Wren server: one EVM address (Base and Robinhood Chain) and one Solana address. The server holds the encrypted key. The Wallet page shows the addresses, live balances and the history of every attempt, including refused ones.

## Sending and swapping

Send and Swap are shown only when the server has signing switched on (`WREN_ENABLE_SIGNING`). **Signing is off on the hosted server today**, so nothing can be sent or swapped from the app. When it is on, the server quotes first, you confirm, the wallet you signed in with signs the confirmation text, and only then does the server sign and broadcast, within per-transaction and daily limits.

## Trading page

The Trade tab lists live markets on all five chains. Each token opens on its own market to trade there. Elysium tokens trade on Montra.
