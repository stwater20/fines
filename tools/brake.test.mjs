import { test } from 'node:test';
import assert from 'node:assert/strict';
import { brakeOrReverse } from '../assets/js/game/brake.js';

test('braking at low speed cannot cross zero in a long frame', () => {
  for (const grip of [1, 0.66]) {
    const p = { vf: 0.55 };
    brakeOrReverse(p, 0.05, grip);
    assert.equal(p.vf, 0);
  }
});

test('hold the pedal for 400 ms at rest before reversing at any supported frame rate', () => {
  for (const fps of [20, 30, 60, 120]) {
    const p = { vf: 0 };
    for (let i = 0; i < 0.4 * fps; i++) {
      brakeOrReverse(p, 1 / fps, 1);
      assert.equal(p.vf, 0);
    }
    brakeOrReverse(p, 1 / fps, 1);
    assert.ok(p.vf < 0);
  }
});
