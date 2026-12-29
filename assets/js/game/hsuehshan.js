// The two tubes share one coordinate system. Positive z goes towards Toucheng.
// Distances are game metres. Only the length of the route is compressed.
export const PORTAL = 350, EXIT = 650, BORE = 8, HALF_BORE = 6.25;
export const JUNCTION = 266, PLAZA = 705, CRUISE = 80 / 3.6;
export const TUBE = { id: 'hsuehshan', name: '雪山隧道', en: 'Hsuehshan Tunnel', highway: true, limit: 90, min: 70 };
export const LINK = { id: 'national5', name: '國道 5 號', en: 'Freeway No. 5', highway: true, limit: 90 };
export const SPOT = { x: PORTAL - 43, z: BORE - 2.45, h: Math.PI / 2 };
export const RETURN = { x: EXIT + 43, z: -SPOT.z, h: -SPOT.h };
export const TUNNEL_GAP = 50;
export const SECTOR = 100;

// A single gentle slowdown in the middle, followed by a return to cruise.
// Base the cue on the lead car's position, independently of frame rate.
export function paceSpeed(metres) {
  const dip = Math.max(0, Math.min(1, (metres - 105) / 36, (270 - metres) / 44));
  return (80 - 8 * dip) / 3.6;
}

// Played after parking only. These are also explained on /guides/hsuehshan-tunnel/.
export const TUNNEL_QUIZ = [
  { ask: '雪隧車流正常，小型車至少要留幾公尺？', choices: ['20 m', '40 m', '50 m'], answer: 2,
    why: '右側相鄰的紅色消防栓箱相隔 50 公尺，可以用來估算車距。' },
  { ask: '雪隧因事故塞到停車，至少還要留幾公尺？', choices: ['5 m', '20 m', '10 m'], answer: 1,
    why: '因壅塞、事故等特殊狀況降到時速未滿 20 公里或停車，仍須留至少 20 公尺。' },
  { ask: '雪隧內遇到慢車，打方向燈就能換車道嗎？', choices: ['不能', '可以'], answer: 0,
    why: '雪隧內禁止變換車道。跟著車流調整車速，保留安全距離。' },
];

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
      if (!this.run && distance < 4 && p.vx * dir > 0) {
        this.run = { dir, lane, mistake: '', closest: Infinity, low: Infinity, high: 0,
          sectors: Array((EXIT - PORTAL) / SECTOR).fill(null) };
      }
      const run = this.run;
      const warning = !p.belt ? '請繫安全帶' : p.lights === false ? '請開頭燈' : p.phone ? '請收起手機' :
        Math.abs(Math.abs(p.z) - BORE) < .18 || (this.run && lane !== this.run.lane) ? '隧道內禁止變換車道' :
        gap < TUNNEL_GAP ? '請拉開車距' : p.kmh > TUBE.limit ? '請減速至時速 90 以下' : p.kmh < TUBE.min ? '正常車流最低時速 70' :
        p.drunk > 0 || wanted || p.vx * dir < 0 ? '請遵守行車規定' : '';
      if (run) {
        run.low = Math.min(run.low, p.kmh);
        run.high = Math.max(run.high, p.kmh);
        run.closest = Math.min(run.closest, gap);
        const index = Math.min(run.sectors.length - 1, Math.floor(distance / SECTOR));
        run.sectors[index] ||= warning;
        run.mistake ||= warning;
      }
      return { dir, meters: Math.ceil(EXIT - PORTAL - distance), warning };
    }
    // Missing a whole sector means a discontinuous run, not a clean pass.
    const result = this.run?.sectors.includes(null) ? null : this.run;
    this.reset();
    return { dir, leaving: true, result, meters: Math.max(0, Math.ceil(dir > 0 ? PLAZA - p.x : p.x - JUNCTION)) };
  }
}
