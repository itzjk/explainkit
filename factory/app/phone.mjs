// The phone: a second door into the same page, closed until the person opens it.
// The computer's own page lives on 127.0.0.1. This door listens on the address of the home network, and every request that comes
// through it needs a random secret. The secret travels in the code the phone scans and then stays in an HttpOnly cookie.
import { createServer } from 'node:http';
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { networkInterfaces } from 'node:os';

export const COOKIE = 'explainkit_phone';
const YEAR = 365 * 24 * 3600;

// ---------- the secret ----------
export const newSecret = () => randomBytes(18).toString('base64url');
const digest = s => createHash('sha256').update(String(s)).digest();
export const sameSecret = (a, b) => typeof a === 'string' && typeof b === 'string' && a.length > 0 && b.length > 0 && timingSafeEqual(digest(a), digest(b));

export function readCookie(header, name = COOKIE) {
  for (const part of String(header || '').split(';')) {
    const i = part.indexOf('=');
    if (i > 0 && part.slice(0, i).trim() === name) return part.slice(i + 1).trim();
  }
  return null;
}
export const cookieLine = secret => `${COOKIE}=${secret}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${YEAR}`;
export const forgetLine = () => `${COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`;

// ---------- the address on the home network ----------
const VIRTUAL = /^(lo|docker|br-|veth|virbr|vmnet|vboxnet|utun|tun|tap|wg|tailscale|zt|llw|awdl|bridge)|vethernet|wsl|hyper-v|virtualbox|vmware|loopback/i;
const HOME = [/^192\.168\./, /^10\./, /^172\.(1[6-9]|2\d|3[01])\./];
export function lanAddress(all = networkInterfaces()) {
  const found = [];
  for (const [name, list] of Object.entries(all)) for (const a of list || []) {
    if (a.internal || !(a.family === 'IPv4' || a.family === 4)) continue;
    const rank = HOME.findIndex(r => r.test(a.address));
    if (rank < 0) continue; // a public address or a link without a router: never open the door there
    found.push({ address: a.address, score: rank + (VIRTUAL.test(name) ? 10 : 0) });
  }
  return found.sort((a, b) => a.score - b.score)[0]?.address || null;
}

// ---------- the door ----------
// handler(req, res) is called only after the secret was right. `load` and `save` keep { on, secret } on disk.
export class Phone {
  constructor({ port, handler, load, save, address = lanAddress, watchEvery = 20000, onChange = () => {} }) {
    Object.assign(this, { port, handler, load, save, address, watchEvery, onChange });
    this.server = null; this.host = null; this.problem = null; this.timer = null; this.busy = Promise.resolve();
  }
  get on() { return !!this.load()?.on; }
  get link() { return this.server ? `http://${this.host}:${this.server.address().port}` : null; }
  get pairLink() { return this.server ? `${this.link}/p/${this.load().secret}` : null; }

  // what the page on this computer sees; a phone gets the address without the secret
  view({ local }) { return { on: this.on, url: this.server ? (local ? this.pairLink : this.link) : null, ...(this.problem && this.on ? { problem: this.problem } : {}) }; }
  code() { return { on: this.on, url: this.pairLink, qr: this.server ? qrSvg(this.pairLink) : null, ...(this.problem ? { problem: this.problem } : {}) }; }

  // one change at a time, so two quick presses cannot leave two doors open
  queue(work) { const next = this.busy.then(work, work); this.busy = next.catch(() => {}); return next; }
  turnOn({ fresh = false } = {}) {
    return this.queue(async () => {
      const now = this.load() || {};
      if (fresh || !now.on || !now.secret) { await this.close(); this.save({ on: true, secret: newSecret() }); }
      await this.open(); this.watch();
      if (!this.server) { this.save({ on: false, secret: null }); throw new Error(this.problem); }
      return this.code();
    });
  }
  turnOff() { return this.queue(async () => { this.save({ on: false, secret: null }); this.problem = null; clearInterval(this.timer); await this.close(); return { on: false, url: null, qr: null }; }); }
  // after a restart the door stays as the person left it
  resume() { return this.queue(async () => { if (!this.on) return; await this.open(); this.watch(); }); }
  async stop() { clearInterval(this.timer); await this.queue(() => this.close()); }

  async open() {
    if (this.server) return;
    const host = this.address(); this.problem = null;
    if (!host) { this.problem = 'This computer is not on a Wi-Fi or home network. Connect it and try again.'; return; }
    const server = createServer((req, res) => this.enter(req, res));
    try { await new Promise((ok, no) => { server.once('error', no); server.listen(this.port, host, ok); }); }
    catch (e) { this.problem = e.code === 'EACCES' || e.code === 'EPERM' ? 'The firewall of this computer did not let the phone in. Allow it and try again.' : 'The phone door could not be opened. Close other programs that use the network and try again.'; return; }
    server.on('error', () => {}); this.server = server; this.host = host;
  }
  close() {
    const s = this.server; this.server = null; this.host = null;
    return s ? new Promise(done => { s.close(() => done()); s.closeAllConnections(); }) : Promise.resolve();
  }
  // the router can give the computer another address: the door moves with it
  watch() {
    clearInterval(this.timer);
    this.timer = setInterval(() => { const now = this.address(); if (now !== this.host) this.queue(async () => { if (!this.on) return; await this.close(); await this.open(); this.onChange(); }); }, this.watchEvery);
    this.timer.unref();
  }

  enter(req, res) {
    const own = `${this.host}:${this.server?.address()?.port}`, secret = this.load()?.secret;
    const say = (code, title, text) => { res.writeHead(code, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'referrer-policy': 'no-referrer', 'x-content-type-options': 'nosniff', 'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'", connection: 'close' }); res.end(req.method === 'HEAD' ? undefined : page(title, text)); };
    if (req.headers.host !== own || !secret) return say(403, 'This address is not the right one', 'On your computer, press “Use it from your phone” and scan the code again.');
    const url = String(req.url || '/');
    if (url.startsWith('/p/')) {
      if (!['GET', 'HEAD'].includes(req.method) || !sameSecret(url.slice(3).split(/[/?#]/)[0], secret)) return say(401, 'This code is an old one', 'On your computer, press “Use it from your phone” and point the camera at the new code.');
      res.writeHead(303, { location: '/', 'set-cookie': cookieLine(secret), 'cache-control': 'no-store', 'referrer-policy': 'no-referrer' }); return res.end();
    }
    if (!sameSecret(readCookie(req.headers.cookie), secret)) {
      if (!url.startsWith('/api/')) return say(401, 'This phone is not connected', 'On your computer, press “Use it from your phone” and point the camera at the code.');
      res.writeHead(401, { 'content-type': 'application/json', 'cache-control': 'no-store', connection: 'close' }); return res.end('{"error":"This phone is not connected. Scan the code on your computer."}');
    }
    return this.handler(req, res);
  }
}
// what somebody without the code sees: the same colors as the page, and nothing of it
const page = (title, text) => `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="dark"><title>ExplainKit</title><style>body{margin:0;min-height:100vh;display:grid;place-content:center;justify-items:center;gap:14px;padding:0 28px;text-align:center;background:radial-gradient(circle at 50% 38%,rgba(42,23,88,.86),rgba(7,5,13,.72) 62%),repeating-linear-gradient(0deg,rgba(142,90,250,.34) 0 1px,transparent 1px 30px),repeating-linear-gradient(90deg,rgba(142,90,250,.34) 0 1px,transparent 1px 30px) #07050d;color:#fff;font:18px/1.5 system-ui,sans-serif}h1{margin:0;max-width:12em;font:700 34px/1.15 Georgia,serif;color:#f5c75a}p{margin:0;max-width:20em;color:#c9c0e0}</style><h1>${title}</h1><p>${text}</p></html>`;

// ---------- the code to scan ----------
// A small QR encoder: bytes, error correction M, versions 1 to 10 (213 characters, far more than an address needs).
const EC = [null, [10, [1, 16]], [16, [1, 28]], [26, [1, 44]], [18, [2, 32]], [24, [2, 43]], [16, [4, 27]], [18, [4, 31]], [22, [2, 38], [2, 39]], [22, [3, 36], [2, 37]], [26, [4, 43], [1, 44]]];
const ALIGN = [null, [], [6, 18], [6, 22], [6, 26], [6, 30], [6, 34], [6, 22, 38], [6, 24, 42], [6, 26, 46], [6, 28, 50]];
const EXP = new Uint8Array(512), LOG = new Uint8Array(256);
for (let i = 0, x = 1; i < 255; i++) { EXP[i] = EXP[i + 255] = x; LOG[x] = i; x = x << 1 ^ (x & 128 ? 0x11d : 0); }
const mul = (a, b) => (a && b ? EXP[LOG[a] + LOG[b]] : 0);

function parity(data, n) {
  let gen = [1];
  for (let i = 0; i < n; i++) { const next = new Array(gen.length + 1).fill(0); gen.forEach((g, k) => { next[k] ^= g; next[k + 1] ^= mul(g, EXP[i]); }); gen = next; }
  const rest = [...data, ...new Array(n).fill(0)];
  for (let i = 0; i < data.length; i++) { const f = rest[i]; if (f) gen.forEach((g, k) => { rest[i + k] ^= mul(g, f); }); }
  return rest.slice(data.length);
}
const MASKS = [(r, c) => (r + c) % 2, r => r % 2, (r, c) => c % 3, (r, c) => (r + c) % 3, (r, c) => (Math.floor(r / 2) + Math.floor(c / 3)) % 2, (r, c) => (r * c) % 2 + (r * c) % 3, (r, c) => ((r * c) % 2 + (r * c) % 3) % 2, (r, c) => ((r + c) % 2 + (r * c) % 3) % 2];
const bch = (value, poly, bits) => { let v = value << bits; const top = 31 - Math.clz32(poly); while (v && 31 - Math.clz32(v) >= top) v ^= poly << (31 - Math.clz32(v) - top); return value << bits | v; };

function codewords(bytes, version) {
  const [ec, ...groups] = EC[version], room = groups.reduce((t, [n, k]) => t + n * k, 0), bits = [];
  const put = (v, n) => { for (let i = n - 1; i >= 0; i--) bits.push(v >> i & 1); };
  put(4, 4); put(bytes.length, version < 10 ? 8 : 16); for (const b of bytes) put(b, 8);
  put(0, Math.min(4, room * 8 - bits.length)); while (bits.length % 8) bits.push(0);
  const data = []; for (let i = 0; i < bits.length; i += 8) data.push(bits.slice(i, i + 8).reduce((t, b) => t << 1 | b, 0));
  for (let k = 0; data.length < room; k++) data.push(k % 2 ? 0x11 : 0xec);
  const blocks = []; let at = 0; for (const [n, k] of groups) for (let i = 0; i < n; i++) { blocks.push(data.slice(at, at + k)); at += k; }
  const checks = blocks.map(b => parity(b, ec)), out = [];
  for (let i = 0; i < Math.max(...blocks.map(b => b.length)); i++) for (const b of blocks) if (i < b.length) out.push(b[i]);
  for (let i = 0; i < ec; i++) for (const c of checks) out.push(c[i]);
  return out;
}

function penalty(m) {
  const n = m.length; let score = 0, dark = 0;
  const line = get => {
    let run = 0, last = -1, s = '';
    for (let i = 0; i < n; i++) { const v = get(i); s += v; if (v === last) run++; else { if (run >= 5) score += run - 2; run = 1; last = v; } }
    if (run >= 5) score += run - 2;
    for (let i = 0; i <= n - 11; i++) { const w = s.slice(i, i + 11); if (w === '10111010000' || w === '00001011101') score += 40; }
  };
  for (let r = 0; r < n; r++) { line(i => m[r][i]); line(i => m[i][r]); }
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) { dark += m[r][c]; if (r && c && m[r][c] === m[r - 1][c] && m[r][c] === m[r][c - 1] && m[r][c] === m[r - 1][c - 1]) score += 3; }
  return score + Math.floor(Math.abs(dark * 20 - n * n * 10) / (n * n)) * 10;
}

// rows of 0 and 1, without the white border
export function qrMatrix(text) {
  const bytes = Buffer.from(String(text), 'utf8');
  const version = EC.findIndex((e, v) => e && bytes.length + (v < 10 ? 2 : 3) <= e.slice(1).reduce((t, [n, k]) => t + n * k, 0));
  if (version < 0) throw new Error('that is too long for a code to scan');
  const n = 17 + version * 4, base = Array.from({ length: n }, () => new Array(n).fill(null));
  const square = (r, c, size, on) => { for (let i = 0; i < size; i++) for (let k = 0; k < size; k++) if (r + i >= 0 && r + i < n && c + k >= 0 && c + k < n) base[r + i][c + k] = on(i, k) ? 1 : 0; };
  for (const [r, c] of [[0, 0], [0, n - 7], [n - 7, 0]]) square(r - 1, c - 1, 9, (i, k) => i > 0 && i < 8 && k > 0 && k < 8 && (i === 1 || i === 7 || k === 1 || k === 7 || (i > 2 && i < 6 && k > 2 && k < 6)));
  for (const r of ALIGN[version]) for (const c of ALIGN[version]) if (base[r][c] === null) square(r - 2, c - 2, 5, (i, k) => i === 0 || i === 4 || k === 0 || k === 4 || (i === 2 && k === 2));
  for (let i = 8; i < n - 8; i++) base[6][i] = base[i][6] = i % 2 ? 0 : 1;
  const write = (m, mask) => {
    const f = bch(mask, 0x537, 10) ^ 0x5412, bit = i => f >> i & 1; // level M is 00, so the five bits are the mask alone
    for (let i = 0; i < 6; i++) m[i][8] = m[8][n - 1 - i] = bit(i);
    m[7][8] = m[8][n - 7] = bit(6); m[8][8] = m[8][n - 8] = bit(7); m[8][7] = m[n - 7][8] = bit(8);
    for (let i = 9; i < 15; i++) m[8][14 - i] = m[n - 15 + i][8] = bit(i);
    m[n - 8][8] = 1;
    if (version >= 7) { const v = bch(version, 0x1f25, 12); for (let i = 0; i < 18; i++) { const b = v >> i & 1, a = Math.floor(i / 3), c = n - 11 + i % 3; m[a][c] = m[c][a] = b; } }
  };
  write(base, 0); // takes its places before the data goes in
  const free = base.map(row => row.map(v => v === null)), data = codewords(bytes, version); let at = 0;
  for (let right = n - 1, up = true; right > 0; right -= 2, up = !up) {
    if (right === 6) right = 5;
    for (let i = 0; i < n; i++) for (const c of [right, right - 1]) { const r = up ? n - 1 - i : i; if (free[r][c]) { base[r][c] = data[at >> 3] >> 7 - (at & 7) & 1; at++; } }
  }
  let best = null;
  MASKS.forEach((mask, k) => { const m = base.map((row, r) => row.map((v, c) => (free[r][c] && mask(r, c) === 0 ? v ^ 1 : v))); write(m, k); const p = penalty(m); if (!best || p < best.p) best = { m, p }; });
  return best.m;
}

export function qrSvg(text) {
  const m = qrMatrix(text), n = m.length + 8; let d = '';
  m.forEach((row, r) => { for (let c = 0; c < row.length; c++) if (row[c]) { let w = 1; while (row[c + w]) w++; d += `M${c + 4} ${r + 4}h${w}v1h-${w}z`; c += w; } });
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${n} ${n}" role="img" aria-label="Code to scan with your phone" shape-rendering="crispEdges"><path fill="#fff" d="M0 0h${n}v${n}H0z"/><path fill="#000" d="${d}"/></svg>`;
}
