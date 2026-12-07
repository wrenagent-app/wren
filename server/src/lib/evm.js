import { Interface, Wallet, getAddress, isAddress } from 'ethers';
import { jsonRpc } from './http.js';

export const ERC20 = new Interface([
  'function balanceOf(address) view returns (uint256)',
  'function decimals() view returns (uint8)',
  'function symbol() view returns (string)',
  'function allowance(address,address) view returns (uint256)',
  'function transfer(address,uint256) returns (bool)',
  'function approve(address,uint256) returns (bool)',
]);

export function checkAddress(a) {
  if (typeof a !== 'string' || !isAddress(a)) return null;
  return getAddress(a);
}

export async function nativeBalance(url, address) {
  return BigInt(await jsonRpc(url, 'eth_getBalance', [address, 'latest']));
}

async function call(url, to, fn, args) {
  const data = ERC20.encodeFunctionData(fn, args);
  const res = await jsonRpc(url, 'eth_call', [{ to, data }, 'latest']);
  return ERC20.decodeFunctionResult(fn, res);
}

/** A token's own symbol() is attacker-controlled and ends up in the text the user signs: no control, format or
 *  line-separator characters, single spaces, at most 16 characters. */
export function cleanSymbol(s) {
  const t = String(s ?? '').replace(/[\p{C}\p{Zl}\p{Zp}]/gu, '').replace(/\s+/g, ' ').trim();
  return [...t].slice(0, 16).join('') || '?';
}

export async function tokenInfo(url, token) {
  const [[decimals], symbol] = await Promise.all([
    call(url, token, 'decimals', []),
    call(url, token, 'symbol', []).then((r) => r[0]).catch(() => '?'),
  ]);
  return { decimals: Number(decimals), symbol: cleanSymbol(symbol) };
}
export async function tokenBalance(url, token, owner) {
  return (await call(url, token, 'balanceOf', [owner]))[0];
}
export async function allowance(url, token, owner, spender) {
  return (await call(url, token, 'allowance', [owner, spender]))[0];
}

/** Fee parameters for an EIP-1559 tx. */
export async function feeData(url) {
  const [gasPrice, tip] = await Promise.all([
    jsonRpc(url, 'eth_gasPrice', []).then(BigInt),
    jsonRpc(url, 'eth_maxPriorityFeePerGas', []).then(BigInt).catch(() => 1_000_000n),
  ]);
  return { maxPriorityFeePerGas: tip, maxFeePerGas: gasPrice * 2n + tip };
}

/**
 * Build (but do not broadcast) a signed EIP-1559 tx. `txs` lets callers sign several sequential txs
 * (e.g. approve + swap) with consecutive nonces.
 */
export async function signSequential(url, chainId, privateKey, txs) {
  const wallet = new Wallet(privateKey);
  const from = wallet.address;
  const [nonceHex, fees] = await Promise.all([jsonRpc(url, 'eth_getTransactionCount', [from, 'pending']), feeData(url)]);
  let nonce = Number(BigInt(nonceHex));
  const out = [];
  for (const t of txs) {
    let gasLimit = t.gasLimit;
    if (!gasLimit) {
      const est = BigInt(await jsonRpc(url, 'eth_estimateGas', [{ from, to: t.to, data: t.data || '0x', value: '0x' + (t.value || 0n).toString(16) }]));
      gasLimit = (est * 12n) / 10n;
    }
    const tx = { type: 2, chainId, nonce: nonce++, to: t.to, data: t.data || '0x', value: t.value || 0n, gasLimit, ...fees };
    out.push({ signed: await wallet.signTransaction(tx), gasLimit, maxFeePerGas: fees.maxFeePerGas });
  }
  return out;
}

export async function broadcast(url, signedTx) {
  return jsonRpc(url, 'eth_sendRawTransaction', [signedTx]);
}
