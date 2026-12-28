// The brains: who can think for the crew, whether each one is ready, and how to ask it.
// engineFor(settings) gives the crew { name, eyes, search, ask(prompt, { image, json, agent }) }.
// Whatever a brain answers is text to read, never something to run. A key travels only in a header and never appears in a message.
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import http from 'node:http';
import https from 'node:https';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

// kind says what to do about it: 'quota', 'offline', 'busy' and 'closed' go on by themselves later; 'key', 'refused' and 'broken' need the person
export class BrainError extends Error {
  constructor(kind, says, { retryAt = null, detail = '' } = {}) { super(says); this.kind = kind; this.says = says; this.retryAt = retryAt; this.detail = detail; }
}
const sleep = ms => new Promise(r => { setTimeout(r, ms); });
const OFFLINE = new Set(['ENOTFOUND', 'EAI_AGAIN', 'ENETUNREACH', 'EHOSTUNREACH', 'ENETDOWN', 'ECONNREFUSED', 'ECONNRESET', 'ETIMEDOUT', 'EPIPE', 'UND_ERR_CONNECT_TIMEOUT', 'UND_ERR_SOCKET']);
const isOffline = e => OFFLINE.has(e?.code) || OFFLINE.has(e?.cause?.code) || (e?.cause?.errors || []).some(x => OFFLINE.has(x.code));
export const clock = (t, now = Date.now()) => { const d = new Date(t), s = d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }).toLowerCase().replace(/\s?([ap])m$/, ' $1.m.'); return new Date(now).toDateString() === d.toDateString() ? s : `${s} ${t - now < 36 * 3600e3 ? 'tomorrow' : `on ${d.toLocaleDateString('en-US', { weekday: 'long' })}`}`; };

// ---------- 1. a free key from Google ----------
const GEMINI = 'https://generativelanguage.googleapis.com/v1beta';
// Each model has its own free allowance. The strong ones allow few answers a day, so they get the work that is hard.
export const STRONG = ['gemini-helium', 'gemini-4-hydrogen', 'gemini-3.8-flash', 'gemini-3.6-flash', 'gemini-3-flash-preview'];
export const LIGHT = ['gemini-3.5-flash-lite', 'gemini-3.1-flash-lite'];
const HARD = new Set(['scout', 'writer', 'builder', 'director']);

// the free allowance of a day comes back at midnight in California
export function nextReset(now = Date.now()) {
  const hour = t => { const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: 'America/Los_Angeles', hour: 'numeric', minute: 'numeric', second: 'numeric', hourCycle: 'h23' }).formatToParts(new Date(t)).map(x => [x.type, Number(x.value)])); return p.hour * 3600 + p.minute * 60 + p.second; };
  const whole = Math.floor(now / 1000) * 1000; let t = whole + (86400 - hour(whole)) * 1000;
  const off = hour(t); if (off) t += off > 43200 ? (86400 - off) * 1000 : -off * 1000; // the night when the clocks change
  return t;
}
// which models have nothing left today, kept on disk so a restart does not ask them again for nothing
function ledger(file) {
  let spent = {}; try { spent = JSON.parse(readFileSync(file, 'utf8')); } catch { /* the first day */ }
  return {
    until: m => (Number(spent[m]) > Date.now() ? Number(spent[m]) : 0),
    spend: (m, t) => { spent = Object.fromEntries(Object.entries({ ...spent, [m]: t }).filter(([, v]) => v > Date.now())); if (file) try { writeFileSync(`${file}.part`, JSON.stringify(spent)); renameSync(`${file}.part`, file); } catch { /* remembered until the program closes */ } },
  };
}
function readGemini(d) {
  const steps = Array.isArray(d?.steps) ? d.steps : [];
  return steps.filter(s => s?.type === 'model_output').flatMap(s => (Array.isArray(s.content) ? s.content : [])).filter(c => c?.type === 'text' && typeof c.text === 'string').map(c => c.text).join('') || (typeof d?.output_text === 'string' ? d.output_text : '');
}
// what an unhappy answer means, in one word
export function readTrouble(status, body) {
  const t = typeof body === 'string' ? body : JSON.stringify(body || {}), wait = /retryDelay"?\s*:\s*"?([\d.]+)s|retry in ([\d.]+)\s*s/i.exec(t);
  if (/API_KEY_INVALID|api key not valid|api key expired|invalid_api_key/i.test(t) || status === 401) return { why: 'key' };
  if (/FREE_TIER_VERIFICATION|requires? verification|device verification/i.test(t)) return { why: 'verify' };
  if (status === 429) return /quota_exceeded|per ?day|daily|limit: 0\b/i.test(t) ? { why: 'day' } : { why: 'minute', wait: wait ? Math.ceil(Number(wait[1] || wait[2])) : 30 };
  if (status === 404) return { why: 'model' };
  if (status === 403) return { why: 'place' };
  if (/\b(safety|prohibited_content|content_blocked|blocklist|recitation|spii)\b/i.test(t)) return { why: 'refused' };
  if (status === 400 && /location is not supported/i.test(t)) return { why: 'place' };
  if (status === 400) return { why: 'request' };
  return { why: 'busy' };
}
const VERIFY = 'Google wants to check once, with your phone, that you are a person. Do it at aistudio.google.com/docs/verification and then press Continue.';
const PLACE = 'Google does not give free answers to this account or in this country. Choose "Copy and paste" instead: it works everywhere.';
const BADKEY = 'Google does not accept this key. A new key can need one minute to start working. Copy it again and paste it here.';

function gemini({ key, file = null, base = GEMINI, minutes = 4.5, patience = 1000 }) {
  const book = ledger(file), hide = s => String(s).replaceAll(key, '***').slice(0, 300);
  const post = async (model, prompt, image, json) => {
    const input = image ? [{ type: 'text', text: prompt }, { type: 'image', mime_type: 'image/jpeg', data: readFileSync(image).toString('base64') }] : prompt;
    const r = await fetch(`${base}/interactions`, { method: 'POST', signal: AbortSignal.timeout(minutes * 60000), headers: { 'content-type': 'application/json', 'x-goog-api-key': key, 'api-revision': '2026-05-20' }, body: JSON.stringify({ model, input, store: false, ...(json ? { response_format: { type: 'text', mime_type: 'application/json' } } : {}) }) });
    const text = await r.text(); let body = text; try { body = JSON.parse(text); } catch { /* an error page */ } return { ok: r.ok, status: r.status, body };
  };
  const ask = async (prompt, { image = null, json = true, agent = '' } = {}) => {
    const order = HARD.has(agent) ? [...STRONG, ...LIGHT] : [...LIGHT, ...STRONG]; let shape = json, busy = 0;
    for (let round = 0; round < 4; round++) {
      let soon = Infinity;
      for (const model of order) {
        if (book.until(model)) continue;
        let r; try { r = await post(model, prompt, image, shape); } catch (e) { if (isOffline(e) || (e instanceof TypeError && /fetch failed/.test(e.message))) throw new BrainError('offline', 'There is no internet right now.', { detail: hide(e.cause?.code || e.message) }); busy++; soon = Math.min(soon, 20); continue; }
        if (r.ok && !['failed', 'cancelled'].includes(r.body?.status)) { const text = readGemini(r.body); if (text.trim()) return text; const t = readTrouble(400, r.body); if (t.why === 'refused') throw new BrainError('refused', 'The brain did not want to write about this. Say it in another way.'); busy++; soon = Math.min(soon, 5); continue; }
        const t = readTrouble(r.status, r.body), detail = hide(r.body?.error?.message || (Array.isArray(r.body) ? r.body[0]?.error?.message : '') || r.status);
        if (t.why === 'key') throw new BrainError('key', BADKEY, { detail });
        if (t.why === 'verify') throw new BrainError('key', VERIFY, { detail });
        if (t.why === 'place') throw new BrainError('key', PLACE, { detail });
        if (t.why === 'refused') throw new BrainError('refused', 'The brain did not want to write about this. Say it in another way.', { detail });
        if (t.why === 'day' || t.why === 'model') { book.spend(model, nextReset()); continue; }
        if (t.why === 'request') { if (shape) { shape = false; soon = 0; break; } throw new BrainError('broken', 'The brain did not understand the question. Update the program and try again.', { detail }); }
        if (t.why === 'minute') { soon = Math.min(soon, t.wait); continue; }
        busy++; soon = Math.min(soon, 15 * (round + 1));
      }
      if (order.every(m => book.until(m))) { const t = Math.min(...order.map(m => book.until(m))); throw new BrainError('quota', `Today's free answers are used up. More come at ${clock(t)}.`, { retryAt: t + 60000 }); }
      if (soon !== Infinity) await sleep(Math.min(soon, 65) * patience);
    }
    throw new BrainError('busy', busy ? 'The free brain is very busy right now.' : 'The free brain asks us to go slower.', { retryAt: Date.now() + 2 * 60000 });
  };
  return { name: 'Google (free key)', eyes: true, search: false, ask };
}
// a small question that costs no answer: is this key good?
export async function tryKey(key, { base = GEMINI } = {}) {
  if (typeof key !== 'string' || !/^[\x21-\x7e]{20,200}$/.test(key)) return { ok: false, says: 'That does not look like a key. It is one long word, usually starting with "AIza". Copy it again.' };
  let r; try { r = await fetch(`${base}/models?pageSize=1`, { headers: { 'x-goog-api-key': key }, signal: AbortSignal.timeout(20000) }); } catch { return { ok: false, says: 'There is no internet, so the key could not be tried. Try again in a moment.' }; }
  if (r.ok) return { ok: true }; const t = readTrouble(r.status, await r.text()).why;
  if (t === 'minute' || t === 'day' || t === 'busy') return { ok: true }; // the key is good, there is only a queue
  return { ok: false, says: { verify: VERIFY, place: PLACE }[t] || BADKEY };
}

// ---------- 2. a model on this computer ----------
const localHost = () => { const h = process.env.OLLAMA_HOST; return h ? (/^https?:/.test(h) ? h : `http://${h}`).replace('//0.0.0.0', '//127.0.0.1') : 'http://127.0.0.1:11434'; };
// best first; the names are the ones people download
const LIKED = [/^gemma4:31b/, /^gpt-oss:20b/, /^gemma4:12b/, /^gemma4(:e4b|:latest|$)/, /^qwen3/, /^mistral/, /^gemma/, /^llama3/, /^phi/];
export const chooseLocal = names => { const l = names.filter(n => !/embed|minilm|bge|rerank|vision-only|:cloud$|-cloud$/i.test(n)); return LIKED.map(r => l.find(n => r.test(n))).find(Boolean) || l[0] || null; };
export async function localModels(host = localHost()) {
  try { const r = await fetch(`${host}/api/tags`, { signal: AbortSignal.timeout(900) }), d = await r.json(); return (d.models || []).map(m => String(m.name)); } catch { return null; }
}
const list = (o, n) => ({ type: 'array', items: o, ...(n ? { minItems: n } : {}) }), text = { type: 'string' }, yes = { type: 'boolean' }, num = { type: 'integer' };
const obj = (properties, required = Object.keys(properties)) => ({ type: 'object', properties, required });
// small models keep the shape of an answer when the shape is given to them apart from the words
const SHAPES = {
  scout: obj({ title: text, belief: text, truth: text, hook: text, beats: list(text, 5), ending: text, facts: list(obj({ claim: text, why: text }), 4), world: text, mood: { type: 'string', enum: ['bounce', 'curious', 'tense', 'calm'] }, searched: list(text) }),
  checker: obj({ facts: list(obj({ claim: text, verdict: { type: 'string', enum: ['true', 'fix', 'drop'] }, use: text, note: text }), 1), idea_survives: yes, why: text }),
  opener: obj({ moment: text, openings: list(text, 5), best: text, second: text }),
  stranger: obj({ top: list(obj({ n: num, about: text, why: text }), 1) }),
  editor: obj({ problems: list(obj({ line: text, why: text, better: text })), ready: yes }),
  reviewer: obj({ problems: list(obj({ shot: num, what: text, fix: text })), taste: list(text), ready: yes }),
  decider: obj({ part: { type: 'string', enum: ['idea', 'script', 'sets', 'shots'] }, opening: yes, look: { type: ['string', 'null'] }, seconds: { type: ['integer', 'null'] }, says: text }),
};
// Reads the answer as it is written. There is no time limit on purpose: without a graphics card the first word can take many minutes.
function stream(url, body, onWords) {
  return new Promise((ok, no) => {
    const u = new URL(url), req = (u.protocol === 'https:' ? https : http).request(u, { method: 'POST', headers: { 'content-type': 'application/json' } }, res => {
      let rest = '', out = '', last = {}; res.setEncoding('utf8');
      const line = s => { if (!s.trim()) return; const d = JSON.parse(s); if (d.error) throw new Error(d.error); out += d.response || ''; last = d; onWords?.(out); };
      res.on('data', c => { rest += c; const all = rest.split('\n'); rest = all.pop(); try { all.forEach(line); } catch (e) { req.destroy(e); } });
      res.on('end', () => { try { line(rest); if (res.statusCode >= 400) throw new Error(`answered ${res.statusCode}`); if (!last.done) throw Object.assign(new Error('the model stopped in the middle of an answer'), { code: 'ECONNRESET' }); ok(out); } catch (e) { no(e); } }); res.on('error', no);
    });
    req.on('error', no); req.end(JSON.stringify(body));
  });
}
function local({ model, host = localHost(), onWords = null }) {
  let room = 0;
  const ask = async (prompt, { json = true, agent = '' } = {}) => {
    const long = agent === 'builder' || agent === 'director' ? 7000 : 1800;
    room = Math.max(room, Math.min(40960, Math.ceil((prompt.length / 3.6 + long) / 4096) * 4096)); // it only grows: changing it loads the model again
    try { return await stream(`${host}/api/generate`, { model, prompt, stream: true, keep_alive: '10m', ...(json ? { format: SHAPES[agent] || 'json' } : {}), options: { num_ctx: room, num_predict: long, temperature: .7 } }, onWords); }
    catch (e) {
      if (isOffline(e)) throw new BrainError('closed', 'The local model is closed. Open Ollama on this computer.', { retryAt: Date.now() + 60000 });
      if (/more system memory|out of memory|requires more/i.test(e.message)) throw new BrainError('broken', 'This model needs more free memory than this computer has. Close other programs, or choose another brain.', { detail: e.message.slice(0, 200) });
      if (/not found/i.test(e.message)) throw new BrainError('key', `The model "${model}" is not on this computer any more. Choose a brain again.`);
      throw new BrainError('busy', 'The local model stopped in the middle of an answer.', { retryAt: Date.now() + 30000, detail: e.message.slice(0, 200) });
    }
  };
  return { name: `${model} (this computer)`, eyes: false, search: false, ask };
}

// ---------- 3. copy and paste into any free chat ----------
// Nine agents would mean a dozen pastes. The first text asks for five jobs at once, and the crew gets each answer when it asks for it.
const PACE = { wild: 3.5, stick: 3.2, toy: 3.7 }, NOTE = 'Open a new chat, paste this text, wait for the whole answer, copy it and paste it here.';
function byHand({ person, kit, look = null, seconds = 55, language = 'en', shelf }) {
  let n = 0; const words = Math.round(seconds * (PACE[look] || 2.75)), least = Math.round(words * .85), most = Math.round(words * 1.12);
  const put = async (title, prompt, note = NOTE) => { n++; return person({ n, title, prompt, note }); };
  const story = async prompt => {
    const p = (agent, vars) => kit.prompt(agent, vars) + kit.lookNotes(agent, look), s = String(seconds);
    const parts = [['scout', prompt],
      ['checker', p('checker', { title: '(the title of job 1)', truth: '(the truth of job 1)', facts: '(the facts of job 1, each with its reason)', search: 'If you cannot search, when in doubt, drop it.' })],
      ['opener', p('opener', { seconds: s, idea: '(the idea of job 1)', facts: '(what job 2 kept, in its corrected form)' })],
      ['stranger', p('stranger', { openings: '(the ten sentences of job 3, numbered from 1, with the one in "best" at the end if it is not among them)' })],
      ['writer', p('writer', { seconds: s, language, idea: '(the idea of job 1; its "hook" is the sentence that job 4 put first)', facts: '(what job 2 kept)', words: String(words), minWords: String(least), maxWords: String(most), feedback: '' })]];
    return `You will do five jobs, one after the other, for one short video. Each job uses the answers of the ones before it. Do them in your head and answer once, at the very end, with one JSON object and nothing else:
{ "scout": (the JSON of job 1), "checker": (the JSON of job 2), "opener": (the JSON of job 3), "stranger": (the JSON of job 4), "writer": "the narration of job 5, as one text" }
Two things decide if it can be used: the narration starts, word for word, with the sentence that job 4 put first, and it has between ${least} and ${most} words. Count them.

${parts.map(([a, t], i) => `======== JOB ${i + 1} ("${a}") ========\n${t.trim()}`).join('\n\n')}

======== NOW ========\nAnswer with the single JSON object described at the top, with its five keys.`;
  };
  const ask = async (prompt, { agent = '' } = {}) => {
    const saved = shelf.load();
    if (agent === 'scout') { const a = await put('The story', await story(prompt)); let d = null; try { d = kit.readJson(a); } catch { return a; } if (!d.scout) return a; const { scout, ...rest } = d; shelf.save(rest); return JSON.stringify(scout); }
    if (saved[agent] !== undefined) { const { [agent]: mine, ...rest } = saved; shelf.save(rest); return typeof mine === 'string' ? mine : JSON.stringify(mine); }
    if (agent === 'editor') return '{"problems":[],"ready":true}'; // the same chat has just written it: a second opinion from it is worth nothing
    return put({ builder: 'The places and the people', director: 'The shots', decider: 'Your change', writer: 'The words, once more', checker: 'The facts', opener: 'The first sentence', stranger: 'Which first sentence?' }[agent] || 'One more answer', prompt);
  };
  return { name: 'Copy and paste', eyes: false, search: false, ask };
}

// ---------- 4. programs that are already here ----------
const onPath = (kit, name) => { const f = kit?.findOnPath?.(name); return f && !(process.platform === 'win32' && !/\.exe$/i.test(f)) ? f : null; };
// Each question runs in its own empty folder with no saved session, and the program gets no hands: it can read the question and answer.
function program(bin, args, { eyes = false, search = false, file = false } = {}) {
  const ask = (prompt, { image = null } = {}) => new Promise((ok, no) => {
    const cwd = mkdtempSync(path.join(tmpdir(), 'explainkit-brain-')), out = file ? path.join(cwd, 'answer.txt') : null, p = spawn(bin, args({ image, out }), { cwd, stdio: ['pipe', 'pipe', 'pipe'] });
    let said = '', err = ''; const timer = setTimeout(() => p.kill('SIGTERM'), 12 * 60000), end = f => { clearTimeout(timer); if (out && existsSync(out)) said = readFileSync(out, 'utf8'); rmSync(cwd, { recursive: true, force: true }); f(); };
    p.stdout.on('data', d => { said += d; }); p.stderr.on('data', d => { err = (err + d).slice(-2000); }); p.stdin.on('error', () => {}); p.stdin.end(prompt);
    p.on('error', e => end(() => no(e))); p.on('close', c => end(() => (c === 0 && said.trim() ? ok(said) : no(new Error(`${err} ${said}`.slice(-1500) || `code ${c}`)))));
  });
  return { eyes, search, ask };
}
const claude = bin => program(bin, () => ['-p', '--output-format', 'text', '--tools', '', '--strict-mcp-config', '--no-session-persistence']);
// Codex can run commands and read files, and the question holds words of a stranger. Everything of that kind is turned off, by the names that
// this version knows. It may read the web to check a fact only when it cannot read this computer: the two together could carry a file out.
const HANDS = ['shell_tool', 'unified_exec', 'view_image', 'apps', 'plugins', 'remote_plugin', 'browser_use', 'browser_use_external', 'computer_use', 'multi_agent', 'multi_agent_v2', 'hooks', 'image_generation', 'memories'];
// EXPLAINKIT_CODEX_MODEL says which model Codex must use. Without it Codex uses its own default. The person's Codex settings are never read or changed.
export function codex(bin, { model = process.env.EXPLAINKIT_CODEX_MODEL || null } = {}) {
  const print = (...a) => spawnSync(bin, a, { encoding: 'utf8', timeout: 20000, windowsHide: true }).stdout || '', known = new Set(print('features', 'list').split('\n').filter(l => !/\sremoved\s/.test(l)).map(l => l.trim().split(/\s+/)[0])), help = print('exec', '--help');
  const search = known.has('shell_tool'), web = search ? 'live' : 'disabled', off = HANDS.filter(n => known.has(n)).flatMap(n => ['--disable', n]);
  return program(bin, ({ image, out }) => ['exec', '--skip-git-repo-check', '--ephemeral', '--ignore-user-config', '-s', 'read-only', ...(model ? ['-m', model] : []), ...off, ...(help.includes('--web-search') ? ['--web-search', web] : ['-c', `web_search="${web}"`]), ...(help.includes('--effort') ? ['--effort', 'medium'] : ['-c', 'model_reasoning_effort="medium"']), ...(image ? ['-i', image] : []), '-o', out, '-'], { eyes: true, search, file: true });
}
const guard = (engine, name) => ({ ...engine, name, ask: async (p, o) => {
  try { return await engine.ask(p, o); } catch (e) {
    const t = String(e.message);
    if (/log ?in|sign ?in|not authenticated|unauthori[sz]ed|401|api key/i.test(t)) throw new BrainError('key', `${name} is not signed in on this computer. Open it, sign in and press Continue.`, { detail: t.slice(0, 200) });
    if (/limit|quota|429|too many/i.test(t)) throw new BrainError('quota', `${name} has reached the limit of its plan. It will be tried again in 30 minutes.`, { retryAt: Date.now() + 30 * 60000, detail: t.slice(0, 200) });
    if (/network|connect|ENOTFOUND|offline|resolve host/i.test(t)) throw new BrainError('offline', 'There is no internet right now.', { detail: t.slice(0, 200) });
    throw new BrainError('busy', `${name} stopped without an answer.`, { retryAt: Date.now() + 2 * 60000, detail: t.slice(0, 200) });
  }
} });

// ---------- what the page shows, and what the crew uses ----------
export const loadKit = async kit => ({ ...await import(pathToFileURL(path.join(kit, 'src', 'crew.mjs')).href), ...await import(pathToFileURL(path.join(kit, 'src', 'util.mjs')).href) });

export async function options(settings = {}, { kit = null, host } = {}) {
  const models = await localModels(host), model = models && chooseLocal(models);
  const out = [
    { id: 'gemini', name: 'Free key from Google', free: true, needs: 'key', ready: !!settings.keys?.gemini, link: 'https://aistudio.google.com/apikey', how: 'Sign in with your own Google account, press "Create API key", copy it and paste it here. No card. Google can read what you send, so write nothing private.', gate: ['I am 18 or older.', 'I am not in the European Economic Area, Switzerland or the United Kingdom.', 'I will use it for my work or business. Google says this key is not for consumer use.'] },
    { id: 'paste', name: 'Copy and paste', free: true, needs: 'nothing', ready: true, how: 'No key and no account here. You copy a text into any free chat and paste its answer back, 3 to 6 times for each video.' },
    { id: 'ollama', name: 'A model on this computer', free: true, needs: 'program', ready: !!model, link: 'https://ollama.com/download', how: model ? `Private: nothing leaves this computer. It will use ${model}. Without a graphics card one video can take hours, and a small model may never write a story that passes the checks.` : models ? 'Ollama is open but it has no model yet. Get one with: ollama pull gemma4:e4b' : 'Private: nothing leaves this computer. Install Ollama, then get a model with: ollama pull gemma4:e4b. It needs 16 GB of memory.', ...(model ? { model } : {}) },
  ];
  if (onPath(kit, 'codex')) out.push({ id: 'codex', name: 'Codex', free: false, needs: 'program', ready: true, how: 'It is already on this computer. It uses the plan you have.' });
  if (onPath(kit, 'claude')) out.push({ id: 'claude', name: 'Claude', free: false, needs: 'program', ready: true, how: 'It is already on this computer. It uses the plan you have.' });
  return out.map(o => ({ ...o, selected: settings.brain === o.id }));
}

// extra: { kit (loaded modules), person (asks the person, for copy and paste), file (where the used-up models are written), onWords, look, seconds, shelf }
export async function engineFor(settings = {}, extra = {}) {
  const none = () => new BrainError('key', 'No brain is connected. Choose one and press Continue.');
  switch (settings.brain) {
    case 'gemini': if (!settings.keys?.gemini) throw none(); return gemini({ key: settings.keys.gemini, file: extra.file, base: extra.base, patience: extra.patience });
    case 'ollama': { const names = await localModels(extra.host); if (!names) throw new BrainError('closed', 'The local model is closed. Open Ollama on this computer.', { retryAt: Date.now() + 60000 }); const model = names.includes(settings.model) ? settings.model : chooseLocal(names); if (!model) throw new BrainError('key', 'Ollama has no model yet. Get one with: ollama pull gemma4:e4b'); return local({ model, host: extra.host, onWords: extra.onWords }); }
    case 'paste': { if (!extra.person || !extra.kit) throw none(); let kept = {}; return byHand({ shelf: { load: () => kept, save: v => { kept = v; } }, ...extra }); }
    case 'codex': case 'claude': { const bin = onPath(extra.kit, settings.brain); if (!bin) throw none(); return settings.brain === 'claude' ? guard(claude(bin), 'Claude') : guard(codex(bin), 'Codex'); }
    default: throw none();
  }
}
// a small file beside a job for the answers that came all at once
export const shelfIn = file => ({ load: () => { try { return existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {}; } catch { return {}; } }, save: v => writeFileSync(file, JSON.stringify(v)) });
