import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const BIN = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'bin', 'explainkit.mjs');
const cli = (...args) => spawnSync(process.execPath, [BIN, ...args], { encoding: 'utf8' });

function project(cfg = {}) {
  const d = mkdtempSync(path.join(tmpdir(), 'ek-'));
  writeFileSync(path.join(d, 'project.json'), JSON.stringify({ scenes: [], ...cfg }));
  writeFileSync(path.join(d, 'script.txt'), 'One two three. Four five six.');
  writeFileSync(path.join(d, 'plan.js'), "const PLAN = [['One two', 'title', { lines: ['HELLO'] }]];");
  return d;
}

test('--help lists --output with the three sizes', () => {
  const r = cli('--help');
  assert.equal(r.status, 0);
  assert.match(r.stdout, /--output 9:16\|4:5\|1:1/);
});

test('--output with an unknown size fails with the accepted sizes and does nothing else', () => {
  const d = project(), r = cli('align', d, '--output', '3:4');
  assert.equal(r.status, 1);
  assert.match(r.stderr, /error: unknown output "3:4"\. Use 9:16 \(1080x1920\), 4:5 \(1080x1350\), 1:1 \(1080x1080\)/);
  assert.ok(!existsSync(path.join(d, 'out', 'words.json')), 'a refused size must not write anything');
});

test('--output with a known size is accepted by the commands that read the project', () => {
  const d = project(), r = cli('align', d, '--output', '4:5');
  assert.equal(r.status, 0, r.stderr);
  assert.ok(existsSync(path.join(d, 'out', 'words.json')));
});

test('an unknown output in project.json fails the same way, and --output overrides it', () => {
  const d = project({ output: 'wide' });
  const bad = cli('align', d);
  assert.equal(bad.status, 1);
  assert.match(bad.stderr, /error: unknown output "wide"/);
  const fixed = cli('align', d, '--output', '1:1');
  assert.equal(fixed.status, 0, fixed.stderr);
});

test('--help lists --guides as a frames option', () => {
  assert.match(cli('--help').stdout, /frames <dir> --at 3,40,95 \[--guides\]/);
});

test('--help lists gallery as a command', () => {
  assert.match(cli('--help').stdout, /gallery \[--out path\]/);
});

test('--guides is refused by every command that is not frames, before it does any work, so a build never carries guides', () => {
  for (const command of ['build', 'render', 'sheet', 'gif', 'align', 'mix']) {
    const d = project(), r = cli(command, d, '--guides');
    assert.equal(r.status, 1, command);
    assert.match(r.stderr, /error: --guides only works with frames/, command);
    assert.ok(!existsSync(path.join(d, 'out')), `${command} created out/ before refusing`);
  }
  const rg = cli('gallery', '--guides');
  assert.equal(rg.status, 1, 'gallery --guides');
  assert.match(rg.stderr, /error: --guides only works with frames/, 'gallery --guides');
});

test('frames --guides writes the guided still and only that one; on a 4:5 project it is refused before Chromium starts', () => {
  const d = project(), ok = cli('frames', d, '--at', '1', '--guides');
  assert.equal(ok.status, 0, ok.stderr);
  assert.ok(existsSync(path.join(d, 'out', 'stills', 't0001000-guides.jpg')));
  assert.ok(!existsSync(path.join(d, 'out', 'stills', 't0001000.jpg')));
  const refused = cli('frames', project({ output: '4:5' }), '--at', '1', '--guides');
  assert.equal(refused.status, 1);
  assert.match(refused.stderr, /need the 9:16 output \(this project renders 4:5\)/);
});

test('build: estimates timings and says "approximate timings" when no out/words.json exists', () => {
  const d = project();
  const r = cli('build', d);
  assert.match(r.stdout, /approximate timings/);
  assert.ok(existsSync(path.join(d, 'out', 'words.json')));
});

test('build: uses existing out/words.json and says "(existing)", does not estimate', () => {
  const d = project();
  const words = [
    { text: 'One', start: 0.1, end: 0.4 }, { text: 'two', start: 0.5, end: 0.7 },
    { text: 'three.', start: 0.8, end: 1.1 }, { text: 'Four', start: 1.5, end: 1.8 },
    { text: 'five', start: 1.9, end: 2.1 }, { text: 'six.', start: 2.2, end: 2.6 },
  ];
  mkdirSync(path.join(d, 'out'));
  writeFileSync(path.join(d, 'out', 'words.json'), JSON.stringify(words));
  const r = cli('build', d);
  assert.match(r.stdout, /existing/);
  assert.doesNotMatch(r.stdout, /approximate timings/);
});

test('new creates all expected scaffold files', () => {
  const tmp = mkdtempSync(path.join(tmpdir(), 'ek-new-'));
  const dir = path.join(tmp, 'my-video');
  const r = cli('new', dir);
  assert.equal(r.status, 0, r.stderr);
  for (const f of ['script.txt', 'project.json', 'plan.js', 'scenes.js', 'mix.json', '.gitignore']) {
    assert.ok(existsSync(path.join(dir, f)), `new did not create ${f}`);
  }
});

test('new refuses to run in a directory that already has a project.json', () => {
  const tmp = mkdtempSync(path.join(tmpdir(), 'ek-new-'));
  const dir = path.join(tmp, 'my-video');
  cli('new', dir);
  const r = cli('new', dir);
  assert.equal(r.status, 1);
  assert.match(r.stderr, /already has a project/);
});

test('--help lists --jobs', () => {
  assert.match(cli('--help').stdout, /--jobs N renders N chunks at the same time/);
});

test('--jobs with anything but a whole number of 1 or more fails before any work', () => {
  for (const bad of ['0', '-1', '2.5', 'many', '']) {
    const d = project(), r = cli('render', d, `--jobs=${bad}`);
    assert.equal(r.status, 1, JSON.stringify(bad));
    assert.match(r.stderr, /error: --jobs must be a whole number of 1 or more/, JSON.stringify(bad));
    assert.ok(!existsSync(path.join(d, 'out')), 'nothing may be written');
  }
});

test('--jobs is refused by commands that do not render a video', () => {
  for (const command of ['sheet', 'gif', 'align', 'frames']) {
    const r = cli(command, project(), '--jobs', '2');
    assert.equal(r.status, 1, command);
    assert.match(r.stderr, /error: --jobs only works with build and render/, command);
  }
});

test('--jobs 1 and --jobs 3 both render a section to the same number of frames', () => {
  const root = path.resolve(path.dirname(BIN), '..', 'examples', 'boat');
  const counts = ['1', '3'].map(j => {
    const d = mkdtempSync(path.join(tmpdir(), 'ek-'));
    for (const f of ['project.json', 'script.txt', 'plan.js', 'scenes.js', 'mix.json']) spawnSync('cp', [path.join(root, f), d]);
    const r = cli('render', d, '--from', '5', '--to', '10', '--jobs', j);
    assert.equal(r.status, 0, r.stderr);
    return spawnSync('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-count_frames', '-show_entries', 'stream=nb_read_frames', '-of', 'csv=p=0', path.join(d, 'out', 'clip-5-10.mp4')], { encoding: 'utf8' }).stdout.trim().replace(/,$/, '');
  });
  assert.deepEqual(counts, ['150', '150']);
});
