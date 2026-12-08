# Wren contracts

`src/WrenStaking.sol` is the $WREN staking pool on Robinhood Chain (chain 4663): stake $WREN, earn $WREN from pools the owner funds. No lock and no fee. See the [staking docs](https://wrenagent.app/docs.html#/app/stake) for how rewards work and what the owner can and cannot do.

## Test

```bash
npm ci
npm test
```

## Compiled output

`deploy/WrenStaking.json` holds what the app deploys and checks the live contract against: ABI, creation and runtime bytecode, compiler settings, the SHA-256 of the source, and where the token address sits in the runtime code. `deploy/WrenStaking.input.json` is the solc standard JSON input, for verifying the source on Blockscout.

After changing the source, regenerate both and commit them:

```bash
npm run export
```

CI runs the same command on a fresh checkout and fails if either file changes.

## Deploy

Deployed on Robinhood Chain (chain 4663) at `0xC8377DA83a2A3D521048c4C59db78EeB7741c615` ([explorer](https://robinhoodchain.blockscout.com/address/0xC8377DA83a2A3D521048c4C59db78EeB7741c615)), first pool length 30 days. Its runtime code matches `deploy/WrenStaking.json`.

Steps, for reference or a redeploy:

1. Open `https://wrenagent.app/app.html#/stake/deploy` with the owner's wallet on Robinhood Chain. It deploys `deploy/WrenStaking.json` with the official $WREN address, the owner (your wallet unless you enter another) and the first pool length. It costs about 1.4 million gas.

   When Robinhood Chain has the standard CREATE2 deployment proxy (`0x4e59b44847b379578588920ca78fbf26c0b4956c`, [Arachnid/deterministic-deployment-proxy](https://github.com/Arachnid/deterministic-deployment-proxy); the app checks its code byte for byte), the deploy goes through it, with a fresh random salt. To the wallet it is then an ordinary contract call, which some wallet apps send when they refuse a contract-creation transaction. The owner is a constructor argument, so the proxy holds no role. The deployed code is the same as a direct deploy.
2. Open the result from the link it shows. Only that browser sees the address until it is announced. Check that the code check reads **Matches the repo**.
3. Set the address as `STAKE_ADDR` in `parity/stake.js`, rebuild with `./scripts/build.sh`, and set `WREN_STAKING_ADDRESS` on the server.
4. Announce the address, then fund the first pool from the owner panel on the Stake page.
