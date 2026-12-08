// Robinhood Chain JSON-RPC relay: POST /api/rpc/rh.
//
// Some browsers cannot reach Robinhood Chain's public RPC (a blocker, or a CORS header the browser rejects), and
// then the $WREN Stake page and the Privy wallet cannot read the chain or broadcast a transaction the user signed.
// This relays a fixed list of methods to the server's Robinhood Chain RPC. It reads public chain data and forwards
// transactions that are already signed by the user's wallet: it holds no key, signs nothing and needs no session.
import { Router } from 'express';
import { bad } from '../lib/errors.js';

export const RELAY_METHODS = new Set([
  'eth_chainId', 'net_version', 'eth_blockNumber', 'eth_gasPrice', 'eth_maxPriorityFeePerGas', 'eth_feeHistory',
  'eth_getBalance', 'eth_getCode', 'eth_getTransactionCount', 'eth_call', 'eth_estimateGas',
  'eth_getBlockByNumber', 'eth_getTransactionByHash', 'eth_getTransactionReceipt', 'eth_sendRawTransaction',
]);
const MAX_BATCH = 20;
const MAX_BODY = 256 * 1024;
const okId = (id) => id === undefined || id === null || typeof id === 'number' || (typeof id === 'string' && id.length <= 100);

export function rpcRoutes({ cfg, log, limiter, timeoutMs = 15000 }) {
  const r = Router();
  r.post('/rpc/rh', limiter, async (req, res) => {
    const body = req.body;
    const batch = Array.isArray(body);
    const list = batch ? body : [body];
    if (!list.length || list.length > MAX_BATCH) throw bad(`send 1 to ${MAX_BATCH} JSON-RPC requests`);
    if (Buffer.byteLength(JSON.stringify(body)) > MAX_BODY) throw bad('request is too large');
    for (const q of list) {
      if (!q || typeof q !== 'object' || Array.isArray(q) || q.jsonrpc !== '2.0' || typeof q.method !== 'string' || !okId(q.id) ||
        (q.params !== undefined && !Array.isArray(q.params))) throw bad('each request must be a JSON-RPC 2.0 object with a method and a params array');
    }
    // methods outside the list are answered here and never forwarded
    const out = list.map((q) => (RELAY_METHODS.has(q.method) ? null : { jsonrpc: '2.0', id: q.id ?? null, error: { code: -32601, message: `${q.method} is not available through the Wren relay` } }));
    // forwarded under their position as id (ids in a batch may repeat), and answered under their own id
    const pos = [];
    list.forEach((q, i) => { if (!out[i]) pos.push(i); });
    const fwd = pos.map((i, k) => ({ jsonrpc: '2.0', id: k, method: list[i].method, params: list[i].params || [] }));
    if (fwd.length) {
      const ctl = new AbortController();
      const timer = setTimeout(() => ctl.abort(), timeoutMs);
      let got;
      try {
        const up = await fetch(cfg.rpc.rh, { method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json' }, body: JSON.stringify(fwd), signal: ctl.signal });
        if (!up.ok) throw new Error('HTTP ' + up.status);
        got = await up.json();
        if (!Array.isArray(got)) got = [got];
      } catch (e) {
        log.warn('rpc relay failed', { err: e.name === 'AbortError' ? 'timeout' : e.message, methods: fwd.map((q) => q.method).join(',') });
        return res.status(502).json({ error: 'upstream_unavailable', message: 'Robinhood Chain RPC did not answer; try again' });
      } finally { clearTimeout(timer); }
      // put the answers back in request order (a batch answer may come in any order)
      const byK = new Map(got.filter((a) => a && typeof a === 'object').map((a) => [a.id, a]));
      pos.forEach((i, k) => {
        const a = byK.get(k), id = list[i].id ?? null;
        out[i] = a ? { jsonrpc: '2.0', id, ...('error' in a ? { error: a.error } : { result: a.result }) } : { jsonrpc: '2.0', id, error: { code: -32603, message: 'no answer from Robinhood Chain RPC' } };
      });
    }
    res.json(batch ? out : out[0]);
  });
  return r;
}
