import { G } from './streets.js';
import { drivingHint } from './challenge.js';

// On the eastbound lane of 中正路, then north on the one-way 復興路.
const turn = { x: G + 3, z: G + 3 };
export const STOPS = [
  { name: '星燈夜市', x: -G / 2, z: turn.z },
  { name: '中正商圈', x: G / 2, z: turn.z },
  { name: '號誌塔', x: turn.x, z: -G / 2 },
];

export class StarTour {
  active = false;
  index = 0;
  hint = '';
  distance = 0;
  corner = null;

  start() {
    this.active = true;
    this.index = 0;
    this.hint = '';
    this.corner = null;
  }

  get target() { return this.active ? STOPS[this.index] : null; }

  // Ease off the throttle in town, especially before the first left turn.
  // Coasting, brakes, reverse and freeway speeds remain under player control.
  accelerate(car, delta, zone) {
    if (!this.active || zone.highway || car.vf < 0) return car.vf + delta;
    const turning = this.index === 2 && Math.hypot(car.x - turn.x, car.z - turn.z) < 29;
    const cap = Math.min(zone.limit, turning ? 18 : 30) / 3.6;
    return Math.min(car.vf + delta, Math.max(car.vf, cap));
  }

  advance(car, road, wanted) {
    if (!this.target) return false;
    const distanceTo = point => Math.hypot(car.x - point.x, car.z - point.z);
    const warning = drivingHint(car, road, wanted);
    const collected = !warning && road.info.type === 'road' && distanceTo(this.target) <= 8;
    if (collected) this.index++;
    if (this.index === STOPS.length) {
      this.active = false;
      return true;
    }
    const { x, z } = this.target;
    const onMain = Math.abs(car.z - G) < 9;
    const lastLeg = this.index === STOPS.length - 1;
    this.corner = lastLeg && onMain && car.x < turn.x - 2 && Math.sin(car.h) > .45 ? turn : null;
    this.distance = Math.round(this.corner ? distanceTo(turn) + turn.z - z : distanceTo(this.target));
    this.hint = warning;
    if (!warning) {
      if (this.corner) this.hint = distanceTo(turn) > 13 ? '下個路口左轉' : '左轉復興路';
      else if (lastLeg && Math.abs(car.x - x) < 9 && car.z > z) this.hint = '復興路往北';
      else if (!lastLeg && onMain && car.x < x && Math.sin(car.h) > .45) this.hint = '中正路直走';
      else this.hint = lastLeg ? '往復興路' : '往中正路';
    }
    return collected;
  }
}
