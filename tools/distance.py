"""車距試算及兩個互相連結的交通專題。日期記錄實際查核日。"""
CHECKED = "2026-12-29"
CONTROL = "https://law.moj.gov.tw/LawClass/LawAll.aspx?pcode=K0040019"
HSUEHSHAN = "https://www.freeway.gov.tw/Publish.aspx?cnid=3814&amp;p=126"
SOURCES = (f'查核依據為<a href="{CONTROL}">高速公路及快速公路交通管制規則第 6、16 條</a>、'
           f'<a href="{HSUEHSHAN}">高公局雪山隧道常見問題第 12 至 14 題</a>與'
           '<a href="https://law.moj.gov.tw/LawClass/LawSingle.aspx?pcode=K0040012&amp;flno=33">道路交通管理處罰條例第 33 條</a>。')

GUIDES = [
    {
        "slug": "hsuehshan-tunnel", "published": CHECKED, "road": "tunnel",
        "role": "?mode=tunnel", "kicker": "國道 5 號", "short": "雪山隧道速限與車距",
        "title": "雪山隧道速限多少？雪隧車距、變換車道與罰鍰",
        "desc": "雪山隧道正常車流速限為每小時 70 至 90 公里。小型車至少留 50 公尺，大型車至少 100 公尺。進洞前開頭燈，隧道內禁止變換車道。實際行駛以現場標誌、號誌及管制為準。",
        "source": SOURCES,
        "labels": {"no-headlights": "一般道路與國道未開頭燈罰鍰比較", "highway-lane-change": "國道變換車道與方向燈規定",
                   "highway-speed": "國道超速或低於最低速限罰多少？"},
        "sections": [
            ("雪隧最高和最低速限各是多少？", "正常情形下，紅圈標誌上的 90 是最高時速，藍底圓形標誌的 70 是最低時速。若遇施工、事故或臨時管制，依現場號誌及資訊看板指示通行。", ["highway-speed"]),
            ("雪隧裡怎麼看出 50 公尺？", "看右側紅色消防栓箱。相鄰兩箱相隔 50 公尺。假設自己的車頭和前車車尾都在同一段兩箱之間，兩車就靠得太近了。地上的楔形標線也能當參考，同一組裡相鄰兩個楔形相隔 50 公尺。", ["following-distance"]),
            ("塞車時可以貼近前車嗎？", "因壅塞、事故或其他特殊狀況，時速低於 20 公里或停車時，各車種仍要留至少 20 公尺。雙白實線上的反光標記每隔 5 公尺一個，從第一個到第五個是四個間隔。車流放慢時，先配合前方車況，切勿為了達到最低速限而跟得太近。", []),
            ("進洞前先選車道、開頭燈", "入口上方有車道管制號誌，紅叉代表該車道禁止通行。看清可行駛的車道和資訊看板，開啟頭燈並保持到出洞。即使前車比你慢，洞內也不能跨越雙白實線換道。", ["no-headlights", "highway-lane-change"]),
            ("雪隧變換車道罰多少？", "雪隧內違規變換車道，依《道路交通管理處罰條例》第 33 條第 1 項第 4 款，處新臺幣 3,000 至 6,000 元。未保持安全距離、未依規定使用燈光分別適用同項第 2、6 款，法定罰鍰範圍相同。實際金額依違規事實及裁罰基準認定。", []),
        ],
        "faq": [
            ("雪隧時速 80 公里，留 40 公尺夠嗎？", "不夠。正常通行時，雪山隧道小型車至少要保持 50 公尺。一般國道路段的小型車時速除以二算法，不能直接套用在雪隧。"),
            ("雪隧最低速限 70 公里，遇到塞車怎麼辦？", "配合現場號誌、管制和前方車流安全減速，保留車距。車流阻塞時沒有必要為了追上時速 70 公里而冒險加速。"),
            ("遊戲裡的雪山隧道有多長？", "遊戲把路程縮短為 300 公尺，練習路線每 100 公尺記錄一段。場景與車流經過簡化，無法用來預估實際行車時間。"),
        ],
    },
    {
        "slug": "safe-following-distance", "published": CHECKED, "road": "freeway",
        "role": "?mode=tunnel", "kicker": "車距試算", "short": "高速公路安全距離怎麼算？",
        "title": "高速公路安全距離怎麼算？小型車、大型車車距試算表",
        "desc": "正常天候下一般高速公路與快速公路的小型車車距，用時速除以 2，大型車則用時速減 20，結果以公尺計。試算時速 60、80、100、110 公里的車距，並比較雪山隧道的規定。",
        "source": SOURCES + '<a href="https://www.freeway.gov.tw/Publish.aspx?cnid=193&amp;p=39720">高公局行車提醒</a>。',
        "sections": [
            ("小型車時速 100，要留幾公尺？", "一般高速公路路段天候正常，時速 100 公里除以 2，車距至少 50 公尺。如果前方有車切入，先留出空間，讓車距恢復。遇到雨霧、夜間視線不佳或下坡時，還要再拉長距離。", ["following-distance"]),
            ("大型車跟在小客車後面，怎麼算？", "看自己駕駛的車種。假設你開大客車，時速 80 公里，80 減 20 是 60，至少要留 60 公尺。同一個速度，開小型車則是 40 公尺。試算表只示範車距，車種可行駛的路段與速限仍依現場規定。", ["highway-speed"]),
            ("哪些隧道有特別的車距規定？", "在高速公路與快速公路上，長度達 4 公里或經管理機關公告的隧道，正常行駛時小型車須留至少 50 公尺、大型車至少 100 公尺。以雪隧為例，不論時速 70 或 90 公里，小型車都要留至少 50 公尺。", []),
            ("國道未保持安全距離罰多少？", "依《道路交通管理處罰條例》第 33 條第 1 項第 2 款，法定罰鍰是新臺幣 3,000 至 6,000 元。若以逼近前車等方式迫使他車讓道，另可能涉及危險駕駛。", ["following-distance"]),
        ],
        "faq": [
            ("時速 90 公里的小型車應保持多少車距？", "一般國道路段正常天候下，90 除以 2 等於 45，至少 45 公尺。在雪山隧道正常行駛則至少 50 公尺。"),
            ("下雨天也只要用時速除以二嗎？", "時速除以二適用於一般高速公路與快速公路上正常天候的小型車。路滑、視線不佳時要放慢並再增加車距。"),
            ("試算出的數字是煞車距離嗎？", "這是跟車要保留的間距。煞停還受到反應時間、輪胎和路面等影響，不能用這個數字推算能否煞停。"),
        ],
    },
]


def calculator(road):
    """Static defaults and a no-script comparison remain readable without JS."""
    tunnel = road == "tunnel"
    initial = 50 if tunnel else 40
    note = "雪隧正常行駛，小型車至少 50 公尺。" if tunnel else "小型車時速 80 ÷ 2，至少 40 公尺。"
    choices = "".join(f'<button type="button" data-road="{key}" aria-pressed="{str(key==road).lower()}">{label}</button>'
                      for key, label in [("freeway","一般國道"), ("tunnel","雪山隧道"), ("queue","雪隧塞車")])
    return f"""<section class="gap-lab" id="gap-lab" data-scene="{road}" aria-labelledby="gap-title" style="--gap:{initial}%">
  <div class="gap-controls">
    <h2 id="gap-title">安全車距試算</h2>
    <div class="gap-inputs" hidden>
      <div role="group" aria-label="選擇路段及車況">{choices}</div>
      <div role="group" aria-label="選擇你的車種">
        <button type="button" data-size="car" aria-pressed="true">小型車</button>
        <button type="button" data-size="large" aria-pressed="false">大型車</button>
      </div>
      <label class="gap-speed"{' hidden' if tunnel else ''}>行駛時速 <b>80 km/h</b>
        <input type="range" min="60" max="110" step="5" value="80" aria-label="一般國道行駛時速">
      </label>
    </div>
    <p class="gap-condition">實際行駛依現場速限與管制，雨霧或夜間請再拉長車距。</p>
    <noscript>正常天候、一般國道路段，小型車時速除以 2，大型車時速減 20。雪隧正常行駛，小型車至少 50 公尺、大型車至少 100 公尺。</noscript>
  </div>
  <div class="gap-view">
    <div class="gap-result">至少 <strong>{initial}</strong> 公尺</div>
    <div class="gap-road" aria-hidden="true">
      <div class="gap-track"><i class="gap-car"></i><i class="gap-car ahead"></i><span></span></div>
    </div>
    <p role="status" aria-atomic="true">{note}</p>
    <small>車距示意圖，車身未按比例繪製</small>
  </div>
</section>"""


def examples():
    rows = "".join(f'<tr><th scope="row">{s} km/h</th><td>{s//2} 公尺</td><td>{s-20} 公尺</td></tr>'
                   for s in (60,70,80,90,100,110))
    return f"""<section class="block"><h2>一般國道安全距離對照表</h2>
    <table class="gap-examples"><caption>正常天候的計算範例，請依各車種與路段速限行駛。</caption>
    <thead><tr><th scope="col">時速</th><th scope="col">小型車</th><th scope="col">大型車</th></tr></thead>
    <tbody>{rows}</tbody></table></section>"""
