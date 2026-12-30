// All distances in metres, velocities in m/s. Only closing speed along the
// contact normal counts: rubbing doors while travelling together is harmless.
export const REPAIR_TIME = 3.6;
export function closingSpeed(p, other, nx, nz) {
  const vx = other ? other.vx ?? Math.sin(other.h || 0) * (other.v || 0) : 0;
  const vz = other ? other.vz ?? Math.cos(other.h || 0) * (other.v || 0) : 0;
  return Math.max(0, (vx - p.vx) * nx + (vz - p.vz) * nz);
}

export function collision(p, other, nx, nz) {
  const closing = closingSpeed(p, other, nx, nz);
  const mass = p.role === 'scooter' ? .36 : p.half > 3 ? 1.8 : 1;
  const target = !other ? Infinity : other.r < .8 ? .36 : other.half > 3 ? 1.8 : 1;
  const kick = closing * 1.12 / (1 + mass / target);
  // Keep the tangential component so glancing contacts slide along a wall.
  const vx2 = p.vx + nx * kick, vz2 = p.vz + nz * kick;
  const s = Math.sin(p.h), c = Math.cos(p.h);
  p.vf = vx2 * s + vz2 * c;
  p.vl = -vx2 * c + vz2 * s;
  p.vx = vx2; p.vz = vz2;
  if (other && !other.peer && Number.isFinite(other.v) && !other.tunnel) {
    const along = nx * Math.sin(other.h) + nz * Math.cos(other.h);
    other.v = Math.min(34, Math.max(0, other.v - along * kick * mass / target));
  }
  return closing;
}

export class VehicleDamage {
  health = 100;
  cooldown = 0;
  remaining = 0;
  get wrecked() { return this.remaining > 0; }
  hit(speed) {
    if (this.cooldown > 0 || this.wrecked || speed < 6) return false;
    // Cap one impact so there is always a warning before a loss of control.
    const loss = Math.min(68, Math.round(6 + (speed - 6) * 2.75));
    this.health = Math.max(0, this.health - loss);
    this.cooldown = .72;
    if (!this.health) this.remaining = REPAIR_TIME;
    return true;
  }
  advance(dt) {
    this.cooldown = Math.max(0, this.cooldown - dt);
    if (!this.wrecked) return false;
    this.remaining = Math.max(0, this.remaining - dt);
    if (this.remaining) return false;
    this.health = 100;
    this.cooldown = 3;
    return true;
  }
}

// A dropped packet or a change of spawn must never generate an impact.
export function samplePeer(v, state, now) {
  if (v.packet !== state) {
    const dt = (now - v.received) / 1000;
    const dx = state[0] - (v.packet?.[0] ?? state[0]);
    const dz = state[1] - (v.packet?.[1] ?? state[1]);
    const moving = dt > .04 && dt < .5 && Math.hypot(dx, dz) < 55 * dt;
    v.vx = moving ? dx / dt : 0;
    v.vz = moving ? dz / dt : 0;
    v.packet = state;
    v.received = now;
    v.jumped = Math.hypot(dx, dz) > 18;
  } else if (now - v.received > 300) v.vx = v.vz = 0;
}
