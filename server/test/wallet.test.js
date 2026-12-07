import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import { Wallet, Transaction, keccak256, parseEther, encodeBase58 } from 'ethers';
import { Keypair, Transaction as SolTx } from '@solana/web3.js';
import { startServer, signIn, mockFetch, rpcResult } from './helpers.js';
import { encrypt, decrypt } from '../src/lib/crypto.js';
import { loadConfig } from '../src/config.js';
import { KYBER_ROUTER, KYBER_ROUTER_ABI } from '../src/lib/swapguard.js';

/** Execute body: the confirm token plus the sign-in wallet's signature of the quote's confirmMessage. */
const cf = async (wallet, q) => ({ confirm: true, confirmToken: q.body.confirmToken, walletSignature: await wallet.signMessage(q.body.confirmMessage) });

const WETH_BASE = '0x4200000000000000000000000000000000000006';
const BLOCKHASH = '4uQeVj5tqViQh7yWWGStvkEG1Zmhx6uasJtWCJziofM'; // any 32-byte base58 value

/** Mocked chain + price endpoints. ETH = $2000, SOL = $100. Records "broadcasts" (never sent anywhere). */
function chainMocks() {
  const broadcasts = [];
  const solAccounts = {};
  const m = mockFetch((url, _init, body) => {
    if (url.includes('api.geckoterminal.com') && url.includes('/simple/networks/')) {
      const addr = decodeURIComponent(url.split('/token_price/')[1]);
      const prices = { [WETH_BASE]: '2000', So11111111111111111111111111111111111111112: '100', '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913': '1', '0x833589fcd6edb6e08f4c7c32d4f71b54bda02913': '1' };
      return { data: { attributes: { token_prices: prices[addr] ? { [addr]: prices[addr] } : {} } } };
    }
    if (url.startsWith('https://mainnet.base.org') || url.startsWith('https://rpc.mainnet.chain.robinhood.com')) {
      switch (body.method) {
        case 'eth_getBalance': return rpcResult(body, '0x' + parseEther('1').toString(16));
        case 'eth_getTransactionCount': return rpcResult(body, '0x5');
        case 'eth_gasPrice': return rpcResult(body, '0x3b9aca00');
        case 'eth_maxPriorityFeePerGas': return rpcResult(body, '0x186a0');
        case 'eth_estimateGas': return rpcResult(body, '0x5208');
        case 'eth_sendRawTransaction': broadcasts.push({ url, raw: body.params[0] }); return rpcResult(body, keccak256(body.params[0]));
        default: return { jsonrpc: '2.0', id: body.id, error: { message: `unmocked ${body.method}` } };
      }
    }
    if (url.startsWith('https://solana-rpc.publicnode.com')) {
      switch (body.method) {
        case 'getBalance': return rpcResult(body, { context: { slot: 1 }, value: 5_000_000_000 });
        case 'getAccountInfo': return rpcResult(body, { context: { slot: 1 }, value: solAccounts[body.params[0]] || null });
        case 'getLatestBlockhash': return rpcResult(body, { context: { slot: 1 }, value: { blockhash: BLOCKHASH, lastValidBlockHeight: 100 } });
        case 'sendTransaction': broadcasts.push({ url, raw: body.params[0] }); return rpcResult(body, 'MockSignature111');
        default: return { jsonrpc: '2.0', id: body.id, error: { message: `unmocked ${body.method}` } };
      }
    }
    if (/^https:\/\/aggregator-api\.kyberswap\.com\/(base|robinhood)\/api\/v1\/routes/.test(url)) {
      return { code: 0, data: { routerAddress: '0x6131B5fae19EA4f9D964eAc0408E4408b66337b5', routeSummary: { amountIn: new URL(url).searchParams.get('amountIn'), amountInUsd: '30', amountOut: '29900000', amountOutUsd: '29.9' } } };
    }
    return undefined;
  });
  return { ...m, broadcasts, solAccounts };
}

test('wallet key encryption round-trip (AES-256-GCM)', async (t) => {
  const key = crypto.randomBytes(32).toString('hex');
  const blob = encrypt(key, 'secret-material', 'ctx-a');
  assert.ok(!blob.includes('secret'));
  assert.equal(decrypt(key, blob, 'ctx-a').toString(), 'secret-material');
  assert.throws(() => decrypt(key, blob, 'ctx-b'), 'wrong AAD must fail');
  assert.throws(() => decrypt(crypto.randomBytes(32).toString('hex'), blob, 'ctx-a'), 'wrong key must fail');
  const parts = blob.split('.');
  const ct = Buffer.from(parts[2], 'base64'); ct[0] ^= 1;
  assert.throws(() => decrypt(key, [parts[0], parts[1], ct.toString('base64')].join('.'), 'ctx-a'), 'tamper must fail');

  const s = await startServer();
  t.after(() => s.close());
  const { token } = await signIn(s.api);
  const me = await s.api('GET', '/api/me', { token });
  const rows = s.db.prepare('SELECT * FROM wallets WHERE user_id = ?').all(me.body.user.id);
  assert.equal(rows.length, 2);
  const evmRow = rows.find((r) => r.family === 'evm');
  const solRow = rows.find((r) => r.family === 'sol');
  const pk = decrypt(s.cfg.masterKeyHex, evmRow.enc_key, `wren-wallet:${me.body.user.id}:evm`).toString();
  assert.ok(!evmRow.enc_key.includes(pk.slice(2)), 'the stored value must not contain the private key');
  assert.equal(new Wallet(pk).address, evmRow.address);
  assert.equal(evmRow.address, me.body.wallet.base);
  const sk = decrypt(s.cfg.masterKeyHex, solRow.enc_key, `wren-wallet:${me.body.user.id}:sol`);
  assert.equal(Keypair.fromSecretKey(new Uint8Array(sk)).publicKey.toBase58(), solRow.address);
  // a different user's context cannot decrypt it
  assert.throws(() => decrypt(s.cfg.masterKeyHex, evmRow.enc_key, 'wren-wallet:someone-else:evm'));
});

test('wallet: signing endpoints return 403 when disabled', async (t) => {
  const s = await startServer({ WREN_ENABLE_SIGNING: 'false' });
  const mocks = chainMocks();
  t.after(async () => { mocks.restore(); await s.close(); });
  const { token } = await signIn(s.api);

  const w = await s.api('GET', '/api/wallet', { token });
  assert.equal(w.status, 200, w.text);
  assert.equal(w.body.signingEnabled, false);
  assert.equal(w.body.balances.find((b) => b.chain === 'base').balance, '1.0');
  assert.equal(w.body.balances.find((b) => b.chain === 'sol').balance, '5.0');
  assert.ok(!JSON.stringify(w.body).match(/enc_key|privateKey|secret/i));

  for (const path of ['/api/wallet/send/quote', '/api/wallet/send', '/api/wallet/swap/quote', '/api/wallet/swap']) {
    const r = await s.api('POST', path, { token, body: { chain: 'base', to: Wallet.createRandom().address, amount: '0.001', confirm: true, confirmToken: 'x' } });
    assert.equal(r.status, 403, path);
    assert.equal(r.body.error, 'signing_disabled');
  }
  const hist = await s.api('GET', '/api/wallet/history', { token });
  assert.equal(hist.body.items.length, 4);
  assert.ok(hist.body.items.every((i) => i.status === 'refused'));
  assert.equal(mocks.broadcasts.length, 0);
});

test('wallet: signing enabled enforces confirm tokens, limits, read-only chains (mock RPC, nothing broadcast)', async (t) => {
  const s = await startServer({ WREN_ENABLE_SIGNING: 'true' });
  const mocks = chainMocks();
  t.after(async () => { mocks.restore(); await s.close(); });
  const { token, wallet: w0 } = await signIn(s.api);
  const to = Wallet.createRandom().address;

  await t.test('send quote + confirm signs a correct EVM tx', async () => {
    const q = await s.api('POST', '/api/wallet/send/quote', { token, body: { chain: 'base', to, amount: '0.01' } });
    assert.equal(q.status, 200, q.text);
    assert.equal(q.body.usd, 20);
    assert.match(q.body.confirmToken, /^wren_cf_/);
    assert.equal(q.body.limits.perTxUsd, 50);
    assert.equal(q.body.limits.dailyUsd, 200);

    const noConfirm = await s.api('POST', '/api/wallet/send', { token, body: { confirmToken: q.body.confirmToken } });
    assert.equal(noConfirm.status, 400);
    assert.equal(noConfirm.body.error, 'confirm_required');

    const r = await s.api('POST', '/api/wallet/send', { token, body: await cf(w0, q) });
    assert.equal(r.status, 200, r.text);
    assert.equal(mocks.broadcasts.length, 1);
    const tx = Transaction.from(mocks.broadcasts[0].raw);
    assert.equal(tx.to, to);
    assert.equal(tx.value, parseEther('0.01'));
    assert.equal(tx.chainId, 8453n);
    assert.equal(tx.nonce, 5);
    const me = await s.api('GET', '/api/me', { token });
    assert.equal(tx.from, me.body.wallet.base);
    assert.equal(r.body.txHash, keccak256(mocks.broadcasts[0].raw));

    const reuse = await s.api('POST', '/api/wallet/send', { token, body: await cf(w0, q) });
    assert.equal(reuse.status, 403);
    assert.equal(reuse.body.error, 'confirm_invalid');
    assert.equal(mocks.broadcasts.length, 1);
  });

  await t.test('per-transaction limit ($50)', async () => {
    const r = await s.api('POST', '/api/wallet/send/quote', { token, body: { chain: 'base', to, amount: '0.03' } }); // $60
    assert.equal(r.status, 403);
    assert.equal(r.body.error, 'limit_per_tx');
  });

  await t.test('daily limit ($200 rolling 24h)', async () => {
    // already $20 spent; 4 x $45 = $180 → total $200 OK, the next one fails
    for (let i = 0; i < 4; i++) {
      const q = await s.api('POST', '/api/wallet/send/quote', { token, body: { chain: 'rh', to, amount: '0.0225' } });
      assert.equal(q.status, 200, q.text);
      const r = await s.api('POST', '/api/wallet/send', { token, body: await cf(w0, q) });
      assert.equal(r.status, 200, r.text);
    }
    assert.equal(Transaction.from(mocks.broadcasts.at(-1).raw).chainId, 4663n);
    const over = await s.api('POST', '/api/wallet/send/quote', { token, body: { chain: 'base', to, amount: '0.001' } });
    assert.equal(over.status, 403);
    assert.equal(over.body.error, 'limit_daily');
    assert.equal(mocks.broadcasts.length, 5);
  });

  await t.test('a quote issued before the daily cap was reached is re-checked on confirm', async () => {
    const s2 = await startServer({ WREN_ENABLE_SIGNING: 'true', WREN_MAX_DAILY_USD: '50' });
    t.after(() => s2.close());
    const { token: tk, wallet: wk } = await signIn(s2.api);
    const q1 = await s2.api('POST', '/api/wallet/send/quote', { token: tk, body: { chain: 'base', to, amount: '0.015' } }); // $30
    const q2 = await s2.api('POST', '/api/wallet/send/quote', { token: tk, body: { chain: 'base', to, amount: '0.015' } }); // $30
    assert.equal(q1.status, 200);
    assert.equal(q2.status, 200);
    assert.equal((await s2.api('POST', '/api/wallet/send', { token: tk, body: await cf(wk, q1) })).status, 200);
    const second = await s2.api('POST', '/api/wallet/send', { token: tk, body: await cf(wk, q2) });
    assert.equal(second.status, 403);
    assert.equal(second.body.error, 'limit_daily');
  });

  await t.test('unpriced assets, bad input, read-only chains, API keys, Robinhood swaps', async () => {
    const s3 = await startServer({ WREN_ENABLE_SIGNING: 'true' });
    t.after(() => s3.close());
    const { token: tk, wallet: wk } = await signIn(s3.api);
    const ely = await s3.api('POST', '/api/wallet/send/quote', { token: tk, body: { chain: 'elysium', to, amount: '1' } });
    assert.equal(ely.status, 403);
    assert.equal(ely.body.error, 'read_only_chain');
    const elySwap = await s3.api('POST', '/api/wallet/swap/quote', { token: tk, body: { chain: 'ely', from: 'native', to, amount: '1' } });
    assert.equal(elySwap.status, 403);
    for (const chain of ['bnb', 'ethereum', 'arbitrum', 'polygon', 'avalanche', 'optimism']) {   // market data only: never signs
      const r = await s3.api('POST', '/api/wallet/send/quote', { token: tk, body: { chain, to, amount: '1' } });
      assert.equal(r.status, 403, chain);
      assert.equal(r.body.error, 'read_only_chain', chain);
    }
    assert.equal((await s3.api('POST', '/api/wallet/send/quote', { token: tk, body: { chain: 'base', to: 'nope', amount: '1' } })).status, 400);
    assert.equal((await s3.api('POST', '/api/wallet/send/quote', { token: tk, body: { chain: 'base', to, amount: '-1' } })).status, 400);
    const big = await s3.api('POST', '/api/wallet/send/quote', { token: tk, body: { chain: 'base', to, amount: '2' } });
    assert.equal(big.status, 403); // $4000 > per-tx limit, checked before balance

    const key = (await s3.api('POST', '/api/keys', { token: tk, body: {} })).body.key;
    const viaKey = await s3.api('POST', '/api/wallet/send/quote', { token: key, body: { chain: 'base', to, amount: '0.001' } });
    assert.equal(viaKey.status, 403);
    assert.equal(viaKey.body.error, 'session_required');
    const agentRun = await s3.api('POST', '/api/wallet/send/quote', { token: tk, headers: { 'x-wren-agent-run': '1' }, body: { chain: 'base', to, amount: '0.001' } });
    assert.equal(agentRun.status, 403);
    assert.equal((await s3.api('GET', '/api/wallet', { token: key })).status, 200); // read-only is fine
  });

  await t.test('Solana native send is built, signed by the custodial key, and not broadcast for real', async () => {
    const dest = Keypair.generate().publicKey.toBase58();
    const before = mocks.broadcasts.length;
    const s4 = await startServer({ WREN_ENABLE_SIGNING: 'true' });
    t.after(() => s4.close());
    const { token: tk, wallet: wk } = await signIn(s4.api);
    const q = await s4.api('POST', '/api/wallet/send/quote', { token: tk, body: { chain: 'sol', to: dest, amount: '0.25' } });
    assert.equal(q.status, 200, q.text);
    assert.equal(q.body.usd, 25);
    const r = await s4.api('POST', '/api/wallet/send', { token: tk, body: await cf(wk, q) });
    assert.equal(r.status, 200, r.text);
    const tx = SolTx.from(Buffer.from(mocks.broadcasts[before].raw, 'base64'));
    assert.equal(r.body.txHash, encodeBase58(tx.signature)); // tx id computed before broadcast
    assert.ok(tx.verifySignatures());
    const me = await s4.api('GET', '/api/me', { token: tk });
    assert.equal(tx.feePayer.toBase58(), me.body.wallet.sol);
    assert.equal(tx.instructions[0].keys[1].pubkey.toBase58(), dest);
  });

  await t.test('Base swap quote via aggregator respects limits', async () => {
    const s5 = await startServer({ WREN_ENABLE_SIGNING: 'true' });
    t.after(() => s5.close());
    const { token: tk, wallet: wk } = await signIn(s5.api);
    const USDC = '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913';
    // native → USDC needs token decimals via eth_call; mock it on top
    const prev = globalThis.fetch;
    globalThis.fetch = async (url, init = {}) => {
      if (String(url).startsWith('https://mainnet.base.org')) {
        const body = JSON.parse(init.body);
        if (body.method === 'eth_call') {
          const sel = body.params[0].data.slice(0, 10);
          const res = sel === '0x313ce567' ? '0x' + (6).toString(16).padStart(64, '0')
            : '0x' + '20'.padStart(64, '0') + '4'.padStart(64, '0') + Buffer.from('USDC').toString('hex').padEnd(64, '0');
          return new Response(JSON.stringify(rpcResult(body, res)));
        }
      }
      return prev(url, init);
    };
    t.after(() => { globalThis.fetch = prev; });
    const q = await s5.api('POST', '/api/wallet/swap/quote', { token: tk, body: { chain: 'base', from: 'native', to: USDC, amount: '0.01' } });
    assert.equal(q.status, 200, q.text);
    assert.equal(q.body.aggregator, 'kyberswap');
    assert.equal(q.body.usd, 30); // max(our $20, aggregator $30): fail-closed valuation
    assert.match(q.body.confirmToken, /^wren_cf_/);
    // a swap confirm token cannot be used for a send
    const cross = await s5.api('POST', '/api/wallet/send', { token: tk, body: await cf(wk, q) });
    assert.equal(cross.status, 403);
  });
});

// ---------------- hardening ----------------
const FX = JSON.parse(fs.readFileSync(new URL('./fixtures/aggregators.json', import.meta.url)));
const USDC_BASE = '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913';

/** chainMocks plus token metadata (eth_call) and a KyberSwap build answered by `build(body)`. */
function swapMocks(build, extraRpc = () => undefined) {
  const mocks = chainMocks();
  const inner = globalThis.fetch;
  globalThis.fetch = async (url, init = {}) => {
    const u = String(url);
    const body = init.body ? JSON.parse(init.body) : undefined;
    if (u.startsWith('https://mainnet.base.org') || u.startsWith('https://rpc.mainnet.chain.robinhood.com')) {
      const extra = extraRpc(body);
      if (extra !== undefined) return extra instanceof Response ? extra : new Response(JSON.stringify(extra));
      if (body.method === 'eth_call') {
        const sel = body.params[0].data.slice(0, 10);
        const res = sel === '0x313ce567' ? '0x' + (6).toString(16).padStart(64, '0')
          : '0x' + '20'.padStart(64, '0') + '4'.padStart(64, '0') + Buffer.from('USDC').toString('hex').padEnd(64, '0');
        return new Response(JSON.stringify(rpcResult(body, res)));
      }
    }
    if (/^https:\/\/aggregator-api\.kyberswap\.com\/(base|robinhood)\/api\/v1\/route\/build/.test(u)) return new Response(JSON.stringify(build(body)));
    return inner(url, init);
  };
  return mocks;
}
/** The real ETH→USDC build from the fixture, re-encoded for this wallet and amount. */
function kyberBuild(receiver, amountIn, minOut, change = () => {}) {
  const f = FX.kyber.ethToUsdc;
  const tx = KYBER_ROUTER_ABI.parseTransaction({ data: f.data, value: BigInt(f.transactionValue) });
  const ex = tx.args[0];
  const desc = [ex.desc.srcToken, ex.desc.dstToken, [...ex.desc.srcReceivers], [...ex.desc.srcAmounts], [], [], receiver, amountIn, minOut, ex.desc.flags, '0x'];
  const execution = [ex.callTarget, ex.approveTarget, ex.targetData, desc, ex.clientData];
  change(execution);
  return { code: 0, data: { routerAddress: KYBER_ROUTER, amountIn: amountIn.toString(), transactionValue: amountIn.toString(), gas: '300000', data: KYBER_ROUTER_ABI.encodeFunctionData('swap', [execution]) } };
}

test('wallet hardening: Base swap signs only a verified router call', async (t) => {
  let receiver = null;
  let change = () => {};
  const mocks = swapMocks(() => kyberBuild(receiver, parseEther('0.01'), 29_900_000n * 99n / 100n, change));
  const s = await startServer({ WREN_ENABLE_SIGNING: 'true' });
  t.after(async () => { mocks.restore(); await s.close(); });
  const { token, wallet } = await signIn(s.api);
  receiver = (await s.api('GET', '/api/me', { token })).body.wallet.base;
  const quote = () => s.api('POST', '/api/wallet/swap/quote', { token, body: { chain: 'base', from: 'native', to: USDC_BASE, amount: '0.01' } });

  // hostile: output goes to someone else
  change = (ex) => { ex[3][6] = '0x000000000000000000000000000000000000dEaD'; };
  let q = await quote();
  assert.equal(q.status, 200, q.text);
  let r = await s.api('POST', '/api/wallet/swap', { token, body: await cf(wallet, q) });
  assert.equal(r.status, 502);
  assert.equal(r.body.error, 'swap_rejected');
  assert.match(r.body.message, /does not go to this wallet/);
  assert.equal(mocks.broadcasts.length, 0);
  assert.equal((await s.api('GET', '/api/wallet', { token })).body.limits.usedTodayUsd, 0); // refused before signing: not counted

  // honest build: signed and sent to the pinned router
  change = () => {};
  q = await quote();
  r = await s.api('POST', '/api/wallet/swap', { token, body: await cf(wallet, q) });
  assert.equal(r.status, 200, r.text);
  assert.equal(mocks.broadcasts.length, 1);
  const tx = Transaction.from(mocks.broadcasts[0].raw);
  assert.equal(tx.to, KYBER_ROUTER);
  assert.equal(tx.value, parseEther('0.01'));
  assert.ok(tx.gasLimit <= 2_000_000n);
  assert.equal(r.body.txHash, tx.hash);
});

test('wallet: Robinhood Chain swaps go through KyberSwap with the same checks as Base', async (t) => {
  let receiver = null;
  let change = () => {};
  const mocks = swapMocks(() => kyberBuild(receiver, parseEther('0.01'), 29_900_000n * 99n / 100n, change));
  const s = await startServer({ WREN_ENABLE_SIGNING: 'true' });
  t.after(async () => { mocks.restore(); await s.close(); });
  const { token, wallet } = await signIn(s.api);
  receiver = (await s.api('GET', '/api/me', { token })).body.wallet.rh;
  assert.equal((await s.api('GET', '/api/wallet', { token })).body.swap.rh, 'kyberswap');
  const quote = () => s.api('POST', '/api/wallet/swap/quote', { token, body: { chain: 'rh', from: 'native', to: USDC_BASE, amount: '0.01' } });

  change = (ex) => { ex[3][6] = '0x000000000000000000000000000000000000dEaD'; };
  let q = await quote();
  assert.equal(q.status, 200, q.text);
  assert.equal(q.body.aggregator, 'kyberswap');
  // the preview: amount out, the minimum after slippage, symbols and price impact
  assert.equal(q.body.toSymbol, 'USDC');
  assert.equal(q.body.fromSymbol, 'ETH');
  assert.equal(q.body.amountOut, '29.9');
  // the minimum the guard accepts (slippage cap plus 0.5% drift) is also the line the user signs
  assert.equal(Number(q.body.minAmountOut), 29.9 * (10000 - q.body.slippageBps - 50) / 10000);
  assert.match(q.body.confirmMessage, new RegExp(`Receive at least: ${q.body.minAmountOut} `));
  assert.equal(q.body.priceImpactPct, -0.33);
  let r = await s.api('POST', '/api/wallet/swap', { token, body: await cf(wallet, q) });
  assert.equal(r.status, 502);
  assert.equal(r.body.error, 'swap_rejected');
  assert.equal(mocks.broadcasts.length, 0);

  change = () => {};
  q = await quote();
  r = await s.api('POST', '/api/wallet/swap', { token, body: await cf(wallet, q) });
  assert.equal(r.status, 200, r.text);
  assert.equal(mocks.broadcasts.length, 1);
  assert.ok(mocks.broadcasts[0].url.startsWith('https://rpc.mainnet.chain.robinhood.com'));
  const tx = Transaction.from(mocks.broadcasts[0].raw);
  assert.equal(tx.chainId, 4663n);
  assert.equal(tx.to, KYBER_ROUTER);
  assert.match(r.body.explorer, /^https:\/\/robinhoodchain\.blockscout\.com\/tx\/0x/);
});

test('wallet hardening: a swap quote is checked against an independent price of what you receive', async (t) => {
  const mocks = swapMocks(() => kyberBuild(null, 0n, 0n));
  // a compromised aggregator: quotes almost nothing out, or a token nobody prices
  let amountOut = '1';
  const inner = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    if (/aggregator-api\.kyberswap\.com\/base\/api\/v1\/routes/.test(String(url))) {
      return new Response(JSON.stringify({ code: 0, data: { routerAddress: KYBER_ROUTER, routeSummary: { amountIn: new URL(url).searchParams.get('amountIn'), amountInUsd: '20', amountOut, amountOutUsd: '20' } } }));
    }
    return inner(url, init);
  };
  const s = await startServer({ WREN_ENABLE_SIGNING: 'true' });
  t.after(async () => { mocks.restore(); await s.close(); });
  const { token } = await signIn(s.api);
  const quote = (to) => s.api('POST', '/api/wallet/swap/quote', { token, body: { chain: 'base', from: 'native', to, amount: '0.01' } });

  let q = await quote(USDC_BASE); // 0.000001 USDC for $20 of ETH
  assert.equal(q.status, 422, q.text);
  assert.equal(q.body.error, 'price_impact');
  amountOut = '17000000'; // $17 for $20: 15% loss, above the 10% default
  assert.equal((await quote(USDC_BASE)).body.error, 'price_impact');
  amountOut = '19000000'; // 5% loss: allowed, and the user signs the minimum
  q = await quote(USDC_BASE);
  assert.equal(q.status, 200, q.text);
  assert.equal(q.body.outUsdChecked, 19);
  assert.match(q.body.confirmMessage, /Receive at least: 18\.715 USDC/);
  // no independent price: refused, never trusted from the aggregator
  q = await quote('0x1111111111111111111111111111111111111111');
  assert.ok([422, 400, 502].includes(q.status), q.text);
  assert.equal(mocks.broadcasts.length, 0);
  const refused = s.db.prepare("SELECT detail FROM wallet_log WHERE status = 'refused'").all().map((r) => JSON.parse(r.detail).code);
  assert.ok(refused.filter((c) => c === 'price_impact').length >= 2);
});

test('wallet hardening: token symbols are cleaned before they reach the text the user signs', async () => {
  const { cleanSymbol } = await import('../src/lib/evm.js');
  assert.equal(cleanSymbol('USDC (0x8335) on Base, max slippage 1%\n\n\n\nreal: SCAM'), 'USDC (0x8335) on');
  assert.equal(cleanSymbol('A\u202eB\u0000C\u2028D'), 'ABCD');
  assert.equal(cleanSymbol('  $WREN  '), '$WREN');
  assert.equal(cleanSymbol('\n\t'), '?');
  assert.equal(cleanSymbol(null), '?');
});

test('wallet hardening: execute needs the sign-in wallet signature of the quote message', async (t) => {
  const mocks = chainMocks();
  const s = await startServer({ WREN_ENABLE_SIGNING: 'true' });
  t.after(async () => { mocks.restore(); await s.close(); });
  const { token, wallet } = await signIn(s.api);
  const to = Wallet.createRandom().address;
  const q = await s.api('POST', '/api/wallet/send/quote', { token, body: { chain: 'base', to, amount: '0.01' } });
  assert.equal(q.status, 200, q.text);
  assert.equal(q.body.walletSignatureRequired, true);
  assert.match(q.body.confirmMessage, new RegExp(`Send 0\\.01 ETH to ${to} on Base`));
  assert.match(q.body.confirmMessage, /Value: ~\$20/);

  const none = await s.api('POST', '/api/wallet/send', { token, body: { confirm: true, confirmToken: q.body.confirmToken } });
  assert.equal(none.status, 403);
  assert.equal(none.body.error, 'wallet_signature_required');
  const other = await s.api('POST', '/api/wallet/send', { token, body: await cf(Wallet.createRandom(), q) });
  assert.equal(other.status, 403);
  const wrongText = await s.api('POST', '/api/wallet/send', { token, body: { confirm: true, confirmToken: q.body.confirmToken, walletSignature: await wallet.signMessage('something else') } });
  assert.equal(wrongText.status, 403);
  assert.equal(mocks.broadcasts.length, 0);
  // a refused signature does not burn the quote
  const ok = await s.api('POST', '/api/wallet/send', { token, body: await cf(wallet, q) });
  assert.equal(ok.status, 200, ok.text);
  assert.equal(mocks.broadcasts.length, 1);
});

test('wallet hardening: a broadcast that may have reached the chain still counts toward the daily limit', async (t) => {
  let mode = 'timeout';
  const mocks = swapMocks(() => ({}), (body) => {
    if (body.method !== 'eth_sendRawTransaction') return undefined;
    if (mode === 'timeout') return new Response('upstream timeout', { status: 504 });
    return { jsonrpc: '2.0', id: body.id, error: { code: -32000, message: 'insufficient funds for gas * price + value' } };
  });
  const s = await startServer({ WREN_ENABLE_SIGNING: 'true' });
  t.after(async () => { mocks.restore(); await s.close(); });
  const { token, wallet } = await signIn(s.api);
  const send = async () => {
    const q = await s.api('POST', '/api/wallet/send/quote', { token, body: { chain: 'base', to: Wallet.createRandom().address, amount: '0.01' } });
    return s.api('POST', '/api/wallet/send', { token, body: await cf(wallet, q) });
  };
  let r = await send();
  assert.equal(r.status, 502);
  assert.equal(r.body.error, 'broadcast_unknown');
  assert.ok(!/504|timeout/.test(r.body.message), 'upstream details are not passed through');
  let w = (await s.api('GET', '/api/wallet', { token })).body;
  assert.equal(w.limits.usedTodayUsd, 20);
  const h = (await s.api('GET', '/api/wallet/history', { token })).body.items.find((i) => i.kind === 'send');
  assert.equal(h.status, 'unknown');
  assert.match(h.txHash, /^0x[0-9a-f]{64}$/);

  mode = 'rejected';
  r = await send();
  assert.equal(r.status, 502);
  assert.equal(r.body.error, 'broadcast_failed');
  assert.doesNotMatch(r.body.message, /insufficient/);
  w = (await s.api('GET', '/api/wallet', { token })).body;
  assert.equal(w.limits.usedTodayUsd, 20); // a definite rejection does not count
});

test('wallet hardening: recipients that would burn or strand funds are refused', async (t) => {
  const mocks = chainMocks();
  const s = await startServer({ WREN_ENABLE_SIGNING: 'true' });
  t.after(async () => { mocks.restore(); await s.close(); });
  const { token } = await signIn(s.api);
  const zero = await s.api('POST', '/api/wallet/send/quote', { token, body: { chain: 'base', to: '0x0000000000000000000000000000000000000000', amount: '0.001' } });
  assert.equal(zero.status, 400);
  const tokenAcct = Keypair.generate().publicKey.toBase58();
  mocks.solAccounts[tokenAcct] = { owner: 'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA', executable: false, lamports: 2039280, data: ['', 'base64'] };
  const sol = await s.api('POST', '/api/wallet/send/quote', { token, body: { chain: 'sol', to: tokenAcct, amount: '0.01' } });
  assert.equal(sol.status, 400);
  assert.match(sol.body.message, /token account or mint/);
  const fresh = await s.api('POST', '/api/wallet/send/quote', { token, body: { chain: 'sol', to: Keypair.generate().publicKey.toBase58(), amount: '0.01' } });
  assert.equal(fresh.status, 200, fresh.text);
});

test('wallet hardening: truncated GCM tags are rejected; production config fails closed', () => {
  const key = crypto.randomBytes(32).toString('hex');
  const [iv, tag, ct] = encrypt(key, 'secret', 'ctx').split('.');
  const short = Buffer.from(tag, 'base64').subarray(0, 4).toString('base64');
  assert.throws(() => decrypt(key, [iv, short, ct].join('.'), 'ctx'), /malformed/);
  const base = { NODE_ENV: 'production', WREN_MASTER_KEY: key };
  assert.throws(() => loadConfig(base), /WREN_FRONTEND_ORIGIN must be set/);
  const cfg = loadConfig({ ...base, WREN_FRONTEND_ORIGIN: 'https://wrenagent.app' });
  assert.equal(cfg.allowNullOrigin, false);
  assert.equal(cfg.requireWalletSignature, true);
});
