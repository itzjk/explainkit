// The second half of the installer, the same for Windows, Mac and Linux. install.sh and install.ps1 only get Node and this file.
// It uses nothing but Node. Everything goes inside one folder (~/.explainkit), nothing needs an administrator, and every step
// first looks whether it is already done, so running it again repairs or updates, and after a cut it goes on from there.
import { spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { chmodSync, closeSync, cpSync, createReadStream, existsSync, fsyncSync, mkdirSync, openSync, readFileSync, readdirSync, realpathSync, renameSync, rmSync, statSync, statfsSync, truncateSync, writeSync } from 'node:fs';
import { homedir } from 'node:os';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';

const WIN = process.platform === 'win32', MAC = process.platform === 'darwin', EXE = WIN ? '.exe' : '';
export const LEAST_NODE = 20;

/** An error whose text is written for the person, not for a programmer. */
export class Trouble extends Error { constructor(says, detail = '') { super(detail ? `${says} (${detail})` : says); this.says = says; } }

// ---------- where things are ----------
export function places(root = process.env.EXPLAINKIT_DIR || path.join(homedir(), '.explainkit')) {
  const r = path.resolve(root), f = (...a) => path.join(r, ...a);
  return { root: r, state: f('install.json'), current: f('current.json'), versions: f('versions'), node: f('runtime', 'node'), ffmpeg: f('runtime', 'ffmpeg'), browsers: f('browsers'), voice: f('voice'), downloads: f('downloads'), cache: f('cache'), run: f('run'), log: f('log'), backup: f('backup'), launcher: f('launch.mjs') };
}
export const readJson = (file, fallback = null) => { try { return JSON.parse(readFileSync(file, 'utf8')); } catch { return fallback; } };
// On Windows the antivirus holds a new file for a moment and a rename fails: it is only a matter of asking again
export function move(a, b) { for (let i = 0; ; i++) { try { return renameSync(a, b); } catch (e) { if (!WIN || i > 40 || !['EPERM', 'EBUSY', 'EACCES'].includes(e.code)) throw e; Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 250); } } }
/** Whole or not at all: a power cut never leaves half a file. */
export function writeWhole(file, text, mode = 0o600) {
  mkdirSync(path.dirname(file), { recursive: true }); const tmp = `${file}.${process.pid}.new`, fd = openSync(tmp, 'w', mode);
  try { writeSync(fd, text); fsyncSync(fd); } finally { closeSync(fd); } move(tmp, file);
}
export const writeJson = (file, v) => writeWhole(file, JSON.stringify(v, null, 1) + '\n');

// ---------- versions ----------
const VERSION = /^\d{1,5}\.\d{1,5}\.\d{1,5}(-[0-9a-z][0-9a-z.]{0,30})?$/i;
export function newer(a, b) { // is a newer than b
  const cut = v => { const [n, tail = ''] = String(v).split(/-(.*)/s); return [n.split('.').map(Number), tail]; }, [x, s] = cut(a), [y, t] = cut(b);
  for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] > y[i];
  if (s === t) return false; if (!s || !t) return !s; return s.localeCompare(t, 'en', { numeric: true }) > 0;
}
/** What latest.json says, checked: its texts become file names and addresses, so only the expected shapes are let in. */
export function checkLatest(v) {
  const bad = why => { throw new Trouble('The address answered something that is not a version of ExplainKit.', why); };
  if (!v || typeof v !== 'object') bad('not an object'); if (!VERSION.test(v.version)) bad('version'); if (!/^explainkit-[0-9A-Za-z.-]+\.tar\.gz$/.test(v.file || '')) bad('file'); if (!/^[0-9a-f]{64}$/.test(v.sha256 || '')) bad('sha256'); if (!(v.bytes > 0 && v.bytes < 5e8)) bad('bytes');
  const notes = (Array.isArray(v.notes) ? v.notes : []).filter(n => n && VERSION.test(n.version) && Array.isArray(n.changes)).slice(0, 50).map(n => ({ version: n.version, date: /^\d{4}-\d\d-\d\d$/.test(n.date) ? n.date : '', changes: n.changes.filter(c => typeof c === 'string').slice(0, 30).map(c => c.slice(0, 300)) }));
  return { version: v.version, file: v.file, sha256: v.sha256, bytes: v.bytes, notes };
}

// ---------- getting files ----------
const wait = ms => new Promise(r => setTimeout(r, ms));
export async function hashOf(file) { const h = createHash('sha256'); for await (const b of createReadStream(file)) h.update(b); return h.digest('hex'); }
const sizeOf = f => { try { return statSync(f).size; } catch { return 0; } };

/** A place to get things from: an https address, or a folder of this computer. */
export function from(base, name) {
  if (!/^[a-z][a-z0-9+.-]+:\/\//i.test(base)) return { path: path.resolve(base, name) };
  const u = new URL(base); if (u.protocol !== 'https:' && !(u.protocol === 'http:' && ['127.0.0.1', 'localhost', '[::1]'].includes(u.hostname))) throw new Trouble('The download address has to start with https.', base);
  if (!u.pathname.endsWith('/')) u.pathname += '/'; return { url: new URL(name, u).href };
}
export async function readText(place, { limit = 2e6, tries = 4 } = {}) {
  if (place.path) return readFileSync(place.path, 'utf8'); let last;
  for (let i = 0; i < tries; i++) { try { const r = await fetch(place.url, { signal: AbortSignal.timeout(25000), headers: { 'cache-control': 'no-cache' } }); if (!r.ok) throw new Error(`${r.status} from ${new URL(place.url).host}`); const t = await r.text(); if (t.length > limit) throw new Error('far too long'); return t; } catch (e) { last = e; if (i < tries - 1) await wait(700 * 2 ** i); } }
  throw new Trouble('Could not reach the download page. Check the internet connection and try again.', String(last?.cause?.code || last?.message || last));
}

/**
 * Gets one file. It goes on from where it was cut, tries again when the line drops, and only gives the file its name
 * when its checksum is the expected one.
 * places: [{ url } | { path }] in the order to try. sha256: text, or a function that asks for it.
 */
export async function get({ places: list, file, sha256, bytes = 0, onProgress = () => {}, tries = 8 }) {
  mkdirSync(path.dirname(file), { recursive: true }); const want = typeof sha256 === 'function' ? await sha256() : sha256, part = `${file}.part`; let last = null;
  if (existsSync(file)) { if (await hashOf(file) === want) return file; rmSync(file, { force: true }); }
  for (const place of list) {
    if (place.path) { if (!existsSync(place.path)) { last = new Error(`${place.path} is not there`); continue; } cpSync(place.path, part); if (await hashOf(part) === want) { move(part, file); onProgress(1); return file; } rmSync(part, { force: true }); last = new Error('its checksum is not the expected one'); continue; }
    let damaged = 0;
    for (let i = 0; i < tries && damaged < 2; i++) {
      let have = sizeOf(part);
      try {
        const stop = new AbortController(); let clock = setTimeout(() => stop.abort(), 30000); // half a minute with nothing is a cut
        const alive = () => { clearTimeout(clock); clock = setTimeout(() => stop.abort(), 30000); };
        try {
          const r = await fetch(place.url, { signal: stop.signal, headers: have ? { range: `bytes=${have}-` } : {} });
          if (r.status === 416) { /* it was already whole, the checksum decides */ await r.body?.cancel(); }
          else {
            if (!r.ok) { const e = new Error(`${r.status} from ${new URL(place.url).host}`); e.gone = [400, 401, 403, 404, 410].includes(r.status); throw e; }
            const starts = /^bytes (\d+)-/.exec(r.headers.get('content-range') || ''); if (have && !(r.status === 206 && starts && Number(starts[1]) === have)) { truncateSync(part, 0); have = 0; }
            const total = have + Number(r.headers.get('content-length') || 0) || bytes, fd = openSync(part, 'a');
            try { for await (const b of r.body) { alive(); writeSync(fd, b); have += b.length; if (total) onProgress(Math.min(1, have / total)); if (bytes && have > bytes * 2 + 1e6) throw new Error('far longer than it should be'); } } finally { closeSync(fd); }
          }
        } finally { clearTimeout(clock); }
        if (await hashOf(part) === want) { move(part, file); onProgress(1); return file; }
        rmSync(part, { force: true }); damaged++; last = new Error('its checksum is not the expected one');
      } catch (e) { last = e; if (e.code === 'ENOSPC') throw new Trouble('The disk is full. Make some room and run it again: it goes on from here.'); if (e.gone && i >= 2) break; await wait(Math.min(15000, 600 * 2 ** i)); }
    }
  }
  const name = path.basename(file); if (/checksum/.test(last?.message)) throw new Trouble(`${name} arrived different from what its makers published, so it was thrown away. Try again later.`);
  throw new Trouble(`Could not finish getting ${name}. Run it again when the internet is back: it goes on from here.`, String(last?.cause?.code || last?.message || last));
}

// ---------- programs ----------
const TAR = WIN ? path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'tar.exe') : 'tar'; // on Windows another tar may be first on the PATH and not know zip
function unpack(file, into, members = []) {
  mkdirSync(into, { recursive: true }); // from inside the folder and with a relative name: the user's name can have accents, and tar for Windows trips on them
  const r = spawnSync(TAR, ['-xf', path.relative(into, file), ...members], { cwd: into, encoding: 'utf8', stdio: ['ignore', 'ignore', 'pipe'], env: { ...process.env, LC_ALL: 'C' } });
  if (r.error?.code === 'ENOENT') throw new Trouble('This computer has no "tar" program, which opens the downloads.'); if (r.status !== 0) throw new Trouble(/xz/.test(r.stderr) && /\.xz$/.test(file) ? 'This Linux cannot open .xz files. Install "xz" (or "xz-utils"), or ffmpeg itself, from your software store and run it again.' : `Could not open ${path.basename(file)}.`, (r.stderr || '').trim().split('\n').pop()?.slice(0, 200));
}
const list = file => (spawnSync(TAR, ['-tf', path.basename(file)], { cwd: path.dirname(file), encoding: 'utf8', maxBuffer: 1 << 26 }).stdout || '').split(/\r?\n/).filter(Boolean);

/** npm as a plain script of the Node that runs it: no npm.cmd, no npm.ps1, no shell. */
export function npmOf(node = process.execPath) {
  const dir = path.dirname(node), near = [path.join(dir, '..', 'lib', 'node_modules', 'npm', 'bin', 'npm-cli.js'), path.join(dir, 'node_modules', 'npm', 'bin', 'npm-cli.js'), path.join(dir, '..', 'share', 'nodejs', 'npm', 'bin', 'npm-cli.js')];
  try { const real = path.dirname(realpathSync(node)); near.push(path.join(real, '..', 'lib', 'node_modules', 'npm', 'bin', 'npm-cli.js'), path.join(real, 'node_modules', 'npm', 'bin', 'npm-cli.js'), path.join(real, '..', 'libexec', 'lib', 'node_modules', 'npm', 'bin', 'npm-cli.js')); } catch { /* the usual places are enough */ }
  if (!WIN) for (const d of (process.env.PATH || '').split(':').filter(Boolean)) { try { const f = realpathSync(path.join(d, 'npm')); if (/npm-cli\.js$/.test(f)) near.push(f); } catch { /* not in this folder */ } }
  return near.find(f => existsSync(f)) || null;
}
const clean = o => { const e = { ...o }; for (const k of Object.keys(e)) if (/^path$/i.test(k)) delete e[k]; return e; };
/** What every program started by ExplainKit sees: our own tools first, then the person's. */
export function environment(at = places(), state = readJson(at.state, {})) {
  const mine = [...(state.tools || []), path.dirname(process.execPath)], theirs = (process.env.PATH ?? process.env.Path ?? '').split(path.delimiter), kept = String(state.path || '').split(path.delimiter);
  return { ...clean(process.env), PATH: [...new Set([...mine, ...theirs, ...kept].filter(Boolean))].join(path.delimiter), PLAYWRIGHT_BROWSERS_PATH: at.browsers, MESA_SHADER_CACHE_DIR: at.browsers, XDG_CACHE_HOME: path.join(at.browsers, 'cache'), EXPLAINKIT_DIR: at.root, NODE_USE_ENV_PROXY: '1' };
}
/** npm ci with what npm keeps inside our folder: after a cut it does not download again what already arrived. */
export function packages(folder, at, { onProgress = () => {}, expect = 0 } = {}) {
  const npm = npmOf(); if (!npm) return Promise.reject(new Trouble('This Node has no npm. Run the install line again.')); const cache = path.join(at.cache, 'npm');
  mkdirSync(cache, { recursive: true }); const tick = expect ? setInterval(() => onProgress(Math.min(.97, folderSize(cache) / expect)), 1500) : null;
  return new Promise((ok, no) => {
    let tail = ''; const p = spawn(process.execPath, [npm, 'ci', '--omit=dev', '--ignore-scripts', '--no-audit', '--no-fund', '--loglevel=error'], { cwd: folder, stdio: ['ignore', 'ignore', 'pipe'], windowsHide: true, env: { ...environment(at), npm_config_cache: cache, npm_config_update_notifier: 'false', npm_config_fetch_retries: '5' } });
    const quit = () => p.kill(); process.once('exit', quit); // never leave it working alone
    p.stderr.on('data', b => { tail = (tail + b).slice(-3000); }); p.on('error', no);
    p.on('close', code => { clearInterval(tick); process.off('exit', quit); if (code === 0) { onProgress(1); return ok(); } const why = (tail.match(/npm error (?!A complete log|code|errno|network)(.+)/) || tail.match(/npm error (.+)/) || [, tail.trim().split('\n').pop()])[1]; no(new Trouble(/ENOSPC/.test(tail) ? 'The disk is full. Make some room and run it again.' : 'Some parts did not arrive. Run it again when the internet is back: it goes on from here.', String(why).slice(0, 200))); });
  });
}
export function folderSize(dir) { let n = 0; try { for (const e of readdirSync(dir, { withFileTypes: true })) { const f = path.join(dir, e.name); if (e.isDirectory()) n += folderSize(f); else if (e.isFile()) n += sizeOf(f); } } catch { /* it changes while it is read */ } return n; }

// ---------- the steps ----------
/** ffmpeg joins pictures and sound. It has to know the four things the kit asks of it. */
export function goodFfmpeg(dir = null) {
  const bin = n => (dir ? path.join(dir, n + EXE) : n), ask = (n, ...a) => { const r = spawnSync(bin(n), ['-hide_banner', ...a], { encoding: 'utf8', maxBuffer: 1 << 24, windowsHide: true, stdio: ['ignore', 'pipe', 'ignore'] }); return r.status === 0 ? r.stdout : ''; };
  const codecs = ask('ffmpeg', '-encoders'), filters = codecs && ask('ffmpeg', '-filters'); return /libx264/.test(codecs) && /\baac\b/.test(codecs) && /loudnorm/.test(filters) && /sidechaincompress/.test(filters) && !!ask('ffprobe', '-version');
}
function onPath(name) { for (const d of (process.env.PATH ?? process.env.Path ?? '').split(path.delimiter).filter(Boolean)) if (existsSync(path.join(d, name + EXE))) return d; return null; }

const RIEDL = 'https://ffmpeg.martin-riedl.de/download/macos', BTBN = 'https://github.com/BtbN/FFmpeg-Builds/releases/download/latest';
// The Mac and Windows files are fixed by their checksum. The Linux ones change every day, so their list of checksums is read each time.
export const FFMPEG = {
  'darwin-arm64': [{ url: `${RIEDL}/arm64/1795207104_9.1/ffmpeg.zip`, sha256: '1f66e9a690a7f1c9e60b012379f8869c11818d1797f45b21dbb2f2564ba61ae1', bytes: 28623086 }, { url: `${RIEDL}/arm64/1795207104_9.1/ffprobe.zip`, sha256: '6ef2df5f575042923a28537ab37adf936f28bf3e7b85de23a1447ed447ec1dbd', bytes: 28541295 }],
  'darwin-x64': [{ url: `${RIEDL}/amd64/1795212433_9.1/ffmpeg.zip`, sha256: '35b3d82cccc2c1d644d49d15f5e57eb913a08ef68f798042c90eecec62c51f1e', bytes: 34064287 }, { url: `${RIEDL}/amd64/1795212433_9.1/ffprobe.zip`, sha256: '41ca7b7cba7992e33f1da3f1bf54db8ec103a4d387b1bfac3162062e8b1074ad', bytes: 33959464 }],
  'win32-x64': [{ url: 'https://www.gyan.dev/ffmpeg/builds/packages/ffmpeg-9.1-essentials_build.zip', sha256: 'b9bbbb3acece000cbeec994f856649354e52c773807841e78908374b24d658fd', bytes: 119e6 }],
  'win32-arm64': [{ url: `${BTBN}/ffmpeg-n9.1-latest-winarm64-gpl-9.1.zip`, sums: `${BTBN}/checksums.sha256`, bytes: 145e6 }],
  'linux-x64': [{ url: `${BTBN}/ffmpeg-n9.1-latest-linux64-gpl-9.1.tar.xz`, sums: `${BTBN}/checksums.sha256`, bytes: 65e6 }],
  'linux-arm64': [{ url: `${BTBN}/ffmpeg-n9.1-latest-linuxarm64-gpl-9.1.tar.xz`, sums: `${BTBN}/checksums.sha256`, bytes: 55e6 }],
};
const mirror = name => (process.env.EXPLAINKIT_MIRROR ? [from(process.env.EXPLAINKIT_MIRROR, name)] : []); // a folder or a nearby server that is tried first; checksums still decide

async function stepFfmpeg(at, say) {
  if (onPath('ffmpeg') && onPath('ffprobe') && goodFfmpeg()) { say.done('the one on this computer is good'); return onPath('ffmpeg'); }
  if (existsSync(at.ffmpeg) && goodFfmpeg(at.ffmpeg)) { say.done('already here'); return at.ffmpeg; }
  const files = FFMPEG[`${process.platform}-${process.arch}`]; if (!files) throw new Trouble('There is no ready-made ffmpeg for this computer. Install ffmpeg yourself and run it again.');
  const fresh = `${at.ffmpeg}.new`, open = path.join(at.downloads, 'ffmpeg-open'); rmSync(fresh, { recursive: true, force: true }); rmSync(open, { recursive: true, force: true }); mkdirSync(fresh, { recursive: true });
  for (const [i, f] of files.entries()) {
    const name = path.basename(new URL(f.url).pathname), local = `${process.platform}-${process.arch}-${name}`, file = path.join(at.downloads, local);
    const sha256 = f.sha256 || (async () => { const line = (await readText({ url: f.sums })).split('\n').find(l => l.trim().endsWith(name)), h = line && line.trim().split(/\s+/)[0]; if (!/^[0-9a-f]{64}$/.test(h || '')) throw new Trouble('The makers of ffmpeg published no checksum for this file. Try again later.'); return h; });
    await get({ places: [...mirror(local), { url: f.url }], file, sha256, bytes: f.bytes, onProgress: p => say.progress((i + p) / files.length) });
    const wanted = list(file).filter(m => /(^|\/)(ffmpeg|ffprobe)(\.exe)?$/.test(m)); if (!wanted.length) throw new Trouble('The ffmpeg download did not hold ffmpeg.'); unpack(file, open, wanted);
    for (const m of wanted) { const to = path.join(fresh, path.basename(m)); move(path.join(open, m), to); if (!WIN) chmodSync(to, 0o755); }
  }
  rmSync(open, { recursive: true, force: true }); if (!goodFfmpeg(fresh)) throw new Trouble('ffmpeg arrived but does not start on this computer. Install ffmpeg yourself and run it again.');
  rmSync(at.ffmpeg, { recursive: true, force: true }); move(fresh, at.ffmpeg); say.done('ready'); return at.ffmpeg;
}

export async function latest(source) { let v; const text = await readText(from(source, 'latest.json')); try { v = JSON.parse(text); } catch { throw new Trouble('The address answered something that is not a version of ExplainKit.'); } return checkLatest(v); }
export const isReady = (at, version) => !!version && existsSync(path.join(at.versions, version, '.ready'));

/** Gets a version, checks it and opens it in its own folder. The version in use is not touched. */
export async function fetchVersion(at, source, v, onProgress = () => {}) {
  const dir = path.join(at.versions, v.version), mark = path.join(dir, '.arrived'); if (readJson(mark)?.sha256 === v.sha256) return dir;
  const file = await get({ places: [from(source, v.file)], file: path.join(at.downloads, v.file), sha256: v.sha256, bytes: v.bytes, onProgress }), fresh = `${dir}.new`; rmSync(fresh, { recursive: true, force: true }); unpack(file, fresh);
  if (readJson(path.join(fresh, 'release.json'))?.version !== v.version) throw new Trouble('That download says it is another version. Nothing was changed.');
  writeJson(path.join(fresh, '.arrived'), { sha256: v.sha256 }); rmSync(dir, { recursive: true, force: true }); move(fresh, dir); rmSync(file, { force: true }); return dir;
}

/** The parts a version needs: the kit's packages and the drawing browser. Runs from the new version's own copy of this file. */
export async function parts(at, dir, say) {
  const kit = path.join(dir, 'kit');
  if (!existsSync(path.join(kit, 'node_modules', '.done'))) { say.step('Getting the drawing tools'); await packages(kit, at, { onProgress: p => say.progress(p), expect: 14e6 }); writeWhole(path.join(kit, 'node_modules', '.done'), ''); say.done('ready'); }
  say.step('Getting the browser that draws the pictures, it never shows a window'); let r = browser(at, kit);
  if (!r.ok && !r.libraries) {
    // --force: when a cut left half of it, it is there but does not start. It touches only the one this version needs
    await new Promise((ok, no) => {
      const tmp = path.join(at.downloads, 'browser'); mkdirSync(tmp, { recursive: true }); let tail = '';
      const p = spawn(process.execPath, [path.join(kit, 'node_modules', 'playwright', 'cli.js'), 'install', 'chromium', '--only-shell', '--force'], { cwd: kit, stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true, env: { ...environment(at), TMPDIR: tmp, TEMP: tmp, TMP: tmp } }); let big = false;
      const read = b => { const t = String(b); tail = (tail + t).slice(-2000); if (/chrom/i.test(t)) big = true; for (const m of t.matchAll(/(\d{1,3})% of/g)) if (big) say.progress(Number(m[1]) / 100); }; p.stdout.on('data', read); p.stderr.on('data', read);
      p.on('error', no); p.on('close', code => { rmSync(tmp, { recursive: true, force: true }); if (code === 0) ok(); else no(new Trouble(/ENOSPC/.test(tail) ? 'The disk is full. Make some room and run it again.' : 'The browser did not arrive. Run it again when the internet is back.', tail.replace(/\x1b\[[0-9;]*m/g, '').trim().split('\n').pop()?.slice(0, 200))); });
    }); r = browser(at, kit);
  }
  if (!r.ok) throw r.libraries ? new Trouble(`This Linux lacks some system parts that the drawing browser needs. Ask whoever takes care of it to run this once, then run the install line again:\n\n     sudo "${process.execPath}" "${path.join(kit, 'node_modules', 'playwright', 'cli.js')}" install-deps chromium\n`, r.why) : new Trouble('The drawing browser arrived but does not start on this computer.', r.why);
  say.done('ready'); writeJson(path.join(dir, '.ready'), { node: process.version, at: new Date().toISOString() });
}
// does the drawing browser start? The same two ways the kit tries
function browser(at, kit) {
  const code = "process.on('uncaughtException', e => { console.error('Error: ' + e.message); process.exit(1); }); import { chromium } from 'playwright'; let b; try { b = await chromium.launch(); } catch (e) { if (/Executable doesn't exist/.test(String(e))) throw e; b = await chromium.launch({ args: ['--no-sandbox'] }); } const p = await b.newPage(); await p.setContent('<b>1</b>'); await p.screenshot(); await b.close(); console.log('drawn');";
  const r = spawnSync(process.execPath, ['--input-type=module', '-e', code], { cwd: kit, encoding: 'utf8', timeout: 90000, windowsHide: true, env: environment(at) }), err = r.stderr || '';
  return { ok: /drawn/.test(r.stdout || ''), missing: /Executable doesn't exist/.test(err), libraries: /missing dependencies|shared libraries/i.test(err), why: (err.match(/error while loading shared libraries: [^\n]+/) || err.match(/^.*Error: ([^\n]+)/m) || [''])[0].slice(0, 200) };
}

// ---------- something to click ----------
const xml = s => s.replace(/[<>&'"]/g, c => `&#${c.charCodeAt(0)};`), sh = s => `'${s.replaceAll("'", `'\\''`)}'`;
export function clickable(home = homedir()) {
  if (MAC) return { icon: path.join(home, 'Applications', 'ExplainKit.app'), says: 'Next time open "ExplainKit" from your Applications.' };
  if (WIN) return { icon: null, says: 'Next time use the "ExplainKit" icon on your Desktop.' };
  return { icon: path.join(process.env.XDG_DATA_HOME || path.join(home, '.local', 'share'), 'applications', 'explainkit.desktop'), says: 'Next time open "ExplainKit" from your applications menu.' };
}
export function shortcut(at, dir, version) {
  const c = clickable(), art = path.join(at.root, 'icons'); mkdirSync(art, { recursive: true }); for (const f of ['icon.png', 'icon.icns', 'icon.ico']) if (existsSync(path.join(dir, 'install', 'icons', f))) cpSync(path.join(dir, 'install', 'icons', f), path.join(art, f));
  if (!WIN) writeWhole(path.join(at.root, 'open.sh'), opener(at), 0o700);
  if (MAC) {
    const fresh = path.join(at.downloads, 'ExplainKit.app'); rmSync(fresh, { recursive: true, force: true }); mkdirSync(path.join(fresh, 'Contents', 'MacOS'), { recursive: true }); mkdirSync(path.join(fresh, 'Contents', 'Resources'), { recursive: true });
    if (existsSync(path.join(art, 'icon.icns'))) cpSync(path.join(art, 'icon.icns'), path.join(fresh, 'Contents', 'Resources', 'icon.icns'));
    // LSArchitecturePriority: without it a Mac with an M chip can ask to install Rosetta for an app that is only a script
    writeWhole(path.join(fresh, 'Contents', 'Info.plist'), `<?xml version="1.0" encoding="UTF-8"?>\n<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">\n<plist version="1.0"><dict>\n${Object.entries({ CFBundleName: 'ExplainKit', CFBundleDisplayName: 'ExplainKit', CFBundleIdentifier: 'local.explainkit.app', CFBundleExecutable: 'ExplainKit', CFBundleIconFile: 'icon', CFBundlePackageType: 'APPL', CFBundleShortVersionString: version, CFBundleVersion: version.replace(/-.*/, ''), LSMinimumSystemVersion: '14.0' }).map(([k, v]) => ` <key>${k}</key><string>${xml(v)}</string>\n`).join('')} <key>LSUIElement</key><true/>\n <key>LSArchitecturePriority</key><array><string>arm64</string><string>x86_64</string></array>\n</dict></plist>\n`, 0o644);
    writeWhole(path.join(fresh, 'Contents', 'MacOS', 'ExplainKit'), `#!/bin/sh\nexec /bin/sh ${sh(path.join(at.root, 'open.sh'))} --background\n`, 0o755);
    mkdirSync(path.dirname(c.icon), { recursive: true }); rmSync(c.icon, { recursive: true, force: true }); cpSync(fresh, c.icon, { recursive: true }); rmSync(fresh, { recursive: true, force: true }); return c;
  }
  if (!WIN) {
    const arg = s => `"${s.replace(/[\\"`$]/g, '\\$&').replaceAll('\\', '\\\\').replaceAll('%', '%%')}"`; // a .desktop file reads quotes twice
    writeWhole(c.icon, `[Desktop Entry]\nType=Application\nName=ExplainKit\nComment=Write a message, get a cartoon short\nExec=/bin/sh ${arg(path.join(at.root, 'open.sh'))} --background\nIcon=${path.join(art, 'icon.png').replaceAll('\\', '\\\\')}\nTerminal=false\nCategories=AudioVideo;Video;\nActions=stop;\n\n[Desktop Action stop]\nName=Stop ExplainKit\nExec=/bin/sh ${arg(path.join(at.root, 'open.sh'))} --stop\n`, 0o644); return c;
  }
  // The texts travel as environment values, never inside the script: a folder can have any name.
  const script = "$w = New-Object -ComObject WScript.Shell; foreach ($d in @([Environment]::GetFolderPath('Desktop'), [Environment]::GetFolderPath('Programs'))) { if ($d) { $s = $w.CreateShortcut((Join-Path $d 'ExplainKit.lnk')); $s.TargetPath = $env:EK_NODE; $s.Arguments = '\"' + $env:EK_LAUNCH + '\" --background'; $s.WorkingDirectory = $env:EK_ROOT; $s.IconLocation = $env:EK_ICON + ',0'; $s.WindowStyle = 7; $s.Description = 'Write a message, get a cartoon short'; $s.Save() } }; $p = [Environment]::GetFolderPath('Programs'); $s = $w.CreateShortcut((Join-Path $p 'Remove ExplainKit.lnk')); $s.TargetPath = Join-Path $PSHOME 'powershell.exe'; $s.Arguments = '-NoProfile -ExecutionPolicy Bypass -File \"' + (Join-Path $env:EK_ROOT 'uninstall.ps1') + '\"'; $s.Save()";
  const r = spawnSync(path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe'), ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', script], { encoding: 'utf8', windowsHide: true, env: { ...process.env, EK_NODE: process.execPath, EK_LAUNCH: at.launcher, EK_ROOT: at.root, EK_ICON: path.join(art, 'icon.ico') } });
  if (r.status !== 0) return { icon: null, says: `The icon could not be made. To open it: "${process.execPath}" "${at.launcher}"` }; return c;
}
// Finds a Node every time it opens: the one that was here at the beginning may be gone or have moved.
const opener = at => `#!/bin/sh
# Opens ExplainKit. Made by its installer.
ROOT=${sh(at.root)}
good() { [ -n "$1" ] && [ -x "$1" ] && "$1" -e 'process.exit(parseInt(process.versions.node)>=${LEAST_NODE}?0:1)' >/dev/null 2>&1 </dev/null; }
for N in "$ROOT/runtime/node/bin/node" ${sh(process.execPath)} "$(command -v node 2>/dev/null)"; do
  if good "$N"; then exec "$N" "$ROOT/launch.mjs" "$@"; fi
done
echo "Node is gone from this computer. Paste the ExplainKit install line again and it will be repaired." >&2
exit 1
`;

// ---------- the screen ----------
export function screen({ first = 1, total = 0, out = process.stdout } = {}) {
  let n = first - 1, line = '', drawn = false, shown = -1; const live = out.isTTY && !process.env.CI;
  const wipe = () => { if (live && drawn) out.write('\r\x1b[2K'); drawn = false; };
  return {
    step(text) { n++; shown = -1; line = `  ${total ? `${n}/${total}` : '-'}  ${text}`; if (live) { out.write(line + ' ...'); drawn = true; } else out.write(line + '\n'); },
    progress(p) { const pc = Math.floor(Math.max(0, Math.min(1, p)) * 100); if (pc === shown) return; if (live) { shown = pc; const w = Math.floor(pc / 5); wipe(); out.write(`${line}  [${'#'.repeat(w)}${'.'.repeat(20 - w)}] ${pc}%`); drawn = true; } else if (pc >= shown + 25 || shown < 0) { shown = pc - pc % 25; if (shown > 0) out.write(`       ${shown}%\n`); } },
    done(text) { if (live) { wipe(); out.write(`${line}: ${text}\n`); } else out.write(`       ${text}\n`); },
    say(text) { wipe(); out.write(text + '\n'); },
  };
}
export const jsonScreen = (out = process.stdout) => { const w = o => out.write(JSON.stringify(o) + '\n'); return { step: step => w({ step }), progress: progress => w({ progress }), done: done => w({ done }), say: say => w({ say }) }; };

// ---------- all of it ----------
export async function install({ source, at = places(), open = true, first = 3, say = screen({ first, total: 7 }) }) {
  mkdirSync(at.root, { recursive: true, mode: 0o700 }); if (!WIN) chmodSync(at.root, 0o700); mkdirSync(at.downloads, { recursive: true });
  const before = readJson(at.state, {}); writeJson(at.state, { ...before, app: 'explainkit', format: 1, source, ...(process.env.EXPLAINKIT_HOME ? { home: path.resolve(process.env.EXPLAINKIT_HOME) } : {}) }); // from here on the uninstaller knows the folder
  const free = (() => { try { const s = statfsSync(at.root); return s.bavail * s.bsize; } catch { return Infinity; } })(), now = readJson(at.current, {}), upAndWell = isReady(at, now.current);
  if (!upAndWell && free < 1.6e9) throw new Trouble(`There is not enough room: it needs about 1.6 GB free and there are ${(free / 1e9).toFixed(1)} GB. Make some room and run it again.`);
  say.step('Getting ffmpeg, it joins the pictures and the sound'); const tools = [await stepFfmpeg(at, say)];
  writeJson(at.state, { ...readJson(at.state, {}), tools, node: process.execPath, path: process.env.PATH ?? process.env.Path ?? '' });

  say.step('Getting ExplainKit'); let v = null, use = now.current;
  try { v = await latest(source); } catch (e) { if (!upAndWell) throw e; say.done(`no answer from the download page, so version ${use} stays`); }
  if (v) {
    if (upAndWell && !newer(v.version, use) && !(v.version === use && readJson(path.join(at.versions, use, '.arrived'))?.sha256 !== v.sha256)) say.done(`already here, version ${use}`);
    else { await fetchVersion(at, source, v, p => say.progress(p)); use = v.version; say.done(`version ${use}`); }
  }
  const dir = path.join(at.versions, use), mine = await import(pathToFileURL(path.join(dir, 'install', 'setup.mjs')).href); await mine.parts(at, dir, say);

  say.step('Making something to click'); cpSync(path.join(dir, 'install', 'launch.mjs'), at.launcher + '.new'); move(at.launcher + '.new', at.launcher); for (const f of ['uninstall.sh', 'uninstall.ps1']) if (existsSync(path.join(dir, 'install', f))) cpSync(path.join(dir, 'install', f), path.join(at.root, f));
  const click = shortcut(at, dir, use); say.done(click.icon ? 'ready' : 'done');
  if (use !== now.current) writeJson(at.current, now.current && isReady(at, now.current) ? { current: use, previous: now.current, trying: true } : { current: use, previous: null });
  tidy(at); for (const d of [at.cache, at.downloads]) rmSync(d, { recursive: true, force: true }); // everything is in its place
  writeJson(at.state, { ...readJson(at.state, {}), installed: new Date().toISOString() });
  say.say(''); if (!open) { say.say(`  Ready. ${click.says}\n`); return { version: use, at }; }
  if (now.current && use !== now.current && !(await closeIdle(at))) { say.say(`  Version ${use} is ready. A video is being made, so it starts the next time you open ExplainKit.\n`); return { version: use, at }; }
  const r = spawnSync(process.execPath, [at.launcher, '--background'], { stdio: 'inherit', windowsHide: true, env: environment(at) }); if (r.status !== 0) throw new Trouble('Everything is in place, but it did not open.', `the reason is in ${path.join(at.log, 'explainkit.log')}`);
  say.say(`\n  Done. ${click.says}\n  Your videos will be in ${readJson(at.state, {}).home || path.join(homedir(), 'ExplainKit')}\n`); return { version: use, at };
}

// the version that was open closes so that the new one can start, but never in the middle of a video
async function closeIdle(at) {
  const ask = w => spawnSync(process.execPath, [at.launcher, w], { encoding: 'utf8', windowsHide: true, env: environment(at) }).stdout || ''; let s; try { s = JSON.parse(ask('--status')); } catch { return true; } if (!s.up) return true;
  const jobs = await fetch(`http://127.0.0.1:${s.port}/api/state`, { signal: AbortSignal.timeout(8000) }).then(r => r.json()).then(v => v.jobs).catch(() => []); if (Array.isArray(jobs) && jobs.some(j => ['thinking', 'drawing'].includes(j?.state))) return false; ask('--stop'); return true;
}

/** Keeps the version in use and the one before it. */
export function tidy(at) {
  const c = readJson(at.current, {}), keep = new Set([c.current, c.previous]); if (!c.current) return; let names = []; try { names = readdirSync(at.versions); } catch { return; }
  for (const n of names) if (!keep.has(n)) { try { rmSync(path.join(at.versions, n), { recursive: true, force: true }); } catch { /* still open on Windows: next time */ } }
}

if (process.argv[1] && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) {
  const a = process.argv.slice(2), value = n => (a.includes(n) ? a[a.indexOf(n) + 1] : undefined);
  const fail = (e, say) => { if (say) say({ error: e.says || 'Something unexpected happened.', detail: String(e.message || e).slice(0, 400) }); else { process.stderr.write(`\n\n  ${e.says || 'Something unexpected happened.'}\n${e.says && e.message === e.says ? '' : `  (${String(e.message || e).replace(e.says || '\u0000', '').replace(/^ \(|\)$/g, '').slice(0, 400)})\n`}\n`); } process.exit(1); };
  if (a.includes('--check-node')) process.exit(Number(process.versions.node.split('.')[0]) >= LEAST_NODE && (!value('--arch') || process.arch === value('--arch')) && npmOf() ? 0 : 1);
  else if (a.includes('--parts')) parts(places(), path.resolve(value('--parts')), jsonScreen()).then(() => process.exit(0), e => fail(e, o => process.stdout.write(JSON.stringify(o) + '\n')));
  else install({ source: value('--source') || readJson(places().state)?.source, open: !a.includes('--no-open'), first: Number(value('--first')) || 3 }).then(() => process.exit(0), e => fail(e));
}
