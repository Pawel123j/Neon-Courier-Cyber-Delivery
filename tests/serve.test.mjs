import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises';
import { networkInterfaces, tmpdir } from 'node:os';
import { join } from 'node:path';
import { createServer } from 'node:net';

// A throwaway site with synthetic "private" files next to the game, served by scripts/serve.mjs.
async function site() {
  const root = await mkdtemp(join(tmpdir(), 'neon-serve-'));
  await writeFile(join(root, 'index.html'), '<!doctype html><title>game</title>');
  await mkdir(join(root, 'src'));
  await writeFile(join(root, 'src', 'model.js'), 'export const ok = 1;');
  await writeFile(join(root, '.env'), 'DEMO_TOKEN=synthetic-not-a-secret');
  await mkdir(join(root, '.git'));
  await writeFile(join(root, '.git', 'config'), '[remote "origin"]\n\turl = https://example.invalid/repo.git');
  await mkdir(join(root, 'src', '.cache'));
  await writeFile(join(root, 'src', '.cache', 'note'), 'synthetic');
  return root;
}
const freePort = () => new Promise(done => { const probe = createServer().listen(0, () => { const { port } = probe.address(); probe.close(() => done(port)); }); });
async function serve(root, env = {}) {
  const port = await freePort();
  const child = spawn(process.execPath, [new URL('../scripts/serve.mjs', import.meta.url).pathname, root], { env: { ...process.env, PORT: String(port), ...env } });
  await new Promise((done, fail) => { child.stdout.once('data', done); child.once('exit', code => fail(new Error(`server exited ${code}`))); });
  return { port, stop: () => child.kill() };
}
const status = async (host, port, path) => {
  try { return (await fetch(`http://${host}:${port}${path}`)).status; } catch { return 'refused'; }
};
const lanAddress = () => Object.values(networkInterfaces()).flat().find(a => a && a.family === 'IPv4' && !a.internal)?.address;

test('the dev server serves the game but no hidden files or folders', async () => {
  const root = await site();
  const server = await serve(root);
  try {
    assert.equal(await status('127.0.0.1', server.port, '/'), 200);
    assert.equal(await status('127.0.0.1', server.port, '/src/model.js'), 200);
    for (const path of ['/.env', '/.git/config', '/src/.cache/note', '/%2egit/config', '/../package.json']) {
      assert.equal(await status('127.0.0.1', server.port, path), 404, path);
    }
  } finally { server.stop(); await rm(root, { recursive: true }); }
});

test('the dev server listens on this machine only unless HOST opts in', async (t) => {
  const lan = lanAddress();
  if (!lan) return t.skip('no non-loopback IPv4 address on this machine');
  const root = await site();
  const local = await serve(root);
  const shared = await serve(root, { HOST: '0.0.0.0' });
  try {
    assert.equal(await status(lan, local.port, '/'), 'refused', 'default: not reachable from the network');
    assert.equal(await status(lan, shared.port, '/'), 200, 'HOST=0.0.0.0: reachable for testing on a phone');
    assert.equal(await status(lan, shared.port, '/.env'), 404, 'hidden files stay hidden when shared');
  } finally { local.stop(); shared.stop(); await rm(root, { recursive: true }); }
});
