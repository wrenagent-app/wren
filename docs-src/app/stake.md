---
route: app/stake
title: $WREN staking
---
Stake $WREN on Robinhood Chain and share a reward pool funded in $WREN. There is no lock and no fee: you can withdraw your stake and claim your rewards at any time. Every transaction is signed by your own wallet; the Wren server never holds a stake and never signs for one.

## Status

The WrenStaking contract is deployed on Robinhood Chain at `0xC8377DA83a2A3D521048c4C59db78EeB7741c615` ([explorer](https://robinhoodchain.blockscout.com/address/0xC8377DA83a2A3D521048c4C59db78EeB7741c615)). The Stake page compares its live code with the source in this repo before it enables any button. Rewards are paid only while a pool funded by the Wren team is running; the Stake page shows whether one is. Wren never sends staking links by DM.

## How rewards work

- Rewards come only from pools the Wren team funds. A pool pays out evenly, second by second, over its length (30 days unless changed between pools).
- Each second is split by each staker's share of everything staked at that moment. Stake 10% of the total for a day and you earn 10% of that day's payout.
- There is no fixed APR. The page shows the current rate, the pool's payout per second over a year divided by the total staked. It moves whenever someone stakes, withdraws or the pool is refilled.
- When a pool ends and no new one is funded, nothing more is earned. Your stake and the rewards you already earned stay yours.

## Using it

1. Open **Account → Stake** in the app and sign in, or press **Use a browser wallet**.
2. Enter an amount, or pick 25%, 50%, 75% or Max. **Stake** asks your wallet for two confirmations: an approval for exactly that amount, then the stake.
3. **Claim rewards** sends what you have earned to your wallet. **Withdraw** takes back part of your stake. **Withdraw all and claim** does both in one transaction.

The wallet must be on Robinhood Chain (chain 4663); the page asks it to switch, and to add the chain if it does not know it. Transactions cost a little ETH for gas on Robinhood Chain.

## What the page checks

- **Code check:** the contract code on Robinhood Chain is compared byte for byte with [`contracts/src/WrenStaking.sol`](https://github.com/wrenagent-app/wren/blob/main/contracts/src/WrenStaking.sol), compiled as in the repo. If it does not match, the page says so and every button stays off.
- **Amounts:** a stake larger than your wallet balance, or a withdrawal larger than your stake, is refused before your wallet is asked.
- **Numbers:** total staked, what the pool still has to pay out, when it ends, your stake, your rewards and your wallet balance are read from the contract every 15 seconds and after each transaction.

## What the owner can and cannot do

The contract has one owner, the Wren team's wallet.

| The owner can | The owner cannot |
|---|---|
| Fund a pool, and restart it with what the current pool has not paid out yet | Move or freeze anyone's stake |
| Set the next pool's length, 1 to 365 days, only between pools | Take rewards already earned, or rewards scheduled in a funded pool |
| Take back unallocated rewards: those that fell due while nothing was staked, plus rounding | Take $WREN out with the recovery function, which refuses the staking token |
| Hand ownership to another address, in two steps | Drop ownership, which would leave funded pools without anyone to restart them |

Funding a pool fails unless the contract already holds every token it owes: all stakes, all unclaimed rewards, the unallocated rewards and the whole new pool.

## Staking and holder tiers

Once the server knows the staking contract (`WREN_STAKING_ADDRESS`), $WREN staked from the wallet you sign in with, or from your Wren app wallet, counts toward your [holder tier](#/app/wren) like $WREN in those wallets.

## The contract

- Source: [`contracts/src/WrenStaking.sol`](https://github.com/wrenagent-app/wren/blob/main/contracts/src/WrenStaking.sol), based on Synthetix StakingRewards (MIT) with one token for both stake and reward, OpenZeppelin 5.1 (`Ownable2Step`, `ReentrancyGuard`, `SafeERC20`).
- Compiler: solc 0.8.26, optimizer 200 runs, EVM version paris.
- Tests: `cd contracts && npm test`, including a randomized run that checks after every step that the contract holds enough $WREN for everything it owes.
- CI recompiles the source and fails if the committed bytecode in `contracts/deploy/WrenStaking.json` differs.
- The contract has not had an external audit.
