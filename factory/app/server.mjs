#!/usr/bin/env node
// The page and the work behind it, on this computer. Only the standard library of Node.
// It listens on 127.0.0.1. The phone has its own door (phone.mjs), closed until the person opens it.
import { createServer } from 'node:http';
import { createReadStream, existsSync, mkdirSync, readFileSync, realpathSync, rmSync, statSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { homedir, tmpdir } from 'node:os';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import path from 'node:path';
import { Jobs, LOOKS, Say, writeWhole } from './jobs.mjs';
import { Phone } from './phone.mjs';
import { options, tryKey } from './brain.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url)), WEB = path.join(HERE, 'web');
const TYPES = { html: 'text/html; charset=utf-8', js: 'text/javascript; charset=utf-8', mjs: 'text/javascript; charset=utf-8', css: 'text/css; charset=utf-8', json: 'application/json', webmanifest: 'application/manifest+json', svg: 'image/svg+xml', png: 'image/png', jpg: 'image/jpeg', webp: 'image/webp', gif: 'image/gif', ico: 'image/x-icon', woff2: 'font/woff2', ttf: 'font/ttf', mp3: 'audio/mpeg', wav: 'audio/wav', mp4: 'video/mp4', webm: 'video/webm', txt: 'text/plain; charset=utf-8' };
const GUARDS = { 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer', 'x-frame-options': 'DENY', 'cross-origin-opener-policy': 'same-origin', 'cross-origin-resource-policy': 'same-origin',
  'content-security-policy': "default-src 'self'; img-src 'self' data: blob:; media-src 'self' blob:; style-src 'self' 'unsafe-inline'; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'" };

export const findKit = () => [process.env.EXPLAINKIT_KIT, path.join(HERE, '..', 'kit'), path.join(HERE, '..', 'explainkit'), path.join(HERE, '..', '..', 'explainkit'), path.join(HERE, '..', '..'), path.join(HERE, '..', 'node_modules', 'explainkit')].filter(Boolean).map(p => path.resolve(p)).find(p => existsSync(path.join(p, 'src', 'crew.mjs'))) || null;
const packageVersion = () => { try { return JSON.parse(readFileSync(path.join(HERE, '..', 'package.json'), 'utf8')).version || '0.1.0'; } catch { return '0.1.0'; } };
const optional = async file => { if (!existsSync(path.join(HERE, file))) return null; try { return await import(pathToFileURL(path.join(HERE, file)).href); } catch (e) { console.error(`${file}: ${e.message}`); return null; } };

// ---------- who is asking ----------
// Another web page open in the same browser can send requests here. It cannot fake Host or Origin, so those two decide.
export function stranger(req, host) {
  if (!/^\/(?!\/)/.test(req.url)) return 'address'; const reads = req.url.startsWith('/api/'); // "//other/api" is another address, not a path
  const port = host.split(':').at(-1), names = host.startsWith('127.0.0.1:') ? [`127.0.0.1:${port}`, `localhost:${port}`, `[::1]:${port}`] : [host], h = String(req.headers.host || '').toLowerCase();
  if (!names.includes(h)) return 'host';
  const site = req.headers['sec-fetch-site'], origin = req.headers.origin, write = !['GET', 'HEAD'].includes(req.method);
  if (origin !== undefined && origin !== `http://${h}` && (write || reads)) return 'origin';
  if (site && !['same-origin', 'none'].includes(site) && (write || reads)) return 'site';
  if (write && origin === undefined && !/^application\/json\b/i.test(req.headers['content-type'] || '')) return 'form';
  return null;
}
// a tunnel or a proxy on this computer speaks for somebody who is somewhere else
const forwarded = req => ['x-forwarded-for', 'x-forwarded-host', 'forwarded', 'x-real-ip', 'cf-connecting-ip', 'tailscale-user-login'].some(h => req.headers[h] !== undefined);

function readBody(req, most) {
  return new Promise((ok, no) => {
    const parts = []; let size = 0;
    req.on('data', d => { size += d.length; if (size > most) { req.pause(); no(new Say(413, 'That is too long.')); } else parts.push(d); });
    req.on('error', no); req.on('aborted', () => no(new Say(400, 'The message was cut.')));
    req.on('end', () => { const t = Buffer.concat(parts).toString('utf8'); if (!t.trim()) return ok({}); try { const v = JSON.parse(t); if (v === null || typeof v !== 'object' || Array.isArray(v)) throw new Error(); ok(v); } catch { no(new Say(400, 'That message could not be read.')); } });
  });
}
function sendFile(req, res, file, { cache = 'no-cache', name = null } = {}) {
  const st = statSync(file), type = TYPES[path.extname(file).slice(1).toLowerCase()] || 'application/octet-stream', tag = `"${st.size.toString(36)}-${Math.round(st.mtimeMs).toString(36)}"`;
  const head = { ...GUARDS, 'content-type': type, 'accept-ranges': 'bytes', etag: tag, 'cache-control': cache, ...(name ? { 'content-disposition': `attachment; filename="${name}"` } : {}) };
  if (req.headers['if-none-match'] === tag && !req.headers.range) { res.writeHead(304, head); return res.end(); }
  let from = 0, to = st.size - 1, code = 200; const r = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || ''), fresh = !req.headers['if-range'] || req.headers['if-range'] === tag;
  if (r && fresh && (r[1] || r[2])) {
    if (r[1]) { from = Number(r[1]); if (r[2]) to = Math.min(to, Number(r[2])); } else from = Math.max(0, st.size - Number(r[2]));
    if (from > to || from >= st.size) { res.writeHead(416, { ...head, 'content-range': `bytes */${st.size}` }); return res.end(); }
    code = 206; head['content-range'] = `bytes ${from}-${to}/${st.size}`;
  }
  head['content-length'] = Math.max(0, to - from + 1); res.writeHead(code, head); if (req.method === 'HEAD' || !st.size) return res.end();
  const s = createReadStream(file, { start: from, end: to }); s.on('error', () => res.destroy()); res.on('close', () => s.destroy()); s.pipe(res);
}
function sendPage(req, res, url) {
  let name; try { name = decodeURIComponent(url.pathname); } catch { throw new Say(404, 'That page does not exist.'); }
  const parts = name.split('/').filter(Boolean); if (/[\0\\]/.test(name) || parts.some(p => p.startsWith('.'))) throw new Say(404, 'That page does not exist.');
  let file = path.join(WEB, ...parts); if (!parts.length) file = path.join(WEB, 'index.html');
  let real; try { real = realpathSync(file); if (!statSync(real).isFile()) throw new Error(); } catch { throw new Say(404, 'That page does not exist.'); }
  if (!real.startsWith(realpathSync(WEB) + path.sep)) throw new Say(404, 'That page does not exist.'); sendFile(req, res, real);
}
function openBrowser(url) {
  const [cmd, ...args] = process.platform === 'darwin' ? ['open', url] : process.platform === 'win32' ? ['rundll32', 'url.dll,FileProtocolHandler', url] : ['xdg-open', url];
  try { const p = spawn(cmd, args, { stdio: 'ignore', detached: true }); p.on('error', () => {}); p.unref(); } catch { /* the address is on the screen */ }
}
const plainName = t => String(t || 'video').normalize('NFD').replace(/[^\w\s-]/g, '').trim().replace(/\s+/g, '-').slice(0, 60) || 'video';

// ---------- the program ----------
export async function start({ port = 4317, fake = false, home = fake ? path.join(tmpdir(), 'explainkit-pretend') : path.join(homedir(), 'ExplainKit'), kit = findKit(), open = true, pretendSeconds = 20, brainHost, brainBase, address } = {}) {
  if (!fake && !kit) throw new Error('explainkit was not found. Start with --kit <folder>.');
  home = path.resolve(home); mkdirSync(home, { recursive: true, mode: 0o700 });
  // two programs must never work on the same videos: if this one is open already, show it and leave
  const mark = path.join(home, '.running'), ours = async p => { const d = await fetch(`http://127.0.0.1:${p}/api/state`, { signal: AbortSignal.timeout(4000) }).then(r => r.json()).catch(() => null); return !!(d?.looks && d?.brain); };
  const already = p => { const url = `http://localhost:${p}`; if (open) openBrowser(url); return { url, port: p, already: true, close: async () => {} }; };
  let last = null; try { last = Number(readFileSync(mark, 'utf8')); } catch { /* it was closed well */ } if (last && await ours(last)) return already(last);
  // settings.json can hold a key: only its owner can read it, and it is never sent to the page
  const file = path.join(home, 'settings.json'); let settings = {}; try { settings = JSON.parse(readFileSync(file, 'utf8')) || {}; } catch { /* the first time */ }
  const keep = patch => { settings = { ...settings, ...patch }; try { writeWhole(file, JSON.stringify(settings, null, 1), 0o600); } catch (e) { throw e.code === 'ENOSPC' ? new Say(507, 'The disk of this computer is full. Free about 1 GB.') : e; } };
  const newcomer = fake === 'new'; if (fake && !newcomer && settings.brain === undefined) settings.brain = 'gemini';
  const tools = kit ? await import(pathToFileURL(path.join(kit, 'src', 'util.mjs')).href).catch(() => null) : null, voice = await optional('voice.mjs'), updater = await optional('update.mjs');
  let jobs = null; const listeners = new Set(); let phone = null, updating = false, ending = null, brains = { at: 0, list: null };

  // a phone that fell asleep does not read: it is let go, and it comes back by itself when it wakes up
  const news = data => { const s = `data: ${JSON.stringify(data)}\n\n`; for (const l of listeners) if (l.writableLength > 2e6) l.destroy(); else l.write(s); };

  const brainList = async () => { if (!brains.list || Date.now() - brains.at > 4000) brains = { at: Date.now(), list: options(settings, { kit: tools, host: brainHost }) }; const list = await brains.list; return fake ? list.map(o => ({ ...o, ready: o.id === 'paste' || (o.id === settings.brain && (!!settings.keys?.gemini || !newcomer)) })) : list; };
  const voiceState = async () => { if (fake || !voice) return { ready: !!fake, name: 'Heart', voices: [{ id: 'af_heart', name: 'Heart', line: 'Warm and clear' }] }; const list = await voice.voices(), v = list.find(x => x.id === settings.voice) || list[0]; return { ready: await voice.ready(), name: v?.name || null, id: v?.id || null, voices: list }; };
  const state = async local => {
    const list = await brainList(), mine = list.find(o => o.id === settings.brain);
    return { version: updater?.version?.() || packageVersion(), local, brain: { ready: !!mine?.ready, name: mine?.name || null, id: mine?.id || null, options: list }, voice: await voiceState(), looks: LOOKS, jobs: jobs.list(), phone: phone.view({ local }) };
  };

  const onlyHere = local => { if (!local) throw new Say(403, 'Do this on the computer, not on the phone.'); };
  async function setUp(b) {
    if (b.forget !== undefined) { const { [String(b.forget)]: gone, ...rest } = settings.keys || {}; void gone; keep({ keys: rest, ...(settings.brain === b.forget ? { brain: null } : {}) }); }
    if (b.voice !== undefined) { const ids = (await voiceState()).voices.map(v => v.id); if (b.voice !== null && !ids.includes(b.voice)) throw new Say(400, 'That voice does not exist.'); keep({ voice: b.voice }); }
    if (b.brain === null) keep({ brain: null });
    else if (b.brain !== undefined || b.key !== undefined) {
      brains.at = 0; const id = b.brain ?? settings.brain, one = (await brainList()).find(o => o.id === id); if (!one) throw new Say(400, 'That brain does not exist.');
      const before = [settings.brain, settings.keys?.[id], settings.model].join(); let keys = settings.keys || {};
      if (one.needs === 'key') {
        const key = b.key === undefined ? keys[id] : String(b.key).trim(); if (!key) throw new Say(400, 'Paste the key first.');
        if (b.key !== undefined) { const t = fake ? { ok: !/bad/.test(key), says: 'Google does not accept this key. Copy it again and paste it here.' } : await tryKey(key, { base: brainBase }); if (!t.ok) throw new Say(400, t.says); keys = { ...keys, [id]: key }; }
      } else if (!one.ready && !fake) throw new Say(409, one.how);
      keep({ brain: id, keys, ...(typeof b.model === 'string' ? { model: b.model.slice(0, 120) } : {}), ...(b.agree === true ? { agreed: new Date().toISOString() } : {}) });
      brains.at = 0; await jobs.wake({ restart: before !== [settings.brain, settings.keys?.[id], settings.model].join() });
    }
    brains.at = 0; news({ type: 'state' }); const s = await state(true); return { ok: true, brain: s.brain, voice: s.voice };
  }
  async function update() {
    if (!updater) throw new Say(501, 'To update, paste the install line again. Your videos stay where they are.');
    if (jobs.busy) throw new Say(409, 'A video is being made. Update when it is ready, or stop it first.'); if (updating) throw new Say(409, 'It is being updated already.');
    updating = true; jobs.pause(true);
    try { const r = await updater.apply(p => news({ type: 'update', percent: p?.percent ?? null, says: p?.says || '' })); return { ok: true, version: r?.version || null, restarting: true }; }
    catch (e) { jobs.pause(false); throw new Say(500, String(e?.says || e?.message || 'The update did not work. You keep the version you have.').split('\n')[0].slice(0, 300)); } finally { updating = false; }
  }

  async function api(req, res, url, local) {
    const reply = (v, code = 200) => { res.writeHead(code, { ...GUARDS, 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' }); res.end(JSON.stringify(v)); };
    const [, , what, id, act] = url.pathname.split('/'), route = `${req.method === 'HEAD' ? 'GET' : req.method} ${what || ''}${id !== undefined ? '/:id' : ''}${act !== undefined ? `/${act}` : ''}`, body = () => readBody(req, act === 'answer' ? 900000 : 64000);
    switch (route) {
      case 'GET state': return reply(url.searchParams.has('brief') ? { version: updater?.version?.() || packageVersion(), jobs: [] } : await state(local)); // brief: the launcher only wants to know that it is alive
      case 'GET events': {
        res.writeHead(200, { ...GUARDS, 'content-type': 'text/event-stream; charset=utf-8', 'cache-control': 'no-store', connection: 'keep-alive', 'x-accel-buffering': 'no' }); res.write('retry: 2000\n\n'); if (req.method === 'HEAD') return res.end();
        for (const job of jobs.list()) if (!['done', 'failed', 'stopped'].includes(job.state)) res.write(`data: ${JSON.stringify({ type: 'job', job })}\n\n`);
        listeners.add(res); const beat = setInterval(() => res.write(': here\n\n'), 20000), gone = () => { clearInterval(beat); listeners.delete(res); }; res.on('close', gone); res.on('error', gone); return undefined;
      }
      case 'POST messages': {
        const b = await body(), mine = (await brainList()).find(o => o.id === settings.brain); if (!mine) throw new Say(409, 'Connect a free brain first.');
        return reply(jobs.add(b));
      }
      case 'POST jobs/:id/change': { const b = await body(); return reply(jobs.change(id, b.text)); }
      case 'POST jobs/:id/resume': await body(); return reply(jobs.resume(id));
      case 'POST jobs/:id/answer': { const b = await body(); return reply(jobs.answer(id, b.text)); }
      case 'POST jobs/:id/stop': await body(); return reply(await jobs.stop(id));
      case 'GET jobs/:id/video': return sendFile(req, res, jobs.file(id, 'video'), url.searchParams.has('download') ? { name: `${plainName(jobs.get(id).title)}.mp4` } : {});
      case 'GET jobs/:id/cover': return sendFile(req, res, jobs.file(id, 'cover'));
      case 'POST settings': onlyHere(local); return reply(await setUp(await body()));
      case 'GET phone': onlyHere(local); return reply(phone.code());
      case 'POST phone': {
        onlyHere(local); const b = await body(); let r; try { r = b.on === false ? await phone.turnOff() : await phone.turnOn({ fresh: b.fresh === true }); } catch (e) { throw new Say(409, e.message); }
        news({ type: 'state' }); return reply(r);
      }
      case 'GET update': onlyHere(local); return reply(updater ? await updater.check({ force: url.searchParams.has('force') }) : { managed: false, current: packageVersion(), latest: null, available: false, notes: [] });
      case 'POST update': { onlyHere(local); await body(); const r = await update(); reply(r); setTimeout(() => close().finally(() => updater.restart()), 400); return undefined; }
      default: throw new Say(404, 'That does not exist.');
    }
  }
  const handle = (local, host) => async (req, res) => {
    try {
      const who = stranger(req, host()); if (who) throw new Say(403, 'This request came from somewhere else.');
      if (local && forwarded(req)) throw new Say(403, 'This page is only for this computer. For the phone, press “Use it from your phone”.');
      const url = new URL(req.url, `http://${host()}`); if (url.pathname.startsWith('/api/')) return await api(req, res, url, local);
      if (!['GET', 'HEAD'].includes(req.method)) throw new Say(405, 'That does not exist.'); return sendPage(req, res, url);
    } catch (e) {
      const known = e instanceof Say; if (!known) console.error(e); if (res.headersSent) return res.destroy();
      res.writeHead(known ? e.status : 500, { ...GUARDS, 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...(e.status === 413 ? { connection: 'close' } : {}) }); return res.end(JSON.stringify({ error: known ? e.message : 'Something went wrong on the computer. Try again.' }));
    }
  };

  // the door for this computer; if another program has the port, the next one is tried
  let server, used = port;
  for (let k = 0; ; k++) {
    server = createServer(handle(true, () => `127.0.0.1:${server.address()?.port ?? used}`)); server.requestTimeout = 60000; used = port ? port + k : 0;
    try { await new Promise((ok, no) => { server.once('error', no); server.listen(used, '127.0.0.1', ok); }); break; }
    catch (e) { if (e.code !== 'EADDRINUSE' || k >= 10) throw e; }
  }
  used = server.address().port; try { writeWhole(mark, String(used)); } catch { /* a full disk: the port check still works */ }
  jobs = new Jobs({ home, kit, fake: !!fake, pretendSeconds, settings: () => ({ brain: settings.brain, keys: settings.keys, model: settings.model, voice: settings.voice }) });
  jobs.on('job', job => news({ type: 'job', job }));
  phone = new Phone({ port: used, load: () => settings.phone, save: p => keep({ phone: p }), handler: (req, res) => handle(false, () => `${phone.host}:${used}`)(req, res), onChange: () => news({ type: 'state' }), ...(address ? { address } : {}) });
  await phone.resume(); jobs.next();
  const url = `http://localhost:${used}`; if (open) openBrowser(url);
  const close = () => (ending ??= (async () => { for (const l of listeners) l.end(); await phone.stop(); await jobs.close(); await new Promise(ok => { server.close(ok); server.closeAllConnections(); }); rmSync(mark, { force: true }); })());
  return { url, port: used, jobs, phone, close };
}

if (process.argv[1] && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) {
  const { values: v, positionals } = parseArgs({ allowPositionals: true, options: { port: { type: 'string' }, home: { type: 'string' }, kit: { type: 'string' }, 'no-open': { type: 'boolean' }, fake: { type: 'boolean' }, 'pretend-seconds': { type: 'string' } } });
  const app = await start({ ...(v.port ? { port: Number(v.port) } : {}), ...(v.home ? { home: v.home } : {}), ...(v.kit ? { kit: path.resolve(v.kit) } : {}), open: !v['no-open'], fake: v.fake ? (positionals.includes('new') ? 'new' : true) : false, ...(v['pretend-seconds'] ? { pretendSeconds: Number(v['pretend-seconds']) } : {}) }).catch(e => { console.error(e.message); process.exit(1); });
  console.log(app.already ? `ExplainKit is already open at ${app.url}` : `ExplainKit is ready at ${app.url}\nKeep this window open while you use it. Close it to stop.`);
  if (app.already) process.exit(0);
  for (const s of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(s, async () => { await app.close(); process.exit(0); });
}
