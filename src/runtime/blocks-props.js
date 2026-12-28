// Things with a shape of their own, for the stories that are not about blocks: a shopping cart, a car, a toilet, a glass case, a
// paddling pool and a bed. They are actors, like the boat: "walk" slides them, "fling" throws them, "smash" breaks them, and
// whoever has "ride" with their name sits in them. "color" in the cast changes their main color. They are drawn in every look:
// round where the look is round, with boxes where it is made of blocks.
const bit = (w, h, d, color, at = [0, 0, 0], r = 1) => (toy() ? toyPart(w, h, d, color, at, r) : part(w, h, d, plain('prop' + color, color), at));
const turnTo = (m, x, y, z) => { m.rotation.set(x, y, z); return m; };
// a tube along one axis; in the looks made of blocks, a square one
function tube(r, len, color, at, axis = 'y', r2 = r) {
  if (!smooth()) return axis === 'x' ? bit(len, r * 1.8, r * 1.8, color, at) : axis === 'z' ? bit(r * 1.8, r * 1.8, len, color, at) : bit(r * 1.8, len, r * 1.8, color, at);
  const g = new THREE.CylinderGeometry(r2 * P16, r * P16, len * P16, 26); if (axis === 'x') g.rotateZ(Math.PI / 2); if (axis === 'z') g.rotateX(Math.PI / 2); return solid(g, color, at);
}
// a ring lying flat: round, or four bars
function hoop(R, t, color, at) {
  if (smooth()) return [solid(new THREE.TorusGeometry(R * P16, t * P16, 14, 40).rotateX(Math.PI / 2), color, at)];
  return [[0, R, R * 2 + t * 2, t * 2], [0, -R, R * 2 + t * 2, t * 2], [R, 0, t * 2, R * 2], [-R, 0, t * 2, R * 2]].map(([x, z, w, d]) => bit(w, t * 2, d, color, [at[0] + x, at[1], at[2] + z]));
}
const clearMats = new Map(), clearMat = (color, opacity) => { const k = color + opacity; if (!clearMats.has(k)) clearMats.set(k, new THREE.MeshPhongMaterial({ color, transparent: true, opacity, shininess: 120, depthWrite: false, side: THREE.DoubleSide })); return clearMats.get(k); };
const pane = (w, h, d, at, color = '#dff3ff', opacity = .2) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w * P16, h * P16, d * P16), clearMat(color, opacity)); m.position.set(...at.map(v => v * P16)); m.renderOrder = 3; return m; };
// gold shines: in the toy look a gold color is a metal, not a yellow plastic
const goldMats = new Map(), isGold = c => { const [r, g, b] = [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16)); return r > 200 && g > 130 && g < 225 && b < 110; };
function gild(m) { if (!toy()) return m; m.traverse(o => { const c = o.isMesh && !o.material.transparent && o.material.color && '#' + o.material.color.getHexString(); if (c && isGold(c)) { if (!goldMats.has(c)) goldMats.set(c, plasticMat({ color: c, shininess: 95, specular: '#fff0b0', emissive: '#4a2c00' })); o.material = goldMats.get(c); } }); return m; }

const PROPS = {
  // a wire basket on four small wheels, with a red handle at the back. Who rides it sits inside
  shopping_cart(add, s) {
    const c = s.color || '#c3ccd6', w = 17, d = 23, y0 = 7, h = 11, bar = (x, y, z, a, b, e) => add(bit(a, b, e, c, [x, y, z], .3));
    for (const y of [y0, y0 + h * .5, y0 + h]) { const t = y === y0 + h ? 1.3 : .8; for (const x of [-w / 2, w / 2]) bar(x, y, 0, t, t, d); for (const z of [-d / 2, d / 2]) bar(0, y, z, w, t, t); }
    for (let i = 0; i < 7; i++) for (const x of [-w / 2, w / 2]) bar(x, y0 + h / 2, -d / 2 + i * d / 6, .8, h, .8); for (let i = 1; i < 5; i++) for (const z of [-d / 2, d / 2]) bar(-w / 2 + i * w / 5, y0 + h / 2, z, .8, h, .8); for (let i = 0; i < 6; i++) bar(0, y0, -d / 2 + (i + .5) * d / 6, w, .7, .8);
    for (const x of [-1, 1]) { bar(x * w / 2, y0 + h + 2.5, -d / 2 - 1.6, 1.2, 6, 1.2); bar(x * (w / 2 - 1), 4.4, 0, 1.2, 1.2, d - 2); for (const z of [-1, 1]) bar(x * (w / 2 - 1), 5.6, z * (d / 2 - 2), 1.2, 3.4, 1.2); }
    add(tube(1.1, w + 3, '#e6332a', [0, y0 + h + 5.4, -d / 2 - 2], 'x')); const wheels = []; for (const x of [-1, 1]) for (const z of [-1, 1]) wheels.push(add(tube(2, 1.6, '#2b2c35', [x * (w / 2 - 1), 2, z * (d / 2 - 2)], 'x')));
    return { height: 1.25, seat: .52, wheels, rattle: .02 };
  },
  // a small open car: the driver is seen whole
  car(add, s) {
    const c = s.color || '#2f7cf0', dark = tone2hex(c, -.18), wheels = [];
    add(bit(21, 4, 42, dark, [0, 5.4, 0], 1.4)); for (const x of [-1, 1]) add(bit(3, 6.5, 40, c, [x * 9.6, 9.6, 0], 1.4)); add(bit(21, 6, 13, c, [0, 9.8, 14.2], 2)); add(bit(21, 6.5, 9, c, [0, 9.8, -16.2], 2));
    add(bit(15, 9, 2.6, '#f8f8fb', [0, 12.5, -10], 1.2)); add(bit(15, 2.4, 9, '#f8f8fb', [0, 7.6, -5], 1)); add(turnTo(pane(17, 7, .8, [0, 16, 8.4], '#bfe9ff', .38), -.35, 0, 0)); for (const x of [-8.6, 8.6]) add(turnTo(bit(1, 7.6, 1.2, '#f8f8fb', [x, 16, 8.4], .4), toy() ? -.35 : 0, 0, 0)); add(tube(2.8, .9, '#2b2c35', [0, 13.6, 4.6], 'z'));
    for (const x of [-6.6, 6.6]) { add(tube(2, 1.2, '#fff3b0', [x, 10.4, 21], 'z')); add(bit(3.4, 1.8, .9, '#e6332a', [x, 10.4, -20.8], .4)); } add(bit(20, 2.2, 2, '#e4e8ee', [0, 5.6, 21.2], .8)); add(bit(20, 2.2, 2, '#e4e8ee', [0, 5.6, -21], .8));
    for (const x of [-1, 1]) for (const z of [-1, 1]) { wheels.push(add(tube(4.4, 3.4, '#26272f', [x * 10.4, 4.4, z * 13], 'x'))); add(tube(2.1, 3.8, '#e4e8ee', [x * 10.4, 4.4, z * 13], 'x')); }
    return { height: 1.2, seat: .5, wheels, rattle: .008 };
  },
  toilet(add, s) {
    const c = s.color || '#f8f8fb', k = tone2hex(c, -.12); if (smooth()) { add(solid(lathe([[0, 0], [5, 0], [5.1, 1], [3.6, 2.6], [3.4, 4.4], [5.2, 7], [6.3, 10], [6.2, 10.6], [4.8, 10.6], [3.6, 7.4], [0, 6.6]]), c, [0, 0, 1])).scale.z = 1.15; add(solid(new THREE.TorusGeometry(5.5 * P16, 1.15 * P16, 12, 34).rotateX(Math.PI / 2), tone2hex(c, .06), [0, 11, 1.2])).scale.z = 1.16; }
    else { add(bit(9, 7, 10, k, [0, 3.5, 1])); add(bit(12, 4, 14, c, [0, 9, 1])); add(bit(8, .6, 9, '#2f9bff', [0, 11.2, 1])); }
    add(bit(5, 9, 5, c, [0, 5, -6], 1)); add(bit(14, 10, 5.4, c, [0, 16, -8.6], 1.4)); add(bit(15, 1.8, 6.4, k, [0, 21.8, -8.6], .8)); add(turnTo(bit(12, 12.5, 1.5, c, [0, 17.4, -4.8], .7), toy() ? -.12 : 0, 0, 0)); add(bit(3, 1, 1.4, k, [-4.4, 19.4, -5.6], .4)); return { height: 1.45, seat: .58, ahead: .1 };
  },
  // something precious on a cushion, under glass: what it "hold"s is what everybody looks at
  glass_case(add, s) {
    const c = s.color || '#8a2f3b', gold = '#ffcf33'; add(bit(20, 11, 20, c, [0, 5.5, 0], 1)); add(bit(21.5, 1.8, 21.5, gold, [0, .9, 0], .6)); add(bit(21.5, 1.8, 21.5, gold, [0, 11.6, 0], .6)); add(bit(13, 3, 13, '#e6332a', [0, 13.8, 0], 1.4));
    for (const x of [-1, 1]) for (const z of [-1, 1]) add(bit(1, 20, 1, gold, [x * 9.4, 22, z * 9.4], .3)); add(bit(20, 1.6, 20, gold, [0, 32.4, 0], .6)); for (const [w, d, x, z] of [[18, .3, 0, 9.4], [18, .3, 0, -9.4], [.3, 18, 9.4, 0], [.3, 18, -9.4, 0]]) add(pane(w, 19, d, [x, 22, z]));
    return { height: 2.1, shows: [0, 22.6, 0, 1.05] };
  },
  // an air ring full of water, for the smallest pool in the world
  paddling_pool(add, s) { const c = s.color || '#ff5fa8'; for (const m of hoop(13.4, 2.9, c, [0, 2.9, 0])) add(m); for (const m of hoop(13.4, 2.7, '#f8f8fb', [0, 7.4, 0])) add(m); add(smooth() ? tube(13, 1, '#35b6ff', [0, 6.2, 0]) : bit(25, 1, 25, '#35b6ff', [0, 6.2, 0])); return { height: .65, seat: .22, water: .36, floats: true }; },
  // a whole house in one piece, for a story in which the house itself does something: it slides, grows, shrinks, flies away
  small_house(add, s) {
    const c = s.color || '#ffd23e', pale = parseInt(c.slice(1, 3), 16) * .3 + parseInt(c.slice(3, 5), 16) * .59 + parseInt(c.slice(5, 7), 16) * .11 > 205, roof = pale ? '#2f55c9' : '#f8f8fb', rim = '#ffffff', w = 60, d = 46, h = 40, up = 25, over = 6, side = Math.hypot(w / 2 + over, up + over * .7), tilt = Math.atan2(up + over * .7, w / 2 + over);
    add(bit(w + 5, 3, d + 5, '#9aa3b2', [0, 1.5, 0], 1)); add(bit(w, h, d, c, [0, h / 2 + 2, 0], 1.4)); const gable = new THREE.Shape([[-w / 2, 0], [w / 2, 0], [0, up]].map(([x, y]) => new THREE.Vector2(x * P16, y * P16))); add(solid(new THREE.ExtrudeGeometry(gable, { depth: (d - 1) * P16, bevelEnabled: false }).translate(0, 0, -(d - 1) / 2 * P16), c, [0, h + 2, 0]));
    for (const x of [-1, 1]) add(turnTo(bit(side, 3.4, d + 10, roof, [x * (w / 2 + over) / 2, h + 3.4 + (up - over * .7) / 2, 0], 1.2), 0, 0, -x * tilt)); add(bit(7, 17, 7, '#8d96a6', [16, h + up - 3, -8], 1)); add(bit(9, 3, 9, '#5f6878', [16, h + up + 6, -8], .8));
    add(bit(17, 30, 2, rim, [0, 17.5, d / 2 + .4], .8)); add(bit(13.6, 27.6, 2.4, '#7a4526', [0, 16.6, d / 2 + .8], .8)); add(bit(2, 2, 1.4, '#ffcf33', [4.4, 16, d / 2 + 2.6], .6)); add(bit(20, 2.4, 7, '#b9c0cc', [0, 3.2, d / 2 + 4], .8));
    for (const x of [-20, 20]) { add(bit(13.4, 14.4, 1.8, rim, [x, 24, d / 2 + .3], .8)); add(bit(10.4, 11.4, 2, '#6cc4ff', [x, 24, d / 2 + .6], .5)); add(bit(1.3, 11.4, 2.4, rim, [x, 24, d / 2 + .8], .3)); add(bit(10.4, 1.3, 2.4, rim, [x, 24, d / 2 + .8], .3)); add(bit(14.6, 2, 4, rim, [x, 16.4, d / 2 + 1.4], .6)); }
    add(bit(9, 9, 1.8, rim, [0, h + 10.5, d / 2 + .2], .8)); add(bit(6.4, 6.4, 2.2, '#6cc4ff', [0, h + 10.5, d / 2 + .4], .5)); return { height: 4.35, seat: 4.1, still: true };
  },
  // the head end is at the back, so the camera sees the face of whoever sleeps in it
  big_bed(add, s) { const c = s.color || '#3f7be8', wood = '#8a5432'; add(bit(25, 6, 40, wood, [0, 4, 0], 1)); add(bit(23, 5, 38, '#f4f6fb', [0, 8.4, 0], 1.6)); add(bit(27, 25, 3, wood, [0, 12.5, -20.5], 1.4)); add(bit(27, 10, 2.6, wood, [0, 7, 20.4], 1.2)); add(turnTo(bit(17, 9, 4.4, '#ffffff', [0, 16, -16.4], 2), toy() ? -.45 : 0, 0, 0)); add(bit(24.8, 11, 24, c, [0, 13.6, 7.6], 2.6)); add(bit(25.2, 3.4, 5.4, '#ffffff', [0, 18, -3.4], 1.4)); return { height: 1.7, seat: .66, bed: true }; },
};
function makeProp(s) {
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body); const kind = PROPS[s.prop](m => { body.add(m); return m; }, s); gild(body); const show = kind.shows && new THREE.Group(); let shown = '';
  const main = s.color || '#aab4c0', m = breakable(body, i => bit(2 + i % 4, 2, 3 + i % 4, i % 3 ? main : tone2hex(main, -.2)), { root, prop: true, height: kind.height, seat: kind.seat, water: kind.water, side: { shopping_cart: .8, car: .75, toilet: .75, big_bed: .5 }[s.prop], ahead: kind.ahead || 0, bed: !!kind.bed, still: !!kind.still, pose(j, mood, blink, T) {
    for (const q of kind.wheels || []) q.rotation.x = j.moving ? (j.gait || 0) * 1.4 : 0; if (show) { show.position.y = (kind.shows[1] + Math.sin(T * 2) * .5) * P16; show.rotation.y = Math.sin(T * 1.3) * .5; show.visible = j.smash == null; }
    body.position.set(0, (j.root?.[0] ? 0 : kind.floats ? Math.sin(T * 2.1) * .03 : 0) + (j.moving ? 0 : j.y || 0), j.z || 0); body.rotation.set(...(j.root || [0, 0, 0])); if (j.moving && kind.rattle) { body.position.y += Math.abs(Math.sin(T * 27)) * kind.rattle; body.rotation.z += Math.sin(T * 31) * kind.rattle; }
  }, holdItem(name) { if (!show || shown === name) return; shown = name; show.clear(); if (name) { const q = itemMesh(name); q.scale.multiplyScalar(kind.shows[3]); show.add(q); } } });
  if (show) { show.position.set(...kind.shows.slice(0, 3).map(v => v * P16)); root.add(show); } return m;
}

// an item that acts by itself: a coin that rolls to somebody's feet, pencils that rain. "walk" rolls or slides it, "fling" and "fall" work as always
function makeThing(s) {
  const root = new THREE.Group(), body = new THREE.Group(), m = itemMesh(s.item), roll = /coin|clock|compass/.test(s.item); body.add(m); root.add(body); const R = .4; m.scale.multiplyScalar(roll ? .8 : .9);
  return { root, prop: true, height: .85, wearHat() {}, pose(j, mood, b, T) {
    const r = j.root?.[0] || 0, flat = j.pose === 'flat'; body.rotation.set(0, 0, 0); m.rotation.set(0, 0, 0); body.position.set(0, R + Math.max(0, r ? 0 : j.moving ? 0 : j.y || 0), 0);
    if (roll && j.moving) { body.rotation.y = -Math.PI / 2 + .55; m.rotation.z = -(j.gait || 0) * .85; } else if (flat || (j.spun && Math.abs(r) % (Math.PI * 2) === Math.PI / 2)) { body.rotation.x = -Math.PI / 2 + .12; body.position.y = .1; } else if (r) m.rotation.set(r, 0, r * .6); else if (roll) body.rotation.y = Math.sin(T * 1.7) * .5;
  }, holdItem() {} };
}
// ---------- a crowd ----------
// "copies": 12 with "step": [x, y, z] puts a whole line of people with one actor: each one stands a step further than the last, and
// walks as far. Only the first is somebody for the camera and for the checks; the others are the place filling up.
const everyone = list => (list || []).flatMap(a => { const n = Math.round(a.copies || 1), far = i => p => p.map((v, k) => v + (a.step || [1.3, 0, 0])[k] * i); if (n < 2) return [a]; return Array.from({ length: n }, (_, i) => ({ ...a, nth: i, id: i ? `${a.id || a.who}~${i}` : a.id || a.who, at: far(i)(a.at), ...(a.to ? { to: far(i)(a.to) } : {}), ...(a.acts ? { acts: a.acts.map(x => (x.do === 'fling' && i ? { ...x, high: (x.high ?? 3) * (.55 + .8 * cellHash(i, 3, 5)), spin: (x.spin ?? 1) + Math.floor(cellHash(i, 4, 5) * 3), to: far(i)(x.to || a.at).map((v, k) => (k === 1 ? v : v + (cellHash(i, 6 + k, 5) - .5) * 1.6)) } : x.to ? { ...x, to: far(i)(x.to) } : x)) } : {}) })); });
// clothes for one shot: "hat" and "wear" of the actor win over those of the cast
function dressed(s, a) {
  const paint = Object.fromEntries(['shirt', 'pants', 'hair', 'skin', 'shoes', 'color'].filter(k => a[k]).map(k => [k, a[k]])), d = { ...s, ...paint, ...(a.hat !== undefined ? { hat: a.hat, hatColor: a.hat === s.hat ? s.hatColor : undefined } : {}), ...(a.wear !== undefined ? { wear: a.wear } : {}) }, [wear, col] = String(d.wear || '').split('#'), skin = d.skin || d.fur;
  if (wear === 'barrel') return { ...d, wear, shirt: skin, pants: skin, shoes: tone2hex(skin, -.14), hood: false, badge: false, stripes: null };
  if (wear === 'pajamas') { const c = col ? '#' + col : '#7fb2ff'; return { ...d, wear, shirt: c, pants: c, stripes: tone2hex(c, .5), shoes: '#f8f8fb', hood: false, badge: false }; } return d;
}
// ---------- the neighbors ----------
// "townsfolk" is not one person: every copy of it is somebody else. "poor": true dresses them in worn colors with patches
const FOLK = { skin: ['#f3c6a0', '#c98d62', '#8a5a3c', '#e8b48a', '#6b4430'], hair: ['#2a1c14', '#6b4226', '#d9b36a', '#8f949b', '#1d1b22', '#a8482a'], bright: ['#2f7cf0', '#ffca22', '#19b8ad', '#9d55e6', '#ff8bb8', '#8ee02f', '#f8f8fb'], worn: ['#8d8577', '#75808a', '#8a7a5e', '#6d7a6a', '#8b7480', '#a09a8c'], hats: [null, 'cap', null, 'straw', null, 'beanie', null] };
function neighbor(i, d = {}) {
  const pick = (list, k) => list[Math.floor(cellHash(i, k, 7, 23) * list.length) % list.length], c = FOLK[d.poor ? 'worn' : 'bright'], shirt = c[i % c.length], pants = d.poor ? c[(i + 2) % c.length] : ['#3a3f52', '#5a4634', '#2f4a7a'][i % 3];
  const { base, ...own } = d; return { base: 'townsfolk', skin: FOLK.skin[(i * 2 + (i > 4)) % 5], hair: pick(FOLK.hair, 2), long: cellHash(i, 5, 3, 9) > .6, glasses: cellHash(i, 6, 3, 9) > .82, shirt, pants: tone2hex(pants, -.18), shoes: '#3a3037', hat: FOLK.hats[i % FOLK.hats.length], hatColor: tone2hex(c[(i + 3) % c.length], -.1), eye: '#2a2118', size: .88 + .2 * cellHash(i, 8, 3, 9), ...own };
}

// ---------- animals out of plastic ----------
const petFaces = new Map();
function petFace(s, mood, blink) { // two eyes, a muzzle and a mouth on the front of the head, as readable as the faces of the people
  const key = JSON.stringify([s.base, s.col, s.headCol, s.snout, s.muzzle, s.patch, mood, blink]); if (petFaces.has(key)) return petFaces.get(key); const g = newCanvas(640, 560).getContext('2d'), k = '#1d1a22', skin = s.headCol || s.col, light = s.snout || s.muzzle || s.patch || tone2hex(skin, .25), wide = mood === 'shocked' || mood === 'scared', ey = 190, gap = 142; g.translate(320, 0); g.lineCap = g.lineJoin = 'round';
  const spot = (c, x, y, a, b, t = 0) => { g.fillStyle = c; g.beginPath(); g.ellipse(x, y, a, b, t, 0, 7); g.fill(); }; if (!s.beak) spot(light, 0, 390, 176, 128); if (s.base === 'dog') spot(s.patch || light, gap, ey, 108, 128, .2);
  for (const d of [-1, 1]) { const x = d * gap; if (blink || mood === 'asleep' || (mood === 'peek' && d < 0)) line(g, 18, k, [[x - 48, ey], [x, ey + 30, x + 48, ey]]); else if (wide) { spot(k, x, ey, 80, 92); spot('#ffffff', x, ey, 66, 78); spot(k, x, ey + 6, 28, 32); } else { spot(k, x, ey, 50, 74); spot('#ffffff', x - 14, ey - 32, 17, 24); if (mood === 'smug' || mood === 'angry') { g.fillStyle = d > 0 && s.base === 'dog' ? s.patch || light : skin; g.beginPath(); if (mood === 'smug') g.rect(x - 66, ey - 84, 132, 68); else { g.moveTo(x - d * 74, ey - 100); g.lineTo(x + d * 74, ey - 100); g.lineTo(x + d * 74, ey - 52); g.lineTo(x - d * 74, ey - 4); } g.fill(); } } const t = { sad: -30, scared: -30, angry: 34, smug: d > 0 ? -18 : 10 }[mood]; if (t != null) line(g, 20, tone2hex(skin, -.6), [[x - d * 56, ey - 112 + t], [x + d * 56, ey - 112 - t * .5]]); if (mood === 'sad') spot('#59bfff', x + d * 30, ey + 110, 18, 30); }
  if (!s.beak) { if (s.base === 'pig') for (const d of [-1, 1]) spot('#8a4a4e', d * 48, 356, 22, 34); else spot(k, 0, 322, 46, 32); const y = 420; if (mood === 'happy' || wide) { g.fillStyle = '#4d0f1a'; g.beginPath(); g.moveTo(-86, y - 26); g.quadraticCurveTo(0, y + 14, 86, y - 26); g.bezierCurveTo(80, y + 96, -80, y + 96, -86, y - 26); g.fill(); g.save(); g.clip(); spot('#ff6d7f', 0, y + 56, 48, 36); g.restore(); } else if (mood === 'blow') { spot('#4d0f1a', 0, y, 30, 34); } else if (mood === 'sad' || mood === 'angry') line(g, 18, k, [[-56, y + 26], [0, y - 26, 56, y + 26]]); else { line(g, 16, k, [[0, 350], [0, y - 14]]); line(g, 16, k, [[-60, y - 14], [-34, y + 26, 0, y - 10, 34, y + 26, 60, y - 14].slice(0, 4)]); line(g, 16, k, [[0, y - 10], [34, y + 26, 60, y - 14]]); } }
  const t = new THREE.CanvasTexture(g.canvas); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; const m = plasticMat({ map: t, transparent: true, alphaTest: .04, shininess: 20 }); petFaces.set(key, m); return m;
}
function makePet(s) {
  const root = new THREE.Group(), body = new THREE.Group(), legs = [], [bw, bh, bd] = s.body, L = s.legs * .82, [hw, hh, hd] = s.head, W = Math.max(hw * 1.55, 7.5), Q = Math.max(hh * 1.4, 7), D = Math.max(hd * 1.15, 6), neck = (s.neck || 0) * .7, skin = s.headCol || s.col, foot = tone2hex(s.legCol || s.col, -.3); root.add(body);
  body.add(toyPart(bw * 1.12, bh * 1.1, bd, s.col, [0, L + bh * .55, 0], 2)); if (s.patch) for (const [x, y, z, a, b] of [[1, .7, .1, 5, 5], [-1, .5, -.22, 6, 4.4], [1, .4, -.3, 4, 3.4]]) body.add(toyPart(.8, bh * .11 * b, bd * .085 * a, s.patch, [x * bw * .56, L + bh * y, bd * z], .4)); if (s.base === 'sheep') for (let i = 0; i < 22; i++) { const a = i * 2.4, q = solid(new THREE.SphereGeometry(3.1 * P16, 12, 10), s.col, [Math.sin(a) * bw * .5, L + bh * (.25 + .85 * ((i * 7) % 11) / 11), Math.cos(a * 1.7) * bd * .42]); body.add(q); }
  const lw = s.two ? 1.6 : Math.min(4.2, bw / 2.3); for (const [x, z] of s.two ? [[-1.6, 0], [1.6, 0]] : [[-1, 1], [1, 1], [-1, -1], [1, -1]]) { const l = new THREE.Group(); l.add(toyPart(lw, L, lw, s.beak || s.legCol || s.col, [0, -L / 2 + .6, 0], .9), toyPart(lw + .5, 1.9, lw + .9, s.beak || foot, [0, -L + .95, .3], .8)); l.position.set(x * (s.two ? 1 : bw / 2 - lw / 2 + .4) * P16, L * P16, z * (bd / 2 - lw / 2 - .3) * P16); legs.push(l); body.add(l); }
  const head = new THREE.Group(); head.position.set(0, (L + bh * 1.02 + neck + Q * .28) * P16, (bd / 2 + D * .12) * P16); head.add(toyPart(W, Q, D, skin, [0, 0, 0], 2.2)); if (neck > 2) body.add(turnTo(toyPart(bw * .55, neck + 6, 5, s.col, [0, L + bh + neck * .3, bd / 2 - 2], 1.6), .3, 0, 0));
  const front = new THREE.Mesh(new THREE.PlaneGeometry(W * .94 * P16, Q * .94 * P16), petFace(s, 'neutral', false)); front.position.z = (D / 2 + .06) * P16; head.add(front);
  if (s.base === 'dog') for (const x of [-1, 1]) head.add(turnTo(toyPart(2.4, 6.4, 3.6, tone2hex(s.col, -.22), [x * (W / 2 + .7), .6, -.4], 1.1), 0, 0, x * .16)); else if (s.base === 'cat') for (const x of [-1, 1]) head.add(solid(new THREE.ConeGeometry(2 * P16, 3.4 * P16, 4), s.col, [x * W * .3, Q / 2 + 1.2, 0])); else if (s.ears || s.horns || s.snout) for (const x of [-1, 1]) head.add(turnTo(toyPart(3.4, 2, 1.4, tone2hex(skin, -.1), [x * (W / 2 + 1), Q * .22, 0], .7), 0, 0, x * -.3));
  if (s.horns) for (const x of [-1, 1]) head.add(turnTo(solid(new THREE.ConeGeometry(.9 * P16, 3.2 * P16, 10), '#efe8d8', [x * W * .36, Q / 2 + 1, 0]), 0, 0, x * -.4)); if (s.mane) head.add(toyPart(2.2, Q + 3, 3, s.mane, [0, 1.4, -D / 2], 1)); if (s.beak) { head.add(turnTo(solid(new THREE.ConeGeometry(1.7 * P16, 3 * P16, 4).rotateX(Math.PI / 2), s.beak, [0, -.6, D / 2 + 1.2]), 0, 0, 0)); head.add(toyPart(1.4, 2.6, 3.4, '#e8302a', [0, Q / 2 + 1, 0], .6)); }
  let tail = null; if (s.tail || s.base === 'cow' || s.base === 'pig') { tail = new THREE.Group(); tail.position.set(0, (L + bh * .95) * P16, -bd / 2 * P16); tail.add(turnTo(toyPart(2, 2, s.tail ? 7.5 : 4, s.col, [0, 1.8, -2.6], .9), .8, 0, 0)); body.add(tail); }
  const hats = new THREE.Group(), jaw = new THREE.Group(); head.add(hats, jaw); jaw.position.set(0, -Q * .36 * P16, (D / 2 + 1.1) * P16); let hat; const wearHat = h => { if (h === hat) return; hat = h; hats.clear(); if (!h) return; const q = toyHat({ ...s, hat: h, hatColor: h === s.hat ? s.hatColor : undefined }), k = W / 9.6 * .9; q.scale.setScalar(k); q.position.y = (Q / 2 - HH * k + .5) * P16; hats.add(q); }; wearHat(s.hat);
  body.add(head); root.scale.setScalar(1.1); return { root, height: (L + bh + neck + Q * .8) * 1.1 * P16, face: { at: head, body, up: 0, half: Q / 2 * P16 }, wearHat, pose(j, mood, blink, T) {
    const up = j.pose === 'sit' || j.pose === 'cheer', paw = j.pose === 'wave' || j.pose === 'point'; legs.forEach((l, i) => { l.rotation.x = j.moving ? Math.sin((j.gait || 0) + ([0, 3].includes(i) ? 0 : Math.PI)) * .8 : paw && i === 0 ? j.armR[0] * .5 : up && i > 1 ? -1.2 : up ? .3 : 0; });
    body.position.set(0, (j.y > 0 ? j.y : 0) - (up ? .1 : 0), j.z || 0); body.rotation.set(...(j.root || [0, 0, 0])); if (j.pose === 'bow') { body.rotation.x *= .5; j.head = [-body.rotation.x * 1.1, 0, 0]; } if (up) body.rotation.x -= .32; head.rotation.set((j.graze ? .9 : (j.head?.[0] || 0) * .8) + (up ? .32 : 0), (j.head?.[1] || 0) * .8, Math.sin(T * 1.1) * .05); if (tail) tail.rotation.y = Math.sin(T * (mood === 'happy' ? 17 : mood === 'sad' ? 1.5 : 6)) * .5; front.material = petFace(s, mood || 'neutral', !!blink);
  }, holdItem(name, size = 1) { const k = name + '|' + size; if (jaw.userData.name === k) return; jaw.clear(); jaw.userData.name = k; if (name) { const m = itemMesh(name); m.scale.multiplyScalar(.42 * size); jaw.add(m); } } };
}
