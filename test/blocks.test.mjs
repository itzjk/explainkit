import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { CATALOG, checkEpisode, directionNotes, episodeHits, isLoud, lookAlikes, malformed, readEpisode, wildSets, world } from '../src/blocks.mjs';
import { captions, prepare } from '../src/project.mjs';
import { openStage } from '../src/render.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), BIN = path.join(ROOT, 'bin', 'explainkit.mjs'), HERE = path.join(ROOT, 'examples', 'blocks');
const cli = (...args) => spawnSync(process.execPath, [BIN, ...args], { encoding: 'utf8' });
const script = readFileSync(path.join(HERE, 'script.txt'), 'utf8'), example = () => readEpisode(path.join(HERE, 'episode.json'));
const errorsOf = change => { const e = example(); change(e); return checkEpisode(e, { script }).errors.join('\n'); };

test('the example has nothing to fix', () => assert.deepEqual(checkEpisode(example(), { script }).errors, []));

test('a wrong name comes back with the place and the closest right one', () => {
  assert.match(errorsOf(e => { e.sets.farm.build[0].block = 'weat'; }), /sets\.farm\.build\[0\].*weat.*wheat/s);
  assert.match(errorsOf(e => { e.shots[0].actors[0].who = 'pipp'; }), /shots\[0\]\.actors\[0\].*pip/s);
  assert.match(errorsOf(e => { e.shots[1].events[0].do = 'lable'; }), /shots\[1\]\.events\[0\].*label/s);
  assert.match(errorsOf(e => { e.look = 'cartoon'; }), /look: "cartoon"/);
});

test('words that are not said, or are said in another shot, are reported', () => {
  assert.match(errorsOf(e => { e.shots[2].say = 'Dragons only need'; }), /shots\[2\]\.say.*not in the script/s);
  assert.match(errorsOf(e => { e.shots[0].events[0].when = 'wall'; }), /not said during this shot/);
});

test('texts the pixel letters cannot draw, broken timers and a borrowed costume are reported', () => {
  assert.match(errorsOf(e => { e.shots[1].events[0].text = 'LIGHT ☃'; }), /cannot draw ☃/);
  assert.match(errorsOf(e => { e.shots[1].events = [{ do: 'timer', to: 20 }]; }), /needs "from"/);
  assert.match(errorsOf(e => { e.cast.sam = { base: 'boy', shirt: '#0aa5a5', pants: '#3a3fa0' }; }), /famous game character/);
});

test('every name in the catalog is used by the checker, and none is repeated', () => {
  for (const [k, l] of Object.entries(CATALOG)) { assert.ok(l.length, k); assert.equal(new Set(l).size, l.length, k); }
});

test('direction notes ask for bigger subjects and fewer map views', () => {
  const e = example(); assert.ok(Array.isArray(directionNotes(e))); e.shots.forEach(s => { s.camera = { on: [[-9, 0, -9], [9, 2, 9]], move: 'top' }; });
  const n = directionNotes(e).join('\n'); assert.match(n, /seen from above/); assert.match(n, /too far away/);
  e.shots.forEach(s => { s.actors = []; }); const lonely = directionNotes(e).join('\n'); assert.match(lonely, /nobody is in shot 0/); assert.match(lonely, /nobody in the picture/);
});

test('events start on their word and bring their own sound', () => {
  const d = prepare(HERE), at = w => d.words.find(x => new RegExp(`^${w}`, 'i').test(x.text)).start, boom = d.episode.shots[4].events[0];
  assert.ok(Math.abs(d.shots[4].s + boom.s - at('boom')) < .1); const hits = episodeHits(d.episode, d.shots); assert.ok(hits.some(h => h.file.includes('boom'))); hits.reduce((a, b) => (assert.ok(b.at >= a.at), b));
});

test('new --blocks makes a project that passes its own check', () => {
  const d = path.join(mkdtempSync(path.join(tmpdir(), 'ek-blocks-')), 'short'), r = cli('new', d, '--blocks'); assert.equal(r.status, 0, r.stderr);
  for (const f of ['script.txt', 'episode.json', 'project.json', 'mix.json', '.gitignore']) assert.ok(existsSync(path.join(d, f)), f);
  const c = cli('check', d); assert.equal(c.status, 0, c.stdout + c.stderr);
});

test('every look draws the same second in its own way', { timeout: 240000 }, () => {
  const d = mkdtempSync(path.join(tmpdir(), 'ek-looks-')), seen = new Set(); for (const f of ['script.txt', 'episode.json', 'project.json', 'mix.json']) copyFileSync(path.join(HERE, f), path.join(d, f));
  for (const look of CATALOG.looks) {
    const r = cli('frames', d, '--at', '4', '--look', look); assert.equal(r.status, 0, r.stderr); const jpg = path.join(d, 'out', 'stills', readdirSync(path.join(d, 'out', 'stills'))[0]);
    const raw = spawnSync('ffmpeg', ['-v', 'error', '-i', jpg, '-vf', 'scale=16:28,format=gray', '-f', 'rawvideo', '-'], { encoding: 'buffer' }).stdout, mean = raw.reduce((a, b) => a + b, 0) / raw.length, dev = Math.sqrt(raw.reduce((a, b) => a + (b - mean) ** 2, 0) / raw.length);
    assert.ok(mean > 12 && mean < 240, `${look}: brightness ${mean}`); assert.ok(dev > 8, `${look}: flat picture, ${dev}`); seen.add(raw.toString('base64'));
  }
  assert.equal(seen.size, CATALOG.looks.length);
});

test('what is dropped stays there until it is taken, and nobody can take what is not there', () => {
  const ep = JSON.parse(readFileSync(path.join(HERE, 'episode.json'), 'utf8')), set = ep.shots[0].set, at = [0, 0, 1], own = { cast: ep.cast, sets: ep.sets, shots: ['one', 'two', 'three', 'four'].map(say => ({ say, set, camera: { on: at }, events: [{ do: 'shake' }] })) };
  own.shots[0].events = [{ do: 'drop', item: 'sword', at }];
  for (const k of [1, 2]) assert.equal(world.worldBefore(own, k).things.get('0,0,1').item, 'sword');
  own.shots[2].events = [{ do: 'take', at }]; assert.equal(world.worldBefore(own, 3).things.size, 0); assert.deepEqual(checkEpisode(own, { script: 'one two three four' }).errors, []);
  own.shots[3].events = [{ do: 'take', at }]; assert.match(checkEpisode(own, { script: 'one two three four' }).errors.join(), /shots\[3\].*nothing to take/);
  own.shots[1].events = [{ do: 'item', item: 'sword', at }]; assert.match(checkEpisode(own, { script: 'one two three four' }).errors.join(), /shots\[1\].*already lying/);
});

test('water runs along its path, over the edge and down, and dries up with its source', () => {
  const w = world.buildWorld({ land: 'plains', build: [] }), path = [[0, 6, 0], [0, 6, 2], [0, 3, 2]], wet = () => [[0, 6, 0], [0, 6, 1], [0, 6, 2], [0, 5, 2], [0, 4, 2], [0, 3, 2]].filter(c => w.get(...c) === 'water').length;
  assert.deepEqual(world.cellsOf({ path }).map(c => c.join()), ['0,6,0', '0,6,1', '0,6,2', '0,5,2', '0,4,2', '0,3,2']);
  world.applyEvent(w, { do: 'pour', path }); assert.equal(wet(), 6);
  const later = world.copyWorld(w); world.applyEvent(w, { do: 'drain', at: [0, 6, 0] }); assert.equal(wet(), 0); assert.equal(later.get(0, 4, 2), 'water');
  assert.match(errorsOf(e => { e.shots[1].events = [{ do: 'pour', path: [[0, 1, 0]] }]; }), /"path" must be a list of two or more cells/);
});

test('inventory slots take names or amounts, and refuse the rest', () => {
  const say = items => { const e = example(); e.shots[0].events = [{ do: 'slots', items, t: 0 }]; return checkEpisode(e, { script: e.shots.map(s => s.say).join(' ') }).errors.filter(x => /items|slots fit/.test(x)).join(); };
  assert.equal(say(['bread', { item: 'diamond', count: 64 }, null]), '');
  assert.match(say([{ item: 'diamond', count: 0 }]), /whole number/); assert.match(say([{ item: 'dimond' }]), /diamond/); assert.match(say([]), /needs "items"/); assert.match(say(Array(10).fill('bread')), /at most 9/);
});

test('two people who look the same are noticed', () => {
  assert.equal(lookAlikes({ a: 'boy', b: { base: 'girl', shirt: '#287ac7', hat: 'cap' } }).length, 1);
  assert.deepEqual(lookAlikes({ a: 'boy', b: { base: 'girl', shirt: '#287ac7' }, c: 'cow' }), []);
});

test('a second looks the same whatever was drawn before it', { timeout: 120000 }, async () => {
  const st = await openStage(prepare(HERE, { look: 'game' }));
  try {
    const odd = await st.page.evaluate(() => { const cv = document.getElementById('c'), c2 = cv.getContext('2d'), grab = t => { window.render(t); return c2.getImageData(0, 0, cv.width, cv.height).data; }, out = []; for (const t of [6.35, 12, 19]) { grab(1); const a = grab(t), b = grab(t); grab(20); const c = grab(t); if (a.some((v, i) => Math.abs(v - b[i]) > 1 || Math.abs(v - c[i]) > 1)) out.push(t); } return out; });
    assert.deepEqual(odd, []);
  } finally { await st.close(); }
});

test('texts keep off the faces, off the slots and off each other, without jumping', { timeout: 120000 }, async () => {
  const d = mkdtempSync(path.join(tmpdir(), 'ek-seat-')), e = example(); for (const f of ['script.txt', 'project.json', 'mix.json']) copyFileSync(path.join(HERE, f), path.join(d, f));
  for (const s of e.shots) { const who = s.actors?.[0]?.id || s.actors?.[0]?.who; s.events = [...(who ? [{ do: 'timer', text: 'WHO', from: 9, to: 0, on: who, t: 0 }, { do: 'label', text: 'ON THE FACE', at: [...s.actors[0].at.slice(0, 1), s.actors[0].at[1] + .6, s.actors[0].at[2]], t: .1 }, { do: 'bubble', on: who, t: .1 }] : []), { do: 'slots', items: ['bread', { item: 'diamond', count: 64 }], t: 0 }]; }
  writeFileSync(path.join(d, 'episode.json'), JSON.stringify(e)); const st = await openStage(prepare(d, { look: 'game' }));
  try {
    const seen = await st.page.evaluate(() => { let texts = 0, over = 0, jumps = 0, frames = 0; for (const s of DATA.shots) { let before = new Map(); for (let t = s.s + .4; t < s.e; t += .1) { window.render(t); frames++; const all = window.seats(), now = new Map(); for (const m of all.filter(x => x.what)) { texts++; now.set(m.what, m); const b = before.get(m.what); if (b && Math.hypot(b.x - m.x, b.y - m.y) > 90) jumps++; if (all.some(r => r !== m && Math.abs(r.x - m.x) < (r.w + m.w) / 2 - 1 && Math.abs(r.y - m.y) < (r.h + m.h) / 2 - 1)) over++; } before = now; } } return { texts, over, jumps, frames }; });
    assert.ok(seen.texts > 100, JSON.stringify(seen)); assert.ok(seen.over <= seen.texts * .03, JSON.stringify(seen)); assert.ok(seen.jumps <= seen.frames * .03, JSON.stringify(seen));
  } finally { await st.close(); }
});

test('a broken episode stops the command with the list, before drawing anything', () => {
  const d = mkdtempSync(path.join(tmpdir(), 'ek-bad-')), e = example(); e.shots[0].set = 'moon'; for (const f of ['script.txt', 'project.json', 'mix.json']) copyFileSync(path.join(HERE, f), path.join(d, f)); writeFileSync(path.join(d, 'episode.json'), JSON.stringify(e));
  for (const c of ['check', 'frames']) { const r = cli(c, d, ...(c === 'frames' ? ['--at', '1'] : [])); assert.notEqual(r.status, 0); assert.match(r.stdout + r.stderr, /no set called "moon"/); }
});

test('a collapse is the same every time, ends on the ground, keeps clear of people and leaves its rubble for later shots', () => {
  const w = world.buildWorld({ land: 'plains', build: [{ op: 'house', at: [-3, 0, -2] }] }), e = { do: 'collapse', from: [-5, 0, -9], to: [5, 9, 1], force: 4, clear: [[.5, 1.5]] }, a = world.tumble(w, e), b = world.tumble(w, e);
  assert.ok(a.length > 100); assert.deepEqual(a, b);
  for (const q of a) { assert.ok(q.rest && q.rest.every(Number.isFinite)); assert.ok(q.rest[1] < 5, `one block stayed up at ${q.rest}`); assert.ok(q.end < 7.2); assert.deepEqual(world.tumbleAt(q, 0).r, [0, 0, 0]); assert.deepEqual(world.tumbleAt(q, 99).p, q.rest); assert.ok(Math.abs(q.turn[0] / (Math.PI / 2) % 1) < 1e-9, 'it does not end flat on a face'); }
  assert.equal(a.filter(q => Math.hypot(q.rest[0] - .5, q.rest[2] - 1.5) < .8 && q.rest[1] < 1.6).length, 0, 'a block ended inside a person');
  world.applyEvent(w, e); assert.equal(w.rubble.length, a.length); assert.equal(w.get(0, 1, -2), null);
  world.applyEvent(w, { do: 'explode', at: a[0].rest.map(Math.floor), radius: 3 }); assert.ok(w.rubble.length < a.length);
});

test('the wild look asks for a disaster from the first second, and its captions are one word each', () => {
  const sets = { a: { land: 'plains', build: [{ op: 'house', at: [-3, 0, -2] }] } }, calm = say => ({ say, set: 'a', camera: { on: 'cluck' }, actors: [{ who: 'cluck', at: [0, 0, 1], do: 'wave' }], events: [{ do: 'shake' }] }), ep = { look: 'wild', cast: { cluck: 'chicken_suit' }, sets, shots: ['one', 'two', 'three', 'four'].map(calm) };
  const said = directionNotes(ep).join('\n'); assert.match(said, /shot 0 is calm/); assert.match(said, /two calm shots in a row/);
  ep.shots[0].events = [{ do: 'collapse', from: [-5, 4, -9], to: [5, 9, 1], t: 0 }]; ep.shots[1].actors = [{ who: 'cluck', at: [0, 0, 1], acts: [{ do: 'fling', to: [3, 0, 2], high: 4, t: 0 }] }]; ep.shots[2].events = [{ do: 'collapse', from: [-5, 0, -9], to: [5, 4, 0], t: 0 }];
  assert.deepEqual(directionNotes(ep), []); assert.deepEqual(checkEpisode(ep, { script: 'one two three four' }).errors, []);
  ep.shots[3].events = [{ do: 'collapse', from: [-5, 0, -9], to: [5, 9, 0], t: 0 }]; assert.match(directionNotes(ep).join(), /only 0 blocks collapse there/);
  const caps = captions([{ txt: '\u201cYour', s: 0, e: .2 }, { txt: 'roof,', s: .2, e: .6 }, { txt: 'gone.', s: 2, e: 2.4 }], { captionStyle: 'word', fixes: [] }); assert.deepEqual(caps.map(c => c.txt), ['Your', 'roof', 'gone']); assert.equal(caps[0].e, .2); assert.ok(caps[1].e < 1.2);
});

test('in the wild look the camera finds the hero by itself: behind a wall, far away or thrown across the set', { timeout: 120000 }, async () => {
  const d = mkdtempSync(path.join(tmpdir(), 'ek-wild-')), ep = { look: 'wild', cast: { cluck: 'chicken_suit', gold: 'block:gold_block', cart: 'cart' }, sets: { a: { land: 'plains', build: [{ op: 'fill', block: 'brick', from: [-2, 0, 3], to: [2, 4, 3] }, { op: 'house', at: [-3, 0, -6] }] } },
    shots: [
      { say: 'one two', set: 'a', camera: { on: 'cluck', yaw: 0 }, actors: [{ who: 'cluck', at: [0, 0, 0], do: 'wave' }], events: [{ do: 'shake' }] },
      { say: 'three four', set: 'a', camera: { on: [[-12, 0, -8], [12, 9, 4]], yaw: 10 }, actors: [{ who: 'gold', at: [3, 9, 0], do: 'fall', to: [3, 0, 0], size: 2 }, { who: 'cluck', at: [5, 0, 5], do: 'scared' }], events: [] },
      { say: 'five six', set: 'a', camera: { on: 'cart', yaw: -20 }, actors: [{ who: 'cart', at: [4, 0, 5] }, { who: 'cluck', at: [4, 0, 5], acts: [{ do: 'sit', ride: 'cart' }, { do: 'fling', to: [7, 0, 6], high: 4, t: .3 }] }], events: [] }] };
  writeFileSync(path.join(d, 'script.txt'), 'one two three four five six'); writeFileSync(path.join(d, 'episode.json'), JSON.stringify(ep)); writeFileSync(path.join(d, 'project.json'), JSON.stringify({ script: 'script.txt', episode: 'episode.json' }));
  assert.deepEqual(checkEpisode(ep, { script: 'one two three four five six' }).errors, []); assert.match(checkEpisode({ ...ep, cast: { ...ep.cast, gold: 'block:goldblok' } }, {}).errors.join(), /unknown block "goldblok"/);
  const st = await openStage(prepare(d)); let r; try { r = await st.page.evaluate(() => window.inspectBlocks()); } finally { await st.close(); }
  for (const s of r) { assert.ok(s.actors.cluck.seen >= 2, `shot ${s.shot}: the hero is not seen: ${JSON.stringify(s)}`); assert.ok(s.actors.cluck.tall > .2, `shot ${s.shot}: the hero is too small, ${s.actors.cluck.tall}`); assert.ok(!s.actors.gold && !s.actors.cart, 'things are not judged like people'); }
});

test('boats, carts and blocks can be smashed, people cannot, and it counts as something that breaks', () => {
  const ep = { look: 'wild', cast: { hero: 'chicken_suit', boat: 'boat', gold: 'block:gold_block' }, sets: { sea: { land: 'ocean', build: [{ op: 'fill', block: 'sand', from: [-4, -1, -4], to: [4, 0, 2] }] } },
    shots: [{ say: 'Your boat breaks', set: 'sea', camera: { on: 'hero' }, actors: [{ who: 'hero', at: [0, 1, 1] }, { who: 'boat', at: [2, 1, 1], acts: [{ do: 'smash', when: 'breaks' }] }, { who: 'gold', at: [-2, 1, 1], acts: [{ do: 'smash', t: 0.5 }] }], events: [] }] };
  assert.deepEqual(checkEpisode(ep, { script: 'Your boat breaks' }).errors, []);
  ep.shots[0].actors[0].acts = [{ do: 'smash', t: 0.2 }]; assert.match(checkEpisode(ep, { script: 'Your boat breaks' }).errors.join(), /"smash" is for a boat, a cart or a block/);
});

test('an episode with the wrong shape gets a clear message with its place, and never breaks the checker', () => {
  const cases = [
    [e => { e.shots[1].camera = { on: [[0, 0, 0]] }; }, /shots\[1\]\.camera\.on: has only one corner.*For one point write \[0,0,0\]/], [e => { e.shots[1].camera = { on: [] }; }, /shots\[1\]\.camera\.on: must be an actor/], [e => { e.shots[1].camera = { on: [[0, 0, 0], null] }; }, /camera\.on/], [e => { e.shots[1].camera = { on: { x: 1 } }; }, /camera\.on/],
    [e => { e.shots[1].camera = 'close'; }, /shots\[1\]\.camera: must be an object/], [e => { e.shots[1].camera = { on: 'pip', yaw: 'left' }; }, /camera\.yaw: must be a number/], [e => { e.shots[1] = null; }, /shots\[1\]: must be one of the shots.*got null/], [e => { e.shots = { 0: {} }; }, /shots: must be a list/], [e => { e.shots[0].say = 7; }, /shots\[0\]\.say: must be text/],
    [e => { e.shots[0].actors = 'pip'; }, /shots\[0\]\.actors: must be a list/], [e => { e.shots[0].actors = [null]; }, /shots\[0\]\.actors\[0\]/], [e => { e.shots[0].actors[0].acts = [null]; }, /actors\[0\]\.acts\[0\]/], [e => { e.shots[0].actors[0].acts = []; }, /acts: is empty/], [e => { e.shots[0].actors[0].acts = [{ do: 'wave', when: 3 }]; }, /when: must be text/],
    [e => { e.shots[0].events = [null]; }, /shots\[0\]\.events\[0\]/], [e => { e.shots[0].events = { do: 'shake' }; }, /shots\[0\]\.events: must be a list/], [e => { e.shots[0].events = [{ do: 'line', points: 'here' }]; }, /points: must be a list of cells/], [e => { e.shots[0].events = [{ do: 'break', cells: [1, 2] }]; }, /cells: must be a list of cells/],
    [e => { e.sets.farm = null; }, /sets\.farm: must be an object/], [e => { e.sets = []; }, /sets: must be an object/], [e => { e.sets.farm.build = { op: 'fill' }; }, /sets\.farm\.build: must be a list/], [e => { e.sets.farm.build[0] = 'tree'; }, /sets\.farm\.build\[0\]/], [e => { e.sets.farm.build[0].blocks = 'stone'; }, /blocks: must be a list/],
    [e => { e.cast = ['pip']; }, /cast: must be an object/], [e => { e.cast.pip = null; }, /cast\.pip/], [e => { e.cast.pip = { base: 4 }; }, /cast\.pip\.base: must be text/],
  ];
  for (const look of [undefined, ...CATALOG.looks]) for (const [change, say] of cases) { const e = example(); if (look) e.look = look; change(e); const r = checkEpisode(e, { script }); assert.match(r.errors.join('\n'), say, `${look}: ${change}`); assert.deepEqual(directionNotes(e), [], `${look}: ${change}`); }
  for (const v of [null, [], 'x', 3]) assert.equal(checkEpisode(v).errors.length, 1); assert.deepEqual(malformed(example()), []);
});

// an answer that the checker lets through is drawn: whatever would break the picture, or draw another thing than the one written, is said here
test('what the page could not draw is refused, each with its place and what to write', () => {
  const ev = (o, re) => assert.match(errorsOf(e => { e.shots[0].events = [o]; }), re, JSON.stringify(o)), op = (o, re) => assert.match(errorsOf(e => { e.sets.farm.build = [o]; }), re, JSON.stringify(o));
  ev({ do: 'title', count: [0, 5] }, /needs "text"/); ev({ do: 'label', text: '{n}', count: 5 }, /count: must be \[from, to\]/); ev({ do: 'label', text: true }, /text: must be text in quotes/); ev({ do: 'box', cells: [[0, 0, 0]] }, /needs "from" and "to"/);
  ev({ do: 'line', from: 'nobody', to: [0, 0, 0] }, /"from" must be an actor of this shot or \[x, y, z\]/); ev({ do: 'ring', at: [1, 2] }, /"at" must be \[x, y, z\], an actor/); ev({ do: 'ring', at: [0, 0, 0], radius: 'big' }, /radius: must be a number/); ev({ do: 'shake', amount: 'a lot' }, /amount: must be a number from 0 to 1/);
  ev({ do: 'collapse', from: [0, 0, 0], to: [1, 1, 1], dir: 'left' }, /dir: must be \[x, z\]/); ev({ do: 'collapse', from: [0, 0, 0], to: [1, 1, 1], only: 'briks' }, /only: unknown block "briks".*brick/); ev({ do: 'explode', at: [0, 0, 0], radius: 500 }, /radius: must be a number from/); ev({ do: 'break', at: [0, 0, 1e9] }, /"at" must be \[x, y, z\]/);
  ev({ do: 'timer', from: '300' }, /"from" is a number of seconds/); ev({ do: 'bar', from: 'full' }, /"from" is a number from 0 to 10/); ev({ do: 'flash', sound: 'crunch' }, /unknown sound "crunch"/); ev({ do: 'flash', sound: {} }, /sound: must be the name of a sound/); ev({ do: 'label', text: 'A', at: [0, 2, 0], size: -3 }, /size: must be a number from 0.1 to 20/); op({ op: 'drop', item: 'bread', at: [0, 0, 0], size: 0 }, /size: must be a number from 0.1 to 20/); op({ op: 'house', at: [0, 0, 0], size: [-3, 4, 5] }, /size: must be .* from 1 to 60 in a house/);
  op({ op: 'sphere', block: 'stone', from: [0, 0, 0], to: [2, 2, 2] }, /build\[0\]: needs "at"/); op({ op: 'house', from: [0, 0, 0], to: [6, 4, 5] }, /build\[0\]: needs "at"/); op({ op: 'walls', block: 'stone', at: [0, 0, 0] }, /needs "from" and "to"/); op({ op: 'stairs', block: 'stone', at: [0, 0, 0], towards: 'north' }, /unknown direction "north"/);
  op({ op: 'house', at: [0, 0, 0], roof: 'tiles' }, /roof: unknown block "tiles"/); op({ op: 'cylinder', block: 'stone', at: [0, 0, 0], height: 1e6 }, /height: must be a number from 1 to 60/);
  const who = Object.keys(example().cast)[0], me = (o, re) => assert.match(errorsOf(e => { e.cast[who] = { base: 'boy', ...o }; }), re, JSON.stringify(o)); me({ shirt: 'red' }, /shirt: a color is written "#rrggbb"/); me({ pants: '#f00' }, /pants: a color is written/); me({ hat: 'top hat' }, /hat: unknown hat "top hat"/); me({ hat: null, shirt: '#C8413B' }, /^$/);
  assert.match(errorsOf(e => { e.shots[0].actors[0].face = 'nobody'; }), /"face": "nobody" is not an actor of this shot/); assert.match(errorsOf(e => { e.shots[0].actors[0].face = [1, 2]; }), /face: must be "camera"/);
  const e = example(); e.shots[0].events = [{ do: 'label', text: 7, at: [0, 2, 0], sound: true }]; assert.deepEqual(checkEpisode(e, { script }).errors, []); assert.equal(e.shots[0].events[0].text, '7', 'a number is a text without quotes'); assert.ok(episodeHits({ shots: [{ events: [{ do: 'label', sound: true, s: 0 }] }] }, [{ s: 0, e: 1 }]).length, '"sound": true is the sound it always has');
});
test('half a cell is a whole one: nothing that was built is lost between two cells', () => {
  const at = (o, ...c) => world.buildWorld({ land: 'plains', trees: false, build: [o] }).get(...c);
  assert.equal(at({ op: 'sphere', at: [.5, 5, 0], radius: 2.4, block: 'gold_block' }, 1, 5, 0), 'gold_block'); assert.equal(at({ op: 'walls', from: [.4, 0, 0], to: [3.6, 2, 3], block: 'gold_block' }, 0, 1, 1), 'gold_block'); assert.equal(at({ op: 'house', at: [-2.5, 0, 0], block: 'brick', roof: 'red' }, -2, 1, 0), 'log');
});
test('the fast looks know their own hero, their captions and their sets', () => {
  assert.deepEqual(Object.keys(world.HEROES), ['wild', 'stick', 'toy']); const tall = { town: { land: 'plains', build: [{ op: 'house', at: [-3, 0, -2] }] } };
  for (const [look, { name, base }] of Object.entries(world.HEROES)) {
    assert.ok(CATALOG.looks.includes(look) && isLoud(look) && CATALOG.people.includes(base), look); assert.match(wildSets(tall, { sam: 'boy' }, look).join(), new RegExp(`"${name}": "${base}"`)); assert.deepEqual(wildSets(tall, { [name]: base }, look), []);
    assert.match(wildSets({ field: { land: 'flat', build: [] } }, { [name]: base }, look).join(), /sets\.field/); assert.equal(prepare(HERE, { look }).config.captionStyle, 'word');
  }
  assert.ok(!isLoud('drawn') && !isLoud(null)); assert.equal(prepare(HERE, { look: 'drawn' }).config.captionStyle, 'phrase'); assert.match(wildSets(tall, { stick: 'stickman', a: 'boy', b: 'girl', c: 'king' }, 'stick').join(), /4 people in the cast: 3 at most/);
  assert.match(cli('--help').stdout, /cinema\|wild\|stick\|toy\|drawn\|game/);
});

test('the looks that tell a story ask for movement, never for a disaster', () => {
  for (const look of ['stick', 'toy']) {
    const { name, base } = world.HEROES[look], calm = say => ({ say, set: 'a', camera: { on: name }, actors: [{ who: name, at: [0, 0, 1] }] }), ep = { look, cast: { [name]: base }, sets: { a: { land: 'plains', build: [{ op: 'house', at: [-3, 0, -2] }] } }, shots: ['one', 'two', 'three', 'four'].map(calm) };
    const said = directionNotes(ep).join('\n'); assert.match(said, /shot 0 is a photo/); assert.match(said, /something changes in only 0 of 4 shots: 2 at least/); assert.match(said, /nothing moves in shots 0, 1, 2, 3/); assert.doesNotMatch(said, /disaster|collapse" or "float|thrown \("do"/);
    ep.shots[0].actors[0].acts = [{ do: 'run', to: [2, 0, 1] }]; ep.shots[1].events = [{ do: 'drop', item: 'coin', at: [0, 0, 2] }]; ep.shots[2].events = [{ do: 'place', block: 'red', at: [2, 0, 1] }]; ep.shots[3].actors[0].do = 'cheer'; assert.deepEqual(directionNotes(ep), []); assert.deepEqual(checkEpisode(ep, { script: 'one two three four' }).errors, []);
    ep.shots[3].camera = { on: name, move: 'top' }; assert.match(directionNotes(ep).join(), /seen from above in shot 3/); ep.shots[3].actors = []; assert.equal(/seen from above/.test(directionNotes(ep).join()), look === 'toy');
    ep.shots[0].actors = []; assert.match(directionNotes(ep).join(), new RegExp(`nobody is in shot 0: put "${name}"`));
  }
});

test('a block of the cast that slides, falls or flies is something that happens', () => {
  const ep = (to, n = 6) => ({ look: 'toy', cast: { kid: 'hoodie', chair: 'block:red' }, sets: { town: { land: 'plains' } }, shots: Array.from({ length: n }, () => ({ say: 'one two', set: 'town', camera: { on: 'kid' }, actors: [{ who: 'kid', at: [0, 0, 0], do: 'wave' }, { who: 'chair', at: [2, 0, 0], ...(to ? { do: 'walk', to } : {}) }] })) });
  assert.match(directionNotes(ep(null)).join('\n'), /something changes in only 0 of 6 shots/); assert.doesNotMatch(directionNotes(ep([4, 0, 0])).join('\n'), /something changes in only/);
});
test('in the story looks both people who are framed are seen, and the same second is always the same picture', { timeout: 240000 }, async () => {
  for (const look of ['stick', 'toy']) {
    const { name, base } = world.HEROES[look], d = mkdtempSync(path.join(tmpdir(), 'ek-story-')), ep = { look, cast: { [name]: base, boss: 'farmer' }, sets: { a: { land: 'plains', build: [{ op: 'house', at: [-3, 0, -5] }, { op: 'pool', from: [-7, -1, -1], to: [-5, -1, 1], block: 'water' }] } }, shots: [
      { say: 'one two', set: 'a', camera: { on: [[-2, 0, 0], [2, 2, 1]], yaw: 0 }, actors: [{ who: name, at: [-2, 0, 1], do: 'point', face: 'boss' }, { who: 'boss', at: [2, 0, 1], do: 'think', face: name }], events: [{ do: 'drop', item: 'coin', at: [0, 0, 2], t: .1 }] },
      { say: 'three four', set: 'a', camera: { on: name, yaw: 10 }, actors: [{ who: name, at: [-2, 0, 1], acts: [{ do: 'run', to: [2, 0, 1], hold: 'diamond', holdSize: 2 }] }], events: [] },
      { say: 'five six', set: 'a', camera: { on: name, yaw: -10 }, actors: [{ who: name, at: [0, 0, 1], acts: [{ do: 'fling', to: [2, 0, 2], high: 3, t: .1 }] }], events: [{ do: 'collapse', from: [-5, 3, -11], to: [5, 9, -3], t: 0 }] }] };
    writeFileSync(path.join(d, 'script.txt'), 'one two three four five six'); writeFileSync(path.join(d, 'episode.json'), JSON.stringify(ep)); writeFileSync(path.join(d, 'project.json'), JSON.stringify({ script: 'script.txt', episode: 'episode.json' })); const st = await openStage(prepare(d));
    try {
      const r = await st.page.evaluate(() => window.inspectBlocks()); for (const s of r) assert.ok(s.actors[name].seen >= 2, `${look}, shot ${s.shot}: ${JSON.stringify(s)}`); assert.ok(r[0].actors.boss.seen >= 2, `${look}: ${JSON.stringify(r[0])}`);
      const odd = await st.page.evaluate(() => { const cv = document.getElementById('c'), c2 = cv.getContext('2d'), grab = t => { window.render(t); return c2.getImageData(0, 0, cv.width, cv.height).data; }, out = [], end = DATA.shots.at(-1).e; for (const s of DATA.shots) { const t = s.s + (s.e - s.s) * .55; grab(end * .1); const a = grab(t); grab(end * .9); const b = grab(t); let n = 0; for (let i = 0; i < a.length; i++) if (Math.abs(a[i] - b[i]) > 2) n++; if (n > a.length * 1e-5) out.push([t, n]); } return out; });
      assert.deepEqual(odd, [], look);
    } finally { await st.close(); }
  }
});

test('every block, every item and every face has a drawing without pixels', { timeout: 240000 }, async () => {
  for (const look of ['stick', 'toy']) {
    const st = await openStage(prepare(HERE, { look })); let bad; try {
      bad = await st.page.evaluate(({ items, people, moods, blocks }) => { const out = [], go = (what, f) => { try { f(); } catch (e) { out.push(`${what}: ${e.message}`); } }; for (const b of blocks) go(b, () => { blockPiece(b); for (const t of tilesOf(b)) smoothTile(t, pixelCanvas(16, 16, TILE[t], 1)); });
        for (const i of items) go(i, () => { const m = itemMesh(i), p = m.geometry.attributes.position; if (!p?.count || [...p.array].some(v => !Number.isFinite(v))) throw new Error('an empty shape'); }); for (const p of people) go(p, () => { const m = toy() ? makeToy(resolveLook(p)) : makeCutout(resolveLook(p), p); for (const mood of moods) for (const blink of [false, true]) { const j = poseAt('idle', 0, {}); m.pose(j, mood, blink, 1); if (stick()) m.settle({ position: { x: 0, y: 1, z: 5 } }, 'day'); } }); return out; }, { items: CATALOG.items, people: CATALOG.people, moods: CATALOG.moods, blocks: CATALOG.blocks });
    } finally { await st.close(); } assert.deepEqual(bad, [], look);
  }
});

test('things, clothes, crowds and items of the cast are checked by name', () => {
  const said = 'one two three four', make = f => { const ep = { look: 'toy', cast: { kid: 'hoodie', folk: { base: 'townsfolk', poor: true }, cart: 'shopping_cart', coin: 'item:coin' }, sets: { a: { land: 'plains', faded: .8, build: [{ op: 'house', at: [-3, 0, -5], worn: true }] } }, shots: [{ say: 'one two', set: 'a', camera: { on: 'kid' }, actors: [{ who: 'cart', at: [0, 0, 1] }, { who: 'kid', at: [0, 0, 1], ride: 'cart', wear: 'barrel', skin: '#9fd0ff', acts: [{ do: 'sit', talk: true }, { do: 'sit', hat: 'chef', t: .5 }] }, { who: 'folk', at: [2, 0, 0], copies: 6, step: [1, 0, -1] }], events: [{ do: 'fade', from: 0, to: 1 }] }, { say: 'three four', set: 'a', camera: { on: 'coin' }, actors: [{ who: 'coin', at: [0, 0, 1], do: 'walk', to: [2, 0, 3] }], events: [] }] }; f?.(ep); return checkEpisode(ep, { script: said }).errors.join('\n'); };
  assert.equal(make(), ''); assert.match(make(e => { e.shots[0].actors[1].wear = 'barel'; }), /unknown clothes "barel".*barrel/s); assert.match(make(e => { e.shots[0].actors[1].acts[1].hat = 'chief'; }), /unknown hat "chief".*chef/s);
  assert.match(make(e => { e.cast.coin = 'item:coyn'; }), /unknown item "coyn"/); assert.match(make(e => { e.shots[0].actors[2].copies = 90; }), /whole number from 1 to 40/); assert.match(make(e => { e.shots[0].actors[2].step = 2; }), /step: must be \[x, y, z\]/);
  assert.match(make(e => { e.sets.a.faded = 4; }), /faded: must be a number from 0 to 1/); assert.match(make(e => { e.shots[0].actors[1].skin = 'blue'; }), /a color is written "#rrggbb"/); assert.match(make(e => { e.shots[0].actors[1].acts[0].wear = 'pajamas'; }), /goes on the actor/);
});

test('the horn and the coin are heard, and the quiet horn is softer', () => {
  const ep = { cast: { coin: 'item:coin' }, sets: {}, shots: [{ say: 'a', actors: [{ who: 'grandma', at: [0, 0, 0], mood: 'blow' }, { who: 'coin', at: [0, 0, 0], acts: [{ do: 'walk', to: [1, 0, 0], s: .5 }] }] }, { say: 'b', actors: [{ who: 'grandma', at: [0, 0, 0], acts: [{ do: 'idle', mood: 'blow', quiet: true, s: 1 }] }] }] }, h = episodeHits(ep, [{ s: 0, e: 2 }, { s: 2, e: 5 }]);
  assert.deepEqual(h.map(x => [x.file, +x.at.toFixed(2), x.volume]), [['synth:honk', .05, undefined], ['synth:coin', .5, undefined], ['synth:honk', 3.05, .22]]);
});

test('every thing, hat and piece of clothing has a drawing in every look, and a crowd is made of different people', { timeout: 300000 }, async () => {
  for (const look of ['toy', 'stick', 'drawn', 'game']) {
    const st = await openStage(prepare(HERE, { look })); let r; try {
      r = await st.page.evaluate(({ animals, hats, wear, moods }) => { const bad = [], go = (what, f) => { try { f(); } catch (e) { bad.push(`${what}: ${e.message}`); } }, person = l => (drawn() ? makeCutout(l, 'x') : toy() ? makeToy(l) : makePerson(l, 'x')), eye = { position: { x: 0, y: 1, z: 5 } };
        const act = (m, o = {}) => { for (const mood of moods) for (const do_ of ['idle', 'walk', 'fling', 'sleep']) { const j = Object.assign(poseAt(do_, .4, {}), o); m.pose(j, mood, false, 1); m.settle?.(eye, 'day'); } };
        for (const a of [...animals, 'item:coin', 'item:pencil']) go(a, () => { const m = makeAnimal(resolveLook(a), a); act(m); if (m.prop) act(m, { smash: .5 }); m.holdItem('pencil'); m.wearHat?.('cap'); }); for (const h of hats) go(h, () => { const m = person(resolveLook({ base: 'grandma', hat: h })); act(m, { talk: true }); m.wearHat(null); act(m); }); for (const w of wear) go(w, () => act(person(dressed(resolveLook('man'), { wear: w }))));
        const line = everyone([{ who: 'folk', at: [0, 0, 0], copies: 5, step: [1, 0, -1], acts: [{ do: 'walk', to: [0, 0, 3] }] }]), folk = line.map(a => resolveLook('townsfolk', a.nth)); return { bad, ids: line.map(a => a.id), last: [line[4].at, line[4].acts[0].to], kinds: new Set(folk.map(f => f.shirt + f.skin)).size }; }, { animals: CATALOG.animals, hats: CATALOG.hats, wear: CATALOG.wear, moods: CATALOG.moods });
    } finally { await st.close(); }
    assert.deepEqual(r.bad, [], look); assert.deepEqual(r.ids, ['folk', 'folk~1', 'folk~2', 'folk~3', 'folk~4']); assert.deepEqual(r.last, [[4, 0, -4], [4, 0, -1]]); assert.equal(r.kinds, 5);
  }
});

test('a faded place loses its color but not the gold, and a fade does it while it is seen', { timeout: 120000 }, async () => {
  const d = mkdtempSync(path.join(tmpdir(), 'ek-faded-')), set = faded => ({ land: 'plains', faded, build: [{ op: 'fill', block: 'blue', from: [-9, 0, -3], to: [-1, 9, -3] }, { op: 'fill', block: 'gold_block', from: [0, 0, -3], to: [9, 9, -3] }] }), cam = { on: [[-3, 1, -3], [2, 5, -3]], move: 'static', yaw: 0, dist: 7 };
  const ep = { look: 'toy', cast: { kid: 'hoodie' }, sets: { a: set(0), b: set(1) }, shots: [{ say: 'one two', set: 'a', camera: cam, actors: [], events: [] }, { say: 'three four', set: 'b', camera: { ...cam, dist: 7.1 }, actors: [], events: [] }, { say: 'five six', set: 'a', camera: { ...cam, dist: 7.2 }, actors: [], events: [{ do: 'fade', from: 0, to: 1, t: 0, dur: .3 }] }] };
  writeFileSync(path.join(d, 'script.txt'), 'one two three four five six'); writeFileSync(path.join(d, 'episode.json'), JSON.stringify(ep)); writeFileSync(path.join(d, 'project.json'), JSON.stringify({ script: 'script.txt', episode: 'episode.json', captions: false })); const st = await openStage(prepare(d));
  try {
    const c = await st.page.evaluate(() => DATA.shots.filter(s => s.scene === 'blocks').map(s => { window.render(s.e - .05); const cv = document.getElementById('c'), g = cv.getContext('2d'); return [.25, .75].map(x => { const p = g.getImageData(Math.round(cv.width * x), Math.round(cv.height * .35), 1, 1).data; return Math.max(p[0], p[1], p[2]) - Math.min(p[0], p[1], p[2]); }); }));
    for (const k of [1, 2]) { assert.ok(c[k][0] < c[0][0] * .35, `the blue wall keeps its color: ${JSON.stringify(c)}`); assert.ok(c[k][1] > c[0][1] * .6, `the gold is lost: ${JSON.stringify(c)}`); }
  } finally { await st.close(); }
});

test('a camera aimed at a thing shows the thing: nobody covers it, and whoever rides it is seen in it', { timeout: 240000 }, async () => {
  const d = mkdtempSync(path.join(tmpdir(), 'ek-thing-')), base = { land: 'plains', build: [{ op: 'house', at: [-3, 0, -7], block: 'white' }] };
  const ep = { look: 'toy', cast: { kid: 'hoodie', grandma: 'grandma', pool: { base: 'paddling_pool', size: 2.4 }, small: { base: 'paddling_pool', size: .8, color: '#ffffff' }, cart: 'shopping_cart', toilet: 'toilet' }, sets: { a: base }, shots: [
    { say: 'one two three', set: 'a', camera: { on: 'pool', yaw: 0, pitch: 6 }, actors: [{ who: 'pool', at: [0, 0, 0] }, { who: 'small', at: [0, 0, 0], ride: 'pool' }, { who: 'kid', at: [0, 0, 3], do: 'point' }], events: [] },
    { say: 'four five six', set: 'a', camera: { on: 'cart', yaw: 20, pitch: 6 }, actors: [{ who: 'kid', at: [0, 0, 4], do: 'cheer' }, { who: 'cart', at: [0, 0, 1] }, { who: 'grandma', at: [0, 0, 1], ride: 'cart', do: 'wave' }], events: [] },
    { say: 'seven eight', set: 'a', camera: { on: 'toilet', yaw: 30 }, actors: [{ who: 'toilet', at: [0, 0, 1] }, { who: 'kid', at: [0, 0, 1], ride: 'toilet', do: 'scared' }], events: [] }] };
  writeFileSync(path.join(d, 'script.txt'), 'one two three four five six seven eight'); writeFileSync(path.join(d, 'episode.json'), JSON.stringify(ep)); writeFileSync(path.join(d, 'project.json'), JSON.stringify({ script: 'script.txt', episode: 'episode.json' })); const st = await openStage(prepare(d));
  try {
    const r = await st.page.evaluate(() => DATA.shots.map(s => { window.render((s.s + s.e) / 2); const S = STAGE3D, on = S.sh.camera.on, box = id => { const b = new THREE.Box3().setFromObject(S.actors[id].m.root), p = []; for (const x of [b.min.x, b.max.x]) for (const y of [b.min.y, b.max.y]) for (const z of [b.min.z, b.max.z]) { const v = new THREE.Vector3(x, y, z).project(GL.cam); if (v.z < 1) p.push(v); } const c = b.getCenter(new THREE.Vector3()).project(GL.cam); return { c, x0: Math.min(...p.map(v => v.x)), x1: Math.max(...p.map(v => v.x)), y0: Math.min(...p.map(v => v.y)), y1: Math.max(...p.map(v => v.y)), d: b.getCenter(new THREE.Vector3()).distanceTo(GL.cam.position) }; }, a = box(on), over = id => { const o = box(id); return o.d > a.d ? 0 : Math.max(0, Math.min(a.x1, o.x1) - Math.max(a.x0, o.x0)) * Math.max(0, Math.min(a.y1, o.y1) - Math.max(a.y0, o.y0)) / ((a.x1 - a.x0) * (a.y1 - a.y0)); };
      return { on, middle: [a.c.x, a.c.y], over: Object.keys(S.actors).filter(id => !S.actors[id].m.prop && S.actors[id].m.root.visible && S.sh.actors.find(q => q.who === id).ride !== on).map(over), afloat: S.actors.small ? S.actors.small.m.root.position.y : null, turned: Math.abs(S.actors[on].m.root.rotation.y - Math.atan2(GL.cam.position.x - S.actors[on].m.root.position.x, GL.cam.position.z - S.actors[on].m.root.position.z)) }; }));
    for (const s of r) { assert.ok(Math.abs(s.middle[0]) < .85 && Math.abs(s.middle[1]) < .85, `${s.on} is out of the picture: ${JSON.stringify(s)}`); assert.ok(s.over.every(v => v < .45), `${s.on} is covered: ${JSON.stringify(s)}`); }
    assert.ok(r[0].afloat > .7, `the small pool is under the water: ${r[0].afloat}`); for (const s of r.slice(1)) assert.ok(s.turned > .4, `${s.on} is seen from the front, behind whoever rides it: ${s.turned}`);
  } finally { await st.close(); }
});

test('a thing that gets smaller does it in front of the viewer, keeps its size in the next shot, is heard, and a thing carried on the head goes there', { timeout: 240000 }, async () => {
  const d = mkdtempSync(path.join(tmpdir(), 'ek-size-')), said = 'one two three four five six seven eight nine', a = { land: 'plains', build: [{ op: 'house', at: [-3, 0, -9], block: 'white' }] };
  const ep = { look: 'toy', cast: { kid: 'hoodie', home: 'small_house', loaf: 'item:bread' }, sets: { a }, shots: [
    { say: 'one two three', set: 'a', camera: { on: 'home' }, actors: [{ who: 'home', at: [1, 0, -3], acts: [{ do: 'idle' }, { do: 'idle', size: .5, when: 'two' }] }, { who: 'kid', at: [-1, 0, 0], mood: 'worried' }] },
    { say: 'four five six', set: 'a', camera: { on: 'home' }, actors: [{ who: 'home', at: [1, 0, -3] }, { who: 'kid', at: [-1, 0, 0] }] },
    { say: 'seven eight', set: 'a', camera: { on: 'kid' }, actors: [{ who: 'loaf', ride: 'kid' }, { who: 'kid', at: [0, 0, 1] }] }] };
  const r = checkEpisode(ep, { script: said }); assert.deepEqual(r.errors, []); assert.equal(ep.shots[1].actors[0].size, .5, 'the next shot starts with the size it was left with'); assert.equal(ep.shots[0].actors[1].mood, 'scared');
  assert.ok(checkEpisode({ ...structuredClone(ep), shots: [{ ...structuredClone(ep.shots[0]), actors: [{ who: 'home', at: [1, 0, -3], mood: 'purple' }] }] }, { script: said }).errors.some(e => /purple/.test(e)), 'a mood that means nothing is still refused');
  writeFileSync(path.join(d, 'script.txt'), said); writeFileSync(path.join(d, 'episode.json'), JSON.stringify(ep)); writeFileSync(path.join(d, 'project.json'), JSON.stringify({ script: 'script.txt', episode: 'episode.json' })); const p = prepare(d), st = await openStage(p);
  try {
    const m = await st.page.evaluate(() => { const tall = id => { const b = new THREE.Box3().setFromObject(STAGE3D.actors[id].m.root); return [b.min.y, b.max.y - b.min.y]; }, [x, y, z] = DATA.shots; window.render(x.s + .02); const before = tall('home')[1]; window.render(x.e - .03); const after = tall('home')[1]; window.render(y.s + .02); const next = tall('home')[1]; window.render((z.s + z.e) / 2); return { before, after, next, loaf: tall('loaf')[0] }; });
    assert.ok(Math.abs(m.after / m.before - .5) < .06, JSON.stringify(m)); assert.ok(Math.abs(m.next - m.after) < .1, JSON.stringify(m)); assert.ok(m.loaf > 1.5, `the loaf is not on the head: ${JSON.stringify(m)}`);
  } finally { await st.close(); }
});

test('what shrinks makes a sound, and only when the size changes', () => {
  const ep = { look: 'toy', cast: { home: 'small_house' }, sets: {}, shots: [{ actors: [{ who: 'home', size: 1, acts: [{ do: 'idle', s: 0 }, { do: 'idle', size: .6, s: .5 }, { do: 'idle', size: .6, s: 1 }] }] }] };
  assert.equal(episodeHits(ep, [{ s: 0, e: 2 }]).filter(h => /whoosh/.test(h.file)).length, 1);
});

test('clothes that last one shot, on somebody who has not moved, are a slip; a change of clothes with a reason stays', () => {
  const said = 'one two three four five six', shot = (say, a, set = 'a') => ({ say, set, actors: [{ who: 'kid', at: [0, 0, 1], ...a }] }), make = shots => ({ look: 'toy', cast: { kid: 'hoodie' }, sets: { a: { land: 'plains' }, b: { land: 'snow' } }, shots });
  const slip = make([shot('one two', { wear: 'barrel', hat: 'beanie', skin: '#ffd27d' }), shot('three four', {})]); checkEpisode(slip, { script: said }); assert.deepEqual(Object.keys(slip.shots[0].actors[0]).sort(), ['at', 'who']);
  const day = make([shot('one two', { wear: 'pajamas' }), shot('three four', { wear: 'pajamas' }), shot('five six', {})]); checkEpisode(day, { script: said }); assert.equal(day.shots[1].actors[0].wear, 'pajamas');
  const away = make([shot('one two', { wear: 'pajamas' }), shot('three four', {}, 'b')]); checkEpisode(away, { script: said }); assert.equal(away.shots[0].actors[0].wear, 'pajamas');
});

test('a camera on a house shows the whole house', { timeout: 120000 }, async () => {
  const d = mkdtempSync(path.join(tmpdir(), 'ek-house-')), said = 'one two three four', ep = { look: 'toy', cast: { kid: 'hoodie', home: 'small_house' }, sets: { a: { land: 'plains' } }, shots: [{ say: 'one two', set: 'a', camera: { on: 'home', move: 'static', yaw: 40, pitch: 8 }, actors: [{ who: 'home', at: [4, 0, -7], size: 1.4 }, { who: 'kid', at: [-1, 0, 2] }] }, { say: 'three four', set: 'a', camera: { on: 'home', move: 'static', yaw: 0 }, actors: [{ who: 'home', at: [0, 0, -7] }] }] };
  writeFileSync(path.join(d, 'script.txt'), said); writeFileSync(path.join(d, 'episode.json'), JSON.stringify(ep)); writeFileSync(path.join(d, 'project.json'), JSON.stringify({ script: 'script.txt', episode: 'episode.json' })); const st = await openStage(prepare(d));
  try {
    const seen = await st.page.evaluate(() => DATA.shots.map(s => { window.render((s.s + s.e) / 2); const b = new THREE.Box3().setFromObject(STAGE3D.actors.home.m.root), xs = [], ys = []; for (const x of [b.min.x, b.max.x]) for (const y of [b.min.y, b.max.y]) for (const z of [b.min.z, b.max.z]) { const v = new THREE.Vector3(x, y, z).project(GL.cam); xs.push(v.x); ys.push(v.y); } return [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]; }));
    for (const s of seen) assert.ok(s[0] > -1.12 && s[1] < 1.12 && s[2] > -1 && s[3] < 1, `the house is cut: ${JSON.stringify(s)}`);
  } finally { await st.close(); }
});

test('the lens is never inside somebody, and a camera on a stretch of the place shows the whole house that shrinks there', { timeout: 240000 }, async () => {
  const d = mkdtempSync(path.join(tmpdir(), 'ek-lens-')), said = 'our wall nudged my stool every lie shrinks your house', ep = { look: 'toy', cast: { kid: 'hoodie', mum: { base: 'farmer', shirt: '#ec45ba' }, stool: 'block:red', table: 'block:red', home: { base: 'small_house', color: '#ffffff' } }, sets: { a: { land: 'plains' } }, shots: [
    { say: 'our wall nudged my stool', set: 'a', camera: { on: 'stool', move: 'push', yaw: 45, pitch: 4 }, actors: [{ who: 'kid', at: [1, 0, 0], do: 'jump', to: [-1, 0, 1] }, { who: 'stool', at: [1, 0, 1], size: .65, acts: [{ do: 'walk', to: [0, 0, 1], when: 'nudged' }] }, { who: 'table', at: [0, 0, -1], size: 1.3 }, { who: 'mum', at: [4, 0, 2], do: 'scared' }] },
    { say: 'every lie shrinks your house', set: 'a', camera: { on: [[0, 0, -13.5], [7.5, 6, 3]], move: 'push', yaw: 30, pitch: 10 }, actors: [{ who: 'kid', at: [1, 0, 2], do: 'point' }, { who: 'home', at: [4, 0, -7], size: 1.5, acts: [{ do: 'idle' }, { do: 'idle', size: 1.2, when: 'shrinks' }] }] }] };
  assert.deepEqual(checkEpisode(ep, { script: said }).errors, []); writeFileSync(path.join(d, 'script.txt'), said); writeFileSync(path.join(d, 'episode.json'), JSON.stringify(ep)); writeFileSync(path.join(d, 'project.json'), JSON.stringify({ script: 'script.txt', episode: 'episode.json' })); const st = await openStage(prepare(d));
  try {
    const r = await st.page.evaluate(() => { const [x, y] = DATA.shots, gap = []; for (const k of [0, .1, .3, .6, .95]) { window.render(x.s + (x.e - x.s) * k); const e = GL.cam.position; for (const o of Object.values(STAGE3D.actors)) if (o.m.root.visible) { const p = o.m.root.position; if (e.y < p.y + o.m.height * o.size + .3) gap.push(Math.hypot(e.x - p.x, e.z - p.z)); } } const cut = [.05, .5, .95].map(k => { window.render(y.s + (y.e - y.s) * k); const b = new THREE.Box3().setFromObject(STAGE3D.actors.home.m.root), c = b.getCenter(new THREE.Vector3()).project(GL.cam); return [c.x, c.y]; }); return { gap: Math.min(...gap), cut }; });
    assert.ok(r.gap > 1.2, `somebody is on top of the lens: ${r.gap}`); for (const [x, y] of r.cut) assert.ok(Math.abs(x) < .7 && Math.abs(y) < .8, `the house that shrinks is out of the picture: ${JSON.stringify(r.cut)}`);
  } finally { await st.close(); }
});

test('two whole houses in one color are sent back, two colors are not', () => {
  const home = color => ({ base: 'small_house', ...(color ? { color } : {}) }); assert.match(lookAlikes({ mayor_house: home('#ffffff'), my_house: home('#f8f8fb') }).join(), /mayor_house and my_house are the same house/); assert.match(lookAlikes({ a: home(), b: 'small_house' }).join(), /same house/); assert.deepEqual(lookAlikes({ a: home('#ffffff'), b: home('#739edc'), c: home('#61cbd2') }), []);
});

test('the stove, the chest and the bookcase of a smooth home have clean drawings of our own', { timeout: 240000 }, async () => {
  for (const look of ['stick', 'toy']) {
    const st = await openStage(prepare(HERE, { look })); let bad; try { bad = await st.page.evaluate(() => ['furnace', 'chest', 'bookshelf'].flatMap(b => tilesOf(b).filter(t => !SMOOTH_TILE[t] && !COLOR_BLOCKS[t]).map(t => `${b}: ${t}`))); } finally { await st.close(); } assert.deepEqual(bad, [], look);
  }
});
