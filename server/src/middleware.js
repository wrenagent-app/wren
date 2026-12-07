import { HttpError } from './lib/errors.js';

export function authMiddleware({ auth, cfg }) {
  return function authenticate(req, res, next) {
    req.auth = null;
    const h = req.get('authorization');
    if (h) {
      const m = /^Bearer\s+(\S+)$/i.exec(h);
      if (!m) return next(new HttpError(401, 'unauthorized', 'malformed Authorization header'));
      const tok = m[1];
      if (tok.startsWith('wren_sk_')) {
        const u = auth.apiKeyUser(tok);
        if (!u) return next(new HttpError(401, 'unauthorized', 'invalid or revoked API key'));
        const use = auth.useKey(u.keyId, u.dailyLimit);
        res.set('x-wren-key-used-today', String(use.used));
        if (use.limit) res.set('x-wren-key-daily-limit', String(use.limit));
        if (!use.ok) return next(new HttpError(429, 'key_daily_limit', `this API key reached its daily limit of ${use.limit} requests; it resets at 00:00 UTC, or raise the limit in Settings`));
        req.auth = { ...u, kind: 'api_key', via: 'bearer' };
      } else {
        const u = auth.sessionUser(tok);
        if (!u) return next(new HttpError(401, 'unauthorized', 'invalid or expired session'));
        req.auth = { ...u, kind: 'session', via: 'bearer', token: tok };
      }
      return next();
    }
    const cookieTok = req.cookies?.[cfg.cookieName];
    if (cookieTok) {
      // Cookies are only honoured from known origins (or no Origin, e.g. same-origin GETs).
      // file:// pages (Origin: null) must use the bearer token instead; this blocks CSRF from sandboxed frames.
      const origin = req.get('origin');
      if (origin && !cfg.frontendOrigins.includes(origin)) return next();
      const u = auth.sessionUser(cookieTok);
      if (u) req.auth = { ...u, kind: 'session', via: 'cookie', token: cookieTok };
    }
    next();
  };
}

export function requireAuth(req, _res, next) {
  if (!req.auth) return next(new HttpError(401, 'unauthorized', 'sign in required (session cookie, session bearer token, or API key)'));
  next();
}

export function requireSession(req, _res, next) {
  if (!req.auth) return next(new HttpError(401, 'unauthorized', 'sign in required'));
  if (req.auth.kind !== 'session') return next(new HttpError(403, 'session_required', 'this endpoint requires a wallet sign-in session, not an API key'));
  next();
}

/** Reject non-JSON bodies on writes (blocks HTML-form CSRF and keeps parsing predictable). */
export function requireJson(req, _res, next) {
  if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) {
    const len = Number(req.get('content-length') || 0);
    const chunked = !!req.get('transfer-encoding');
    if ((len > 0 || chunked) && !req.is('application/json')) return next(new HttpError(415, 'unsupported_media_type', 'send JSON with Content-Type: application/json'));
  }
  next();
}
