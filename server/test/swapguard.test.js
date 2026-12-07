// Swap checks against real aggregator responses (test/fixtures/aggregators.json) and hostile variants of them.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { ERC20 } from '../src/lib/evm.js';
import {
  AddressLookupTableAccount, ComputeBudgetProgram, Keypair, PublicKey, SystemProgram, TransactionInstruction,
  TransactionMessage, VersionedTransaction,
} from '@solana/web3.js';
import { checkKyberSwap, checkJupiterSwap, KYBER_ROUTER, KYBER_ROUTER_ABI, MAX_SWAP_GAS, SwapCheckError, JUPITER_PROGRAM, ataOf } from '../src/lib/swapguard.js';

const FX = JSON.parse(fs.readFileSync(new URL('./fixtures/aggregators.json', import.meta.url)));
const ATTACKER = '0x000000000000000000000000000000000000dEaD';
const rejects = (fn, re) => assert.throws(fn, (e) => e instanceof SwapCheckError && re.test(e.message));

// ---------------- KyberSwap ----------------
function kyberArgs(f, over = {}) {
  const native = (a) => (a.toLowerCase() === '0xeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee' ? null : a);
  return {
    to: f.routerAddress, data: f.data, value: BigInt(f.transactionValue), router: KYBER_ROUTER, from: f.from,
    tokenIn: native(f.tokenIn), tokenOut: native(f.tokenOut), amountIn: BigInt(f.amountIn), quotedOut: BigInt(f.quotedOut),
    slippageBps: 100, gas: BigInt(f.gas), ...over,
  };
}
/** ethers Result → plain objects (named tuples) and arrays (lists), recursively. */
function plain(v) {
  if (!Array.isArray(v)) return v;
  let names = [];
  try { names = Object.keys(v.toObject()).filter((k) => !/^\d+$/.test(k) && k !== '_'); } catch { names = []; }
  if (!names.length) return [...v].map(plain);
  return Object.fromEntries(names.map((k) => [k, plain(v[k])]));
}
/** Re-encode a real build with one field of the swap description changed. */
function tamper(f, change) {
  const tx = KYBER_ROUTER_ABI.parseTransaction({ data: f.data, value: BigInt(f.transactionValue) });
  const ex = plain(tx.args[0]);
  change(ex.desc, ex);
  return KYBER_ROUTER_ABI.encodeFunctionData('swap', [ex]);
}

test('kyber: real builds pass, gas is capped', () => {
  for (const f of Object.values(FX.kyber)) {
    const r = checkKyberSwap(kyberArgs(f));
    assert.ok(r.gasLimit > 0n && r.gasLimit <= MAX_SWAP_GAS);
  }
  assert.equal(checkKyberSwap(kyberArgs(FX.kyber.ethToUsdc, { gas: 50_000_000n })).gasLimit, MAX_SWAP_GAS);
});

test('kyber: hostile builds are refused before signing', () => {
  const f = FX.kyber.usdcToEth;
  rejects(() => checkKyberSwap(kyberArgs(f, { to: ATTACKER })), /unexpected router/);
  // a plain token transfer to the attacker, dressed up as the swap call
  rejects(() => checkKyberSwap(kyberArgs(f, { data: ERC20.encodeFunctionData('transfer', [ATTACKER, 5_000_000n]) })), /not a known router swap/);
  rejects(() => checkKyberSwap(kyberArgs(f, { data: tamper(f, (d) => { d.dstReceiver = ATTACKER; }) })), /does not go to this wallet/);
  rejects(() => checkKyberSwap(kyberArgs(f, { data: tamper(f, (d) => { d.amount = d.amount * 10n; }) })), /amount does not match/);
  rejects(() => checkKyberSwap(kyberArgs(f, { data: tamper(f, (d) => { d.minReturnAmount = 1n; }) })), /minimum output/);
  rejects(() => checkKyberSwap(kyberArgs(f, { data: tamper(f, (d) => { d.feeReceivers = [ATTACKER]; d.feeAmounts = [1n]; }) })), /fees/);
  rejects(() => checkKyberSwap(kyberArgs(f, { data: tamper(f, (d) => { d.dstToken = '0x4200000000000000000000000000000000000006'; }) })), /output token/);
  rejects(() => checkKyberSwap(kyberArgs(f, { data: tamper(f, (d) => { d.srcAmounts = [d.amount * 2n]; }) })), /spends more/);
  rejects(() => checkKyberSwap(kyberArgs(f, { data: tamper(f, (d) => { d.permit = '0x1234'; }) })), /permit/);
  const g = FX.kyber.ethToUsdc;
  rejects(() => checkKyberSwap(kyberArgs(g, { value: BigInt(g.transactionValue) * 2n })), /value does not match|not a known/);
});

// ---------------- Jupiter ----------------
const COMPUTE_BUDGET = new PublicKey('ComputeBudget111111111111111111111111111111');

function jupiterFixture(f) {
  const tx = VersionedTransaction.deserialize(Buffer.from(f.swapTransaction, 'base64'));
  const alts = tx.message.addressTableLookups.map((l) => new AddressLookupTableAccount({
    key: l.accountKey, state: AddressLookupTableAccount.deserialize(Buffer.from(f.lookupTables[l.accountKey.toBase58()].data, 'base64')),
  }));
  const keys = tx.message.getAccountKeys({ addressLookupTableAccounts: alts });
  const ixs = TransactionMessage.decompile(tx.message, { addressLookupTableAccounts: alts }).instructions;
  const wsol = (m) => (m === 'So11111111111111111111111111111111111111112' ? null : m);
  const args = {
    message: tx.message, key: (i) => keys.get(i).toBase58(), wallet: f.wallet, mintIn: wsol(f.inputMint), mintOut: wsol(f.outputMint),
    programIn: 'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA', programOut: 'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA',
    amountIn: BigInt(f.inAmount), quotedOut: BigInt(f.outAmount), slippageBps: 100,
  };
  return { args, ixs };
}
/** Rebuild the real instructions (optionally changed) into a fresh v0 message without lookup tables. */
function rebuilt(args, ixs) {
  const message = new TransactionMessage({ payerKey: new PublicKey(args.wallet), recentBlockhash: '4uQeVj5tqViQh7yWWGStvkEG1Zmhx6uasJtWCJziofM', instructions: ixs }).compileToV0Message();
  const keys = message.getAccountKeys();
  return { ...args, message, key: (i) => keys.get(i).toBase58() };
}
const cloneIx = (ix, over = {}) => new TransactionInstruction({ programId: ix.programId, keys: ix.keys.map((k) => ({ ...k })), data: Buffer.from(ix.data), ...over });
const jupIndex = (ixs) => ixs.findIndex((i) => i.programId.toBase58() === JUPITER_PROGRAM);

test('jupiter: real transactions pass (with lookup tables and rebuilt without them)', () => {
  for (const f of Object.values(FX.jupiter)) {
    const { args, ixs } = jupiterFixture(f);
    checkJupiterSwap(args);
    checkJupiterSwap(rebuilt(args, ixs));
  }
});

test('jupiter: hostile transactions are refused before signing', () => {
  const { args, ixs } = jupiterFixture(FX.jupiter.usdcToSol);
  const attacker = Keypair.generate().publicKey;
  const j = jupIndex(ixs);
  const withIx = (extra) => rebuilt(args, [...ixs.slice(0, j), extra, ...ixs.slice(j)]);
  const withJup = (mutate) => { const c = ixs.map((i) => cloneIx(i)); mutate(c[j]); return rebuilt(args, c); };

  rejects(() => checkJupiterSwap(withIx(SystemProgram.transfer({ fromPubkey: new PublicKey(args.wallet), toPubkey: attacker, lamports: 1_000_000_000 }))), /system/);
  const usdcAta = new PublicKey(ataOf(args.wallet, args.mintIn, args.programIn));
  const transfer = new TransactionInstruction({ programId: new PublicKey(args.programIn), keys: [
    { pubkey: usdcAta, isSigner: false, isWritable: true }, { pubkey: attacker, isSigner: false, isWritable: true },
    { pubkey: new PublicKey(args.wallet), isSigner: true, isWritable: false }], data: Buffer.from([3, 1, 0, 0, 0, 0, 0, 0, 0]) });
  rejects(() => checkJupiterSwap(withIx(transfer)), /unexpected token instruction/);
  rejects(() => checkJupiterSwap(withIx(new TransactionInstruction({ programId: Keypair.generate().publicKey, keys: [], data: Buffer.alloc(0) }))), /unexpected program/);
  rejects(() => checkJupiterSwap(withIx(ComputeBudgetProgram.setComputeUnitPrice({ microLamports: 10_000_000_000 }))), /priority fee/);
  rejects(() => checkJupiterSwap(withJup((ix) => { ix.keys[3].pubkey = attacker; })), /destination/);
  rejects(() => checkJupiterSwap(withJup((ix) => { ix.keys[4].pubkey = attacker; })), /another account/);
  rejects(() => checkJupiterSwap(withJup((ix) => { ix.keys[6].pubkey = attacker; })), /platform fee/);
  rejects(() => checkJupiterSwap(withJup((ix) => { ix.data.writeBigUInt64LE(args.amountIn * 100n, ix.data.length - 19); })), /amount does not match/);
  rejects(() => checkJupiterSwap(withJup((ix) => { ix.data.writeUInt16LE(5000, ix.data.length - 3); })), /slippage/);
  rejects(() => checkJupiterSwap(withJup((ix) => { ix.data[ix.data.length - 1] = 50; })), /platform fee/);
  rejects(() => checkJupiterSwap(withJup((ix) => { ix.data.writeBigUInt64LE(1n, ix.data.length - 11); })), /less output/);
  rejects(() => checkJupiterSwap(withJup((ix) => { ix.data[0] ^= 0xff; })), /unsupported swap instruction/);
  // token accounts: only for the swap's own mints, and each once (every creation locks rent from this wallet)
  const ataIx = (mint) => new TransactionInstruction({ programId: new PublicKey('ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL'), data: Buffer.from([1]), keys: [
    { pubkey: new PublicKey(args.wallet), isSigner: true, isWritable: true }, { pubkey: new PublicKey(ataOf(args.wallet, mint, args.programIn)), isSigner: false, isWritable: true },
    { pubkey: new PublicKey(args.wallet), isSigner: false, isWritable: false }, { pubkey: new PublicKey(mint), isSigner: false, isWritable: false },
    { pubkey: SystemProgram.programId, isSigner: false, isWritable: false }, { pubkey: new PublicKey(args.programIn), isSigner: false, isWritable: false }] });
  rejects(() => checkJupiterSwap(withIx(ataIx(Keypair.generate().publicKey.toBase58()))), /unrelated mint/);
  checkJupiterSwap(withIx(ataIx(args.mintIn)));
  rejects(() => checkJupiterSwap(rebuilt(args, [ataIx(args.mintIn), ...ixs.slice(0, j), ataIx(args.mintIn), ...ixs.slice(j)])), /twice/);
  rejects(() => checkJupiterSwap(rebuilt(args, [...ixs, ixs[j]])), /exactly one swap/);
  rejects(() => checkJupiterSwap({ ...rebuilt(args, ixs), wallet: Keypair.generate().publicKey.toBase58() }), /fee payer/);
});

test('jupiter: lookup tables are read from our RPC, and a non-table account is refused', async (t) => {
  const { accountKeyResolver, parseVersioned } = await import('../src/lib/solana.js');
  const f = FX.jupiter.solToUsdc;
  const prev = globalThis.fetch;
  t.after(() => { globalThis.fetch = prev; });
  let owner = null;
  globalThis.fetch = async (_url, init) => {
    const body = JSON.parse(init.body);
    const alt = f.lookupTables[body.params[0]];
    return new Response(JSON.stringify({ jsonrpc: '2.0', id: body.id, result: { context: { slot: 1 }, value: alt ? { owner: owner || alt.owner, data: [alt.data, 'base64'], executable: false, lamports: 1 } : null } }));
  };
  const tx = parseVersioned(f.swapTransaction);
  const key = await accountKeyResolver('https://rpc.test', tx.message);
  const { args } = jupiterFixture(f);
  checkJupiterSwap({ ...args, key });
  owner = '11111111111111111111111111111111';
  await assert.rejects(accountKeyResolver('https://rpc.test', tx.message), /lookup table not found/);
});
