import test from 'node:test';
import assert from 'node:assert/strict';
import { startServer, realFetch } from './helpers.js';
import { ipfsPath, sniffImage, metaImage, createIpfsCache, GATEWAYS } from '../src/routes/media.js';

const CID = 'bafkreiaj32nxpvdgt5nhyyeqsz2vvab3tlgyhst4whgpfz6r7nlj3xw4zu';
const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(40, 1)]);

test('ipfsPath accepts CIDs only', () => {
  assert.equal(ipfsPath(CID), CID);
  assert.equal(ipfsPath(`${CID}/logo.png`), `${CID}/logo.png`);
  assert.equal(ipfsPath('QmYwAPJzv5CZsnA625s3Xf2nemtYgPpHdWEz79ojWnPbdG'), 'QmYwAPJzv5CZsnA625s3Xf2nemtYgPpHdWEz79ojWnPbdG');
  for (const bad of ['', 'hello', `${CID}/../x`, `${CID}/a b`, 'http://evil/x', `${CID}/a/b/c`, '..']) assert.equal(ipfsPath(bad), null, bad);
});

test('sniffImage allows raster images, refuses svg and html', () => {
  assert.equal(sniffImage(PNG), 'image/png');
  assert.equal(sniffImage(Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0])), 'image/jpeg');
  assert.equal(sniffImage(Buffer.from('RIFF\0\0\0\0WEBPVP8 ')), 'image/webp');
  assert.equal(sniffImage(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"></svg>')), null);
  assert.equal(sniffImage(Buffer.from('<html><script>alert(1)</script></html>')), null);
});

test('cache tries gateways in order, keeps hits and remembers misses', async (t) => {
  const calls = [];
  const orig = globalThis.fetch;
  t.after(() => { globalThis.fetch = orig; });
  globalThis.fetch = async (url) => {
    calls.push(url);
    if (url.startsWith(GATEWAYS[0])) return new Response('slow down', { status: 429 });
    if (url.includes(CID)) return new Response(PNG, { status: 200, headers: { 'content-type': 'application/octet-stream' } });
    return new Response('<svg/>', { status: 200 });
  };
  const get = createIpfsCache({ timeoutMs: 1000 });
  const a = await get(CID);
  assert.equal(a.type, 'image/png');
  assert.deepEqual(calls, [GATEWAYS[0] + CID, GATEWAYS[1] + CID]);
  await get(CID);
  assert.equal(calls.length, 2, 'second request is served from memory');
  const other = 'QmYwAPJzv5CZsnA625s3Xf2nemtYgPpHdWEz79ojWnPbdG';
  assert.equal(await get(other), null, 'svg is refused');
  const n = calls.length;
  assert.equal(await get(other), null);
  assert.equal(calls.length, n, 'a miss is remembered');
});

test('GET /api/ipfs serves images without a session', async (t) => {
  const store = { [CID]: { body: PNG, type: 'image/png' } };
  const s = await startServer({}, { ipfsCache: async (p) => store[p] || null });
  t.after(() => s.close());
  const ok = await realFetch(`${s.base}/api/ipfs/${CID}`);
  assert.equal(ok.status, 200);
  assert.equal(ok.headers.get('content-type'), 'image/png');
  assert.match(ok.headers.get('cache-control'), /immutable/);
  assert.equal(ok.headers.get('cross-origin-resource-policy'), 'cross-origin');
  assert.deepEqual(Buffer.from(await ok.arrayBuffer()), PNG);
  assert.equal((await s.api('GET', '/api/ipfs/not-a-cid')).status, 400);
  assert.equal((await s.api('GET', `/api/ipfs/${CID}/..%2F..%2Fetc`)).status, 400);
  assert.equal((await s.api('GET', '/api/ipfs/QmYwAPJzv5CZsnA625s3Xf2nemtYgPpHdWEz79ojWnPbdG')).status, 404);
});

test('metaImage keeps only a safe image link', () => {
  const b = (o) => Buffer.from(typeof o === 'string' ? o : JSON.stringify(o));
  assert.equal(metaImage(b({ name: 'X', image: 'https://ipfs.io/ipfs/' + CID })), 'https://ipfs.io/ipfs/' + CID);
  assert.equal(metaImage(b({ image: 'ipfs://' + CID })), 'ipfs://' + CID);
  assert.equal(metaImage(b({ name: 'no image' })), null);
  for (const bad of ['javascript:alert(1)', 'http://plain.example/x.png', 'https://a.example/x" onerror="x', 'data:image/png;base64,AA', 'https://' + 'a'.repeat(600)]) assert.equal(metaImage(b({ image: bad })), null, bad);
  assert.equal(metaImage(b('not json')), undefined);
  assert.equal(metaImage(b([1, 2])), undefined);
});

test('meta cache reads JSON from the gateways and keeps the image link', async (t) => {
  const calls = [];
  const orig = globalThis.fetch;
  t.after(() => { globalThis.fetch = orig; });
  globalThis.fetch = async (url, opt) => {
    calls.push([url, opt.headers.accept]);
    if (url.startsWith(GATEWAYS[0])) return new Response('busy', { status: 429 });
    return new Response(JSON.stringify({ name: 'T', symbol: 'T', image: 'https://ipfs.io/ipfs/' + CID, description: 'x'.repeat(200) }), { status: 200 });
  };
  const get = createIpfsCache({ timeoutMs: 1000, kind: 'meta' });
  assert.deepEqual(await get(CID), { image: 'https://ipfs.io/ipfs/' + CID });
  assert.equal(calls.length, 2);
  assert.equal(calls[1][1], 'application/json');
  await get(CID);
  assert.equal(calls.length, 2, 'served from memory');
});

test('GET /api/ipfs-meta returns only the image link', async (t) => {
  const store = { [CID]: { image: 'ipfs://' + CID } };
  const s = await startServer({}, { ipfsMetaCache: async (p) => store[p] || null });
  t.after(() => s.close());
  const ok = await realFetch(`${s.base}/api/ipfs-meta/${CID}`);
  assert.equal(ok.status, 200);
  assert.match(ok.headers.get('cache-control'), /immutable/);
  assert.deepEqual(await ok.json(), { image: 'ipfs://' + CID });
  assert.equal((await s.api('GET', '/api/ipfs-meta/not-a-cid')).status, 400);
  const none = await realFetch(`${s.base}/api/ipfs-meta/QmYwAPJzv5CZsnA625s3Xf2nemtYgPpHdWEz79ojWnPbdG`);
  assert.equal(none.status, 200);
  assert.deepEqual(await none.json(), { image: null });
  assert.match(none.headers.get('cache-control'), /max-age=300/);
});
