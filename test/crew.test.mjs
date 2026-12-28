import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { prepare } from '../src/project.mjs';
import { world } from '../src/blocks.mjs';
import { checkIdea, checkScript, checkShots, crew, engine, given, prompt, readJson, reference, shotSeconds } from '../src/crew.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), HERE = path.join(ROOT, 'examples', 'blocks'), quiet = () => {};
const episode = JSON.parse(readFileSync(path.join(HERE, 'episode.json'), 'utf8')), script = readFileSync(path.join(HERE, 'script.txt'), 'utf8').trim();
episode.sets.home.time = 'sunset';

test('readJson finds the answer inside a sentence, a code fence and trailing commas', () => {
  assert.deepEqual(readJson('Sure! {"a": 1}'), { a: 1 }); assert.deepEqual(readJson('```json\n{"a": [1, 2,], "b": "}"}\n```'), { a: [1, 2], b: '}' });
  assert.deepEqual(readJson('{"x":1} and the real one {"shots": [1,2,3]}'), { shots: [1, 2, 3] }); assert.throws(() => readJson('no'), /no valid JSON/);
});

test('the script check knows a slow start, a long breath and a borrowed name', () => {
  const o = { minWords: 5, maxWords: 60 }, e = t => checkScript(t, o).join('\n');
  assert.equal(e('Your roof is on fire. Nobody told you why. So you look up and see one lamp.'), ''); assert.match(e('Did you know that roofs burn? They do, and here is the reason.'), /introduction/);
  assert.match(e('Your roof burns. ' + 'and so on '.repeat(9).trim() + '.'), /one breath/); assert.match(e('Minecraft is hard at night. You will see it soon enough.'), /names a game/); assert.match(e('One two.'), /it has 2 words: add at least 3 \(between 5 and 60\)/);
});

test('an idea without steps or facts goes back', () => assert.ok(checkIdea({ title: 'x' }).length >= 4));

test('every agent gets everything its text asks for, and the reference is filled in', () => {
  assert.doesNotMatch(reference(), /\{\{/); const all = new Proxy({}, { get: (_, k) => `<${String(k)}>` });
  for (const f of readdirSync(path.join(ROOT, 'agents')).filter(n => n.endsWith('.md'))) { const t = prompt(f.replace('.md', ''), all); assert.doesNotMatch(t, /\{\{/); assert.ok(t.length > 200, f); }
  assert.throws(() => prompt('writer', {}), /agents\/writer\.md needs/);
});

test('an engine that is not installed says what to use instead', () => assert.throws(() => { const p = process.env.PATH; process.env.PATH = ''; try { engine('gemini'); } finally { process.env.PATH = p; } }, /Other engines/));

// a model that answers from a list, and gets some of them wrong
function actor(over = {}) {
  const heard = [], turns = {}; const facts = ['a', 'b', 'c'].map(x => ({ claim: `fact ${x}`, why: 'it is written down' }));
  const answers = {
    scout: { title: 'One dark block', belief: 'light is enough', truth: 'the roof counts', hook: 'Your house is not safe.', ending: 'one torch', beats: ['a', 'b', 'c'], facts, audience: 'players', why: 'x' },
    checker: { facts: facts.map(f => ({ claim: f.claim, verdict: 'true', use: f.claim, note: '' })), idea_survives: true, why: 'x' },
    opener: { moment: 'night', openings: ['Your house is safe.', 'The torch by your door is the reason your house burns.'], best: 'Your house is safe tonight, probably.', second: 'x' },
    stranger: { top: [{ n: 2, about: 'a', why: 'b' }] }, writer: script, editor: { ready: true, problems: [] }, builder: { cast: episode.cast, sets: episode.sets }, director: { shots: episode.shots }, reviewer: { ready: true, problems: [] }, ...over };
  return { name: 'actor', eyes: false, heard, ask: async (p, { agent: a }) => { assert.ok(a in answers, a); turns[a] = (turns[a] || 0) + 1; heard.push([a, p]); const v = typeof answers[a] === 'function' ? answers[a](turns[a], p) : answers[a]; return typeof v === 'string' ? v : JSON.stringify(v); } };
}

test('the whole crew leaves a project ready to build, in the look that was asked for', async () => {
  const d = mkdtempSync(path.join(tmpdir(), 'ek-crew-')), ai = actor(); await crew(d, { using: ai, seconds: 18, look: 'drawn', avoid: ['a story already told'], log: quiet });
  const f = readdirSync(d); for (const x of ['idea.json', 'facts.md', 'script.txt', 'sets.json', 'episode.json', 'project.json', 'mix.json']) assert.ok(f.includes(x), x);
  assert.equal(JSON.parse(readFileSync(path.join(d, 'episode.json'), 'utf8')).look, 'drawn'); const said = a => ai.heard.filter(h => h[0] === a).map(h => h[1]).join('\n');
  assert.match(said('scout'), /a story already told/); assert.match(said('writer'), /torch by your door is the reason/, 'the writer starts from the line the cold reader chose');
});

test('a mistake goes back with its reason, and the second answer is used', async () => {
  const d = mkdtempSync(path.join(tmpdir(), 'ek-crew-')), bad = structuredClone(episode.shots); bad[0].set = 'moon'; const ai = actor({ director: n => ({ shots: n === 1 ? bad : episode.shots }) });
  await crew(d, { using: ai, seconds: 18, log: quiet }); const asked = ai.heard.filter(h => h[0] === 'director'); assert.equal(asked.length, 2); assert.match(asked[1][1], /no set called "moon"/);
});

test('a builder that puts every place at night is asked for some light', async () => {
  const d = mkdtempSync(path.join(tmpdir(), 'ek-crew-')), dark = { home: { ...episode.sets.home, time: 'night' }, farm: { ...episode.sets.farm, time: 'night' }, cave: episode.sets.cave };
  const ai = actor({ builder: n => ({ cast: episode.cast, sets: n === 1 ? dark : episode.sets }) }); await crew(d, { using: ai, seconds: 18, log: quiet }); const asked = ai.heard.filter(h => h[0] === 'builder'); assert.equal(asked.length, 2); assert.match(asked[1][1], /at night/);
});

test('a review that breaks the video goes back to the version that worked', async () => {
  const d = mkdtempSync(path.join(tmpdir(), 'ek-crew-')), next = structuredClone(episode.shots), said = []; next[0].camera = { on: [0, 1, 0], move: 'static' }; let films = 0;
  const ai = { ...actor({ director: n => ({ shots: n === 1 ? episode.shots : next }), reviewer: { ready: false, problems: [{ shot: 0, what: 'the hero is small', fix: 'closer' }] } }), eyes: true };
  await crew(d, { using: ai, seconds: 18, log: x => said.push(x), render: async () => { if (++films === 2) throw new Error('the page crashed'); return { report: [], sheet: 'sheet.jpg' }; } });
  assert.equal(films, 2); assert.deepEqual(JSON.parse(readFileSync(path.join(d, 'episode.json'), 'utf8')).shots, episode.shots); assert.match(said.join('\n'), /could not be drawn, the one before it stays \(the page crashed\)/);
});

test('a new script does not keep the times of the old one', async () => {
  const d = mkdtempSync(path.join(tmpdir(), 'ek-crew-')); mkdirSync(path.join(d, 'out')); writeFileSync(path.join(d, 'out', 'words.json'), JSON.stringify([{ text: 'Another', start: 0, end: 1 }, { text: 'story.', start: 1, end: 2 }]));
  await crew(d, { using: actor(), seconds: 18, log: quiet }); assert.match(readFileSync(path.join(d, 'out', 'words.json'), 'utf8'), /torch/); assert.ok(prepare(d).shots.length === episode.shots.length);
});

test('a model that never gets it right stops the crew with the reasons', async () => {
  const d = mkdtempSync(path.join(tmpdir(), 'ek-crew-')); await assert.rejects(crew(d, { using: actor({ builder: { cast: {}, sets: { a: { land: 'mars' } } } }), seconds: 18, rounds: 2, log: quiet }), /builder could not get it right in 2 tries[\s\S]*mars/);
});

test('an answer with the wrong shape goes back as a list of mistakes, whoever gives it, and the crew goes on', async () => {
  const d = mkdtempSync(path.join(tmpdir(), 'ek-crew-')), one = structuredClone(episode.shots), torn = structuredClone(episode.shots); one[1].camera = { on: [[0, 0, 0]] }; torn[0].actors = { who: 'pip' }; torn[2].events = [null]; const good = actor(), said = async a => JSON.parse(await good.ask('', { agent: a }));
  const scout = await said('scout'), checker = await said('checker'), opener = await said('opener');
  const ai = actor({ scout: n => (n === 1 ? { ...scout, facts: ['a', null, 'c'] } : scout), checker: n => (n === 1 ? { facts: [null] } : checker), opener: n => (n === 1 ? { ...opener, openings: 'Your house is safe.' } : opener), editor: n => (n === 1 ? { problems: [null] } : { ready: true, problems: [] }), builder: n => (n === 1 ? { cast: [], sets: { home: null } } : { cast: episode.cast, sets: episode.sets }), director: n => ({ shots: n === 1 ? one : n === 2 ? torn : episode.shots }) });
  await crew(d, { using: ai, seconds: 18, log: quiet }); const last = a => ai.heard.filter(h => h[0] === a).map(h => h[1]);
  assert.match(last('scout')[1], /facts\[1\] must be an object/); assert.match(last('checker')[1], /facts\[0\] must be an object/); assert.match(last('opener')[1], /"openings" must be a list/); assert.match(last('editor')[1], /problems\[0\] must be an object/);
  assert.match(last('builder')[1], /sets\.home: must be an object.*got null/); assert.match(last('builder')[1], /cast: must be an object with a name for each one/);
  assert.equal(last('director').length, 3); assert.match(last('director')[1], /shots\[1\]\.camera\.on: has only one corner/); assert.match(last('director')[2], /shots\[0\]\.actors: must be a list/); assert.match(last('director')[2], /shots\[2\]\.events\[0\]: must be one of the events/);
  for (const h of ai.heard) assert.doesNotMatch(h[1], /Cannot read propert|is not iterable|is not a function/, h[0]);
});

test('each fast look gets its hero, its pace and its captions from the crew', async () => {
  for (const [look, { name, base }] of Object.entries(world.HEROES)) {
    const d = mkdtempSync(path.join(tmpdir(), 'ek-crew-')), heard = [], stop = new Error('enough'), shot = { ...episode.shots[0], set: 'home', say: script.split(' ')[0] }, sets = Object.fromEntries(Object.entries(episode.sets).map(([k, s]) => [k, { ...s, build: [...(s.build || []), { op: 'fill', block: 'stone', from: [-6, 0, -9], to: [6, 6, -8] }] }]));
    const first = script.split(/(?<=[.!?])\s+/)[0], ai = actor({ opener: { openings: [first], best: first, second: 'x' }, stranger: { top: [{ n: 1 }] }, builder: (n, p) => { heard.push(p); return { cast: { ...(n === 1 ? {} : { [name]: { base, shirt: '#00ff00' } }) }, sets }; }, director: (n, p) => { heard.push(p); if (n === 1) return { shots: [shot] }; throw stop; } });
    await assert.rejects(crew(d, { using: ai, seconds: { wild: 14, stick: 16, toy: 14 }[look], look, log: quiet }), stop); assert.match(heard[1], new RegExp(`the hero of this look is "${name}": "${base}"`), look);
    const stage = JSON.parse(readFileSync(path.join(d, 'sets.json'), 'utf8')); assert.equal(stage.cast[name].base, base); assert.ok(heard.at(-1).includes('A program checked it'), look);
    const secs = { wild: 14, stick: 16, toy: 14 }[look], told = +/about (\d+) seconds/.exec(heard[2])[1]; assert.ok(Math.abs(told - secs) <= secs * .25, `${look}: a script for ${secs} s is announced to the director as ${told} s`);
  }
});

test('in the looks that tell a story, somebody who walks or points is enough: the rule about events is for the others', () => {
  const words = 'one two three four five six seven eight nine ten eleven twelve'.split(' '), shots = Array.from({ length: 6 }, (_, i) => ({ say: words.slice(i * 2, i * 2 + 2).join(' '), set: 'town', camera: { on: 'kid', yaw: i * 9 }, actors: [{ who: 'kid', at: [0, 0, 0], do: 'point' }], events: i % 2 ? [] : [{ do: 'place', block: 'red', at: [2 + i, 0, 0] }] })), of = look => checkShots({ look, cast: { kid: 'hoodie' }, sets: { town: { land: 'plains' } }, shots: structuredClone(shots) }, { script: words.join(' '), minShots: 3, maxShots: 9 }).errors.join('\n');
  assert.doesNotMatch(of('toy'), /have no event/); assert.match(of('cinema'), /3 of 6 shots have no event/);
});

test('a script and a voice that already exist go straight to the builder, with the notes of the author', async () => {
  const d = mkdtempSync(path.join(tmpdir(), 'ek-given-')), src = mkdtempSync(path.join(tmpdir(), 'ek-voice-')), file = n => path.join(src, n); writeFileSync(file('text.txt'), script + '\n'); writeFileSync(file('notes.md'), 'The fox wears a green coat.'); writeFileSync(file('Voice.MP3'), 'not really sound');
  const words = script.split(/\s+/).map((text, i) => ({ text, start: i * .4, end: i * .4 + .35 })); mkdirSync(path.join(d, 'out')); writeFileSync(path.join(d, 'script.txt'), script + '\n'); writeFileSync(path.join(d, 'narration.mp3'), 'not really sound'); writeFileSync(path.join(d, 'out', 'words.json'), JSON.stringify(words));
  const ai = actor(); await crew(d, { using: ai, script: file('text.txt'), audio: file('Voice.MP3'), brief: file('notes.md'), log: quiet });
  assert.deepEqual([...new Set(ai.heard.map(h => h[0]))], ['builder', 'director']); for (const [, p] of ai.heard) assert.match(p, /WHAT THE AUTHOR WANTS TO SEE[\s\S]*green coat/);
  assert.equal(readFileSync(path.join(d, 'script.txt'), 'utf8'), script + '\n'); assert.equal(JSON.parse(readFileSync(path.join(d, 'project.json'), 'utf8')).audio, 'narration.mp3'); assert.deepEqual(JSON.parse(readFileSync(path.join(d, 'out', 'words.json'), 'utf8')), words, 'the times of the voice stay');
  assert.throws(() => given(mkdtempSync(path.join(tmpdir(), 'ek-given-')), { audio: file('Voice.MP3') }), /add --script/); assert.throws(() => given(d, { script: file('nothing.txt') }), /does not exist/);
});

test('with a recorded voice, a picture that stays too long goes back with its seconds', () => {
  const words = script.split(/\s+/).map((text, i) => ({ text, start: i, end: i + .9 })), e = words => checkShots(structuredClone(episode), { script, minShots: 1, maxShots: 99, words }).errors.join('\n');
  assert.equal(shotSeconds(episode, words).length, episode.shots.length); assert.ok(shotSeconds(episode, words).every(x => x > 0)); assert.match(e(words), /shot 0 \(".*"\) stays \d+\.\d seconds on the screen with the recorded voice: 5\.5 at most/); assert.doesNotMatch(e(null), /stays/);
});

test('one shot of daylight inside a night goes back; a memory of two shots does not', () => {
  const night = structuredClone(episode), set = Object.keys(night.sets)[0]; night.sets = { ...night.sets, dark: { ...structuredClone(night.sets[set]), time: 'night' } }; night.shots.forEach((s, i) => { s.set = i === 1 ? set : 'dark'; });
  assert.match(checkShots(night, { script, minShots: 1, maxShots: 99 }).errors.join('\n'), /shot 1 \(".*"\) leaves "dark" \(night\) for one shot of ".*" \(\w+\) and comes back/); night.shots[2].set = set; assert.doesNotMatch(checkShots(night, { script, minShots: 1, maxShots: 99 }).errors.join('\n'), /leaves "dark"/);
});

test('an improvement that never passes the checks does not lose the version that did', async () => {
  const d = mkdtempSync(path.join(tmpdir(), 'ek-crew-')), said = []; const ai = { ...actor({ writer: n => (n === 1 ? script : 'Too short.'), editor: { ready: false, problems: [{ line: 'x', why: 'dull' }] }, director: n => ({ shots: n === 1 ? episode.shots : [{ say: 'nothing', set: 'moon' }] }), reviewer: { ready: false, problems: [{ shot: 0, what: 'the hero is small', fix: 'closer' }] } }), eyes: true };
  await crew(d, { using: ai, seconds: 18, rounds: 2, log: x => said.push(x), render: async () => ({ report: [], sheet: 'sheet.jpg' }) });
  assert.equal(readFileSync(path.join(d, 'script.txt'), 'utf8').trim(), script.trim()); assert.deepEqual(JSON.parse(readFileSync(path.join(d, 'episode.json'), 'utf8')).shots, episode.shots); assert.equal(said.filter(x => /the version before it stays/.test(x)).length, 2);
  const gone = { ...actor({ editor: { ready: false, problems: [{ line: 'x', why: 'dull' }] }, writer: n => { if (n > 1) throw new Error('the brain is gone'); return script; } }) }; await assert.rejects(crew(mkdtempSync(path.join(tmpdir(), 'ek-crew-')), { using: gone, seconds: 18, rounds: 2, log: quiet }), /the brain is gone/, 'a brain that stops answering is still an error');
});

test('a browser that dies while it draws is opened again, and the new version is not lost', async () => {
  const d = mkdtempSync(path.join(tmpdir(), 'ek-crew-')), next = structuredClone(episode.shots); next[0].camera = { on: [0, 1, 0], move: 'static' }; let films = 0;
  const ai = { ...actor({ director: n => ({ shots: n === 1 ? episode.shots : next }), reviewer: n => ({ ready: n > 1, problems: n > 1 ? [] : [{ shot: 0, what: 'the hero is small', fix: 'closer' }] }) }), eyes: true };
  await crew(d, { using: ai, seconds: 18, log: quiet, pause: 1, render: async () => { if (++films === 2) throw new Error('page.evaluate: Target crashed'); return { report: [], sheet: 'sheet.jpg' }; } });
  assert.equal(films, 3); assert.deepEqual(JSON.parse(readFileSync(path.join(d, 'episode.json'), 'utf8')).shots[0].camera, next[0].camera);
});
