import test from 'node:test';
import assert from 'node:assert/strict';
import { startServer, signIn } from './helpers.js';

test('plans, usage and per-key limits', async (t) => {
  const s = await startServer();
  t.after(() => s.close());
  const { token } = await signIn(s.api);
  const { token: other } = await signIn(s.api);

  await t.test('GET /plans is public and reflects the server config', async () => {
    const r = await s.api('GET', '/api/plans');
    assert.equal(r.status, 200, r.text);
    assert.equal(r.body.pricing.price, 0);
    assert.equal(r.body.pricing.paid, false);
    assert.equal(r.body.rateLimits.generalPerMin, s.cfg.rateLimit.generalPerMin);
    assert.equal(r.body.apiKeys.max, s.cfg.maxApiKeys);
    assert.equal(r.body.apiKeys.canSign, false);
    assert.equal(r.body.tiers.enabled, false);
    assert.deepEqual(r.body.tiers.tiers.map((x) => x.id), ['free', 'holder', 'core']);
  });

  await t.test('a key counts its requests per day and enforces its own daily limit', async () => {
    const bad = await s.api('POST', '/api/keys', { token, body: { name: 'x', dailyLimit: 0 } });
    assert.equal(bad.status, 400);
    assert.equal((await s.api('POST', '/api/keys', { token, body: { dailyLimit: 2.5 } })).status, 400);
    assert.equal((await s.api('POST', '/api/keys', { token, body: { dailyLimit: s.cfg.keyDailyLimitMax + 1 } })).status, 400);

    const k = (await s.api('POST', '/api/keys', { token, body: { name: 'script', dailyLimit: 3 } })).body;
    assert.equal(k.dailyLimit, 3);
    assert.equal(k.usedToday, 0);

    for (let i = 1; i <= 3; i++) {
      const r = await s.api('GET', '/api/memory', { token: k.key });
      assert.equal(r.status, 200, r.text);
      assert.equal(r.headers.get('x-wren-key-used-today'), String(i));
      assert.equal(r.headers.get('x-wren-key-daily-limit'), '3');
    }
    const over = await s.api('GET', '/api/memory', { token: k.key });
    assert.equal(over.status, 429);
    assert.equal(over.body.error, 'key_daily_limit');
    // a refused request is not counted
    const list = (await s.api('GET', '/api/keys', { token })).body;
    const row = list.items.find((x) => x.id === k.id);
    assert.equal(row.usedToday, 3);
    assert.equal(list.dailyLimitMax, s.cfg.keyDailyLimitMax);

    // raising the limit lets it through again; null removes it; the name is kept
    const up = await s.api('PATCH', `/api/keys/${k.id}`, { token, body: { dailyLimit: 10 } });
    assert.equal(up.status, 200, up.text);
    assert.equal(up.body.dailyLimit, 10);
    assert.equal(up.body.name, 'script');
    assert.equal((await s.api('GET', '/api/memory', { token: k.key })).status, 200);
    const off = await s.api('PATCH', `/api/keys/${k.id}`, { token, body: { dailyLimit: null, name: 'renamed' } });
    assert.equal(off.body.dailyLimit, null);
    assert.equal(off.body.name, 'renamed');
    const free = await s.api('GET', '/api/memory', { token: k.key });
    assert.equal(free.status, 200);
    assert.equal(free.headers.get('x-wren-key-daily-limit'), null);

    // usage history per key
    const u = await s.api('GET', `/api/keys/${k.id}/usage`, { token });
    assert.equal(u.status, 200);
    assert.equal(u.body.recent[0].count, 5);
    assert.equal(u.body.recent[0].day, new Date().toISOString().slice(0, 10));

    // keys cannot change keys or read key usage; other users cannot see them
    assert.equal((await s.api('PATCH', `/api/keys/${k.id}`, { token: k.key, body: { dailyLimit: null } })).status, 403);
    assert.equal((await s.api('GET', `/api/keys/${k.id}/usage`, { token: k.key })).status, 403);
    assert.equal((await s.api('PATCH', `/api/keys/${k.id}`, { token: other, body: { dailyLimit: 1 } })).status, 404);
    assert.equal((await s.api('GET', `/api/keys/${k.id}/usage`, { token: other })).status, 404);
  });

  await t.test('GET /usage: AI and per-key usage; a key only sees itself', async () => {
    const a = (await s.api('POST', '/api/keys', { token, body: { name: 'a' } })).body;
    await s.api('GET', '/api/memory', { token: a.key });
    const mine = await s.api('GET', '/api/usage', { token });
    assert.equal(mine.status, 200, mine.text);
    assert.equal(mine.body.ai.used, 0);
    assert.equal(mine.body.ai.perDay, s.cfg.chatPerDay || null);
    assert.equal(mine.body.keys.length, 2);
    assert.ok(mine.body.keys.every((k) => Array.isArray(k.recent) && !('key' in k) && !('key_hash' in k)));
    const asKey = await s.api('GET', '/api/usage', { token: a.key });
    assert.equal(asKey.status, 200);
    assert.deepEqual(asKey.body.keys.map((k) => k.id), [a.id]);
    assert.equal(asKey.body.keys[0].usedToday, 2); // this request counts too
    assert.equal((await s.api('GET', '/api/usage', { token: other })).body.keys.length, 0);
    assert.equal((await s.api('GET', '/api/usage')).status, 401);
  });
});
