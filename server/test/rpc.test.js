import test from 'node:test';
import assert from 'node:assert/strict';
import { startServer, mockFetch, ORIGIN } from './helpers.js';

const RH = 'https://rpc.mainnet.chain.robinhood.com';

test('Robinhood Chain relay forwards allowed methods and answers under the caller\'s ids', async (t) => {
  const s = await startServer();
  const m = mockFetch((url, _init, body) => {
    if (url !== RH) return undefined;
    // answer out of order, as a batch may
    return body.map((q) => ({ jsonrpc: '2.0', id: q.id, result: q.method === 'eth_chainId' ? '0x1237' : '0x10' })).reverse();
  });
  t.after(async () => { m.restore(); await s.close(); });

  const one = await s.api('POST', '/api/rpc/rh', { body: { jsonrpc: '2.0', id: 7, method: 'eth_chainId', params: [] }, headers: { origin: ORIGIN } });
  assert.equal(one.status, 200);
  assert.deepEqual(one.body, { jsonrpc: '2.0', id: 7, result: '0x1237' });
  assert.equal(one.headers.get('access-control-allow-origin'), ORIGIN, 'the app origin may read it');

  // a batch with repeated ids and one method that is not relayed
  const many = await s.api('POST', '/api/rpc/rh', { body: [
    { jsonrpc: '2.0', id: 1, method: 'eth_blockNumber', params: [] },
    { jsonrpc: '2.0', id: 1, method: 'eth_getLogs', params: [{}] },
    { jsonrpc: '2.0', id: 1, method: 'eth_chainId' },
  ] });
  assert.equal(many.status, 200);
  assert.deepEqual(many.body, [
    { jsonrpc: '2.0', id: 1, result: '0x10' },
    { jsonrpc: '2.0', id: 1, error: { code: -32601, message: 'eth_getLogs is not available through the Wren relay' } },
    { jsonrpc: '2.0', id: 1, result: '0x1237' },
  ]);
  const sent = m.calls.at(-1).body;
  assert.deepEqual(sent.map((q) => q.method), ['eth_blockNumber', 'eth_chainId'], 'eth_getLogs never reaches the RPC');
});

test('relay refuses malformed requests and reports an unreachable RPC', async (t) => {
  const s = await startServer();
  let down = false;
  const m = mockFetch((url) => (url === RH ? (down ? new Response('bad gateway', { status: 502 }) : [{ jsonrpc: '2.0', id: 0, result: '0x1' }]) : undefined));
  t.after(async () => { m.restore(); await s.close(); });

  for (const body of [[], { method: 'eth_chainId' }, { jsonrpc: '2.0', method: 'eth_call', params: 'x' }, Array.from({ length: 21 }, (_, i) => ({ jsonrpc: '2.0', id: i, method: 'eth_chainId' }))]) {
    const r = await s.api('POST', '/api/rpc/rh', { body });
    assert.equal(r.status, 400, JSON.stringify(body).slice(0, 60));
  }
  const allBlocked = await s.api('POST', '/api/rpc/rh', { body: { jsonrpc: '2.0', id: 'a', method: 'personal_sign', params: [] } });
  assert.equal(allBlocked.body.error.code, -32601);
  assert.equal(m.calls.length, 0, 'nothing forwarded for refused methods');

  down = true;
  const r = await s.api('POST', '/api/rpc/rh', { body: { jsonrpc: '2.0', id: 1, method: 'eth_gasPrice', params: [] } });
  assert.equal(r.status, 502);
  assert.equal(r.body.error, 'upstream_unavailable');
});
