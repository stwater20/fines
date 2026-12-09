# -*- coding: utf-8 -*-
"""罰單物語 靜態網站產生器。

用法：python3 tools/build.py
產生：index.html、play/、violations/、各違規獨立頁、sitemap.xml、robots.txt、404.html、
      assets/js/violations-data.js、assets/js/sectools-data.js、assets/img/og.png、assets/img/favicon.svg

視覺：「湯街提燈 × 暖光玻璃 Lantern Glass」。樣式在 assets/css/site.css；
本檔負責結構、內嵌 SVG（提燈、印章、首頁黃昏湯街插畫）與 OG 圖。
"""
import datetime
import html
import json
import os
import random
import sys

sys.path.insert(0, os.path.dirname(__file__))
from violations_data import VIOLATIONS, CATEGORIES, LAW_PCODE, SEARCH_ALIASES, REAL_LIFE, rarity  # noqa: E402
from guides_data import GUIDES  # noqa: E402
from sectools_data import SECTOOLS, SECTOOLS_ALL, SECTOOLS_BY_ID, SECTOOLS_CATS, SECTOOLS_FEATURED, SECTOOLS_FOOTER, SECTOOLS_FOR_VIOLATION  # noqa: E402
BY_SLUG = {v['slug']: v for v in VIOLATIONS}

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
BASE_URL = "https://fines.sectools.tw"
SITE_NAME = "罰單物語"
SITE_EN = "FINES"
TODAY = datetime.date.today().isoformat()
YEAR = datetime.date.today().year
THEME_COLOR = "#FFF3E2"
PUBLISHED = "2026-12-08"                     # 網站首次上線日（JSON-LD datePublished）
GITHUB_REPO = "stwater20/fines"
GITHUB_URL = f"https://github.com/{GITHUB_REPO}"
SECTOOLS_URL = "https://sectools.tw/"
AUTHOR_URL = "https://sectools.tw/about/sean"
# 所有 Article / WebSite 的 author、publisher：由 SecTools.tw 維護
PUBLISHER = {"@type": "Organization", "name": "SecTools.tw", "url": SECTOOLS_URL,
             "description": "第一個繁體中文開源資安推廣網站", "sameAs": ["https://github.com/stwater20"]}
AUTHOR = {"@type": "Person", "name": "Sean S. Chen", "url": AUTHOR_URL}
# Google Search Console 驗證：用「網域」資源（DNS TXT）驗證 sectools.tw 就不需要；
# 若改用「網址前置字元」資源的 HTML 標記驗證，把 content 值填在這裡（或設環境變數 GOOGLE_SITE_VERIFICATION）。
GOOGLE_SITE_VERIFICATION = os.environ.get("GOOGLE_SITE_VERIFICATION", "")

e = html.escape

# 中文標題換行：標題以 CSS word-break: keep-all 只在標點與空白換行；長串無標點的標題
# 在這些詞組開頭前加 <wbr>，讓瀏覽器需要換行時落在詞與詞之間，而不是把「車輛」拆成「車 / 輛」。
# 只用在看得見的標題（h1/h2/h3），不用在 <title>、meta 或 JSON-LD。
_PHRASE_HEADS = sorted("""
與 或 到占用 各罰多少 是什麼 會怎麼 怎麼 還是 趁機 會被罰 罰多少 罰單圖鑑 行為圖鑑 救護車 緊急車輛 機車停等區 左轉待轉區
看懂 一張 看不到 往前 標誌下 不知道 超車 進入 還在 特別多 被檢舉 沒車 閃過 親身 交通違規 後面
""".split(), key=len, reverse=True)
_PHRASE_RE = None


def phr(text):
    """html-escape，並在詞組邊界插入 <wbr>（不改變文字內容）。"""
    global _PHRASE_RE
    if _PHRASE_RE is None:
        import re
        _PHRASE_RE = re.compile("|".join(map(re.escape, _PHRASE_HEADS)))
    out = e(text)
    return _PHRASE_RE.sub(lambda m: m.group(0) if m.start() == 0 or not ("\u3400" <= out[m.start() - 1] <= "\u9fff") else "<wbr>" + m.group(0), out)


def money(n):
    return f"{n:,}"


def fine_text(v):
    a, b = v["fine"]
    return f"新臺幣 {money(a)} 元" if a == b else f"新臺幣 {money(a)}–{money(b)} 元"


def fine_html(v):
    """與 fine_text 相同文字，但把「新臺幣／元」做成小字，讓數字用粉圓放大。"""
    a, b = v["fine"]
    num = money(a) if a == b else f"{money(a)}–{money(b)}"
    return f'<small>新臺幣</small> <span class="n">{num}</span> <small>元</small>'


def law_url(v):
    return f"https://law.moj.gov.tw/LawClass/LawSingle.aspx?pcode={LAW_PCODE}&flno={v['flno']}"


def write(rel, content):
    path = os.path.join(ROOT, rel)
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "w", encoding="utf-8") as f:
        f.write(content)


ICONS = {
    "signal": '<rect x="8" y="2" width="8" height="20" rx="3"/><circle cx="12" cy="7" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="12" cy="17" r="1.6"/>',
    "speed": '<path d="M4 16a8 8 0 1 1 16 0"/><path d="M12 16l4-5"/><circle cx="12" cy="16" r="1.2"/>',
    "pedestrian": '<circle cx="13" cy="4" r="2"/><path d="M10 22l2-7 3 3v6M9 12l3-4 3 3 3 1M12 8l-1 7"/>',
    "marking": '<path d="M9 2v20M15 2v20"/><path d="M3 12h3M18 12h3"/>',
    "parking": '<rect x="3" y="3" width="18" height="18" rx="4"/><path d="M9 17V7h4a3 3 0 0 1 0 6H9"/>',
    "behavior": '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="2.2"/><path d="M3.5 10h6M14.5 10h6M12 14.2V21"/>',
    "highway": '<path d="M7 22L10 2M17 22L14 2M12 4v3M12 11v3M12 18v3"/>',
    "accident": '<path d="M6 18v-5a6 6 0 0 1 12 0v5"/><path d="M4 18h16v3H4zM12 2v2M4 6l1.5 1.5M20 6l-1.5 1.5"/>',
}


def icon(cat, size=22):
    return (f'<svg class="ico" width="{size}" height="{size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" '
            f'stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">{ICONS[cat]}</svg>')


def stars(n):
    return '<span class="stars" role="img" aria-label="%d 星">%s</span>' % (n, "★" * n)


def use(symbol, cls="i", box="0 0 24 24"):
    return f'<svg class="{cls}" viewBox="{box}" aria-hidden="true" focusable="false"><use href="#{symbol}"/></svg>'


# ---------------------------------------------------------------- shared SVG sprite
# 提燈（ribbed paper lantern）、印章（罰）與小圖示。每個站內頁面在 <body> 開頭放一次。
SPRITE = """<svg class="sprite" width="0" height="0" aria-hidden="true" focusable="false"><defs>
<radialGradient id="ltg" cx=".5" cy=".46" r=".62"><stop offset="0" stop-color="#FFE9B4"/><stop offset=".3" stop-color="#FFB547"/><stop offset=".7" stop-color="#F28C28"/><stop offset="1" stop-color="#D9432B"/></radialGradient>
<radialGradient id="lte" cx=".5" cy=".5" r=".56"><stop offset=".62" stop-color="#8C1E0A" stop-opacity="0"/><stop offset="1" stop-color="#8C1E0A" stop-opacity=".34"/></radialGradient>
<symbol id="lt" viewBox="0 0 60 100"><path d="M30 0v10" stroke="#5E3B22" stroke-width="1.8"/><rect x="18.5" y="9" width="23" height="8" rx="3" fill="#5E3B22"/><path d="M20 16C5 23 3.5 73 20 84h20c16.5-11 15-61 0-68z" fill="url(#ltg)"/><path d="M20 16C5 23 3.5 73 20 84h20c16.5-11 15-61 0-68z" fill="url(#lte)"/><g fill="none" stroke="#9C2F15" stroke-opacity=".3" stroke-width="1"><path d="M11 30q19 5 38 0M7 43q23 5 46 0M7 57q23 5 46 0M11 71q19 5 38 0"/><path d="M24.5 16c-6 13-6 55 0 68M35.5 16c6 13 6 55 0 68"/></g><path d="M15 27c-5 12-5 32 0 45" fill="none" stroke="#FFF3DA" stroke-opacity=".62" stroke-width="2.4" stroke-linecap="round"/><rect x="18.5" y="83" width="23" height="8" rx="3" fill="#5E3B22"/><path d="M30 91v8" stroke="#C7381F" stroke-width="2.6" stroke-linecap="round"/></symbol>
<symbol id="i-github" viewBox="0 0 16 16"><path fill="currentColor" d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0 0 16 8c0-4.42-3.58-8-8-8z"/></symbol>
<symbol id="i-shield" viewBox="0 0 24 24"><g fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2.8 4.5 5.6v5.9c0 4.7 3.1 8.4 7.5 9.7 4.4-1.3 7.5-5 7.5-9.7V5.6z"/><path d="m8.6 12.1 2.4 2.4 4.6-4.7"/></g></symbol>
<symbol id="i-chart" viewBox="0 0 24 24"><g fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M3.5 20.5h17"/><path d="M6 16.5v-4M10.5 16.5V8M15 16.5v-6M19.5 16.5V5"/></g></symbol>
<symbol id="seal" viewBox="0 0 64 64"><rect x="2" y="2" width="60" height="60" rx="13" fill="#D9432B"/><rect x="6.5" y="6.5" width="51" height="51" rx="9" fill="none" stroke="#FFF3E2" stroke-width="2"/><g fill="none" stroke="#FFF8EC" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><rect x="15" y="12" width="34" height="9.5" rx="1.5"/><path d="M26.3 12v9.5M37.7 12v9.5M20.5 26h6M14.5 31h18M17 36h12.5M17 41h12.5"/><rect x="17" y="45.5" width="12.5" height="7" rx="1"/><path d="M39.5 29v14M48 26v23.5q0 3-3 3h-2.5"/></g></symbol>
<symbol id="i-play" viewBox="0 0 24 24"><path d="M8.5 5.6v12.8c0 .8.9 1.3 1.6.9l10-6.4c.6-.4.6-1.3 0-1.7l-10-6.4c-.7-.5-1.6 0-1.6.8z" fill="currentColor"/></symbol>
<symbol id="i-ext" viewBox="0 0 24 24"><path d="M14 4.5h5.5V10M19.2 4.8 11 13M18 14v4.2A1.8 1.8 0 0 1 16.2 20H5.8A1.8 1.8 0 0 1 4 18.2V7.8A1.8 1.8 0 0 1 5.8 6H10" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"/></symbol>
<symbol id="i-arrow" viewBox="0 0 24 24"><path d="M5 12h13M12.5 6.5 18 12l-5.5 5.5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></symbol>
<symbol id="i-city" viewBox="0 0 24 24"><g fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 21h18M5 21V10l5-2.5V21M10 21V4.5l6 3V21M16 21v-9l3.5 1.5V21"/><path d="M12.5 10h1M12.5 13.5h1M12.5 17h1M7 13h1M7 16.5h1"/></g></symbol>
<symbol id="i-cam" viewBox="0 0 24 24"><g fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="7" width="13" height="10" rx="2.5"/><circle cx="9.5" cy="12" r="2.6"/><path d="M16 10.2l5-2.2v8l-5-2.2M5.5 4.5l1.5 2.5M10 4v3"/></g></symbol>
<symbol id="i-siren" viewBox="0 0 24 24"><g fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M6.5 18v-5a5.5 5.5 0 0 1 11 0v5"/><path d="M4 18h16v3H4zM12 2v2.2M3.8 5.8l1.6 1.6M20.2 5.8l-1.6 1.6M10 12.5a2 2 0 0 1 2-2"/></g></symbol>
<symbol id="i-cards" viewBox="0 0 24 24"><g fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="7.5" y="3" width="13" height="16" rx="2.5"/><path d="M4 7.5V18a3 3 0 0 0 3 3h9.5"/><path d="M14 7.8l1 2 2.2.3-1.6 1.5.4 2.2-2-1-2 1 .4-2.2-1.6-1.5 2.2-.3z"/></g></symbol>
</defs></svg>"""

# 段落標題前的小提燈（裝飾）
ORN = '<span class="sec-orn" aria-hidden="true"><svg viewBox="0 0 60 100" focusable="false"><use href="#lt"/></svg></span>'


def lantern(cls="lt-i", char=""):
    txt = f'<text x="30" y="51" text-anchor="middle" dominant-baseline="central">{char}</text>' if char else ""
    return f'<svg class="{cls}" viewBox="0 0 60 100" aria-hidden="true" focusable="false"><use href="#lt"/>{txt}</svg>'


def head(*, title, desc, path, prefix, jsonld=None, extra_head="", robots="index,follow,max-image-preview:large,max-snippet:-1", og_type="website", theme=THEME_COLOR):
    url = BASE_URL + path
    ld = ""
    if jsonld:
        for block in jsonld:
            ld += '<script type="application/ld+json">%s</script>\n' % json.dumps(block, ensure_ascii=False)
    return f"""<!DOCTYPE html>
<html lang="zh-Hant-TW">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>{e(title)}</title>
<meta name="description" content="{e(desc)}">
<meta name="robots" content="{robots}">
<link rel="canonical" href="{url}">
<meta name="theme-color" content="{theme}">
<meta name="color-scheme" content="light">
<meta property="og:type" content="{og_type}">
<meta property="og:site_name" content="{SITE_NAME}">
<meta property="og:locale" content="zh_TW">
<meta property="og:title" content="{e(title)}">
<meta property="og:description" content="{e(desc)}">
<meta property="og:url" content="{url}">
<meta property="og:image" content="{BASE_URL}/assets/img/og.png">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="罰單物語：黃昏湯街提燈與交通罰單印章">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="{e(title)}">
<meta name="twitter:description" content="{e(desc)}">
<meta name="twitter:image" content="{BASE_URL}/assets/img/og.png">
<meta name="twitter:image:alt" content="罰單物語：黃昏湯街提燈與交通罰單印章">
<meta name="author" content="SecTools.tw">
{f'<meta name="google-site-verification" content="{e(GOOGLE_SITE_VERIFICATION)}">' + chr(10) if GOOGLE_SITE_VERIFICATION and path == "/" else ""}<link rel="author" href="{AUTHOR_URL}">
<link rel="icon" href="{prefix}assets/img/favicon.svg" type="image/svg+xml">
<link rel="icon" href="{prefix}assets/img/favicon-48.png" type="image/png" sizes="48x48">
<link rel="apple-touch-icon" href="{prefix}assets/img/apple-touch-icon.png">
<link rel="manifest" href="{prefix}site.webmanifest">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Huninn&family=Noto+Sans+TC:wght@400;500;700;900&display=swap" rel="stylesheet">
<link rel="stylesheet" href="{prefix}assets/css/site.css">
{ld}{extra_head}</head>
"""


def nav(prefix, active=""):
    def a(href, label, key, short, cls=""):
        on = key == active
        c = " ".join(x for x in (cls, "on" if on else "") if x)
        attrs = (f' class="{c}"' if c else "") + (' aria-current="page"' if on else "")
        dot = '<i class="play-dot" aria-hidden="true"></i>' if key == "play" else ""
        return f'<a href="{prefix}{href}"{attrs}>{dot}<span class="nl">{label}</span><span class="ns" aria-hidden="true">{short}</span></a>'
    return f"""{SPRITE}
<a class="skip" href="#main">跳到主要內容</a>
<header class="topbar">
  <a class="brand" href="{prefix}./" aria-label="{SITE_NAME} 首頁">
    <svg class="brand-mark" viewBox="0 0 64 64" aria-hidden="true" focusable="false"><use href="#seal"/></svg>
    <span class="brand-zh">{SITE_NAME}</span><span class="brand-en">{SITE_EN}</span>
  </a>
  <nav class="nav" aria-label="主選單">
    {a('violations/', '違規圖鑑', 'violations', '圖鑑')}
    {a('learn/', '交通學院', 'learn', '學院')}
    {a('stats/', '交通數據', 'stats', '數據')}
    {a('guides/', '專題', 'guides', '專題')}
    {a('play/', '開始遊戲', 'play', '開玩', 'nav-play')}
  </nav>
</header>"""


def footer(prefix):
    lts = "".join(f'<span class="f-lt" style="--d:{d}s">{lantern()}</span>' for d in (-1.1, -2.6, -0.4))
    return f"""<footer class="foot">
  <div class="foot-lts" aria-hidden="true">{lts}</div>
  <a class="foot-brand" href="{prefix}./"><svg viewBox="0 0 64 64" aria-hidden="true" focusable="false"><use href="#seal"/></svg><span>{SITE_NAME}</span><small>{SITE_EN}</small></a>
  <p>本站內容依《道路交通管理處罰條例》整理，僅供交通安全教育與遊戲參考，不構成法律意見。
  罰鍰為法定範圍，實際金額以<a href="https://law.moj.gov.tw/LawClass/LawAll.aspx?pcode={LAW_PCODE}" rel="noopener" target="_blank">全國法規資料庫</a>最新條文與各地裁罰基準為準。</p>
  <nav class="foot-links" aria-label="頁尾選單"><a href="{prefix}./">首頁</a><a href="{prefix}violations/">違規圖鑑</a><a href="{prefix}learn/">交通學院</a><a href="{prefix}stats/">交通數據</a><a href="{prefix}guides/">專題</a><a href="{prefix}play/">開始遊戲</a></nav>
  <div class="foot-made">
    <a class="foot-st" href="{SECTOOLS_URL}" target="_blank" rel="noopener">
      <span class="st-mark" aria-hidden="true">{use("i-shield")}</span>
      <span class="st-txt"><span>由 <b>SecTools.tw</b> 維護</span><small>第一個繁體中文開源資安推廣網站</small></span>
    </a>
    {gh_star()}
  </div>
  {foot_more()}
  <p class="foot-copy"><span>© {YEAR} <a href="{SECTOOLS_URL}" target="_blank" rel="noopener">SecTools.tw</a></span><span>{SITE_NAME} {SITE_EN}</span><span>Coded by <a href="{AUTHOR_URL}" target="_blank" rel="noopener">Sean S. Chen</a></span><span><a href="{GITHUB_URL}/blob/main/LICENSE" target="_blank" rel="noopener">MIT License</a></span></p>
</footer>
<script src="{prefix}assets/js/site.js" defer></script>"""


def foot_more():
    """頁尾的 SecTools 其他作品連結列。"""
    links = "".join(f'<a href="{SECTOOLS_BY_ID[k]["url"]}" target="_blank" rel="noopener">{e(SECTOOLS_BY_ID[k].get("sign", SECTOOLS_BY_ID[k]["name"]))}</a>' for k in SECTOOLS_FOOTER)
    return (f'<nav class="foot-more" aria-label="SecTools.tw 其他作品"><span class="fm-h">SecTools 其他作品</span>{links}'
            f'<a class="all" href="{SECTOOLS_ALL}" target="_blank" rel="noopener">全部作品{use("i-arrow")}</a></nav>')


def gh_star(cls=""):
    """GitHub 按星星：玻璃膠囊按鈕，site.js 會從 GitHub API 補上星星數（有星星才顯示）。"""
    return (f'<a class="gh-star{(" " + cls) if cls else ""}" href="{GITHUB_URL}" target="_blank" rel="noopener" data-gh-repo="{GITHUB_REPO}" '
            f'aria-label="到 GitHub 為罰單物語按星星">{use("i-github")}<span class="gh-l">在 GitHub 按星星</span>'
            f'<span class="gh-n" hidden><svg viewBox="0 0 16 16" aria-hidden="true" focusable="false"><path d="M8 .9l2.2 4.5 4.9.7-3.6 3.5.9 4.9L8 12.2l-4.4 2.3.9-4.9L.9 6.1l4.9-.7z"/></svg><b></b></span></a>')


def crumbs(items):
    """items: [(label, href or None)]，最後一項為目前頁面。"""
    out = []
    for i, (label, href) in enumerate(items):
        if i:
            out.append('<span class="sep" aria-hidden="true">›</span>')
        out.append(f'<a href="{href}">{e(label)}</a>' if href else f'<span aria-current="page">{e(label)}</span>')
    return f'<nav class="crumbs" aria-label="麵包屑">{"".join(out)}</nav>'


def card(v, prefix):
    r = rarity(v)
    return f"""<a class="vcard r{r}" href="{prefix}violations/{v['slug']}/">
  <div class="vcard-top">{icon(v['category'])}<span class="vcard-cat">{CATEGORIES[v['category']]}</span>{stars(r)}</div>
  <h3>{phr(v['name'])}</h3>
  <p class="vcard-fine">{fine_html(v)}</p>
  <p class="vcard-art">{e(v['article'])}</p>
</a>"""


# ---------------------------------------------------------------- home hero illustration
# 黃金時刻的湯街：杏色天空、夕陽海面、霧中山稜、九份山城、木造店屋、提燈串與台灣道路標線。
# 全部以程式產生的內嵌 SVG／CSS 繪製，無外部圖片、無人物。

def _n(v):
    s = f"{v:.1f}"
    return s[:-2] if s.endswith(".0") else s


def _smooth(points, base):
    """Catmull-Rom → 三次貝茲山稜線，往下封閉到 y=base。"""
    d = f"M{_n(points[0][0])},{base}L{_n(points[0][0])},{_n(points[0][1])}"
    for i in range(len(points) - 1):
        p0 = points[max(i - 1, 0)]
        p1, p2 = points[i], points[i + 1]
        p3 = points[min(i + 2, len(points) - 1)]
        c1 = (p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6)
        c2 = (p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6)
        d += f"C{_n(c1[0])},{_n(c1[1])} {_n(c2[0])},{_n(c2[1])} {_n(p2[0])},{_n(p2[1])}"
    return d + f"L{_n(points[-1][0])},{base}Z"


def _profile(points, x):
    for (x1, y1), (x2, y2) in zip(points, points[1:]):
        if x1 <= x <= x2:
            return y1 + (y2 - y1) * (x - x1) / (x2 - x1)
    return points[-1][1]


def land_svg():
    """viewBox 1600×700：海平線 y=372，道路從 y=400 延伸到畫面底部（一點透視）。"""
    VX, HZ = 800, 372
    ZF = 328 / 28                          # 道路遠端（y=400）的深度

    def Y(z):
        return HZ + 328 / z

    def X(z, u):
        return VX + u * 900 / z

    def quad(u1, u2, z1, z2):
        pts = [(X(z1, u1), Y(z1)), (X(z1, u2), Y(z1)), (X(z2, u2), Y(z2)), (X(z2, u1), Y(z2))]
        return "M" + "L".join(f"{_n(a)},{_n(b)}" for a, b in pts) + "Z"

    far_l = [(-30, 250), (70, 226), (170, 236), (270, 206), (360, 218), (450, 248), (540, 286), (620, 322), (690, 352), (744, 374)]
    far_r = [(856, 374), (912, 356), (982, 324), (1050, 274), (1102, 226), (1148, 198), (1194, 222), (1244, 266), (1312, 282), (1400, 258), (1490, 240), (1630, 252)]
    mid_l = [(-30, 300), (60, 290), (160, 304), (260, 326), (350, 350), (430, 372), (500, 392), (546, 404)]
    mid_r = [(1054, 404), (1110, 388), (1180, 366), (1270, 344), (1360, 330), (1460, 316), (1560, 322), (1630, 318)]
    near_l = [(232, 404), (296, 372), (380, 350), (470, 346), (560, 362), (640, 388), (694, 404)]
    near_r = [(906, 404), (960, 386), (1040, 360), (1130, 350), (1220, 360), (1304, 384), (1368, 404)]

    rnd = random.Random(11)
    town = []
    lights = []
    for prof in (near_l, near_r):
        x = prof[0][0] + 26
        while x < prof[-1][0] - 34:
            w = rnd.randint(12, 21)
            top = _profile(prof, x + w / 2)
            for row in range(3):
                base = top + 8 + row * 14 + rnd.randint(0, 4)
                if base > 400:
                    break
                h = rnd.randint(8, 13)
                town.append(f'<rect x="{x}" y="{_n(base - h)}" width="{w}" height="{h}" fill="#F4D3B1"/>'
                            f'<rect x="{x - 1}" y="{_n(base - h - 3)}" width="{w + 2}" height="3.2" fill="#9C6446"/>')
                if rnd.random() < .6:
                    town.append(f'<rect x="{_n(x + w / 2 - 2)}" y="{_n(base - h + 3)}" width="4" height="4" fill="#FFCF6E"/>')
            x += w + rnd.randint(2, 6)
        # 山城裡的提燈串（小光點）
        for row in (16, 34):
            xs = range(prof[1][0], prof[-2][0], 15)
            for xx in xs:
                yy = _profile(prof, xx) + row + 2.5 * ((xx // 15) % 2)
                if yy < 398:
                    lights.append(f'<circle cx="{xx}" cy="{_n(yy)}" r="5.5" fill="url(#lgDot)"/><circle cx="{xx}" cy="{_n(yy)}" r="1.9" fill="#FF8A3D"/>')

    glitter = []
    for i in range(26):
        yy = 377 + i * 0.8 + rnd.random() * 1.5
        spread = 18 + (yy - 376) * 5.5
        cx = VX + rnd.uniform(-spread, spread)
        w = rnd.uniform(6, 26) * (0.6 + (yy - 376) / 30)
        glitter.append(f'<rect x="{_n(cx - w / 2)}" y="{_n(yy)}" width="{_n(w)}" height="1.3" rx=".6"/>')

    # 道路與標線
    road = [f'<path d="{quad(-1, 1, 1, ZF)}" fill="url(#lgRoad)"/>',
            f'<path d="{quad(-0.5, 0.5, 1, ZF)}" fill="url(#lgShine)"/>']
    mk = []      # 白色標線
    ylw = []     # 黃線
    # 行人穿越道（斑馬紋）
    u = -0.97
    while u < 0.97:
        mk.append(f'<path d="{quad(u, min(u + 0.1, 0.97), 1.1, 1.42)}"/>')
        u += 0.18
    # 對向車道：停止線 + 機車停等區（台灣路口特色）
    mk.append(f'<path d="{quad(-0.97, -0.05, 1.98, 2.04)}"/>')
    box = [quad(-0.95, -0.07, 1.5, 1.53), quad(-0.95, -0.07, 1.9, 1.93), quad(-0.95, -0.925, 1.5, 1.93), quad(-0.095, -0.07, 1.5, 1.93)]
    mk += [f'<path d="{b}"/>' for b in box]
    # 停等區內的機車圖示（簡化）
    mz, mu = 1.7, -0.51
    mx_, my_ = X(mz, mu), Y(mz)
    s = 900 / mz / 900
    moto = (f'<g transform="translate({_n(mx_)} {_n(my_)}) scale({_n(s * 1.1)} {_n(s * 0.55)})" fill="none" stroke="#FFF8EE" stroke-width="7" stroke-linecap="round">'
            '<circle cx="-46" cy="0" r="17"/><circle cx="46" cy="0" r="17"/><path d="M-46 0h30l18-26h24l20 26M-6-26l-10-18h-14M30-26l6-14"/></g>')
    # 車道分隔虛線
    for side in (-1, 1):
        z = 2.2 if side < 0 else 1.62
        while z < ZF - 0.4:
            z2 = z + 0.5 + z * 0.06
            mk.append(f'<path d="{quad(side * 0.5 - 0.018, side * 0.5 + 0.018, z, min(z2, ZF))}"/>')
            z = z2 + 0.55 + z * 0.08
    # 中央雙黃線
    ylw.append(f'<path d="{quad(-0.05, -0.024, 1.5, ZF)}"/><path d="{quad(0.024, 0.05, 1.5, ZF)}"/>')
    # 路緣：左紅線、右黃線
    curbs = (f'<path d="{quad(-1.03, -0.99, 1, ZF)}" fill="#D9432B"/>'
             f'<path d="{quad(0.99, 1.03, 1, ZF)}" fill="#F5C240"/>')
    # （路面文字「慢」已移除：桌機上它剛好落在標題與導言旁，讀起來像句尾多出的字；手機上則在畫面外）
    # 人行道接縫
    joints = []
    for side in (-1, 1):
        joints.append(f'<path d="M{_n(X(1, side * 1.3))},{_n(Y(1))}L{_n(X(ZF, side * 1.3))},{_n(Y(ZF))}"/>')
        z = 1.0
        while z < ZF:
            joints.append(f'<path d="M{_n(X(z, side * 1.04))},{_n(Y(z))}L{_n(X(z, side * 1.75))},{_n(Y(z))}"/>')
            z += 0.32 * z

    return f"""<svg class="land" viewBox="0 0 1600 700" preserveAspectRatio="xMidYMax slice" aria-hidden="true" focusable="false">
<defs>
<radialGradient id="lgSun" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#FFFDF4"/><stop offset=".55" stop-color="#FFF0C8"/><stop offset="1" stop-color="#FFE0A0"/></radialGradient>
<linearGradient id="lgSea" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFEBC8"/><stop offset="1" stop-color="#FFD7A2"/></linearGradient>
<linearGradient id="lgFar" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#F0C0A2"/><stop offset="1" stop-color="#F9DDC2"/></linearGradient>
<linearGradient id="lgMid" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#E6A783"/><stop offset="1" stop-color="#F1C6A2"/></linearGradient>
<linearGradient id="lgNear" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#DA9670"/><stop offset="1" stop-color="#E8B48D"/></linearGradient>
<linearGradient id="lgMist" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFF6E8" stop-opacity="0"/><stop offset=".55" stop-color="#FFF6E8" stop-opacity=".9"/><stop offset="1" stop-color="#FFF6E8" stop-opacity="0"/></linearGradient>
<linearGradient id="lgGround" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#F3DDBF"/><stop offset="1" stop-color="#DDB792"/></linearGradient>
<linearGradient id="lgRoad" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#EBCDA9"/><stop offset=".45" stop-color="#D6AD87"/><stop offset="1" stop-color="#C0926F"/></linearGradient>
<linearGradient id="lgShine" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFF4DC" stop-opacity=".85"/><stop offset="1" stop-color="#FFE6B8" stop-opacity="0"/></linearGradient>
<radialGradient id="lgDot" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#FFB547" stop-opacity=".75"/><stop offset="1" stop-color="#FFB547" stop-opacity="0"/></radialGradient>
<linearGradient id="bWall" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#A66E46"/><stop offset="1" stop-color="#8A5A35"/></linearGradient>
<linearGradient id="bWallB" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#CC9877"/><stop offset="1" stop-color="#B9876A"/></linearGradient>
<linearGradient id="bTile" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#7B4E30"/><stop offset="1" stop-color="#5A3820"/></linearGradient>
<linearGradient id="bWin" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFEDBF"/><stop offset="1" stop-color="#FFBF66"/></linearGradient>
<linearGradient id="bShop" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFE3AE"/><stop offset="1" stop-color="#F2A55E"/></linearGradient>
<linearGradient id="bNoren" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3A5C84"/><stop offset="1" stop-color="#2A4463"/></linearGradient>
<radialGradient id="bGlow" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#FFB547" stop-opacity=".6"/><stop offset="1" stop-color="#FFB547" stop-opacity="0"/></radialGradient>
</defs>
<circle cx="800" cy="352" r="46" fill="url(#lgSun)"/>
<rect x="0" y="372" width="1600" height="40" fill="url(#lgSea)"/>
<g fill="#FFFDF6" opacity=".9">{''.join(glitter)}</g>
<path d="{_smooth(far_l, 392)}" fill="url(#lgFar)"/><path d="{_smooth(far_r, 392)}" fill="url(#lgFar)"/>
<rect x="0" y="236" width="1600" height="120" fill="url(#lgMist)" opacity=".55"/>
<path d="{_smooth(mid_l, 412)}" fill="url(#lgMid)"/><path d="{_smooth(mid_r, 412)}" fill="url(#lgMid)"/>
<path d="{_smooth(near_l, 412)}" fill="url(#lgNear)"/><path d="{_smooth(near_r, 412)}" fill="url(#lgNear)"/>
<g>{''.join(town)}</g>
<g>{''.join(lights)}</g>
<rect x="0" y="352" width="1600" height="70" fill="url(#lgMist)"/>
<rect x="0" y="400" width="1600" height="300" fill="url(#lgGround)"/>
<g fill="none" stroke="#C89C74" stroke-opacity=".45" stroke-width="1.4">{''.join(joints)}</g>
{''.join(road)}
{curbs}
<g fill="#FFF8EE" fill-opacity=".92">{''.join(mk)}</g>
<g fill="#F5C240">{''.join(ylw)}</g>
{moto}
<rect x="0" y="396" width="1600" height="26" fill="url(#lgMist)" opacity=".8"/>
</svg>"""


def building_svg(side):
    """逆光的木造店屋（屋簷起翹、格窗、暖簾、直式招牌、提燈），左右對稱。"""
    right = side == "r"
    W = 400

    def eave(x0, x1, y, th, tip, fill):
        return (f'<path fill="{fill}" d="M{x0} {y}H{x1 - 24}Q{x1 + 4} {y} {x1 + 14} {y - tip}l5 3'
                f'Q{x1 + 8} {y + th} {x1 - 24} {y + th}H{x0}Z"/>')

    def roof(x0, x1, y, rh, tile, rim=True):
        out = f'<path fill="url(#{tile})" d="M{x0} {y - rh}H{x1 - 34}L{x1 - 6} {y}H{x0}Z"/>'
        lines = "".join(f'M{x0} {yy}H{_n(x1 - 34 + 28 * (yy - (y - rh)) / rh)}' for yy in range(y - rh + 10, y, 11))
        out += f'<path d="{lines}" stroke="#3F2614" stroke-opacity=".28" stroke-width="2"/>'
        out += eave(x0, x1 - 30, y - rh - 7, 7, 15, "#4C2F1A")
        if rim:
            out += f'<path d="M{x0} {y - rh - 6.5}H{x1 - 52}" stroke="#FFCB86" stroke-width="2.2" stroke-opacity=".85"/>'
        return out

    def window(x, y, w, h):
        out = f'<rect x="{x}" y="{y}" width="{w}" height="{h}" fill="#6B4129"/>'
        out += f'<rect x="{x + 5}" y="{y + 5}" width="{w - 10}" height="{h - 10}" fill="url(#bWin)"/>'
        d = "".join(f"M{xx} {y + 5}V{y + h - 5}" for xx in range(x + 5 + 13, x + w - 6, 13))
        d += "".join(f"M{x + 5} {yy}H{x + w - 5}" for yy in range(y + 5 + 15, y + h - 6, 15))
        return out + f'<path d="{d}" stroke="#7A4A2C" stroke-width="2.2" stroke-opacity=".8"/>'

    def lt(cx, y, w):
        h = w * 100 / 60
        return (f'<circle cx="{cx}" cy="{_n(y + h * .5)}" r="{_n(w * 1.15)}" fill="url(#bGlow)"/>'
                f'<use href="#lt" x="{_n(cx - w / 2)}" y="{y}" width="{w}" height="{_n(h)}"/>')

    g = []
    # ---- 後棟（較遠、較淡）
    by = 296 if right else 318
    g.append(roof(170, 392, by, 54, "bTile"))
    g.append(eave(170, 392, by, 12, 18, "#6E4A33"))
    g.append(f'<rect x="176" y="{by + 12}" width="210" height="{900 - by}" fill="url(#bWallB)"/>')
    g.append(window(282, by + 54, 76, 92))
    g.append(eave(176, 396, 604, 9, 12, "#8E6248"))
    g.append(f'<rect x="290" y="614" width="90" height="286" fill="url(#bShop)" opacity=".92"/>')
    g.append(f'<path d="M386 {by + 14}V{by + 214}" stroke="#5E3B22" stroke-width="1.6"/>')
    g.append(lt(386, by + 16, 26) + lt(386, by + 80, 26) + lt(386, by + 144, 26))
    # ---- 前棟
    g.append(roof(-10, 262, 130, 70, "bTile"))
    g.append(eave(-10, 262, 130, 14, 24, "#4C2F1A"))
    g.append('<rect x="-10" y="144" width="258" height="304" fill="url(#bWall)"/>')
    g.append('<path d="M-10 144h18v304h-18zM116 144h12v304h-12zM232 144h16v304h-16z" fill="#6E4429"/>')
    g.append(window(22, 186, 84, 136) + window(138, 186, 84, 136))
    bal = "".join(f"M{x} 364h5v46h-5z" for x in range(2, 236, 15))
    g.append(f'<path d="M-10 356h258v8h-258zM-10 410h258v8h-258z{bal}" fill="#6A4128"/>')
    g.append(roof(-10, 270, 482, 34, "bTile", rim=False))
    g.append(eave(-10, 270, 482, 11, 16, "#4C2F1A"))
    g.append('<rect x="-10" y="493" width="258" height="407" fill="#7C4D2F"/>')
    g.append('<rect x="16" y="524" width="214" height="376" fill="url(#bShop)"/>')
    g.append('<rect x="16" y="524" width="214" height="10" fill="#5E3B22" opacity=".35"/>')
    g.append('<path d="M28 700h190v5H28z" fill="#8A5A35" opacity=".55"/>'
             '<path d="M36 684h16v16H36zM62 676h12v24H62zM84 688h20v12H84zM160 680h14v20h-14zM184 686h22v14h-22z" fill="#B7794A" opacity=".55"/>')
    g.append('<rect x="16" y="770" width="214" height="26" fill="#6A4128"/>'
             '<path d="M40 770a14 8 0 0 1 28 0zM88 770a14 8 0 0 1 28 0zM136 770a14 8 0 0 1 28 0zM184 770a14 8 0 0 1 28 0z" fill="#F7E7CC"/>')
    for i in range(3):
        x = 16 + i * 72.7
        g.append(f'<path d="M{_n(x)} 524h{_n(68.7)}v112q-34 6-68.7 0z" fill="url(#bNoren)"/>')
    g.append('<path d="M-10 493h26v407h-26zM230 493h18v407h-18z" fill="#5E3B22"/>')
    if not right:
        g.append('<circle cx="123" cy="584" r="17" fill="none" stroke="#FFF6E6" stroke-width="2.6"/>'
                 '<path d="M110 588q6.5-8 13 0t13 0" fill="none" stroke="#FFF6E6" stroke-width="2.6" stroke-linecap="round"/>')
    else:
        g.append('<circle cx="123" cy="584" r="18" fill="#FFF6E6" opacity=".95"/>')
    g.append('<path d="M252 146v14M278 146v14" stroke="#4C2F1A" stroke-width="2"/>'
             '<rect x="246" y="158" width="38" height="226" rx="4" fill="#C98E57" stroke="#5E3B22" stroke-width="3"/>'
             '<rect x="252" y="164" width="26" height="214" rx="2" fill="none" stroke="#8A5A35" stroke-width="1.2" stroke-opacity=".7"/>')
    g.append(lt(64, 146, 40) + lt(176, 146, 40) + lt(268, 494, 32))

    sign = ("溫", "泉") if right else ("芋", "圓")
    sx = W - 265 if right else 265
    txt = (f'<g class="bld-txt" text-anchor="middle" font-size="27" fill="#3A2A1F">'
           f'<text x="{sx}" y="242">{sign[0]}</text><text x="{sx}" y="322">{sign[1]}</text></g>')
    if right:
        txt += f'<text class="bld-txt" x="{W - 123}" y="594" text-anchor="middle" font-size="22" fill="#2E4A6B">湯</text>'
    body = "".join(g)
    if right:
        body = f'<g transform="translate({W} 0) scale(-1 1)">{body}</g>'
    pos = "xMaxYMax" if right else "xMinYMax"
    return (f'<svg class="bld bld-{side}" viewBox="0 0 {W} 900" preserveAspectRatio="{pos} meet" aria-hidden="true" focusable="false">'
            f'{body}{txt}</svg>')


def hero_scene():
    # 提燈串（彎曲的繩子）：桌機與手機各一組座標。y 為容器高度的百分比。
    def rope_y(x, e_, m):
        t = (x + 2) / 104
        return e_ + 4 * (m - e_) * t * (1 - t)
    D_E, D_M = 26, 50       # desktop rope: edge / middle (%)
    M_E, M_M = 30, 50       # mobile rope
    spec = [  # (字, 桌機 x%, 手機 x%（None=手機隱藏）, 尺寸)
        ("", 22.5, None, .68), ("", 30.2, 8.5, .8),
        ("罰", 38.5, 26, 1), ("單", 46.2, 42, 1), ("物", 53.8, 58, 1), ("語", 61.5, 74, 1),
        ("", 69.8, 91.5, .8), ("", 77.5, None, .68),
    ]
    lts = []
    for i, (ch, xd, xm, k) in enumerate(spec):
        yd = rope_y(xd, D_E, D_M)
        xm_ = xm if xm is not None else xd
        ym = rope_y(xm_, M_E, M_M)
        cls = "lt" + ("" if xm is not None else " dsk")
        dly = -((i * 1.37) % 4.2)
        dur = 4.2 + (i % 3) * 0.7
        lts.append(f'<span class="{cls}" style="--x:{xd}%;--y:{_n(yd)}%;--xm:{xm_}%;--ym:{_n(ym)}%;--k:{k};--d:{_n(dly)}s;--t:{_n(dur)}s">'
                   f'{lantern("lt-svg", ch)}</span>')
    ropes = (f'<svg class="rope" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true" focusable="false">'
             f'<path class="r-d" d="M-2 {D_E}Q50 {2 * D_M - D_E} 102 {D_E}" vector-effect="non-scaling-stroke"/>'
             f'<path class="r-m" d="M-2 {M_E}Q50 {2 * M_M - M_E} 102 {M_E}" vector-effect="non-scaling-stroke"/></svg>')
    steam = "".join(f'<i style="--l:{l}%;--b:{b}%;--s:{s}px;--d:{d}s;--t:{t}s"></i>'
                    for l, b, s, d, t in ((9, 18, 120, 0, 7.5), (16, 12, 90, -3.1, 6.8), (24, 6, 110, -5.2, 8.2),
                                          (76, 7, 110, -1.6, 7.9), (84, 13, 96, -4.4, 6.6), (91, 18, 120, -2.3, 7.2),
                                          (47, 2, 140, -2.9, 9), (55, 0, 120, -6.1, 8.4)))
    return f"""<div class="scene" aria-hidden="true">
  <div class="sky"></div>
  {land_svg()}
  <div class="ropes">{ropes}{''.join(lts)}</div>
  {building_svg('l')}
  {building_svg('r')}
  <div class="steam">{steam}</div>
</div>"""


# ---------------------------------------------------------------- pages

def build_home():
    prefix = ""
    desc = "罰單物語是一款 3D 開放世界駕駛遊戲：在城市裡只要違反台灣交通法規，警察就會出現開罰單。同時收錄闖紅燈、超速、未禮讓行人等違規的法條、罰鍰與情境解說。"
    title = f"{SITE_NAME}｜3D 開放世界交通違規遊戲 × 台灣罰單圖鑑"
    ld = [{
        "@context": "https://schema.org", "@type": "WebSite", "name": SITE_NAME, "alternateName": SITE_EN,
        "url": BASE_URL + "/", "inLanguage": "zh-TW", "description": desc,
        "publisher": PUBLISHER, "author": AUTHOR, "datePublished": PUBLISHED, "dateModified": TODAY,
    }, dict(PUBLISHER, **{"@context": "https://schema.org"}), {
        "@context": "https://schema.org", "@type": "VideoGame", "name": SITE_NAME, "url": BASE_URL + "/play/",
        "genre": ["Driving", "Open world", "Educational"], "gamePlatform": "Web browser",
        "applicationCategory": "Game", "operatingSystem": "Any", "inLanguage": "zh-TW",
        "description": desc, "image": BASE_URL + "/assets/img/og.png",
        "offers": {"@type": "Offer", "price": "0", "priceCurrency": "TWD"},
        "publisher": PUBLISHER, "author": AUTHOR, "sameAs": [GITHUB_URL], "isAccessibleForFree": True,
    }]
    top = sorted(VIOLATIONS, key=lambda v: -v["fine"][1])[:6]
    cards = "\n".join(card(v, prefix) for v in top)
    feats = [
        ("i-city", "開放世界城市", "紅綠燈、斑馬線、學區、夜市、騎樓商圈、溫泉街、國道1號，一座會呼吸的台灣城市。"),
        ("i-cam", "違規即時偵測", f"{len(VIOLATIONS)} 種真實台灣交通違規，越線、闖燈、手持手機，一個都逃不掉。"),
        ("i-siren", "警車追緝", "鳴笛閃燈的警車會追上你。乖乖靠邊，或是……試試看逃跑的下場。"),
        ("i-cards", "罰單圖鑑", "每張罰單都是一張收藏卡，三星到五星，收集全部違規解鎖完整圖鑑。"),
    ]
    feat_html = "\n".join(
        f'<li><span class="f-ico">{use(ic)}</span><span class="f-no" aria-hidden="true">0{i+1}</span><h3>{t}</h3><p>{d}</p></li>'
        for i, (ic, t, d) in enumerate(feats))

    def kc(*keys):
        return "".join(f'<span class="kc">{k}</span>' if k not in ("/",) else '<span class="kc-or">/</span>' for k in keys)
    keys = [
        (kc("W", "A", "S", "D", "/", "方向鍵"), "油門、煞車、轉向"),
        (kc("Space"), "手煞車（小心危險駕駛）"),
        (kc("Q", "/", "E"), "左 / 右方向燈"),
        (kc("B"), "繫上安全帶"),
        (kc("P"), "拿起 / 放下手機"),
        (kc("C"), "切換視角"),
        (kc("Tab"), "罰單圖鑑"),
    ]
    keys_html = "\n    ".join(f'<div><dt>{k}</dt><dd>{d}</dd></div>' for k, d in keys)

    def sec_head(zh, en):
        return f'<div class="sec-head">{ORN}<h2>{zh}</h2><p>{en}</p></div>'

    import stats_data as S
    home_tiles = "".join(
        f'<li class="s-tile{" hot" if t.get("hot") else ""}"><small>{e(t["label"])}</small><b>{t["value"]}<em>{e(t.get("unit", ""))}</em></b><span>{t["note"]}</span></li>'
        for t in S.TILES[:4])

    body = f"""<body class="site home">
{nav(prefix)}
<main id="main">
<section class="hero">
  {hero_scene()}
  <div class="hero-inner">
    <p class="eyebrow hero-badge">3D 開放世界 × 台灣交通法規<span class="en"> · OPEN WORLD · TAIWAN TRAFFIC LAW</span></p>
    <h1 class="title"><span class="title-zh">{SITE_NAME}</span><span class="title-en">{SITE_EN}</span></h1>
    <p class="lead">一座守法就平安、違規就有警察的城市。<br>開著車在開放世界裡探索、收集罰單——然後順便搞懂台灣交通法規。</p>
    <div class="cta">
      <a class="btn-primary" href="play/">{use("i-play")}<span>開始遊戲</span></a>
      <a class="btn-ghost" href="learn/"><span>交通學院</span></a>
    </div>
  </div>
</section>

<section class="stats" aria-label="數據">
  <div><b>{len(VIOLATIONS)}</b><small>種真實違規</small></div>
  <div><b>NT$ {money(max(v["fine"][1] for v in VIOLATIONS))}</b><small>最高法定罰鍰</small></div>
  <div><b>{len(GUIDES) + 1}</b><small>篇知識專題</small></div>
  <div><b>0 元</b><small>免安裝・瀏覽器即玩</small></div>
</section>

<section class="band">
  {sec_head("遊戲特色", "FEATURES")}
  <ul class="feats">{feat_html}</ul>
</section>

<section class="band">
  {sec_head("交通學院", "ACADEMY")}
  <div class="academy">
    <div>
      <h3>{phr('三分鐘看懂一張罰單')}</h3>
      <p>罰單從哪來、應到案日期是什麼、罰鍰和罰金差在哪、不服又能怎麼辦？用一頁講清楚，最後還有「罰多少？」快問快答。</p>
      <a class="btn-primary sm" href="learn/"><span>進入交通學院</span></a>
    </div>
    <ol>
      <li><a href="learn/#journey"><b>01</b>一張罰單的旅程</a></li>
      <li><a href="learn/#glossary"><b>02</b>罰鍰 vs 罰金・吊扣 vs 吊銷</a></li>
      <li><a href="learn/#myths"><b>03</b>迷思破解：黃燈可以衝嗎？</a></li>
      <li><a href="learn/#quiz"><b>04</b>罰多少？快問快答</a></li>
    </ol>
  </div>
</section>

<section class="band">
  {sec_head("交通數據", "BY THE NUMBERS")}
  <div class="home-stats">
    <div>
      <h3>{phr(S.HOME_H)}</h3>
      <p>{S.HOME_P}</p>
      <a class="btn-primary sm" href="stats/">{use("i-chart")}<span>看完整圖表分析</span></a>
    </div>
    <ul class="s-tiles">{home_tiles}</ul>
  </div>
</section>

<section class="band">
  {sec_head("高額罰單排行", "MOST EXPENSIVE")}
  <div class="vgrid">{cards}</div>
  <p class="center more"><a class="btn-ghost" href="violations/"><span>查看全部 {len(VIOLATIONS)} 種違規</span>{use("i-arrow")}</a></p>
</section>

<section class="band">
  {sec_head("交通專題", "GUIDES")}
  <div class="ggrid">{guide_cards('')}</div>
</section>

<section class="band more-st" aria-labelledby="st-h">
  <div class="sec-head">{ORN}<h2 id="st-h">SecTools 其他作品</h2><p>MORE FROM SECTOOLS.TW</p></div>
  <p class="st-lead">罰單物語由 <a href="{SECTOOLS_URL}" target="_blank" rel="noopener">SecTools.tw</a> 製作。開完車還沒玩夠？當一回火車司機、挑戰地獄車位，或是順手查查油價和颱風假。</p>
  <div class="stgrid">{"".join(st_card(SECTOOLS_BY_ID[k]) for k in SECTOOLS_FEATURED)}</div>
  <p class="center more"><a class="btn-ghost" href="{SECTOOLS_ALL}" target="_blank" rel="noopener"><span>看 SecTools.tw 全部作品</span>{use("i-ext")}</a></p>
</section>

<section class="band howto">
  {sec_head("操作方式", "CONTROLS")}
  <dl class="keys">
    {keys_html}
  </dl>
</section>
</main>
{footer(prefix)}
</body>
</html>
"""
    write("index.html", head(title=title, desc=desc, path="/", prefix=prefix, jsonld=ld, theme="#FFD9AA") + body)


def build_index():
    prefix = "../"
    title = f"台灣交通違規罰單圖鑑｜{len(VIOLATIONS)} 種違規罰鍰、法條與情境 {YEAR}｜{SITE_NAME}"
    desc = f"整理 {len(VIOLATIONS)} 種常見台灣交通違規：闖紅燈、紅燈右轉、超速、未禮讓行人、酒駕、手持手機等，每一項都有法條、罰鍰範圍與實際情境說明。"
    groups = ""
    for key, label in CATEGORIES.items():
        items = [v for v in VIOLATIONS if v["category"] == key]
        if not items:
            continue
        groups += f"""<section class="vgroup" id="{key}">
  <h2 class="vgroup-h">{icon(key, 26)}<span>{label}</span><small>{len(items)} 項</small></h2>
  <div class="vgrid">{''.join(card(v, prefix) for v in items)}</div>
</section>
"""
    rows = "\n".join(
        f'<tr role="row"><td role="cell"><a href="{v["slug"]}/">{e(v["name"])}</a></td><td role="cell" class="art">{e(v["article"])}</td><td role="cell" class="num">{fine_text(v).replace("新臺幣 ", "")}</td></tr>'
        for v in VIOLATIONS)
    ld = [{
        "@context": "https://schema.org", "@type": "CollectionPage", "name": title, "url": BASE_URL + "/violations/",
        "description": desc, "inLanguage": "zh-TW", "publisher": PUBLISHER,
        "mainEntity": {"@type": "ItemList", "itemListElement": [
            {"@type": "ListItem", "position": i + 1, "url": f"{BASE_URL}/violations/{v['slug']}/", "name": v["name"]}
            for i, v in enumerate(VIOLATIONS)]},
    }, breadcrumb([("首頁", "/"), ("違規圖鑑", "/violations/")])]
    chips = "".join(f'<a href="#{k}">{icon(k, 18)}{l}</a>' for k, l in CATEGORIES.items())
    body = f"""<body class="site page">
{nav(prefix, 'violations')}
<main class="wrap" id="main">
  {crumbs([("首頁", "../"), ("違規圖鑑", None)])}
  <header class="page-head">
    <p class="eyebrow">VIOLATION CODEX</p>
    <h1>{phr('台灣交通違規罰單圖鑑')}</h1>
    <p class="lead">{e(desc)}</p>
    <nav class="chips" aria-label="違規分類">{chips}</nav>
  </header>
  {groups}
  <section class="vgroup">
    <h2 class="vgroup-h"><span>罰鍰速查表</span></h2>
    <div class="table-wrap"><table class="ftable" role="table"><thead role="rowgroup"><tr role="row"><th role="columnheader" scope="col">違規項目</th><th role="columnheader" scope="col">法條</th><th role="columnheader" scope="col">罰鍰（新臺幣）</th></tr></thead><tbody role="rowgroup">{rows}</tbody></table></div>
  </section>
</main>
{footer(prefix)}
</body>
</html>
"""
    write("violations/index.html", head(title=title, desc=desc, path="/violations/", prefix=prefix, jsonld=ld) + body)


def breadcrumb(items):
    return {"@context": "https://schema.org", "@type": "BreadcrumbList", "itemListElement": [
        {"@type": "ListItem", "position": i + 1, "name": n, "item": BASE_URL + p} for i, (n, p) in enumerate(items)]}


def build_violation(v, idx):
    prefix = "../../"
    r = rarity(v)
    a, b = v["fine"]
    money_str = f"{money(a)} 元" if a == b else f"{money(a)}–{money(b)} 元"
    aliases = SEARCH_ALIASES.get(v["slug"], [v["short"]])
    q0 = aliases[0]                              # 最常被搜尋的口語說法，例如「開車滑手機」
    if q0 == v["name"]:
        title = f"{q0}罰多少？罰鍰 {money_str}・{v['article']}情境解說｜{SITE_NAME}"
    else:
        title = f"{q0}罰多少？{v['name']}罰鍰 {money_str}・{v['article']}｜{SITE_NAME}"
    answer = f"依道路交通管理處罰條例{v['article']}，{v['name']}處{fine_text(v)}罰鍰。" + (f"另{v['extra']}。" if v["extra"] else "")
    desc = f"{q0}罰多少？{answer}{v['summary']}"[:150]
    path = f"/violations/{v['slug']}/"
    faq = [(f"{q0}罰多少錢？", answer)] + v["faq"]
    if q0 != v["name"]:
        faq.append((f"{v['name']}是什麼？", v["summary"]))
    aka = "".join(f"<span>{e(x)}</span>" for x in aliases)
    ld = [{
        "@context": "https://schema.org", "@type": "Article", "headline": f"{v['name']}罰多少？法條、罰鍰與情境解說",
        "alternativeHeadline": f"{q0}罰多少？", "keywords": ", ".join(aliases + [v["name"], v["article"], "罰鍰", "交通罰單"]),
        "description": desc, "inLanguage": "zh-TW", "url": BASE_URL + path, "dateModified": TODAY,
        "image": BASE_URL + "/assets/img/og.png",
        "author": AUTHOR, "publisher": PUBLISHER, "datePublished": PUBLISHED,
        "mainEntityOfPage": {"@type": "WebPage", "@id": BASE_URL + path},
        "about": {"@type": "Legislation", "name": "道路交通管理處罰條例", "legislationIdentifier": v["article"], "url": law_url(v)},
    }, {
        "@context": "https://schema.org", "@type": "FAQPage", "mainEntity": [
            {"@type": "Question", "name": q, "acceptedAnswer": {"@type": "Answer", "text": ans}} for q, ans in faq],
    }, breadcrumb([("首頁", "/"), ("違規圖鑑", "/violations/"), (v["name"], path)])]
    scen = "\n".join(f'<li><h3>{phr(t)}</h3><p>{e(d)}</p></li>' for t, d in v["scenarios"])
    tips = "\n".join(f"<li>{e(t)}</li>" for t in v["tips"])
    faq_html = "\n".join(f'<details><summary>{e(q)}</summary><p>{e(ans)}</p></details>' for q, ans in faq)
    related = [x for x in VIOLATIONS if x["category"] == v["category"] and x is not v]
    if len(related) < 3:
        related += [x for x in VIOLATIONS if x not in related and x is not v][: 3 - len(related)]
    rel_html = "".join(card(x, prefix) for x in related[:3])
    st_pick = SECTOOLS_FOR_VIOLATION.get(v["slug"])  # 只在情境真的對得上時推薦（例如酒駕→計程車）
    st_aside = (f'    <aside class="block st-aside" aria-labelledby="st-h"><h2 id="st-h">{ORN}延伸小工具</h2>'
                f'<div class="stgrid one">{st_card(SECTOOLS_BY_ID[st_pick[0]], st_pick[1])}</div></aside>\n' if st_pick else "")
    prev_v = VIOLATIONS[idx - 1]
    next_v = VIOLATIONS[(idx + 1) % len(VIOLATIONS)]
    gl = [g for g in GUIDES if any(v['slug'] in sec[2] for sec in g['sections'])]
    rel_guides = (f'<section class="vgroup"><h2 class="vgroup-h"><span>相關專題</span></h2><div class="ggrid">{guide_cards(prefix, gl)}</div></section>' if gl else '')
    extra = f'<div><dt>附加處分</dt><dd>{e(v["extra"])}</dd></div>' if v["extra"] else ""
    body = f"""<body class="site page">
{nav(prefix, 'violations')}
<main class="wrap" id="main">
  {crumbs([("首頁", "../../"), ("違規圖鑑", "../"), (v['name'], None)])}
  <article class="vdetail">
    <header class="ticket r{r}">
      <div class="ticket-in">
        <div class="ticket-l">
          <p class="ticket-cat">{icon(v['category'], 18)}<span>{CATEGORIES[v['category']]}</span><span class="ticket-no">No.{idx+1:02d}</span></p>
          <h1>{phr(v['name'])}</h1>
          {stars(r)}
          <p class="ticket-sum">{e(v['summary'])}</p>
          <p class="ticket-aka"><b>也就是常說的</b>{aka}</p>
        </div>
        <dl class="ticket-r">
          <div><dt>罰鍰</dt><dd class="big">{fine_html(v)}<svg class="hanko" viewBox="0 0 64 64" aria-hidden="true" focusable="false"><use href="#seal"/></svg></dd></div>
          <div><dt>法條依據</dt><dd><a href="{law_url(v)}" target="_blank" rel="noopener">道路交通管理處罰條例 {e(v['article'])}</a></dd></div>
          {extra}
        </dl>
      </div>
    </header>

    <section class="block quick-answer" aria-labelledby="qa-h">
      <h2 id="qa-h">{ORN}{phr(q0)}罰多少？</h2>
      <p><b>{fine_text(v)}。</b>{e(answer)}</p>
    </section>

    <section class="block">
      <h2>{ORN}常見違規情境</h2>
      <ol class="scen">{scen}</ol>
    </section>

    <section class="block game-block">
      <h2>{ORN}{phr('在遊戲中會怎麼觸發？')}</h2>
      <p>{e(v['game'])}</p>
      <a class="btn-primary sm" href="../../play/">{use("i-play")}<span>進入城市試試看</span></a>
    </section>

    <section class="block">
      <h2>{ORN}如何避免被開罰</h2>
      <ul class="tips">{tips}</ul>
    </section>
{st_aside}
    <section class="block">
      <h2>{ORN}常見問題</h2>
      <div class="faq">{faq_html}</div>
    </section>

    <p class="note">罰鍰金額為法定範圍，實際依「違反道路交通管理事件統一裁罰基準」、車種、是否於期限內到案等因素決定。法規可能修正，請以<a href="{law_url(v)}" target="_blank" rel="noopener">全國法規資料庫</a>為準。最後更新：<time datetime="{TODAY}">{TODAY}</time></p>

    <nav class="pager" aria-label="上一則與下一則">
      <a class="prev" href="../{prev_v['slug']}/"><small>上一則</small>{e(prev_v['name'])}</a>
      <a class="next" href="../{next_v['slug']}/"><small>下一則</small>{e(next_v['name'])}</a>
    </nav>
  </article>

  <section class="vgroup">
    <h2 class="vgroup-h"><span>相關違規</span></h2>
    <div class="vgrid">{rel_html}</div>
  </section>
  {rel_guides}
</main>
{footer(prefix)}
</body>
</html>
"""
    write(f"violations/{v['slug']}/index.html",
          head(title=title, desc=desc, path=path, prefix=prefix, jsonld=ld, og_type="article") + body)


def build_play():
    prefix = "../"
    title = f"開始遊戲｜{SITE_NAME} 3D 開放世界交通違規遊戲"
    desc = "直接在瀏覽器遊玩的 3D 開放世界駕駛遊戲。違反台灣交通法規，警車就會鳴笛追上來開罰單。收集全部罰單卡，完成罰單圖鑑。"
    ld = [{
        "@context": "https://schema.org", "@type": "VideoGame", "name": SITE_NAME, "alternateName": SITE_EN,
        "url": BASE_URL + "/play/", "description": desc, "inLanguage": "zh-TW", "image": BASE_URL + "/assets/img/og.png",
        "genre": ["Driving", "Open world", "Educational"], "gamePlatform": "Web browser", "playMode": "SinglePlayer",
        "applicationCategory": "Game", "operatingSystem": "Any", "isAccessibleForFree": True,
        "offers": {"@type": "Offer", "price": "0", "priceCurrency": "TWD"},
        "publisher": PUBLISHER, "author": AUTHOR, "sameAs": [GITHUB_URL],
    }, breadcrumb([("首頁", "/"), ("開始遊戲", "/play/")])]
    importmap = """<script type="importmap">{"imports":{"three":"https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js","three/addons/":"https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/"}}</script>
<link rel="stylesheet" href="../assets/css/game.css">
"""
    links = "".join(f'<a href="../violations/{v["slug"]}/">{e(v["name"])}</a>' for v in VIOLATIONS)
    body = f"""<body class="game">
<div id="app">
  <canvas id="scene" aria-label="3D 遊戲畫面"></canvas>
  <div id="ui"></div>
</div>
<noscript><div class="nojs">此遊戲需要啟用 JavaScript 與 WebGL。</div></noscript>
<section class="sr-only">
  <h1>{SITE_NAME}：3D 開放世界交通違規遊戲</h1>
  <p>{e(desc)}</p>
  <h2>遊戲中可觸發的違規</h2>
  <nav>{links}</nav>
</section>
<script type="module" src="../assets/js/game/main.js"></script>
</body>
</html>
"""
    write("play/index.html", head(title=title, desc=desc, path="/play/", prefix=prefix, jsonld=ld, extra_head=importmap) + body)


def st_card(s, note=""):
    """SecTools 作品卡：印章字＋名稱＋網址＋一句介紹，另開分頁。"""
    return (f'<a class="stcard c-{s["cat"]}" href="{s["url"]}" target="_blank" rel="noopener">'
            f'<span class="st-seal" aria-hidden="true">{s["seal"]}</span>'
            f'<span class="st-main"><b>{e(s["name"])}</b><small>{s["host"]}</small><span class="st-desc">{e(note or s["desc"])}</span></span>'
            f'<span class="st-go" aria-hidden="true">{use("i-ext")}</span></a>')


def guide_cards(prefix, items=None):
    out = ""
    for g in (items or GUIDES):
        out += f"""<a class="gcard" href="{prefix}guides/{g['slug']}/"><small>{e(g['kicker'])}</small><h3>{phr(g['short'])}</h3><p>{e(g['desc'][:70])}…</p><span class="go">閱讀專題 {use("i-arrow")}</span></a>"""
    return out


def build_guides():
    prefix = "../"
    title = f"交通專題｜民眾檢舉、台灣三寶、機車停等區、行人優先｜{SITE_NAME}"
    desc = "罰單物語交通專題：民眾檢舉怎麼運作、台灣三寶行為與罰則、機車停等區與兩段式左轉、行人優先新制，一次看懂台灣路上的眉角。"
    ld = [{
        "@context": "https://schema.org", "@type": "CollectionPage", "name": title, "url": BASE_URL + "/guides/",
        "description": desc, "inLanguage": "zh-TW", "publisher": PUBLISHER,
        "mainEntity": {"@type": "ItemList", "itemListElement": [
            {"@type": "ListItem", "position": i + 1, "url": f"{BASE_URL}/guides/{g['slug']}/", "name": g["title"]}
            for i, g in enumerate(GUIDES)]},
    }, breadcrumb([("首頁", "/"), ("專題", "/guides/")])]
    body = f"""<body class="site page">
{nav(prefix, 'guides')}
<main class="wrap" id="main">
  {crumbs([("首頁", "../"), ("專題", None)])}
  <header class="page-head"><p class="eyebrow">GUIDES</p><h1>台灣交通專題</h1><p class="lead">{e(desc)}</p></header>
  <div class="ggrid">{guide_cards(prefix)}</div>
</main>
{footer(prefix)}
</body>
</html>
"""
    write("guides/index.html", head(title=title, desc=desc, path="/guides/", prefix=prefix, jsonld=ld) + body)
    for g in GUIDES:
        p2 = "../../"
        path = f"/guides/{g['slug']}/"
        secs = ""
        for h, text, rel in g["sections"]:
            links = "".join(f'<a class="chip-v" href="../../violations/{r}/">{e(BY_SLUG[r]["short"])} · {fine_text(BY_SLUG[r]).replace("新臺幣 ", "NT$ ")}</a>' for r in rel)
            secs += f'<section class="block"><h2>{ORN}{phr(h)}</h2><p>{e(text)}</p>{f"<div class=chips-v>{links}</div>" if links else ""}</section>'
        faq_html = "".join(f'<details><summary>{e(q)}</summary><p>{e(a)}</p></details>' for q, a in g["faq"])
        others = [x for x in GUIDES if x is not g]
        ld2 = [{
            "@context": "https://schema.org", "@type": "Article", "headline": g["title"], "description": g["desc"],
            "inLanguage": "zh-TW", "url": BASE_URL + path, "dateModified": TODAY, "image": BASE_URL + "/assets/img/og.png",
            "author": AUTHOR, "publisher": PUBLISHER, "datePublished": PUBLISHED,
        "mainEntityOfPage": {"@type": "WebPage", "@id": BASE_URL + path},
        }, {
            "@context": "https://schema.org", "@type": "FAQPage", "mainEntity": [
                {"@type": "Question", "name": q, "acceptedAnswer": {"@type": "Answer", "text": a}} for q, a in g["faq"]],
        }, breadcrumb([("首頁", "/"), ("專題", "/guides/"), (g["short"], path)])]
        body2 = f"""<body class="site page">
{nav(p2, 'guides')}
<main class="wrap" id="main">
  {crumbs([("首頁", "../../"), ("專題", "../"), (g['short'], None)])}
  <article class="guide">
    <header class="page-head left"><p class="eyebrow">{e(g['kicker'])}</p><h1>{phr(g['title'])}</h1><p class="lead">{e(g['desc'])}</p></header>
    {secs}
    <section class="block game-block"><h2>{ORN}{phr('到晴空市親身體驗')}</h2><p>在 3D 開放世界裡遇見三寶、檢舉魔人與機車海，違規就會有警察來開罰單。</p><a class="btn-primary sm" href="../../play/">{use("i-play")}<span>開始遊戲</span></a></section>
    <section class="block"><h2>{ORN}常見問題</h2><div class="faq">{faq_html}</div></section>
    <p class="note">本文為交通安全教育整理，不構成法律意見；法規可能修正，請以<a href="https://law.moj.gov.tw/LawClass/LawAll.aspx?pcode={LAW_PCODE}" target="_blank" rel="noopener">全國法規資料庫</a>為準。最後更新：<time datetime="{TODAY}">{TODAY}</time></p>
  </article>
  <section class="vgroup"><h2 class="vgroup-h"><span>其他專題</span></h2><div class="ggrid">{guide_cards(p2, others)}</div></section>
</main>
{footer(p2)}
</body>
</html>
"""
        write(f"guides/{g['slug']}/index.html", head(title=f"{g['title']}｜{SITE_NAME}", desc=g["desc"], path=path, prefix=p2, jsonld=ld2, og_type="article") + body2)


def build_404():
    body = f"""<body class="site page">
{nav('/')}
<main class="wrap center notfound" id="main">
  <div class="nf-lt" aria-hidden="true"><span class="rope"></span>{lantern("lt-svg", "迷")}</div>
  <p class="eyebrow">ERROR 404</p>
  <h1>這條路不存在</h1>
  <p class="lead">你好像開進了一條還沒鋪好的道路。小心，逆向也是會被開罰單的。</p>
  <p class="cta"><a class="btn-primary" href="/"><span>回到首頁</span></a></p>
</main>
{footer('/')}
</body>
</html>
"""
    write("404.html", head(title=f"找不到頁面｜{SITE_NAME}", desc="找不到這個頁面。", path="/404.html", prefix="/", robots="noindex") + body)


def build_sitemap():
    urls = ["/", "/play/", "/violations/", "/learn/", "/stats/", "/guides/"] + [f"/violations/{v['slug']}/" for v in VIOLATIONS] + [f"/guides/{g['slug']}/" for g in GUIDES]
    items = "\n".join(f"  <url><loc>{BASE_URL}{u}</loc><lastmod>{TODAY}</lastmod></url>" for u in urls)
    write("sitemap.xml", f'<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n{items}\n</urlset>\n')
    write("robots.txt", f"User-agent: *\nAllow: /\n\nSitemap: {BASE_URL}/sitemap.xml\n")
    write(".nojekyll", "")


def build_js_data():
    data = [{
        "slug": v["slug"], "name": v["name"], "short": v["short"], "category": v["category"],
        "categoryName": CATEGORIES[v["category"]], "article": v["article"], "fine": v["fine"],
        "extra": v["extra"], "summary": v["summary"], "rarity": rarity(v),
        "remind": REAL_LIFE[v["slug"]],
    } for v in VIOLATIONS]
    write("assets/js/violations-data.js",
          "// 由 tools/build.py 產生，請勿手動編輯\nexport const VIOLATIONS = "
          + json.dumps(data, ensure_ascii=False, indent=1) + ";\n"
          + "export const BY_SLUG = Object.fromEntries(VIOLATIONS.map(v => [v.slug, v]));\n")
    write("assets/js/sectools-data.js",
          "// 由 tools/build.py 依 tools/sectools_data.py 產生，請勿手動編輯\n"
          + f"export const SECTOOLS_ALL = {json.dumps(SECTOOLS_ALL)};\n"
          + "export const SECTOOLS_CATS = " + json.dumps([{"id": c, "name": n} for c, n in SECTOOLS_CATS], ensure_ascii=False) + ";\n"
          + "export const SECTOOLS = " + json.dumps(SECTOOLS, ensure_ascii=False, indent=1) + ";\n"
          + "export const ST = Object.fromEntries(SECTOOLS.map(s => [s.id, s]));\n")


def build_og():
    """1200×630 分享圖：黃金時刻的天空、夕陽、山稜、提燈串與標題。"""
    try:
        from PIL import Image, ImageDraw, ImageFilter, ImageFont
    except ImportError:
        print("Pillow 不存在，略過 og.png")
        return
    W, H = 1200, 630
    S = 2                                   # 2 倍繪製再縮小，邊緣較平滑
    w, h = W * S, H * S

    def lerp(c1, c2, t):
        return tuple(int(c1[i] + (c2[i] - c1[i]) * t) for i in range(3))

    # 天空：杏色 → 奶油色
    sky = [(0, (255, 196, 140)), (0.42, (255, 222, 176)), (0.7, (255, 240, 214)), (1, (255, 232, 200))]
    img = Image.new("RGB", (w, h))
    d0 = ImageDraw.Draw(img)
    for y in range(h):
        t = y / h
        for (t1, c1), (t2, c2) in zip(sky, sky[1:]):
            if t1 <= t <= t2:
                d0.line([(0, y), (w, y)], fill=lerp(c1, c2, (t - t1) / (t2 - t1)))
                break
    img = img.convert("RGBA")

    def layer(rgb=(255, 244, 226)):
        # 透明像素帶同色，模糊時才不會把黑色滲進光暈（PIL 不做預乘 alpha）
        return Image.new("RGBA", (w, h), (*rgb, 0))

    # 夕陽光暈
    for box, rgba in (((560, 230, 1240, 760), (255, 250, 236, 235)), ((-200, -260, 520, 260), (255, 170, 120, 90))):
        glow = layer(rgba[:3])
        ImageDraw.Draw(glow).ellipse(tuple(v * S for v in box), fill=rgba)
        img = Image.alpha_composite(img, glow.filter(ImageFilter.GaussianBlur(70 * S)))
    d = ImageDraw.Draw(img)
    # 太陽與海
    sea_y = 452 * S
    d.ellipse((850 * S, 392 * S, 950 * S, 492 * S), fill=(255, 246, 222))
    sea = layer((255, 226, 180))             # 海面左右兩端羽化，不留硬邊
    sm = Image.new("L", (w, 1))
    for x in range(w):
        t = min(1.0, max(0.0, (x / S - 380) / 240), max(0.0, (1240 - x / S) / 140))
        sm.putpixel((x, 0), int(255 * t * t * (3 - 2 * t)))
    sea.paste((255, 226, 180, 255), (0, sea_y, w, 500 * S), sm.resize((w, 500 * S - sea_y)))
    img = Image.alpha_composite(img, sea)
    d = ImageDraw.Draw(img)
    rnd = random.Random(5)
    for i in range(40):
        yy = sea_y + rnd.uniform(4, 44) * S
        sp = (yy - sea_y) / S * 4 + 30
        cx = 900 * S + rnd.uniform(-sp, sp) * S
        ww = rnd.uniform(10, 40) * S
        d.rounded_rectangle((cx - ww / 2, yy, cx + ww / 2, yy + 2.4 * S), radius=S, fill=(255, 253, 244))

    def ridge(points, color, base):
        pts = [(x * S, y * S) for x, y in points]
        d.polygon([(pts[0][0], base * S)] + pts + [(pts[-1][0], base * S)], fill=color)

    ridge([(-20, 300), (120, 270), (240, 290), (360, 262), (470, 300), (600, 360), (700, 420), (790, 446), (850, 453)], (243, 198, 165), 453)
    ridge([(950, 453), (1000, 444), (1050, 410), (1120, 330), (1170, 300), (1220, 330), (1260, 380)], (243, 198, 165), 453)
    ridge([(-20, 380), (120, 372), (260, 396), (420, 430), (560, 466), (660, 490), (740, 502)], (232, 168, 128), 520)
    ridge([(1040, 502), (1090, 484), (1150, 448), (1220, 420)], (232, 168, 128), 520)
    # 地面與道路（一點透視、台灣標線）
    d.rectangle((0, 500 * S, w, h), fill=(236, 206, 170))
    vx = 900 * S
    d.polygon([(vx - 40 * S, 500 * S), (vx + 40 * S, 500 * S), (vx + 760 * S, h), (vx - 760 * S, h)], fill=(214, 172, 135))
    for k in range(0, 9):
        x1 = vx - 700 * S + k * 175 * S
        d.polygon([(x1, 600 * S), (x1 + 90 * S, 600 * S), (x1 + 110 * S, 630 * S), (x1 - 10 * S, 630 * S)], fill=(255, 248, 236))
    d.polygon([(vx - 4 * S, 500 * S), (vx + 4 * S, 500 * S), (vx + 26 * S, 590 * S), (vx - 26 * S, 590 * S)], fill=(245, 194, 64))
    mist = layer((255, 246, 232))
    ImageDraw.Draw(mist).rectangle((0, 430 * S, w, 520 * S), fill=(255, 246, 232, 150))
    mist = mist.filter(ImageFilter.GaussianBlur(14 * S))
    img = Image.alpha_composite(img, mist)
    d = ImageDraw.Draw(img)

    # 提燈串
    def lantern_at(cx, top, lw, char=None, font=None):
        lh = lw * 1.55
        lg = layer((255, 184, 96))
        ImageDraw.Draw(lg).ellipse((cx - lw * 1.3, top - lw * .2, cx + lw * 1.3, top + lh * 1.25), fill=(255, 184, 96, 150))
        lg = lg.filter(ImageFilter.GaussianBlur(lw * .45))
        nonlocal_img[0] = Image.alpha_composite(nonlocal_img[0], lg)
        dd = ImageDraw.Draw(nonlocal_img[0])
        dd.line([(cx, top - lw * .25), (cx, top + lw * .1)], fill=(94, 59, 34), width=max(2, int(lw * .05)))
        body = (cx - lw / 2, top + lw * .18, cx + lw / 2, top + lh - lw * .12)
        steps = 18
        for i in range(steps):
            t = i / (steps - 1)
            col = lerp((217, 67, 43), (255, 231, 170), t ** 1.4)
            inset_x = (body[2] - body[0]) * .5 * t * .92
            inset_y = (body[3] - body[1]) * .5 * t * .88
            dd.ellipse((body[0] + inset_x, body[1] + inset_y, body[2] - inset_x, body[3] - inset_y), fill=col)
        for k in (-.28, 0, .28):
            xk = cx + k * lw
            dd.arc((xk - lw * .22, body[1], xk + lw * .22, body[3]), 90, 270, fill=(150, 50, 25), width=max(1, int(lw * .025)))
        cap_w = lw * .42
        dd.rounded_rectangle((cx - cap_w / 2, top + lw * .06, cx + cap_w / 2, top + lw * .24), radius=int(lw * .05), fill=(94, 59, 34))
        dd.rounded_rectangle((cx - cap_w / 2, top + lh - lw * .2, cx + cap_w / 2, top + lh - lw * .02), radius=int(lw * .05), fill=(94, 59, 34))
        dd.line([(cx, top + lh - lw * .02), (cx, top + lh + lw * .16)], fill=(199, 56, 31), width=max(2, int(lw * .06)))
        if char and font:
            dd.text((cx, (body[1] + body[3]) / 2), char, font=font, fill=(74, 36, 20), anchor="mm")

    nonlocal_img = [img]
    font_path = "/System/Library/Fonts/STHeiti Medium.ttc"
    try:
        f_big = ImageFont.truetype(font_path, 150 * S)
        f_mid = ImageFont.truetype(font_path, 38 * S)
        f_en = ImageFont.truetype(font_path, 26 * S)
        f_lt = ImageFont.truetype(font_path, 34 * S)
    except OSError:
        f_big = f_mid = f_en = f_lt = ImageFont.load_default()
    rope = [(x, 40 + 120 * (x / W) * (1 - x / W)) for x in range(-20, W + 40, 10)]
    ImageDraw.Draw(img).line([(x * S, y * S) for x, y in rope], fill=(106, 65, 40), width=3 * S)
    for x, ch, lw in ((120, None, 54), (240, None, 64), (1080, None, 54), (960, None, 64),
                      (600, None, 60), (720, None, 60), (840, None, 64), (360, None, 64), (480, None, 60)):
        ytop = 40 + 120 * (x / W) * (1 - x / W)
        lantern_at(x * S, ytop * S, lw * S, ch, f_lt)
    img = nonlocal_img[0]
    d = ImageDraw.Draw(img)

    # 標題：深墨色 + 暖光
    tx, ty = 84, 222
    halo = layer((255, 246, 228))
    hd = ImageDraw.Draw(halo)
    hd.text((tx * S, ty * S), SITE_NAME, font=f_big, fill=(255, 246, 228, 255), stroke_width=18 * S, stroke_fill=(255, 238, 205, 255))
    halo = halo.filter(ImageFilter.GaussianBlur(16 * S))
    img = Image.alpha_composite(img, halo)
    d = ImageDraw.Draw(img)
    d.text((tx * S, ty * S), SITE_NAME, font=f_big, fill=(58, 42, 31))
    ex = 90 * S                              # 英文副標：手動字距，避免空白寬度不一
    for ch in "FINES · OPEN WORLD TRAFFIC":
        if ch == " ":
            ex += 12 * S
            continue
        if ch == "·":                         # 黑體的間隔號是全形，改畫小圓點
            d.ellipse((ex, 190 * S, ex + 5 * S, 195 * S), fill=(217, 67, 43))
            ex += 10 * S
            continue
        d.text((ex, 182 * S), ch, font=f_en, fill=(138, 90, 53))
        ex += d.textlength(ch, font=f_en) + 5 * S
    pill = layer((255, 255, 255))
    pd = ImageDraw.Draw(pill)
    pd.rounded_rectangle((84 * S, 410 * S, 700 * S, 470 * S), radius=30 * S, fill=(255, 255, 255, 150), outline=(255, 255, 255, 230), width=2 * S)
    img = Image.alpha_composite(img, pill)
    d = ImageDraw.Draw(img)
    d.text((110 * S, 440 * S), "違規就有警察出現的 3D 開放世界", font=f_mid, fill=(58, 42, 31), anchor="lm")
    d.text((90 * S, 512 * S), f"＋ {len(VIOLATIONS)} 種台灣交通罰單圖鑑", font=f_mid, fill=(107, 84, 68), anchor="lm")
    # 印章
    seal = layer((217, 67, 43))
    sd = ImageDraw.Draw(seal)
    tb = d.textbbox((tx * S, ty * S), SITE_NAME, font=f_big)   # 量出標題外框，印章放在「語」右側、垂直置中
    ss = 96 * S
    sx, sy = tb[2] + 30 * S, (tb[1] + tb[3]) / 2 - ss / 2 + 6 * S
    sd.rounded_rectangle((sx, sy, sx + ss, sy + ss), radius=20 * S, fill=(217, 67, 43, 235))
    sd.rounded_rectangle((sx + 8 * S, sy + 8 * S, sx + ss - 8 * S, sy + ss - 8 * S), radius=14 * S, outline=(255, 243, 226, 255), width=3 * S)
    try:
        f_seal = ImageFont.truetype(font_path, 58 * S)
        sd.text((sx + ss / 2, sy + ss / 2 + 2 * S), "罰", font=f_seal, fill=(255, 248, 236, 255), anchor="mm")
    except OSError:
        pass
    seal = seal.rotate(-10, resample=Image.BICUBIC, center=(sx + ss / 2, sy + ss / 2))
    img = Image.alpha_composite(img, seal)
    os.makedirs(os.path.join(ROOT, "assets/img"), exist_ok=True)
    img.convert("RGB").resize((W, H), Image.LANCZOS).save(os.path.join(ROOT, "assets/img/og.png"), optimize=True)


def build_favicon():
    # 朱紅印章「罰」：以幾何筆畫繪製（不依賴使用者字型）
    write("assets/img/favicon.svg", """<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect x="2" y="2" width="60" height="60" rx="13" fill="#D9432B"/><rect x="6.5" y="6.5" width="51" height="51" rx="9" fill="none" stroke="#FFF3E2" stroke-width="2"/><g fill="none" stroke="#FFF8EC" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"><rect x="15" y="12" width="34" height="9.5" rx="1.5"/><path d="M26.3 12v9.5M37.7 12v9.5M20.5 26h6M14.5 31h18M17 36h12.5M17 41h12.5"/><rect x="17" y="45.5" width="12.5" height="7" rx="1"/><path d="M39.5 29v14M48 26v23.5q0 3-3 3h-2.5"/></g></svg>
""")


def build_icons():
    """PNG 圖示（Google 搜尋結果 favicon 48px、iOS 主畫面 180px、PWA 192/512px）與 site.webmanifest。
    以與 favicon.svg 相同的幾何筆畫繪製「罰」字印章。"""
    try:
        from PIL import Image, ImageDraw
    except ImportError:
        print("Pillow 不存在，略過 PNG 圖示")
        return

    def seal(size, pad=0.0, bg=None):
        k = 8                                   # 8 倍繪製再縮小
        n = size * k
        img = Image.new("RGBA", (n, n), bg or (0, 0, 0, 0))
        d = ImageDraw.Draw(img)
        inner = n * (1 - 2 * pad)
        o = n * pad
        u = inner / 64

        def P(x, y):
            return (o + x * u, o + y * u)

        def R(x, y, w, h):
            return [P(x, y), P(x + w, y + h)]
        d.rounded_rectangle(R(2, 2, 60, 60), radius=13 * u, fill="#D9432B")
        d.rounded_rectangle(R(6.5, 6.5, 51, 51), radius=9 * u, outline="#FFF3E2", width=max(1, round(2 * u)))
        w = max(1, round(3.4 * u))
        col = "#FFF8EC"
        d.rounded_rectangle(R(15, 12, 34, 9.5), radius=1.5 * u, outline=col, width=w)
        d.rounded_rectangle(R(17, 45.5, 12.5, 7), radius=1 * u, outline=col, width=w)
        segs = [((26.3, 12), (26.3, 21.5)), ((37.7, 12), (37.7, 21.5)), ((20.5, 26), (26.5, 26)), ((14.5, 31), (32.5, 31)),
                ((17, 36), (29.5, 36)), ((17, 41), (29.5, 41)), ((39.5, 29), (39.5, 43)), ((48, 26), (48, 49.5))]
        for a, b in segs:
            d.line([P(*a), P(*b)], fill=col, width=w)
        # q 0 3 -3 3 → 由 (48,49.5) 經控制點 (48,52.5) 到 (45,52.5)，再到 (42.5,52.5)
        pts = [((1 - t) ** 2 * 48 + 2 * (1 - t) * t * 48 + t * t * 45, (1 - t) ** 2 * 49.5 + 2 * (1 - t) * t * 52.5 + t * t * 52.5)
               for t in [i / 12 for i in range(13)]] + [(42.5, 52.5)]
        d.line([P(*q) for q in pts], fill=col, width=w, joint="curve")
        for x, y in [(14.5, 31), (32.5, 31), (17, 36), (29.5, 36), (17, 41), (29.5, 41), (20.5, 26), (26.5, 26), (39.5, 29), (39.5, 43), (48, 26), (42.5, 52.5)]:
            r = w / 2
            cx, cy = P(x, y)
            d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=col)
        return img.resize((size, size), Image.LANCZOS)

    out = os.path.join(ROOT, "assets/img")
    os.makedirs(out, exist_ok=True)
    seal(48).save(os.path.join(out, "favicon-48.png"), optimize=True)
    seal(180, pad=0.08, bg=(255, 243, 226, 255)).convert("RGB").save(os.path.join(out, "apple-touch-icon.png"), optimize=True)
    seal(192).save(os.path.join(out, "icon-192.png"), optimize=True)
    seal(512, pad=0.1, bg=(255, 243, 226, 255)).save(os.path.join(out, "icon-512-maskable.png"), optimize=True)
    manifest = {
        "name": f"{SITE_NAME} {SITE_EN}", "short_name": SITE_NAME, "lang": "zh-Hant-TW",
        "description": "3D 開放世界交通違規遊戲 × 台灣罰單圖鑑與交通知識",
        "start_url": "/", "scope": "/", "display": "standalone",
        "background_color": "#FFF8EC", "theme_color": "#FFD9AA",
        "icons": [
            {"src": "/assets/img/icon-192.png", "sizes": "192x192", "type": "image/png"},
            {"src": "/assets/img/icon-512-maskable.png", "sizes": "512x512", "type": "image/png", "purpose": "any maskable"},
        ],
    }
    write("site.webmanifest", json.dumps(manifest, ensure_ascii=False, indent=2) + "\n")


# ---------------------------------------------------------------- learn (交通學院)

def build_learn():
    import learn_page as L
    prefix = "../"
    title = f"交通學院｜一張罰單的旅程、罰單術語、迷思破解與罰多少小測驗｜{SITE_NAME}"
    desc = "三分鐘看懂台灣交通罰單：從舉發、到案、陳述到行政訴訟的完整流程，罰鍰與罰金、吊扣與吊銷的差別，常見交通迷思，以及「罰多少？」互動小測驗。"
    path = "/learn/"
    ld = [{
        "@context": "https://schema.org", "@type": "Article", "headline": "一張罰單的旅程：台灣交通罰單完整知識", "description": desc,
        "inLanguage": "zh-TW", "url": BASE_URL + path, "dateModified": TODAY, "image": BASE_URL + "/assets/img/og.png",
        "author": AUTHOR, "publisher": PUBLISHER, "datePublished": PUBLISHED,
        "mainEntityOfPage": {"@type": "WebPage", "@id": BASE_URL + path},
    }, {
        "@context": "https://schema.org", "@type": "FAQPage", "mainEntity": [
            {"@type": "Question", "name": q, "acceptedAnswer": {"@type": "Answer", "text": a}} for q, a in L.FAQ],
    }, breadcrumb([("首頁", "/"), ("交通學院", path)])]
    hero_lts = "".join(f'<span class="h-lt" style="--d:{d}s">{lantern("lt-svg", c)}</span>' for c, d in (("交", -0.6), ("通", -2.1), ("學", -1.3), ("院", -3.0)))
    body = f"""<body class="site page learn">
{nav(prefix, 'learn')}
<main id="main">
  <section class="l-hero">
    <div class="l-hero-lts" aria-hidden="true"><span class="rope"></span>{hero_lts}</div>
    <div class="l-hero-in wrap">
      {crumbs([("首頁", "../"), ("交通學院", None)])}
      <p class="eyebrow">TRAFFIC ACADEMY</p>
      <h1>交通學院<span>{phr('三分鐘看懂一張罰單')}</span></h1>
      <p class="lead">罰單不只是一個金額。它從哪裡來、什麼時候要處理、覺得不合理又該怎麼辦——這裡用最短的篇幅講清楚。</p>
      <nav class="l-toc" aria-label="章節">
        <a href="#journey"><b>01</b>罰單的旅程</a><a href="#glossary"><b>02</b>術語對照</a><a href="#myths"><b>03</b>迷思破解</a><a href="#quiz"><b>04</b>罰多少？測驗</a>
      </nav>
    </div>
  </section>

  <div class="wrap l-body">
  <section class="block" id="journey">
    <div class="l-head"><small>CHAPTER 01</small><h2>一張罰單的旅程</h2><p>從違規那一秒，到你決定繳費或申訴。</p></div>
    <ol class="journey">{L.journey_html()}</ol>
  </section>

  <section class="block" id="glossary">
    <div class="l-head"><small>CHAPTER 02</small><h2>罰單上的術語，一次對照</h2><p>長得很像，意思差很多。</p></div>
    <div class="glossary">{L.glossary_html()}</div>
  </section>

  <section class="block" id="myths">
    <div class="l-head"><small>CHAPTER 03</small><h2>迷思破解</h2><p>你聽過的「路上常識」，有幾個是錯的？點卡片翻面。</p></div>
    <div class="myths">{L.myths_html()}</div>
  </section>

  <section class="block" id="quiz">
    <div class="l-head"><small>CHAPTER 04</small><h2>罰多少？快問快答</h2><p>從 {len(VIOLATIONS)} 種違規隨機出 6 題，猜猜看法定罰鍰是多少。</p></div>
    <div class="quiz" id="quiz-app" aria-live="polite">
      <div class="quiz-start"><span class="qs-lt" aria-hidden="true">{lantern("lt-svg", "?")}</span><p class="q-big">你對罰單金額的<wbr>直覺準不準？</p><button class="btn-primary" type="button" data-act="start"><span>開始測驗</span></button></div>
    </div>
  </section>

  <section class="block game-block">
    <h2>{ORN}學完了？到晴空市實習</h2>
    <p>在 3D 開放世界裡開車，違規就有警車鳴笛追上來，當場開出罰單卡。看看你能收集幾張。</p>
    <a class="btn-primary sm" href="../play/">{use("i-play")}<span>開始遊戲</span></a>
  </section>

  <section class="block"><h2>{ORN}常見問題</h2><div class="faq">{L.faq_html()}</div></section>
  <p class="note">本頁為交通安全教育整理，不構成法律意見。罰鍰與程序依《道路交通管理處罰條例》及「違反道路交通管理事件統一裁罰基準及處理細則」，法規可能修正，請以<a href="https://law.moj.gov.tw/LawClass/LawAll.aspx?pcode={LAW_PCODE}" target="_blank" rel="noopener">全國法規資料庫</a>為準。最後更新：<time datetime="{TODAY}">{TODAY}</time></p>
  </div>
</main>
{footer(prefix)}
<script type="module" src="../assets/js/learn.js"></script>
</body>
</html>
"""
    write("learn/index.html", head(title=title, desc=desc, path=path, prefix=prefix, jsonld=ld, og_type="article") + body)

# ---------------------------------------------------------------- stats (交通數據)

def num_cell(v):
    return "—" if v is None else f"{v:,}"


def chart_figure(c, sources):
    """一張圖：figcaption、可聚焦的繪圖區（stats.js 畫）、洞察、數據表、出處。"""
    spec = {k: c[k] for k in ("type", "unit", "x", "series", "rows", "notes", "highlight", "hl", "color", "anyHl", "share", "xFmt", "xSuffix", "height", "peak") if k in c}
    if c["type"] in ("line", "col"):
        head_cells = "".join(f'<th scope="col">{e(s["name"])}</th>' for s in c["series"])
        body_rows = "".join(
            f'<tr><th scope="row">{e(str(x))}</th>' + "".join(
                f'<td>{num_cell(s["values"][i])}</td>' for s in c["series"]) + "</tr>"
            for i, x in enumerate(c["x"]))
        table = f'<table><thead><tr><th scope="col">{e(c.get("xLabel", "年"))}</th>{head_cells}</tr></thead><tbody>{body_rows}</tbody></table>'
        aria = f'{c["title"]}：' + "；".join(
            f'{s["name"]} {c["x"][0]} 年 {s["values"][0]:,}{c["unit"]}，{c["x"][-1]} 年 {s["values"][-1]:,}{c["unit"]}'
            for s in c["series"] if s["values"][0] is not None and s["values"][-1] is not None)
    else:
        body_rows = "".join(f'<tr><th scope="row">{e(r["label"])}</th><td>{r["value"]:,}</td>' + (f'<td>{e(r["share"])}</td>' if "share" in r else "") + "</tr>" for r in c["rows"])
        share_h = '<th scope="col">占比</th>' if any("share" in r for r in c["rows"]) else ""
        table = f'<table><thead><tr><th scope="col">{e(c.get("xLabel", "項目"))}</th><th scope="col">{e(c["unit"] or "數量")}</th>{share_h}</tr></thead><tbody>{body_rows}</tbody></table>'
        aria = f'{c["title"]}：' + "、".join(f'{r["label"]} {r["value"]:,}' for r in c["rows"][:5])
    legend = ""
    if c["type"] == "line" and len(c["series"]) > 1:
        legend = '<ul class="legend">' + "".join(f'<li><i style="background:{s["color"]}"></i>{e(s["name"])}</li>' for s in c["series"]) + "</ul>"
    srcs = "、".join(f'<a href="{e(sources[k]["url"])}" target="_blank" rel="noopener">{e(sources[k]["name"])}</a>' for k in c["src"])
    insight = f'<p class="insight">{c["insight"]}</p>' if c.get("insight") else ""
    definition = f'{e(c["def"])}。' if c.get("def") else ""
    plot_cls = "chart-plot bars" if c["type"] == "bars" else "chart-plot"
    return f"""<figure class="chart" id="{c['id']}" data-chart="{c['id']}">
  <figcaption><h3>{phr(c['title'])}</h3><p>{e(c['sub'])}</p></figcaption>
  {legend}
  <div class="{plot_cls}" role="img" tabindex="0" aria-label="{e(aria)}（可用左右方向鍵逐年查看）"></div>
  <script type="application/json" id="cd-{c['id']}">{json.dumps(spec, ensure_ascii=False)}</script>
  {insight}
  <div class="chart-foot">
    <p class="chart-src">{definition}資料來源：{srcs}</p>
    <details class="chart-table"><summary>看數據表</summary><div class="table-wrap">{table}</div></details>
  </div>
</figure>"""


def build_stats():
    import stats_data as S
    prefix = "../"
    path = "/stats/"
    title = S.TITLE + f"｜{SITE_NAME}"
    desc = S.DESC
    tiles = "".join(
        f'<li class="s-tile{" hot" if t.get("hot") else ""}"><small>{e(t["label"])}</small><b>{t["value"]}<em>{e(t.get("unit", ""))}</em></b><span>{t["note"]}</span></li>'
        for t in S.TILES)
    secs = ""
    for sec in S.SECTIONS:
        charts = [c for c in S.CHARTS if c["section"] == sec["id"]]
        if not charts:
            continue
        figs = "\n".join(chart_figure(c, S.SOURCES) for c in charts)
        if sec.get("grid"):
            figs = f'<div class="s-grid2">{figs}</div>'
        secs += f"""<section class="s-sec" id="{sec['id']}">
  <h2>{ORN}{phr(sec['title'])}</h2>
  <p class="s-lead">{sec['lead']}</p>
  {figs}
</section>
"""
    toc = "".join(f'<a href="#{sec["id"]}">{e(sec["short"])}</a>' for sec in S.SECTIONS if any(c["section"] == sec["id"] for c in S.CHARTS))
    src_list = "".join(f'<li><a href="{e(v["url"])}" target="_blank" rel="noopener">{e(v["name"])}</a>{("：" + e(v["note"])) if v.get("note") else ""}</li>' for v in S.SOURCES.values())
    faq_html = "".join(f'<details><summary>{e(q)}</summary><p>{e(a)}</p></details>' for q, a in S.FAQ)
    ld = [{
        "@context": "https://schema.org", "@type": "Article", "headline": S.TITLE, "description": desc,
        "inLanguage": "zh-TW", "url": BASE_URL + path, "dateModified": S.UPDATED, "image": BASE_URL + "/assets/img/og.png",
        "author": AUTHOR, "publisher": PUBLISHER, "datePublished": S.UPDATED,
        "mainEntityOfPage": {"@type": "WebPage", "@id": BASE_URL + path},
    }] + [{
        "@context": "https://schema.org", "@type": "Dataset", "name": c["title"],
        "description": f'台灣{c["title"]}（{c["sub"]}）。{c.get("def", "")}。資料取自政府公開統計，由罰單物語整理繪製。',
        "keywords": ["台灣", "交通事故", "交通罰單", "道路安全", "統計"],
        "url": f"{BASE_URL}{path}#{c['id']}", "inLanguage": "zh-TW", "isAccessibleForFree": True,
        "license": "https://data.gov.tw/license", "spatialCoverage": {"@type": "Place", "name": "臺灣"},
        **({"temporalCoverage": f'{c["x"][0]}/{c["x"][-1]}'} if c["type"] in ("line", "col") else {}),
        "creator": [{"@type": "GovernmentOrganization", "name": S.SOURCES[k]["org"], "url": S.SOURCES[k]["url"]} for k in c["src"]],
        "isBasedOn": [S.SOURCES[k]["url"] for k in c["src"]],
        "variableMeasured": [s["name"] for s in c["series"]] if c["type"] in ("line", "col") else c["title"],
    } for c in S.CHARTS] + [{
        "@context": "https://schema.org", "@type": "FAQPage", "mainEntity": [
            {"@type": "Question", "name": q, "acceptedAnswer": {"@type": "Answer", "text": a}} for q, a in S.FAQ],
    }, breadcrumb([("首頁", "/"), ("交通數據", path)])]
    body = f"""<body class="site page stats">
{nav(prefix, 'stats')}
<main class="wrap" id="main">
  {crumbs([("首頁", "../"), ("交通數據", None)])}
  <header class="page-head">
    <p class="eyebrow">TRAFFIC DATA</p>
    <h1>{phr(S.H1)}</h1>
    <p class="lead">{S.LEAD}</p>
    <nav class="chips" aria-label="章節">{toc}</nav>
  </header>
  <ul class="s-tiles" aria-label="重點數字">{tiles}</ul>
  {secs}
  <section class="s-sec s-method block" id="method">
    <h2>{ORN}資料怎麼來的</h2>
    <ul>{S.METHOD}</ul>
    <h3>資料來源</h3>
    <ul>{src_list}</ul>
  </section>
  <section class="s-sec block"><h2>{ORN}常見問題</h2><div class="faq">{faq_html}</div></section>
  <section class="block game-block">
    <h2>{ORN}看完數字，去晴空市練習守法</h2>
    <p>在遊戲裡闖紅燈只會拿到一張好笑的罰單卡；在現實裡，代價是上面那些數字。</p>
    <a class="btn-primary sm" href="../play/">{use("i-play")}<span>開始遊戲</span></a>
  </section>
  <p class="note">本頁數字取自政府公開統計，依政府資料開放授權條款使用；圖表由罰單物語整理繪製，分析文字為本站觀點。最後更新：<time datetime="{S.UPDATED}">{S.UPDATED}</time></p>
</main>
{footer(prefix)}
<script type="module" src="../assets/js/stats.js"></script>
</body>
</html>
"""
    write("stats/index.html", head(title=title, desc=desc, path=path, prefix=prefix, jsonld=ld, og_type="article") + body)



if __name__ == "__main__":
    build_home()
    build_index()
    for i, v in enumerate(VIOLATIONS):
        build_violation(v, i)
    build_play()
    build_guides()
    build_learn()
    build_stats()
    build_404()
    build_sitemap()
    build_js_data()
    build_favicon()
    build_icons()
    build_og()
    print(f"built {len(VIOLATIONS)} violation pages")
