// Client for your Wren account (memory, vault, agents). Needs an API key from wrenagent.app → Connect MCP.
import { fetchJson } from './http.js';

export class NoKeyError extends Error {
  constructor() {
    super('No Wren API key. Create one at https://wrenagent.app/app.html#/connect, then run `npx -y -p @wrenagent/mcp wren login` or set WREN_API_KEY.');
  }
}

export function accountClient(cfg) {
  const call = (method, p, body) => {
    if (!cfg.apiKey) throw new NoKeyError();
    return fetchJson(cfg.apiUrl + p, { method, body, headers: { authorization: `Bearer ${cfg.apiKey}` } });
  };
  const q = (o) => { const s = new URLSearchParams(Object.entries(o).filter(([, v]) => v !== undefined && v !== '')).toString(); return s ? `?${s}` : ''; };
  return {
    me: () => call('GET', '/me'),
    memoryAdd: ({ text, tags }) => call('POST', '/memory', { text, tags }),
    memorySearch: ({ query, tag, limit }) => call('GET', '/memory' + q({ q: query, tag, limit })),
    memoryDelete: ({ id }) => call('DELETE', `/memory/${encodeURIComponent(id)}`),
    vaultList: ({ query, limit }) => call('GET', '/vault' + q({ q: query, limit })),
    vaultGet: ({ id }) => call('GET', `/vault/${encodeURIComponent(id)}`),
    vaultCreate: ({ title, content }) => call('POST', '/vault', { title, content }),
    vaultUpdate: ({ id, title, content, note }) => call('PUT', `/vault/${encodeURIComponent(id)}`, { title, content, note }),
    vaultVersions: ({ id }) => call('GET', `/vault/${encodeURIComponent(id)}/versions`),
    agentList: () => call('GET', '/agents'),
    agentCreate: ({ name, goal, schedule }) => call('POST', '/agents', { name, goal, schedule }),
    agentNote: ({ id, text, kind }) => call('POST', `/agents/${encodeURIComponent(id)}/notes`, { text, kind }),
    agentNotes: ({ id }) => call('GET', `/agents/${encodeURIComponent(id)}/notes`),
  };
}
