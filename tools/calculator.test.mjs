import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { estimate, points, reporting } from '../assets/js/calculator.js';

// Render in memory. Test precisely the same legal rows used by the browser and the static table.
const html = execFileSync('python3', ['-B', '-c', [
  'from calculator import build',
  'build(head=lambda **k: "", nav=lambda p,active: "", footer=lambda p: "",',
  '      asset=lambda p:p, write=lambda path, html:print(html), base="https://example.org")'
].join('\n')], { cwd: new URL('.', import.meta.url), encoding: 'utf8' });
const data = JSON.parse(html.match(/id="c-data">(.*?)<\/script>/s)[1]);
const speed = (excess, vehicle = 1, highway = false) => estimate(data, {
  key: 'speeding', vehicle, road: highway ? 'highway-speed' : 'speeding',
  limit: 50, measured: 50 + excess
});

test('all 34 cases are reachable, with citation references and government sources', () => {
  const keys = new Set([...html.matchAll(/<option value="([a-z-]+)">/g)].map(m => m[1]));
  data.speed.forEach(([key]) => keys.add(key));
  assert.equal(Object.keys(data.cases).length, 34);
  for (const [key, value] of Object.entries(data.cases)) {
    assert(keys.has(key), key);
    assert(value.article && value.flno && value.points >= 0 && value.report >= 0, key);
  }
  assert.match(html, /law\.moj\.gov\.tw\/LawClass\/LawGetFile\.ashx/);
  assert.match(html, /1,800 與 12,000/);
  assert.equal(html.match(/scope="row"/g).length, 7);
});

test('dead-even boundaries at 20, 40, 60 and 80 stay in the lower band', () => {
  for (const [offsets, city, freeway] of [
    [[1, 10, 20], [1200, 1600, 1600], [3000, 3500]],
    [[21, 40], [1400, 1800, 1800], [3500, 4500]],
    [[41, 60], [12000, 12000, 18000], [12000, 18000]],
    [[61, 80], [16000, 16000, 24000], [16000, 24000]],
    [[81, 100], [36000, 36000, 36000], [36000, 36000]]
  ]) {
    for (const n of offsets) {
      city.forEach((fee, i) => assert.equal(speed(n, i).price[0], fee));
      freeway.forEach((fee, i) => assert.equal(speed(n, i + 1, true).price[0], fee));
      assert.equal(speed(n).item.points, n > 40 ? 3 : 1);
      assert.equal(speed(n, 1, true).item.points, n > 40 ? 3 : 2);
    }
  }
  assert.match(speed(10).note, /仍可開罰/);
  assert.doesNotMatch(speed(11).note, /勸導/);
  assert.equal(speed(40).key, 'speeding');
  assert.equal(speed(41).key, 'severe-speeding');
});

test('no false result for low speed, missing inputs, unsupported vehicle or invalid case', () => {
  assert(speed(-50).clear && speed(0).clear);
  assert(speed(45, 0, true).error);
  assert(estimate(data, {key: '__proto__'}).error);
  for (const [limit, measured] of [[0, 60], [-5, 100], ['50', ''], [50, '1e2'], [50, 90.5], [50, 1000]]) {
    assert(estimate(data, {key: 'speeding', limit, measured, road: 'speeding', vehicle: 1}).error);
  }
});

test('vehicle rates differ from statutory ranges', () => {
  for (const [key, rates] of [
    ['red-light', [1800, 2700, 3600]], ['red-light-right-turn', [600, 600, 1400]],
    ['pedestrian-yield', [1200, 6000, 6000]], ['no-turn-signal', [1200, 1200, 2800]]
  ]) rates.forEach((value, vehicle) => {
    const res = estimate(data, {key, vehicle});
    assert(res.exact);
    assert.deepEqual(res.price, [value, value]);
  });
  assert.deepEqual(estimate(data, {key: 'wrong-way'}).price, [900, 900]);
  assert.deepEqual(estimate(data, {key: 'illegal-u-turn'}).price, [600, 1800]);
  assert.equal(estimate(data, {key: 'illegal-u-turn'}).exact, false);
  assert.equal(estimate(data, {key: 'highway-shoulder', vehicle: 2}).price[0], 6000);
  assert.equal(estimate(data, {key: 'scooter-highway'}).price[0], 4000);
  assert(estimate(data, {key: 'following-distance', vehicle: 0}).error);
});

test('points apply only to on-site citations, beginner extra only at base 1 or 2', () => {
  for (const base of [0, 1, 2, 3]) {
    assert.equal(points(base, false, true, 5).total, 5);
    assert.equal(points(base, true, true, 0).added, [0, 2, 3, 3][base]);
    assert.equal(points(base, true, false, 0).added, base);
  }
  assert.equal(points(1, true, true, 4).threshold, 6);
  assert.equal(points(3, true, true, 9).threshold, 12);
});

test('civilian eligibility is paragraph-specific and distinct from violation points', () => {
  assert.equal(data.cases['stop-sign'].report, 0);
  assert.equal(data.cases['scooter-phone'].report, 0);
  assert.equal(data.cases['phone-while-driving'].report, 3);
  assert.equal(data.cases['red-curb-parking'].report, 0);
  assert.equal(data.cases['highway-speed'].report, 0);
  assert.equal(data.cases['highway-shoulder'].report, 4);
  assert.match(reporting(0, true, true, true).title, /未列入/);
  assert.match(reporting(7, false, true, true).title, /期限/);
  assert.match(reporting(7, true, true, false).title, /資料/);
  assert.match(reporting(7, true, true, true).title, /已確認/);
});
