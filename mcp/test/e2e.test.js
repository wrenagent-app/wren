// End to end: a real Wren server (in-memory DB) and the real wren-mcp binary over stdio.
// Needs ../server dependencies installed (npm ci in server/).
import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { startServer, signIn } from '../../server/test/helpers.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const BIN = path.join(here, '..', 'bin', 'wren-mcp.js');
const parse = (r) => JSON.parse(r.content[0].text);

async function connect(env) {
  const client = new Client({ name: 'wren-test', version: '0' });
  await client.connect(new StdioClientTransport({ command: process.execPath, args: [BIN], env: { ...process.env, WREN_HOME: path.join(here, '.tmp-home'), ...env } }));
  return client;
}

test('lists every tool with annotations', async (t) => {
  const client = await connect({ WREN_API_KEY: '' });
  t.after(() => client.close());
  const { tools } = await client.listTools();
  const names = tools.map((x) => x.name).sort();
  assert.deepEqual(names, ['agent_create', 'agent_list', 'agent_note', 'agent_notes', 'check_token', 'get_token', 'memory_add', 'memory_delete', 'memory_search', 'newest_tokens', 'vault_get', 'vault_list', 'vault_save', 'vault_versions', 'whoami']);
  assert.equal(tools.find((x) => x.name === 'check_token').annotations.readOnlyHint, true);
});

test('account tools without a key explain how to get one', async (t) => {
  const client = await connect({ WREN_API_KEY: '' });
  t.after(() => client.close());
  const r = await client.callTool({ name: 'memory_search', arguments: {} });
  assert.equal(r.isError, true);
  assert.match(r.content[0].text, /wren login/);
});

test('memory, vault and agents act on the account behind the API key', async (t) => {
  const s = await startServer();
  t.after(() => s.close());
  const { token, wallet } = await signIn(s.api);
  const key = await s.api('POST', '/api/keys', { token, body: { name: 'mcp test' } });
  assert.equal(key.status, 201);
  const client = await connect({ WREN_API_URL: s.base + '/api', WREN_API_KEY: key.body.key });
  t.after(() => client.close());

  const me = parse(await client.callTool({ name: 'whoami', arguments: {} }));
  assert.equal(me.user.address.toLowerCase(), wallet.address.toLowerCase());
  assert.equal(me.auth.kind, 'api_key');

  const m = parse(await client.callTool({ name: 'memory_add', arguments: { text: 'Prefers Base over Solana', tags: ['prefs'] } }));
  const found = parse(await client.callTool({ name: 'memory_search', arguments: { query: 'Base' } }));
  assert.equal(found.total, 1);
  assert.equal(found.items[0].id, m.id);
  const app = await s.api('GET', '/api/memory', { token });
  assert.equal(app.body.items[0].text, 'Prefers Base over Solana', 'the app sees what the MCP saved');

  const doc = parse(await client.callTool({ name: 'vault_save', arguments: { title: 'Thesis', content: 'v1' } }));
  const doc2 = parse(await client.callTool({ name: 'vault_save', arguments: { id: doc.id, content: 'v2', note: 'update' } }));
  assert.equal(doc2.version, 2);
  const versions = parse(await client.callTool({ name: 'vault_versions', arguments: { id: doc.id } }));
  assert.equal(versions.versions.length, 2);
  assert.equal(versions.versions[0].source, 'mcp');

  const agent = parse(await client.callTool({ name: 'agent_create', arguments: { name: 'Watcher', goal: 'Watch new Base pools' } }));
  await client.callTool({ name: 'agent_note', arguments: { id: agent.id, text: 'first run', kind: 'run' } });
  const notes = parse(await client.callTool({ name: 'agent_notes', arguments: { id: agent.id } }));
  assert.equal(notes.items[0].text, 'first run');

  const del = await client.callTool({ name: 'memory_delete', arguments: { id: m.id } });
  assert.notEqual(del.isError, true);
});
