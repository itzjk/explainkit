// What the launcher starts: the server, with nothing of its own.  node run.mjs --port N --home DIR --kit DIR
import { copyFileSync, existsSync, readFileSync, renameSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import path from 'node:path';
import { start } from './server.mjs';

const { values: v } = parseArgs({ options: { port: { type: 'string' }, home: { type: 'string' }, kit: { type: 'string' }, fake: { type: 'boolean' } } });
let app; try { app = await start({ port: Number(v.port), home: v.home, kit: v.kit, open: false, fake: !!v.fake }); } catch (e) { console.error(`Error: ${e?.message || e}`); process.exit(1); }
if (app.already) { console.error(`Error: these videos are already open at ${app.url}`); process.exit(1); }
process.send?.({ port: app.port });

let leaving = false; const leave = async () => { if (leaving) return; leaving = true; setTimeout(() => process.exit(0), 5000).unref(); await app.close().catch(() => {}); process.exit(0); };
for (const s of ['SIGTERM', 'SIGINT', 'SIGHUP']) process.on(s, leave);
process.on('message', m => { if (m === 'stop') leave(); }); process.on('disconnect', leave); // the launcher is gone: do not stay alone

// Once this version has proved that it works, the launcher and the uninstaller become the ones it brought.
if (process.send && process.env.EXPLAINKIT_DIR) setTimeout(() => {
  const mine = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'install'), root = process.env.EXPLAINKIT_DIR;
  for (const f of ['launch.mjs', 'uninstall.sh', 'uninstall.ps1']) { const a = path.join(mine, f), b = path.join(root, f); try { if (existsSync(b) && existsSync(a) && !readFileSync(a).equals(readFileSync(b))) { copyFileSync(a, b + '.new'); renameSync(b + '.new', b); } } catch { /* the old one still works */ } }
}, 30000).unref();
