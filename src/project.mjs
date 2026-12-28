// Reads a project folder and turns script + timings + plan into what the renderer needs:
// shots (where each one starts and ends), captions and the overlay config.
import { readFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { norm } from './util.mjs';
import { scriptText, estimateWords, readWords } from './align.mjs';
import { DEFAULT_OUTPUT, layoutFor } from './output.mjs';
import { CATALOG, isLoud, readEpisode, checkEpisode, timeEpisode, episodeHits } from './blocks.mjs';

// parse raw script text (before stripping markers) to find which normalized word tokens are marked with *word*
export function markedSet(raw) {
  const noComments = raw.replace(/\r/g, '').split('\n').filter(l => !/^\s*#/.test(l)).join('\n');
  const s = new Set();
  for (const m of noComments.matchAll(/\*([^*]+)\*/g)) {
    norm(m[1]).split(' ').filter(Boolean).forEach(t => s.add(t));
  }
  return s;
}

// words that never end a caption on their own: they move to the next caption
export const FUNCTION_WORDS = {
  en: /^(THE|A|AN|OF|TO|IN|ON|AT|FOR|AND|OR|BUT|WITH|FROM|BY|HIS|HER|ITS|THEIR|YOUR|MY|OUR|IS|WAS|THAT|THIS|NO|NOT)$/,
  es: /^(DE|DEL|A|AL|EN|QUE|Y|EL|LA|LOS|LAS|UN|UNA|POR|PARA|CON|SU|TU|SUS|MI|SE|LO|LE|NO|MÁS|UNOS|UNAS|MIS|TUS|ESTE|ESTA|ESTOS|ESTAS|ESE|ESA|ESOS|ESAS|SIN|SOBRE|ENTRE|DESDE|HASTA|HACIA|SEGÚN|O|E|U|NI|PERO|COMO|SI|CUANDO|PORQUE|AUNQUE|MIENTRAS|ME|TE|NOS|LES|ES|ERA|FUE|MUY|TAN)$/,
  pt: /^(O|A|OS|AS|UM|UMA|UNS|UMAS|AO|AOS|À|ÀS|DO|DA|DOS|DAS|NO|NA|NOS|NAS|NUM|NUMA|NUNS|NUMAS|PELO|PELA|PELOS|PELAS|DUM|DUMA|PRA|PRO|ESTE|ESTA|ESSE|ESSA|NESTE|NESTA|NESSE|NESSA|DESTE|DESTA|DESSE|DESSA|DE|EM|POR|PARA|COM|SEM|SOB|SOBRE|ENTRE|ATÉ|DESDE|E|OU|MAS|NEM|QUE|SE|COMO|QUANDO|PORQUE|POIS|EMBORA|ENQUANTO|MEU|MINHA|MEUS|MINHAS|TEU|TUA|TEUS|TUAS|SEU|SUA|SEUS|SUAS|NOSSO|NOSSA|NOSSOS|NOSSAS|ME|TE|LHE|LHES|NÃO|MAIS|TÃO|É|ERA|FOI)$/,
  fr: /^(LE|LA|LES|UN|UNE|DES|DU|AU|AUX|DE|À|EN|DANS|SUR|SOUS|PAR|POUR|AVEC|SANS|CHEZ|ENTRE|VERS|PENDANT|DEPUIS|SELON|ET|OU|MAIS|NI|CAR|QUE|SI|QUAND|COMME|LORSQUE|PUISQUE|CE|CET|CETTE|CES|MON|MA|MES|TON|TA|TES|SON|SA|SES|NOTRE|VOTRE|LEUR|NOS|VOS|LEURS|JE|TU|IL|ILS|ON|ME|TE|SE|NE|QUI|DONT|EST|ÉTAIT|TRÈS|QU['‘’](IL|ILS|ELLE|ELLES|ON|UN|UNE)|D['‘’](UN|UNE)|S['‘’](IL|ILS|EST)|J['‘’]AI|C['‘’]EST|N['‘’](EST|A|ONT))$/,
  de: /^(DER|DIE|DAS|DEN|DEM|DES|EIN|EINE|EINEN|EINEM|EINER|EINES|AN|AUF|AUS|BEI|BIS|DURCH|FÜR|GEGEN|IN|MIT|NACH|NEBEN|OHNE|SEIT|ÜBER|UM|UNTER|VON|VOM|VOR|ZU|ZUM|ZUR|ZWISCHEN|UND|ABER|ODER|DOCH|DENN|SONDERN|WEIL|DASS|WENN|OB|ALS|DA|OBWOHL|WÄHREND|NOCH|NUR|ICH|DU|ER|SIE|ES|WIR|IHR|MAN|MIR|DIR|IHN|IHM|UNS|EUCH|MEIN|MEINE|MEINEN|MEINEM|MEINER|DEIN|DEINE|DEINEN|DEINEM|DEINER|SEIN|SEINE|SEINEN|SEINEM|SEINER|UNSER|UNSERE|UNSEREN|UNSEREM|UNSERER|NICHT|KEIN|KEINE|KEINEN|KEINEM|KEINER|HAT|HATTE|IST|WAR|WIRD|WURDE|WORDEN)$/,
};

export const DEFAULTS = {
  script: 'script.txt', audio: null, words: null, plan: 'plan.js', episode: null, look: 'flat', scenes: [], fixes: [],
  captions: true, pulse: false, reframes: true, labelY: null, captionY: null, tail: 1.8, language: 'en', wordsPerSecond: 2.6,
  output: DEFAULT_OUTPUT,
};

export function loadConfig(dir, overrides = {}) {
  const file = path.join(dir, 'project.json');
  if (!existsSync(file)) throw new Error(`${file} not found. Is "${dir}" an explainkit project? Create one with: explainkit new ${dir}`);
  const cfg = Object.assign({}, DEFAULTS, JSON.parse(readFileSync(file, 'utf8')), overrides);
  const abs = p => (p ? path.resolve(dir, p) : null);
  const audio = abs(cfg.audio);
  const layout = layoutFor(cfg.output, cfg);
  return { ...cfg, output: layout.name, layout, dir, audioFile: audio && existsSync(audio) ? audio : null,
    scriptFile: abs(cfg.script), planFile: abs(cfg.plan), episodeFile: abs(cfg.episode), sceneFiles: cfg.scenes.map(abs),
    wordsFile: cfg.words ? abs(cfg.words) : path.join(dir, 'out', 'words.json') };
}

// words: the file if there is one, otherwise an estimate from the script (and the audio length when there is audio)
export function loadWords(cfg) {
  if (existsSync(cfg.wordsFile)) return { words: readWords(cfg.wordsFile), source: 'file' };
  if (!existsSync(cfg.scriptFile)) throw new Error(`no words file and no script at ${cfg.scriptFile}`);
  const text = scriptText(readFileSync(cfg.scriptFile, 'utf8'));
  return { words: estimateWords(text, { audio: cfg.audioFile, wps: cfg.wordsPerSecond }), source: cfg.audioFile ? 'estimate-from-audio' : 'estimate-from-script' };
}

export function parsePlan(source) {
  const plan = new Function(source + ';return PLAN;')();
  if (!Array.isArray(plan) || !plan.length) throw new Error('plan.js must define const PLAN = [ ... ] with at least one shot');
  return plan.map((row, i) => {
    const r = Array.isArray(row) ? { at: row[0], scene: row[1], params: row[2], label: row[3], pulse: row[4] } : row;
    if (!r.at || !r.scene) throw new Error(`plan.js row ${i + 1}: needs an anchor (the words where the shot starts) and a scene name`);
    return r;
  });
}

export function prepare(dir, overrides = {}) {
  const cfg = loadConfig(dir, overrides);
  const { words: raw, source } = loadWords(cfg);
  const pal = raw.map(w => ({ txt: w.text, s: w.start, e: w.end }));
  // a hyphenated word ("twenty-eight") counts as two tokens, so anchors can be written the way the script reads
  const tok = [], owner = [];
  pal.forEach((w, i) => norm(w.txt).split(' ').filter(Boolean).forEach(t => { tok.push(t); owner.push(i); }));
  const end = pal[pal.length - 1].e + cfg.tail;
  // a block-world project has an episode.json instead of a plan.js: its shots are the plan
  let episode = cfg.episodeFile ? readEpisode(cfg.episodeFile) : null;
  if (episode && CATALOG.looks.includes(cfg.look)) episode = { ...episode, look: cfg.look };
  if (episode) { const c = checkEpisode(episode, { script: pal.map(w => w.txt).join(' ') }); if (c.errors.length) throw new Error(`${path.basename(cfg.episodeFile)} has ${c.errors.length} problem(s):\n  - ${c.errors.join('\n  - ')}`); }
  const plan = episode ? episode.shots.map((s, i) => ({ at: s.say, scene: 'blocks', params: { shot: i }, label: s.label })) : parsePlan(readFileSync(cfg.planFile, 'utf8'));
  // each shot starts where its anchor is spoken, always searching after the previous anchor
  let from = 0; const shots = [];
  for (const r of plan) {
    const a = norm(r.at).split(' ').filter(Boolean);
    let idx = -1;
    for (let i = from; i <= tok.length - a.length; i++) if (a.every((t, k) => tok[i + k] === t)) { idx = i; break; }
    if (idx < 0) throw new Error(`Anchor not found after word ${owner[from] ?? from} ("${pal[owner[from] ?? 0]?.txt}"): "${r.at}". Anchors are consecutive words from the script, in order. Word timings come from: ${source}.`);
    shots.push({ s: Math.max(0, pal[owner[idx]].s - .08), scene: r.scene, params: r.params, label: r.label || null, bpm: r.pulse });
    from = idx + a.length;
  }
  shots[0].s = 0;
  shots.forEach((sh, i) => { sh.e = i + 1 < shots.length ? shots[i + 1].s : end; });
  if (episode) episode = timeEpisode(episode, shots, tok, owner, raw);
  const style = cfg.captionStyle || (isLoud(episode?.look) ? 'word' : 'phrase');
  if (style === 'word' && cfg.captionY == null) cfg.layout = { ...cfg.layout, captionY: Math.round(cfg.layout.height * .69) };
  const scriptRaw = existsSync(cfg.scriptFile) ? readFileSync(cfg.scriptFile, 'utf8') : '';
  return { shots, caps: captions(pal, { ...cfg, captionStyle: style, marks: markedSet(scriptRaw) }), fin: end, source, layout: cfg.layout, config: { captionStyle: style, captions: cfg.captions, pulse: cfg.pulse, reframes: cfg.reframes, look: episode ? 'flat' : cfg.look, layout: cfg.layout }, sceneFiles: cfg.sceneFiles, cfg, words: raw, episode, hits: episode ? episodeHits(episode, shots) : [] };
}

// captions: 1-3 words, cut at punctuation, at pauses longer than 0.35 s and past 15 characters
// cfg.marks (Set) — normalized tokens that appear with *word* in the script; matching word gets hi (0-based index)
export function captions(pal, cfg) {
  const marks = cfg.marks;
  // one word each, written the way it is said; it stays until the next one starts
  if (cfg.captionStyle === 'word') return pal.map((w, i) => { let t = w.txt.replace(/^[“"'(]+|[.,;:"”)]+$/g, ''); const f = cfg.fixes.find(a => (a.wholeWord ? t.toUpperCase() === a.from.toUpperCase() : t.toUpperCase().includes(a.from.toUpperCase()))); if (f) t = f.wholeWord ? f.to : t.replace(new RegExp(f.from.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i'), f.to); const next = pal[i + 1]; return { s: w.s, e: next ? Math.min(next.s, w.e + .5) : w.e + .6, txt: t, ...(marks?.has(norm(w.txt)) && { hi: 0 }) }; }).filter(c => c.txt);
  const used = cfg.fixes.map(() => 0), caps = []; let cur = null;
  const FUNC = FUNCTION_WORDS[cfg.language] || FUNCTION_WORDS.en;
  pal.forEach((w, i) => {
    let t = w.txt.toUpperCase();
    const bare = t.replace(/[.,;:?!"']/g, '');
    // fixes: change how a word is written in captions. wholeWord matches the entire word, otherwise any part of it. First match wins.
    const r = cfg.fixes.findIndex((a, k) => (a.wholeWord ? bare === a.from.toUpperCase() : t.includes(a.from.toUpperCase())) && (!a.times || used[k] < a.times));
    if (r >= 0) { used[r]++; const a = cfg.fixes[r]; t = a.wholeWord ? t.replace(bare, a.to.toUpperCase()) : t.replace(a.from.toUpperCase(), a.to.toUpperCase()); }
    if (cfg.language === 'es') t = t.replace(/(\d),(\d{3})/g, '$1.$2');
    t = t.replace(/[.,;:]+$/, '');
    if (!t.replace(/[.,;:?!"']/g, '')) return; // a fix to "" removes the word
    if (!cur) cur = { s: w.s, e: w.e, ws: [], ts: [], marked: [] };
    cur.ws.push(t); cur.ts.push(w.s); cur.marked.push(!!marks && marks.has(norm(bare))); cur.e = w.e;
    const next = pal[i + 1], punct = /[.,;:?!]$/.test(w.txt);
    const cut = punct || cur.ws.length >= 3 || cur.ws.join(' ').length > 15 || !next || next.s - w.e > .35;
    if (cut && next && !punct && cur.ws.length > 1 && FUNC.test(cur.ws[cur.ws.length - 1])) {
      let k = cur.ws.length - 1;
      while (k > 1 && FUNC.test(cur.ws[k - 1])) k--;
      const hi = cur.marked.slice(0, k).indexOf(true);
      caps.push({ s: cur.s, e: cur.ts[k], txt: cur.ws.slice(0, k).join(' '), ...(hi >= 0 && { hi }) });
      cur = { s: cur.ts[k], e: w.e, ws: cur.ws.slice(k), ts: cur.ts.slice(k), marked: cur.marked.slice(k) }; return;
    }
    if (cut) {
      const hi = cur.marked.indexOf(true);
      caps.push({ s: cur.s, e: next ? Math.min(next.s, cur.e + .6) : cur.e + .6, txt: cur.ws.join(' '), ...(hi >= 0 && { hi }) }); cur = null;
    }
  });
  return caps;
}
