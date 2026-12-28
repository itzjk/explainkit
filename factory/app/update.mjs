// Newer versions: is there one, what changed, get it, and never be left without a program that works.
// A new version is put in its own folder, prepared, and started once apart from everything with empty settings. Only then is it chosen.
// The launcher (install/launch.mjs) starts it for real, and goes back by itself if it does not answer. The videos are never touched.
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, statfsSync } from 'node:fs';
import http from 'node:http';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { Trouble, environment, fetchVersion, isReady, latest, newer, places, readJson, tidy, writeJson } from '../install/setup.mjs';
import { answers, choosePort, end } from '../install/launch.mjs';

const HERE = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), AGAIN = 75, wait = ms => new Promise(r => setTimeout(r, ms));
/** "## 1.2.0 - 2027-01-31" and the "- lines" under it. */
export const changes = text => text.split(/^## /m).slice(1).map(s => { const [head, ...rest] = s.split('\n'), m = /^(\S+)(?:\s+-\s+(\d{4}-\d\d-\d\d))?/.exec(head); return { version: m?.[1] || '', date: m?.[2] || '', changes: rest.filter(l => /^- /.test(l)).map(l => l.slice(2).trim()) }; }).filter(n => n.version);
export function version() { const r = readJson(path.join(HERE, 'release.json')); if (r?.version) return r.version; try { return changes(readFileSync(path.join(HERE, 'CHANGES.md'), 'utf8'))[0].version; } catch { return '0.0.0'; } }

// started by the launcher from the folder that the installer made, or by hand?
const real = f => { try { return realpathSync(f); } catch { return null; } }; // a home folder can be reached by two names
const managed = at => !!process.send && !!process.env.EXPLAINKIT_DIR && existsSync(at.state) && real(HERE) === real(path.join(at.versions, version()));
let asked = null, working = null;

export async function check({ force = false } = {}) {
  const at = places(), current = version(), back = readJson(path.join(at.root, 'went-back.json')), base = { managed: managed(at), current, latest: null, available: false, bytes: 0, notes: [], wentBack: back && back.to === current ? { from: back.from, to: back.to, why: back.why } : null };
  if (!base.managed) return base;
  if (force || !asked || Date.now() - asked.at > 3600000) { try { asked = { at: Date.now(), v: await latest(readJson(at.state)?.source) }; } catch (e) { return { ...base, problem: e.says || 'Could not look for a newer version.' }; } }
  const v = asked.v, fell = base.wentBack?.from === v.version; // the one that did not start here is not offered again
  return { ...base, latest: v.version, available: newer(v.version, current) && !fell, bytes: v.bytes, notes: v.notes.filter(n => newer(n.version, current)) };
}

export function apply(onProgress = () => {}) { return (working ??= doIt(onProgress).finally(() => { working = null; })); }
async function doIt(onProgress) {
  const at = places(), now = version(), tell = (percent, says) => onProgress({ percent: Math.round(percent), says });
  if (!managed(at)) throw new Trouble('This copy was not made by the installer. Paste the install line to update it.'); tell(1, 'Looking at the new version');
  const source = readJson(at.state)?.source, v = await latest(source); if (!newer(v.version, now)) throw new Trouble('You already have the newest version.');
  const s = statfsSync(at.root); if (s.bavail * s.bsize < 5e8) throw new Trouble('The disk is almost full: free about 500 MB and update again.');
  const dir = await fetchVersion(at, source, v, p => tell(2 + 28 * p, 'Getting the new version'));
  if (!isReady(at, v.version)) await prepare(dir, at, tell);
  tell(88, 'Trying it before changing anything'); await tryOut(dir, at);
  writeJson(at.current, { current: v.version, previous: now, trying: true }); tidy(at); rmSync(path.join(at.cache, 'npm'), { recursive: true, force: true }); tell(100, 'Ready. It opens again by itself'); return { version: v.version };
}
// the new version knows what it needs: its own installer file does it
function prepare(dir, at, tell) {
  return new Promise((ok, no) => {
    const p = spawn(process.execPath, [path.join(dir, 'install', 'setup.mjs'), '--parts', dir], { stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true, env: environment(at) }), quit = () => p.kill(); process.once('exit', quit);
    let rest = '', says = 'Getting its parts', n = 0, error = null; p.stderr.on('data', () => {}); p.on('error', no);
    p.stdout.on('data', b => { rest += b; const lines = rest.split('\n'); rest = lines.pop(); for (const l of lines) { let o; try { o = JSON.parse(l); } catch { continue; } if (o.step) { n++; says = String(o.step); } if (o.error) error = o; tell(30 + Math.min(55, 27 * Math.max(0, n - 1) + 27 * (o.progress || 0)), says); } });
    p.on('close', code => { process.off('exit', quit); if (code === 0) ok(); else no(new Trouble(error?.error || 'The new version could not be prepared. Nothing was changed.')); });
  });
}
/** Starts a version apart, with an empty home and another port, and closes it. */
export async function tryOut(dir, at, { patience = 60000 } = {}) {
  mkdirSync(at.downloads, { recursive: true }); const home = mkdtempSync(path.join(at.downloads, 'try-')), port = await choosePort(43170); let ended = null, words = '', real = port;
  const p = spawn(process.execPath, [path.join(dir, 'app', 'run.mjs'), '--port', String(port), '--home', home, '--kit', path.join(dir, 'kit')], { cwd: dir, env: { ...environment(at), EXPLAINKIT_DIR: '' }, stdio: ['ignore', 'pipe', 'pipe', 'ipc'], windowsHide: true, detached: process.platform !== 'win32' });
  for (const s of [p.stdout, p.stderr]) s.on('data', b => { words = (words + b).slice(-2000); }); p.on('exit', c => { ended = c ?? -1; }); p.on('error', () => { ended = -1; }); p.on('message', m => { if (Number.isInteger(m?.port)) real = m.port; });
  try {
    const t0 = Date.now(); while (ended === null && Date.now() - t0 < patience && !(await answers(real))) await wait(250);
    if (ended !== null || !(await answers(real)) || !(await page(real))) throw new Trouble('The new version does not start on this computer. Nothing was changed, you keep the one you have.', words.trim().split('\n').filter(l => /error/i.test(l)).pop()?.slice(0, 200) || '');
  } finally { await end(p); rmSync(home, { recursive: true, force: true }); }
}
const page = port => new Promise(ok => { http.get({ host: '127.0.0.1', port, path: '/', timeout: 5000, headers: { host: `127.0.0.1:${port}` } }, r => { r.resume(); r.on('end', () => ok(r.statusCode === 200)); }).on('error', () => ok(false)); });

/** Chooses the version before this one. restart() makes it real. */
export function goBack() {
  const at = places(), c = readJson(at.current, {}); if (!managed(at) || !c.previous || !isReady(at, c.previous)) throw new Trouble('There is no earlier version to go back to.');
  writeJson(at.current, { current: c.previous, previous: null }); return { version: c.previous };
}
/** Ends this process so that the launcher starts the chosen version. */
export function restart() { process.exit(AGAIN); }
