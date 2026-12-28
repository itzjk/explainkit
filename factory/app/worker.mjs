// One video, from the message to the file, in its own process. jobs.mjs starts it, listens to it and can stop it at any moment.
// Everything it finishes is on disk at once: each answer of the brain, each file of the crew, the voice, the video. When it starts
// again it goes through the same steps and finds them done, so nothing is paid for or waited for twice.
import { copyFileSync, existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { statfs } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { totalmem } from 'node:os';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';
import { BrainError, engineFor, loadKit, shelfIn } from './brain.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url)), PARTS = ['idea', 'script', 'sets', 'shots'];
const ROOM = 700e6; // free bytes needed before drawing
const send = m => new Promise(ok => { if (process.connected) process.send(m, () => ok()); else ok(); });
const short = (s, n = 220) => { const t = String(s ?? '').replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim(); return t.length > n ? `${t.slice(0, n - 1).trimEnd()}…` : t; };
const hash = (...a) => createHash('sha256').update(a.join('\u0000')).digest('hex').slice(0, 32);
const readText = f => { try { return readFileSync(f, 'utf8'); } catch { return ''; } }, readData = f => { try { return JSON.parse(readFileSync(f, 'utf8')); } catch { return null; } };

// ---------- talking with the page ----------
let step = 'scout', waiting = new Map(), asked = 0;
const at = (name, state, says, extra = {}) => { step = name; return send({ type: 'step', step: name, state, says: short(says), ...extra }); };
const tell = (says, extra = {}) => send({ type: 'step', step, says: short(says), ...extra });
const person = question => new Promise(ok => { const n = ++asked; waiting.set(n, ok); send({ type: 'ask', ask: { ...question, n } }); });

// ---------- what each agent says ----------
const START = {
  decider: ['scout', 'Reading your change to see what has to be made again.'], scout: ['scout', 'Looking for the best story in your message.'], checker: ['checker', 'Checking every fact, one by one.'], opener: ['opener', 'Writing ten first sentences.'],
  stranger: ['stranger', 'Reading them like somebody who has never heard of this video.'], writer: ['writer', 'Writing the story.'], editor: ['editor', 'Reading it out loud and looking for the boring part.'],
  builder: ['builder', 'Building the places and dressing the people.'], director: ['director', 'Deciding what is seen in every second.'], reviewer: ['reviewer', 'Looking at one picture of every shot.'] };
const AFTER = {
  scout: d => ({ says: `The idea: ${d.title}. ${d.truth}`, title: short(d.title, 80) }),
  checker: d => { const bad = d.facts.filter(f => f.verdict === 'drop'), fixed = d.facts.filter(f => f.verdict === 'fix').length; return { says: bad.length ? `Threw out "${bad[0].claim}": ${bad[0].note || 'not sure enough'}` : fixed ? `Corrected ${fixed} and kept the rest.` : 'All of them hold.' }; },
  opener: d => ({ says: `"${d.best}" Now somebody else decides.`, openings: [...new Set([...(d.openings || []), d.best])].filter(x => typeof x === 'string').slice(0, 12).map(t => ({ text: short(t, 160), kept: null })) }),
  stranger: d => ({ says: d.top[0].why || 'I would stop at this one.', chosen: d.top[0].n }),
  editor: d => ({ says: d.ready || !d.problems.length ? 'Nothing to cut. It is ready to be read out loud.' : `"${d.problems[0].line || 'The whole story'}": ${d.problems[0].why}` }),
  builder: d => ({ says: `Built ${Object.keys(d.sets).join(', ')}. In it: ${Object.keys(d.cast || {}).slice(0, 5).join(', ') || 'nobody'}.`.replaceAll('_', ' ') }),
  director: d => ({ says: `${d.shots.length} shots planned.` }),
  reviewer: d => ({ says: d.problems.length ? `Shot ${d.problems[0].shot ?? '?'}: ${d.problems[0].what}` : 'I would not change anything.', complaints: d.problems.slice(0, 8).map(p => short(`${p.shot != null ? `Shot ${p.shot}: ` : ''}${p.what}`)) }),
};

// The crew's engine with a memory: when the work starts again, each question gets the answer that is already on disk. A question that
// is repeated inside one run counts apart, because asking twice is how a bad answer gets another chance.
// `add` puts the person's change in the question, `ready` answers without asking anybody.
function remembering(ai, kit, folder, { add = () => '', ready = () => null }) {
  mkdirSync(folder, { recursive: true }); let trail = [], fresh = true; const turns = new Map();
  const ask = async (prompt, o = {}) => {
    const agent = o.agent || 'crew', [where, says] = START[agent] || ['scout', 'Thinking.'], again = /A program checked it and found this:\n([\s\S]*?)\n\nAnswer again/.exec(prompt);
    const first = again && again[1].split('\n').map(l => l.replace(/^- /, '')).filter(Boolean)[0];
    const done = ready(agent), question = done ? prompt : prompt + add(agent), name = hash(agent, question), turn = (turns.get(name) || 0) + 1, file = path.join(folder, `${name}-${turn}.txt`); turns.set(name, turn);
    // what was already said is not said again: the page only hears what is new
    let text = done ?? (existsSync(file) ? readFileSync(file, 'utf8') : null); fresh = text === null;
    if (fresh) { await at(where, agent === 'reviewer' ? 'drawing' : 'thinking', first ? `Once more: ${first}` : says); text = await ai.ask(question, o); writeFileSync(`${file}.part`, text); renameSync(`${file}.part`, file); }
    if (trail[0]?.agent !== agent) trail = []; trail.push({ agent, file }); if (!fresh) return text;
    try { const v = agent === 'writer' ? null : kit.readJson(text), after = agent === 'writer' ? { says: text } : AFTER[agent]?.(v); if (after) { const { says: line, ...more } = after; await tell(line, more); } } catch { /* a badly written answer: the crew sends it back */ }
    return text;
  };
  // an agent that failed every try must not be given its own bad answers again
  return { ...ai, ask, repeating: () => !fresh, forget: () => trail.forEach(t => rmSync(t.file, { force: true })) };
}

// ---------- a change ----------
const decide = (job, kit, before) => {
  const idea = before('idea.json') || {}, sets = before('sets.json') || {};
  return `A small crew made a short cartoon video from a message. The person watched it and wants a change. Decide which part has to be made again.
The parts, in order. Everything after the chosen part is made again too, so choose the LAST one that is enough:
- "idea": another story, another rule, another subject.
- "script": the words that are spoken: a joke, the ending, a sentence, the length, how somebody talks.
- "sets": the places and the people: a color, clothes, a house, the hour, the weather, a person who is missing.
- "shots": only what is seen and when: the camera, who stands where, what they do, what breaks, something too small or too fast.

The first message: ${JSON.stringify(job.text)}
Title: ${JSON.stringify(idea.title || '')}
The words of the video: ${JSON.stringify(readText(before.path('script.txt')).trim())}
Places: ${Object.keys(sets.sets || {}).join(', ')}. People: ${Object.keys(sets.cast || {}).join(', ')}.
Looks that exist: ${kit.LOOKS.join(', ')}. This one is "${job.look}".

What the person says now: ${JSON.stringify(job.work.change)}

Answer with JSON only: { "part": "idea | script | sets | shots", "opening": (true only if the first sentence has to be another one), "look": (the name of another look if they ask for one, or null), "seconds": (another length if they ask for one, or null), "says": "one short sentence to the person: what you will change" }`;
};
function changed(job, kit, before) {
  const { redo, change, opening } = job.work; if (!redo || !change) return {};
  const said = `\n\nTHE PERSON WHO ASKED FOR THIS VIDEO WATCHED IT AND WANTS A CHANGE: ${JSON.stringify(change)}\nIt counts more than your own taste. `, idea = before('idea.json') || {}, chosen = readData(before.path('.crew', 'opening.json')) || {}, script = readText(before.path('script.txt')).trim();
  const old = {
    idea: () => `The story they watched was "${idea.title}": ${idea.truth} Find the story they are asking for now.`,
    script: () => `The words they heard:\n${script}\nChange what they ask for and keep the rest, word for word where you can.`,
    sets: () => `What was built:\n${JSON.stringify(before('sets.json') || {})}\nChange what they ask for and keep every name and everything else as it is.`,
    shots: () => `The shots they watched:\n${JSON.stringify({ shots: before('episode.json')?.shots })}\nChange what they ask for and leave the other shots exactly as they are.` };
  const makes = { scout: 'idea', writer: 'script', builder: 'sets', director: 'shots' };
  return {
    add: agent => (makes[agent] === redo ? said + old[redo]() : ['writer', 'builder', 'director', 'opener'].includes(agent) ? `${said}Do it if it is about your part.` : ''),
    // when the first sentence stays, nobody has to look for another one
    ready: agent => { const line = chosen.chosen || chosen.best; if (redo !== 'script' || opening || !line) return null; return agent === 'opener' ? JSON.stringify({ moment: chosen.moment || '', openings: [line], best: line, second: chosen.second || '' }) : agent === 'stranger' ? '{"top":[{"n":1,"about":"","why":"The first sentence stays."}]}' : null; },
  };
}

// ---------- the work ----------
async function make({ job, dir, home, kit: kitDir, settings }) {
  const f = (...n) => path.join(dir, ...n), save = async patch => { Object.assign(job.work, patch); await send({ type: 'work', work: patch }); };
  step = job.step || step; // going on: the page stays where it was until there is news
  const phase = p => job.work.phase === p, answers = f('.work', 'answers'); mkdirSync(answers, { recursive: true });
  const kit = { ...await loadKit(kitDir), LOOKS: (await import(pathToFileURL(path.join(kitDir, 'src', 'blocks.mjs')).href)).CATALOG.looks };
  const use = async file => import(pathToFileURL(path.join(kitDir, 'src', file)).href);
  const enough = async () => { const s = await statfs(dir); if (s.bavail * s.bsize < ROOM) throw Object.assign(new Error('no room'), { code: 'ENOSPC' }); };
  await enough();
  // a slow local model: the person sees that it is alive
  let told = 0; const words = t => { if (Date.now() - told < 4000) return; told = Date.now(); const n = t.split(/\s+/).length; if (n > 3) tell(`${START[step]?.[1] || 'Thinking.'} ${n} words so far.`, { quiet: true }); };
  const brain = () => engineFor(settings, { kit, person, file: path.join(home, 'brain-usage.json'), look: job.look, seconds: job.seconds, shelf: shelfIn(f('.work', 'paste.json')), onWords: words });
  // the version the person watched stays apart while a change is being made
  const before = n => readData(before.path(n)); before.path = (...n) => (existsSync(f('.work', 'before')) ? f('.work', 'before', ...n) : f(...n));

  if (phase('decide')) {
    await at('scout', 'thinking', START.decider[1]); let d = null; const ai = remembering(await brain(), kit, answers, {});
    for (let k = 0, q = decide(job, kit, before); k < 3 && !d; k++) { const t = await ai.ask(q + (k ? `\n(Try ${k + 1}: only the JSON object.)` : ''), { json: true, agent: 'decider' }); try { const v = kit.readJson(t); if (PARTS.includes(v.part)) d = v; } catch { /* ask again */ } }
    d ??= { part: 'script', opening: false }; // nobody understood it: the words are the safest thing to make again
    let part = PARTS.indexOf(d.part); const look = kit.LOOKS.includes(d.look) && d.look !== job.look ? d.look : null, seconds = Number.isFinite(d.seconds) && d.seconds >= 15 && d.seconds <= 180 && Math.abs(d.seconds - job.seconds) > 2 ? Math.round(d.seconds) : null;
    if (look) part = Math.min(part, 2); if (seconds) part = Math.min(part, 1);
    if (look) job.look = look; if (seconds) job.seconds = seconds;
    await tell(d.says || 'I know what to change.', { look: job.look, seconds: job.seconds }); await save({ phase: 'crew', redo: PARTS[part], opening: d.opening === true });
  }

  if (phase('crew')) {
    // a first video that was cut in the middle of the review is reviewed again
    if (!job.work.redo) rmSync(f('.crew', 'reviewed.json'), { force: true });
    const { reviewSheet } = await use('review.mjs'), ai = remembering(await brain(), kit, answers, changed(job, kit, before));
    const render = async d => { await enough(); await at('reviewer', 'drawing', 'Drawing one picture of every shot to look at it.'); return reviewSheet(d); };
    const log = line => { const t = line.trim(); let m; console.log(t); if (ai.repeating()) return; if ((m = /^opening: (.*)$/.exec(t))) tell(`Starts like this: "${m[1]}"`, { kept: m[1] }); else if (/^the facts of "/.test(t)) tell(`${t[0].toUpperCase()}${t.slice(1)} Looking for another one.`); else if ((m = /^review (\d): (\d+) problem/.exec(t))) tell(m[1] === '3' ? `The last look still found ${m[2]} thing${m[2] === '1' ? '' : 's'}. Watch it before you post.` : `${m[2]} thing${m[2] === '1' ? '' : 's'} to film again.`); };
    try { await kit.crew(dir, { topic: job.text, using: ai, seconds: job.seconds, look: job.look, language: 'en', redo: job.work.redo || null, log, render }); }
    catch (e) { if (/could not get it right|ideas failed their fact check/.test(e.message)) ai.forget(); throw e; }
    await save({ phase: 'voice', redo: null });
  }
  const idea = readData(f('idea.json')) || {}; await tell('The story is ready.', { title: short(idea.title, 80), facts: (Array.isArray(idea.facts) ? idea.facts : []).map(x => short(x, 300)).slice(0, 12), quiet: true });

  if (phase('voice')) {
    const mark = hash(readText(f('script.txt')), String(settings.voice || ''));
    if (job.work.voiced !== mark || !existsSync(f('narration.wav')) || !existsSync(f('out', 'words.json'))) {
      await at('voice', 'drawing', 'Reading it out loud.'); const voice = await import('./voice.mjs');
      if (!await voice.ready()) await voice.prepare(p => tell(p?.says || 'Getting the voice, only this once.', { progress: Math.min(1, (Number(p?.percent) || 0) / 100), quiet: true }));
      mkdirSync(f('out'), { recursive: true }); rmSync(f('out', 'words.json'), { force: true });
      const r = await voice.speak(f('script.txt'), f('narration.wav'), { ...(settings.voice ? { voice: settings.voice } : {}), onProgress: p => tell('Reading it out loud.', { progress: Math.min(1, (Number(p?.percent) || 0) / 100), quiet: true }) }), align = await use('align.mjs');
      const said = Array.isArray(r?.words) && r.words.length ? r.words : align.estimateWords(align.scriptText(readFileSync(f('script.txt'), 'utf8')), { audio: f('narration.wav') });
      align.writeWords(f('out', 'words.json'), said); await save({ voiced: mark });
    }
    await save({ phase: 'build' });
  }

  if (phase('build')) {
    await enough(); await at('render', 'drawing', 'Drawing the first pictures.', { progress: 0 });
    const { prepare } = await use('project.mjs'), { mix } = await use('mix.mjs'), { video } = await use('render.mjs'), { run } = await use('util.mjs'), out = f('out'), d = prepare(dir);
    const sound = mix(dir, { voice: d.cfg.audioFile, total: d.fin, words: d.words, hits: d.hits }), memory = totalmem() / 2 ** 30;
    const log = line => { console.log(line); const m = /^frame (\d+)\/(\d+)/.exec(line); if (m) tell(`Picture ${Number(m[1]).toLocaleString('en-US')} of ${Number(m[2]).toLocaleString('en-US')}.`, { progress: Math.min(1, m[1] / m[2]), quiet: true }); };
    const r = await video(d, out, { audio: sound.file, jobs: memory < 9 ? 1 : memory < 17 ? 2 : null, log });
    run('ffmpeg', ['-v', 'error', '-y', '-ss', '1', '-i', r.file, '-frames:v', '1', '-vf', 'scale=540:-2', '-q:v', '4', f('.work', 'cover.jpg')]);
    if (existsSync(f('video.mp4'))) renameSync(f('video.mp4'), f('video-before.mp4'));
    renameSync(r.file, f('video.mp4')); if (existsSync(f('.work', 'cover.jpg'))) renameSync(f('.work', 'cover.jpg'), f('cover.jpg'));
    for (const n of ['review', 'review.jpg']) rmSync(path.join(out, n), { recursive: true, force: true });
    await save({ phase: 'done', change: null, redo: null });
  }
  rmSync(f('.work', 'before'), { recursive: true, force: true });
  await send({ type: 'done', title: short(idea.title, 80) });
}

// ---------- a pretend job, for building and testing the page ----------
const PRETEND = [
  ['scout', 'thinking', 'The idea: The town where yawning is illegal. Nobody has slept in nine years.', { title: 'The town where yawning is illegal' }], ['checker', 'thinking', 'Threw out "a yawn lasts 6 seconds": it depends on the person.', { facts: ['In the story, whoever yawns pays one coin.', 'In the story, Benny cannot stop yawning.', 'Yawning is contagious between people, and between people and dogs.'] }],
  ['opener', 'thinking', '"In this town, one yawn costs a coin." Now somebody else decides.', { openings: ['Yawning is not allowed here.', 'In this town, one yawn costs a coin.', 'I yawned at 8 a.m. and lost my house.'].map(text => ({ text, kept: null })) }], ['stranger', 'thinking', 'I yawned at 8 a.m. and lost my house? I am staying.', { chosen: 3 }],
  ['writer', 'thinking', 'I yawned at 8 a.m. and lost my house. Here, one yawn costs a coin. My neighbor holds his mouth with both hands.'], ['editor', 'thinking', '"Everybody is tired": show it, do not say it.'], ['builder', 'thinking', 'Built main street, bakery, my roof. In it: kid, baker, guard.'], ['director', 'thinking', '18 shots planned.'],
  ['reviewer', 'drawing', 'Shot 4: the baker is hidden behind the door.', { complaints: ['Shot 4: the baker is hidden behind the door.', 'Shot 11: too dark to see who yawns.'] }], ['voice', 'drawing', 'Reading it out loud.'], ['render', 'drawing', 'Drawing the first pictures.', { progress: 0 }]];
async function pretend({ job, dir, pretendSeconds = 20 }) {
  const wait = ms => new Promise(r => { setTimeout(r, ms); }), slice = pretendSeconds * 1000 / (PRETEND.length + 3), tag = t => job.text.includes(t) && !job.work.happened, from = job.work.pretend || 0;
  const trouble = { '#quota': new BrainError('quota', "Today's free answers are used up. More come in a moment.", { retryAt: Date.now() + slice * 9 }), '#offline': new BrainError('offline', 'There is no internet right now.'), '#disk': Object.assign(new Error('x'), { code: 'ENOSPC' }), '#fail': new Error('writer could not get it right in 4 tries') };
  for (let i = from; i < PRETEND.length; i++) {
    const [name, state, says, extra] = PRETEND[i]; await at(name, state, START[name]?.[1] ?? says, name === 'render' ? extra : {}); await wait(slice * .6);
    if (i === 4) for (const [t, e] of Object.entries(trouble)) if (tag(t)) { await send({ type: 'work', work: { happened: true } }); throw e; }
    if (i === 6 && tag('#paste')) { await send({ type: 'work', work: { happened: true } }); await person({ title: 'The places and the people', prompt: 'This is a pretend question. Paste any text as the answer.', note: 'Open a new chat, paste this text, wait for the whole answer, copy it and paste it here.' }); }
    await tell(says, extra); if (extra?.chosen) await tell(says, { chosen: extra.chosen, quiet: true }); await wait(slice * .4); await send({ type: 'work', work: { pretend: i + 1 } }); job.work.pretend = i + 1;
  }
  for (let k = 1; k <= 9; k++) { await wait(slice / 3); await tell(`Picture ${k * 40} of 360.`, { progress: k / 9, quiet: true }); }
  for (const [a, b] of [['video.mp4', 'video.mp4'], ['cover.jpg', 'cover.jpg']]) { copyFileSync(path.join(HERE, 'sample', a), path.join(dir, `${b}.part`)); renameSync(path.join(dir, `${b}.part`), path.join(dir, b)); }
  await send({ type: 'work', work: { phase: 'done', pretend: 0, change: null, redo: null } }); await send({ type: 'done', title: 'The town where yawning is illegal' });
}

// ---------- when something goes wrong ----------
const NAMES = { scout: 'scout', checker: 'fact checker', opener: 'opener', stranger: 'stranger', writer: 'writer', editor: 'editor', builder: 'builder', director: 'director', reviewer: 'reviewer' };
export function explain(e, now = Date.now()) {
  const t = String(e?.message || e), first = t.split('\n')[0]; let m;
  if (e instanceof BrainError) return { kind: e.kind, says: e.says, retryAt: e.retryAt || (e.kind === 'offline' ? now + 60000 : null), detail: e.detail };
  if (e?.code === 'ENOSPC' || /ENOSPC|no space left|disk (is |almost )?full|make some room/i.test(t)) return { kind: 'disk', says: 'The disk of this computer is full. Free about 1 GB.', retryAt: now + 60000, detail: first };
  if ((m = /^(\w+) could not get it right/.exec(t))) return { kind: 'answer', says: `The ${NAMES[m[1]] || 'crew'} tried 4 times and it was never good enough. Press Continue to try again.`, detail: t.slice(0, 1200) };
  if (/ideas failed their fact check/.test(t)) return { kind: 'answer', says: 'Three stories in a row did not pass the fact check. Say your idea in another way, or press Continue to try again.', detail: first };
  if (/Chromium is not installed|playwright is not installed|was not found on your PATH|Executable doesn't exist|Cannot find (module|package)/i.test(t)) return { kind: 'install', says: 'A piece of the program is missing. Paste the install line again: your videos stay where they are.', detail: first };
  if (/ENOTFOUND|EAI_AGAIN|ENETUNREACH|fetch failed|no internet|getaddrinfo|check the internet|when the internet is back/i.test(t + (e?.cause?.code || ''))) return { kind: 'offline', says: 'There is no internet right now.', retryAt: now + 60000, detail: first };
  if (e?.says) return { kind: 'other', says: short(e.says), detail: first }; // the voice and the updater write for people too
  return { kind: 'other', says: `Something broke while ${{ voice: 'reading it out loud', render: 'drawing the video', reviewer: 'looking at the pictures' }[step] || 'making the story'}. Press Continue to try again from there.`, detail: t.slice(0, 1200) };
}

if (process.send && process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  process.on('disconnect', () => process.exit(0)); // the program closed: nobody is listening any more
  for (const s of ['SIGTERM', 'SIGINT']) process.on(s, () => process.exit(143)); // leaving this way also closes the drawing browser
  process.on('message', async m => {
    if (m?.type === 'answer') { waiting.get(m.n)?.(String(m.text)); waiting.delete(m.n); return; }
    if (m?.type !== 'start') return;
    try { await (m.fake ? pretend(m) : make(m)); process.exitCode = 0; }
    catch (e) {
      console.error(`${step}: ${e?.stack || e}`); let why = e;
      // a program that ran out of disk only says that it failed: look at the disk itself
      if (!m.fake) try { const s = await statfs(m.dir); if (s.bavail * s.bsize < 150e6) why = Object.assign(new Error('no room'), { code: 'ENOSPC' }); } catch { /* the first reason stays */ }
      await send({ type: 'failed', step, ...explain(why) });
    }
    process.exit(0);
  });
}
