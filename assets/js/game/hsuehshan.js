// The two tubes share one coordinate system. Positive z goes towards Toucheng.
// Distances are game metres. Only the length of the route is compressed.
export const PORTAL = 350, EXIT = 650, BORE = 8, HALF_BORE = 6.25;
export const JUNCTION = 266, PLAZA = 705, CRUISE = 80 / 3.6;
export const TUBE = { id: 'hsuehshan', name: '雪山隧道', en: 'Hsuehshan Tunnel', highway: true, limit: 90, min: 70 };
export const LINK = { id: 'national5', name: '國道 5 號', en: 'Freeway No. 5', highway: true, limit: 90 };
export const SPOT = { x: PORTAL - 43, z: BORE - 2.45, h: Math.PI / 2 };
export const RETURN = { x: EXIT + 43, z: -SPOT.z, h: -SPOT.h };

// On the return trip the lead car follows a quarter circle into the ring.
// "along" is the x coordinate it would have reached on a straight road.
export function leadPose(along, lane, dir) {
  const turn = JUNCTION + 3, radius = 8.25;
  if (dir > 0 || along >= turn) return { x: along, z: lane, h: dir * Math.PI / 2 };
  const angle = Math.min(Math.PI / 2, (turn - along) / radius);
  const straight = turn - along - radius * angle;
  return {
    x: turn - radius * Math.sin(angle),
    z: lane - radius * (1 - Math.cos(angle)) - straight,
    h: -Math.PI / 2 - angle
  };
}

export function mountainRoad(x, z) {
  if (x < JUNCTION || x > PLAZA + 12 || Math.abs(Math.abs(z) - BORE) > HALF_BORE) return null;
  const dir = z > 0 ? 1 : -1;
  const inside = x >= PORTAL && x <= EXIT;
  return { type: 'ring', dir: [dir, 0], mountain: true, inside, shoulder: false };
}

// Score only a full, continuous crossing. The simulation gives feedback about
// lane discipline without inventing a fine or a real-world tolerance.
export class TunnelTrip {
  constructor() { this.reset(); }
  reset() { this.run = null; }
  advance(p, info, wanted, gap = Infinity) {
    if (!info.mountain || p.role !== 'car') {
      this.reset();
      return null;
    }
    const dir = info.dir[0];
    const distance = dir > 0 ? p.x - PORTAL : EXIT - p.x;
    if (distance < 0) {
      this.reset();
      return { entering: true, dir, meters: Math.ceil(-distance) };
    }
    const lane = Math.sign(Math.abs(p.z) - BORE);
    if (this.run && this.run.dir !== dir) this.reset();
    if (info.inside) {
      if (!this.run && distance < 4 && p.vx * dir > 0) this.run = { dir, lane, mistake: '' };
      const warning = !p.belt ? '請繫安全帶' : p.lights === false ? '請開頭燈' : p.phone ? '請收起手機' :
        Math.abs(Math.abs(p.z) - BORE) < .18 || (this.run && lane !== this.run.lane) ? '隧道內禁止變換車道' :
        gap < 50 ? '請拉開車距' : p.kmh > TUBE.limit ? '請減速至時速 90 以下' : p.kmh < TUBE.min ? '正常車流最低時速 70' :
        p.drunk > 0 || wanted || p.vx * dir < 0 ? '請遵守行車規定' : '';
      if (this.run && warning) this.run.mistake ||= warning;
      return { dir, meters: Math.ceil(EXIT - PORTAL - distance), warning };
    }
    const result = this.run;
    this.reset();
    return { dir, leaving: true, result, meters: Math.max(0, Math.ceil(dir > 0 ? PLAZA - p.x : p.x - JUNCTION)) };
  }
}
