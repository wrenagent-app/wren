// Small fetch wrapper. globalThis.fetch is resolved at call time so tests can replace it.
export async function fetchJson(url, { method = 'GET', body, headers = {}, timeoutMs = 15000 } = {}) {
  const res = await globalThis.fetch(url, {
    method,
    headers: { accept: 'application/json', 'user-agent': 'wren-mcp/0.1', ...(body !== undefined ? { 'content-type': 'application/json' } : {}), ...headers },
    body: body !== undefined ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(timeoutMs),
  });
  const text = await res.text();
  let json = null;
  try { json = text ? JSON.parse(text) : null; } catch { /* not JSON */ }
  if (!res.ok) {
    const msg = json?.message || (typeof json?.error === 'string' ? json.error : '') || text.slice(0, 200);
    const err = new Error(`${new URL(url).host} responded ${res.status}${msg ? `: ${msg}` : ''}`);
    err.status = res.status;
    err.code = json?.error;
    throw err;
  }
  return json;
}
