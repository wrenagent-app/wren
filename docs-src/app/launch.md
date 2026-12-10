---
route: app/launch
title: Launch a token
---
Create a token on a public launchpad from your own wallet. You fill in the token once, pick a launchpad, and the Launch page builds that launchpad's own transaction, runs it in a simulation from your address, and shows every fee before your wallet opens. Your wallet signs and sends it. The Wren server never sees the launch, holds no key and signs nothing, and Wren adds no fee: you pay the launchpad's fees and the network fee only. (For pump.fun the server hands out a one-time link that uploads the image to IPFS; see below.)

Launching a token is your decision and your risk. Wren does not review, list or promote tokens made with it, and it is not affiliated with the launchpads. A launch cannot be undone.

## Launchpads

| Chain | Launchpad | Status | Wallet |
|---|---|---|---|
| Robinhood Chain | [Pons](https://ponsfamily.com) | Ready | Browser wallet, or the wallet you signed in with |
| Solana | [pump.fun](https://pump.fun) | Ready, when the Wren server has uploads switched on | Solana wallet: Phantom, Solflare or Backpack |
| Base | [Clanker](https://clanker.world) | Ready | Browser wallet, or the wallet you signed in with |
| BNB Chain | [flap.sh](https://flap.sh) | Ready | Browser wallet |
| Elysium | [Montra](https://montramarkets.xyz) | Ready | Browser wallet |

A launchpad is switched on here once its contract calls have been checked against mainnet with simulations of real launches. **Beta** means that check passed but Wren has not yet made a real launch through it; it becomes **Ready** after one. All five have had a real launch. A choice that has not been used in a real launch yet (a Pons trade tax, a Clanker tax above 1%, a flap.sh tax token) still shows a Beta note in the review. Until a launchpad is switched on, its card says **Coming soon** and the page links to the launchpad's own site.

The wallet you sign in to Wren with (Privy) works on Base and Robinhood Chain. For BNB Chain and Elysium, open the page in a browser wallet such as MetaMask, Rabby or Trust Wallet. For Solana, use a wallet that supports the Wallet Standard (Phantom, Solflare, Backpack), as an extension or in the wallet app's own browser.

On BNB Chain the page uses flap.sh. four.meme was considered first, but its API needs a login and is not reachable from every region.

## Using it

1. Open **Launch** in the app and pick a launchpad.
2. Fill in the name (up to 32 characters; 32 bytes on pump.fun, where an emoji counts as 4), the symbol (1 to 10 letters or digits), an optional description, the image, and optional X, Telegram and website links. Pons, Clanker and Montra store a link to the image: paste one, or press **Upload an image** to send a file from your device to public IPFS and have its link filled in. The upload uses the same one-time Pinata link as pump.fun, so it is offered only when the Wren server has uploads switched on.
3. On Pons, Clanker and flap.sh, pick a **trade tax**: a percentage of every buy and sell, from 1% to 9% (or None on Pons and flap.sh). Montra offers its own trading fees instead.
4. Optionally enter a **first buy**. It is bought in the same transaction that creates the token, so nobody can trade before it.
5. Press **Check the launch**. Your wallet shares its address, and the page simulates the launch on the chain from that address.
6. Read the review: launch fee, trade tax, first buy and the tokens it gets you, gas, the total that leaves your wallet, your balance, and the new token's address.
7. Tick the box and press **Launch**. Your wallet asks you to confirm. When the chain includes the transaction, the page shows the token with links to its Wren token page, the launchpad and the explorer.

Changing anything in the form after the check clears the review, so what you sign is always what was simulated. Launches made in a browser are listed under **Your launches**, in that browser only.

## Robinhood Chain: Pons

- **Contracts:** the Pons launch factory [`0x7ed598bcef8bd9edd8c97a195c6d13f40801ec7e`](https://robinhoodchain.blockscout.com/address/0x7ed598bcef8bd9edd8c97a195c6d13f40801ec7e) and its launch-and-buy router [`0xe33E9E479dF8802cb0866d5d05258bEc4cF62948`](https://robinhoodchain.blockscout.com/address/0xe33E9E479dF8802cb0866d5d05258bEc4cF62948), both with verified source.
- **Call:** `launchToken(params, 0, 0x0)` on the factory without a first buy, or `launchAndBuy(params, 0, 0x0, buy, minTokensOut, you, [])` on the router with one. The value sent is the factory's `launchFee()` (0.0005 ETH when this was written), plus the first buy.
- **Terms:** the page reads `previewLaunchEconomics` and passes it as `expectedEconomics`, so the launch reverts instead of landing on terms Pons changed in the meantime. `minTokensOut` is 99% of the simulated amount.
- **Fees:** the creator fee recipient is your address, and buyback is off.
- **Trade tax:** None, or 1% to 9%, sent as `creatorTaxBps`. It is charged on every buy and sell on top of Pons's own trading fee, and all of it goes to your address. The page reads the factory's `maxCreatorTaxBps()` (10% when this was written) and stops before the wallet opens if your choice is above it.
- **Image:** Pons stores a link to the image (`https://` or `ipfs://`), not the file. Use one that stays online, or upload a file (see *Using it*).
- **Address:** the token address comes from a random salt and your address, so the simulation shows it before you sign. The page reads it again from the `TokenLaunched` event once the launch is included.

## Elysium: Montra

- **Contract:** the Montra launch factory, read from Montra's registry [`0xF1E2FA75422F889e565F3142bdbf60B28dce2aa7`](https://elysium.kinetiq.xyz/explorer/address/0xF1E2FA75422F889e565F3142bdbf60B28dce2aa7) under `factory` each time (it was [`0x38D3ef3A06D18fA3286Fb5dEAfe611be725fcD15`](https://elysium.kinetiq.xyz/explorer/address/0x38D3ef3A06D18fA3286Fb5dEAfe611be725fcD15) when this was written).
- **Call:** `launch(params)`, with the value equal to `launchFee()` (0 HYPE when this was written) plus the first buy. The page checks `launchEnabled()` and that the chosen setup is switched on and priced in HYPE.
- **Trading fee:** pick 1%, 2%, 3%, 5% or 10% (Montra setups 0 to 4, no early-buy fee window). Fees go to your address as creator.
- **First buy:** it is the pool's first trade, so its result is exact. The page reads it from a simulation and sets the minimum to 99% of it.
- **Image and links:** Montra keeps the image link, description and links on-chain. The page sends an empty metadata URI and the image as the token's logo, as other launches without Montra's upload do.
- **Address:** comes from your address and a random salt, so the simulation shows it before you sign. The page reads it again from the `TokenLaunched` event.

## Base: Clanker

- **Contract:** the Clanker v5 factory [`0x572e88D3cD7f23E4241EB6ceDD96667271bF09A0`](https://basescan.org/address/0x572e88D3cD7f23E4241EB6ceDD96667271bF09A0) (verified source). The page reads `configVersion()`, `nativeLaunchFee()` (0 when this was written), `launchCreationEnabled()`, the token deployer and the hook from it each time.
- **Call:** `createLaunch(params)` without a first buy, or `createLaunchAndBuy(params, buy)` with one. The value sent is the launch fee plus the first buy. The quote is native ETH.
- **Trade tax:** 1% to 9% on every buy and sell, paid in ETH (Clanker's minimum is 1%; the page sends the same rate for buys and sells). Clanker's protocol share is a tenth of the tax, but at least 0.5% and at most 1% of the trade: 0.5% for a tax of 1% to 5%, 0.6% to 0.9% for 6% to 9%. The rest is credited to your address as creator, where you claim it on Clanker. The 20-second anti-snipe window is on: other buyers pay a fee that starts at 99% and falls to normal. Your own first buy pays the tax but not the anti-snipe fee.
- **Address:** Clanker only accepts a token address ending in `cccc`. The page searches for a salt that gives one (in your browser, usually a few seconds), and the simulation confirms the address before you sign.
- **Metadata:** the image link, description and links are stored on-chain as token metadata, with `Wren` as the interface name.
- **Deadline:** set from the latest Base block right before signing (5 minutes with a first buy, 20 without), so a slow review does not make the launch expire. The first buy's minimum is 99% of the simulated amount.

## BNB Chain: flap.sh

- **Contract:** the flap.sh Portal [`0xe2cE6ab80874Fa9Fa2aAE65D277Dd6B8e65C9De0`](https://bscscan.com/address/0xe2cE6ab80874Fa9Fa2aAE65D277Dd6B8e65C9De0). The page calls `newTokenV7` for a standard token without tax, or `newTokenV6` for a tax token.
- **Fees:** no launch fee. The value sent is only the first buy, and flap.sh charged no fee on the creator's own first buy in every launch checked. Trades on the bonding curve pay 1%. The token moves to PancakeSwap when the curve is sold; after that, the pool's fee income goes to holders of at least 10,000 tokens (standard tokens only).
- **Trade tax:** None, or 1% to 9% on every buy and sell. With a tax, the page makes a flap.sh tax token (`newTokenV6`, token version 6): the same rate for buys and sells, for 100 years, with all of the tax after flap.sh's protocol share (up to 0.3% of the trade) going to your address. A tax token costs more gas to create (about 5.5 to 6 million, against about 2 million).
- **Address:** flap.sh only accepts a token address ending in `8888`, or `7777` for a tax token. The page searches for a salt in your browser, then checks that the address is unused and the salt is not reserved before you sign.
- **Image:** sent to flap.sh's own upload only when you press **Launch**, together with the description and links. flap.sh returns the IPFS address of that metadata, and the launch carries it. Images are at most 3 MB.

## Solana: pump.fun

- **How it is built:** pump.fun has no public contract interface for other sites, so the page asks [PumpPortal](https://pumpportal.fun)'s Local Transaction API to build the launch. PumpPortal is a third party; it returns an unsigned transaction and never holds a key. Its fee is 0.5% of the first buy, and nothing without one.
- **What Wren checks in PumpPortal's transaction before your wallet opens:** you pay and sign it; the new token key signs it; it calls only the Compute Budget, pump.fun, Associated Token Account and PumpPortal programs; it makes exactly one pump.fun `create_v2` call, whose name, symbol and metadata link match the form and whose creator is your address; the priority fee is what Wren asked for (0.00005 SOL); and none of the accounts it can change is a token account or stake account your wallet already holds. Then it is simulated on Solana from your address, and the review shows the exact SOL it takes.
- **Fees:** creating the coin is free on pump.fun. The total includes rent for the new accounts (about 0.006 SOL) and the network fee. A first buy goes into the bonding curve plus about 1.75%: 0.95% to pump.fun, 0.30% creator fee to your own creator vault on pump.fun, and 0.5% to PumpPortal.
- **Token key:** the new token's address is a key made in your browser tab (WebCrypto Ed25519). It signs the launch after your wallet does and never leaves the tab. If a launch expires before it lands, pressing **Launch** again uses the same key, so a token can never be created twice.
- **Image and metadata:** pump.fun no longer accepts uploads from other sites, so when you press **Launch** the page uploads the image and then the metadata (name, symbol, description, image and links, in pump.fun's format) to public IPFS through Pinata. The Wren server holds the Pinata key and hands out a one-time upload link that expires in a minute and accepts one file of the right type and size (images up to 4 MB); the file goes straight from your browser to Pinata. Uploads are rate limited per address and per day. If the server has no Pinata key, the pump.fun card says **Coming soon**.
- **Your wallet's own checks:** a wallet may add its own safety instructions before signing (Phantom adds Lighthouse checks). The page then makes sure you and the token key are still the signers, and the token key signs the transaction exactly as the wallet returned it.
- **Sending:** the page sends the signed transaction to Solana itself and waits for it to be confirmed. The token page link is `pump.fun/coin/<address>`.

## What the page checks

- The form: required fields, lengths, link formats and the first-buy amount, before anything else.
- The launch itself, simulated with `eth_call` and `eth_estimateGas` from your address. A balance is written over your address for the simulation only, so you can check before the wallet is funded; the review then shows whether your real balance covers the total.
- Your wallet's address and network again right before signing, with one more gas estimate against your real balance.
- On Solana, PumpPortal's transaction as listed above, both at the check and again right before signing, with a second simulation that must not cost more than the first.
- A launchpad's refusal is shown in plain words where the reason is known (for example, launches closed or terms changed), and nothing is sent.
