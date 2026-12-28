// Procedural sounds made with ffmpeg's generators: nothing to download and no rights to clear, because every sample is
// computed from sine waves and noise at build time. Use them as placeholders or as simple beds under a voice.
//   synth:pad    soft major chord, slow swell
//   synth:drone  low, tense minor second
//   synth:boom   impact hit
//   synth:tick   short click
//   synth:rise   noise riser (about 3 s)
import { existsSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { ffmpeg } from './util.mjs';
import { TUNES, writeTune } from './music.mjs';

const SR = 48000;
const chord = (freqs, amp, swell) => freqs.map(f => `${amp}*sin(2*PI*${f}*t)`).join('+') + `)*(0.78+0.22*sin(2*PI*${swell}*t))`;
const PRESETS = {
  pad: { dur: true, expr: () => [`(${chord([110, 164.81, 220, 277.18, 329.63], .11, .09)}`, `(${chord([110.4, 165.2, 220.6, 277.9, 330.4], .11, .11)}`] },
  drone: { dur: true, expr: () => [`(${chord([55, 58.27, 110, 116.54], .16, .07)}`, `(${chord([55.3, 58.6, 110.5, 117], .16, .06)}`] },
  boom: { dur: false, len: 2.2, expr: () => ['0.9*sin(2*PI*(52+90*exp(-14*t))*t)*exp(-2.4*t)+0.35*(random(0)*2-1)*exp(-18*t)', '0.9*sin(2*PI*(52+90*exp(-14*t))*t)*exp(-2.4*t)+0.35*(random(1)*2-1)*exp(-18*t)'] },
  tick: { dur: false, len: 0.25, expr: () => ['0.7*sin(2*PI*1800*t)*exp(-60*t)', '0.7*sin(2*PI*1800*t)*exp(-60*t)'] },
  pop: { dur: false, len: .16, expr: () => Array(2).fill('0.55*sin(2*PI*(420+900*exp(-38*t))*t)*exp(-34*t)') },
  blip: { dur: false, len: .2, expr: () => Array(2).fill('0.4*sin(2*PI*(700+500*gt(t,0.06))*t)*exp(-22*t)') },
  ding: { dur: false, len: 1.1, expr: () => Array(2).fill('(0.34*sin(2*PI*1318.5*t)+0.2*sin(2*PI*2637*t)+0.12*sin(2*PI*1975.5*t))*exp(-5.5*t)') },
  wrong: { dur: false, len: .42, expr: () => Array(2).fill('0.32*(sin(2*PI*155*t)+0.6*sin(2*PI*310*t)+0.4*sin(2*PI*465*t))*exp(-5*t)*(0.6+0.4*lt(mod(t,0.2),0.13))') },
  honk: { dur: false, len: .62, expr: () => Array(2).fill('0.2*(sin(2*PI*392*t)+0.7*sin(2*PI*494*t)+0.45*sin(2*PI*784*t)+0.3*sin(2*PI*988*t))*(lt(t,0.2)+gt(t,0.29))*min(1,t*60)*min(1,(0.62-t)*18)*(0.9+0.1*sin(2*PI*31*t))') },
  coin: { dur: false, len: .9, expr: () => Array(2).fill('(0.3*sin(2*PI*2093*t)+0.18*sin(2*PI*5274*t))*exp(-16*t)+gt(t,0.13)*(0.3*sin(2*PI*2794*t)+0.16*sin(2*PI*6645*t))*exp(-9*(t-0.13))+gt(t,0.36)*0.14*sin(2*PI*2794*t)*exp(-22*(t-0.36))') },
  dig: { dur: false, len: .2, expr: () => ['0.8*(random(0)*2-1)*exp(-30*t)*(0.5+0.5*sin(2*PI*46*t))', '0.8*(random(1)*2-1)*exp(-30*t)*(0.5+0.5*sin(2*PI*46*t))'] },
  thud: { dur: false, len: .6, expr: () => Array(2).fill('0.85*sin(2*PI*(48+70*exp(-22*t))*t)*exp(-8*t)+0.2*(random(0)*2-1)*exp(-40*t)') },
  crash: { dur: false, len: 1.6, expr: () => [0, 1].map(i => `(0.5*(random(${i})*2-1)*exp(-3.2*t)*(0.45+0.55*gt(sin(2*PI*(17-5*t)*t),-0.2)))+0.75*sin(2*PI*(44+60*exp(-16*t))*t)*exp(-4*t)`) },
  whoosh: { dur: false, len: .5, expr: () => ['0.5*(random(0)*2-1)*pow(sin(PI*t/0.5),2)', '0.5*(random(1)*2-1)*pow(sin(PI*t/0.5),2)'] },
  splash: { dur: false, len: .9, expr: () => ['0.55*(random(0)*2-1)*exp(-4.5*t)*min(1,t*40)', '0.55*(random(1)*2-1)*exp(-4.5*t)*min(1,t*40)'] },
  rise: { dur: false, len: 3, expr: () => ['0.5*(random(0)*2-1)*pow(t/3,3)', '0.5*(random(1)*2-1)*pow(t/3,3)'] },
};

export const SOUNDS = [...Object.keys(PRESETS), ...TUNES];
export const isSynth = f => typeof f === 'string' && f.startsWith('synth:');

// returns the path of a wav file for "synth:name" (created in cacheDir the first time)
export function synth(spec, cacheDir, seconds = 60) {
  const [name, title = ''] = spec.slice(6).split(/#(.*)/s), p = PRESETS[name];
  if (TUNES.includes(name)) { mkdirSync(cacheDir, { recursive: true }); const f = path.join(cacheDir, `${name}-${title.replace(/[^\w-]+/g, '_').slice(0, 60)}-${Math.ceil(seconds)}.wav`); return existsSync(f) ? f : writeTune(f, name, title, Math.ceil(seconds)); }
  if (!p) throw new Error(`unknown synth sound "${name}". Available: ${SOUNDS.map(k => 'synth:' + k).join(', ')}`);
  mkdirSync(cacheDir, { recursive: true });
  const len = p.dur ? Math.ceil(seconds) : p.len;
  const file = path.join(cacheDir, `${name}-${len}.wav`);
  if (existsSync(file)) return file;
  const [l, r] = p.expr().map(x => x.replaceAll(',', '\\,')); // a bare comma would start another filter
  const lowpass = ['coin', 'tick', 'boom', 'pop', 'blip', 'ding', 'wrong', 'thud'].includes(name) ? '' : ['dig', 'crash'].includes(name) ? ',lowpass=f=2600' : name === 'splash' ? ',lowpass=f=3200' : ',lowpass=f=1400';
  ffmpeg(['-f', 'lavfi', '-i', `aevalsrc=${l}|${r}:s=${SR}:d=${len}`, '-af', `alimiter=limit=0.9${lowpass}`, file], `synth:${name}`);
  return file;
}
