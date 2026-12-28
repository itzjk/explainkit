import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { createHash } from 'node:crypto';
import { COOKIE, Phone, lanAddress, qrMatrix, qrSvg, readCookie, sameSecret } from '../app/phone.mjs';

// asks with the exact headers that are given, as a browser never would
export const ask = (url, { method = 'GET', headers = {}, body } = {}) => new Promise((ok, no) => { const u = new URL(url), r = http.request({ host: u.hostname, port: u.port, path: u.pathname + u.search, method, headers }, res => { let t = ''; res.on('data', d => { t += d; }); res.on('end', () => ok({ status: res.statusCode, headers: res.headers, text: t })); }); r.on('error', no); r.end(body); });
const door = async (over = {}) => { let kept = null; const seen = []; const p = new Phone({ port: 0, load: () => kept, save: v => { kept = v; }, handler: (req, res) => { seen.push(req.url); res.end('inside'); }, address: () => '127.0.0.1', ...over }); return { p, seen, kept: () => kept }; };

// a small reader, written apart from the encoder: finds the mask, takes the mask off, puts the bytes back in order and reads the text
function read(m) {
  const n = m.length, version = (n - 17) / 4, blocks = [null, [[1, 16]], [[1, 28]], [[1, 44]], [[2, 32]], [[2, 43]], [[4, 27]], [[4, 31]], [[2, 38], [2, 39]], [[3, 36], [2, 37]], [[4, 43], [1, 44]]][version].flatMap(([k, s]) => Array(k).fill(s)), mid = [null, [], [6, 18], [6, 22], [6, 26], [6, 30], [6, 34], [6, 22, 38], [6, 24, 42], [6, 26, 46], [6, 28, 50]][version];
  const format = [0, 1, 2, 3, 4, 5, 7, 8].map(c => m[8][c]).concat([7, 5, 4, 3, 2, 1, 0].map(r => m[r][8])).reduce((a, b) => a << 1 | b, 0) ^ 0x5412; assert.equal(format >> 13, 0, 'level M'); const k = format >> 10 & 7;
  const mask = [(r, c) => (r + c) % 2 === 0, r => r % 2 === 0, (r, c) => c % 3 === 0, (r, c) => (r + c) % 3 === 0, (r, c) => ((r >> 1) + Math.floor(c / 3)) % 2 === 0, (r, c) => (r * c) % 2 + (r * c) % 3 === 0, (r, c) => ((r * c) % 2 + (r * c) % 3) % 2 === 0, (r, c) => ((r + c) % 2 + (r * c) % 3) % 2 === 0][k];
  const fixed = (r, c) => (r < 9 && c < 9) || (r < 9 && c >= n - 8) || (r >= n - 8 && c < 9) || r === 6 || c === 6 || (version >= 7 && ((r < 6 && c >= n - 11) || (c < 6 && r >= n - 11))) || mid.some(a => mid.some(b => Math.abs(r - a) < 3 && Math.abs(c - b) < 3 && !((a === 6 && b === 6) || (a === 6 && b === n - 7) || (a === n - 7 && b === 6))));
  const bits = []; for (let right = n - 1, up = true; right > 0; right -= 2, up = !up) { if (right === 6) right--; for (let i = 0; i < n; i++) for (const c of [right, right - 1]) { const r = up ? n - 1 - i : i; if (!fixed(r, c)) bits.push(m[r][c] ^ (mask(r, c) ? 1 : 0)); } }
  const bytes = []; for (let i = 0; i + 8 <= bits.length; i += 8) bytes.push(bits.slice(i, i + 8).reduce((a, b) => a << 1 | b, 0)); const parts = blocks.map(() => []); let at = 0; for (let i = 0; i < Math.max(...blocks); i++) blocks.forEach((s, b) => { if (i < s) parts[b].push(bytes[at++]); });
  const all = parts.flat().flatMap(b => [...b.toString(2).padStart(8, '0')].map(Number)), take = (from, len) => all.slice(from, from + len).reduce((a, b) => a * 2 + b, 0), wide = version < 10 ? 8 : 16; assert.equal(take(0, 4), 4); const len = take(4, wide); return Buffer.from(Array.from({ length: len }, (_, i) => take(4 + wide + i * 8, 8))).toString('utf8');
}

test('the code to scan says the address, in every size', () => {
  const long = 'http://192.168.100.100:4317/p/' + 'aZ9_-kQ7'.repeat(30);
  for (const n of [1, 14, 15, 26, 27, 42, 43, 53, 62, 63, 84, 85, 106, 107, 122, 123, 152, 153, 180, 181, 213]) assert.equal(read(qrMatrix(long.slice(0, n))), long.slice(0, n), `${n} letters`);
  assert.equal(read(qrMatrix('ñandú ☂')), 'ñandú ☂'); assert.throws(() => qrMatrix(long.slice(0, 214)), /too long/);
  // this exact drawing was read by two programs that have nothing to do with this one (OpenCV and zbar, 27 Dec 2026)
  assert.equal(createHash('sha256').update(qrMatrix('http://192.168.1.23:4317/p/aZ9_-kQ7xa').map(r => r.join('')).join('\n')).digest('hex').slice(0, 16), '9f2c8b04d34f0e8f');
  const svg = qrSvg('http://10.0.0.2:4317/p/abc'); assert.match(svg, /^<svg [^>]*viewBox="0 0 \d+ \d+"/); assert.doesNotMatch(svg, /<script|http:\/\/10/);
});

test('it takes the address of the home network and never a public one or a virtual one', () => {
  const one = (address, internal = false) => [{ address, internal, family: 'IPv4' }];
  assert.equal(lanAddress({ lo: one('127.0.0.1', true), docker0: one('172.17.0.1'), wlan0: one('192.168.1.23') }), '192.168.1.23'); assert.equal(lanAddress({ eth0: one('10.0.0.4'), utun3: one('192.168.9.9') }), '10.0.0.4');
  assert.equal(lanAddress({ eth0: one('8.8.4.4'), en1: one('169.254.3.3') }), null); assert.equal(lanAddress({ en0: [{ address: 'fe80::1', family: 'IPv6', internal: false }] }), null);
});

test('without the secret there is nothing to see; the code opens the door and leaves a cookie that scripts cannot read', async () => {
  const { p, seen } = await door(); const c = await p.turnOn(), host = p.link.slice(7), bad = async (path, headers = {}) => ask(p.link + path, { headers: { host, ...headers } });
  assert.match(c.url, new RegExp(`^${p.link}/p/[\\w-]{24}$`)); assert.match(c.qr, /^<svg/);
  for (const [path, h] of [['/', {}], ['/api/state', {}], ['/api/state', { cookie: `${COOKIE}=` }], ['/app.js', { cookie: `${COOKIE}=nope` }], ['/p/', {}], ['/p/nope', {}]]) assert.equal((await bad(path, h)).status, 401, path);
  assert.deepEqual(seen, []); assert.equal((await bad('/api/state')).text.includes('"error"'), true);
  const pair = await ask(c.url, { headers: { host } }); assert.equal(pair.status, 303); assert.equal(pair.headers.location, '/'); assert.match(pair.headers['set-cookie'][0], /; HttpOnly; SameSite=Lax/); assert.equal(pair.headers['referrer-policy'], 'no-referrer');
  const cookie = pair.headers['set-cookie'][0].split(';')[0]; assert.equal((await bad('/api/state', { cookie: `other=1; ${cookie}` })).text, 'inside');
  // the right cookie under another name is a page that points its own name at this computer
  assert.equal((await ask(`${p.link}/api/state`, { headers: { host: 'evil.example', cookie } })).status, 403); assert.deepEqual(seen, ['/api/state']); await p.stop();
});

test('a new code throws the old phones out, also the ones that were listening', async () => {
  const { p } = await door({ handler: (req, res) => { res.writeHead(200); res.write('listening'); } }); const first = await p.turnOn(), host = () => p.link.slice(7), cookie = `${COOKIE}=${first.url.split('/p/')[1]}`; let cut = false;
  const open = http.get(`${p.link}/api/events`, { headers: { host: host(), cookie } }, r => { r.on('data', () => {}); r.on('error', () => { cut = true; }); r.on('close', () => { cut = true; }); }); open.on('error', () => { cut = true; }); await new Promise(r => { setTimeout(r, 80); });
  assert.equal((await p.turnOn()).url, first.url, 'asking again does not change it'); const second = await p.turnOn({ fresh: true }); assert.notEqual(second.url.split('/p/')[1], first.url.split('/p/')[1]); await new Promise(r => { setTimeout(r, 80); }); assert.equal(cut, true);
  assert.equal((await ask(`${p.link}/`, { headers: { host: host(), cookie } })).status, 401); const link = p.link; await p.turnOff(); assert.equal(p.on, false); await assert.rejects(ask(`${link}/`)); await p.stop();
});

test('with no home network it says so and stays closed', async () => { const { p, kept } = await door({ address: () => null }); await assert.rejects(p.turnOn(), /not on a Wi-Fi/); assert.equal(kept().on, false); await p.stop(); });
test('when the router changes the address the door moves', async () => { let a = '127.0.0.1'; const { p } = await door({ address: () => a, watchEvery: 20 }); await p.turnOn(); a = null; await new Promise(r => { setTimeout(r, 90); }); assert.equal(p.link, null); a = '127.0.0.1'; await new Promise(r => { setTimeout(r, 90); }); assert.match(p.link, /127/); await p.stop(); });
test('secrets are compared whole', () => { assert.ok(sameSecret('abc', 'abc')); for (const [a, b] of [['', ''], [null, null], ['abc', 'abcd'], [undefined, 'x']]) assert.equal(sameSecret(a, b), false); assert.equal(readCookie(`a=1; ${COOKIE}=x=y`), 'x=y'); assert.equal(readCookie(undefined), null); });
