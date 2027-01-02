import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { register } from 'node:module';

// The HUD only needs the WebGL world to paint its minimap. Load the real
// constructor without importing Three.js or mounting any child controls.
register('data:text/javascript,' + encodeURIComponent(`
  export function resolve(specifier, context, next) {
    if (specifier === './world.js' && context.parentURL.endsWith('/game/ui.js'))
      return { url: 'data:text/javascript,export{}', shortCircuit: true };
    return next(specifier, context);
  }
`));
globalThis.matchMedia = () => ({ matches: false });
const { UI } = await import('../assets/js/game/ui.js');
delete globalThis.matchMedia;

function hudClasses(role, site) {
  const classes = new Set(), mounted = new Error('HUD ready');
  const root = {
    classList: {
      add: name => classes.add(name),
      toggle: (name, on) => on ? classes.add(name) : classes.delete(name),
    },
    set innerHTML(_) { throw mounted; },
  };
  assert.throws(() => new UI(root, {}, role, site), e => e === mounted);
  return classes;
}

test('Taipei navigation uses game styles without painting a page background over the street', () => {
  const css = name => readFileSync(new URL(`../assets/css/${name}.css`, import.meta.url), 'utf8');
  const pages = new Set([...css('site').matchAll(/^\s*\.([\w-]+)\s*\{[^{}]*?\bbackground(?:-color)?\s*:/gm)].map(m => m[1]));
  const hud = new Set([...css('game').matchAll(/#ui\.([\w-]+)/g)].map(m => m[1]));
  for (const role of ['car', 'scooter']) {
    const city = hudClasses(role, null), taipei = hudClasses(role, {});
    for (const name of taipei) assert.ok(!pages.has(name), `#ui.${name} inherits a page background`);
    assert.ok([...taipei].some(name => !city.has(name) && hud.has(name)), 'missing Taipei HUD styles');
  }
});

test('right-hand steering swaps the controls, keeping turn signals on their physical sides', () => {
  const prevDocument = globalThis.document, prevFrame = globalThis.requestAnimationFrame;
  const classes = new Set(), signals = { left:null, right:null };
  const touch = Object.assign(new EventTarget(), {
    classList:{ toggle:(name,on) => on ? classes.add(name) : classes.delete(name) },
    querySelectorAll:() => [],
    querySelector(selector) {
      if (selector === '.t-left .t-acts') return { prepend:el => { signals.left = el; } };
      if (selector === '.t-right .t-acts') return { append:el => { signals.right = el; } };
      return selector;
    },
  });
  let measured = 0;
  globalThis.document = { body:{ classList:classes } };
  globalThis.requestAnimationFrame = fn => fn();
  try {
    for (const role of ['car','scooter','walk']) {
      const ui = { input:{ touch:true, keys:{} }, root:{ querySelector:() => touch }, role, save:{ steerHand:'right' } };
      signals.left = signals.right = null;
      UI.prototype.setupTouch.call(ui, () => measured++);
      assert.ok(classes.has('right-steer'));
      assert.equal(signals.left, role === 'walk' ? null : '[data-tap="KeyE"]');
      assert.equal(signals.right, role === 'walk' ? null : '[data-tap="KeyQ"]');
      ui.save.steerHand = 'left';
      ui.syncHand();
      assert.equal(classes.has('right-steer'),false);
      assert.equal(signals.left, role === 'walk' ? null : '[data-tap="KeyQ"]');
      assert.equal(signals.right, role === 'walk' ? null : '[data-tap="KeyE"]');
    }
    assert.equal(measured,6);
  } finally {
    globalThis.document = prevDocument;
    globalThis.requestAnimationFrame = prevFrame;
  }
});
