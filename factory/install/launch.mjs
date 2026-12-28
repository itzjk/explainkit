// Opens ExplainKit and looks after it. The installer puts this file in ~/.explainkit and the icon calls it.
//   node launch.mjs --background   open it (or just show the page, if it is already open)
//   node launch.mjs --stop         close it          node launch.mjs --status   say how it is
// It keeps one copy running, starts it again if it falls, and after an update that does not start it goes back to the version before.
// It uses nothing but Node and none of the files of the version it starts: a broken version must not be able to break this.
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { chmodSync, closeSync, copyFileSync, existsSync, fsyncSync, mkdirSync, openSync, readFileSync, readdirSync, realpathSync, renameSync, rmSync, statSync, writeSync } from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import { homedir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.dirname(fileURLToPath(import.meta.url)), WIN = process.platform === 'win32', f = (...a) => path.join(ROOT, ...a);
const PORT = Number(process.env.EXPLAINKIT_PORT) || 4317, PATIENCE = Number(process.env.EXPLAINKIT_PATIENCE) || 60000, RESTART = 75;
// one door for each installation. A socket closes by itself when its owner ends, so there is never an old lock to clean by hand
const DOOR = WIN ? `\\\\.\\pipe\\explainkit-${createHash('sha256').update(ROOT.toLowerCase()).digest('hex').slice(0, 20)}` : f('run', 'door');
const wait = ms => new Promise(r => setTimeout(r, ms));
// on Windows the antivirus holds a new file for a moment: ask again
const move = (a, b) => { for (let i = 0; ; i++) { try { return renameSync(a, b); } catch (e) { if (!WIN || i > 40) throw e; Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 250); } } };
const read = (file, or = null) => { try { return JSON.parse(readFileSync(file, 'utf8')); } catch { return or; } };
function write(file, v) { mkdirSync(path.dirname(file), { recursive: true }); const tmp = `${file}.${process.pid}.new`, fd = openSync(tmp, 'w', 0o600); try { writeSync(fd, JSON.stringify(v, null, 1) + '\n'); fsyncSync(fd); } finally { closeSync(fd); } move(tmp, file); }
const state = () => read(f('install.json'), {}), HOME = () => process.env.EXPLAINKIT_HOME || state().home || path.join(homedir(), 'ExplainKit');

// ---------- talking to the copy that is running ----------
function ask(word, ms = 1500) {
  return new Promise(ok => { const s = net.connect(DOOR); let got = ''; const end = v => { clearTimeout(t); s.destroy(); ok(v); }, t = setTimeout(() => end(null), ms); s.on('connect', () => s.write(word + '\n')); s.on('data', b => { got += b; if (got.includes('\n')) { try { end(JSON.parse(got)); } catch { end(null); } } }); s.on('error', () => end(null)); s.on('close', () => end(null)); });
}
// does the program answer? This is the only thing that proves that a version works
export function answers(port, ms = 4000) {
  return new Promise(ok => { const r = http.get({ host: '127.0.0.1', port, path: '/api/state?brief', timeout: ms, headers: { host: `127.0.0.1:${port}` } }, res => { let t = ''; res.on('data', b => { t += b; if (t.length > 6e7) r.destroy(); }); res.on('close', () => ok(false)); res.on('end', () => { try { const v = JSON.parse(t); ok(res.statusCode === 200 && Array.isArray(v.jobs)); } catch { ok(false); } }); }); r.on('timeout', () => r.destroy()); r.on('error', () => ok(false)); });
}
function show(url) {
  const [cmd, args] = process.platform === 'darwin' ? ['/usr/bin/open', [url]] : WIN ? [path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'rundll32.exe'), ['url.dll,FileProtocolHandler', url]] : ['xdg-open', [url]];
  if (process.env.EXPLAINKIT_NO_BROWSER) return; try { const p = spawn(cmd, args, { stdio: 'ignore', detached: true, windowsHide: true }); p.on('error', () => {}); p.unref(); } catch { /* the address is on the screen */ }
}

// ---------- the one that stays ----------
const log = text => { const file = f('log', 'explainkit.log'); mkdirSync(f('log'), { recursive: true }); try { if (statSync(file).size > 2e6) renameSync(file, file + '.old'); } catch { /* first line */ } const fd = openSync(file, 'a', 0o600); writeSync(fd, `${new Date().toISOString()} ${text}\n`); closeSync(fd); };
const free = port => new Promise(ok => { const s = net.createServer(); s.once('error', () => ok(false)); s.listen(port, '127.0.0.1', () => s.close(() => ok(true))); });
export async function choosePort(first = PORT) { for (let p = first; p < first + 20; p++) if (await free(p)) return p; throw new Error('no free place to open the page'); }
function environment() {
  const s = state(), mine = [...(s.tools || []), path.dirname(process.execPath)], all = [...mine, ...String(process.env.PATH ?? process.env.Path ?? '').split(path.delimiter), ...String(s.path || '').split(path.delimiter)].filter(Boolean), env = { ...process.env };
  for (const k of Object.keys(env)) if (/^path$/i.test(k)) delete env[k]; return { ...env, PATH: [...new Set(all)].join(path.delimiter), PLAYWRIGHT_BROWSERS_PATH: f('browsers'), MESA_SHADER_CACHE_DIR: f('browsers'), XDG_CACHE_HOME: f('browsers', 'cache'), EXPLAINKIT_DIR: ROOT, NODE_USE_ENV_PROXY: '1' };
}
// the person's own settings, copied before a new version touches them. They can hold a key: only their owner reads them, and they go when they are not needed
function keepSettings() { rmSync(f('backup'), { recursive: true, force: true }); mkdirSync(f('backup'), { recursive: true, mode: 0o700 }); for (const n of settings()) { copyFileSync(path.join(HOME(), n), f('backup', n)); if (!WIN) chmodSync(f('backup', n), 0o600); } }
function returnSettings() { let n = []; try { n = readdirSync(f('backup')); } catch { return; } for (const x of n) { const to = path.join(HOME(), x); copyFileSync(f('backup', x), to + '.new'); if (!WIN) chmodSync(to + '.new', 0o600); move(to + '.new', to); } }
const settings = () => { try { return readdirSync(HOME(), { withFileTypes: true }).filter(e => e.isFile() && e.name.endsWith('.json')).map(e => e.name); } catch { return []; } };

async function serve() {
  mkdirSync(f('run'), { recursive: true, mode: 0o700 }); const now = { version: null, port: null, up: false, problem: null, pid: process.pid }; let child = null, leaving = false;
  const stop = async () => { if (leaving) return; leaving = true; await end(child); log('closed'); door.close(); process.exit(0); };
  const door = net.createServer(s => { s.on('error', () => {}); s.setTimeout(3000, () => s.destroy()); s.once('data', b => { const w = String(b).trim(); s.end(JSON.stringify(now) + '\n'); if (w === 'stop') stop(); }); });
  const listen = () => new Promise((ok, no) => { door.once('error', no); door.listen(DOOR, ok); });
  try { await listen(); } catch (e) { if (WIN || e.code !== 'EADDRINUSE' || await ask('status')) process.exit(0); rmSync(DOOR, { force: true }); await listen(); }
  await wait(120); const who = await ask('status'); if (who && who.pid !== process.pid) process.exit(0); // two clicks at the same instant: one of them leaves
  for (const s of ['SIGTERM', 'SIGINT', 'SIGHUP']) process.on(s, stop);

  now.port = await choosePort(); let falls = [];
  for (;;) {
    const c = read(f('current.json'), {}), dir = f('versions', String(c.current)); Object.assign(now, { version: c.current, up: false });
    if (c.trying) keepSettings();
    const t0 = Date.now(); let ended = null, words = ''; const main = path.join(dir, 'app', 'run.mjs');
    if (existsSync(main)) {
      child = spawn(process.execPath, [main, '--port', String(now.port), '--home', HOME(), '--kit', path.join(dir, 'kit')], { cwd: dir, env: environment(), stdio: ['ignore', 'pipe', 'pipe', 'ipc'], windowsHide: true, detached: !WIN });
      const note = b => { words = (words + b).slice(-4000); log(String(b).trimEnd()); }; child.stdout.on('data', note); child.stderr.on('data', note); child.on('error', e => { ended ??= -1; words += e.message; }); child.on('message', m => { if (Number.isInteger(m?.port)) now.port = m.port; }); child.on('exit', (code, sig) => { ended ??= code ?? sig ?? -1; }); log(`version ${c.current} started`);
    } else { ended = -1; words = 'its files are missing'; }
    while (ended === null && !leaving && Date.now() - t0 < PATIENCE && !(await answers(now.port))) await wait(300);
    if (leaving) return;
    let well = ended === null && await answers(now.port); if (well && c.trying) { now.up = true; await wait(4000); well = ended === null && await answers(now.port); } // a new version has to stay up, not only wake up
    if (well) {
      if (c.trying) { write(f('current.json'), { current: c.current, previous: c.previous }); rmSync(f('backup'), { recursive: true, force: true }); rmSync(f('went-back.json'), { force: true }); log(`version ${c.current} works`); }
      now.up = true; now.problem = null; while (ended === null && !leaving) await wait(400); if (leaving) return; now.up = false; log(`it ended with ${ended}`);
    } else { now.up = false; await end(child); }
    if (well && ended === RESTART) { falls = []; continue; }
    const why = words.trim().split('\n').filter(l => /error/i.test(l)).pop()?.trim().slice(0, 200) || (ended === null ? 'it did not answer' : 'it closed while starting');
    if (!well && c.trying && c.previous && existsSync(f('versions', c.previous, '.ready'))) {
      returnSettings(); write(f('went-back.json'), { from: c.current, to: c.previous, why, at: new Date().toISOString() }); write(f('current.json'), { current: c.previous, previous: null }); rmSync(f('backup'), { recursive: true, force: true }); log(`version ${c.current} did not start (${why}): back to ${c.previous}`); continue;
    }
    falls = [...falls, Date.now()].filter(t => Date.now() - t < 600000); if (falls.length >= (well ? 5 : 3)) { now.problem = why; log(`it does not stay open: ${why}`); await wait(3000); process.exit(1); }
    await wait(700 * falls.length);
  }
}
// closes one program and what it started; first by asking
export async function end(p) {
  if (!p || p.exitCode !== null || p.signalCode !== null) return; const gone = new Promise(r => p.once('exit', r)), hit = sig => { try { if (WIN) p.kill(sig); else process.kill(-p.pid, sig); } catch { /* already gone */ } };
  try { if (p.connected) p.send('stop', () => {}); } catch { /* ask the other way */ } if (!WIN) hit('SIGTERM');
  await Promise.race([gone, wait(6000)]); if (p.exitCode === null && p.signalCode === null) { if (WIN) await new Promise(r => { const k = spawn(path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'taskkill.exe'), ['/PID', String(p.pid), '/T', '/F'], { stdio: 'ignore', windowsHide: true }); k.on('close', r); k.on('error', r); }); else hit('SIGKILL'); await Promise.race([gone, wait(3000)]); }
}

// ---------- what was asked ----------
const url = p => `http://127.0.0.1:${p}`;
async function open() {
  let s = await ask('status');
  if (!s) { mkdirSync(f('log'), { recursive: true }); const p = spawn(process.execPath, [fileURLToPath(import.meta.url), '--serve'], { cwd: ROOT, detached: true, stdio: 'ignore', windowsHide: true, env: environment() }); p.unref(); }
  const t0 = Date.now(); while (!(s?.up) && Date.now() - t0 < PATIENCE * 2 + 20000) { await wait(250); s = await ask('status') ?? s; if (s?.problem) break; }
  if (!s?.up) { console.error(`  ExplainKit could not open${s?.problem ? `: ${s.problem}` : '.'}\n  Paste the install line again: it repairs what is missing. The details are in ${f('log', 'explainkit.log')}`); process.exit(1); }
  console.log(`  ExplainKit is open: ${url(s.port)}`); show(url(s.port));
}
async function main(what) {
  if (what.includes('--serve')) return serve().catch(e => { log(`the launcher stopped: ${e.message}`); process.exit(1); });
  if (what.includes('--status')) return console.log(JSON.stringify(await ask('status') || { up: false }));
  if (!what.includes('--stop')) return open();
  if (!await ask('stop')) return console.log('  ExplainKit was not open.');
  for (const t = Date.now(); await ask('status', 500) && Date.now() - t < 15000;) await wait(250); return console.log('  ExplainKit is closed.');
}
if (process.argv[1] && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) await main(process.argv.slice(2));
