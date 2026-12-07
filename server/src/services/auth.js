import { verifyMessage, getAddress } from 'ethers';
import { parseSiweMessage } from '../lib/siwe.js';
import { HttpError } from '../lib/errors.js';
import { newId, randomBase62, randomToken, sha256Hex } from '../lib/crypto.js';

const CLOCK_SKEW_MS = 5 * 60 * 1000;

export function createAuthService({ db, cfg, wallet, log }) {
  function issueNonce() {
    const nonce = randomBase62(24);
    const now = Date.now();
    db.prepare('DELETE FROM auth_nonces WHERE expires_at < ?').run(now);
    db.prepare('INSERT INTO auth_nonces (nonce, expires_at) VALUES (?, ?)').run(nonce, now + cfg.siweNonceTtlSec * 1000);
    return { nonce, expiresAt: new Date(now + cfg.siweNonceTtlSec * 1000).toISOString() };
  }

  function verify({ message, signature, userAgent }) {
    const fail = (msg) => new HttpError(401, 'siwe_invalid', msg);
    if (typeof message !== 'string' || typeof signature !== 'string') throw new HttpError(400, 'bad_request', 'message and signature are required');
    let parsed;
    try { parsed = parseSiweMessage(message); } catch (e) { throw fail(e.message); }
    // One-time nonce: consume first, so any failure below still burns it.
    const row = db.prepare('DELETE FROM auth_nonces WHERE nonce = ? RETURNING expires_at').get(parsed.nonce);
    if (!row) throw fail('unknown or already used nonce');
    const now = Date.now();
    if (row.expires_at < now) throw fail('nonce expired');
    if (!cfg.siweDomains.includes(parsed.domain)) throw fail(`domain ${parsed.domain} is not allowed`);
    const issued = Date.parse(parsed.issuedAt);
    if (issued > now + CLOCK_SKEW_MS) throw fail('issued-at is in the future');
    if (issued < now - cfg.siweNonceTtlSec * 1000 - CLOCK_SKEW_MS) throw fail('message is too old');
    if (parsed.expirationTime && Date.parse(parsed.expirationTime) <= now) throw fail('message expired');
    if (parsed.notBefore && Date.parse(parsed.notBefore) > now + CLOCK_SKEW_MS) throw fail('message not yet valid');
    let recovered;
    try { recovered = verifyMessage(message, signature); } catch { throw fail('bad signature'); }
    if (getAddress(recovered) !== getAddress(parsed.address)) throw fail('signature does not match address');

    const address = recovered.toLowerCase();
    let user = db.prepare('SELECT * FROM users WHERE address = ?').get(address);
    const isNew = !user;
    if (!user) {
      user = { id: newId('usr_'), address, created_at: now };
      db.prepare('INSERT INTO users (id, address, created_at, last_login_at) VALUES (?, ?, ?, ?)').run(user.id, address, now, now);
    } else {
      db.prepare('UPDATE users SET last_login_at = ? WHERE id = ?').run(now, user.id);
    }
    wallet.ensureWallets(user.id); // create custodial keys on first sign-in
    const token = 'wren_st_' + randomToken(32);
    const expiresAt = now + cfg.sessionTtlSec * 1000;
    db.prepare('DELETE FROM sessions WHERE expires_at < ?').run(now);
    db.prepare('INSERT INTO sessions (token_hash, user_id, created_at, expires_at, user_agent) VALUES (?,?,?,?,?)')
      .run(sha256Hex(token), user.id, now, expiresAt, (userAgent || '').slice(0, 200));
    log.info('sign_in', { userId: user.id, isNew });
    return { token, expiresAt, user: { id: user.id, address: getAddress(address) }, isNew };
  }

  function sessionUser(token) {
    const row = db.prepare('SELECT s.user_id, s.expires_at, u.address FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ?').get(sha256Hex(token));
    if (!row || row.expires_at < Date.now()) return null;
    return { userId: row.user_id, address: row.address };
  }

  function apiKeyUser(key) {
    const row = db.prepare('SELECT k.id, k.user_id, k.last_used_at, k.daily_limit, u.address FROM api_keys k JOIN users u ON u.id = k.user_id WHERE k.key_hash = ? AND k.revoked_at IS NULL').get(sha256Hex(key));
    if (!row) return null;
    const now = Date.now();
    if (!row.last_used_at || now - row.last_used_at > 60_000) db.prepare('UPDATE api_keys SET last_used_at = ? WHERE id = ?').run(now, row.id);
    return { userId: row.user_id, address: row.address, keyId: row.id, dailyLimit: row.daily_limit || null };
  }

  /** Count one request against a key for today (UTC). Refused, and not counted, once the key's own daily limit is reached. */
  function useKey(keyId, dailyLimit) {
    const day = new Date().toISOString().slice(0, 10);
    return db.transaction(() => {
      const used = db.prepare('SELECT count FROM api_key_usage WHERE key_id = ? AND day = ?').get(keyId, day)?.count || 0;
      if (dailyLimit && used >= dailyLimit) return { ok: false, used, limit: dailyLimit };
      db.prepare('INSERT INTO api_key_usage (key_id, day, count) VALUES (?, ?, 1) ON CONFLICT(key_id, day) DO UPDATE SET count = count + 1').run(keyId, day);
      return { ok: true, used: used + 1, limit: dailyLimit || null };
    }).immediate();
  }

  function logout(token) {
    db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(sha256Hex(token));
  }

  return { issueNonce, verify, sessionUser, apiKeyUser, useKey, logout };
}
