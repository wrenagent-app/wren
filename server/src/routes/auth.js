import { Router } from 'express';

export function authRoutes({ auth, wallet, cfg, db, tiers, limiter }) {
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

  // AI messages used today (Terminal chat and agent runs share one daily allowance, UTC day)
  const usage = (userId, perDay = cfg.chatPerDay) => {
    const day = new Date().toISOString().slice(0, 10);
    const used = db ? db.prepare('SELECT count FROM chat_usage WHERE user_id = ? AND day = ?').get(userId, day)?.count || 0 : 0;
    const recent = db ? db.prepare('SELECT day, count FROM chat_usage WHERE user_id = ? ORDER BY day DESC LIMIT 30').all(userId) : [];
    return { day, aiUsedToday: used, aiPerDay: perDay || null, resetsAt: `${day}T23:59:59Z`, recent };
  };
  r.get('/me', async (req, res) => {
    if (!req.auth) return res.status(401).json({ error: 'unauthorized', message: 'not signed in' });
    const a = wallet.addresses(req.auth.userId);
    const t = tiers ? await tiers.forUser(req.auth.userId) : null;
    res.json({
      user: { id: req.auth.userId, address: req.auth.address },
      auth: { kind: req.auth.kind, via: req.auth.via },
      wallet: { base: a.evm, rh: a.evm, sol: a.sol },
      signingEnabled: cfg.enableSigning,
      usage: usage(req.auth.userId, t ? t.tier.aiPerDay : cfg.chatPerDay),
      tier: t ? { enabled: t.enabled, current: t.tier, next: t.next, balance: t.balance } : null,
    });
  });
  return r;
}
