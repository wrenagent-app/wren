#!/usr/bin/env node
import readline from 'node:readline';
import { VERSION, PKG, DEFAULT_API, loadConfig, readFileConfig, writeFileConfig, configFile } from '../src/config.js';
import { accountClient } from '../src/api.js';
import { install, ENTRY } from '../src/install.js';

const [cmd = 'help', ...rest] = process.argv.slice(2);
const flag = (name) => { const i = rest.indexOf(`--${name}`); return i >= 0 ? rest[i + 1] : undefined; };
const run = `npx -y -p ${PKG}@${VERSION}`;

function ask(question) {
  return new Promise((resolve) => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true });
    rl.stdoutMuted = false;
    rl._writeToOutput = function (s) { if (!rl.stdoutMuted || s.includes(question)) rl.output.write(s); };
    rl.question(question, (a) => { rl.close(); process.stdout.write('\n'); resolve(a.trim()); });
    rl.stdoutMuted = true;
  });
}

async function main() {
  switch (cmd) {
    case 'install': {
      const res = install();
      for (const r of res) console.log(`${r.status === 'added' ? '✓' : '·'} ${r.name}: ${r.status}${r.status === 'added' ? ` (${r.file})` : ''}`);
      console.log(`\nClaude Code:\n  claude mcp add wren -s user -- ${ENTRY.command} ${ENTRY.args.join(' ')}`);
      console.log(`\nVS Code, Zed and other clients: add a server named "wren" that runs\n  ${ENTRY.command} ${ENTRY.args.join(' ')}`);
      console.log(`\nRestart your client. Market and honeypot tools work right away; for memory, vault and agents run:\n  ${run} wren login`);
      return;
    }
    case 'login': {
      const apiUrl = (flag('api') || loadConfig().apiUrl || DEFAULT_API).replace(/\/+$/, '');
      const apiKey = process.env.WREN_API_KEY || await ask('Paste your Wren API key (wrenagent.app → Connect MCP → API keys): ');
      if (!/^wren_sk_[A-Za-z0-9]{20,}$/.test(apiKey)) throw new Error('That does not look like a Wren API key (it starts with wren_sk_).');
      const me = await accountClient({ apiUrl, apiKey }).me();
      const file = writeFileConfig({ ...readFileConfig(), apiUrl, apiKey });
      console.log(`Signed in as ${me?.user?.address || me?.address || 'your Wren account'}. Saved to ${file}`);
      return;
    }
    case 'logout': {
      const { apiKey, ...restCfg } = readFileConfig();
      writeFileConfig(restCfg);
      console.log(apiKey ? `Removed the API key from ${configFile()}` : 'No saved API key.');
      return;
    }
    case 'status': {
      const cfg = loadConfig();
      console.log(`${PKG} ${VERSION}\nServer: ${cfg.apiUrl}`);
      if (!cfg.apiKey) { console.log(`Account: not signed in (run: ${run} wren login)`); return; }
      try { const me = await accountClient(cfg).me(); console.log(`Account: ${me?.user?.address || me?.address || 'signed in'}`); }
      catch (e) { console.log(`Account: key rejected or server unreachable (${e.message})`); process.exitCode = 1; }
      return;
    }
    case 'version': case '--version': case '-v':
      console.log(VERSION); return;
    default:
      console.log(`Wren MCP ${VERSION}

Usage: ${run} wren <command>

  install   Add Wren to Claude Desktop, Cursor and Windsurf (prints the Claude Code command)
  login     Save an API key so memory, vault and agent tools act as your account
  logout    Remove the saved API key
  status    Show the server and the signed-in account
  version   Print the version

The MCP server itself runs as: ${run} wren-mcp
Docs: https://wrenagent.app/docs.html`);
  }
}

main().catch((e) => { console.error(`wren: ${e.message}`); process.exit(1); });
