// Speaks a text with the local voice and says when each word is spoken. voice.mjs runs it as its own process:
// the voice library keeps the processor busy while it speaks, and the page must not freeze meanwhile.
//   node voice-worker.mjs <voice folder> <text file> <wav file> <voice> <speed>
// It prints one JSON line per piece of news. The text is only ever read as data.
import { readFileSync, writeFileSync, renameSync, mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { availableParallelism, cpus } from 'node:os';
import path from 'node:path';

export const RATE = 24000, FRAME = 600; // the voice counts time in steps of 600 samples
// measured on real speech: a sound is heard this many steps before the place where its count starts
const LEAD = 3;
const PAUSE = { comma: 0.16, sentence: 0.28, paragraph: 0.42 };

// ---------- the text ----------
// the same words, in the same order, that the kit takes from the script (scriptText and norm in the kit)
export const clean = raw => raw.replace(/^\uFEFF/, '').replace(/\r/g, '').split('\n').filter(l => !/^\s*#/.test(l)).join('\n').replace(/\[[^\]]*\]/g, ' ').replace(/\*([^*]+)\*/g, '$1').replace(/[ \t]+/g, ' ').trim();
const spoken = t => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/['’]/g, '').replace(/[^a-z0-9 ]+/g, ' ').trim();
export const wordsOf = text => text.split(/\s+/).filter(t => spoken(t));

const SHORT_FORM = /(^|\s)(mr|mrs|ms|dr|st|vs|etc|no|jr|sr|e\.g|i\.e|u\.s|a\.m|p\.m)\.$/i;
function sentencesOf(paragraph) {
  const out = []; let cur = '';
  for (const part of paragraph.replace(/\s+/g, ' ').trim().split(/(?<=[.!?…]["'”’)\]]*)\s+/)) {
    cur = cur ? `${cur} ${part}` : part;
    if (!SHORT_FORM.test(cur)) { out.push(cur); cur = ''; }
  }
  if (cur) out.push(cur); return out;
}
// The voice is weak on very short lines and hurries on very long ones: short sentences travel together, long ones are cut at a comma.
export function chunksOf(text, { least = 70, most = 300 } = {}) {
  const out = [];
  for (const paragraph of text.split(/\n\s*\n/).filter(p => wordsOf(p).length)) {
    const list = []; let cur = '';
    const push = () => { if (cur) list.push(cur); cur = ''; };
    for (const s of sentencesOf(paragraph)) {
      for (const piece of s.length <= most ? [s] : cutLong(s, most)) {
        if (cur && cur.length + piece.length > most) push();
        cur = cur ? `${cur} ${piece}` : piece; if (cur.length >= least) push();
      }
    }
    if (cur && list.length && cur.length < least && list.at(-1).length + cur.length <= most) { list[list.length - 1] += ` ${cur}`; cur = ''; }
    push(); list.forEach((t, i) => out.push({ text: t, pause: i === list.length - 1 ? PAUSE.paragraph : PAUSE.sentence }));
  }
  return out;
}
function cutLong(s, most) {
  const out = []; let cur = '';
  for (const w of s.split(' ')) { if (cur && (cur.length + w.length + 1 > most || (cur.length > most * .6 && /[,;:—]$/.test(cur)))) { out.push(cur); cur = ''; } cur = cur ? `${cur} ${w}` : w; }
  if (cur) out.push(cur); return out;
}

// ---------- the times ----------
const bare = s => [...s.replace(/[ˈˌːˑ\s]/gu, '')];
function distance(a, b) {
  let row = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) { const next = [i]; for (let j = 1; j <= b.length; j++) next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); row = next; }
  return row[b.length];
}
// The words as they are written against the words as they were said. Most go one to one, but "1912" is said as several,
// and "of the" can be said as one. alone[i] is how word i sounds by itself; said[] is what the voice was given, in order.
export function pairUp(alone, said) {
  const A = alone.map(bare), S = said.map(bare), n = A.length, m = S.length, cost = Array.from({ length: n + 1 }, () => new Float64Array(m + 1).fill(Infinity)), from = Array.from({ length: n + 1 }, () => new Array(m + 1));
  cost[0][0] = 0;
  const step = (i, j, di, dj, c) => { const t = cost[i][j] + c; if (t < cost[i + di][j + dj]) { cost[i + di][j + dj] = t; from[i + di][j + dj] = [di, dj]; } };
  for (let i = 0; i <= n; i++) for (let j = 0; j <= m; j++) {
    if (cost[i][j] === Infinity) continue;
    if (i < n) { step(i, j, 1, 0, A[i].length + 2); let g = []; for (let k = 1; k <= 14 && j + k <= m; k++) { g = g.concat(S[j + k - 1]); step(i, j, 1, k, distance(A[i], g) + (k - 1) * .3); } }
    if (j < m) { step(i, j, 0, 1, S[j].length + 2); let g = i < n ? A[i] : []; for (let k = 2; k <= 4 && i + k <= n; k++) { g = g.concat(A[i + k - 1]); step(i, j, k, 1, distance(g, S[j]) + (k - 1) * .3); } }
  }
  const pairs = []; let i = n, j = m;
  while (i > 0 || j > 0) { const [di, dj] = from[i][j]; pairs.unshift({ words: [i - di, i], said: [j - dj, j] }); i -= di; j -= dj; }
  return pairs;
}

// sounds: the string the voice was given, only with signs it knows; steps: how long each one lasts, with one extra at each end
export function timeWords(tokens, alone, sounds, steps) {
  const chars = [...sounds]; if (steps.length !== chars.length + 2) throw new Error(`the voice gave ${steps.length} times for ${chars.length} sounds`);
  const at = [0]; for (const d of steps) at.push(at.at(-1) + d); // at[k + 1] is where sound k starts
  const said = []; chars.forEach((c, k) => { if (/[\s.,!?;:…—–"“”«»()¡¿-]/u.test(c)) return; const last = said.at(-1); if (last && last.to === k) { last.text += c; last.to = k + 1; } else said.push({ text: c, from: k, to: k + 1 }); });
  const lead = Math.min(LEAD, steps[0]), sec = k => Math.max(0, (at[k + 1] - lead) * FRAME / RATE);
  const out = tokens.map(text => ({ text }));
  for (const p of pairUp(alone, said.map(s => s.text))) {
    const [a, b] = p.words, [c, d] = p.said; if (a === b || c === d) continue;
    const s = sec(said[c].from), e = sec(said[d - 1].to), size = alone.slice(a, b).map(x => Math.max(1, bare(x).length)), sum = size.reduce((x, y) => x + y, 0); let t = s;
    for (let i = a; i < b; i++) { out[i].start = t; t += (e - s) * size[i - a] / sum; out[i].end = t; }
  }
  // a word that was not said, such as a lone sign, takes no time and sits after the one before it
  out.forEach((w, i) => { if (w.start === undefined) w.start = w.end = i ? out[i - 1].end : 0; });
  return out;
}

// ---------- the sound ----------
const WIN = RATE / 100; // the sound is measured in steps of 10 ms
function loudness(samples) { const out = new Float32Array(Math.floor(samples.length / WIN)); for (let i = 0; i < out.length; i++) { let s = 0; for (let k = i * WIN; k < (i + 1) * WIN; k++) s += samples[k] * samples[k]; out[i] = Math.sqrt(s / WIN); } return out; }
const endsPhrase = t => /[.,;:!?…—–]["'”’)\]]*$/.test(t);

// The voice says how long it plans each sound, and after a pause the real sound can be a tenth of a second away from the plan.
// So the first word after each pause is moved to where it is really heard, and the words behind it move with it.
export function anchor(samples, words) {
  const loud = loudness(samples); let shift = 0;
  return words.map((w, i) => {
    if (i === 0 || endsPhrase(words[i - 1].text)) {
      const at = Math.round(w.start * 100), a = Math.max(0, at - 28), b = Math.min(loud.length - 1, at + 22); let low = a, top = 0;
      for (let k = a; k <= Math.min(b, at + 8); k++) if (loud[k] <= loud[low]) low = k; for (let k = low; k <= Math.min(loud.length - 1, at + 35); k++) top = Math.max(top, loud[k]);
      shift = 0;
      if (top > 0 && loud[low] < top * .12) { const line = loud[low] + (top - loud[low]) * .1; for (let k = low; k <= b; k++) if (loud[k] > line && (loud[k + 1] ?? 1) > line) { shift = k / 100 - w.start; break; } }
    }
    return { text: w.text, start: Math.max(0, w.start + shift), end: Math.max(0, w.end + shift) };
  });
}

// Shortens the long silences and moves the words with them. Returns new samples and new words.
export function tighten(samples, words, { sentence = PAUSE.sentence, comma = PAUSE.comma, edge = 0.03 } = {}) {
  const loud = loudness(samples), end = samples.length / RATE, cuts = [], peak = loud.reduce((a, b) => Math.max(a, b), 0);
  let last = Math.min(loud.length, Math.ceil(words.at(-1).end * 100)); while (last < loud.length && loud[last] > peak * .02) last++; // let the last word fade out
  if (words[0].start > edge) cuts.push([0, words[0].start - edge]);
  for (let i = 1; i < words.length; i++) {
    const a = words[i - 1].end, b = words[i].start, keep = /[.!?…]["'”’)\]]*$/.test(words[i - 1].text) ? sentence : comma;
    if (b - a > keep + .02) cuts.push([a + keep * .6, b - keep * .4]);
  }
  if (last / 100 + edge < end) cuts.push([last / 100 + edge, end]);
  const moved = t => { let less = 0; for (const [a, b] of cuts) { if (t >= b) less += b - a; else if (t > a) less += t - a; } return t - less; };
  const keep = []; let p = 0; for (const [a, b] of cuts) { keep.push([p, Math.round(a * RATE)]); p = Math.round(b * RATE); } keep.push([p, samples.length]);
  const out = new Float32Array(keep.reduce((n, [a, b]) => n + b - a, 0)), fade = Math.round(RATE * .004); let o = 0;
  keep.forEach(([a, b]) => { out.set(samples.subarray(a, b), o); for (let k = 0; k < Math.min(fade, b - a); k++) { if (a > 0) out[o + k] *= k / fade; if (b < samples.length) out[o + b - a - 1 - k] *= k / fade; } o += b - a; }); // no clicks where it was cut
  return { samples: out, words: words.map(w => ({ text: w.text, start: moved(w.start), end: moved(w.end) })) };
}
export function wav(samples) {
  const b = Buffer.alloc(44 + samples.length * 2); b.write('RIFF', 0); b.writeUInt32LE(36 + samples.length * 2, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(RATE, 24); b.writeUInt32LE(RATE * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(samples.length * 2, 40);
  for (let i = 0; i < samples.length; i++) b.writeInt16LE(Math.round(Math.max(-1, Math.min(1, samples[i])) * 32767), 44 + i * 2);
  return b;
}
// times that the kit accepts: in order, never negative, never past the end
export function tidy(words, end) {
  let t = 0; return words.map(w => { const start = Math.min(end, Math.max(t, w.start)), stop = Math.min(end, Math.max(start, w.end)); t = start; return { text: w.text, start: +start.toFixed(3), end: +stop.toFixed(3) }; });
}

// ---------- the voice ----------
async function load(folder) {
  const need = createRequire(path.join(folder, 'package.json')), get = async n => import(pathToFileURL(need.resolve(n)).href), pick = m => m.default ?? m;
  // the library must be the same copy that kokoro-js uses
  const near = createRequire(need.resolve('kokoro-js')), hf = pick(await import(pathToFileURL(near.resolve('@huggingface/transformers')).href));
  hf.env.allowRemoteModels = false; hf.env.allowLocalModels = true; hf.env.localModelPath = folder + path.sep; hf.env.useFSCache = false;
  const { KokoroTTS } = await get('kokoro-js'), { phonemize } = pick(await import(pathToFileURL(near.resolve('phonemizer')).href));
  const threads = Math.max(1, Math.min(6, (availableParallelism?.() ?? cpus().length) - 1)); // more than six is not faster, it only heats the computer
  const tts = new KokoroTTS(await hf.StyleTextToSpeech2Model.from_pretrained('model', { dtype: 'q8', device: 'cpu', session_options: { intraOpNumThreads: threads, interOpNumThreads: 1 } }), await hf.AutoTokenizer.from_pretrained('model'));
  const known = new Set(Object.keys(JSON.parse(readFileSync(path.join(folder, 'model', 'tokenizer.json'), 'utf8')).model.vocab)), heard = {};
  const model = tts.model, tokenizer = tts.tokenizer;
  tts.model = async x => { const r = await model(x); heard.steps = r.durations && Array.from(r.durations.data ?? r.durations, Number); return r; };
  tts.tokenizer = (text, o) => { heard.sounds = [...text].filter(c => known.has(c)).join(''); return tokenizer(text, o); };
  const memo = new Map(), alone = async w => { if (!memo.has(w)) memo.set(w, (await phonemize(w.replace(/[^\p{L}\p{N}'’.%$€£-]/gu, ' ').trim() || w, 'en-us')).join(' ')); return memo.get(w); };
  return async (text, voice, speed) => {
    const sound = await tts.generate(text, { voice, speed }), samples = sound.audio, tokens = wordsOf(text), sounds = []; for (const t of tokens) sounds.push(await alone(t));
    if (!heard.steps) throw new Error('this copy of the voice does not give word times'); return { samples, words: timeWords(tokens, sounds, heard.sounds, heard.steps), sounds: heard.sounds };
  };
}

export async function speakAll({ folder, text, voice, speed = 1, news = () => {}, raw = false }) {
  const chunks = chunksOf(clean(text)); if (!chunks.length) throw new Error('there is nothing to say');
  const say = await load(folder), parts = [], words = []; let at = 0; news({ percent: 5 });
  for (const [i, c] of chunks.entries()) {
    const one = await say(c.text, voice, speed), r = raw ? one : tighten(one.samples, anchor(one.samples, one.words)), gap = new Float32Array(Math.round((i === chunks.length - 1 ? .12 : c.pause - .06) * RATE));
    r.words.forEach(w => words.push({ text: w.text, start: w.start + at, end: w.end + at })); parts.push(r.samples, gap); at += (r.samples.length + gap.length) / RATE; news({ percent: Math.round(5 + 95 * (i + 1) / chunks.length) });
  }
  const all = new Float32Array(parts.reduce((a, b) => a + b.length, 0)); let o = 0; for (const p of parts) { all.set(p, o); o += p.length; }
  return { samples: all, seconds: all.length / RATE, words: tidy(words, all.length / RATE) };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const [folder, textFile, outWav, voice, speed] = process.argv.slice(2), news = o => process.stdout.write(JSON.stringify(o) + '\n');
  try {
    const r = await speakAll({ folder, text: readFileSync(textFile, 'utf8'), voice, speed: Number(speed) || 1, news }), list = outWav.replace(/\.wav$/i, '') + '.words.json';
    mkdirSync(path.dirname(outWav), { recursive: true }); writeFileSync(outWav + '.part', wav(r.samples)); writeFileSync(list, JSON.stringify(r.words, null, 1)); renameSync(outWav + '.part', outWav);
    // everything is written. The voice library can crash while it says goodbye (seen on Macs), so nobody waits for that goodbye
    process.stdout.write(JSON.stringify({ done: true, seconds: r.seconds, words: list }) + '\n', () => process.kill(process.pid, 'SIGKILL'));
  } catch (e) { news({ error: String(e?.message || e).slice(0, 400) }); process.exit(1); }
}
