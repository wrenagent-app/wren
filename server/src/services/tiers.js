// $WREN holder tiers. A user's tier comes from the $WREN balance of the wallet they signed in with plus their
// app wallet, read with balanceOf on Robinhood Chain. $WREN those wallets have staked in the WrenStaking contract
// (WREN_STAKING_ADDRESS) counts too, read with the contract's own balanceOf. Tiers raise the daily AI allowance
// (Terminal chat and agent runs), the number of agents and how often an agent may run. The server only reads
// balances: it never stakes, locks or moves anything. Until WREN_TOKEN_ADDRESS is set, tiers are off and the plain
// limits apply to everyone.

const H = 3600_000;
const ZERO = /^0x0{40}$/i;
const ADDR = /^0x[0-9a-fA-F]{40}$/;

/** The tier table. `min` is in whole tokens; aiPerDay 0 means no daily limit. */
export function tierTable(cfg) {
  return [
    { id: 'free', name: 'Free', min: 0, aiPerDay: cfg.chatPerDay, maxAgents: cfg.tiers.freeAgents, minIntervalH: cfg.tiers.freeMinIntervalH },
    { id: 'holder', name: 'Holder', min: cfg.tiers.holderMin, aiPerDay: cfg.tiers.holderAiPerDay, maxAgents: cfg.tiers.holderAgents, minIntervalH: 1 },
    { id: 'core', name: 'Core', min: cfg.tiers.coreMin, aiPerDay: cfg.tiers.coreAiPerDay, maxAgents: cfg.tiers.coreAgents, minIntervalH: 1 },
  ];
}

const pad = (hex) => hex.replace(/^0x/, '').toLowerCase().padStart(64, '0');

/** Format a raw token amount (bigint) as a decimal string with at most 2 decimals. */
export function formatUnits(raw, decimals) {
  const d = BigInt(decimals);
  const base = 10n ** d;
  const whole = raw / base;
  const frac = d > 0n ? (raw % base).toString().padStart(Number(d), '0').slice(0, 2).replace(/0+$/, '') : '';
  return whole.toString() + (frac ? '.' + frac : '');
}

export function createTiers({ db, cfg, log, addressesOf, fetchImpl = (...a) => fetch(...a), now = () => Date.now() }) {
  const token = String(cfg.token.address || '');
  const enabled = () => ADDR.test(token) && !ZERO.test(token);
  const staking = String((cfg.staking && cfg.staking.address) || '');
  const stakingOn = () => ADDR.test(staking) && !ZERO.test(staking);
  const table = () => tierTable(cfg);
  // what everyone gets while tiers are off: the plain server limits, no agent cap, hourly schedules allowed
  const plain = () => ({ id: 'standard', name: 'Standard', min: 0, aiPerDay: cfg.chatPerDay, maxAgents: null, minIntervalH: 1 });

  let decimals = null;
  const cache = new Map(); // userId -> { at, raw, error }

  async function rpc(method, params) {
    const r = await fetchImpl(cfg.rpc.rh, {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
      signal: AbortSignal.timeout(8000),
    });
    if (!r.ok) throw new Error(`rpc http ${r.status}`);
    const j = await r.json();
    if (j.error) throw new Error(j.error.message || 'rpc error');
    return j.result;
  }
  const call = (data, to = token) => rpc('eth_call', [{ to, data }, 'latest']);

  // wallet balances plus stakes: WrenStaking's balanceOf(address) has the same selector as the token's
  async function readBalance(addresses) {
    if (decimals == null) decimals = Number(BigInt(await call('0x313ce567')));
    let held = 0n, staked = 0n;
    for (const a of addresses) {
      held += BigInt(await call('0x70a08231' + pad(a)) || '0x0');
      if (stakingOn()) staked += BigInt(await call('0x70a08231' + pad(a), staking) || '0x0');
    }
    return { raw: held + staked, staked };
  }

  /** The user's tier and the facts behind it. Balances are cached for cfg.tiers.cacheSec. */
  async function forUser(userId) {
    const tiers = table();
    if (!enabled()) return { enabled: false, tier: plain(), tiers, balance: null, next: null };
    const addresses = [...new Set((addressesOf(userId) || []).filter((a) => ADDR.test(a || '')).map((a) => a.toLowerCase()))];
    let c = cache.get(userId);
    if (!c || now() - c.at > cfg.tiers.cacheSec * 1000) {
      try { c = { at: now(), ...(await readBalance(addresses)), error: null }; }
      catch (e) {
        log?.warn?.('tier_balance_error', { userId, error: e.message });
        // keep the last good balance if there is one; otherwise count as zero until the RPC answers
        c = c && c.raw != null ? { ...c, error: e.message } : { at: now() - cfg.tiers.cacheSec * 1000 + 60_000, raw: 0n, staked: 0n, error: e.message };
      }
      cache.set(userId, c);
    }
    const whole = decimals ? c.raw / 10n ** BigInt(decimals) : c.raw;
    let tier = tiers[0];
    for (const t of tiers) if (whole >= BigInt(t.min)) tier = t;
    const next = tiers.find((t) => BigInt(t.min) > whole) || null;
    return {
      enabled: true, tier, tiers, next,
      balance: { amount: formatUnits(c.raw, decimals || 0), staked: stakingOn() ? formatUnits(c.staked || 0n, decimals || 0) : null, checkedAt: new Date(c.at).toISOString(), addresses, error: c.error ? 'balance_unavailable' : null },
    };
  }

  const limits = async (userId) => (await forUser(userId)).tier;
  const forget = (userId) => cache.delete(userId);

  return {
    enabled, forUser, limits, forget, table,
    publicInfo: () => ({
      enabled: enabled(), token: enabled() ? { address: token, chain: 'rh' } : null,
      staking: enabled() && stakingOn() ? { address: staking, chain: 'rh' } : null,
      tiers: table(), standard: plain(),
    }),
  };
}

export const intervalOk = (intervalMs, tier) => intervalMs >= (tier.minIntervalH || 1) * H;
