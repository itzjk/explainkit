// The people of two more looks, filmed with the camera, the physics and the captions of "wild".
// "stick": flat cartoon people with a round white head and an ink line, inside a painted 3D place.
// "toy": everybody is smooth plastic, with a face printed on the front of the head. Their world is drawn in blocks-smooth.js.
const stick = () => EPISODE?.look === 'stick', toy = () => EPISODE?.look === 'toy', smooth = () => stick() || toy();

// ---------- stick ----------
const BLACK = '#121015';
const PALE = { zombie: '#c4e09a', robot: '#c3d0dc', raccoon: '#c9ced6', skeleton: '#f1f2ec' };
const SHARP = 2; // pixels of the sheet for each pixel of the other cartoon look: these people are seen from very close
const line = (g, w, c, pts, close) => { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); pts.forEach((p, i) => (i ? (p.length > 2 ? g.quadraticCurveTo(...p) : g.lineTo(...p)) : g.moveTo(...p))); if (close) g.closePath(); g.stroke(); };
// a black mitten: a round palm and three short fingers that point where the arm points
function mitten(g, [x, y], turn, size = 1) { g.save(); g.translate(x, y); g.rotate(turn); g.scale(size, size); g.fillStyle = BLACK; g.beginPath(); g.arc(0, 0, 21, 0, 7); g.fill(); for (const a of [-.62, 0, .62]) { g.beginPath(); g.ellipse(Math.cos(a) * 21, Math.sin(a) * 21, 14, 9.5, a, 0, 7); g.fill(); } g.restore(); }
// a star of light on something precious
function glint(g, x, y, r) { if (r < 2) return; g.fillStyle = '#ffffff'; g.beginPath(); for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4, k = i % 2 ? r * .16 : r; g.lineTo(x + Math.sin(a) * k * (i % 4 ? .72 : 1), y - Math.cos(a) * k); } g.closePath(); g.fill(); }
// same joints and same size of sheet as figure(): only the drawing changes. Returns where the free hand is.
function stickFigure(g, s, j, mood, blink, fx, back, T, held) {
  g.setTransform(SHARP, 0, 0, SHARP, 0, 0); g.clearRect(0, 0, CW, CH); g.save(); g.translate(...FOOT); g.lineCap = g.lineJoin = 'round';
  const dir = fx > .3 ? 1 : fx < -.3 ? -1 : 0, run = !!j.fast;
  const breath = Math.sin(T * 2.4) * 3, lean = (j.root?.[0] || 0) * (dir || .3), hip = -172, chest = -312 + breath, H0 = -478 + breath, crouch = (j.torso?.[0] || 0) * 60, W = 20, sit = j.legR[0] < -1.2 && j.legL[0] < -1.2, item = held?.name, big = held?.size || 1, carry = item && j.both; // something big is carried with both hands, also when running
  if (run) { // speed: three lines and a puff of dust behind the feet
    const d = dir || 1, k = (T * 3.4) % 1; for (const [x, y, w] of [[-170, -58, 120], [-196, -34, 96], [-160, -12, 76]]) line(g, 5, BLACK, [[d * x, y], [d * (x - w * (.7 + .3 * k)), y]]);
    g.save(); g.translate(d * (-190 - 40 * k), -44 - 26 * k); g.scale(.6 + .5 * k, .6 + .5 * k); g.globalAlpha = 1 - k * .7; for (const pass of [1, 0]) for (const [x, y, r] of [[-24, 8, 24], [22, 10, 22], [0, -18, 25]]) { g.fillStyle = pass ? BLACK : '#ffffff'; g.beginPath(); g.arc(x, y, r + (pass ? 6 : 0), 0, 7); g.fill(); } g.restore();
  }
  for (const [q, side] of [[j.legL, 1], [j.legR, -1]]) {
    const a = [side * 34, hip + 8], sw = Math.sin(q[0]), reach = run ? 196 : 128, foot = sit ? [side * 66 + dir * 90, -18] : dir || run ? [side * 16 - sw * reach * (dir || side), -15 - Math.max(0, sw) * (run ? 84 : 20) - Math.max(0, -sw) * (run ? 26 : 34)] : [side * 46 + Math.sin(q[2] || 0) * 60, -15 - Math.abs(sw) * 52], toe = dir || side, tilt = (run || dir ? -sw * .5 : 0) * toe;
    const knee = sit ? [side * 96 + dir * 60, hip - 6] : elbow(a, foot, run ? 104 : 86, dir ? dir : side * .6); line(g, W, BLACK, [a, [...knee, ...foot]]); g.fillStyle = BLACK; g.beginPath(); g.ellipse(foot[0] + toe * 17, foot[1] - 1, 38, 17, tilt, 0, 7); g.fill();
  }
  g.save(); g.translate(0, crouch); g.rotate(lean * .5);
  const wide = carry ? Math.min(212, 34 + 82 * big) : 0, both = { R: [j.armR, -1], L: [j.armL, 1] }, over = q => carry || (-q[0] > 1.3 && (-q[0] <= 2.2 || Math.abs(q[1]) > .25)), hands = {}, far = dir >= 0 ? 'L' : 'R'; // an arm that goes straight up passes behind the head, never across the face
  const handOf = (q, side) => { if (carry) return [side * wide + fx * 22, chest + 78]; const up = -q[0], a = [side * 62, chest + 30]; if (Math.abs(q[1]) > .25 && up > 1.3) return [side * (up > 2.2 ? 66 : 44) + fx * 40, up > 2.2 ? H0 + 6 : H0 + 128]; if (up > 2.2) return [side * (206 + Math.abs(q[2] || 0) * 40) + fx * 22, H0 - 30 + (2.75 - up) * 190]; const d = dir || side, th = Math.max(-.7, Math.min(3.05, up)), out = Math.abs(q[2] || 0) * 150; return [a[0] + Math.sin(th) * 166 * d + side * (out + (th < .4 ? 40 : 0)), a[1] + Math.cos(th) * 160]; };
  const arm = (q, side) => { const a = [side * 60, chest + 30], b = handOf(q, side), k = elbow(a, b, 90, side * (b[1] < a[1] ? -1 : 1) * (dir ? dir * side : 1)); line(g, W, BLACK, [a, [...k, ...b]]); mitten(g, b, carry ? (side > 0 ? Math.PI * .93 : .2) : Math.atan2(b[1] - k[1], b[0] - k[0])); return b; };
  for (const k of ['R', 'L']) if (!over(both[k][0]) && (dir ? k === far : false)) hands[k] = arm(...both[k]);
  // a small body: the head is the actor
  const trunk = p => { p.moveTo(-56, chest); p.quadraticCurveTo(0, chest - 30, 56, chest); p.quadraticCurveTo(90, hip - 40, 76, hip + 16); p.quadraticCurveTo(0, hip + 36, -76, hip + 16); p.quadraticCurveTo(-90, hip - 40, -56, chest); };
  if (s.wear === 'barrel') for (const x of [-1, 1]) line(g, 13, BLACK, [[x * 40, chest + 12], [x * 30, chest - 24]]); shape(g, trunk, s.shirt, { line: 9, shade: 0 }); g.save(); g.beginPath(); trunk(g); g.clip();
  if (s.stripes) for (let y = chest + 12; y < hip + 40; y += 38) line(g, 18, s.stripes, [[-110, y], [0, y + 22, 110, y]]);
  else { g.fillStyle = s.pants; g.fillRect(-120, hip - 4, 240, 80); if (s.stripe) { g.fillStyle = s.stripe; for (let x = -100; x < 110; x += 44) g.fillRect(x, hip - 4, 22, 80); } }
  if (s.wear === 'barrel') { g.fillStyle = '#c98a4a'; g.fillRect(-140, chest - 40, 280, 260); for (let x = -90; x < 100; x += 36) line(g, 5, '#7a4d22', [[x, chest - 30], [x * 1.12, hip - 60, x, hip + 60]]); for (const y of [chest + 34, hip - 14]) line(g, 17, '#6b7280', [[-120, y], [0, y + 24, 120, y]]); }
  else if (s.badge) { g.fillStyle = '#15171f'; g.fillRect(-120, hip - 16, 240, 22); if (!back) { g.fillStyle = '#ffcf33'; g.fillRect(-16 + fx * 34, hip - 18, 32, 26); g.beginPath(); g.arc(34 + fx * 30, chest + 50, 13, 0, 7); g.fill(); line(g, 13, '#15171f', [[fx * 40, chest], [fx * 40, chest + 62]]); } }
  else if (s.hood) { g.fillStyle = tone2hex(s.shirt, -.16); g.beginPath(); g.roundRect(-44 + fx * 30, hip - 56, 88, 42, 14); if (!back) { g.fill(); for (const x of [-20, 20]) line(g, 8, '#ffffff', [[x + fx * 34, chest + 8], [x + fx * 34, chest + 52]]); } }
  else if (!back && !s.stripes) { g.fillStyle = 'rgba(255,255,255,.85)'; for (const y of [chest + 34, chest + 74]) { g.beginPath(); g.arc(fx * 34, y, 6, 0, 7); g.fill(); } }
  g.restore(); g.beginPath(); trunk(g); g.strokeStyle = BLACK; g.lineWidth = 9; g.stroke();
  for (const k of ['R', 'L']) if (!hands[k] && !over(both[k][0])) hands[k] = arm(...both[k]);
  g.save(); g.translate(fx * 12, H0 + (j.head?.[0] || 0) * 26); g.rotate((j.head?.[2] || 0) + lean * .35); stickHead(g, j.talk ? { ...s, talk: true } : s, mood, blink, fx + Math.sin(j.head?.[1] || 0) * .55, back, T); g.restore();
  const show = (x, y, size) => { if (!item || back) return; g.drawImage(inkSprite(item), x - size / 2, y - size / 2, size, size); if (/^(diamond|emerald|gold|coin|redgem|key|heart|potion)$/.test(item)) for (const [a, b, r, k] of [[-.36, -.2, .17, 0], [.37, -.24, .13, 2.1], [.24, .22, .1, 4.2]]) glint(g, x + a * size, y + b * size, r * size * (.55 + .45 * Math.sin(T * 5 + k))); }; if (carry) show(fx * 22, chest + 72, 176 * big);
  for (const k of ['R', 'L']) if (!hands[k]) hands[k] = arm(...both[k]);
  const onFace = q => Math.abs(q[1]) > .25 && -q[0] > 1.3, h = onFace(j.armR) ? !onFace(j.armL) && hands.L : hands.R || [0, 0]; // a hand on the face passes what it holds to the other
  if (item && !carry && h) { show(h[0], h[1] - 30 * big, 150 * big); mitten(g, h, -Math.PI / 2, .82); }
  g.restore(); g.restore(); return !h ? null : [h[0] / PX, -(h[1] + crouch) / PX];
}
function stickHead(g, s, mood, blink, fx, back, T) {
  fx = Math.max(-1, Math.min(1, fx)); const R = 164, x = fx * 54, scared = mood === 'scared', shocked = mood === 'shocked', wide = scared || shocked, skin = PALE[s.base] || '#ffffff', hair = s.hair || '#2a2230', w = 11;
  const dome = (y, up = 1) => p => { const k = Math.sqrt(1 - (y / R) ** 2) * R + 6; p.moveTo(-k, y); p.bezierCurveTo(-R - 16, -R * 1.24 * up, R + 16, -R * 1.24 * up, k, y); p.quadraticCurveTo(0, y - 26, -k, y); };
  if (s.bun) shape(g, oval(0, -R - 26, 60, 50), hair, { line: w }); if (s.long) shape(g, round(-R - 18, -110, R * 2 + 36, 330, 110), hair, { line: w }); if (s.ears === 'round') for (const d of [-1, 1]) shape(g, oval(d * 112 - fx * 14, -128, 46, 46), s.dark, { line: w });
  if (s.suit) for (const [d, r] of [[-46, 34], [0, 46], [46, 34]]) shape(g, oval(d, -R - 14, r * .8, r * 1.2), '#e8302a', { shade: 0, line: w }); if (s.pack) shape(g, oval(0, 0, R + 34, R + 34), '#dfe9f2', { shade: .08, line: w });
  if (s.spikes) shape(g, p => { const n = 9, at = (a, r) => [Math.cos(a) * r, Math.sin(a) * r]; p.moveTo(...at(Math.PI * 1.02, R - 6)); for (let i = 0; i < n; i++) { const a = Math.PI * (1.1 + .8 * i / (n - 1)); p.lineTo(...at(a - .09, R + (i % 2 ? 56 : 84))); p.lineTo(...at(a + Math.PI * .05, R + 8)); } p.lineTo(...at(Math.PI * 1.98, R - 6)); p.closePath(); }, hair, { line: w, shade: 0 });
  shape(g, s.face === 'robot' ? round(-R + 8, -R + 14, R * 2 - 16, R * 2 - 28, 46) : oval(0, 0, R, R - 5), skin, { line: w, shade: .045 });
  const hat = () => {
    const c = s.hatColor, o = { line: w, shade: .12 };
    if (s.hat === 'beanie') { const k = c || '#33333c', dk = tone2hex(k, -.62); shape(g, dome(-58, 1.16), k, o); for (let i = -2; i <= 2; i++) line(g, 6, dk, [[i * 46, -112], [i * 50 + 6, -160, i * 34, -196 + Math.abs(i) * 14]]); shape(g, p => { p.moveTo(-R - 2, -44); p.quadraticCurveTo(-R - 14, -86, -R + 12, -104); p.quadraticCurveTo(0, -164, R - 12, -104); p.quadraticCurveTo(R + 14, -86, R + 2, -44); p.quadraticCurveTo(0, -112, -R - 2, -44); }, tone2hex(k, .05), { line: w, shade: 0 }); for (let i = -4; i <= 4; i++) line(g, 6, dk, [[i * 33, -128 + i * i * 2.6], [i * 35, -88 + i * i * 2.2]]); }
    else if (s.hat === 'cap') { const k = c || '#c8413b'; shape(g, p => { p.moveTo(-R + 4, -76); p.bezierCurveTo(-R - 12, -232, R + 12, -232, R - 4, -76); p.quadraticCurveTo(0, -122, -R + 4, -76); }, k, o); if (!back) { shape(g, p => { p.moveTo(-126 + x, -84); p.quadraticCurveTo(x, -136, 126 + x, -84); p.quadraticCurveTo(118 + x, -44, x * 1.1, -64); p.quadraticCurveTo(-118 + x, -44, -126 + x, -84); }, tone2hex(k, -.32), { line: w, shade: 0 }); if (s.badge) shape(g, p => { p.moveTo(x - 22, -166); p.lineTo(x, -176); p.lineTo(x + 22, -166); p.quadraticCurveTo(x + 22, -132, x, -122); p.quadraticCurveTo(x - 22, -132, x - 22, -166); }, '#ffcf33', { line: 5, shade: 0 }); } }
    else if (s.hat === 'straw') { shape(g, oval(0, -76, R + 86, 38), c || '#e9c25a', o); shape(g, p => { p.moveTo(-104, -82); p.bezierCurveTo(-100, -240, 100, -240, 104, -82); p.quadraticCurveTo(0, -56, -104, -82); }, c || '#e9c25a', o); }
    else if (s.hat === 'crown') shape(g, p => { p.moveTo(-112, -100); p.lineTo(-128, -218); p.lineTo(-62, -168); p.lineTo(0, -240); p.lineTo(62, -168); p.lineTo(128, -218); p.lineTo(112, -100); p.quadraticCurveTo(0, -140, -112, -100); }, '#ffcf33', o);
    else if (s.hat === 'chef') { shape(g, p => { p.moveTo(-104, -112); p.bezierCurveTo(-210, -150, -190, -290, -84, -262); p.bezierCurveTo(-60, -330, 60, -330, 84, -262); p.bezierCurveTo(190, -290, 210, -150, 104, -112); p.closePath(); }, '#ffffff', o); shape(g, round(-112, -138, 224, 56, 14), '#ffffff', o); }
    else if (s.hat === 'tophat') { const k = c || '#33333c'; shape(g, round(-92, -300, 184, 200, 16), k, o); shape(g, round(-94, -150, 188, 40, 4), '#c8413b', { line: 7, shade: 0 }); shape(g, oval(0, -104, R - 4, 24), k, o); }
    else if (s.hat === 'antenna') { line(g, 12, BLACK, [[0, -R + 16], [0, -R - 54]]); shape(g, oval(0, -R - 66, 22, 22), '#ff5a5f', o); }
    else if (s.hat === 'helmet') { const k = c || '#ffc93f'; shape(g, dome(-70, 1.12), k, o); shape(g, round(-22 + x * .6, -204, 44, 100, 20), tone2hex(k, -.12), { line: 7, shade: 0 }); shape(g, p => { p.moveTo(-R - 16, -66); p.quadraticCurveTo(x, -140, R + 16, -66); p.quadraticCurveTo(R + 14, -34, R - 6, -46); p.quadraticCurveTo(x, -104, -R + 6, -46); p.quadraticCurveTo(-R - 14, -34, -R - 16, -66); }, tone2hex(k, -.18), { line: w, shade: 0 }); }
    else if (s.hat === 'plume') { shape(g, dome(-30, 1.06), '#aeb8c2', o); shape(g, p => { p.moveTo(0, -172); p.quadraticCurveTo(-30, -290, -150, -250); p.quadraticCurveTo(-70, -214, 0, -172); }, '#e8302a', { shade: 0, line: w }); }
    else if (s.spikes) shape(g, p => { p.moveTo(-R + 2, -36); p.lineTo(-R + 10, -110); p.quadraticCurveTo(0, -R - 70, R - 10, -110); p.lineTo(R - 2, -36); p.lineTo(108, -78); p.lineTo(84, -42); p.lineTo(42, -92); p.lineTo(6, -40); p.lineTo(-34, -92); p.lineTo(-74, -42); p.lineTo(-108, -80); p.closePath(); }, hair, { line: w, shade: 0 });
    else if (!s.face && !s.pack && s.base !== 'stickman') shape(g, p => { p.moveTo(-R + 6, -58); p.bezierCurveTo(-R - 2, -212, R + 2, -212, R - 6, -58); p.quadraticCurveTo(80, -126, 24, -96); p.quadraticCurveTo(-60, -142, -R + 6, -58); }, hair, o);
    if (s.pack) { g.fillStyle = 'rgba(160,215,255,.22)'; g.beginPath(); g.arc(0, 0, R + 26, 0, 7); g.fill(); g.fillStyle = 'rgba(255,255,255,.7)'; g.beginPath(); g.ellipse(-96, -96, 40, 18, -.7, 0, 7); g.fill(); }
    if (wide) for (const [a, k] of [[-1.12, 1], [-.82, 1.15], [-.52, .85]]) { g.save(); g.rotate(a); shape(g, p => { p.moveTo(R + 34, -5); p.lineTo(R + 34 + 74 * k, -19); p.lineTo(R + 34 + 74 * k, 19); p.closePath(); }, '#ffd21f', { line: 6, shade: 0 }); g.restore(); }
  };
  if (back) return hat(); if (s.beard) shape(g, p => { p.moveTo(-R + 6, 24); p.bezierCurveTo(-R, 180, R, 180, R - 6, 24); p.quadraticCurveTo(90, 66, x + 50, 52); p.quadraticCurveTo(x, 34, x - 50, 52); p.quadraticCurveTo(-90, 66, -R + 6, 24); }, hair, { shade: 0, line: w });
  // the face is almost nothing: two dots and a line. It is the brows, the mouth and the sweat that act
  const ey = 6, gap = 50; for (const d of [-1, 1]) {
    const ex = d * gap + x; if (s.face === 'raccoon') { g.fillStyle = '#4a4d57'; g.beginPath(); g.ellipse(ex + d * 6, ey, 50, 38, d * .4, 0, 7); g.fill(); } if (s.face === 'skull') { g.fillStyle = BLACK; g.beginPath(); g.ellipse(ex, ey, 34, 40, 0, 0, 7); g.fill(); continue; }
    if (blink || mood === 'asleep' || (mood === 'peek' && d < 0)) line(g, 9, BLACK, [[ex - 18, ey], [ex, ey + 12, ex + 18, ey]]);
    else if (shocked || s.face === 'raccoon') { shape(g, oval(ex, ey - 8, 35, shocked ? 45 : 32), '#ffffff', { line: 7, shade: 0 }); g.fillStyle = BLACK; g.beginPath(); g.arc(ex + fx * 12, ey - 6, 9, 0, 7); g.fill(); }
    else if (mood === 'happy' && Math.sin(T * 1.3) > .1) line(g, 10, BLACK, [[ex - 20, ey + 8], [ex, ey - 28, ex + 20, ey + 8]]);
    else { g.fillStyle = BLACK; g.beginPath(); g.ellipse(ex + fx * 5 + (scared ? Math.sin(T * 23) * 1.6 : 0), ey, 13, mood === 'smug' ? 8 : 17, 0, 0, 7); g.fill(); }
    const t = { angry: 22, sad: -17, scared: -15, shocked: -5, smug: d > 0 ? -16 : 8 }[mood]; if (t != null) { const by = ey - (shocked ? 78 : 44); line(g, 10, BLACK, [[ex - d * 27, by + t], [ex + d * 27, by - t * .7]]); }
    if (mood === 'sad') { const f = (T * .9 + (d > 0 ? .5 : 0)) % 1; shape(g, oval(ex + d * 10, ey + 38 + f * 74, 10, 15), '#7fd0ff', { line: 5, shade: 0 }); }
  }
  // sweat: drops that hang on the sides of the head and slide down
  if (scared) for (const [a, b, k] of fx > .4 ? [[-118, -22, 0], [-96, 46, .4]] : fx < -.4 ? [[118, -22, 0], [96, 46, .4]] : [[-126, -18, 0], [-108, 48, .4], [128, -30, .7]]) { const f = (T * .55 + k) % 1; g.save(); g.translate(a, b + f * 26); shape(g, p => { p.moveTo(0, -25); p.bezierCurveTo(17, 4, 13, 19, 0, 19); p.bezierCurveTo(-13, 19, -17, 4, 0, -25); }, '#8fd6f7', { line: 5, shade: 0 }); g.restore(); }
  if (s.glasses) { for (const d of [-1, 1]) { g.beginPath(); g.arc(d * gap + x, ey, 42, 0, 7); g.strokeStyle = BLACK; g.lineWidth = 9; g.stroke(); } line(g, 9, BLACK, [[x - 9, ey], [x + 9, ey]]); }
  const mx = x * 1.15, my = 74, open = (path, tongue) => { shape(g, path, '#8a2531', { line: 7, shade: 0 }); if (tongue) { g.save(); g.beginPath(); path(g); g.clip(); g.fillStyle = '#ff8a8a'; g.beginPath(); g.ellipse(...tongue, 0, 0, 7); g.fill(); g.restore(); } };
  if (s.suit) shape(g, p => { p.moveTo(mx - 46, 34); p.quadraticCurveTo(mx, 8, mx + 46, 34); p.quadraticCurveTo(mx + 20, 66, mx, 82); p.quadraticCurveTo(mx - 20, 66, mx - 46, 34); }, '#f59a23', { line: 7 });
  else if (s.face === 'skull') for (let i = -3; i <= 3; i++) line(g, 9, BLACK, [[i * 17 + mx, my - 6], [i * 17 + mx, my + 22]]);
  else if (mood === 'blow') { for (const d of [-1, 1]) { shape(g, oval(mx + d * 58, my + 2, 40, 34), '#ffb3ad', { line: 6, shade: 0 }); line(g, 7, BLACK, [[mx + d * 26, my + 50], [mx + d * 44, my + 66]]); } open(oval(mx, my + 8, 15, 18), null); } else if (s.talk) open(oval(mx, my + 8, 26, 24), [mx, my + 24, 18, 9]);
  else if (scared) open(oval(mx, my + 2, 17, 20 + 3 * Math.sin(T * 26)), [mx, my + 12, 13, 9]); else if (shocked) open(oval(mx, my + 20, 34, 46), [mx, my + 50, 26, 18]);
  else if (mood === 'happy') open(p => { p.moveTo(mx - 50, my - 12); p.quadraticCurveTo(mx, my + 2, mx + 50, my - 12); p.quadraticCurveTo(mx + 34, my + 50, mx, my + 50); p.quadraticCurveTo(mx - 34, my + 50, mx - 50, my - 12); }, [mx, my + 46, 30, 18]);
  else if (mood === 'angry') open(p => { p.moveTo(mx - 38, my + 32); p.quadraticCurveTo(mx, my - 26, mx + 38, my + 32); p.quadraticCurveTo(mx, my + 20, mx - 38, my + 32); }, null);
  else if (mood === 'sad') line(g, 10, BLACK, [[mx - 30, my + 16], [mx, my - 16, mx + 30, my + 16]]); else if (mood === 'smug') line(g, 10, BLACK, [[mx - 24, my + 4], [mx + 18, my + 14, mx + 40, my - 16]]); else line(g, 10, BLACK, [[mx - 20, my], [mx, my + 11, mx + 20, my]]);
  if (s.mustache) shape(g, p => { const y = my - 22; p.moveTo(mx, y - 12); p.bezierCurveTo(mx + 34, y - 26, mx + 62, y - 2, mx + 84, y - 10); p.bezierCurveTo(mx + 78, y + 24, mx + 24, y + 26, mx, y + 6); p.bezierCurveTo(mx - 24, y + 26, mx - 78, y + 24, mx - 84, y - 10); p.bezierCurveTo(mx - 62, y - 2, mx - 34, y - 26, mx, y - 12); }, hair, { line: 5, shade: 0 });
  hat();
}

// ---------- toy ----------
const toyPart = (w, h, d, color, at = [0, 0, 0], r = 1) => { const m = new THREE.Mesh(softBox(w, h, d, r), oneColor(color)); m.position.set(...at.map(v => v * P16)); m.castShadow = m.receiveShadow = true; return m; };
const solid = (geo, color, at = [0, 0, 0]) => { const m = new THREE.Mesh(geo, oneColor(color)); m.position.set(...at.map(v => v * P16)); m.castShadow = m.receiveShadow = true; return m; };
const lathe = (pts, from = 0, len = Math.PI * 2, n = 32) => new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(p[0] * P16, p[1] * P16)), n, from, len);
const HR = 4.6, HH = 8.2; // the head: a can with soft edges
const can = (r, h, b = 1.9) => { const p = [[0, 0]], q = 6; for (let i = 0; i <= q; i++) { const a = i / q * Math.PI / 2; p.push([r - b + Math.sin(a) * b, b - Math.cos(a) * b]); } for (let i = 0; i <= q; i++) { const a = i / q * Math.PI / 2; p.push([r - b + Math.cos(a) * b, h - b + Math.sin(a) * b]); } p.push([0, h]); return p; };
const toyFaces = new Map(), FACE = [1024, 832], SPREAD = 1.14; // half of the angle that the face takes around the head
function toyFace(s, mood, blink) { // big, simple and readable from far away: ovals for eyes and a mouth that can take half of the face
  const key = JSON.stringify([s.skin || s.fur, s.dark, s.hair, s.brow, s.beard, s.glasses, s.mustache, s.base === 'stickman', s.face, mood, blink, !!s.talk]); if (toyFaces.has(key)) return toyFaces.get(key);
  const g = newCanvas(...FACE).getContext('2d'), k = '#1d1a22', wide = mood === 'shocked', brow = s.brow || (s.hair ? tone2hex(s.hair, -.74) : k), ey = 352, gap = 168; g.lineCap = g.lineJoin = 'round'; g.translate(FACE[0] / 2, 0);
  const oval2 = (c, x, y, a, b, t = 0) => { g.fillStyle = c; g.beginPath(); g.ellipse(x, y, a, b, t, 0, 7); g.fill(); };
  const done = () => { const t = new THREE.CanvasTexture(g.canvas); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; const m = plasticMat({ map: t, transparent: true, alphaTest: .04, shininess: 30 }); toyFaces.set(key, m); return m; };
  if (s.face === 'visor') { g.fillStyle = '#f2a81f'; g.beginPath(); g.roundRect(-330, 170, 660, 470, 190); g.fill(); oval2('rgba(255,255,255,.75)', -150, 290, 110, 46, -.5); return done(); }
  if (s.face === 'raccoon') for (const d of [-1, 1]) oval2(s.dark, d * (gap + 30), ey + 10, 170, 130, d * .3); if (s.face === 'robot') { g.fillStyle = '#1b232b'; g.beginPath(); g.roundRect(-340, 170, 680, 300, 90); g.fill(); }
  if (s.beard) { g.fillStyle = s.hair; g.beginPath(); g.moveTo(-512, 420); g.bezierCurveTo(-420, 470, -300, 470, -210, 452); g.quadraticCurveTo(0, 400, 210, 452); g.bezierCurveTo(300, 470, 420, 470, 512, 420); g.lineTo(512, 832); g.lineTo(-512, 832); g.fill(); g.fillStyle = s.skin; g.beginPath(); g.ellipse(0, 606, 214, 128, 0, 0, 7); g.fill(); }
  for (const d of [-1, 1]) {
    const x = d * gap;
    if (blink || mood === 'asleep' || (mood === 'peek' && d < 0)) line(g, 22, k, [[x - 62, ey], [x, ey + 40, x + 62, ey]]); else if (wide) { oval2(k, x, ey, 104, 122); oval2('#ffffff', x, ey, 86, 104); oval2(k, x - d * 10, ey + 8, 34, 38); oval2('#ffffff', x - d * 10 - 10, ey - 6, 12, 13); }
    else if (s.face === 'robot') oval2(mood === 'angry' ? '#ff5a3a' : '#5ff0ff', x, ey, 60, 74);
    else { oval2(s.face === 'raccoon' ? '#ffffff' : k, x, ey, s.face === 'raccoon' ? 66 : 60, 98); if (s.face === 'raccoon') oval2(k, x, ey + 8, 44, 70); oval2('#ffffff', x - 16, ey - 44, 20, 30); oval2('rgba(255,255,255,.35)', x + 14, ey + 48, 16, 20); if (mood === 'ashamed') { g.fillStyle = s.skin || s.fur; g.fillRect(x - 80, ey - 110, 160, 122); line(g, 18, k, [[x - 66, ey + 6 + (d < 0 ? 12 : -6)], [x, ey + 18, x + 66, ey + 6 + (d > 0 ? 12 : -6)]]); } if (mood === 'smug' || mood === 'angry') { g.fillStyle = s.skin || s.fur; g.beginPath(); if (mood === 'smug') g.rect(x - 80, ey - 110, 160, 92); else { g.moveTo(x - d * 90, ey - 130); g.lineTo(x + d * 90, ey - 130); g.lineTo(x + d * 90, ey - 78); g.lineTo(x - d * 90, ey - 10); } g.fill(); line(g, 16, k, mood === 'smug' ? [[x - 64, ey - 18], [x + 64, ey - 18]] : [[x - d * 64, ey - 22], [x + d * 64, ey - 70]]); } }
    const by = ey - (wide ? 164 : 132), t = { angry: 62, sad: -44, ashamed: -50, scared: -48, shocked: -10, blow: -34, smug: d > 0 ? -30 : 24 }[mood] || 0; line(g, 36, brow, [[x - d * 82, by + t], [x + d * 6, by - 34 - (mood === 'angry' ? -40 : 0), x + d * 84, by - t * .35 + 8]]); if (mood === 'sad') { oval2('#59bfff', x + d * 34, ey + 142, 24, 40); oval2('#c9efff', x + d * 28, ey + 134, 8, 13); }
  }
  if (s.glasses) { for (const d of [-1, 1]) { g.beginPath(); g.arc(d * gap, ey, 136, 0, 7); g.strokeStyle = k; g.lineWidth = 22; g.stroke(); } line(g, 22, k, [[-34, ey], [34, ey]]); }
  // an open mouth: dark, with the upper teeth and the tongue
  const mouth = (path, teeth, tongue) => { g.beginPath(); path(); g.closePath(); g.fillStyle = '#4d0f1a'; g.fill(); g.save(); g.clip(); if (teeth) { g.fillStyle = '#ffffff'; g.fillRect(-300, teeth[0], 600, teeth[1]); } if (tongue) oval2('#ff6d7f', 0, ...tongue); g.restore(); g.beginPath(); path(); g.closePath(); g.strokeStyle = k; g.lineWidth = 20; g.stroke(); };
  if (mood === 'blow') { for (const d of [-1, 1]) { oval2('rgba(240,84,84,.55)', d * 268, 560, 128, 112); line(g, 14, 'rgba(120,40,40,.45)', [[d * 172, 500], [d * 140, 566, d * 176, 636]]); line(g, 13, k, [[d * 92, 690], [d * 150, 730]]); } mouth(() => g.ellipse(0, 604, 58, 66, 0, 0, 7), null, null); }
  else if (s.talk) mouth(() => { g.moveTo(-128, 520); g.bezierCurveTo(-50, 500, 50, 500, 128, 520); g.bezierCurveTo(150, 720, -150, 720, -128, 520); }, [480, 66], [706, 84, 52]);
  else if (mood === 'scared') mouth(() => { g.moveTo(-150, 470); g.bezierCurveTo(-60, 500, 60, 500, 150, 470); g.bezierCurveTo(214, 470, 224, 740, 176, 762); g.bezierCurveTo(90, 790, -90, 790, -176, 762); g.bezierCurveTo(-224, 740, -214, 470, -150, 470); }, [440, 104], [786, 140, 84]);
  else if (wide) mouth(() => g.ellipse(0, 626, 92, 124, 0, 0, 7), [480, 60], [730, 70, 50]); else if (mood === 'happy') mouth(() => { g.moveTo(-178, 500); g.bezierCurveTo(-60, 530, 60, 530, 178, 500); g.bezierCurveTo(176, 760, -176, 760, -178, 500); }, [480, 84], [736, 100, 66]);
  else if (mood === 'angry') { mouth(() => { g.moveTo(-140, 560); g.quadraticCurveTo(0, 520, 140, 560); g.quadraticCurveTo(164, 660, 130, 676); g.quadraticCurveTo(0, 640, -130, 676); g.quadraticCurveTo(-164, 660, -140, 560); }, [500, 300], null); for (const x of [-84, -28, 28, 84]) line(g, 9, k, [[x, 540], [x, 664]]); }
  else if (mood === 'sad') line(g, 26, k, [[-104, 662], [0, 540, 104, 662]]); else if (mood === 'ashamed') line(g, 26, k, [[-70, 640], [0, 604, 70, 640]]); else if (mood === 'smug') line(g, 26, k, [[-90, 584], [60, 650, 150, 536]]); else line(g, 26, k, [[-110, 552], [0, 640, 110, 552]]);
  if (s.mustache) { g.fillStyle = s.hair; g.beginPath(); g.moveTo(0, 462); g.bezierCurveTo(90, 420, 190, 480, 270, 450); g.bezierCurveTo(250, 570, 90, 570, 0, 516); g.bezierCurveTo(-90, 570, -250, 570, -270, 450); g.bezierCurveTo(-190, 480, -90, 420, 0, 462); g.fill(); }
  return done();
}
// one lock of hair: a soft horn along a curve, from the head to its tip. Points in pixels, blunt: how round the tip is
function lockOf(a, b, c, w, blunt = 1.7, flat = .62) {
  const N = 9, M = 10, V = p => new THREE.Vector3(...p), q = new THREE.QuadraticBezierCurve3(V(a), V(b), V(c)), pos = [], idx = [], out = new THREE.Vector3(a[0], .001, a[2]).normalize();
  for (let i = 0; i <= N; i++) { const t = i / N, p = q.getPoint(t), d = q.getTangent(t), side = new THREE.Vector3().crossVectors(d, out).normalize(), up = new THREE.Vector3().crossVectors(side, d), r = w * Math.max(.02, 1 - t ** blunt) * (i ? 1 : .8); for (let k = 0; k < M; k++) { const e = k / M * Math.PI * 2, v = p.clone().addScaledVector(side, Math.cos(e) * r).addScaledVector(up, Math.sin(e) * r * flat); pos.push(v.x * P16, v.y * P16, v.z * P16); if (i < N) { const x = i * M + k, y = i * M + (k + 1) % M; idx.push(x, x + M, y, y, x + M, y + M); } } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
const hairs = new Map();
function toyHair(s) { // chunky locks over a cap. Every kind leaves the eyes and the brows free
  const g = new THREE.Group(), c = s.hair, kind = s.spikes ? 'spikes' : s.long ? 'long' : 'short'; if (!hairs.has(kind)) {
    const list = [], ring = (n, from, w, base, mid, tip, sweep = .18, o = {}) => { for (let i = 0; i < n; i++) { const a = from + (Math.PI * 2 - 2 * from) * (n > 1 ? i / (n - 1) : .5), k = 1 + .14 * ((i * 7) % 3 - 1), at = ([r, y], t = 0) => [Math.sin(a + t) * r, HH + y, Math.cos(a + t) * r]; list.push([lockOf(at(base), at(mid, sweep * .4), at([tip[0] * k, tip[1] * (o.level ? 1 : k)], sweep), w, o.blunt, o.flat), i % 2]); } };
    const fringe = (w, all) => { for (const [a, y, t] of all) { const at = (r, h, e) => [Math.sin(e) * r, HH + h, Math.cos(e) * r], up = kind === 'long' ? .1 : .9; list.push([lockOf(at(1.7, up, a), at(HR + 1.5, up, a + t * .4), at(HR + .7, y, a + t), w, 1.8, .55), 0]); } };
    if (kind === 'spikes') { for (let i = 0; i < 6; i++) { const a = i * 1.047 + .3, x = Math.sin(a), z = Math.cos(a); list.push([lockOf([x * 1.2, HH + .5, z * 1.2 - .4], [x * 2.4, HH + 3, z * 2.4 - .8], [x * 4.6 + .7, HH + 4.4, z * 4.2 - 1.6], 2, 1.6), i % 2]); } ring(11, .8, 2.1, [3, .3], [HR + 1.8, 2], [HR + 3.6, 2.3]); ring(10, 1.05, 2, [HR - .7, -1.4], [HR + 2, -1.2], [HR + 3, -2.9], .22); ring(8, 1.3, 1.8, [HR - .6, -3.6], [HR + 1.3, -4], [HR + 1.5, -6.4]); fringe(1.55, [[-.95, -3.8, -.12], [-.62, -2.2, .2], [-.2, -1.7, .26], [.3, -1.8, .22], [.68, -2.3, .16], [1, -4, .06]]); }
    else if (kind === 'long') { ring(11, 1.12, 2.3, [2.2, .9], [HR + 2.4, -.6], [HR + 1.3, -11.6], 0, { blunt: 7, level: true }); fringe(2, [[-.7, -3, -.42], [-.25, -1.9, -.4], [.35, -2, .45], [.75, -3, .4]]); }
    else { ring(9, 1.15, 2.1, [2.6, .8], [HR + 1.5, .2], [HR + .75, -5.2], .1, { blunt: 4, level: true }); fringe(1.8, [[-.8, -2.6, .3], [-.35, -2, .4], [.15, -1.9, .4], [.65, -2.5, .3]]); }
    hairs.set(kind, list);
  }
  g.add(solid(lathe([[HR + .3, HH - 1.7], [HR + .55, HH - .8], [HR + .1, HH + .5], [3, HH + 1.4], [0, HH + 1.6]]), c), solid(lathe([[HR + .05, HH - 6], [HR + .5, HH - 5.6], [HR + .5, HH - 1]], 1.25, Math.PI * 2 - 2.5), c)); for (const [geo, light] of hairs.get(kind)) g.add(solid(geo, light ? tone2hex(c, .06) : c)); if (s.bun) g.add(solid(new THREE.SphereGeometry(2.9 * P16, 20, 16), tone2hex(c, .04), [0, HH + 2.6, -2.8]), solid(new THREE.TorusGeometry(2 * P16, .55 * P16, 10, 22).rotateX(1.1), '#ff5fa8', [0, HH + .9, -2])); return g;
}
// the round top of a hat: from the widest ring up to the middle
const dome = (r, low, high) => Array.from({ length: 10 }, (_, i) => [r * Math.cos(i / 9 * Math.PI / 2), low + (high - low) * Math.sin(i / 9 * Math.PI / 2)]);
function toyHat(s) {
  const g = new THREE.Group(), c = s.hatColor;
  if (s.hat === 'beanie') { const k = c || '#2b2b33'; g.add(solid(lathe([[HR + .5, HH - 2.4], ...dome(HR + .6, HH - .8, HH + 2.9)]), k), solid(lathe([[HR + .3, HH - 2.9], [HR + 1, HH - 2.7], [HR + 1.15, HH - 1.8], [HR + 1, HH - .9], [HR + .3, HH - .7]]), tone2hex(k, .1))); for (let i = 0; i < 22; i++) { const a = i / 22 * 6.283, m = toyPart(.35, 1.9, .3, tone2hex(k, .24), [Math.sin(a) * (HR + 1.13), HH - 1.8, Math.cos(a) * (HR + 1.13)], .15); m.rotation.y = a; g.add(m); } }
  else if (s.hat === 'cap') { const k = c || '#c8413b'; g.add(solid(lathe([[HR + .45, HH - 2.2], ...dome(HR + .6, HH - .8, HH + 2.1)]), k)); const v = solid(new THREE.CylinderGeometry(4.5 * P16, 4.5 * P16, .7 * P16, 28), tone2hex(k, -.18), [0, HH - 1.7, 3.6]); v.scale.z = 1.15; g.add(v); if (s.badge) g.add(solid(new THREE.CylinderGeometry(1.1 * P16, 1.1 * P16, .5 * P16, 6).rotateX(Math.PI / 2), '#ffcf33', [0, HH + .1, HR + .5])); }
  else if (s.hat === 'straw') g.add(solid(lathe([[0, HH - 1.6], [8.6, HH - 1.8], [8.8, HH - 1.4], [8.6, HH - 1.1], [4.9, HH - .8], [4.4, HH + 2.2], [3.4, HH + 2.9], [0, HH + 3]]), c || '#efc95f'), solid(lathe([[4.95, HH - .7], [4.85, HH + .4]]), '#c8413b'));
  else if (s.hat === 'crown') { g.add(solid(lathe([[HR - .4, HH - 1.2], [HR + .5, HH - 1.2], [HR + .8, HH + 1.6], [HR + .2, HH + 1.6], [HR - .4, HH - 1.2]]), '#ffcf33')); for (let i = 0; i < 7; i++) g.add(solid(new THREE.ConeGeometry(1.5 * P16, 2.6 * P16, 4), '#ffcf33', [Math.sin(i * .8976) * 5, HH + 2.6, Math.cos(i * .8976) * 5]), solid(new THREE.SphereGeometry(.5 * P16, 10, 8), '#ff4a5f', [Math.sin(i * .8976) * 5.2, HH + 4, Math.cos(i * .8976) * 5.2])); }
  else if (s.hat === 'helmet') { const k = c || '#ffc93f'; g.add(solid(lathe([[HR + .3, HH - 2.1], [HR + 2, HH - 2.2], [HR + 2.1, HH - 1.7], ...dome(HR + .8, HH - 1.3, HH + 2.9)]), k)); for (const i of [-1.8, 0, 1.8]) g.add(toyPart(.8, 1.2, 7.6 - Math.abs(i), tone2hex(k, -.1), [i, HH + 2.6 - Math.abs(i) * .3, 0], .35)); }
  else if (s.hat === 'chef') { g.add(solid(lathe([[HR + .3, HH - 2.2], [HR + .8, HH - 2.2], [HR + .9, HH + 1.4], [HR + .3, HH + 1.6]]), '#e9edf5')); for (let i = 0; i < 7; i++) g.add(solid(new THREE.SphereGeometry(3 * P16, 18, 14), '#ffffff', [Math.sin(i * .8976) * 3.4, HH + 3.8, Math.cos(i * .8976) * 3.4])); g.add(solid(new THREE.SphereGeometry(4 * P16, 18, 14), '#ffffff', [0, HH + 4.6, 0])); }
  else if (s.hat === 'tophat') { const k = c || '#26262e'; g.add(solid(lathe([[0, HH - 1.7], [7.6, HH - 1.8], [7.9, HH - 1.3], [7.6, HH - .9], [4.9, HH - .8], [4.7, HH + 5.6], [5.2, HH + 6.4], [0, HH + 6.5]]), k), solid(lathe([[4.98, HH - .8], [4.92, HH + .9]]), '#c8413b')); }
  else if (s.hat === 'antenna') g.add(solid(new THREE.CylinderGeometry(.4 * P16, .4 * P16, 3 * P16, 8), '#3c4b59', [0, HH + 1.4, 0]), solid(new THREE.SphereGeometry(1.1 * P16, 12, 10), '#ff5a5f', [0, HH + 3.4, 0])); else if (s.hat === 'plume') g.add(toyPart(1.6, 5, 5, '#e8302a', [0, HH + 1.6, -1]));
  return g;
}
// a barrel worn as clothes: staves, two iron hoops and a pair of straps
function barrel(B) {
  const g = new THREE.Group(), wood = '#b0733a', y0 = -4.6, y1 = B - 1.4, at = y => { const t = (y - y0) / (y1 - y0); return 5.5 + 1.5 * Math.sin(Math.PI * (.12 + t * .8)); }, ys = Array.from({ length: 12 }, (_, i) => y0 + (y1 - y0) * i / 11);
  g.add(solid(lathe([[at(y0) - .9, y0], ...ys.map(y => [at(y), y]), [at(y1) - .9, y1], [at(y1) - 1, y1 - 2.4], [0, y1 - 2.6]], 0, Math.PI * 2, 40), wood)); for (const y of [y0 + 2.2, y1 - 3]) g.add(solid(lathe([[at(y - .8), y - .8], [at(y) + .35, y - .75], [at(y) + .35, y + .75], [at(y + .8), y + .8]], 0, Math.PI * 2, 40), '#59606b'));
  for (let i = 0; i < 14; i++) { const a = (i + .5) / 14 * Math.PI * 2, r = at((y0 + y1) / 2) + .02; for (const [y, h] of [[(y0 + y1) / 2 - .2, 5.6]]) { const m = toyPart(.28, h, .28, '#6e4320', [Math.sin(a) * r, y, Math.cos(a) * r], .1); m.rotation.y = a; g.add(m); } }
  for (const x of [-1, 1]) for (const z of [-1, 1]) { const m = toyPart(1.3, 5.4, .8, '#5a3820', [x * 3.1, B - .7, z * 3.2], .3); m.rotation.x = z * -.75; g.add(m); } return g;
}
function makeToy(s) {
  const root = new THREE.Group(), body = new THREE.Group(), skin = s.base === 'stickman' ? '#fbfbfd' : s.skin || s.fur, L = 9.2, B = 9.4, neck = L + B, dark = tone2hex(s.shirt, -.13);
  const head = new THREE.Group(); head.position.y = neck * P16; head.add(solid(lathe(can(HR, HH)), skin));
  const cover = lathe(can(HR + .05, HH).slice(3, -3), -SPREAD, SPREAD * 2), p = cover.attributes.position, uv = cover.attributes.uv; for (let i = 0; i < p.count; i++) uv.setY(i, p.getY(i) / HH / P16); const face = new THREE.Mesh(cover, toyFace(s, 'neutral', false)); head.add(face);
  const top = new THREE.Group(); head.add(top); let worn = 0; const wearHat = h => {
    if (h === worn) return; worn = h; top.clear(); if (!s.face && s.base !== 'stickman' && s.hair && !['straw', 'cap', 'beanie', 'helmet', 'chef', 'tophat'].includes(h)) top.add(toyHair(s)); else if (s.long) { const m = toyHair(s); m.scale.set(.96, .9, .96); top.add(m); } if (h) top.add(toyHat({ ...s, hat: h, hatColor: h === s.hat ? s.hatColor : undefined }));
  }; wearHat(s.hat);
  if (s.ears === 'round') for (const x of [-3.4, 3.4]) head.add(solid(new THREE.SphereGeometry(1.8 * P16, 16, 12), s.dark, [x, HH + .4, -.4]));
  if (s.suit) { for (const [z, h] of [[2.2, 2.4], [0, 3.6], [-2.2, 2.6]]) head.add(toyPart(1.8, h, 2.4, '#e8302a', [0, HH + h / 2 - .4, z])); head.add(solid(new THREE.ConeGeometry(1.7 * P16, 3.4 * P16, 4).rotateX(Math.PI / 2), '#f59a23', [0, 4, HR + 1.2])); }
  if (s.pack) { const m = new THREE.Mesh(new THREE.SphereGeometry(7 * P16, 24, 18), new THREE.MeshPhongMaterial({ color: '#dff1ff', transparent: true, opacity: .22, shininess: 120 })); m.position.y = 4 * P16; head.add(m); }
  const torso = new THREE.Group(); torso.position.y = L * P16; torso.add(toyPart(9.4, B, 5, s.shirt, [0, B / 2, 0], 1.1));
  if (s.hood) { const ring = solid(new THREE.TorusGeometry(3.7 * P16, 1.15 * P16, 12, 28).rotateX(Math.PI / 2 - .22), s.shirt, [0, B + .15, .1]); ring.scale.z = .82; torso.add(ring, toyPart(6.4, 5, 2.4, s.shirt, [0, B - 1.6, -3.1], 1.1), toyPart(6, 3, .8, dark, [0, 2.5, 2.4], .4)); for (const x of [-1, 1]) torso.add(toyPart(.75, 4.4, .6, dark, [x * 1.5, B - 3.2, 2.75], .3)); }
  if (s.stripes) for (const y of [1.3, 4.1, 6.9]) torso.add(toyPart(9.5, 1.5, 5.1, s.stripes, [0, y, 0], .3)); if (s.badge) torso.add(toyPart(9.55, 1.3, 5.15, '#15171f', [0, .9, 0], .3), toyPart(1.8, 1.7, .6, '#ffcf33', [0, .9, 2.6], .2), toyPart(1.5, 1.7, .5, '#ffcf33', [2.4, 6.6, 2.5], .2)); if (s.pack) torso.add(toyPart(7, 8, 3, '#c9ced4', [0, 5, -3.6]));
  const limb = (w, h, c, tip, th, gap = 0) => { const g = new THREE.Group(); g.add(toyPart(w, h - th, w, c, [0, -(h - th) / 2, 0]), toyPart(w - gap, th + .8, w - gap, tip, [0, -h + th / 2 + .2, 0])); return g; }, arm = x => { const g = limb(4.5, B + .4, s.shirt, s.fur ? s.dark : skin, 2.7, .25); g.children.forEach(m => { m.position.y += 1.7 * P16; }); g.position.set(x * 7.05 * P16, (neck - 1.9) * P16, 0); return g; }, legOf = x => { const g = limb(4.55, L, s.pants, s.shoes, 1.9); g.position.set(x * 2.4 * P16, L * P16, 0); return g; };
  const armR = arm(-1), armL = arm(1), legR = legOf(-1), legL = legOf(1), hold = new THREE.Group(), front = new THREE.Group(); if (s.wear === 'barrel') { torso.add(barrel(B)); for (const [g, x] of [[armR, -1], [armL, 1]]) g.position.x = x * 8.5 * P16; } hold.position.set(0, -7.8 * P16, 1.7 * P16); armR.add(hold); front.position.set(0, (B - 3.4) * P16, 8.4 * P16); torso.add(front);
  body.add(head, torso, armR, armL, legR, legL); root.add(body); root.scale.setScalar(1.13);
  return { root, height: 1.95, wearHat, face: { at: head, body, up: 4 * P16, half: 4.6 * P16 }, pose(j, mood, blink) {
    head.rotation.set(...(j.head || [0, 0, 0])); torso.rotation.set(...(j.torso || [0, 0, 0])); armR.rotation.set(...(j.armR || [0, 0, 0])); armL.rotation.set(...(j.armL || [0, 0, 0])); legR.rotation.set(...(j.legR || [0, 0, 0])); legL.rotation.set(...(j.legL || [0, 0, 0])); body.position.set(0, (j.y || 0) * (j.y < 0 ? .8 : 1), j.z || 0); body.rotation.set(...(j.root || [0, 0, 0]));
    face.material = toyFace(j.talk ? { ...s, talk: true } : s, mood || 'neutral', !!blink); const both = !!j.both; hold.visible = !both; front.visible = both;
  }, holdItem(name, size = 1) {
    const k = name + '|' + size; if (hold.userData.name === k) return; hold.clear(); front.clear(); hold.userData.name = k; if (!name) return; const put = (g, z) => { const m = itemMesh(name), b = blockItem(name); m.scale.multiplyScalar((b ? 1 : .78) * size); m.position.set(0, b ? -.08 : .1, z); if (!b && g === hold) { m.rotation.y = TOOLS.includes(name.split('#')[0]) ? -Math.PI / 2 : -.35; m.position.y = name === 'lantern' ? -.3 * size : .22 * size; } g.add(m); }; put(hold, .2); put(front, .1 * size); front.children[0].position.y = .1 - Math.max(0, size * .42 - .3);
  } };
}
