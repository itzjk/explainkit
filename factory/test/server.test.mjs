import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { createServer } from 'node:http';
import { existsSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { start } from '../app/server.mjs';
import { KIT, folder, past, until } from './helpers.mjs';

// raw requests: a browser would not let us write Host or Origin
const ask = (port, route, { method = 'GET', headers = {}, body, host = `localhost:${port}`, at = '127.0.0.1' } = {}) => new Promise((ok, no) => {
  const r = http.request({ host: at, port, path: route, method, headers: { ...(host ? { host } : {}), ...headers } }, res => { const parts = []; res.on('data', d => parts.push(d)); res.on('end', () => { const raw = Buffer.concat(parts), text = raw.toString('utf8'); let json = null; try { json = JSON.parse(text); } catch { /* not data */ } ok({ status: res.statusCode, headers: res.headers, raw, text, json }); }); });
  r.on('error', no); r.end(body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body));
});
const post = (port, route, body, o = {}) => ask(port, route, { method: 'POST', body, ...o, headers: { 'content-type': 'application/json', origin: `http://localhost:${port}`, ...o.headers } });
const open = (o = {}) => start({ port: 0, open: false, fake: true, home: folder('s'), kit: KIT, pretendSeconds: 1.2, brainHost: 'http://127.0.0.1:9', ...o });
// everything that comes through the live channel
const listen = (port, headers = {}, at = '127.0.0.1', host = `localhost:${port}`) => { const l = { news: [], closed: false }; const r = http.get({ host: at, port, path: '/api/events', headers: { host, ...headers } }, res => { l.status = res.statusCode; l.type = res.headers['content-type']; let rest = ''; res.on('data', d => { rest += d; const all = rest.split('\n\n'); rest = all.pop(); for (const p of all) if (p.startsWith('data: ')) l.news.push(JSON.parse(p.slice(6))); }); res.on('close', () => { l.closed = true; }); res.on('error', () => { l.closed = true; }); }); r.on('error', () => { l.closed = true; }); l.stop = () => r.destroy(); return l; };

test('from the message to the video, over http, with live news', async () => {
  const app = await open(), { port } = app, live = listen(port); const s = (await ask(port, '/api/state')).json;
  assert.deepEqual(Object.keys(s).filter(k => ['version', 'brain', 'voice', 'looks', 'jobs', 'phone'].includes(k)).length, 6); assert.equal(s.brain.ready, true); assert.equal(s.local, true); assert.ok(s.looks.length >= 5 && s.looks.every(l => l.id && l.name && l.line)); assert.deepEqual(s.phone, { on: false, url: null });
  const made = await post(port, '/api/messages', { text: 'In this town, everyone is poor, except me', look: 'toy', seconds: 40 }); assert.equal(made.status, 200); const { id } = made.json; assert.equal((await ask(port, `/api/jobs/${id}/video`)).status, 404);
  await until(() => live.news.some(n => n.job?.state === 'done')); assert.equal(live.type, 'text/event-stream; charset=utf-8'); const mine = live.news.filter(n => n.type === 'job'); assert.ok(new Set(mine.map(n => n.job.step)).size >= 11); for (const k of ['id', 'text', 'look', 'state', 'step', 'says', 'startedAt', 'seconds', 'error', 'title', 'facts']) assert.ok(k in mine.at(-1).job, k);
  // the phone and the browser ask for pieces of the video
  const all = await ask(port, `/api/jobs/${id}/video`), size = all.raw.length; assert.equal(all.headers['content-type'], 'video/mp4'); assert.equal(all.headers['accept-ranges'], 'bytes'); const part = await ask(port, `/api/jobs/${id}/video`, { headers: { range: 'bytes=0-1' } }); assert.equal(part.status, 206); assert.equal(part.raw.length, 2); assert.equal(part.headers['content-range'], `bytes 0-1/${size}`);
  const end = await ask(port, `/api/jobs/${id}/video`, { headers: { range: 'bytes=-10' } }); assert.deepEqual(end.raw, all.raw.subarray(-10)); const rest = await ask(port, `/api/jobs/${id}/video`, { headers: { range: `bytes=${size - 5}-` } }); assert.equal(rest.raw.length, 5); assert.equal((await ask(port, `/api/jobs/${id}/video`, { headers: { range: `bytes=${size}-` } })).status, 416);
  const head = await ask(port, `/api/jobs/${id}/video`, { method: 'HEAD' }); assert.equal(Number(head.headers['content-length']), size); assert.equal(head.raw.length, 0); assert.equal((await ask(port, `/api/jobs/${id}/cover`)).headers['content-type'], 'image/jpeg'); assert.equal((await ask(port, `/api/jobs/${id}/video`, { headers: { 'if-none-match': all.headers.etag } })).status, 304);
  assert.match((await ask(port, `/api/jobs/${id}/video?download=1`)).headers['content-disposition'], /^attachment; filename="The-town-where-yawning-is-illegal\.mp4"$/);
  assert.equal((await post(port, `/api/jobs/${id}/change`, { text: 'more color' })).json.id, id); await until(async () => (await ask(port, '/api/state')).json.jobs[0].state !== 'done'); assert.equal((await ask(port, `/api/jobs/${id}/video`)).status, 200, 'the first video is there while the change is made');
  assert.equal((await post(port, `/api/jobs/${id}/stop`, {})).status, 200); assert.equal((await ask(port, '/api/state')).json.jobs[0].state, 'stopped'); live.stop(); await app.close();
});

test('another web page cannot drive it, not even by pointing its own name at this computer', async () => {
  const app = await open(), { port } = app, body = { text: 'x' }, no = async (r, why) => assert.equal((await r).status, 403, why);
  await no(ask(port, '/api/state', { host: `evil.example:${port}` }), 'a name that points here'); await no(ask(port, '/', { host: 'evil.example' }), 'also the page'); await no(ask(port, '/api/state', { host: `localhost:${port + 1}` }), 'another port'); await no(ask(port, '/api/state', { host: `127.0.0.1.evil.example:${port}` }), 'a name that looks like it');
  await no(post(port, '/api/messages', body, { headers: { origin: 'https://evil.example' } }), 'another origin'); await no(post(port, '/api/messages', body, { headers: { origin: 'null' } }), 'a hidden origin'); await no(post(port, '/api/messages', body, { headers: { origin: `http://127.0.0.1:${port}` } }), 'the other name of this computer is another origin');
  await no(ask(port, '/api/messages', { method: 'POST', body, headers: { 'content-type': 'text/plain' } }), 'a form'); await no(ask(port, '/api/messages', { method: 'POST', body, headers: { 'content-type': 'application/json', 'sec-fetch-site': 'cross-site' } }), 'the browser says it comes from outside'); await no(ask(port, '/api/state', { headers: { 'sec-fetch-site': 'same-site' } }), 'a page on another port of this computer'); await no(ask(port, '//evil/api/state'), 'an address inside the address');
  await no(ask(port, '/api/state', { headers: { 'x-forwarded-for': '1.2.3.4' } }), 'a tunnel'); assert.deepEqual((await ask(port, '/api/state')).json.jobs, []);
  const ok = await ask(port, '/api/messages', { method: 'POST', body, headers: { 'content-type': 'application/json; charset=utf-8' }, host: `127.0.0.1:${port}` }); assert.equal(ok.status, 200, 'a program on this computer can'); const page = await ask(port, '/', { headers: { 'sec-fetch-site': 'cross-site' } }); assert.equal(page.status, 200, 'a link to the page works');
  for (const [k, v] of [['x-frame-options', /DENY/], ['content-security-policy', /default-src 'self'.*frame-ancestors 'none'/], ['x-content-type-options', /nosniff/], ['referrer-policy', /no-referrer/]]) assert.match(page.headers[k], v); assert.equal(page.headers['access-control-allow-origin'], undefined); await app.close();
});

test('it gives the page and nothing else', async () => {
  const app = await open(), { port } = app; writeFileSync(path.join(app.jobs.home, 'settings.json'), '{"keys":{"gemini":"secret"}}');
  for (const p of ['/../server.mjs', '/%2e%2e/server.mjs', '/..%2fserver.mjs', '/%2e%2e%2f%2e%2e%2fpackage.json', '/..\\server.mjs', '/%00', '/%zz', '/.running', '/looks/../../server.mjs', '/looks', '/etc/passwd', '/api', '/api/', '/api/nope', '/api/jobs', '/api/jobs/..%2f..%2fsettings.json/video', '/api/jobs/../../settings.json/video', '/api/settings', '/api/jobs/x/log']) { const r = await ask(port, p); assert.ok(r.status === 404 || r.status === 403, `${p} gave ${r.status}`); assert.doesNotMatch(r.text, /secret|import|root:/); }
  assert.equal((await ask(port, '/')).status, 200); assert.equal((await ask(port, '/', { method: 'DELETE', headers: { origin: `http://localhost:${port}` } })).status, 405);
  assert.equal((await post(port, '/api/messages', '{bad')).status, 400); assert.equal((await post(port, '/api/messages', '[1]')).status, 400); const big = await post(port, '/api/messages', { text: 'x'.repeat(70000) }); assert.equal(big.status, 413); assert.match(big.json.error, /too long/); await app.close();
});

// 127.0.0.2 plays the part of the home network; a Mac does not have it
const second = await new Promise(ok => { const s = createServer(); s.on('error', () => ok(false)); s.listen(0, '127.0.0.2', () => s.close(() => ok(true))); });
test('it listens on this computer only until the phone is turned on; the phone needs the code and cannot touch the key', { skip: second ? false : 'this computer has no 127.0.0.2' }, async () => {
  const app = await open({ address: () => '127.0.0.2' }), { port } = app, at = '127.0.0.2', host = `127.0.0.2:${port}`; await assert.rejects(ask(port, '/', { at, host })); assert.equal((await ask(port, '/api/phone')).json.on, false);
  const on = (await post(port, '/api/phone', { on: true })).json; assert.match(on.url, new RegExp(`^http://127\\.0\\.0\\.2:${port}/p/[\\w-]{24}$`)); assert.match(on.qr, /^<svg/); const secret = on.url.split('/p/')[1];
  assert.equal((await ask(port, '/', { at, host })).status, 401); assert.equal((await ask(port, '/api/state', { at, host })).status, 401); assert.equal((await ask(port, '/api/state', { at, host: `localhost:${port}` })).status, 403);
  const cookie = (await ask(port, `/p/${secret}`, { at, host })).headers['set-cookie'][0].split(';')[0], phone = { at, host, headers: { cookie } }; const s = await ask(port, '/api/state', phone); assert.equal(s.json.local, false); assert.ok(!s.text.includes(secret), 'a phone does not get the secret back'); assert.ok((await ask(port, '/api/state')).json.phone.url.includes(secret));
  const send = (route, body) => post(port, route, body, { ...phone, headers: { cookie, origin: `http://${host}` } }); const { id } = (await send('/api/messages', { text: 'from the phone' })).json; assert.ok(id); for (const [route, body] of [['/api/settings', { brain: 'gemini', key: 'k'.repeat(30) }], ['/api/phone', { on: true, fresh: true }], ['/api/update', {}]]) { const r = await send(route, body); assert.equal(r.status, 403, route); assert.match(r.json.error, /on the computer/); }
  assert.equal((await post(port, '/api/messages', { text: 'x' }, { ...phone, headers: { cookie, origin: 'https://evil.example' } })).status, 403); const live = listen(port, { cookie }, at, host); await until(() => live.news.length);
  const fresh = (await post(port, '/api/phone', { on: true, fresh: true })).json; assert.notEqual(fresh.url, on.url); await until(() => live.closed); assert.equal((await ask(port, '/api/state', phone)).status, 401, 'the old phone is out'); assert.equal((await post(port, '/api/phone', { on: false })).json.on, false); await assert.rejects(ask(port, '/', { at, host })); await app.close();
});

test('the key: tried before it is kept, readable by its owner only, and never sent back', async () => {
  const good = 'AIza' + 'GoodKeyForTheTests012345678901', g = createServer((req, res) => { const ok = req.headers['x-goog-api-key'] === good; res.writeHead(ok ? 200 : 400, { 'content-type': 'application/json' }); res.end(ok ? '{"models":[]}' : `{"error":{"message":"API key not valid ${req.headers['x-goog-api-key']}","details":[{"reason":"API_KEY_INVALID"}]}}`); }); await new Promise(ok => { g.listen(0, '127.0.0.1', ok); });
  const home = folder('key'), app = await open({ fake: false, home, brainBase: `http://127.0.0.1:${g.address().port}` }), { port } = app, file = path.join(home, 'settings.json'); assert.equal((await post(port, '/api/messages', { text: 'x' })).status, 409, 'first a brain');
  const wrong = await post(port, '/api/settings', { brain: 'gemini', key: 'AIza' + 'WrongKeyForTheTests01234567890' }); assert.equal(wrong.status, 400); assert.match(wrong.json.error, /does not accept this key/); assert.ok(!wrong.text.includes('AIzaWrong')); assert.ok(!existsSync(file) || !readFileSync(file, 'utf8').includes('AIzaWrong')); assert.equal((await post(port, '/api/settings', { brain: 'gemini', key: 'hello there' })).status, 400); assert.equal((await post(port, '/api/settings', { brain: '__proto__' })).status, 400);
  const right = await post(port, '/api/settings', { brain: 'gemini', key: ` ${good}\n`, agree: true }); assert.equal(right.status, 200); assert.equal(right.json.brain.ready, true); assert.ok(readFileSync(file, 'utf8').includes(good)); if (process.platform !== 'win32') assert.equal(statSync(file).mode & 0o777, 0o600);
  for (const r of [right, await ask(port, '/api/state'), await ask(port, '/api/phone'), await ask(port, '/api/update')]) assert.ok(!r.text.includes(good)); assert.equal((await post(port, '/api/settings', { voice: '../x' })).status, 400); await app.close();
  const again = await open({ fake: false, home }); assert.equal((await ask(again.port, '/api/state')).json.brain.ready, true, 'kept for the next time'); const gone = await post(again.port, '/api/settings', { forget: 'gemini' }); assert.equal(gone.json.brain.ready, false); assert.ok(!readFileSync(file, 'utf8').includes(good)); await again.close(); g.close();
});

test('opening it twice shows the one that is open, and a port that is taken is not a problem', async () => {
  const home = folder('twice'), one = await open({ home }), two = await open({ home, port: one.port }); assert.equal(two.already, true); assert.equal(two.port, one.port); const other = await open({ port: one.port }); assert.notEqual(other.port, one.port); await other.close(); await one.close(); const later = await open({ home }); assert.equal(later.already, undefined); await later.close();
});

test('a job goes on after the whole program was closed and opened again', async () => {
  const home = folder('restart'), one = await open({ home, pretendSeconds: 3 }), { id } = (await post(one.port, '/api/messages', { text: 'x' })).json; await until(async () => past((await ask(one.port, '/api/state')).json.jobs[0], 'writer')); await one.close(); assert.equal(JSON.parse(readFileSync(path.join(home, 'videos', id, 'job.json'), 'utf8')).state, 'waiting');
  const two = await open({ home }), seen = new Set(), live = listen(two.port); await until(async () => { live.news.forEach(n => n.job && n.job.state !== 'waiting' && seen.add(n.job.step)); return (await ask(two.port, '/api/state')).json.jobs[0].state === 'done'; }); assert.ok(!seen.has('scout') && !seen.has('checker'), [...seen].join()); live.stop(); await two.close();
});
