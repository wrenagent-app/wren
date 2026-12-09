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

const KEY_INVISIBLE = /[\s\u200b-\u200d\u2060\ufeff]/g;
const KEY_CHARS = /^[\x21-\x7e]+$/;
/**
 * An API key pasted into a hosting dashboard can pick up spaces, line breaks, zero-width characters or quotes;
 * those are removed. Any other character outside printable ASCII (often the "…" of a shortened key, or a smart
 * quote) cannot be sent in an HTTP header, so every AI request would fail before it leaves the server: the key is
 * then treated as not set, and `problem` says why (never the key itself).
 */
export function cleanApiKey(raw) {
  let key = String(raw ?? '').replace(KEY_INVISIBLE, '');
  const q = /^(["'`])(.*)\1$/.exec(key);
  if (q) key = q[2];
  if (!key) return { key: '', problem: null };
  if (!KEY_CHARS.test(key)) {
    return { key: '', problem: 'ANTHROPIC_API_KEY contains a character that is not allowed in an API key (often the "…" of a shortened copy, or a smart quote). Copy the full key again from the Anthropic Console and paste it as the variable\'s value.' };
  }
  return { key, problem: null };
}

export function loadConfig(env = process.env) {
  const production = env.NODE_ENV === 'production';
  if (production && !list(env.WREN_FRONTEND_ORIGIN).length) {
    throw new Error('WREN_FRONTEND_ORIGIN must be set in production (comma-separated https origins of the app)');
  }
  const frontendOrigins = list(env.WREN_FRONTEND_ORIGIN, ['http://localhost:5173', 'http://127.0.0.1:5173']);
  const cfg = {
    env: env.NODE_ENV || 'development',
    production,
    port: num(env.PORT, 8787),
    host: env.HOST || '127.0.0.1',
    trustProxy: env.WREN_TRUST_PROXY ?? (production ? '1' : ''),
    dbPath: env.WREN_DB || './data/wren.db',
    frontendOrigins,
    // file:// pages send Origin: null. Allowed by default only outside production.
    allowNullOrigin: bool(env.WREN_ALLOW_NULL_ORIGIN, !production),
    // SIWE: domains accepted in the signed message. Defaults to the hosts of the frontend origins.
    siweDomains: list(env.WREN_SIWE_DOMAINS, frontendOrigins.map((o) => { try { return new URL(o).host; } catch { return o; } })),
    siweNonceTtlSec: num(env.WREN_NONCE_TTL_SEC, 600),
    sessionTtlSec: num(env.WREN_SESSION_TTL_SEC, 7 * 24 * 3600),
    cookieSecure: bool(env.WREN_COOKIE_SECURE, production),
    cookieName: env.WREN_COOKIE_NAME || 'wren_session',
    masterKeyHex: env.WREN_MASTER_KEY || '',
    anthropicApiKey: cleanApiKey(env.ANTHROPIC_API_KEY).key,
    anthropicKeyProblem: cleanApiKey(env.ANTHROPIC_API_KEY).problem,
    model: env.WREN_MODEL || 'claude-sonnet-5-5',
    maxTokens: num(env.WREN_MAX_TOKENS, 16000),
    // Server-side refusal fallback ("default" | "off"). Only sent for models that support it.
    refusalFallback: (env.WREN_REFUSAL_FALLBACK || 'default').toLowerCase(),
    maxToolRounds: num(env.WREN_MAX_TOOL_ROUNDS, 6),
    // Terminal chat requests per user per UTC day. 0 turns the limit off.
    chatPerDay: num(env.WREN_CHAT_PER_DAY, 50),
    // Scheduled agent runs (needs ANTHROPIC_API_KEY). Each run counts toward chatPerDay.
    agentRuns: bool(env.WREN_AGENT_RUNS, true),
    agentTickMs: num(env.WREN_AGENT_TICK_MS, 60_000),
    agentRunsPerTick: num(env.WREN_AGENT_RUNS_PER_TICK, 3),
    memoryContextCount: num(env.WREN_MEMORY_CONTEXT_COUNT, 8),
    // $WREN holder tiers (services/tiers.js). Off until WREN_TOKEN_ADDRESS is a real Robinhood Chain contract.
    token: { address: env.WREN_TOKEN_ADDRESS || '0x0000000000000000000000000000000000000000' },
    // The WrenStaking contract (contracts/src/WrenStaking.sol). $WREN staked there counts toward tiers.
    staking: { address: env.WREN_STAKING_ADDRESS || '0x0000000000000000000000000000000000000000' },
    tiers: {
      cacheSec: num(env.WREN_TIER_CACHE_SEC, 300),
      freeAgents: num(env.WREN_TIER_FREE_AGENTS, 2),
      freeMinIntervalH: num(env.WREN_TIER_FREE_MIN_INTERVAL_H, 12),
      holderMin: num(env.WREN_TIER_HOLDER_MIN, 100_000),
      holderAiPerDay: num(env.WREN_TIER_HOLDER_AI_PER_DAY, 200),
      holderAgents: num(env.WREN_TIER_HOLDER_AGENTS, 10),
      coreMin: num(env.WREN_TIER_CORE_MIN, 1_000_000),
      coreAiPerDay: num(env.WREN_TIER_CORE_AI_PER_DAY, 0),
      coreAgents: num(env.WREN_TIER_CORE_AGENTS, 25),
    },
    enableSigning: bool(env.WREN_ENABLE_SIGNING, false),
    maxTxUsd: num(env.WREN_MAX_TX_USD, 50),
    maxDailyUsd: num(env.WREN_MAX_DAILY_USD, 200),
    confirmTtlSec: num(env.WREN_CONFIRM_TTL_SEC, 120),
    // Every send or swap must also be signed by the wallet the user signed in with (personal_sign of confirmMessage).
    requireWalletSignature: bool(env.WREN_REQUIRE_WALLET_SIGNATURE, true),
    slippageBps: num(env.WREN_SLIPPAGE_BPS, 100),
    // A swap quote is refused when the output, priced independently, is worth this much less than the input (percent).
    maxPriceImpactPct: num(env.WREN_MAX_PRICE_IMPACT_PCT, 10),
    // KyberSwap MetaAggregationRouterV2. Swap builds that target any other contract are refused.
    kyberRouter: env.WREN_KYBER_ROUTER || '0x6131B5fae19EA4f9D964eAc0408E4408b66337b5',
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
      mediaPerMin: num(env.WREN_RL_MEDIA_PER_MIN, 600),
      rpcPerMin: num(env.WREN_RL_RPC_PER_MIN, 240),
      pinPerMin: num(env.WREN_RL_PIN_PER_MIN, 6),
    },
    // IPFS uploads for pump.fun launches on the Launch page (Pinata). Unset turns them off.
    pinataJwt: (env.PINATA_JWT || '').trim(),
    // upload links handed out per UTC day across all users. 0 turns the cap off.
    pinPerDay: num(env.WREN_PIN_PER_DAY, 500),
    maxApiKeys: 8,
    // the highest daily request limit a user can set on one API key (a key without a limit is only rate limited)
    keyDailyLimitMax: 1_000_000,
    logLevel: env.WREN_LOG_LEVEL || (env.NODE_ENV === 'test' ? 'silent' : 'info'),
  };
  if (!/^[0-9a-fA-F]{64}$/.test(cfg.masterKeyHex)) {
    throw new Error('WREN_MASTER_KEY must be set to 32 bytes of hex (64 hex chars). Generate one with: openssl rand -hex 32');
  }
  return cfg;
}
