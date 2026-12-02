import test from 'node:test';
import assert from 'node:assert/strict';
import { WORLD, createGame, startGame, step } from '../src/model.js';

// Local stand-in for a 2D canvas: records text draw calls, ignores everything else.
function recordingCanvas() {
  const texts = [];
  const context = new Proxy({}, {
    get: (target, name) => name === 'fillText' ? (text, x, y) => texts.push({ text, x, y }) : target[name] ?? (() => {}),
    set: (target, name, value) => { target[name] = value; return true; },
  });
  return { texts, canvas: { getContext: () => context } };
}
globalThis.document = { createElement: () => ({ getContext: () => new Proxy({}, { get: () => () => {}, set: () => true }) }) };
const { createRenderer } = await import('../src/render.js');

const GLYPH_HEIGHT = 7; // 9px monospace capitals, measured in Chromium (rows 520–526 for a 527 baseline).
function playerLabel(game) {
  const { texts, canvas } = recordingCanvas();
  createRenderer(canvas)(game);
  return texts.find(t => t.text === 'YOU');
}

test('the player label keeps its place under the rider away from the edge', () => {
  const game = createGame();
  assert.deepEqual(playerLabel(game), { text: 'YOU', x: 100, y: 527 });
  game.player.y = WORLD.height - 27;
  assert.equal(playerLabel(game).y, WORLD.height, 'a label that still fits stays below');
});

test('the player label stays on the canvas when the rider reaches the bottom edge', () => {
  const game = createGame();
  startGame(game);
  for (const car of game.traffic) Object.assign(car, { x: -999, y: -999, speed: 0 });
  let lowest = 0;
  for (let i = 0; i < 400; i++) {
    step(game, { down: 1 });
    const label = playerLabel(game);
    assert.ok(label.y - GLYPH_HEIGHT >= 0 && label.y <= WORLD.height, `label at y=${label.y} for rider at y=${game.player.y}`);
    assert.ok(Math.abs(label.y - game.player.y) >= 20, 'the label does not cover the rider');
    lowest = Math.max(lowest, game.player.y);
  }
  assert.equal(lowest, WORLD.height - 18, 'the rider really reached the clamp at the bottom edge');
});
