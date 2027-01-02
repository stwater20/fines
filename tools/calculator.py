"""台灣罰單試算。統一裁罰基準表 115.10.31 施行版，2027-01-03 核對。"""
from html import escape
import json

from violations_data import VIOLATIONS, CATEGORIES

PATHS = ["/calculator/"]
ACT = "https://law.moj.gov.tw/LawClass/LawSingle.aspx?pcode=K0040012&flno="
RULE = "https://law.moj.gov.tw/LawClass/LawSingle.aspx?pcode=D0080029&flno="
TABLE = "https://law.moj.gov.tw/LawClass/LawGetFile.ashx?FileId=0000427700&lan=C"

# (當場舉發基本點數，條例第 7-1 條第 1 項款次或 0)。只核對各頁指定的項款。
RULES = {
    "red-light": (3, 12), "red-light-right-turn": (1, 12),
    "speeding": (1, 0), "severe-speeding": (3, 0),
    "pedestrian-yield": (3, 7), "stop-sign": (1, 0), "wrong-way": (1, 8),
    "double-yellow": (1, 8), "illegal-u-turn": (1, 11), "sidewalk-driving": (1, 8),
    "red-curb-parking": (0, 0), "phone-while-driving": (1, 3),
    "seatbelt": (0, 0), "no-turn-signal": (1, 5), "dangerous-driving": (3, 6),
    "drunk-driving": (0, 0), "highway-speed": (2, 0), "highway-shoulder": (2, 4),
    "hit-and-run": (0, 0), "evading-police": (0, 0), "scooter-box": (0, 18),
    "ambulance-yield": (0, 8), "scooter-helmet": (0, 3), "scooter-phone": (0, 0),
    "scooter-highway": (0, 4), "scooter-dui": (0, 0), "no-headlights": (1, 5),
    "breath-test-refusal": (0, 0), "following-distance": (2, 4), "stop-line": (0, 18),
    "highway-lane-change": (2, 4), "scooter-hook-turn": (1, 10),
    "unlicensed-driving": (0, 0), "bicycle-dui": (0, 0),
}
# 期限內，按普通重型機車、小型車、大型車排列。無適用車種以 None 表示。
BY_VEHICLE = {
    "red-light": [1800, 2700, 3600], "red-light-right-turn": [600, 600, 1400],
    "pedestrian-yield": [1200, 6000, 6000], "no-turn-signal": [1200, 1200, 2800],
    "no-headlights": [1200, 1200, 2800], "following-distance": [None, 3000, 4000],
    "stop-sign": [1200, 1500, 1800], "double-yellow": [900, 900, 1400],
    "dangerous-driving": [12000, 18000, 18000], "ambulance-yield": [6000, 10000, 20000],
    "evading-police": [10000, 20000, 20000], "highway-lane-change": [None, 3000, 4500],
    "highway-shoulder": [None, 4000, 6000],
}
# 各自限於圖鑑列明的違規態樣，例如無人受傷、未依規定處置「逃逸」。
FIXED = {
    "wrong-way": 900, "sidewalk-driving": 600, "hit-and-run": 3000,
    "scooter-box": 900, "stop-line": 900, "scooter-highway": 4000,
    "scooter-hook-turn": 600,
}
# (違規、超過速限下界、上界、各車種金額)。用同一份數值產生 HTML 表格與前端。
SPEED = [
    ("speeding", 1, 20, [1200, 1600, 1600]),
    ("speeding", 21, 40, [1400, 1800, 1800]),
    ("highway-speed", 1, 20, [None, 3000, 3500]),
    ("highway-speed", 21, 40, [None, 3500, 4500]),
    ("severe-speeding", 41, 60, [12000, 12000, 18000]),
    ("severe-speeding", 61, 80, [16000, 16000, 24000]),
    ("severe-speeding", 81, None, [36000, 36000, 36000]),
]
NOTES = {
    "pedestrian-yield": "限未肇事。機車按一年內首次計算，再犯為 6,000 元。另須參加道安講習。",
    "red-curb-parking": "限單純紅線停車。另停在人行道或行人穿越道的汽車，記點與檢舉規定不同。",
    "no-turn-signal": "限一般道路轉彎。國道變換車道請改選對應項目。",
    "seatbelt": "限一般道路小型車駕駛人。高速或快速公路另有規定。",
    "unlicensed-driving": "限第 21 條第 1 項的機車或小型車。大型車另見第 21 條之 1。",
    "breath-test-refusal": "這是首次拒測的罰鍰，另有吊銷駕照等處分。",
    "bicycle-dui": "慢車不適用汽機車駕駛人違規記點制度。",
    "evading-police": "限違規遭制止後不聽制止或拒停而逃逸，原違規另罰。並吊扣駕照 6 個月、接受道安講習。",
    "ambulance-yield": "另吊銷駕照、吊扣車牌 6 個月，並須參加道安講習。",
    "hit-and-run": "限無人傷亡，未依規定處置而逃逸。另吊扣駕照 1 至 3 個月。",
    "dangerous-driving": "限未肇事。另須當場禁止駕駛、吊扣車牌 6 個月並參加道安講習。",
}


def payload():
    cases = {}
    for v in VIOLATIONS:
        key = v["slug"]
        points, clause = RULES[key]
        cases[key] = {k: v[k] for k in ("name", "fine", "article", "flno")}
        cases[key].update(points=points, report=clause, note=NOTES.get(key, ""),
                          rates=BY_VEHICLE.get(key), fixed=FIXED.get(key))
    return dict(cases=cases, speed=SPEED, act=ACT)


def speed_table():
    roads = {"speeding": "一般", "highway-speed": "高快", "severe-speeding": "全部"}
    rows = []
    for key, lo, hi, prices in SPEED:
        label = f"{lo}–{hi}" if hi else f"{lo} 以上"
        cells = "".join(f"<td>{n:,}</td>" if n else "<td>—</td>" for n in prices)
        rows.append(f'<tr><th scope="row">{roads[key]}<br>{label}</th>{cells}</tr>')
    return "".join(rows)


def options():
    groups = []
    for category, name in CATEGORIES.items():
        items = "".join(f'<option value="{v["slug"]}">{escape(v["name"])}</option>'
                        for v in VIOLATIONS if v["category"] == category
                        and v["slug"] not in {entry[0] for entry in SPEED})
        if items:
            groups.append(f'<optgroup label="{escape(name)}">{items}</optgroup>')
    return "".join(groups)


def build(*, head, nav, footer, asset, write, base):
    path = PATHS[0]
    title = "交通罰單試算｜超速罰多少、違規記幾點、可以檢舉嗎？｜罰單物語"
    desc = "選擇車種、道路和測得時速，試算台灣汽機車超速罰鍰。也能查闖紅燈、未停讓行人等違規的罰鍰、記點與民眾檢舉條件，附政府法規及裁罰基準表。"
    ld = [{"@context": "https://schema.org", "@type": "WebApplication",
           "name": "交通罰單試算", "url": base + path, "description": desc,
           "applicationCategory": "EducationalApplication", "operatingSystem": "Web",
           "inLanguage": "zh-Hant-TW", "isAccessibleForFree": True}]
    css = f'<link rel="stylesheet" href="../{asset("assets/css/calculator.css")}">'
    doc = head(title=title, desc=desc, path=path, prefix="../", jsonld=ld, extra_head=css)
    data = json.dumps(payload(), ensure_ascii=False, separators=(",", ":")).replace("<", "\\u003c")
    law, rule = escape(ACT), escape(RULE)
    doc += f"""<body class="site page">
{nav('../','tools')}
<main class="wrap calc" id="main">
  <header>
    <p class="eyebrow">台灣交通法規 · 2027/01/03 查核</p>
    <h1>交通罰單試算</h1>
    <p>選一個情境，同時查罰鍰、記點和民眾檢舉條件。不用填車牌或個資。</p>
    <nav aria-label="試算項目"><a href="#fine">罰鍰試算</a><a href="#points">記點試算</a><a href="#report">能檢舉嗎</a><a href="#changes">法規新制</a></nav>
  </header>
  <noscript>請開啟 JavaScript 使用試算，或直接查閱下方超速罰鍰表與<a href="../violations/">違規圖鑑</a>。</noscript>
  <div class="calc-grid" id="fine">
    <section class="calc-panel">
      <h2>發生了什麼事？</h2>
      <label>違規項目<select id="c-case"><option value="speeding">超速（含高快速公路、嚴重超速）</option>{options()}</select></label>
      <div id="c-car-fields">
        <label id="c-vehicle-row">車種<select id="c-vehicle">
          <option value="0">普通重型機車</option><option value="1" selected>小型車</option><option value="2">大型車</option>
        </select></label>
        <label id="c-road-row">道路<select id="c-road"><option value="speeding">一般道路</option><option value="highway-speed">高速／快速公路</option></select></label>
      </div>
      <div id="c-speeds">
        <label>最高速限 <small>km/h</small><input type="number" inputmode="numeric" id="c-limit" min="1" max="999" value="50" required></label>
        <label>測得時速 <small>km/h</small><input type="number" inputmode="numeric" id="c-measured" min="0" max="999" value="65" required></label>
      </div>
      <label>舉發方式<select id="c-mode"><option value="remote">逕行舉發（如測速照相）</option><option value="scene">當場舉發</option></select></label>
    </section>
    <section class="calc-ticket">
      <div role="status" aria-atomic="true">
        <h2 id="c-event">試算結果</h2><p id="c-type"></p><strong id="c-amount">—</strong>
        <div class="calc-line"><span id="c-added"></span><span id="c-eligible"></span></div>
        <p id="c-note"></p>
      </div>
      <div class="calc-links" id="c-detail" hidden><a id="c-law"></a><a id="c-guide">看違規圖解 →</a></div>
    </section>
  </div>
  <p class="calc-scope">以自用車、首次單一違規、未載運危險物品且期限內繳納或到案為前提。除肇逃項目外，均以未肇事試算。標示「法定範圍」時只列上下限。實際金額、講習、扣牌及其他處分，依違規當時法規與主管機關裁決為準。<a href="{escape(TABLE)}">政府裁罰基準表（PDF）</a></p>
  <div class="calc-grid">
    <section class="calc-panel" id="points">
      <h2>違規會記幾點？</h2>
      <p id="c-point-case"></p>
      <label>一年內既有有效點數<select id="c-prior">{"".join(f'<option value="{n}">{n} 點</option>' for n in range(12))}</select></label>
      <label class="calc-check"><input type="checkbox" id="c-new">初次領有駕照未滿一年</label>
      <div class="calc-out" role="status" aria-atomic="true"><strong id="c-total"></strong><p id="c-reason"></p></div>
      <p>一年內達 6 點可申請自費講習，每次扣抵 2 點，自達 6 點起一年內最多兩次。每達 12 點吊扣駕照 2 個月。兩年內已吊扣兩次再被記點，會吊銷駕照。</p>
      <p>同案已受吊扣或吊銷駕照處分，不再記點。營業車加記、肇事致傷及實際扣抵另外認定。</p>
      <div class="calc-links"><a href="{law}63">條例第 63 條</a><a href="{rule}2">細則第 2 條</a><a href="#fine">更換情境 ↑</a></div>
    </section>
    <section class="calc-panel" id="report">
      <h2>民眾可以檢舉嗎？</h2>
      <p id="c-report-case"></p>
      <div id="c-checklist" hidden>
        <label class="calc-check"><input type="checkbox" id="c-time">行為終了日起未逾 7 日</label>
        <label class="calc-check"><input type="checkbox" id="c-proof">能說明時間、地點及事實，證據可辨識車輛與違規行為</label>
        <label class="calc-check"><input type="checkbox" id="c-name">願具名提供身分及聯絡資料，並非重複檢舉</label>
      </div>
      <div class="calc-out" role="status" aria-atomic="true"><strong id="c-report-title"></strong><p id="c-report-text"></p></div>
      <p>同車違反同一規定，相隔未逾 6 分鐘且未經過一個路口，限舉發一次。請勿邊開車邊拍攝。本站不代收檢舉，若有立即危險請安全停車後報警。</p>
      <div class="calc-links"><a href="{law}7-1">條例第 7 條之 1</a><a href="{rule}20">細則第 20 條</a><a href="{rule}23">第 23 條</a><a href="../guides/citizen-reporting/">檢舉指南</a><a href="#fine">更換情境 ↑</a></div>
    </section>
  </div>
  <section class="calc-panel calc-reference">
    <h2>超速罰多少？</h2>
    <p>一般道路與高快速公路超速剛好 40 公里仍按各自級距。超過 40 公里才進入嚴重超速。例如速限 50，測得 90 與 91 公里，小型車在一般道路的期限內罰鍰分別為 1,800 與 12,000 元。</p>
    <table>
      <caption>超過最高速限的時速（公里）與期限內罰鍰（元）</caption>
      <thead><tr><th scope="col">道路<br>超速量</th><th scope="col">機車</th><th scope="col">小型車</th><th scope="col">大型車</th></tr></thead>
      <tbody>{speed_table()}</tbody>
    </table>
    <p>「高快」指高速或快速公路。「全部」列出各道路適用的嚴重超速級距。機車欄限普通重型機車在一般道路的試算。超速未逾 10 公里仍可能被開罰，情節輕微且未嚴重危害交通安全、秩序，執法人員才得勸導。</p>
    <div class="calc-links"><a href="{law}40">一般道路第 40 條</a><a href="{law}33">高快第 33 條</a><a href="{law}43">嚴重超速第 43 條</a><a href="{rule}12">勸導細則第 12 條</a><a href="../freeway/">去國道練習控速 →</a></div>
  </section>
  <section class="calc-panel calc-reference" id="changes">
    <h2>近期交通新制</h2>
    <p><time datetime="2026-12-31">2026 年 12 月 31 日</time>　事故涉酒駕嫌疑、拒測或無法吐氣時，警方可依法申請抽血檢測。體格或體能不符基準者須重新審查駕照資格。見<a href="{law}35">第 35 條</a>及<a href="{law}92-2">第 92 條之 2</a>。</p>
    <p><time datetime="2026-10-31">2026 年 10 月 31 日</time>　無照駕駛、酒駕等處罰修正施行。可對照<a href="{law}21">第 21 條</a>、<a href="{law}35">第 35 條</a>及<a href="{law}73">第 73 條</a>。</p>
    <div class="calc-links"><a href="../guides/traffic-rules-2026-12-31/">新制完整說明</a><a href="../violations/">查全部違規</a><a href="#fine">再試算一次 ↑</a></div>
  </section>
</main>
<script type="application/json" id="c-data">{data}</script>
<script type="module" src="../{asset('assets/js/calculator.js')}"></script>
{footer('../')}
</body></html>
"""
    write("calculator/index.html", doc)
