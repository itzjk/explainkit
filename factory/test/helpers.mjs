// A pretend model and small tools for the tests. Nothing here talks to the internet.
import { createServer } from 'node:http';
import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { findKit } from '../app/server.mjs';

// everything a test writes, and what the programs it starts leave behind, goes in one folder that is deleted at the end
const ROOT = mkdtempSync(path.join(tmpdir(), 'factory-test-')); for (const k of ['TMPDIR', 'TEMP', 'TMP']) process.env[k] = ROOT;
process.on('exit', () => { try { rmSync(ROOT, { recursive: true, force: true, maxRetries: 3 }); } catch { /* Windows may still hold a file */ } });
export const KIT = findKit(), folder = name => mkdtempSync(path.join(ROOT, `${name}-`)), wait = ms => new Promise(r => { setTimeout(r, ms); });
export async function until(what, { for: ms = 15000, every = 40, why = 'it never happened' } = {}) { const end = Date.now() + ms; for (;;) { const v = await what(); if (v) return v; if (Date.now() > end) throw new Error(typeof why === 'function' ? why() : why); await wait(every); } }

// right answers for every agent of the crew, taken from the example of the kit
export function answers() {
  const here = path.join(KIT, 'examples', 'blocks'), episode = JSON.parse(readFileSync(path.join(here, 'episode.json'), 'utf8')), script = readFileSync(path.join(here, 'script.txt'), 'utf8').trim(); episode.sets.home.time = 'sunset';
  const facts = ['a', 'b', 'c', 'd'].map(x => ({ claim: `fact ${x}`, why: 'it is written down' })), first = script.split(/(?<=[.!?])\s+/)[0];
  return { script, episode, scout: { title: 'One dark block', belief: 'light is enough', truth: 'the roof counts', hook: 'Your house is not safe.', ending: 'one torch', beats: ['a', 'b', 'c', 'd', 'e'], facts, world: 'a house', mood: 'curious', searched: [] },
    checker: { facts: facts.map((f, i) => ({ claim: f.claim, verdict: i === 3 ? 'drop' : 'true', use: i === 3 ? '' : f.claim, note: i === 3 ? 'a myth' : '' })), idea_survives: true, why: 'x' },
    opener: { moment: 'night', openings: ['Your house is safe.', first], best: 'Your house is safe tonight, probably.', second: 'x' }, stranger: { top: [{ n: 2, about: 'a', why: 'I have a house too.' }] }, writer: script, editor: { ready: true, problems: [] },
    builder: { cast: episode.cast, sets: episode.sets }, director: { shots: episode.shots }, reviewer: { ready: true, problems: [] }, decider: { part: 'shots', opening: false, look: null, seconds: null, says: 'I will move the camera closer.' } };
}
// who is being asked: every agent's text starts in its own way
const starts = () => Object.fromEntries(readdirSync(path.join(KIT, 'agents')).filter(f => f.endsWith('.md')).map(f => [f.slice(0, -3), readFileSync(path.join(KIT, 'agents', f), 'utf8').split('{{')[0].slice(0, 60)]));

// speaks like a local model program: a list of models, and an answer in pieces
export async function fakeModel({ say = answers(), port = 0, slow = 0 } = {}) {
  const heard = [], known = starts(), app = { heard, say, slow, broken: null };
  const server = createServer((req, res) => {
    let body = ''; req.on('data', d => { body += d; }); req.on('end', async () => {
      if (req.url === '/api/tags') return res.end(JSON.stringify({ models: [{ name: 'nomic-embed-text:latest' }, { name: 'llama3.1:8b' }] }));
      const q = JSON.parse(body), agent = Object.keys(known).find(k => q.prompt.startsWith(known[k])) || (q.prompt.startsWith('A small crew made') ? 'decider' : '?');
      if (app.broken) return app.broken(agent, res); heard.push({ agent, prompt: q.prompt, format: q.format, options: q.options }); let v = app.say[agent]; if (typeof v === 'function') v = v(heard.filter(h => h.agent === agent).length, q.prompt); const text = typeof v === 'string' ? v : JSON.stringify(v ?? {});
      if (app.slow) await wait(app.slow); const half = Math.ceil(text.length / 2); res.write(`${JSON.stringify({ response: text.slice(0, half), done: false })}\n`); res.end(`${JSON.stringify({ response: text.slice(half), done: false })}\n${JSON.stringify({ response: '', done: true })}\n`);
    });
  });
  await new Promise(ok => { server.listen(port, '127.0.0.1', ok); }); app.port = server.address().port; app.url = `http://127.0.0.1:${app.port}`; app.close = () => new Promise(ok => { server.close(ok); server.closeAllConnections(); }); app.names = () => heard.map(h => h.agent); return app;
}
// at this step or a later one: on a busy computer a short step can pass between two looks
const ORDER = ['scout', 'checker', 'opener', 'stranger', 'writer', 'editor', 'builder', 'director', 'reviewer', 'voice', 'render'];
export const past = (job, step) => job.state !== 'done' && ORDER.indexOf(job.step) >= ORDER.indexOf(step);
