// Run with node --test tools/challenge.test.mjs (Node 22.7+).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DriveChallenge, GOAL } from '../assets/js/game/challenge.js';
import { ACHIEVEMENTS, SKINS, defaultStats, isUnlocked } from '../assets/js/game/progress.js';

const car = { belt: true, vf: 10, speed: 10, kmh: 36 };
const road = { info: { type: 'road' }, zone: { limit: 50 } };

test('only counts forward travel during a challenge, pauses when ineligible, resets on ticket', () => {
  const run = new DriveChallenge();
  run.advance(1, car, road, false);
  assert.equal(run.meters, 0);
  run.start();
  run.advance(1, car, road, false);
  for (const changes of [{ belt: false }, { phone: true }, { drunk: 10 }, { vf: -8 }, { kmh: 51 }]) {
    run.advance(1, { ...car, ...changes }, road, false);
  }
  for (const changes of [{ wrongWay: true }, { redEntry: true }, { info: { type: 'sidewalk' } },
    { info: { type: 'ring', shoulder: true } }, { zone: { limit: 100, min: 60 } }]) {
    run.advance(1, car, { ...road, ...changes }, false);
  }
  assert.equal(run.meters, 10);
  run.violation();
  run.advance(1, car, road, true);
  assert.equal(run.meters, 0);
  run.advance(1, car, road, false);
  assert.equal(run.meters, 10);
});

test('a complete drive produces one finish, then the player can start over', () => {
  const run = new DriveChallenge();
  run.start();
  let finishes = 0;
  for (let i = 0; i < 3100; i++) {
    if (run.advance(1 / 60, car, road, false)) finishes++;
  }
  assert.equal(finishes, 1);
  assert.equal(run.meters, GOAL);
  assert.equal(run.active, false);
  run.start();
  assert.equal(run.meters, 0);
});

test('the new paint is locked for existing saves and unlocked by the challenge achievement', () => {
  const save = { stats: { ...defaultStats(), drive: 2200 }, ach: { 'clean-2': 1 } };
  const skin = SKINS.find(item => item.id === 'sky');
  const award = ACHIEVEMENTS.find(item => item.reward === skin.id);
  assert.equal(isUnlocked(save, skin), false);
  assert.equal(award.check(save), false);
  save.stats.cleanRun = true;
  assert.equal(award.check(save), true);
  save.ach[award.id] = 1;
  assert.equal(isUnlocked(save, skin), true);
});
