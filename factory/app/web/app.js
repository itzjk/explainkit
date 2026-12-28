import { STATIONS, station, head, figure } from './crew.js';
import { createGrid } from './grid.js';
import { createCrew } from './stage.js';

// ---------- small tools ----------
const $ = id => document.getElementById(id), still = matchMedia('(prefers-reduced-motion: reduce)').matches, wide = matchMedia('(min-width: 1000px)');
function el(tag, props = {}, ...kids) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) { if (v == null || v === false) continue; if (k === 'class') n.className = v; else if (k.startsWith('on')) n.addEventListener(k.slice(2), v); else if (k in n && k !== 'list' && typeof v !== 'string') n[k] = v; else n.setAttribute(k, v === true ? '' : v); }
  n.append(...kids.flat().filter(x => x != null && x !== false)); return n;
}
const clock = s => { s = Math.max(0, Math.floor(s || 0)); const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60; return `${h ? `${h}:${String(m).padStart(2, '0')}` : m}:${String(s % 60).padStart(2, '0')}`; };
const keep = { get: k => { try { return localStorage.getItem(`ek-${k}`); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem(`ek-${k}`, v); } catch { /* private window */ } } };
const lines = v => (Array.isArray(v) ? v : v ? [v] : []).map(String), text = (n, s) => { if (n.textContent !== s) n.textContent = s; };
const sentence = s => { s = String(s || '').trim(); return s && !/[.!?…:]$/.test(s) ? `${s}.` : s; };

class Refused extends Error { constructor(message, status) { super(message); this.status = status; } }
async function api(path, body) {
  let r; try { r = await fetch(path, body === undefined ? { cache: 'no-store' } : { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }); } catch { throw new Refused('ExplainKit does not answer.', 0); }
  const d = await r.json().catch(() => ({})); if (!r.ok) throw new Refused(d.error || 'That did not work. Try again.', r.status); return d;
}

// *stars* mean gold. Every word is its own piece, so the title can arrive word by word
function title(node, s, { fresh = false, wait = 0 } = {}) {
  if (node.dataset.t === s) return; node.dataset.t = s; let n = 0; node.classList.toggle('is-new', fresh); node.style.setProperty('--wait', `${wait}ms`);
  const words = t => t.split(/(\s+)/).filter(Boolean).map(w => { if (/^\s+$/.test(w)) return ' '; const x = el('span', { class: 'w' }, w); x.style.setProperty('--n', n++); return x; });
  node.replaceChildren(...s.split(/(\*[^*]+\*)/).filter(Boolean).flatMap(p => p[0] === '*' ? [el('em', {}, words(p.slice(1, -1)))] : words(p)));
}
function golden(s) { const w = String(s || 'Your video').replaceAll('*', '').trim().split(/\s+/); if (w.length < 2) return `*${w[0]}*`; const k = w.length > 3 && w.at(-1).length < 5 ? 2 : 1; return `${w.slice(0, -k).join(' ')} *${w.slice(-k).join(' ')}*`; }

// ---------- what the page knows ----------
const S = { state: null, jobs: new Map(), view: null, id: null, lost: null, pick: null, others: false, setup: false, open: null, look: keep.get('look'), long: null, best: new Map(), heardAt: new Map(), update: null, shown: {} };
const grid = createGrid($('grid'), { still }), crew = createCrew($('crew'), grid, { still });
const say = s => { const n = $('live'); if (n.textContent !== s) n.textContent = s; };
const local = () => S.state?.local !== false, unfinished = j => ['waiting', 'thinking', 'drawing'].includes(j.state);
const jobs = () => [...S.jobs.values()].sort((a, b) => (Date.parse(b.startedAt) || +b.startedAt || 0) - (Date.parse(a.startedAt) || +a.startedAt || 0));
const lookOf = id => S.state?.looks?.find(l => l.id === id);

function learn(j) { // a job as the server tells it
  if (!j?.id) return; const id = String(j.id), old = S.jobs.get(id), from = Date.parse(j.startedAt) || +j.startedAt || 0, sec = j.elapsed ?? (from ? (Date.now() - from) / 1000 : 0), seen = S.heardAt.get(id);
  if (!seen || Math.abs(spent(id) - sec) > 1.6 || !unfinished(j)) S.heardAt.set(id, { sec, at: performance.now() });
  const i = STATIONS.findIndex(s => s.id === j.step), was = old && unfinished(old) ? S.best.get(id) || 0 : 0; S.best.set(id, j.state === 'done' ? 1 : Math.max(was, i < 0 ? 0 : (i + Math.min(1, j.progress ?? .4)) / STATIONS.length));
  if (!j.log) { const log = old?.log || []; if (j.says && log.at(-1)?.says !== j.says) log.push({ step: j.step, says: j.says }); j.log = log.slice(-60); }
  S.jobs.set(id, j); return old;
}
function spent(id) { const h = S.heardAt.get(id), j = S.jobs.get(id); return !h ? 0 : h.sec + (j && ['thinking', 'drawing'].includes(j.state) ? (performance.now() - h.at) / 1000 : 0); }

// ---------- talking to the computer ----------
let stream = null, again = 0;
async function refresh() {
  try {
    const s = await api('/api/state'); S.state = s; for (const j of s.jobs || []) learn(j); const back = S.lost; S.lost = null; clearTimeout(again); if (!stream || stream.readyState === 2) listen(); if (back) S.view = null; show(); return true;
  } catch (e) { lose(e.status === 401 || e.status === 403 ? 'code' : 'asleep'); return false; }
}
function listen() {
  stream?.close(); stream = new EventSource('/api/events');
  stream.onmessage = m => { let d; try { d = JSON.parse(m.data); } catch { return; } if (d.type === 'state') return void refresh(); if (d.type === 'update') return void updating(d); if (d.type !== 'job' || !d.job) return; const old = learn(d.job); if (S.lost) return void refresh(); if (S.view === 'thread' && String(d.job.id) === S.id) thread(old); else if (S.view === 'home') shelf(); busy(); };
  stream.onerror = () => { if (stream.readyState === 2) stream = null; setTimeout(refresh, 900); };
}
function lose(why) { S.lost = why; clearTimeout(again); again = setTimeout(refresh, why === 'code' ? 6000 : 3000); show(); }

// ---------- which page ----------
function show() {
  if (!S.state && !S.lost) return; // the computer has not answered yet
  const id = decodeURIComponent((location.hash.match(/^#\/v\/(.+)$/) || [])[1] || ''), view = S.lost ? 'lost' : id && S.jobs.has(id) ? 'thread' : 'home', fresh = view !== S.view || (view === 'thread' && id !== S.id);
  S.view = view; S.id = view === 'thread' ? id : null; for (const v of ['home', 'thread', 'lost']) $(v).hidden = v !== view;
  if (fresh) { S.shown = {}; $('dial').classList.toggle('is-new', view === 'thread'); if (view !== 'thread') $('video').pause(); if (view !== 'lost') scrollTo(0, 0); }
  $('open-phone').hidden = $('open-settings').hidden = !S.state || !!S.lost || !local(); const door = !!S.state?.phone?.on; $('open-phone').classList.toggle('is-on', door); $('open-phone').setAttribute('aria-label', door ? 'Use it from your phone. It is on' : 'Use it from your phone'); if (view === 'home') home(fresh); else if (view === 'thread') thread(null, fresh); else lost(); busy(); net();
}
function busy() {
  const j = jobs().find(x => ['thinking', 'drawing'].includes(x.state)), b = $('busy'); b.hidden = !j || S.lost || S.id === String(j?.id); if (!b.hidden) { b.href = `#/v/${encodeURIComponent(j.id)}`; text($('busy-text'), clock(spent(String(j.id)))); b.setAttribute('aria-label', 'See the video that is being made'); }
}
function net() { const off = navigator.onLine === false && !S.lost; $('notice').hidden = !off; if (off) text($('notice'), 'No internet. The crew waits, and goes on by itself when it is back.'); }

// ---------- nobody answers ----------
function lost() {
  const here = ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname), t = S.lost === 'code' ? ['Scan the code *again*', 'On your computer, press “Use it from your phone” and point the camera at the new code.'] : navigator.onLine === false && !here ? ['Your phone is *offline*', 'Turn the Wi-Fi on. This page comes back by itself.'] : ['The crew is *asleep*', here ? 'Open ExplainKit on this computer. This page comes back by itself.' : 'Open ExplainKit on your computer, with both on the same Wi-Fi. This page comes back by itself.'];
  title($('lost-title'), t[0]); text($('lost-sub'), t[1]); document.title = 'ExplainKit'; crew.work(null); crew.feel('asleep'); crew.place('hall', null, 'lost'); say(t[0].replaceAll('*', '') + '. ' + t[1]);
}

// ---------- the start: three steps, or just the message box ----------
function home(fresh) {
  document.title = 'ExplainKit'; const b = S.state.brain || {}, first = S.jobs.size === 0, heard = !first || keep.get('heard') === '1' || !local(); // a phone joins a computer that is set up already
  const need = !b.ready ? 'brain' : !heard ? 'voice' : null; if (need && first) S.setup = true; if (!first) S.setup = false; const steps = !!need || S.setup, at = need || 'idea';
  if (S.reached !== at) { S.reached = at; S.open = at; }
  $('steps').hidden = !steps; $('home').classList.toggle('is-ready', !steps); $('home').classList.toggle('is-steps', steps); const box = steps ? $('idea-body') : $('home'); if ($('write').parentNode !== box) steps ? box.append($('write')) : box.insertBefore($('write'), $('shelf'));
  title($('home-title'), steps ? { brain: 'Wake up *the crew*', voice: 'They are *awake*', idea: 'Now, *one line*' }[at] : 'Write one line. *Get a cartoon.*', { fresh: true });
  text($('home-sub'), steps ? { brain: 'Three steps. All free.', voice: 'Two more and you have a video.', idea: 'Say anything. They do the rest.' }[at] : '');
  for (const s of ['brain', 'voice', 'idea']) {
    const li = $(`step-${s}`), done = s === 'brain' ? b.ready : s === 'voice' ? heard : false, open = S.open === s, btn = li.querySelector('button'); li.classList.toggle('is-done', done); li.classList.toggle('is-open', open); btn.setAttribute('aria-expanded', open); btn.setAttribute('aria-disabled', !done && at !== s);
    if (s === 'brain') text($('brain-note'), done ? 'Ready' : 'Free'); if (s === 'voice') text($('voice-note'), done ? 'Ready' : 'Free');
  }
  if (steps && S.open === 'brain') brain($('brain-body')); else $('brain-body').replaceChildren();
  text($('voice-small'), S.state.voice?.ready === false ? 'This is who tells your stories. It is fetched once, with your first video.' : 'This is who tells your stories.'); looks(); shelf(); crew.work(null); crew.feel(b.ready ? 'awake' : 'asleep'); crew.place('hall', null, steps ? 'steps' : 'ready');
  if (S.wasReady === false && b.ready) { crew.wave(); burst(); } S.wasReady = !!b.ready; if (fresh && !steps && !matchMedia('(pointer: coarse)').matches) $('text').focus({ preventScroll: true });
}
for (const s of ['brain', 'voice', 'idea']) $(`step-${s}`).querySelector('button').addEventListener('click', e => { if (e.currentTarget.getAttribute('aria-disabled') === 'true') return; S.open = s; home(); });

function brain(box, { quiet = false } = {}) {
  const b = S.state.brain || {}, all = b.options || []; if (!local()) return box.replaceChildren(el('p', {}, 'Do this one on your computer. This page goes on by itself.'));
  const main = all.find(o => o.id === S.pick) || all.find(o => o.selected) || all.find(o => o.needs === 'key' && o.free) || all[0]; if (!main) return box.replaceChildren(el('p', { class: 'error' }, 'No brain was found. Open Settings and look again.'));
  const sign = JSON.stringify([main.id, S.others, quiet, all]); if (box.dataset.sign === sign && box.childElementCount) return; box.dataset.sign = sign;
  const key = main.needs === 'key' || (main.needs == null && main.id === 'gemini'), err = el('p', { class: 'error', role: 'alert' }), out = el('div', { class: 'brain' }), checks = lines(main.gate).map(t => el('input', { type: 'checkbox' }));
  const use = async (o, extra, btn, label) => {
    if (btn.getAttribute('aria-disabled') === 'true') return; err.textContent = ''; const was = btn.textContent; btn.setAttribute('aria-disabled', 'true'); btn.textContent = label;
    try { await api('/api/settings', { brain: o.id, ...extra }); S.pick = o.id; S.others = false; box.dataset.sign = ''; await refresh(); if (box.id !== 'brain-body') settings(); }
    catch (e) { err.textContent = sentence(e.message); btn.textContent = was; btn.removeAttribute('aria-disabled'); }
  };
  if (S.others) {
    out.append(el('ul', { class: 'others' }, all.map(o => { const go = el('button', { type: 'button', class: 'btn', onclick: () => { S.pick = o.id; S.others = false; o.needs === 'nothing' || o.ready ? use(o, {}, go, 'One moment') : brain(box, { quiet }); } }, 'Use this', el('span', { class: 'sr' }, `: ${o.name}`)); return el('li', {}, el('b', {}, o.name), go, el('p', { class: 'small' }, lines(o.how).join(' '))); })), err);
  } else {
    const link = main.link && el('a', { class: 'btn is-gold', href: safe(main.link), target: '_blank', rel: 'noopener noreferrer' }, key ? 'Get my free key' : `Get ${main.name}`, el('span', { class: 'sr' }, ' (opens a new tab)'));
    if (checks.length) out.append(...checks.map((c, i) => el('label', { class: 'check' }, c, el('span', {}, lines(main.gate)[i]))));
    if (key) {
      const field = el('input', { class: 'field', id: `key-${box.id}`, type: 'password', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', placeholder: 'Paste the key here', 'aria-label': 'The key' }), ok = el('button', { type: 'submit', class: 'btn' }, 'Connect');
      const agree = () => { const miss = checks.findIndex(c => !c.checked); if (miss < 0) return true; err.textContent = 'Tick the boxes first. If one is not true for you, use another way.'; checks[miss].focus(); return false; };
      link?.addEventListener('click', e => { if (!agree()) e.preventDefault(); else err.textContent = ''; }); field.addEventListener('input', () => ok.classList.toggle('is-gold', !!field.value.trim()));
      out.append(el('p', { class: 'small' }, lines(main.how).join(' ')), link, el('form', { class: 'go is-pair', onsubmit: e => { e.preventDefault(); if (!agree()) return; const k = field.value.trim(); if (!k) { err.textContent = 'Paste the key in the box first.'; return field.focus(); } use(main, { key: k, ...(checks.length ? { agree: true } : {}) }, ok, 'Waking them up').then(() => { if (!err.textContent) field.value = ''; }); } }, field, ok), err);
    } else { const go = el('button', { type: 'button', class: 'btn is-gold', onclick: () => { if (checks.some(c => !c.checked)) { err.textContent = 'Tick the boxes first.'; return; } use(main, checks.length ? { agree: true } : {}, go, 'One moment'); } }, main.ready || main.needs === 'nothing' ? 'Use this' : 'I have it. Look again'); out.append(el('p', {}, el('b', {}, main.name)), el('p', { class: 'small' }, lines(main.how).join(' ')), main.ready ? null : link, go, err); if (link) link.classList.remove('is-gold'); }
  }
  if (all.length > 1) out.append(el('button', { type: 'button', class: 'btn is-plain', onclick: () => { S.others = !S.others; if (!S.others) S.pick = null; brain(box, { quiet }); } }, S.others ? 'Back' : checks.length ? 'Not true for you? Another way' : 'Another way')); box.replaceChildren(out);
}
const safe = u => { try { const x = new URL(u, location.href); return ['https:', 'http:'].includes(x.protocol) ? x.href : '#'; } catch { return '#'; } };

// the voice: a real line it said, drawn from its own sound
const sound = new Audio(); sound.preload = 'none'; const peaks = [.1, .34, .62, .48, .2, .12, .5, .86, .7, .94, .6, .42, .74, .9, .52, .3, .12, .08, .44, .7, .96, .66, .8, .5, .32, .1, .4, .78, .58, .9, .72, .46, .84, .62, .36, .16, .54, .7, .38, .14];
$('bars').append(...peaks.map(v => { const i = el('i'); i.style.setProperty('--v', v); return i; }));
$('hear').addEventListener('click', async () => { if (!sound.paused) { sound.pause(); sound.currentTime = 0; return; } sound.src ||= 'voice.mp3'; try { await sound.play(); crew.wave(); } catch { text($('voice-small'), 'Your browser did not play it. Turn the sound on and press again.'); } });
for (const e of ['play', 'pause', 'ended']) sound.addEventListener(e, () => { const on = !sound.paused && !sound.ended; $('hear').classList.toggle('is-on', on); $('hear').setAttribute('aria-label', on ? 'Stop the voice' : 'Play the voice'); if (!on) for (const b of $('bars').children) b.classList.remove('is-past'); });
$('voice-ok').addEventListener('click', () => { keep.set('heard', '1'); sound.pause(); home(); $('text').focus(); });

// ---------- the message ----------
const LONG = [20, 40, 60], IDEAS = ['In this town, everyone is poor, except me', 'In this town, every door opens onto lava', 'The only bridge breaks every time somebody laughs', 'A guard is paid to watch one single brick', 'Everyone here has a clock over their head. Mine stopped', 'My house is the only one that is upside down'];
let idea = 0;
$('long').append(...LONG.map(s => el('label', {}, el('input', { class: 'sr', type: 'radio', name: 'long', value: String(s), 'aria-label': `${s} seconds`, onchange: () => { S.long = s; } }), el('span', { 'aria-hidden': 'true' }, `${s} s`))));
$('send').before(el('button', { type: 'button', class: 'tool-btn is-round', 'aria-label': 'Give me an idea', title: 'Give me an idea', onclick: () => { const t = $('text'); t.value = IDEAS[idea++ % IDEAS.length]; grow(t); crew.wave(); t.focus(); } }));
$('send').previousSibling.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9.500 17.500h5M10.500 20.500h3M12 3.500a6 6 0 0 0-3.600 10.800c.7.600 1.100 1.200 1.100 2v1.200h5v-1.200c0-.8.4-1.400 1.100-2A6 6 0 0 0 12 3.500z"/></svg>';
function looks() {
  const all = S.state.looks || [], box = $('looks'); if (!all.length) return; if (!all.some(l => l.id === S.look)) S.look = (all.find(l => l.id === 'toy') || all[0]).id;
  if (box.dataset.n !== all.map(l => l.id).join()) { box.dataset.n = all.map(l => l.id).join(); box.style.setProperty('--cols', all.length); box.querySelectorAll('.look').forEach(n => n.remove()); box.append(...all.map(l => { const img = el('img', { src: `looks/${encodeURIComponent(l.id)}.jpg`, alt: '', width: '96', height: '128' }); img.addEventListener('error', () => { img.removeAttribute('src'); }); return el('label', { class: 'look' }, el('input', { class: 'sr', type: 'radio', name: 'look', value: l.id, onchange: () => { S.look = l.id; keep.set('look', l.id); looks(); } }), img, el('span', {}, l.name)); })); }
  for (const i of box.querySelectorAll('input')) i.checked = i.value === S.look; const l = lookOf(S.look); text($('look-line'), l?.line || ''); const fit = S.long || LONG.reduce((a, b) => Math.abs(b - (l?.seconds || 40)) < Math.abs(a - (l?.seconds || 40)) ? b : a); for (const i of $('long').querySelectorAll('input')) i.checked = +i.value === fit;
}
function grow(t) { t.style.height = 'auto'; t.style.height = `${t.scrollHeight}px`; ready(); }
const ready = () => $('send').setAttribute('aria-disabled', !$('text').value.trim());
const caret = () => { const r = $('text').getBoundingClientRect(), n = $('text').value.length; crew.look(document.activeElement === $('text') ? { x: r.left + Math.min(r.width, 20 + (n * 13) % r.width), y: r.top + 30 } : null); };
$('text').addEventListener('input', () => { grow($('text')); text($('form-error'), ''); caret(); const r = $('text').getBoundingClientRect(); grid.ripple(r.left + 40 + ($('text').value.length * 13) % Math.max(60, r.width - 60), r.top + 20, { size: 7, speed: 420, width: 46, life: .9 }); grid.now.energy = Math.min(1, grid.now.energy + .16); });
$('text').addEventListener('focus', caret); $('text').addEventListener('blur', () => crew.look(null)); ready();
for (const [t, f] of [['text', 'composer'], ['change-text', 'change']]) $(t).addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); $(f).requestSubmit(); } });
addEventListener('pointermove', e => { if (e.pointerType === 'mouse' && document.activeElement !== $('text')) { crew.look({ x: e.clientX, y: e.clientY }); clearTimeout(S.gaze); S.gaze = setTimeout(() => crew.look(null), 1800); } }, { passive: true });

let sending = false;
$('composer').addEventListener('submit', async e => {
  e.preventDefault(); const t = $('text'), msg = t.value.trim(); if (sending) return; if (!msg) { text($('form-error'), 'Write one line first.'); return t.focus(); } sending = true; $('send').setAttribute('aria-disabled', 'true');
  try { await make(msg, S.look, +(document.querySelector('[name=long]:checked')?.value || 40)); t.value = ''; grow(t); } catch (x) { text($('form-error'), sentence(x.message)); if (!x.status) refresh(); } finally { sending = false; ready(); }
});
async function make(msg, look, seconds) {
  const { id } = await api('/api/messages', { text: msg, look, seconds }), r = $('send').getBoundingClientRect(); if (!S.jobs.has(String(id))) learn({ id, text: msg, look, seconds, state: 'waiting', step: 'scout', says: '', startedAt: Date.now(), elapsed: 0 });
  crew.look(null); if (r.width) grid.ripple(r.left + 27, r.top + 27, { size: 40, speed: 900, width: 130 }); location.hash = `#/v/${encodeURIComponent(id)}`; show(); $('thread-title').focus({ preventScroll: true });
}
function shelf() {
  const all = jobs(), some = S.many ? all : all.slice(0, 40), sign = `${some.length}/${all.length}` + some.map(j => [j.id, j.state, j.title, j.video].join()).join('|'); $('shelf').hidden = !all.length || S.setup; if ($('shelf-list').dataset.s === sign) return; $('shelf-list').dataset.s = sign;
  $('shelf-list').replaceChildren(...some.map(j => { const pic = el('span', { class: 'cover' }); if (j.state === 'done' || j.video) pic.append(el('img', { src: `/api/jobs/${encodeURIComponent(j.id)}/cover`, alt: '', loading: 'lazy' })); else pic.innerHTML = figure(station(j.step).id); return el('li', {}, el('a', { href: `#/v/${encodeURIComponent(j.id)}` }, pic, el('span', { class: 'name' }, j.title || j.text), j.state === 'done' ? null : el('span', { class: 'sr' }, ` (${j.state})`))); }), ...(some.length < all.length ? [el('li', {}, el('button', { type: 'button', class: 'btn is-plain', onclick: () => { S.many = true; shelf(); } }, `Show all ${all.length}`))] : []));
}

// ---------- one video ----------
const again2 = j => el('button', { type: 'button', class: 'btn is-gold', onclick: e => attempt(e.currentTarget, async () => { if (j.canContinue) { await api(`/api/jobs/${encodeURIComponent(j.id)}/change`, { text: '' }); await refresh(); } else await make(j.text, j.look, j.seconds || 40); }) }, j.canContinue ? 'Continue' : 'Try again');
async function attempt(btn, work) { if (btn.getAttribute('aria-disabled') === 'true') return; btn.setAttribute('aria-disabled', 'true'); try { await work(); } catch (e) { hint(sentence(e.message)); } finally { btn.removeAttribute('aria-disabled'); } }
function hint(s) { $('acts').querySelector('.hint')?.remove(); if (s) $('acts').append(el('p', { class: 'hint', role: 'status' }, s)); }
const another = (label = 'Make another') => el('a', { class: 'btn', href: '#/' }, label);

function thread(old, fresh) {
  const j = S.jobs.get(S.id), P = S.shown, live = unfinished(j), done = j.state === 'done' || (S.keepOld === S.id && j.video && !live), stage = $('stage'), ask = live && j.ask, inLine = j.state === 'waiting' && !ask && !j.retryAt && jobs().some(x => x.id !== j.id && unfinished(x) && !x.ask && !x.retryAt);
  const words = String(j.text || ''); text($('mine'), j.change && words.endsWith(`\n${j.change}`) ? words.slice(0, -j.change.length - 1) : words); text($('mine-change'), j.change || ''); $('mine-change').hidden = !j.change; const lk = lookOf(j.look); text($('mine-look'), [lk?.name, j.seconds && `${j.seconds} seconds`].filter(Boolean).join(', '));
  if (live) S.keepOld = null; const stateKey = [live ? 'live' : done ? 'done' : j.state, inLine, !!(live && j.retryAt), !!ask].join(), arriving = j.state === 'done' && P.state && P.state !== 'done'; if (arriving) { P.state = 'done'; P.key = stateKey; return void arrive(j); }
  if (fresh) S.landing = null; else if (S.landing === S.id) return; // the video is on its way in: nothing else moves
  if (P.key !== stateKey) {
    P.key = stateKey; P.state = j.state; stage.classList.toggle('is-making', !done); $('thread').classList.toggle('is-live', live); $('thread').classList.toggle('is-making-it', live && !inLine && !j.retryAt && !ask); $('thread').classList.toggle('is-asking', !!ask); $('thread').classList.toggle('is-quiet', !ask && (inLine || (live && !!j.retryAt) || j.state === 'stopped')); stage.classList.toggle('is-stopped', !live && !done); stage.classList.remove('is-arriving'); $('thread').classList.remove('is-arriving'); $('screen').hidden = !done; $('change').hidden = true; if (done) screen(j, false); else { $('video').pause(); }
    const rest = live && j.retryAt && !ask, t = done ? golden(j.title) : ask ? 'Your *turn*' : rest ? 'A short *break*' : inLine ? 'Next *in line*' : live ? 'Making *your video*' : j.state === 'stopped' ? 'You *stopped it*' : 'They got *stuck*';
    title($('thread-title'), t, { fresh: !still }); crew.feel(rest ? 'asleep' : !live && !done ? 'sad' : 'awake'); crew.place(done ? 'behind' : 'turn', stage, done || (live && !inLine && !rest && !ask) ? '' : 'small'); acts(j, done);
  }
  const at = j.retryAt && new Date(j.retryAt); text($('thread-sub'), done ? '' : ask ? 'No key needed. Use any free chat you like.' : live && at ? `${sentence(j.says)} It goes on by itself at ${at.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}.` : inLine ? 'One video at a time. Yours starts by itself.' : live ? 'You can close this page. Leave the computer on.' : j.state === 'failed' ? sentence(j.error || 'Something went wrong') : j.canContinue ? 'Nothing is lost. They can go on from here.' : '');
  const s = station(j.step); crew.work(done || inLine ? null : s.id); const line = live ? (at || inLine || ask ? '' : j.says || (j.state === 'waiting' ? 'We are on it!' : s.does)) : j.state === 'failed' ? 'I could not finish this.' : ''; const sp = $('speech'); if (sp.textContent !== line) { sp.replaceChildren(...(line ? [el('span', {}, line)] : [])); sp.classList.remove('is-new'); void sp.offsetWidth; sp.classList.add('is-new'); }
  const name = live && at && !ask ? 'Resting' : inLine ? 'Waiting' : s.name, tag = $('who'); if (tag.textContent !== name) { tag.textContent = name; tag.classList.remove('is-new'); void tag.offsetWidth; tag.classList.add('is-new'); } const pct = Math.round((S.best.get(S.id) || 0) * 100); $('progress').value = pct; $('meter').style.width = `${pct}%`; if (P.step !== j.step && live) { P.step = j.step; say(`${s.name}: ${j.says || s.does}`); }
  if (!done) document.title = live ? `${clock(spent(S.id))} ${s.name}` : 'ExplainKit'; turn(ask, j); facts(j, done); said(j, live, line); tick();
}
function acts(j, done) {
  const box = $('acts'), id = encodeURIComponent(j.id); box.classList.toggle('is-pairs', done);
  if (done) box.replaceChildren(el('a', { class: 'btn is-gold', id: 'save', href: `/api/jobs/${id}/video?download=1`, download: `${String(j.title || 'video').replace(/[^\p{L}\p{N} _-]/gu, '').trim() || 'video'}.mp4` }, 'Save'), el('button', { type: 'button', class: 'btn', onclick: e => share(j, e.currentTarget) }, 'Share'), el('button', { type: 'button', class: 'btn', id: 'open-change', 'aria-expanded': 'false', 'aria-controls': 'change', onclick: e => { const c = $('change'); c.hidden = !c.hidden; e.currentTarget.setAttribute('aria-expanded', !c.hidden); if (!c.hidden) { $('change-text').focus(); c.scrollIntoView({ block: 'nearest', behavior: still ? 'auto' : 'smooth' }); } } }, 'Change something'), another());
  else if (unfinished(j)) box.replaceChildren(el('button', { type: 'button', class: 'btn is-low', onclick: e => attempt(e.currentTarget, async () => { await api(`/api/jobs/${id}/stop`, {}); await refresh(); }) }, 'Stop'));
  else box.replaceChildren(...[again2(j), el('button', { type: 'button', class: 'btn', onclick: () => { location.hash = '#/'; show(); $('text').value = j.text || ''; if (lookOf(j.look)) { S.look = j.look; looks(); } grow($('text')); $('text').focus(); } }, 'Change the words'), j.video ? el('button', { type: 'button', class: 'btn', onclick: () => { S.keepOld = String(j.id); thread(); } }, 'Keep the old one') : null, local() && j.state === 'failed' ? el('button', { type: 'button', class: 'btn is-plain', onclick: () => sheet('settings') }, 'Check the brain') : null].filter(Boolean));
}
function facts(j, done) { const f = (j.facts || []).map(x => typeof x === 'string' ? x : x.claim || x.text || ''), d = $('facts'); d.hidden = !done || !f.length; if (!d.hidden && d.dataset.n !== f.join('|')) { d.dataset.n = f.join('|'); d.firstElementChild.textContent = f.length === 1 ? 'Check this before you post' : `Check these ${f.length} before you post`; d.lastElementChild.replaceChildren(...f.map(x => el('li', {}, x))); d.open = wide.matches; } }
function said(j, live, line) {
  const box = $('said'); if (!live) return box.replaceChildren(); let log = (j.log || []).filter(l => l.says); if (log.at(-1)?.says === line) log = log.slice(0, -1); const op = ['opener', 'stranger', 'writer'].includes(j.step) && (j.openings || []).length ? j.openings : null; log = log.slice(wide.matches ? (op ? -2 : -5) : op ? -1 : -3);
  const key = l => `${l.step}|${l.says}`, have = new Map([...box.children].map(n => [n.dataset.k, n])), rows = log.map(l => have.get(key(l)) || (() => { const n = el('li', { class: 'is-new' }), pic = el('span'); pic.innerHTML = head(station(l.step).id); n.append(pic, el('span', {}, el('b', {}, `${station(l.step).name} `), l.says)); n.dataset.k = key(l); return n; })());
  if (op) { const k = 'o' + op.map(o => o.text + o.kept).join(); rows.push(have.get(k) || (() => { const kept = op.filter(o => o.kept), cut = op.filter(o => !o.kept), n = el('li', { class: 'lines is-new' }, cut.slice(0, wide.matches ? 3 : 2).map(o => el(o.kept === false ? 's' : 'span', {}, o.text)), kept.slice(0, 1).map(o => el('p', { class: 'kept' }, o.text))); n.dataset.k = k; return n; })()); }
  if (rows.length !== box.children.length || rows.some((r, i) => box.children[i] !== r)) box.replaceChildren(...rows);
}
function turn(ask, j) { // the copy and paste brain: the person carries the words to a chat and back
  const box = $('turn'); box.hidden = !ask; if (!ask) { box.dataset.n = ''; return box.replaceChildren(); } if (box.dataset.n === String(ask.n)) return; box.dataset.n = String(ask.n);
  const area = el('textarea', { rows: '3', 'aria-label': 'The answer from the chat', placeholder: 'Paste the answer here' }), err = el('p', { class: 'error', role: 'alert' }), give = el('button', { type: 'button', class: 'btn', onclick: async () => { const t = area.value.trim(); if (!t) { err.textContent = 'Paste the answer first.'; return area.focus(); } give.setAttribute('aria-disabled', 'true'); err.textContent = ''; try { await api(`/api/jobs/${encodeURIComponent(j.id)}/answer`, { text: t }); box.dataset.n = ''; await refresh(); } catch (e) { err.textContent = sentence(e.message); } give.removeAttribute('aria-disabled'); } }, 'Give it to them'), dot = () => el('span', { class: 'mark-dot', 'aria-hidden': 'true' });
  const cp = el('button', { type: 'button', class: 'btn is-gold', onclick: async () => { cp.textContent = await copy(ask.prompt) ? 'Copied' : 'Press and hold to copy'; setTimeout(() => { cp.textContent = 'Copy this'; }, 2200); } }, 'Copy this'); area.addEventListener('input', () => give.classList.toggle('is-gold', !!area.value.trim()));
  box.replaceChildren(el('p', {}, el('b', {}, ask.title || 'One question')), el('div', { class: 'row' }, dot(), cp), el('div', { class: 'row' }, dot(), el('p', {}, 'Open a new chat in any free chat app and paste it there.')), el('div', { class: 'row' }, dot(), area), give, err, ask.note ? el('p', { class: 'small' }, ask.note) : null);
}
async function copy(s) { try { await navigator.clipboard.writeText(s); return true; } catch { const t = el('textarea', { class: 'sr', readonly: true }); t.value = s; document.body.append(t); t.select(); let ok = false; try { ok = document.execCommand('copy'); } catch { /* old browser */ } t.remove(); return ok; } }

const files = new Map();
async function share(j, btn) {
  const url = `/api/jobs/${encodeURIComponent(j.id)}/video`, no = 'This browser cannot share a video. Press Save, then send it from your photos or files.'; hint(''); if (!navigator.canShare || !navigator.share) { hint(no); return $('save').focus(); }
  await attempt(btn, async () => { let f = files.get(j.id); if (!f) { const r = await fetch(url); if (!r.ok) throw new Error('The video could not be read. Try again.'); f = new File([await r.blob()], 'video.mp4', { type: 'video/mp4' }); files.clear(); files.set(j.id, f); } if (!navigator.canShare({ files: [f] })) { hint(no); return; } try { await navigator.share({ files: [f], title: j.title || '' }); } catch (e) { if (e.name === 'NotAllowedError') hint('It is ready. Press Share once more.'); else if (e.name !== 'AbortError') hint(no); } });
}
$('change').addEventListener('submit', async e => { e.preventDefault(); const t = $('change-text'), msg = t.value.trim(); text($('change-error'), ''); if (!msg) { text($('change-error'), 'Write what should be different.'); return t.focus(); } try { const { id } = await api(`/api/jobs/${encodeURIComponent(S.id)}/change`, { text: msg }); t.value = ''; files.clear(); $('change').hidden = true; await refresh(); if (String(id) !== S.id) { location.hash = `#/v/${encodeURIComponent(id)}`; show(); } scrollTo({ top: 0, behavior: still ? 'auto' : 'smooth' }); $('thread-title').focus({ preventScroll: true }); } catch (x) { text($('change-error'), sentence(x.message)); } });

// ---------- the moment the video arrives ----------
function screen(j, live) {
  const v = $('video'), base = `/api/jobs/${encodeURIComponent(j.id)}`, mark = `${j.id}-${j.finishedAt || j.elapsed || ''}`; v.controls = false; v.muted = true; v.loop = true; $('big-play').hidden = false; if (v.dataset.j !== mark) { v.dataset.j = mark; const q = `?v=${encodeURIComponent(mark)}`; v.poster = `${base}/cover${q}`; v.src = `${base}/video${q}`; } v.setAttribute('aria-label', j.title || 'Your video'); if (!still && !live) v.play().catch(() => {}); document.title = live ? 'Your video is ready' : j.title || 'ExplainKit';
}
$('big-play').addEventListener('click', () => { const v = $('video'); v.currentTime = 0; v.muted = false; v.loop = false; v.controls = true; $('big-play').hidden = true; v.play().catch(() => {}); v.focus({ preventScroll: true }); });
const firstPicture = () => new Promise(ok => { const v = $('video'); if (v.readyState >= 2) return ok(); for (const e of ['loadeddata', 'error']) v.addEventListener(e, ok, { once: true }); setTimeout(ok, 2500); }); // never opens on black, and a broken file never blocks it
async function arrive(j) {
  const stage = $('stage'), dial = $('dial').getBoundingClientRect(), lamp = crew.light(), from = { x: dial.left + dial.width / 2, y: lamp.y, r: 110 };
  S.best.set(S.id, 1); const here = S.id, sp = $('speech'); sp.replaceChildren(el('span', {}, 'It is ready!')); crew.work(null); crew.feel('cheer'); grid.aim({ energy: 1 }); say(`Your video is ready: ${j.title || ''}`); if (!still) { grid.ripple(from.x, from.y, { size: 46, speed: 760, width: 150, life: 1.7 }); }
  S.landing = here; screen(j, true); await Promise.all([new Promise(r => setTimeout(r, still ? 0 : 620)), firstPicture()]); if (S.landing !== here || S.id !== here || S.view !== 'thread') return; S.landing = null;
  stage.classList.remove('is-making', 'is-stopped'); $('thread').classList.remove('is-live', 'is-making-it', 'is-quiet', 'is-asking'); stage.classList.add('is-arriving'); $('thread').classList.add('is-arriving'); $('screen').hidden = false; if (!still) $('video').play().catch(() => {}); $('turn').hidden = true; $('said').replaceChildren(); text($('thread-sub'), `Made in ${clock(j.elapsed ?? spent(S.id))}`); title($('thread-title'), golden(j.title), { fresh: true, wait: 700 }); acts(j, true); facts(j, true); crew.place('behind', stage);
  if (!wide.matches) scrollTo({ top: Math.max(0, stage.getBoundingClientRect().top + scrollY + 6), behavior: still ? 'auto' : 'smooth' });
  if (!still) { const r = $('screen').getBoundingClientRect(), dx = from.x - (r.left + r.width / 2), dy = from.y - (r.top + r.height / 2), full = Math.hypot(r.width, r.height) / 2 + 4; grid.ripple(from.x, from.y, { size: 34, speed: 1100, width: 170, life: 1.5 });
    $('screen').animate([{ transform: `translate(${dx}px, ${dy}px) scale(.72)`, clipPath: 'circle(0px at 50% 50%)', filter: 'brightness(2.4) saturate(.6)' }, { transform: `translate(${dx * .8}px, ${dy * .8}px) scale(.76)`, clipPath: `circle(${from.r * 1.2}px at 50% 50%)`, filter: 'brightness(1.2)', offset: .34 }, { transform: 'none', clipPath: `circle(${full}px at 50% 50%)`, filter: 'none' }], { duration: 1250, easing: 'cubic-bezier(.3, .1, .15, 1)' }); }
  setTimeout(() => { if (S.id === here) crew.feel('awake'); }, still ? 0 : 5200); setTimeout(() => { $('thread').classList.remove('is-arriving'); }, 3200);
}
function burst() { const r = $('home-title').getBoundingClientRect(); grid.ripple(r.left + r.width / 2, r.top + r.height, { size: 40, speed: 700, width: 140, life: 1.6 }); grid.now.energy = 1; }

// ---------- sheets ----------
function sheet(name) { const d = $(name); if (!d.open) d.showModal(); (name === 'phone' ? phone : settings)(); }
for (const n of ['phone', 'settings']) { $(`open-${n}`).addEventListener('click', () => sheet(n)); $(n).addEventListener('click', e => { if (e.target === $(n)) { const r = $(n).getBoundingClientRect(); if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) $(n).close(); } }); }
$('open-update').addEventListener('click', () => { sheet('settings'); $('set-update')?.scrollIntoView(); });
async function phone(ask = { on: true }) {
  const box = $('phone-body'); if (!box.childElementCount) box.append(el('p', { class: 'small' }, 'Making your code')); let d; try { d = await api('/api/phone', ask); } catch (e) { return box.replaceChildren(el('p', { class: 'error' }, sentence(e.message)), el('button', { type: 'button', class: 'btn is-gold', onclick: () => phone() }, 'Try again')); }
  if (ask.on === false) { box.replaceChildren(); $('phone').close(); return refresh(); }
  const qr = d.qr ? el('div', { class: 'qr' }, el('img', { alt: 'The code to scan', src: `data:image/svg+xml;charset=utf-8,${encodeURIComponent(d.qr)}` })) : null, dot = () => el('span', { class: 'mark-dot', 'aria-hidden': 'true' }), link = el('button', { type: 'button', class: 'btn is-plain', onclick: async () => { link.textContent = await copy(d.url) ? 'Copied' : d.url; } }, 'Copy the link instead');
  box.replaceChildren(...[qr, el('ol', { class: 'way' }, el('li', {}, dot(), 'Put the phone on the same Wi-Fi.'), el('li', {}, dot(), 'Point its camera at the code.'), /Windows/.test(navigator.userAgent) ? el('li', {}, dot(), 'If Windows asks, press Allow.') : null), ask.fresh ? el('p', { class: 'good', role: 'status' }, 'New code. The old phones are out.') : null, el('p', { class: 'small' }, 'Whoever scans it can use your app. Do not post it, and turn it off on a Wi-Fi you do not trust.'), el('div', { class: 'row-btns' }, d.url ? link : null, el('button', { type: 'button', class: 'btn is-plain', onclick: () => phone({ on: true, fresh: true }) }, 'New code'), el('button', { type: 'button', class: 'btn is-plain', onclick: () => phone({ on: false }) }, 'Turn it off'))].filter(Boolean));
}
function settings() {
  const s = S.state, box = $('settings-body'), b = el('div', { id: 'brain-set' }), v = s.voice || {}, vs = v.voices || [], keyed = (s.brain?.options || []).find(o => o.ready && o.needs === 'key');
  const parts = [el('section', { class: 'set' }, el('div', { class: 'line' }, el('h3', {}, 'Brain'), el('span', { class: s.brain?.ready ? 'good' : 'error' }, s.brain?.ready ? s.brain.name || 'Ready' : 'Not connected')), b, keyed ? el('button', { type: 'button', class: 'btn is-plain', onclick: e => attempt(e.currentTarget, async () => { await api('/api/settings', { forget: keyed.id }); await refresh(); settings(); }) }, 'Forget my key') : null)];
  if (vs.length > 1) parts.push(el('section', { class: 'set' }, el('h3', {}, 'Voice'), el('div', { class: 'voices', role: 'radiogroup', 'aria-label': 'Voice' }, vs.map(x => el('label', {}, el('input', { type: 'radio', name: 'voice', checked: x.id === v.id || x.name === v.name, onchange: async () => { try { await api('/api/settings', { voice: x.id }); await refresh(); } catch (e) { alertIn(box, e); } } }), el('span', {}, el('b', {}, x.name), x.line ? ` ${x.line}` : ''))))));
  parts.push(el('section', { class: 'set', id: 'set-update' })); box.replaceChildren(...parts); if (s.brain?.ready && !S.others) b.append(el('button', { type: 'button', class: 'btn', onclick: () => { S.others = true; b.replaceChildren(); brain(b, { quiet: true }); } }, 'Change the brain')); else brain(b, { quiet: true }); update();
}
const alertIn = (box, e) => { box.querySelector('.set-error')?.remove(); box.prepend(el('p', { class: 'error set-error', role: 'alert' }, sentence(e.message))); };
async function look4update(force) { try { S.update = await api(`/api/update${force ? '?force=1' : ''}`); } catch { S.update = null; } $('open-update').hidden = !(S.update?.available && S.update.managed !== false && local()); return S.update; }
function updating(d) { const n = $('update-says'); if (n) n.textContent = `${sentence(d.says)}${d.percent == null ? '' : ` ${Math.round(d.percent)}%`}`; }
function update(note) {
  const box = $('set-update'), u = S.update; if (!box) return; const go = el('button', { type: 'button', class: 'btn is-gold' }, 'Update'), look = el('button', { type: 'button', class: 'btn', onclick: async () => { look.setAttribute('aria-disabled', 'true'); look.textContent = 'Looking'; await look4update(true); update(S.update?.problem ? sentence(S.update.problem) : S.update?.available ? '' : 'You have the newest one.'); } }, 'Look for a new one');
  go.addEventListener('click', async () => { if (go.getAttribute('aria-disabled') === 'true') return; go.setAttribute('aria-disabled', 'true'); go.textContent = 'Updating'; st.textContent = 'This can take a few minutes. The page comes back by itself.'; try { const was = S.state.version; await api('/api/update', {}); for (let i = 0; i < 200; i++) { await new Promise(r => setTimeout(r, 1500)); try { const s = await api('/api/state'); if (s.version !== was) return location.reload(); } catch { /* it is starting again */ } } st.textContent = 'It is taking long. Close ExplainKit and open it again.'; } catch (e) { st.textContent = sentence(e.message); go.textContent = 'Update'; go.removeAttribute('aria-disabled'); } });
  const st = el('p', { class: 'small', role: 'status', id: 'update-says' }, note || (u?.wentBack ? `The last update did not start, so you are back on ${u.wentBack.to}.` : '')), can = u?.managed !== false; box.replaceChildren(el('div', { class: 'line' }, el('div', {}, el('h3', {}, 'Update'), el('p', { class: 'small' }, u?.available ? `${u.latest} is ready. You have ${S.state.version}.` : `You have ${S.state.version || 'this version'}.`)), !can ? null : u?.available ? go : look), ...(u?.available ? [el('ul', { class: 'news' }, (u.notes || []).flatMap(n => n.changes || []).slice(0, 5).map(c => el('li', {}, c)))] : []), st);
}

// ---------- time ----------
function tick() { if (S.view === 'thread') { const j = S.jobs.get(S.id); if (j && j.state !== 'done') { text($('clock'), clock(spent(S.id))); if (['thinking', 'drawing'].includes(j.state)) document.title = `${clock(spent(S.id))} ${station(j.step).name}`; } } }
setInterval(() => { tick(); busy(); }, 500);

let last = 0, painted = 0, scrolled = scrollY, breath = 0;
function where() { // where the grid swells right now: behind the one who works, or behind all of them
  const W = innerWidth, H = innerHeight;
  const l = crew.light(); if (S.view === 'thread') { const j = S.jobs.get(S.id), over = j && !unfinished(j) && j.state !== 'done'; if ($('screen').hidden) return { x: l.x, y: l.y, r: Math.min(W * .62, 400 * l.k + 60), swell: 1, solid: 0, gold: 0, dim: over ? .6 : 0, energy: over ? 0 : 1 }; const r = $('screen').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height * .36, r: Math.min(r.height * .62, W * .7), swell: 1, solid: 0, gold: 0, dim: 0, energy: 1 }; }
  const dark = S.view === 'lost' || (S.state && !S.state.brain?.ready); return { x: W / 2, y: l.y, r: Math.min(W * .62, 620, H * .7), swell: 1, solid: 0, gold: 0, dim: dark ? .55 : 0, energy: dark ? .1 : 1 };
}
function loop(t) { // it follows real time: a slow computer shows fewer pictures, not a slower story
  requestAnimationFrame(loop); if (document.hidden || !S.view) return; const dt = Math.min(.25, (t - last) / 1000 || 0); last = t; if (scrollY !== scrolled) { const d = scrollY - scrolled; scrolled = scrollY; grid.now.y -= d; grid.to.y -= d; painted = 0; }
  grid.aim(where()); let a = false; for (let k = dt; k > 0; k -= .04) a = grid.step(Math.min(k, .04)) || a; if (!dt) a = grid.step(0); crew.frame(dt); const idle = !still && S.view !== 'thread' && t - painted > 60; // next to a video being made it rests once it has settled: that computer is busy
  if (a || !painted || idle) { if (S.view !== 'thread') breath += Math.min(100, t - painted); painted = t; grid.draw(breath); }
}
addEventListener('resize', () => { grid.resize(); painted = 0; }); addEventListener('hashchange', () => { show(); }); addEventListener('online', () => { net(); refresh(); }); addEventListener('offline', () => { net(); });
document.addEventListener('visibilitychange', () => { if (!document.hidden && S.state) refresh(); });
$('lost-again').addEventListener('click', e => attempt(e.currentTarget, refresh));

requestAnimationFrame(loop);
refresh().then(ok => { if (!ok) return; const j = jobs().find(x => ['thinking', 'drawing'].includes(x.state)); if (j && !location.hash.startsWith('#/v/')) { history.replaceState(null, '', `#/v/${encodeURIComponent(j.id)}`); show(); } if (local()) look4update(); });
