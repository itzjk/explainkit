// The installer's shared half, with no internet: versions, what the page may say, downloads that are cut or damaged, texts in the icons.
import assert from 'node:assert/strict';
import { createHash, randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { FFMPEG, checkLatest, environment, from, get, newer, npmOf, parts, places, readText, screen, tidy, writeJson } from '../install/setup.mjs';
import { changes } from '../app/update.mjs';
import { mirror } from './mirror.mjs';

const tmp = mkdtempSync(path.join(tmpdir(), 'explainkit-setup-')), shelf = path.join(tmp, 'shelf'), sha = b => createHash('sha256').update(b).digest('hex'), WIN = process.platform === 'win32'; mkdirSync(shelf);
const big = randomBytes(3_000_000); writeFileSync(path.join(shelf, 'big.bin'), big); const seen = [], page = mirror(shelf, { log: l => seen.push(l) }); let url;
test.before(async () => { await new Promise(r => page.server.listen(0, '127.0.0.1', r)); url = `http://127.0.0.1:${page.server.address().port}/`; });
test.after(() => { page.server.close(); page.server.closeAllConnections(); rmSync(tmp, { recursive: true, force: true }); });

test('which version is newer', () => { for (const [a, b] of [['0.2.0', '0.1.9'], ['1.0.0', '0.99.99'], ['0.10.0', '0.9.0'], ['1.0.0', '1.0.0-beta.2'], ['1.0.0-beta.10', '1.0.0-beta.9']]) { assert.equal(newer(a, b), true, `${a} > ${b}`); assert.equal(newer(b, a), false); } assert.equal(newer('1.0.0', '1.0.0'), false); });
test('what the page says is only let in with the expected shape', () => {
  const good = { version: '1.2.3', file: 'explainkit-1.2.3.tar.gz', sha256: 'a'.repeat(64), bytes: 10, notes: [{ version: '1.2.3', date: '2027-01-01', changes: ['one', 5, 'two'] }, { version: '../x', changes: [] }] }; assert.deepEqual(checkLatest(good).notes, [{ version: '1.2.3', date: '2027-01-01', changes: ['one', 'two'] }]);
  for (const bad of [{ version: '../../etc' }, { version: '1.2.3/..' }, { file: '../explainkit-1.tar.gz' }, { file: 'explainkit-1/../../x.tar.gz' }, { sha256: 'A'.repeat(64) }, { sha256: '' }, { bytes: 9e9 }, { bytes: 'x' }]) assert.throws(() => checkLatest({ ...good, ...bad }), /not a version/, JSON.stringify(bad)); assert.throws(() => checkLatest(null));
});
test('only https, or this computer', () => { assert.throws(() => from('http://example.com/', 'a'), /https/); assert.throws(() => from('ftp://example.com/', 'a'), /https/); assert.equal(from('https://example.com/kit', 'a.txt').url, 'https://example.com/kit/a.txt'); assert.equal(from(shelf, 'big.bin').path, path.join(shelf, 'big.bin')); });
test('a dropped line goes on from where it was', async () => {
  Object.assign(page.cut, { after: 1_000_000, times: 2 }); seen.length = 0; const file = path.join(tmp, 'a', 'big.bin'), steps = []; await get({ places: [{ url: url + 'big.bin' }], file, sha256: sha(big), bytes: big.length, onProgress: p => steps.push(p) });
  assert.ok(readFileSync(file).equals(big)); assert.deepEqual(seen, ['big.bin from 0', 'big.bin from 1000000', 'big.bin from 2000000']); assert.equal(steps.at(-1), 1); assert.ok(!existsSync(file + '.part'));
  seen.length = 0; await get({ places: [{ url: url + 'big.bin' }], file, sha256: sha(big) }); assert.deepEqual(seen, [], 'it was already here');
});
test('a half file of another version is thrown away and it begins again', async () => { const file = path.join(tmp, 'b.bin'); writeFileSync(file + '.part', randomBytes(500_000)); seen.length = 0; await get({ places: [{ url: url + 'big.bin' }], file, sha256: sha(big) }); assert.ok(readFileSync(file).equals(big)); assert.deepEqual(seen, ['big.bin from 500000', 'big.bin from 0']); });
test('a file with another checksum never gets its name', async () => { const file = path.join(tmp, 'c.bin'); await assert.rejects(get({ places: [{ url: url + 'big.bin' }], file, sha256: 'b'.repeat(64) }), /different from what its makers published/); assert.ok(!existsSync(file) && !existsSync(file + '.part')); await assert.rejects(get({ places: [{ path: path.join(shelf, 'big.bin') }], file, sha256: 'b'.repeat(64) }), /different/); assert.ok(!existsSync(file)); });
test('the second place is used when the first one does not have it', async () => { const file = path.join(tmp, 'd.bin'); await get({ places: [{ path: path.join(shelf, 'none') }, { url: url + 'none.bin' }, { path: path.join(shelf, 'big.bin') }], file, sha256: sha(big), tries: 1 }); assert.ok(existsSync(file)); });
test('a page that is not there is said in plain words', async () => { await assert.rejects(readText({ url: url + 'nothing.json' }, { tries: 1 }), e => /Check the internet connection/.test(e.says)); });
test('every ffmpeg has a checksum, fixed or published', () => { for (const [k, list] of Object.entries(FFMPEG)) for (const f of list) { assert.match(f.url, /^https:/, k); assert.ok(/^[0-9a-f]{64}$/.test(f.sha256 || '') || /^https:.*sha256$/.test(f.sums || ''), k); } });
test('npm is found as a plain script', () => { assert.match(npmOf() || '', /npm-cli\.js$/); });
test('programs see our tools first and one PATH only', () => { const e = environment(places(path.join(tmp, 'x')), { tools: ['/our/ffmpeg'], path: ['/bin', '/theirs'].join(path.delimiter) }); assert.equal(e.PATH.split(path.delimiter)[0], '/our/ffmpeg'); assert.ok(e.PATH.split(path.delimiter).includes('/theirs')); assert.equal(Object.keys(e).filter(k => /^path$/i.test(k)).length, 1); });
test('files with settings are only for their owner', { skip: WIN }, () => { const f = path.join(tmp, 'e.json'); writeJson(f, { a: 1 }); assert.equal(statSync(f).mode & 0o777, 0o600); });
test('old versions go, the one in use and the one before stay', () => { const at = places(path.join(tmp, 'y')); for (const v of ['0.1.0', '0.2.0', '0.3.0']) mkdirSync(path.join(at.versions, v), { recursive: true }); tidy(at); assert.ok(existsSync(path.join(at.versions, '0.1.0')), 'with no choice made, nothing goes'); writeJson(at.current, { current: '0.3.0', previous: '0.2.0' }); tidy(at); assert.ok(!existsSync(path.join(at.versions, '0.1.0')) && existsSync(path.join(at.versions, '0.2.0'))); });
test('the bar is one line in a window, and a few lines in a file', () => { const run = tty => { let t = ''; const s = screen({ first: 3, total: 7, out: { isTTY: tty, write: x => { t += x; } } }); s.step('Getting it'); for (let i = 0; i <= 100; i++) s.progress(i / 100); s.done('ready'); return t; }; const ci = process.env.CI; delete process.env.CI; assert.equal(run(true).split('\n').length, 2); assert.match(run(true), /3\/7 {2}Getting it: ready\n$/); assert.deepEqual(run(false).split('\n').map(l => l.trim()), ['3/7  Getting it', '25%', '50%', '75%', '100%', 'ready', '']); if (ci) process.env.CI = ci; });
test('what changed is read from a plain list', () => { assert.deepEqual(changes('# What\n\nhello\n\n## 0.2.0 - 2027-01-02\n- One\n- Two\n\n## 0.1.0\n- First\n'), [{ version: '0.2.0', date: '2027-01-02', changes: ['One', 'Two'] }, { version: '0.1.0', date: '', changes: ['First'] }]); });
test('the shell installer: every shell can read it, and it says what is wrong', { skip: WIN }, async () => {
  const { spawnSync } = await import('node:child_process'), file = new URL('../install/install.sh', import.meta.url).pathname, run = (args, env = {}) => spawnSync('/bin/sh', [file, ...args], { encoding: 'utf8', env: { HOME: tmp, PATH: process.env.PATH, ...env } });
  for (const s of ['sh', 'bash', 'dash', 'zsh', 'ksh']) { const r = spawnSync(s, ['-n', file], { encoding: 'utf8' }); if (!r.error) assert.equal(r.status, 0, `${s}: ${r.stderr}`); }
  assert.match(run([]).stderr, /no download address yet/); assert.match(run(['--what']).stderr, /do not know/); assert.match(run([], { SUDO_USER: 'me' }).stderr, /without "sudo"/); assert.match(run([], { EXPLAINKIT_SOURCE: 'http://example.com' }).stderr, /https/); assert.match(run([], { EXPLAINKIT_SOURCE: path.join(tmp, 'nowhere') }).stderr, /does not exist/);
  const r = run(['--dry-run'], { EXPLAINKIT_SOURCE: shelf }); assert.equal(r.status, 0, r.stderr); assert.match(r.stdout, /only a rehearsal/); assert.ok(!existsSync(path.join(tmp, '.explainkit')), 'a rehearsal writes nothing');
});
test('the remover refuses a folder that is not ours', { skip: WIN }, async () => { const { spawnSync } = await import('node:child_process'), dir = path.join(tmp, 'other'); mkdirSync(path.join(dir, 'versions'), { recursive: true }); for (const EXPLAINKIT_DIR of [dir, '/', '/usr']) assert.equal(spawnSync('/bin/sh', [new URL('../install/uninstall.sh', import.meta.url).pathname], { env: { HOME: tmp, PATH: process.env.PATH, EXPLAINKIT_DIR } }).status, 1); assert.ok(existsSync(path.join(dir, 'versions'))); });

test('a drawing browser cut in half is thrown away and brought again', async () => {
  for (const marked of [false, true]) {
    const at = places(path.join(mkdtempSync(path.join(tmp, 'half-')), 'root')), dir = path.join(at.versions, '9.9.9'), play = path.join(dir, 'kit', 'node_modules', 'playwright'), half = path.join(at.browsers, 'chromium_headless_shell-1');
    mkdirSync(play, { recursive: true }); mkdirSync(half, { recursive: true }); mkdirSync(path.join(at.browsers, 'cache'), { recursive: true }); writeFileSync(path.join(dir, 'kit', 'node_modules', '.done'), ''); writeFileSync(path.join(half, 'exe'), 'ha'); if (marked) writeFileSync(path.join(half, 'DONE'), '');
    writeFileSync(path.join(play, 'package.json'), '{"name":"playwright","type":"module","exports":"./index.js"}');
    writeFileSync(path.join(play, 'index.js'), "import { existsSync, readFileSync } from 'node:fs'; const f = process.env.PLAYWRIGHT_BROWSERS_PATH + '/chromium_headless_shell-1/exe'; export const chromium = { launch: async () => { if (!existsSync(f)) throw new Error(\"Executable doesn't exist at \" + f); if (readFileSync(f, 'utf8') !== 'whole') throw new Error('spawn UNKNOWN'); return { newPage: async () => ({ setContent() {}, screenshot() {} }), close() {} }; } };");
    writeFileSync(path.join(play, 'cli.js'), "import { existsSync, mkdirSync, writeFileSync } from 'node:fs'; const d = process.env.PLAYWRIGHT_BROWSERS_PATH + '/chromium_headless_shell-1'; if (process.argv.includes('--force') || !existsSync(d + '/DONE')) { mkdirSync(d, { recursive: true }); writeFileSync(d + '/exe', 'whole'); writeFileSync(d + '/DONE', ''); }");
    const quiet = { step() {}, done() {}, progress() {} }; await parts(at, dir, quiet); assert.equal(readFileSync(path.join(half, 'exe'), 'utf8'), 'whole'); assert.ok(existsSync(path.join(dir, '.ready'))); assert.ok(existsSync(path.join(at.browsers, 'cache')));
  }
});
