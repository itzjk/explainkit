// The whole life of the program on a real Linux or Mac, inside an empty home: install, cut, install again, two clicks at once,
// update, an update that does not start, one that only fails with the person's own settings, go back, and remove.
//   JOURNEY_HOME=<empty folder> JOURNEY_KIT=<explainkit> JOURNEY_WORK=<folder for the test versions> node --test test/journey.test.mjs
// JOURNEY_MIRROR=<folder>  has the big files of others already downloaded, so they are not downloaded again.
// It downloads about 130 MB (packages and the drawing browser) and needs 1.2 GB of disk while it works.
import { spawn, spawnSync } from 'node:child_process';
import { appendFileSync, chmodSync, cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import http from 'node:http';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { mirror } from './mirror.mjs';

const { JOURNEY_HOME: HOME, JOURNEY_KIT: KIT, JOURNEY_WORK: WORK } = process.env, skip = HOME && KIT && WORK ? false : 'set JOURNEY_HOME, JOURNEY_KIT and JOURNEY_WORK', APP = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = 4617, PAGE = 4618, wait = ms => new Promise(r => setTimeout(r, ms)), f = (...a) => path.join(HOME, ...a), root = (...a) => f('.explainkit', ...a), json = x => JSON.parse(readFileSync(x, 'utf8'));
const env = { HOME, PATH: process.env.JOURNEY_PATH || process.env.PATH, LANG: 'C.UTF-8', EXPLAINKIT_PORT: String(PORT), EXPLAINKIT_NO_BROWSER: '1', EXPLAINKIT_PATIENCE: '20000', ...(process.env.JOURNEY_MIRROR ? { EXPLAINKIT_MIRROR: process.env.JOURNEY_MIRROR } : {}) };
const seen = []; let page;

// a version made from the real one, with something changed
function make(version, change = () => {}, says = `What is new in ${version}`) {
  const src = path.join(WORK, 'src'); rmSync(src, { recursive: true, force: true }); mkdirSync(src, { recursive: true }); for (const d of ['app', 'install', 'CHANGES.md']) cpSync(path.join(APP, d), path.join(src, d), { recursive: true });
  const list = readFileSync(path.join(src, 'CHANGES.md'), 'utf8').replace(/^## /m, `## ${version} - 2027-01-02\n- ${says}\n\n## `); writeFileSync(path.join(src, 'CHANGES.md'), version === '0.1.0' ? readFileSync(path.join(APP, 'CHANGES.md')) : list); change(src);
  const r = spawnSync(process.execPath, [path.join(src, 'install', 'make-release.mjs'), '--kit', KIT, '--out', path.join(WORK, 'page'), '--address', `http://127.0.0.1:${PAGE}`], { encoding: 'utf8' }); assert.equal(r.status, 0, r.stderr); rmSync(src, { recursive: true, force: true });
}
const install = (extra = {}) => { const p = spawn('/bin/sh', ['-c', `curl -fsSL http://127.0.0.1:${PAGE}/install.sh | sh`], { env: { ...env, ...extra }, detached: true, stdio: ['ignore', 'pipe', 'pipe'] }); let out = ''; p.stdout.on('data', b => { out += b; }); p.stderr.on('data', b => { out += b; }); return { p, text: () => out, end: new Promise(r => p.on('close', code => r({ code, out }))) }; };
const ask = (method, at, body) => new Promise((ok, no) => { const r = http.request({ host: '127.0.0.1', port: PORT, method, path: at, headers: { host: `127.0.0.1:${PORT}`, 'content-type': 'application/json', origin: `http://127.0.0.1:${PORT}` } }, res => { let t = ''; res.on('data', b => { t += b; }); res.on('end', () => { try { ok({ status: res.statusCode, ...JSON.parse(t) }); } catch (e) { no(e); } }); }); r.on('error', no); r.end(body ? JSON.stringify(body) : undefined); });
// never spawnSync for these: the download page lives in this same process and has to answer
const run = (cmd, a) => new Promise(r => { const p = spawn(cmd, a, { env, stdio: ['ignore', 'pipe', 'pipe'] }); let out = ''; p.stdout.on('data', b => { out += b; }); p.stderr.on('data', b => { out += b; }); p.on('close', code => r({ code, out })); }), open = (...a) => run('/bin/sh', [root('open.sh'), ...a]);
const until = async (what, ms = 60000) => { const t = Date.now(); for (;;) { const v = await Promise.resolve().then(what).catch(() => null); if (v) return v; if (Date.now() - t > ms) throw new Error(`waited ${ms / 1000} s for nothing: ${what}`); await wait(200); } };
const status = async () => JSON.parse((await open('--status')).out);

test.before(async () => { if (skip) return; assert.equal(readdirSync(HOME).length, 0, 'the home has to be empty'); mkdirSync(path.join(WORK, 'page'), { recursive: true }); make('0.1.0'); page = mirror(path.join(WORK, 'page'), { log: l => seen.push(l) }); await new Promise(r => page.server.listen(PAGE, '127.0.0.1', r)); });
test.after(async () => { if (skip) return; if (existsSync(root('open.sh'))) await open('--stop'); page?.server.close(); page?.server.closeAllConnections(); });

test('a cut in the middle, with the plug pulled, and the same line again', { skip }, async () => {
  const size = statSync(path.join(WORK, 'page', 'explainkit-0.1.0.tar.gz')).size, bit = Math.floor(size / 5); Object.assign(page.cut, { after: bit, times: 9 }); const one = install(), part = root('downloads', 'explainkit-0.1.0.tar.gz.part');
  await until(() => existsSync(part) && statSync(part).size >= 2 * bit, 240000); process.kill(-one.p.pid, 'SIGKILL'); await one.end; assert.ok(!existsSync(root('current.json'))); const had = statSync(part).size;
  Object.assign(page.cut, { after: bit, times: 1 }); seen.length = 0; const t = Date.now(), r = await install().end; assert.equal(r.code, 0, r.out); console.log(`# whole install after the cut: ${Math.round((Date.now() - t) / 1000)} s`);
  const asked = seen.filter(l => l.startsWith('explainkit-')); assert.ok(Number(asked[0].split(' ').pop()) >= had, `it began again: ${asked}`); assert.ok(asked.length >= 2 && Number(asked[1].split(' ').pop()) > had, `it did not survive a dropped line: ${asked}`);
  const s = await ask('GET', '/api/state'); assert.equal(s.version, '0.1.0'); assert.ok(Array.isArray(s.jobs)); assert.match(r.out, /Done\./);
});
test('nothing outside its own folder, and nobody else can read it', { skip }, () => {
  assert.deepEqual(readdirSync(HOME).sort(), ['.explainkit', process.platform === 'darwin' ? 'Applications' : '.local', 'ExplainKit'].filter(n => existsSync(f(n))).sort()); if (process.platform === 'darwin') assert.deepEqual(readdirSync(f('Applications')), ['ExplainKit.app']); assert.equal(statSync(root()).mode & 0o077, 0); assert.ok(!existsSync(root('downloads')) && !existsSync(root('cache')));
  if (process.platform === 'linux') { const file = f('.local', 'share', 'applications', 'explainkit.desktop'); assert.ok(existsSync(file)); const v = spawnSync('desktop-file-validate', [file], { encoding: 'utf8' }); if (!v.error) assert.equal(v.stdout + v.stderr, ''); }
});
test('the second time is quick, downloads nothing big and keeps it open', { skip }, async () => {
  const before = await status(); seen.length = 0; const t = Date.now(), r = await install().end; assert.equal(r.code, 0, r.out); console.log(`# second run: ${((Date.now() - t) / 1000).toFixed(1)} s`); assert.ok(!seen.some(l => l.startsWith('explainkit-')), String(seen)); assert.match(r.out, /already here, version 0\.1\.0/); assert.equal((await status()).pid, before.pid);
});
test('with no download page it still repairs and opens', { skip }, async () => {
  await open('--stop'); const s = readFileSync(path.join(WORK, 'page', 'install.sh')), other = path.join(WORK, 'install-offline.sh'); writeFileSync(other, s); const latest = path.join(WORK, 'page', 'latest.json'), kept = readFileSync(latest); rmSync(latest);
  const r = await run('/bin/sh', [other]); writeFileSync(latest, kept); assert.equal(r.code, 0, r.out); assert.match(r.out, /so version 0\.1\.0 stays/); assert.equal((await status()).up, true);
});
test('two clicks at the same instant open one program', { skip }, async () => {
  await open('--stop'); assert.equal((await status()).up, false); const all = await Promise.all([1, 2, 3].map(() => open('--background'))); for (const r of all) assert.equal(r.code, 0, r.out); const s = await status(); assert.equal(s.up, true);
  const alive = spawnSync('ps', ['-eo', 'pid,args'], { encoding: 'utf8' }).stdout.split('\n').filter(l => l.includes(root('versions')) && l.includes('run.mjs')); assert.equal(alive.length, 1, alive.join('\n'));
});
test('it comes back by itself when it falls', { skip }, async () => {
  const line = spawnSync('ps', ['-eo', 'pid,args'], { encoding: 'utf8' }).stdout.split('\n').find(l => l.includes(root('versions')) && l.includes('run.mjs')); process.kill(Number(line.trim().split(' ')[0]), 'SIGKILL'); await wait(1000); await until(async () => (await ask('GET', '/api/state')).version === '0.1.0', 20000);
});

const SETTINGS = JSON.stringify({ brain: 'paste', keys: { gemini: 'not-a-real-key-of-a-test' }, voice: 'af_heart' }, null, 1); let clip;
test('an update keeps the videos and the settings', { skip }, async () => {
  await open('--stop'); mkdirSync(f('ExplainKit', 'videos', 'one'), { recursive: true }); clip = Buffer.alloc(300000, 'video'); writeFileSync(f('ExplainKit', 'videos', 'one', 'video.mp4'), clip); writeFileSync(f('ExplainKit', 'settings.json'), SETTINGS); chmodSync(f('ExplainKit', 'settings.json'), 0o600); await open('--background');
  make('0.2.0', undefined, 'The cat can dance now'); const c = await ask('GET', '/api/update?force'); assert.equal(c.available, true); assert.deepEqual(c.notes.map(n => n.changes).flat(), ['The cat can dance now']);
  const pid = (await status()).pid, t = Date.now(), r = await ask('POST', '/api/update', {}); assert.equal(r.status, 200, JSON.stringify(r)); assert.equal(r.version, '0.2.0'); await until(async () => (await ask('GET', '/api/state')).version === '0.2.0'); console.log(`# update: ${Math.round((Date.now() - t) / 1000)} s`);
  await until(() => json(root('current.json')).trying === undefined, 30000); assert.deepEqual(json(root('current.json')), { current: '0.2.0', previous: '0.1.0' }); assert.equal((await status()).pid, pid); assert.equal(readFileSync(f('ExplainKit', 'settings.json'), 'utf8'), SETTINGS); assert.ok(readFileSync(f('ExplainKit', 'videos', 'one', 'video.mp4')).equals(clip)); assert.ok(!existsSync(root('backup')));
});
test('an update that does not start is never chosen', { skip }, async () => {
  make('0.3.0', src => writeFileSync(path.join(src, 'app', 'server.mjs'), 'export async function start() { throw new Error("broken on purpose"); }\n')); const r = await ask('POST', '/api/update', {}); assert.equal(r.status, 500); assert.match(r.error, /does not start on this computer\. Nothing was changed/);
  assert.equal((await ask('GET', '/api/state')).version, '0.2.0'); assert.equal(json(root('current.json')).current, '0.2.0');
});
test('an update that only fails with the person’s own settings goes back by itself and gives them back', { skip }, async () => {
  make('0.4.0', src => { const file = path.join(src, 'app', 'run.mjs'); writeFileSync(file, `import { existsSync as here, writeFileSync as put } from 'node:fs';\nconst home = process.argv[process.argv.indexOf('--home') + 1];\nif (here(home + '/settings.json')) { put(home + '/settings.json', '{}'); throw new Error('cannot read these settings'); }\n${readFileSync(file, 'utf8')}`); });
  const t = Date.now(), r = await ask('POST', '/api/update', {}); assert.equal(r.status, 200, JSON.stringify(r)); await until(() => existsSync(root('went-back.json')), 90000); await until(async () => (await ask('GET', '/api/state')).version === '0.2.0', 60000); console.log(`# tried, failed and back again: ${Math.round((Date.now() - t) / 1000)} s`);
  assert.equal(readFileSync(f('ExplainKit', 'settings.json'), 'utf8'), SETTINGS); assert.equal(statSync(f('ExplainKit', 'settings.json')).mode & 0o077, 0); assert.ok(!existsSync(root('backup'))); assert.ok(readFileSync(f('ExplainKit', 'videos', 'one', 'video.mp4')).equals(clip));
  const c = await ask('GET', '/api/update?force'); assert.equal(c.wentBack.from, '0.4.0'); assert.match(c.wentBack.why, /cannot read these settings/); assert.equal(c.available, false, 'it must not be offered again');
});
test('a newer one after that is offered and works', { skip }, async () => {
  make('0.5.0'); assert.equal((await ask('GET', '/api/update?force')).available, true); assert.equal((await ask('POST', '/api/update', {})).status, 200); await until(async () => (await ask('GET', '/api/state')).version === '0.5.0'); await until(() => json(root('current.json')).trying === undefined, 30000); assert.ok(!existsSync(root('went-back.json'))); assert.deepEqual(readdirSync(root('versions')).sort(), ['0.2.0', '0.5.0']);
});
test('pasting the line again is also an update, and the page that was open becomes the new one', { skip }, async () => { make('0.6.0'); const r = await install().end; assert.equal(r.code, 0, r.out); await until(async () => (await ask('GET', '/api/state')).version === '0.6.0'); await until(() => json(root('current.json')).trying === undefined, 30000); assert.deepEqual(json(root('current.json')), { current: '0.6.0', previous: '0.5.0' }); assert.equal(readFileSync(f('ExplainKit', 'settings.json'), 'utf8'), SETTINGS); });
test('removing it leaves the videos and what is not ours', { skip }, async () => {
  mkdirSync(root('models'), { recursive: true }); writeFileSync(root('models', 'mine.bin'), 'of the person'); appendFileSync(root('log', 'explainkit.log'), ''); assert.equal(spawnSync('/bin/sh', [root('uninstall.sh')], { env: { ...env, EXPLAINKIT_DIR: f('nowhere') }, encoding: 'utf8' }).status, 1);
  const r = spawnSync('/bin/sh', [root('uninstall.sh')], { env, encoding: 'utf8' }); assert.equal(r.status, 0, r.stdout + r.stderr); assert.deepEqual(readdirSync(root()), ['models']); assert.deepEqual(readdirSync(f('ExplainKit')), ['videos']); assert.ok(readFileSync(f('ExplainKit', 'videos', 'one', 'video.mp4')).equals(clip)); assert.ok(!existsSync(f('.local', 'share', 'applications', 'explainkit.desktop'))); assert.ok(!existsSync(f('Applications', 'ExplainKit.app')));
  await assert.rejects(ask('GET', '/api/state')); const left = spawnSync('ps', ['-eo', 'args'], { encoding: 'utf8' }).stdout.split('\n').filter(l => l.includes(root())); assert.deepEqual(left, []); console.log(`# ${r.stdout.trim().split('\n').pop().trim()}`);
});
