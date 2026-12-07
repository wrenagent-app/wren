// Checks on swap transactions built by an aggregator, run before the custodial key signs anything.
// The aggregator is not trusted: a compromised or misconfigured API must not be able to make the server
// sign a transfer, an approval to someone else, a swap for a different amount, or a swap whose output
// goes to another address. Every check fails closed (throws), which leaves the wallet untouched.
import { Interface, getAddress } from 'ethers';
import { PublicKey } from '@solana/web3.js';

export class SwapCheckError extends Error {}
const fail = (msg) => { throw new SwapCheckError(msg); };

// ---------------- EVM: KyberSwap MetaAggregationRouterV2 ----------------
export const EVM_NATIVE = '0xEeeeeEeeeEeEeeEeEeEeeEEEeeeeEeeeeeeeEEeE';
// Same address on every chain KyberSwap deploys it to. Override with WREN_KYBER_ROUTER.
export const KYBER_ROUTER = '0x6131B5fae19EA4f9D964eAc0408E4408b66337b5';
// Gas ceiling for one swap, whatever the aggregator suggests. Unused gas is refunded, so this caps the fee.
export const MAX_SWAP_GAS = 2_000_000n;
// Tolerance between the quoted output and the build's minimum, on top of the slippage setting.
export const DRIFT_BPS = 50n;

const DESC = '(address srcToken,address dstToken,address[] srcReceivers,uint256[] srcAmounts,address[] feeReceivers,uint256[] feeAmounts,address dstReceiver,uint256 amount,uint256 minReturnAmount,uint256 flags,bytes permit)';
export const KYBER_ROUTER_ABI = new Interface([
  `function swap((address callTarget,address approveTarget,bytes targetData,${DESC} desc,bytes clientData) execution) payable returns (uint256 returnAmount, uint256 gasUsed)`,
  `function swapSimpleMode(address caller,${DESC} desc,bytes executorData,bytes clientData) returns (uint256 returnAmount, uint256 gasUsed)`,
]);

const same = (a, b) => String(a).toLowerCase() === String(b).toLowerCase();

/**
 * Validate a KyberSwap build before signing.
 * @param {object} p
 * @param {string} p.to         router address the tx will be sent to (from the build)
 * @param {string} p.data       calldata (from the build)
 * @param {bigint} p.value      native value that will be sent
 * @param {string} p.router     the pinned router address
 * @param {string} p.from       our wallet
 * @param {string|null} p.tokenIn   null for the native coin
 * @param {string|null} p.tokenOut  null for the native coin
 * @param {bigint} p.amountIn
 * @param {bigint} p.quotedOut  output amount from the quote
 * @param {number} p.slippageBps
 * @param {bigint} [p.gas]      gas suggested by the aggregator
 * @returns {{ gasLimit: bigint, minOut: bigint }}
 */
export function checkKyberSwap(p) {
  if (!same(p.to, p.router)) fail('aggregator build targets an unexpected router');
  let tx;
  try { tx = KYBER_ROUTER_ABI.parseTransaction({ data: p.data, value: p.value }); } catch { tx = null; }
  if (!tx) fail('aggregator calldata is not a known router swap');
  const d = tx.name === 'swap' ? tx.args[0].desc : tx.args.desc;
  const tokenIn = p.tokenIn || EVM_NATIVE;
  const tokenOut = p.tokenOut || EVM_NATIVE;
  if (!same(d.srcToken, tokenIn)) fail('aggregator swap input token does not match the quote');
  if (!same(d.dstToken, tokenOut)) fail('aggregator swap output token does not match the quote');
  if (!same(getAddress(d.dstReceiver), p.from)) fail('aggregator swap output does not go to this wallet');
  if (d.amount !== p.amountIn) fail('aggregator swap amount does not match the quote');
  const srcTotal = [...d.srcAmounts].reduce((a, b) => a + b, 0n);
  if (srcTotal > p.amountIn) fail('aggregator swap spends more than the quoted amount');
  if (d.feeReceivers.length || d.feeAmounts.length) fail('aggregator swap includes fees to third parties');
  if (d.permit !== '0x') fail('aggregator swap includes a permit');
  const expectValue = p.tokenIn ? 0n : p.amountIn;
  if (p.value !== expectValue) fail('aggregator swap value does not match the quote');
  const floor = (p.quotedOut * (10000n - BigInt(p.slippageBps) - DRIFT_BPS)) / 10000n;
  if (p.quotedOut <= 0n || d.minReturnAmount < floor) fail('aggregator swap minimum output is below the slippage limit');
  const suggested = p.gas && p.gas > 0n ? (p.gas * 15n) / 10n : 500_000n;
  return { gasLimit: suggested > MAX_SWAP_GAS ? MAX_SWAP_GAS : suggested, minOut: d.minReturnAmount };
}

// ---------------- Solana: Jupiter v6 ----------------
export const JUPITER_PROGRAM = 'JUP6LkbZbjS1jKKwapdHNy74zcZ3tLUZoi5QNyVTaV4';
const COMPUTE_BUDGET = 'ComputeBudget111111111111111111111111111111';
const SYSTEM = '11111111111111111111111111111111';
const TOKEN = 'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA';
const TOKEN_2022 = 'TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb';
const ATA_PROGRAM = 'ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL';
const WSOL = 'So11111111111111111111111111111111111111112';
// Jupiter instruction discriminators (first 8 bytes of the instruction data).
const JUP_ROUTE = 'e517cb977ae3ad2a';
const JUP_SHARED_ROUTE = 'c1209b3341d69c81';
// Ceiling on the priority fee the aggregator may set: 0.005 SOL.
export const MAX_PRIORITY_LAMPORTS = 5_000_000n;
const DEFAULT_CU_PER_IX = 200_000n;
const MAX_CU = 1_400_000n;

export function ataOf(owner, mint, programId) {
  return PublicKey.findProgramAddressSync(
    [new PublicKey(owner).toBuffer(), new PublicKey(programId).toBuffer(), new PublicKey(mint).toBuffer()],
    new PublicKey(ATA_PROGRAM),
  )[0].toBase58();
}

/**
 * Validate a Jupiter swap transaction before signing.
 * @param {object} p
 * @param {import('@solana/web3.js').VersionedMessage} p.message
 * @param {(i:number)=>string} p.key   resolves an account index (static or lookup table) to base58
 * @param {string} p.wallet
 * @param {string|null} p.mintIn   null for SOL
 * @param {string|null} p.mintOut  null for SOL
 * @param {string} p.programIn     token program of the input mint (TOKEN for SOL)
 * @param {string} p.programOut
 * @param {bigint} p.amountIn
 * @param {bigint} p.quotedOut
 * @param {number} p.slippageBps
 */
export function checkJupiterSwap(p) {
  const m = p.message;
  if (m.header.numRequiredSignatures !== 1) fail('aggregator transaction needs other signers');
  if (m.staticAccountKeys[0].toBase58() !== p.wallet) fail('aggregator transaction fee payer is not this wallet');
  const inMint = p.mintIn || WSOL;
  const outMint = p.mintOut || WSOL;
  const srcAta = ataOf(p.wallet, inMint, p.programIn);
  const dstAta = ataOf(p.wallet, outMint, p.programOut);
  const wsolAta = ataOf(p.wallet, WSOL, TOKEN);
  const ixs = m.compiledInstructions;
  let jup = 0;
  let cuLimit = null;
  let cuPrice = 0n;
  let wrapped = 0n;
  const atas = new Set();

  for (const ix of ixs) {
    const prog = p.key(ix.programIdIndex);
    const data = Buffer.from(ix.data);
    const acct = (i) => (ix.accountKeyIndexes[i] === undefined ? fail('instruction is missing an account') : p.key(ix.accountKeyIndexes[i]));
    if (prog === COMPUTE_BUDGET) {
      if (data[0] === 2 && data.length >= 5) cuLimit = BigInt(data.readUInt32LE(1));
      else if (data[0] === 3 && data.length >= 9) cuPrice = data.readBigUInt64LE(1);
      else if (data[0] !== 1 && data[0] !== 4) fail('unexpected compute budget instruction');
    } else if (prog === SYSTEM) {
      // Only wrapping SOL into this wallet's own wSOL account, for a SOL input.
      if (data.length !== 12 || data.readUInt32LE(0) !== 2) fail('unexpected system instruction');
      if (acct(0) !== p.wallet || acct(1) !== wsolAta || p.mintIn) fail('system transfer out of this wallet');
      wrapped += data.readBigUInt64LE(4);
      if (wrapped > p.amountIn) fail('aggregator wraps more SOL than the swap amount');
    } else if (prog === TOKEN || prog === TOKEN_2022) {
      if (data.length === 1 && data[0] === 17) { // SyncNative
        if (acct(0) !== wsolAta) fail('unexpected sync on another account');
      } else if (data.length === 1 && data[0] === 9) { // CloseAccount: only the wSOL account, back to this wallet
        if (acct(0) !== wsolAta || acct(1) !== p.wallet || acct(2) !== p.wallet) fail('unexpected account close');
      } else {
        fail('unexpected token instruction (transfer, approve or authority change)');
      }
    } else if (prog === ATA_PROGRAM) {
      if (!(data.length === 0 || (data.length === 1 && (data[0] === 0 || data[0] === 1)))) fail('unexpected associated token instruction');
      const [payer, ataAddr, owner, mint, , tokenProg] = [0, 1, 2, 3, 4, 5].map(acct);
      if (payer !== p.wallet || owner !== p.wallet) fail('associated token account is not for this wallet');
      if (ataAddr !== ataOf(owner, mint, tokenProg)) fail('associated token account address is wrong');
      // only the accounts this swap needs (each locks rent), and each one once
      if (![inMint, outMint, WSOL].includes(mint)) fail('aggregator creates a token account for an unrelated mint');
      if (atas.has(ataAddr)) fail('aggregator creates the same token account twice');
      atas.add(ataAddr);
    } else if (prog === JUPITER_PROGRAM) {
      jup++;
      checkJupiterRoute(p, data, acct, { srcAta, dstAta, inMint, outMint });
    } else {
      fail(`aggregator transaction calls an unexpected program ${prog}`);
    }
  }
  if (jup !== 1) fail('aggregator transaction must contain exactly one swap');
  const units = cuLimit ?? DEFAULT_CU_PER_IX * BigInt(ixs.length);
  const fee = ((units > MAX_CU ? MAX_CU : units) * cuPrice + 999_999n) / 1_000_000n;
  if (fee > MAX_PRIORITY_LAMPORTS) fail('aggregator priority fee is too high');
}

function checkJupiterRoute(p, data, acct, { srcAta, dstAta, inMint, outMint }) {
  const disc = data.subarray(0, 8).toString('hex');
  if (data.length < 8 + 19) fail('swap instruction is too short');
  const inAmount = data.readBigUInt64LE(data.length - 19);
  const quotedOut = data.readBigUInt64LE(data.length - 11);
  const slippage = data.readUInt16LE(data.length - 3);
  const platformFee = data[data.length - 1];
  const none = JUPITER_PROGRAM; // Anchor encodes an absent optional account as the program id
  if (disc === JUP_ROUTE) {
    // token_program, user_transfer_authority, user_source, user_destination, destination (opt), destination_mint, platform_fee (opt), ...
    if (acct(1) !== p.wallet) fail('swap authority is not this wallet');
    if (acct(2) !== srcAta) fail('swap source is not this wallet\'s token account');
    if (acct(3) !== dstAta) fail('swap destination is not this wallet\'s token account');
    if (acct(4) !== none && acct(4) !== dstAta) fail('swap output goes to another account');
    if (acct(5) !== outMint) fail('swap output mint does not match the quote');
    if (acct(6) !== none) fail('swap includes a platform fee account');
  } else if (disc === JUP_SHARED_ROUTE) {
    // token_program, program_authority, user_transfer_authority, source, program_source, program_destination, destination,
    // source_mint, destination_mint, platform_fee (opt), ...
    if (acct(2) !== p.wallet) fail('swap authority is not this wallet');
    if (acct(3) !== srcAta) fail('swap source is not this wallet\'s token account');
    if (acct(6) !== dstAta) fail('swap output goes to another account');
    if (acct(7) !== inMint || acct(8) !== outMint) fail('swap mints do not match the quote');
    if (acct(9) !== none) fail('swap includes a platform fee account');
  } else {
    fail('aggregator transaction uses an unsupported swap instruction');
  }
  if (inAmount !== p.amountIn) fail('swap amount does not match the quote');
  if (slippage > p.slippageBps) fail('swap slippage is above the limit');
  if (platformFee !== 0) fail('swap includes a platform fee');
  if (quotedOut < (p.quotedOut * (10000n - DRIFT_BPS)) / 10000n) fail('swap expects less output than quoted');
}
