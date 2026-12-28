// Where the crew stands. They are one photograph behind the page, 1536 x 880: it slides and grows until the one who works is in the
// middle, that one is lit and the other eight stay in the dark. The page only says the place, who works and the mood.
import { STATIONS } from './crew.js';
import { PEOPLE, FIVE, ARMS } from './people.js';

const PHOTO = { w: 1536, h: 880 }, MIDDLE = 767; // the director stands in the middle of the photograph
const outline = (s, x, y) => `polygon(${s.split(' ').map(p => { const [a, b] = p.split(','); return `${a - x}px ${b - y}px`; }).join(', ')})`;
// where the light falls on each one: the middle of the person and of what they hold
const LIGHT = { scout: [122, 230], checker: [256, 262], opener: [410, 245], stranger: [560, 280], writer: [962, 280], editor: [1122, 280], builder: [1268, 180], director: [MIDDLE, 250], reviewer: [1424, 330] };

export function createCrew(layer, grid, { still = false } = {}) {
  const reel = layer.querySelector('#reel'), photo = reel.querySelector('img'), main = layer.parentElement, tall = document.createElement('b'); tall.className = 'tall'; layer.append(tall);
  const fit = (n, [x, y, w, h], ox = 0, oy = 0) => { n.style.cssText += `left:${x - ox}px;top:${y - oy}px;width:${w}px;height:${h}px;`; return n; };
  // the two at the ends lose an elbow where the photograph ends: a small picture puts it back, for the whole crew and for the one who is lit
  for (const id in ARMS) { const arm = new Image(); arm.src = `media/arm-${id}.webp`; arm.alt = ''; photo.after(fit(arm, ARMS[id])); }
  const chars = STATIONS.filter(s => !s.machine).map((s, i) => {
    const { box: [x, y, w, h], cut } = PEOPLE[s.id], el = document.createElement('i'), body = document.createElement('b'); el.className = `one c-${s.id}`; el.append(body);
    el.style.cssText = `left:${x}px;top:${y}px;width:${w}px;height:${h}px`; body.style.cssText = `background-position:${-x}px ${-y}px;clip-path:${outline(cut, x, y)}`; if (ARMS[s.id]) { const arm = document.createElement('b'); arm.style.background = `url(media/arm-${s.id}.webp) 0 0 / 100% 100% no-repeat`; el.append(fit(arm, ARMS[s.id], x, y)); }
    reel.append(el); return { ...s, i, el, off: 0 };
  });
  reel.style.setProperty('--five', outline(FIVE, -200, -100));
  const same = () => { if (photo.currentSrc) document.documentElement.style.setProperty('--photo', `url("${photo.currentSrc}")`); }; photo.addEventListener('load', same); if (photo.complete) same(); // the light uses the very file the browser chose

  let spot = { kind: 'none', el: null }, active = null, mood = 'awake', gaze = null, idle = 3, sweep = 0, was = {}, at = { k: 1, x: 0, y: 0 };
  const one = id => chars.find(c => c.id === id), machine = () => active && !one(active);

  // --- the places: how big the photograph is (k), where it starts (x, y), and how much room it leaves above the words
  function plan() {
    if (spot.kind === 'none') return; const W = layer.clientWidth, H = tall.offsetHeight, bar = -layer.offsetTop, phone = W < 700, column = W < 1000, c = one(active); if (!W || !H) return;
    const five = Math.min(W * 1.04 / 1040, H * .62 / 880), all = Math.min(W, H * 1.6) / PHOTO.w; let k = phone ? five : all, x = W / 2 - MIDDLE * k, y = phone ? bar * .5 : 14, room, clear = 0;
    if (spot.kind === 'turn') {
      const top = spot.el.getBoundingClientRect().top - layer.getBoundingClientRect().top, small = spot.how === 'small'; k = column ? Math.min(W / 390, H / 760) * (small ? .5 : .66) : Math.max(.6, Math.min(1.2, H / 900)) * (small ? .74 : 1);
      x = W / 2 - (c ? LIGHT[c.id][0] : MIDDLE) * k; y = column ? top - 24 * k : 14; room = y + (small ? 392 : 446) * k - top; clear = y + 470 * k - bar;
    } else if (spot.kind === 'behind') {
      const top = spot.el.getBoundingClientRect().top - layer.getBoundingClientRect().top; if (column) y = top - 20 * k; room = y + (column ? 262 : 252) * k - top; clear = y + 478 * k - bar;
    } else { // the hall: all of them behind the words
      const on = { steps: phone ? 418 : 300, ready: phone ? 500 : 338, lost: phone ? 520 : 470 }[spot.how] || 320; if (spot.how === 'lost') y = phone ? Math.max(bar, H * .15) : Math.max(14, (H - 470 * k - 330) * .4); room = y + on * k - bar;
    }
    const now = [k.toFixed(4), x.toFixed(1), y.toFixed(1)].join(), cut = phone && spot.kind !== 'turn'; if (now === was.now && room === was.room && clear === was.clear && cut === was.cut) return;
    const jump = still || !was.now || W !== was.W || H !== was.H; if (jump) layer.classList.add('is-set'); // a new size is not a movement
    reel.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) scale(${k.toFixed(4)})`; reel.classList.toggle('is-five', cut); main.style.setProperty('--room', `${Math.max(0, room).toFixed(1)}px`); main.style.setProperty('--clear', `${Math.max(0, clear).toFixed(1)}px`); layer.dataset.at = `${spot.kind}-${spot.how || ''}`;
    if (jump) { void layer.offsetWidth; layer.classList.remove('is-set'); } was = { now, room, clear, cut, W, H }; at = { k, x, y };
  }
  function place(kind, el = null, how = '') { if (spot.kind !== kind || spot.el !== el || spot.how !== how) spot = { kind, el, how }; plan(); }

  // --- the light
  function dress() {
    const k = layer.classList; k.toggle('is-asleep', mood === 'asleep'); k.toggle('is-sad', mood === 'sad'); k.toggle('is-cheering', mood === 'cheer'); k.toggle('is-turn', !!one(active) && mood !== 'asleep'); k.toggle('is-machine', !!machine() && mood === 'awake');
    for (const c of chars) c.el.classList.toggle('is-on', c.id === active && mood !== 'asleep' && mood !== 'cheer');
  }
  function work(id) { if (active === id) return; active = id; sweep = .2; dress(); plan(); }
  function feel(m) { if (m === mood) return; mood = m; dress(); if (m === 'cheer') { wave(); setTimeout(wave, 900); } }
  function soft(c, ms = 1100) { if (still || mood === 'asleep') return; c.el.classList.add('is-soft'); clearTimeout(c.off); if (ms) c.off = setTimeout(() => c.el.classList.remove('is-soft'), ms); }
  const row = [...chars].sort((a, b) => PEOPLE[a.id].box[0] - PEOPLE[b.id].box[0]), wave = () => { if (!still) row.forEach((c, i) => setTimeout(() => soft(c, 420), i * 75)); }; // from the left to the right
  function look(g) { // the light goes to whoever stands where the person is writing or pointing
    const r = g && spot.kind === 'hall' && mood === 'awake' ? layer.getBoundingClientRect() : null; let best = null, least = 130 * at.k; if (r) for (const c of row) { const d = Math.abs(r.left + at.x + LIGHT[c.id][0] * at.k - g.x); if (d < least) { least = d; best = c; } }
    if (best === gaze) return; if (gaze) { gaze.off = clearTimeout(gaze.off); gaze.el.classList.remove('is-soft'); } gaze = best; if (best) soft(best, 0);
  }
  function light() { const r = layer.getBoundingClientRect(), [x, y] = LIGHT[active] || [MIDDLE, 240]; return { x: r.left + at.x + x * at.k, y: r.top + at.y + y * at.k, k: at.k }; }

  function frame(dt) {
    plan(); if (still || mood !== 'awake') return false;
    if (machine()) { if ((sweep -= dt) < 0) { sweep = 2.6; wave(); } } else if (!active && !gaze && spot.kind === 'hall' && (idle -= dt) < 0) { idle = 3 + Math.random() * 3; soft(chars[Math.floor(Math.random() * chars.length)], 1500); }
    return false;
  }
  return { place, work, feel, wave, frame, look, light, get kind() { return spot.kind; } };
}
