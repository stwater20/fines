import { test } from 'node:test';
import assert from 'node:assert/strict';
import { followingDistance } from '../assets/js/distance.js';
import { TUNNEL_GAP } from '../assets/js/game/hsuehshan.js';

test('normal freeway distance preserves half metres and varies by vehicle', () => {
  for (const [speed, small, large] of [[60,30,40],[80,40,60],[85,42.5,65],[100,50,80],[110,55,90]]) {
    assert.equal(followingDistance('freeway','car',speed).metres, small);
    assert.equal(followingDistance('freeway','large',speed).metres, large);
  }
});

test('tunnel distances ignore stale freeway speeds and congestion is an explicit choice', () => {
  for (const speed of [0, 15, 20, 80, 110]) {
    assert.equal(followingDistance('tunnel','car',speed).metres, TUNNEL_GAP);
    assert.equal(followingDistance('tunnel','large',speed).metres, 100);
  }
  for (const kind of ['car','large']) {
    const result = followingDistance('queue',kind,80);
    assert.equal(result.metres,20);
    assert.match(result.condition,/未滿 20 公里或停車/);
  }
});
