// The cast: people and animals made of boxes, with painted faces, moods and poses. Everything is a function of time.
const SKINS = {
  raccoon: { fur: '#9298a1', light: '#eef0f2', dark: '#2f3238', shirt: '#f0782a', pants: '#34435c', shoes: '#26282e', ears: 'round', tail: true, face: 'raccoon' },
  boy: { skin: '#d99f73', hair: '#17181c', shirt: '#f2b632', pants: '#5a6472', shoes: '#c8413b', hat: 'cap', hatColor: '#c8413b', eye: '#3b2615' },
  girl: { skin: '#8a5a3c', hair: '#241712', long: true, shirt: '#8b5fd0', pants: '#e8e2d6', shoes: '#ff8fb0', eye: '#2a1a10' },
  man: { skin: '#b9794f', hair: '#1f1a18', beard: true, shirt: '#c8413b', pants: '#2d3445', shoes: '#26282e', eye: '#3b2615' },
  farmer: { skin: '#d9a27a', hair: '#7a5233', shirt: '#7a9a4a', pants: '#3f5f9a', shoes: '#5b3a2a', hat: 'straw', eye: '#3b2615' },
  neighbor: { skin: '#e3b48f', hair: '#9a9a98', shirt: '#3f7f86', pants: '#6b5a48', shoes: '#3f342b', beard: true, eye: '#33475a' },
  scientist: { skin: '#eebf9a', hair: '#e8e8e8', shirt: '#f1f4f6', pants: '#4a5568', shoes: '#26282e', glasses: true, eye: '#2d5fb0' },
  king: { skin: '#e2ab82', hair: '#8a5a2a', beard: true, shirt: '#8a2f6b', pants: '#4a2350', shoes: '#26282e', hat: 'crown', eye: '#3b2615' },
  knight: { skin: '#aeb8c2', hair: '#7f8a95', shirt: '#aeb8c2', pants: '#7f8a95', shoes: '#5c6670', face: 'helmet', hat: 'plume' },
  astronaut: { skin: '#eef1f4', hair: '#eef1f4', shirt: '#eef1f4', pants: '#e2e6ea', shoes: '#9aa4ae', face: 'visor', pack: true },
  robot: { skin: '#8fa3b5', hair: '#8fa3b5', shirt: '#6f879c', pants: '#5a6f82', shoes: '#3c4b59', face: 'robot', hat: 'antenna' },
  chicken_suit: { fur: '#f3f0e6', skin: '#f3f0e6', light: '#ffffff', dark: '#f59a23', shirt: '#f3f0e6', pants: '#6b35d9', stripe: '#ffd21f', shoes: '#f59a23', face: 'chicken', suit: true },
  zombie: { skin: '#8fa86a', hair: '#4a5236', shirt: '#7a5a45', pants: '#4a4c50', shoes: '#2f2a26', eye: '#101010', arms: 'forward', dull: true },
  stickman: { skin: '#ffffff', hair: '#2a2230', shirt: '#f6f6f8', stripes: '#1f1d26', pants: '#24232c', shoes: '#1b1a22', hat: 'beanie', hatColor: '#2b2b33', eye: '#1b1a22' },
  hoodie: { skin: '#fdbd98', hair: '#ff7a1c', spikes: true, shirt: '#e3231f', hood: true, pants: '#3a3742', shoes: '#2b2932', eye: '#1d1a22' },
  guard: { skin: '#edbd94', hair: '#3a2618', mustache: true, shirt: '#2b4688', pants: '#1f2c52', shoes: '#17181d', hat: 'cap', hatColor: '#2b4688', badge: true, eye: '#3b2615' },
  grandma: { skin: '#f0c6a2', hair: '#e6e6ec', bun: true, glasses: true, shirt: '#8b5fd0', pants: '#5b3f8a', shoes: '#3a2f3c', eye: '#33475a' },
  townsfolk: { skin: '#e3b48f', hair: '#6b4226', shirt: '#2f7cf0', pants: '#3a3f52', shoes: '#3a3037', eye: '#2a2118' },
  skeleton: { skin: '#dfe2dc', hair: '#dfe2dc', shirt: '#c9cdc6', pants: '#c9cdc6', shoes: '#c9cdc6', face: 'skull', thin: true },
};
const ANIMALS = {
  cow: { body: [12, 10, 18], legs: 12, head: [8, 8, 6], col: '#5d4433', patch: '#efe9e0', muzzle: '#d9b8a8', horns: true }, pig: { body: [10, 8, 16], legs: 6, head: [8, 8, 8], col: '#ee9fa0', patch: null, snout: '#d97f82' },
  sheep: { body: [13, 12, 18], legs: 11, head: [6, 6, 7], col: '#eceae4', patch: null, headCol: '#d8b79c', legCol: '#d8b79c' }, horse: { body: [10, 10, 22], legs: 13, head: [6, 7, 11], neck: 8, col: '#8a5a34', patch: null, mane: '#3b2615' },
  dog: { body: [7, 7, 14], legs: 8, head: [7, 7, 6], col: '#c9a06a', patch: '#f0e3cf', snout: '#f0e3cf', tail: true, ears: true }, cat: { body: [5, 6, 13], legs: 6, head: [6, 5, 6], col: '#e08a3a', patch: '#f4dcc0', tail: true, ears: true },
  chicken: { body: [6, 6, 8], legs: 5, head: [4, 6, 3], col: '#f4f4f0', patch: null, beak: '#f0a030', two: true, neck: 3 }, spider: { spider: true, col: '#352a30' }, slime: { slime: true, col: '#66c25a' },
  hothead: { hothead: true, col: '#c0402f' }, boat: { prop: 'boat', col: '#b98a54' }, cart: { prop: 'cart', col: '#8b949c' },
  shopping_cart: { prop: 'shopping_cart' }, car: { prop: 'car' }, toilet: { prop: 'toilet' }, glass_case: { prop: 'glass_case' }, paddling_pool: { prop: 'paddling_pool' }, big_bed: { prop: 'big_bed' }, small_house: { prop: 'small_house' },
};
const MOODS = ['neutral', 'happy', 'sad', 'angry', 'scared', 'shocked', 'smug', 'asleep', 'blow', 'peek', 'ashamed'];
const HATS = ['straw', 'cap', 'crown', 'helmet', 'antenna', 'beanie', 'plume', 'chef', 'tophat'];
const WEAR = ['barrel', 'pajamas'];
const TOOLS = ['pickaxe', 'sword', 'axe', 'shovel', 'hoe', 'stick', 'bow'];
const POSES = ['idle', 'walk', 'run', 'build', 'dig', 'hit', 'point', 'wave', 'cheer', 'think', 'shrug', 'facepalm', 'look', 'scared', 'sit', 'sleep', 'fall', 'jump', 'dance', 'swim', 'eat', 'carry', 'climb', 'sneak', 'fling', 'flat', 'smash', 'panic', 'bow'];
const P16 = 1 / 16;

function paintFace(g, s, mood, blink) { // 16x16 front of the head
  const px = (x, y, c, w = 1, h = 1) => { g.fillStyle = c; g.fillRect(x, y, w, h); }, base = s.skin || s.fur, brow = tone(s.hair || s.dark || '#333333', -.25);
  const r = rng(5); for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) px(x, y, tone(base, (r() - .5) * .06));
  if (s.face === 'visor') { px(1, 3, '#c9ced4', 14, 11); px(2, 4, '#e8a92e', 12, 9); px(2, 4, '#ffd46a', 12, 3); px(3, 5, '#fff3c8', 4, 1); return; }
  if (s.face === 'helmet') { px(0, 5, '#5c6670', 16, 1); px(2, 6, '#15181c', 12, 3); px(7, 6, '#8b97a3', 2, 9); for (const y of [11, 13]) { px(3, y, '#15181c', 3, 1); px(10, y, '#15181c', 3, 1); } px(4, 7, '#8fd0ff', 2, 1); px(10, 7, '#8fd0ff', 2, 1); return; }
  if (s.face === 'chicken') {
    const shut = blink || mood === 'asleep', big = mood === 'scared' || mood === 'shocked' || mood === 'sad'; for (const x of [1, 11]) { if (shut) { px(x, 7, '#23252a', 4, 1); continue; } px(x, big ? 3 : 4, '#23252a', 4, big ? 6 : 5); px(x + (big ? 1 : 0), big ? 4 : 4, '#ffffff', 2, 2); if (big) px(x + 1, 7, '#ffffff'); if (mood === 'angry') { px(x, 4, '#ffffff', 4, 1); px(x === 1 ? 4 : 11, 4, '#23252a'); } if (mood === 'smug') px(x, 4, '#ffffff', 4, 2); }
    for (const x of [0, 13]) px(x, 10, '#ffc2b0', 3, 2); return;
  }
  if (s.face === 'raccoon') { px(0, 0, tone(s.fur, -.12), 16, 3); px(7, 0, s.dark, 2, 6); px(1, 3, s.light, 5, 2); px(10, 3, s.light, 5, 2); px(0, 5, s.dark, 6, 6); px(10, 5, s.dark, 6, 6); px(5, 8, s.light, 6, 6); px(4, 10, s.light, 8, 4); px(7, 9, '#17191c', 2, 2); }
  else if (s.face === 'robot') { px(1, 4, '#1b232b', 14, 7); } else if (s.face === 'skull') { px(6, 9, '#4a4d49', 1, 2); px(9, 9, '#4a4d49', 1, 2); }
  else { px(0, 0, s.hair, 16, 4); for (let x = 0; x < 16; x++) if ((x * 7) % 5 < 2) px(x, 4, s.hair); px(0, 4, s.hair, 1, s.long ? 12 : 4); px(15, 4, s.hair, 1, s.long ? 12 : 4); if (s.beard) { px(1, 11, s.hair, 14, 5); px(5, 12, base, 6, 1); } if (s.nose) px(6, 9, tone(base, -.14), 4, 4); else px(7, 10, tone(base, -.16), 2, 1); }
  const wide = mood === 'scared' || mood === 'shocked', y = 6, eyes = [[2, 1], [11, -1]];
  for (const [x, inner] of eyes) {
    if (s.face === 'skull') { px(x, y, '#25272a', 3, 3); if (mood === 'angry') px(x + 1, y + 1, '#ff5a3a'); continue; }
    if (s.face === 'robot') { px(x, blink ? y + 1 : y, mood === 'angry' ? '#ff5a3a' : '#5ff0ff', 3, blink ? 1 : 3); continue; }
    if (blink || mood === 'asleep' || (mood === 'peek' && inner > 0)) { px(x, y + 2, s.face === 'raccoon' ? '#8f949b' : tone(base, -.45), 3, 1); continue; }
    if (s.face === 'raccoon') { const h = mood === 'smug' ? 2 : wide ? 4 : 3, x1 = inner > 0 ? 2 : 11; px(x1, y, '#ffffff', 3, h); px(x1 + (inner > 0 ? 1 : 0), wide ? y + 1 : y, '#1d5fa8', 2, wide ? 2 : h); px(x1 + (inner > 0 ? 1 : 0), y + (wide ? 1 : 0), '#d8ecff'); if (mood === 'angry') px(x1, y, s.dark, 3, 1); if (mood === 'sad') px(x1 + (inner > 0 ? 0 : 2), y + h, '#8fd0ff', 1, 2); continue; }
    px(x, wide ? y - 1 : y, '#ffffff', 3, wide ? 5 : mood === 'smug' ? 2 : 4); const ex = x + (inner > 0 ? 1 : 0), iris = s.dull ? '#101010' : s.eye || '#23252a'; px(ex, wide ? y : y + 1, iris, wide ? 1 : 2, mood === 'smug' ? 1 : wide ? 2 : 3); if (!wide && mood !== 'smug') px(ex, y + 1, '#ffffff');
    if (mood === 'sad') px(x + (inner > 0 ? 0 : 2), y + 4, '#8fd0ff', 1, 2);
    if (mood === 'angry') { px(x, y, brow, 3, 1); px(x + (inner > 0 ? 2 : 0), y + 1, brow); } else if (mood === 'sad' || mood === 'scared') px(x + (inner > 0 ? 2 : 0), y - 2, brow, 1, 1), px(x + (inner > 0 ? 0 : 1), y - 1, brow, 2, 1); else if (s.face !== 'raccoon') px(x, wide ? y - 3 : y - 1, brow, 3, 1);
  }
  if (s.glasses) { for (const x of [1, 10]) { px(x, 5, '#23252a', 5, 1); px(x, 10, '#23252a', 5, 1); px(x, 5, '#23252a', 1, 6); px(x + 4, 5, '#23252a', 1, 6); } px(6, 7, '#23252a', 4, 1); }
  const my = 13, dark = s.face === 'robot' ? '#1b232b' : '#5a2a26';
  if (s.face === 'skull') { px(3, 12, '#4a4d49', 10, 1); for (const x of [4, 6, 8, 10]) px(x, 13, '#4a4d49'); return; }
  if (mood === 'blow') { for (const x of [1, 11]) px(x, 10, '#ff8f8f', 4, 4); px(6, my - 2, dark, 4, 3); return; } if (s.talk) return px(5, my - 1, dark, 6, 3);
  if (mood === 'happy') { px(4, my - 1, dark, 1, 1); px(11, my - 1, dark, 1, 1); px(5, my, dark, 6, 2); px(6, my, '#ffffff', 4, 1); } else if (mood === 'sad') { px(5, my + 1, dark); px(6, my, dark, 4, 1); px(10, my + 1, dark); }
  else if (mood === 'shocked' || mood === 'scared') px(6, my - 1, dark, 4, 3); else if (mood === 'angry') { px(5, my, dark, 6, 1); px(4, my + 1, dark); px(11, my + 1, dark); } else if (mood === 'smug') { px(6, my, dark, 5, 1); px(11, my - 1, dark); } else px(6, my, dark, 4, 1);
}
const actorTex = new Map();
function canvasTexture(c) { const soft = drawn() || toy(), t = new THREE.CanvasTexture(soft ? brushed(c, toy() ? 0 : .5) : c); t.magFilter = soft ? THREE.LinearFilter : THREE.NearestFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; }
function paintedMaterial(key, w, h, paint) { if (!actorTex.has(key)) actorTex.set(key, matte({ map: canvasTexture(pixelCanvas(w, h, (px, r, g) => paint(px, r, g), strSeed(key))) })); return actorTex.get(key); }
const plain = (key, col, w = 8, h = 8, amt = .08) => paintedMaterial(key + col + w + h, w, h, (px, r) => { for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) px(x, y, tone(col, (r() - .5) * amt)); });
function part(w, h, d, mats, pivot = [0, 0, 0]) { // a box whose origin is its joint
  if (smooth()) { const at = pivot.map(v => v * P16), r = Math.min(1.1, Math.min(w, h, d) * .3), m = new THREE.Mesh(softBox(w, h, d, r).clone().translate(...at), mats); m.castShadow = m.receiveShadow = true; if (stick() && !mats.transparent) { const k = inkHull(w, h, d, r); k.geometry.translate(...at); m.add(k); } return m; }
  const g = new THREE.BoxGeometry(w * P16, h * P16, d * P16); g.translate(pivot[0] * P16, pivot[1] * P16, pivot[2] * P16);
  const m = new THREE.Mesh(g, mats); m.castShadow = m.receiveShadow = true; return m;
}
// one item sprite as a solid, one small cube per pixel
const itemGeo = new Map();
const blockItem = n => (n.startsWith('block:') ? n.slice(6) : !ITEMS[n] && BLOCK_INFO[n] ? n : null); // any block can be held or shown as an item
function itemMesh(name) {
  const held = blockItem(name); if (held) { const m = blockPiece(held); m.scale.setScalar(held === 'torch' ? .9 : .42); return m; }
  if (smooth()) return smoothItem(name); const [base, col] = name.split('#');
  if (!itemGeo.has(name)) {
    const c = pixelCanvas(16, 16, px => ITEMS[base] ? (col ? ITEMS[base](px, '#' + col) : ITEMS[base](px)) : ITEMS.apple(px)), d = c.getContext('2d').getImageData(0, 0, 16, 16).data, pos = [], nor = [], colr = [], idx = [], cc = new THREE.Color();
    const on = (x, y) => x >= 0 && y >= 0 && x < 16 && y < 16 && d[(y * 16 + x) * 4 + 3] > 100;
    const quad = (v, n, k) => { const b = pos.length / 3; for (const q of v) { pos.push(...q); nor.push(...n); colr.push(cc.r * k, cc.g * k, cc.b * k); } idx.push(b, b + 1, b + 2, b, b + 2, b + 3); };
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) if (on(x, y)) {
      const i = (y * 16 + x) * 4; cc.setRGB(d[i] / 255, d[i + 1] / 255, d[i + 2] / 255, THREE.SRGBColorSpace); const a = (x - 8) * P16, b = a + P16, t = (8 - y) * P16, u = t - P16, z = P16 * .55;
      quad([[a, u, z], [b, u, z], [b, t, z], [a, t, z]], [0, 0, 1], 1); quad([[b, u, -z], [a, u, -z], [a, t, -z], [b, t, -z]], [0, 0, -1], 1);
      if (!on(x - 1, y)) quad([[a, u, -z], [a, u, z], [a, t, z], [a, t, -z]], [-1, 0, 0], .8); if (!on(x + 1, y)) quad([[b, u, z], [b, u, -z], [b, t, -z], [b, t, z]], [1, 0, 0], .8);
      if (!on(x, y - 1)) quad([[a, t, z], [b, t, z], [b, t, -z], [a, t, -z]], [0, 1, 0], 1); if (!on(x, y + 1)) quad([[a, u, -z], [b, u, -z], [b, u, z], [a, u, z]], [0, -1, 0], .6);
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(colr, 3)); g.setIndex(idx); itemGeo.set(name, g);
  }
  const m = new THREE.Mesh(itemGeo.get(name), matte({ vertexColors: true })); m.castShadow = true; return m;
}

function resolveLook(def, nth = 0) { const d = typeof def === 'string' ? { base: def } : def || {}; const base = d.base || 'boy'; if (base === 'townsfolk') return neighbor(nth + (d.seed || 0), d); if (base.startsWith('item:')) return { animal: true, prop: 'item', base, item: base.slice(5), ...d }; if (base.startsWith('block:')) return { animal: true, prop: 'block', base, block: base.slice(6), ...d }; if (ANIMALS[base]) return { animal: true, base, ...ANIMALS[base], ...d }; return { base, ...(SKINS[base] || SKINS.boy), ...d }; }
// a hat for a head of 8 x 8 x 8, also for the animals
function boxHat(g, h, c, k) {
  const hc = c; if (h === 'straw') { g.add(part(14, 1, 14, plain(k + 'hb', hc || '#e0b84a'), [0, 7.4, 0]), part(8.6, 3, 8.6, plain(k + 'hu', hc || '#d6ab3a'), [0, 9, 0])); } else if (h === 'cap') { g.add(part(8.6, 3, 8.6, plain(k + 'hu', hc || '#c8413b'), [0, 7.4, 0]), part(8.2, .8, 4, plain(k + 'hv', hc || '#c8413b'), [0, 6.4, 5.8])); } else if (h === 'crown') { for (const [x, z, w, d] of [[0, 4, 8.8, 1], [0, -4, 8.8, 1], [4, 0, 1, 8.8], [-4, 0, 1, 8.8]]) g.add(part(w, 2, d, plain(k + 'cr', '#ffd23e'), [x, 8.4, z])); for (const [x, z] of [[-3.8, 4], [0, 4], [3.8, 4], [-3.8, -4], [3.8, -4]]) g.add(part(1.4, 2, 1, plain(k + 'cp', '#ffd23e'), [x, 10.2, z])); } else if (h === 'antenna') { g.add(part(1, 3, 1, plain(k + 'an', '#3c4b59'), [0, 9.5, 0]), part(2, 2, 2, new THREE.MeshBasicMaterial({ color: '#ff5a5f' }), [0, 11.6, 0])); } else if (h === 'plume') g.add(part(1.6, 4, 6, plain(k + 'pl', hc || '#c8413b'), [0, 10, -1])); else if (h === 'helmet') g.add(part(9, 5, 9, plain(k + 'hm', hc || '#ffc93f'), [0, 7, 0])); else if (h === 'beanie') g.add(part(8.7, 3.4, 8.7, plain(k + 'hu', hc || '#2b2b33'), [0, 7.2, 0]), part(9.2, 1.6, 9.2, plain(k + 'hv', tone2hex(hc || '#2b2b33', .12)), [0, 5.9, 0])); else if (h === 'chef') { g.add(part(8.6, 3.4, 8.6, plain(k + 'cw', '#f2f4f8'), [0, 8, 0]), part(11, 4.4, 11, plain(k + 'cp', '#ffffff'), [0, 11.6, 0])); } else if (h === 'tophat') g.add(part(13, 1, 13, plain(k + 'tb', hc || '#26262e'), [0, 7.6, 0]), part(8.4, 7, 8.4, plain(k + 'tu', hc || '#26262e'), [0, 11.4, 0]), part(8.8, 1.6, 8.8, plain(k + 'tr', '#c8413b'), [0, 8.8, 0]));
}
function makePerson(s, id) {
  const root = new THREE.Group(), body = new THREE.Group(), k = id + JSON.stringify(s), limb = s.thin ? 2 : 4, cloth = (n, c, w, h) => paintedMaterial(k + n + w + h, w, h, (px, r) => { for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) px(x, y, tone(c, (r() - .5) * .07 - (y > h - 2 ? .1 : 0))); });
  const hairSide = paintedMaterial(k + 'hs', 8, 8, (px, r) => { const c = s.skin || s.fur, h = s.hair || s.fur; for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) px(x, y, tone(y < (s.long ? 8 : s.face ? 8 : 4) ? h : c, (r() - .5) * .08)); }), hairAll = plain(k + 'ha', s.hair || s.fur), chin = plain(k + 'ch', s.skin || s.fur);
  const face = (m, b, t = false) => paintedMaterial(`${k}f${m}${b}${t ? 't' : ''}`, 16, 16, (px, r, g) => paintFace(g, t ? { ...s, talk: true } : s, m, b));
  const head = part(8, 8, 8, [hairSide, hairSide, hairAll, chin, face('neutral', false), hairAll], [0, 4, 0]); head.position.y = 24 * P16;
  const front = paintedMaterial(k + 'bf', 8, 12, (px, r) => { for (let y = 0; y < 12; y++) for (let x = 0; x < 8; x++) px(x, y, tone(s.shirt, (r() - .5) * .07)); if (s.suit) { px(1, 1, '#ffffff', 6, 9); for (const [x, y] of [[2, 3], [5, 4], [3, 6], [5, 8]]) px(x, y, '#e6dfcc', 1, 1); px(0, 10, s.pants, 8, 2); for (const x of [1, 3, 5, 7]) px(x, 10, s.stripe, 1, 2); } else if (s.face === 'raccoon') { px(3, 0, tone(s.shirt, -.3), 1, 4); px(5, 0, tone(s.shirt, -.3), 1, 4); px(1, 7, tone(s.shirt, -.2), 6, 3); } else if (s.pack) { px(2, 3, '#5b6b7a', 4, 3); px(2, 3, '#e5484d'); px(4, 3, '#3fbf7f'); px(0, 8, '#c9ced4', 8, 1); } else if (s.face === 'skull') { for (const y of [2, 4, 6, 8]) px(1, y, '#7b7f78', 6, 1); } else if (s.face === 'robot') { px(2, 3, '#1b232b', 4, 4); px(3, 4, '#5ff0ff', 2, 2); } else if (s.base === 'scientist') { px(3, 0, '#5b6b8a', 2, 7); } else px(0, 11, tone(s.pants, -.2), 8, 1); });
  const side = cloth('bs', s.shirt, 4, 12), top = cloth('bt', s.shirt, 8, 4), torso = part(8, 12, 4, [side, side, top, top, front, cloth('bb', s.shirt, 8, 12)], [0, 6, 0]); torso.position.y = 12 * P16;
  const sleeve = paintedMaterial(k + 'sl', 4, 12, (px, r) => { for (let y = 0; y < 12; y++) for (let x = 0; x < 4; x++) px(x, y, tone(y < (s.nose || s.pack || s.face === 'raccoon' ? 10 : 5) ? s.shirt : s.fur || s.skin, (r() - .5) * .08)); }), hand = plain(k + 'hd', s.fur ? s.dark : s.skin, 4, 4);
  const leg = paintedMaterial(k + 'lg', 4, 12, (px, r) => { for (let y = 0; y < 12; y++) for (let x = 0; x < 4; x++) px(x, y, tone(y < (s.suit ? 5 : 9) ? s.pants : s.shoes, (r() - .5) * .08)); if (s.suit) for (const x of [1, 3]) px(x, 0, s.stripe, 1, 5); }), sole = plain(k + 'so', s.shoes, 4, 4);
  const arm = x => { const g = new THREE.Group(), m = part(limb, 12, limb, [sleeve, sleeve, sleeve, hand, sleeve, sleeve], [0, -4, 0]); g.add(m); g.position.set(x * P16, 22 * P16, 0); return g; }, legOf = x => { const m = part(limb, 12, limb, [leg, leg, leg, sole, leg, leg], [0, -6, 0]); m.position.set(x * P16, 12 * P16, 0); return m; };
  const armR = arm(-6), armL = arm(6), legR = legOf(-2), legL = legOf(2), hold = new THREE.Group(); hold.position.set(0, -9 * P16, 1.5 * P16); armR.add(hold);
  if (s.ears === 'round') for (const x of [-3, 3]) { const e = part(3, 3, 2, plain(k + 'er', s.dark), [0, 1.5, 0]); e.position.set(x * P16, 8 * P16, 0); head.add(e); const i = part(1.6, 1.6, .4, plain(k + 'ei', '#d9a0a0'), [0, 1.4, 1.1]); e.add(i); }
  let tail = null; if (s.tail) { tail = new THREE.Group(); for (let i = 0; i < 5; i++) { const q = part(3.4 - (i === 4 ? 1 : 0), 3.4 - (i === 4 ? 1 : 0), 3, plain(k + 'tl' + (i % 2), i % 2 ? s.dark : s.fur), [0, 0, -1.5]); q.position.z = -i * 2.9 * P16; tail.add(q); } tail.position.set(0, 14 * P16, -2 * P16); body.add(tail); }
  if (s.suit) { // comb, beak, wattle, wing tips, a tail and feet: a costume, so the person inside stays a person
    for (const [z, h] of [[2.6, 2], [.2, 3.2], [-2.2, 2.2]]) { const q = part(1.8, h, 2.4, plain(k + 'cb', '#e8302a'), [0, h / 2, 0]); q.position.set(0, 8 * P16, z * P16); head.add(q); }
    const bk = part(3.4, 1.7, 3, plain(k + 'bk', '#f59a23'), [0, 0, 1.5]); bk.position.set(0, 2.9 * P16, 4 * P16); head.add(bk); const wt = part(1.6, 2.2, 1, plain(k + 'wt', '#e8302a'), [0, -1.1, .6]); wt.position.set(0, 2 * P16, 4 * P16); head.add(wt);
    for (const g of [armR, armL]) { const f = part(1.4, 7, 5.4, plain(k + 'wg', '#efe9d8'), [0, -7, -.8]); f.position.x = (g === armR ? -2 : 2) * P16; g.add(f); }
    for (const [x, a] of [[-1.6, -.25], [0, 0], [1.6, .25]]) { const f = part(1.8, 5, 1.6, plain(k + 'tf', '#ffffff'), [0, 2.4, 0]); f.position.set(x * P16, 13 * P16, -2.4 * P16); f.rotation.set(-.7, 0, -a); body.add(f); }
    for (const l of [legR, legL]) l.add(part(3.6, 1, 6, plain(k + 'ft', '#f59a23'), [0, -11.6, 1.4]));
  }
  if (s.nose) { const n = part(2, 4, 2, plain(k + 'ns', tone2hex(s.skin, -.12)), [0, 0, 1]); n.position.set(0, 2.4 * P16, 4 * P16); head.add(n); }
  if (s.long) { const h = part(8.4, 9, 2, hairAll, [0, -1, -3.6]); h.position.y = 4 * P16; head.add(h); }
  if (s.pack) { const p = part(7, 9, 3, plain(k + 'pk', '#c9ced4'), [0, 6, -3.5]); torso.add(p); const h2 = part(9.4, 9.4, 9.4, matte({ color: '#ffffff', transparent: true, opacity: .16 }), [0, 4, 0]); h2.castShadow = false; head.add(h2); }
  const hats = new THREE.Group(); head.add(hats); let worn; const wearHat = h => { if (h !== worn) { worn = h; hats.clear(); boxHat(hats, h, h === s.hat ? s.hatColor : undefined, k); } }; wearHat(s.hat); if (s.bun) { const b = part(4.4, 4.4, 4.4, hairAll, [0, 0, 0]); b.position.set(0, 9 * P16, -2.4 * P16); head.add(b); }
  if (s.wear === 'barrel') { for (const [w, y, h] of [[11, 4.4, 14.5], [12, 4, 8]]) torso.add(part(w, h, w - 1, plain(k + 'wd' + w, '#a9713c'), [0, y, 0])); for (const y of [0, 8.4]) torso.add(part(12.4, 1.3, 11.4, plain(k + 'bd', '#5b626c'), [0, y, 0])); for (const x of [-2.6, 2.6]) torso.add(part(1.2, 1.4, 10, plain(k + 'st', '#6b4226'), [x, 12, 0])); armR.position.x = -7.8 * P16; armL.position.x = 7.8 * P16; }
  body.add(head, torso, armR, armL, legR, legL); root.add(body); root.scale.setScalar(.94);
  let shown = '';
  return { root, height: 1.9, wearHat, face: { at: head, body, up: 4 * P16, half: 4 * P16 }, pose(j, mood, blink, T) {
    head.rotation.set(...(j.head || [0, 0, 0])); torso.rotation.set(...(j.torso || [0, 0, 0])); armR.rotation.set(...(j.armR || [0, 0, 0])); armL.rotation.set(...(j.armL || [0, 0, 0])); legR.rotation.set(...(j.legR || [0, 0, 0])); legL.rotation.set(...(j.legL || [0, 0, 0])); body.position.set(0, j.y || 0, j.z || 0); body.rotation.set(...(j.root || [0, 0, 0]));
    if (tail) tail.rotation.set(-.5 + Math.sin(T * 2.2) * .08, Math.sin(T * 1.7) * .35, 0);
    const key = mood + blink + !!j.talk; if (key !== shown) { head.material[4] = face(mood, blink, !!j.talk); shown = key; }
  }, holdItem(name, size = 1) { const was = name + '|' + size; if (hold.userData.name === was) return; hold.clear(); hold.userData.name = was; if (!name) return; const m = itemMesh(name); if (blockItem(name)) { m.position.set(0, name.endsWith('torch') ? .1 : -.08, .16); if (name.endsWith('torch')) m.rotation.x = 1.35; } else { const tool = TOOLS.includes(name.split('#')[0]); m.scale.setScalar(tool ? .95 : .6); m.rotation.set(0, -Math.PI / 2, 0); m.position.set(0, tool ? .3 : -.02, tool ? .36 : .14); } m.scale.multiplyScalar(size); hold.add(m); } };
}
function tone2hex(h, k) { const m = tone(h, k).match(/\d+/g).map(Number); return '#' + m.map(v => v.toString(16).padStart(2, '0')).join(''); }
// Boats, carts and loose blocks can burst ("do": "smash"): their own parts fly off with a handful of chips, fall and stay on the floor.
// Like everything else, where each piece is depends on the time alone.
function breakable(body, chip, m, whole = false) {
  const pose = m.pose, r = i => { const v = Math.sin(i * 127.1 + 31.7) * 43758.5453; return v - Math.floor(v); }, parts = body.children.slice(); for (const q of parts) if (q.geometry) { q.geometry.computeBoundingBox(); const c = q.geometry.boundingBox.getCenter(new THREE.Vector3()); q.geometry.translate(-c.x, -c.y, -c.z); for (const k of q.children) if (k.userData.ink) k.geometry.translate(-c.x, -c.y, -c.z); q.position.add(c.applyEuler(q.rotation)); } // each turns around its own middle
  const chips = Array.from({ length: 24 }, (_, i) => { const c = chip(i); c.visible = false; c.position.set((r(i) - .5) * .9, .2 + r(i + 40) * .6, (r(i + 80) - .5) * 1.2); body.add(c); return c; });
  const all = parts.concat(chips).map((q, i) => { const out = Math.atan2(q.position.x + (r(i + 9) - .5) * .8, q.position.z + (r(i + 5) - .5) * .8), v = 1.4 + r(i + 3) * 2.8; return { q, p: q.position.clone(), r: q.rotation.clone(), v: [Math.sin(out) * v, 3.6 + r(i + 1) * 4.4, Math.cos(out) * v], w: [r(i + 11) - .5, r(i + 13) - .5, r(i + 17) - .5].map(x => x * 16), chip: i >= parts.length }; });
  m.pose = (j, ...rest) => {
    const t = j.smash; if (t == null) { for (const o of all) { o.q.position.copy(o.p); o.q.rotation.copy(o.r); o.q.visible = !o.chip; } return pose(j, ...rest); }
    body.position.set(0, 0, 0); body.rotation.set(0, 0, 0); const floor = Math.max(.07, .04 - m.root.position.y), G = 9; // half of the gravity
    for (const o of all) { o.q.visible = o.chip || !whole; const h = Math.max(0, o.p.y - floor), land = (o.v[1] + Math.sqrt(o.v[1] ** 2 + 4 * G * h)) / (2 * G), k = Math.min(t, land), y = Math.max(floor, o.p.y + o.v[1] * k - G * k * k); o.q.position.set(o.p.x + o.v[0] * k, y, o.p.z + o.v[2] * k); const f = t >= land ? 1 : 0; o.q.rotation.set(...[0, 1, 2].map(n => { const a = [o.r.x, o.r.y, o.r.z][n] + o.w[n] * k; return f && n !== 1 ? Math.round(a / (Math.PI / 2)) * Math.PI / 2 : a; })); }
  }; return m;
}
function makeAnimal(s, id) {
  const root = new THREE.Group(), body = new THREE.Group(), k = id + JSON.stringify(s), legs = []; root.add(body);
  const hide = (n, w, h) => paintedMaterial(k + n + w + h, w, h, (px, r) => { const blobs = s.patch ? Array.from({ length: 4 }, () => [r() * w, r() * h, 1.5 + r() * 3]) : []; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) px(x, y, tone(blobs.some(([a, b, q]) => Math.hypot(x - a, y - b) < q) ? s.patch : s.col, (r() - .5) * .09)); });
  const eyes = (w, h, extra) => paintedMaterial(k + 'ey', w * 2, h * 2, (px, r) => { const W2 = w * 2, H2 = h * 2, c = s.headCol || s.col; for (let y = 0; y < H2; y++) for (let x = 0; x < W2; x++) px(x, y, tone(c, (r() - .5) * .07)); const ey = Math.floor(H2 * .34); for (const x of [1, W2 - 4]) { px(x, ey, '#ffffff', 3, 3); px(x + (x < 4 ? 1 : 0), ey, '#1b1c1f', 2, 3); } extra?.(px, W2, H2); });
  // things to ride in: they move like anybody else ("walk" slides them) and can be thrown
  // any block can be a character too: it slides, falls and is thrown like the others
  if (s.prop === 'item') return makeThing(s); if (PROPS[s.prop]) return makeProp(s); if (toy() && s.body) return makePet(s);
  if (s.prop === 'block') { const p = blockPiece(s.block); p.position.y = .5; body.add(p); return breakable(body, () => { const c = blockPiece(s.block); c.scale.setScalar(.3); return c; }, { root, prop: true, height: 1, pose(j) { const r = j.root?.[0] || 0; body.rotation.set(r, 0, 0); body.position.set(0, r ? .5 - .5 * Math.cos(r) : Math.max(0, j.moving ? 0 : j.y || 0), r ? -.5 * Math.sin(r) : 0); }, holdItem() {} }, true); }
  if (s.prop) {
    const wood = s.prop === 'boat', m = paintedMaterial(k + 'pr', 16, 8, (px, r) => { for (let y = 0; y < 8; y++) for (let x = 0; x < 16; x++) px(x, y, tone(s.col, (wood ? (y % 4 === 3 ? -.28 : 0) : x === 0 || x === 15 || y === 0 || y === 7 ? -.3 : 0) + (r() - .5) * .1)); }), dark = plain(k + 'dk', wood ? '#6b4529' : '#4c545c');
    const [w, h, d, low] = wood ? [22, 8, 34, 1] : [18, 11, 24, 4]; body.add(part(w, 2, d, dark, [0, low + 1, 0]), part(2, h, d, m, [-w / 2 + 1, low + h / 2, 0]), part(2, h, d, m, [w / 2 - 1, low + h / 2, 0]), part(w - 4, h, 2, m, [0, low + h / 2, d / 2 - 1]), part(w - 4, h, 2, m, [0, low + h / 2, 1 - d / 2]));
    if (wood) for (const x of [-1, 1]) { const o = part(1.4, 1.4, 22, dark, [0, 0, 0]); o.position.set(x * (w / 2 + 1) * P16, (low + h) * P16, 0); o.rotation.set(.35, x * .5, 0); body.add(o); } else for (const x of [-1, 1]) for (const z of [-1, 1]) { const q = part(1.6, 5, 5, dark, [0, 0, 0]); q.position.set(x * (w / 2 - 1.5) * P16, 2.5 * P16, z * 7 * P16); legs.push(q); body.add(q); }
    return breakable(body, i => part(3 + i % 4, 2, 5 + i % 5, i % 3 ? m : dark, [0, 0, 0]), { root, prop: true, height: .8, seat: (low + 2) * P16, pose(j, mood, b, T) { if (!wood) legs.forEach(q => { q.rotation.x = j.gait || 0; }); body.position.set(0, (j.root?.[0] ? 0 : wood ? Math.sin(T * 2) * .03 : 0) + (j.moving ? 0 : j.y || 0), j.z || 0); body.rotation.set(...(j.root || [0, 0, 0])); if (wood && !j.root?.[0]) body.rotation.z = Math.sin(T * 1.6) * .04; }, holdItem() {} });
  }
  if (s.slime) { const g = part(14, 14, 14, matte({ color: s.col, transparent: true, opacity: .62 }), [0, 7, 0]), core = part(9, 9, 9, [plain(k, s.col), plain(k, s.col), plain(k, s.col), plain(k, s.col), eyes(9, 9, (px, w) => px(5, 12, '#1b1c1f', w - 10, 2)), plain(k, s.col)], [0, 7, 0]); body.add(core, g); return { root, height: .9, pose(j, m, b, T) { const q = Math.sin(T * 6) * .5 + .5; body.scale.set(1 + .1 * q, 1 - .14 * q, 1 + .1 * q); body.position.y = (j.y || 0); body.rotation.set(...(j.root || [0, 0, 0])); }, holdItem() {} }; }
  if (s.spider) { body.add(part(10, 8, 12, hide('b', 10, 8), [0, 9, -8]), part(6, 6, 6, hide('m', 6, 6), [0, 8, 0])); const red = new THREE.MeshBasicMaterial({ color: '#ff3b30' }), hd = part(8, 7, 7, hide('h', 8, 7), [0, 8, 6]); for (const [x, y] of [[-2.5, 9], [2.5, 9], [-1, 10.4], [1, 10.4]]) hd.add(part(1.4, 1.4, .4, red, [x, y, 9.7])); body.add(hd); for (let i = 0; i < 8; i++) { const sd = i % 2 ? 1 : -1, l = part(13, 1.6, 1.6, plain(k + 'l', s.col), [sd * 6.5, 0, 0]); l.position.set(sd * 3 * P16, 9 * P16, (Math.floor(i / 2) - 1.5) * 3 * P16); l.rotation.set(0, -sd * (Math.floor(i / 2) - 1.5) * .35, -sd * .5); legs.push(l); body.add(l); } return { root, height: .9, pose(j, m, b, T) { legs.forEach((l, i) => { l.rotation.z = -(i % 2 ? 1 : -1) * (.5 + .16 * Math.sin((j.gait || 0) * 2 + i * 1.6)); }); body.position.y = j.y || 0; body.rotation.set(...(j.root || [0, 0, 0])); }, holdItem() {} }; }
  if (s.hothead) { const f = eyes(10, 14, (px, w) => { px(4, 16, '#23130f', w - 8, 5); px(6, 16, '#ffd23e', 2, 2); px(w - 8, 16, '#ffd23e', 2, 2); px(1, 7, '#23130f', 5, 2); px(w - 6, 7, '#23130f', 5, 2); }), h = hide('b', 10, 14), band = plain(k + 'bd', '#4c4f54'); body.add(part(10, 14, 10, [h, h, h, h, f, h], [0, 13, 0]), part(10.6, 1.4, 10.6, band, [0, 8, 0]), part(10.6, 1.4, 10.6, band, [0, 18, 0]), part(1, 5, 1, plain(k + 'fu', '#e6d59c'), [0, 22, 0])); const sp = part(2.4, 2.4, 2.4, new THREE.MeshBasicMaterial({ color: '#ffd23e' }), [0, 25, 0]); body.add(sp); for (const [x, z] of [[-3, 4], [3, 4], [-3, -4], [3, -4]]) { const l = part(4, 6, 4, plain(k + 'lg', '#3a3330'), [0, -3, 0]); l.position.set(x * P16, 6 * P16, z * P16); legs.push(l); body.add(l); } return { root, height: 1.6, pose(j, m, b, T) { sp.scale.setScalar(.7 + .5 * Math.abs(Math.sin(T * 17))); legs.forEach((l, i) => { l.rotation.x = Math.sin((j.gait || 0) + (i % 3 ? Math.PI : 0)) * .7; }); const f2 = j.fuse || 0; body.scale.setScalar(1 + f2 * .14 * (.5 + .5 * Math.sin(T * 26))); body.position.y = j.y || 0; body.rotation.set(...(j.root || [0, 0, 0])); }, holdItem() {} }; }
  const [bw, bh, bd] = s.body, L = s.legs, [hw, hh, hd] = s.head, neck = s.neck || 0; body.add(part(bw, bh, bd, [hide('s', bd, bh), hide('s2', bd, bh), hide('t', bw, bd), hide('u', bw, bd), hide('f', bw, bh), hide('bk', bw, bh)], [0, L + bh / 2, 0]));
  const lm = plain(k + 'lg', s.beak || s.legCol || tone2hex(s.col, -.1), 4, 8), lw = s.two ? 1.4 : Math.min(4, bw / 2.6); for (const [x, z] of s.two ? [[-1.4, 0], [1.4, 0]] : [[-1, 1], [1, 1], [-1, -1], [1, -1]]) { const l = part(lw, L, lw, lm, [0, -L / 2, 0]); l.position.set(x * (s.two ? 1 : bw / 2 - lw / 2) * P16, L * P16, z * (bd / 2 - lw / 2) * P16); legs.push(l); body.add(l); }
  const head = new THREE.Group(), hs = plain(k + 'hs', s.headCol || s.col), snout = px => 0; head.add(part(hw, hh, hd, [hs, hs, hs, hs, eyes(hw, hh, (px, w, h) => { if (s.muzzle) { px(0, h - 5, s.muzzle, w, 5); px(4, h - 4, '#6b4a40', 2, 2); px(w - 6, h - 4, '#6b4a40', 2, 2); } }), hs], [0, neck ? hh / 2 : 0, hd / 2])); head.position.set(0, (L + bh * (neck ? 1 : .78) + neck * .7) * P16, (bd / 2 - (neck ? 2 : 1)) * P16);
  if (s.snout) head.add(part(4, 3, 1.6, plain(k + 'sn', s.snout), [0, -1, hd + .6]), part(.8, .8, .3, plain(k + 'n1', '#5a2a26'), [-1, -1, hd + 1.4]), part(.8, .8, .3, plain(k + 'n1', '#5a2a26'), [1, -1, hd + 1.4])); if (s.beak) head.add(part(3, 1.6, 2, plain(k + 'bk2', s.beak), [0, hh / 2, hd + 1]), part(1, 2, 1, plain(k + 'wt', '#d8382f'), [0, hh / 2 - 2, hd + .4])); if (s.horns) for (const x of [-1, 1]) head.add(part(1.2, 3, 1.2, plain(k + 'hn', '#e6e0d2'), [x * (hw / 2 + .4), hh / 2, 2])); if (s.ears) for (const x of [-1, 1]) head.add(part(2, 2.4, 1, plain(k + 'ear', tone2hex(s.col, -.2)), [x * (hw / 2 - 1), hh / 2 + 1, 2]));
  if (neck > 4) { const n = part(4, neck + 4, 5, hs, [0, 0, 0]); n.position.set(0, -neck * .4 * P16, 0); head.add(n); if (s.mane) head.add(part(1.6, neck + 8, 2, plain(k + 'mn', s.mane), [0, 1, -3])); } if (s.tail) { const t = part(1.6, 1.6, 8, hide('tl', 4, 4), [0, 0, -4]); t.position.set(0, (L + bh - 1) * P16, -bd / 2 * P16); t.rotation.x = .7; body.add(t); } body.add(head);
  const hats = new THREE.Group(); head.add(hats); let worn; const wearHat = h => { if (h !== worn) { worn = h; hats.clear(); boxHat(hats, h, h === s.hat ? s.hatColor : undefined, k); const z = (s.head[0] + .6) / 8.6; hats.scale.setScalar(z); hats.position.y = (hh / 2 - 8 * z) * P16; } }; wearHat(s.hat);
  return { root, wearHat, height: (L + bh + neck + 3) * P16, face: { at: head, up: 0, half: hh / 2 * P16 }, pose(j, m, b, T) { legs.forEach((l, i) => { l.rotation.x = Math.sin((j.gait || 0) + ([0, 3].includes(i) ? 0 : Math.PI)) * (j.gait != null && j.moving ? .7 : 0); }); head.rotation.set(j.graze ? .9 : Math.sin(T * 1.1 + strSeed(id) % 7) * .1, Math.sin(T * .7 + strSeed(id) % 5) * .3, 0); body.position.y = j.y || 0; body.position.z = j.z || 0; body.rotation.set(...(j.root || [0, 0, 0])); }, holdItem() {} };
}
// joints for a pose at time t (seconds since the pose began). Angles in radians; a negative arm x swings it forward and up.
function poseAt(name, t, o = {}) {
  const w = Math.sin, br = w(t * 2.2) * .03, j = { head: [0, w(t * .8) * .16, 0], armR: [br, 0, -.06], armL: [-br, 0, .06], legR: [0, 0, 0], legL: [0, 0, 0], y: 0, root: [0, 0, 0] }, step = (v, a) => { const s = w(t * v) * a; j.legR = [s, 0, 0]; j.legL = [-s, 0, 0]; j.armR = [-s * .9, 0, -.05]; j.armL = [s * .9, 0, .05]; j.gait = t * v; j.moving = true; j.head = [0, 0, 0]; j.y = Math.abs(w(t * v)) * .03; };
  switch (name) {
    case 'walk': step(9, .7); break; case 'run': step(13, 1.05); j.root = [.12, 0, 0]; j.fast = true; break; case 'panic': step(14, 1.05); j.root = [.1, 0, 0]; j.fast = true; j.armR = [-2.75 + w(t * 17) * .22, 0, -.42]; j.armL = [-2.75 - w(t * 17) * .22, 0, .42]; break; case 'sneak': step(5, .4); j.torso = [.35, 0, 0]; j.head = [.1, 0, 0]; j.y = -.14; break;
    case 'build': { const s = Math.max(0, w(t * 7)); j.armR = [-1.15 - s * .5, .1, 0]; j.head = [.22, 0, 0]; break; } case 'dig': case 'hit': { const s = (t * (name === 'dig' ? 2.6 : 2)) % 1, k = s < .4 ? s / .4 : 1 - (s - .4) / .6; j.armR = [-2.3 + k * 1.7, .15, 0]; j.head = [.18, 0, 0]; j.torso = [0, k * .18, 0]; break; }
    case 'point': j.armR = [-Math.PI / 2 + .12 + w(t * 5) * .03, -.12, 0]; break; case 'wave': j.armR = [-2.9, 0, -.25 + w(t * 9) * .35]; j.head = [0, 0, .08]; break;
    case 'cheer': { const h = Math.abs(w(t * 7)); j.armR = [-2.9, 0, -.3 - h * .15]; j.armL = [-2.9, 0, .3 + h * .15]; j.y = h * .32; j.legR = [h * .25, 0, 0]; j.legL = [-h * .25, 0, 0]; j.head = [-.12, 0, 0]; break; }
    case 'think': j.armR = [-2.05, .55, 0]; j.armL = [-.9, -.75, 0]; j.head = [.1, .22 + w(t * 1.4) * .12, .1]; break; case 'shrug': { const k = Math.min(1, t * 5), b = w(t * 3) * .04; j.armR = [-.75 * k, 0, (-.75 + b) * k]; j.armL = [-.75 * k, 0, (.75 - b) * k]; j.head = [0, 0, .2 * k]; break; }
    case 'facepalm': { const k = Math.min(1, t * 4); j.armR = [-2.45 * k, .55 * k, 0]; j.head = [.42 * k, 0, 0]; break; } case 'look': j.head = [-.05, w(t * 2.4) * .75, 0]; break;
    case 'scared': { const q = w(t * 40) * .03; j.armR = [-1.9 + q, .3, 0]; j.armL = [-1.9 - q, -.3, 0]; j.root = [-.08, q, 0]; j.head = [0, q * 2, 0]; break; } case 'sit': j.legR = [-1.45, .18, 0]; j.legL = [-1.45, -.18, 0]; j.y = -.62; j.armR = [-.5, 0, 0]; j.armL = [-.5, 0, 0]; break;
    case 'sleep': j.root = [-Math.PI / 2, 0, 0]; j.y = .16; j.head = [0, 0, 0]; break; case 'flat': j.armR = [-.2, 0, -1.35]; j.armL = [-.3, 0, 1.2]; j.legR = [0, 0, -.3]; j.legL = [.1, 0, .35]; j.head = [0, .5, 0]; break; case 'fling': case 'fall': j.armR = [-2.6 + w(t * 14) * .5, 0, -.5]; j.armL = [-2.6 - w(t * 14) * .5, 0, .5]; j.legR = [w(t * 11) * .6, 0, 0]; j.legL = [-w(t * 11) * .6, 0, 0]; j.root = [.2, 0, 0]; break;
    case 'jump': { const p = (t * 1.6) % 1; j.y = 4 * p * (1 - p) * .9; j.armR = [-1.2, 0, -.2]; j.armL = [-1.2, 0, .2]; break; } case 'dance': { const s = w(t * 8); j.armR = [-1.6 + s, 0, -.4]; j.armL = [-1.6 - s, 0, .4]; j.root = [0, s * .35, 0]; j.y = Math.abs(s) * .12; j.legR = [s * .35, 0, 0]; j.legL = [-s * .35, 0, 0]; break; }
    case 'swim': { const s = w(t * 6); j.root = [1.25, 0, 0]; j.armR = [-2.6 + s * .7, 0, -.2]; j.armL = [-2.6 - s * .7, 0, .2]; j.legR = [s * .5, 0, 0]; j.legL = [-s * .5, 0, 0]; j.y = .5 + w(t * 3) * .05; break; } case 'eat': j.armR = [-1.75 + w(t * 14) * .14, .45, 0]; j.head = [.08 + w(t * 14) * .05, 0, 0]; break;
    case 'bow': { const k = Math.min(1, t * 3.4) * (.86 + .14 * w(t * 2)); j.root = [(smooth() ? .36 : .62) * k, 0, 0]; j.head = [(smooth() ? -.4 : .25) * k, 0, 0]; j.armR = [-.5 * k, 0, .5 * k]; break; }
    case 'carry': j.armR = [-1.35, .15, 0]; j.armL = [-1.35, -.15, 0]; break; case 'climb': { const s = w(t * 7); j.armR = [-2.6 + s * .4, 0, 0]; j.armL = [-2.6 - s * .4, 0, 0]; j.legR = [-.5 - s * .4, 0, 0]; j.legL = [-.5 + s * .4, 0, 0]; j.gait = t * 7; break; }
  }
  j.pose = name; return j;
}
