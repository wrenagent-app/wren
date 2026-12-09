// Image and metadata uploads for the Launch page's pump.fun launches: GET and POST /api/launch/pin.
//
// pump.fun no longer accepts metadata uploads from other sites, so a Solana launch needs its own IPFS pinning.
// The Pinata key stays here. The browser asks for a one-time upload link that expires in a minute, takes one
// file of the given kind and size, and uploads straight to Pinata; the file never passes through this server.
// No session is needed (a Solana wallet cannot sign in to Wren); each IP is rate limited and the whole server
// has a daily cap, so an open endpoint cannot run up the Pinata account.
import { Router } from 'express';
import { bad, HttpError } from '../lib/errors.js';

export const PIN_KINDS = {
  image: { maxBytes: 4 * 1024 * 1024, types: ['image/png', 'image/jpeg', 'image/gif', 'image/webp'] },
  metadata: { maxBytes: 16 * 1024, types: ['application/json'] },
};
const SIGN_URL = 'https://uploads.pinata.cloud/v3/files/sign';
const EXPIRES_SEC = 60;

export function launchRoutes({ cfg, log, limiter, timeoutMs = 10000, now = () => Date.now() }) {
  const r = Router();
  const day = { key: '', count: 0 };
  const enabled = () => !!cfg.pinataJwt;

  r.get('/launch/pin', (_req, res) => res.json({
    enabled: enabled(),
    kinds: Object.fromEntries(Object.entries(PIN_KINDS).map(([k, v]) => [k, { maxBytes: v.maxBytes, types: v.types }])),
  }));

  r.post('/launch/pin', limiter, async (req, res) => {
    const kind = req.body?.kind;
    const spec = Object.hasOwn(PIN_KINDS, kind) ? PIN_KINDS[kind] : null;
    if (!spec) throw bad('kind must be "image" or "metadata"');
    if (!enabled()) throw new HttpError(503, 'pin_off', 'uploads for Solana launches are not set up on this server');
    const today = new Date(now()).toISOString().slice(0, 10);
    if (day.key !== today) { day.key = today; day.count = 0; }
    if (cfg.pinPerDay > 0 && day.count >= cfg.pinPerDay) throw new HttpError(429, 'pin_daily_limit', 'the daily upload limit for launches is reached; try again tomorrow');

    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), timeoutMs);
    let url;
    try {
      const up = await fetch(SIGN_URL, {
        method: 'POST',
        headers: { authorization: `Bearer ${cfg.pinataJwt}`, 'content-type': 'application/json', accept: 'application/json' },
        body: JSON.stringify({ network: 'public', date: Math.floor(now() / 1000), expires: EXPIRES_SEC, max_file_size: spec.maxBytes, allow_mime_types: spec.types }),
        signal: ctl.signal,
      });
      if (!up.ok) throw new Error('HTTP ' + up.status);
      url = (await up.json())?.data;
      if (typeof url !== 'string' || !url.startsWith('https://')) throw new Error('no upload link in the answer');
    } catch (e) {
      log.warn('pin sign failed', { err: e.name === 'AbortError' ? 'timeout' : e.message, kind });
      return res.status(502).json({ error: 'pin_unavailable', message: 'the IPFS upload service did not answer; try again' });
    } finally { clearTimeout(timer); }
    day.count += 1;
    res.set('cache-control', 'no-store').json({ url, kind, maxBytes: spec.maxBytes, types: spec.types, expiresInSec: EXPIRES_SEC });
  });
  return r;
}
