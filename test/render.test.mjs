import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, statSync, mkdtempSync, existsSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { prepare } from '../src/project.mjs';
import { openStage, video, FPS, splitFrames, defaultJobs } from '../src/render.mjs';
import { mix } from '../src/mix.mjs';
import { duration, run } from '../src/util.mjs';

const EXAMPLES = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'examples');

for (const name of readdirSync(EXAMPLES)) {
  test(`example "${name}": every shot renders without page errors, at the start, middle and end of the shot`, async () => {
    const d = prepare(path.join(EXAMPLES, name)), st = await openStage(d);
    try {
      const hashes = new Set();
      for (const s of d.shots) for (const f of [.05, .5, .95]) {
        const t = s.s + (s.e - s.s) * f, buf = await st.frame(Math.min(t, d.fin - .01));
        assert.ok(buf.length > 8000, `${name}: frame at ${t.toFixed(1)} s is nearly empty (${buf.length} bytes)`);
        hashes.add(buf.length + ':' + buf.subarray(2000, 2064).toString('hex'));
      }
      assert.deepEqual(st.errors, [], `${name}: errors in the page`);
      assert.ok(hashes.size > d.shots.length, `${name}: shots look identical to each other`);
    } finally { await st.close(); }
  });
}

test('the same time always gives the same frame (stills are reproducible)', async () => {
  const d = prepare(path.join(EXAMPLES, 'boat')), st = await openStage(d);
  try { const a = await st.frame(20.3), b = await st.frame(20.3); assert.ok(a.equals(b)); } finally { await st.close(); }
});

test('an unknown scene name is reported with its name', async () => {
  const d = prepare(path.join(EXAMPLES, 'boat')); d.shots[0].scene = 'doesNotExist';
  const st = await openStage(d);
  try { await assert.rejects(() => st.frame(0.5), /unknown scene: doesNotExist/); } finally { await st.close(); }
});

test('mix without narration makes an audio track of the video length, near the target loudness', () => {
  const dir = path.join(EXAMPLES, 'lighthouse'), d = prepare(dir);
  const r = mix(dir, { voice: null, total: Math.min(d.fin, 12) });
  assert.ok(Math.abs(duration(r.file) - 12) < 0.2, `duration ${duration(r.file)}`);
  const l = run('ffmpeg', ['-v', 'info', '-i', r.file, '-af', 'ebur128', '-f', 'null', '-'], { stdio: ['ignore', 'pipe', 'pipe'] }).stderr;
  const lufs = Number(/Integrated loudness:\s+I:\s+(-?[\d.]+)/.exec(l)?.[1]);
  assert.ok(lufs > -17 && lufs < -11, `integrated loudness ${lufs} LUFS`);
});

test('the encoded video keeps every frame the stage drew (no frames lost to -shortest)', async () => {
  const dir = path.join(EXAMPLES, 'boat'), d = prepare(dir), out = mkdtempSync(path.join(tmpdir(), 'ek-'));
  const m = mix(dir, { voice: null, total: d.fin });
  // Non-integer boundary: ceil(10.95 * 30) = 329, floor(10 * 30) = 300 → 29 frames.
  // Before the fix -shortest trimmed to 28 because audio was 0.95 s while video was 29/30 s.
  const from = 10, to = 10.95;
  const expected = Math.ceil(to * FPS) - Math.floor(from * FPS);
  const r = await video(d, out, { audio: m.file, from, to, log: () => {} });
  const got = parseInt(run('ffprobe', ['-v', 'error', '-select_streams', 'v:0',
    '-show_entries', 'stream=nb_frames', '-of', 'csv=p=0', r.file]).stdout, 10);
  assert.equal(got, expected);
});

test('a 2 second clip renders to a 1080x1920 H.264 file with sound', async () => {
  const dir = path.join(EXAMPLES, 'boat'), d = prepare(dir), out = mkdtempSync(path.join(tmpdir(), 'ek-'));
  const m = mix(dir, { voice: null, total: d.fin });
  const r = await video(d, out, { audio: m.file, from: 10, to: 12, log: () => {} });
  const p = run('ffprobe', ['-v', 'error', '-show_entries', 'stream=codec_name,width,height', '-of', 'csv=p=0', r.file]).stdout;
  assert.match(p, /h264,1080,1920/); assert.match(p, /aac/);
  assert.ok(Math.abs(duration(r.file) - 2) < 0.2);
});

test('splitFrames covers every frame once, in order, with no empty chunk', () => {
  for (const [a, b, jobs] of [[0, 1933, 4], [300, 329, 4], [0, 3, 8], [10, 10, 4], [0, 100, 1]]) {
    const chunks = splitFrames(a, b, jobs), flat = chunks.flatMap(([x, y]) => Array.from({ length: y - x }, (_, k) => x + k));
    assert.deepEqual(flat, Array.from({ length: b - a }, (_, k) => a + k));
    assert.ok(chunks.length <= Math.max(1, jobs) && chunks.every(([x, y]) => y > x));
  }
});

test('defaultJobs stays at 1 for short videos and never passes 4 or half the cores', () => {
  assert.equal(defaultJobs(100, 16), 1);
  assert.equal(defaultJobs(100000, 64), 4);
  assert.equal(defaultJobs(100000, 4), 2);
  assert.equal(defaultJobs(100000, 1), 1);
});

test('a video rendered in parallel chunks has the same frame count and decodes cleanly across the joins', async () => {
  const d = prepare(path.join(EXAMPLES, 'boat')), out = mkdtempSync(path.join(tmpdir(), 'ek-'));
  const from = 10, to = 18, expected = Math.ceil(to * FPS) - Math.floor(from * FPS);
  const r = await video(d, out, { from, to, jobs: 3, log: () => {} });
  const probe = run('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-count_frames', '-show_entries', 'stream=nb_read_frames', '-of', 'csv=p=0', r.file]).stdout;
  assert.equal(parseInt(probe, 10), expected);
  const decode = run('ffmpeg', ['-v', 'error', '-i', r.file, '-f', 'null', '-']);
  assert.equal(decode.status, 0); assert.equal(decode.stderr.trim(), '');
  assert.deepEqual(readdirSync(out).filter(f => /part|parts/.test(f)), [], 'chunk files are cleaned up');
});

test('a chunked render draws the same frames as the single page path', async () => {
  const d = prepare(path.join(EXAMPLES, 'boat')), a = mkdtempSync(path.join(tmpdir(), 'ek-')), b = mkdtempSync(path.join(tmpdir(), 'ek-'));
  const one = await video(d, a, { from: 10, to: 14, jobs: 1, log: () => {} }), many = await video(d, b, { from: 10, to: 14, jobs: 4, log: () => {} });
  const psnr = run('ffmpeg', ['-i', one.file, '-i', many.file, '-lavfi', 'psnr', '-f', 'null', '-']).stderr;
  assert.ok(Number(/min:([\d.]+)/.exec(psnr)?.[1]) > 40, psnr.split('\n').at(-2));
});

test('jobs that are not a whole number of 1 or more are rejected before anything renders', async () => {
  const d = prepare(path.join(EXAMPLES, 'boat')), out = mkdtempSync(path.join(tmpdir(), 'ek-'));
  for (const jobs of [0, -2, 1.5, 'x']) await assert.rejects(() => video(d, out, { from: 1, to: 2, jobs, log: () => {} }), /jobs must be/);
});
