"""Refresh the static speed-enforcement map (Python standard library).

python3 tools/cameras_data.py /tmp/camera-cache --fetch
python3 tools/build.py && node --test tools/cameras.test.mjs

For offline use, supply the government files 7320.json, 7320.csv, 7442.zip
(GML), 13940-0.zip and 13940.json, then run without --fetch. The national
camera export must match the game's reviewed freeway snapshot. If the
national list changes, review and refresh tools/freeway_data.py first.
"""
import argparse
import csv
import io
import json
import math
import re
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET
import zipfile
from pathlib import Path

LOCATION = Path(__file__).resolve().parents[1] / 'assets/data'
OUTPUT = LOCATION / 'cameras'
CITIES = ('基隆市 臺北市 新北市 桃園市 新竹市 新竹縣 苗栗縣 臺中市 彰化縣 南投縣 雲林縣 '
          '嘉義市 嘉義縣 臺南市 高雄市 屏東縣 宜蘭縣 花蓮縣 臺東縣 澎湖縣 金門縣 連江縣').split()


def read(file):
    return json.loads(file.read_text(encoding='utf8'))


def write(file, data):
    file.write_text(json.dumps(data, separators=(',', ':'), ensure_ascii=False) + '\n', encoding='utf8')


def fetch(cache):
    def download(url, file):
        url = urllib.parse.quote(url, safe=':/?&=%()_-+.')
        with urllib.request.urlopen(url, timeout=60) as res:
            (cache / file).write_bytes(res.read())

    cache.mkdir(exist_ok=True, parents=True)
    for key, kind, filename in [(7320, '', '7320.csv'), (7442, 'GML', '7442.zip'), (13940, '', '13940-0.zip')]:
        download('https://data.gov.tw/api/v2/rest/dataset/' + str(key), f'{key}.json')
        dists = read(cache / f'{key}.json')['result']['distribution']
        target = next(d['resourceDownloadUrl'] for d in dists if kind in d['resourceDescription'])
        download(target, filename)


def simplify(poly, tolerance):
    """Douglas-Peucker in degrees (a schematic, not a navigation base map)."""
    if len(poly) <= 2:
        return poly
    ax, ay = poly[0]
    bx, by = poly[-1]
    dx, dy = bx - ax, by - ay
    size = math.hypot(dx, dy)
    far, split = tolerance, None
    for i, (x, y) in enumerate(poly[1:-1], 1):
        dist = abs((y-ay)*dx - (x-ax)*dy) / size if size else math.hypot(x-ax, y-ay)
        if dist > far:
            far, split = dist, i
    if split is None:
        return [poly[0], poly[-1]]
    return simplify(poly[:split+1], tolerance)[:-1] + simplify(poly[split:], tolerance)


def counties(cache):
    with zipfile.ZipFile(cache / '7442.zip') as z:
        name = next(f for f in z.namelist() if f.lower().endswith('.gml'))
        root = ET.fromstring(z.read(name))
    areas = {k: [] for k in CITIES}
    for county in root.findall('{*}featureMember/{*}PUB_行政區域'):
        polygons = areas[county.findtext('{*}名稱')]
        for shape in county.findall('.//{*}coordinates'):
            pts = [[round(float(v), 5) for v in pair.split(',')] for pair in shape.text.split()]
            # Omit distant maritime territories and sub-pixel islets.
            if not 21 < pts[0][1] < 27:
                continue
            poly = simplify(pts, .00125)
            if len(poly) >= 4:
                polygons.append(poly)
    if any(not polys for polys in areas.values()):
        raise ValueError('Missing county boundaries')
    return areas, Path(name).stem


def position(lon, lat):
    try:
        x, y = float(lon), float(lat)
    except ValueError:
        return None
    return [x, y] if 117 < x < 123 and 21 < y < 27 else None


def near_county(pt, polygons):
    """Check county membership with a 0.012° margin for roads near a border."""
    x, y = pt
    inside = False
    for poly in polygons:
        for (a, b), (c, d) in zip(poly, poly[1:]):
            if (b > y) != (d > y) and x < a + (y-b)*(c-a)/(d-b):
                inside = not inside
            dx, dy = c-a, d-b
            t = ((x-a)*dx + (y-b)*dy) / (dx*dx + dy*dy or 1)
            t = min(1, max(0, t))
            if math.hypot(a + t*dx - x, b + t*dy - y) < .012:
                return True
    return inside


def general_points(cache, areas):
    raw = (cache / '7320.csv').read_text(encoding='utf-8-sig')
    for r in csv.DictReader(io.StringIO(raw)):
        area = r['CityName'].strip()
        if area == '設置縣市' or area.startswith('國道'):
            continue  # Use the same dedicated national list as the driving game.
        district, address = r['RegionName'].strip(), r['Address'].strip()
        if address.startswith('台2己線') or address.startswith('臺2己線'):
            area = '臺2己線'
        elif area not in areas:
            raise ValueError('Check new area ' + area)
        pt = position(r['Longitude'], r['Latitude'])
        if pt and area in areas and not near_county(pt, areas[area]):
            pt = None
        row = dict(area=area, district=district, address=address, point=pt,
                   direction=r['direct'].strip(), limit=int(r['limit']),
                   authority=' '.join(s for s in (r['DeptNm'], r['BranchNm']) if s))
        if pt is None:
            row['note'] = '原始座標待確認，僅列文字。'
        yield row


def point_at(line, m):
    # Convert game map offsets back to longitude and latitude.
    for (a, x, y, _), (b, u, v, _) in zip(line, line[1:]):
        if a <= m <= b:
            t = (m-a)/(b-a)
            return [round(120 + (x+(u-x)*t)/100000, 6), round(25.4 - (y+(v-y)*t)/100000, 6)]
    raise ValueError('Chainage outside surveyed range')


def freeway_points(cache):
    roads = read(LOCATION / 'freeway/roads.json')
    index = {}
    lines = {}
    for key, road in roads.items():
        lines[key] = read(LOCATION / 'freeway' / (key + '.json'))
        for d, m, limit, number in road['cameras']:
            index[number] = (key, d, m, limit, '')
        for number, address, limit, reason in road['notes']:
            index[number] = (key, None, None, limit, reason)
    with zipfile.ZipFile(cache / '13940-0.zip') as z:
        raw = z.read(next(f for f in z.namelist() if f.lower().endswith('.csv') and 'manifest' not in f))
    try:
        decoded = raw.decode('utf-8-sig')
    except UnicodeError:
        decoded = raw.decode('cp950')
    result = []
    for r in csv.DictReader(io.StringIO(decoded)):
        loc = r['設置地點']
        if not loc.startswith('國道'):
            continue
        idx = int(r['設備編號'])
        k, d, m, limit, reason = index.pop(idx)
        if int(r['速限']) != limit:
            raise ValueError('Speed change ' + loc)
        pt = position(r['座標經度'], r['座標緯度'])
        row = dict(road=k, address=loc, point=pt, direction=r['拍攝方向'], limit=limit, authority=r['管轄單位'])
        if m is not None:
            match = re.search(r'([東西南北])向([0-9.]+)公里', loc)
            if not match or match[1] != d or round(float(match[2])*1000) != m:
                raise ValueError('Chainage change ' + loc)
            row.update(m=m, camera=idx)
            if not row['direction'].endswith(d):
                raise ValueError('Direction change ' + loc)
            for direction, a, b, tunnel in roads[k]['tunnels']:
                if direction == d and a <= m < b:
                    row.update(tunnel=tunnel + '隧道')
                    break
            approx = point_at(lines[k], m)
            if not pt or (k != '1h' and math.hypot(approx[0]-pt[0], approx[1]-pt[1]) > .006):
                row.update(point=approx, note='原座標待確認，依主線里程樁示意。')
        else:
            if not any(num == idx and label == loc for num, label, _, _ in roads[k]['notes']):
                raise ValueError('Review location ' + loc)
            row['note'] = reason + '，主線練習不計入。' + ('座標待確認，僅列文字。' if not pt else '')
        result.append(row)
    if index:
        raise ValueError('Outdated national list')
    for k, road in roads.items():
        points = [[120+x/100000, 25.4-y/100000] for _, x, y, _ in lines[k]]
        road['path'] = [[round(x,5), round(y,5)] for x,y in simplify(points, .0006)]
        # Match places() in assets/js/freeway/drive.js, including shared km boards.
        stops = []
        for n, label in road['stops']:
            if stops and stops[-1][0] == n:
                stops[-1][1] += '・' + label
            else:
                stops.append([n, label, n*1000])
        stops[0][2], stops[-1][2] = road['first'], road['last']
        road['places'] = [[n, label, m, point_at(lines[k], m)] for n, label, m in stops]
    return result, {k: {key:r[key] for key in ('name','number','dirs','path','places')} for k,r in roads.items()}


def build(cache):
    areas, boundary = counties(cache)
    city = list(general_points(cache, areas))
    if not city or len(city) != len({json.dumps(p, sort_keys=True) for p in city}):
        raise ValueError('Check general road data and possible duplicates')
    highway, roads = freeway_points(cache)
    meta = dict(generalDate=read(cache / '7320.json')['result']['modifiedDate'][:10],
                highwayDate=read(cache / '13940.json')['result']['modifiedDate'][:10],
                boundary=boundary)
    OUTPUT.mkdir(parents=True, exist_ok=True)
    # Preserve printed order within each city. The console supplies contrasting
    # dates because national and general-road snapshots are independent.
    city.sort(key=lambda r:(list(areas).index(r['area']) if r['area'] in areas else 99, r['district'], r['address']))
    write(OUTPUT / 'map.json', dict(meta=meta, areas=areas, roads=roads, rows=city + highway))
    print(meta, len(city), 'local,', len(highway), 'national')
    print('Unmapped', [r['address'] for r in city + highway if not r['point']])
    print('Chainage substitute', [r['camera'] for r in highway if r.get('camera') and r.get('note')])


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('cache', type=Path)
    parser.add_argument('--fetch', action='store_true')
    args = parser.parse_args()
    if args.fetch:
        fetch(args.cache)
    build(args.cache)
