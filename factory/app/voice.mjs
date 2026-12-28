// The voice that reads the script: Kokoro-82M (Apache-2.0), on this computer, free, with no account.
// It is got once, from the people who make it (npm and Hugging Face), checked, and kept in ~/.explainkit/voice.
// It gives the second in which each word is said, so the captions and the shots need no speech recognizer.
import { spawn } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statfsSync, unlinkSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { Trouble, environment, from, get, packages, places, readJson, writeJson } from '../install/setup.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url)), PACK = path.join(HERE, 'voice-package');
const REVISION = 'dd4401a9add81ac692d20e240d22ec9dda82cc29', MODEL = `https://huggingface.co/onnx-community/Kokoro-82M-v1.0-ONNX-timestamped/resolve/${REVISION}/`;
// this copy of the model also says how long each sound lasts; that is where the word times come from
const FILES = [
  { name: 'config.json', bytes: 44, sha256: 'df34b4f930b23447cd4dc410fabfb42eb3f24e803e6c3f97d618fb359380a36f' },
  { name: 'tokenizer.json', bytes: 3497, sha256: '77a02c8e164413299b4b4c403b14f8e0e1c1b727db4d46a09d6327b861060a34' },
  { name: 'tokenizer_config.json', bytes: 113, sha256: 'be1cb066d6ef6b074b3f15e6a6dd21ac88ff3cdaedf325f0aaed686c70f75d20' },
  { name: 'onnx/model_quantized.onnx', bytes: 92361055, sha256: 'c0c02b3299fd97c34ea92a98e6d41eaa1a739c8f77bf685aac34bd7b34c1132c' },
];
const VOICES = [
  ['af_heart', 'Heart', 'Warm and clear. The best one.'], ['af_bella', 'Bella', 'Bright and full of energy.'], ['af_nicole', 'Nicole', 'Close and soft, almost a whisper.'],
  ['am_michael', 'Michael', 'A calm man.'], ['am_fenrir', 'Fenrir', 'A deep man, good for dark stories.'], ['am_puck', 'Puck', 'A quick, playful man.'],
  ['bf_emma', 'Emma', 'British, serene.'], ['bm_george', 'George', 'British, like a documentary.'], ['bm_fable', 'Fable', 'British, like a storyteller.'],
].map(([id, name, line]) => ({ id, name, line }));

const folder = () => places().voice;
// changes when the parts or the model change, so an update knows that it has to prepare the voice again
const recipe = () => createHash('sha256').update(readFileSync(path.join(PACK, 'package-lock.json'))).update(REVISION).digest('hex').slice(0, 16);
export const voices = () => VOICES.map(v => ({ ...v }));
export const ready = () => readJson(path.join(folder(), '.ready'))?.recipe === recipe();

let working = null;
export function prepare(onProgress = () => {}) { if (ready()) { onProgress({ percent: 100, says: 'The voice is ready.' }); return Promise.resolve(); } return (working ??= getIt(onProgress).finally(() => { working = null; })); }
async function getIt(onProgress) {
  const at = places(), dir = at.voice, tell = (p, says) => onProgress({ percent: Math.round(p), says }); mkdirSync(path.join(dir, 'model', 'onnx'), { recursive: true });
  try { const s = statfsSync(dir); if (s.bavail * s.bsize < 9e8) throw new Trouble('The voice needs about 900 MB of free disk while it is prepared. Make some room and try again.'); } catch (e) { if (e instanceof Trouble) throw e; /* a disk that does not say how full it is */ }
  tell(1, 'Getting the voice, only this once.'); rmSync(path.join(dir, '.ready'), { force: true });
  if (readJson(path.join(dir, 'node_modules', '.done'))?.recipe !== recipe()) {
    for (const f of ['package.json', 'package-lock.json']) copyFileSync(path.join(PACK, f), path.join(dir, f));
    await packages(dir, at, { expect: 172e6, onProgress: p => tell(2 + 48 * p, 'Getting the voice, only this once.') }); trim(path.join(dir, 'node_modules')); writeJson(path.join(dir, 'node_modules', '.done'), { recipe: recipe() }); rmSync(path.join(at.cache, 'npm'), { recursive: true, force: true });
  }
  const near = process.env.EXPLAINKIT_MIRROR;
  for (const f of FILES) await get({ places: [...(near ? [from(near, path.basename(f.name))] : []), { url: MODEL + f.name }], file: path.join(dir, 'model', ...f.name.split('/')), sha256: f.sha256, bytes: f.bytes, onProgress: p => { if (f.bytes > 1e6) tell(50 + 42 * p, 'Getting the voice, only this once.'); } });
  tell(93, 'Trying the voice.'); const script = path.join(dir, 'try.txt'), sound = path.join(dir, 'try.wav'); writeJson(script, 'Hello. This is the voice of your next cartoon.');
  try { const r = await speak(script, sound); if (r.words.length !== 9 || !(r.seconds > 1)) throw new Error('it said something else'); } catch (e) { throw new Trouble('The voice arrived but does not work on this computer.', e.message); } finally { for (const f of [script, sound, sound.replace(/\.wav$/, '.words.json')]) rmSync(f, { force: true }); }
  writeJson(path.join(dir, '.ready'), { recipe: recipe() }); tell(100, 'The voice is ready.');
}
// The library brings the programs of every system and a second copy for web pages: 250 MB that this computer never opens.
function trim(modules) {
  const bin = path.join(modules, 'onnxruntime-node', 'bin'); for (const napi of existsSync(bin) ? readdirSync(bin) : []) for (const os of readdirSync(path.join(bin, napi))) for (const cpu of os === process.platform ? readdirSync(path.join(bin, napi, os)).filter(c => c !== process.arch) : ['']) rmSync(path.join(bin, napi, os, cpu), { recursive: true, force: true });
  rmSync(path.join(modules, 'onnxruntime-web'), { recursive: true, force: true }); const dist = path.join(modules, '@huggingface', 'transformers', 'dist'); for (const f of existsSync(dist) ? readdirSync(dist) : []) if (/\.map$|\.wasm$|\.web\.|jsep/.test(f)) unlinkSync(path.join(dist, f));
}

/** Reads a text file aloud into a wav file. Resolves with { file, seconds, words: [{ text, start, end }] }, the words the kit takes from the script. */
export function speak(textFile, outWav, { voice = 'af_heart', speed = 1, signal, onProgress = () => {} } = {}) {
  if (!VOICES.some(v => v.id === voice)) return Promise.reject(new Trouble('That voice does not exist.')); // it becomes the name of a file: only the ones of the list
  return new Promise((ok, no) => {
    const file = path.resolve(outWav), p = spawn(process.execPath, [path.join(HERE, 'voice-worker.mjs'), folder(), path.resolve(textFile), file, voice, String(Number(speed) || 1)], { stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true, env: environment(), signal }), quit = () => p.kill(); process.once('exit', quit);
    let end = null, error = null, tail = ''; p.stderr.on('data', b => { tail = (tail + b).slice(-1500); }); p.on('error', e => { process.off('exit', quit); no(e.name === 'AbortError' ? e : new Trouble('The voice could not start.', e.message)); });
    createInterface({ input: p.stdout }).on('line', l => { let o; try { o = JSON.parse(l); } catch { return; } if (o.done) end = o; else if (o.error) error = o.error; else if (o.percent) onProgress({ percent: o.percent, says: 'Reading it out loud.' }); });
    p.on('close', code => { process.off('exit', quit); /* it says it is done after the files are whole, however it ends */ if (end) return ok({ file, seconds: end.seconds, words: readJson(end.words, []) }); return no(new Trouble('The voice stopped before the end.', error || tail.trim().split('\n').pop()?.slice(0, 200) || `code ${code}`)); });
  });
}
