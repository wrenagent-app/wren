// EIP-4361 (Sign-In with Ethereum) message parsing.
const HEADER = /^(?<domain>[^\s]+) wants you to sign in with your Ethereum account:$/;
const FIELDS = {
  'URI': 'uri', 'Version': 'version', 'Chain ID': 'chainId', 'Nonce': 'nonce',
  'Issued At': 'issuedAt', 'Expiration Time': 'expirationTime', 'Not Before': 'notBefore', 'Request ID': 'requestId',
};

export function parseSiweMessage(message) {
  if (typeof message !== 'string' || message.length > 4000) throw new Error('message must be a string');
  const lines = message.replace(/\r\n/g, '\n').split('\n');
  const head = HEADER.exec(lines[0] || '');
  if (!head) throw new Error('not an EIP-4361 message (bad header)');
  const address = (lines[1] || '').trim();
  if (!/^0x[0-9a-fA-F]{40}$/.test(address)) throw new Error('invalid address line');
  const out = { domain: head.groups.domain, address, statement: null, resources: [] };
  let i = 2;
  if (lines[i] === '') i++;
  // optional statement followed by a blank line
  if (lines[i] !== undefined && !lines[i].startsWith('URI: ')) {
    out.statement = lines[i];
    i++;
    if (lines[i] === '') i++;
  }
  for (; i < lines.length; i++) {
    const line = lines[i];
    if (line === 'Resources:') {
      for (i++; i < lines.length && lines[i].startsWith('- '); i++) out.resources.push(lines[i].slice(2));
      break;
    }
    const m = /^([A-Za-z ]+): (.*)$/.exec(line);
    if (!m || !FIELDS[m[1]]) {
      if (line.trim() === '') continue;
      throw new Error(`unexpected line in message: ${line.slice(0, 40)}`);
    }
    out[FIELDS[m[1]]] = m[2];
  }
  for (const req of ['uri', 'version', 'chainId', 'nonce', 'issuedAt']) {
    if (!out[req]) throw new Error(`missing field: ${req}`);
  }
  if (out.version !== '1') throw new Error('unsupported version');
  if (!/^[A-Za-z0-9]{8,}$/.test(out.nonce)) throw new Error('invalid nonce');
  out.chainId = Number(out.chainId);
  for (const k of ['issuedAt', 'expirationTime', 'notBefore']) {
    if (out[k] !== undefined && Number.isNaN(Date.parse(out[k]))) throw new Error(`invalid ${k}`);
  }
  return out;
}

/** Helper for clients/tests: build a canonical EIP-4361 message. */
export function buildSiweMessage({ domain, address, statement, uri, version = '1', chainId = 1, nonce, issuedAt, expirationTime }) {
  const parts = [`${domain} wants you to sign in with your Ethereum account:`, address, ''];
  if (statement) parts.push(statement, '');
  parts.push(`URI: ${uri}`, `Version: ${version}`, `Chain ID: ${chainId}`, `Nonce: ${nonce}`, `Issued At: ${issuedAt}`);
  if (expirationTime) parts.push(`Expiration Time: ${expirationTime}`);
  return parts.join('\n');
}
