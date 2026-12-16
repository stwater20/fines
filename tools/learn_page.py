# -*- coding: utf-8 -*-
"""交通學院（/learn/）頁面內容。由 build.py 匯入，HTML 外框沿用 build.py 的 head/nav/footer。"""
import html

e = html.escape

JOURNEY = [
    ("違規發生", "WHEN", "闖紅燈、超速、未禮讓行人……違規行為成立的那一刻，舉發的時效也開始計算。"),
    ("舉發", "REPORT", "警察攔停後當面開單是「當場舉發」；科技執法、測速照相或民眾檢舉是「逕行舉發」，通知單會寄到車主地址。"),
    ("收到通知單", "NOTICE", "先看清楚「應到案日期」。在期限內處理，罰鍰通常依裁罰基準中較低的級距計算。"),
    ("繳納或陳述", "ACT", "同意就繳費（超商、監理服務網都可以）；有疑問就在期限內向處罰機關陳述意見，並附上證據。"),
    ("裁決", "DECIDE", "陳述後由處罰機關審查，結果可能是撤銷、維持或作成裁決書。逾期不到案，也可能直接裁決。"),
    ("行政訴訟", "APPEAL", "不服裁決的話，應在裁決書送達後 30 日內，向有管轄權的高等行政法院地方行政訴訟庭提起撤銷訴訟。"),
]

GLOSSARY = [
    ("罰鍰", "罰金", "罰鍰是行政罰，由監理或警察機關開罰，例如一般的交通罰單。罰金是刑罰，要由法院判決，例如酒駕觸犯公共危險罪。"),
    ("當場舉發", "逕行舉發", "當場舉發是警察攔停後當面開單；逕行舉發是沒有攔停，事後依照片或影像寄送通知單給車主。"),
    ("吊扣", "吊銷", "吊扣是駕照暫時被收走，期滿可以領回；吊銷是駕照直接失效，要等法定期間過後重新考照。"),
    ("違規記點", "道安講習", "當場舉發符合規定才記點，1 年內每達 12 點吊扣駕照 2 個月（第63條）。講習則是特定違規必須參加的交通安全課程。"),
]

# 「|」標出詞組邊界：標題用 word-break: keep-all，只在這些位置（與標點）換行，不會把詞拆開
MYTHS = [
    ("黃燈|還可以|衝過去", "黃燈代表紅燈即將亮起，來得及安全停在停止線前就該停。判定闖紅燈的關鍵，是紅燈亮起時車頭是否已越過停止線。", "../violations/red-light/"),
    ("路口沒車，|紅燈右轉|沒關係", "台灣紅燈時預設不能右轉，只有設置允許右轉的標誌或右轉箭頭綠燈時才可以。", "../violations/red-light-right-turn/"),
    ("行人還在對面，|我可以先過", "行人穿越道上有行人時，汽車應暫停讓行人先通過。行人優先是近年的執法重點。", "../violations/pedestrian-yield/"),
    ("停紅燈時|滑手機|不算違規", "停等紅燈時車輛仍在駕駛中，手持手機通話或操作一樣會被開罰。", "../violations/phone-while-driving/"),
    ("後座|不用繫|安全帶", "後座乘客也要繫安全帶。一般道路與高速公路的處罰對象和金額不同，但都必須繫。", "../violations/seatbelt/"),
    ("被拍到|就一定|會被罰", "民眾檢舉須在違規行為終了日起 7 日內檢具證據提出（第7-1條），而且不是每一種違規都受理民眾檢舉。", "../guides/citizen-reporting/"),
]

FAQ = [
    ("收到罰單多久內要繳？", "以通知單上記載的「應到案日期」為準，在期限內繳納或陳述。逾期到案的罰鍰可能依裁罰基準提高。"),
    ("對罰單有疑問可以怎麼做？", "在應到案日期前向處罰機關陳述意見並附上證據；若不服裁決，應在裁決書送達後 30 日內向有管轄權的高等行政法院地方行政訴訟庭提起撤銷訴訟。"),
    ("違規記點會怎樣？", "依道路交通管理處罰條例第63條，1 年內違規記點每達 12 點，吊扣駕駛執照 2 個月。"),
    ("罰鍰和罰金有什麼不同？", "罰鍰是行政機關對違反行政法規所處的金錢處罰；罰金是刑罰，須經法院判決，例如酒駕觸犯刑法公共危險罪。"),
]


def journey_html():
    return "".join(
        f'<li><span class="j-no">{i+1:02d}</span><div><small>{en}</small><h3>{e(t)}</h3><p>{e(d)}</p></div></li>'
        for i, (t, en, d) in enumerate(JOURNEY))


def glossary_html():
    return "".join(
        f'<div class="gl"><div class="gl-vs"><b>{e(a)}</b><i>VS</i><b>{e(b)}</b></div><p>{e(d)}</p></div>'
        for a, b, d in GLOSSARY)


def myths_html():
    out = ""
    for m, t, href in MYTHS:
        out += (f'<div class="myth" tabindex="0" role="button" aria-pressed="false">'
                f'<div class="m-face m-front"><small>迷思 MYTH</small><b>「{"<wbr>".join(e(x) for x in m.split("|"))}」</b><em>點擊翻面看真相 ↻</em></div>'
                f'<div class="m-face m-back"><small>真相 FACT</small><p>{e(t)}</p><a href="{href}">看完整解說 →</a></div></div>')
    return out


def faq_html():
    return "".join(f'<details><summary>{e(q)}</summary><p>{e(a)}</p></details>' for q, a in FAQ)
