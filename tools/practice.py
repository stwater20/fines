"""Traffic practice. The scenarios and short mock tests are original teaching material."""
from html import escape
import json
from violations_data import VIOLATIONS, CATEGORIES

PATHS = ["/practice/"]
UPDATED = "2027-01-03"
SCENES = {
    "pedestrian-yield": ("停讓行人", "看準斑馬線，停穩再起步", "ped"),
    "red-light": ("路口煞車", "觀察燈號，在停止線前停下", "signal"),
    "highway-speed": ("國道速限", "跟著兩段速限調整車速", "speed"),
    "following-distance": ("雪隧車距", "試試不同車種和車況", "gap"),
    "scooter-hook-turn": ("兩段式左轉", "帶著機車走對待轉路線", "turn"),
    "hit-and-run": ("事故現場", "擦撞後怎麼做？釐清責任觀念", "crash"),
}

# question, correct choice, two distractors, feedback. UI shuffles all three.
QUESTIONS = {
    "red-light": ("你在停止線前遇到圓形紅燈，沒有其他指示。車頭應停在哪裡？",
                  "整車停在停止線後方", "跨過停止線停在斑馬線上", "可以駛到路口中央再停",
                  "紅燈禁止通行，車頭也不能越過停止線。接近路口要預留煞停空間。"),
    "red-light-right-turn": ("你打算右轉，面前只有圓形紅燈，沒有放行的箭頭或其他指示。該怎麼做？",
                             "停在停止線後，等允許右轉再通行", "確認沒車就能右轉", "先轉進人行穿越道再等燈",
                             "右轉仍須遵守號誌。等到允許通行，轉彎前還要留意並停讓行人。"),
    "speeding": ("一般道路最高速限 50 km/h。後方車輛一直催促，該如何回應？",
                 "依路況在速限內行駛", "保持 55 km/h 跟上前車", "看到測速照相才減速",
                 "最高速限限制車速上限。即使後車催促，仍要依路況控制車速。"),
    "severe-speeding": ("路段速限 50 km/h。哪個實測速度比速限高出超過 40 km/h？",
                        "95 km/h", "85 km/h", "75 km/h",
                        "95 減 50 等於 45，已超過 40。其餘兩個選項也都超出這段道路的速限。"),
    "pedestrian-yield": ("綠燈準備右轉，行人正沿斑馬線穿越你要轉入的車道。你會怎麼做？",
                         "在斑馬線前停下，讓行人先通過", "按喇叭請行人等待", "加速從行人面前通過",
                         "轉彎時也要留意行人，遇到行人正在穿越應暫停禮讓，確認安全後再前進。"),
    "stop-sign": ("沒有號誌的路口有「停」字標誌與停止線，兩側都沒看到車。該怎麼做？",
                  "在線後停穩，確認安全再開", "用低速滑過路口即可", "按喇叭後就能直行",
                  "「停」代表車輛要完全停下來。確認其他方向來車和行人動向後才能起步。"),
    "wrong-way": ("導航指示你從單行道的出口逆向駛入。怎麼處理？",
                  "遵照現場標誌，改走其他合法路線", "短距離逆向就可以", "先開警示燈再駛入",
                  "導航可能未反映現場管制。重新規劃路線，依道路標誌和行車方向通行。"),
    "double-yellow": ("前車很慢，旁邊是分隔對向車流的雙黃實線。想超車時該怎麼做？",
                      "保持車距，等允許超車且安全的路段", "跨線借用對向車道", "跟著其他車一起跨線",
                      "分向限制線禁止跨越。即使暫時沒有來車，也不能越線進入來車道超車。"),
    "illegal-u-turn": ("錯過轉彎路口，前方標誌禁止迴轉。下一步怎麼走？",
                       "繼續前行，到可合法迴轉之處再轉", "趁對向沒車時迴轉", "開啟方向燈就能迴轉",
                       "先依現場指示通行。方向燈用來告知意圖，無法解除禁止迴轉的限制。"),
    "sidewalk-driving": ("前方車道塞住，路旁人行道看起來沒有行人。應該怎麼辦？",
                         "留在允許通行的車道等候", "慢速沿人行道繞行", "靠人行道外側跟著其他車走",
                         "人行道供行人通行，塞車時仍不可借道人行道超越車陣。"),
    "red-curb-parking": ("路緣畫紅線，沒有例外時段或其他指示。朋友說只要停一下接他。怎麼辦？",
                         "另約可合法停靠的地點", "開警示燈就可以停", "只要不離開駕駛座就可以停",
                         "這段紅線禁止臨時停車。接送旅客也要找允許停靠的位置。"),
    "phone-while-driving": ("開車途中手機收到訊息，必須回覆。該如何處理？",
                             "到合法安全處停妥再回覆", "車速慢時單手回覆", "暫時把手機靠在方向盤上打字",
                             "手持操作手機會分散注意力。停妥後再處理訊息，行駛時專心觀察道路。"),
    "seatbelt": ("一家人坐上自用小客車，後座是兩位成年人。起步前應確認什麼？",
                 "駕駛和前後座乘客都已繫妥安全帶", "只有駕駛需要繫安全帶", "只在高速公路才需要繫",
                 "一般道路也要繫好安全帶，前後座的成年人都要正確使用。"),
    "no-turn-signal": ("準備從一般道路右轉進巷子，怎麼提醒其他用路人？",
                       "提前顯示右方向燈，確認安全再轉", "轉完再打右方向燈", "用警示燈取代右方向燈",
                       "轉彎前先表明行向，留意行人、視線死角與其他來車。"),
    "dangerous-driving": ("朋友想拍攝在開放道路上左右蛇行的影片。怎樣回應？",
                          "拒絕蛇行，維持正常車道行駛", "夜深車少時再拍", "請後車保持距離就能拍",
                          "蛇行讓其他人難以預測車輛動向，在道路上有危險駕駛風險。"),
    "drunk-driving": ("聚會後喝了酒，車還停在餐廳。應怎麼回家？",
                      "請未飲酒且有駕照的人代駕", "喝杯咖啡就自己開", "開窗吹風就能開回去",
                      "飲酒後避免駕車，可搭車或安排代駕。不要用主觀的清醒感判定能否安全開車。"),
    "highway-speed": ("國道路段標示最高 100、最低 60 km/h。正常天候、車流順暢，行駛外側車道，哪個速度符合這兩面標誌？",
                      "85 km/h", "55 km/h", "105 km/h",
                      "在本題正常行車條件下，車速應在標示範圍內，並隨車流預留安全距離。"),
    "highway-shoulder": ("前方車多，右側路肩沒有開放通行。車輛正常的你該怎麼辦？",
                         "留在車道內依序行駛", "借路肩超過前車", "離出口很近就能用路肩",
                         "未開放的路肩要保留給緊急等法定用途，依告示、時段與管制行駛。"),
    "hit-and-run": ("市區兩車擦撞，已設警示、確認無人傷亡，車輛都能行駛，雙方對責任有爭議。應怎麼做？",
                    "報警，安全記錄車輛位置和痕跡後移到路旁等候", "認為自己無責就直接離開", "車子必須永遠停在原處",
                    "本題雙方有爭議，應通知警方。無人傷亡且車輛能行駛時，在確保安全下拍照或標繪現場，再移至不妨礙交通處。"),
    "evading-police": ("違規後，執勤員警明確示意你停車受檢。該怎麼辦？",
                       "依指示安全停靠並配合檢查", "加速通過，等罰單寄來", "關掉車燈後轉彎離開",
                       "依照執勤員警的指示安全停車。拒停逃逸會增加用路風險。"),
    "scooter-box": ("汽車接近紅燈，停止線前另有標明機車停等的區域。駕駛該停在哪裡？",
                     "汽車停止線後方", "機車停等區內", "機車停等區內側，只留一半給機車",
                     "機車停等區供機車停等，汽車要停在自己的停止線後方。"),
    "ambulance-yield": ("後方執勤救護車鳴響警號，前方道路有空間可以避讓。怎麼辦？",
                        "儘速安全減速避讓，留出通道", "緊跟前車不讓出空間", "加速跟在救護車後方",
                        "聽到救護車警號要立即注意周遭並避讓，避免尾隨救護車急駛。"),
    "scooter-helmet": ("騎普通重型機車載一名成年朋友出門，出發前應確認什麼？",
                        "兩人都戴妥合格安全帽並扣好帽帶", "只有騎士需要戴", "路程短可以不扣帽帶",
                        "騎士和乘客都應依規定戴安全帽。尺寸要合適，帽帶要扣緊。"),
    "scooter-phone": ("騎機車時導航跳出新訊息，需要手動改目的地。怎樣處理？",
                       "找到合法安全處停妥再操作", "騎慢一點，單手調整", "跟著前車邊騎邊輸入",
                       "行進時手持手機操作容易分心，也可能妨礙操控。先安全停妥再處理。"),
    "scooter-highway": ("你騎普通重型機車，導航把你帶往禁止機車進入的高速公路入口。怎麼做？",
                         "進匝道前依標誌改走合法道路", "沿匝道旁的路肩就能上去", "只騎外側車道就能進入",
                         "普通重型機車不可駛入禁止通行的高速公路，出發前要選對導航車種。"),
    "scooter-dui": ("喝酒後，機車停在住家附近。你會如何回家？",
                     "先把車留在合法停車處，另搭車回家", "路很短就慢慢騎回去", "換喝得較少的朋友騎",
                     "酒後不要騎車。出發前安排好返家方式，隔天也要留意酒精可能仍有影響。"),
    "no-headlights": ("白天進入隧道前，應如何使用車燈？",
                       "開啟頭燈，讓前後車看得見", "只開小燈", "白天不需要開燈",
                       "進隧道前開啟頭燈，即使白天也要提高車輛的辨識度。"),
    "breath-test-refusal": ("通過有告示的合法酒測攔檢站，員警指示停車接受檢測。要怎麼做？",
                            "依指示停車並配合檢測", "表示沒有喝酒即可自行通過", "在攔檢站前加速繞行",
                            "遇有告示的酒測攔檢站應遵照指示，拒測或不依指示停車可能受罰。"),
    "following-distance": ("小型車在雪山隧道內正常行駛，至少要跟前車保持多遠？",
                           "50 公尺", "20 公尺", "30 公尺",
                           "雪隧小型車在正常行駛時至少保持 50 公尺，可參考右側兩個相鄰消防栓箱的距離。"),
    "stop-line": ("紅燈亮起時你已能在停止線後方安全煞停。等候綠燈時可以向前挪一點嗎？",
                  "車頭仍須留在停止線後方", "只要輪胎沒有越線就可以", "只要沒進入路口中央就可以越線",
                  "停止線界定停車位置，應讓整部車留在線後等待。"),
    "highway-lane-change": ("國道上準備換車道。方向燈要用到什麼時候？",
                            "事先打燈，持續到變換車道完成", "只在開始轉動方向盤時閃一下", "車流少就不必打燈",
                            "打燈後仍要確認前後車距與盲點，保持方向燈直到完成變換車道。"),
    "scooter-hook-turn": ("路口設有機車兩段式左轉標誌與待轉區。你騎普通重型機車，直行綠燈亮起後該怎麼左轉？",
                          "先直行到右前方待轉區，等新方向放行再走", "直接從最外側車道左轉", "逆向進入左側人行道",
                          "先遵照原方向號誌直行進入待轉區，再依新方向的號誌直行通過路口。"),
    "unlicensed-driving": ("朋友只有普通重型機車駕照，想借你的小客車開上路。可以嗎？",
                           "應由持有相符有效駕照的人駕駛", "旁邊有人教就可以", "只在巷子裡開就可以",
                           "駕駛不同車種要有對應的有效駕照。只有機車駕照不能駕駛小客車。"),
    "bicycle-dui": ("聚餐喝了酒，有人建議改騎腳踏車返家。你怎麼選？",
                    "搭車回家，等適合騎乘時再取車", "腳踏車不受酒駕規定限制", "只要不騎上快車道就可以",
                    "自行車屬慢車，也有酒後騎乘限制。酒後選擇不需自己駕駛的返家方式。"),
}


CAR_ONLY = {"seatbelt", "phone-while-driving", "drunk-driving", "scooter-box", "highway-speed",
            "highway-shoulder", "highway-lane-change", "following-distance", "unlicensed-driving"}
SOURCES = (
    ("道路交通安全規則", "https://law.moj.gov.tw/LawClass/LawAll.aspx?pcode=K0040013"),
    ("道路交通管理處罰條例", "https://law.moj.gov.tw/LawClass/LawAll.aspx?pcode=K0040012"),
    ("標誌標線號誌設置規則", "https://law.moj.gov.tw/LawClass/LawAll.aspx?pcode=K0040014"),
    ("高速公路及快速公路交通管制規則", "https://law.moj.gov.tw/LawClass/LawAll.aspx?pcode=K0040019"),
    ("高公局雪山隧道行車安全規定", "https://www.freeway.gov.tw/Publish.aspx?cnid=610&p=121"),
    ("警政署用路人安全手冊", "https://www.npa.gov.tw/ch/app/data/doc?detailNo=1135384689465364480&module=wg075&type=s#page=36"),
    ("道路交通事故處理辦法第 3 條", "https://ou3.npa.gov.tw/law/Law/FlaDetail/F1000261?no=000003"),
    ("臺中市法制局路口事故案例", "https://www.legal.taichung.gov.tw/3323757/post"),
    ("公路局筆試題庫", "https://www.thb.gov.tw/cl.aspx?n=12"),
)


def topics():
    items = {}
    for v in VIOLATIONS:
        slug = v["slug"]
        title, _, kind = SCENES.get(slug, (v["name"], "", "quiz"))
        question, right, a, b, note = QUESTIONS[slug]
        category = v["category"]
        role = "car" if slug in CAR_ONLY else "scooter" if category == "scooter" else "both"
        game, label = "play/?mode=challenge", "到晴空市挑戰守法駕駛"
        if role == "scooter":
            game, label = "play/?role=scooter", "到晴空市騎機車"
        elif slug == "following-distance":
            game, label = "play/?mode=tunnel", "前往雪山隧道試駕"
        elif slug.startswith("highway-"):
            game, label = "freeway/", "選一段國道試駕"
        elif slug == "no-headlights":
            game, label = "play/?mode=free&time=night", "到晴空市練習夜間駕駛"
        items[slug] = dict(title=title, name=v["name"], category=CATEGORIES[category], kind=kind,
                           role=role, question=question, choices=[right, a, b], note=note,
                           game=game, label=label)
    return items


def build(*, head, nav, footer, asset, write, base):
    path = PATHS[0]
    title = "汽機車駕照模擬考與交通情境練習｜罰單物語"
    desc = "挑戰汽車、機車駕照筆試自編練習題，隨機出題、計分與錯題複習。動手練習停讓行人、紅燈煞車、國道速限、雪隧車距與機車兩段式左轉，了解事故處理。"
    data = topics()
    info = {"@context": "https://schema.org", "@type": "LearningResource",
            "name": title, "description": desc, "url": base+path, "dateModified": UPDATED,
            "learningResourceType": "Quiz", "inLanguage": "zh-TW", "isAccessibleForFree": True}
    page = head(title=title, desc=desc, path=path, prefix="../", jsonld=[info],
                extra_head=f'<link rel="stylesheet" href="../{asset("assets/css/practice.css")}">')
    cards = "".join(f'<a href="?case={slug}"><b>{i:02d}</b><span><strong>{name}</strong><small>{caption}</small></span><i aria-hidden="true">↗</i></a>'
                    for i, (slug, (name, caption, _)) in enumerate(SCENES.items(), 1))
    categories = ""
    for category, label in CATEGORIES.items():
        links = "".join(f'<a href="?case={v["slug"]}">{escape(v["name"])}</a>'
                        for v in VIOLATIONS if v["category"] == category)
        if links:
            categories += f'<div><h3>{label}</h3><nav aria-label="{label}練習">{links}</nav></div>'
    refs = "".join(f'<a href="{escape(url)}" target="_blank" rel="noopener">{label} ↗</a>'
                   for label, url in SOURCES)
    payload = json.dumps(data, ensure_ascii=False, separators=(",", ":")).replace("<", "\\u003c")
    write("practice/index.html", page + f"""<body class="site practice">
{nav('../', 'tools')}
<main id="main" class="pr">
  <div id="pr-hub">
    <section class="pr-hero">
      <div class="pr-caption">TRAFFIC SCHOOL　／　交通學院</div>
      <h1>上路前，<br>先練一圈。</h1>
      <p>汽機車駕照模擬考 · 每回隨機 10 題<br>本站自編練習，非官方考題。答完可複習錯題。</p>
      <div class="pr-actions"><a class="pr-primary" href="?exam=car">汽車模擬考　→</a><a class="pr-ghost" href="?exam=scooter">機車模擬考　→</a></div>
    </section>
    <noscript>互動練習需要 JavaScript。你也可以直接閱讀<a href="../violations/">違規圖鑑</a>。</noscript>
    <h2>交通情境練習</h2>
    <div class="pr-scenes">{cards}</div>
    <h2>依主題練習 <small>{len(data)} 項</small></h2>
    <section class="pr-topics" aria-label="所有主題">{categories}</section>
  </div>
  <div id="pr-session" hidden></div>
  <aside class="pr-source" aria-label="練習說明與資料來源">
    <p>情境、反應時間與分數僅供學習。實際通行請依現場號誌、標誌、標線、交通指揮與政府現行規定。事故練習不判定肇事責任或賠償比例。</p>
    <details><summary>查看政府資料來源　{UPDATED}</summary><div>{refs}</div></details>
  </aside>
</main>
{footer('../')}
<script type="application/json" id="pr-data">{payload}</script>
<script type="module" src="../{asset('assets/js/practice.js')}"></script>
</body>
</html>""")
