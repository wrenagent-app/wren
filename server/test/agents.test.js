import test from 'node:test';
import assert from 'node:assert/strict';
import { startServer, signIn, mockFetch } from './helpers.js';
import { parseSchedule } from '../src/services/agents.js';

const H = 3600_000;

test('parseSchedule understands common schedules and refuses the rest', () => {
  assert.equal(parseSchedule('hourly'), H);
  assert.equal(parseSchedule('Every 6h'), 6 * H);
  assert.equal(parseSchedule('every 12 hours'), 12 * H);
  assert.equal(parseSchedule('daily'), 24 * H);
  assert.equal(parseSchedule('every 2 days'), 48 * H);
  assert.equal(parseSchedule('weekly'), 168 * H);
  for (const bad of ['', 'every 30m', 'every 0h', 'every 200h', 'sometimes', 'every 9 days', null]) assert.equal(parseSchedule(bad), null, String(bad));
});

function fakeClient(calls) {
  return () => ({ messages: { create: async (params) => {
    calls.push(structuredClone(params));
    if (calls.length % 2 === 1) return { stop_reason: 'tool_use', content: [{ type: 'tool_use', id: 'tu_' + calls.length, name: 'newest_tokens', input: { chain: 'ely' } }] };
    return { stop_reason: 'end_turn', content: [{ type: 'text', text: 'Checked Elysium: one new launch, HONK.' }] };
  } } });
}

test('agents: schedule is validated, run now writes a run note and counts toward the daily allowance', async (t) => {
  const calls = [];
  const s = await startServer({ ANTHROPIC_API_KEY: 'sk-ant-test-not-real', WREN_CHAT_PER_DAY: '2' }, { anthropicFactory: fakeClient(calls) });
  const net = mockFetch((url) => (url.includes('api.montramarkets.xyz/api/tokens?sort=new') ? { tokens: [{ address: '0xabc', name: 'honk', symbol: 'HONK', priceUsd: 0.1 }] } : undefined));
  t.after(() => { net.restore(); return s.close(); });
  const { token } = await signIn(s.api);

  const bad = await s.api('POST', '/api/agents', { token, body: { name: 'x', schedule: 'whenever' } });
  assert.equal(bad.status, 400);
  assert.match(bad.body.message, /hourly/);

  const a = await s.api('POST', '/api/agents', { token, body: { name: 'Elysium scout', goal: 'Watch new Elysium launches', schedule: 'every 6h' } });
  assert.equal(a.status, 201);
  assert.equal(a.body.scheduleIntervalMs, 6 * H);
  assert.ok(a.body.nextRunAt);

  const run = await s.api('POST', `/api/agents/${a.body.id}/run`, { token });
  assert.equal(run.status, 200);
  assert.equal(run.body.status, 'ok');
  assert.match(run.body.text, /HONK/);
  assert.equal(run.body.agent.lastRunStatus, 'ok');
  assert.equal(calls.length, 2, 'one tool round, then the report');
  assert.match(calls[0].messages[0].content, /Watch new Elysium launches/);
  assert.ok(calls[0].tools.every((tool) => ['get_token', 'newest_tokens'].includes(tool.name)), 'read-only tools only');

  const notes = await s.api('GET', `/api/agents/${a.body.id}/notes`, { token });
  assert.equal(notes.body.items[0].kind, 'run');

  const me = await s.api('GET', '/api/me', { token });
  assert.equal(me.body.usage.aiUsedToday, 1);
  assert.equal(me.body.usage.aiPerDay, 2);

  // scheduler: the agent ran just now, so nothing is due
  assert.equal(await s.agentRunner.tick(), 0);
  // a never-run agent with a schedule is due; the second run uses the last unit of the allowance
  const b = await s.api('POST', '/api/agents', { token, body: { name: 'b', goal: 'g', schedule: 'daily' } });
  assert.equal(await s.agentRunner.tick(), 1);
  // allowance used up: a manual run is refused with 429 and leaves a skipped note
  const over = await s.api('POST', `/api/agents/${b.body.id}/run`, { token });
  assert.equal(over.status, 429);
  // paused agents and agents without a schedule are never due
  await s.api('PATCH', `/api/agents/${a.body.id}`, { token, body: { status: 'paused' } });
  await s.api('POST', '/api/agents', { token, body: { name: 'c' } });
  assert.equal(s.agentRunner.due().length, 0);
});

test('agents: run now is 503 without the AI and health reports it', async (t) => {
  const s = await startServer({ ANTHROPIC_API_KEY: '' });
  t.after(() => s.close());
  const { token } = await signIn(s.api);
  const a = await s.api('POST', '/api/agents', { token, body: { name: 'x', schedule: 'daily' } });
  assert.equal(a.body.nextRunAt, null);
  assert.equal((await s.api('POST', `/api/agents/${a.body.id}/run`, { token })).status, 503);
  assert.equal((await s.api('GET', '/api/health')).body.agentRuns, false);
  assert.equal(await s.agentRunner.tick(), 0);
});
