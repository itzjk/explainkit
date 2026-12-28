// Pictures of every state of the page, from the stand-in: node test/standin/shots.mjs <folder> [name part] [port]
// EXPLAINKIT_KIT is the folder of the kit, for its browser. Says what went wrong in the page and anything asked to another address.
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const [out, only = '', port = '4871'] = process.argv.slice(2), here = path.dirname(fileURLToPath(import.meta.url)), base = `http://127.0.0.1:${port}`; mkdirSync(out, { recursive: true });
const browser = await createRequire(path.join(process.env.EXPLAINKIT_KIT, 'package.json'))('playwright').chromium.launch(), server = spawn(process.execPath, [path.join(here, 'server.mjs'), port, 'new'], { stdio: ['ignore', 'pipe', 'inherit'] }); await new Promise(ok => server.stdout.once('data', ok));
const to = (scene, more = {}) => fetch(`${base}/__`, { method: 'POST', body: JSON.stringify({ to: scene, ...more }) }), rest = ms => new Promise(r => setTimeout(r, ms));
const video = p => p.goto(`${base}/#/v/lava`), first = p => p.goto(base), shelf = async p => { await p.goto(base); await p.evaluate(() => { history.replaceState(null, '', '#/'); dispatchEvent(new HashChangeEvent('hashchange')); }); };
const STEPS = ['scout', 'checker', 'opener', 'stranger', 'writer', 'editor', 'builder', 'director', 'reviewer', 'voice', 'render'];
const STATES = [
  ['01-first-visit', 'new', first], ['02-voice', 'new', async p => { await first(p); for (const c of await p.$$('.check input')) await c.check(); await p.fill('.field', 'pretend'); await p.click('.go .btn'); await p.waitForSelector('#voice-ok:visible'); }],
  ['03-idea', 'ready', async p => { await first(p); await p.evaluate(() => localStorage.setItem('ek-heard', '1')); await p.reload(); }], ['04-home', 'again', shelf], ['05-home-written', 'again', async p => { await shelf(p); await p.fill('#text', 'In this town, everyone is poor, except me'); }],
  ...STEPS.map((s, i) => [`${10 + i}-${s}`, s, video]), ['21-next-in-line', 'queue', video], ['22-break', 'quota', video], ['23-your-turn', 'paste', video], ['24-stopped', 'stopped', video], ['25-failed', 'failed', video],
  ['26-done', 'done', video], ['27-change', 'done', async p => { await video(p); await p.click('#open-change'); }], ['28-home-while-working', 'builder', shelf], ['29-asleep', 'done', async p => { await video(p); await p.waitForSelector('#save'); await p.route('**/api/**', r => r.abort()); await p.evaluate(() => dispatchEvent(new Event('online'))); await p.waitForSelector('#lost:not([hidden])'); }],
  ['30-on-the-phone', 'again', shelf, { local: false }], ['31-phone-sheet', 'again', async p => { await shelf(p); await p.click('#open-phone'); await p.waitForSelector('.qr img'); }], ['32-settings', 'again', async p => { await shelf(p); await p.click('#open-settings'); }],
];
const SHAPES = [{ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }, { viewport: { width: 1440, height: 900 } }, ...(process.env.MORE ? [{ viewport: { width: 820, height: 1180 }, hasTouch: true }, { viewport: { width: 1280, height: 680 } }, { viewport: { width: 1920, height: 1080 } }, { viewport: { width: 360, height: 640 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }] : [])];
let bad = 0; for (const shape of SHAPES) for (const [name, scene, go, more] of STATES) {
  if (only && !name.includes(only)) continue; const w = shape.viewport.width; if (name.startsWith('30') && w > 500) continue; await to(scene, { local: true, ...more }); const c = await browser.newContext({ ...shape, reducedMotion: process.env.STILL ? 'reduce' : 'no-preference' }), p = await c.newPage(), wrong = [];
  p.on('pageerror', e => wrong.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !/ERR_FAILED/.test(m.text())) wrong.push(m.text()); }); p.on('request', r => { if (!r.url().startsWith(base) && !/^(data|blob)/.test(r.url())) wrong.push(`asked ${r.url()}`); });
  try { await go(p); await rest(2600); const wide = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth); if (wide > 0) wrong.push(`${wide} px too wide`); await p.screenshot({ path: path.join(out, `${name}-${w}.png`) }); } catch (e) { wrong.push(e.message.split('\n')[0]); }
  if (wrong.length) { bad++; console.log(`${name}-${w}:`, [...new Set(wrong)].join(' | ')); } await c.close();
}
await browser.close(); server.kill(); console.log(bad ? `${bad} with something wrong` : 'all fine');
