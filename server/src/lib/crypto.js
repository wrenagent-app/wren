import crypto from 'node:crypto';

const B62 = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';

export function sha256Hex(s) {
  return crypto.createHash('sha256').update(s).digest('hex');
}

/** Uniformly random base62 string (rejection sampling, no modulo bias). */
export function randomBase62(len) {
  let out = '';
  while (out.length < len) {
    for (const b of crypto.randomBytes(len * 2)) {
      if (b < 248) out += B62[b % 62]; // 248 = 62*4
      if (out.length === len) break;
    }
  }
  return out;
}

export function randomToken(bytes = 32) {
  return crypto.randomBytes(bytes).toString('base64url');
}

export function newId(prefix = '') {
  return prefix + crypto.randomUUID();
}

/** AES-256-GCM. `aad` binds the ciphertext to its context (e.g. user id + key family). */
export function encrypt(masterKeyHex, plaintext, aad) {
  const key = Buffer.from(masterKeyHex, 'hex');
  if (key.length !== 32) throw new Error('master key must be 32 bytes');
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv('aes-256-gcm', key, iv);
  if (aad) c.setAAD(Buffer.from(aad));
  const ct = Buffer.concat([c.update(Buffer.from(plaintext)), c.final()]);
  return [iv, c.getAuthTag(), ct].map((b) => b.toString('base64')).join('.');
}

export function decrypt(masterKeyHex, blob, aad) {
  const key = Buffer.from(masterKeyHex, 'hex');
  const [iv, tag, ct] = blob.split('.').map((s) => Buffer.from(s, 'base64'));
  if (!iv || iv.length !== 12 || !tag || tag.length !== 16 || !ct) throw new Error('malformed ciphertext');
  const d = crypto.createDecipheriv('aes-256-gcm', key, iv, { authTagLength: 16 });
  if (aad) d.setAAD(Buffer.from(aad));
  d.setAuthTag(tag);
  return Buffer.concat([d.update(ct), d.final()]);
}

export function timingSafeEqualStr(a, b) {
  const ba = Buffer.from(String(a));
  const bb = Buffer.from(String(b));
  return ba.length === bb.length && crypto.timingSafeEqual(ba, bb);
}
