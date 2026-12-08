import test from 'node:test';
import assert from 'node:assert/strict';
import { startServer, signIn, mockFetch } from './helpers.js';

/** Minimal stand-in for the SDK's MessageStream: emits text deltas, resolves finalMessage(). */
function fakeStream(texts, message) {
  let onText = () => {};
  return {
    on(evt, cb) { if (evt === 'text') onText = cb; return this; },
    async finalMessage() { for (const t of texts) onText(t); return message; },
  };
}

function parseSse(text) {
  return text.trim().split('\n\n').map((chunk) => {
    const ev = /^event: (.*)$/m.exec(chunk)?.[1];
    const data = /^data: (.*)$/m.exec(chunk)?.[1];
    return { event: ev, data: data ? JSON.parse(data) : null };
  });
}

test('terminal chat: 503 when ANTHROPIC_API_KEY is missing', async (t) => {
  const s = await startServer({ ANTHROPIC_API_KEY: '' });
  t.after(() => s.close());
  const { token } = await signIn(s.api);
  const r = await s.api('POST', '/api/terminal/chat', { token, body: { messages: [{ role: 'user', content: 'hi' }] } });
  assert.equal(r.status, 503);
  assert.equal(r.body.error, 'ai_unavailable');
  assert.match(r.body.message, /ANTHROPIC_API_KEY/);
});

test('terminal chat streams SSE, runs read-only market tools, injects memories (mocked Anthropic client)', async (t) => {
  const calls = [];
  const factory = () => {
    const stream = (params, opts, which) => {
      calls.push({ which, params: structuredClone({ ...params, messages: params.messages }), hasSignal: !!opts?.signal });
      if (calls.length === 1) {
        return fakeStream(['Let me check. '], {
          stop_reason: 'tool_use', usage: { input_tokens: 10, output_tokens: 5 },
          content: [
            { type: 'text', text: 'Let me check. ' },
            { type: 'tool_use', id: 'tu_1', name: 'get_token', input: { chain: 'base', address: '0x4200000000000000000000000000000000000006' } },
            { type: 'tool_use', id: 'tu_2', name: 'newest_tokens', input: { chain: 'ely' } },
          ],
        });
      }
      return fakeStream(['WETH is ', '$2000.'], { stop_reason: 'end_turn', usage: { input_tokens: 20, output_tokens: 6 }, content: [{ type: 'text', text: 'WETH is $2000.' }] });
    };
    return {
      messages: { stream: (p, o) => stream(p, o, 'messages') },
      beta: { messages: { stream: (p, o) => stream(p, o, 'beta') } },
    };
  };
  const s = await startServer({ ANTHROPIC_API_KEY: 'sk-ant-test-not-real' }, { anthropicFactory: factory });
  const net = mockFetch((url) => {
    if (url.includes('/networks/base/tokens/')) return { data: { attributes: { name: 'Wrapped Ether', symbol: 'WETH', price_usd: '2000' } }, included: [] };
    if (url.includes('api.dexscreener.com/tokens/v1/base/')) return [{ dexId: 'uniswap', priceUsd: '2000.1' }];
    if (url.includes('api.montramarkets.xyz/api/tokens?sort=new')) return { tokens: [{ address: '0xabc', name: 'honk', symbol: 'HONK', priceUsd: 0.1, secretField: 'x' }] };
    return undefined;
  });
  t.after(async () => { net.restore(); await s.close(); });
  const { token } = await signIn(s.api);
  await s.api('POST', '/api/memory', { token, body: { text: 'User holds WETH on Base and prefers short answers', tags: ['weth'] } });
  await s.api('POST', '/api/memory', { token, body: { text: 'Unrelated: favourite colour is green' } });

  const res = await s.api('POST', '/api/terminal/chat', { token, body: { messages: [{ role: 'user', content: 'What is WETH trading at?' }], chain: 'base', memory: true } });
  assert.equal(res.status, 200);
  assert.match(res.headers.get('content-type'), /text\/event-stream/);
  const events = parseSse(res.text);
  const names = events.map((e) => e.event);
  assert.equal(names[0], 'meta');
  assert.equal(events[0].data.memoriesUsed, 1);
  assert.ok(names.includes('tool_use'));
  assert.equal(events.filter((e) => e.event === 'tool_result' && e.data.ok).length, 2);
  assert.equal(events.filter((e) => e.event === 'text').map((e) => e.data.text).join(''), 'Let me check. WETH is $2000.');
  const done = events.at(-1);
  assert.equal(done.event, 'done');
  assert.equal(done.data.stopReason, 'end_turn');
  assert.deepEqual(done.data.usage, { input_tokens: 30, output_tokens: 11 });

  // Request shape sent to the (mocked) Anthropic API
  assert.equal(calls.length, 2);
  const first = calls[0].params;
  assert.equal(calls[0].which, 'beta'); // claude-sonnet-5-5 → server-side refusal fallback
  assert.deepEqual(first.betas, ['server-side-fallback-2026-07-01']);
  assert.equal(first.fallbacks, 'default');
  assert.equal(first.model, 'claude-sonnet-5-5');
  assert.ok(calls[0].hasSignal);
  assert.deepEqual(first.tools.map((x) => x.name).sort(), ['get_token', 'newest_tokens']);
  assert.match(first.system, /holds WETH on Base/);
  assert.doesNotMatch(first.system, /favourite colour/);
  assert.match(first.system, /viewing Base/);
  const second = calls[1].params.messages;
  assert.equal(second.length, 3);
  assert.equal(second[2].role, 'user');
  assert.deepEqual(second[2].content.map((b) => b.tool_use_id), ['tu_1', 'tu_2']);
  assert.match(second[2].content[0].content, /Wrapped Ether/);
  assert.doesNotMatch(second[2].content[1].content, /secretField/);

  // memory=false → no memories in the system prompt
  calls.length = 0;
  const res2 = await s.api('POST', '/api/terminal/chat', { token, body: { messages: [{ role: 'user', content: 'WETH?' }] } });
  assert.equal(parseSse(res2.text)[0].data.memoriesUsed, 0);
  assert.doesNotMatch(calls[0].params.system, /holds WETH/);

  // validation
  assert.equal((await s.api('POST', '/api/terminal/chat', { token, body: { messages: [] } })).status, 400);
  assert.equal((await s.api('POST', '/api/terminal/chat', { token, body: { messages: [{ role: 'system', content: 'x' }] } })).status, 400);
  assert.equal((await s.api('POST', '/api/terminal/chat', { body: { messages: [{ role: 'user', content: 'x' }] } })).status, 401);
});

test('terminal chat: plain messages.stream when fallback is off, tool errors are reported to the model', async (t) => {
  const calls = [];
  const factory = () => ({
    messages: {
      stream: (params) => {
        calls.push(structuredClone(params));
        if (calls.length === 1) {
          return fakeStream([], { stop_reason: 'tool_use', usage: {}, content: [{ type: 'tool_use', id: 'tu_x', name: 'get_token', input: { chain: 'mars', address: '0x1' } }] });
        }
        return fakeStream(['sorry'], { stop_reason: 'end_turn', usage: {}, content: [{ type: 'text', text: 'sorry' }] });
      },
    },
    beta: { messages: { stream: () => { throw new Error('beta should not be used'); } } },
  });
  const s = await startServer({ ANTHROPIC_API_KEY: 'sk-ant-test-not-real', WREN_REFUSAL_FALLBACK: 'off' }, { anthropicFactory: factory });
  t.after(() => s.close());
  const { token } = await signIn(s.api);
  const res = await s.api('POST', '/api/terminal/chat', { token, body: { messages: [{ role: 'user', content: 'price?' }] } });
  const events = parseSse(res.text);
  assert.ok(events.find((e) => e.event === 'tool_result' && e.data.ok === false));
  const tr = calls[1].messages[2].content[0];
  assert.equal(tr.is_error, true);
  assert.equal(calls[0].betas, undefined);
  assert.equal(events.at(-1).event, 'done');
});

test('terminal chat: daily limit per user returns 429 after WREN_CHAT_PER_DAY requests', async (t) => {
  const factory = () => ({
    messages: { stream: () => fakeStream(['ok'], { stop_reason: 'end_turn', usage: { input_tokens: 1, output_tokens: 1 }, content: [{ type: 'text', text: 'ok' }] }) },
    beta: { messages: { stream: () => fakeStream(['ok'], { stop_reason: 'end_turn', usage: { input_tokens: 1, output_tokens: 1 }, content: [{ type: 'text', text: 'ok' }] }) } },
  });
  const s = await startServer({ ANTHROPIC_API_KEY: 'test-key', WREN_CHAT_PER_DAY: '2' }, { anthropicFactory: factory });
  t.after(() => s.close());
  const { token } = await signIn(s.api);
  const body = { messages: [{ role: 'user', content: 'hi' }] };
  const r1 = await s.api('POST', '/api/terminal/chat', { token, body });
  assert.equal(r1.status, 200);
  assert.equal(parseSse(r1.text)[0].data.remainingToday, 1);
  const r2 = await s.api('POST', '/api/terminal/chat', { token, body });
  assert.equal(r2.status, 200);
  const r3 = await s.api('POST', '/api/terminal/chat', { token, body });
  assert.equal(r3.status, 429);
  assert.equal(r3.body.error, 'daily_limit');
  const other = await signIn(s.api);
  const r4 = await s.api('POST', '/api/terminal/chat', { token: other.token, body });
  assert.equal(r4.status, 200);
  const h = await s.api('GET', '/api/health');
  assert.equal(h.body.ai.perDay, 2);
});

test('API key: invisible characters and quotes are removed; any other non-ASCII character turns the AI off with a clear reason', async (t) => {
  const { cleanApiKey } = await import('../src/config.js');
  assert.deepEqual(cleanApiKey(' sk-ant-api03-AbC_d-1\n'), { key: 'sk-ant-api03-AbC_d-1', problem: null });
  assert.deepEqual(cleanApiKey('"sk-ant-api03-x​"'), { key: 'sk-ant-api03-x', problem: null });
  assert.deepEqual(cleanApiKey(''), { key: '', problem: null });
  const bad = cleanApiKey('sk-ant-api03-abc…def');
  assert.equal(bad.key, '');
  assert.match(bad.problem, /not allowed in an API key/);
  assert.doesNotMatch(bad.problem, /abc|def/);

  const s = await startServer({ ANTHROPIC_API_KEY: 'sk-ant-api03-abc…def' });
  t.after(() => s.close());
  const h = await s.api('GET', '/api/health');
  assert.equal(h.body.ai.configured, false);
  assert.equal(h.body.ai.problem, 'key_invalid_characters');
  assert.doesNotMatch(JSON.stringify(h.body), /abc/);
  const { token } = await signIn(s.api);
  const r = await s.api('POST', '/api/terminal/chat', { token, body: { messages: [{ role: 'user', content: 'hi' }] } });
  assert.equal(r.status, 503);
  assert.equal(r.body.error, 'ai_key_invalid');
  assert.match(r.body.message, /Copy the full key again/);
});

test('terminal chat: an SDK error that is not an API error names its cause', async (t) => {
  const { default: Anthropic } = await import('@anthropic-ai/sdk');
  const factory = () => ({ messages: { stream: () => ({ on() { return this; }, async finalMessage() { throw new Anthropic.AnthropicError('request ended without sending any chunks'); } }) },
    beta: { messages: { stream: () => ({ on() { return this; }, async finalMessage() { throw new Anthropic.AnthropicError('request ended without sending any chunks'); } }) } } });
  const s = await startServer({ ANTHROPIC_API_KEY: 'sk-test' }, { anthropicFactory: factory });
  t.after(() => s.close());
  const { token } = await signIn(s.api);
  const r = await s.api('POST', '/api/terminal/chat', { token, body: { messages: [{ role: 'user', content: 'hi' }] }, raw: true });
  const ev = parseSse(await r.text()).find((e) => e.event === 'error');
  assert.equal(ev.data.message, 'chat failed: request ended without sending any chunks');
});
