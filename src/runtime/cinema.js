// "look": "cinema" for the 2D scenes: volume on flat shapes, characters with ink and rim light, and a finishing pass (bloom, light, dust, grain).
// Scenes do not change: rrect, circle, city and hero look here before they paint. With "look": "flat" nothing in this file runs.
let LOOK = 'flat';
const LAYERS = {};
const layer = (name, w = W, h = H) => { const l = LAYERS[name] || (LAYERS[name] = document.createElement('canvas').getContext('2d')); if (l.canvas.width !== w || l.canvas.height !== h) { l.canvas.width = w; l.canvas.height = h; } return l; };
const rgbOf = c => { if (typeof c !== 'string') return null; let m = /^#([0-9a-f]{6})$/i.exec(c); if (m) return [16, 8, 0].map(s => parseInt(m[1], 16) >> s & 255); m = /^#([0-9a-f]{3})$/i.exec(c); if (m) return [...m[1]].map(x => parseInt(x + x, 16)); m = /^rgb\((\d+),\s*(\d+),\s*(\d+)\)$/.exec(c); return m ? m.slice(1).map(Number) : null; };
const mixTo = (c, to, k) => `rgb(${c.map((v, i) => Math.round(v + (to[i] - v) * k)).join(',')})`;
const WARM = [255, 238, 205], COOL = [10, 14, 44];
// a flat color turned into light from the upper left; round shapes get a soft highlight
function volume(fill, x, y, w, h, round) {
  const c = rgbOf(fill); if (!c || Math.min(w, h) < 14 || Math.max(...c) < 40) return fill; // silhouettes stay silhouettes
  const g = round ? ctx.createRadialGradient(x + w * .34, y + h * .28, 0, x + w * .5, y + h * .52, Math.max(w, h) * .62) : ctx.createLinearGradient(x + w * .1, y, x + w * .5, y + h);
  g.addColorStop(0, mixTo(c, WARM, round ? .3 : .18)); g.addColorStop(round ? .55 : .42, `rgb(${c.join(',')})`); g.addColorStop(1, mixTo(c, COOL, round ? .34 : .27)); return g;
}
// big shapes throw a soft shadow on what is behind them; it is switched off inside characters, which have their own
let CAST = true;
function castShadow(w, h) { const m = Math.min(w, h); if (!CAST || m < 90 || m > 1300) return false; ctx.shadowColor = 'rgba(4,6,18,.42)'; ctx.shadowBlur = Math.min(60, 14 + m * .09); ctx.shadowOffsetY = Math.min(34, 6 + m * .05); return true; }
const noShadow = () => { ctx.shadowColor = 'rgba(0,0,0,0)'; ctx.shadowBlur = 0; ctx.shadowOffsetY = 0; };

// a backdrop with depth: the two colors get richer, a pool of light sits behind the subject and the floor falls away
function backdrop(top, bot) {
  const a = rgbOf(top), b = rgbOf(bot || top); if (!a || !b) return false; const rich = (c, k) => { const m = (c[0] + c[1] + c[2]) / 3, dark = m < 90 ? 1.35 : 1; return c.map(v => Math.max(0, Math.min(255, (m + (v - m) * 1.45) * dark + k))); }, A = rich(a, 8), B = rich(b, 0), css = c => `rgb(${c.map(Math.round).join(',')})`;
  let g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, css(A)); g.addColorStop(.55, css(A.map((v, i) => (v + B[i]) / 2))); g.addColorStop(1, css(B)); ctx.fillStyle = g; ctx.fillRect(-200, -200, W + 400, H + 400);
  const sum = c => c[0] + c[1] + c[2], low = sum(B) > sum(A) * 1.1, L = (low ? B : A).map(v => Math.min(255, v * (low ? 1.25 : 1.9) + 22)), ly = low ? 1180 : 820; g = ctx.createRadialGradient(540, ly, 0, 540, ly, 980); g.addColorStop(0, `rgba(${L.map(Math.round).join(',')},.55)`); g.addColorStop(1, `rgba(${L.map(Math.round).join(',')},0)`); ctx.fillStyle = g; ctx.fillRect(-200, -200, W + 400, H + 400); return true;
}

// draw() paints a character on its own layer; it comes back with a dark ink line, a light edge and shade on the far side
function inked(draw, { ink = 7, x = 0, y = 0, feet = null } = {}) {
  const out = ctx, m = out.getTransform(), a = layer('figure'), b = layer('ink'), k = Math.hypot(m.a, m.b); a.setTransform(1, 0, 0, 1, 0, 0); a.globalCompositeOperation = 'source-over'; a.clearRect(0, 0, W, H); a.save(); a.setTransform(m); a.lineCap = 'round'; a.lineJoin = 'round'; ctx = a; CAST = false; try { draw(); } finally { CAST = true; ctx = out; a.restore(); a.setTransform(1, 0, 0, 1, 0, 0); a.globalAlpha = 1; }
  b.setTransform(1, 0, 0, 1, 0, 0); b.globalCompositeOperation = 'source-over'; b.clearRect(0, 0, W, H); const r = Math.max(2.5, ink * k); for (let i = 0; i < 16; i++) b.drawImage(a.canvas, Math.cos(i / 16 * 6.283) * r, Math.sin(i / 16 * 6.283) * r); b.globalCompositeOperation = 'source-in'; b.fillStyle = '#12101c'; b.fillRect(0, 0, W, H);
  const p = new DOMPoint(x, y).matrixTransform(m), s = 260 * k; a.globalCompositeOperation = 'source-atop'; let g = a.createLinearGradient(p.x - s, p.y - s, p.x + s, p.y + s * .6); g.addColorStop(0, 'rgba(255,232,190,.2)'); g.addColorStop(.45, 'rgba(255,232,190,0)'); g.addColorStop(.62, 'rgba(16,14,58,0)'); g.addColorStop(1, 'rgba(16,14,58,.42)'); a.fillStyle = g; a.fillRect(0, 0, W, H);
  // light edge: what the figure covers and a copy of it moved down and to the right does not
  const e = layer('edge'); e.setTransform(1, 0, 0, 1, 0, 0); e.globalCompositeOperation = 'source-over'; e.clearRect(0, 0, W, H); e.drawImage(a.canvas, 0, 0); e.globalCompositeOperation = 'destination-out'; e.drawImage(a.canvas, r * 1.1, r * 1.3); e.globalCompositeOperation = 'source-in'; e.fillStyle = 'rgba(255,240,214,.62)'; e.fillRect(0, 0, W, H); a.drawImage(e.canvas, 0, 0); a.globalCompositeOperation = 'source-over';
  if (feet) { out.save(); const f = out.createRadialGradient(0, 0, 0, 0, 0, 1); f.addColorStop(0, 'rgba(4,6,18,.55)'); f.addColorStop(1, 'rgba(4,6,18,0)'); out.translate(feet[0], feet[1]); out.scale(feet[2], feet[2] * .2); out.fillStyle = f; out.fillRect(-1, -1, 2, 2); out.restore(); }
  out.save(); out.setTransform(1, 0, 0, 1, 0, 0); out.drawImage(b.canvas, 0, 0); out.drawImage(a.canvas, 0, 0); out.restore();
}

let NOISE = null;
function noise() { if (NOISE) return NOISE; const c = document.createElement('canvas'), n = c.getContext('2d'), r = rng(77); c.width = c.height = 256; const d = n.createImageData(256, 256); for (let i = 0; i < d.data.length; i += 4) { const v = 128 + (r() + r() - 1) * 120; d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = 255; } n.putImageData(d, 0, 0); return (NOISE = c); }
// the last pass over a finished 2D picture
function finish(T) {
  const s = ctx.canvas; ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1;
  const low = layer('bloom', W / 4, H / 4); low.globalCompositeOperation = 'source-over'; low.filter = 'brightness(.72) contrast(2.6)'; low.drawImage(s, 0, 0, W / 4, H / 4); low.filter = 'none';
  const soft = layer('soft', W / 4, H / 4); soft.globalCompositeOperation = 'source-over'; soft.globalAlpha = 1; soft.filter = 'blur(5px)'; soft.drawImage(low.canvas, 0, 0); soft.globalCompositeOperation = 'lighter'; soft.globalAlpha = .7; soft.filter = 'blur(18px)'; soft.drawImage(low.canvas, 0, 0); soft.filter = 'none';
  ctx.globalCompositeOperation = 'screen'; ctx.globalAlpha = .34; ctx.imageSmoothingQuality = 'high'; ctx.drawImage(soft.canvas, 0, 0, W, H); ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'soft-light'; const x = 180 + Math.sin(T * .25) * 60; let g = ctx.createRadialGradient(x, 200, 0, x, 200, 1900); g.addColorStop(0, 'rgba(255,226,170,.55)'); g.addColorStop(.45, 'rgba(255,226,170,0)'); g.addColorStop(1, 'rgba(8,10,60,.6)'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  ctx.globalCompositeOperation = 'screen'; const r = rng(501); for (let i = 0; i < 26; i++) { const z = .3 + r() * r() * 1.9, sx = (r() * W + Math.sin(T * (.15 + r() * .3) + i) * 60 * z + W) % W, sy = ((r() * H - T * (9 + 22 * z)) % H + H) % H, q = 5 + 17 * z; g = ctx.createRadialGradient(sx, sy, 0, sx, sy, q); const a = (.05 + .1 * r()) * (.6 + .4 * Math.sin(T * 1.3 + i)); g.addColorStop(0, `rgba(255,240,210,${a})`); g.addColorStop(.7, `rgba(255,240,210,${a * .6})`); g.addColorStop(1, 'rgba(255,240,210,0)'); ctx.fillStyle = g; ctx.fillRect(sx - q, sy - q, q * 2, q * 2); }
  ctx.globalCompositeOperation = 'overlay'; ctx.globalAlpha = .085; const f = Math.round(T * 24), ox = (f * 97) % 256, oy = (f * 57) % 256; const n = noise(); for (let gy = -oy; gy < H; gy += 256) for (let gx = -ox; gx < W; gx += 256) ctx.drawImage(n, gx, gy); ctx.restore();
}
