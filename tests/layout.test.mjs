import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const html = await readFile(new URL('../index.html', import.meta.url), 'utf8');
const section = (name) => {
  const start = html.indexOf(`<section class="${name}"`);
  assert.notEqual(start, -1, `missing section.${name}`);
  return html.slice(start, html.indexOf('</section>', start));
};

// On a phone the dashboard is ~450 px tall. Touch controls placed after it are off screen once the shift starts,
// and on 375x667 or 360x740 they can never share the screen with the map. They belong right under the map.
test('touch controls sit in the playfield, directly under the map', () => {
  const playfield = section('playfield');
  const canvas = playfield.indexOf('id="game"');
  const controls = playfield.indexOf('class="touch-controls"');
  assert.ok(canvas !== -1 && controls > canvas, 'touch controls follow the canvas inside section.playfield');
  for (const control of ['up', 'left', 'down', 'right', 'boost']) {
    assert.equal(html.split(`data-control="${control}"`).length - 1, 1, `one ${control} control`);
    assert.ok(playfield.includes(`data-control="${control}"`), `${control} is part of the playfield`);
  }
  assert.ok(playfield.includes('id="touch-interact"'), 'pick up / drop is part of the playfield');
  assert.ok(!html.slice(html.indexOf('<aside class="dashboard"')).includes('class="touch-controls"'), 'no second copy after the dashboard');
});
