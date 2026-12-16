// Only these staged vehicles count towards the walking mission. No camera or network I/O.
export const CASES = [
  { x: -140, z: 107.4, color: 0xffad28, label: '人行道停車', lesson: '人行道停車會迫使行人繞進車道。' },
  { x: -125, z: 102.3, color: 0xa277ff, label: '併排停車', lesson: '併排停車擋住車道，也遮住其他用路人的視線。' },
  { x: -111, z: 104.6, color: 0xfb4b59, label: '斑馬線停車', lesson: '行人穿越道要保持暢通，過街才安全。' },
];
export const RANGE = 16;

export class Patrol {
  constructor() {
    this.cases = CASES.map(c => ({ ...c, reported: false }));
    this.count = 0;
  }

  // A nearby car behind the player must not steal focus from a car in view.
  focus(p, halfAngle, visible) {
    let target, nearest, distance = Infinity, score = Infinity;
    for (const c of this.cases) {
      if (c.reported) continue;
      const dx = c.x - p.x, dz = c.z - p.z;
      const d = Math.hypot(dx, dz);
      const a = Math.atan2(dx, dz) - p.h;
      const angle = Math.atan2(Math.sin(a), Math.cos(a));
      const info = { c, distance: Math.ceil(d), angle };
      if (d < distance) { nearest = info; distance = d; }
      if (d > RANGE || Math.abs(angle) > halfAngle || !visible(c)) continue;
      const weight = d + 10 * Math.abs(angle);
      if (weight < score) { target = info; score = weight; }
    }
    return target ? { ...target, ready: true } : nearest;
  }

  report(focus) {
    if (!focus?.ready || !this.cases.includes(focus.c) || focus.c.reported) return false;
    focus.c.reported = true;
    this.count++;
    return true;
  }
}
