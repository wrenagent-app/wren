// Adds Wren to the MCP config of desktop clients that are installed on this machine.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { PKG, VERSION } from './config.js';

export const ENTRY = { command: 'npx', args: ['-y', '-p', `${PKG}@${VERSION}`, 'wren-mcp'] };

export function clientPaths({ home = os.homedir(), platform = process.platform, env = process.env } = {}) {
  const appData = env.APPDATA || path.join(home, 'AppData', 'Roaming');
  const claudeDir = platform === 'darwin' ? path.join(home, 'Library', 'Application Support', 'Claude')
    : platform === 'win32' ? path.join(appData, 'Claude') : path.join(home, '.config', 'Claude');
  return [
    { name: 'Claude Desktop', dir: claudeDir, file: path.join(claudeDir, 'claude_desktop_config.json') },
    { name: 'Cursor', dir: path.join(home, '.cursor'), file: path.join(home, '.cursor', 'mcp.json') },
    { name: 'Windsurf', dir: path.join(home, '.codeium', 'windsurf'), file: path.join(home, '.codeium', 'windsurf', 'mcp_config.json') },
  ];
}

/** Writes the "wren" entry into each detected client's mcpServers. Keeps every other entry and backs the file up first. */
export function install(opts = {}) {
  const results = [];
  for (const c of clientPaths(opts)) {
    if (!fs.existsSync(c.dir)) { results.push({ ...c, status: 'not found' }); continue; }
    let json = {};
    if (fs.existsSync(c.file)) {
      const raw = fs.readFileSync(c.file, 'utf8');
      try { json = raw.trim() ? JSON.parse(raw) : {}; } catch { results.push({ ...c, status: 'skipped: config is not valid JSON' }); continue; }
      fs.writeFileSync(c.file + '.bak', raw);
    }
    json.mcpServers = { ...(json.mcpServers || {}), wren: ENTRY };
    fs.writeFileSync(c.file, JSON.stringify(json, null, 2) + '\n');
    results.push({ ...c, status: 'added' });
  }
  return results;
}
