// The list of videos: one is made at a time, the others wait. Every change is written to home/videos/<id>/job.json before anything
// else happens, so closing the program, or a power cut, loses nothing: the work goes on from the last thing that was finished.
import { EventEmitter } from 'node:events';
import { execFile, fork } from 'node:child_process';
import { appendFileSync, copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const WORKER = path.join(path.dirname(fileURLToPath(import.meta.url)), 'worker.mjs');
const SHOWN = ['id', 'text', 'look', 'state', 'step', 'says', 'startedAt', 'seconds', 'error', 'title', 'facts', 'createdAt', 'finishedAt', 'elapsed', 'log', 'openings', 'complaints', 'progress', 'retryAt', 'ask', 'change'];
const KEPT = ['idea.json', 'facts.md', 'script.txt', 'sets.json', 'episode.json', 'project.json', 'mix.json', '.crew/opening.json', 'out/words.json'];
const RUNNING = new Set(['thinking', 'drawing']), ID = /^[a-z0-9]{6,24}(-[a-z0-9]{4,12})?$/;
export const LOOKS = [
  { id: 'toy', name: 'Toy town', line: 'Shiny plastic people with big faces, in a town with one absurd rule.', seconds: 50 },
  { id: 'stick', name: 'Stick people', line: 'Flat people with round white heads. Somebody does an odd thing for a real reason.', seconds: 60 },
  { id: 'wild', name: 'Wild blocks', line: 'Loud and fast. Buildings that really fall.', seconds: 20 },
  { id: 'cinema', name: 'Block cinema', line: 'A block world with the light of a film.', seconds: 55 },
  { id: 'drawn', name: 'Ink cartoon', line: 'A cartoon with ink lines.', seconds: 55 },
];
// a problem that the person caused or can solve: the page shows the sentence
export class Say extends Error { constructor(status, says) { super(says); this.status = status; } }

export function writeWhole(file, text, mode = 0o600) { const part = `${file}.${process.pid}.part`; writeFileSync(part, text, { mode }); renameSync(part, file); }
const clean = (t, n) => (typeof t === 'string' ? t : '').replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, '').trim().slice(0, n);

export class Jobs extends EventEmitter {
  constructor({ home, kit, settings, fake = false, pretendSeconds = 20, worker = WORKER, patience = 5000 }) {
    super(); Object.assign(this, { home, kit, settings, fake, pretendSeconds, worker, patience });
    this.folder = path.join(home, 'videos'); this.all = new Map(); this.child = null; this.now = null; this.timer = null; this.paused = false; this.closed = false; this.finish = null;
    mkdirSync(this.folder, { recursive: true }); this.load();
  }
  dir(job) { return path.join(this.folder, job.id); }

  // ---------- disk ----------
  load() {
    for (const id of readdirSync(this.folder)) {
      if (!ID.test(id)) continue; let job; try { job = JSON.parse(readFileSync(path.join(this.folder, id, 'job.json'), 'utf8')); } catch { continue; }
      if (job?.id !== id || typeof job.text !== 'string') continue; job.work ??= {}; job.log ??= [];
      if (RUNNING.has(job.state) || job.ask) { Object.assign(job, { state: 'waiting', ask: null, says: 'The program was closed. It goes on from where it was.' }); this.note(job); this.save(job); }
      this.all.set(id, job);
    }
  }
  save(job) { try { writeWhole(path.join(this.dir(job), 'job.json'), JSON.stringify(job, null, 1)); return true; } catch { return false; } } // with a full disk the last good copy stays
  note(job) { const last = job.log.at(-1); if (job.says && last?.says !== job.says) job.log = [...job.log, { step: job.step, says: job.says, at: new Date().toISOString() }].slice(-60); }
  tell(job, { log = true, disk = true } = {}) { if (log) this.note(job); if (disk) this.save(job); this.emit('job', this.show(job)); }

  // ---------- what the page sees ----------
  show(job) {
    const out = {}; for (const k of SHOWN) if (job[k] !== undefined && job[k] !== null) out[k] = job[k];
    out.error ??= null; out.facts ??= []; out.title ??= null; out.elapsed = Math.round((job.elapsed || 0) + (this.now?.id === job.id && job.since ? (Date.now() - job.since) / 1000 : 0));
    out.video = existsSync(path.join(this.dir(job), 'video.mp4')); out.canContinue = ['failed', 'stopped'].includes(job.state); return out;
  }
  // the talk of a video that is not being made stays on disk: with hundreds of videos this answer has to stay small
  list() { return [...this.all.values()].sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1)).map(j => { const v = this.show(j); if (['done', 'failed', 'stopped'].includes(j.state)) { delete v.log; delete v.openings; } return v; }); }
  get(id) { const j = typeof id === 'string' && ID.test(id) ? this.all.get(id) : null; if (!j) throw new Say(404, 'That video is not here.'); return j; }
  file(id, name) { const f = path.join(this.dir(this.get(id)), { video: 'video.mp4', cover: 'cover.jpg' }[name]); if (!existsSync(f)) throw new Say(404, name === 'video' ? 'The video is not ready yet.' : 'There is no picture yet.'); return f; }
  get busy() { return !!this.child; }

  // ---------- what the person can do ----------
  add({ text, look, seconds } = {}) {
    const said = clean(text, 2000); if (!said) throw new Say(400, 'Write your idea first.');
    const chosen = LOOKS.find(l => l.id === look) || (look == null || look === '' ? LOOKS[0] : null); if (!chosen) throw new Say(400, 'That look does not exist.');
    const n = Math.round(Number(seconds)), length = seconds == null || seconds === '' ? chosen.seconds : Number.isFinite(n) ? Math.min(180, Math.max(15, n)) : chosen.seconds;
    if ([...this.all.values()].filter(j => j.state === 'waiting').length >= 50) throw new Say(429, 'There are 50 videos waiting already. Let some of them finish first.');
    const job = { id: `${Date.now().toString(36)}-${randomBytes(4).toString('hex')}`, text: said, look: chosen.id, seconds: length, state: 'waiting', step: 'scout', says: this.busy ? 'In the queue. It starts when the one before it is done.' : 'Starting.', createdAt: new Date().toISOString(), startedAt: null, error: null, title: null, facts: [], log: [], work: { phase: 'crew' } };
    try { mkdirSync(path.join(this.dir(job), '.work'), { recursive: true }); } catch (e) { throw e.code === 'ENOSPC' ? new Say(507, 'The disk of this computer is full. Free about 1 GB.') : e; }
    if (!this.save(job)) throw new Say(507, 'The disk of this computer is full. Free about 1 GB.');
    this.all.set(job.id, job); this.tell(job); this.next(); return { id: job.id };
  }
  change(id, text) {
    if (text != null && typeof text !== 'string') throw new Say(400, 'Write what you want to change.');
    const job = this.get(id), said = clean(text, 2000); if (!said) return this.resume(id);
    if (this.now?.id === id || (job.state === 'waiting' && !job.retryAt)) throw new Say(409, 'It is still being made. Wait until it is ready, or stop it first.');
    const dir = this.dir(job), kept = path.join(dir, '.work', 'before'), copy = (a, b) => { for (const n of KEPT) { const to = path.join(b, n); if (!existsSync(path.join(a, n))) { rmSync(to, { force: true }); continue; } mkdirSync(path.dirname(to), { recursive: true }); copyFileSync(path.join(a, n), to); } };
    if (existsSync(path.join(dir, 'idea.json'))) {
      // the change is about the video they watched: a change that was left half done is taken back first
      if (existsSync(kept) && job.work.phase !== 'done') copy(kept, dir); else { rmSync(kept, { recursive: true, force: true }); copy(dir, `${kept}.part`); renameSync(`${kept}.part`, kept); }
      job.work = { ...job.work, phase: 'decide', change: said, redo: null, opening: false };
      for (const n of ['answers', 'paste.json']) rmSync(path.join(dir, '.work', n), { recursive: true, force: true });
    } else job.text = clean(`${job.text}\n${said}`, 4000); // there is no story yet: the words join the message
    Object.assign(job, { change: said, state: 'waiting', step: 'scout', error: null, retryAt: null, progress: null, says: 'I read your change.', complaints: null, openings: null });
    job.work.pretend = 0; job.work.failures = 0; this.tell(job); this.next(); return { id };
  }
  resume(id) {
    const job = this.get(id); if (this.now?.id === id || (job.state === 'waiting' && !job.retryAt)) return { id }; if (job.state === 'done') throw new Say(400, 'Write what you want to change.');
    Object.assign(job, { state: 'waiting', error: null, retryAt: null, says: 'Going on from where it stopped.' }); job.work.failures = 0; this.tell(job); this.next(); return { id };
  }
  answer(id, text) {
    const job = this.get(id), said = (typeof text === 'string' ? text : '').slice(0, 400000); if (!job.ask || this.now?.id !== id || !this.child) throw new Say(409, 'Nobody is waiting for that answer now.'); if (!said.trim()) throw new Say(400, 'Paste the answer first.');
    const { n } = job.ask; job.ask = null; job.state = 'thinking'; job.says = 'Reading your answer.'; this.child.send({ type: 'answer', n, text: said }); this.tell(job); return { id };
  }
  async stop(id) {
    const job = this.get(id); if (['done', 'stopped'].includes(job.state)) return { id };
    if (this.now?.id === id) await this.end();
    if (job.state !== 'done') { Object.assign(job, { state: 'stopped', ask: null, retryAt: null, error: null, says: 'Stopped. Press Continue to go on from here.' }); this.tell(job); } this.next(); return { id };
  }
  // the brain was changed: whatever waited for the old one tries again, and what was thinking goes on with the new one
  async wake({ restart = false } = {}) {
    if (restart && this.now && this.now.state !== 'drawing') { const job = this.now; await this.end(); if (job.state !== 'done') { Object.assign(job, { state: 'waiting', ask: null, retryAt: null, says: 'Going on with the new brain.' }); this.tell(job); } }
    for (const j of this.all.values()) if (j.state === 'waiting' && j.retryAt) { j.retryAt = null; this.tell(j, { log: false }); } this.next();
  }
  pause(on) { this.paused = on; if (!on) this.next(); }
  async close() { this.closed = true; clearTimeout(this.timer); const job = this.now; await this.end(); if (job && job.state !== 'done') { Object.assign(job, { state: 'waiting', ask: null, says: 'The program was closed. It goes on from where it was.' }); this.save(job); } }

  // ---------- one at a time ----------
  next() {
    clearTimeout(this.timer); if (this.child || this.paused || this.closed) return;
    const now = Date.now(), line = [...this.all.values()].filter(j => j.state === 'waiting').sort((a, b) => (a.createdAt < b.createdAt ? -1 : 1)), due = j => (j.retryAt ? Date.parse(j.retryAt) : 0), job = line.find(j => due(j) <= now);
    if (job) return this.start(job);
    if (line.length) { this.timer = setTimeout(() => this.next(), Math.min(60000, Math.max(200, Math.min(...line.map(due)) - now))); this.timer.unref(); } // never longer than a minute: a computer that slept has a late clock
  }
  start(job) {
    const dir = this.dir(job), log = path.join(dir, 'log.txt'), settings = this.settings();
    // its own process group, so that stopping it also stops the programs it started; nothing private goes in the command line
    const child = fork(this.worker, [], { cwd: dir, execArgv: [], detached: process.platform !== 'win32', windowsHide: true, stdio: ['ignore', 'pipe', 'pipe', 'ipc'] });
    this.child = child; this.now = job; let last = null; job.since = Date.now();
    Object.assign(job, { state: 'thinking', startedAt: job.startedAt || new Date().toISOString(), error: null, retryAt: null, finishedAt: null }); this.tell(job, { log: false });
    try { if (statSync(log).size > 2e6) renameSync(log, `${log}.old`); } catch { /* the first time */ }
    const write = d => { try { appendFileSync(log, d); } catch { /* a full disk must not stop the program */ } }; child.stdout.on('data', write); child.stderr.on('data', write);
    // its last word counts when the process has really ended: until then nobody can start it again
    child.on('message', m => { if (last || this.child !== child) return; if (m.type === 'done' || m.type === 'failed') { last = m; slow = setTimeout(() => this.hit(child, 'SIGKILL'), 8000); } else this.hear(job, m); }); let slow = null;
    // the news it sent just before ending can arrive after the end: wait for both
    const ended = new Promise(ok => { child.once('exit', (code, signal) => ok([code, signal])); child.on('error', () => { if (!child.pid) ok([null, 'not started']); }); }), silent = new Promise(ok => { if (!child.connected) ok(); child.once('disconnect', ok); });
    this.finish = Promise.all([ended, silent]).then(([[code, signal]]) => {
      job.elapsed = Math.round((job.elapsed || 0) + (Date.now() - job.since) / 1000); job.since = null;
      if (this.child === child) { this.child = null; this.now = null; }
      clearTimeout(slow);
      if (last?.type === 'done') this.ready(job, last); else if (child.stopped) this.save(job); else if (last) this.trouble(job, last); else this.trouble(job, { kind: 'crash', says: signal === 'SIGKILL' ? 'This computer ran out of memory. Close other programs.' : 'The work stopped by surprise.', detail: `code ${code} ${signal || ''}` });
      if (!child.stopped) this.next();
    });
    child.send({ type: 'start', job, dir, home: this.home, kit: this.kit, settings, fake: this.fake, pretendSeconds: this.pretendSeconds }, () => {});
  }
  hear(job, m) {
    if (m.type === 'work') { Object.assign(job.work, m.work); this.save(job); }
    if (m.type === 'ask') { Object.assign(job, { ask: m.ask, state: 'waiting', says: `Your turn: ${m.ask.title}. Copy the text into a free chat and paste its answer here.` }); this.tell(job); }
    if (m.type === 'step') {
      const had = job.step; job.step = m.step; if (m.state) { job.state = m.state; job.progress = null; } if (m.says) job.says = m.says; if (had !== m.step) job.progress = null;
      for (const k of ['title', 'facts', 'openings', 'complaints', 'look', 'seconds', 'progress']) if (m[k] !== undefined && m[k] !== null) job[k] = m[k];
      if (m.chosen && job.openings) job.openings = job.openings.map((o, i) => ({ ...o, kept: i === m.chosen - 1 })); if (m.kept && job.openings) job.openings = job.openings.map(o => ({ ...o, kept: o.text === m.kept }));
      this.tell(job, { log: !m.quiet, disk: !m.quiet });
    }
  }
  ready(job, m) {
    Object.assign(job, { state: 'done', step: 'render', says: job.change ? 'Your change is in. The video is ready.' : 'Your video is ready.', title: m.title || job.title, finishedAt: new Date().toISOString(), error: null, retryAt: null, progress: null, ask: null }); job.work = { phase: 'done', voiced: job.work.voiced, happened: job.work.happened }; this.tell(job);
  }
  // some problems pass by themselves, others need the person. In both cases what is done stays done.
  trouble(job, { kind, says, retryAt = null, detail = '' }) {
    job.work.last = { kind, detail: String(detail).slice(0, 1200), at: new Date().toISOString() }; job.ask = null; job.progress = null;
    const soft = ['quota', 'offline', 'disk', 'busy', 'closed'].includes(kind); if (!soft) job.work.failures = (job.work.failures || 0) + 1;
    const again = ['answer', 'crash'].includes(kind) && job.work.failures === 1; // a bad answer or a crash gets a second chance alone
    if (soft || again) { const t = again ? Date.now() + this.patience : retryAt || Date.now() + 60000; Object.assign(job, { state: 'waiting', error: null, retryAt: new Date(t).toISOString(), says: again ? `${says.replace(/ Press Continue.*$/, '')} Trying again.` : `${says} Your work is saved.` }); }
    else Object.assign(job, { state: 'failed', error: says, says, retryAt: null });
    this.tell(job);
  }
  // this exact process and the ones it started
  hit(c, s) { try { if (process.platform === 'win32') execFile('taskkill', ['/pid', String(c.pid), '/T', '/F'], () => {}); else process.kill(-c.pid, s); } catch { /* it had already ended */ } }
  async end() {
    const c = this.child; if (!c) return; c.stopped = true;
    this.hit(c, 'SIGTERM'); const slow = setTimeout(() => this.hit(c, 'SIGKILL'), 5000); await this.finish; clearTimeout(slow);
  }
}
