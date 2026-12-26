// All distances are metres along the viaduct. Positive x is the rider's right.
export const LANE = 3.65;
export const FINISH = 4800;
export const GATES = [
  { at: 520, lane: 2, name: '星燈商圈', en: 'STARLIGHT' },
  { at: 1320, lane: 1, name: '月灣大橋', en: 'MOON BAY' },
  { at: 2260, lane: 0, name: '晴空金融城', en: 'SKY CITY' },
  { at: 3100, lane: 2, name: '海底隧道', en: 'HARBOR TUNNEL' },
  { at: 4340, lane: 1, name: '星港碼頭', en: 'STAR PORT' },
];
export const END = { at: FINISH, name: '終點', en: 'FINISH' };
export const ZONES = [[0, 80], [1320, 90], [2260, 80], [3100, 70], [3900, 80]];
export function limitAt(s) {
  let limit = 80;
  for (const [at, n] of ZONES) if (s >= at) limit = n;
  return limit;
}
export function offset(s) {
  return 55 * Math.sin(s / 167 + 1.85) + 15 * Math.sin(s / 82 + 0.27);
}
export function height(s) {
  const tunnel = Math.max(0, Math.min(1, (625 - Math.abs(s - 3500)) / 530));
  return 2.8 * Math.sin(s / 144) - 11 * tunnel * tunnel * (3 - 2 * tunnel);
}
export function yaw(s) {
  return -Math.atan((offset(s + 1) - offset(s - 1)) / 2);
}
export function pitch(s) {
  return Math.atan((height(s + 1) - height(s - 1)) / 2);
}
export function lamp(s) {
  const tunnel = s > 3100 && s < 3900;
  return tunnel ? 0.66 + 0.12 * Math.cos(s * Math.PI / 6) : (0.5 + 0.5 * Math.cos((s - 16) * Math.PI / 16)) ** 2;
}
export function random(seed) {
  return () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
}
