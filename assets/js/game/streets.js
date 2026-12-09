// 晴空市 street names, freeway naming and districts (pure data, no three.js).
// Roads sit on the grid lines x / z ∈ {-2G, -G, 0, G, 2G}; north is −z.

/** block size: distance between parallel roads (m). 100 m blocks leave room to drive between junctions. */
export const G = 100;

/** vertical roads (x = c). A road that changes its name at the centre has { n, s } halves. */
export const V_STREETS = {
  [-2 * G]: { zh: '和平路', en: 'Heping Rd.' },
  [-G]: { zh: '民權路', en: 'Minquan Rd.' },
  0: { n: { zh: '中山北路', en: 'Zhongshan N. Rd.' }, s: { zh: '中山南路', en: 'Zhongshan S. Rd.' } },
  [G]: { zh: '復興路', en: 'Fuxing Rd.' },            // one-way, northbound
  [2 * G]: { zh: '信義路', en: 'Xinyi Rd.' },
};
/** horizontal roads (z = c). { w, e } halves split at x = 0. */
export const H_STREETS = {
  [-2 * G]: { zh: '溫泉路', en: 'Wenquan Rd.' },        // 湯花溫泉街 runs along its west end
  [-G]: { zh: '民生路', en: 'Minsheng Rd.' },
  0: { w: { zh: '忠孝西路', en: 'Zhongxiao W. Rd.' }, e: { zh: '忠孝東路', en: 'Zhongxiao E. Rd.' } },
  [G]: { zh: '中正路', en: 'Zhongzheng Rd.' },         // 騎樓 shopping street
  [2 * G]: { zh: '仁愛路', en: "Ren'ai Rd." },
};

export const FREEWAY = { zh: '國道1號 晴空環線', en: 'Freeway No.1' };
export const CONNECTOR = { zh: '國道聯絡道', en: 'Freeway Connector' };
export const CITY_NAME = { zh: '晴空市', en: 'Qingkong City' };

/** name of the road on grid line c of the given axis at position `along` (z for 'v', x for 'h') */
export function streetName(axis, c, along) {
  const e = (axis === 'v' ? V_STREETS : H_STREETS)[String(c)];
  if (!e) return null;
  if (e.zh) return e;
  return axis === 'v' ? (along < 0 ? e.n : e.s) : (along < 0 ? e.w : e.e);
}

/**
 * Freeway exits, one per connector. The exit number is the mainline mileage (km) at the junction, as on
 * real 國道 exits. One map unit = 1 m everywhere a driver can compare distances: the advance gantry
 * says "100 m" and the 百公尺 posts 100 m either side read exit km ∓ 0.1 (e.g. 1.9K / 2.1K). Only the
 * unseen stretch between two exits is compressed (the 1.6 km loop stands in for 16 km of mainline).
 * side: N (z = −RING, westbound), W (x = −RING, southbound), S (z = +RING, eastbound), E (x = +RING, northbound).
 */
export const EXITS = [
  { side: 'N', no: 2, road: 'zhongshanN', zh: '晴空市區', en: 'Qingkong City', via: '中山北路', dest: '湯花溫泉' },
  { side: 'W', no: 6, road: 'zhongxiaoW', zh: '晴空市區', en: 'Qingkong City', via: '忠孝西路', dest: '星燈夜市' },
  { side: 'S', no: 10, road: 'zhongshanS', zh: '晴空市區', en: 'Qingkong City', via: '中山南路', dest: '晴空宮' },
  { side: 'E', no: 14, road: 'zhongxiaoE', zh: '晴空市區', en: 'Qingkong City', via: '忠孝東路', dest: '提燈塔' },
];

/**
 * Named districts for the radar and zoneAt(). Array order = radar draw order (big background districts
 * first, so the small ones paint on top); `prio` = zoneAt precedence (lowest first, first match wins,
 * after the freeway). limit = speed limit (km/h). 'city' / 'suburb' are the fallbacks inside / outside
 * the grid. Boundaries run mid-block or at a road's end, never along a road, so crossing a district
 * edge raises one zone banner instead of flickering between two (the old 中正路 band did).
 *   school / market: same rectangles as the original zoneAt (gameplay + 夜市巡禮 achievement).
 *   onsen: 溫泉路 from its west end to 民權路 (inside the grid; the creek precinct beyond the outer
 *          sidewalk stays 'suburb' like before); 30 km/h, posted with 前方 40 公尺 advance signs.
 *   tower: the 提燈塔 plaza block interior only (no road passes through it).
 *   arcade: 中正商圈, the whole south of the city from mid-block (z = G/2) to the outer sidewalk: the
 *           騎樓 rows on 中正路, 晴空宮 and the police station. 中正路 itself is entirely inside it.
 */
export const DISTRICTS = [
  { id: 'arcade', prio: 5, name: '中正商圈', en: 'ZHONGZHENG DISTRICT', label: '中正商圈', limit: 50, x0: -2 * G - 10, z0: G / 2, x1: 2 * G + 10, z1: 2 * G + 10, color: '#E8962E' },
  { id: 'school', prio: 1, name: '學校區域', en: 'SCHOOL ZONE', label: '晴空國小', limit: 30, x0: -8, z0: -G - 8, x1: G + 8, z1: 8, color: '#3E8ED0' },
  { id: 'market', prio: 2, name: '星燈夜市', en: 'NIGHT MARKET', label: '星燈夜市', limit: 50, x0: -G, z0: 0, x1: 0, z1: G, color: '#D9432B' },
  { id: 'onsen', prio: 3, name: '湯花溫泉街', en: 'TANGHUA HOT SPRINGS', label: '湯花溫泉', limit: 30, x0: -2 * G - 6, z0: -2 * G - 10, x1: -G + 6, z1: -2 * G + 12, color: '#F28C28' },
  { id: 'tower', prio: 4, name: '提燈塔', en: 'LANTERN TOWER', label: '提燈塔', limit: 50, x0: G + 6, z0: -G + 6, x1: 2 * G - 6, z1: -6, color: '#9B6BD6' },
];
const BY_PRIO = DISTRICTS.slice().sort((a, b) => a.prio - b.prio);

export function districtAt(x, z) {
  for (const d of BY_PRIO) if (x >= d.x0 && x <= d.x1 && z >= d.z0 && z <= d.z1) return d;
  return null;
}
