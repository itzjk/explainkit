import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { Jobs, writeWhole } from '../app/jobs.mjs';
import { LIGHT, STRONG, BrainError, chooseLocal, clock, engineFor, loadKit, nextReset, options, readTrouble, tryKey } from '../app/brain.mjs';
import { explain } from '../app/worker.mjs';
import { KIT, answers, fakeModel, folder, past, until } from './helpers.mjs';

const pretend = (home, over = {}) => new Jobs({ home, kit: KIT, fake: true, pretendSeconds: 1.2, settings: () => ({}), patience: 50, ...over });
const alive = pid => { try { process.kill(pid, 0); return true; } catch { return false; } };

test('a pretend job goes through every step and leaves a video', async () => {
  const jobs = pretend(folder('a')), seen = []; jobs.on('job', j => { if (seen.at(-1) !== j.step) seen.push(j.step); });
  const { id } = jobs.add({ text: 'In this town, everyone is poor, except me', look: 'toy', seconds: 20 });
  await until(() => jobs.list()[0].state === 'done');
  assert.deepEqual(seen, ['scout', 'checker', 'opener', 'stranger', 'writer', 'editor', 'builder', 'director', 'reviewer', 'voice', 'render']);
  assert.ok(!('log' in jobs.list()[0]), 'the list carries the talk of a finished video'); const j = jobs.show(jobs.get(id)); assert.equal(j.video, true); assert.equal(j.title, 'The town where yawning is illegal'); assert.equal(j.facts.length, 3); assert.equal(j.error, null); assert.ok(j.log.length >= 11);
  assert.deepEqual(j.openings.map(o => o.kept), [false, false, true]); assert.ok(existsSync(jobs.file(id, 'video'))); assert.ok(!('work' in j), 'the inner notes stay inside'); await jobs.close();
});

test('one at a time, in order, and the message is only ever text', async () => {
  const jobs = pretend(folder('b'), { pretendSeconds: 0.6 }), nasty = '$(touch x) `id` "; echo hello #../../<script>', a = jobs.add({ text: nasty }).id, b = jobs.add({ text: 'second' }).id; let most = 0;
  jobs.on('job', () => { most = Math.max(most, jobs.list().filter(j => ['thinking', 'drawing'].includes(j.state)).length); });
  assert.match(a, /^[a-z0-9]+-[a-f0-9]{8}$/, 'the name of the folder does not come from the message'); assert.equal(jobs.get(b).state, 'waiting');
  await until(() => jobs.get(b).state === 'done'); assert.equal(most, 1); assert.ok(jobs.get(a).finishedAt < jobs.get(b).finishedAt); assert.equal(jobs.get(a).text, nasty); await jobs.close();
});

test('a wrong request gets a sentence', async () => {
  const jobs = pretend(folder('c')); assert.throws(() => jobs.add({ text: '  ' }), /Write your idea/); assert.throws(() => jobs.add({ text: 'x', look: '../toy' }), /look does not exist/);
  for (const id of ['../../etc', 'nope', undefined, {}, '__proto__']) assert.throws(() => jobs.get(id), /not here/);
  const { id } = jobs.add({ text: 'x', seconds: 9999 }); assert.equal(jobs.get(id).seconds, 180); assert.throws(() => jobs.change(id, 'more color'), /still being made/); assert.throws(() => jobs.answer(id, 'x'), /Nobody is waiting/); await jobs.close();
});

test('stop ends the process, and continue goes on from the same place', async () => {
  const jobs = pretend(folder('d'), { pretendSeconds: 3 }), { id } = jobs.add({ text: 'x' }); await until(() => past(jobs.get(id), 'writer'));
  const { pid } = jobs.child; await jobs.stop(id); assert.equal(alive(pid), false); assert.equal(jobs.get(id).state, 'stopped'); assert.equal(jobs.list()[0].canContinue, true);
  const seen = new Set(); jobs.on('job', j => { if (j.state !== 'waiting') seen.add(j.step); }); jobs.change(id, ''); await until(() => jobs.get(id).state === 'done');
  assert.ok(!seen.has('scout') && !seen.has('checker'), [...seen].join()); await jobs.close();
});

test('a power cut loses nothing: the next start goes on, and never from zero', async () => {
  const home = folder('e'), one = pretend(home, { pretendSeconds: 3 }), { id } = one.add({ text: 'x' }), second = one.add({ text: 'y' }).id, file = path.join(home, 'videos', id, 'job.json'); await until(() => past(one.get(id), 'builder'));
  // the worker is cut in the middle, and the file on disk still says that it was being drawn
  one.closed = true; const { pid } = one.child; process.kill(pid, 'SIGKILL'); await until(() => !alive(pid)); await one.finish; writeWhole(file, JSON.stringify({ ...JSON.parse(readFileSync(file, 'utf8')), state: 'drawing', retryAt: null })); writeFileSync(path.join(home, 'videos', 'junk'), 'x');
  const two = pretend(home), seen = new Set(); two.on('job', j => { if (j.id === id && j.state !== 'waiting') seen.add(j.step); }); assert.equal(two.get(id).state, 'waiting'); assert.match(two.get(id).says, /goes on from where it was/);
  two.next(); await until(() => two.get(second).state === 'done'); assert.equal(two.get(id).state, 'done'); assert.ok(!seen.has('scout') && !seen.has('writer'), [...seen].join()); await two.close();
});

test('when the program closes, the worker does not stay behind', async () => {
  const jobs = pretend(folder('f'), { pretendSeconds: 20 }); jobs.add({ text: 'x' }); await until(() => jobs.child?.pid && jobs.list()[0].state === 'thinking');
  const { pid } = jobs.child; jobs.closed = true; jobs.child.disconnect(); await until(() => !alive(pid)); await jobs.close();
});

for (const [tag, says] of [['#quota', /used up/], ['#offline', /no internet/], ['#disk', /disk of this computer is full/]]) test(`${tag}: a clear sentence, and it goes on by itself`, async () => {
  const jobs = pretend(folder('g')), { id } = jobs.add({ text: `x ${tag}` }), j = await until(() => jobs.get(id).retryAt && jobs.list()[0]);
  assert.equal(j.state, 'waiting'); assert.match(j.says, says); assert.doesNotMatch(j.says, /ENOSPC|Error|\//); assert.equal(j.error, null);
  await jobs.wake(); await until(() => jobs.get(id).state === 'done'); await jobs.close();
});

test('an answer that is never good enough is tried once more alone, and then the person is asked', async () => {
  const jobs = pretend(folder('h')), { id } = jobs.add({ text: 'x #fail' }), says = []; jobs.on('job', j => says.push(j.says)); await until(() => jobs.get(id).state === 'done');
  assert.ok(says.some(s => /The writer tried 4 times and it was never good enough\. Trying again\./.test(s)), says.join(' | ')); await jobs.close();
  assert.match(explain(new Error('director could not get it right in 4 tries. Last problems:\n  - x')).says, /The director tried 4 times.*Press Continue/);
  assert.equal(explain(Object.assign(new Error('write ENOSPC'), { code: 'ENOSPC' })).kind, 'disk'); assert.equal(explain(new Error('Chromium is not installed. Run: npx')).kind, 'install');
});

test('copy and paste: the job waits for the person and takes the answer', async () => {
  const jobs = pretend(folder('i')), { id } = jobs.add({ text: 'x #paste' }), j = await until(() => jobs.get(id).ask && jobs.list()[0]); assert.equal(j.state, 'waiting'); assert.equal(j.ask.n, 1);
  assert.throws(() => jobs.answer(id, ' '), /Paste the answer/); jobs.answer(id, 'here it is'); assert.equal(jobs.list()[0].ask, undefined); await until(() => jobs.get(id).state === 'done'); await jobs.close();
});

// ---------- the real crew, with a pretend model that speaks like a local one ----------
const real = (name, model) => { process.env.OLLAMA_HOST = model.url; process.env.PLAYWRIGHT_BROWSERS_PATH = folder('no-browser'); return new Jobs({ home: folder(name), kit: KIT, settings: () => ({ brain: 'ollama' }), patience: 50 }); };
const skip = KIT ? false : 'explainkit was not found', times = l => l.reduce((o, k) => ({ ...o, [k]: (o[k] || 0) + 1 }), {});
const failed = (jobs, id) => until(() => jobs.get(id).state === 'failed', { why: () => JSON.stringify(jobs.list()[0]) + JSON.stringify(jobs.get(id).work) });

test('the real crew: the story is made, the page hears every agent, and an answer is never asked for twice', { skip }, async () => {
  const model = await fakeModel(), jobs = real('j', model), says = {}; jobs.on('job', j => (says[j.step] ??= new Set()).add(j.says));
  // the model is closed in the middle of the work
  model.say.builder = () => { model.broken = (_, res) => res.destroy(); return ''; };
  const { id } = jobs.add({ text: 'In this town, everyone is poor, except me', look: 'drawn', seconds: 18 }), dir = path.join(jobs.folder, id);
  await until(() => jobs.get(id).retryAt, { why: () => JSON.stringify(jobs.list()[0]) }); assert.match(jobs.get(id).says, /stopped in the middle|is closed/); assert.equal(jobs.get(id).state, 'waiting'); assert.ok(existsSync(path.join(dir, 'script.txt')));
  model.broken = null; model.say.builder = answers().builder; await jobs.wake();
  // there is no browser to draw with in this test: the story is complete, and the reason is clear
  await failed(jobs, id); assert.match(jobs.get(id).error, /Paste the install line again/); for (const f of ['idea.json', 'facts.md', 'script.txt', 'sets.json', 'episode.json']) assert.ok(existsSync(path.join(dir, f)), f);
  const n = times(model.names()); assert.equal(n.scout, 1); assert.equal(n.writer, 1); assert.equal(n.director, 1);
  const count = model.heard.length; jobs.resume(id); await until(() => jobs.get(id).state !== 'failed'); await failed(jobs, id); assert.equal(model.heard.length, count, 'going on asks nothing again');
  const all = Object.fromEntries(Object.entries(says).map(([k, v]) => [k, [...v].join(' | ')])); assert.match(all.scout, /The idea: One dark block/); assert.match(all.checker, /Threw out "fact d": a myth/); assert.match(all.stranger, /I have a house too/); assert.match(all.builder, /Built /); assert.match(all.director, /shots planned/);
  assert.match(model.heard[0].prompt, /everyone is poor, except me/); assert.equal(typeof model.heard[0].format, 'object', 'the shape of the answer is given apart'); assert.ok(model.heard.every(h => h.options.num_ctx >= h.prompt.length / 4), 'the question fits'); await jobs.close(); await model.close();
});

test('a change makes again only the part it needs, and tells the agent what was said and what there was', { skip }, async () => {
  const model = await fakeModel(), jobs = real('k', model), { id } = jobs.add({ text: 'a house with one dark block', look: 'drawn', seconds: 18 }), dir = path.join(jobs.folder, id), text = f => readFileSync(path.join(dir, f), 'utf8'); await failed(jobs, id);
  const story = text('script.txt'), sets = text('sets.json'), change = async words => { jobs.get(id).work.phase = 'done'; model.heard.length = 0; jobs.change(id, words); await failed(jobs, id); };
  await change('put the camera closer to the door'); assert.deepEqual(model.names(), ['decider', 'director']); const ask = model.heard[1].prompt;
  assert.match(ask, /put the camera closer to the door/); assert.match(ask, /leave the other shots exactly as they are/); assert.equal(text('script.txt'), story); assert.equal(text('sets.json'), sets); assert.ok(jobs.get(id).log.some(l => l.says === 'I will move the camera closer.'));
  // the words change and the first sentence stays: nobody looks for another one
  model.say.decider = { part: 'script', opening: false, look: null, seconds: null, says: 'A new ending.' }; await change('make the ending sadder');
  assert.deepEqual(model.names().slice(0, 2), ['decider', 'writer']); assert.ok(!model.names().includes('opener') && !model.names().includes('scout')); assert.match(model.heard[1].prompt, /make the ending sadder/); assert.ok(model.heard[1].prompt.includes(story.trim()));
  await jobs.close(); await model.close();
});

test('a bad answer goes back to the same agent, and a model that never gets it right ends in a sentence', { skip }, async () => {
  const model = await fakeModel(); model.say.scout = n => (n === 1 ? 'I think that a nice idea would be...' : answers().scout); model.say.opener = 'no';
  const jobs = real('l', model), { id } = jobs.add({ text: 'x', look: 'drawn', seconds: 18 }); await failed(jobs, id);
  assert.match(jobs.get(id).error, /The opener tried 4 times and it was never good enough\. Press Continue/); const n = times(model.names()); assert.equal(n.scout, 2); assert.equal(n.checker, 1); assert.equal(n.opener, 8, 'four tries, and four more alone'); await jobs.close(); await model.close();
});

test('going on in the middle does not take the page back to agents that had finished', { skip }, async () => {
  const model = await fakeModel(); model.say.writer = 'too short'; const jobs = real('n', model), { id } = jobs.add({ text: 'x', look: 'drawn', seconds: 18 }); await failed(jobs, id); assert.equal(jobs.get(id).step, 'writer');
  const later = new Set(), note = j => later.add(j.step); jobs.on('job', note); jobs.resume(id); await until(() => jobs.get(id).state !== 'failed'); await failed(jobs, id); jobs.off('job', note); assert.deepEqual([...later], ['writer']); await jobs.close(); await model.close();
});

test('copy and paste with the real crew: one text brings five answers', { skip }, async () => {
  const say = answers(), kit = await loadKit(KIT), asked = [], person = async q => { asked.push(q); return asked.length === 1 ? `Sure!\n${JSON.stringify({ scout: say.scout, checker: say.checker, opener: say.opener, stranger: say.stranger, writer: say.writer })}` : JSON.stringify(q.title === 'The places and the people' ? say.builder : say.director); };
  const ai = await engineFor({ brain: 'paste' }, { kit, person, look: 'drawn', seconds: 18 }), dir = folder('m'); await kit.crew(dir, { topic: 'a dark block', using: ai, seconds: 18, look: 'drawn', log: () => {} });
  assert.deepEqual(asked.map(q => q.title), ['The story', 'The places and the people', 'The shots']); assert.ok(readdirSync(dir).includes('episode.json')); assert.ok(asked.every(q => q.prompt.length < 60000)); assert.match(asked[0].prompt, /a dark block/);
});

// ---------- the free key ----------
const google = async reply => {
  const seen = [], s = createServer((req, res) => { let b = ''; req.on('data', d => { b += d; }); req.on('end', () => { const q = b ? JSON.parse(b) : {}; seen.push({ url: req.url, key: req.headers['x-goog-api-key'], ...q }); const [code, v] = reply(q.model, seen.length, q); res.writeHead(code, { 'content-type': 'application/json' }); res.end(JSON.stringify(v)); }); });
  await new Promise(ok => { s.listen(0, '127.0.0.1', ok); }); return { seen, base: `http://127.0.0.1:${s.address().port}`, close: () => { s.close(); s.closeAllConnections(); } };
};
const said = t => [200, { status: 'completed', steps: [{ type: 'thought' }, { type: 'model_output', content: [{ type: 'text', text: t }] }] }], KEY = 'AIza' + 'PretendKeyForTheTests0123456789';
const gem = (g, file) => engineFor({ brain: 'gemini', keys: { gemini: KEY } }, { base: g.base, file, patience: 1 }), fails = async (g, o = {}) => (await gem(g)).ask('q', o).then(() => assert.fail('it answered'), x => x);

test('hard work goes to the strong models, the rest to the light ones, and a used-up model is left alone until tomorrow', async () => {
  const file = path.join(folder('n'), 'brain-usage.json'), g = await google(m => (m === STRONG[0] ? [429, { error: { code: 'quota_exceeded', message: 'daily quota' } }] : said('{"a":1}'))), ai = await gem(g, file);
  assert.equal(await ai.ask('q', { agent: 'writer' }), '{"a":1}'); assert.deepEqual(g.seen.map(s => s.model), [STRONG[0], STRONG[1]]); await ai.ask('q', { agent: 'stranger' }); assert.equal(g.seen.at(-1).model, LIGHT[0]);
  await (await gem(g, file)).ask('q', { agent: 'director' }); assert.equal(g.seen.at(-1).model, STRONG[1], 'remembered after a restart');
  assert.ok(g.seen.every(s => s.key === KEY && !s.url.includes(KEY) && s.store === false)); assert.ok(!readFileSync(file, 'utf8').includes(KEY)); g.close();
});

test('used up, wrong key, refused, offline: each one says what to do, and the key is never in an error', async () => {
  let g = await google(() => [429, { error: { code: 429, status: 'RESOURCE_EXHAUSTED', message: `x ${KEY}`, details: [{ violations: [{ quotaId: 'GenerateRequestsPerDayPerProjectPerModel-FreeTier' }] }] } }]), e = await fails(g);
  assert.ok(e instanceof BrainError); assert.equal(e.kind, 'quota'); assert.match(e.says, /used up\. More come at .+[ap]\.m\./); assert.ok(e.retryAt > Date.now() && e.retryAt < Date.now() + 26 * 3600e3); assert.ok(!JSON.stringify([e.says, e.detail, e.message]).includes(KEY)); g.close();
  g = await google(() => [400, [{ error: { message: `API key not valid. ${KEY}`, details: [{ reason: 'API_KEY_INVALID' }] } }]]); e = await fails(g); assert.equal(e.kind, 'key'); assert.ok(!JSON.stringify([e.says, e.detail]).includes(KEY)); assert.equal((await tryKey(KEY, { base: g.base })).ok, false); g.close();
  g = await google(() => [400, { error: { code: 'safety', message: 'blocked' } }]); assert.equal((await fails(g)).kind, 'refused'); g.close();
  assert.equal((await fails({ base: 'http://127.0.0.1:9' })).kind, 'offline'); e = await engineFor({ brain: 'gemini' }).catch(x => x); assert.match(e.says, /No brain is connected/);
});

test('a minute limit waits or uses the next model, and a shape that is not accepted is asked for without it', async () => {
  let g = await google((m, n) => (n <= 7 ? [429, { error: { message: 'retry in 2.5s', code: 'rate_limit_exceeded' } }] : said('yes'))); assert.equal(await (await gem(g)).ask('q', {}), 'yes'); assert.equal(g.seen.length, 8); g.close();
  g = await google((m, n, q) => (q.response_format ? [400, { error: { code: 'invalid_request', message: 'schema is required' } }] : said('{}'))); assert.equal(await (await gem(g)).ask('q', { json: true }), '{}'); assert.equal(g.seen.length, 2); g.close();
  assert.equal(readTrouble(429, '"retryDelay": "37s"').wait, 37); assert.equal(readTrouble(403, 'FREE_TIER_VERIFICATION_REQUIRED').why, 'verify'); assert.equal(readTrouble(503, '').why, 'busy');
});

test('the day of the free answers ends at midnight in California, also when the clocks change', () => {
  const at = t => new Date(nextReset(Date.parse(t))).toISOString(); assert.equal(at('2026-12-27T20:00:00Z'), '2026-12-28T08:00:00.000Z'); assert.equal(at('2026-07-01T06:59:59Z'), '2026-07-01T07:00:00.000Z');
  assert.equal(at('2026-03-08T09:00:00Z'), '2026-03-09T07:00:00.000Z'); assert.equal(at('2026-11-01T08:00:00Z'), '2026-11-02T08:00:00.000Z'); assert.match(clock(Date.now() + 1000), /[ap]\.m\./);
});

test('the options say what is ready, and never show a key', async () => {
  const model = await fakeModel(), list = await options({ brain: 'gemini', keys: { gemini: KEY } }, { host: model.url }), by = Object.fromEntries(list.map(o => [o.id, o]));
  assert.equal(by.gemini.ready, true); assert.equal(by.gemini.selected, true); assert.equal(by.gemini.gate.length, 3); assert.equal(by.paste.ready, true); assert.equal(by.ollama.model, 'llama3.1:8b'); assert.ok(!JSON.stringify(list).includes(KEY));
  assert.equal(chooseLocal(['llama3.1:8b', 'gpt-oss:20b', 'gemma4:e4b']), 'gpt-oss:20b'); assert.equal(chooseLocal(['nomic-embed-text']), null); await model.close(); assert.equal((await options({}, { host: model.url })).find(o => o.id === 'ollama').ready, false);
});
