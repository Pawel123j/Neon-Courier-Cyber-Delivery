import test from 'node:test';
import assert from 'node:assert/strict';

// A small local stand-in for the browser so src/main.js runs unchanged under node:test.
// It records listeners and lets the test drive animation frames by hand.
function installFakeBrowser() {
  const listeners = new Map();
  const on = (target, type, fn) => { const key = `${target}:${type}`; listeners.set(key, [...(listeners.get(key) ?? []), fn]); };
  const fire = (target, type, event = {}) => { for (const fn of listeners.get(`${target}:${type}`) ?? []) fn({ preventDefault() {}, repeat: false, ...event }); };
  const context = new Proxy({}, { get: () => () => {} });
  const elements = new Map();
  const element = id => {
    if (!elements.has(id)) {
      const el = {
        id, tagName: id === 'game' ? 'CANVAS' : 'BUTTON', textContent: '', innerHTML: '', disabled: false, hidden: false, open: false,
        style: {}, dataset: {}, width: 0, height: 0,
        attributes: {}, setAttribute(name, value) { this.attributes[name] = value; },
        addEventListener: (type, fn) => on(id, type, fn),
        focus() { document.activeElement = this; }, showModal() { this.open = true; }, close() { this.open = false; },
        setPointerCapture() {}, getContext: () => context,
        firstChild: { textContent: '' }, children: [],
      };
      el.parentElement = { setAttribute() {} };
      if (id === 'manifest') el.children = [0, 1, 2].map(() => ({ className: '', lastElementChild: { textContent: '' } }));
      elements.set(id, el);
    }
    return elements.get(id);
  };
  const controls = ['up', 'left', 'down', 'right', 'boost'].map(name => Object.assign(element(`control-${name}`), { dataset: { control: name } }));
  let frame = null;
  const document = {
    hidden: false, activeElement: null,
    getElementById: element,
    createElement: () => element(`created-${elements.size}`),
    querySelectorAll: () => controls,
    addEventListener: (type, fn) => on('document', type, fn),
  };
  globalThis.document = document;
  globalThis.window = { addEventListener: (type, fn) => on('window', type, fn), localStorage: { getItem: () => null, setItem() {} } };
  globalThis.requestAnimationFrame = fn => { frame = fn; };
  let now = 0;
  const frames = count => { for (let i = 0; i < count; i++) { now += 50; frame(now); } };
  return { element, fire, frames, document, hud: () => ({ phase: element('phase').textContent, timer: element('timer').textContent, energy: element('energy-number').textContent }) };
}

let loads = 0;
async function loadGame() {
  const browser = installFakeBrowser();
  await import(`../src/main.js?run=${loads++}`);
  browser.frames(1);
  browser.fire('primary', 'click');
  browser.frames(1);
  assert.equal(browser.hud().phase, 'ON SHIFT');
  return browser;
}

// Each frame is 50 ms (three 1/60 s model steps). 10 boosted frames = 0.5 s at -34/s.
const BOOST_HELD = '83%';

for (const [name, loseFocus] of [
  ['window blur', browser => browser.fire('window', 'blur')],
  ['hidden tab', browser => { browser.document.hidden = true; browser.fire('document', 'visibilitychange'); browser.document.hidden = false; }],
]) {
  test(`${name} releases held keys and pauses the shift`, async () => {
    const browser = await loadGame();
    browser.fire('window', 'keydown', { key: 'ArrowRight' });
    browser.fire('window', 'keydown', { key: 'Shift' });
    browser.frames(10);
    assert.deepEqual(browser.hud(), { phase: 'ON SHIFT', timer: '02:30', energy: BOOST_HELD });

    loseFocus(browser);
    browser.frames(40);
    assert.deepEqual(browser.hud(), { phase: 'PAUSED', timer: '02:30', energy: BOOST_HELD }, 'clock and controls stop while away');

    // No keyup ever arrives: the keys were released outside the page.
    browser.fire('primary', 'click');
    browser.frames(20);
    assert.deepEqual(browser.hud(), { phase: 'ON SHIFT', timer: '02:29', energy: '100%' }, 'boost recharges because nothing is held any more');
  });
}

test('window blur releases a held touch control', async () => {
  const browser = await loadGame();
  browser.fire('control-right', 'pointerdown', { pointerId: 1 });
  browser.fire('control-boost', 'pointerdown', { pointerId: 2 });
  browser.frames(10);
  assert.equal(browser.hud().energy, BOOST_HELD);

  browser.fire('window', 'blur');
  assert.equal(browser.hud().phase, 'PAUSED');
  browser.fire('primary', 'click');
  browser.frames(20);
  assert.equal(browser.hud().energy, '100%');
});

test('without a focus change, held controls keep driving the shift', async () => {
  const browser = await loadGame();
  browser.fire('window', 'keydown', { key: 'ArrowRight' });
  browser.fire('window', 'keydown', { key: 'Shift' });
  browser.frames(30);
  assert.deepEqual(browser.hud(), { phase: 'ON SHIFT', timer: '02:29', energy: '49%' });
});
