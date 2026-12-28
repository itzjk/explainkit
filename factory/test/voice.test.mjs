// The words and the times of the voice, without the voice: the model is not needed for these.
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { RATE, anchor, chunksOf, clean, pairUp, tidy, tighten, timeWords, wav, wordsOf } from '../app/voice-worker.mjs';
import { ready, speak, voices } from '../app/voice.mjs';

const TEXT = '# a note\nIn this town, *everyone* is poor, except me. [laughs] I own the only well.\n\nMr. Bell came on day 29. "Why?" he asked. No line. No coins.';
test('the words are the ones the kit takes from the script', async t => {
  assert.equal(clean(TEXT).includes('note'), false); assert.deepEqual(wordsOf(clean(TEXT)).slice(0, 5), ['In', 'this', 'town,', 'everyone', 'is']);
  const kit = [process.env.EXPLAINKIT_KIT, new URL('../../explainkit', import.meta.url).pathname, new URL('../..', import.meta.url).pathname].find(k => k && existsSync(`${k}/src/align.mjs`)); if (!kit) return t.skip('the kit is not beside it');
  const { scriptText, estimateWords } = await import(`${kit}/src/align.mjs`); assert.equal(clean(TEXT), scriptText(TEXT)); return assert.deepEqual(wordsOf(clean(TEXT)), estimateWords(scriptText(TEXT)).map(w => w.text));
});
test('short sentences travel together, long ones are cut, and no word is lost', () => {
  const long = `${'and then he walked to the river, '.repeat(20)}and stopped.`, c = chunksOf(clean(`${TEXT}\n\n${long}`)); assert.deepEqual(c.flatMap(x => wordsOf(x.text)), wordsOf(clean(`${TEXT}\n\n${long}`))); for (const x of c) assert.ok(x.text.length <= 300, x.text); assert.ok(!c.some(x => /^(No line\.|Mr\.)$/.test(x.text)));
  assert.equal(chunksOf('Hi.').length, 1); assert.equal(chunksOf('').length, 0);
});
test('words that sound as several, or that melt into one', () => {
  const p = pairUp(['ɪn', 'nˈaɪntˈiːn twˈɛlv', 'ʌv', 'ðə', 'dˈɔːɹ'], ['ɪn', 'nˈaɪntiːn', 'twˈɛlv', 'ʌvðə', 'dˈoːɹ']); assert.deepEqual(p.map(x => [...x.words, ...x.said]), [[0, 1, 0, 1], [1, 2, 1, 3], [2, 4, 3, 4], [4, 5, 4, 5]]);
});
test('each word gets its place from how long its sounds last', () => {
  const w = timeWords(['a', 'bed'], ['ə', 'bɛd'], 'ə bɛd.', [4, 4, 2, 2, 4, 2, 8, 3]), step = 600 / RATE; assert.equal(w.length, 2); assert.ok(Math.abs(w[0].start - 1 * step) < 1e-9); assert.ok(Math.abs(w[1].start - 7 * step) < 1e-9); assert.ok(Math.abs(w[1].end - 15 * step) < 1e-9); assert.throws(() => timeWords(['a'], ['ə'], 'ə', [1, 1]));
});
const tone = (list, seconds) => { const s = new Float32Array(Math.round(seconds * RATE)); for (const [a, b] of list) for (let i = Math.round(a * RATE); i < b * RATE; i++) s[i] = Math.sin(i / 8) * .5; return s; };
test('after a pause a word is moved to where it is really heard', () => { const r = anchor(tone([[.1, .5], [1.0, 1.5]], 1.8), [{ text: 'one.', start: .1, end: .5 }, { text: 'two', start: 1.12, end: 1.3 }, { text: 'three', start: 1.35, end: 1.55 }]); assert.ok(Math.abs(r[1].start - 1.0) <= .011, String(r[1].start)); assert.ok(Math.abs(r[2].start - 1.23) <= .011, 'the words behind it move with it'); });
test('long silences get shorter and the words stay on their sound', () => {
  const s = tone([[.4, .8], [2.0, 2.5]], 3.5), r = tighten(s, [{ text: 'one.', start: .4, end: .8 }, { text: 'two.', start: 2.0, end: 2.5 }]), at = Math.round(r.words[1].start * RATE); assert.ok(r.samples.length < 1.6 * RATE, String(r.samples.length / RATE)); assert.ok(Math.abs(r.words[1].start - r.words[0].end - .28) < .01);
  const loud = (a, b) => { let m = 0; for (let i = a; i < b; i++) m = Math.max(m, Math.abs(r.samples[i])); return m; }; assert.ok(loud(at, at + 240) > .3, 'the sound begins where the word says'); assert.ok(loud(at - 720, at - 120) < .01, 'and not before');
});
test('times in order, inside the sound, and a wav that says its length', () => { assert.deepEqual(tidy([{ text: 'a', start: -.1, end: .2 }, { text: 'b', start: -.2, end: 5 }], 1), [{ text: 'a', start: 0, end: .2 }, { text: 'b', start: 0, end: 1 }]); const b = wav(new Float32Array(RATE)); assert.equal(b.readUInt32LE(24), RATE); assert.equal(b.length, 44 + RATE * 2); });
test('only voices of the list', async () => { assert.ok(voices().length >= 5 && voices()[0].id === 'af_heart'); assert.equal(typeof ready(), 'boolean'); await assert.rejects(speak('a.txt', 'a.wav', { voice: '../../x' }), /does not exist/); });

// a voice library made of paper: it says the letters, and it crashes when the program ends, as the real one does on some Macs
test('a voice that crashes while it says goodbye is still a whole voice', async () => {
  const root = mkdtempSync(path.join(tmpdir(), 'ek-voice-')), voice = path.join(root, 'voice'), lib = (name, text) => { const d = path.join(voice, 'node_modules', name); mkdirSync(d, { recursive: true }); writeFileSync(path.join(d, 'package.json'), JSON.stringify({ name, type: 'module', exports: './index.js' })); writeFileSync(path.join(d, 'index.js'), text); };
  mkdirSync(path.join(voice, 'model'), { recursive: true }); writeFileSync(path.join(voice, 'package.json'), '{}'); writeFileSync(path.join(voice, 'model', 'tokenizer.json'), JSON.stringify({ model: { vocab: Object.fromEntries([...'abcdefghijklmnopqrstuvwxyz '].map((c, i) => [c, i])) } }));
  lib('phonemizer', 'export const phonemize = async w => [w.toLowerCase()];'); lib('@huggingface/transformers', "export const env = {}, AutoTokenizer = { from_pretrained: async () => t => t }, StyleTextToSpeech2Model = { from_pretrained: async () => async x => ({ durations: { data: Array(x.length + 2).fill(4) } }) }; process.on('exit', () => process.abort());");
  lib('kokoro-js', "export class KokoroTTS { constructor(m, t) { this.model = m; this.tokenizer = t; } async generate(text) { const s = text.toLowerCase().replace(/[^a-z ]/g, ''); this.tokenizer(s); await this.model(s); return { audio: Float32Array.from({ length: (s.length + 2) * 2400 }, (_, i) => Math.sin(i / 9) * .3) }; } }");
  const before = process.env.EXPLAINKIT_DIR; process.env.EXPLAINKIT_DIR = root; const text = path.join(root, 'a.txt'); writeFileSync(text, 'One two three.');
  try { const r = await speak(text, path.join(root, 'a.wav')); assert.deepEqual(r.words.map(w => w.text), ['One', 'two', 'three.']); assert.ok(readFileSync(r.file).length > 44); } finally { if (before === undefined) delete process.env.EXPLAINKIT_DIR; else process.env.EXPLAINKIT_DIR = before; rmSync(root, { recursive: true, force: true }); }
});
