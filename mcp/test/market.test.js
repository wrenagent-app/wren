import test from 'node:test';
import assert from 'node:assert/strict';
import { checkToken, checkAddress, newestTokens } from '../src/market.js';

const real = globalThis.fetch;
function mock(routes) {
  globalThis.fetch = async (url) => {
    const u = String(url);
    for (const [pre, body] of routes) if (u.startsWith(pre)) return new Response(JSON.stringify(body), { status: 200 });
    throw new Error('unmocked ' + u);
  };
}
test.afterEach(() => { globalThis.fetch = real; });

const A = '0x1111111111111111111111111111111111111111';

test('rejects addresses that do not fit the chain', () => {
  assert.throws(() => checkAddress('base', 'abc'), /not a valid Base/);
  assert.throws(() => checkAddress('sol', A), /not a valid Solana/);
  assert.equal(checkAddress('sol', 'So11111111111111111111111111111111111111112'), 'So11111111111111111111111111111111111111112');
});

test('check_token on Base flags a honeypot from GoPlus and honeypot.is', async () => {
  mock([
    ['https://api.gopluslabs.io/api/v1/token_security/8453', { code: 1, result: { [A]: { is_honeypot: '1', sell_tax: '0.99', is_open_source: '1' } } }],
    ['https://api.honeypot.is/v2/IsHoneypot', { simulationSuccess: true, honeypotResult: { isHoneypot: true }, summary: { risk: 'honeypot' } }],
  ]);
  const r = await checkToken({ chain: 'base', address: A });
  assert.equal(r.verdict, 'risky');
  assert.ok(r.reasons.some((x) => /honeypot/.test(x)));
  assert.ok(r.reasons.some((x) => /sell tax 99/.test(x)));
});

test('check_token says no_flags only when a source answered', async () => {
  mock([
    ['https://api.gopluslabs.io/api/v1/token_security/4663', { code: 1, result: { [A]: { is_honeypot: '0', sell_tax: '0', is_open_source: '1' } } }],
  ]);
  const r = await checkToken({ chain: 'rh', address: A });
  assert.equal(r.verdict, 'no_flags');
  assert.match(r.disclaimer, /not a guarantee/);
});

test('check_token on a chain without a screening API says so', async () => {
  const r = await checkToken({ chain: 'hyp', address: A });
  assert.equal(r.verdict, 'unknown');
  assert.match(r.note, /wrenagent\.app/);
});

test('newest_tokens maps GeckoTerminal pools', async () => {
  mock([['https://api.geckoterminal.com/api/v2/networks/base/new_pools', { data: [{ attributes: { address: '0xpool', name: 'X / WETH', reserve_in_usd: '1000', volume_usd: { h24: '50' } }, relationships: { base_token: { data: { id: `base_${A}` } } } }] }]]);
  const r = await newestTokens({ chain: 'base', limit: 5 });
  assert.equal(r.pools[0].token, A);
  assert.equal(r.pools[0].liquidity_usd, '1000');
});

test('check_token: authorities still held give caution, not risky', async () => {
  const M = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v';
  mock([['https://api.gopluslabs.io/api/v1/solana/token_security', { code: 1, result: { [M]: { mintable: { status: '1' }, freezable: { status: '1' }, non_transferable: '0' } } }]]);
  const r = await checkToken({ chain: 'sol', address: M });
  assert.equal(r.verdict, 'caution');
  assert.deepEqual(r.reasons, []);
  assert.equal(r.cautions.length, 2);
});
