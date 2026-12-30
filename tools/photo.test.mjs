import test from 'node:test';
import assert from 'node:assert/strict';
import { photoPose, photoSize } from '../assets/js/game/photo.js';
import { PORTAL, BORE } from '../assets/js/game/hsuehshan.js';

const p = { role:'car', x:0, z:0, h:0, half:2.15 };
const pose = { angle:0, height:2, zoom:1 };

test('photo dimensions retain the requested aspect ratio on light devices', () => {
  assert.deepEqual([0,1,2].map(i => photoSize(i,false)), [[1600,900],[900,1600],[1200,1200]]);
  assert.deepEqual([0,1,2].map(i => photoSize(i,true)), [[1280,720],[720,1280],[960,960]]);
});

test('camera pulls back in portrait, keeps clear of walls and supports each subject', () => {
  for (const role of ['walk','car','scooter']) {
    const player = { ...p, role };
    const landscape = photoPose(player, pose, 16/9, true, () => 1);
    const portrait = photoPose(player, pose, 9/16, true, () => 1);
    const wall = photoPose(player, pose, 16/9, false, () => .4);
    const zoom = photoPose(player, { ...pose, zoom:1.5 }, 16/9, true, () => 1);
    assert.ok(portrait.z > landscape.z);
    assert.ok(wall.z < landscape.z && wall.y > landscape.y);
    assert.ok(zoom.fov < landscape.fov);
  }
});

test('a high camera stays in the same tunnel bore in both directions', () => {
  for (const z of [-BORE, BORE]) {
    const shot = photoPose({ ...p, x:PORTAL+50, z }, { ...pose,height:8 }, 9/16, true, assert.fail);
    assert.ok(shot.y <= 3.9 && Math.abs(shot.z - z) <= 5.15);
  }
});
