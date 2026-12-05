import { AddressLookupTableAccount, Keypair, PublicKey, SystemProgram, Transaction, TransactionInstruction, VersionedTransaction } from '@solana/web3.js';
import { encodeBase58 } from 'ethers';
import { jsonRpc } from './http.js';

export const TOKEN_PROGRAM = new PublicKey('TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA');
export const TOKEN_2022_PROGRAM = new PublicKey('TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb');
export const ATA_PROGRAM = new PublicKey('ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL');
export const WSOL_MINT = 'So11111111111111111111111111111111111111112';

export function checkAddress(a) {
  try {
    if (typeof a !== 'string' || !/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(a)) return null;
    return new PublicKey(a).toBase58();
  } catch { return null; }
}

export async function nativeBalance(url, address) {
  const r = await jsonRpc(url, 'getBalance', [address, { commitment: 'confirmed' }]);
  return BigInt(r.value);
}

export async function mintInfo(url, mint) {
  const acc = await jsonRpc(url, 'getAccountInfo', [mint, { encoding: 'jsonParsed' }]);
  if (!acc?.value) throw new Error('mint not found');
  const owner = acc.value.owner;
  if (owner !== TOKEN_PROGRAM.toBase58() && owner !== TOKEN_2022_PROGRAM.toBase58()) throw new Error('address is not an SPL mint');
  const decimals = acc.value.data?.parsed?.info?.decimals;
  if (typeof decimals !== 'number') throw new Error('could not read mint decimals');
  return { decimals, programId: owner };
}

export function ata(owner, mint, programId) {
  return PublicKey.findProgramAddressSync(
    [new PublicKey(owner).toBuffer(), new PublicKey(programId).toBuffer(), new PublicKey(mint).toBuffer()],
    ATA_PROGRAM,
  )[0];
}

export async function tokenBalance(url, owner, mint) {
  const r = await jsonRpc(url, 'getTokenAccountsByOwner', [owner, { mint }, { encoding: 'jsonParsed', commitment: 'confirmed' }]);
  let total = 0n;
  for (const a of r?.value || []) total += BigInt(a.account?.data?.parsed?.info?.tokenAmount?.amount || '0');
  return total;
}

export async function recentBlockhash(url) {
  const r = await jsonRpc(url, 'getLatestBlockhash', [{ commitment: 'confirmed' }]);
  return r.value.blockhash;
}

/** Build and sign (not broadcast) a SOL or SPL transfer. Returns base64 wire tx. */
export async function signTransfer(url, secretKey, { to, amount, mint, decimals, programId }) {
  const kp = Keypair.fromSecretKey(secretKey);
  const from = kp.publicKey;
  const dest = new PublicKey(to);
  const tx = new Transaction({ feePayer: from, recentBlockhash: await recentBlockhash(url) });
  if (!mint) {
    tx.add(SystemProgram.transfer({ fromPubkey: from, toPubkey: dest, lamports: amount }));
  } else {
    const prog = new PublicKey(programId);
    const mintPk = new PublicKey(mint);
    const srcAta = ata(from, mintPk, prog);
    const dstAta = ata(dest, mintPk, prog);
    // CreateAssociatedTokenAccountIdempotent (instruction 1)
    tx.add(new TransactionInstruction({
      programId: ATA_PROGRAM,
      keys: [
        { pubkey: from, isSigner: true, isWritable: true },
        { pubkey: dstAta, isSigner: false, isWritable: true },
        { pubkey: dest, isSigner: false, isWritable: false },
        { pubkey: mintPk, isSigner: false, isWritable: false },
        { pubkey: SystemProgram.programId, isSigner: false, isWritable: false },
        { pubkey: prog, isSigner: false, isWritable: false },
      ],
      data: Buffer.from([1]),
    }));
    // TransferChecked (instruction 12): u8 tag, u64 amount LE, u8 decimals
    const data = Buffer.alloc(10);
    data.writeUInt8(12, 0);
    data.writeBigUInt64LE(amount, 1);
    data.writeUInt8(decimals, 9);
    tx.add(new TransactionInstruction({
      programId: prog,
      keys: [
        { pubkey: srcAta, isSigner: false, isWritable: true },
        { pubkey: mintPk, isSigner: false, isWritable: false },
        { pubkey: dstAta, isSigner: false, isWritable: true },
        { pubkey: from, isSigner: true, isWritable: false },
      ],
      data,
    }));
  }
  tx.sign(kp);
  return { wire: tx.serialize().toString('base64'), signature: encodeBase58(tx.signature) };
}

const LOOKUP_TABLE_PROGRAM = 'AddressLookupTab1e1111111111111111111111111';

export function parseVersioned(base64Tx) {
  return VersionedTransaction.deserialize(Buffer.from(base64Tx, 'base64'));
}

/** Resolve every account index of a v0 message, reading lookup tables from our own RPC (never the aggregator's copy). */
export async function accountKeyResolver(url, message) {
  const alts = [];
  for (const l of message.addressTableLookups || []) {
    const r = await jsonRpc(url, 'getAccountInfo', [l.accountKey.toBase58(), { encoding: 'base64', commitment: 'confirmed' }]);
    if (!r?.value || r.value.owner !== LOOKUP_TABLE_PROGRAM) throw new Error('address lookup table not found');
    alts.push(new AddressLookupTableAccount({ key: l.accountKey, state: AddressLookupTableAccount.deserialize(Buffer.from(r.value.data[0], 'base64')) }));
  }
  const keys = message.getAccountKeys({ addressLookupTableAccounts: alts });
  return (i) => {
    const k = keys.get(i);
    if (!k) throw new Error('account index out of range');
    return k.toBase58();
  };
}

/** Sign an already-checked versioned tx. Returns the base64 wire tx and its signature (the tx id). */
export function signParsed(tx, secretKey) {
  const kp = Keypair.fromSecretKey(secretKey);
  if (!tx.message.staticAccountKeys[0].equals(kp.publicKey)) throw new Error('aggregator transaction fee payer is not this wallet');
  tx.sign([kp]);
  return { wire: Buffer.from(tx.serialize()).toString('base64'), signature: encodeBase58(tx.signatures[0]) };
}

/** Owner program of an account, or null when it does not exist. */
export async function accountOwner(url, address) {
  const r = await jsonRpc(url, 'getAccountInfo', [address, { encoding: 'base64', commitment: 'confirmed', dataSlice: { offset: 0, length: 0 } }]);
  return r?.value ? { owner: r.value.owner, executable: !!r.value.executable } : null;
}

export async function broadcast(url, base64Tx) {
  return jsonRpc(url, 'sendTransaction', [base64Tx, { encoding: 'base64', preflightCommitment: 'confirmed' }]);
}
