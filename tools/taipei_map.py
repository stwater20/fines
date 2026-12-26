#!/usr/bin/env python3
"""把開放街圖（OpenStreetMap）的台北信義區轉成遊戲地圖 assets/data/xinyi.json。

用法（需要 shapely；平常不用跑，只有要更新地圖時才跑）：
    python3 tools/taipei_map.py osm.json          # 用已下載的 Overpass 結果
    python3 tools/taipei_map.py --fetch osm.json  # 先從 Overpass 下載，再轉換

地圖資料 © OpenStreetMap 貢獻者，依 ODbL 授權。輸出的座標：x 往東、z 往南，單位公尺。
"""
import json, math, sys, urllib.parse, urllib.request
from collections import defaultdict
from pathlib import Path

from shapely import STRtree
from shapely.geometry import LineString, MultiPolygon, Point, Polygon, box
from shapely.ops import unary_union

ROOT = Path(__file__).resolve().parent.parent
LON0, LAT0 = 121.5645, 25.0372
KX, KZ = 111320 * math.cos(math.radians(LAT0)), 110774
X0, X1, Z0, Z1 = -780, 700, -770, 740
BB = "25.0270,121.5520,25.0480,121.5760"
QUERY = f"""[out:json][timeout:120];(way["highway"]({BB});way["building"]({BB});relation["building"]({BB});
node["highway"~"traffic_signals"]({BB});way["leisure"~"park|garden|pitch"]({BB});relation["leisure"="park"]({BB});
way["natural"~"water|wood"]({BB});node["natural"="tree"]({BB});node["railway"="subway_entrance"]({BB}););out body geom;"""

CLASSES = ["primary", "secondary", "tertiary", "unclassified", "residential", "living_street"]
MAJOR = {"primary", "secondary", "tertiary"}
LANES_ONE = {"primary": 4, "secondary": 3, "tertiary": 2}
HEIGHTS = {"台北101": 34, "臺北大巨蛋": 22, "新光三越A4館": 40, "新光三越A8館": 42, "新光三越A9館": 38, "新光三越A11館": 40, "ATT 4 FUN": 44, "臺北市政府": 52, "國父紀念館": 30, "國泰置地廣場": 212, "展覽大樓": 34, "君悅酒店": 85}
ZONES = [["101", "台北 101", "Taipei 101", 20, 380, 150], ["mall", "信義商圈", "Xinyi Shopping District", 235, 60, 210], ["hall", "市政府", "Taipei City Hall", 0, -60, 150],
         ["sys", "國父紀念館", "Sun Yat-sen Memorial Hall", -430, -310, 170], ["songyan", "松山文創園區", "Songshan Cultural Park", -395, -690, 210], ["44", "四四南村", "44 South Village", -260, 650, 130],
         ["twtc", "世貿中心", "World Trade Center", -260, 330, 150], ["station", "市府轉運站", "Taipei City Hall Bus Station", 60, -390, 130]]


def local(g):
    return (g["lon"] - LON0) * KX, -(g["lat"] - LAT0) * KZ


def num(s):
    try:
        return float(str(s).replace("m", "").split(";")[0].strip())
    except ValueError:
        return None


def dm(v):
    return int(round(v * 10))


def flat(coords):
    return [dm(c) for p in coords for c in p[:2]]


def polys(g):
    if g.is_empty:
        return []
    if g.geom_type == "Polygon":
        return [g]
    return [p for p in getattr(g, "geoms", []) if p.geom_type == "Polygon"]


def heading(a, b):
    return math.atan2(b[0] - a[0], b[1] - a[1])


def adiff(a, b, mod=math.pi):
    d = (a - b) % mod
    return min(d, mod - d)


def main(src):
    data = json.load(open(src))["elements"]
    inside = lambda p: X0 <= p[0] <= X1 and Z0 <= p[1] <= Z1
    frame = box(X0, Z0, X1, Z1)

    # ------------------------------------------------------------ roads → graph
    ways, pos = [], {}
    fake = [-1]
    for e in data:
        t = e.get("tags", {})
        c = t.get("highway")
        if e["type"] != "way" or c not in CLASSES or t.get("tunnel") == "yes" or t.get("bridge") == "yes" or t.get("area") == "yes":
            continue
        if "地下道" in t.get("name", "") or num(t.get("layer", 0)):
            continue
        pts = [local(g) for g in e["geometry"]]
        ids = list(e["nodes"])
        if t.get("oneway") == "-1":
            pts.reverse(); ids.reverse()
        runs, run = [], []
        for k, p in enumerate(pts):
            if inside(p):
                if not run and k:
                    q = LineString([pts[k - 1], p]).intersection(frame)
                    if q.geom_type == "LineString" and q.length > 0.5:
                        fake[0] -= 1; pos[fake[0]] = q.coords[0]; run.append(fake[0])
                pos[ids[k]] = p; run.append(ids[k])
            elif run:
                q = LineString([pts[k - 1], p]).intersection(frame)
                if q.geom_type == "LineString" and q.length > 0.5:
                    fake[0] -= 1; pos[fake[0]] = q.coords[-1]; run.append(fake[0])
                runs.append(run); run = []
        if run:
            runs.append(run)
        one = t.get("oneway") in ("yes", "-1", "1") or t.get("junction") == "roundabout"
        lanes = num(t.get("lanes")) or (LANES_ONE.get(c, 1) if one else 4 if c in MAJOR else 2)
        lanes = int(max(1, min(8, lanes)))
        if not one:
            lanes = max(2, lanes // 2 * 2)
        lw = 3.2 if c in MAJOR else 2.9
        width = lanes * lw + (1.0 if c in MAJOR else 0.6 if not one else 2.2 if lanes == 1 else 0.6)
        limit = num(t.get("maxspeed")) or (50 if c in MAJOR else 30)
        for r in runs:
            if len(r) > 1:
                ways.append(dict(ids=r, one=one, lanes=lanes, w=width, c=CLASSES.index(c), limit=int(limit), name=t.get("name", ""), en=t.get("name:en", "")))
    use = defaultdict(list)
    for w in ways:
        for k, n in enumerate(w["ids"]):
            use[n].append((w, k))
    same = lambda a, b: all(a[k] == b[k] for k in ("one", "lanes", "w", "c", "limit", "name"))

    def is_node(n):
        u = use[n]
        ends = sum(1 if k in (0, len(w["ids"]) - 1) else 2 for w, k in u)
        if ends != 2:
            return True
        if len(u) == 1:
            return False
        (a, ka), (b, kb) = u
        return not same(a, b) or (a["one"] and (ka == 0) == (kb == 0))

    nodes, index, edges = [], {}, []

    def node(n):
        if n not in index:
            index[n] = len(nodes); nodes.append(pos[n])
        return index[n]
    seen = set()
    for wi, w in enumerate(ways):
        ids = w["ids"]
        for k in range(len(ids) - 1):
            if (wi, k) in seen:
                continue
            chain = [(wi, k)]
            seen.add((wi, k))
            seq = [ids[k], ids[k + 1]]
            for front in (False, True):  # grow at the end, then at the start
                while True:
                    n = seq[0] if front else seq[-1]
                    if is_node(n):
                        break
                    step = None
                    for w2, k2 in use[n]:
                        i2 = next(i for i, q in enumerate(ways) if q is w2)
                        for seg, other in ((k2 - 1, k2 - 1), (k2, k2 + 1)):
                            if 0 <= seg < len(w2["ids"]) - 1 and (i2, seg) not in seen:
                                step = (i2, seg, w2["ids"][other])
                    if not step:
                        break
                    seen.add(step[:2])
                    seq.insert(0, step[2]) if front else seq.append(step[2])
            pts = [pos[n] for n in seq]
            ln = LineString(pts)
            if ln.length < 0.8:
                continue
            a, b = node(seq[0]), node(seq[-1])
            pts = [tuple(p) for p in ln.simplify(0.25).coords]
            edges.append(dict(a=a, b=b, p=pts, ln=LineString(pts), **{k: w[k] for k in ("one", "lanes", "w", "c", "limit", "name", "en")}))
    # keep the connected part reachable from the middle of the map
    adj = defaultdict(set)
    for i, e in enumerate(edges):
        adj[e["a"]].add(i); adj[e["b"]].add(i)
    comp, best = {}, []
    for s in range(len(nodes)):
        if s in comp:
            continue
        stack, got = [s], []
        comp[s] = s
        while stack:
            n = stack.pop(); got.append(n)
            for i in adj[n]:
                for m in (edges[i]["a"], edges[i]["b"]):
                    if m not in comp:
                        comp[m] = s; stack.append(m)
        if len(got) > len(best):
            best = got
    keep = set(best)
    edges = [e for e in edges if e["a"] in keep]
    adj = defaultdict(set)
    for i, e in enumerate(edges):
        adj[e["a"]].add(i); adj[e["b"]].add(i)
    print("nodes", len(keep), "edges", len(edges))

    # two carriageways of one street drawn closer together than their lanes are wide: drop lanes until they fit side by side
    squeezed = 0
    ones = [e for e in edges if e["one"] and e["c"] <= 3]
    for i, e in enumerate(ones):
        for f in ones[:i]:
            if e["ln"].distance(f["ln"]) > (e["w"] + f["w"]) / 2:
                continue
            gaps = []
            for s in range(4, int(e["ln"].length) - 3, 4):
                p = e["ln"].interpolate(s); t = f["ln"].project(p)
                if 2 < t < f["ln"].length - 2:
                    q, r, u = f["ln"].interpolate(t), e["ln"].interpolate(s + 1), f["ln"].interpolate(t + 1)
                    if (r.x - p.x) * (u.x - q.x) + (r.y - p.y) * (u.y - q.y) < -0.8:
                        gaps.append(p.distance(q))
            tight = sorted(g for g in gaps if g < (e["w"] + f["w"]) / 2 - 0.3)
            if len(tight) < 4:
                continue
            while (e["w"] + f["w"]) / 2 > tight[len(tight) // 2] + 0.4 and max(e["lanes"], f["lanes"]) > 1:
                g = max(e, f, key=lambda k: k["lanes"])
                g["lanes"] -= 1; g["w"] -= 3.2 if g["c"] <= 2 else 2.9; squeezed += 1
    print("lanes dropped", squeezed)

    ribbons = [e["ln"].buffer(e["w"] / 2, cap_style="flat", join_style="round", quad_segs=4) for e in edges]
    tree = STRtree(ribbons)

    def dir_at(e, s):
        a, b = e["ln"].interpolate(max(0, s - 1)), e["ln"].interpolate(min(e["ln"].length, s + 1))
        return heading((a.x, a.y), (b.x, b.y))

    def crossed(i, s, among=None):
        """is the centre line of edge i at s inside a road that runs across it?"""
        e = edges[i]; p = e["ln"].interpolate(s); h = dir_at(e, s)
        for j in tree.query(p):
            if j == i or (among and j not in among) or not ribbons[j].covers(p):
                continue
            f = edges[j]
            if adiff(h, dir_at(f, f["ln"].project(p))) > math.radians(32):
                return True
        return False

    # usable part of each edge (outside the junction boxes) for lane lines
    for i, e in enumerate(edges):
        L = e["ln"].length
        lo, hi = 0.0, L
        while lo < L and crossed(i, lo):
            lo += 0.5
        while hi > lo and crossed(i, hi):
            hi -= 0.5
        e["lo"], e["hi"] = lo, hi

    # ------------------------------------------------------------ signalised junctions
    sig = [local(e) for e in data if e["type"] == "node" and e.get("tags", {}).get("highway") == "traffic_signals"]
    sig = [Point(p) for p in sig if inside(p)]
    stree = STRtree(sig)
    lit = {n for n in keep if len(adj[n]) >= 3 and len(stree.query(Point(nodes[n]).buffer(24), predicate="intersects"))}
    # small lanes that merely touch a big road between signals are not signalised
    lit = {n for n in lit if len({edges[i]["name"] for i in adj[n]}) > 1 and sum(edges[i]["c"] <= 2 for i in adj[n]) >= 2}
    # a node a few metres before a signalised one belongs to the same junction (the far carriageway of a divided street, a joint in the line):
    # otherwise cars would have to stop in the middle of it
    for _ in range(2):
        lit |= {q for e in edges if e["ln"].length < 26 and e["c"] <= 2 for n, q in ((e["a"], e["b"]), (e["b"], e["a"])) if n in lit and len(adj[q]) >= 2}
    parent = {n: n for n in lit}

    def find(n):
        while parent[n] != n:
            n = parent[n]
        return n
    for e in edges:
        if e["a"] in lit and e["b"] in lit and e["ln"].length < 48:
            parent[find(e["a"])] = find(e["b"])
    for a in lit:
        for b in lit:
            if a < b and math.dist(nodes[a], nodes[b]) < 26:
                parent[find(a)] = find(b)
    groups = defaultdict(list)
    for n in lit:
        groups[find(n)].append(n)

    walks = []
    for e in data:
        t = e.get("tags", {})
        if e["type"] == "way" and t.get("footway") == "crossing":
            pts = [local(g) for g in e["geometry"]]
            if any(inside(p) for p in pts):
                walks.append((LineString(pts), t.get("crossing", "")))
    road = unary_union(ribbons).intersection(frame)
    road = road.buffer(0.7).buffer(-0.7)
    fillets = []
    for n in keep:
        if len(adj[n]) < 3:
            continue
        r = 7 if any(edges[i]["c"] <= 2 for i in adj[n]) else 3
        near = unary_union([ribbons[i] for i in tree.query(Point(nodes[n]).buffer(26))]).intersection(Point(nodes[n]).buffer(26))
        fillets.append(near.buffer(r).buffer(-r).intersection(Point(nodes[n]).buffer(16)))
    road = unary_union([road, *fillets]).intersection(frame).simplify(0.12)

    # crosswalks: the parts of mapped crossings that lie on the carriageway
    cross = []
    for ln, kind in walks:
        q = ln.intersection(road.buffer(0.2))
        if q.is_empty or ln.length < 4:
            continue
        a, b = Point(ln.coords[0]), Point(ln.coords[-1])
        span = LineString([ln.coords[0], ln.coords[-1]])
        if span.length < 4 or span.length > 70 or ln.length > span.length * 1.15:
            continue
        on = span.intersection(road)
        parts = [on] if on.geom_type == "LineString" else [g for g in getattr(on, "geoms", []) if g.geom_type == "LineString"]
        parts = [p for p in parts if p.length > 2.5]
        if not parts:
            continue
        s = sorted(span.project(Point(c)) for p in parts for c in p.coords)
        p0, p1 = span.interpolate(s[0]), span.interpolate(s[-1])
        if any(LineString(c["p"]).distance(LineString([p0, p1])) < 1.5 and adiff(heading(*c["p"]), heading((p0.x, p0.y), (p1.x, p1.y))) < 0.3 for c in cross):
            continue
        cross.append(dict(p=[(p0.x, p0.y), (p1.x, p1.y)], spans=[sorted((span.project(Point(p.coords[0])) - s[0], span.project(Point(p.coords[-1])) - s[0])) for p in parts], sig=-1, ph=0))
    clines = [LineString(c["p"]) for c in cross]
    ctree = STRtree(clines)

    signals = []
    for members in groups.values():
        ms = set(members)
        touching = {i for n in ms for i in adj[n]}
        wide = max(touching, key=lambda i: (-edges[i]["c"], edges[i]["w"], edges[i]["ln"].length))
        ref = None
        ap = []
        for i in touching:
            e = edges[i]
            for fwd in ((True,) if e["one"] else (True, False)):
                end, start = (e["b"], e["a"]) if fwd else (e["a"], e["b"])
                if end not in ms or start in ms:
                    continue
                L = e["ln"].length
                s = max(0.0, L - 70)  # metres from the start of the approach
                while s < L and not crossed(i, s if fwd else L - s, touching):
                    s += 0.5
                mouth = s
                stop = mouth - 3.0
                zebra = None
                for j in ctree.query(e["ln"]):
                    x = e["ln"].intersection(clines[j])
                    if x.is_empty or x.geom_type != "Point":
                        continue
                    d = e["ln"].project(x); d = d if fwd else L - d
                    if mouth - 24 < d < mouth + 6 and (zebra is None or d < zebra):
                        zebra = d
                if zebra is not None:
                    stop = min(stop, zebra - 3.9)
                stop = max(1.0, stop)
                h = dir_at(e, stop if fwd else L - stop) + (0 if fwd else math.pi)
                ap.append(dict(e=i, f=fwd, s=stop, h=h))
        if len(ap) < 2:
            continue
        big = max(ap, key=lambda q: (-edges[q["e"]]["c"], edges[q["e"]]["w"]))
        ref = big["h"]
        for q in ap:
            q["ph"] = 0 if adiff(q["h"], ref) < math.radians(48) else 1
        cx = sum(nodes[n][0] for n in ms) / len(ms); cz = sum(nodes[n][1] for n in ms) / len(ms)
        k = len(signals)
        signals.append(dict(x=cx, z=cz, ap=ap, ref=ref, nodes=sorted(ms)))
        reach = max([math.dist((cx, cz), nodes[n]) for n in ms] + [0]) + 34
        for c, ln in zip(cross, clines):
            m = ln.interpolate(0.5, normalized=True)
            if math.hypot(m.x - cx, m.y - cz) < reach and (c["sig"] < 0 or math.dist((m.x, m.y), (cx, cz)) < c["d"]):
                c["sig"], c["d"] = k, math.dist((m.x, m.y), (cx, cz))
                c["ph"] = 1 if adiff(heading(*c["p"]), ref) < math.radians(45) else 0  # phase of the traffic it crosses
    print("signals", len(signals), "crosswalks", len(cross), "lit", sum(c["sig"] >= 0 for c in cross))

    # ------------------------------------------------------------ buildings
    blds = []
    for e in data:
        t = e.get("tags", {})
        if "building" not in t or t["building"] in ("roof", "construction", "no") or (num(t.get("layer", 0)) or 0) < 0:
            continue
        if e["type"] == "way":
            rings = [[local(g) for g in e["geometry"]]]
            holes = []
        else:
            rings = [[local(g) for g in m["geometry"]] for m in e["members"] if m["role"] == "outer" and m.get("geometry")]
            holes = [[local(g) for g in m["geometry"]] for m in e["members"] if m["role"] == "inner" and m.get("geometry")]
        for r in rings:
            if len(r) < 4 or r[0] != r[-1]:
                continue
            p = Polygon(r, [h for h in holes if len(h) > 3 and Polygon(r).contains(Polygon(h).representative_point())]).buffer(0)
            for q in polys(p):
                blds.append((q, t))
    blds.sort(key=lambda b: -b[0].area)
    solid, out, taken = [], [], []
    names = {}
    for p, t in blds:
        c = p.representative_point()
        if not frame.contains(c) or p.area < 28:
            continue
        name = t.get("name", "")
        p = p.difference(road.buffer(0.6)).simplify(0.45).buffer(0)
        parts = [q for q in polys(p) if q.area > 25]
        if not parts:
            continue
        p = max(parts, key=lambda q: q.area)
        if any(o.intersection(p).area > p.area * 0.4 for o in (taken[i] for i in (STRtree(taken).query(p) if taken else []))):
            continue
        h = num(t.get("height")) or (num(t.get("building:levels")) or 0) * 3.5
        for k, v in HEIGHTS.items():
            if name.startswith(k):
                h = v
        kind = t["building"]
        if not h:
            seed = (int(abs(c.x) * 7) + int(abs(c.y) * 13)) % 5
            h = {"apartments": 15, "residential": 14, "house": 9, "commercial": 26, "office": 34, "retail": 14, "school": 15}.get(kind, 12) + seed * 1.6
        h = max(3.2, h)
        style = 2 if h > 84 else 3 if ("三越" in name or name in ("台北101", "臺北大巨蛋") or "ATT" in name or "展覽" in name or kind == "retail" and p.area > 1500) else 1 if (kind in ("commercial", "office", "hotel", "transportation", "public", "hospital") or h > 42) else 0
        taken.append(p)
        out.append(dict(p=[flat(p.exterior.coords[:-1])] + [flat(r.coords[:-1]) for r in p.interiors if Polygon(r).area > 40], h=dm(h), k=style, **({"n": name} if name else {})))
    print("buildings", len(out))
    homes = unary_union(taken)

    # ------------------------------------------------------------ surfaces, cut into tiles
    side = unary_union([e["ln"].buffer(e["w"] / 2 + (5 if e["c"] <= 1 else 4 if e["c"] == 2 else 1.5), quad_segs=3) for e in edges]).difference(road).intersection(frame)
    green, water = [], []
    for e in data:
        t = e.get("tags", {})
        rings = []
        if e["type"] == "way" and (t.get("leisure") in ("park", "garden", "pitch") or t.get("natural") in ("water", "wood")):
            rings = [[local(g) for g in e["geometry"]]]
        elif e["type"] == "relation" and t.get("leisure") == "park":
            rings = [[local(g) for g in m["geometry"]] for m in e["members"] if m["role"] == "outer" and m.get("geometry")]
        for r in rings:
            if len(r) > 3:
                (water if t.get("natural") == "water" else green).append(Polygon(r).buffer(0))
    medians = unary_union([Polygon(r) for g in polys(road) for r in g.interiors if Polygon(r).buffer(-1.0).buffer(1).area and Polygon(r).area < 1400 and Polygon(r).area / Polygon(r).length < 2.6 and not Polygon(r).intersects(homes)])
    water = unary_union(water).difference(road).difference(homes).intersection(frame)
    green = unary_union([*green]).union(medians).difference(road).difference(homes).difference(water).intersection(frame)
    green = green.difference(side.difference(medians)) if not green.is_empty else green
    side = side.difference(medians)
    lot = frame.difference(unary_union([road, side, green, water]))
    T = 185
    tiles = defaultdict(list)
    for key, g in (("road", road), ("side", side), ("green", green), ("water", water), ("lot", lot)):
        g = g.simplify(0.1).buffer(0)
        x = X0
        while x < X1:
            z = Z0
            while z < Z1:
                for p in polys(g.intersection(box(x, z, x + T, z + T))):
                    if p.area > 0.6:
                        tiles[key].append([flat(p.exterior.coords[:-1])] + [flat(r.coords[:-1]) for r in p.interiors if Polygon(r).area > 0.3])
                z += T
            x += T
    kerbs = []
    for g in polys(road):
        for r in (g.exterior, *g.interiors):
            pts = [c for c in r.simplify(0.15).coords]
            kerbs.append(flat(pts))

    # ------------------------------------------------------------ street trees and lamps
    keepout = unary_union([ln.buffer(4.5) for ln in clines] + [Point(nodes[n]).buffer(13) for n in keep if len(adj[n]) >= 3 and any(edges[i]["c"] <= 2 for i in adj[n])])
    bad_tree = unary_union([road.buffer(0.75), homes.buffer(1.8), keepout, water.buffer(1)])
    from shapely import prepare
    prepare(bad_tree); prepare(road)
    trees, cells = [], defaultdict(list)

    def add_tree(p, gap, kind):
        c = (int(p[0] // 9), int(p[1] // 9))
        for a in (-1, 0, 1):
            for b in (-1, 0, 1):
                if any(math.dist(p, q) < gap for q in cells[(c[0] + a, c[1] + b)]):
                    return
        cells[c].append(p); trees.append((*p, kind))
    for e in data:
        if e["type"] == "node" and e.get("tags", {}).get("natural") == "tree":
            p = local(e)
            if inside(p) and not bad_tree.contains(Point(p)):
                add_tree(p, 4, 0)
    lamps = []
    for e in edges:
        if e["c"] > 2:
            continue
        L = e["ln"].length
        for step, off, sink in ((10.5, 1.5, "t"), (34, 0.9, "l")):
            s = step / 2
            while s < L:
                p = e["ln"].interpolate(s); h = dir_at(e, s)
                for sd in (1, -1):
                    r = e["w"] / 2 + off
                    q = (p.x - math.cos(h) * r * sd, p.y + math.sin(h) * r * sd)
                    if not inside(q):
                        continue
                    if sink == "t" and not bad_tree.contains(Point(q)):
                        add_tree(q, 8, 0)
                    elif sink == "l" and sd == 1 and not road.contains(Point(q)) and not homes.contains(Point(q)) and all(math.dist(q, l[:2]) > 17 for l in lamps):
                        lamps.append((*q, math.cos(h) * sd, -math.sin(h) * sd))
                s += step
    for g in polys(green):
        if g.area < 500:
            continue
        x0, z0, x1, z1 = g.bounds
        inner = g.buffer(-3)
        n = 0
        x = x0
        while x < x1:
            z = z0
            while z < z1:
                q = (x + ((x * 7 + z * 3) % 5) - 2, z + ((x * 5 + z * 11) % 5) - 2)
                if inner.contains(Point(q)) and not bad_tree.contains(Point(q)):
                    add_tree(q, 8, 1)
                z += 12
            x += 12
    trees = [t for t in trees if not any(abs(t[0] - l[0]) < 2.2 and abs(t[1] - l[1]) < 2.2 for l in lamps)]
    print("trees", len(trees), "lamps", len(lamps))

    nm, nl = {}, []
    for e in edges:
        k = (e["name"], e["en"])
        if k not in nm:
            nm[k] = len(nl); nl.append(list(k))
    res = dict(
        source="© OpenStreetMap contributors, ODbL", box=[X0, Z0, X1, Z1], names=nl, zones=ZONES,
        nodes=flat(nodes),
        edges=[[e["a"], e["b"], int(e["one"]), e["lanes"], dm(e["w"]), e["c"], e["limit"], nm[(e["name"], e["en"])], dm(e["lo"]), dm(e["hi"]), flat(e["p"])] for e in edges],
        signals=[[dm(s["x"]), dm(s["z"]), [[q["e"], int(q["f"]), dm(q["s"]), q["ph"]] for q in s["ap"]], s["nodes"]] for s in signals],
        cross=[[flat(c["p"]), [flat([sp]) for sp in c["spans"]], c["sig"], c["ph"]] for c in cross],
        tiles=tiles, kerbs=kerbs, buildings=out, trees=[v for t in trees for v in (dm(t[0]), dm(t[1]), t[2])],
        lamps=[v for l in lamps for v in (dm(l[0]), dm(l[1]), round(l[2] * 100), round(l[3] * 100))],
        metro=[v for e in data if e["type"] == "node" and e.get("tags", {}).get("railway") == "subway_entrance" and inside(local(e)) for v in map(dm, local(e))],
    )
    path = ROOT / "assets/data/xinyi.json"
    path.write_text(json.dumps(res, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(path, round(path.stat().st_size / 1024), "KB")


if __name__ == "__main__":
    args = [a for a in sys.argv[1:] if a != "--fetch"]
    if not args:
        sys.exit(__doc__)
    if "--fetch" in sys.argv:
        req = urllib.request.Request("https://overpass-api.de/api/interpreter", data=urllib.parse.urlencode({"data": QUERY}).encode(), headers={"User-Agent": "fines-map-build/1.0"})
        Path(args[0]).write_bytes(urllib.request.urlopen(req, timeout=180).read())
    main(args[0])
