// Privy bridge for the static Wren app. Builds to ../privy/privy.js (see build.mjs).
// The app loads that file only when someone clicks "Sign in", then talks to window.WrenPrivy.
import React, { useEffect } from 'react';
import { createRoot } from 'react-dom/client';
import { PrivyProvider, usePrivy, useWallets } from '@privy-io/react-auth';
import { base, robinhood } from 'viem/chains';

const subs = new Set();
const S = { ready: false, authenticated: false, address: null, email: null, wallet: null, api: null };
const emit = () => subs.forEach((f) => { try { f({ ...S }); } catch (e) {} });
let waiters = [];

function Bridge() {
  const p = usePrivy();
  const { wallets } = useWallets();
  useEffect(() => {
    const w = wallets.find((x) => x.address && x.address.toLowerCase() === (p.user?.wallet?.address || '').toLowerCase()) || wallets[0] || null;
    S.ready = p.ready;
    S.authenticated = p.authenticated;
    S.address = p.user?.wallet?.address || w?.address || null;
    S.email = p.user?.email?.address || p.user?.google?.email || null;
    S.wallet = w;
    S.api = p;
    emit();
    if (S.ready) { waiters.forEach((f) => f()); waiters = []; }
  }, [p.ready, p.authenticated, p.user, wallets]);
  return null;
}

let mounted = null;
const whenReady = () => (S.ready ? Promise.resolve() : new Promise((r) => waiters.push(r)));

window.WrenPrivy = {
  // rpc.rh: the Wren server's Robinhood Chain relay; Privy uses it in place of the public RPC, which some browsers cannot reach
  init({ appId, logo, rpc }) {
    if (mounted) return whenReady();
    const el = document.createElement('div');
    el.id = 'wren-privy-root';
    document.body.appendChild(el);
    mounted = createRoot(el);
    mounted.render(
      <PrivyProvider
        appId={appId}
        config={{
          appearance: { theme: 'dark', accentColor: '#d9b878', logo, landingHeader: 'Sign in to Wren', walletChainType: 'ethereum-only' },
          embeddedWallets: { ethereum: { createOnLogin: 'users-without-wallets' } },
          defaultChain: base,
          // Robinhood Chain: $WREN staking is signed by the user's own wallet there
          supportedChains: [base, robinhood],
          ...(rpc && rpc.rh ? { rpcConfig: { rpcUrls: { [robinhood.id]: rpc.rh } } } : {}),
        }}
      >
        <Bridge />
      </PrivyProvider>
    );
    return whenReady();
  },
  state: () => ({ ...S }),
  onChange(f) { subs.add(f); return () => subs.delete(f); },
  // Opens the Privy modal; resolves once there is a signed-in user with a wallet address.
  login() {
    return new Promise((resolve, reject) => {
      if (S.authenticated && S.address) return resolve({ ...S });
      let done = false;
      const off = this.onChange((s) => { if (!done && s.authenticated && s.address) { done = true; off(); resolve(s); } });
      try { S.api.login(); } catch (e) { off(); reject(e); }
    });
  },
  logout() { return S.api ? S.api.logout() : Promise.resolve(); },
  // Signs out of Privy and opens its sign-in again. Used when Privy refuses to sign with the session it has
  // ("Authorization revoked"): a fresh sign-in gives the embedded wallet a fresh session.
  async relogin() {
    if (S.api && S.authenticated) {
      await S.api.logout();
      if (S.authenticated) {
        await new Promise((r) => {
          const t = setTimeout(() => { off(); r(); }, 8000);
          const off = this.onChange((s) => { if (!s.authenticated) { clearTimeout(t); off(); r(); } });
        });
      }
    }
    return this.login();
  },
  // EIP-1193 provider of the active wallet: signs the server's sign-in message and the user's own staking transactions.
  async provider() { if (!S.wallet) throw new Error('No wallet connected'); return S.wallet.getEthereumProvider(); },
};
