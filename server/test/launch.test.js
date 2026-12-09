import test from 'node:test';
import assert from 'node:assert/strict';
import { startServer, mockFetch } from './helpers.js';
import { PIN_KINDS } from '../src/routes/launch.js';

const SIGNED = 'https://uploads.pinata.cloud/v3/files/signed-abc?sig=1';

test('launch pin is off without a Pinata key', async (t) => {
  const s = await startServer();
  t.after(() => s.close());
  const info = await s.api('GET', '/api/launch/pin');
  assert.equal(info.status, 200);
  assert.equal(info.body.enabled, false);
  assert.equal(info.body.kinds.image.maxBytes, PIN_KINDS.image.maxBytes);
  const r = await s.api('POST', '/api/launch/pin', { body: { kind: 'image' } });
  assert.equal(r.status, 503);
  assert.equal(r.body.error, 'pin_off');
});

test('launch pin hands out a one-time Pinata link per kind, without a session', async (t) => {
  const m = mockFetch((url, init, body) => {
    if (url === 'https://uploads.pinata.cloud/v3/files/sign') {
      assert.equal(init.headers.authorization, 'Bearer jwt-test');
      return { data: SIGNED + '&k=' + body.allow_mime_types.length };
    }
  });
  const s = await startServer({ PINATA_JWT: ' jwt-test\n' });
  t.after(() => { m.restore(); return s.close(); });

  assert.equal((await s.api('GET', '/api/launch/pin')).body.enabled, true);
  const img = await s.api('POST', '/api/launch/pin', { body: { kind: 'image' } });
  assert.equal(img.status, 200);
  assert.equal(img.body.url, SIGNED + '&k=4');
  assert.equal(img.headers.get('cache-control'), 'no-store');
  const sent = m.calls[0].body;
  assert.equal(sent.network, 'public');
  assert.equal(sent.expires, 60);
  assert.equal(sent.max_file_size, 4 * 1024 * 1024);
  assert.ok(Math.abs(sent.date - Date.now() / 1000) < 5);
  assert.deepEqual(sent.allow_mime_types, ['image/png', 'image/jpeg', 'image/gif', 'image/webp']);

  const meta = await s.api('POST', '/api/launch/pin', { body: { kind: 'metadata' } });
  assert.equal(meta.status, 200);
  assert.equal(m.calls[1].body.max_file_size, 16 * 1024);
  assert.deepEqual(m.calls[1].body.allow_mime_types, ['application/json']);

  for (const kind of [undefined, 'video', '__proto__', 'constructor']) {
    const r = await s.api('POST', '/api/launch/pin', { body: { kind } });
    assert.equal(r.status, 400, String(kind));
  }
  assert.equal(m.calls.length, 2, 'bad kinds never reach Pinata');
});

test('launch pin: Pinata errors give 502, never the key', async (t) => {
  const m = mockFetch((url) => (url.includes('pinata') ? new Response('{"error":"unauthorized"}', { status: 401 }) : undefined));
  const s = await startServer({ PINATA_JWT: 'jwt-secret-value' });
  t.after(() => { m.restore(); return s.close(); });
  const r = await s.api('POST', '/api/launch/pin', { body: { kind: 'image' } });
  assert.equal(r.status, 502);
  assert.equal(r.body.error, 'pin_unavailable');
  assert.ok(!r.text.includes('jwt-secret-value'));
});

test('launch pin: per-IP rate limit and daily cap', async (t) => {
  const m = mockFetch((url) => (url.includes('pinata') ? { data: SIGNED } : undefined));
  const s = await startServer({ PINATA_JWT: 'jwt', WREN_RL_PIN_PER_MIN: '3', WREN_PIN_PER_DAY: '2' });
  t.after(() => { m.restore(); return s.close(); });
  const codes = [];
  for (let i = 0; i < 4; i++) codes.push((await s.api('POST', '/api/launch/pin', { body: { kind: 'metadata' } })).status);
  assert.deepEqual(codes, [200, 200, 429, 429]);
  const r = await s.api('POST', '/api/launch/pin', { body: { kind: 'metadata' } });
  assert.equal(r.status, 429);
  assert.equal(m.calls.length, 2, 'the daily cap stops calls to Pinata');
});
