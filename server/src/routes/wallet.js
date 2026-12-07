import { Router } from 'express';
import { HttpError } from '../lib/errors.js';

export function walletRoutes({ wallet, cfg, limiter }) {
  const r = Router();

  r.get('/wallet', async (req, res) => {
    const out = await wallet.balances(req.auth.userId);
    res.json({
      ...out,
      signingEnabled: cfg.enableSigning,
      limits: wallet.limitsInfo(req.auth.userId),
      readOnlyChains: ['ely', 'hyp', 'bnb', 'eth', 'arb', 'poly', 'avax', 'op'],
      swap: { base: 'kyberswap', sol: 'jupiter', rh: 'kyberswap' },
    });
  });

  r.get('/wallet/history', (req, res) => {
    res.json({ items: wallet.history(req.auth.userId, Number(req.query.limit) || 50) });
  });

  // Gate for every signing endpoint. Order matters: the disabled check comes first.
  const signingGuard = (kind) => (req, _res, next) => {
    const userId = req.auth.userId;
    const chain = typeof req.body?.chain === 'string' ? req.body.chain : null;
    const refuse = (status, code, reason) => {
      wallet.logAttempt({ userId, kind, chain, status: 'refused', detail: { reason, code } });
      next(new HttpError(status, code, reason));
    };
    if (!cfg.enableSigning) return refuse(403, 'signing_disabled', 'Wallet signing is disabled on this server (WREN_ENABLE_SIGNING is not true).');
    if (req.auth.kind !== 'session') return refuse(403, 'session_required', 'API keys cannot move funds; sign in with your wallet in the app.');
    if (req.get('x-wren-agent-run')) return refuse(403, 'agent_run', 'Agent and scheduled runs can never move funds.');
    next();
  };

  r.post('/wallet/send/quote', limiter, signingGuard('send:quote'), async (req, res) => res.json(await wallet.quoteSend(req.auth.userId, req.body)));
  r.post('/wallet/send', limiter, signingGuard('send'), async (req, res) => res.json(await wallet.executeSend(req.auth.userId, req.body)));
  r.post('/wallet/swap/quote', limiter, signingGuard('swap:quote'), async (req, res) => res.json(await wallet.quoteSwap(req.auth.userId, req.body)));
  r.post('/wallet/swap', limiter, signingGuard('swap'), async (req, res) => res.json(await wallet.executeSwap(req.auth.userId, req.body)));
  return r;
}
