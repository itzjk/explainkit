// The crew: small agents that only know how to make block-world explainers. Each one gets a prompt from agents/, answers with
// text or JSON, and a plain-code check decides whether the answer is good enough or goes back with the list of mistakes.
// They work with whatever model you have. A model's answer is only ever read as data: nothing it writes is executed.
import { spawn } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { wildSets, world, isLoud, malformed, CATALOG, checkEpisode, directionNotes, lookAlikes } from './blocks.mjs';
import { TUNES } from './music.mjs';
import { estimateWords, scriptText, writeWords, readWords, whisperWords, timeScript } from './align.mjs';
import { findWhisperModel } from './whisper-model.mjs';
import { findOnPath, norm, run } from './util.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const HOST = () => (process.env.OLLAMA_HOST ? (/^http/.test(process.env.OLLAMA_HOST) ? process.env.OLLAMA_HOST : `http://${process.env.OLLAMA_HOST}`) : 'http://127.0.0.1:11434');

// ---------- engines ----------
// ask(prompt, { image }) -> the model's text. Command-line agents run in an empty folder, read-only where they offer it.
function command(bin, args, { shell = false, minutes = 12, out = null } = {}) {
  return async (prompt, opt = {}) => {
    const cwd = mkdtempSync(path.join(tmpdir(), 'explainkit-crew-')), file = out && path.join(cwd, 'answer.txt');
    try {
      const list = shell ? [] : args({ file, ...opt }), p = shell ? spawn(bin, { cwd, shell: true, stdio: ['pipe', 'pipe', 'pipe'] }) : spawn(bin, list, { cwd, stdio: ['pipe', 'pipe', 'pipe'] });
      let so = '', se = ''; p.stdout.on('data', d => { so += d; }); p.stderr.on('data', d => { se = (se + d).slice(-4000); }); p.stdin.on('error', () => {}); p.stdin.end(prompt);
      const timer = setTimeout(() => p.kill('SIGTERM'), minutes * 60000), code = await new Promise((res, rej) => { p.on('error', rej); p.on('close', res); }); clearTimeout(timer);
      const text = file && existsSync(file) ? readFileSync(file, 'utf8') : so; if (code !== 0 && !text.trim()) throw new Error(`${path.basename(String(bin).split(' ')[0])} stopped with code ${code}: ${(se.match(/^error:.*$/im) || [se.trim().split('\n').slice(-3).join(' ')])[0]}`); return text;
    } finally { rmSync(cwd, { recursive: true, force: true }); }
  };
}
async function ollama(model, prompt, { json } = {}) {
  let r; try { r = await fetch(`${HOST()}/api/generate`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ model, prompt, stream: false, ...(json ? { format: 'json' } : {}), options: { num_ctx: 24576, temperature: .7 } }) }); } catch { throw new Error(`Ollama does not answer at ${HOST()}. Is it running?`); }
  const d = await r.json().catch(() => ({})); if (!r.ok) throw new Error(`Ollama: ${d.error || r.status}`); return d.response;
}
export function engine(name, { model = null } = {}) {
  const need = b => { if (!findOnPath(b)) throw new Error(`"${b}" is not installed or not on your PATH. Other engines: --with ollama:<model>, or --with "any command that reads a prompt and prints an answer"`); return b; };
  if (name === 'codex') need('codex');
  // flags differ between versions of the command: use the ones this version prints in its help
  const flags = name === 'codex' ? run('codex', ['exec', '--help']).stdout || '' : '', web = flags.includes('--web-search') ? ['--web-search', 'live'] : ['-c', 'web_search="live"'], think = flags.includes('--effort') ? ['--effort', 'medium'] : ['-c', 'model_reasoning_effort="medium"'];
  if (name === 'codex') return { name, eyes: true, search: true, ask: command(need('codex'), ({ file, image }) => ['exec', '--skip-git-repo-check', '--ephemeral', '--ignore-user-config', ...(image ? ['-i', image] : []), '-s', 'read-only', ...web, ...think, ...(model ? ['-m', model] : []), '-o', file, '-'], { out: true }) };
  if (name === 'claude') return { name, eyes: false, search: false, ask: command(need('claude'), () => ['-p', '--output-format', 'text', ...(model ? ['--model', model] : [])]) };
  if (name === 'gemini') return { name, eyes: false, search: false, ask: command(need('gemini'), () => [...(model ? ['-m', model] : []), '-p', 'Follow the instructions above.']) };
  if (name.startsWith('ollama:')) return { name, eyes: false, search: false, ask: (p, o) => ollama(name.slice(7), p, o) };
  return { name, eyes: false, search: false, ask: command(name, null, { shell: true }) };
}
export function pickEngine() { for (const b of ['codex', 'claude', 'gemini']) if (findOnPath(b)) return b; throw new Error('no model found. Use --with codex, claude, gemini, ollama:<model>, or --with "your command"'); }

// ---------- reading answers ----------
// the largest JSON object in a text: models like to add a sentence or a code fence around it
export function readJson(text) {
  const s = String(text).replace(/^\uFEFF/, ''); let best = null;
  for (let i = s.indexOf('{'); i >= 0; i = s.indexOf('{', i + 1)) { let d = 0, q = false; for (let k = i; k < s.length; k++) { const c = s[k]; if (q) { if (c === '\\') k++; else if (c === '"') q = false; } else if (c === '"') q = true; else if (c === '{' || c === '[') d++; else if (c === '}' || c === ']') { if (!--d) { try { const v = JSON.parse(s.slice(i, k + 1).replace(/,\s*([}\]])/g, '$1')); if (!best || k - i > best.n) best = { v, n: k - i }; } catch { /* try the next brace */ } break; } } } if (best && best.n > s.length / 2) break; }
  if (!best) throw new Error('the answer has no valid JSON object'); return best.v;
}
export const reference = () => Object.entries(CATALOG).reduce((t, [k, v]) => t.replaceAll(`{{${k}}}`, v.join(', ')), readFileSync(path.join(ROOT, 'docs', 'blocks.md'), 'utf8'));
export function prompt(agent, vars) { return readFileSync(path.join(ROOT, 'agents', `${agent}.md`), 'utf8').replace(/\{\{(\w+)\}\}/g, (m, k) => { if (vars[k] == null) throw new Error(`agents/${agent}.md needs {{${k}}}`); return typeof vars[k] === 'string' ? vars[k] : JSON.stringify(vars[k], null, 1); }); }

// a look can change how an agent works: agents/looks/<look>.md has a "## agent" section for each one that needs it
export function lookNotes(agent, look) { const file = look && path.join(ROOT, 'agents', 'looks', `${look}.md`); if (!file || !existsSync(file)) return ''; const m = readFileSync(file, 'utf8').split(/^## /m).find(s => s.startsWith(agent + '\n')); return m ? `\n\n${m.slice(agent.length + 1).trim()}\n` : ''; }

// ---------- checks: what plain code can judge ----------
// a list of objects that have these texts, or what is wrong with it: what an agent gives is read later without asking again
function listOf(name, v, keys = [], least = 0) {
  if (!Array.isArray(v)) return [`"${name}" must be a list [ ... ]`]; const e = v.length < least ? [`"${name}" needs ${least} or more`] : []; v.forEach((x, i) => { if (x === null || typeof x !== 'object' || Array.isArray(x)) e.push(`${name}[${i}] must be an object { ${keys.map(k => `"${k}": "..."`).join(', ')} }`); else for (const k of keys) if (typeof x[k] !== 'string' || !x[k].trim()) e.push(`${name}[${i}] needs "${k}", in quotes`); }); return e;
}
export function checkIdea(d) { const e = [], s = (k, n) => { if (typeof d[k] !== 'string' || !d[k].trim()) e.push(`"${k}" is missing`); else if (n && d[k].length > n) e.push(`"${k}" is longer than ${n} characters`); }; s('title', 60); s('truth'); s('hook'); s('ending'); if (!Array.isArray(d.beats) || d.beats.length < 3) e.push('"beats" needs 3 steps or more'); if (!Array.isArray(d.facts) || d.facts.length < 3) e.push('"facts" needs 3 claims or more'); else e.push(...listOf('facts', d.facts, ['claim'])); if (d.mood && !TUNES.includes(d.mood)) e.push(`"mood" must be one of ${TUNES.join(', ')}`); const n = String(d.hook || '').split(/\s+/).length; if (n > 15) e.push(`the hook has ${n} words: 13 at most`); return e; }
const OPENERS = /^(hey|hi|hello|welcome|did you know|in this video|today|let's|have you ever|hola|bienvenid|sab[ií]as que|en este video|hoy)\b/i;
export function checkScript(t, { minWords, maxWords, firstMax = 15 }) {
  if (!t.trim()) return ['the answer is empty: write the spoken words']; const e = [], n = t.split(/\s+/).filter(Boolean).length, se = t.split(/(?<=[.!?…])\s+/).map(s => s.trim()).filter(Boolean), len = s => s.split(/\s+/).length;
  if (n < minWords || n > maxWords) e.push(`it has ${n} words: ${n < minWords ? `add at least ${minWords - n}` : `cut at least ${n - maxWords}`} (between ${minWords} and ${maxWords})`); if (len(se[0]) > firstMax) e.push(`the first sentence has ${len(se[0])} words: 13 at most`); if (OPENERS.test(se[0])) e.push(`the first sentence starts like an introduction ("${se[0].split(' ').slice(0, 4).join(' ')}"): start with the surprise`);
  se.filter(s => len(s) > 24).slice(0, 3).forEach(s => e.push(`too long to say in one breath (${len(s)} words): "${s.slice(0, 60)}..."`)); const w = s => s.toLowerCase().replace(/[^\p{L}\s']/gu, '').trim().split(/\s+/)[0]; for (let i = 2; i < se.length; i++) if (w(se[i]) === w(se[i - 1]) && w(se[i]) === w(se[i - 2])) { e.push(`three sentences in a row start with "${w(se[i])}"`); break; }
  if (/[*#_`[\]]|^\s*(title|hook|narrator|scene)\s*:/im.test(t)) e.push('it has formatting or headings: only the spoken words'); if (/\b(minecraft|mojang|roblox|creeper|enderman)\b/i.test(t)) e.push('it names a game, a company or one of its characters: use a plain word'); return e;
}
// how long each shot really lasts, from the times of the voice: "say" finds the word where it starts
export function shotSeconds(ep, words) {
  const tok = [], owner = []; words.forEach((w, i) => norm(w.text).split(' ').filter(Boolean).forEach(t => { tok.push(t); owner.push(i); })); let from = 0;
  const at = (ep.shots || []).map(s => { const q = norm(String(s.say || '')).split(' ').filter(Boolean); for (let i = from; q.length && i <= tok.length - q.length; i++) if (q.every((x, k) => tok[i + k] === x)) { from = i + 1; return words[owner[i]].start; } return null; });
  return at.map((t, i) => (t == null || (i + 1 < at.length && at[i + 1] == null) ? null : (at[i + 1] ?? words.at(-1).end + .4) - t));
}
export function checkShots(ep, { script, minShots, maxShots, words = null }) {
  const { errors, warnings } = checkEpisode(ep, { script }), sh = Array.isArray(ep.shots) ? ep.shots : [], e = [...errors]; if (sh.length < minShots || sh.length > maxShots) e.push(`there are ${sh.length} shots: ${minShots} to ${maxShots} are needed`);
  if (!errors.length) e.push(...directionNotes(ep));
  if (!errors.length) { const quiet = sh.filter(s => !(s.events || []).length).length; if (quiet > sh.length * .3 && (!isLoud(ep.look) || ep.look === 'wild')) e.push(`${quiet} of ${sh.length} shots have no event: show what the phrase says`); const first = String(sh[0].say).toLowerCase().split(/\s+/)[0].replace(/\W/g, ''), start = script.toLowerCase().split(/\s+/)[0].replace(/\W/g, ''); if (first !== start) e.push(`the first shot must start with the first words of the script ("${script.split(/\s+/).slice(0, 3).join(' ')}")`); let run = 1; for (let i = 1; i < sh.length; i++) { const k = s => JSON.stringify([s.set, s.camera?.on, s.camera?.yaw, s.camera?.move]); run = k(sh[i]) === k(sh[i - 1]) ? run + 1 : 1; if (run === 2) e.push(`shots ${i - 1} and ${i} have the same camera: change the subject, the side or the move`); } }
  // one shot of daylight in the middle of a night is a mistake of the cut, not a change of place
  if (!errors.length) { const time = s => ep.sets?.[s.set]?.time || 'day'; sh.forEach((s, i) => { const a = sh[i - 1], b = sh[i + 1]; if (a && b && a.set === b.set && a.set !== s.set && (time(a) === 'night') !== (time(s) === 'night') && ![a, s].some(q => ['cave', 'ember', 'moon'].includes(ep.sets?.[q.set]?.land))) e.push(`shot ${i} ("${String(s.say).slice(0, 40)}") leaves "${a.set}" (${time(a)}) for one shot of "${s.set}" (${time(s)}) and comes back: stay in the scene and change who is seen, the size or the side`); }); }
  // a recorded voice says exactly how long every picture stays
  if (!errors.length && words) { const top = isLoud(ep.look) ? 3.3 : 5.5; shotSeconds(ep, words).forEach((d, i) => { if (d == null) return; const say = String(sh[i].say).split(/\s+/).slice(0, 5).join(' '); if (d > top) e.push(`shot ${i} ("${say}") stays ${d.toFixed(1)} seconds on the screen with the recorded voice: ${top} at most. Cut to another framing at a later phrase of the same sentence`); else if (d < .55) e.push(`shot ${i} ("${say}") stays only ${d.toFixed(1)} seconds: join it with the one next to it`); }); }
  return { errors: e, warnings };
}

// ---------- a script or a voice that already exists ----------
// The crew starts at the sets. The text is copied word for word, the recording is never touched, and the times come from it.
export function given(dir, { script = null, audio = null, log = console.log } = {}) {
  const f = n => path.join(dir, n), json = n => JSON.parse(readFileSync(f(n), 'utf8')), write = (n, d) => writeFileSync(f(n), JSON.stringify(d, null, 1) + '\n'); mkdirSync(f('out'), { recursive: true });
  for (const [what, p] of [['--script', script], ['--audio', audio]]) if (p && !existsSync(p)) throw new Error(`${what}: ${p} does not exist`);
  if (script) { const text = readFileSync(script, 'utf8'), was = existsSync(f('script.txt')) ? readFileSync(f('script.txt'), 'utf8') : null; if (!scriptText(text)) throw new Error(`${script} has no words`); if (was !== text) { writeFileSync(f('script.txt'), text); if (was != null) rmSync(f('out/words.json'), { force: true }); } }
  if (!existsSync(f('script.txt'))) throw new Error('--audio needs the text that is spoken too: add --script text.txt'); const text = scriptText(readFileSync(f('script.txt'), 'utf8'));
  if (!existsSync(f('idea.json'))) write('idea.json', { title: text.split(/(?<=[.!?…])\s+/)[0].slice(0, 60), given: true, facts: [] });
  if (!audio) return; const name = `narration${path.extname(audio).toLowerCase() || '.wav'}`, to = f(name); if (path.resolve(audio) !== path.resolve(to)) { if (!existsSync(to) || !readFileSync(to).equals(readFileSync(audio))) { copyFileSync(audio, to); rmSync(f('out/words.json'), { force: true }); } }
  if (existsSync(f('project.json'))) { const p = json('project.json'); if (p.audio !== name) write('project.json', { ...p, audio: name }); }
  if (existsSync(f('out/words.json'))) return; const model = findOnPath('whisper-cli') && findWhisperModel(), lang = existsSync(f('project.json')) ? json('project.json').language : undefined;
  const words = model ? timeScript(whisperWords(to, { model, language: lang }), text) : estimateWords(text, { audio: to }); writeWords(f('out/words.json'), words); log(`voice: ${words.length} words, ${words.at(-1).end.toFixed(1)} s${model ? '' : ' (estimated times: for exact ones run "explainkit align --engine whisper" first)'}`);
}

// ---------- the work ----------
export async function crew(dir, { topic = null, using, model = null, language = 'en', seconds = 55, rounds = 4, redo = null, avoid = [], look = null, looks = 3, log = console.log, render = null, script: text = null, audio = null, brief = null, pause = 15000 } = {}) {
  const ai = typeof using === 'object' ? using : engine(using || pickEngine(), { model }), f = n => path.join(dir, n), has = n => existsSync(f(n)), save = (n, s) => writeFileSync(f(n), typeof s === 'string' ? s : JSON.stringify(s, null, 1) + '\n'), load = n => JSON.parse(readFileSync(f(n), 'utf8'));
  mkdirSync(f('.crew'), { recursive: true }); const steps = ['idea', 'script', 'sets', 'shots', 'review'], from = redo ? steps.indexOf(redo) : 99; if (redo && from < 0) throw new Error(`--redo takes one of: ${steps.join(', ')}`); const done = (step, file) => has(file) && steps.indexOf(step) < from; let calls = 0;
  // ask, check, and send the mistakes back until the answer passes
  const work = async (agent, vars, { read, check, taste = null, image = null, json = true, times = rounds }) => {
    const base = prompt(agent, vars) + lookNotes(agent, look) + (notes && ['builder', 'director', 'reviewer'].includes(agent) ? `\n\nWHAT THE AUTHOR WANTS TO SEE. Follow it picture by picture, in this order; where it asks for something this world cannot draw, find the closest thing that can be drawn. How the answer is written is still decided above.\n${notes}\n` : ''); let ask = base, last = null, best = null;
    for (let i = 1; i <= times; i++) { const t0 = Date.now(), text = await ai.ask(ask, { image, json, agent }); calls++; save(`.crew/${agent}-${i}.txt`, text); let errs, v = null; try { v = read(text); errs = check ? check(v) : []; } catch (x) { errs = [x instanceof TypeError || x instanceof RangeError ? `the answer has a part with the wrong shape and could not be read (${x.message}): answer with exactly the keys and the kinds of value that were asked for` : x.message]; } log(`  ${agent}: answer ${i} in ${Math.round((Date.now() - t0) / 1000)} s${errs.length ? `, ${errs.length} thing(s) to fix` : ', good'}`); if (!errs.length) return v;
      // a matter of taste is asked for twice, but it never throws away work that is correct: the best try goes on to the reviewer
      if (taste && v) { let liked = []; try { liked = taste(v); } catch { /* it cannot even be read: that is a mistake, not a matter of taste */ } const n = errs.filter(e => liked.includes(e)).length; if (n === errs.length && (!best || n < best.n)) best = { v, n }; if (best && (i === times || (i >= 2 && best.n <= 1))) { log(`  ${agent}: kept the best one, ${best.n} thing(s) could be better`); return best.v; } }
      last = errs; ask = `${base}\n\nYour previous answer:\n${text.trim()}\n\nA program checked it and found this:\n- ${errs.slice(0, 25).join('\n- ')}\n\nAnswer again, complete, with these fixed and everything else as it was.`; }
    throw Object.assign(new Error(`${agent} could not get it right in ${times} tries. Last problems:\n  - ${last.slice(0, 8).join('\n  - ')}\nIts answers are in ${path.relative(process.cwd(), f('.crew')) || '.crew'}.`), { gaveUp: true });
  };
  // an improvement that fails never loses the version before it, which had passed every check. Any other error (no brain, no connection) goes on
  const better = async (agent, job) => { try { return await job(); } catch (e) { if (!e.gaveUp) throw e; log(`  ${agent}: that improvement did not pass the checks, the version before it stays`); return null; } };
  log(`crew: ${ai.name}`);
  if (text || audio) given(dir, { script: text, audio, log }); if (brief) save('.crew/brief.md', readFileSync(brief, 'utf8')); const notes = has('.crew/brief.md') ? readFileSync(f('.crew/brief.md'), 'utf8').trim() : '';
  if (!done('idea', 'idea.json')) {
    let request = topic ? `The person who asked for it wants this: "${topic}". Keep their subject; find the best angle in it.` : 'Nobody chose a subject: choose it yourself.', idea = null;
    for (let k = 0; k < 3 && !idea; k++) { const d = await work('scout', { seconds: String(seconds), request, avoid: avoid.length ? `These subjects are taken, choose something else entirely:\n${avoid.map(x => `- ${x}`).join('\n')}` : '' }, { read: readJson, check: checkIdea }); const c = await work('checker', { title: d.title, truth: d.truth, facts: d.facts.map((x, i) => `${i + 1}. ${x.claim} (reason given: ${x.why || 'none'})`).join('\n'), search: ai.search ? 'Search the web and open the page that documents it.' : 'You have no internet: when in doubt, drop it.' }, { read: readJson, check: v => listOf('facts', v.facts, ['claim', 'verdict'], 1) }); const good = c.facts.filter(x => x.verdict !== 'drop' && (x.use || x.verdict === 'true')).map(x => x.use || x.claim); if (c.idea_survives !== false && good.length >= 3) idea = { ...d, facts: good, dropped: c.facts.filter(x => x.verdict === 'drop').map(x => `${x.claim} (${x.note})`) }; else { log(`  the facts of "${d.title}" did not hold: ${c.why || ''}`); request += `\nAn earlier idea failed the fact check and is not to be used: "${d.title}" (${c.why || 'its facts were wrong'}).`; } }
    if (!idea) throw new Error('three ideas failed their fact check. Give a --topic you know well'); save('idea.json', idea); save('facts.md', `# Check these before you publish\n\nThe crew checked each one, but a model can be wrong. Open the documentation of the version you show.\n\n${idea.facts.map(x => `- [ ] ${x}`).join('\n')}\n`);
  }
  const idea = load('idea.json'); log(`idea: ${idea.title}`);
  const loud = isLoud(look), perSecond = { wild: 3.5, stick: 3.2, toy: 3.7 }[look] || 2.75, words = Math.round(seconds * perSecond), minWords = Math.round(words * .85), maxWords = Math.round(words * 1.12), pace = loud ? { wps: perSecond * 1.1 } : {}; // without the pauses it is a little faster
  if (!done('script', 'script.txt')) {
    const vars = { seconds: String(seconds), language, idea: { hook: idea.hook, belief: idea.belief, truth: idea.truth, beats: idea.beats, ending: idea.ending }, facts: idea.facts.map(x => `- ${x}`).join('\n'), words: String(words), minWords: String(minWords), maxWords: String(maxWords) };
    // one agent only looks for the first sentence, the one that decides if anybody hears the rest
    const o = await work('opener', { seconds: String(seconds), idea: { belief: idea.belief, truth: idea.truth, hook: idea.hook }, facts: vars.facts }, { read: readJson, check: d => { const n = String(d.best || '').trim().split(/\s+/).length; return [...(n >= 4 && n <= 15 ? [] : [`"best" has ${n} words: 5 to 13`]), ...(d.openings == null || (Array.isArray(d.openings) && d.openings.every(x => typeof x === 'string' && x.trim())) ? [] : ['"openings" must be a list of sentences, each one in quotes']), ...(typeof d.best === 'string' ? [] : ['"best" must be one sentence, in quotes'])]; } }); const ten = [...new Set([...(o.openings || []), o.best])];
    // whoever writes ten lines falls in love with the wrong one: a cold reader who knows nothing chooses
    const cold = await work('stranger', { openings: ten.map((t, i) => `${i + 1}. ${t}`).join('\n') }, { read: readJson, check: d => (ten[(d.top?.[0]?.n || 0) - 1] ? [] : ['"top" must start with the number of a line']) });
    const best = ten[cold.top[0].n - 1]; save('.crew/opening.json', { ...o, cold: cold.top, chosen: best }); vars.idea = { ...vars.idea, hook: best, second: o.second }; log(`  opening: ${best}`);
    // small models cannot count words: a script that misses the length by a hair is not thrown away
    const write = feedback => work('writer', { ...vars, feedback }, { json: false, taste: t => { const n = t.split(/\s+/).length; return n >= minWords * .92 && n <= maxWords * 1.08 ? checkScript(t, { minWords, maxWords }).filter(e => /^it has \d+ words/.test(e)) : []; }, read: t => t.trim().replace(/^["“]|["”]$/g, '').replace(/\s*\n+\s*/g, ' '), check: t => [...checkScript(t, { minWords, maxWords }), ...(loud && !t.startsWith(best) ? [`the first sentence is decided and tested on a stranger; keep it word for word: "${best}"`] : [])] }); let text = await write('');
    // the editor reads it as a viewer would; two rewrites at most, so it does not get polished to death
    for (let k = 1; k <= 2; k++) { const v = await work('editor', { seconds: String(seconds), script: text, idea: idea.truth, facts: vars.facts }, { read: readJson, check: d => listOf('problems', d.problems, ['why']) }); log(`  editor ${k}: ${v.ready || !v.problems.length ? 'good to record' : `${v.problems.length} line(s) to change`}`); if (v.ready || !v.problems.length) break; const next = await better('writer', () => write(`\nThis is your current version:\n${text}\n\nThe editor read it. Solve these and keep what works:\n${v.problems.map(p => `- "${p.line || 'the whole script'}": ${p.why}${p.better ? ` Something like: "${p.better}"` : ''}`).join('\n')}\n`)); if (!next) break; text = next; }
    save('script.txt', text + '\n'); rmSync(f('out/words.json'), { force: true }); // the times of the old script are no use for the new one
  }
  const script = scriptText(readFileSync(f('script.txt'), 'utf8')), est = has('out/words.json') ? readWords(f('out/words.json')).at(-1).end : estimateWords(script, pace).at(-1).end, spoken = has('out/words.json') ? readWords(f('out/words.json')) : null, minShots = Math.max(3, Math.floor(est / (loud && spoken ? 3 : 3.6))), maxShots = Math.ceil(est / (loud ? (idea.given && spoken ? 1.7 : 1.1) : 1.7));
  if (!done('sets', 'sets.json')) save('sets.json', await work('builder', { script, reference: reference() }, { read: readJson, check: d => { const shape = malformed({ sets: d.sets, cast: d.cast }); if (shape.length) return shape; const out = Object.values(d.sets || {}).filter(x => x.land !== 'cave'), e = checkEpisode({ ...d, look, shots: Object.keys(d.sets || {}).map((set, i) => ({ say: script.split(/\s+/).filter(x => /[\p{L}\p{N}]/u.test(x))[i], set, events: [{ do: 'flash' }] })) }, { script }).errors; if (out.length && out.every(x => x.time === 'night')) e.push('every outdoor set is at night: make one of them "day" or "sunset", the dark is only for what is about the dark'); const all = Object.entries(d.sets || {}); if (est >= 30 && all.length < 3) e.push(`only ${all.length} set(s): a video of ${Math.round(est)} seconds needs 3 or 4 places`); all.forEach(([k, a], i) => { const twin = !a.inside && all.slice(0, i).find(([, b]) => !b.inside && b.land === a.land && b.time === a.time); if (twin) e.push(`"${k}" and "${twin[0]}" have the same land and the same hour, so on a phone they look like one place: change the land or the time of one (a room with walls says "inside": true and can repeat them)`); }); return [...e, ...lookAlikes(d.cast), ...(loud && !e.length ? wildSets(d.sets, d.cast, look) : [])]; } }));
  const stage = load('sets.json'); if (loud) for (const [k, v] of Object.entries(stage.cast || {})) if (v?.base === world.HEROES[look].base) stage.cast[k] = v.base; // the mascot of a look is dressed the same in every video
  const base = { ...(look ? { look } : {}), cast: stage.cast || {}, sets: stage.sets }, vars = { script, sets: stage, reference: reference(), seconds: String(Math.round(est)), minShots: String(minShots), maxShots: String(maxShots), feedback: '' }, read = t => ({ ...base, shots: readJson(t).shots }), check = d => checkShots(d, { script, minShots, maxShots, words: idea.given ? spoken : null }).errors, taste = d => directionNotes(d);
  if (!done('shots', 'episode.json')) { const ep = await work('director', vars, { read, check, taste }); save('episode.json', ep); }
  if (!has('project.json')) save('project.json', { script: 'script.txt', audio: ['narration.wav', 'narration.mp3', 'narration.m4a'].find(has) || 'narration.wav', episode: 'episode.json', language, captions: { maxWords: 3 }, ...(loud ? { tail: 1 } : {}) });
  if (!has('mix.json')) save('mix.json', { music: [{ file: `synth:${look === 'wild' ? 'romp' : TUNES.includes(idea.mood) ? idea.mood : 'bounce'}#${idea.title}`, from: 0, volume: 1.4 }] }); if (!has('.gitignore')) save('.gitignore', 'out/\n.crew/\n');
  if (!has('out/words.json')) { mkdirSync(f('out'), { recursive: true }); writeWords(f('out/words.json'), estimateWords(script, pace)); }
  if (render && !done('review', '.crew/reviewed.json')) {
    // a browser that dies (a computer short of memory) says nothing about the video: it is opened again before anything is given up
    const film = async () => { for (let i = 1; ; i++) try { return await render(dir); } catch (e) { if (i === 3 || !/Target (crashed|closed)|has been closed|has disconnected/i.test(String(e.message))) throw e; log('  the drawing program was closed by the computer, once more'); await new Promise(ok => { setTimeout(ok, pause); }); } };
    for (let k = 1; k <= looks; k++) { let seen; try { seen = await film(); } catch (e) { if (k === 1) throw e; save('episode.json', load('episode.before-review.json')); log(`  review ${k}: that version could not be drawn, the one before it stays (${String(e.message).split('\n')[0].slice(0, 140)})`); break; }
      const ep = load('episode.json'), measured = seen.report.flatMap(r => [...Object.entries(r.actors).filter(([, a]) => a.seen < 2).map(([n, a]) => `shot ${r.shot}: ${n} is ${a.off >= a.hidden ? 'off the screen' : 'hidden behind blocks'}`), ...r.notes.map(n => `shot ${r.shot}: ${n}`)]).slice(0, 20); let probs = measured.map(what => ({ what, fix: 'move the camera or the actor' })), ready = !measured.length;
      if (ai.eyes) { const v = await work('reviewer', { script, shots: ep.shots.map((s, i) => `${i}. "${s.say}" ${JSON.stringify({ set: s.set, camera: s.camera, actors: s.actors, events: s.events })}`).join('\n'), measured: measured.join('\n') || 'nothing' }, { read: readJson, image: seen.sheet, check: d => listOf('problems', d.problems, ['what']), times: 2 }); probs = v.problems.slice(0, 8); ready = v.ready || !probs.length; }
      save('.crew/reviewed.json', { round: k, problems: probs, ready }); log(`  review ${k}: ${probs.length ? `${probs.length} problem(s)` : 'nothing to fix'}`); if (!probs.length || (ready && !measured.length)) break; if (k === looks) break;
      const next = await better('director', () => work('director', { ...vars, feedback: `\nThis is your current version:\n${JSON.stringify({ shots: ep.shots })}\n\nIt was filmed and watched. Fix these problems and leave the other shots exactly as they are. You decide the camera, what people do and what happens: when a problem asks for other people, other drawings or another place, leave that one, and never dress anybody in something the story does not say:\n${probs.map(p => `- ${p.shot != null ? `shot ${p.shot}: ` : ''}${p.what}${p.fix ? ` -> ${p.fix}` : ''}`).join('\n')}` }, { read, check, taste })); if (!next) break; save('episode.before-review.json', ep); save('episode.json', next); }
  }
  log(`crew: done, ${calls} answers from ${ai.name}`); return { idea, script, calls };
}
