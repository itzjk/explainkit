#!/usr/bin/env node
// Makes the folder that people download from. It publishes nothing: you upload the folder.
//   node install/make-release.mjs --kit <explainkit folder> --out <folder> --address https://your.address/explainkit
// The version and what changed come from the top of CHANGES.md. Old versions already in --out stay there.
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir, userInfo } from 'node:os';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import path from 'node:path';
import { changes } from '../app/update.mjs';
import { checkLatest } from './setup.mjs';

const APP = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), sha = f => createHash('sha256').update(readFileSync(f)).digest('hex');
const { values: v } = parseArgs({ options: { kit: { type: 'string' }, out: { type: 'string' }, address: { type: 'string' } } });
const fail = m => { console.error(`error: ${m}`); process.exit(1); };
if (!v.kit || !v.out || !v.address) fail('usage: node install/make-release.mjs --kit <explainkit folder> --out <folder> --address <https address, or a folder for a test>');
if (/['"`$\\\s]/.test(v.address)) fail('the address cannot have quotes, spaces or $'); // it is written inside the installers

const notes = changes(readFileSync(path.join(APP, 'CHANGES.md'), 'utf8')), version = notes[0].version, out = path.resolve(v.out), stage = mkdtempSync(path.join(tmpdir(), 'explainkit-release-'));
const skip = f => /(^|[\\/])(node_modules|\.git|\.github|\.DS_Store|test|out|\.gitignore)$/.test(f) || /\.(before|antes)-[\w-]+(\.\w+)?$/.test(f) || /\.(log|part|new)$/.test(f), copy = (from, to) => cpSync(from, to, { recursive: true, filter: f => !skip(path.relative(APP, f)) && !skip(f) });
try {
  copy(path.join(APP, 'app'), path.join(stage, 'app')); mkdirSync(path.join(stage, 'install', 'icons'), { recursive: true });
  for (const f of ['setup.mjs', 'launch.mjs', 'uninstall.sh', 'uninstall.ps1']) cpSync(path.join(APP, 'install', f), path.join(stage, 'install', f));
  // the icon of the page is also the one of the program
  const png = n => path.join(APP, 'app', 'web', 'icons', `icon-${n}.png`), icons = path.join(stage, 'install', 'icons');
  if (existsSync(png(512))) { const p = readFileSync(png(512)); writeFileSync(path.join(icons, 'icon.png'), p); writeFileSync(path.join(icons, 'icon.icns'), icns(p)); } else console.warn('warning: app/web/icons/icon-512.png is missing, so the program has no icon');
  if (existsSync(png(192))) writeFileSync(path.join(icons, 'icon.ico'), ico(readFileSync(png(192)), 192));
  const readme = existsSync(path.join(APP, 'README.md')) ? readFileSync(path.join(APP, 'README.md'), 'utf8').replaceAll('@ADDRESS@', () => v.address.replace(/\/$/, '')) : null; // the line to paste, with the real address
  const kit = path.resolve(v.kit), pack = JSON.parse(readFileSync(path.join(kit, 'package.json'), 'utf8')); if (pack.name !== 'explainkit') fail(`${kit} is not explainkit`);
  for (const f of [...pack.files, 'package.json', 'package-lock.json']) { if (!existsSync(path.join(kit, f))) fail(`the kit has no ${f}`); mkdirSync(path.dirname(path.join(stage, 'kit', f)), { recursive: true }); copy(path.join(kit, f), path.join(stage, 'kit', f)); }
  if (existsSync(path.join(APP, 'LICENSE'))) cpSync(path.join(APP, 'LICENSE'), path.join(stage, 'LICENSE')); if (readme) writeFileSync(path.join(stage, 'README.md'), readme); if (!existsSync(path.join(stage, 'LICENSE'))) cpSync(path.join(kit, 'LICENSE'), path.join(stage, 'LICENSE'));
  writeFileSync(path.join(stage, 'release.json'), JSON.stringify({ version, notes }, null, 1) + '\n');
  // nothing of the computer that made it may travel inside
  const private_ = [homedir(), userInfo().username].filter(x => x && x.length > 3 && !['root', 'runner', 'user', 'ubuntu'].includes(x)); for (const f of walk(stage)) { const t = readFileSync(f); for (const p of private_) if (t.includes(p)) fail(`${path.relative(stage, f)} holds "${p}", which is private to this computer`); }

  mkdirSync(out, { recursive: true }); const file = `explainkit-${version}.tar.gz`, setup = `setup-${version}.mjs`;
  // the two kinds of tar say it differently: the name of who made it does not travel either
  const gnu = /GNU tar/.test(spawnSync('tar', ['--version'], { encoding: 'utf8' }).stdout), nobody = gnu ? ['--owner=0', '--group=0', '--numeric-owner'] : ['--uid', '0', '--gid', '0', '--uname', '', '--gname', '', '--no-xattrs'];
  const r = spawnSync('tar', [...nobody, '-czf', path.join(out, file), '-C', stage, ...readdirSync(stage)], { stdio: ['ignore', 'inherit', 'inherit'], env: { ...process.env, COPYFILE_DISABLE: '1' } }); if (r.status !== 0) fail('tar did not finish');
  const who = spawnSync('tar', ['-tvzf', path.join(out, file)], { encoding: 'utf8', maxBuffer: 1 << 26 }).stdout; for (const p of private_) if (who.includes(p)) fail(`the list of files holds "${p}"`);
  cpSync(path.join(APP, 'install', 'setup.mjs'), path.join(out, setup)); const latest = { version, file, sha256: sha(path.join(out, file)), bytes: statSync(path.join(out, file)).size, notes }; checkLatest(latest);
  for (const f of ['install.sh', 'install.ps1']) writeFileSync(path.join(out, f), readFileSync(path.join(APP, 'install', f), 'utf8').replace("'@ADDRESS@'", () => `'${v.address}'`).replace("'@SETUP@'", `'${setup}'`).replace("'@SETUP_SHA256@'", `'${sha(path.join(out, setup))}'`));
  if (readme) writeFileSync(path.join(out, 'README.md'), readme);
  writeFileSync(path.join(out, 'latest.json'), JSON.stringify(latest, null, 1) + '\n'); // the last one: until it is there, nobody sees the new version
  console.log(`version ${version}: ${(latest.bytes / 1e6).toFixed(1)} MB in ${out}\n\nMac and Linux:  curl -fsSL ${v.address.replace(/\/$/, '')}/install.sh | sh\nWindows:        powershell -ExecutionPolicy ByPass -c "irm ${v.address.replace(/\/$/, '')}/install.ps1 | iex"\n\nUpload latest.json last.`);
} finally { rmSync(stage, { recursive: true, force: true }); }

function* walk(d) { for (const e of readdirSync(d, { withFileTypes: true })) { const f = path.join(d, e.name); if (e.isDirectory()) yield* walk(f); else yield f; } }
function icns(p) { const b = Buffer.alloc(16); b.write('icns', 0); b.writeUInt32BE(p.length + 16, 4); b.write('ic09', 8); b.writeUInt32BE(p.length + 8, 12); return Buffer.concat([b, p]); }
function ico(p, size) { const b = Buffer.alloc(22); b.writeUInt16LE(1, 2); b.writeUInt16LE(1, 4); b[6] = size; b[7] = size; b.writeUInt16LE(1, 10); b.writeUInt16LE(32, 12); b.writeUInt32LE(p.length, 14); b.writeUInt32LE(22, 18); return Buffer.concat([b, p]); }
