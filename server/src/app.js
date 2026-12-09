import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import { rateLimit, ipKeyGenerator } from 'express-rate-limit';
import { openDb } from './db.js';
import { createLogger } from './lib/log.js';
import { HttpError } from './lib/errors.js';
import { createWalletService } from './services/wallet.js';
import { createAuthService } from './services/auth.js';
import { authMiddleware, requireAuth, requireJson } from './middleware.js';
import { authRoutes } from './routes/auth.js';
import { dataRoutes } from './routes/data.js';
import { terminalRoutes } from './routes/terminal.js';
import { walletRoutes } from './routes/wallet.js';
import { mediaRoutes } from './routes/media.js';
import { rpcRoutes } from './routes/rpc.js';
import { launchRoutes } from './routes/launch.js';
import { createAgentRunner } from './services/agents.js';
import { createTiers } from './services/tiers.js';

export const VERSION = '0.3.0';

/**
 * Build the Express app. `deps` lets tests inject a db and a mocked Anthropic client factory.
 */
export function createApp(cfg, deps = {}) {
  const log = deps.log || createLogger(cfg.logLevel);
  const db = deps.db || openDb(cfg.dbPath);
  const wallet = createWalletService({ db, cfg, log });
  const auth = createAuthService({ db, cfg, wallet, log });
  // $WREN tiers: the balance of the sign-in wallet plus the app wallet counts
  const tiers = deps.tiers || createTiers({ db, cfg, log, fetchImpl: deps.tierFetch, addressesOf: (userId) => [db.prepare('SELECT address FROM users WHERE id = ?').get(userId)?.address, wallet.addresses(userId).evm] });
  const agentRunner = createAgentRunner({ db, cfg, log, anthropicFactory: deps.anthropicFactory, tiers });

  const app = express();
  app.disable('x-powered-by');
  if (cfg.trustProxy) app.set('trust proxy', /^\d+$/.test(String(cfg.trustProxy)) ? Number(cfg.trustProxy) : cfg.trustProxy);

  app.use(helmet({
    crossOriginResourcePolicy: { policy: 'cross-origin' },
    contentSecurityPolicy: { directives: { defaultSrc: ["'none'"], frameAncestors: ["'none'"] } },
  }));
  app.use(cors({
    origin(origin, cb) {
      if (!origin) return cb(null, false);
      if (origin === 'null') return cb(null, cfg.allowNullOrigin);
      cb(null, cfg.frontendOrigins.includes(origin));
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'],
    allowedHeaders: ['Content-Type', 'Authorization'],
    maxAge: 600,
  }));

  // request log (no query strings, no headers, no bodies)
  app.use((req, res, next) => {
    const t0 = process.hrtime.bigint();
    res.on('finish', () => log.info('http', { method: req.method, path: req.originalUrl.split('?')[0], status: res.statusCode, ms: Number((process.hrtime.bigint() - t0) / 1000000n), userId: req.auth?.userId }));
    next();
  });

  app.use(requireJson);
  app.use(express.json({ limit: '2mb' }));
  app.use(cookieParser());

  const mkLimiter = (perMin, name) => rateLimit({
    windowMs: 60_000, limit: perMin, standardHeaders: 'draft-8', legacyHeaders: false,
    keyGenerator: (req) => (req.auth?.userId ? `u:${req.auth.userId}` : `ip:${ipKeyGenerator(req.ip || '')}`),
    handler: (_req, res) => res.status(429).json({ error: 'rate_limited', message: `too many ${name} requests; slow down` }),
  });
  const limiters = {
    general: mkLimiter(cfg.rateLimit.generalPerMin, 'API'),
    auth: mkLimiter(cfg.rateLimit.authPerMin, 'auth'),
    chat: mkLimiter(cfg.rateLimit.chatPerMin, 'chat'),
    wallet: mkLimiter(cfg.rateLimit.walletPerMin, 'wallet'),
    media: mkLimiter(cfg.rateLimit.mediaPerMin, 'image'),
    rpc: mkLimiter(cfg.rateLimit.rpcPerMin, 'RPC'),
    pin: mkLimiter(cfg.rateLimit.pinPerMin, 'upload'),
  };

  const api = express.Router();
  api.get('/health', (_req, res) => res.json({
    ok: true, version: VERSION, time: new Date().toISOString(),
    ai: { configured: !!cfg.anthropicApiKey, ...(cfg.anthropicKeyProblem ? { problem: 'key_invalid_characters' } : {}), model: cfg.model, perDay: cfg.chatPerDay || null }, agentRuns: agentRunner.enabled(), tiers: tiers.enabled(), signingEnabled: cfg.enableSigning,
  }));
  // token logos: public, no session needed, its own (higher) rate limit since a list page loads dozens
  api.use(mediaRoutes({ log, limiter: limiters.media, cache: deps.ipfsCache, metaCache: deps.ipfsMetaCache }));
  // Robinhood Chain RPC relay for browsers that cannot reach the public RPC: public, fixed methods, its own limit
  api.use(rpcRoutes({ cfg, log, limiter: limiters.rpc }));
  // one-time IPFS upload links for pump.fun launches: public (a Solana wallet cannot sign in), per-IP and daily limits
  api.use(launchRoutes({ cfg, log, limiter: limiters.pin }));
  api.use(authMiddleware({ auth, cfg }));
  api.use(limiters.general);
  // the tier table is public, so the app can show it before sign-in
  api.get('/token', (_req, res) => res.json(tiers.publicInfo()));
  // plans and limits, as this server applies them (public: the Billing and API pages read it before sign-in)
  api.get('/plans', (_req, res) => res.json({
    pricing: { price: 0, currency: 'USD', paid: false, note: 'Free during the beta. There is no payment, balance or top-up.' },
    tiers: tiers.publicInfo(),
    ai: { configured: !!cfg.anthropicApiKey, perDay: cfg.chatPerDay || null, counts: ['terminal chat', 'agent runs'] },
    agentRuns: agentRunner.enabled(),
    rateLimits: { generalPerMin: cfg.rateLimit.generalPerMin, chatPerMin: cfg.rateLimit.chatPerMin, walletPerMin: cfg.rateLimit.walletPerMin, authPerMin: cfg.rateLimit.authPerMin },
    apiKeys: { max: cfg.maxApiKeys, dailyLimitMax: cfg.keyDailyLimitMax, canSign: false },
    free: ['market data and launch feeds', 'honeypot checks', 'watchlist', 'MCP market tools'],
  }));
  api.use(authRoutes({ auth, wallet, cfg, db, tiers, limiter: limiters.auth }));
  api.use(requireAuth);
  api.use(dataRoutes({ db, cfg, agentRunner, tiers, runLimiter: limiters.chat }));
  api.use(terminalRoutes({ db, cfg, log, tiers, anthropicFactory: deps.anthropicFactory, limiter: limiters.chat }));
  api.use(walletRoutes({ wallet, cfg, limiter: limiters.wallet }));
  app.use('/api', api);

  app.use((_req, _res, next) => next(new HttpError(404, 'not_found', 'no such endpoint')));
  // eslint-disable-next-line no-unused-vars
  app.use((err, req, res, _next) => {
    let status = err.status || err.statusCode || 500;
    let code = err.code || 'internal';
    let message = err.message;
    if (err.type === 'entity.parse.failed') { status = 400; code = 'bad_json'; message = 'request body is not valid JSON'; }
    else if (err.type === 'entity.too.large') { status = 413; code = 'too_large'; message = 'request body too large'; }
    else if (!(err instanceof HttpError) && status >= 500) {
      log.error('unhandled', { path: req.path, error: err.message, stack: cfg.production ? undefined : err.stack });
      message = 'internal server error';
      code = 'internal';
    }
    if (typeof code !== 'string') code = 'error';
    if (res.headersSent) return res.end();
    res.status(status).json({ error: code, message, ...(err.extra || {}) });
  });

  return { app, db, log, wallet, auth, agentRunner, tiers };
}
