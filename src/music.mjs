// Small tunes written and played here, note by note: nothing to download and no rights to clear.
//   synth:bounce   cheerful, wooden keys and a light beat        synth:curious  plucked strings on tiptoe
//   synth:romp     fast and silly, drums from the first beat: for things that go wrong
//   synth:tense    low pulse, something is about to go wrong     synth:calm     slow bells over a soft bed
// Add a name after "#" and you get another tune of the same mood: "synth:bounce#my-video". The same name always gives the
// same tune, so a video can be built again, and two videos with different names never share their music.
import { writeFileSync } from 'node:fs';

const SR = 48000, TAU = Math.PI * 2;
// chords are steps from the root; each row is a progression of four bars
const MOODS = {
  bounce: { bpm: [108, 120], root: [57, 62], scale: [0, 2, 4, 7, 9], rows: [[[0, 4, 7], [9, 12, 16], [5, 9, 12], [7, 11, 14]], [[0, 4, 7], [5, 9, 12], [9, 12, 16], [7, 11, 14]], [[0, 4, 7], [7, 11, 14], [5, 9, 12], [5, 9, 12]]], lead: 'wood', bass: 1, drums: 1, busy: .62, swing: .1 },
  romp: { bpm: [146, 158], root: [55, 60], scale: [0, 2, 4, 7, 9], rows: [[[0, 4, 7], [0, 4, 7], [5, 9, 12], [7, 11, 14]], [[0, 4, 7], [7, 11, 14], [0, 4, 7], [2, 5, 9]]], lead: 'wood', bass: 1.2, drums: 1.15, busy: .74, swing: .04, now: true },
  curious: { bpm: [98, 110], root: [57, 62], scale: [0, 3, 5, 7, 10], rows: [[[0, 3, 7], [8, 12, 15], [3, 7, 10], [10, 14, 17]], [[0, 3, 7], [5, 8, 12], [8, 12, 15], [7, 10, 14]]], lead: 'pluck', bass: 1, drums: .55, busy: .5, swing: .06 },
  tense: { bpm: [88, 98], root: [50, 55], scale: [0, 3, 5, 7, 8], rows: [[[0, 3, 7], [0, 3, 7], [8, 12, 15], [7, 10, 14]], [[0, 3, 7], [1, 5, 8], [0, 3, 7], [8, 12, 15]]], lead: 'pluck', bass: 1.25, drums: .5, busy: .34, swing: 0, pulse: true },
  calm: { bpm: [68, 78], root: [55, 60], scale: [0, 2, 4, 7, 9], rows: [[[0, 4, 7], [5, 9, 12], [9, 12, 16], [5, 9, 12]], [[0, 4, 7], [4, 7, 11], [5, 9, 12], [7, 11, 14]]], lead: 'bell', bass: .7, drums: 0, busy: .4, swing: 0 },
};
export const TUNES = Object.keys(MOODS);

const hash = s => { let h = 2166136261; for (const c of String(s)) h = Math.imul(h ^ c.codePointAt(0), 16777619); return h >>> 0; };
const dice = a => () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const hz = n => 440 * 2 ** ((n - 69) / 12);
// one sound of each instrument: t seconds after the note starts
const VOICE = {
  wood: { len: .9, at: (f, t) => Math.sin(TAU * f * t) * Math.exp(-6 * t) + .32 * Math.sin(TAU * f * 3.93 * t) * Math.exp(-17 * t) + .1 * Math.sin(TAU * f * 9.2 * t) * Math.exp(-46 * t) },
  pluck: { len: .7, at: (f, t) => { let v = 0; for (let k = 1; k <= 6; k++) v += Math.sin(TAU * f * k * t + k) / k * Math.exp(-(5.5 + 4 * k) * t); return v * .85; } },
  bell: { len: 2.6, at: (f, t) => .8 * Math.sin(TAU * f * t) * Math.exp(-1.7 * t) + .3 * Math.sin(TAU * f * 2.76 * t) * Math.exp(-3.4 * t) + .1 * Math.sin(TAU * f * 5.4 * t) * Math.exp(-8 * t) },
  bass: { len: .8, at: (f, t) => (Math.sin(TAU * f * t) + .34 * Math.sin(TAU * f * 2 * t) + .12 * Math.sin(TAU * f * 3 * t)) * Math.exp(-3.6 * t) },
  bed: { len: 0, at: (f, t) => Math.sin(TAU * f * t) + .5 * Math.sin(TAU * f * 1.004 * t) + .22 * Math.sin(TAU * f * 2 * t) },
};

// returns { left, right } for "seconds" seconds
export function compose(mood, name, seconds) {
  const m = MOODS[mood], r = dice(hash(`${mood}#${name}`)), pick = a => a[Math.floor(r() * a.length)], between = ([a, b]) => a + Math.floor(r() * (b - a + 1));
  const bpm = between(m.bpm), root = between(m.root), row = pick(m.rows), beat = 60 / bpm, bar = beat * 4, n = Math.ceil(seconds * SR), L = new Float64Array(n), R = new Float64Array(n);
  const play = (voice, note, at, vel, pan = 0, len = VOICE[voice].len, soft = 0) => { const v = VOICE[voice], f = hz(note), i0 = Math.floor(at * SR), c = Math.min(n, i0 + Math.floor(len * SR)), l = vel * Math.cos((pan + 1) * Math.PI / 4), q = vel * Math.sin((pan + 1) * Math.PI / 4); for (let i = Math.max(0, i0); i < c; i++) { const t = (i - i0) / SR, e = Math.min(1, t / (soft || .003), (len - t) / (soft || .02)), s = v.at(f, t) * e; L[i] += s * l; R[i] += s * q; } };
  const noise = (at, len, vel, bright, pan) => { let p = 0; const i0 = Math.floor(at * SR), c = Math.min(n, i0 + Math.floor(len * SR)); for (let i = Math.max(0, i0); i < c; i++) { const w = r() * 2 - 1, s = (w - p) * bright + w * (1 - bright), t = (i - i0) / SR; p = w; const a = s * vel * Math.exp(-t / len * 6) * Math.min(1, t * 900); L[i] += a * (1 - pan) * .5; R[i] += a * (1 + pan) * .5; } };
  const kick = (at, vel) => { const i0 = Math.floor(at * SR), c = Math.min(n, i0 + Math.floor(.32 * SR)); let ph = 0; for (let i = Math.max(0, i0); i < c; i++) { const t = (i - i0) / SR; ph += TAU * (47 + 85 * Math.exp(-32 * t)) / SR; const s = Math.sin(ph) * Math.exp(-11 * t) * vel; L[i] += s; R[i] += s; } };
  // a motif of eight steps, answered and varied: A A' A B
  const motif = () => { for (let tries = 0; ; tries++) { const k = line(), notes = k.filter(x => x != null); if (tries > 40 || (new Set(notes).size >= 4 && !notes.some((x, i) => x === notes[i + 1] && x === notes[i + 2]))) return k; } }; // four different notes at least, never the same one three times
  const line = () => { const k = []; let d = Math.floor(r() * 3) + 2; for (let i = 0; i < 8; i++) { if (i === 0 || r() < m.busy) { d = Math.max(0, Math.min(8, d + pick([-2, -1, -1, 1, 1, 2]))); k.push(d); } else k.push(null); } return k; };
  const A = motif(), B = motif(), varied = A.map((d, i) => (i > 4 && r() < .6 ? (d == null ? Math.floor(r() * 5) + 1 : null) : d)), form = [A, varied, A, B];
  const degree = d => root + 12 + m.scale[((d % 5) + 5) % 5] + 12 * Math.floor(d / 5);
  const near = (note, chord) => { let best = note, far = 99; for (const c of chord) for (const o of [0, 12, 24]) { const x = root + c + o; if (Math.abs(x - note) < far) { far = Math.abs(x - note); best = x; } } return best; };
  for (let b = 0; b * bar < seconds; b++) {
    const t0 = b * bar, chord = row[b % 4], part = Math.floor(b / 8) % 3, thin = part === 2 && b % 8 < 4, hum = .9 + .1 * r();
    const step = i => t0 + i * beat / 2 + (i % 2 ? m.swing * beat / 2 : 0);
    form[b % 4].forEach((d, i) => { if (d == null || (thin && i % 2)) return; let note = degree(d); if (i % 4 === 0) note = near(note, chord); play(m.lead, note, step(i), (i % 4 === 0 ? .5 : .38) * hum, i % 2 ? .28 : -.22); if (part === 1 && i % 4 === 0) play(m.lead, note + 12, step(i), .13, .4); });
    if (m.bass) { const low = root - 12 + chord[0] - (chord[0] > 7 ? 12 : 0); if (m.pulse) for (let i = 0; i < 8; i++) play('bass', low, t0 + i * beat / 2, (i % 4 ? .3 : .52) * m.bass, 0, .34); else for (const [i, v] of thin ? [[0, .5]] : [[0, .52], [3, .3], [4, .44], [6, .26]]) play('bass', i === 6 ? low + 7 : low, step(i), v * m.bass); }
    for (const c of chord) play('bed', root + c, t0, .035 + (m.drums ? 0 : .03), c % 2 ? .5 : -.5, bar + .25, .25);
    if (!thin && !m.pulse && (b > 1 || m.now)) for (const i of [2, 6]) for (const c of chord.slice(0, 2)) play('pluck', root + 12 + c, step(i), .07, .45);
    if (m.drums && (b >= 2 || m.now) && !thin) { for (const i of [0, 4]) kick(step(i), .52 * m.drums); if (part) kick(step(5), .26 * m.drums); for (let i = 0; i < 8; i++) noise(step(i), i % 2 ? .05 : .035, (i % 2 ? .17 : .09) * m.drums, .92, .35); for (const i of [2, 6]) noise(step(i), .11, .2 * m.drums, .55, -.2); }
  }
  // a small room: each side hears the other a moment later
  const d1 = Math.floor(beat * .75 * SR), d2 = Math.floor(.031 * SR), d3 = Math.floor(.047 * SR); for (let i = 0; i < n; i++) { if (i >= d1) { const a = L[i - d1], q = R[i - d1]; L[i] += q * .16; R[i] += a * .16; } if (i >= d3) { L[i] += R[i - d2] * .12; R[i] += L[i - d3] * .1; } }
  let sum = 0; for (let i = 0; i < n; i++) sum += L[i] * L[i] + R[i] * R[i]; const gain = .125 / Math.sqrt(sum / (2 * n) || 1); for (let i = 0; i < n; i++) { L[i] = Math.tanh(L[i] * gain * 1.05); R[i] = Math.tanh(R[i] * gain * 1.05); }
  return { left: L, right: R, bpm };
}

export function writeTune(file, mood, name, seconds) {
  const { left, right } = compose(mood, name, seconds), n = left.length, b = Buffer.alloc(44 + n * 4);
  b.write('RIFF', 0); b.writeUInt32LE(36 + n * 4, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(2, 22); b.writeUInt32LE(SR, 24); b.writeUInt32LE(SR * 4, 28); b.writeUInt16LE(4, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * 4, 40);
  for (let i = 0; i < n; i++) { b.writeInt16LE(Math.round(Math.max(-1, Math.min(1, left[i])) * 32767), 44 + i * 4); b.writeInt16LE(Math.round(Math.max(-1, Math.min(1, right[i])) * 32767), 46 + i * 4); }
  writeFileSync(file, b); return file;
}
