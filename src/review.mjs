// What the reviewer looks at: one picture per shot in a single sheet, and what can be measured in each one.
import { writeFileSync } from 'node:fs';
import path from 'node:path';
import { prepare } from './project.mjs';
import { stills, inspect } from './render.mjs';
import { isLoud } from './blocks.mjs';
import { run } from './util.mjs';

const BREAKS = new Set(['collapse', 'float', 'fall', 'explode', 'pour', 'break']);
// in the fast looks the picture is taken while things are in the air, half a second after they come loose
export function moments(d) {
  return d.shots.map((s, i) => {
    const len = s.e - s.s, sh = isLoud(d.episode?.look) ? d.episode.shots[i] : null, t = sh && [...(sh.events || []).filter(e => BREAKS.has(e.do)), ...(sh.actors || []).flatMap(a => (a.acts || []).filter(x => (x.do === 'fling' || x.do === 'smash')))].map(x => x.s).sort((a, b) => a - b)[0];
    return s.s + (t != null && t + .15 < len ? Math.min(len * .92, t + .5) : len * .72);
  });
}
export async function reviewSheet(dir, overrides = {}) {
  const d = prepare(dir, overrides), out = path.join(dir, 'out'), files = await stills(d, path.join(out, 'review'), moments(d)), list = path.join(out, 'review', 'list.txt'), file = path.join(out, 'review.jpg'), cols = Math.min(6, Math.ceil(Math.sqrt(files.length * 1.6)));
  writeFileSync(list, files.map(f => `file '${path.resolve(f).replaceAll("'", "'\\''")}'\nduration 1\n`).join(''));
  const r = run('ffmpeg', ['-y', '-v', 'error', '-f', 'concat', '-safe', '0', '-i', list, '-vf', `scale=360:-2,tile=${cols}x${Math.ceil(files.length / cols)}:padding=8:color=white`, '-frames:v', '1', file]); if (r.status) throw new Error(`ffmpeg could not make the sheet: ${r.stderr}`);
  return { sheet: file, report: await inspect(d) };
}
