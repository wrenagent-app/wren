import { Router } from 'express';

export function authRoutes({ auth, wallet, cfg, limiter }) {
  const r = Router();
  const cookieOpts = () => ({ httpOnly: true, secure: cfg.cookieSecure, sameSite: cfg.cookieSecure ? 'none' : 'lax', path: '/api' });

  r.get('/auth/nonce', limiter, (_req, res) => {
    res.set('cache-control', 'no-store').json(auth.issueNonce());
  });

  r.post('/auth/verify', limiter, (req, res) => {
    const out = auth.verify({ message: req.body?.message, signature: req.body?.signature, userAgent: req.get('user-agent') });
    res.cookie(cfg.cookieName, out.token, { ...cookieOpts(), maxAge: cfg.sessionTtlSec * 1000 });
    res.set('cache-control', 'no-store').json({
      token: out.token,
      tokenType: 'Bearer',
      expiresAt: new Date(out.expiresAt).toISOString(),
      user: out.user,
      isNew: out.isNew,
      wallet: (({ evm, sol }) => ({ base: evm, rh: evm, sol }))(wallet.addresses(out.user.id)),
    });
  });

  r.post('/auth/logout', (req, res) => {
    if (req.auth?.kind === 'session') auth.logout(req.auth.token);
    res.clearCookie(cfg.cookieName, cookieOpts());
    res.json({ ok: true });
  });

  r.get('/me', (req, res) => {
    if (!req.auth) return res.status(401).json({ error: 'unauthorized', message: 'not signed in' });
    const a = wallet.addresses(req.auth.userId);
    res.json({
      user: { id: req.auth.userId, address: req.auth.address },
      auth: { kind: req.auth.kind, via: req.auth.via },
      wallet: { base: a.evm, rh: a.evm, sol: a.sol },
      signingEnabled: cfg.enableSigning,
    });
  });
  return r;
}
