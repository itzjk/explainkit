// The block world as data: which blocks exist, what the ground looks like, how a set is built and what each event changes.
// Pure functions, no drawing: the page (blocks.js) and the checker in Node (src/blocks.mjs) both run this same file.
// Coordinates: x grows to the right, y up, z towards the camera. The ground's top is y = 0, so things stand on y = 0
// and the grass itself is the layer y = -1.
// the looks filmed loud and fast, and the hero of each one: he wears the same in every video
const HEROES = { wild: { name: 'cluck', base: 'chicken_suit' }, stick: { name: 'stick', base: 'stickman' }, toy: { name: 'kid', base: 'hoodie' } };
const BLOCK_INFO = (() => {
  const cube = n => Object.fromEntries(n.split(' ').map(k => [k, { kind: 'cube' }]));
  const of = (kind, n, extra = {}) => Object.fromEntries(n.split(' ').map(k => [k, { kind, ...extra }]));
  return {
    ...cube('grass dirt path stone cobble stonebrick brick sand sandstone gravel clay snow moss mud planks log darkplanks obsidian bedrock farmland wetland'),
    ...cube('coal_ore iron_ore gold_ore diamond_ore emerald_ore red_ore iron_block gold_block diamond_block emerald_block coal_block'),
    ...cube('red orange yellow lime green teal blue purple pink white gray black brown'),
    ...cube('hay pumpkin melon bookshelf workbench furnace barrel tnt piston sponge ember moonrock metal'),
    ...of('cube', 'lamp glowrock', { light: '#ffd890' }),
    ...cube('leaves pineleaves'), ...of('cutout', 'glass cage'), ...of('cutout', 'ice', { alpha: .72 }),
    ...of('liquid', 'water', { alpha: .74 }), ...of('liquid', 'lava', { light: '#ff8a2a' }), ...of('liquid', 'portal', { alpha: .8, light: '#a05cff' }),
    ...of('cross', 'sapling flower tulip tallgrass wheat sprout carrots reeds mushroom web bush'), ...of('cross', 'fire', { light: '#ff9a3a' }),
    ...of('flat', 'rail wire plate lily carpet'), ...of('torch', 'torch', { light: '#ffb45a' }),
    ...of('slab', 'slab woodslab'), ...of('fence', 'fence'), ...of('chest', 'chest'), ...of('cactus', 'cactus'), ...of('bed', 'bed'),
  };
})();
const BLOCK_NAMES = Object.keys(BLOCK_INFO);
const isSolid = b => !!b && ['cube', 'cutout', 'slab', 'fence', 'chest', 'cactus', 'bed'].includes(BLOCK_INFO[b]?.kind);
const isOpaque = b => !!b && BLOCK_INFO[b]?.kind === 'cube';
const LANDS = ['plains', 'flat', 'forest', 'desert', 'snow', 'ocean', 'cave', 'ember', 'sky', 'moon'];
const WORLD_R = 46, FLAT_R = 15; // how far the ground goes, and how far around the center it stays level

const cellKey = (x, y, z) => `${x},${y},${z}`;
const cellHash = (x, y, z, s = 0) => { let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(z | 0, 1440662683) ^ Math.imul((s | 0) + 11, 982451653); h = Math.imul(h ^ (h >>> 13), 1274126177); h = Math.imul(h ^ (h >>> 15), 2246822519); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const smooth01 = v => { v = Math.max(0, Math.min(1, v)); return v * v * (3 - 2 * v); };
function hillNoise(x, z, s, size) {
  const gx = Math.floor(x / size), gz = Math.floor(z / size), fx = smooth01(x / size - gx), fz = smooth01(z / size - gz), h = (a, b) => cellHash(a, 7, b, s);
  return (h(gx, gz) * (1 - fx) + h(gx + 1, gz) * fx) * (1 - fz) + (h(gx, gz + 1) * (1 - fx) + h(gx + 1, gz + 1) * fx) * fz;
}
// Level around the center and in front of it, where the camera is; hills behind and to the sides.
function groundHeight(land, x, z, seed = 1) {
  if (['flat', 'cave', 'sky'].includes(land)) return 0;
  const r = Math.hypot(x, Math.min(0, z)) * (z > 0 ? .9 : 1), k = smooth01((r - FLAT_R) / 16) * (z > 10 ? .35 : 1);
  const tall = { plains: 4, forest: 6, desert: 5, snow: 11, ocean: 0, ember: 14, moon: 8 }[land] ?? 9;
  return Math.round(k * tall * (.75 * hillNoise(x, z, seed, 13) + .25 * hillNoise(x, z, seed + 5, 5)));
}
function landBlock(land, x, y, z, seed = 1) {
  if (Math.abs(x) > WORLD_R || Math.abs(z) > WORLD_R) return null;
  if (land === 'sky') return null;
  if (y < -40) return null;
  if (y === -40) return 'bedrock';
  const deep = () => { const v = cellHash(x, y, z, seed + 3); return v < .012 ? 'coal_ore' : v < .02 ? 'iron_ore' : v < .023 && y < -10 ? 'gold_ore' : v < .026 && y < -14 ? 'diamond_ore' : 'stone'; };
  if (land === 'cave') {
    const wall = 9 + 3 * hillNoise(x + 50, y * 2 + z, seed, 6), roof = 7 + Math.round(2 * hillNoise(x, z, seed + 9, 5));
    if (y >= 0 && y < roof && Math.hypot(x, Math.min(0, z)) < wall && z < 40) return null;
    if (y >= 0 && z > 4 && Math.abs(x) < wall && y < roof) return null;
    return y > 13 ? null : deep();
  }
  const h = groundHeight(land, x, z, seed), top = h - 1;
  if (land === 'ocean') return y > -1 ? null : y >= -7 ? 'water' : y >= -9 ? 'sand' : deep();
  if (y > top) return null;
  if (land === 'moon') return 'moonrock';
  if (land === 'ember') return 'ember';
  if (y === top) return { desert: 'sand', snow: 'snow' }[land] || 'grass';
  if (y > top - 4) return { desert: 'sandstone' }[land] || 'dirt';
  return deep();
}

const span = (a, b) => { const o = []; for (let i = Math.min(a, b); i <= Math.max(a, b); i++) o.push(i); return o; };
// every cell of a from/to box, a single "at", or a "cells" list; bottom to top, left to right
// "path": corner after corner; between two corners it goes along the top first and then straight down, the way water does
function pathCells(path) { const out = [], seen = new Set(), put = c => { const k = cellKey(...c); if (!seen.has(k)) { seen.add(k); out.push([...c]); } }; path.forEach((p, i) => { const to = p.map(Math.round); if (!i) return put(to); const c = path[i - 1].map(Math.round); for (const ax of [0, 2, 1]) while (c[ax] !== to[ax]) { c[ax] += Math.sign(to[ax] - c[ax]); put(c); } }); return out; }
function cellsOf(o) {
  if (o.path) return pathCells(o.path);
  if (o.cells) return o.cells.map(c => c.map(Math.round));
  if (o.at && !o.from) return [o.at.map(Math.round)];
  if (!o.from) return [];
  const a = o.from.map(Math.round), b = (o.to || o.from).map(Math.round), out = [];
  for (const y of span(a[1], b[1])) for (const z of span(a[2], b[2])) for (const x of span(a[0], b[0])) out.push([x, y, z]);
  return out;
}
const boxOf = o => { const a = o.from.map(Math.round), b = (o.to || o.from).map(Math.round); return [0, 1, 2].map(i => [Math.min(a[i], b[i]), Math.max(a[i], b[i])]); };
function pickBlock(o, x, y, z, i) {
  if (!o.blocks) return o.block;
  const n = o.blocks.length, p = o.pattern || 'random';
  if (p === 'checker') return o.blocks[(((x + y + z) % n) + n) % n];
  if (p === 'rows') return o.blocks[((z % n) + n) % n];
  if (p === 'columns') return o.blocks[((x % n) + n) % n];
  if (p === 'layers') return o.blocks[((y % n) + n) % n];
  return o.blocks[Math.floor(cellHash(x, y, z, 21) * n)];
}
// Building tools. put(x, y, z, block) writes one cell; block null clears it.
const DIRECTIONS = { right: [1, 0], left: [-1, 0], back: [0, -1], front: [0, 1] };
const BUILD_OPS = {
  fill(o, put) { cellsOf(o).forEach(([x, y, z], i) => put(x, y, z, pickBlock(o, x, y, z, i))); },
  clear(o, put) { cellsOf(o).forEach(([x, y, z]) => put(x, y, z, null)); },
  walls(o, put) { const [bx, , bz] = boxOf(o); cellsOf(o).forEach(([x, y, z], i) => { if (x === bx[0] || x === bx[1] || z === bz[0] || z === bz[1]) put(x, y, z, pickBlock(o, x, y, z, i)); }); },
  hollow(o, put) { const [bx, by, bz] = boxOf(o); cellsOf(o).forEach(([x, y, z], i) => put(x, y, z, x === bx[0] || x === bx[1] || y === by[0] || y === by[1] || z === bz[0] || z === bz[1] ? pickBlock(o, x, y, z, i) : null)); },
  frame(o, put) { const b = boxOf(o); cellsOf(o).forEach(([x, y, z], i) => { const e = [x, y, z].filter((v, k) => v === b[k][0] || v === b[k][1]).length; if (e >= 2) put(x, y, z, pickBlock(o, x, y, z, i)); }); },
  sphere(o, put) { const [cx, cy, cz] = o.at, r = o.radius || 3; for (const y of span(cy - r, cy + r)) for (const z of span(cz - r, cz + r)) for (const x of span(cx - r, cx + r)) { const d = Math.hypot(x - cx, y - cy, z - cz); if (d <= r + .3 && (!o.hollow || d > r - .8)) put(x, y, z, pickBlock(o, x, y, z)); } },
  cylinder(o, put) { const [cx, cy, cz] = o.at, r = o.radius || 3, h = o.height || 1; for (const y of span(cy, cy + h - 1)) for (const z of span(cz - r, cz + r)) for (const x of span(cx - r, cx + r)) { const d = Math.hypot(x - cx, z - cz); if (d <= r + .3 && (!o.hollow || d > r - .75)) put(x, y, z, pickBlock(o, x, y, z)); } },
  pyramid(o, put) { const [cx, cy, cz] = o.at, r = o.radius || 4; for (let k = 0; k <= r; k++) for (const z of span(cz - r + k, cz + r - k)) for (const x of span(cx - r + k, cx + r - k)) put(x, cy + k, z, pickBlock(o, x, cy + k, z)); },
  stairs(o, put) { const [x0, y0, z0] = o.at, n = o.height || 4, w = o.width || 2, d = DIRECTIONS[o.towards || 'right']; for (let k = 0; k < n; k++) for (let j = 0; j < w; j++) for (let y = 0; y <= k; y++) put(x0 + d[0] * k + (d[1] ? j : 0), y0 + y, z0 + d[1] * k + (d[0] ? j : 0), pickBlock(o, x0 + k, y0 + y, z0 + j)); },
  tree(o, put, w) { w?.trees.push({ at: o.at, h: o.height || 5, kind: o.kind || 'oak' }); growTree(o.at, o.height || 5, o.kind || 'oak', put); },
  house(o, put, w) {
    const [x0, y0, z0] = o.at, w0 = o.width || o.size?.[0] || 7, d = o.depth || o.size?.[2] || 6, h = o.height || o.size?.[1] || 4, wall = o.block || 'planks', roof = o.roof || 'darkplanks', x1 = x0 + w0 - 1, z1 = z0 - d + 1;
    BUILD_OPS.fill({ block: 'cobble', from: [x0, y0 - 1, z0], to: [x1, y0 - 1, z1] }, put); BUILD_OPS.hollow({ block: wall, from: [x0, y0, z0], to: [x1, y0 + h - 1, z1] }, (x, y, z, b) => { if (b || y > y0) put(x, y, z, y === y0 && !b ? null : b); });
    for (const [x, z] of [[x0, z0], [x1, z0], [x0, z1], [x1, z1]]) BUILD_OPS.fill({ block: 'log', from: [x, y0, z], to: [x, y0 + h - 1, z] }, (x, y, z, b) => { put(x, y, z, b); w?.posts.set(cellKey(x, y, z), wall); });
    BUILD_OPS.clear({ from: [x0 + 1, y0, z0 - 1], to: [x1 - 1, y0 + h - 2, z1 + 1] }, put);
    const door = x0 + Math.floor(w0 / 2); w?.doors.push({ x: door, y: y0, z: z0, inside: [x0, z1, x1, z0] }); BUILD_OPS.clear({ from: [door, y0, z0], to: [door, y0 + 1, z0] }, put);
    if (w0 >= 6) for (const x of [door - 2, door + 2]) if (x > x0 && x < x1) { put(x, y0 + 1, z0, 'glass'); if (o.night) put(x, y0 + 1, z0 - 1, 'lamp'); }
    const hole = (x, y, z) => o.worn && cellHash(x, y * 7 + 3, z, o.seed || 5) < .2; if (o.worn) for (let y = y0; y < y0 + h - 1; y++) for (const x of span(x0 + 1, x1 - 1)) if (cellHash(x, y, 11, o.seed || 5) < .22 && (x !== door || y > y0 + 1)) put(x, y, z0, cellHash(x, y, 4, 5) < .5 ? 'darkplanks' : 'cobble'); // a poor house: patches on the wall and holes in the roof
    for (let k = 0; k <= Math.floor((d + 1) / 2); k++) for (const x of span(x0 - 1, x1 + 1)) { if (hole(x, k, 1)) continue; const y = y0 + h - 1 + k, a = z0 + 1 - k, b = z1 - 1 + k; put(x, y, a, roof); put(x, y, b, roof); const end = { block: roof, over: x < x0 || x > x1, wall: x === x0 || x === x1 ? wall : null }; w?.slopes.set(cellKey(x, y, a), { ...end, dir: a === b ? 'peak' : 'front' }); if (a !== b) w?.slopes.set(cellKey(x, y, b), { ...end, dir: 'back' }); if (x === x0 || x === x1) for (const z of span(z0 - k, z1 + k)) if (z < z0 + 1 - k && z > z1 - 1 + k) put(x, y0 + h - 1 + k, z, wall); }
  },
  crops(o, put) { cellsOf(o).forEach(([x, y, z], i) => { put(x, y - 1, z, o.dry ? 'farmland' : 'wetland'); if (o.block || o.blocks) put(x, y, z, pickBlock(o, x, y, z, i)); }); },
  pool(o, put) { cellsOf(o).forEach(([x, y, z]) => put(x, y, z, o.block || 'water')); },
  scatter(o, put) { const [bx, by, bz] = boxOf(o); for (const z of span(...bz)) for (const x of span(...bx)) if (cellHash(x, 3, z, o.seed || 1) < (o.amount || .1)) put(x, by[0], z, pickBlock(o, x, by[0], z)); },
  // a piece of ground of another material, with the uneven edge that a square never has
  patch(o, put) { const [cx, cy, cz] = o.at, r = o.radius || 3, q = o.seed || 1; for (const z of span(cz - r - 2, cz + r + 2)) for (const x of span(cx - r - 2, cx + r + 2)) { const a = Math.atan2(z - cz, x - cx), edge = r * (.86 + .16 * Math.sin(2 * a + q) + .12 * Math.sin(3 * a + 2 * q)) + .7 * (cellHash(x, 4, z, q) - .5); if (Math.hypot(x - cx, z - cz) < edge) put(x, cy - 1, z, pickBlock(o, x, cy - 1, z)); } },
  // a thing lying on the ground: it stays there, shot after shot, until somebody takes it
  drop(o, put, w) { layThing(w, o); },
};
const thingKey = at => at.map(v => Math.floor(v)).join(',');
function layThing(w, { item, at, size }) { w.things.set(thingKey(at), { item: item || 'diamond', at: [...at], size }); }
function growTree([x, y, z], h, kind, put) {
  const pine = kind === 'pine', leaf = pine ? 'pineleaves' : 'leaves', leafAt = (a, b, c) => put(a, b, c, leaf, true);
  if (pine) for (let k = 0; k < h + 1; k++) { const r = k === h ? 0 : 1 + ((h - k) % 2 ? 1 : 0) * (k < h - 2 ? 1 : 0); for (const a of span(-r, r)) for (const c of span(-r, r)) if (Math.abs(a) + Math.abs(c) <= r + (r > 1 ? 1 : 0) && k > 0) leafAt(x + a, y + k + 1, z + c); }
  else for (let k = h - 2; k <= h + 1; k++) { const r = k >= h ? 1 : 2; for (const a of span(-r, r)) for (const c of span(-r, r)) { if (Math.abs(a) === r && Math.abs(c) === r && (k === h + 1 || cellHash(x + a, k, z + c, 4) < .5)) continue; leafAt(x + a, y + k, z + c); } }
  for (let k = 0; k < h; k++) put(x, y + k, z, 'log');
}

// A set turned into a world: get(x, y, z) answers for any cell. `over` holds everything that is not plain ground.
// trees, slopes, doors and posts only say what a group of blocks is, for the looks that draw it as one thing (blocks-smooth.js)
function buildWorld(set = {}) {
  const land = set.land || 'plains', seed = set.seed || 1, over = new Map(), trees = [];
  const base = (x, y, z) => landBlock(land, x, y, z, seed);
  const put = (x, y, z, b, soft) => { if (soft && over.get(cellKey(x, y, z))) return; over.set(cellKey(x, y, z), b || null); };
  if (['plains', 'forest', 'snow'].includes(land) && set.trees !== false) {
    const every = land === 'forest' ? 5 : 9, clearR = set.clearing ?? (land === 'forest' ? 9 : 13);
    for (let gx = -WORLD_R + 3; gx < WORLD_R - 3; gx += every) for (let gz = -WORLD_R + 3; gz < 9; gz += every) {
      const x = gx + Math.floor(cellHash(gx, 1, gz, seed) * every), z = gz + Math.floor(cellHash(gx, 2, gz, seed) * every);
      if (Math.hypot(x, z) < clearR || (z > 3 && Math.abs(x) < 12) || cellHash(gx, 3, gz, seed) < .3) continue;
      const t = { at: [x, groundHeight(land, x, z, seed), z], h: 4 + Math.floor(cellHash(x, 5, z, seed) * 3), kind: land === 'snow' ? 'pine' : 'oak' }; trees.push(t); growTree(t.at, t.h, t.kind, put);
    }
  }
  if (['plains', 'forest'].includes(land)) for (let x = -30; x <= 30; x++) for (let z = -34; z <= 14; z++) {
    const v = cellHash(x, 9, z, seed), y = groundHeight(land, x, z, seed); if (v > .055 || Math.hypot(x, z) < 3 || over.get(cellKey(x, y, z))) continue;
    put(x, y, z, v < .008 ? 'flower' : v < .014 ? 'tulip' : 'tallgrass');
  }
  if (land === 'desert') for (let k = 0; k < 14; k++) { const x = Math.round((cellHash(k, 1, 1, seed) - .5) * 60), z = -Math.round(cellHash(k, 2, 1, seed) * 34) - 3; if (Math.hypot(x, z) > 10) { const y = groundHeight(land, x, z, seed), n = 1 + Math.floor(cellHash(k, 3, 1) * 3); for (let j = 0; j < n; j++) put(x, y + j, z, 'cactus'); } }
  const world = { land, seed, over, trees, slopes: new Map(), doors: [], posts: new Map(), things: new Map(), cut: set.cut ?? null, time: set.time || 'day', faded: set.faded || 0, get(x, y, z) { if (this.cut != null && z >= this.cut && y < 0) return null; const k = cellKey(x, y, z); return over.has(k) ? over.get(k) : base(x, y, z); }, set(x, y, z, b) { over.set(cellKey(x, y, z), b || null); }, base };
  for (const o of set.build || []) { if (!BUILD_OPS[o.op]) throw new Error(`unknown build op "${o.op}"`); const q = o.at && o.op !== 'drop' ? { ...o, at: o.at.map(Math.round), ...(o.radius ? { radius: Math.round(o.radius) } : {}) } : o; BUILD_OPS[o.op](o.op === 'house' ? { night: set.time === 'night', ...q } : q, put, world); }
  settlePlants(world);
  return world;
}
// a flower with nothing under it, or a built block on top of it, goes away
function settlePlants(w) { for (const [k, b] of w.over) if (b && ['cross', 'flat', 'torch'].includes(BLOCK_INFO[b].kind)) { const [x, y, z] = k.split(',').map(Number); if (!isSolid(w.get(x, y - 1, z)) && b !== 'web' && b !== 'fire' && !(b === 'lily' && w.get(x, y - 1, z) === 'water')) w.over.set(k, null); } }
function copyWorld(w) { const c = { ...w, over: new Map(w.over), things: new Map(w.things) }; c.get = w.get; c.set = (x, y, z, b) => c.over.set(cellKey(x, y, z), b || null); c.get = function (x, y, z) { if (c.cut != null && z >= c.cut && y < 0) return null; const k = cellKey(x, y, z); return c.over.has(k) ? c.over.get(k) : c.base(x, y, z); }; return c; }

// Events that change the world. Each one answers: which cells, and what is in them afterwards.
const WORLD_EVENTS = ['place', 'break', 'pour', 'drain', 'fall', 'explode', 'swap', 'collapse', 'float'];
function eventCells(w, e) {
  if (e.do === 'explode') { const [cx, cy, cz] = e.at, r = e.radius || 3, out = []; for (const y of span(cy - r, cy + r)) for (const z of span(cz - r, cz + r)) for (const x of span(cx - r, cx + r)) { const b = w.get(Math.round(x), Math.round(y), Math.round(z)); if (b && b !== 'bedrock' && b !== 'obsidian' && BLOCK_INFO[b].kind !== 'liquid' && Math.hypot(x - cx, y - cy, z - cz) < r - 1 + 1.4 * cellHash(x, y, z, 8)) out.push([Math.round(x), Math.round(y), Math.round(z)]); } return out; }
  let cells = cellsOf(e);
  // water that ran from somewhere goes with its source: drain one cell of a stream and all of it dries up
  if (e.do === 'drain') { const mine = new Set(cells.map(c => cellKey(...c))), more = (w.streams || []).filter(s => s.some(c => mine.has(cellKey(...c)))).flat().filter(c => !mine.has(cellKey(...c))); cells = [...cells, ...more]; }
  if (e.do === 'collapse' || e.do === 'float') return cells.filter(c => { const b = w.get(...c); return b && b !== 'bedrock' && BLOCK_INFO[b].kind !== 'liquid' && (!e.only || [].concat(e.only).includes(b)); });
  if (e.do === 'break' || e.do === 'fall' || e.do === 'drain') return cells.filter(c => { const b = w.get(...c); return b && (e.do !== 'drain' || BLOCK_INFO[b].kind === 'liquid'); });
  if (e.do === 'swap' && e.only) return cells.filter(c => w.get(...c) === e.only);
  if (e.do === 'pour') return cells.filter(c => !isSolid(w.get(...c)));
  return cells;
}
// where each falling cell lands: straight down, on the first solid thing that is not falling too
function landings(w, cells) {
  const moving = new Set(cells.map(c => cellKey(...c))), filled = new Map(), out = [];
  for (const [x, y, z] of [...cells].sort((a, b) => a[1] - b[1])) {
    let ny = y; while (ny > -40 && !filled.has(cellKey(x, ny - 1, z)) && (moving.has(cellKey(x, ny - 1, z)) || !isSolid(w.get(x, ny - 1, z)))) ny--;
    if (ny <= -40) ny = -60; filled.set(cellKey(x, ny, z), 1); out.push({ from: [x, y, z], to: [x, ny, z], block: w.get(x, y, z) });
  }
  return out;
}
function applyEvent(w, e) {
  if (e.do === 'drop') return layThing(w, e); if (e.do === 'take') return void w.things.delete(thingKey(e.at));
  if (!WORLD_EVENTS.includes(e.do)) return;
  const cells = eventCells(w, e); if (e.do === 'collapse') w.rubble = [...(w.rubble || []), ...rubbleOf(tumble(w, e, cells))]; if (e.do === 'explode' && w.rubble) w.rubble = w.rubble.filter(q => Math.hypot(...q.p.map((v, i) => v - .5 - e.at[i])) >= (e.radius || 3)); if (e.do === 'explode') for (const [k, q] of w.things) if (Math.hypot(...q.at.map((v, i) => v - e.at[i])) < (e.radius || 3)) w.things.delete(k);
  if (e.do === 'pour' && e.path) w.streams = [...(w.streams || []), cells];
  if (e.do === 'place' || e.do === 'pour') cells.forEach(([x, y, z], i) => w.set(x, y, z, e.do === 'pour' ? e.block || 'water' : pickBlock(e, x, y, z, i)));
  else if (e.do === 'swap') cells.forEach(([x, y, z], i) => w.set(x, y, z, pickBlock(e, x, y, z, i)));
  else if (e.do === 'fall') { const l = landings(w, cells); l.forEach(d => w.set(...d.from, null)); l.forEach(d => { if (d.to[1] > -40) w.set(...d.to, d.block); }); }
  else cells.forEach(([x, y, z]) => w.set(x, y, z, null));
}
// the world as shot k finds it: the set, plus everything that earlier shots of the same set changed
function worldBefore(ep, k) {
  const name = ep.shots[k].set, w = buildWorld(ep.sets[name]); let from = 0;
  for (let j = 0; j <= k; j++) if (ep.shots[j].set === name && ep.shots[j].reset) from = j;
  for (let j = from; j < k; j++) if (ep.shots[j].set === name) for (const e of [...(ep.shots[j].events || [])].sort((a, b) => (a.s || 0) - (b.s || 0))) applyEvent(w, e);
  settlePlants(w); return w;
}
