// Settings come from the environment first, then ~/.wren/config.json (written by `wren login`).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export const VERSION = '0.1.1';
export const PKG = '@wrenagent/mcp';
export const DEFAULT_API = 'https://api.wrenagent.app/api';

export function configDir(env = process.env) {
  return env.WREN_HOME || path.join(os.homedir(), '.wren');
}
export const configFile = (env = process.env) => path.join(configDir(env), 'config.json');

export function readFileConfig(env = process.env) {
  try { return JSON.parse(fs.readFileSync(configFile(env), 'utf8')) || {}; } catch { return {}; }
}

export function writeFileConfig(data, env = process.env) {
  fs.mkdirSync(configDir(env), { recursive: true, mode: 0o700 });
  const file = configFile(env);
  fs.writeFileSync(file, JSON.stringify(data, null, 2) + '\n', { mode: 0o600 });
  try { fs.chmodSync(file, 0o600); } catch { /* not supported on this platform */ }
  return file;
}

export function loadConfig(env = process.env) {
  const f = readFileConfig(env);
  return {
    apiUrl: (env.WREN_API_URL || f.apiUrl || DEFAULT_API).replace(/\/+$/, ''),
    apiKey: env.WREN_API_KEY || f.apiKey || '',
  };
}
