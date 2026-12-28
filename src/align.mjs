// Word timings: the renderer places shots and captions where each word is spoken.
// words.json is a plain array: [{ "text": "Every", "start": 0.12, "end": 0.4 }, ...]
//
// Three ways to get it:
//   estimate  no extra tools. Spreads the words of the script over the speech found in the audio (or over a reading-speed
//             duration when there is no audio). Good for storyboards and drafts, can drift by a few tenths of a second.
//   whisper   whisper.cpp (`whisper-cli`) with a ggml model you downloaded yourself. Exact word times.
//   file      bring your own words.json (any tool), or whisper.cpp JSON: it is detected and converted.
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { run, ffmpeg, duration, norm, findOnPath } from './util.mjs';
import { findWhisperModel, modelHelp, cliHelp, modelUrl, RECOMMENDED } from './whisper-model.mjs';

export const DEFAULT_WPS = 2.6; // words per second of a calm narrator, used when there is no audio to measure

// script.txt -> clean text. Lines starting with # are comments; [bracketed notes] are removed; *markers* keep the word.
export function scriptText(raw) {
  return raw.replace(/\r/g, '').split('\n').filter(l => !/^\s*#/.test(l)).join('\n').replace(/\[[^\]]*\]/g, ' ').replace(/\*([^*]+)\*/g, '$1').replace(/[ \t]+/g, ' ').trim();
}

// how long a word takes relative to the others: letters, plus pause weight for punctuation
function weight(token) {
  const letters = token.replace(/[^\p{L}\p{N}]/gu, '').length;
  let w = 1.5 + letters; // every word costs something even when it is short
  if (/[.!?…]["')\]]*$/.test(token)) w += 5;
  else if (/[,;:\u2014-]["')\]]*$/.test(token)) w += 2.2;
  return { w, pauseAfter: /[.!?…]["')\]]*$/.test(token) ? 0.32 : /[,;:]["')\]]*$/.test(token) ? 0.14 : 0 };
}

// where speech starts and ends in an audio file (leading and trailing silence trimmed)
export function speechSpan(audio) {
  const total = duration(audio);
  const r = run('ffmpeg', ['-v', 'info', '-i', audio, '-af', 'silencedetect=noise=-38dB:d=0.25', '-f', 'null', '-'], { stdio: ['ignore', 'pipe', 'pipe'] });
  const log = r.stderr || '';
  const starts = [...log.matchAll(/silence_start: ([\d.]+)/g)].map(m => +m[1]);
  const ends = [...log.matchAll(/silence_end: ([\d.]+)/g)].map(m => +m[1]);
  let start = 0, end = total;
  if (starts.length && starts[0] < 0.05 && ends.length) start = ends[0];            // silence at the very start
  if (starts.length > ends.length) end = starts[starts.length - 1];                    // silence that runs to the end
  if (end - start < total * 0.3) { start = 0; end = total; }                           // detection looks wrong: do not trust it
  return { start, end, total };
}

export function estimateWords(text, { audio = null, wps = DEFAULT_WPS } = {}) {
  const tokens = text.split(/\s+/).filter(t => norm(t));
  if (!tokens.length) throw new Error('the script has no words');
  const ws = tokens.map(weight);
  const pauses = ws.reduce((a, x) => a + x.pauseAfter, 0);
  let start = 0.25, span;
  if (audio) { const s = speechSpan(audio); start = s.start; span = s.end - s.start; }
  else span = tokens.length / wps + pauses;
  const sum = ws.reduce((a, x) => a + x.w, 0), speak = Math.max(0.5, span - pauses);
  let t = start; const out = [];
  tokens.forEach((tok, i) => {
    const d = ws[i].w / sum * speak;
    out.push({ text: tok, start: +t.toFixed(3), end: +(t + d).toFixed(3) });
    t += d + ws[i].pauseAfter;
  });
  return out;
}

// whisper.cpp JSON ({ transcription: [{ text, offsets: { from, to } }] }) or ours; always returns our shape
export function readWords(file) {
  const j = JSON.parse(readFileSync(file, 'utf8'));
  const arr = Array.isArray(j) ? j : j.transcription;
  if (!Array.isArray(arr)) throw new Error(`${file}: expected an array of words or a whisper.cpp JSON`);
  const words = arr.map(w => w.offsets
    ? { text: String(w.text).trim(), start: w.offsets.from / 1000, end: w.offsets.to / 1000 }
    : { text: String(w.text).trim(), start: Number(w.start), end: Number(w.end) });
  const bad = words.find(w => !w.text ? false : !(w.end >= w.start) || Number.isNaN(w.start));
  if (bad) throw new Error(`${file}: a word has no valid start/end: ${JSON.stringify(bad)}`);
  return words.filter(w => norm(w.text));
}

export function whisperWords(audio, { model, language = 'en', env = process.env, home } = {}) {
  const found = findWhisperModel({ flag: model, env, home, language }), cli = findOnPath('whisper-cli', { env });
  const problems = [];
  if (!cli) problems.push(cliHelp());
  if (!found.ok) { const h = modelHelp(found); problems.push(`${h.headline}\n${h.steps}`); }
  if (problems.length) throw new Error(problems.join('\n\n'));
  const tmp = mkdtempSync(path.join(tmpdir(), 'explainkit-'));
  try {
    ffmpeg(['-i', audio, '-ar', '16000', '-ac', '1', path.join(tmp, 'a.wav')], 'audio conversion');
    // -ml 1: one word per segment. -mc 0: no context between windows (with context whisper skipped whole sentences and times drifted)
    const r = run(cli, ['-m', found.file, '-l', language, '-ml', '1', '-sow', '-mc', '0', '-oj', '-of', path.join(tmp, 'p'), '-np', '-t', '4', path.join(tmp, 'a.wav')], { stdio: ['ignore', 'ignore', 'pipe'] });
    if (r.status !== 0) {
      const tail = (r.stderr || '').slice(-300);
      throw new Error(`whisper-cli failed: ${tail}${/model|tensor|magic/i.test(tail) ? `\nThe model file may be damaged or incomplete: ${found.file} is ${found.bytes} bytes, ${RECOMMENDED.file} is ${RECOMMENDED.bytes}. Download it again from ${modelUrl(RECOMMENDED.file)}` : ''}`);
    }
    return readWords(path.join(tmp, 'p.json'));
  } finally { rmSync(tmp, { recursive: true, force: true }); }
}

// The recognizer gives the times, the script gives the words: it may hear "tons" for "tonnes", or "mine cart" for "minecart",
// and the captions, the shots and the "when" of every event are written with the words of the script.
// Both are compared letter by letter. If the audio says something else altogether, what was heard is kept.
export function timeScript(heard, text) {
  const words = text.split(/\s+/).filter(t => norm(t)), a = [], b = []; words.forEach((t, i) => { for (const c of norm(t)) a.push([c, i]); });
  heard.forEach(h => { const l = [...norm(h.text)]; l.forEach((c, k) => b.push([c, h.start + (h.end - h.start) * k / l.length, h.start + (h.end - h.start) * (k + 1) / l.length])); });
  const n = a.length, m = b.length; if (!n || !m || n * m > 2e8) return heard;
  const from = new Uint8Array((n + 1) * (m + 1)); let row = Uint32Array.from({ length: m + 1 }, (_, j) => j); from.fill(2, 0, m + 1);
  for (let i = 1; i <= n; i++) { const next = new Uint32Array(m + 1); next[0] = i; from[i * (m + 1)] = 1; for (let j = 1; j <= m; j++) { const d = row[j - 1] + (a[i - 1][0] === b[j - 1][0] ? 0 : 1.5), u = row[j] + 1, l = next[j - 1] + 1, best = Math.min(d, u, l); next[j] = best; from[i * (m + 1) + j] = best === d ? 0 : best === u ? 1 : 2; } row = next; }
  const hit = words.map(() => ({ n: 0, start: Infinity, end: 0 })); let same = 0; for (let i = n, j = m; i > 0 && j > 0;) { const k = from[i * (m + 1) + j]; if (k === 0) { if (a[i - 1][0] === b[j - 1][0]) { const h = hit[a[i - 1][1]]; h.n++; same++; h.start = Math.min(h.start, b[j - 1][1]); h.end = Math.max(h.end, b[j - 1][2]); } i--; j--; } else if (k === 1) i--; else j--; }
  if (same < Math.max(n, m) * .6) return heard;
  const out = words.map((t, i) => (hit[i].n * 2 >= norm(t).length ? { text: t, start: hit[i].start, end: hit[i].end } : { text: t })), last = heard[heard.length - 1].end;
  for (let i = 0; i < out.length; i++) if (out[i].start === undefined) { // not recognized, such as a number read aloud: it takes the time between its neighbours
    let j = i; while (j < out.length && out[j].start === undefined) j++; const s = i ? out[i - 1].end : heard[0].start, e = Math.max(s, j < out.length ? out[j].start : last), w = out.slice(i, j).map(x => weight(x.text).w), sum = w.reduce((x, y) => x + y, 0); let t = s; for (let k = i; k < j; k++) { out[k].start = t; t += (e - s) * w[k - i] / sum; out[k].end = t; }
  }
  for (let i = 1; i < out.length; i++) { out[i].start = Math.max(out[i].start, out[i - 1].start); out[i].end = Math.max(out[i].end, out[i].start); } return out.map(w => ({ text: w.text, start: +w.start.toFixed(3), end: +w.end.toFixed(3) }));
}

export function writeWords(file, words) { writeFileSync(file, JSON.stringify(words, null, 1)); }
