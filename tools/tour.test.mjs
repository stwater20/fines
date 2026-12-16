import { test } from 'node:test';
import assert from 'node:assert/strict';
import { StarTour, STOPS } from '../assets/js/game/tour.js';
import { defaultStats, SKINS, ACHIEVEMENTS, isUnlocked } from '../assets/js/game/progress.js';

const car = { belt: true, kmh: 26, h: Math.PI / 2 };
const road = { info: { type: 'road' }, zone: { limit: 30 } };
const at = (index, extra) => ({ ...car, ...STOPS[index], ...extra });

test('stars require the current destination, a safe lane and a belted driver', () => {
  const tour = new StarTour();
  assert.equal(tour.advance(at(0), road, false), false);
  tour.start();
  assert.equal(tour.advance(at(1), road, false), false);
  for (const extra of [{ belt: false }, { phone: true }, { drunk: 5 }, { kmh: 31 }, { x: -59 }]) {
    assert.equal(tour.advance(at(0, extra), road, false), false);
  }
  for (const extra of [{ info: { type: 'sidewalk' } }, { wrongWay: true }, { redEntry: true }]) {
    assert.equal(tour.advance(at(0), { ...road, ...extra }, false), false);
  }
  assert.equal(tour.advance(at(0, { x: -57 }), road, false), true);
  assert.equal(tour.advance(at(0), road, false), false);
  assert.equal(tour.advance(at(1), road, true), false);
  assert.equal(tour.index, 1);
  assert.equal(tour.hint, '請先停車收單');
});

test('the route follows the left turn, finishes once and resets for replay', () => {
  const tour = new StarTour();
  tour.start();
  tour.advance(at(0), road, false);
  tour.advance(at(1), road, false);
  assert.match(tour.hint, /左轉/);
  assert.deepEqual(tour.corner, { x: 103, z: 103 });
  assert.equal(tour.distance, 206);
  assert.equal(tour.advance(at(2, { z: 70, h: Math.PI }), road, false), false);
  assert.equal(tour.corner, null);
  assert.equal(tour.distance, 120);
  assert.equal(tour.advance(at(2, { h: Math.PI }), road, false), true);
  assert.equal(tour.index, 3);
  assert.equal(tour.target, null);
  assert.equal(tour.advance(at(2), road, false), false);
  tour.start();
  assert.equal(tour.index, 0);
  assert.equal(tour.target, STOPS[0]);
});

test('the cat car has an independent achievement for new and existing players', () => {
  const save = { stats: { ...defaultStats(), cleanRun: true }, ach: { 'clean-run': 1 } };
  const skin = SKINS.find(item => item.id === 'mikan');
  const award = ACHIEVEMENTS.find(item => item.reward === skin.id);
  assert.equal(isUnlocked(save, skin), false);
  assert.equal(award.check(save), false);
  save.stats.starTrips++;
  assert.equal(award.check(save), true);
  save.ach[award.id] = 1;
  assert.equal(isUnlocked(save, skin), true);
});

test('tour throttle assistance lets drivers coast into the turn without changing other modes', () => {
  const tour = new StarTour();
  const driver = { ...at(0), vf: 8 };
  assert.equal(tour.accelerate(driver, 1, road.zone), 9);
  tour.start();
  assert.equal(tour.accelerate(driver, 1, road.zone), 30 / 3.6);
  assert.equal(tour.accelerate(driver, 1, { highway: true }), 9);
  tour.advance(at(0), road, false);
  tour.advance(at(1), road, false);
  driver.x = 87;
  assert.equal(tour.accelerate(driver, 1, road.zone), 8);
  driver.vf = 4.8;
  assert.equal(tour.accelerate(driver, 1, road.zone), 5);
  driver.vf = -1;
  assert.equal(tour.accelerate(driver, .3, road.zone), -.7);
});
