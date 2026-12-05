// Bundles entry.jsx into ../privy/ (ES modules, code-split, minified). Run: npm ci && npm run build
import * as esbuild from 'esbuild';
// Solana and smart-wallet extras are optional peers of Privy; Wren uses EVM wallets only, so they become empty modules.
const optional = /^(@solana\/kit|@solana-program\/.*|permissionless.*|@farcaster\/mini-app-solana|@abstract-foundation\/agw-client.*)$/;
await esbuild.build({
  entryPoints: ['entry.jsx'], bundle: true, minify: true, format: 'esm', splitting: true, target: 'es2020',
  outdir: '../privy', entryNames: 'privy', chunkNames: 'c-[hash]', legalComments: 'none', jsx: 'automatic',
  define: { 'process.env.NODE_ENV': '"production"', global: 'globalThis' },
  plugins: [{ name: 'optional-peers', setup(b) {
    b.onResolve({ filter: optional }, (a) => ({ path: a.path, namespace: 'empty' }));
    b.onLoad({ filter: /.*/, namespace: 'empty' }, () => ({ contents: "module.exports = new Proxy({}, { get: (t, k) => k === '__esModule' ? true : () => { throw new Error('Solana support is not bundled in Wren'); } });", loader: 'js' }));
  } }],
  logLevel: 'warning',
});
console.log('built ../privy/');
