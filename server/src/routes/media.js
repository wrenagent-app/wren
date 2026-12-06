import express from 'express';

// Token logos stored on IPFS. Public gateways rate-limit browsers (ipfs.io and dweb.link answer 429 as text,
// which the browser then blocks), so the app asks this endpoint instead: the server fetches the file once from
// a fixed list of gateways, keeps it in memory and serves it with a long cache lifetime.
// Only content addressed by a CID is fetched, only from the hosts below, and only raster images are returned.

export const GATEWAYS = ['https://gateway.pinata.cloud/ipfs/', 'https://ipfs.io/ipfs/', 'https://dweb.link/ipfs/'];
const CID = /^(Qm[1-9A-HJ-NP-Za-km-z]{44}|b[a-z2-7]{50,100})$/;
const SEG = /^[A-Za-z0-9._-]{1,80}$/;
const MAX_BYTES = 3 * 1024 * 1024;
const CACHE_BYTES = 64 * 1024 * 1024;
const MISS_TTL_MS = 10 * 60_000;

/** Image type from the first bytes. SVG and everything else is refused: only raster images are served. */
export function sniffImage(b) {
  if (b.length < 12) return null;
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return 'image/png';
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg';
  if (b[0] === 0x47 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x38) return 'image/gif';
  if (b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WEBP') return 'image/webp';
  if (b.toString('latin1', 4, 8) === 'ftyp' && /^avi[fs]$/.test(b.toString('latin1', 8, 12))) return 'image/avif';
  return null;
}

/** Parse "<cid>" or "<cid>/<file>" into a safe path, or null. */
export function ipfsPath(p) {
  const parts = String(p || '').split('/').filter(Boolean);
  if (!parts.length || parts.length > 3 || !CID.test(parts[0]) || !parts.slice(1).every((s) => SEG.test(s) && s !== '.' && s !== '..')) return null;
  return parts.join('/');
}

async function readCapped(res) {
  const len = Number(res.headers.get('content-length') || 0);
  if (len > MAX_BYTES) throw new Error('too large');
  const chunks = []; let n = 0;
  for await (const c of res.body) { n += c.length; if (n > MAX_BYTES) throw new Error('too large'); chunks.push(c); }
  return Buffer.concat(chunks.map((c) => Buffer.from(c)));
}

export function createIpfsCache({ log, timeoutMs = 8000 } = {}) {
  const hit = new Map(); let bytes = 0;      // insertion order = LRU order
  const miss = new Map(); const inflight = new Map();
  const put = (k, v) => {
    hit.set(k, v); bytes += v.body.length;
    for (const [kk, vv] of hit) { if (bytes <= CACHE_BYTES) break; hit.delete(kk); bytes -= vv.body.length; }
  };
  async function fetchOne(path) {
    for (const g of GATEWAYS) {
      try {
        const res = await globalThis.fetch(g + path, { headers: { 'user-agent': 'wren-server/0.1', accept: 'image/*' }, redirect: 'error', signal: AbortSignal.timeout(timeoutMs) });
        if (!res.ok) { res.body?.cancel?.(); continue; }
        const body = await readCapped(res);
        const type = sniffImage(body);
        if (type) return { body, type };
        return null;   // the content is the same on every gateway: not an image
      } catch (e) { log?.debug?.('ipfs gateway failed', { gateway: new URL(g).host, error: e.message }); }
    }
    return undefined;   // no gateway answered
  }
  return async function get(path) {
    const h = hit.get(path);
    if (h) { hit.delete(path); hit.set(path, h); return h; }
    const m = miss.get(path);
    if (m && Date.now() - m < MISS_TTL_MS) return null;
    if (inflight.has(path)) return inflight.get(path);
    const p = fetchOne(path).then((r) => {
      inflight.delete(path);
      if (r) { put(path, r); miss.delete(path); return r; }
      miss.set(path, Date.now()); if (miss.size > 5000) miss.delete(miss.keys().next().value);
      return null;
    });
    inflight.set(path, p);
    return p;
  };
}

export function mediaRoutes({ log, limiter, cache = createIpfsCache({ log }) }) {
  const r = express.Router();
  r.get('/ipfs/*path', limiter, async (req, res, next) => {
    try {
      const path = ipfsPath([].concat(req.params.path).join('/'));
      if (!path) return res.status(400).json({ error: 'bad_cid', message: 'expected an IPFS CID' });
      const img = await cache(path);
      if (!img) return res.set('Cache-Control', 'public, max-age=300').status(404).json({ error: 'not_found', message: 'no image at this CID' });
      res.set({ 'Content-Type': img.type, 'Cache-Control': 'public, max-age=31536000, immutable', 'X-Content-Type-Options': 'nosniff' });
      res.end(img.body);
    } catch (e) { next(e); }
  });
  return r;
}
