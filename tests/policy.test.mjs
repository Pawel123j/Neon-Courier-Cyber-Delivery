import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

test('the local game loads its own modules and styles under a restrictive policy', async () => {
  const html = await readFile(new URL('../index.html', import.meta.url), 'utf8');
  const meta = html.match(/<meta http-equiv="Content-Security-Policy" content="([^"]+)">/i);
  assert.ok(meta && meta.index < html.search(/<(?:script|link)\b/i));
  assert.deepEqual(meta[1].split(';').map(part => part.trim()), [
    "default-src 'none'", "script-src 'self'", "style-src 'self'", "img-src 'self'",
    "base-uri 'none'", "form-action 'none'",
  ]);
  assert.doesNotMatch(html, /<script\b(?![^>]*\bsrc=)|<style\b|\son\w+\s*=/i);
  assert.match(html, /<meta name="referrer" content="no-referrer">/i);
});
