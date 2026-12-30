// Shared by the driving game and the public map relay.
export const NEARBY = 8; // rendering budget, never an admission limit
export const MAX_ONLINE = 16; // shared across both public maps
export const playerName = id => '車友 ' + String(id + 1).padStart(3, '0');
export const mapName = map => map === 'taipei' ? '真實台北' : '晴空市';
export const ROLES = { car: '汽車', scooter: '機車', walk: '行人' };
export const COLOURS = ['#55eac1','#ffca47','#88beff','#ff96ba','#bdacff','#ff9f70','#c1eb66','#68e3ff'];
export const SKINS = ['sakura','mikan','sky','taxi','camper','pickup','garbage','itasha','gold'];
// A patrol sedan is a car on the existing v2 relay. Reserve one paint code
// outside the garage palette, keeping packets readable by previous clients.
export const PATROL_PAINT = 0xf6f8fe;
export const tint = id => COLOURS[id % COLOURS.length];

// Multiplayer interaction distances in metres, shared by UI and relay.
// These are game mechanics. They do not describe real reporting eligibility.
export const MARK_LIFE = 30000;
export const DUTY_RANGE = 40;
export const WALK_RANGE = 16;
export const WALK_ANGLE = .74;
export const ACTION_DELAY = 1500;

export function withinReach(walk, [x,z,h], [tx,tz]) {
  const dx = tx-x, dz = tz-z, d = Math.hypot(dx,dz);
  if (!walk) return d <= DUTY_RANGE;
  return d > 0 && d <= WALK_RANGE && dx*Math.sin(h) + dz*Math.cos(h) >= d*Math.cos(WALK_ANGLE);
}

// Spread arrivals down the right lane, clear of intersections and stop lines.
export function spawnOffset(id, taipei) {
  if (taipei) return { dx: -4 * (Math.floor(id / 15) % 2), dz: (id % 15) * 8 };
  const row = Math.floor(id / 9);
  const dx = [0, 8, -8, 16, -16, 24, -24, 32, -32][id % 9] + (row % 4) * 100;
  return { dx, dz: -(Math.floor(row / 4) % 4) * 100 };
}

// [x, z, heading, lights/left/right/brake/(helmet on scooters, wreck on cars), skin, paint, height, roll].
export function validPose(a) {
  return Array.isArray(a) && a.length === 8 && a.every(Number.isFinite) &&
    Math.abs(a[0]) < 5000 && Math.abs(a[1]) < 5000 && Math.abs(a[2]) <= 3.15 &&
    Number.isInteger(a[3]) && a[3] >= 0 && a[3] < 32 &&
    Number.isInteger(a[4]) && a[4] >= 0 && a[4] < SKINS.length &&
    Number.isInteger(a[5]) && a[5] >= 0 && a[5] <= 0xffffff &&
    Math.abs(a[6]) < 1 && Math.abs(a[7]) <= 1;
}

export function pose(p, skin, color, mesh) {
  const round = n => Math.round(n * 100) / 100;
  return [round(p.x), round(p.z), round(Math.atan2(Math.sin(p.h), Math.cos(p.h))),
    (p.lights ? 1 : 0) | (p.sigL ? 2 : 0) | (p.sigR ? 4 : 0) | (p.braking || p.handbrake ? 8 : 0) | ((p.role === 'car' ? p.wrecked : p.helmet) ? 16 : 0),
    p.officer ? 0 : Math.max(0, SKINS.indexOf(skin)), p.officer ? PATROL_PAINT : Number.isInteger(color) ? color & 0xffffff : 0xff4238,
    round(mesh.position.y), round(mesh.rotation.z)];
}

export function moveToward(p, goal, dt) {
  const dx = goal[0] - p.x, dz = goal[1] - p.z, dh = goal[2] - p.h;
  const amount = dx * dx + dz * dz > 900 ? 1 : 1 - Math.exp(-dt * 15);
  p.x += dx * amount;
  p.z += dz * amount;
  p.h += Math.atan2(Math.sin(dh), Math.cos(dh)) * amount;
  return Math.hypot(dx, dz) * amount;
}
