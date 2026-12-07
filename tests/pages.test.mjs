import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { execFileSync } from 'node:child_process';
import { readFile, stat } from 'node:fs/promises';
import { resolve, extname, sep, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

// GitHub Pages serves a project site under /<repository>/, not at the domain root.
// Build the real dist/ and serve it only under that prefix, so any asset or module
// that is referenced from the root ("/styles.css") fails here like it would on Pages.
const repo = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const BASE = '/Neon-Courier-Cyber-Delivery/';

function serveUnderPrefix(root) {
  return createServer(async (req, res) => {
    const pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
    if (!pathname.startsWith(BASE)) { res.writeHead(404).end(); return; }
    let path = resolve(root, '.' + pathname.slice(BASE.length - 1));
    if (path !== root && !path.startsWith(root + sep)) { res.writeHead(403).end(); return; }
    try {
      if ((await stat(path)).isDirectory()) path = resolve(path, 'index.html');
      res.writeHead(200, { 'Content-Type': extname(path) === '.js' ? 'text/javascript' : 'application/octet-stream' });
      res.end(await readFile(path));
    } catch { res.writeHead(404).end(); }
  });
}

const htmlRefs = html => [...html.matchAll(/\s(?:src|href)="([^"#]+)"/g)].map(m => m[1]);
const moduleRefs = js => [...js.matchAll(/(?:^|\n)\s*import\s[^'"]*['"]([^'"]+)['"]/g)].map(m => m[1]);

test('built game loads every page asset and module from the repository path on Pages', async () => {
  execFileSync(process.execPath, ['scripts/build.mjs'], { cwd: repo, stdio: 'ignore' });
  const server = serveUnderPrefix(resolve(repo, 'dist'));
  await new Promise(done => server.listen(0, '127.0.0.1', done));
  const origin = `http://127.0.0.1:${server.address().port}`;
  try {
    const page = await fetch(origin + BASE);
    assert.equal(page.status, 200, 'index.html is served at the project path');
    const html = await page.text();
    const queue = htmlRefs(html).map(ref => new URL(ref, origin + BASE));
    assert.ok(queue.some(url => url.pathname.endsWith('/src/main.js')), 'the game entry module is referenced');
    const seen = new Set();
    while (queue.length) {
      const url = queue.shift();
      if (seen.has(url.href)) continue;
      seen.add(url.href);
      assert.ok(url.pathname.startsWith(BASE), `${url.pathname} stays under ${BASE}`);
      const res = await fetch(url);
      assert.equal(res.status, 200, `${url.pathname} loads`);
      if (url.pathname.endsWith('.js')) for (const ref of moduleRefs(await res.text())) queue.push(new URL(ref, url));
    }
    for (const file of ['styles.css', 'favicon.svg', 'src/main.js', 'src/model.js', 'src/render.js', 'src/audio.js']) {
      assert.ok(seen.has(new URL(file, origin + BASE).href), `${file} was requested`);
    }
  } finally {
    server.close();
  }
});
