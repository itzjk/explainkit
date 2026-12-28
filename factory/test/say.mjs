// Gets the voice in an installed copy and makes it speak:  node test/say.mjs <.explainkit folder> [text file] [wav file]
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { pathToFileURL } from 'node:url';
import path from 'node:path';

const root = path.resolve(process.argv[2]); process.env.EXPLAINKIT_DIR = root; const { current } = JSON.parse(readFileSync(path.join(root, 'current.json'), 'utf8'));
const voice = await import(pathToFileURL(path.join(root, 'versions', current, 'app', 'voice.mjs')).href), tmp = mkdtempSync(path.join(tmpdir(), 'explainkit-say-')), text = process.argv[3] || path.join(tmp, 'a.txt'), wav = process.argv[4] || path.join(tmp, 'a.wav');
if (!process.argv[3]) writeFileSync(text, 'In this town, everyone is poor, except me. I own the only well. In 1912 a girl asked me why.');
let last = -1; const t0 = Date.now(); await voice.prepare(p => { if (p.percent >= last + 10 || p.percent === 100) { last = p.percent; console.log(`${p.percent}% ${p.says}`); } }); console.log(`prepared in ${Math.round((Date.now() - t0) / 1000)} s, ready: ${voice.ready()}`);
const t1 = Date.now(), r = await voice.speak(text, wav), want = readFileSync(text, 'utf8').trim().split(/\s+/).length; console.log(`${r.seconds.toFixed(1)} s of voice in ${((Date.now() - t1) / 1000).toFixed(1)} s, ${r.words.length} words, last one ends at ${r.words.at(-1).end}`);
const good = voice.ready() && existsSync(r.file) && r.words.length === want && r.words.every((w, i) => w.end >= w.start && (!i || w.start >= r.words[i - 1].start)); console.log(good ? 'the voice works' : 'THE VOICE IS WRONG'); rmSync(tmp, { recursive: true, force: true }); process.exit(good ? 0 : 1);
