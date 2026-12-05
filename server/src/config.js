// All configuration comes from environment variables. See README.md / .env.example.

function bool(v, def) {
  if (v === undefined || v === '') return def;
  return /^(1|true|yes|on)$/i.test(String(v).trim());
}
function num(v, def) {
  if (v === undefined || v === '') return def;
  const n = Number(v);
  if (!Number.isFinite(n)) throw new Error(`Invalid number in env: ${v}`);
  return n;
}
function list(v, def = []) {
  if (v === undefined || v.trim() === '') return def;
  return v.split(',').map((s) => s.trim()).filter(Boolean);
}

export function loadConfig(env = process.env) {
  const production = env.NODE_ENV === 'production';
  const frontendOrigins = list(env.WREN_FRONTEND_ORIGIN, ['http://localhost:5173', 'http://127.0.0.1:5173']);
  const cfg = {
    env: env.NODE_ENV || 'development',
    production,
    port: num(env.PORT, 8787),
    host: env.HOST || '127.0.0.1',
    trustProxy: env.WREN_TRUST_PROXY ?? (production ? '1' : ''),
    dbPath: env.WREN_DB || './data/wren.db',
    frontendOrigins,
    allowNullOrigin: bool(env.WREN_ALLOW_NULL_ORIGIN, true),
    // SIWE: domains accepted in the signed message. Defaults to the hosts of the frontend origins.
    siweDomains: list(env.WREN_SIWE_DOMAINS, frontendOrigins.map((o) => { try { return new URL(o).host; } catch { return o; } })),
    siweNonceTtlSec: num(env.WREN_NONCE_TTL_SEC, 600),
    sessionTtlSec: num(env.WREN_SESSION_TTL_SEC, 7 * 24 * 3600),
    cookieSecure: bool(env.WREN_COOKIE_SECURE, production),
    cookieName: env.WREN_COOKIE_NAME || 'wren_session',
    masterKeyHex: env.WREN_MASTER_KEY || '',
    anthropicApiKey: env.ANTHROPIC_API_KEY || '',
    model: env.WREN_MODEL || 'claude-sonnet-5-5',
    maxTokens: num(env.WREN_MAX_TOKENS, 16000),
    // Server-side refusal fallback ("default" | "off"). Only sent for models that support it.
    refusalFallback: (env.WREN_REFUSAL_FALLBACK || 'default').toLowerCase(),
    maxToolRounds: num(env.WREN_MAX_TOOL_ROUNDS, 6),
    // Terminal chat requests per user per UTC day. 0 turns the limit off.
    chatPerDay: num(env.WREN_CHAT_PER_DAY, 50),
    memoryContextCount: num(env.WREN_MEMORY_CONTEXT_COUNT, 8),
    enableSigning: bool(env.WREN_ENABLE_SIGNING, false),
    maxTxUsd: num(env.WREN_MAX_TX_USD, 50),
    maxDailyUsd: num(env.WREN_MAX_DAILY_USD, 200),
    confirmTtlSec: num(env.WREN_CONFIRM_TTL_SEC, 60),
    slippageBps: num(env.WREN_SLIPPAGE_BPS, 100),
    rpc: {
      base: env.WREN_RPC_BASE || 'https://mainnet.base.org',
      rh: env.WREN_RPC_ROBINHOOD || 'https://rpc.mainnet.chain.robinhood.com',
      sol: env.WREN_RPC_SOLANA || 'https://solana-rpc.publicnode.com',
    },
    api: {
      gecko: env.WREN_GECKO_API || 'https://api.geckoterminal.com/api/v2',
      dexscreener: env.WREN_DEXSCREENER_API || 'https://api.dexscreener.com',
      montra: env.WREN_MONTRA_API || 'https://api.montramarkets.xyz',
      kyber: env.WREN_KYBER_API || 'https://aggregator-api.kyberswap.com',
      jupiter: env.WREN_JUPITER_API || 'https://lite-api.jup.ag/swap/v1',
    },
    rateLimit: {
      authPerMin: num(env.WREN_RL_AUTH_PER_MIN, 20),
      chatPerMin: num(env.WREN_RL_CHAT_PER_MIN, 20),
      walletPerMin: num(env.WREN_RL_WALLET_PER_MIN, 30),
      generalPerMin: num(env.WREN_RL_GENERAL_PER_MIN, 300),
    },
    maxApiKeys: 8,
    logLevel: env.WREN_LOG_LEVEL || (env.NODE_ENV === 'test' ? 'silent' : 'info'),
  };
  if (!/^[0-9a-fA-F]{64}$/.test(cfg.masterKeyHex)) {
    throw new Error('WREN_MASTER_KEY must be set to 32 bytes of hex (64 hex chars). Generate one with: openssl rand -hex 32');
  }
  return cfg;
}
