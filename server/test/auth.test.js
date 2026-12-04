import test from 'node:test';
import assert from 'node:assert/strict';
import { Wallet } from 'ethers';
import { startServer, signIn, ORIGIN, realFetch } from './helpers.js';
import { buildSiweMessage, parseSiweMessage } from '../src/lib/siwe.js';

test('auth: SIWE sign-in with a generated ethers wallet', async (t) => {
  const s = await startServer();
  t.after(() => s.close());

  await t.test('health is public', async () => {
    const r = await s.api('GET', '/api/health');
    assert.equal(r.status, 200);
    assert.equal(r.body.ok, true);
  });

  await t.test('nonce endpoint returns a fresh nonce', async () => {
    const a = await s.api('GET', '/api/auth/nonce');
    const b = await s.api('GET', '/api/auth/nonce');
    assert.equal(a.status, 200);
    assert.match(a.body.nonce, /^[A-Za-z0-9]{24}$/);
    assert.notEqual(a.body.nonce, b.body.nonce);
  });

  await t.test('verify returns bearer token + HttpOnly cookie, creates custodial wallet', async () => {
    const w = Wallet.createRandom();
    const { res, token } = await signIn(s.api, w);
    assert.equal(res.status, 200, res.text);
    assert.match(token, /^wren_st_/);
    assert.equal(res.body.user.address, w.address);
    assert.equal(res.body.isNew, true);
    assert.match(res.body.wallet.base, /^0x[0-9a-fA-F]{40}$/);
    assert.equal(res.body.wallet.base, res.body.wallet.rh);
    assert.ok(res.body.wallet.sol.length >= 32);
    assert.notEqual(res.body.wallet.base.toLowerCase(), w.address.toLowerCase());
    const setCookie = res.headers.get('set-cookie');
    assert.match(setCookie, /wren_session=/);
    assert.match(setCookie, /HttpOnly/i);
    assert.ok(!JSON.stringify(res.body).match(/private|secret/i));

    const me = await s.api('GET', '/api/me', { token });
    assert.equal(me.status, 200);
    assert.equal(me.body.user.address.toLowerCase(), w.address.toLowerCase());
    assert.equal(me.body.auth.kind, 'session');

    // cookie auth from the allowed origin
    const cookie = setCookie.split(';')[0];
    const me2 = await s.api('GET', '/api/me', { headers: { cookie, origin: ORIGIN } });
    assert.equal(me2.status, 200);
    assert.equal(me2.body.auth.via, 'cookie');
    // cookie is ignored for Origin: null (file:// must use bearer)
    const me3 = await s.api('GET', '/api/me', { headers: { cookie, origin: 'null' } });
    assert.equal(me3.status, 401);

    // second sign-in: same user, same wallet
    const again = await signIn(s.api, w);
    assert.equal(again.res.body.isNew, false);
    assert.equal(again.res.body.wallet.base, res.body.wallet.base);

    // logout invalidates the token
    const out = await s.api('POST', '/api/auth/logout', { token });
    assert.equal(out.status, 200);
    assert.equal((await s.api('GET', '/api/me', { token })).status, 401);
    assert.equal((await s.api('GET', '/api/me', { token: again.token })).status, 200);
  });

  await t.test('nonce is one-time', async () => {
    const first = await signIn(s.api);
    assert.equal(first.res.status, 200);
    const replay = await s.api('POST', '/api/auth/verify', { body: { message: first.message, signature: first.signature } });
    assert.equal(replay.status, 401);
    assert.match(replay.body.message, /nonce/);
  });

  await t.test('rejects wrong domain, expired message, bad signature, unknown nonce', async () => {
    const wrongDomain = await signIn(s.api, Wallet.createRandom(), { domain: 'evil.example' });
    assert.equal(wrongDomain.res.status, 401);
    assert.match(wrongDomain.res.body.message, /domain/);

    const expired = await signIn(s.api, Wallet.createRandom(), { expiresInMs: -1000 });
    assert.equal(expired.res.status, 401);
    assert.match(expired.res.body.message, /expired/);

    const stale = await signIn(s.api, Wallet.createRandom(), { issuedAt: new Date(Date.now() - 3600_000) });
    assert.equal(stale.res.status, 401);

    const w = Wallet.createRandom();
    const other = Wallet.createRandom();
    const n = await s.api('GET', '/api/auth/nonce');
    const message = buildSiweMessage({ domain: 'localhost:5173', address: w.address, uri: 'http://localhost:5173', chainId: 1, nonce: n.body.nonce, issuedAt: new Date().toISOString() });
    const forged = await s.api('POST', '/api/auth/verify', { body: { message, signature: await other.signMessage(message) } });
    assert.equal(forged.status, 401);
    assert.match(forged.body.message, /does not match/);

    const unknown = buildSiweMessage({ domain: 'localhost:5173', address: w.address, uri: 'http://localhost:5173', chainId: 1, nonce: 'NeverIssued123', issuedAt: new Date().toISOString() });
    const r = await s.api('POST', '/api/auth/verify', { body: { message: unknown, signature: await w.signMessage(unknown) } });
    assert.equal(r.status, 401);

    const missing = await s.api('POST', '/api/auth/verify', { body: {} });
    assert.equal(missing.status, 400);
  });

  await t.test('protected routes require auth; non-JSON writes rejected', async () => {
    assert.equal((await s.api('GET', '/api/memory')).status, 401);
    assert.equal((await s.api('GET', '/api/me', { token: 'wren_st_bogus' })).status, 401);
    const { token } = await signIn(s.api);
    const form = await realFetch(s.base + '/api/memory', { method: 'POST', headers: { authorization: `Bearer ${token}`, 'content-type': 'text/plain' }, body: 'text=hi' });
    assert.equal(form.status, 415);
  });

  await t.test('CORS allows the configured origin and null', async () => {
    const pre = await s.api('OPTIONS', '/api/me', { headers: { origin: 'null', 'access-control-request-method': 'GET', 'access-control-request-headers': 'authorization' } });
    assert.equal(pre.headers.get('access-control-allow-origin'), 'null');
    const ok = await s.api('GET', '/api/health', { headers: { origin: ORIGIN } });
    assert.equal(ok.headers.get('access-control-allow-origin'), ORIGIN);
    assert.equal(ok.headers.get('access-control-allow-credentials'), 'true');
    const evil = await s.api('GET', '/api/health', { headers: { origin: 'https://evil.example' } });
    assert.equal(evil.headers.get('access-control-allow-origin'), null);
    assert.ok(ok.headers.get('x-content-type-options'));
  });
});

test('siwe parser handles messages without a statement', () => {
  const m = buildSiweMessage({ domain: 'a.b', address: '0x' + '1'.repeat(40), uri: 'https://a.b', nonce: 'abcdefgh12', issuedAt: new Date().toISOString() });
  const p = parseSiweMessage(m);
  assert.equal(p.domain, 'a.b');
  assert.equal(p.statement, null);
  assert.equal(p.chainId, 1);
  assert.throws(() => parseSiweMessage('hello'));
});

test('auth routes are rate limited', async (t) => {
  const s = await startServer({ WREN_RL_AUTH_PER_MIN: '3' });
  t.after(() => s.close());
  for (let i = 0; i < 3; i++) assert.equal((await s.api('GET', '/api/auth/nonce')).status, 200);
  const r = await s.api('GET', '/api/auth/nonce');
  assert.equal(r.status, 429);
  assert.equal(r.body.error, 'rate_limited');
});
