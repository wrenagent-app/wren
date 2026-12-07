// Read-only market data and token safety checks. No key needed, nothing here can sign or move funds.
import { fetchJson } from './http.js';

export const CHAINS = {
  ely: { name: 'Elysium', family: 'evm', gecko: 'elysium' },
  base: { name: 'Base', family: 'evm', gecko: 'base', dexscreener: 'base', goplus: '8453', honeypotIs: 8453 },
  rh: { name: 'Robinhood Chain', family: 'evm', gecko: 'robinhood', dexscreener: 'robinhood', goplus: '4663' },
  sol: { name: 'Solana', family: 'sol', gecko: 'solana', dexscreener: 'solana' },
  hyp: { name: 'HyperEVM', family: 'evm', gecko: 'hyperevm', dexscreener: 'hyperevm' },
  bnb: { name: 'BNB Chain', family: 'evm', gecko: 'bsc', dexscreener: 'bsc', goplus: '56', honeypotIs: 56 },
  eth: { name: 'Ethereum', family: 'evm', gecko: 'eth', dexscreener: 'ethereum', goplus: '1', honeypotIs: 1 },
  arb: { name: 'Arbitrum', family: 'evm', gecko: 'arbitrum', dexscreener: 'arbitrum', goplus: '42161' },
  poly: { name: 'Polygon', family: 'evm', gecko: 'polygon_pos', dexscreener: 'polygon', goplus: '137' },
  avax: { name: 'Avalanche', family: 'evm', gecko: 'avax', dexscreener: 'avalanche', goplus: '43114' },
  op: { name: 'Optimism', family: 'evm', gecko: 'optimism', dexscreener: 'optimism', goplus: '10' },
};
export const CHAIN_IDS = Object.keys(CHAINS);

const API = {
  gecko: 'https://api.geckoterminal.com/api/v2',
  dexscreener: 'https://api.dexscreener.com',
  montra: 'https://api.montramarkets.xyz',
  goplus: 'https://api.gopluslabs.io/api/v1',
  honeypot: 'https://api.honeypot.is/v2',
};

const pick = (o, keys) => Object.fromEntries(keys.filter((k) => o && o[k] !== undefined && o[k] !== null).map((k) => [k, o[k]]));

export function checkAddress(chain, address) {
  const a = String(address || '').trim();
  const ok = CHAINS[chain].family === 'sol' ? /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(a) : /^0x[0-9a-fA-F]{40}$/.test(a);
  if (!ok) throw new Error(`"${address}" is not a valid ${CHAINS[chain].name} token address`);
  return a;
}

export async function getToken({ chain, address }) {
  const c = CHAINS[chain];
  const a = checkAddress(chain, address);
  const out = { chain, address: a, sources: {} };
  const jobs = [
    fetchJson(`${API.gecko}/networks/${c.gecko}/tokens/${a}?include=top_pools`).then((j) => {
      const t = j?.data?.attributes || {};
      out.sources.geckoterminal = {
        ...pick(t, ['name', 'symbol', 'price_usd', 'fdv_usd', 'market_cap_usd', 'total_reserve_in_usd', 'volume_usd']),
        top_pools: (j?.included || []).filter((x) => x.type === 'pool').slice(0, 3).map((p) => pick(p.attributes, ['address', 'name', 'reserve_in_usd', 'price_change_percentage', 'pool_created_at'])),
      };
    }).catch((e) => { out.sources.geckoterminal = { error: e.message }; }),
  ];
  if (c.dexscreener) {
    jobs.push(fetchJson(`${API.dexscreener}/tokens/v1/${c.dexscreener}/${a}`).then((j) => {
      const pairs = Array.isArray(j) ? j : j?.pairs || [];
      out.sources.dexscreener = pairs.slice(0, 3).map((p) => pick(p, ['dexId', 'pairAddress', 'priceUsd', 'liquidity', 'volume', 'priceChange', 'fdv', 'marketCap', 'pairCreatedAt', 'url']));
    }).catch((e) => { out.sources.dexscreener = { error: e.message }; }));
  }
  if (chain === 'ely') {
    jobs.push(fetchJson(`${API.montra}/api/tokens/${a}`).then((j) => {
      out.sources.montra = pick(j?.token || j, ['name', 'symbol', 'priceUsd', 'marketCapUsd', 'volume24hUsd', 'change24hPct', 'holders', 'launchedAt']);
    }).catch((e) => { out.sources.montra = { error: e.message }; }));
  }
  await Promise.all(jobs);
  return out;
}

export async function newestTokens({ chain, limit = 20 }) {
  const n = Math.max(1, Math.min(50, limit));
  if (chain === 'ely') {
    const j = await fetchJson(`${API.montra}/api/tokens?sort=new`);
    return { chain, source: 'montra', tokens: (j?.tokens || []).slice(0, n).map((t) => pick(t, ['address', 'name', 'symbol', 'priceUsd', 'marketCapUsd', 'volume24hUsd', 'holders', 'launchedAt'])) };
  }
  const j = await fetchJson(`${API.gecko}/networks/${CHAINS[chain].gecko}/new_pools?page=1`);
  return {
    chain, source: 'geckoterminal',
    pools: (j?.data || []).slice(0, n).map((p) => {
      const a = p.attributes || {};
      return {
        pool: a.address, name: a.name, created_at: a.pool_created_at,
        token: p.relationships?.base_token?.data?.id?.split('_').slice(1).join('_'),
        price_usd: a.base_token_price_usd, fdv_usd: a.fdv_usd, liquidity_usd: a.reserve_in_usd, volume_usd_24h: a.volume_usd?.h24,
      };
    }),
  };
}

const flag = (v) => v === '1' || v === 1 || v === true;

/** Honeypot and contract-risk screen. Base: GoPlus + honeypot.is sell simulation. Robinhood Chain: GoPlus. Solana: GoPlus. */
export async function checkToken({ chain, address }) {
  const c = CHAINS[chain];
  const a = checkAddress(chain, address);
  const out = { chain, address: a, verdict: 'unknown', reasons: [], cautions: [], sources: {} };
  const jobs = [];
  if (c.goplus) {
    jobs.push(fetchJson(`${API.goplus}/token_security/${c.goplus}?contract_addresses=${a}`).then((j) => {
      const r = j?.result?.[a.toLowerCase()];
      if (!r) { out.sources.goplus = { error: 'no data for this token' }; return; }
      out.sources.goplus = pick(r, ['token_name', 'token_symbol', 'is_honeypot', 'cannot_sell_all', 'buy_tax', 'sell_tax', 'is_mintable', 'owner_change_balance', 'hidden_owner', 'can_take_back_ownership', 'is_blacklisted', 'transfer_pausable', 'is_proxy', 'is_open_source', 'holder_count']);
      if (flag(r.is_honeypot)) out.reasons.push('GoPlus flags it as a honeypot');
      if (flag(r.cannot_sell_all)) out.reasons.push('holders cannot sell their full balance');
      if (Number(r.sell_tax) >= 0.1) out.reasons.push(`sell tax ${(Number(r.sell_tax) * 100).toFixed(1)}%`);
      if (flag(r.owner_change_balance)) out.reasons.push('owner can change balances');
      if (flag(r.hidden_owner)) out.cautions.push('hidden owner');
      if (flag(r.transfer_pausable)) out.cautions.push('transfers can be paused');
      if (r.is_open_source === '0') out.cautions.push('contract source is not verified');
    }).catch((e) => { out.sources.goplus = { error: e.message }; }));
  }
  if (chain === 'sol') {
    jobs.push(fetchJson(`${API.goplus}/solana/token_security?contract_addresses=${a}`).then((j) => {
      const r = j?.result?.[a];
      if (!r) { out.sources.goplus = { error: 'no data for this token' }; return; }
      const auth = (k) => r[k]?.status === '1';
      out.sources.goplus = { mintable: auth('mintable'), freezable: auth('freezable'), closable: auth('closable'), balance_mutable_authority: auth('balance_mutable_authority'), non_transferable: r.non_transferable === '1', holder_count: r.holder_count };
      if (auth('mintable')) out.cautions.push('mint authority is still active');
      if (auth('freezable')) out.cautions.push('freeze authority is still active');
      if (auth('balance_mutable_authority')) out.reasons.push('an authority can change balances');
      if (r.non_transferable === '1') out.reasons.push('token is non-transferable');
    }).catch((e) => { out.sources.goplus = { error: e.message }; }));
  }
  if (c.honeypotIs) {
    jobs.push(fetchJson(`${API.honeypot}/IsHoneypot?address=${a}&chainID=${c.honeypotIs}`).then((j) => {
      out.sources.honeypot_is = { simulationSuccess: j?.simulationSuccess, isHoneypot: j?.honeypotResult?.isHoneypot, buyTax: j?.simulationResult?.buyTax, sellTax: j?.simulationResult?.sellTax, risk: j?.summary?.risk };
      if (j?.honeypotResult?.isHoneypot) out.reasons.push('honeypot.is sell simulation failed');
    }).catch((e) => { out.sources.honeypot_is = { error: e.message }; }));
  }
  if (!jobs.length) {
    out.note = `No public screening API covers ${c.name} yet. Open the token in the Wren app (https://wrenagent.app) for its bytecode check and sell-path simulation.`;
    return out;
  }
  await Promise.all(jobs);
  const answered = Object.values(out.sources).some((s) => !s.error);
  out.verdict = out.reasons.length ? 'risky' : !answered ? 'unknown' : out.cautions.length ? 'caution' : 'no_flags';
  out.disclaimer = 'Automated screen only. "no_flags" is not a guarantee and nothing here is financial advice.';
  return out;
}
