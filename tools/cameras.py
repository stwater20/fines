"""Static overview, source notes and accessible filters for the local speed map."""
from collections import Counter
from html import escape
import json
from pathlib import Path

PATHS = ['/cameras/']
UPDATED = '2027-01-03'
DATA = 'assets/data/cameras/map.json'
OPEN = 'https://data.gov.tw/dataset/'


def build(*, head, nav, footer, asset, write, base):
    data = json.loads((Path(__file__).resolve().parents[1] / DATA).read_text(encoding='utf8'))
    meta, rows, roads = data['meta'], data['rows'], data['roads']
    local = Counter(r['area'] for r in rows if 'area' in r)
    national = Counter(r['road'] for r in rows if 'road' in r)
    count = len(rows)
    markers = sum(bool(r['point']) for r in rows)
    estimates = sum('里程樁' in r.get('note', '') for r in rows)
    stops = sum(len(r['places']) for r in roads.values())
    title = '全台測速照相地圖｜各縣市測速地點、國道固定測速與交流道查詢｜罰單物語'
    desc = (f'查詢警政署 {count:,} 筆測速執法與國道固定式測速照相紀錄，依縣市、路名、拍攝方向、'
            f'速限篩選，對照國道交流道里程。選擇路段即可練習守法駕駛。公開資料快照，請依現場標誌行駛。')
    ld = [{'@context': 'https://schema.org', '@type': 'CollectionPage',
           'name': title, 'description': desc, 'url': base + PATHS[0], 'dateModified': UPDATED,
           'inLanguage': 'zh-TW', 'citation': [OPEN + str(n) for n in (7320, 13940, 7442, 95016, 166496)]},
          {'@context': 'https://schema.org', '@type': 'BreadcrumbList', 'itemListElement': [
              {'@type': 'ListItem', 'position': 1, 'name': '首頁', 'item': base + '/'},
              {'@type': 'ListItem', 'position': 2, 'name': '測速照相地圖', 'item': base + PATHS[0]}]}]
    html = head(title=title, desc=desc, path=PATHS[0], prefix='../', jsonld=ld,
                extra_head=f'<link rel="stylesheet" href="../{asset("assets/css/cameras.css")}">')
    cities = ''.join(f'<a href="?city={city}#lookup">{city}<b>{local[city]} 筆</b></a>' for city in data['areas'])
    routes = ''
    for key, r in roads.items():
        road = '國道1號高架' if key == '1h' else '國道' + r['number'] + ('' if key.endswith('a') else '號')
        routes += (f'<a href="?road={key}#lookup">{road}<span>{escape(r["name"])}</span>'
                   f'<b>{national[key]} 筆</b></a>')
    html += f"""<body class="site cameras">{nav('../','tools',play_href='../freeway/',play_label='國道練習')}
<main id="main"><div class="cm-shell">
  <div class="cm-heading">
    <div><div class="cm-kicker"><span></span> 交通圖鑑　／　道路查詢</div>
      <h1>全台測速照相地圖</h1>
      <p>出發前先查路段與速限。資料為歷史快照，實際行駛請依現場標誌。</p>
    </div>
    <a href="#sources">資料日期與限制 ↓</a>
  </div>
  <section id="lookup" class="cm-panel" aria-label="搜尋測速與交流道" data-file="../{asset(DATA)}">
    <form id="cm-form" hidden>
      <label class="cm-search"><span>路名、地標或拍攝方向</span>
        <input id="cm-query" type="search" placeholder="例如 圓山、中山路、國五" enterkeyhint="search" maxlength="60" autocomplete="off">
      </label>
      <label><span>縣市或國道</span><select id="cm-area"><option value="">全台</option></select></label>
      <label><span>資料類型</span><select id="cm-kind">
        <option value="">全部資料</option><option value="local">一般道路測速</option><option value="national">國道固定測速</option><option value="stop">交流道與設施</option>
      </select></label>
      <label><span>速限 km/h</span><select id="cm-limit"><option value="">不限</option></select></label>
      <button type="reset">重設</button>
    </form>
    <p id="cm-loading" role="status">測速資料共 {count:,} 筆，國道設施共 {stops} 個里程地標。</p>
    <noscript>請啟用 JavaScript 操作地圖，或到<a href="../freeway/#fw-info">各國道資料頁</a>查閱固定測速清冊。</noscript>
    <div id="cm-body" hidden>
      <div class="cm-map">
        <div class="cm-mapbar">
          <div class="cm-legend"><span>測速</span><span>國道設施</span></div>
          <div class="cm-tools">
            <button type="button" id="cm-plus" aria-label="放大地圖">＋</button>
            <button type="button" id="cm-minus" aria-label="縮小地圖">−</button>
            <button type="button" id="cm-fit">全覽</button>
          </div>
        </div>
        <div class="cm-plot">
          <canvas id="cm-canvas" role="img" aria-label="台灣測速照相與國道示意圖，所有地點也可從清單選取"></canvas>
          <span id="cm-empty" hidden>沒有可標示的位置</span>
        </div>
        <div id="cm-card" aria-live="polite"></div>
      </div>
      <div class="cm-results">
        <div class="cm-group"><strong id="cm-count" role="status"></strong>
          <button type="button" id="cm-share">複製查詢</button>
        </div>
        <div id="cm-list"></div>
        <div id="cm-pages">
          <button type="button" id="cm-prev">上一頁</button>
          <span id="cm-page"></span>
          <button type="button" id="cm-next">下一頁</button>
        </div>
      </div>
    </div>
  </section>
  <section class="cm-index"><h2>各縣市測速執法設置點</h2>
    <p>依資料中的設置縣市統計。另有臺2己線 {local['臺2己線']} 筆，國道路線分開列出。清冊查無紀錄的縣市，仍可能有其他執法設備。</p>
    <div class="cm-cities">{cities}</div>
    <h2>國道固定式測速與交流道</h2>
    <p>點選路線查詢固定測速筆數、設施名稱、整公里標示與練習區間。同一路段不同方向分列。</p>
    <div class="cm-roads">{routes}</div>
  </section>
  <section id="sources" class="cm-index">
    <h2>資料日期與限制</h2>
    <ul>
      <li>一般道路採警政署<a href="{OPEN}7320">測速執法設置點</a>（平臺更新 {meta['generalDate']}），保留非國道 {sum(local.values()):,} 筆。清冊未逐筆標示設備型式。</li>
      <li>國道改採警政署<a href="{OPEN}13940">國道公路固定式測速照相地點</a>（平臺更新 {meta['highwayDate']}）的 {sum(national.values())} 筆國道紀錄，與一般道路清冊的國道項目不重複計算。國道練習另排除匝道及主線速限待查項目。</li>
      <li>地圖共標示 {markers:,} 筆測速資料。其中 {estimates} 筆國道位置因原始座標與里程差異較大，改用<a href="{OPEN}95016">高公局百公尺里程樁</a>推估，逐筆註明。另有 {count-markers} 筆座標異常，僅提供文字。圖上的數字表示聚集筆數。</li>
      <li>縣市輪廓簡化自<a href="{OPEN}7442">內政部行政區界線</a>（{escape(meta['boundary'])}）。國道與設施由<a href="https://www.freeway.gov.tw/Publish.aspx?cnid=1906">設施里程表</a>和里程樁繪製。依<a href="https://www.freeway.gov.tw/Publish.aspx?cnid=1290">隧道里程表</a>比對分向地點，高架段依<a href="{OPEN}166496">交流道座標</a>連線。地標為練習位置，無法代表實際匝道、車道或出入口方向。</li>
      <li>原始資料依<a href="https://data.gov.tw/license">政府資料開放授權條款第 1 版</a>使用。本圖無即時執法資訊，未涵蓋所有移動式、區間測速與施工管制。請在停妥後操作。</li>
    </ul>
    <p><a href="../freeway/">國道駕駛練習</a>　<a href="../violations/speeding/">超速罰鍰</a>　<a href="../guides/safe-following-distance/">安全車距</a></p>
  </section>
</div></main>
{footer('../')}
<script type="module" src="../{asset('assets/js/cameras.js')}"></script>
</body></html>"""
    write('cameras/index.html', html)
