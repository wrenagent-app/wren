// Outbound HTTP helpers. Always resolve globalThis.fetch at call time so tests can mock it.
export class UpstreamError extends Error {
  constructor(message, status) { super(message); this.status = status; }
}

export async function fetchJson(url, { method = 'GET', body, headers = {}, timeoutMs = 10000 } = {}) {
  const res = await globalThis.fetch(url, {
    method,
    headers: { accept: 'application/json', 'user-agent': 'wren-server/0.1', ...(body ? { 'content-type': 'application/json' } : {}), ...headers },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(timeoutMs),
  });
  const text = await res.text();
  let json;
  try { json = text ? JSON.parse(text) : null; } catch { json = null; }
  if (!res.ok) throw new UpstreamError(`${new URL(url).host} responded ${res.status}${json?.error ? `: ${typeof json.error === 'string' ? json.error : JSON.stringify(json.error)}` : json?.message ? `: ${json.message}` : ''}`, res.status);
  if (json === null) throw new UpstreamError(`${new URL(url).host} returned non-JSON`, 502);
  return json;
}

let rpcId = 1;
export async function jsonRpc(url, method, params = [], { timeoutMs = 10000 } = {}) {
  const j = await fetchJson(url, { method: 'POST', body: { jsonrpc: '2.0', id: rpcId++, method, params }, timeoutMs });
  if (j.error) {
    const e = new UpstreamError(`RPC ${method} error: ${j.error.message || JSON.stringify(j.error)}`, 502);
    e.rpcRejected = true; // the node answered and refused; distinct from a timeout or network error
    throw e;
  }
  return j.result;
}
