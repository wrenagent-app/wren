// Custodial app wallet. Private keys are encrypted at rest (AES-256-GCM, WREN_MASTER_KEY) and never leave this module.
import { Wallet, parseUnits, formatUnits } from 'ethers';
import { Keypair } from '@solana/web3.js';
import { encrypt, decrypt, newId, randomToken, sha256Hex } from '../lib/crypto.js';
import { CHAINS, normalizeChain, rpcUrl } from '../lib/chains.js';
import { HttpError, bad } from '../lib/errors.js';
import { usdPrice } from '../lib/prices.js';
import { fetchJson } from '../lib/http.js';
import * as evm from '../lib/evm.js';
import * as sol from '../lib/solana.js';

const EVM_NATIVE = '0xEeeeeEeeeEeEeeEeEeEeeEEEeeeeEeeeeeeeEEeE';
const DAY_MS = 24 * 3600 * 1000;

export function createWalletService({ db, cfg, log }) {
  const aad = (userId, family) => `wren-wallet:${userId}:${family}`;

  function ensureWallets(userId) {
    const have = new Set(db.prepare('SELECT family FROM wallets WHERE user_id = ?').all(userId).map((r) => r.family));
    const ins = db.prepare('INSERT OR IGNORE INTO wallets (user_id, family, address, enc_key, created_at) VALUES (?, ?, ?, ?, ?)');
    if (!have.has('evm')) {
      const w = Wallet.createRandom();
      ins.run(userId, 'evm', w.address, encrypt(cfg.masterKeyHex, w.privateKey, aad(userId, 'evm')), Date.now());
    }
    if (!have.has('sol')) {
      const kp = Keypair.generate();
      ins.run(userId, 'sol', kp.publicKey.toBase58(), encrypt(cfg.masterKeyHex, Buffer.from(kp.secretKey), aad(userId, 'sol')), Date.now());
      kp.secretKey.fill(0);
    }
  }

  function addresses(userId) {
    const rows = db.prepare('SELECT family, address FROM wallets WHERE user_id = ?').all(userId);
    const m = Object.fromEntries(rows.map((r) => [r.family, r.address]));
    return { evm: m.evm || null, sol: m.sol || null };
  }

  /** Internal only: decrypted key material. Never serialize the return value. */
  function loadKey(userId, family) {
    const row = db.prepare('SELECT enc_key FROM wallets WHERE user_id = ? AND family = ?').get(userId, family);
    if (!row) throw new HttpError(404, 'no_wallet', 'wallet not found');
    const buf = decrypt(cfg.masterKeyHex, row.enc_key, aad(userId, family));
    return family === 'evm' ? buf.toString('utf8') : new Uint8Array(buf);
  }

  async function balances(userId) {
    const a = addresses(userId);
    const one = async (chainId, fn) => {
      const c = CHAINS[chainId];
      try {
        const raw = await fn();
        return { chain: chainId, name: c.name, chainId: c.chainId ?? null, symbol: c.native.symbol, raw: raw.toString(), balance: formatUnits(raw, c.native.decimals) };
      } catch (e) {
        return { chain: chainId, name: c.name, chainId: c.chainId ?? null, symbol: c.native.symbol, error: e.message };
      }
    };
    const list = await Promise.all([
      one('base', () => evm.nativeBalance(rpcUrl(cfg, 'base'), a.evm)),
      one('rh', () => evm.nativeBalance(rpcUrl(cfg, 'rh'), a.evm)),
      one('sol', () => sol.nativeBalance(rpcUrl(cfg, 'sol'), a.sol)),
    ]);
    return { addresses: { base: a.evm, rh: a.evm, sol: a.sol }, balances: list };
  }

  // ---------------- audit log + limits ----------------
  function logAttempt({ userId, kind, chain, status, usd = null, detail = null, txHash = null }) {
    const id = newId('wl_');
    db.prepare('INSERT INTO wallet_log (id, user_id, kind, chain, status, usd, detail, tx_hash, created_at) VALUES (?,?,?,?,?,?,?,?,?)')
      .run(id, userId, kind, chain || null, status, usd, detail ? JSON.stringify(detail).slice(0, 4000) : null, txHash, Date.now());
    log.info('wallet_attempt', { userId, kind, chain, status, usd, reason: detail?.reason });
    return id;
  }
  function updateLog(id, status, { txHash = null, detail } = {}) {
    db.prepare('UPDATE wallet_log SET status = ?, tx_hash = COALESCE(?, tx_hash), detail = COALESCE(?, detail) WHERE id = ?')
      .run(status, txHash, detail ? JSON.stringify(detail).slice(0, 4000) : null, id);
  }
  function usedToday(userId) {
    return db.prepare("SELECT COALESCE(SUM(usd), 0) AS s FROM wallet_log WHERE user_id = ? AND status IN ('pending','broadcast') AND created_at > ?")
      .get(userId, Date.now() - DAY_MS).s;
  }
  function limitsInfo(userId) {
    return { perTxUsd: cfg.maxTxUsd, dailyUsd: cfg.maxDailyUsd, usedTodayUsd: round2(usedToday(userId)) };
  }
  function enforceLimits(userId, usd, kind, chain) {
    if (!(usd > 0) || !Number.isFinite(usd)) throw refuse(userId, kind, chain, usd, 'could not determine a USD value; refusing (spend limits require a price)', 422, 'unpriced');
    if (usd > cfg.maxTxUsd) throw refuse(userId, kind, chain, usd, `amount ~$${round2(usd)} exceeds the per-transaction limit of $${cfg.maxTxUsd}`, 403, 'limit_per_tx');
    const used = usedToday(userId);
    if (used + usd > cfg.maxDailyUsd) throw refuse(userId, kind, chain, usd, `amount ~$${round2(usd)} would exceed the daily limit of $${cfg.maxDailyUsd} (used $${round2(used)} in the last 24h)`, 403, 'limit_daily');
  }
  function refuse(userId, kind, chain, usd, reason, status = 403, code = 'refused') {
    logAttempt({ userId, kind, chain, status: 'refused', usd: Number.isFinite(usd) ? usd : null, detail: { reason, code } });
    return new HttpError(status, code, reason);
  }

  // ---------------- confirm tokens ----------------
  function issueConfirm(userId, kind, payload, usd) {
    const token = 'wren_cf_' + randomToken(24);
    const expiresAt = Date.now() + cfg.confirmTtlSec * 1000;
    db.prepare('INSERT INTO wallet_confirms (token_hash, user_id, kind, payload, usd, expires_at) VALUES (?,?,?,?,?,?)')
      .run(sha256Hex(token), userId, kind, JSON.stringify(payload), usd, expiresAt);
    db.prepare('DELETE FROM wallet_confirms WHERE expires_at < ?').run(Date.now() - DAY_MS);
    return { confirmToken: token, expiresAt: new Date(expiresAt).toISOString() };
  }
  function consumeConfirm(userId, kind, body) {
    if (!body || body.confirm !== true || typeof body.confirmToken !== 'string') {
      throw refuse(userId, kind, null, null, 'explicit confirmation required: send {"confirm": true, "confirmToken": "<token from the quote>"}', 400, 'confirm_required');
    }
    const row = db.prepare('UPDATE wallet_confirms SET used_at = ? WHERE token_hash = ? AND user_id = ? AND kind = ? AND used_at IS NULL AND expires_at > ? RETURNING payload, usd')
      .get(Date.now(), sha256Hex(body.confirmToken), userId, kind, Date.now());
    if (!row) throw refuse(userId, kind, null, null, 'confirm token is invalid, expired or already used; request a new quote', 403, 'confirm_invalid');
    return { payload: JSON.parse(row.payload), usd: row.usd };
  }

  function resolveSigningChain(userId, kind, chainInput) {
    const chain = normalizeChain(chainInput);
    if (!chain) throw bad('unknown chain; use base, rh or sol');
    if (CHAINS[chain].readOnly) throw refuse(userId, kind, chain, null, `${CHAINS[chain].name} is read-only in the app; execution there goes through the local MCP wallet`, 403, 'read_only_chain');
    return chain;
  }

  function parseAmount(amount, decimals) {
    if (typeof amount !== 'string' && typeof amount !== 'number') throw bad('amount is required (decimal string)');
    const s = String(amount).trim();
    if (!/^\d+(\.\d+)?$/.test(s)) throw bad('amount must be a positive decimal string');
    let v;
    try { v = parseUnits(s, decimals); } catch { throw bad(`amount has more than ${decimals} decimals`); }
    if (v <= 0n) throw bad('amount must be greater than zero');
    return { raw: v, human: s };
  }

  async function assetInfo(chain, token) {
    const c = CHAINS[chain];
    const url = rpcUrl(cfg, chain);
    if (!token || token === 'native') return { token: null, symbol: c.native.symbol, decimals: c.native.decimals };
    if (c.family === 'evm') {
      const addr = evm.checkAddress(token);
      if (!addr) throw bad('invalid token address');
      const info = await evm.tokenInfo(url, addr);
      return { token: addr, ...info };
    }
    const mint = sol.checkAddress(token);
    if (!mint) throw bad('invalid token mint');
    if (mint === sol.WSOL_MINT) return { token: null, symbol: 'SOL', decimals: 9 };
    const info = await sol.mintInfo(url, mint);
    return { token: mint, symbol: '?', decimals: info.decimals, programId: info.programId };
  }

  async function balanceOf(chain, owner, asset) {
    const url = rpcUrl(cfg, chain);
    if (CHAINS[chain].family === 'evm') return asset.token ? evm.tokenBalance(url, asset.token, owner) : evm.nativeBalance(url, owner);
    return asset.token ? sol.tokenBalance(url, owner, asset.token) : sol.nativeBalance(url, owner);
  }

  // ---------------- send ----------------
  async function quoteSend(userId, body = {}) {
    const chain = resolveSigningChain(userId, 'send', body.chain);
    const c = CHAINS[chain];
    const from = addresses(userId)[c.family];
    const to = c.family === 'evm' ? evm.checkAddress(body.to) : sol.checkAddress(body.to);
    if (!to) throw bad('invalid recipient address for chain');
    const asset = await assetInfo(chain, body.token);
    const amt = parseAmount(body.amount, asset.decimals);
    const price = await usdPrice(cfg, chain, asset.token);
    const usd = price ? Number(amt.human) * price : NaN;
    enforceLimits(userId, usd, 'send', chain);
    const bal = await balanceOf(chain, from, asset);
    if (bal < amt.raw) throw refuse(userId, 'send', chain, usd, `insufficient balance: have ${formatUnits(bal, asset.decimals)} ${asset.symbol}`, 400, 'insufficient_balance');
    const payload = { chain, from, to, token: asset.token, symbol: asset.symbol, decimals: asset.decimals, programId: asset.programId || null, amountRaw: amt.raw.toString(), amount: amt.human };
    logAttempt({ userId, kind: 'send:quote', chain, status: 'quoted', usd, detail: { to, token: asset.token, amount: amt.human } });
    return {
      ...issueConfirm(userId, 'send', payload, usd),
      chain, from, to, token: asset.token, symbol: asset.symbol, amount: amt.human, usd: round2(usd), priceUsd: price,
      limits: limitsInfo(userId),
    };
  }

  async function executeSend(userId, body) {
    const { payload: p, usd } = consumeConfirm(userId, 'send', body);
    enforceLimits(userId, usd, 'send', p.chain);
    const logId = logAttempt({ userId, kind: 'send', chain: p.chain, status: 'pending', usd, detail: { to: p.to, token: p.token, amount: p.amount } });
    const c = CHAINS[p.chain];
    const url = rpcUrl(cfg, p.chain);
    try {
      let txHash;
      if (c.family === 'evm') {
        const tx = p.token
          ? { to: p.token, data: evm.ERC20.encodeFunctionData('transfer', [p.to, BigInt(p.amountRaw)]) }
          : { to: p.to, value: BigInt(p.amountRaw) };
        const [signed] = await evm.signSequential(url, c.chainId, loadKey(userId, 'evm'), [tx]);
        txHash = await evm.broadcast(url, signed.signed);
      } else {
        const secret = loadKey(userId, 'sol');
        try {
          const wire = await sol.signTransfer(url, secret, { to: p.to, amount: BigInt(p.amountRaw), mint: p.token, decimals: p.decimals, programId: p.programId });
          txHash = await sol.broadcast(url, wire);
        } finally { secret.fill(0); }
      }
      updateLog(logId, 'broadcast', { txHash });
      return { status: 'broadcast', chain: p.chain, txHash, explorer: c.explorer ? c.explorer + txHash : null, usd: round2(usd), limits: limitsInfo(userId) };
    } catch (e) {
      updateLog(logId, 'failed', { detail: { reason: e.message } });
      log.warn('wallet_send_failed', { userId, chain: p.chain, error: e.message });
      throw new HttpError(502, 'broadcast_failed', `transaction failed: ${e.message}`);
    }
  }

  // ---------------- swap ----------------
  async function quoteSwap(userId, body = {}) {
    const chain = resolveSigningChain(userId, 'swap', body.chain);
    if (chain === 'rh') {
      throw refuse(userId, 'swap', chain, null, 'swaps on Robinhood Chain are not supported: no keyless public aggregator covers it. Use send, or swap through the MCP wallet.', 501, 'not_implemented');
    }
    const c = CHAINS[chain];
    const from = addresses(userId)[c.family];
    const assetIn = await assetInfo(chain, body.from);
    const assetOut = await assetInfo(chain, body.to);
    if ((assetIn.token || 'native') === (assetOut.token || 'native')) throw bad('from and to assets must differ');
    const amt = parseAmount(body.amount, assetIn.decimals);
    const price = await usdPrice(cfg, chain, assetIn.token);
    let usd = price ? Number(amt.human) * price : NaN;
    let payload;
    let summary;
    if (c.family === 'evm') {
      const q = new URLSearchParams({ tokenIn: assetIn.token || EVM_NATIVE, tokenOut: assetOut.token || EVM_NATIVE, amountIn: amt.raw.toString() });
      const j = await fetchJson(`${cfg.api.kyber}/${c.kyber}/api/v1/routes?${q}`, { headers: { 'x-client-id': 'wren' } });
      const rs = j?.data?.routeSummary;
      if (!rs || !j.data.routerAddress) throw new HttpError(502, 'no_route', 'aggregator returned no route');
      const aggUsd = Number(rs.amountInUsd);
      // Fail closed: use the higher of our price and the aggregator's valuation.
      usd = Math.max(Number.isFinite(usd) ? usd : 0, Number.isFinite(aggUsd) ? aggUsd : 0) || NaN;
      payload = { chain, from, tokenIn: assetIn.token, tokenOut: assetOut.token, amountRaw: amt.raw.toString(), amount: amt.human, routeSummary: rs, router: j.data.routerAddress };
      summary = { aggregator: 'kyberswap', amountOutRaw: rs.amountOut, amountOutUsd: rs.amountOutUsd ?? null };
    } else {
      const q = new URLSearchParams({ inputMint: assetIn.token || sol.WSOL_MINT, outputMint: assetOut.token || sol.WSOL_MINT, amount: amt.raw.toString(), slippageBps: String(cfg.slippageBps) });
      const qr = await fetchJson(`${cfg.api.jupiter}/quote?${q}`);
      if (!qr?.outAmount) throw new HttpError(502, 'no_route', 'aggregator returned no route');
      payload = { chain, from, tokenIn: assetIn.token, tokenOut: assetOut.token, amountRaw: amt.raw.toString(), amount: amt.human, quoteResponse: qr };
      summary = { aggregator: 'jupiter', amountOutRaw: qr.outAmount, priceImpactPct: qr.priceImpactPct ?? null };
    }
    enforceLimits(userId, usd, 'swap', chain);
    const bal = await balanceOf(chain, from, assetIn);
    if (bal < amt.raw) throw refuse(userId, 'swap', chain, usd, `insufficient balance: have ${formatUnits(bal, assetIn.decimals)}`, 400, 'insufficient_balance');
    logAttempt({ userId, kind: 'swap:quote', chain, status: 'quoted', usd, detail: { from: assetIn.token, to: assetOut.token, amount: amt.human } });
    return {
      ...issueConfirm(userId, 'swap', payload, usd),
      chain, from: assetIn.token || 'native', to: assetOut.token || 'native', amount: amt.human, usd: round2(usd),
      slippageBps: cfg.slippageBps, ...summary, limits: limitsInfo(userId),
    };
  }

  async function executeSwap(userId, body) {
    const { payload: p, usd } = consumeConfirm(userId, 'swap', body);
    enforceLimits(userId, usd, 'swap', p.chain);
    const logId = logAttempt({ userId, kind: 'swap', chain: p.chain, status: 'pending', usd, detail: { from: p.tokenIn, to: p.tokenOut, amount: p.amount } });
    const c = CHAINS[p.chain];
    const url = rpcUrl(cfg, p.chain);
    try {
      let txHashes;
      if (c.family === 'evm') {
        const b = await fetchJson(`${cfg.api.kyber}/${c.kyber}/api/v1/route/build`, {
          method: 'POST', headers: { 'x-client-id': 'wren' },
          body: { routeSummary: p.routeSummary, sender: p.from, recipient: p.from, slippageTolerance: cfg.slippageBps },
        });
        const d = b?.data;
        if (!d?.data || String(d.routerAddress).toLowerCase() !== String(p.router).toLowerCase()) throw new Error('aggregator build did not match the quoted router');
        if (String(d.amountIn) !== p.amountRaw) throw new Error('aggregator build amount does not match the quote');
        const value = p.tokenIn ? 0n : BigInt(p.amountRaw);
        if (BigInt(d.transactionValue || '0') !== value) throw new Error('aggregator build value does not match the quote');
        const txs = [];
        if (p.tokenIn) {
          const allowed = await evm.allowance(url, p.tokenIn, p.from, d.routerAddress);
          if (allowed < BigInt(p.amountRaw)) txs.push({ to: p.tokenIn, data: evm.ERC20.encodeFunctionData('approve', [d.routerAddress, BigInt(p.amountRaw)]) });
        }
        const gas = BigInt(d.gas || '500000');
        txs.push({ to: d.routerAddress, data: d.data, value, gasLimit: (gas * 15n) / 10n });
        const signed = await evm.signSequential(url, c.chainId, loadKey(userId, 'evm'), txs);
        txHashes = [];
        for (const s of signed) txHashes.push(await evm.broadcast(url, s.signed));
      } else {
        const r = await fetchJson(`${cfg.api.jupiter}/swap`, {
          method: 'POST',
          body: { quoteResponse: p.quoteResponse, userPublicKey: p.from, wrapAndUnwrapSol: true, dynamicComputeUnitLimit: true },
        });
        if (!r?.swapTransaction) throw new Error('aggregator returned no transaction');
        const secret = loadKey(userId, 'sol');
        let wire;
        try { wire = sol.signVersioned(r.swapTransaction, secret); } finally { secret.fill(0); }
        txHashes = [await sol.broadcast(url, wire)];
      }
      const txHash = txHashes[txHashes.length - 1];
      updateLog(logId, 'broadcast', { txHash });
      return { status: 'broadcast', chain: p.chain, txHash, txHashes, explorer: c.explorer ? c.explorer + txHash : null, usd: round2(usd), limits: limitsInfo(userId) };
    } catch (e) {
      updateLog(logId, 'failed', { detail: { reason: e.message } });
      log.warn('wallet_swap_failed', { userId, chain: p.chain, error: e.message });
      throw new HttpError(502, 'broadcast_failed', `swap failed: ${e.message}`);
    }
  }

  function history(userId, limit = 50) {
    return db.prepare('SELECT id, kind, chain, status, usd, detail, tx_hash, created_at FROM wallet_log WHERE user_id = ? ORDER BY created_at DESC LIMIT ?')
      .all(userId, Math.min(Math.max(1, limit | 0), 200))
      .map((r) => ({ id: r.id, kind: r.kind, chain: r.chain, status: r.status, usd: r.usd === null ? null : round2(r.usd), detail: r.detail ? JSON.parse(r.detail) : null, txHash: r.tx_hash, createdAt: new Date(r.created_at).toISOString() }));
  }

  return { ensureWallets, addresses, balances, quoteSend, executeSend, quoteSwap, executeSwap, history, logAttempt, limitsInfo };
}

function round2(n) { return Number.isFinite(n) ? Math.round(n * 100) / 100 : null; }
