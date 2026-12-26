import { GATES, END, FINISH, ZONES, limitAt, LANE, yaw, random } from './road.js';

const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));
const laneX = i => (i - 1) * LANE;
const half = [2.3, 2.3, 2.225, 2.4, 3.3];
export const lanes = ['左', '中', '右'];

// Start with a small rolling gap. Each lane has its own pace and a repeating,
// seeded stream, so a retry always offers the same overtaking opportunities.
function traffic() {
  const rand = random(740), cars = [];
  for (let lane = 0; lane < 3; lane++) {
    let s = [-31, -48, -16][lane];
    for (let i = 0; i < 10; i++) {
      const type = i === 1 ? [2, 0, 3][lane] : (lane && i % 4 === 0 ? 4 : Math.floor(rand() * 4));
      cars.push({ id: cars.length, type, s, lane, x: laneX(lane), speed: [25, 19.5, 16][lane], brake: false });
      s += i === 0 ? [69, 68, 27][lane] : 55 + 36 * rand();
    }
  }
  return cars;
}

export class Trip {
  constructor() {
    this.s = this.x = this.time = this.kmh = this.steer = this.lean = this.signal = 0;
    this.throttle = this.brake = this.hits = this.fines = this.over = this.impact = 0;
    this.blink = this.near = this.passed = this.checked = 0;
    this.lane = 1;
    this.cruise = true;
    this.cars = traffic();
    this.events = [];
    this.navigate();
  }

  get done() { return this.s >= FINISH; }
  get score() { return Math.max(0, this.passed * 10 + 50 - this.hits * 10 - this.fines * 5); }

  navigate() {
    const gate = this.gate = GATES[this.checked] || END;
    this.limit = limitAt(this.s);
    this.lowerLimit = ZONES.find(([at, n]) => at > this.s && at - this.s <= 160 && n < this.limit);
    this.remaining = FINISH - this.s;
    this.next = gate.name;
    this.nextDist = gate.at - this.s;
    this.turn = Math.sign((gate.lane ?? this.lane) - this.lane);
  }

  // Prevent changing into a vehicle in the blind spot, including a faster car
  // that would reach us during the manoeuvre.
  blocked(lane) {
    return this.cars.some(c => {
      if (c.lane !== lane) return false;
      const gap = c.s - this.s, closing = c.speed - this.kmh / 3.6;
      return gap < half[c.type] + 3 + Math.max(0, -closing) * 0.9 &&
        gap > -half[c.type] - 3 - Math.max(0, closing) * 0.95;
    });
  }

  change(dir) {
    const lane = this.lane + dir;
    if (this.done || lane < 0 || lane > 2 || Math.abs(this.x - laneX(this.lane)) > 0.7) return;
    if (this.kmh < 3) {
      this.events.push(['warn', '起步後才能變換車道']);
      return;
    }
    if (this.blocked(lane)) {
      this.events.push(['warn', lanes[lane] + '車道有車，請稍候']);
      return;
    }
    this.lane = lane;
    this.indicator = dir;
    this.blink = 1.65;
    this.events.push(['signal']);
    this.navigate();
  }

  step(dt, gas, braking) {
    if (this.done) return;
    this.time += dt;
    this.impact = Math.max(0, this.impact - dt * 2);
    this.blink = Math.max(0, this.blink - dt);
    this.signal = this.blink % 0.55 > 0.24 ? this.indicator : 0;
    if (!gas) this.recovering = false;
    if (braking || (gas && !this.recovering)) this.cruise = false;
    let speed = this.kmh / 3.6;
    // Critically damped steering. There is no time-step dependent key repeat.
    const delta = laneX(this.lane) - this.x;
    const rate = 5.1 + Math.min(1, speed / 25);
    const oldV = this.lateral || 0;
    this.lateral = oldV + (rate * rate * delta - 2 * rate * oldV) * dt;
    this.x += this.lateral * dt * Math.min(1, speed / 5);
    this.steer += (clamp(this.lateral / 6, -1, 1) - this.steer) * (1 - Math.exp(-dt * 10));
    const curve = (yaw(this.s - 4) - yaw(this.s + 4)) / 8;
    const lean = Math.atan(curve * speed * speed / 9.81) + this.steer * 0.31;
    this.lean += (clamp(lean, -0.56, 0.56) - this.lean) * (1 - Math.exp(-dt * 5));

    let target = Math.min(this.limit, limitAt(this.s + 65)) / 3.6;
    this.near = 0;
    this.gap = Infinity;
    for (const c of this.cars) {
      const base = [91, 71, 59][c.lane];
      const pace = base + 0.76 * (limitAt(this.s + 65) - 80) + 4 * Math.sin(this.time * 0.26 + c.lane);
      c.brake = pace / 3.6 < c.speed - 0.2;
      c.speed += clamp(pace / 3.6 - c.speed, -3 * dt, 2 * dt);
      c.s += c.speed * dt;
      if (c.s < this.s - 155) c.s += 720;
      if (c.s > this.s + 565) c.s -= 720;
      this.near = Math.max(this.near, 1 - Math.abs(c.s - this.s) / 16);
      if (c.lane !== this.lane && Math.abs(c.x - this.x) > 1.5) continue;
      const gap = c.s - this.s - half[c.type] - 1;
      if (gap >= 0 && gap < this.gap) {
        this.gap = gap;
        target = Math.min(target, c.speed + (gap - Math.max(7, speed * 1.3)) * 0.65);
      }
    }
    const drag = 0.65 + speed * speed * 0.0024;
    const acc = this.cruise ? clamp((target - speed) * 2.5, -8.5, 5.5) : (braking ? -10 : gas ? 6.45 : 0) - drag;
    this.brake = braking ? 1 : clamp((-acc - drag) / 8, 0, 1);
    this.throttle = clamp((acc + drag) / 6.45, 0, 1);
    speed = clamp(speed + acc * dt, 0, 49);
    // Vehicles approaching from behind slow to the rider's pace and leave
    // room to pull away. A front impact is counted only once per contact.
    for (let lane = 0; lane < 3; lane++) {
      let last = Math.abs(laneX(lane) - this.x) < 1.48 ? this.s - 1 : Infinity;
      const row = this.cars.filter(c => c.lane === lane).sort((a, b) => b.s - a.s);
      for (const c of row) {
        const r = half[c.type];
        if (c.s >= this.s) {
          if (last !== Infinity && this.s + speed * dt + 1 + r >= c.s) {
            if (!this.impact && speed > c.speed + 0.1) {
              this.hits++;
              this.impact = 1;
              this.events.push(['hit', '碰撞  −10　已恢復巡航']);
              this.recovering = gas;
              this.cruise = true;
            }
            speed = Math.min(speed, c.speed * 0.65);
          }
          continue;
        }
        if (c.s > last - r - 5) {
          c.s = last - r - 5;
          c.speed = Math.min(c.speed, speed);
          c.brake = true;
        }
        last = c.s - r;
      }
    }

    this.s = Math.min(FINISH, this.s + speed * dt);
    this.kmh = speed * 3.6;
    this.navigate();
    this.over = this.kmh > this.limit + 0.5 ? this.over + dt : 0;
    if (this.over >= 1.2) {
      this.over = -8;
      this.fines++;
      this.events.push(['speed', '超速罰單  −5　速限 ' + this.limit]);
    }
    if (this.s >= this.gate.at && this.gate !== END) {
      const correct = Math.abs(this.x - laneX(this.gate.lane)) < LANE * 0.45;
      const ok = correct && this.kmh <= this.limit + 0.5;
      if (ok) this.passed++;
      this.checked++;
      this.events.push([ok ? 'gate' : 'miss', this.next + (ok ? '  +10' : correct ? '　超過速限' : '　錯過指定車道')]);
      this.navigate();
    }
    if (this.done) this.events.push(['finish']);
  }
}
