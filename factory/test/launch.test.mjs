// The launcher with small stand-in versions, with no internet: one copy at a time, a fall, a restart, a bad update.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const root = path.join(mkdtempSync(path.join(tmpdir(), 'ek-')), 'my kit'), home = path.join(root, '..', 'Vidéos'), WIN = process.platform === 'win32', wait = ms => new Promise(r => setTimeout(r, ms)), json = f => JSON.parse(readFileSync(path.join(root, f), 'utf8'));
const env = { ...process.env, EXPLAINKIT_HOME: home, EXPLAINKIT_NO_BROWSER: '1', EXPLAINKIT_PATIENCE: '6000', EXPLAINKIT_PORT: '4720' };
// a version: answers its number, and does what "bad" says
const version = (v, bad = '') => { const app = path.join(root, 'versions', v, 'app'); mkdirSync(app, { recursive: true }); writeFileSync(path.join(root, 'versions', v, '.ready'), '{}'); writeFileSync(path.join(app, 'run.mjs'), `import http from 'node:http'; import { writeFileSync } from 'node:fs'; const a = process.argv, port = Number(a[a.indexOf('--port') + 1]), home = a[a.indexOf('--home') + 1]; ${bad}\nhttp.createServer((q, r) => { if (q.url === '/again') { r.end('ok'); setTimeout(() => process.exit(75), 50); } else if (q.url === '/fall') process.exit(3); else r.end(JSON.stringify({ version: '${v}', jobs: [], pid: process.pid, path: process.env.PATH })); }).listen(port, '127.0.0.1'); process.on('disconnect', () => process.exit(0));`); };
const run = (...a) => new Promise(r => { const p = spawn(process.execPath, [path.join(root, 'launch.mjs'), ...a], { env, stdio: ['ignore', 'pipe', 'pipe'] }); let out = ''; p.stdout.on('data', b => { out += b; }); p.stderr.on('data', b => { out += b; }); p.on('close', code => r({ code, out })); });
const ask = (at = '/api/state', port = 4720) => new Promise((ok, no) => { http.get({ host: '127.0.0.1', port, path: at }, r => { let t = ''; r.on('data', b => { t += b; }); r.on('end', () => ok(at === '/api/state' ? JSON.parse(t) : t)); }).on('error', no); });
const until = async (what, ms = 15000) => { for (const t = Date.now(); Date.now() - t < ms;) { const v = await Promise.resolve().then(what).catch(() => null); if (v) return v; await wait(100); } throw new Error(`nothing: ${what}`); };
const choose = c => writeFileSync(path.join(root, 'current.json'), JSON.stringify(c)), status = async () => JSON.parse((await run('--status')).out);

test.before(() => { mkdirSync(home, { recursive: true }); mkdirSync(root, { recursive: true }); cpSync(fileURLToPath(new URL('../install/launch.mjs', import.meta.url)), path.join(root, 'launch.mjs')); writeFileSync(path.join(root, 'install.json'), JSON.stringify({ tools: ['/our/tools'], path: '/their/tools' })); version('0.1.0'); choose({ current: '0.1.0', previous: null }); });
test.after(async () => { await run('--stop'); rmSync(path.dirname(root), { recursive: true, force: true }); });

test('it opens, in a folder with spaces and accents, and tells where', async () => { const r = await run('--background'); assert.equal(r.code, 0, r.out); assert.match(r.out, /open: http:\/\/127\.0\.0\.1:4720/); const s = await ask(); assert.equal(s.version, '0.1.0'); assert.ok(s.path.startsWith('/our/tools') && s.path.includes('/their/tools')); });
test('three more clicks open nothing new', async () => { const a = (await ask()).pid; for (const r of await Promise.all([1, 2, 3].map(() => run('--background')))) assert.equal(r.code, 0); assert.equal((await ask()).pid, a); });
test('it comes back when it falls, on the same address', async () => { const a = (await ask()).pid; await ask('/fall').catch(() => {}); assert.notEqual((await until(async () => { const s = await ask(); return s.pid !== a && s; })).pid, a); });
test('a chosen version starts when it asks for it, and stays if it works', async () => { version('0.2.0'); choose({ current: '0.2.0', previous: '0.1.0', trying: true }); await ask('/again'); await until(async () => (await ask()).version === '0.2.0'); await until(() => json('current.json').trying === undefined); assert.deepEqual(json('current.json'), { current: '0.2.0', previous: '0.1.0' }); });
for (const [name, bad] of [['closes while starting', "writeFileSync(home + '/settings.json', 'broken'); throw new Error('cannot start here');"], ['never answers', "writeFileSync(home + '/settings.json', 'broken'); setInterval(() => {}, 1000); await new Promise(() => {});"], ['answers and then dies', "writeFileSync(home + '/settings.json', 'broken'); setTimeout(() => { console.error('Error: it lasted one second'); process.exit(1); }, 1500);"]]) test(`a version that ${name}: back to the one before, with the settings as they were`, async () => {
  writeFileSync(path.join(home, 'settings.json'), '{"mine":true}'); rmSync(path.join(root, 'went-back.json'), { force: true }); version('0.3.0', bad); choose({ current: '0.3.0', previous: '0.2.0', trying: true }); await ask('/again'); await until(() => existsSync(path.join(root, 'went-back.json')), 25000); await until(async () => (await ask()).version === '0.2.0');
  assert.equal(readFileSync(path.join(home, 'settings.json'), 'utf8'), '{"mine":true}'); if (!WIN) assert.equal(statSync(path.join(home, 'settings.json')).mode & 0o077, 0); assert.ok(!existsSync(path.join(root, 'backup'))); const w = json('went-back.json'); assert.equal(w.from, '0.3.0'); assert.equal(w.to, '0.2.0'); assert.ok(w.why); assert.deepEqual(json('current.json'), { current: '0.2.0', previous: null });
});
test('it closes, and leaves the address free', async () => { assert.match((await run('--stop')).out, /is closed/); await assert.rejects(ask()); assert.match((await run('--stop')).out, /was not open/); assert.equal((await status()).up, false); });
test('another program has the address: the next one is used', async () => { const s = net.createServer(); await new Promise(r => s.listen(4720, '127.0.0.1', r)); const r = await run('--background'); assert.match(r.out, /127\.0\.0\.1:4721/); assert.equal((await ask('/api/state', 4721)).version, '0.2.0'); await run('--stop'); await new Promise(x => s.close(x)); });
test('when nothing starts it says so in plain words and ends', async () => { version('0.4.0', "throw new Error('no way');"); choose({ current: '0.4.0', previous: null }); const r = await run('--background'); assert.equal(r.code, 1); assert.match(r.out, /could not open/); assert.match(r.out, /Paste the install line again/); });
