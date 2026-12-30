// Daytime, night and rain: what people get caught for in each, which 三寶 turn up, and the player's own tally.
// Used by the game and by the 排行榜 page, so nothing here may touch three.js or the DOM.

/** same order as on the 排行榜 page. watch: what the game reminds you of when the conditions change */
export const CONDITIONS = [
  { id: 'day', name: '白天', icon: '☀️', note: '含所有非雨天的日間', watch: ['超速', '紅線停車', '闖紅燈'] },
  { id: 'night', name: '夜晚', icon: '🌙', note: '含黃昏', watch: ['酒駕', '沒開頭燈', '沒停讓行人'] },
  { id: 'rain', name: '雨天', icon: '🌧️', note: '不分日夜', watch: ['沒停讓行人', '沒開頭燈', '跟車太近'] },
];

/** night, wet: 0–1 as the game blends them. Rain counts first, like the official figures on the 排行榜 page */
export const conditionOf = (night, wet) => (wet > 0.5 ? 'rain' : night > 0.4 ? 'night' : 'day');

/** 三寶 and how often each turns up. slug: the rule they break */
export const SANBAO = {
  weave: { name: '蛇行亂切', slug: 'dangerous-driving', day: 2, night: 0, rain: 1 },
  hazard: { name: '雙黃燈臨停', slug: 'red-curb-parking', day: 3, night: 1, rain: 1 },
  redrun: { name: '闖紅燈', slug: 'red-light', day: 2, night: 1, rain: 1 },
  brake: { name: '亂急煞', slug: 'dangerous-driving', day: 2, night: 1, rain: 1 },
  drunk: { name: '酒駕蛇行', slug: 'drunk-driving', day: 0, night: 3, rain: 0 },
  dark: { name: '沒開頭燈', slug: 'no-headlights', day: 0, night: 3, rain: 3 },
  noyield: { name: '不停讓行人', slug: 'pedestrian-yield', day: 1, night: 2, rain: 3 },
  hasty: { name: '雨天不減速', slug: 'speeding', day: 0, night: 0, rain: 3 },
};

/** r: random number in [0, 1) */
export function sanbaoFor(condition, r = Math.random()) {
  const list = Object.keys(SANBAO).filter(k => SANBAO[k][condition] > 0);
  let left = r * list.reduce((sum, k) => sum + SANBAO[k][condition], 0);
  return list.find(k => (left -= SANBAO[k][condition]) < 0) ?? list[list.length - 1];
}

// The hint and the action must agree, even with a closer already handled car.
export const REPORT_RANGE = 40;
export function patrolTarget(cars, player) {
  let target = null, distance = Infinity, duplicate = false;
  for (const c of cars) {
    if (!c.sanbao || c.patrol || c.peer) continue;
    const d = Math.hypot(c.x - player.x, c.z - player.z);
    if (c.sanbao.reported) {
      if (d <= REPORT_RANGE) duplicate = true;
    } else if (d < distance) {
      target = c;
      distance = d;
    }
  }
  return { target, distance, duplicate, inRange: distance <= REPORT_RANGE };
}

/* ------------------------------------------------------------ the player's tally, kept in the save */
/** kind: 'got' (tickets received, by slug) or 'seen' (reported to the police, by name) */
export function addRecord(save, condition, kind, key) {
  const all = save.when ||= {}, c = all[condition] ||= {}, k = c[kind] ||= {};
  k[key] = (k[key] || 0) + 1;
}

/** [[key, count], …], most frequent first; ties keep the order in which they first happened */
export const rankOf = (save, condition, kind) => Object.entries(save?.when?.[condition]?.[kind] || {}).sort((a, b) => b[1] - a[1]);

export const totalOf = (save, condition, kind) => rankOf(save, condition, kind).reduce((n, [, k]) => n + k, 0);

/** tickets from before the tally existed */
export const untimed = (save) => Math.max(0, (save?.tickets || 0) - CONDITIONS.reduce((n, c) => n + totalOf(save, c.id, 'got'), 0));
