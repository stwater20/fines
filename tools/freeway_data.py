"""Refresh the offline game data. python3 tools/freeway_data.py <download-cache> [--fetch]
The website build only reads the committed snapshot, never calls the APIs.
"""
from collections import Counter
import csv
import xml.etree.ElementTree as ET
import html
import json
import re
import sys
import urllib.parse
import urllib.request
import zipfile
from pathlib import Path

DEST = Path(__file__).resolve().parents[1] / "assets/data/freeway"
COAST = "https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_10m_admin_0_countries.geojson"
F = "https://www.freeway.gov.tw/"
# Facility table, table number, route name, directions of increasing / decreasing chainage.
ROADS = {
    "1": (4617, 0, "中山高速公路", "南北"),
    "1h": (4617, 1, "汐五・五楊高架", "南北"),
    "2": (4618, 0, "機場支線・桃園環線", "東西"),
    "2a": (4618, 1, "大園支線", "東西"),
    "3": (4622, 0, "福爾摩沙高速公路", "南北"),
    "3a": (4622, 1, "台北聯絡線", "東西"),
    "4": (4620, 0, "台中環線", "東西"),
    "5": (4621, 0, "蔣渭水高速公路", "南北"),
    "6": (4619, 0, "水沙連高速公路", "東西"),
    "8": (4623, 0, "台南支線", "東西"),
    "10": (4624, 0, "高雄支線", "東西"),
}
# Published mainline speed table for ordinary passenger cars. Each key is metres.
# Single direction exceptions are applied before the common table.
LIMITS = {
    "1": [[0, 100], [154450, 110], [356000, 100], [370000, 80], [373000, 60]],
    "1h": [[13000, 100]], "2": [[0, 80], [1000, 100]], "2a": [[0, 80]],
    "3": [[0, 90], [35000, 100], [43000, 110]], "3a": [[0, 80]],
    "4": [[0, 100]], "5": [[0, 80], [15000, 90]], "6": [[0, 100]],
    "8": [[0, 80], [4000, 100]], "10": [[0, 80], [6000, 100]],
}
SPECIAL = {"1": [["南", 0, 500, 60], ["北", 370000, 371620, 100]], "3a": [["西", 3800, 4200, 70]]}
# Only connect national freeways. Entries are [source sign km, approach,
# destination road, destination sign km, permitted headings, name].
def junctions():
    links = {k: [] for k in ROADS}
    def pair(a, b, ka, kb, name):
        links[a].append([ka, ROADS[a][3], b, kb, ROADS[b][3], name])
        links[b].append([kb, ROADS[b][3], a, ka, ROADS[a][3], name])
    pair("1","2",52,8,"機場系統")
    pair("1","3",99,100,"新竹系統")
    pair("1","4",165,11,"台中系統")
    pair("1","3",192,196,"彰化系統")
    pair("1","8",315,6,"台南系統")
    links["1"].append([362,"南北","10",1,"東西","鼎金系統"])
    links["10"].extend([[1,"東","1",362,"南","鼎金系統"], [1,"西","1",362,"南北","鼎金系統"]])
    pair("3","3a",20,5,"木柵")
    pair("3","4",169,2,"中港系統")
    pair("3","8",346,14,"新化系統")
    pair("3","10",383,19,"燕巢系統")
    links["1"].append([11,"北","3",10,"南北","汐止系統"])
    links["3"].extend([[10,"南","1",11,"南北","汐止系統"],[10,"北","1",11,"北","汐止系統"]])
    for a, b, ka, kb, name, d in [
        ("3","5",16,0,"南港系統","南"), ("3","6",214,0,"霧峰系統","東"),
        ("3","2",54,20,"鶯歌系統","西"), ("2","2a",1,2,"大園","西")]:
        links[a].append([ka,ROADS[a][3],b,kb,d,name])
        links[b].append([kb,ROADS[b][3].replace(d,""),a,ka,ROADS[a][3],name])
    for km, name, ds in [(13,"汐止端","南"),(32,"五股轉接道","北"),(35,"泰山轉接道","南"),(59,"中壢轉接道","南北"),(71,"楊梅端","北")]:
        for d in ds:
            rev = "北" if d=="南" else "南"
            links["1"].append([km,d,"1h",km,d,name])
            links["1h"].append([km,rev,"1",km,rev,name])
    links["1h"].append([52,"南北","2",8,"西","機場系統"])
    return links


def get(url, path):
    url = urllib.parse.quote(url, safe=":/?&=%()_-+.")
    with urllib.request.urlopen(url, timeout=60) as res:
        path.write_bytes(res.read())


def download(root):
    root.mkdir(exist_ok=True, parents=True)
    for code in (13940, 95016, 166496):
        path = root / f"{code}.json"
        get(f"https://data.gov.tw/api/v2/rest/dataset/{code}",path)
        for i, item in enumerate(json.loads(path.read_bytes())["result"]["distribution"]):
            url = item["resourceDownloadUrl"]
            get(url, root / f"{code}-{i}.{url.split('.')[-1]}")
    for n in range(4617,4625):
        get(F+f"Publish.aspx?cnid=1906&p={n}", root/f"{n}.html")
    get(F+"Publish.aspx?cnid=1290",root/"tunnels.html")
    get(F+"publish.aspx?cnid=183&p=6",root/"limits.html")
    get(COAST,root/"coast.json")
    get("https://tisvcloud.freeway.gov.tw/history/motc20/VD.xml",root/"VD.xml")
    print("Review limits.html, ramp exceptions and junctions against the updated tables before publishing.")


def rows(tb):
    for tr in re.findall('<tr.*?</tr>',tb,re.S|re.I):
        yield [''.join(html.unescape(re.sub('<[^>]+>',' ',td)).split())
               for td in re.findall(r'<t[dh].*?>(.*?)</t[dh]>',tr,re.S|re.I)]


def facilities(root, page, index):
    tables = [tb for tb in re.findall(r'<table.*?</table>',(root/f"{page}.html").read_text(),re.S|re.I)
              if '里程' in tb and '設施名稱' in tb]
    result = []
    for row in rows(tables[index]):
        if len(row)<4 or '合計' in row[0] or not re.fullmatch('(高架)?[0-9]+',row[1]):
            continue
        name = row[0].split('(')[0]
        result.append([int(row[1].replace('高架','')),name])
    return result


def tunnels(root):
    out = {k:[] for k in ROADS}
    for r in rows((root/'tunnels.html').read_text()):
        if not r or not r[0].startswith("國道"): continue
        route = r[0].replace("國道","").replace("號","").replace("甲線","a")
        a,b = sorted(int(x)*1000+int(y) for x,y in re.findall(r'(\d+)[kK]\+(\d+)',r[3]))
        out[route].append([r[2][0],a,b,r[1]])
    return out


def project(lon,lat):
    # Small geographic offsets in 1/100000 degrees for the map, north up.
    return [round((float(lon)-120)*100000),round((25.4-float(lat))*100000)]


def lines(root):
    data = {k:{} for k in ROADS}
    def add(s):
        for row in re.findall('</TR>((?:<TD>.*?</TD>){7})',s,re.S|re.I):
            name,_,x,y,z,m,_ = re.findall(r'<TD>(.*?)</TD>',row,re.S|re.I)
            k = name.replace("國","").replace("甲","a")
            if k in data: data[k][int(m)]=project(x,y)+[round(float(z),1) if z else None]
    sources=json.loads((root/"95016.json").read_bytes())["result"]["distribution"]
    archive=next(i for i,f in enumerate(sources) if 'KML' in f['resourceDescription'])
    with zipfile.ZipFile(root/f"95016-{archive}.zip") as z:
        for f in z.namelist():
            if f.endswith(".kml"): add(z.read(f).decode("utf8"))
    for n in range(len(sources)):
        if n==archive: continue
        raw = (root/f"95016-{n}.csv").read_bytes()
        try: s=raw.decode("utf-8-sig")
        except UnicodeError: s=raw.decode("cp950")
        add(s)
    # Elevated carriageway has no separate chainage file. Interpolate only
    # between its own published interchange positions, independent of ground level.
    ds=json.loads((root/"166496.json").read_bytes())["result"]["distribution"]
    i=next(i for i, row in enumerate(ds) if '高架' in row['resourceDescription'])
    for name, km, x, y in list(csv.reader((root/f"166496-{i}.csv").read_text(encoding="cp950").splitlines()))[1:]:
        data["1h"][int(km.replace("高架",""))*1000]=project(x,y)+[None]
    return data


def cameras(root,roads):
    with zipfile.ZipFile(root/"13940-0.zip") as z:
        raw=z.read(next(f for f in z.namelist() if f.endswith('.csv') and 'manifest' not in f))
    try: s=raw.decode('utf-8-sig')
    except UnicodeError: s=raw.decode('cp950')
    for row in list(csv.reader(s.splitlines()))[1:]:
        idx,loc,d,v=int(row[0]),row[5],row[9][-1],int(row[10])
        if loc.startswith("臺2己"): continue
        assert row[6]=="超速" and loc.startswith("國道"),loc
        k=str("〇一二三四五六七八九十".index(loc[2]))
        if '甲線' in loc: k+='a'
        if '汐五' in loc or '五楊' in loc: k+='h'
        r=roads[k]
        match=re.search(r'([東西南北])向([0-9.]+)公里',loc)
        reason=''
        if not match:
            assert '匝道' in loc or '接國3' in loc
            reason="系統匝道"
            m=None
        else:
            m=round(float(match[2])*1000)
            assert d==match[1] and d in r["dirs"] and r["first"]<=m<=r["last"],loc
            ref=max((l for l in r["limits"] if l[0]<=m))[1]
            for direction,start,end,vmax in r["special"]:
                if d==direction and start<=m<end: ref=vmax
            if k=='3' and m==122500 and d=='北': reason="匝道"
            elif v!=ref: reason="與主線速限表不同"
        if reason:
            r['notes'].append([idx,loc,v,reason])
        else:
            r['cameras'].append([d,m,v,idx])
    for r in roads.values():
        r['cameras'].sort()
        assert len({(c[0],c[1]) for c in r['cameras']})==len(r['cameras'])


def write(path, obj):
    path.write_text(json.dumps(obj,ensure_ascii=False,separators=(',',':'))+'\n',encoding='utf8')


def lane_counts(root):
    # A representative, stable number of lanes for the whole course. A VD
    # measures a single cross section and is not a survey of merge locations.
    source=ET.parse(root/'VD.xml').getroot()
    counts={k:Counter() for k in ROADS}
    for vd in source.find('{*}VDs'):
        ident=vd.findtext('{*}VDID')
        match=re.match(r'VD-N(\d+[AH]?)-[NSEW]-[\d.]+-M-',ident)
        if not match: continue
        k=match[1].lower()
        if '高架' in vd.findtext('{*}RoadName') and k=='1': k='1h'
        if k not in counts: continue
        lanes=int(vd.findtext('.//{*}ActualLaneNum'))
        counts[k][lanes]+=1
    return {k:dict(lanes=min(c,key=lambda v:(-c[v],v)),sampleCount=sum(c.values()),
                   date=source.findtext('{*}UpdateTime')[:10]) for k,c in counts.items()}


def build(root):
    tracks, bores, links = lines(root), tunnels(root), junctions()
    section=lane_counts(root)
    roads={}
    for k,(page,table,name,dirs) in ROADS.items():
        points=[[m,*p] for m,p in sorted(tracks[k].items())]
        assert points and (k=="1h" or all(0<b[0]-a[0]<=100 for a,b in zip(points,points[1:])))
        write(DEST/(k+'.json'),points)
        stops=facilities(root,page,table)
        roads[k]=dict(id=k,name=name,section=section[k],number=k.replace('h','高架').replace('a','甲'),dirs=dirs,
                      first=points[0][0],last=points[-1][0],page=page,stops=stops,
                      limits=LIMITS[k],special=SPECIAL.get(k,[]),tunnels=bores[k],
                      cameras=[],notes=[],links=sorted(links[k]))
        print(k,len(points),len(stops),stops[0],stops[-1],len(bores[k]))
    cameras(root,roads)
    for k,r in roads.items():
        print(k,len(r['cameras']),r['notes'])
    # Natural Earth 1:10m, Taiwan main island outline only.
    tw=next(f for f in json.loads((root/'coast.json').read_bytes())['features'] if f['properties']['ADM0_A3']=='TWN')
    coast=max([p[0] for p in tw['geometry']['coordinates']],key=len)
    write(DEST/'coast.json',[project(x,y) for x,y in coast])
    write(DEST/'roads.json',roads)


if __name__=="__main__":
    cache=Path(sys.argv[1])
    if "--fetch" in sys.argv: download(cache)
    build(cache)
