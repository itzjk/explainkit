// The background: one very fine purple grid that swells into a ball. The ball is where things happen, so the page moves it:
// behind the whole crew, behind the one who works, behind the finished video. Wide squares, like the grid behind the masked man.
const TAU = Math.PI * 2;
const lerp = (a, b, t) => a + (b - a) * t, clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));

export function createGrid(canvas, { still = false } = {}) {
  const g = canvas.getContext('2d', { alpha: true });
  let W = 0, H = 0, dpr = 1;
  // what is drawn now, and where it is going. solid: 0 = a swell in the sheet, 1 = a ball of its own
  const now = { x: 0, y: 0, r: 300, swell: .5, solid: 0, roll: 0, gold: 0, dim: 0, energy: 0 }, to = { ...now }, speed = Object.fromEntries(Object.keys(now).map(k => [k, 0]));
  let ripples = [], placed = false, jumped = true;

  function resize() {
    dpr = Math.min(2, window.devicePixelRatio || 1); W = window.innerWidth; H = window.innerHeight;
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
  }
  resize();

  const ripple = (x, y, { size = 26, speed: v = 620, width = 90, life = 1.5 } = {}) => { if (!still) ripples.push({ x, y, size, v, width, life, t: 0 }); if (ripples.length > 14) ripples.shift(); };
  function aim(next, snap = false) { Object.assign(to, next); if (!placed || snap || still) { for (const k in to) if (Math.abs(to[k] - now[k]) > .002) jumped = true; Object.assign(now, to); for (const k in speed) speed[k] = 0; placed = true; } }

  // one step of time; answers whether anything is still moving
  function step(dt) {
    let moving = ripples.length > 0 || jumped; jumped = false; // a jump (reduced motion) has to be painted too
    for (const k in now) {
      const stiff = k === 'roll' ? 38 : k === 'gold' || k === 'dim' ? 30 : 52, damp = 2 * Math.sqrt(stiff) * (k === 'r' ? .82 : .95), a = (to[k] - now[k]) * stiff - speed[k] * damp;
      speed[k] += a * dt; now[k] += speed[k] * dt; if (Math.abs(to[k] - now[k]) > .002 || Math.abs(speed[k]) > .01) moving = true;
    }
    for (const r of ripples) r.t += dt; ripples = ripples.filter(r => r.t < r.life);
    return moving;
  }

  let wob = 0;
  function bend(px, py) { // a point of the flat sheet -> where it is seen: pushed away from the middle, and less and less towards the edges
    const { x, y, r, swell, solid } = now, dx = px - x, dy = py - y, d = Math.hypot(dx, dy) || .001, u = d / (r * lerp(.6, .95, solid)), k = 1 + swell * lerp(1.15, .5, solid) * Math.exp(-u * u);
    let ox = x + dx * k, oy = y + dy * k;
    for (const q of ripples) { const ax = ox - q.x, ay = oy - q.y, e = Math.hypot(ax, ay) || .001, f = (e - q.v * q.t) / q.width; if (f > -3 && f < 3) { const s = q.size * Math.exp(-f * f) * (1 - q.t / q.life) * Math.sin(f * 1.6 + 1.2); ox += ax / e * s; oy += ay / e * s; } }
    return [ox, oy];
  }

  function sheet() {
    const cell = W < 700 ? 30 : 46, ox = now.x % cell, oy = now.y % cell, stepLen = 16;
    g.beginPath();
    for (let x = ox - cell * 2; x < W + cell * 2; x += cell) for (let y = -20, first = true; y <= H + 20; y += stepLen) { const p = bend(x, y); first ? g.moveTo(p[0], p[1]) : g.lineTo(p[0], p[1]); first = false; }
    for (let y = oy - cell * 2; y < H + cell * 2; y += cell) for (let x = -20, first = true; x <= W + 20; x += stepLen) { const p = bend(x, y); first ? g.moveTo(p[0], p[1]) : g.lineTo(p[0], p[1]); first = false; }
    g.stroke();
  }

  function ball() {
    const { x, y, r, roll, solid, gold, dim } = now, live = 1 - dim * .7;
    g.save(); g.globalAlpha = solid;
    // the light behind it
    const halo = g.createRadialGradient(x, y, r * .7, x, y, r * 1.75); halo.addColorStop(0, `rgba(122,72,255,${.34 * live})`); halo.addColorStop(.45, `rgba(96,48,220,${.12 * live})`); halo.addColorStop(1, 'rgba(80,40,200,0)');
    g.fillStyle = halo; g.beginPath(); g.arc(x, y, r * 1.75, 0, TAU); g.fill();
    // its body: lit from above
    const body = g.createRadialGradient(x - r * .25, y - r * .55, r * .05, x, y, r); body.addColorStop(0, '#2c1a5e'); body.addColorStop(.5, '#150c30'); body.addColorStop(1, '#080512');
    g.fillStyle = body; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill();
    // the grid wrapped around it, turning with the crew
    const n = 11, c = Math.cos(roll), s = Math.sin(roll), at = (u, v) => { const px = u * c - v * s, py = u * s + v * c, d = Math.hypot(px, py) || .001, k = Math.sin(Math.PI / 2 * Math.min(1, d)) / d; return [x + px * k * r, y + py * k * r]; };
    g.beginPath();
    for (let i = -n + 1; i < n; i++) { const u = i / n, h = Math.sqrt(1 - u * u); for (const flip of [0, 1]) for (let j = 0; j <= 26; j++) { const v = -h + 2 * h * j / 26, p = flip ? at(v, u) : at(u, v); j ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]); } }
    g.lineWidth = .65; g.strokeStyle = `rgba(158,118,255,${.42 * live})`; g.stroke();
    // a quiet middle, where the clock is read
    const calm = g.createRadialGradient(x, y, 0, x, y, r * .72); calm.addColorStop(0, 'rgba(10,6,24,.93)'); calm.addColorStop(.55, 'rgba(10,6,24,.72)'); calm.addColorStop(1, 'rgba(10,6,24,0)'); g.fillStyle = calm; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill();
    // the edge, and the gold that grows around it as the crew advances
    g.lineWidth = 1.4; g.strokeStyle = `rgba(164,128,255,${.75 * live})`; g.beginPath(); g.arc(x, y, r, 0, TAU); g.stroke();
    if (gold > .003) {
      const a0 = -Math.PI / 2, a1 = a0 + TAU * clamp(gold); g.lineCap = 'round';
      g.strokeStyle = `rgba(245,199,90,${.16 * live})`; g.lineWidth = 9; g.beginPath(); g.arc(x, y, r, a0, a1); g.stroke();
      const metal = g.createLinearGradient(x - r, y - r, x + r, y + r); metal.addColorStop(0, '#fff3c4'); metal.addColorStop(.45, '#f5c75a'); metal.addColorStop(.7, '#b97d22'); metal.addColorStop(1, '#ffe59a');
      g.globalAlpha = solid * live; g.strokeStyle = metal; g.lineWidth = 2.6; g.beginPath(); g.arc(x, y, r, a0, a1); g.stroke();
    }
    g.restore();
  }

  function draw(t) {
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H); g.lineCap = 'butt';
    wob = still ? 0 : Math.sin(t / 2600) * .035; const keep = now.swell; now.swell = clamp(keep + wob * (1 - now.solid), 0, 1);
    const { x, y, r, solid, energy, dim } = now;
    // brighter where it swells
    const light = g.createRadialGradient(x, y, 0, x, y, Math.max(W, H) * .78), k = (1 + energy * .8) * (1 - dim * .55); light.addColorStop(0, `rgba(160,104,255,${Math.min(.72, .46 * k)})`); light.addColorStop(Math.min(.9, r / (Math.max(W, H) * .78)), `rgba(132,78,240,${.3 * k})`); light.addColorStop(1, `rgba(98,60,200,${.11 * k})`);
    g.save(); if (solid > .5) { g.beginPath(); g.rect(0, 0, W, H); g.arc(x, y, r, 0, TAU, true); g.clip(); }
    g.lineWidth = 1; g.strokeStyle = light; sheet(); g.restore();
    if (solid < .99) { const glow = g.createRadialGradient(x, y - r * .2, 0, x, y, r * 1.05), q = (1 - solid) * (.2 + energy * .2) * (1 - dim); glow.addColorStop(0, `rgba(104,56,230,${q})`); glow.addColorStop(1, 'rgba(60,30,150,0)'); g.fillStyle = glow; g.fillRect(0, 0, W, H); }
    if (solid > .01) ball(); now.swell = keep;
  }

  return { aim, ripple, step, draw, resize, now, to };
}
