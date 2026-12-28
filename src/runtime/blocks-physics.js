// Real falling: blocks that come loose, fly, turn, bounce, roll to a stop and stay where they land. Pure functions of the event,
// with no state between frames, so the page can draw any moment on its own and the checker in Node agrees with it.
const GRAVITY = 24;
const airTime = high => 2 * Math.sqrt(2 * Math.max(.2, high) / GRAVITY); // up and down again, for whoever is thrown "high" blocks
// Every loose block gets its flight: a list of arcs (from one bounce to the next) and the place and turn it rests in.
// force: how hard they are pushed away from the middle. dir: [x, z] pushes them all to one side, like a wind or a wave.
function tumble(w, e, cells = eventCells(w, e)) {
  if (!cells.length) return [];
  const mean = i => cells.reduce((a, c) => a + c[i], 0) / cells.length, c0 = e.at || [mean(0), 0, mean(2)], low = Math.min(...cells.map(c => c[1])), force = e.force ?? 3, dir = e.dir || null, loose = new Set(cells.map(c => cellKey(...c))), tops = new Map(), seed = e.seed || 1, people = e.clear || [];
  const solid = (x, y, z) => !loose.has(cellKey(x, y, z)) && isSolid(w.get(x, y, z));
  // the floor under a point: the first solid thing below it that is not falling too, plus what already piled up there
  const floor = (x, y, z) => { const k = x + ',' + z; if (!tops.has(k)) { let h = Math.floor(y) + 1; while (h > -14 && !solid(x, h - 1, z)) h--; tops.set(k, h <= -14 ? -99 : h); } return tops.get(k); };
  return [...cells].sort((a, b) => a[1] - b[1] || a[0] - b[0] || a[2] - b[2]).map(([x, y, z]) => {
    const h = k => cellHash(x, y * 7 + k, z, seed + k), block = w.get(x, y, z), out = [x + .5 - c0[0] - .5, z + .5 - c0[2] - .5], len = Math.hypot(...out) || 1, up = y - low, push = force * (.35 + .9 * h(1)) * (.5 + .12 * Math.min(8, up));
    let t = (e.wave ?? .035) * up + .16 * h(2) + (dir ? .05 * Math.max(0, 6 + (out[0] * dir[0] + out[1] * dir[1])) * .5 : 0), p = [x + .5, y + .5, z + .5];
    let v = dir ? [dir[0] * push * 1.5 + (h(3) - .5) * 2, 1 + 3 * h(4), dir[1] * push * 1.5 + (h(5) - .5) * 2] : [out[0] / len * push + (h(3) - .5) * 1.6, (e.up ?? 1.2) * (.3 + h(4)) * Math.min(3, force) * .8, out[1] / len * push + (h(5) - .5) * 1.6];
    const start = t, arcs = [{ t, p: [...p], v: [...v] }], dt = 1 / 60; let bounces = 0, slides = 0, bumps = 0, rest = null;
    for (let n = 0; n < 420; n++) {
      v[1] -= GRAVITY * dt; const q = [p[0] + v[0] * dt, p[1] + v[1] * dt, p[2] + v[2] * dt]; t += dt;
      for (const i of [0, 2]) { const c = [...p]; c[i] = q[i] + Math.sign(v[i]) * .4; if (solid(Math.floor(c[0]), Math.floor(p[1]), Math.floor(c[2]))) { v[i] *= -.3; q[i] = p[i]; arcs.push({ t, p: [...q], v: [...v] }); } }
      const f = floor(Math.floor(q[0]), p[1], Math.floor(q[2])), ground = f + .46; if (f === -99 && q[1] < -13) { rest = null; p = q; break; }
      // nobody ends with a block inside them: it bumps into whoever is standing there and goes around
      const who = q[1] < f + 2 && bumps < 12 && people.find(a => Math.hypot(a[0] - q[0], a[1] - q[2]) < .95); if (who) { const a = Math.atan2(q[2] - who[1], q[0] - who[0]) + (h(10) - .5) * .8; bumps++; v = [Math.cos(a) * 3.4, Math.max(v[1], 1.8), Math.sin(a) * 3.4]; q[0] = p[0] + v[0] * dt; q[1] = Math.max(ground + .01, p[1]); q[2] = p[2] + v[2] * dt; arcs.push({ t, p: [...q], v: [...v] }); p = q; continue; }
      if (q[1] <= ground && f > -99) { if (p[1] < f - .3) { v[0] *= -.3; v[2] *= -.3; p = [p[0], p[1], p[2]]; arcs.push({ t, p: [...p], v: [...v] }); continue; } q[1] = ground; v = [v[0] * .56, -v[1] * (.24 + .16 * h(6)), v[2] * .56]; bounces++; if (v[1] < 1.5 || bounces > 4) {
        // a pile does not grow like a tower: from the top of it a block rolls down to the lowest side
        const cx = Math.floor(q[0]), cz = Math.floor(q[2]), low4 = slides < 7 && [[1, 0], [-1, 0], [0, 1], [0, -1]].map(d => [floor(cx + d[0], q[1], cz + d[1]), d]).filter(s => s[0] > -99 && s[0] < f - 1.2).sort((a, b) => a[0] - b[0])[0]; if (!low4) { rest = q; break; }
        slides++; bounces = 1; v = [low4[1][0] * 3.2, 2.6, low4[1][1] * 3.2]; } arcs.push({ t, p: [...q], v: [...v] }); }
      p = q; if (n === 419) rest = [p[0], floor(Math.floor(p[0]), p[1], Math.floor(p[2])) + .46, p[2]];
    }
    if (rest) { const k = Math.floor(rest[0]) + ',' + Math.floor(rest[2]); tops.set(k, tops.get(k) + .9); }
    const turns = n => Math.round((h(n) - .5) * (3 + force)) * Math.PI / 2; // whole quarter turns: it always ends flat on one of its faces
    return { block, start, end: t, arcs, rest, turn: [turns(7), (h(8) - .5) * (rest && bounces ? 5 : .6), turns(9)] };
  });
}
// where one of them is at time t (seconds since the event)
function tumbleAt(b, t) {
  if (t <= b.start) return { p: b.arcs[0].p, r: [0, 0, 0] }; const u = Math.min(1, (t - b.start) / (b.end - b.start)), f = 1 - Math.pow(1 - u, 1.5), r = b.turn.map(v => v * f);
  if (t >= b.end) return b.rest ? { p: b.rest, r: b.turn } : null; let a = b.arcs[0]; for (const q of b.arcs) { if (q.t > t) break; a = q; } const s = t - a.t; return { p: [a.p[0] + a.v[0] * s, a.p[1] + a.v[1] * s - GRAVITY * s * s / 2, a.p[2] + a.v[2] * s], r };
}
const rubbleOf = list => list.filter(b => b.rest).map(b => ({ block: b.block, p: b.rest, r: b.turn }));
