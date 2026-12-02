import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { resolve, extname, sep } from 'node:path';
const root = resolve(process.argv[2] || '.');
const port = Number(process.env.PORT || 4173);
// Loopback by default: set HOST=0.0.0.0 to reach the game from a phone on the same network.
const host = process.env.HOST || '127.0.0.1';
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.json': 'application/json' };
createServer(async (req, res) => {
  try {
    const pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
    // The dev server serves the repository root: never hand out .git, .env or other hidden files.
    if (pathname.split('/').some(segment => segment.startsWith('.'))) throw new Error('hidden');
    let path = resolve(root, '.' + pathname);
    if (path !== root && !path.startsWith(root + sep)) { res.writeHead(403).end(); return; }
    if ((await stat(path)).isDirectory()) path = resolve(path, 'index.html');
    const file = await readFile(path);
    res.writeHead(200, { 'Content-Type': types[extname(path)] || 'application/octet-stream', 'Cache-Control': 'no-cache' }); res.end(file);
  } catch { res.writeHead(404).end('Not found'); }
}).listen(port, host, () => console.log(`Neon Courier · http://${host === '127.0.0.1' || host === '0.0.0.0' ? 'localhost' : host}:${port}`));
