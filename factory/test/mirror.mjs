// A download page for tests: serves a folder with byte ranges, and can drop the line on purpose.
//   node test/mirror.mjs <folder> <port>      POST /cut/<bytes>/<times>  drops the next <times> big answers after <bytes>
import { createServer } from 'node:http';
import { createReadStream, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

export function mirror(folder, { log = () => {} } = {}) {
  const cut = { after: 0, times: 0 };
  const server = createServer((req, res) => {
    const m = /^\/cut\/(\d+)\/(\d+)$/.exec(req.url); if (m) { cut.after = Number(m[1]); cut.times = Number(m[2]); return res.end('ok'); }
    const file = path.join(folder, path.basename(decodeURIComponent(new URL(req.url, 'http://x').pathname))); let size; try { size = statSync(file).size; } catch { res.writeHead(404); return res.end(); }
    const r = /^bytes=(\d+)-$/.exec(req.headers.range || ''), from = r ? Number(r[1]) : 0; log(`${path.basename(file)} from ${from}`);
    if (from >= size) { res.writeHead(416, { 'content-range': `bytes */${size}` }); return res.end(); }
    res.writeHead(r ? 206 : 200, { 'content-length': size - from, 'accept-ranges': 'bytes', ...(r ? { 'content-range': `bytes ${from}-${size - 1}/${size}` } : {}) });
    const drop = cut.times > 0 && size - from > cut.after; if (drop) cut.times--; const s = createReadStream(file, { start: from, end: drop ? from + cut.after - 1 : size - 1 });
    if (drop) { s.on('end', () => setTimeout(() => res.destroy(), 50)); s.pipe(res, { end: false }); } else s.pipe(res); return undefined;
  });
  return { server, cut };
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) mirror(path.resolve(process.argv[2]), { log: l => console.log(l) }).server.listen(Number(process.argv[3]), '127.0.0.1');
