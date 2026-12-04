import test from 'node:test';
import assert from 'node:assert/strict';
import { startServer, signIn } from './helpers.js';

test('memory, vault, agents, api keys', async (t) => {
  const s = await startServer();
  t.after(() => s.close());
  const { token } = await signIn(s.api);
  const { token: otherToken } = await signIn(s.api);

  await t.test('memory CRUD + search', async () => {
    const a = await s.api('POST', '/api/memory', { token, body: { text: 'I prefer Base memecoins under $1M FDV', tags: ['Prefs', 'base'] } });
    assert.equal(a.status, 201, a.text);
    assert.deepEqual(a.body.tags, ['prefs', 'base']);
    assert.equal(a.body.source, 'app');
    assert.ok(a.body.createdAt);
    const b = await s.api('POST', '/api/memory', { token, body: { text: 'Never ape into Solana launches older than 1h', tags: ['rules'], source: 'mcp' } });
    assert.equal(b.body.source, 'mcp');
    assert.equal((await s.api('POST', '/api/memory', { token, body: { text: '' } })).status, 400);

    const all = await s.api('GET', '/api/memory', { token });
    assert.equal(all.body.total, 2);
    const q = await s.api('GET', '/api/memory?q=memecoins', { token });
    assert.deepEqual(q.body.items.map((m) => m.id), [a.body.id]);
    const tag = await s.api('GET', '/api/memory?tag=rules', { token });
    assert.deepEqual(tag.body.items.map((m) => m.id), [b.body.id]);
    const pct = await s.api('GET', '/api/memory?q=%25', { token });
    assert.equal(pct.body.total, 0);

    const upd = await s.api('PATCH', `/api/memory/${a.body.id}`, { token, body: { text: 'Prefer Base tokens under $2M FDV' } });
    assert.equal(upd.body.text, 'Prefer Base tokens under $2M FDV');
    assert.deepEqual(upd.body.tags, ['prefs', 'base']);

    // isolation between users
    assert.equal((await s.api('GET', `/api/memory/${a.body.id}`, { token: otherToken })).status, 404);
    assert.equal((await s.api('GET', '/api/memory', { token: otherToken })).body.total, 0);

    assert.equal((await s.api('DELETE', `/api/memory/${b.body.id}`, { token })).status, 200);
    assert.equal((await s.api('GET', `/api/memory/${b.body.id}`, { token })).status, 404);
  });

  await t.test('vault versioning: save creates versions, list/get/restore', async () => {
    const d = await s.api('POST', '/api/vault', { token, body: { title: 'Thesis', content: 'v1 text' } });
    assert.equal(d.status, 201);
    assert.equal(d.body.version, 1);
    const id = d.body.id;
    const s2 = await s.api('PUT', `/api/vault/${id}`, { token, body: { content: 'v2 text' } });
    assert.equal(s2.body.version, 2);
    const s3 = await s.api('PUT', `/api/vault/${id}`, { token, body: { title: 'Thesis (final)', content: 'v3 text', note: 'final' } });
    assert.equal(s3.body.version, 3);
    // optimistic concurrency
    const conflict = await s.api('PUT', `/api/vault/${id}`, { token, body: { content: 'x', baseVersion: 1 } });
    assert.equal(conflict.status, 409);
    assert.equal(conflict.body.currentVersion, 3);

    const vers = await s.api('GET', `/api/vault/${id}/versions`, { token });
    assert.deepEqual(vers.body.versions.map((v) => v.version), [3, 2, 1]);
    assert.equal(vers.body.versions[0].note, 'final');
    assert.equal(vers.body.versions[0].content, undefined);

    const v1 = await s.api('GET', `/api/vault/${id}/versions/1`, { token });
    assert.equal(v1.body.content, 'v1 text');
    assert.equal(v1.body.title, 'Thesis');
    assert.equal((await s.api('GET', `/api/vault/${id}/versions/9`, { token })).status, 404);

    const restored = await s.api('POST', `/api/vault/${id}/restore`, { token, body: { version: 1 } });
    assert.equal(restored.body.version, 4);
    assert.equal(restored.body.content, 'v1 text');
    const cur = await s.api('GET', `/api/vault/${id}`, { token });
    assert.equal(cur.body.content, 'v1 text');
    assert.equal(cur.body.title, 'Thesis');
    assert.equal((await s.api('GET', `/api/vault/${id}/versions`, { token })).body.versions.length, 4);
    assert.match((await s.api('GET', `/api/vault/${id}/versions/4`, { token })).body.note, /restored from v1/);

    const list = await s.api('GET', '/api/vault', { token });
    assert.equal(list.body.items.length, 1);
    assert.equal((await s.api('GET', `/api/vault/${id}`, { token: otherToken })).status, 404);
    assert.equal((await s.api('DELETE', `/api/vault/${id}`, { token })).status, 200);
    assert.equal((await s.api('GET', `/api/vault/${id}`, { token })).status, 404);
  });

  await t.test('agents CRUD + notes', async () => {
    const c = await s.api('POST', '/api/agents', { token, body: { name: 'Base scout', goal: 'Find new Base pools', schedule: 'every 1h' } });
    assert.equal(c.status, 201, c.text);
    assert.equal(c.body.status, 'active');
    assert.equal(c.body.canMoveFunds, false);
    const id = c.body.id;
    assert.equal((await s.api('POST', '/api/agents', { token, body: { name: 'x', status: 'running-wild' } })).status, 400);
    const n = await s.api('POST', `/api/agents/${id}/notes`, { token, body: { text: 'Pools < 5 min old are usually rugs', kind: 'learning' } });
    assert.equal(n.status, 201);
    const p = await s.api('PATCH', `/api/agents/${id}`, { token, body: { status: 'paused', schedule: null } });
    assert.equal(p.body.status, 'paused');
    assert.equal(p.body.schedule, null);
    const g = await s.api('GET', `/api/agents/${id}`, { token });
    assert.equal(g.body.notes.length, 1);
    assert.equal(g.body.notes[0].kind, 'learning');
    assert.equal((await s.api('GET', '/api/agents', { token })).body.items.length, 1);
    assert.equal((await s.api('GET', `/api/agents/${id}`, { token: otherToken })).status, 404);
    assert.equal((await s.api('DELETE', `/api/agents/${id}`, { token })).status, 200);
    assert.equal((await s.api('GET', '/api/agents', { token })).body.items.length, 0);
  });

  await t.test('api keys: format, shown once, hashed, authenticate, 8-key cap, revoke', async () => {
    const created = [];
    for (let i = 0; i < 8; i++) {
      const r = await s.api('POST', '/api/keys', { token, body: { name: `k${i}` } });
      assert.equal(r.status, 201, r.text);
      assert.match(r.body.key, /^wren_sk_[0-9A-Za-z]{32}$/);
      assert.equal(r.body.last4, r.body.key.slice(-4));
      created.push(r.body);
    }
    const ninth = await s.api('POST', '/api/keys', { token, body: {} });
    assert.equal(ninth.status, 409);
    assert.equal(ninth.body.error, 'key_limit');

    const list = await s.api('GET', '/api/keys', { token });
    assert.equal(list.body.items.length, 8);
    assert.ok(!JSON.stringify(list.body).includes(created[0].key));
    assert.ok(list.body.items.every((k) => k.prefix.startsWith('wren_sk_') && k.last4.length === 4));

    // only SHA-256 hashes are stored
    const rows = s.db.prepare('SELECT * FROM api_keys').all();
    assert.ok(rows.every((r) => /^[0-9a-f]{64}$/.test(r.key_hash)));
    assert.ok(!JSON.stringify(rows).includes(created[0].key));

    // a key authenticates the same API as the account
    const key = created[0].key;
    const me = await s.api('GET', '/api/me', { token: key });
    assert.equal(me.status, 200);
    assert.equal(me.body.auth.kind, 'api_key');
    const mem = await s.api('POST', '/api/memory', { token: key, body: { text: 'from the MCP' } });
    assert.equal(mem.status, 201);
    assert.equal(mem.body.source, 'mcp');
    assert.ok((await s.api('GET', '/api/keys', { token })).body.items.find((k) => k.id === created[0].id).lastUsedAt);
    // keys cannot manage keys
    assert.equal((await s.api('POST', '/api/keys', { token: key, body: {} })).status, 403);

    // revoke frees a slot and kills the key
    assert.equal((await s.api('DELETE', `/api/keys/${created[0].id}`, { token })).status, 200);
    assert.equal((await s.api('GET', '/api/me', { token: key })).status, 401);
    assert.equal((await s.api('DELETE', `/api/keys/${created[0].id}`, { token })).status, 404);
    assert.equal((await s.api('POST', '/api/keys', { token, body: {} })).status, 201);
    assert.equal((await s.api('POST', '/api/keys', { token, body: {} })).status, 409);
    assert.equal((await s.api('GET', '/api/me', { token: 'wren_sk_' + 'A'.repeat(32) })).status, 401);
  });
});
