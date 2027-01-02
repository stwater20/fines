"""Static, crawlable road pages and course picker. Build entirely from local snapshots."""
import json
from html import escape as e
from pathlib import Path

DATA=Path(__file__).resolve().parents[1]/'assets/data/freeway'
ROADS=json.loads((DATA/'roads.json').read_text(encoding='utf8'))
PUBLISHED='2027-01-01'
UPDATED='2027-01-03'
PATHS=['/freeway/']+['/freeway/'+k+'/' for k in ROADS]
CAMERAS=sum(len(r['cameras']) for r in ROADS.values())
MAIN='https://www.freeway.gov.tw/Publish.aspx?cnid='
DATASET='https://data.gov.tw/dataset/'
THREE_PATH='assets/vendor/three-0.160.0/'
GAME_LIBS='sky audio vehicles models kit fleet vehicle-finish env toon trim street-protocol quality casebook street-data share conditions'.split()


def name(r):
    return '國道1號高架' if r['id']=='1h' else '國道'+r['number']+('' if r['id'].endswith('a') else '號')


def long_name(r):
    digit='〇一二三四五六七八九十'[int(r['id'].rstrip('ah'))]
    return '國道'+digit+('號高架' if r['id']=='1h' else '甲' if r['id'].endswith('a') else '號')


def km(m):
    return f'{m/1000:.3f}'.rstrip('0').rstrip('.')+'K'


def coord(x,y):
    return (round((x-20000)*.000914,2),round(y*.001,2))


def road_map(selected):
    def path(points):
        return 'M'+' '.join('%g,%g'%coord(x,y) for x,y in points)
    coast=path(json.loads((DATA/'coast.json').read_text()))
    lines=[]
    for k in [i for i in ROADS if i!=selected]+[selected]:
        pts=json.loads((DATA/(k+'.json')).read_text())
        step=max(1,len(pts)//150)
        d=path([(x,y) for m,x,y,z in pts[::step]+[pts[-1]]])
        lines.append(f'<path data-id="{k}" class="fw-line {"chosen" if k==selected else ""}" d="{d}"/>')
    return f"""<svg class="fw-island" viewBox="-28 0 204 368" aria-label="台灣本島國道路網，黃色為選擇的國道" role="img">
    <path d="{coast}Z" fill="#224d4a" stroke="#5f8e83" stroke-width=".85"/>
    {''.join(lines)}
    <g class="fw-labels"><text x="102" y="16">基隆</text><text x="24" y="52">桃園</text><text x="158" y="83">宜蘭</text>
    <text x="0" y="128">台中</text><text x="-12" y="198">嘉義</text><text x="-20" y="240">台南</text><text x="-12" y="287">高雄</text>
    <text x="77" y="298">屏東</text><text x="149" y="171">花蓮</text></g>
    <g id="fw-span"></g></svg>"""


def terminal(r):
    return next(label for n,label in r['stops'] if n==r['stops'][-1][0])


def route_info(r):
    k=r['id']
    dirs=r['dirs']
    def table(title,cols,rows):
        return ('<h3>'+title+'</h3><table><thead><tr>'+''.join(f'<th scope="col">{col}</th>' for col in cols)+
               '</tr></thead><tbody>'+''.join('<tr>'+''.join(f'<td>{v}</td>' for v in row)+'</tr>' for row in rows)+'</tbody></table>')
    segments=r['limits']
    limits=[['雙向',km(m)+' – '+km(segments[i+1][0] if i+1<len(segments) else r['last']),str(v)]
            for i,(m,v) in enumerate(segments)]
    limits.extend([[d+'向例外',km(a)+' – '+km(b),str(v)] for d,a,b,v in r['special']])
    cam=''
    for d in dirs:
        pts=sorted([c for c in r['cameras'] if c[0]==d],key=lambda c:c[1],reverse=d==dirs[1])
        if pts:
            cam+=f'<details><summary>{d}向固定測速 · {len(pts)} 筆</summary><div class="fw-points">'+''.join(
                f'<span>{km(m)} <b>{v} km/h</b></span>' for _,m,v,_ in pts)+'</div></details>'
    if not cam:
        cam='<p>這份國道固定測速清冊沒有可套用到本線的紀錄。全程仍會計算遵守速限的里程。</p>'
    if r['notes']:
        cam+='<p>以下紀錄僅供查核，遊戲主線不計罰。</p><ul>'+''.join(
            f'<li>{e(loc)}，{v} km/h，{reason}</li>' for _,loc,v,reason in r['notes'])+'</ul>'
    bores=table('隧道里程',['隧道','方向','起訖里程'],[[n,d+'向',km(a)+' – '+km(b)] for d,a,b,n in r['tunnels']]) if r['tunnels'] else ''
    facilities=''.join(f'<li><b>{n}K</b>{e(label)}</li>' for n,label in r['stops'])
    target_ids=dict.fromkeys(j[2] for j in r['links'])
    onward='　'.join(f'<a href="../{i}/">{name(ROADS[i])}</a>' for i in target_ids)
    return f"""<section><h2>{name(r)}速限與固定測速照相</h2>
    <p>{long_name(r)}（{r['name']}）的主要路段速限依高速公路局一般車輛資料整理。分向例外優先，施工、末端降速及可變速限請依現場標誌。路線練習採里程樁 {km(r['first'])} 到 {km(r['last'])} 的範圍。</p>
    {table('主要路段速限',['方向','區間','km/h'],limits)}
    <h3>固定式測速照相地點</h3><p>國道公路警察局 2026 年 7 月 20 日資料，依方向排列。這是遊戲採用的歷史快照，無法反映設備目前狀態。</p>{cam}{bores}
    <h3>交流道、服務區與端點</h3>
    <p>採<a href="{MAIN}1906&amp;p={r['page']}">高公局設施里程表</a>的整公里標示。起訖點是練習地標，部分交流道只開放特定方向。{'可接續練習 '+onward+'。' if onward else ''}</p>
    <ol class="fw-stops">{facilities}</ol></section>"""


def dashboard():
    return """<section id="fw-game" aria-label="國道駕駛" hidden>
    <canvas id="road" aria-label="國道三維駕駛畫面"></canvas>
    <div class="fw-hud">
      <div class="fw-nav">
        <div class="fw-course"><b id="fw-road"></b><span id="fw-km"></span></div>
        <div class="fw-guide"><b id="fw-next"></b><span id="fw-distance"></span></div>
        <progress id="fw-progress" max="1" aria-label="行程進度"></progress>
      </div>
      <button id="fw-pause" aria-label="暫停與行程">Ⅱ</button>
      <div id="fw-alert" role="status"></div>
      <button id="fw-join" hidden></button>
      <canvas id="fw-radar" width="288" height="288" aria-label="行進位置及前方路線"></canvas>
      <div class="fw-gauge"><div id="fw-limit"></div><div id="fw-dial"><b id="fw-speed">0</b><small>km/h</small></div></div>
      <div class="fw-strip"><b id="fw-score"></b><span id="fw-left"></span></div>
      <div id="fw-turn" role="status"></div><div id="fw-lanes" aria-hidden="true"></div>
      <div class="fw-pads">
        <div id="fw-steering"><button id="fw-l" aria-label="向左轉向">←</button><button id="fw-r" aria-label="向右轉向">→</button><span class="fw-stick" aria-hidden="true"></span></div>
        <div class="fw-mid"><button id="fw-view" title="切換跟車、座艙、車頭視角（V）">視角</button><button id="fw-cruise" aria-pressed="false">巡航</button></div>
        <div><button id="fw-brake">煞車</button><button id="fw-gas">油門</button></div>
      </div>
    </div><div id="fw-sheet" hidden><div role="dialog" aria-modal="true" aria-labelledby="fw-caption"></div></div>
    </section>"""


def build(head,nav,footer,write,asset,crumbs,breadcrumb,base):
    for key in [None,*ROADS]:
        prefix='../../' if key else '../'
        pre=prefix+'freeway/'
        selected=key or '1'
        r=ROADS[selected]
        line=name(r)
        path='/freeway/'+(key+'/' if key else '')
        title=(line+' '+r['name']+'｜速限、交流道里程與固定測速照相' if key else '台灣高速公路地圖｜全台國道速限、交流道與測速照相模擬')+'｜罰單物語'
        desc=(f"{long_name(r)}從{r['stops'][0][1]}到{terminal(r)}，查看{r['name']}各路段速限、交流道里程與固定式測速資料。選擇行駛方向和時段，在 3D 座艙中練習跟車與遵守速限。"
              if key else f"全台高速公路 3D 駕駛遊戲。從台灣國道地圖選起訖點，以跟車或座艙視角體驗日間與雨夜駕駛，沿高公局里程樁路線行駛，練習通過雪山隧道和 {CAMERAS} 筆分向固定測速點。可查各國道速限、交流道與服務區。")
        chain=[('首頁','/'),('全台高速公路','/freeway/')]
        if key:chain.append((line,path))
        docs=[breadcrumb(chain),{"@context":"https://schema.org","@type":"VideoGame","name":"罰單物語・"+(line if key else '全台高速公路'),
               "url":base+path,"inLanguage":"zh-TW","description":desc,"datePublished":PUBLISHED,"dateModified":UPDATED,
               "isAccessibleForFree":True,"gamePlatform":"Web browser","playMode":"https://schema.org/SinglePlayer",
               "citation":[DATASET+'13940',DATASET+'95016',DATASET+'37661',MAIN+'183&p=6',MAIN+'1906',MAIN+'1290']}]
        if not key:
            docs.append({"@context":"https://schema.org","@type":"ItemList","itemListElement":[
                {"@type":"ListItem","position":i,"name":name(q),"url":base+'/freeway/'+k+'/'} for i,(k,q) in enumerate(ROADS.items(),1)]})
        modules=['game/'+f for f in GAME_LIBS]+['violations-data','freeway/main','freeway/scene','freeway/drive','freeway/controls','freeway/surface','freeway/scenery','freeway/signs','freeway/architecture','freeway/traffic','freeway/cabin','freeway/weather','freeway/tunnel','freeway/rearview']
        imports={'three':prefix+THREE_PATH+'three.module.min.js'}
        for m in modules:
            url='assets/js/'+m+'.js'
            imports[prefix+url]=prefix+asset(url)
        header=f'<link rel="stylesheet" href="{prefix}{asset("assets/css/freeway.css")}"><script type="importmap">{json.dumps({"imports":imports})}</script>'
        doc=head(title=title,desc=desc,path=path,prefix=prefix,jsonld=docs,extra_head=header)
        tabs=''.join('<a href="'+pre+i+'/"'+(' aria-current="page"' if i==key else '')+f' aria-label="{name(q)} {q["name"]}">{q["number"]}</a>' for i,q in ROADS.items())
        choices=''.join(f'<option value="{i}"'+(' selected' if i==selected else '')+f'>{name(q)}　{q["name"]}</option>' for i,q in ROADS.items())
        urls={i:prefix+asset('assets/data/freeway/'+i+'.json') for i in [*ROADS,'roads']}
        total=route_info(r) if key else '<section><h2>各國道速限與交流道里程</h2><p>固定測速數按清冊中的方向與里程分開計算，同一位置雙向分列。選擇路線可看各線資料。</p><div class="fw-index">'+''.join(
                f'<a href="{pre}{i}/"><b>{name(q)}</b><span>{q["name"]}</span><small>{q["stops"][0][1]} → {terminal(q)}　·　{len(q["cameras"])} 筆</small></a>' for i,q in ROADS.items())+'</div></section>'
        presets='' if key else """<div class="fw-journeys" aria-label="精選路段">
<button type="button" data-journey="1,23000,41000">圓山到林口</button>
<button type="button" data-journey="5,14000,30000">雪山隧道</button>
<button type="button" data-journey="3,383000,391000">高屏溪斜張橋</button></div>"""
        intro='全台高速公路' if not key else line+' '+r['name']
        doc+=f"""<body class="site freeway">
{nav(prefix,play_href='#fw-form',play_label='國道選線')}<main id="main">
<div class="fw-layout">
{crumbs([(n, prefix+p[1:] if p!=path else None) for n,p in chain])}
<div class="fw-board">
<div class="fw-cart"><span class="fw-north">↑ N</span>{road_map(selected)}
<small>WGS84　/　路線示意</small>
<div id="fw-inset" hidden><span id="fw-zoomtitle"></span>
<svg id="fw-detail" viewBox="0 0 164 120" role="img" aria-label="練習區間放大圖"></svg>
<span id="fw-ends"></span></div></div>
<div class="fw-pick">
<div class="fw-over">TAIWAN　/　FREEWAY　 · 　單機</div>
<h1>{intro}</h1>
<p>{'10 條國道＋國一高架　' if not key else '選區間練習駕駛　'}<a href="#fw-info">查速限與測速資料 ↓</a></p>
<nav class="fw-tabs" aria-label="各國道資料頁">{tabs}</nav>
<form id="fw-form"><div id="fw-daily" role="status" hidden></div>{presets}
<label>國道路線<select id="fw-select">{choices}</select></label>
<div class="fw-ends">
<label>從<select id="fw-from" aria-label="起點地標"></select></label>
<button type="button" id="fw-switch" aria-label="交換起點和終點">⇄</button>
<label>到<select id="fw-to" aria-label="終點地標"></select></label>
</div>
<div id="fw-pair"></div>
<div class="fw-zoom"><span id="fw-summary" aria-live="polite"></span>
<label><select id="fw-scale" aria-label="里程比例"><option value="10">縮程 ×10</option><option value="1">原里程 ×1</option></select></label></div>
<fieldset class="fw-period"><legend>時段與天候</legend>
<label><input type="radio" name="period" value="day" checked><span>日間</span></label>
<label><input type="radio" name="period" value="dusk"><span>黃昏</span></label>
<label><input type="radio" name="period" value="night"><span>夜間</span></label>
<label><input type="radio" name="period" value="rain"><span>雨夜</span></label></fieldset>
<fieldset class="fw-period fw-camera"><legend>駕駛視角</legend>
<label><input type="radio" name="camera" value="chase" checked><span>跟車</span></label>
<label><input type="radio" name="camera" value="cabin"><span>座艙</span></label>
<label><input type="radio" name="camera" value="front"><span>車頭</span></label></fieldset>
<div id="fw-options">
<div id="fw-config">
<label>手機轉向<select id="fw-method"><option value="buttons">左右按鍵</option><option value="slide">滑桿微調</option></select></label>
<label>按鍵位置<select id="fw-hand"><option value="left">左手轉向</option><option value="right">右手轉向</option></select></label>
<p id="fw-help" aria-live="polite"></p>
</div>
</div>
<div class="fw-depart"><button id="fw-start" disabled>載入路線中…</button>
<button type="button" id="fw-copy" aria-label="複製行程連結" title="複製行程連結" disabled>
<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M10 13a5 5 0 0 0 7 .5l3-3a5 5 0 0 0-7-7L11 5M14 11a5 5 0 0 0-7-.5l-3 3a5 5 0 0 0 7 7l2-1.5"/></svg>複製</button></div>
</form>
<p id="fw-msg" role="status">方向鍵或觸控駕駛，可開啟自動跟車巡航。</p>
<noscript>請啟用 JavaScript 開車。各線里程與速限可直接閱讀。</noscript>
</div></div>
<div class="fw-info" id="fw-info"><p><a href="{prefix}cameras/{'?road='+key if key else ''}">查測速地圖與交流道 →</a>　<a href="{prefix}passport/">環島護照與每日挑戰 →</a></p>{total}
<section><h2>怎麼玩國道駕駛？</h2>
<p>選起點、終點，交換兩地即可反向。「複製」可分享相同路段、比例、天候和視角。按住油門或 W 加速，煞車或 S 減速，行進中用左右鍵或 A、D 自由轉向。輕點微調，按住持續轉，放開後車身逐漸沿路直行，保留你選的位置。手機可一指踩油門，另一指按方向鍵，或改用滑桿控制轉向幅度。滑得越遠，轉得越多。按住踏板可直接滑到另一個踏板，滑出兩個踏板即鬆開。選線時和暫停後都能切換左右手。遇到護欄或鄰車時會限制位移。隧道雙白線會提醒你保持車道。方向鍵的橘色圓點表示該側有車，車道圖下緣的橘線表示後車接近。按 C 巡航跟車時仍可自行轉向，V 或「視角」依序切換跟車、座艙與車頭。寬螢幕標準畫質下，座艙可從後視鏡觀察後車。按 Esc 或右上角暫停，可切換日間、黃昏、夜間與雨夜，或開啟流暢模式，減少遠景與倒影。接近可轉接的系統交流道時，按「轉接」選擇接續路線。</p>
<p>縮程模式把道路距離縮成十分之一，速限和里程牌仍按原資料。每次通過同方向固定測速點，遊戲按儀表速度判定，超速會收到模擬罰單，金額取遊戲圖鑑的罰鍰區間下限。可在晴空市「互動」查看週報與證據。</p>
<p><a href="{prefix}violations/highway-speed/">國道超速罰多少</a>　<a href="{prefix}violations/severe-speeding/">嚴重超速</a>　<a href="{prefix}guides/hsuehshan-tunnel/">雪山隧道速限</a>　<a href="{prefix}play/?mode=tunnel">雪隧車距挑戰</a></p></section>
<section><h2>資料來源與模擬範圍</h2>
<p>整理於 {UPDATED}。依<a href="{DATASET}95016">國道百公尺里程樁</a>的座標與方向繪製，含國四豐潭段與國二甲。國一高架改用<a href="{DATASET}166496">交流道座標</a>連線。樁位資料統計至 2023 年，與<a href="{MAIN}1906">設施整公里牌號</a>可能不同，國四、國三甲等終點按最後一個樁位結算。</p>
<p><a href="{DATASET}13940">國道公路警察局固定測速清冊</a>於 2026 年 7 月 20 日列出 177 筆，扣除台 2 己線 1 筆、匝道 3 筆與速限待核對 3 筆，採用 {CAMERAS} 筆。另比對<a href="{DATASET}7320">測速執法設置點</a>。速限依<a href="{MAIN}183&amp;p=6">主要路段表</a>，隧道分向依<a href="{MAIN}1290">隧道里程表</a>。</p>
<p>車道數依<a href="{DATASET}37661">高速公路局車輛偵測器靜態資料</a>（{r['section']['date']}）整理。各線取雙向主線測站最常見的實際車道數，固定為遊戲中每一方向的車道數。{'本線共取 '+str(r['section']['sampleCount'])+' 筆，模擬單向 '+str(r['section']['lanes'])+' 車道。' if key else ''}遊戲統一以雙白線練習隧道內保持車道，實際依各隧道標線行駛。</p>
<p>國道一號圓山段以<a href="https://authority.dila.edu.tw/place/search.php?code=PL000000059490">圓山飯店位置</a>安排地標。國道三號<a href="https://www.freeway.gov.tw/Southernarchives/publish.aspx?NID=3332&amp;P=12895">高屏溪斜張橋</a>採 386.038K 到 386.554K，按遊戲比例調整塔高與跨距。</p>
<p>起訖地標供模擬定位，不代表可在該處上下國道。國道主線的彎道有平滑處理。沿線建築、橋梁、植被、車流、車道配置、天候、時段光線、號誌和轉接過場為遊戲示意，未還原實際匝道線形或即時路況。請勿用於導航或預測執法。實際行車依現場標誌、管制和<a href="https://law.moj.gov.tw/LawClass/LawAll.aspx?pcode=K0040012">政府現行法規</a>。</p>
<p>交通部高速公路局、內政部警政署及國道公路警察局開放資料，依<a href="https://data.gov.tw/license">政府資料開放授權條款第 1 版</a>整理。台灣本島輪廓取自 <a href="https://www.naturalearthdata.com/">Natural Earth</a>。</p></section>
</div></div></main>
{footer(prefix)}
{dashboard()}
<script type="application/json" id="fw-files">{json.dumps(urls)}</script>
<script type="module" src="{prefix}{asset('assets/js/freeway/main.js')}"></script>
</body></html>"""
        write(path[1:]+'index.html',doc+'\n')
