import test from 'node:test';
import assert from 'node:assert/strict';
import { startServer, signIn } from './helpers.js';
import { formatUnits } from '../src/services/tiers.js';

const TOKEN = '0x1111111111111111111111111111111111111111';
const STAKING = '0x2222222222222222222222222222222222222222';
const E18 = 10n ** 18n;

/** A Robinhood Chain RPC that answers decimals() and balanceOf() from a map of lowercase address -> whole tokens,
 *  and the staking contract's balanceOf() from `stakes`. */
function tokenRpc(balances, { fail = false, stakes = {} } = {}) {
  const calls = [];
  const fetchImpl = async (_url, init) => {
    const { method, params } = JSON.parse(init.body);
    calls.push(params?.[0]?.data);
    if (fail) return new Response('down', { status: 502 });
    assert.equal(method, 'eth_call');
    assert.ok(params[0].to === TOKEN || params[0].to === STAKING, params[0].to);
    const data = params[0].data;
    const book = params[0].to === STAKING ? stakes : balances;
    let v = 0n;
    if (data === '0x313ce567') v = 18n;
    else if (data.startsWith('0x70a08231')) v = BigInt(book['0x' + data.slice(-40)] || 0) * E18;
    return new Response(JSON.stringify({ jsonrpc: '2.0', id: 1, result: '0x' + v.toString(16) }), { headers: { 'content-type': 'application/json' } });
  };
  return { fetchImpl, calls };
}

test('formatUnits', () => {
  assert.equal(formatUnits(1234567n * 10n ** 16n, 18), '12345.67');
  assert.equal(formatUnits(5n * E18, 18), '5');
  assert.equal(formatUnits(0n, 18), '0');
});

test('tiers are off until WREN_TOKEN_ADDRESS is set: plain limits for everyone', async (t) => {
  const s = await startServer({ WREN_CHAT_PER_DAY: '7' });
  t.after(() => s.close());
  const h = await s.api('GET', '/api/health');
  assert.equal(h.body.tiers, false);
  const pub = await s.api('GET', '/api/token');
  assert.equal(pub.body.enabled, false);
  assert.equal(pub.body.token, null);
  const { token } = await signIn(s.api);
  const me = await s.api('GET', '/api/me', { token });
  assert.equal(me.body.tier.enabled, false);
  assert.equal(me.body.usage.aiPerDay, 7);
  // no agent cap and hourly schedules allowed
  for (let i = 0; i < 4; i++) assert.equal((await s.api('POST', '/api/agents', { token, body: { name: 'a' + i, schedule: 'hourly' } })).status, 201);
});

test('tiers: balance of the sign-in wallet picks the tier and its limits', async (t) => {
  const balances = {};
  const rpc = tokenRpc(balances);
  const s = await startServer({ WREN_TOKEN_ADDRESS: TOKEN, WREN_CHAT_PER_DAY: '50', WREN_TIER_CACHE_SEC: '0' }, { tierFetch: rpc.fetchImpl });
  t.after(() => s.close());

  const pub = await s.api('GET', '/api/token');
  assert.equal(pub.body.enabled, true);
  assert.equal(pub.body.token.address, TOKEN);
  assert.deepEqual(pub.body.tiers.map((x) => [x.id, x.min, x.aiPerDay, x.maxAgents, x.minIntervalH]),
    [['free', 0, 50, 2, 12], ['holder', 100000, 200, 10, 1], ['core', 1000000, 0, 25, 1]]);

  const { token, wallet } = await signIn(s.api);
  const addr = wallet.address.toLowerCase();

  // Free: 50 a day, 2 agents, schedules of 12 hours or more
  let me = await s.api('GET', '/api/me', { token });
  assert.equal(me.body.tier.current.id, 'free');
  assert.equal(me.body.tier.next.id, 'holder');
  assert.equal(me.body.tier.balance.amount, '0');
  assert.ok(me.body.tier.balance.addresses.includes(addr));
  assert.equal(me.body.usage.aiPerDay, 50);
  const hourly = await s.api('POST', '/api/agents', { token, body: { name: 'fast', schedule: 'hourly' } });
  assert.equal(hourly.status, 403);
  assert.equal(hourly.body.error, 'tier_schedule');
  assert.equal((await s.api('POST', '/api/agents', { token, body: { name: 'a', schedule: 'every 12h' } })).status, 201);
  assert.equal((await s.api('POST', '/api/agents', { token, body: { name: 'b' } })).status, 201);
  const third = await s.api('POST', '/api/agents', { token, body: { name: 'c' } });
  assert.equal(third.status, 403);
  assert.equal(third.body.error, 'agent_limit');
  const list = await s.api('GET', '/api/agents', { token });
  assert.equal(list.body.maxAgents, 2);
  assert.equal(list.body.minIntervalH, 12);

  // Holder: 150k tokens
  balances[addr] = 150_000;
  me = await s.api('GET', '/api/me', { token });
  assert.equal(me.body.tier.current.id, 'holder');
  assert.equal(me.body.tier.balance.amount, '150000');
  assert.equal(me.body.usage.aiPerDay, 200);
  assert.equal((await s.api('POST', '/api/agents', { token, body: { name: 'c', schedule: 'hourly' } })).status, 201);

  // Core: tokens in the app wallet count too
  const appWallet = me.body.wallet.rh.toLowerCase();
  balances[appWallet] = 900_000;
  me = await s.api('GET', '/api/me', { token });
  assert.equal(me.body.tier.current.id, 'core');
  assert.equal(me.body.tier.next, null);
  assert.equal(me.body.usage.aiPerDay, null); // no daily limit
});

test('tiers: an RPC failure counts as Free and says so, without breaking /me', async (t) => {
  const rpc = tokenRpc({}, { fail: true });
  const s = await startServer({ WREN_TOKEN_ADDRESS: TOKEN }, { tierFetch: rpc.fetchImpl });
  t.after(() => s.close());
  const { token } = await signIn(s.api);
  const me = await s.api('GET', '/api/me', { token });
  assert.equal(me.status, 200);
  assert.equal(me.body.tier.current.id, 'free');
  assert.equal(me.body.tier.balance.error, 'balance_unavailable');
});

test('tiers: a Free account hits its own daily AI limit in the terminal', async (t) => {
  const rpc = tokenRpc({});
  const s = await startServer({ WREN_TOKEN_ADDRESS: TOKEN, WREN_CHAT_PER_DAY: '1', ANTHROPIC_API_KEY: 'sk-ant-test-not-real' }, {
    tierFetch: rpc.fetchImpl,
    anthropicFactory: () => ({ messages: { stream: () => { throw new Error('should not be called'); }, create: async () => ({ stop_reason: 'end_turn', content: [{ type: 'text', text: 'ok' }] }) } }),
  });
  t.after(() => s.close());
  const { token } = await signIn(s.api);
  s.db.prepare('INSERT INTO chat_usage (user_id, day, count) VALUES ((SELECT id FROM users LIMIT 1), ?, 1)').run(new Date().toISOString().slice(0, 10));
  const r = await s.api('POST', '/api/terminal/chat', { token, body: { messages: [{ role: 'user', content: 'hi' }] } });
  assert.equal(r.status, 429);
  assert.equal(r.body.error, 'daily_limit');
  assert.match(r.body.message, /\$WREN/);
});

test('tiers: $WREN staked in the staking contract counts toward the tier', async (t) => {
  const balances = {}, stakes = {};
  const rpc = tokenRpc(balances, { stakes });
  const s = await startServer({ WREN_TOKEN_ADDRESS: TOKEN, WREN_STAKING_ADDRESS: STAKING, WREN_TIER_CACHE_SEC: '0' }, { tierFetch: rpc.fetchImpl });
  t.after(() => s.close());
  const pub = await s.api('GET', '/api/token');
  assert.equal(pub.body.staking.address, STAKING);
  const { token, wallet } = await signIn(s.api);
  const addr = wallet.address.toLowerCase();
  balances[addr] = 40_000;
  stakes[addr] = 70_000; // 40k held + 70k staked = 110k: Holder
  let me = await s.api('GET', '/api/me', { token });
  assert.equal(me.body.tier.current.id, 'holder');
  assert.equal(me.body.tier.balance.amount, '110000');
  assert.equal(me.body.tier.balance.staked, '70000');
  // everything staked, nothing in the wallet: still counts
  balances[addr] = 0;
  stakes[addr] = 1_000_000;
  me = await s.api('GET', '/api/me', { token });
  assert.equal(me.body.tier.current.id, 'core');
  assert.equal(me.body.tier.balance.staked, '1000000');
});

test('tiers: without WREN_STAKING_ADDRESS only wallet balances count', async (t) => {
  const rpc = tokenRpc({});
  const s = await startServer({ WREN_TOKEN_ADDRESS: TOKEN, WREN_TIER_CACHE_SEC: '0' }, { tierFetch: rpc.fetchImpl });
  t.after(() => s.close());
  assert.equal((await s.api('GET', '/api/token')).body.staking, null);
  const { token } = await signIn(s.api);
  const me = await s.api('GET', '/api/me', { token });
  assert.equal(me.body.tier.balance.staked, null);
  assert.ok(rpc.calls.every((d) => d === '0x313ce567' || d.startsWith('0x70a08231')));
});
