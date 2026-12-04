import crypto from 'node:crypto';
import { Wallet } from 'ethers';
import { loadConfig } from '../src/config.js';
import { createApp } from '../src/app.js';
import { openDb } from '../src/db.js';
import { buildSiweMessage } from '../src/lib/siwe.js';
import { clearPriceCache } from '../src/lib/prices.js';

export const realFetch = globalThis.fetch;
export const ORIGIN = 'http://localhost:5173';

export function testConfig(env = {}) {
  return loadConfig({
    NODE_ENV: 'test',
    WREN_MASTER_KEY: crypto.randomBytes(32).toString('hex'),
    WREN_DB: ':memory:',
    WREN_FRONTEND_ORIGIN: ORIGIN,
    WREN_RL_AUTH_PER_MIN: '1000', WREN_RL_CHAT_PER_MIN: '1000', WREN_RL_WALLET_PER_MIN: '1000', WREN_RL_GENERAL_PER_MIN: '10000',
    ...env,
  });
}

/** Start an app on an ephemeral port. Returns helpers bound to it. */
export async function startServer(env = {}, deps = {}) {
  const cfg = testConfig(env);
  const db = openDb(':memory:');
  const ctx = createApp(cfg, { db, ...deps });
  const server = await new Promise((resolve) => { const s = ctx.app.listen(0, '127.0.0.1', () => resolve(s)); });
  const base = `http://127.0.0.1:${server.address().port}`;
  const api = async (method, path, { token, body, headers = {}, raw = false } = {}) => {
    const res = await realFetch(base + path, {
      method,
      headers: { ...(body !== undefined ? { 'content-type': 'application/json' } : {}), ...(token ? { authorization: `Bearer ${token}` } : {}), ...headers },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    if (raw) return res;
    const text = await res.text();
    let json = null;
    try { json = JSON.parse(text); } catch { /* not json */ }
    return { status: res.status, body: json, text, headers: res.headers };
  };
  const close = () => new Promise((r) => { server.close(() => { db.close(); r(); }); });
  return { cfg, db, base, api, close, ...ctx };
}

export async function signIn(api, wallet = Wallet.createRandom(), { domain = 'localhost:5173', expiresInMs = 5 * 60_000, issuedAt = new Date() } = {}) {
  const n = await api('GET', '/api/auth/nonce');
  const message = buildSiweMessage({
    domain, address: wallet.address, statement: 'Sign in to Wren.', uri: `http://${domain}`, chainId: 8453,
    nonce: n.body.nonce, issuedAt: issuedAt.toISOString(), expirationTime: new Date(Date.now() + expiresInMs).toISOString(),
  });
  const signature = await wallet.signMessage(message);
  const res = await api('POST', '/api/auth/verify', { body: { message, signature } });
  return { res, token: res.body?.token, wallet, message, signature, nonce: n.body.nonce };
}

/**
 * Replace global fetch for outbound calls. `routes(url, init, body)` returns a JSON value (or a Response)
 * for mocked hosts; anything else that is not the local test server throws, so tests can never reach a
 * real network endpoint (nothing is ever broadcast).
 */
export function mockFetch(routes) {
  const calls = [];
  globalThis.fetch = async (url, init = {}) => {
    const u = String(url);
    if (u.startsWith('http://127.0.0.1:')) return realFetch(url, init);
    const body = init.body ? JSON.parse(init.body) : undefined;
    calls.push({ url: u, method: init.method || 'GET', body });
    const out = await routes(u, init, body);
    if (out === undefined) throw new Error(`unmocked outbound request in test: ${init.method || 'GET'} ${u}`);
    if (out instanceof Response) return out;
    return new Response(JSON.stringify(out), { status: 200, headers: { 'content-type': 'application/json' } });
  };
  return {
    calls,
    restore() { globalThis.fetch = realFetch; clearPriceCache(); },
  };
}

export function rpcResult(body, result) {
  return { jsonrpc: '2.0', id: body.id, result };
}
