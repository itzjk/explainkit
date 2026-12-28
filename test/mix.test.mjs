import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { mix, resolveMixAnchors } from '../src/mix.mjs';
import { ffmpeg, run } from '../src/util.mjs';
import { SOUNDS, synth } from '../src/synth.mjs';
import { TUNES, compose } from '../src/music.mjs';

const words = [
  { text: 'Now',    start: 1.0, end: 1.3 },
  { text: 'it',     start: 1.4, end: 1.5 },
  { text: 'floats', start: 1.6, end: 2.0 },
  { text: 'gently', start: 2.1, end: 2.6 },
];

test('plain number at passes through unchanged', () => {
  const cfg = { music: [], hits: [{ file: 'synth:boom', at: 9.0 }], musicVolume: 0.22, hitVolume: 0.5, tail: 1.4, lufs: -14 };
  const out = resolveMixAnchors(cfg, words);
  assert.equal(out.hits[0].at, 9.0);
});

test('plain number music from passes through unchanged', () => {
  const cfg = { music: [{ file: 'synth:pad', from: 0 }], hits: [], musicVolume: 0.22, hitVolume: 0.5, tail: 1.4, lufs: -14 };
  const out = resolveMixAnchors(cfg, words);
  assert.equal(out.music[0].from, 0);
});

test('word anchor in hit resolves to the start second of the first matching word', () => {
  const cfg = { music: [], hits: [{ file: 'synth:boom', at: { words: 'Now it floats' } }], musicVolume: 0.22, hitVolume: 0.5, tail: 1.4, lufs: -14 };
  const out = resolveMixAnchors(cfg, words);
  assert.equal(out.hits[0].at, 1.0);
});

test('word anchor in music from resolves to the start second of the first matching word', () => {
  const cfg = { music: [{ file: 'synth:pad', from: { words: 'it floats' } }], hits: [], musicVolume: 0.22, hitVolume: 0.5, tail: 1.4, lufs: -14 };
  const out = resolveMixAnchors(cfg, words);
  assert.equal(out.music[0].from, 1.4);
});

test('anchor is matched after normalizing punctuation and case', () => {
  const cfg = { music: [], hits: [{ file: 'synth:tick', at: { words: 'NOW IT' } }], musicVolume: 0.22, hitVolume: 0.5, tail: 1.4, lufs: -14 };
  const out = resolveMixAnchors(cfg, words);
  assert.equal(out.hits[0].at, 1.0);
});

test('a missing anchor throws an error that names it', () => {
  const cfg = { music: [], hits: [{ file: 'synth:boom', at: { words: 'never said this' } }], musicVolume: 0.22, hitVolume: 0.5, tail: 1.4, lufs: -14 };
  assert.throws(() => resolveMixAnchors(cfg, words), /mix\.json: anchor not found.*never said this/);
});

test('other fields on a hit entry are preserved after resolution', () => {
  const cfg = { music: [], hits: [{ file: 'synth:tick', at: { words: 'gently' }, volume: 0.8 }], musicVolume: 0.22, hitVolume: 0.5, tail: 1.4, lufs: -14 };
  const out = resolveMixAnchors(cfg, words);
  assert.equal(out.hits[0].volume, 0.8);
  assert.equal(out.hits[0].at, 2.1);
});

test('empty words with no anchors returns cfg unchanged', () => {
  const cfg = { music: [{ file: 'synth:pad', from: 0 }], hits: [{ file: 'synth:boom', at: 5 }], musicVolume: 0.22, hitVolume: 0.5, tail: 1.4, lufs: -14 };
  const out = resolveMixAnchors(cfg, []);
  assert.equal(out.hits[0].at, 5);
  assert.equal(out.music[0].from, 0);
});

test('the output sample rate is 48000 Hz even though loudnorm upsamples internally', () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'ek-mix-'));
  const voiceFile = path.join(dir, 'voice.wav');
  ffmpeg(['-f', 'lavfi', '-i', 'anullsrc=r=44100:cl=mono', '-t', '2', voiceFile], 'test-voice');
  const result = mix(dir, { voice: voiceFile, total: 2 });
  const probe = run('ffprobe', ['-v', 'error', '-show_entries', 'stream=sample_rate', '-of', 'csv=p=0', result.file]).stdout.trim();
  assert.equal(probe, '48000');
});

test('every built-in sound can be made, and is not silent', () => {
  const d = mkdtempSync(path.join(tmpdir(), 'ek-synth-'));
  for (const name of SOUNDS) { const f = synth(`synth:${name}`, d, 3), heard = run('ffmpeg', ['-i', f, '-af', 'volumedetect', '-f', 'null', '-']); const peak = +/max_volume: (-?[\d.]+)/.exec(heard.stderr || heard)?.[1]; assert.ok(peak > -40, `${name}: ${peak} dB`); }
});

test('a tune is the same for the same name and different for another one', () => {
  for (const mood of TUNES) {
    const a = compose(mood, 'one', 4), b = compose(mood, 'one', 4), c = compose(mood, 'two', 4);
    assert.deepEqual(a.left, b.left, mood); assert.notDeepEqual(a.left, c.left, mood);
    let sum = 0, peak = 0; for (const x of a.left) { sum += x * x; peak = Math.max(peak, Math.abs(x)); }
    assert.ok(Number.isFinite(sum) && Math.sqrt(sum / a.left.length) > .04, `${mood} is too quiet`); assert.ok(peak < 1, `${mood} clips`);
  }
});
