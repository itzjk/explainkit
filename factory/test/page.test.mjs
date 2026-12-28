// The page in a real browser, against the real server in pretend mode: the first visit, a video, a change, the program killed in the
// middle, and a second browser that plays the phone.
//   node --test test/page.test.mjs        SHOTS=<folder> keeps pictures of every moment
// It needs the kit with its packages and the drawing browser. Without them it is skipped.
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import assert from 'node:assert/strict';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { KIT, folder, until, wait } from './helpers.mjs';
import { lanAddress } from '../app/phone.mjs';

const SERVER = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'app', 'server.mjs'), SHOTS = process.env.SHOTS || null; if (SHOTS) mkdirSync(SHOTS, { recursive: true });
let browser = null, why = false; try { browser = await createRequire(path.join(KIT, 'package.json'))('playwright').chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] }); } catch (e) { why = `no browser here: ${String(e.message).split('\n')[0]}`; }
const open = new Set(); test.after(async () => { for (const c of open) c.kill('SIGKILL'); await browser?.close(); });

let port = 4870;
async function program(home, { p = ++port, as = ['--fake', 'new'], seconds = 14 } = {}) {
  const c = spawn(process.execPath, [SERVER, ...as, '--no-open', '--port', String(p), '--home', home, '--pretend-seconds', String(seconds)], { stdio: ['ignore', 'pipe', 'pipe'] }); let out = ''; open.add(c); for (const s of [c.stdout, c.stderr]) s.on('data', d => { out += d; });
  await until(() => /ready at/.test(out), { why: () => out }); const url = /http:\S+/.exec(out)[0], gone = new Promise(ok => c.once('exit', () => { open.delete(c); ok(); })); return { url, p: Number(new URL(url).port), out: () => out, kill: async (how = 'SIGTERM') => { c.kill(how); await gone; } };
}
const PHONE = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }, WIDE = { viewport: { width: 1440, height: 900 } };
async function visitor(shape, base) {
  const c = await browser.newContext({ ...shape, acceptDownloads: true }), p = await c.newPage(), seen = { errors: [], away: [] }; p.on('pageerror', e => seen.errors.push(e.message)); p.on('request', r => { if (!r.url().startsWith(base) && !/^(data|blob|about)/.test(r.url())) seen.away.push(r.url()); });
  const shot = async name => { if (SHOTS) await p.screenshot({ path: path.join(SHOTS, `${name}-${shape.viewport.width}.png`) }); }, title = () => p.textContent('#thread-title');
  return { c, p, seen, shot, title, send: async text => { await p.fill('#text', text); await p.click('#send'); await p.waitForSelector('#thread:not([hidden])'); }, ready: (ms = 60000) => p.waitForSelector('#save:visible', { timeout: ms }), fits: async () => assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'the page is wider than the screen') };
}
const plays = p => p.evaluate(async () => { const v = document.querySelector('#video'), a = v.currentTime; await new Promise(r => setTimeout(r, 900)); return { from: a, to: v.currentTime, wide: v.videoWidth, high: v.videoHeight, muted: v.muted, paused: v.paused }; });

for (const shape of [PHONE, WIDE]) test(`${shape.viewport.width} wide: from the first visit to a changed video, with the program killed in the middle`, { skip: why, timeout: 240000 }, async () => {
  const home = folder('page'); let app = await program(home); const v = await visitor(shape, app.url), { p, shot } = v;
  await p.goto(app.url); await p.waitForSelector('#steps:visible'); assert.match(await p.textContent('#home-title'), /Wake up the crew/); await wait(1500); await shot('01-first-visit'); await v.fits();
  // a key without the boxes, a wrong key, a good one
  await p.fill('.field', 'pretend-bad-key'); await p.click('.go .btn'); assert.match(await p.textContent('.brain .error'), /Tick the boxes/); for (const x of await p.$$('.check input')) await x.check(); await p.click('.go .btn'); await until(async () => /does not accept this key/.test(await p.textContent('.brain .error'))); await shot('02-wrong-key');
  await p.fill('.field', 'pretend-key'); await p.click('.go .btn'); await p.waitForSelector('#voice-ok:visible'); assert.ok(!(await p.content()).includes('pretend-key')); await shot('03-voice'); await p.click('#voice-ok'); await p.waitForSelector('#text:visible'); await v.fits();
  // a message, and every step of the crew
  await p.press('#text', 'Enter'); assert.match(await p.textContent('#form-error'), /Write one line first/); await p.fill('#text', 'In this town, everyone is poor, except me'); await shot('04-written'); await p.click('#send'); await p.waitForSelector('#thread:not([hidden])'); const names = new Set(), t0 = Date.now();
  let clock = ''; while (!(await p.$('#save:visible'))) { names.add(await p.textContent('#who')); clock = await p.textContent('#clock') || clock; if (names.size === 5 && !names.shot) { names.shot = true; await wait(400); await shot('05-working'); await v.fits(); } if (Date.now() - t0 > 60000) throw new Error([...names].join()); await wait(120); }
  for (const n of ['Checker', 'Writer', 'Builder', 'Director', 'Voice', 'Camera']) assert.ok(names.has(n), `${n} never showed: ${[...names]}`); assert.notEqual(clock, '0:00');
  // the video plays, with sound when it is asked for, and it is saved with its name
  await wait(2500); await shot('06-done'); await v.fits(); const quiet = await plays(p); assert.ok(quiet.to !== quiet.from && quiet.wide > 0 && quiet.high > quiet.wide, JSON.stringify(quiet)); await p.click('#big-play'); const loud = await plays(p); assert.equal(loud.muted, false); assert.ok(loud.to > loud.from, JSON.stringify(loud));
  const [file] = await Promise.all([p.waitForEvent('download'), p.click('#save')]); assert.match(file.suggestedFilename(), /\.mp4$/);
  // a change, and the program dies while it is being made
  await p.click('#open-change'); await p.fill('#change-text', 'Make the ending funnier'); await p.click('#change .send'); await p.waitForSelector('#mine-change:visible'); assert.equal(await p.textContent('#mine-change'), 'Make the ending funnier'); await until(async () => !['Scout', 'Checker'].includes(await p.textContent('#who')), { for: 20000 }); await shot('07-changing');
  await app.kill('SIGKILL'); await p.waitForSelector('#lost:not([hidden])', { timeout: 20000 }); assert.match(await p.textContent('#lost-title'), /asleep/); await wait(600); await shot('08-asleep');
  app = await program(home, { p: app.p }); await p.waitForSelector('#thread:not([hidden])', { timeout: 20000 }); const back = await p.textContent('#who'); assert.ok(!['Scout', 'Checker'].includes(back), `it began again at ${back}`); await v.ready(); await wait(2500); await shot('09-changed'); const after = await plays(p); assert.ok(after.wide > 0);
  // what was written is only ever text
  await p.click('text=Make another'); await p.waitForSelector('#text:visible'); await shot('10-home'); await v.fits(); const nasty = '<img src=x onerror="window.hurt=1"><b>bold</b> ${7*7} </script><script>window.hurt=1</script>'; await v.send(nasty); assert.equal(await p.textContent('#mine'), nasty); assert.equal(await p.evaluate(() => window.hurt), undefined); assert.equal(await p.$('#mine img, #mine b, #mine script'), null);
  await p.click('#acts >> text=Stop'); await until(async () => /stopped it/.test(await v.title())); await shot('11-stopped'); await p.goto(`${app.url}/#/`); await p.waitForSelector('#shelf:visible'); assert.equal(await p.$('#shelf b, #shelf script'), null);
  assert.deepEqual(v.seen.errors, []); assert.deepEqual(v.seen.away, [], 'it asked another address for something'); await v.c.close(); await app.kill();
});

test('the phone: strangers stay out, the one that scanned makes a video, and a new code throws it out', { skip: why || (lanAddress() ? false : 'no home network here'), timeout: 180000 }, async () => {
  const app = await program(folder('phone'), { as: ['--fake'] }), v = await visitor(WIDE, app.url), { p } = v; await p.goto(app.url); await p.click('#open-phone'); await p.waitForSelector('.qr img'); await wait(500); assert.match(await p.textContent('#phone-body'), /same Wi-Fi/);
  const link = (await (await fetch(`http://127.0.0.1:${app.p}/api/phone`)).json()).url, base = new URL(link).origin; assert.ok(!base.includes('127.0.0.1'));
  const s = await visitor(PHONE, base), no = await s.p.goto(base); assert.equal(no.status(), 401); await s.shot('12-not-paired'); assert.equal((await s.c.request.get(`${base}/api/state`)).status(), 401); await s.c.close();
  const f = await visitor(PHONE, base); await f.p.goto(link); await f.p.waitForSelector('#text:visible'); assert.ok(!f.p.url().includes(new URL(link).pathname), 'the secret stays in the address'); const cookie = (await f.c.cookies())[0]; assert.equal(cookie.httpOnly, true); assert.equal(await f.p.evaluate(() => document.cookie), '');
  for (const b of ['open-phone', 'open-settings', 'open-update']) assert.equal(await f.p.isVisible(`#${b}`), false, b); await f.shot('13-on-the-phone'); await f.send('A town with one key'); await f.ready(); await wait(2500); assert.ok((await plays(f.p)).wide > 0); await f.fits();
  await p.click('#phone-body button:has-text("New code")'); await until(async () => /old phones are out/.test(await p.textContent('#phone-body'))); await f.p.waitForSelector('#lost:not([hidden])', { timeout: 20000 }); assert.match(await f.p.textContent('#lost-title'), /Scan the code again/); await f.shot('14-thrown-out');
  await p.click('#phone-body button:has-text("Turn it off")'); await until(() => fetch(base).then(() => false, () => true)); assert.deepEqual([...v.seen.errors, ...f.seen.errors], []); assert.deepEqual([...v.seen.away, ...f.seen.away], []); assert.ok(!app.out().includes(link.split('/p/')[1]), 'the secret was printed'); await f.c.close(); await v.c.close(); await app.kill();
});
