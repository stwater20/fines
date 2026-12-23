// Three small missions a day, the same for everyone on that date. Progress is read from the running statistics,
// so nothing has to be reported here; finishing one earns a stamp.
const POOL = [
  [ // driving manners in town
    { id: 'yield', icon: '🚶', name: '在斑馬線前停讓行人', stat: 'yields', n: 2, unit: '次' },
    { id: 'signal', icon: '💡', name: '打方向燈正確轉彎', stat: 'signalTurns', n: 4, unit: '次' },
    { id: 'stop', icon: '🚦', name: '紅燈時停在停止線後', stat: 'goodStops', n: 3, unit: '次' },
    { id: 'report', icon: '📹', name: '用行車紀錄器檢舉三寶', stat: 'reports', n: 2, unit: '次' },
  ],
  [ // conditions
    { id: 'night', icon: '🌙', name: '夜晚開著頭燈行駛', stat: 'nightLit', n: 600, unit: '公尺' },
    { id: 'rain', icon: '☔', name: '雨天開著頭燈行駛', stat: 'rainLit', n: 600, unit: '公尺' },
    { id: 'breath', icon: '🚔', name: '夜晚停車配合酒測', stat: 'breathTests', n: 1, unit: '次' },
  ],
  [ // places and roles
    { id: 'lane', icon: '🛣️', name: '在國道打燈變換車道', stat: 'laneChanges', n: 3, unit: '次' },
    { id: 'hook', icon: '🛵', name: '騎機車完成兩段式左轉', stat: 'hookTurns', n: 1, unit: '次' },
    { id: 'tunnel', icon: '⛰️', name: '平安通過雪山隧道', stat: 'tunnelTrips', n: 1, unit: '次' },
    { id: 'walk', icon: '📷', name: '在行人模式檢舉違停', stat: 'walkReports', n: 3, unit: '件' },
  ],
];

/** local calendar date, e.g. 2026-12-31 */
export const dayOf = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** one mission from each group; consecutive days never repeat a group's mission */
export function missionsFor(day) {
  const n = Math.floor(Date.parse(day + 'T00:00:00Z') / 864e5);
  return POOL.map((group, k) => group[(n + k) % group.length]); // groups of 4, 3 and 4: the same trio returns after 12 days
}

/** start a new day if the date changed; remembers where each statistic stood */
export function syncDaily(save, day = dayOf()) {
  if (save.daily?.day !== day) {
    const base = {};
    for (const m of missionsFor(day)) base[m.stat] = save.stats[m.stat] || 0;
    save.daily = { day, base, done: [] };
  }
  return save.daily;
}

export function dailyList(save, day = dayOf()) {
  const d = syncDaily(save, day);
  return missionsFor(day).map(m => {
    const value = Math.min(m.n, Math.floor((save.stats[m.stat] || 0) - (d.base[m.stat] || 0)));
    return { ...m, value, done: d.done.includes(m.id) };
  });
}

/** missions finished since the last call; each one adds a stamp */
export function settleDaily(save, day = dayOf()) {
  const won = dailyList(save, day).filter(m => !m.done && m.value >= m.n);
  for (const m of won) { save.daily.done.push(m.id); save.stats.stamps = (save.stats.stamps || 0) + 1; }
  return won;
}
