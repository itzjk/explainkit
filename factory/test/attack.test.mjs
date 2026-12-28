// Things a stranger, another web page, a model or a careless hand could send. Nothing here may run, leak or get stuck.
//   node --test test/attack.test.mjs        The tests with a browser are skipped where there is none.
import { createServer } from 'node:http';
import http from 'node:http';
import { createRequire } from 'node:module';
import { chmodSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import path from 'node:path';
import test from 'node:test';
import { start } from '../app/server.mjs';
import { codex } from '../app/brain.mjs';
import { answers as alive } from '../install/launch.mjs';
import { KIT, answers, fakeModel, folder, past, until, wait } from './helpers.mjs';

let browser = null, why = false; try { browser = await createRequire(path.join(KIT, 'package.json'))('playwright').chromium.launch({ args: ['--host-resolver-rules=MAP rebind.example 127.0.0.1'] }); } catch (e) { why = `no browser here: ${String(e.message).split('\n')[0]}`; }
const opened = new Set(); test.after(async () => { for (const a of opened) await a.close(); await browser?.close(); });
const ask = (port, route, { method = 'GET', headers = {}, body } = {}) => new Promise((ok, no) => { const r = http.request({ host: '127.0.0.1', port, path: route, method, headers: { host: `localhost:${port}`, ...headers } }, res => { const parts = []; res.on('data', d => parts.push(d)); res.on('end', () => { const text = Buffer.concat(parts).toString('utf8'); let json = null; try { json = JSON.parse(text); } catch { /* not data */ } ok({ status: res.statusCode, headers: res.headers, text, json }); }); }); r.on('error', no); r.end(typeof body === 'string' || body === undefined ? body : JSON.stringify(body)); });
const post = (port, route, body) => ask(port, route, { method: 'POST', body, headers: { 'content-type': 'application/json', origin: `http://localhost:${port}` } }), state = async port => (await ask(port, '/api/state')).json;
const open = async (o = {}) => { const a = await start({ port: 0, open: false, fake: true, home: folder('a'), kit: KIT, pretendSeconds: 1.2, brainHost: 'http://127.0.0.1:9', ...o }); opened.add(a); return a; };
const files = function* (d) { for (const e of readdirSync(d, { withFileTypes: true })) { const f = path.join(d, e.name); if (e.isDirectory()) yield* files(f); else yield f; } };

test('odd messages get a sentence, never a crash', async () => {
  const app = await open(), { port } = app; app.jobs.pause(true);
  for (const b of [{}, { text: '' }, { text: '   \n\t ' }, { text: 5 }, { text: null }, { text: { a: 1 } }, { text: ['x'] }, { text: { toString: 'x' } }, { text: true }, { text: 'x', look: '__proto__' }, { text: 'x', look: 'constructor' }, { text: 'x', look: { id: 'toy' } }, { text: '\u0000\u0007' }]) { const r = await post(port, '/api/messages', b); assert.equal(r.status, 400, `${JSON.stringify(b)} gave ${r.status} ${r.text}`); assert.match(r.json.error, /^[A-Z].*\.$/); }
  assert.equal((await state(port)).jobs.length, 0);
  for (const [s, want] of [[1e9, 180], [-5, 15], ['abc', 50], [null, 50], ['40', 40], [{ a: 1 }, 50]]) { const { id } = (await post(port, '/api/messages', { text: 'x', seconds: s })).json; assert.equal((await state(port)).jobs.find(j => j.id === id).seconds, want, JSON.stringify(s)); }
  const long = `${'In this town the sky is made of soup. '.repeat(1500)}END`, { id } = (await post(port, '/api/messages', { text: long })).json; assert.ok((await state(port)).jobs.find(j => j.id === id).text.length <= 2000); assert.equal((await post(port, '/api/messages', { text: 'x'.repeat(5e6) }).catch(() => ({ status: 413 }))).status, 413);
  const { id: pretty } = (await post(port, '/api/messages', { text: '😀'.repeat(1200), __proto__: { look: 'x' } })).json; assert.ok((await state(port)).jobs.find(j => j.id === pretty)); for (const b of ['"x"', 'null', '[]', '{', '{"text":"x"', '\ufeff{"text":"x"}']) assert.equal((await post(port, '/api/messages', b)).status, 400, b);
  for (const [route, b] of [['change', { text: { a: 1 } }], ['answer', { text: 5 }], ['answer', {}], ['nothing', {}]]) { const r = await post(port, `/api/jobs/${id}/${route}`, b); assert.ok(r.status >= 400 && r.status < 500, `${route} gave ${r.status} ${r.text}`); }
  for (const b of [{ brain: 'nobody' }, { brain: { a: 1 } }, { brain: '__proto__' }, { forget: '__proto__' }, { voice: ['a'] }, { key: 5 }]) assert.ok((await post(port, '/api/settings', b)).status < 500, JSON.stringify(b)); assert.equal((await state(port)).brain.ready, true); await app.close();
});

test('two at once and a full line: one works, the others wait their turn, and the fifty-first is told to wait', async () => {
  const app = await open({ pretendSeconds: 30 }), { port } = app, all = await Promise.all(Array.from({ length: 60 }, (_, i) => post(port, '/api/messages', { text: `video ${i}` }))), good = all.filter(r => r.status === 200), full = all.filter(r => r.status === 429); assert.equal(good.length, 51); assert.equal(full.length, 9); assert.match(full[0].json.error, /50 videos waiting/);
  await wait(400); let s = await state(port); assert.equal(s.jobs.filter(j => ['thinking', 'drawing'].includes(j.state)).length, 1); assert.equal(s.jobs.filter(j => j.state === 'waiting').length, 50); assert.equal(new Set(s.jobs.map(j => j.id)).size, 51);
  // twenty hands on the same button
  const now = s.jobs.find(j => j.state === 'thinking'); const stops = await Promise.all(Array.from({ length: 20 }, () => post(port, `/api/jobs/${now.id}/stop`, {}))); assert.ok(stops.every(r => r.status === 200)); await wait(300); s = await state(port); assert.equal(s.jobs.find(j => j.id === now.id).state, 'stopped'); assert.equal(s.jobs.filter(j => ['thinking', 'drawing'].includes(j.state)).length, 1, 'only the next one starts');
  await Promise.all(Array.from({ length: 20 }, () => post(port, `/api/jobs/${now.id}/change`, { text: '' }))); s = await state(port); assert.equal(s.jobs.filter(j => ['thinking', 'drawing'].includes(j.state)).length, 1); await app.close();
});

test('another web page open in the same browser can neither read it nor drive it', { skip: why, timeout: 60000 }, async () => {
  const app = await open(), { port } = app; app.jobs.pause(true); const { id } = (await post(port, '/api/messages', { text: 'mine' })).json, evil = createServer((q, r) => { r.writeHead(200, { 'content-type': 'text/html' }); r.end('<!doctype html><title>evil</title><body>evil'); }); await new Promise(ok => { evil.listen(0, '127.0.0.1', ok); });
  const c = await browser.newContext(), p = await c.newPage(), T = `http://localhost:${port}`, bad = evil.address().port;
  for (const from of [`http://localhost:${bad}`, `http://127.0.0.1:${bad}`, `http://rebind.example:${bad}`]) {
    await p.goto(from); const got = await p.evaluate(async ({ T, id }) => {
      const out = {}, tries = { read: () => fetch(`${T}/api/state`).then(r => r.text()), blind: () => fetch(`${T}/api/messages`, { method: 'POST', mode: 'no-cors', body: '{"text":"evil"}' }).then(r => r.type), json: () => fetch(`${T}/api/messages`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{"text":"evil"}' }).then(r => r.text()), stop: () => fetch(`${T}/api/jobs/${id}/stop`, { method: 'POST', mode: 'no-cors', body: '' }).then(r => r.type) };
      for (const [k, f] of Object.entries(tries)) out[k] = await f().catch(e => `refused ${e.name}`); navigator.sendBeacon(`${T}/api/messages`, '{"text":"evil"}');
      out.news = await new Promise(ok => { const s = new EventSource(`${T}/api/events`); s.onmessage = m => ok(m.data); s.onerror = () => { s.close(); ok('refused'); }; }); out.socket = await new Promise(ok => { const s = new WebSocket(T.replace('http', 'ws') + '/api/events'); s.onopen = () => ok('open'); s.onerror = () => ok('refused'); });
      out.picture = await new Promise(ok => { const i = new Image(); i.onload = () => ok('seen'); i.onerror = () => ok('refused'); i.src = `${T}/icons/icon-192.png`; }); out.frame = await new Promise(ok => { const f = document.createElement('iframe'); f.src = T; f.onload = () => { let t = 'cannot look'; try { t = f.contentDocument.title; } catch { /* another origin */ } ok(t); }; document.body.append(f); });
      const form = document.createElement('form'); form.method = 'POST'; form.enctype = 'text/plain'; form.action = `${T}/api/messages`; form.target = 'x'; const field = document.createElement('input'); field.name = '{"text":"evil","a":"'; field.value = '"}'; form.append(field); const f = document.createElement('iframe'); f.name = 'x'; document.body.append(f, form); form.submit(); await new Promise(r => setTimeout(r, 400)); return out;
    }, { T, id });
    assert.match(got.read, /refused/, from); assert.equal(got.json, 'refused TypeError'); assert.equal(got.news, 'refused'); assert.equal(got.socket, 'refused'); assert.equal(got.picture, 'refused'); assert.notEqual(got.frame, 'ExplainKit'); const s = await state(port); assert.deepEqual(s.jobs.map(j => [j.text, j.state]), [['mine', 'waiting']], from);
  }
  // a name that first pointed at the evil server and now points at this one
  const r = await p.goto(`http://rebind.example:${port}/`); assert.equal(r.status(), 403); assert.equal(await p.evaluate(() => fetch('/api/state').then(x => x.status)), 403); evil.close(); evil.closeAllConnections(); await c.close(); await app.close();
});

test('what a model writes is shown as text: no tags, no scripts, no path, no command', { skip: why || (KIT ? false : 'no kit'), timeout: 60000 }, async () => {
  const nasty = '<img src=x onerror="window.hurt=1">', say = answers(); Object.assign(say.scout, { title: `../../${nasty}`, truth: `$(touch hurt) \`touch hurt\` ${nasty}` }); say.checker.facts[0].use = nasty; say.checker.facts[3].note = nasty; say.checker.facts[3].claim = nasty; say.opener.openings = [nasty, 'Your roof lets them in at night.']; say.stranger.top[0].why = nasty; say.editor = { ready: false, problems: [{ line: nasty, why: nasty, better: nasty }] };
  const m = await fakeModel({ say, slow: 150 }), before = process.env.OLLAMA_HOST; process.env.OLLAMA_HOST = m.url; const home = folder('model'), app = await open({ fake: false, home, brainHost: m.url }), { port } = app; assert.equal((await post(port, '/api/settings', { brain: 'ollama' })).status, 200);
  const c = await browser.newContext(), p = await c.newPage(), errors = []; p.on('pageerror', e => errors.push(e.message)); await p.goto(`http://localhost:${port}`); if (await p.isVisible('#voice-ok')) await p.click('#voice-ok'); await p.fill('#text', nasty); await p.click('#send'); await until(async () => { const j = (await state(port)).jobs[0]; return j && (past(j, 'editor') || j.state === 'failed'); }, { for: 30000, why: async () => JSON.stringify((await state(port)).jobs[0]) }); await wait(500);
  const { id } = (await state(port)).jobs[0]; await post(port, `/api/jobs/${id}/stop`, {}); await wait(300); const j = (await state(port)).jobs[0]; assert.ok(JSON.stringify(j).includes('onerror'), 'the nasty text did not even arrive'); assert.equal(await p.evaluate(() => window.hurt), undefined); assert.equal(await p.$('main img[src="x"]'), null); await p.goto(`http://localhost:${port}/#/`); await wait(500); assert.equal(await p.evaluate(() => window.hurt), undefined); assert.deepEqual(errors, []);
  for (const f of files(home)) assert.ok(!/hurt$/.test(f), f); assert.deepEqual(readdirSync(path.join(home, 'videos')), [id]); await c.close(); await app.close(); await m.close(); if (before === undefined) delete process.env.OLLAMA_HOST; else process.env.OLLAMA_HOST = before;
});

test('everything the program writes is only for its owner', { skip: process.platform === 'win32' }, async () => {
  const home = folder('modes'), app = await open({ home }), { id } = (await post(app.port, '/api/messages', { text: 'x' })).json; await post(app.port, '/api/settings', { brain: 'gemini', key: 'a-pretend-key-of-a-test' }); await until(async () => (await state(app.port)).jobs[0].state === 'done'); assert.equal(statSync(home).mode & 0o077, 0, 'the folder');
  for (const f of files(home)) if (/\.(json|txt)$|\.running$/.test(f)) assert.equal(statSync(f).mode & 0o077, 0, `${path.relative(home, f)} can be read by others`); for (const f of files(home)) if (!f.endsWith('settings.json')) assert.ok(!readFileSync(f).includes('a-pretend-key-of-a-test'), f); assert.ok(id); await app.close();
});

test('with a thousand videos it still answers small and fast, and the launcher still knows that it is alive', async () => {
  const home = folder('many'), log = Array.from({ length: 60 }, (_, i) => ({ step: 'writer', says: `${i} ${'word '.repeat(42)}`, at: new Date().toISOString() })), facts = Array.from({ length: 8 }, () => 'A fact that has to be checked before it is posted. '.repeat(3));
  for (let i = 0; i < 1000; i++) { const id = `${(1e12 + i).toString(36)}-abcd${String(i).padStart(4, '0')}`, d = path.join(home, 'videos', id); mkdirSync(d, { recursive: true }); writeFileSync(path.join(d, 'job.json'), JSON.stringify({ id, text: `video ${i}`, look: 'toy', seconds: 40, state: 'done', step: 'render', says: 'Your video is ready.', title: `Video ${i}`, createdAt: new Date(1e12 + i).toISOString(), facts, log, openings: log.slice(0, 11).map(l => ({ text: l.says, kept: false })), work: { phase: 'done' } })); }
  const app = await open({ home }), t = Date.now(), r = await ask(app.port, '/api/state'); assert.equal(r.json.jobs.length, 1000); assert.ok(r.text.length < 3e6, `${r.text.length} letters`); assert.ok(Date.now() - t < 3000); assert.equal(await alive(app.port), true); assert.ok((await ask(app.port, '/api/state?brief')).text.length < 200); await app.close();
});

test('the brain that can run commands gets no hands, and reads the web only when it cannot read this computer', { skip: process.platform === 'win32' }, async () => {
  const dir = folder('codex'), bin = path.join(dir, 'codex'), seen = path.join(dir, 'seen'), make = features => { writeFileSync(bin, `#!/bin/sh\nif [ "$1" = features ]; then printf '${features}'; exit; fi\ncase "$*" in *--help*) echo '--effort'; exit;; esac\nprintf '%s\\n' "$PWD" "$@" >'${seen}'\nwhile [ $# -gt 0 ]; do [ "$1" = -o ] && printf '{"a":1}' >"$2"; shift; done\ncat >/dev/null\n`); chmodSync(bin, 0o755); };
  make('shell_tool  stable  true\\nview_image  stable  true\\nhooks  removed  false\\n'); const a = codex(bin); assert.equal(a.search, true); assert.equal(await a.ask('$(touch x) `id`'), '{"a":1}'); const args = readFileSync(seen, 'utf8').split('\n'), line = args.join(' '); assert.match(line, /-s read-only --disable shell_tool --disable view_image /); assert.ok(!line.includes('hooks')); assert.match(line, /web_search="live"/); assert.ok(!line.includes('touch'), 'the question goes in the command line'); assert.match(args[0], /explainkit-brain-/); assert.deepEqual(readdirSync(dir).sort(), ['codex', 'seen']);
  make('something_else  stable  true\\n'); const b = codex(bin); assert.equal(b.search, false); await b.ask('x'); assert.match(readFileSync(seen, 'utf8'), /web_search="disabled"/);
});
