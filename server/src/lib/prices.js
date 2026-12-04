import { fetchJson } from './http.js';
import { CHAINS } from './chains.js';

const cache = new Map(); // key -> { v, t }
const TTL = 60_000;

export function clearPriceCache() { cache.clear(); }

/** USD price for a token (or the chain's native asset when address is null). Returns null when unknown. */
export async function usdPrice(cfg, chainId, address) {
  const chain = CHAINS[chainId];
  if (!chain) return null;
  let net = chain.gecko;
  let addr = address;
  if (!addr) {
    const ref = chain.native?.priceRef;
    if (!ref) return null;
    net = CHAINS[ref.chain].gecko;
    addr = ref.address;
  }
  const key = `${net}:${chain.family === 'evm' ? addr.toLowerCase() : addr}`;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.t < TTL) return hit.v;
  try {
    const j = await fetchJson(`${cfg.api.gecko}/simple/networks/${net}/token_price/${encodeURIComponent(addr)}`);
    const prices = j?.data?.attributes?.token_prices || {};
    const raw = prices[addr] ?? prices[addr.toLowerCase()] ?? Object.values(prices)[0];
    const v = raw === null || raw === undefined ? null : Number(raw);
    const out = Number.isFinite(v) && v > 0 ? v : null;
    cache.set(key, { v: out, t: Date.now() });
    return out;
  } catch {
    return null;
  }
}
