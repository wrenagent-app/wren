// Read-only market data tools exposed to the model. No tool here can sign or move funds.
import { fetchJson } from './http.js';
import { CHAINS, normalizeChain } from './chains.js';

const pick = (o, keys) => Object.fromEntries(keys.filter((k) => o && o[k] !== undefined).map((k) => [k, o[k]]));

export const MARKET_TOOLS = [
  {
    name: 'get_token',
    description: 'Look up live market data for one token (price, FDV/market cap, liquidity, volume, top pools) from GeckoTerminal and DexScreener. Read-only. Use when the user asks about a specific token by contract address / mint.',
    input_schema: {
      type: 'object',
      properties: {
        chain: { type: 'string', enum: ['ely', 'base', 'rh', 'sol', 'hyp', 'bnb', 'eth', 'arb', 'poly', 'avax', 'op'], description: 'Chain id: ely=Elysium, base=Base, rh=Robinhood Chain, sol=Solana, hyp=HyperEVM, bnb=BNB Chain, eth=Ethereum, arb=Arbitrum, poly=Polygon, avax=Avalanche, op=Optimism' },
        address: { type: 'string', description: 'Token contract address (EVM 0x...) or Solana mint' },
      },
      required: ['chain', 'address'],
      additionalProperties: false,
    },
  },
  {
    name: 'newest_tokens',
    description: 'List the newest tokens/pools on a chain (GeckoTerminal new pools; Montra launches for Elysium). Read-only.',
    input_schema: {
      type: 'object',
      properties: {
        chain: { type: 'string', enum: ['ely', 'base', 'rh', 'sol', 'hyp', 'bnb', 'eth', 'arb', 'poly', 'avax', 'op'], description: 'Chain id' },
      },
      required: ['chain'],
      additionalProperties: false,
    },
  },
];
for (const t of MARKET_TOOLS) t.eager_input_streaming = true;

function validAddress(chain, address) {
  if (typeof address !== 'string') return false;
  if (CHAINS[chain].family === 'sol') return /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(address);
  return /^0x[0-9a-fA-F]{40}$/.test(address);
}

export async function getToken(cfg, input) {
  const chain = normalizeChain(input?.chain);
  if (!chain) throw new Error('unknown chain');
  const address = String(input?.address || '').trim();
  if (!validAddress(chain, address)) throw new Error('invalid token address for chain');
  const c = CHAINS[chain];
  const out = { chain, address, sources: {} };
  const tasks = [];
  tasks.push(fetchJson(`${cfg.api.gecko}/networks/${c.gecko}/tokens/${address}?include=top_pools`).then((j) => {
    const a = j?.data?.attributes || {};
    out.sources.geckoterminal = {
      ...pick(a, ['name', 'symbol', 'decimals', 'price_usd', 'fdv_usd', 'market_cap_usd', 'total_reserve_in_usd', 'volume_usd']),
      top_pools: (j?.included || []).filter((x) => x.type === 'pool').slice(0, 3).map((p) => ({
        address: p.attributes?.address, name: p.attributes?.name, reserve_in_usd: p.attributes?.reserve_in_usd,
        price_change_percentage: p.attributes?.price_change_percentage, pool_created_at: p.attributes?.pool_created_at,
      })),
    };
  }).catch((e) => { out.sources.geckoterminal = { error: e.message }; }));
  if (c.dexscreener) {
    tasks.push(fetchJson(`${cfg.api.dexscreener}/tokens/v1/${c.dexscreener}/${address}`).then((j) => {
      const pairs = Array.isArray(j) ? j : j?.pairs || [];
      out.sources.dexscreener = pairs.slice(0, 3).map((p) => pick(p, ['dexId', 'pairAddress', 'priceUsd', 'liquidity', 'volume', 'priceChange', 'fdv', 'marketCap', 'pairCreatedAt', 'url', 'baseToken', 'quoteToken']));
    }).catch((e) => { out.sources.dexscreener = { error: e.message }; }));
  }
  if (chain === 'ely') {
    tasks.push(fetchJson(`${cfg.api.montra}/api/tokens/${address}`).then((j) => {
      const t = j?.token || j;
      out.sources.montra = pick(t, ['name', 'symbol', 'priceUsd', 'marketCapUsd', 'volume24hUsd', 'change24hPct', 'holders', 'launchedAt', 'graduation']);
    }).catch((e) => { out.sources.montra = { error: e.message }; }));
  }
  await Promise.all(tasks);
  return out;
}

export async function newestTokens(cfg, input) {
  const chain = normalizeChain(input?.chain);
  if (!chain) throw new Error('unknown chain');
  if (chain === 'ely') {
    const j = await fetchJson(`${cfg.api.montra}/api/tokens?sort=new`);
    return { chain, source: 'montra', tokens: (j?.tokens || []).slice(0, 20).map((t) => pick(t, ['address', 'name', 'symbol', 'priceUsd', 'marketCapUsd', 'volume24hUsd', 'holders', 'launchedAt'])) };
  }
  const j = await fetchJson(`${cfg.api.gecko}/networks/${CHAINS[chain].gecko}/new_pools?page=1`);
  return {
    chain, source: 'geckoterminal',
    pools: (j?.data || []).slice(0, 20).map((p) => {
      const a = p.attributes || {};
      return {
        pool: a.address, name: a.name, created_at: a.pool_created_at, base_token: p.relationships?.base_token?.data?.id?.split('_').slice(1).join('_'),
        base_token_price_usd: a.base_token_price_usd, fdv_usd: a.fdv_usd, reserve_in_usd: a.reserve_in_usd, volume_usd_h24: a.volume_usd?.h24,
      };
    }),
  };
}

export async function runMarketTool(cfg, name, input) {
  if (name === 'get_token') return getToken(cfg, input);
  if (name === 'newest_tokens') return newestTokens(cfg, input);
  throw new Error(`unknown tool ${name}`);
}
