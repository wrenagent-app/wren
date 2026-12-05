import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { install, ENTRY } from '../src/install.js';

test('adds wren to detected clients, keeps other servers, skips missing ones', () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'wren-home-'));
  fs.mkdirSync(path.join(home, '.cursor'));
  fs.writeFileSync(path.join(home, '.cursor', 'mcp.json'), JSON.stringify({ mcpServers: { other: { command: 'x' } } }));
  const res = install({ home, platform: 'linux', env: {} });
  const by = Object.fromEntries(res.map((r) => [r.name, r.status]));
  assert.equal(by.Cursor, 'added');
  assert.equal(by['Claude Desktop'], 'not found');
  const cfg = JSON.parse(fs.readFileSync(path.join(home, '.cursor', 'mcp.json'), 'utf8'));
  assert.deepEqual(cfg.mcpServers.wren, ENTRY);
  assert.deepEqual(cfg.mcpServers.other, { command: 'x' });
  assert.ok(fs.existsSync(path.join(home, '.cursor', 'mcp.json.bak')));
});

test('never overwrites a config that is not valid JSON', () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'wren-home-'));
  fs.mkdirSync(path.join(home, '.cursor'));
  fs.writeFileSync(path.join(home, '.cursor', 'mcp.json'), '{ broken');
  const res = install({ home, platform: 'linux', env: {} });
  assert.match(res.find((r) => r.name === 'Cursor').status, /not valid JSON/);
  assert.equal(fs.readFileSync(path.join(home, '.cursor', 'mcp.json'), 'utf8'), '{ broken');
});
