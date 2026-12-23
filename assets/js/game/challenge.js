// One run lasts until the next ticket or the finish. Only the reward is saved.
export const GOAL = 500;
const DRIVEABLE = new Set(['road', 'ring', 'intersection']);

export class DriveChallenge {
  meters = 0;
  active = false;
  hint = '';

  start() {
    this.active = true;
    this.meters = 0;
    this.hint = '';
  }

  violation() {
    this.meters = 0;
  }

  advance(dt, car, road, wanted) {
    if (!this.active) return false;
    this.hint = drivingHint(car, road, wanted);
    if (this.hint || car.vf <= 0) return false;
    this.meters += car.speed * dt;
    if (this.meters < GOAL) return false;
    this.active = false;
    this.meters = GOAL;
    return true;
  }
}

// Missions use the same live signals and road checks as the ticket system.
export function drivingHint(car, { info, zone, redEntry, wrongWay, dark }, wanted) {
  if (wanted) return '請先停車收單';
  if (!car.belt) return '先繫安全帶';
  if (car.phone) return '收起手機';
  if (dark && car.lights === false) return '按 L 開頭燈';
  if (car.drunk > 0) return '等酒意退去';
  if (redEntry) return '闖紅燈';
  if (wrongWay) return '行駛方向錯誤';
  if (!DRIVEABLE.has(info.type) || info.shoulder) return '請回到車道';
  if (car.kmh > zone.limit) return '請減速';
  if (car.kmh < zone.min) return '低於最低速限';
  return '';
}
