// Chain registry. Keys match the frontend's chain ids (ely, base, rh, sol, hyp, bnb, eth, arb, poly, avax, op).
export const CHAINS = {
  base: { id: 'base', name: 'Base', family: 'evm', chainId: 8453, gecko: 'base', dexscreener: 'base', kyber: 'base',
    native: { symbol: 'ETH', decimals: 18, priceRef: { chain: 'base', address: '0x4200000000000000000000000000000000000006' } },
    explorer: 'https://basescan.org/tx/' },
  rh: { id: 'rh', name: 'Robinhood Chain', family: 'evm', chainId: 4663, gecko: 'robinhood', dexscreener: 'robinhood', kyber: 'robinhood',
    native: { symbol: 'ETH', decimals: 18, priceRef: { chain: 'base', address: '0x4200000000000000000000000000000000000006' } },
    explorer: 'https://robinhoodchain.blockscout.com/tx/' },
  sol: { id: 'sol', name: 'Solana', family: 'sol', gecko: 'solana', dexscreener: 'solana',
    native: { symbol: 'SOL', decimals: 9, priceRef: { chain: 'sol', address: 'So11111111111111111111111111111111111111112' } },
    explorer: 'https://solscan.io/tx/' },
  ely: { id: 'ely', name: 'Elysium', family: 'evm', gecko: 'elysium', dexscreener: null, readOnly: true },
  hyp: { id: 'hyp', name: 'HyperEVM', family: 'evm', gecko: 'hyperevm', dexscreener: 'hyperevm', readOnly: true },
  // read-only: market data only, the server holds no key and never signs on these
  bnb: { id: 'bnb', name: 'BNB Chain', family: 'evm', chainId: 56, gecko: 'bsc', dexscreener: 'bsc', readOnly: true },
  eth: { id: 'eth', name: 'Ethereum', family: 'evm', chainId: 1, gecko: 'eth', dexscreener: 'ethereum', readOnly: true },
  arb: { id: 'arb', name: 'Arbitrum', family: 'evm', chainId: 42161, gecko: 'arbitrum', dexscreener: 'arbitrum', readOnly: true },
  poly: { id: 'poly', name: 'Polygon', family: 'evm', chainId: 137, gecko: 'polygon_pos', dexscreener: 'polygon', readOnly: true },
  avax: { id: 'avax', name: 'Avalanche', family: 'evm', chainId: 43114, gecko: 'avax', dexscreener: 'avalanche', readOnly: true },
  op: { id: 'op', name: 'Optimism', family: 'evm', chainId: 10, gecko: 'optimism', dexscreener: 'optimism', readOnly: true },
};

const ALIASES = {
  base: 'base', '8453': 'base',
  rh: 'rh', robinhood: 'rh', 'robinhood chain': 'rh', 'robinhood-chain': 'rh', '4663': 'rh',
  sol: 'sol', solana: 'sol',
  ely: 'ely', elysium: 'ely',
  hyp: 'hyp', hyperevm: 'hyp', hyperliquid: 'hyp',
  bnb: 'bnb', bsc: 'bnb', 'bnb chain': 'bnb', binance: 'bnb', '56': 'bnb',
  eth: 'eth', ethereum: 'eth', mainnet: 'eth', '1': 'eth',
  arb: 'arb', arbitrum: 'arb', 'arbitrum one': 'arb', '42161': 'arb',
  poly: 'poly', polygon: 'poly', matic: 'poly', pol: 'poly', '137': 'poly',
  avax: 'avax', avalanche: 'avax', '43114': 'avax',
  op: 'op', optimism: 'op', '10': 'op',
};

export function normalizeChain(c) {
  if (c === undefined || c === null) return null;
  return ALIASES[String(c).trim().toLowerCase()] || null;
}

export function rpcUrl(cfg, chainId) {
  return cfg.rpc[chainId];
}
