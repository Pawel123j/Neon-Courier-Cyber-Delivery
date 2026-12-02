import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, startGame, step } from '../src/model.js';

// Local stand-in for a 2D canvas. For every draw call it logs the arguments together with the
// canvas state that call actually depends on (transform, alpha, shadow, colours, font), tracking save()/restore().
const USES = {
  clearRect: [], arc: [], moveTo: [], lineTo: [],
  drawImage: ['globalAlpha', 'shadowColor', 'shadowBlur'],
  fillRect: ['globalAlpha', 'shadowColor', 'shadowBlur', 'fillStyle'],
  fill: ['globalAlpha', 'shadowColor', 'shadowBlur', 'fillStyle'],
  strokeRect: ['globalAlpha', 'shadowColor', 'shadowBlur', 'strokeStyle', 'lineWidth', 'lineDash'],
  stroke: ['globalAlpha', 'shadowColor', 'shadowBlur', 'strokeStyle', 'lineWidth', 'lineDash'],
  fillText: ['globalAlpha', 'shadowColor', 'shadowBlur', 'fillStyle', 'font', 'textAlign'],
};
function recordingRenderer(createRenderer) {
  let state = { globalAlpha: 1, shadowColor: 'transparent', shadowBlur: 0, fillStyle: '#000', strokeStyle: '#000', lineWidth: 1, lineDash: '', font: '10px sans-serif', textAlign: 'start', transform: [] };
  const stack = [];
  let log = [];
  const round = value => typeof value === 'number' ? Math.round(value * 1e6) / 1e6 : typeof value;
  const ctx = new Proxy({}, {
    get: (_, name) => {
      if (name === 'save') return () => stack.push(structuredClone(state));
      if (name === 'restore') return () => { state = stack.pop() ?? state; };
      if (name === 'setLineDash') return dash => { state.lineDash = dash.join(','); };
      if (name === 'translate' || name === 'rotate') return (...args) => state.transform.push(`${name}(${args.map(round)})`);
      if (name in USES) return (...args) => log.push({
        op: name, args: args.map(round), transform: state.transform.join(' '),
        ...Object.fromEntries(USES[name].map(key => [key, state[key]])),
      });
      return () => {};
    },
    set: (_, name, value) => { state[name] = value; return true; },
  });
  const draw = createRenderer({ getContext: () => ctx });
  return game => { draw(game); const frame = { log, depth: stack.length, transform: state.transform.length }; log = []; return frame; };
}
globalThis.document = { createElement: () => ({ getContext: () => new Proxy({}, { get: () => () => {}, set: () => true }) }) };
const { createRenderer } = await import('../src/render.js');

const play = (seed, steps) => {
  const game = createGame(seed);
  startGame(game);
  for (const car of game.traffic) car.speed = 0;
  for (let i = 0; i < steps; i++) step(game, i < 60 ? { right: 1, boost: true } : { down: 1 });
  return game;
};

test('a model state always draws the same frame, whatever was drawn before', () => {
  const state = play(7107, 90);
  const untouched = structuredClone(state);
  const fresh = recordingRenderer(createRenderer)(state);
  assert.deepEqual(state, untouched, 'drawing does not change the model');
  assert.equal(fresh.depth, 0, 'every save() has its restore()');
  assert.equal(fresh.transform, 0, 'no translate/rotate outside save()/restore()');

  // 1 s boosted right (285 px/s) and 0.5 s down (175 px/s) from (100, 500); the label sits 27 px under the rider.
  const you = fresh.log.find(call => call.op === 'fillText' && call.args[0] === 'string' && call.args[2] === 500 + 87.5 + 27);
  assert.ok(you && you.args[1] === 385, 'the rider label is drawn at the position the inputs lead to');

  const warmed = recordingRenderer(createRenderer);
  warmed(Object.assign(play(7107, 90), { invincible: 2, elapsed: 1 / 12 }));      // blinking rider, alpha 0.4
  warmed(Object.assign(play(7107, 30), { carrying: true }));                      // drop-off target and parcel
  warmed(Object.assign(play(7107, 10), { phase: 'won', delivered: 3 }));          // no target at all
  assert.deepEqual(warmed(state).log, fresh.log);

  assert.deepEqual(recordingRenderer(createRenderer)(play(7107, 90)).log, fresh.log, 'same seed and inputs, same frame');
  assert.notDeepEqual(recordingRenderer(createRenderer)(play(7108, 90)).log, fresh.log, 'another seed draws other traffic');
  assert.notDeepEqual(recordingRenderer(createRenderer)(play(7107, 91)).log, fresh.log, 'one more step draws another frame');
});
