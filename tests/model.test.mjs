import test from 'node:test';
import assert from 'node:assert/strict';
import { CONTRACTS, canInteract, createGame, interact, readBest, saveBest, startGame, step, togglePause } from '../src/model.js';

test('seeded shifts generate the same traffic and begin in a clean standby state', () => {
  const first = createGame(42);
  const second = createGame(42);
  assert.deepEqual(first.traffic, second.traffic);
  assert.equal(first.phase, 'ready');
  assert.equal(first.remaining, 150);
  assert.equal(first.delivered, 0);
  assert.equal(first.traffic.length, 9);
  assert.equal(first.integrity, 4);
});

test('the shift clock and movement remain frozen until the shift starts and while paused', () => {
  const game = createGame();
  step(game, { right: 1 }, .05);
  assert.equal(game.player.x, 100);
  assert.equal(game.remaining, 150);

  startGame(game);
  step(game, { right: 1 }, .05);
  assert.ok(game.player.x > 100);
  const x = game.player.x;
  const remaining = game.remaining;
  togglePause(game);
  step(game, { right: 1 }, .05);
  assert.equal(game.player.x, x);
  assert.equal(game.remaining, remaining);
});

test('pickup and delivery require the active objective and score the full route', () => {
  const game = createGame();
  startGame(game);
  assert.equal(interact(game), false);

  game.player = { ...CONTRACTS[0].pickup, angle: 0 };
  assert.equal(canInteract(game), true);
  assert.equal(interact(game), true);
  assert.equal(game.carrying, true);
  assert.equal(interact(game), false, 'a carried package cannot be dropped at its pickup point');

  game.player = { ...CONTRACTS[0].drop, angle: 0 };
  game.energy = 15;
  game.integrity = 2;
  assert.equal(interact(game), true);
  assert.equal(game.delivered, 1);
  assert.equal(game.carrying, false);
  assert.equal(game.energy, 100, 'a delivery restores the boost charge');
  assert.equal(game.integrity, 3, 'a delivery repairs one integrity point');
  assert.equal(game.score, 500 + Math.floor(game.remaining * 2));
});

test('the last delivery wins once and adds the integrity bonus', () => {
  const game = createGame();
  startGame(game);
  game.delivered = 2;
  game.carrying = true;
  game.integrity = 2;
  game.score = 1234;
  game.player = { ...CONTRACTS[2].drop, angle: 0 };
  assert.equal(interact(game), true);
  assert.equal(game.phase, 'won');
  assert.equal(game.delivered, 3);
  assert.equal(game.score, 1234 + 500 + Math.floor(game.remaining * 2) + 450);
  assert.equal(interact(game), false);
});

test('traffic costs one integrity per hit and grants a collision grace period', () => {
  const game = createGame();
  startGame(game);
  for (const car of game.traffic) { car.x = -500; car.y = -500; car.speed = 0; }
  Object.assign(game.traffic[0], { x: game.player.x, y: game.player.y, horizontal: true, speed: 0 });

  step(game, {}, .05);
  assert.equal(game.integrity, 3);
  assert.equal(game.collisions, 1);
  step(game, {}, .05);
  assert.equal(game.integrity, 3);
  assert.equal(game.collisions, 1);
});

test('time expires cleanly and ends the active shift', () => {
  const game = createGame();
  startGame(game);
  game.remaining = .03;
  step(game, {}, .05);
  assert.equal(game.phase, 'lost');
  assert.equal(game.remaining, 0);
  assert.match(game.reason, /city woke up/i);
});

test('best score storage tolerates missing, corrupt, private, and older records', () => {
  const values = new Map();
  const storage = {
    getItem: key => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
  };
  assert.equal(readBest(storage), 0);
  assert.equal(saveBest(storage, 420), 420);
  assert.equal(saveBest(storage, 100), 420);
  values.set('neon-courier-best-v1', 'corrupt');
  assert.equal(readBest(storage), 0);
  assert.equal(saveBest({ getItem: () => { throw new Error('blocked'); }, setItem: () => { throw new Error('blocked'); } }, 95), 95);
  assert.equal(readBest(null), 0);
});

test('identical seeds, inputs, and step counts reproduce the whole shift state', () => {
  const inputs = index => index < 60 ? { right: 1 } : index < 120 ? { right: 1, boost: true } : index < 150 ? {} : { left: 1, up: 1 };
  const play = (seed, steps) => { const game = createGame(seed); startGame(game); for (let i = 0; i < steps; i++) step(game, inputs(i)); return game; };
  const first = play(7107, 180);
  assert.deepEqual(play(7107, 180), first);

  const left = createGame(7107);
  const right = createGame(7107);
  startGame(left); startGame(right);
  for (let i = 0; i < 180; i++) { step(left, inputs(i)); step(right, inputs(i)); }
  assert.deepEqual(left, first, 'interleaving two shifts must not leak state between them');
  assert.deepEqual(right, first);

  // 1 s right at 175 px/s, 1 s boosted at 285 px/s, 0.5 s idle, 0.5 s diagonal up-left.
  assert.ok(Math.abs(first.player.x - (100 + 175 + 285 - 87.5 / Math.SQRT2)) < 1e-6);
  assert.ok(Math.abs(first.energy - 85) < 1e-6);
  assert.ok(Math.abs(first.remaining - 147) < 1e-6);
  assert.notDeepEqual(play(7107, 181), first, 'one more step must change the state');
  assert.notDeepEqual(play(7108, 180).traffic, first.traffic, 'another seed must change the traffic');
});

test('a finished shift keeps its score and state through later steps and actions', () => {
  const won = createGame();
  startGame(won);
  Object.assign(won, { delivered: 2, carrying: true, integrity: 2 });
  won.player = { ...CONTRACTS[2].drop, angle: 0 };
  assert.equal(interact(won), true);
  assert.equal(won.score, 500 + 150 * 2 + 3 * 150);

  const lost = createGame();
  startGame(lost);
  lost.player = { ...CONTRACTS[0].pickup, angle: 0 };
  interact(lost);
  lost.player = { ...CONTRACTS[0].drop, angle: 0 };
  interact(lost);
  lost.integrity = 1;
  for (const car of lost.traffic) Object.assign(car, { x: -500, y: -500, speed: 0 });
  Object.assign(lost.traffic[0], { x: lost.player.x, y: lost.player.y, horizontal: true });
  step(lost, {}, .05);
  assert.equal(lost.phase, 'lost');
  assert.equal(lost.score, 800);

  for (const game of [won, lost]) {
    const final = structuredClone(game);
    game.player = { ...CONTRACTS[1].pickup, angle: 0 };
    final.player = { ...game.player };
    assert.equal(interact(game), false, 'no pickup or delivery after the shift ends');
    for (let i = 0; i < 600; i++) step(game, { right: 1, boost: true }, .05);
    togglePause(game);
    startGame(game);
    assert.deepEqual(game, final);
  }
});

test('a restarted shift starts clean, whatever the previous shift left behind', () => {
  const untouched = structuredClone(createGame());
  const contracts = structuredClone(CONTRACTS);

  const played = createGame();
  startGame(played);
  for (let i = 0; i < 90; i++) step(played, { right: 1, boost: true });
  played.player.x = CONTRACTS[0].pickup.x; played.player.y = CONTRACTS[0].pickup.y;
  interact(played);
  played.player.x = CONTRACTS[0].drop.x; played.player.y = CONTRACTS[0].drop.y;
  interact(played);
  played.integrity = 1;
  Object.assign(played.traffic[0], { x: played.player.x, y: played.player.y, horizontal: true, speed: 0 });
  step(played, {}, .05);
  assert.equal(played.phase, 'lost');

  const restarted = createGame();
  assert.deepEqual(restarted, untouched);
  assert.deepEqual(CONTRACTS, contracts, 'a shift must not rewrite the contract list');
  assert.deepEqual(
    { phase: restarted.phase, remaining: restarted.remaining, score: restarted.score, delivered: restarted.delivered, carrying: restarted.carrying, integrity: restarted.integrity, energy: restarted.energy, collisions: restarted.collisions, events: restarted.events, player: restarted.player },
    { phase: 'ready', remaining: 150, score: 0, delivered: 0, carrying: false, integrity: 4, energy: 100, collisions: 0, events: [], player: { x: 100, y: 500, angle: 0 } },
  );
  startGame(restarted);
  assert.equal(restarted.phase, 'playing');
});
