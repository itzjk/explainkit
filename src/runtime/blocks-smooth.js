// The same world without pixels, for the looks "stick" and "toy": plain colors, hills that slope, roofs that slope, windows with
// a frame, whole trees and items with a clean edge. The world is the same data as in every other look (blocks-world.js): only
// its drawing changes, so an episode, its falling blocks and its checks work the same way.

// ---------- colors and tiles ----------
const SMOOTH_COLORS = {
  toy: { grass: '#3ea62e', dirt: '#a5683c', path: '#e0c08a', sand: '#f3dc98', stone: '#a7afb8', plank: '#d79a55', dark: '#8a5432', log: '#8a5733', leaf: '#359c2e', pine: '#2f9a5c', snow: '#f4f9ff', water: '#2f9bff', lava: '#ff6a12', mortar: '#e9d9c8', clay: '#cf5a3e', hay: '#f2c233',
    red: '#e6332a', orange: '#ff8b1f', yellow: '#ffca22', lime: '#8ee02f', green: '#3fae3a', teal: '#19b8ad', blue: '#2f7cf0', purple: '#9d55e6', pink: '#ff8bb8', white: '#f8f8fb', gray: '#9aa3ad', black: '#2b2c35', brown: '#8f5b35' },
  stick: { grass: '#63973f', dirt: '#8a5f45', path: '#cba975', sand: '#e8cd8c', stone: '#8f97a8', plank: '#b98350', dark: '#6d452f', log: '#6f4a33', leaf: '#4f9147', pine: '#2f6f5a', snow: '#e8f0fb', water: '#2f6fc4', lava: '#ff7a1c', mortar: '#d8c7b4', clay: '#b0523f', hay: '#d9ab3a',
    red: '#b6322f', orange: '#d9772c', yellow: '#e6b53a', lime: '#8fbc45', green: '#3f7f4b', teal: '#2a8d90', blue: '#2c55a6', purple: '#6d459f', pink: '#d8839f', white: '#ece4d6', gray: '#8a90a0', black: '#23212c', brown: '#74492f' } };
const colorOf = k => SMOOTH_COLORS[toy() ? 'toy' : 'stick'][k];
const SM = 128, plate = c => g => { g.fillStyle = c; g.fillRect(0, 0, SM, SM); };
const rows = (g, n, c, w = 3) => { g.strokeStyle = c; g.lineWidth = w; for (let i = 0; i < n; i++) { g.beginPath(); g.moveTo(0, (i + 1) * SM / n - w / 2); g.lineTo(SM, (i + 1) * SM / n - w / 2); g.stroke(); } };
const boardsOf = k => g => { plate(colorOf(k))(g); for (const i of [0, 2]) { g.fillStyle = tone(colorOf(k), i ? .05 : -.05); g.fillRect(0, i * SM / 4, SM, SM / 4); } rows(g, 4, tone(colorOf(k), -.24)); };
const bricks = (k, seam, n, w) => g => { plate(seam())(g); for (let y = 0; y < n; y++) for (let x = -1; x < w; x++) { g.fillStyle = tone(colorOf(k), [0, -.07, .06][(x * 5 + y * 3 + 9) % 3]); g.beginPath(); g.roundRect((x + (y % 2) / 2) * SM / w + 3, y * SM / n + 3, SM / w - 6, SM / n - 6, 5); g.fill(); if (x === w - 1 && y % 2) { g.beginPath(); g.roundRect((x + .5 - w) * SM / w + 3, y * SM / n + 3, SM / w - 6, SM / n - 6, 5); g.fill(); } } };
const blobs = (g, c, n, r, seed) => { const q = rng(seed); g.fillStyle = c; for (let i = 0; i < n; i++) { const x = q() * SM, y = q() * SM, a = r * (.6 + q()), b = a * (.35 + q() * .4); for (const dx of [-SM, 0, SM]) for (const dy of [-SM, 0, SM]) { g.beginPath(); g.ellipse(x + dx, y + dy, a, b, 0, 0, 7); g.fill(); } } };
const drip = (top, under) => g => { plate(colorOf(under))(g); g.fillStyle = colorOf(top); g.fillRect(0, 0, SM, 24); for (let i = 0; i < 4; i++) { g.beginPath(); g.ellipse((i + .5) * SM / 4, 24, SM / 8, 15, 0, 0, 7); g.fill(); } };
const SMOOTH_TILE = {
  grass_top: g => plate(colorOf('grass'))(g), grass_side: drip('grass', 'dirt'), snow_side: drip('snow', 'dirt'), dirt: g => plate(colorOf('dirt'))(g), path_top: g => plate(colorOf('path'))(g), sand: g => plate(colorOf('sand'))(g), snow: g => plate(colorOf('snow'))(g),
  sandstone: g => { plate(tone(colorOf('sand'), -.08))(g); rows(g, 2, tone(colorOf('sand'), -.2)); }, stone: g => plate(colorOf('stone'))(g), cobble: g => { plate(tone(colorOf('stone'), -.22))(g); g.fillStyle = colorOf('stone'); for (const [x, y, w, h] of [[4, 4, 54, 38], [66, 4, 58, 50], [4, 50, 40, 40], [52, 62, 72, 34], [4, 98, 60, 26], [72, 104, 52, 20]]) { g.beginPath(); g.roundRect(x, y, w, h, 14); g.fill(); } },
  stonebrick: bricks('stone', () => tone(colorOf('stone'), -.25), 2, 1), brick: bricks('clay', () => colorOf('mortar'), 4, 2), planks: boardsOf('plank'), darkplanks: boardsOf('dark'),
  log_side: g => { plate(colorOf('log'))(g); g.fillStyle = tone(colorOf('log'), -.16); for (const x of [14, 52, 90]) g.fillRect(x, 0, 9, SM); }, log_top: g => { plate(tone(colorOf('plank'), .1))(g); g.strokeStyle = colorOf('log'); g.lineWidth = 5; for (const r of [18, 38, 58]) { g.beginPath(); g.arc(64, 64, r, 0, 7); g.stroke(); } },
  leaves: g => plate(colorOf('leaf'))(g), pineleaves: g => plate(colorOf('pine'))(g), hay_top: g => plate(colorOf('hay'))(g), hay_side: g => { plate(colorOf('hay'))(g); g.fillStyle = colorOf('red'); g.fillRect(0, 26, SM, 12); g.fillRect(0, 90, SM, 12); },
  water: g => plate(colorOf('water'))(g), lava: g => plate(colorOf('lava'))(g), ember: g => { plate('#7a2f2c')(g); blobs(g, '#96423a', 5, 18, 4); },
};
for (const k of ['iron', 'gold', 'diamond', 'emerald', 'coal']) SMOOTH_TILE[k + '_block'] = g => { const c = GEMS[k], q = g.createLinearGradient(0, 0, SM, SM); q.addColorStop(0, tone(c, .35)); q.addColorStop(.45, c); q.addColorStop(1, tone(c, -.2)); g.fillStyle = tone(c, -.28); g.fillRect(0, 0, SM, SM); g.fillStyle = q; g.beginPath(); g.roundRect(6, 6, SM - 12, SM - 12, 12); g.fill(); g.strokeStyle = 'rgba(255,255,255,.75)'; g.lineWidth = 9; g.lineCap = 'round'; g.beginPath(); g.moveTo(28, 60); g.lineTo(60, 28); g.stroke(); };
// furniture of a home of our own, with clean edges: a white kitchen stove, a painted toy chest with bands and a round lock, a white bookcase
const softRect = (g, c, x, y, w, h, r) => { g.fillStyle = c; g.beginPath(); g.roundRect(x, y, w, h, r); g.fill(); };
SMOOTH_TILE.furnace_front = g => { plate(colorOf('white'))(g); softRect(g, tone(colorOf('white'), -.14), 0, 31, SM, 4, 0); for (const x of [24, 50, 76, 102]) { g.fillStyle = colorOf('red'); g.beginPath(); g.arc(x, 16, 8, 0, 7); g.fill(); softRect(g, '#ffffff', x - 1.5, 9, 3, 8, 1.5); } softRect(g, tone(colorOf('gray'), .1), 22, 42, 84, 7, 3.5); softRect(g, tone(colorOf('gray'), -.25), 14, 56, 100, 62, 14); const q = g.createLinearGradient(0, 62, 0, 112); q.addColorStop(0, '#5b2f2a'); q.addColorStop(1, '#ff9a3c'); softRect(g, q, 21, 63, 86, 48, 9); };
SMOOTH_TILE.chest_side = g => { plate(colorOf('purple'))(g); softRect(g, tone(colorOf('purple'), -.28), 0, 46, SM, 6, 0); for (const x of [16, 94]) softRect(g, colorOf('yellow'), x, 0, 18, SM, 0); };
SMOOTH_TILE.chest_front = g => { SMOOTH_TILE.chest_side(g); g.fillStyle = colorOf('yellow'); g.beginPath(); g.arc(64, 52, 19, 0, 7); g.fill(); g.fillStyle = tone(colorOf('purple'), -.5); g.beginPath(); g.arc(64, 48, 6, 0, 7); g.fill(); softRect(g, tone(colorOf('purple'), -.5), 61, 48, 6, 15, 3); };
SMOOTH_TILE.bookshelf_side = g => { plate(colorOf('white'))(g); ['red', 'yellow', 'teal', 'blue', 'orange', 'lime', 'purple', 'pink'].forEach((_, i, all) => { if (i % 4 === 0) softRect(g, tone(colorOf('dark'), -.25), 7, i ? 70 : 7, SM - 14, 51, 6); const x = 13 + (i % 4) * 26, h = [42, 35, 45, 38][(i + (i > 3 ? 1 : 0)) % 4], y = (i > 3 ? 120 : 57) - h; softRect(g, colorOf(all[i]), x, y, 22, h, 5); softRect(g, 'rgba(255,255,255,.75)', x + 6, y + 8, 10, 5, 2.5); }); };
const SMOOTH_FACES = { furnace: ['white', 'furnace_front', 'white'], chest: ['purple', 'chest_front', 'purple'], bookshelf: ['white', 'bookshelf_side', 'white'] };
const newCanvas = (w, h = w) => Object.assign(document.createElement('canvas'), { width: w, height: h });
// the picture of a tile in these two looks; what has no drawing of its own is the pixel tile gone over with a soft brush
function smoothTile(tile, pixels) { const f = SMOOTH_TILE[tile] || (COLOR_BLOCKS[tile] && plate(colorOf(tile))); if (!f) return brushed(pixels); const c = newCanvas(SM); f(c.getContext('2d')); return c; }

// ---------- materials ----------
// "stick" is painted: every surface keeps the marks of a wide brush, cooler in its darks and warmer in its lights
function painted(m) {
  m.onBeforeCompile = s => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vBrush;').replace('#include <begin_vertex>', '#include <begin_vertex>\n  vBrush = position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vBrush; float dab(vec3 p) { p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
      float stroke(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(mix(dab(i), dab(i + vec3(1,0,0)), f.x), mix(dab(i + vec3(0,1,0)), dab(i + vec3(1,1,0)), f.x), f.y), mix(mix(dab(i + vec3(0,0,1)), dab(i + vec3(1,0,1)), f.x), mix(dab(i + vec3(0,1,1)), dab(i + vec3(1,1,1)), f.x), f.y), f.z); }`)
      .replace('#include <map_fragment>', `#include <map_fragment>
      { vec3 q = vBrush + 40.0; q += 1.3 * vec3(stroke(q * 0.9), stroke(q * 0.9 + 5.0), stroke(q * 0.9 + 11.0)); float k = 0.5 * stroke(q * vec3(0.45, 0.8, 0.45)) + 0.32 * stroke(q * vec3(1.7, 3.4, 1.7)) + 0.18 * stroke(q * vec3(4.0, 9.0, 4.0)); k = smoothstep(0.24, 0.76, k); diffuseColor.rgb *= mix(vec3(0.60, 0.68, 0.92), vec3(1.26, 1.18, 0.98), k); }`);
  }; m.customProgramCacheKey = () => 'painted'; return m;
}
// what flows is one pattern over the whole pool or wave, not the same tile in every block
function flowing(m, hot) {
  m.onBeforeCompile = s => {
    s.uniforms.uWind = WIND; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vFlow;').replace('#include <begin_vertex>', '#include <begin_vertex>\n  vFlow = position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      uniform float uWind; varying vec3 vFlow; float fa(vec3 p) { p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
      float fb(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(mix(fa(i), fa(i + vec3(1,0,0)), f.x), mix(fa(i + vec3(0,1,0)), fa(i + vec3(1,1,0)), f.x), f.y), mix(mix(fa(i + vec3(0,0,1)), fa(i + vec3(1,0,1)), f.x), mix(fa(i + vec3(0,1,1)), fa(i + vec3(1,1,1)), f.x), f.y), f.z); }
      float vein(vec3 p) { p += 1.5 * vec3(fb(p * 0.7), fb(p * 0.7 + 9.0), fb(p * 0.7 + 21.0)); return 1.0 - abs(2.0 * fb(p) - 1.0); }`)
      .replace('#include <map_fragment>', `${hot ? '' : '#include <map_fragment>'}\n      { vec3 q = vFlow * vec3(0.9, 0.62, 0.9) + 60.0 + vec3(0.0, uWind * 0.55, uWind * 0.12); float a = pow(vein(q), 5.0), b = pow(vein(q * 2.1 + 7.0), 7.0), k = clamp(a + 0.55 * b, 0.0, 1.0);
      ${hot ? 'diffuseColor.rgb = mix(mix(vec3(0.62, 0.05, 0.0), vec3(1.0, 0.2, 0.01), smoothstep(0.0, 0.35, k)), mix(vec3(1.0, 0.45, 0.03), vec3(1.25, 0.95, 0.35), smoothstep(0.6, 1.0, k)), smoothstep(0.3, 0.75, k)) * diffuse;' : 'diffuseColor.rgb *= mix(vec3(0.78, 0.88, 0.95), vec3(1.0), smoothstep(0.0, 0.4, k)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.62, 0.86, 1.0), 0.45 * smoothstep(0.62, 0.98, k));'} }`);
  }; m.customProgramCacheKey = () => 'flow' + (hot ? 1 : 0); return m;
}
const plasticMat = o => new THREE.MeshPhongMaterial({ shininess: 34, specular: '#3a3a3a', ...o });
const oneColor = (() => { const all = new Map(); return c => { if (!all.has(c)) all.set(c, toy() ? plasticMat({ color: c }) : painted(new THREE.MeshLambertMaterial({ color: c }))); return all.get(c); }; })();
let inkSide = null; const inkMat = () => inkSide || (inkSide = new THREE.MeshBasicMaterial({ color: BLACK, side: THREE.BackSide }));

// ---------- shapes ----------
const softBoxes = new Map();
// a box with round edges, in pixels like the parts of a body. It keeps one material per side, as a plain box does
function softBox(w, h, d, r = 1) {
  r = Math.min(r, w / 2, h / 2, d / 2); const key = [w, h, d, r].join(); if (softBoxes.has(key)) return softBoxes.get(key);
  const n = 3, N = 2 * n + 1, g = new THREE.BoxGeometry(1, 1, 1, N, N, N), p = g.attributes.position, m = g.attributes.normal, uv = g.attributes.uv, size = [w, h, d];
  for (let i = 0; i < p.count; i++) {
    const was = [p.getX(i), p.getY(i), p.getZ(i)], face = [m.getX(i), m.getY(i), m.getZ(i)].findIndex(v => Math.abs(v) > .5), out = was.map(v => { const k = Math.round((v + .5) * N); return k <= n ? [-1, k / n - 1] : [1, (k - n - 1) / n]; }), len = Math.hypot(...out.map(q => q[1])) || 1, at = out.map(([s, v], a) => s * (size[a] / 2 - r) + v / len * r);
    p.setXYZ(i, ...at.map(v => v * P16)); m.setXYZ(i, ...out.map(q => q[1] / len));
    const [ua, va] = [[2, 1], [0, 2], [0, 1]][face], map = (old, a) => { const v = at[a] / size[a] + .5; return Math.abs(old - was[a] - .5) < 1e-4 ? v : 1 - v; }; uv.setXY(i, map(uv.getX(i), ua), map(uv.getY(i), va));
  }
  softBoxes.set(key, g); return g;
}
const inkHull = (w, h, d, r, t = 1) => { const m = new THREE.Mesh(softBox(w + t, h + t, d + t, r + t / 2).clone(), inkMat()); m.userData.ink = true; return m; };
function many(group, geo, mat, list) { // the same shape in many places: [x, y, z, width, height, depth, tone]
  if (!list.length) return; const m = new THREE.InstancedMesh(geo, mat, list.length), o = new THREE.Object3D(), c = new THREE.Color(); m.castShadow = m.receiveShadow = true; m.frustumCulled = false;
  list.forEach(([x, y, z, w, h, d, k = 1], i) => { o.position.set(x, y, z); o.scale.set(w, h, d); o.updateMatrix(); m.setMatrixAt(i, o.matrix); m.setColorAt(i, c.setScalar(k)); }); group.add(m);
}
const unit = {}; const unitShape = k => unit[k] || (unit[k] = { ball: () => new THREE.SphereGeometry(1, 20, 14), tube: () => new THREE.CylinderGeometry(1, 1, 1, 20), cone: () => new THREE.ConeGeometry(1, 1, 18), soft: () => softBox(16, 16, 16, 2.2), chunk: () => softBox(16, 16, 16, 1.1) }[k]());

// ---------- what is drawn another way in the still world ----------
const treeCells = t => { const leaf = [], log = []; growTree(t.at, t.h, t.kind, (x, y, z, b) => (b === 'log' ? log : leaf).push([x, y, z])); return { leaf, log }; };
function smoothPlan(w) {
  const skip = new Set(), trees = [], loose = [], columns = [], raw = (x, y, z) => w.get(x, y, z);
  for (const t of w.trees || []) { const { leaf, log } = treeCells(t); if (!leaf.every(c => raw(...c)) || !log.every(c => raw(...c) === 'log')) continue; trees.push(t); for (const c of leaf) if (/leaves$/.test(raw(...c))) skip.add(cellKey(...c)); for (const c of log) skip.add(cellKey(...c)); }
  // hills: every corner of the ground is the mean of the four columns that meet there
  const hilly = !['flat', 'cave', 'sky', 'ocean'].includes(w.land), tall = new Map(), h = (x, z) => { const X = Math.max(-WORLD_R, Math.min(WORLD_R, x)), Z = Math.max(-WORLD_R, Math.min(WORLD_R, z)), k = X * 1000 + Z; if (!tall.has(k)) tall.set(k, groundHeight(w.land, X, Z, w.seed)); return tall.get(k); };
  const corner = (x, z) => (h(x - 1, z - 1) + h(x, z - 1) + h(x - 1, z) + h(x, z)) / 4, leans = (x, z) => hilly && (w.cut == null || z < w.cut - 1) && [[0, 0], [1, 0], [0, 1], [1, 1]].some(([a, b]) => corner(x + a, z + b) !== h(x, z));
  const slope = (x, y, z) => { const s = w.slopes?.get(cellKey(x, y, z)); return s && raw(x, y, z) === s.block ? s : null; };
  const get = (x, y, z) => { const k = cellKey(x, y, z); if (skip.has(k)) return null; const b = raw(x, y, z); return b && (slope(x, y, z) || pillar(x, y, z, b)) ? 'torch' : b; };
  // a thin tower that touches nothing at its sides is a column in the painted look
  const alone = (x, y, z, b) => raw(x, y, z) === b && !skip.has(cellKey(x, y, z)) && [[1, 0], [-1, 0], [0, 1], [0, -1]].every(([a, c]) => !isSolid(raw(x + a, y, z + c)));
  const pillar = (x, y, z, b) => { if (!stick() || BLOCK_INFO[b].kind !== 'cube' || BLOCK_INFO[b].light || /leaves|_block$/.test(b) || y < 0 || !alone(x, y, z, b)) return null; let a = y, c = y; while (alone(x, a - 1, z, b) && a > 0) a--; while (alone(x, c + 1, z, b)) c++; return c - a >= 2 ? [a, c] : null; };
  const frameOf = (x, y, z) => { const wall = (a, c) => { const q = raw(x + a, y, z + c); return isOpaque(q) || q === 'glass'; }, held = isOpaque(raw(x, y - 1, z)) || isOpaque(raw(x, y + 1, z)); return held && wall(1, 0) && wall(-1, 0) ? 'z' : held && wall(0, 1) && wall(0, -1) ? 'x' : null; };
  return { get,
    // true when the cell is already drawn here
    draw(out, x, y, z, b) {
      const k = cellKey(x, y, z); if (skip.has(k)) return true; const s = slope(x, y, z); if (s) { addSlope(out, tilesOf(b)[1], x, y, z, s); return true; }
      if (hilly && y < h(x, z) && leans(x, z) && (!w.over.has(k) || y === h(x, z) - 1)) return true; if (hilly && BLOCK_INFO[b].kind === 'cross' && leans(x, z)) return true; if (b === 'tallgrass' && toy()) return true;
      if (b === 'leaves' || b === 'pineleaves') { if (![[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, 0, 1], [0, 0, -1]].every(d => /leaves$/.test(raw(x + d[0], y + d[1], z + d[2]) || ''))) loose.push([x, y, z, b]); return true; }
      if (b === 'log' && toy() && w.posts?.has(k)) { emitCell(out, x, y, z, w.posts.get(k), get); return true; }
      if (b === 'glass') { const f = frameOf(x, y, z); if (f) { addWindow(out, x, y, z, f, w.time === 'night'); return true; } }
      const p = pillar(x, y, z, b); if (p) { if (p[0] === y) columns.push([x, y, z, p[1] - p[0] + 1, b]); return true; } return false;
    },
    finish(out) {
      if (hilly) for (let x = -WORLD_R; x <= WORLD_R; x++) for (let z = -WORLD_R; z <= WORLD_R; z++) { if (!leans(x, z)) continue; const top = raw(x, h(x, z) - 1, z); if (!top) continue; const b = bucketOf(out, tilesOf(top)[0], BLOCK_INFO[top].light ? 'glow' : 'solid'), i = b.pos.length / 3; for (const [a, c] of [[0, 1], [1, 1], [1, 0], [0, 0]]) { const X = x + a, Z = z + c, n = [corner(X - 1, Z) - corner(X + 1, Z), 2, corner(X, Z - 1) - corner(X, Z + 1)], l = Math.hypot(...n); b.pos.push(X, corner(X, Z), Z); b.nor.push(...n.map(v => v / l)); b.uv.push(a, 1 - c); b.col.push(1, 1, 1); } b.idx.push(i, i + 1, i + 2, i, i + 2, i + 3); }
      const g = groupOf(out); plantTrees(g, trees); for (const kind of ['leaves', 'pineleaves']) many(g, unitShape(toy() ? 'soft' : 'ball'), oneColor(colorOf(kind === 'leaves' ? 'leaf' : 'pine')), loose.filter(q => q[3] === kind).map(([x, y, z]) => (toy() ? [x + .5, y + .5, z + .5, 1.04, 1.04, 1.04] : [x + .5, y + .45, z + .5, .74, .7, .74, .92 + .16 * cellHash(x, y, z, 6)])));
      for (const b of new Set(columns.map(c => c[4]))) { const own = columns.filter(c => c[4] === b), m = oneColor(meanOf(tilesOf(b)[1])), wood = /log|planks/.test(b); many(g, unitShape('tube'), m, own.flatMap(([x, y, z, n]) => { const X = x + .5, Z = z + .5; return wood ? [[X, y + n / 2, Z, .3, n, .3]] : [[X, y + n / 2, Z, .37, n, .37], [X, y + .32, Z, .47, .22, .47], [X, y + n - .32, Z, .47, .22, .47]]; })); if (!wood) many(g, unitShape('chunk'), m, own.flatMap(([x, y, z, n]) => [[x + .5, y + .11, z + .5, 1.14, .22, 1.14], [x + .5, y + n - .11, z + .5, 1.14, .22, 1.14]])); }
      if (w.doors) for (const d of w.doors) if ([0, 1].every(i => !raw(d.x, d.y + i, d.z)) && isOpaque(raw(d.x, d.y + 2, d.z)) && isOpaque(raw(d.x - 1, d.y, d.z))) hangDoor(g, d); return g;
    } };
}
const meanOf = tile => { const c = smoothTile(tile, pixelCanvas(16, 16, TILE[tile], strSeed(tile))), g = newCanvas(1).getContext('2d'); g.drawImage(c, 0, 0, 1, 1); const [r, q, b] = g.getImageData(0, 0, 1, 1).data; return '#' + [r, q, b].map(v => v.toString(16).padStart(2, '0')).join(''); };
// one step of a roof as a piece of a slope. Over the edge of the house it is only a thick board, and under it the gable has the color of the wall
function addSlope(out, tile, x, y, z, { dir, over, wall }) {
  const top = bucketOf(out, tile, 'solid'), side = wall ? bucketOf(out, tilesOf(wall)[1], 'solid') : top, T = .34, low = over ? T : null, f = z => (dir === 'front' ? 1 - z : dir === 'back' ? z : .5 - Math.abs(z - .5)) + T, g = z => (low == null ? 0 : f(z) - low), parts = dir === 'peak' ? [[0, .5], [.5, 1]] : [[0, 1]];
  const put = (b, pts, n, k) => { const l = Math.hypot(...n); addQuad(b, pts.map(p => [p[0] + x, p[1] + y, p[2] + z]), n.map(v => v / l), CARD, k); };
  for (const [a, c] of parts) { const ha = f(a), hc = f(c); put(top, [[0, hc, c], [1, hc, c], [1, ha, a], [0, ha, a]], [0, c - a, ha - hc], 1); put(top, [[0, g(a), a], [1, g(a), a], [1, g(c), c], [0, g(c), c]], [0, a - c, hc - ha], .62); for (const [X, n] of [[1, 1], [0, -1]]) { const q = [[X, g(c), c], [X, g(a), a], [X, ha, a], [X, hc, c]]; put(side, n > 0 ? q : q.reverse(), [n, 0, 0], .86); } }
  put(top, [[0, g(1), 1], [1, g(1), 1], [1, f(1), 1], [0, f(1), 1]], [0, 0, 1], .95); put(top, [[1, g(0), 0], [0, g(0), 0], [0, f(0), 0], [1, f(0), 0]], [0, 0, -1], .9);
}
function addWindow(out, x, y, z, across, night) {
  const box = (u0, y0, u1, y1, d0, d1, tile, kind = 'solid') => { const a = across === 'z' ? [u0, y0, d0] : [d0, y0, u0], b = across === 'z' ? [u1, y1, d1] : [d1, y1, u1]; addBox(out, [tile, tile, tile], kind, x, y, z, a, b); };
  box(.1, .1, .9, .9, .3, .7, night ? 'pane_lit' : 'pane', night ? 'glow' : 'solid'); for (const q of [[0, 0, 1, .13], [0, .87, 1, 1], [0, .13, .13, .87], [.87, .13, 1, .87], [.46, .13, .54, .87], [.13, .46, .87, .54]]) box(...q, -.07, 1.07, 'white'); box(-.06, -.08, 1.06, .04, -.16, 1.16, 'white');
}
TILE.pane = px => px(0, 0, '#7cc8f5', 16, 16); TILE.pane_lit = px => px(0, 0, '#ffd27a', 16, 16);
SMOOTH_TILE.pane = g => { const q = g.createLinearGradient(0, 0, SM, SM); q.addColorStop(0, '#a9e2ff'); q.addColorStop(1, '#4aa8ec'); g.fillStyle = q; g.fillRect(0, 0, SM, SM); g.fillStyle = 'rgba(255,255,255,.55)'; g.beginPath(); g.moveTo(20, 70); g.lineTo(70, 20); g.lineTo(92, 20); g.lineTo(20, 92); g.fill(); };
function hangDoor(g, { x, y, z }) { const put = (w, h, d, c, at) => { const m = new THREE.Mesh(softBox(w, h, d, .7), oneColor(c)); m.position.set(x + .5 + at[0], y + at[1], z + .5 + at[2]); m.castShadow = m.receiveShadow = true; g.add(m); }; put(14.4, 31, 3, colorOf('dark'), [0, .97, .1]); put(10, 11, 1, colorOf('brown'), [0, 1.42, .2]); put(10, 11, 1, colorOf('brown'), [0, .55, .2]); put(1.8, 1.8, 1.8, colorOf('yellow'), [.32, .95, .28]); put(20, 2.4, 9, colorOf('white'), [0, .06, .6]); }
function plantTrees(g, trees) {
  const leaf = kind => oneColor(colorOf(kind === 'pine' ? 'pine' : 'leaf')), of = kind => trees.filter(t => (t.kind === 'pine') === (kind === 'pine')), mid = t => [t.at[0] + .5, t.at[1], t.at[2] + .5], r = (t, k) => cellHash(t.at[0], k, t.at[2], 17);
  many(g, unitShape(toy() ? 'chunk' : 'tube'), oneColor(colorOf('log')), trees.map(t => { const [x, y, z] = mid(t), w = toy() ? .92 : .36; return [x, y + (t.h - .8) / 2 - .4, z, w, t.h + .4, w]; }));
  if (toy()) { // chunky steps, like a tree cut out of foam
    many(g, unitShape('chunk'), leaf('oak'), of('oak').flatMap(t => { const [x, y, z] = mid(t), k = .94 + .12 * r(t, 1); return [[x, y + t.h - .9, z, 4.7 * k, 2.1, 4.7 * k], [x, y + t.h + .62, z, 3.2 * k, 1.3, 3.2 * k, 1.05]]; }));
    many(g, unitShape('chunk'), leaf('pine'), of('pine').flatMap(t => { const [x, y, z] = mid(t); return [3.6, 2.8, 2, 1.1].map((w, i) => [x, y + 2 + i * (t.h - .6) / 3.4, z, w, (t.h - .4) / 3.2, w, 1 + i * .04]); }));
  } else {
    many(g, unitShape('ball'), leaf('oak'), of('oak').flatMap(t => { const [x, y, z] = mid(t), a0 = r(t, 1) * 6; return [[x, y + t.h - .1, z, 2.1, 1.75, 2.1, .95], ...[0, 1, 2, 3, 4].map(i => { const a = a0 + i * 1.257, k = 1.25 + .4 * r(t, i + 2); return [x + Math.cos(a) * 1.5, y + t.h - .75 + .5 * r(t, i + 9), z + Math.sin(a) * 1.5, k, k * .82, k, .82 + .1 * (i % 2)]; }), [x - .4, y + t.h + 1.1, z + .2, 1.35, 1.1, 1.35, 1.14]]; }));
    many(g, unitShape('cone'), leaf('pine'), of('pine').flatMap(t => { const [x, y, z] = mid(t); return [[2.2, 2.6], [1.75, 2.3], [1.2, 1.9]].map(([w, h], i) => [x, y + 2.1 + i * (t.h - 1) / 2.6, z, w, h, w, .85 + i * .12]); }));
  }
}

// ---------- sky ----------
const SMOOTH_SKY = { toy: { day: { top: '#12b5ff', low: '#a6ecff' }, sunset: { top: '#6a58e0', low: '#ffa06a' }, night: { top: '#16206a', low: '#4a5fd0' } }, stick: { day: { top: '#2f7fd8', low: '#cfeaf6' }, sunset: { top: '#51479e', low: '#ffab6b' }, night: { top: '#0b1a4c', low: '#2f58ad' } } };
const smoothSky = name => (smooth() && SMOOTH_SKY[EPISODE.look][name]) || {};
function softClouds(group, color) {
  const r = rng(12), at = []; for (let i = 0; i < 30; i++) { const x = (r() - .5) * 230, z = -52 - r() * 70, y = 17 + r() * 34, k = 2.8 + r() * 3.4, n = 6; for (let q = 0; q < n; q++) { const u = q - (n - 1) / 2; at.push([x + u * k * .95 + (r() - .5) * k, y + (r() - .3) * k * .7, z + (r() - .5) * k, k * (1.15 - Math.abs(u) * .2), k * (1.15 - Math.abs(u) * .2) * (toy() ? .92 : .82), k]); } }
  many(group, unitShape('ball'), new THREE.MeshLambertMaterial({ color, emissive: color, emissiveIntensity: toy() ? .16 : .3, fog: false }), at); group.children.at(-1).castShadow = false;
}
function bigMoon(sc) {
  const c = newCanvas(512), g = c.getContext('2d'), halo = g.createRadialGradient(256, 256, 60, 256, 256, 256); for (let i = 0; i <= 12; i++) halo.addColorStop(i / 12, `rgba(130,175,255,${(.62 * (1 - i / 12) ** 2.6).toFixed(3)})`); g.fillStyle = halo; g.fillRect(0, 0, 512, 512); g.fillStyle = '#f3f8ff'; g.beginPath(); g.arc(256, 256, 92, 0, 7); g.fill(); g.fillStyle = 'rgba(150,180,225,.5)'; for (const [x, y, r] of [[228, 226, 20], [290, 262, 28], [244, 300, 14], [272, 206, 9]]) { g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; const m = new THREE.Mesh(new THREE.PlaneGeometry(58, 58), new THREE.MeshBasicMaterial({ map: t, transparent: true, fog: false, depthWrite: false })); m.position.set(-20, 44, -118); m.lookAt(0, 4, 0); m.renderOrder = -4; sc.add(m);
}

// ---------- items ----------
// drawn on a sheet of 16 x 16 units, y down. Anything else is its pixel sprite with the steps rounded off
const poly = (g, c, ...p) => { g.fillStyle = c; g.beginPath(); p.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); g.fill(); }, dot = (g, c, x, y, a, b = a, t = 0) => { g.fillStyle = c; g.beginPath(); g.ellipse(x, y, a, b, t, 0, 7); g.fill(); };
// the sign on the coins, that reads well from both sides
const dollar = (g, x, y, size, c) => { g.fillStyle = c; g.font = `800 ${size}px "Montserrat"`; g.textAlign = 'center'; g.textBaseline = 'alphabetic'; g.fillText('$', x, y + size * .35); };
const ITEM_ART = {
  diamond(g) { const L = [.8, 6], R = [15.2, 6], a = [4, 2.6], b = [12, 2.6], m = [5.2, 6.4], n = [10.8, 6.4], t = [8, 2.4], v = [8, 14.6]; poly(g, '#2f8df2', L, a, b, R, v); poly(g, '#d9f3ff', a, t, m); poly(g, '#8fd2ff', L, a, m); poly(g, '#5fb8ff', t, n, m); poly(g, '#eafaff', t, b, n); poly(g, '#5aaeff', b, R, n); poly(g, '#a9e0ff', L, m, v); poly(g, '#1f6fe0', m, [8, 6.5], v); poly(g, '#63bcff', [8, 6.5], n, v); poly(g, '#1a5fcf', n, R, v); poly(g, '#ffffff', [6.1, 6.8], [7.2, 6.8], [7.6, 11.4]); },
  coin(g) { dot(g, '#d98f12', 8, 8.4, 6.6); dot(g, '#ffd130', 8, 8, 6.4); dot(g, '#f0ab1c', 8, 8, 4.9); dot(g, '#ffdf62', 8, 8, 4.3); dollar(g, 8, 8, 7.6, '#a85f04'); dot(g, 'rgba(255,255,255,.85)', 3.7, 4.5, 1.3, .5, -.8); },
  pencil(g) { g.save(); g.translate(8, 8); g.rotate(-.75); poly(g, '#f2bd8a', [4.6, -1.7], [7.6, 0], [4.6, 1.7]); poly(g, '#2b2c35', [6.6, -.6], [7.7, 0], [6.6, .6]); g.fillStyle = '#ffc21f'; g.fillRect(-4.8, -1.7, 9.5, 3.4); g.fillStyle = '#e59b10'; g.fillRect(-4.8, .55, 9.5, 1.15); g.fillStyle = '#b9c2cb'; g.fillRect(-6, -1.7, 1.3, 3.4); g.fillStyle = '#ff7f96'; g.beginPath(); g.roundRect(-7.7, -1.7, 1.9, 3.4, [1.1, 0, 0, 1.1]); g.fill(); g.restore(); },
  bag(g) { g.fillStyle = '#b87f3d'; g.beginPath(); g.moveTo(5.8, 4.6); g.bezierCurveTo(1.4, 7.6, .6, 14.8, 4.2, 15); g.lineTo(11.8, 15); g.bezierCurveTo(15.4, 14.8, 14.6, 7.6, 10.2, 4.6); g.closePath(); g.fill(); dot(g, '#cf9550', 6.4, 10, 2.8, 3.8, .2); poly(g, '#b87f3d', [4.6, .9], [6.8, 1.9], [8, .8], [9.2, 1.9], [11.4, .9], [10, 4.4], [6, 4.4]); g.fillStyle = '#7a4d22'; g.beginPath(); g.roundRect(5, 3.7, 6, 1.4, .7); g.fill(); dot(g, '#ffd130', 8, 10.2, 2.7); dot(g, '#e59b10', 8, 10.2, 1.7); },
  soup(g) { dot(g, '#f08a34', 8, 7.4, 6.6, 2); poly(g, '#e5e9f2', [1.2, 7.4], [14.8, 7.4], [12.4, 13], [10.4, 14], [5.6, 14], [3.6, 13]); dot(g, '#f7f9ff', 8, 7.3, 7, 2.3); dot(g, '#ff9a3d', 8, 7.4, 5.9, 1.7); dot(g, '#ffd08a', 6, 7.1, 1.1, .4); dot(g, '#5cb83a', 9.6, 7.7, .9, .35); g.strokeStyle = 'rgba(255,255,255,.9)'; g.lineWidth = .7; g.lineCap = 'round'; for (const x of [5.6, 8, 10.4]) { g.beginPath(); g.moveTo(x, 4.6); g.bezierCurveTo(x - 1, 3.6, x + 1, 2.6, x, 1.4); g.stroke(); } },
  lantern(g) { g.strokeStyle = '#4b4f58'; g.lineWidth = .9; g.beginPath(); g.arc(8, 4.6, 3, Math.PI, 0); g.stroke(); g.fillStyle = '#ffcf33'; g.beginPath(); g.roundRect(4.6, 5.6, 6.8, 7.6, 1.6); g.fill(); dot(g, '#fff6c8', 8, 9.6, 1.9, 2.8); g.fillStyle = '#33363f'; g.beginPath(); g.roundRect(3.8, 4.4, 8.4, 1.8, .7); g.roundRect(3.8, 12.6, 8.4, 2, .7); g.roundRect(4.3, 5, .8, 8, .3); g.roundRect(10.9, 5, .8, 8, .3); g.fill(); },
  heart(g) { g.fillStyle = '#ee2b3b'; g.beginPath(); g.moveTo(8, 14.4); g.bezierCurveTo(-3, 7, 3, -.6, 8, 4.2); g.bezierCurveTo(13, -.6, 19, 7, 8, 14.4); g.fill(); dot(g, 'rgba(255,255,255,.75)', 4.8, 5, 1.6, .9, -.7); },
  gold(g) { poly(g, '#ffd43a', [4.6, 5.4], [11.6, 5.4], [14.6, 11.6], [1.4, 11.6]); poly(g, '#fff0a0', [5.2, 6], [11, 6], [11.6, 7.2], [4.6, 7.2]); poly(g, '#d9960f', [1.4, 11.6], [14.6, 11.6], [14, 13], [2, 13]); },
};
const sprites = new Map(), pixelItem = name => { const [b, col] = name.split('#'); return pixelCanvas(16, 16, px => (ITEMS[b] ? (col ? ITEMS[b](px, '#' + col) : ITEMS[b](px)) : ITEMS.apple(px))); };
function smoothSprite(name) { if (!sprites.has(name)) { const c = newCanvas(256), g = c.getContext('2d'); if (ITEM_ART[name]) { g.scale(16, 16); ITEM_ART[name](g); } else g.drawImage(brushed(pixelItem(name)), 0, 0, 256, 256); sprites.set(name, c); } return sprites.get(name); }
function inkSprite(name) { const k = name + '|ink'; if (!sprites.has(k)) { const s = smoothSprite(name), dark = newCanvas(256), d = dark.getContext('2d'), c = newCanvas(300), g = c.getContext('2d'); d.drawImage(s, 0, 0); d.globalCompositeOperation = 'source-in'; d.fillStyle = BLACK; d.fillRect(0, 0, 256, 256); for (let i = 0; i < 24; i++) g.drawImage(dark, 22 + Math.cos(i / 24 * 6.283) * 9, 22 + Math.sin(i / 24 * 6.283) * 9); g.drawImage(s, 22, 22); sprites.set(k, c); } return sprites.get(k); }
// the edge of a picture as closed lines, one unit wide, y up. Lines that turn clockwise are outside, the others are holes
function edgesOf(c) {
  const N = 64, g = newCanvas(N).getContext('2d', { willReadFrequently: true }); g.drawImage(c, 0, 0, N, N); const d = g.getImageData(0, 0, N, N).data, on = (x, y) => x >= 0 && y >= 0 && x < N && y < N && d[(y * N + x) * 4 + 3] > 128, go = new Map(), add = (a, b) => { const k = a.join(); (go.get(k) || go.set(k, []).get(k)).push(b); };
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (on(x, y)) { if (!on(x, y - 1)) add([x, y], [x + 1, y]); if (!on(x + 1, y)) add([x + 1, y], [x + 1, y + 1]); if (!on(x, y + 1)) add([x + 1, y + 1], [x, y + 1]); if (!on(x - 1, y)) add([x, y + 1], [x, y]); }
  const loops = []; for (const [k, list] of go) while (list.length) { const start = k.split(',').map(Number), pts = [start]; let p = list.pop(); while (p.join() !== k && go.get(p.join())?.length) { pts.push(p); p = go.get(p.join()).pop(); } if (pts.length > 14) loops.push(pts); }
  return loops.map(pts => { for (let r = 0; r < 2; r++) pts = pts.map((_, i) => [0, 1].map(a => [-2, -1, 0, 1, 2].reduce((t, k) => t + pts[(i + k + pts.length) % pts.length][a], 0) / 5)); const q = pts.filter((_, i) => i % 2 === 0).map(([x, y]) => [x / N - .5, .5 - y / N]); return { q, area: q.reduce((t, p, i) => { const n = q[(i + 1) % q.length]; return t + p[0] * n[1] - n[0] * p[1]; }, 0) / 2 }; });
}
const itemShapes = new Map();
function smoothItem(name) {
  if (!itemShapes.has(name)) {
    if (stick()) { const t = new THREE.CanvasTexture(inkSprite(name)); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; itemShapes.set(name, { geo: new THREE.PlaneGeometry(1.17, 1.17), mat: new THREE.MeshBasicMaterial({ map: t, transparent: true, alphaTest: .35, side: THREE.DoubleSide }) }); }
    else {
      const s = smoothSprite(name), loops = edgesOf(s), holes = loops.filter(l => l.area > 0), inside = (p, q) => { let r = false; for (let i = 0, j = q.length - 1; i < q.length; j = i++) if (q[i][1] > p[1] !== q[j][1] > p[1] && p[0] < (q[j][0] - q[i][0]) * (p[1] - q[i][1]) / (q[j][1] - q[i][1]) + q[i][0]) r = !r; return r; }, line = q => q.map(p => new THREE.Vector2(...p));
      const shapes = loops.filter(l => l.area < 0).map(l => { const h = new THREE.Shape(line(l.q)); h.holes = holes.filter(o => inside(o.q[0], l.q)).map(o => new THREE.Path(line(o.q))); return h; }), geo = new THREE.ExtrudeGeometry(shapes, { depth: .1, bevelEnabled: true, bevelThickness: .035, bevelSize: .02, bevelSegments: 2, curveSegments: 4 }); geo.translate(0, 0, -.05);
      const p = geo.attributes.position, uv = geo.attributes.uv; for (let i = 0; i < p.count; i++) { const u = p.getX(i) * .96 + .5; uv.setXY(i, clamp(name === 'coin' && geo.attributes.normal.getZ(i) < -.5 ? 1 - u : u), clamp(p.getY(i) * .96 + .5)); } const c = newCanvas(256), g = c.getContext('2d'); for (let r = 20; r >= 0; r -= 4) for (let a = 0; a < (r ? 12 : 1); a++) g.drawImage(s, Math.cos(a / 12 * 6.283) * r, Math.sin(a / 12 * 6.283) * r);
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; itemShapes.set(name, { geo, mat: plasticMat({ map: t, ...(name === 'lantern' ? { emissive: '#ffffff', emissiveMap: t, emissiveIntensity: .85 } : {}) }) });
    }
  }
  const { geo, mat } = itemShapes.get(name), m = new THREE.Mesh(geo, mat); m.castShadow = true; return m;
}
// single blocks: the pieces of something that falls, and blocks that act or are held
function smoothPieces(b) {
  if (/leaves$/.test(b)) return [{ geo: toy() ? softBox(16, 16, 16, 2.6) : new THREE.SphereGeometry(.62, 14, 10), mat: oneColor(colorOf(b === 'leaves' ? 'leaf' : 'pine')), kind: 'solid' }];
  const t = tilesOf(b); if (BLOCK_INFO[b].kind !== 'cube' || BLOCK_INFO[b].light || t[0] !== t[1]) return null; const geo = softBox(16, 16, 16, toy() ? 1.8 : .5).clone(); geo.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(geo.attributes.position.count * 3).fill(1), 3)); return [{ geo, mat: tileMat(t[1], 'solid'), kind: 'solid' }];
}
