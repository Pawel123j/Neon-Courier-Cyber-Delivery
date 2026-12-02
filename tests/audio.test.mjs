import test from 'node:test';
import assert from 'node:assert/strict';
import { Synth } from '../src/audio.js';

// Local stand-in for Web Audio: records created contexts and the oscillators that start.
function installFakeAudio({ resumeFails = false, constructorThrows = false } = {}) {
  const fake = { contexts: 0, notes: [] };
  class FakeAudioContext {
    constructor() {
      if (constructorThrows) throw new Error('NotSupportedError');
      fake.contexts++; this.state = 'suspended'; this.currentTime = 0; this.destination = {};
    }
    async resume() { if (resumeFails) throw new Error('NotAllowedError'); this.state = 'running'; }
    createOscillator() {
      const oscillator = { type: '', frequency: {}, connect() {}, stop() {}, start: () => fake.notes.push(`${oscillator.type} ${oscillator.frequency.value}`) };
      return oscillator;
    }
    createGain() { return { gain: { setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect() {} }; }
  }
  globalThis.window = { AudioContext: FakeAudioContext };
  return fake;
}
const take = fake => fake.notes.splice(0);

test('no audio context exists and nothing plays before the player turns sound on', () => {
  const fake = installFakeAudio();
  const synth = new Synth();
  for (const event of ['pickup', 'delivery', 'hit']) synth.play(event);
  assert.equal(fake.contexts, 0);
  assert.deepEqual(take(fake), []);
});

test('turning sound on starts one context, confirms with a chime, and plays game events', async () => {
  const fake = installFakeAudio();
  const synth = new Synth();
  assert.equal(await synth.toggle(), true);
  assert.equal(fake.contexts, 1);
  assert.deepEqual(take(fake), ['sine 440', 'sine 660'], 'confirmation chime');
  synth.play('delivery');
  assert.deepEqual(take(fake), ['sine 440', 'sine 554', 'sine 660', 'sine 880']);
  synth.play('hit');
  assert.deepEqual(take(fake), ['sawtooth 120', 'sawtooth 70']);

  assert.equal(await synth.toggle(), false);
  synth.play('pickup');
  assert.deepEqual(take(fake), [], 'silent while off');
  assert.equal(await synth.toggle(), true);
  assert.equal(fake.contexts, 1, 'the context is reused, not recreated');
  assert.deepEqual(take(fake), ['sine 440', 'sine 660']);
});

for (const [name, setup] of [
  ['the browser has no Web Audio', () => { installFakeAudio(); globalThis.window = {}; }],
  ['the browser refuses to resume audio', () => installFakeAudio({ resumeFails: true })],
  ['the browser cannot create an audio context', () => installFakeAudio({ constructorThrows: true })],
]) {
  test(`sound stays off, and the next click tries again, when ${name}`, async () => {
    setup();
    const synth = new Synth();
    assert.equal(await synth.toggle(), false);
    assert.equal(synth.enabled, false);
    assert.equal(await synth.toggle(), false, 'the second click is another attempt, not a switch-off');
    assert.equal(synth.enabled, false);
  });
}
