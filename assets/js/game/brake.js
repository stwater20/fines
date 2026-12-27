// S / ↓ first stops the vehicle. Keep the standstill delay independent of frame rate.
export function brakeOrReverse(p, dt, grip) {
  if (p.vf > 0) {
    p.revHold = 0;
    p.vf = Math.max(0, p.vf - 28 * grip * dt);
  } else if (p.vf < -0.3 || p.revHold >= 0.4 - 1e-9) {
    p.vf -= 8 * dt;
  } else {
    p.vf = 0;
    p.revHold = Math.min(0.4, (p.revHold || 0) + dt);
  }
}
