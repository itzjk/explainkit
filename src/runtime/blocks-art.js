// Every texture, face and item in the block world is painted here, pixel by pixel, from code and a seed.
// There are no image files: nothing is copied from any game. Tiles are 16x16.
const hexRgb = h => { const v = parseInt(h.slice(1), 16); return [v >> 16, (v >> 8) & 255, v & 255]; };
const tone = (h, k) => { const [r, g, b] = hexRgb(h), f = v => Math.round(Math.max(0, Math.min(255, k >= 0 ? v + (255 - v) * k : v * (1 + k)))); return `rgb(${f(r)},${f(g)},${f(b)})`; };
const strSeed = s => { let h = 7; for (const c of s) h = Math.imul(h, 31) + c.charCodeAt(0) | 0; return h >>> 0; };
function pixelCanvas(w, h, fn, seed = 1) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'), r = rng(seed);
  const px = (x, y, col, ww = 1, hh = 1) => { if (col == null) { g.clearRect(x, y, ww, hh); return; } g.fillStyle = col; g.fillRect(x, y, ww, hh); };
  fn(px, r, g); return c;
}
// soft clumps of color: neighbouring pixels lean the same way, which is what makes pixel ground look painted and not like static
function grain(px, r, base, amount = .1, w = 16, h = 16, x0 = 0, y0 = 0) {
  const n = 5, grid = Array.from({ length: n * n }, () => r() * 2 - 1);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const v = grid[(Math.floor(y / 3.2) % n) * n + (Math.floor(x / 3.2) % n)]; px(x0 + x, y0 + y, tone(base, (v * .45 + (r() * 2 - 1) * .75) * amount)); }
}
const COLOR_BLOCKS = { red: '#c8413b', orange: '#e8842c', yellow: '#f2c230', lime: '#86c93a', green: '#4c8c3a', teal: '#1f9e95', blue: '#3a63c8', purple: '#8246b8', pink: '#e887a8', white: '#e9ecee', gray: '#7d858c', black: '#24262b', brown: '#7a5233' };
const GEMS = { coal: '#2c2e33', iron: '#dcb08d', gold: '#ffd23e', diamond: '#5fe3e0', emerald: '#3bd46c', red: '#f0412f' };
const TILE = {
  grass_top: (px, r) => { grain(px, r, '#6fb544', .17); for (let i = 0; i < 16; i++) px(Math.floor(r() * 16), Math.floor(r() * 16), '#8fd05c'); },
  dirt: (px, r) => { grain(px, r, '#8a5f3f', .2); for (let i = 0; i < 9; i++) px(Math.floor(r() * 16), Math.floor(r() * 16), r() < .5 ? '#a87d58' : '#694529'); },
  grass_side: (px, r) => { TILE.dirt(px, r); for (let x = 0; x < 16; x++) { const d = 3 + Math.floor(r() * 3); for (let y = 0; y < d; y++) px(x, y, tone('#6fb544', (r() - .5) * .28 - (y === d - 1 ? .16 : 0))); } },
  snow_side: (px, r) => { TILE.dirt(px, r); for (let x = 0; x < 16; x++) { const d = 4 + Math.floor(r() * 3); for (let y = 0; y < d; y++) px(x, y, tone('#f2f7fb', -r() * .06)); } },
  path_top: (px, r) => grain(px, r, '#b79a5e', .16),
  stone: (px, r) => { grain(px, r, '#8b9096', .1); for (let i = 0; i < 6; i++) { const x = Math.floor(r() * 12), y = Math.floor(r() * 16), n = 3 + Math.floor(r() * 4); for (let k = 0; k < n; k++) px((x + k) % 16, y, tone('#8b9096', -.17)); } },
  cobble: (px, r) => { const pts = Array.from({ length: 11 }, () => [r() * 16, r() * 16, r()]); for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) { let a = 99, b = 99, c = 0; for (const [u, v, t] of pts) { const dx = Math.min(Math.abs(x - u), 16 - Math.abs(x - u)), dy = Math.min(Math.abs(y - v), 16 - Math.abs(y - v)), d = Math.hypot(dx, dy); if (d < a) { b = a; a = d; c = t; } else if (d < b) b = d; } px(x, y, b - a < 1.1 ? '#5d6166' : tone('#8f9499', (c - .5) * .36 + (r() - .5) * .08)); } },
  stonebrick: (px, r) => { grain(px, r, '#8d9298', .1); for (let x = 0; x < 16; x++) { px(x, 7, '#5f6469'); px(x, 15, '#5f6469'); px(x, 0, '#a7acb1'); px(x, 8, '#a7acb1'); } for (let y = 0; y < 7; y++) px(15, y, '#5f6469'); for (let y = 8; y < 15; y++) px(7, y, '#5f6469'); },
  brick: (px, r) => { for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) { const row = Math.floor(y / 4), m = y % 4 === 3 || (x + (row % 2) * 4) % 8 === 7; px(x, y, m ? '#c9b8a8' : tone('#b1543f', (r() - .5) * .22)); } },
  sand: (px, r) => grain(px, r, '#e6d59c', .1),
  sandstone: (px, r) => { grain(px, r, '#dcc88c', .06); for (const y of [3, 4, 11]) for (let x = 0; x < 16; x++) px(x, y, tone('#dcc88c', -.1 - r() * .08)); },
  gravel: (px, r) => { grain(px, r, '#8d8581', .2); for (let i = 0; i < 16; i++) px(Math.floor(r() * 15), Math.floor(r() * 15), r() < .5 ? '#b3aaa4' : '#66605d', 2, 1); },
  clay: (px, r) => grain(px, r, '#9fa9b8', .07), snow: (px, r) => grain(px, r, '#eff5fa', .04), moss: (px, r) => grain(px, r, '#5f7f33', .22), mud: (px, r) => grain(px, r, '#4b3d38', .16),
  planks: (px, r) => boards(px, r, '#b98a54'), darkplanks: (px, r) => boards(px, r, '#6b4529'),
  log_side: (px, r) => { for (let x = 0; x < 16; x++) { const k = (r() - .5) * .36; for (let y = 0; y < 16; y++) px(x, y, tone('#7a5a36', k + (r() - .5) * .14)); } },
  log_top: (px, r) => { for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) { const d = Math.max(Math.abs(x - 7.5), Math.abs(y - 7.5)); px(x, y, d > 7 ? '#6d4f2f' : Math.floor(d) % 2 ? tone('#c29a63', (r() - .5) * .1) : tone('#a67f4d', (r() - .5) * .1)); } },
  leaves: (px, r) => { for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) px(x, y, r() > .16 ? tone('#4f9334', (r() - .5) * .46) : '#24491a'); },
  pineleaves: (px, r) => { for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) px(x, y, r() > .12 ? tone('#2f6a4a', (r() - .5) * .42) : '#163528'); },
  obsidian: (px, r) => { grain(px, r, '#241a38', .3); for (let i = 0; i < 8; i++) px(Math.floor(r() * 15), Math.floor(r() * 16), '#5a4390', 1 + Math.floor(r() * 2), 1); },
  bedrock: (px, r) => { for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) px(x, y, ['#2b2c2f', '#54575b', '#7c8085', '#3d3f43'][Math.floor(r() * 4)]); },
  farmland: (px, r) => furrows(px, r, '#9a6b43'), wetland: (px, r) => furrows(px, r, '#593720'),
  hay_side: (px, r) => { for (let x = 0; x < 16; x++) for (let y = 0; y < 16; y++) px(x, y, tone('#d9ae2f', (r() - .5) * .34 + (x % 3 === 0 ? -.12 : 0))); for (const y of [3, 4, 11, 12]) for (let x = 0; x < 16; x++) px(x, y, '#a4422c'); },
  hay_top: (px, r) => grain(px, r, '#dcb534', .24),
  pumpkin_side: (px, r) => { for (let x = 0; x < 16; x++) for (let y = 0; y < 16; y++) px(x, y, tone('#e0862a', (x % 5 === 0 ? -.22 : 0) + (r() - .5) * .1)); },
  melon_side: (px, r) => { for (let x = 0; x < 16; x++) for (let y = 0; y < 16; y++) px(x, y, tone(x % 4 < 2 ? '#7fae35' : '#4f8526', (r() - .5) * .16)); },
  bookshelf_side: (px, r) => { boards(px, r, '#b98a54'); for (const y0 of [2, 9]) { px(1, y0, '#3b2615', 14, 6); let x = 1; while (x < 15) { const w = 1 + Math.floor(r() * 2), h = 4 + Math.floor(r() * 2); px(x, y0 + 6 - h, ['#b8382e', '#2f6bb0', '#3e8d47', '#d8a83a', '#7d4aa5'][Math.floor(r() * 5)], Math.min(w, 15 - x), h); x += w + (r() < .3 ? 1 : 0); } } },
  workbench_top: (px, r) => { boards(px, r, '#b98a54'); px(0, 0, '#6b4529', 16, 1); px(0, 15, '#6b4529', 16, 1); px(0, 0, '#6b4529', 1, 16); px(15, 0, '#6b4529', 1, 16); for (const k of [5, 10]) { px(1, k, '#7c5433', 14, 1); px(k, 1, '#7c5433', 1, 14); } },
  workbench_side: (px, r) => { boards(px, r, '#a87843'); px(0, 0, '#6b4529', 16, 3); px(3, 6, '#8f959b', 2, 6); px(2, 5, '#c3c8cc', 4, 2); px(10, 5, '#6b4529', 1, 7); px(9, 5, '#c3c8cc', 3, 3); },
  furnace_front: (px, r) => { TILE.cobble(px, r); px(3, 8, '#1c1d20', 10, 6); px(4, 10, '#ff8b2b', 8, 4); px(5, 9, '#ffc93f', 2, 4); px(9, 10, '#ffc93f', 2, 3); px(3, 2, '#3a3d41', 10, 3); },
  barrel_side: (px, r) => { boards(px, r, '#8f6238', true); px(0, 3, '#4c4f54', 16, 2); px(0, 11, '#4c4f54', 16, 2); },
  tnt_side: (px, r) => { for (let x = 0; x < 16; x++) for (let y = 0; y < 16; y++) px(x, y, tone('#cf3d2f', x % 4 === 3 ? -.28 : (r() - .5) * .12)); px(0, 5, '#efe9dc', 16, 6); px(3, 7, '#23252a', 2, 2); px(7, 7, '#23252a', 2, 2); px(11, 7, '#23252a', 2, 2); },
  tnt_top: (px, r) => { for (let x = 0; x < 16; x++) for (let y = 0; y < 16; y++) px(x, y, tone('#cf3d2f', (x % 4 === 3 || y % 4 === 3) ? -.3 : 0)); px(6, 6, '#efe9dc', 4, 4); px(7, 7, '#23252a', 2, 2); },
  piston_side: (px, r) => { TILE.cobble(px, r); boards(px, r, '#b98a54', false, 4); }, piston_top: (px, r) => { boards(px, r, '#b98a54'); px(0, 0, '#80858a', 16, 1); px(0, 15, '#80858a', 16, 1); px(0, 0, '#80858a', 1, 16); px(15, 0, '#80858a', 1, 16); },
  sponge: (px, r) => { grain(px, r, '#d6c843', .14); for (let i = 0; i < 12; i++) px(Math.floor(r() * 15), Math.floor(r() * 15), '#9c8f22', 1 + Math.floor(r() * 2), 1 + Math.floor(r() * 2)); },
  ember: (px, r) => { grain(px, r, '#6f2a28', .3); for (let i = 0; i < 10; i++) px(Math.floor(r() * 16), Math.floor(r() * 16), '#93413a'); },
  moonrock: (px, r) => { grain(px, r, '#a9adb3', .12); px(3, 4, '#8b8f96', 4, 3); px(4, 5, '#7d8188', 2, 1); px(10, 10, '#8f939a', 3, 3); },
  metal: (px, r) => { grain(px, r, '#aeb8c2', .04); px(0, 0, '#d7dee4', 16, 1); px(0, 0, '#d7dee4', 1, 16); px(0, 15, '#76818c', 16, 1); px(15, 0, '#76818c', 1, 16); for (const [x, y] of [[2, 2], [13, 2], [2, 13], [13, 13]]) px(x, y, '#69737d'); },
  lamp: (px, r) => { grain(px, r, '#ffd98a', .14); px(0, 0, '#9a6a2c', 16, 1); px(0, 15, '#9a6a2c', 16, 1); px(0, 0, '#9a6a2c', 1, 16); px(15, 0, '#9a6a2c', 1, 16); px(5, 5, '#fff6d8', 6, 6); },
  glowrock: (px, r) => { grain(px, r, '#d6a24a', .3); for (let i = 0; i < 14; i++) px(Math.floor(r() * 15), Math.floor(r() * 15), '#fff0b8', 1 + Math.floor(r() * 2), 1); },
  glass: px => { px(0, 0, '#cfeaf2', 16, 1); px(0, 15, '#a9cfdb', 16, 1); px(0, 0, '#cfeaf2', 1, 16); px(15, 0, '#a9cfdb', 1, 16); for (const [x, y, n] of [[3, 6, 4], [3, 9, 6], [10, 13, 3]]) for (let k = 0; k < n; k++) px(x + k, y - k, '#ffffff'); },
  cage: px => { for (const x of [1, 6, 11]) px(x, 0, '#6b7278', 2, 16); px(0, 1, '#8b9299', 16, 2); px(0, 13, '#8b9299', 16, 2); },
  // light on two edges and shade on the other two: a wall of ice is still a number of blocks
  ice: (px, r) => { grain(px, r, '#9cc8f2', .1); px(0, 0, '#d3eaff', 16, 1); px(0, 0, '#d3eaff', 1, 16); px(0, 15, '#6f9fd2', 16, 1); px(15, 0, '#6f9fd2', 1, 16); for (const [x, y, n] of [[2, 9, 7], [8, 14, 5]]) for (let k = 0; k < n; k++) px(x + k, y - k, '#dff0ff'); },
  water: (px, r) => { grain(px, r, '#3473d8', .14); for (let i = 0; i < 7; i++) px(Math.floor(r() * 12), Math.floor(r() * 16), '#6ba0ee', 2 + Math.floor(r() * 3), 1); },
  lava: (px, r) => { grain(px, r, '#e8641b', .3); for (let i = 0; i < 9; i++) px(Math.floor(r() * 13), Math.floor(r() * 15), r() < .6 ? '#ffc13b' : '#a8330f', 2 + Math.floor(r() * 2), 1 + Math.floor(r() * 2)); },
  portal: (px, r) => { grain(px, r, '#7a35d0', .4); for (let i = 0; i < 8; i++) px(Math.floor(r() * 13), Math.floor(r() * 16), '#c79bff', 3, 1); },
  cactus: (px, r) => { for (let x = 0; x < 16; x++) for (let y = 0; y < 16; y++) px(x, y, tone('#4f8f35', x % 4 === 0 ? -.28 : (r() - .5) * .12)); for (let i = 0; i < 10; i++) px(Math.floor(r() * 16), Math.floor(r() * 16), '#e8edd0'); },
  chest_side: (px, r) => { boards(px, r, '#a8702f'); px(0, 0, '#4a3016', 16, 1); px(0, 15, '#4a3016', 16, 1); px(0, 0, '#4a3016', 1, 16); px(15, 0, '#4a3016', 1, 16); px(0, 5, '#4a3016', 16, 1); },
  chest_front: (px, r) => { TILE.chest_side(px, r); px(7, 4, '#d5dade', 2, 4); px(7, 6, '#7b8288', 2, 1); },
  bed: (px, r) => { grain(px, r, '#c8413b', .1); px(0, 0, '#eef1f3', 16, 5); }, bed_side: (px, r) => { grain(px, r, '#c8413b', .1); px(0, 10, '#a87843', 16, 6); },
  // plants are drawn on a clear tile and shown as two crossed cards
  sapling: px => { px(7, 8, '#7a5a36', 2, 8); px(4, 3, '#5aa53c', 8, 6); px(6, 1, '#76c052', 4, 3); px(3, 6, '#4a8b30', 3, 3); px(11, 5, '#4a8b30', 2, 3); },
  flower: px => { px(7, 8, '#4a8b30', 1, 8); px(8, 11, '#5aa53c', 2, 1); px(6, 4, '#ffd23e', 4, 4); px(7, 5, '#e8842c', 2, 2); }, tulip: px => { px(7, 8, '#4a8b30', 1, 8); px(5, 11, '#5aa53c', 2, 2); px(5, 3, '#e4574f', 5, 5); px(6, 2, '#ff8a80', 1, 2); px(8, 2, '#ff8a80', 1, 2); },
  tallgrass: (px, r) => { for (let i = 0; i < 9; i++) { const x = 1 + Math.floor(r() * 14), h = 5 + Math.floor(r() * 9); for (let y = 0; y < h; y++) px(x + (y > h * .6 ? (i % 2 ? 1 : -1) : 0), 15 - y, tone('#64a83c', (r() - .5) * .3)); } },
  wheat: (px, r) => { for (const x of [2, 5, 8, 11, 14]) { for (let y = 3; y < 16; y++) px(x, y, tone('#d2a63a', (r() - .5) * .24)); px(x - 1, 3 + (x % 2), '#f0cc5c', 3, 5); px(x, 1 + (x % 2), '#f7de86', 1, 2); } },
  sprout: (px, r) => { for (const x of [2, 5, 8, 11, 14]) for (let y = 9 + Math.floor(r() * 3); y < 16; y++) px(x + (y < 11 ? 1 : 0), y, tone('#55b335', (r() - .5) * .3)); },
  carrots: (px, r) => { for (const x of [2, 6, 10, 14]) { for (let y = 6; y < 14; y++) px(x + (y < 9 ? (y % 2 ? 1 : -1) : 0), y, tone('#3f9c31', (r() - .5) * .34)); px(x - 1, 13, '#f08322', 2, 3); } },
  reeds: (px, r) => { for (const x of [3, 7, 12]) for (let y = 0; y < 16; y++) px(x, y, y % 5 === 4 ? '#5d9440' : tone('#9acd6a', (r() - .5) * .14), 2, 1); },
  mushroom: px => { px(7, 9, '#e8dcc6', 2, 7); px(4, 5, '#cc3f33', 8, 4); px(5, 4, '#cc3f33', 6, 1); px(6, 6, '#fff', 1, 1); px(9, 5, '#fff', 1, 1); }, bush: (px, r) => { for (let i = 0; i < 7; i++) { let x = 7, y = 15; for (let k = 0; k < 9; k++) { px(x, y, '#8a6134'); y--; x += r() < .5 ? -1 : 1; } } },
  web: px => { for (let k = 0; k < 16; k++) { px(k, k, '#e6eaee'); px(15 - k, k, '#e6eaee'); px(7, k, '#e6eaee'); px(k, 7, '#e6eaee'); } for (const k of [3, 12]) { px(k, 4, '#cfd5da', 1, 8); px(4, k, '#cfd5da', 8, 1); } },
  fire: (px, r) => { for (let x = 1; x < 15; x++) { const h = 6 + Math.floor(r() * 9); for (let y = 0; y < h; y++) px(x, 15 - y, y < h * .4 ? '#fff0a0' : y < h * .7 ? '#ffb02e' : '#f0601c'); } },
  rail: px => { for (const y of [1, 5, 9, 13]) px(1, y, '#8a6134', 14, 2); px(3, 0, '#c3c8cc', 2, 16); px(11, 0, '#c3c8cc', 2, 16); }, wire: (px, r) => { for (let i = 0; i < 16; i++) { px(7, i, r() < .5 ? '#ff4a2a' : '#c41f10', 2, 1); px(i, 7, r() < .5 ? '#ff4a2a' : '#c41f10', 1, 2); } },
  plate: (px, r) => { grain(px, r, '#a9aeb3', .08, 14, 14, 1, 1); }, lily: px => { px(3, 2, '#3f8f3a', 10, 12); px(2, 4, '#3f8f3a', 12, 8); px(8, 2, null, 2, 6); px(5, 5, '#5bb04e', 3, 3); }, carpet: (px, r) => grain(px, r, '#c8413b', .1),
  torch: px => { px(7, 6, '#8a6134', 2, 10); px(7, 4, '#ffd23e', 2, 2); px(7, 3, '#fff3b0', 2, 1); },
  crack0: px => { px(7, 5, '#0a0a0a', 1, 4); px(8, 8, '#0a0a0a', 2, 1); }, crack1: px => { TILE.crack0(px); px(5, 4, '#0a0a0a', 2, 1); px(10, 9, '#0a0a0a', 1, 3); px(4, 10, '#0a0a0a', 3, 1); },
  crack2: px => { TILE.crack1(px); px(3, 2, '#0a0a0a', 2, 2); px(11, 12, '#0a0a0a', 3, 1); px(11, 3, '#0a0a0a', 1, 4); px(2, 11, '#0a0a0a', 2, 2); }, crack3: px => { TILE.crack2(px); px(1, 1, '#0a0a0a', 2, 1); px(13, 1, '#0a0a0a', 1, 3); px(13, 13, '#0a0a0a', 2, 2); px(6, 12, '#0a0a0a', 1, 4); px(1, 6, '#0a0a0a', 3, 1); px(0, 14, '#0a0a0a', 3, 1); },
};
function boards(px, r, col, vertical = false, rows = 16) { for (let y = 0; y < rows; y++) for (let x = 0; x < 16; x++) { const a = vertical ? x : y, b = vertical ? y : x, board = Math.floor(a / 4), seam = a % 4 === 3 || b === (board * 7 + 5) % 16; px(x, y, tone(col, seam ? -.3 : ((board * 37 % 5) / 5 - .5) * .12 + (r() - .5) * .1)); } }
function furrows(px, r, col) { for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) px(x, y, tone(col, (y % 4 < 2 ? .06 : -.2) + (r() - .5) * .14)); }
for (const [k, col] of Object.entries(COLOR_BLOCKS)) TILE[k] = (px, r) => { grain(px, r, col, .07); for (let i = 0; i < 16; i++) { px(i, 15, tone(col, -.13)); px(15, i, tone(col, -.1)); } };
for (const [k, col] of Object.entries(GEMS)) {
  TILE[k + '_ore'] = (px, r) => { TILE.stone(px, r); for (const [x, y] of [[3, 3], [10, 2], [6, 7], [12, 9], [2, 11], [8, 12]]) { px(x, y, col, 2, 2); px(x, y, tone(col, .45)); px(x + 1, y + 1, tone(col, -.25)); } };
  TILE[k + '_block'] = (px, r) => { grain(px, r, col, .05); px(0, 0, tone(col, .4), 16, 1); px(0, 0, tone(col, .4), 1, 16); px(0, 15, tone(col, -.3), 16, 1); px(15, 0, tone(col, -.3), 1, 16); for (let i = 0; i < 6; i++) px(4 + i, 10 - i, tone(col, .55)); };
}
// which tile goes on top, sides and bottom; anything not listed uses the tile with its own name
const FACES_OF = { grass: ['grass_top', 'grass_side', 'dirt'], snow: ['snow', 'snow', 'snow'], path: ['path_top', 'dirt', 'dirt'], log: ['log_top', 'log_side', 'log_top'], farmland: ['farmland', 'dirt', 'dirt'], wetland: ['wetland', 'dirt', 'dirt'], hay: ['hay_top', 'hay_side', 'hay_top'], pumpkin: ['pumpkin_side', 'pumpkin_side', 'pumpkin_side'], melon: ['melon_side', 'melon_side', 'melon_side'], bookshelf: ['planks', 'bookshelf_side', 'planks'], workbench: ['workbench_top', 'workbench_side', 'planks'], furnace: ['cobble', 'furnace_front', 'cobble'], barrel: ['planks', 'barrel_side', 'planks'], tnt: ['tnt_top', 'tnt_side', 'tnt_top'], piston: ['piston_top', 'piston_side', 'cobble'], chest: ['chest_side', 'chest_front', 'chest_side'], bed: ['bed', 'bed_side', 'planks'], slab: ['stonebrick', 'stonebrick', 'stonebrick'], woodslab: ['planks', 'planks', 'planks'], fence: ['planks', 'planks', 'planks'] };
const tilesOf = b => (smooth() && SMOOTH_FACES[b]) || FACES_OF[b] || [b, b, b];

// Items: 16x16 sprites. Tools share a diagonal handle. They float as icons and are held as solid pixels.
const diag = (px, a, b, col, col2) => { for (let k = a; k <= b; k++) { px(k, 15 - k, col); px(k + 1, 15 - k, col2 || col); } };
const ITEMS = {
  pickaxe: (px, c = '#5fe3e0') => { diag(px, 1, 10, '#6b4529', '#8f6238'); for (const [x, y] of [[5, 1], [6, 1], [7, 1], [8, 2], [9, 2], [10, 3], [11, 4], [12, 5], [13, 6], [13, 7], [14, 8], [14, 9], [14, 10]]) { px(x, y, c); px(x, y + 1, tone(c, -.3)); } px(11, 3, tone(c, .4), 2, 2); },
  sword: (px, c = '#dfe5ea') => { diag(px, 5, 13, c, tone(c, -.22)); px(3, 9, '#6b4529', 2, 1); px(4, 10, '#6b4529', 3, 1); px(5, 11, '#6b4529', 1, 2); px(1, 13, '#8f6238', 2, 2); px(2, 12, '#6b4529', 2, 1); },
  axe: (px, c = '#dfe5ea') => { diag(px, 1, 11, '#6b4529', '#8f6238'); px(7, 1, c, 4, 5); px(6, 2, c, 2, 3); px(10, 2, tone(c, -.25), 2, 3); },
  shovel: (px, c = '#dfe5ea') => { diag(px, 1, 9, '#6b4529', '#8f6238'); px(10, 2, c, 4, 4); px(9, 4, tone(c, -.2), 3, 2); px(11, 1, tone(c, .3), 3, 2); }, hoe: (px, c = '#dfe5ea') => { diag(px, 1, 11, '#6b4529', '#8f6238'); px(6, 1, c, 7, 2); px(6, 3, tone(c, -.25), 2, 1); },
  bucket: (px, c = '#c3c8cc') => { px(3, 4, c, 10, 9); px(4, 13, tone(c, -.25), 8, 1); px(2, 3, tone(c, .3), 12, 2); px(5, 1, '#8b9299', 6, 1); px(4, 2, '#8b9299', 1, 1); px(11, 2, '#8b9299', 1, 1); }, water_bucket: px => { ITEMS.bucket(px); px(4, 4, '#3f82ea', 8, 3); px(5, 5, '#8fbcf8', 3, 1); }, lava_bucket: px => { ITEMS.bucket(px); px(4, 4, '#ff8324', 8, 3); px(6, 5, '#ffd23e', 3, 1); },
  apple: px => { px(4, 5, '#d8382f', 8, 8); px(3, 6, '#d8382f', 10, 6); px(5, 6, '#ff8a80', 2, 2); px(7, 2, '#6b4529', 1, 3); px(8, 2, '#5aa53c', 3, 2); }, bread: px => { px(3, 7, '#c98a3e', 11, 5); px(5, 5, '#dda558', 8, 3); px(4, 11, '#8f5f2a', 9, 1); for (const x of [6, 9, 12]) px(x, 6, '#8f5f2a', 1, 2); },
  diamond: px => { px(4, 4, '#5fe3e0', 8, 4); px(5, 8, '#3fc1c4', 6, 2); px(6, 10, '#3fc1c4', 4, 1); px(7, 11, '#2d9ba0', 2, 1); px(5, 3, '#b8fffb', 6, 1); px(5, 5, '#d8fffd', 2, 2); }, emerald: px => { px(6, 2, '#8df5a8', 4, 2); px(5, 4, '#3bd46c', 6, 7); px(6, 11, '#22a34b', 4, 2); px(6, 5, '#c5ffd4', 1, 4); },
  coal: px => { px(4, 5, '#2c2e33', 8, 7); px(3, 7, '#2c2e33', 10, 4); px(6, 6, '#5b5f66', 2, 2); px(9, 9, '#4a4d53', 2, 1); }, iron: px => ingot(px, '#e3e7ea'), gold: px => ingot(px, '#ffd23e'), stick: px => diag(px, 3, 12, '#6b4529', '#8f6238'),
  redgem: px => { px(5, 5, '#d42a1c', 6, 6); px(4, 7, '#d42a1c', 8, 3); px(6, 6, '#ff7a66', 2, 2); }, wheat_item: px => { diag(px, 3, 11, '#b98a2b', '#d9ae2f'); for (const [x, y] of [[8, 2], [11, 2], [12, 5], [10, 6], [6, 5]]) px(x, y, '#f0cc5c', 2, 3); }, seeds: px => { for (const [x, y] of [[4, 5], [8, 4], [11, 7], [5, 9], [9, 10], [7, 7]]) { px(x, y, '#7fae35', 2, 2); px(x, y, '#b6dd6a'); } },
  potion: px => { px(6, 1, '#a87843', 4, 2); px(6, 3, '#dbe9f0', 4, 3); px(4, 6, '#dbe9f0', 8, 8); px(5, 8, '#c24ad8', 6, 5); px(6, 9, '#f0a8ff', 2, 1); }, book: px => { px(3, 3, '#8a3a2a', 10, 11); px(4, 12, '#efe6d6', 9, 1); px(5, 5, '#d8a83a', 6, 1); px(5, 7, '#d8a83a', 4, 1); }, map: px => { px(2, 3, '#e8d7a5', 12, 10); px(4, 5, '#7fae35', 4, 3); px(9, 8, '#4c8fd0', 3, 3); px(6, 10, '#c8413b', 2, 1); },
  clock: px => { px(3, 3, '#ffd23e', 10, 10); px(5, 2, '#ffd23e', 6, 12); px(2, 5, '#ffd23e', 12, 6); px(4, 5, '#fff', 8, 6); px(5, 4, '#fff', 6, 8); px(7, 5, '#23252a', 1, 4); px(8, 8, '#23252a', 3, 1); }, compass: px => { ITEMS.clock(px); px(7, 4, '#c8413b', 2, 4); px(7, 8, '#3a63c8', 2, 4); }, key: px => { px(3, 5, '#ffd23e', 5, 5); px(5, 7, null, 1, 1); px(8, 7, '#ffd23e', 6, 2); px(11, 9, '#ffd23e', 1, 2); px(13, 9, '#ffd23e', 1, 2); }, coin: px => { px(4, 3, '#ffd23e', 8, 10); px(3, 5, '#ffd23e', 10, 6); px(6, 5, '#b8860b', 1, 6); px(9, 5, '#fff1a8', 1, 6); },
  lantern: px => { px(6, 1, '#4b4f58', 4, 1); px(5, 2, '#4b4f58', 1, 3); px(10, 2, '#4b4f58', 1, 3); px(4, 5, '#2f323a', 8, 2); px(5, 7, '#ffd23e', 6, 5); px(7, 8, '#fff6c8', 2, 3); px(4, 12, '#2f323a', 8, 2); },
  pencil: px => { diag(px, 4, 12, '#ffc21f', '#e59b10'); px(2, 12, '#ff7f96', 2, 2); px(3, 12, '#b9c2cb', 1, 1); px(12, 2, '#f2bd8a', 2, 2); px(14, 1, '#2b2c35', 1, 1); }, bag: px => { px(5, 2, '#b87f3d', 6, 2); px(6, 4, '#7a4d22', 4, 1); px(4, 5, '#b87f3d', 8, 2); px(3, 7, '#b87f3d', 10, 7); px(6, 8, '#ffd130', 4, 4); px(7, 9, '#e59b10', 2, 2); }, soup: px => { px(2, 7, '#f7f9ff', 12, 2); px(3, 7, '#ff9a3d', 10, 1); px(3, 9, '#e5e9f2', 10, 2); px(5, 11, '#e5e9f2', 6, 2); px(5, 3, '#ffffff', 1, 2); px(8, 2, '#ffffff', 1, 3); px(11, 3, '#ffffff', 1, 2); },
  heart: px => { px(3, 3, '#e5342b', 4, 4); px(9, 3, '#e5342b', 4, 4); px(2, 4, '#e5342b', 12, 4); px(4, 8, '#e5342b', 8, 2); px(6, 10, '#e5342b', 4, 2); px(7, 12, '#e5342b', 2, 1); px(4, 4, '#ffb3ad', 2, 2); }, lock: px => { px(5, 2, '#8b9299', 6, 1); px(4, 3, '#8b9299', 2, 4); px(10, 3, '#8b9299', 2, 4); px(3, 7, '#ffc93f', 10, 7); px(7, 9, '#6b4a10', 2, 3); }, shield: px => { px(3, 2, '#a87843', 10, 8); px(4, 10, '#a87843', 8, 2); px(6, 12, '#a87843', 4, 2); px(7, 2, '#c3c8cc', 2, 12); px(3, 6, '#c3c8cc', 10, 1); }, boots: px => { px(3, 4, '#5fe3e0', 4, 8); px(9, 4, '#5fe3e0', 4, 8); px(2, 10, '#3fc1c4', 5, 3); px(8, 10, '#3fc1c4', 5, 3); }, bow: px => { for (const [x, y] of [[4, 2], [6, 2], [8, 3], [10, 5], [12, 7], [13, 9], [13, 11]]) px(x, y, '#8f6238', 2, 2); diag(px, 3, 11, '#dfe5ea'); }, egg: px => { px(6, 3, '#f0e3c8', 4, 2); px(5, 5, '#f0e3c8', 6, 7); px(4, 7, '#f0e3c8', 8, 4); px(6, 5, '#fff', 2, 2); }, bone: px => { diag(px, 4, 11, '#eef0e6', '#d6d9cb'); px(2, 11, '#eef0e6', 3, 2); px(3, 13, '#eef0e6', 2, 2); px(11, 2, '#eef0e6', 2, 3); px(13, 3, '#eef0e6', 2, 2); },
};
function ingot(px, c) { px(3, 8, c, 11, 4); px(5, 5, tone(c, .3), 8, 3); px(3, 12, tone(c, -.3), 11, 1); px(5, 6, '#fff', 3, 1); }

// A 5x7 pixel alphabet for labels inside the world: seven rows of five bits, two hex digits per row.
const GLYPHS = { "A": '0E11111F111111', "B": '1E11111E11111E', "C": '0E11101010110E', "D": '1E11111111111E', "E": '1F10101E10101F', "F": '1F10101E101010', "G": '0E11101711110F', "H": '1111111F111111', "I": '0E04040404040E', "J": '0702020202120C', "K": '11121418141211', "L": '1010101010101F', "M": '111B1515111111', "N": '11111915131111', "O": '0E11111111110E', "P": '1E11111E101010', "Q": '0E11111115120D', "R": '1E11111E141211', "S": '0F10100E01011E', "T": '1F040404040404', "U": '1111111111110E', "V": '11111111110A04', "W": '11111115151B11', "X": '11110A040A1111', "Y": '11110A04040404', "Z": '1F01020408101F', "0": '0E11131519110E', "1": '040C040404040E', "2": '0E11010608101F', "3": '1F02040201110E', "4": '02060A121F0202', "5": '1F101E0101110E', "6": '0608101E11110E', "7": '1F010204080808', "8": '0E11110E11110E', "9": '0E11110F01020C', ".": '00000000000C0C', ",": '000000000C0408', "!": '04040404040004', "?": '0E110102040004', ":": '000C0C000C0C00', "-": '0000001F000000', "+": '0004041F040400', "×": '00110A040A1100', "/": '01010204081010', "%": '18190204081303', "÷": '0004001F000400', "=": '00001F001F0000', "<": '02040810080402', ">": '08040201020408', "(": '02040808080402', ")": '08040202020408', "$": '040F140E051E04', "#": '0A0A1F0A1F0A0A', "'": '04040800000000', "¿": '0400040810110E', "¡": '04000404040404', "°": '06090906000000', "€": '06091C081C0906', "✓": '000103161C0800', "&": '0C12140815120D', "\"": '0A0A0A00000000', "→": '0004021F020400', "←": '0004081F080400', "↑": '040E1504040404', "↓": '04040404150E04', "½": '10101217020407', "◆": '00040E1F0E0400' };
const ACCENTS = { '\u0301': [2, 4], '\u0300': [8, 4], '\u0303': [13, 22], '\u0308': [0, 10], '\u0302': [4, 10] };
// [{ rows, top }] for a text: letters keep their own width, accents sit on two extra rows above
function glyphRun(s) {
  const out = []; let last = null;
  for (const ch of s.toUpperCase().normalize('NFD')) {
    if (ACCENTS[ch]) { if (last) last.top = ACCENTS[ch]; continue; }
    if (ch === ' ') { out.push({ w: 3, rows: [] }); last = null; continue; }
    const hex = GLYPHS[ch === '\u2019' ? "'" : ch === '\u2013' || ch === '\u2014' ? '-' : ch] || GLYPHS['?'], rows = [0, 1, 2, 3, 4, 5, 6].map(i => parseInt(hex.slice(i * 2, i * 2 + 2), 16));
    let all = rows.reduce((a, b) => a | b, 0), left = 0; while (left < 4 && !(all & (16 >> left))) left++; let right = 4; while (right > 0 && !(all & (16 >> right))) right--;
    last = { rows, x0: left, w: right - left + 1, top: null }; out.push(last);
  }
  return out;
}
