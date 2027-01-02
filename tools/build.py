# -*- coding: utf-8 -*-
"""罰單物語 靜態網站產生器。

用法：python3 tools/build.py [--force-art]
產生：index.html、play/、violations/、各違規獨立頁、sitemap.xml、robots.txt、404.html、
      assets/js/violations-data.js、assets/js/sectools-data.js、assets/img/favicon.svg、README 裡的違規數量
      assets/img/og.png 與 PNG 圖示只在輸入改變時重畫（見 tools/art/manifest.json），--force-art 可強制重畫

同樣的輸入在任何機器上都要產生同樣的檔案，CI 會重跑本檔並檢查 git 有沒有差異；
因此輸出不可使用今天的日期或本機環境，日期取自 notices.py 的 REVIEWED 或個別專題的查核日。

網站配色與排版見 assets/css/site.css、home.css。
本檔負責結構、內嵌 SVG（號誌與印章）與 OG 圖。
"""
import hashlib
import inspect
from pathlib import Path
import html
import json
import os
import re
import sys

sys.path.insert(0, os.path.dirname(__file__))
import freeway
import calculator, practice, cameras, passport
FEATURES = (calculator, practice, cameras, passport)
from notices import NOTICES, ONLINE_RELEASE, REVIEWED, TABLE
from violations_data import VIOLATIONS, PLAYABLE, CATEGORIES, LAW_PCODE, SEARCH_ALIASES, REAL_LIFE, rarity  # noqa: E402
import distance
from guides_data import GUIDES as OTHER_GUIDES
import rank_data  # noqa: E402
from sectools_data import SECTOOLS, SECTOOLS_ALL, SECTOOLS_BY_ID, SECTOOLS_CATS, SECTOOLS_FEATURED, SECTOOLS_FOOTER, SECTOOLS_FOR_VIOLATION  # noqa: E402
GUIDES = distance.GUIDES + OTHER_GUIDES
BY_SLUG = {v['slug']: v for v in VIOLATIONS}

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
BASE_URL = "https://fines.sectools.tw"
SITE_NAME = "罰單物語"
SAFETY_SLOGAN = "罰單留在遊戲裡，現實上路請守法。"
SITE_EN = "FINES"
MOBILE_RELEASE = "2027-01-03"
YEAR = REVIEWED[:4]                          # 不用今天的年份，否則跨年時輸出會無故改變
THEME_COLOR = "#0c0e10"
PUBLISHED = "2026-12-08"                     # 網站首次上線日（JSON-LD datePublished；較晚新增的頁面用各自的 published）
GITHUB_REPO = "stwater20/fines"
GITHUB_URL = f"https://github.com/{GITHUB_REPO}"
SECTOOLS_URL = "https://sectools.tw/"
# 所有 Article / WebSite 的 author、publisher：由 SecTools.tw 維護
PUBLISHER = {"@type": "Organization", "name": "SecTools.tw", "url": SECTOOLS_URL,
             "description": "第一個繁體中文開源資安推廣網站", "sameAs": ["https://github.com/stwater20"]}
AUTHOR = PUBLISHER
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
    "book": '<path d="M2.5 5Q7 3 12 6q5-3 9.5-1v14q-4.5-2-9.5 1-5-3-9.5-1zM12 6v14"/>',
    "news": '<path d="M5 20h13.5a2 2 0 0 0 0-4H7V4h12v9M5 20a2 2 0 0 1-2-2V8h4m4 0h4m-4 4h3"/>',
    "train": '<rect x="5" y="3" width="14" height="15" rx="3"/><path d="M5 11h14M8 18l-3 3m11-3 3 3M9 6h6M8.5 14.5h.1m6.8 0h.1"/>',
    "airplane": '<path d="m3 13 7-5V4a2 2 0 0 1 4 0v4l7 5v2l-7-2v5l2.5 2v1.5L12 20l-4.5 1.5V20l2.5-2v-5l-7 2z"/>',
    "taxi": '<path d="m5 11 2-5h10l2 5M9 6l1-3h4l1 3M3 18v-4l2-3h14l2 3v4zM5 18v2m14-2v2M6 14.5h2m8 0h2"/>',
    "oil-price": '<path d="M3 21h12M5 21V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v17M5 10h8m0 4h2a2 2 0 0 1 2 2v1a2 2 0 0 0 4 0V8l-4-4m2 2v4h2"/>',
    "password": '<rect x="4" y="10" width="16" height="11" rx="2"/><path d="M7.5 10V7a4.5 4.5 0 0 1 9 0v3M12 14v3"/>',
    "scooter": '<circle cx="5" cy="17" r="3"/><circle cx="19" cy="17" r="3"/><path d="M4 11h6l2 5h3l3-6-2-5h-3M5 14l2-3m11-1 1 4"/>',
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
# 紅綠燈、圓形禁制標誌、印章（罰）與小圖示。每個站內頁面在 <body> 開頭放一次。
SPRITE = """<svg class="sprite" width="0" height="0" aria-hidden="true" focusable="false"><defs>
<symbol id="lt" viewBox="0 0 60 100"><rect x="27.5" y="86" width="5" height="14" rx="1" fill="#5B6B86"/><rect x="8" y="2" width="44" height="86" rx="13" fill="#25324A"/><rect x="11" y="5" width="38" height="80" rx="10.5" fill="none" stroke="#3B4C6B" stroke-width="1.5"/><circle cx="30" cy="20" r="10" style="fill:var(--lr,#FF4A4A)"/><circle cx="30" cy="44" r="10" style="fill:var(--ly,#5A4A1E)"/><circle cx="30" cy="68" r="10" style="fill:var(--lg,#1D4A35)"/><path d="M22 14a10 10 0 0 1 9-4" fill="none" stroke="#fff" stroke-opacity=".55" stroke-width="2.4" stroke-linecap="round"/></symbol>
<symbol id="rs" viewBox="0 0 60 100"><rect x="27" y="52" width="6" height="48" rx="1.5" fill="#8C9AB3"/><circle cx="30" cy="30" r="28" fill="#fff" stroke="#E8343A" stroke-width="7"/><path d="M13 20a20 20 0 0 1 12-9" fill="none" stroke="#fff" stroke-opacity=".9" stroke-width="2"/></symbol>
<symbol id="i-github" viewBox="0 0 16 16"><path fill="currentColor" d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0 0 16 8c0-4.42-3.58-8-8-8z"/></symbol>
<symbol id="i-shield" viewBox="0 0 24 24"><g fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2.8 4.5 5.6v5.9c0 4.7 3.1 8.4 7.5 9.7 4.4-1.3 7.5-5 7.5-9.7V5.6z"/><path d="m8.6 12.1 2.4 2.4 4.6-4.7"/></g></symbol>
<symbol id="i-chart" viewBox="0 0 24 24"><g fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M3.5 20.5h17"/><path d="M6 16.5v-4M10.5 16.5V8M15 16.5v-6M19.5 16.5V5"/></g></symbol>
<symbol id="seal" viewBox="0 0 64 64"><rect x="2" y="2" width="60" height="60" rx="13" fill="#E8343A"/><rect x="6.5" y="6.5" width="51" height="51" rx="9" fill="none" stroke="#FFFFFF" stroke-width="2"/><g fill="none" stroke="#FFFFFF" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><rect x="15" y="12" width="34" height="9.5" rx="1.5"/><path d="M26.3 12v9.5M37.7 12v9.5M20.5 26h6M14.5 31h18M17 36h12.5M17 41h12.5"/><rect x="17" y="45.5" width="12.5" height="7" rx="1"/><path d="M39.5 29v14M48 26v23.5q0 3-3 3h-2.5"/></g></symbol>
<symbol id="i-play" viewBox="0 0 24 24"><path d="M8.5 5.6v12.8c0 .8.9 1.3 1.6.9l10-6.4c.6-.4.6-1.3 0-1.7l-10-6.4c-.7-.5-1.6 0-1.6.8z" fill="currentColor"/></symbol>
<symbol id="i-sun" viewBox="0 0 24 24"><g fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="4.3"/><path d="M12 2.5v2.3M12 19.2v2.3M2.5 12h2.3M19.2 12h2.3M5.3 5.3l1.6 1.6M17.1 17.1l1.6 1.6M18.7 5.3l-1.6 1.6M6.9 17.1l-1.6 1.6"/></g></symbol>
<symbol id="i-moon" viewBox="0 0 24 24"><path d="M20 14.2A8.4 8.4 0 0 1 9.8 4a8.4 8.4 0 1 0 10.2 10.2Z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></symbol>
<symbol id="i-rain" viewBox="0 0 24 24"><path d="M7 14.5a4.3 4.3 0 0 1-.4-8.6 5.6 5.6 0 0 1 10.7 1.2 3.8 3.8 0 0 1-.4 7.4ZM8 18l-1 3M12.5 18l-1 3M17 18l-1 3" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></symbol>
<symbol id="i-rank" viewBox="0 0 24 24"><path d="M9 21V5h6v16M9 21H3v-9h6m6 9h6v-7h-6M2 21h20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></symbol>
<symbol id="i-arrow" viewBox="0 0 24 24"><path d="M5 12h13M12.5 6.5 18 12l-5.5 5.5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></symbol>
<symbol id="i-city" viewBox="0 0 24 24"><g fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 21h18M5 21V10l5-2.5V21M10 21V4.5l6 3V21M16 21v-9l3.5 1.5V21"/><path d="M12.5 10h1M12.5 13.5h1M12.5 17h1M7 13h1M7 16.5h1"/></g></symbol>
<symbol id="i-cam" viewBox="0 0 24 24"><g fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="7" width="13" height="10" rx="2.5"/><circle cx="9.5" cy="12" r="2.6"/><path d="M16 10.2l5-2.2v8l-5-2.2M5.5 4.5l1.5 2.5M10 4v3"/></g></symbol>
<symbol id="i-siren" viewBox="0 0 24 24"><g fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M6.5 18v-5a5.5 5.5 0 0 1 11 0v5"/><path d="M4 18h16v3H4zM12 2v2.2M3.8 5.8l1.6 1.6M20.2 5.8l-1.6 1.6M10 12.5a2 2 0 0 1 2-2"/></g></symbol>
<symbol id="i-cards" viewBox="0 0 24 24"><g fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="7.5" y="3" width="13" height="16" rx="2.5"/><path d="M4 7.5V18a3 3 0 0 0 3 3h9.5"/><path d="M14 7.8l1 2 2.2.3-1.6 1.5.4 2.2-2-1-2 1 .4-2.2-1.6-1.5 2.2-.3z"/></g></symbol>
</defs></svg>"""

# 段落標題前的小紅綠燈（裝飾）
ORN = '<span class="sec-orn" aria-hidden="true"><svg viewBox="0 0 60 100" focusable="false"><use href="#lt"/></svg></span>'


def lantern(cls="lt-i", char=""):
    """裝飾小物（沿用舊名）：有字 → 紅圈白底的圓形標誌立牌；沒字 → 會換燈號的紅綠燈。"""
    if char:
        return (f'<svg class="{cls} rs" viewBox="0 0 60 100" aria-hidden="true" focusable="false"><use href="#rs"/>'
                f'<text x="30" y="31" text-anchor="middle" dominant-baseline="central">{char}</text></svg>')
    return f'<svg class="{cls} sig" viewBox="0 0 60 100" aria-hidden="true" focusable="false"><use href="#lt"/></svg>'


def head(*, title, desc, path, prefix, jsonld=None, extra_head="", robots="index,follow,max-image-preview:large,max-snippet:-1", og_type="website", theme=THEME_COLOR,
         image="og.png", image_alt="罰單物語：晴空市街頭的遊戲畫面與交通罰單印章"):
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
<meta property="og:image" content="{BASE_URL}/assets/img/{image}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="{image_alt}">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="{e(title)}">
<meta name="twitter:description" content="{e(desc)}">
<meta name="twitter:image" content="{BASE_URL}/assets/img/{image}">
<meta name="twitter:image:alt" content="{image_alt}">
<meta name="author" content="SecTools.tw">
{f'<meta name="google-site-verification" content="{e(GOOGLE_SITE_VERIFICATION)}">' + chr(10) if GOOGLE_SITE_VERIFICATION and path == "/" else ""}<link rel="author" href="{SECTOOLS_URL}">
<link rel="icon" href="{prefix}assets/img/favicon.svg" type="image/svg+xml">
<link rel="icon" href="{prefix}assets/img/favicon-48.png" type="image/png" sizes="48x48">
<link rel="apple-touch-icon" href="{prefix}assets/img/apple-touch-icon.png">
<link rel="manifest" href="{prefix}site.webmanifest">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Huninn&family=Noto+Sans+TC:wght@400;500;700;900&display=swap" rel="stylesheet">
<link rel="stylesheet" href="{prefix}{asset('assets/css/site.css')}">
{ld}{extra_head}
<script type="module" src="{prefix}{asset('assets/js/usage.js')}"></script>
{f'<script type="module" src="{prefix}{asset("assets/js/journey.js")}"></script>' if path in ["/", "/play/", "/ride/", "/taipei/", "/practice/", "/passport/"] or path.startswith("/freeway/") else ""}
</head>
"""


GAMEPAD = """<svg viewBox="0 0 28 24" width="25" height="22" aria-hidden="true" fill="none" stroke="currentColor" stroke-linejoin="round" stroke-linecap="round" stroke-width="2.3">
<path d="M9 5h10c4 0 5 3 6 8l1 5c0 4-4 4-6 1l-2-3h-8l-2 3c-2 3-6 3-6-1l1-5c1-5 2-8 6-8Z"/><path d="M7 11h5m-2.5-2.5v5m8-1.5h.1m3-2.5h.1"/></svg>"""


def nav(prefix, active="", play_href=None, play_label="開始遊戲"):
    def a(href, label, key):
        attrs = (' aria-current="location"' if key == "tools" else ' aria-current="page"') if key == active else ""
        return f'<a href="{prefix}{href}"{attrs}>{label}</a>'
    return f"""{SPRITE}
<a class="skip" href="#main">跳到主要內容</a>
<header class="topbar">
  <a class="brand" href="{prefix}./" aria-label="{SITE_NAME} 首頁">
    <svg class="brand-stamp" width="34" height="34" aria-hidden="true"><use href="#seal"/></svg>
    <span>{SITE_NAME}</span><small>{SITE_EN}</small>
  </a>
  <button class="nav-toggle" type="button" aria-expanded="false" aria-controls="main-nav" aria-label="主選單" hidden>
    <svg width="25" height="25" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" aria-hidden="true"><path d="M3 6h18M3 12h18M3 18h18"/></svg>
  </button>
  <nav id="main-nav" class="nav" aria-label="主選單">
    {a('./', '首頁', 'home')}
    {a('violations/', '違規圖鑑', 'violations')}
    {a('./#tools', '查詢與練習', 'tools')}
    {a('learn/', '交通學院', 'learn')}
    {a('stats/', '交通數據', 'stats')}
    {a('ranking/', '排行榜', 'ranking')}
    {a('guides/', '交通專題', 'guides')}
  </nav>
  <a href="{play_href or prefix+'play/'}" class="nav-play">{GAMEPAD}{play_label}</a>
</header>"""


SUPPORT = ('<a class="st-coffee" href="https://sectools.tw/support" target="_blank" rel="noopener noreferrer">'
           '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 9h14v6a6 6 0 0 1-6 6H9a6 6 0 0 1-6-6ZM17 10h2a3 3 0 0 1 0 6h-2M6 5V3m4 2V2m4 3V3"/></svg>'
           '小額贊助</a>')


def footer(prefix):
    return f"""<footer class="foot">
  <div class="foot-inner">
    <div class="foot-main">
      <div class="foot-brand">
        <a class="brand" href="{prefix}./" aria-label="{SITE_NAME} 首頁">
          <svg class="brand-stamp" width="34" height="34" aria-hidden="true"><use href="#seal"/></svg>
          <span>{SITE_NAME}</span><small>{SITE_EN}</small>
        </a>
        <a class="foot-st" href="{SECTOOLS_URL}" title="{PUBLISHER['description']}" target="_blank" rel="noopener">{use("i-shield")}由 SecTools.tw 維護</a>
        <div class="foot-actions">{gh_star()}{SUPPORT}</div>
      </div>
      <nav class="foot-links" aria-label="頁尾選單">
        <div class="foot-head"><h2>站內導覽</h2><a href="{prefix}play/">開始遊戲{use("i-arrow")}</a></div>
        <a href="{prefix}violations/">{use("i-cards")}違規圖鑑</a>
        <a href="{prefix}learn/">{icon("book", 18)}交通學院</a>
        <a href="{prefix}stats/">{use("i-chart")}交通數據</a>
        <a href="{prefix}ranking/">{use("i-rank")}排行榜</a>
        <a href="{prefix}guides/">{icon("news", 18)}交通專題</a>
        <a href="{prefix}taipei/">{use("i-city")}真實台北</a>
      </nav>
      <nav class="foot-links" aria-label="SecTools.tw 其他作品">
        <div class="foot-head"><h2>SecTools 其他作品</h2><a href="{SECTOOLS_ALL}" target="_blank" rel="noopener">全部作品{use("i-arrow")}</a></div>
        {foot_more()}
      </nav>
    </div>
    <nav class="foot-policy" aria-label="交通工具與遊戲"><a href="{prefix}calculator/">罰鍰試算</a><a href="{prefix}cameras/">測速地圖</a><a href="{prefix}practice/">情境練習</a><a href="{prefix}passport/">環島護照</a><a href="{prefix}freeway/">全台國道</a></nav>
    <div class="foot-info">
      <p>本站內容依《道路交通管理處罰條例》整理，僅供交通安全教育與遊戲參考，不構成法律意見。
      實際處罰以<a class="foot-law" href="https://law.moj.gov.tw/LawClass/LawAll.aspx?pcode={LAW_PCODE}" rel="noopener" target="_blank">全國法規資料庫</a>適用法規與主管機關裁決為準。</p>
      <nav class="foot-policy" aria-label="網站說明">{"".join(f'<a href="{prefix}{slug}/">{info[0]}</a>' for slug, info in NOTICES.items())}</nav>
    </div>
    <div class="foot-copy">
      <span>© {YEAR} <a href="{SECTOOLS_URL}" target="_blank" rel="noopener">SecTools.tw</a></span>
      <a href="{GITHUB_URL}/blob/main/LICENSE" target="_blank" rel="noopener">MIT License{use("i-arrow")}</a>
    </div>
  </div>
</footer>
<script src="{prefix}{asset('assets/js/site.js')}" defer></script>"""


def foot_more():
    """頁尾的 SecTools 其他作品連結列。"""
    links = []
    for key in SECTOOLS_FOOTER:
        project = SECTOOLS_BY_ID[key]
        label = e(project.get("sign", project["name"]))
        glyph = "parking" if key == "car" else key
        mark = icon(glyph, 18) if glyph in ICONS else use("i-arrow")
        links.append(f'<a href="{project["url"]}" target="_blank" rel="noopener">{mark}{label}</a>')
    return "\n        ".join(links)


def gh_star():
    """site.js 會從 GitHub API 補上星星數（有星星才顯示）。"""
    return (f'<a class="gh-star" href="{GITHUB_URL}" target="_blank" rel="noopener" data-gh-repo="{GITHUB_REPO}" '
            f'aria-label="到 GitHub 為罰單物語按星星">{use("i-github")}GitHub 按星星'
            f'<span class="gh-n" hidden><svg viewBox="0 0 16 16" aria-hidden="true" focusable="false"><path d="M8 .9l2.2 4.5 4.9.7-3.6 3.5.9 4.9L8 12.2l-4.4 2.3.9-4.9L.9 6.1l4.9-.7z"/></svg><b></b></span></a>')


def crumbs(items):
    """items: [(label, href or None)]，最後一項為目前頁面。"""
    out = []
    for i, (label, href) in enumerate(items):
        if i:
            out.append('<span class="sep" aria-hidden="true">›</span>')
        out.append(f'<a href="{href}">{e(label)}</a>' if href else f'<span aria-current="page">{e(label)}</span>')
    return f'<nav class="crumbs" aria-label="麵包屑">{"".join(out)}</nav>'


def card(v, prefix, *, searchable=False):
    r = rarity(v)
    search = ""
    if searchable:
        aliases = e(" ".join(SEARCH_ALIASES.get(v["slug"], [])))
        site_only = "" if v in PLAYABLE else " data-site-only"      # site.js：不列入「遊戲收藏」總數
        search = f' data-slug="{v["slug"]}" data-aliases="{aliases}"{site_only}'
    return f"""<a class="vcard r{r}"{search} href="{prefix}violations/{v['slug']}/">
  <div class="vcard-top">{icon(v['category'])}<span class="vcard-cat">{CATEGORIES[v['category']]}</span>{stars(r)}</div>
  <h3>{phr(v['name'])}</h3>
  <p class="vcard-fine">{fine_html(v)}</p>
  <p class="vcard-art">{e(v['article'])}</p>
</a>"""


def asset(path):
    """Version browser-cached styles and scripts by their contents."""
    digest = hashlib.sha256((Path(ROOT) / path).read_bytes()).hexdigest()[:12]
    return f"{path}?v={digest}"


def gap_assets(prefix):
    return (f'<link rel="stylesheet" href="{prefix}{asset("assets/css/distance.css")}">\n'
            f'<script type="module" src="{prefix}{asset("assets/js/distance.js")}"></script>\n')


def gap_links(prefix, current=""):
    links = "".join(f'<a href="{prefix}guides/{g["slug"]}/">{e(g["short"])} →</a>'
                    for g in distance.GUIDES if g["slug"] != current)
    return f'<nav class="gap-links" aria-label="車距延伸閱讀">{links}<a href="{prefix}violations/following-distance/">未保持車距罰多少？</a></nav>'


# ---------------------------------------------------------------- pages

def build_home():
    prefix = ""
    desc = "罰單物語是台灣 3D 交通教育遊戲，可單機或多人即時連線。開車穿越雪山隧道、試算國道車距、騎機車、當警察巡邏或當行人觀察違停。可查闖紅燈、超速、未禮讓行人等違規的法條與罰鍰。"
    title = f"{SITE_NAME}｜3D 開放世界交通違規遊戲 × 台灣罰單圖鑑"
    ld = [{
        "@context": "https://schema.org", "@type": "WebSite", "name": SITE_NAME, "alternateName": SITE_EN,
        "url": BASE_URL + "/", "inLanguage": "zh-TW", "description": desc,
        "publisher": PUBLISHER, "author": AUTHOR, "datePublished": PUBLISHED, "dateModified": max(REVIEWED, distance.CHECKED, ONLINE_RELEASE, freeway.PUBLISHED, MOBILE_RELEASE),
    }, dict(PUBLISHER, **{"@context": "https://schema.org"}), {
        "@context": "https://schema.org", "@type": "VideoGame", "name": SITE_NAME, "url": BASE_URL + "/play/",
        "genre": ["Driving", "Open world", "Educational"], "gamePlatform": "Web browser", "playMode": ["SinglePlayer", "MultiPlayer"],
        "applicationCategory": "Game", "operatingSystem": "Any", "inLanguage": "zh-TW",
        "description": desc, "image": BASE_URL + "/assets/img/og.png",
        "offers": {"@type": "Offer", "price": "0", "priceCurrency": "TWD"},
        "publisher": PUBLISHER, "author": AUTHOR, "sameAs": [GITHUB_URL], "isAccessibleForFree": True,
    }]
    top = sorted(VIOLATIONS, key=lambda v: -v["fine"][1])[:6]
    cards = "\n".join(card(v, prefix) for v in top)
    def kc(*keys):
        return "".join(f'<span class="kc">{k}</span>' if k not in ("/",) else '<span class="kc-or">/</span>' for k in keys)
    keys = [
        (kc("W", "A", "S", "D"), "駕駛（也可用方向鍵）"),
        (kc("S", "/", "↓"), "煞車，停穩後按住 0.4 秒倒車"),
        (kc("Space"), "手煞車／機車急煞"),
        (kc("Q", "/", "E"), "左／右方向燈"),
        (kc("B"), "安全帶／安全帽"),
        (kc("C"), "切換視角（駕駛座、後方、俯視）"),
        (kc("V"), "拍照模式，拖曳環景取景"),
        (kc("L"), "開關頭燈"),
        (kc("N"), "切換白天／黃昏／夜晚／雨天"),
        (kc("P"), "拿起／放下手機"),
        (kc("H"), "喇叭"),
        (kc("R"), "模擬檢舉"),
        (kc("F"), "地點互動"),
        (kc("Z") + " " + kc("X"), "街頭互動、上下車"),
        (kc("Y") + " " + kc("J"), "多人快捷對話、警車攔查"),
        (kc("M"), "音效開關"),
        (kc("G"), "台北導航換目的地"),
        (kc("Tab"), "圖鑑、成就、車庫"),
        (kc("Esc"), "關閉選單"),
    ]
    keys_html = "\n    ".join(f'<div><dt>{k}</dt><dd>{d}</dd></div>' for k, d in keys)

    def sec_head(zh, en):
        return f'<div class="sec-head">{ORN}<h2>{zh}</h2><p>{en}</p></div>'

    import stats_data as S
    home_tiles = "".join(
        f'<li class="s-tile{" hot" if t.get("hot") else ""}"><small>{e(t["label"])}</small><b>{t["value"]}<em>{e(t.get("unit", ""))}</em></b><span>{t["note"]}</span></li>'
        for t in S.TILES[:4])

    skies = [
        ("day", "白天", "market-day", '<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5"/>'),
        ("dusk", "黃昏", "market-dusk", '<path d="M2 16h20M5 20h14M7 16a5 5 0 0 1 10 0M12 4v3m-8 1 2 2m14-2-2 2"/>'),
        ("night", "夜晚", "market", '<path d="M20 14A9 9 0 0 1 10 3a9 9 0 1 0 10 11ZM17 3v6m3-3h-6"/>'),
        ("rain", "雨天", "market-rain", '<path d="M5 15a4 4 0 0 1 .6-8 6.5 6.5 0 0 1 12 2A3.3 3.3 0 0 1 19 15M9 14l-2 5m6-4-2 6m6-7-2 5"/>'),
    ]
    sky_buttons = "".join(
        f'<button type="button" data-time="{time}" data-car="{asset("assets/img/" + photo + ".webp")}" '
        f'data-police="{asset("assets/img/police-" + time + ".webp")}" data-walk="{asset("assets/img/walk-" + time + ".webp")}" aria-pressed="{str(time == "dusk").lower()}">'
        f'<svg viewBox="0 0 24 24" aria-hidden="true">{shape}</svg>{caption}</button>'
        for time, caption, photo, shape in skies)
    body = f"""<body class="site home">
{nav(prefix, "home", play_href="play/?mode=free", play_label="快速開始")}
<main id="main">
<section class="hero" aria-labelledby="game-name">
  <div class="scene">
    <img fetchpriority="high" src="{asset('assets/img/market-dusk.webp')}" width="1920" height="1200" alt="黃昏的星燈夜市與紅色晴空小車，遊戲實景">
  </div>
  <div class="departure" role="group" aria-label="選擇出發時段或天氣，星港夜騎固定為夜晚" hidden>
    <span>出發場景</span>{sky_buttons}
    <span class="sr-only" role="status"></span>
  </div>
  <div class="hero-inner">
    <div class="overline"><span>FINES</span>台灣 3D 開放世界駕駛遊戲</div>
    <h1 id="game-name"><img src="assets/img/wordmark.svg" width="488" height="144" alt="{SITE_NAME}"></h1>
    <p class="safety-line">{SAFETY_SLOGAN}</p>
    <div class="identities" role="group" aria-label="選擇身分">
      <button type="button" data-role="car" aria-pressed="true"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 10l2.7-6h12.6l2.7 6v8H3zM3 10h18M6 14h2m8 0h2M5 18v3m14-3v3"/></svg>駕駛</button>
      <button type="button" data-role="police" aria-pressed="false">{use("i-shield")}警察</button>
      <button type="button" data-role="walk" aria-pressed="false">{icon("pedestrian", 24)}行人</button>
    </div>
    <p class="lead" aria-live="polite">準備好吃罰單了嗎？挑戰一路零罰單！</p>
    <nav class="drive-modes" aria-label="選擇駕駛模式，直接開始遊戲">
      <a href="play/?mode=free" class="mode free-drive">
        {use("i-city")}<strong>自由探索</strong><span>單機暢遊晴空市</span>{use("i-play")}
      </a>
      <a href="play/?mode=online" class="mode convoy-link">
        <svg class="i" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="9" cy="8" r="3.5"/><path d="M2 20v-1a6 6 0 0 1 6-6h2a6 6 0 0 1 6 6v1M16 5a3.5 3.5 0 0 1 0 7m2 2a5 5 0 0 1 4 5v1"/></svg><strong>多人連線</strong><span>公開地圖・即時罰單榜</span>{use("i-play")}
      </a>
      <a href="taipei/" class="mode taipei-drive">
        <svg class="i" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><path d="M12 1v4M9.5 5h5l-.6 3h-3.8zM9 8h6l-.8 4H9.8zM8.6 12h6.8l-.9 4H9.5zM8.5 16h7L17 22H7z"/></svg><strong>真實台北</strong><span>坐上駕駛座逛信義區</span>{use("i-play")}
      </a>
      <a href="ride/" class="mode night-ride">
        {use("i-moon")}<strong>星港夜騎</strong><span>月灣大橋・夜間限定</span>{use("i-play")}
      </a>
      <a href="play/?mode=stars" class="mode star-trip">
        <i aria-hidden="true">★</i><strong>晴空集星</strong><span>跟著雷達集滿 3 顆星</span>{use("i-play")}
      </a>
      <a href="play/?mode=challenge" class="mode">
        {use("i-shield")}<strong>守法挑戰</strong><span>連續守法駕駛 500 公尺</span>{use("i-play")}
      </a>
    </nav>
    <nav class="role-links" aria-label="其他玩法">
      <a href="freeway/" style="grid-column:1/-1" class="tunnel-link">{use("i-city")}全台高速公路　·　國道測速挑戰</a>
      <a href="play/?mode=tunnel" class="tunnel-link"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M2 21v-9a10 10 0 0 1 20 0v9h-4v-9a6 6 0 0 0-12 0v9zM12 14v3m0 2v3"/></svg>雪山隧道</a>
      <a href="play/?role=scooter">{icon("scooter", 24)}機車上路</a>
      <a href="play/?role=police" class="no-picker">警察巡邏</a>
      <a href="play/?role=walk" class="no-picker">{icon("pedestrian", 24)}行人檢舉</a>
    </nav>
    <div class="hero-links">
      <a class="guide-btn" href="#how" data-how>
        <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2"><path d="M12 6Q8 3 2 5V19Q8 17 12 20Q16 17 22 19V5Q16 3 12 6V20"/></svg>玩法說明
      </a>
      <a href="#in-game" class="scene-link">{use("i-cam")}遊戲實景</a>
      <a href="#tools">查罰單與練習 ↓</a>
    </div>
    <a class="game-note" href="game-rules/">本遊戲不鼓勵違規或犯罪。<span>實際處罰以政府法規為準。<b>看說明 →</b></span></a>
  </div>
</section>

<section class="pit" id="tools" aria-label="每日挑戰與交通工具">
  <div class="pit-inner">
    <div class="pit-day">
      <div><span class="pit-tag">DAILY　/　每日國道挑戰</span>
        <h2 data-course>今天開哪一段？</h2>
        <p data-forecast>同路線、同天候，挑戰零罰單。</p></div>
      <a class="btn-primary sm" href="passport/" data-daily>挑戰今日路段　→</a>
    </div>
    <div class="pit-grid">
      <a href="calculator/"><b>01</b><strong>罰鍰試算</strong><span>超速、記點與檢舉</span></a>
      <a href="cameras/"><b>02</b><strong>全台測速地圖</strong><span>找測速點與交流道</span></a>
      <a href="practice/"><b>03</b><strong>情境練習</strong><span>汽機車模擬考與事故題</span></a>
      <a href="passport/"><b>04</b><strong>我的環島護照</strong><span data-progress>駕駛人格與年度報告</span></a>
    </div>
    <div class="pit-more"><a href="#gap-lab">國道車距試算</a><a href="calculator/#report">檢舉資格</a><a href="practice/?exam=car">汽車模擬考</a><a href="practice/?exam=scooter">機車模擬考</a></div>
  </div>
</section>
<section class="band gameplay" id="in-game">
  <div class="gameplay-inner">
    <div>
      {sec_head("遊戲實景", "IN GAME")}
      <p>沿中正路收集星星，或開上國道 5 號穿越雪山隧道。也能揹起背包走到街角，找出三輛違停車。</p>
      <p class="photo-tip">{use("i-cam")}在晴空市或信義區按 V，手機點「選單 → 拍照」，就能轉動鏡頭、調整遠近，存下自己的街景照。爆車時也能拍，修復期間手機選單會變成「拍照」。</p>
      <div class="view-picker" role="group" aria-label="選擇遊戲實景" hidden>
        <button type="button" aria-pressed="true" data-shot="game">白天</button>
        <button type="button" aria-pressed="false" data-shot="taipei">真實台北</button>
        <button type="button" aria-pressed="false" data-shot="night">夜晚</button>
        <button type="button" aria-pressed="false" data-shot="scooter">機車</button>
        <button type="button" aria-pressed="false" data-shot="walk">行人</button>
        <button type="button" aria-pressed="false" data-shot="garage">車庫</button>
      </div>
    </div>
    <img class="game-still" src="{asset('docs/screenshots/game.jpg')}" width="1280" height="800" loading="lazy" alt="白天的晴空市遊戲畫面">
  </div>
</section>

<div id="how">
  <div class="how-inner">
    <div class="how-head"><h2 id="how-title">玩法說明</h2>
    <button type="button" class="close-how" aria-label="關閉玩法說明" hidden>×</button>
    </div>
    <div class="modes" hidden>
      <button type="button" aria-controls="keyboard">鍵盤操作</button>
      <button type="button" aria-controls="touch">手機操作</button>
    </div>
    <dl class="keys" id="keyboard">
      {keys_html}
    </dl>
    <div id="touch">
      <p><b>市區駕駛</b>　按住箭頭轉向，另一手可在油門和煞車間滑動。停穩後按住煞車即可倒車。在「選單 → 更多」可換手操作。</p>
      <p><b>步行與拍照</b>　按住「快走」就能往前走，同時用箭頭轉向。從「選單」開啟拍照，單指轉動鏡頭，雙指縮放。</p>
      <p><b>全台高速公路</b>　輕點方向鍵微調，按住持續轉向。選線或暫停時可改用滑桿，也能換手操作。</p>
      <p><b>星港夜騎</b>　點箭頭換車道，按住油門或煞車控速。點「巡航」恢復跟車。</p>
    </div>
    <div class="how-intro">
      <img src="{asset('assets/img/hero-game-960.jpg')}" width="960" height="600" alt="晴空市中正路的遊戲畫面">
      <p>先繫上安全帶！第一次來，可以選「晴空集星」，照雷達上的星星走，依序開過夜市、商圈和號誌塔。市區有油門輔助，記得自己打方向燈、煞車停等紅燈。天黑、下雨或進隧道前，先開頭燈。<br>想自己逛就選「自由探索」，也能挑戰連續守法駕駛 500 公尺。遇到警車攔停，依提示停車收單，再到<a href="violations/">違規圖鑑</a>查原因。</p>
    </div>
    <p class="role-how"><a href="freeway/">全台高速公路</a>　按國道里程練習駕駛。選<a href="freeway/1/">國道一號</a>沿西部南下、走<a href="freeway/3/">國道三號</a>，或從<a href="freeway/5/">國道五號</a>穿越雪山隧道。固定測速資料按行駛方向分開判定。</p>
    <p class="role-how"><b>街頭互動</b>　點「互動」或按 Z，打開晴空市地圖，停好車再步行逛夜市。也能找朋友共乘、玩「換你當裁判」、查看罰單週報。手機開車不順時，可在這裡選「流暢優先」。</p>
    <p class="role-how"><a href="play/?role=police">警察巡邏</a>　靠近紅標車輛，距離 40 公尺內按 R 或點「開單」。每班處理 3 件，警車也要守法。<br>汽車重撞會扣耐久，低於或等於 35% 開始冒煙，歸零後爆車，約 4 秒後原地修復。這是遊戲特效，與真實事故判定無關。</p>
    <p class="role-how"><a href="play/?mode=online">多人連線</a>　在晴空市或<a href="play/?mode=online&amp;map=taipei">真實台北</a>與其他玩家一起上路。全站最多 16 人，優先顯示同地圖最近的 8 位。額滿時可繼續玩單機。點「罰單排行」看同地圖金額榜、切換身分或返回單機。有違規的車友會出現紅標，警察可在 40 公尺內開單，行人可在 16 公尺內面向車輛按 R 或點「檢舉」。同一件違規只計一次。附近車輛能互撞，碰撞和街景損壞由各裝置模擬。<br><a href="ride/">星港夜騎</a>　跟著導航騎過 4.8 公里的晴空高架。按 A、D 變換車道，W 油門，S 煞車，C 切換巡航跟車。<br><a href="taipei/">真實台北</a>　依開放街圖重建的信義區。從市府路出發，跟著導航開到台北 101、國父紀念館等地標，按 G 換目的地，按 C 切換駕駛座與車外視角。<br><a href="play/?mode=tunnel">雪山隧道</a>　繫好安全帶，按住油門往頭城。隧道內保持車道，小型車與前車至少相距 50 公尺。遊戲路程已縮短。<br><a href="play/?role=scooter">機車上路</a>　按 B 或點「安全帽」戴好再出發。看到兩段左轉標誌，先直行到待轉區。<a href="violations/#scooter">看機車罰單</a><br><a href="play/?role=walk">行人檢舉</a>　W／S 前後走，A／D 轉向。靠近紅標車，面向目標按 R 或點「檢舉」。只記錄遊戲成績。</p>
    <a class="drive-btn" href="play/">{use("i-play")}開始遊戲</a>
  </div>
</div>

<div class="band">
  {distance.calculator("freeway")}
  {gap_links(prefix)}
</div>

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
      <li><a href="violations/pedestrian-yield/"><b>05</b>未禮讓行人罰多少？</a></li>
    </ol>
  </div>
</section>

<section class="band">
  {sec_head("交通數據", "BY THE NUMBERS")}
  <div class="home-stats">
    <div>
      <h3>{phr(S.HOME_H)}</h3>
      <p>{S.HOME_P}</p>
      <p class="btn-row"><a class="btn-primary sm" href="stats/">{use("i-chart")}<span>看完整圖表分析</span></a>
      <a class="btn-ghost" href="ranking/">{use("i-rank")}<span>日夜雨天排行榜</span></a></p>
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
  <p class="center more"><a class="btn-ghost" href="{SECTOOLS_ALL}" target="_blank" rel="noopener"><span>看 SecTools.tw 全部作品</span>{use("i-arrow")}</a></p>
</section>

</main>
{footer(prefix)}
</body>
</html>
"""
    write("index.html", head(title=title, desc=desc, path="/", prefix=prefix, jsonld=ld, theme=THEME_COLOR,
                              extra_head=f'<link rel="stylesheet" href="{asset("assets/css/home.css")}">\n<script src="{asset("assets/js/departure.js")}" defer></script>\n' + gap_assets(prefix)) + body)


def build_index():
    prefix = "../"
    title = f"台灣交通違規罰單圖鑑｜{len(VIOLATIONS)} 種違規罰鍰、法條與情境 {YEAR}｜{SITE_NAME}"
    desc = f"整理 {len(VIOLATIONS)} 種常見台灣交通違規：闖紅燈、超速、未禮讓行人、酒駕、拒絕酒測、無照駕駛、手持手機等，每一項都有法條、罰鍰範圍與實際情境說明。"
    groups = ""
    for key, label in CATEGORIES.items():
        items = [v for v in VIOLATIONS if v["category"] == key]
        if not items:
            continue
        groups += f"""<section class="vgroup" id="{key}">
  <h2 class="vgroup-h">{icon(key, 26)}<span>{label}</span><small>{len(items)} 項</small></h2>
  <div class="vgrid">{''.join(card(v, prefix, searchable=True) for v in items)}</div>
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
    <div class="finder" hidden>
      <label><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.5" aria-hidden="true"><circle cx="10" cy="10" r="7"/><path d="M15 15L22 22"/></svg>
        <input type="search" enterkeyhint="search" autocomplete="off" aria-label="搜尋違規、關鍵字或法條" placeholder="搜尋違規、關鍵字或法條">
      </label>
      <button type="button" aria-pressed="false">遊戲收藏 <b></b></button>
      <p role="status"></p>
    </div>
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


def split_table(v):
    """快速解答下方的對照表（split）、補充說明與其他查核來源（refs），沒有就回傳空字串。"""
    out = ""
    if v.get("split"):
        rows = "".join(f"<div><dt>{e(k)}</dt><dd>{e(val)}</dd></div>" for k, val in v["split"])
        out += (f'<p>{e(v["split_h"])}</p>' if v.get("split_h") else "") + f'<dl class="fine-split">{rows}</dl>'
    if v.get("split_note"):
        out += f'<p>{e(v["split_note"])}</p>'
    if v.get("refs"):
        out += "<p>查核來源　" + " · ".join(f'<a href="{e(url)}" target="_blank" rel="noopener">{e(name)}</a>' for name, url in v["refs"]) + "</p>"
    return out


def game_block(v):
    """「在遊戲中會怎麼觸發？」；只收錄在網站的項目改為說明遊戲為什麼沒有。"""
    is_scooter = v["category"] == "scooter"
    if v in PLAYABLE:
        return f"""<h2>{ORN}{phr('在遊戲中會怎麼觸發？')}</h2>
      <p>{e(v['game'])}</p>
      <p>以上是遊戲判定，實際執法以政府法規為準。<a href="../../game-rules/">看完整說明</a></p>
      <a class="btn-primary sm" href="../../play/{'?role=scooter' if is_scooter else ''}">{use("i-play")}<span>{'進入機車模式' if is_scooter else '進入城市試試看'}</span></a>"""
    return f"""<h2>{ORN}{phr('這一項未納入 3D 遊戲判定')}</h2>
      <p>{e(v['site_note'])}</p>
      <a class="btn-primary sm" href="../../play/">{use("i-play")}<span>到晴空市練習守法</span></a>"""


def build_violation(v, idx):
    prefix = "../../"
    r = rarity(v)
    a, b = v["fine"]
    money_str = f"{money(a)} 元" if a == b else f"{money(a)}–{money(b)} 元"
    aliases = SEARCH_ALIASES.get(v["slug"], [v["short"]])
    q0 = aliases[0]                              # 最常被搜尋的口語說法，例如「開車滑手機」
    if q0 == v["name"]:
        title = f"{q0}罰多少？罰鍰 {money_str}・{v['article']}｜{SITE_NAME}"
    else:
        title = f"{q0}罰多少？{v['name']}罰鍰 {money_str}・{v['article']}｜{SITE_NAME}"
    answer = f"依道路交通管理處罰條例{v['article']}，{v['name']}處{fine_text(v)}罰鍰。" + (f"{v['extra']}。" if v["extra"] else "")
    desc = f"{q0}罰多少？{answer}{v['summary']}"[:150]
    modified = v.get("reviewed", REVIEWED)
    is_yield = v["slug"] == "pedestrian-yield"
    if is_yield:
        title = "未禮讓行人罰多少？汽車、機車罰鍰與停讓規定｜罰單物語"
        answer = ("未停讓行人的法定罰鍰為新臺幣 1,200 至 6,000 元。依第 44 條第 2 項的一般情形，"
                  "期限內繳納或到案，汽車為 6,000 元，普通重型機車為 1,200 元。機車 1 年內有 2 次以上本項行為則為 6,000 元。")
        desc = f"{q0}罰多少？{answer}"
    path = f"/violations/{v['slug']}/"
    faq = [(f"{q0}罰多少錢？", answer)] + v["faq"]
    if q0 != v["name"]:
        faq.append((f"{v['name']}是什麼？", v["summary"]))
    quick = f"<p>{e(answer)}</p>"
    if is_yield:
        quick = f"""<p>依第 44 條第 2 項，未停讓行人的法定罰鍰是<b>新臺幣 1,200 至 6,000 元</b>。下列為在期限內繳納或到案的一般裁罰基準。</p>
      <dl class="fine-split">
        <div><dt>汽車</dt><dd>6,000 元</dd></div>
        <div><dt>普通重型機車</dt><dd>1,200 元</dd></div>
        <div><dt>機車 1 年內有 2 次以上本項行為</dt><dd>6,000 元</dd></div>
      </dl>
      <p>本項應接受道安講習。若經當場舉發並符合第 63 條等記點條件，依基準表記 3 點。大型重型機車原則上比照小型車。涉及視障者特別規定或肇事致人傷亡，另見第 44 條第 3、4 項。</p>
      <p>查核來源　<a href="https://laws.gov.taipei/Law/File/0000427700#page=89">統一裁罰基準表第 89 頁（PDF）</a> · <a href="{TABLE}">查最新附表</a></p>"""
    else:
        quick += split_table(v)
    if v["slug"] == "following-distance":
        quick += '<p><a href="../../guides/safe-following-distance/#gap-lab">依車種與時速試算安全距離</a> · <a href="../../guides/hsuehshan-tunnel/">雪隧車距與罰鍰</a></p>'
    aka = "".join(f"<span>{e(x)}</span>" for x in aliases)
    detail = ('<p class="ticket-sum">一般情形在期限內繳納或到案，<b>汽車 6,000 元、普通重型機車 1,200 元</b>。'
              '<a href="#qa-h">查看再犯與其他情形</a></p>' if is_yield else
              f'<p class="ticket-aka"><b>也就是常說的</b>{aka}</p>')
    ld = [{
        "@context": "https://schema.org", "@type": "Article", "headline": title.split("｜")[0],
        "alternativeHeadline": f"{q0}罰多少？", "keywords": ", ".join(aliases + [v["name"], v["article"], "罰鍰", "交通罰單"]),
        "description": desc, "inLanguage": "zh-TW", "url": BASE_URL + path, "dateModified": modified,
        "image": BASE_URL + "/assets/img/og.png",
        "author": AUTHOR, "publisher": PUBLISHER, "datePublished": v.get("published", PUBLISHED),
        "mainEntityOfPage": {"@type": "WebPage", "@id": BASE_URL + path},
        "about": {"@type": "Legislation", "name": "道路交通管理處罰條例", "legislationIdentifier": v["article"], "url": law_url(v)},
    }, {
        "@context": "https://schema.org", "@type": "FAQPage", "mainEntity": [
            {"@type": "Question", "name": q, "acceptedAnswer": {"@type": "Answer", "text": ans}} for q, ans in faq],
    }, breadcrumb([("首頁", "/"), ("違規圖鑑", "/violations/"), (v["name"], path)])]
    scen = "\n".join(f'<li><h3>{phr(t)}</h3><p>{e(d)}</p></li>' for t, d in v["scenarios"])
    tips = "\n".join(f"<li>{e(t)}</li>" for t in v["tips"])
    faq_html = "\n".join(f'<details><summary>{e(q)}</summary><p>{e(ans)}</p></details>' for q, ans in faq)
    related = [BY_SLUG[slug] for slug in v.get("related", [])]
    related += [x for x in VIOLATIONS if x["category"] == v["category"] and x is not v and x not in related]
    if len(related) < 3:
        related += [x for x in VIOLATIONS if x not in related and x is not v][: 3 - len(related)]
    rel_html = "".join(card(x, prefix) for x in related[:3])
    st_pick = SECTOOLS_FOR_VIOLATION.get(v["slug"])  # 只在情境真的對得上時推薦（例如酒駕→計程車）
    st_aside = (f'    <aside class="block st-aside" aria-labelledby="st-h"><h2 id="st-h">{ORN}延伸小工具</h2>'
                f'<div class="stgrid one">{st_card(SECTOOLS_BY_ID[st_pick[0]], st_pick[1])}</div></aside>\n' if st_pick else "")
    prev_v = VIOLATIONS[idx - 1]
    next_v = VIOLATIONS[(idx + 1) % len(VIOLATIONS)]
    gl = [g for g in GUIDES if any(v['slug'] in sec[2] for sec in g['sections'])]
    rel_guides = (f'  <section class="vgroup"><h2 class="vgroup-h"><span>相關專題</span></h2><div class="ggrid">{guide_cards(prefix, gl)}</div></section>' if gl else '')
    extra = f'          <div><dt>附加處分</dt><dd>{e(v["extra"])}</dd></div>' if v["extra"] else ""
    body = f"""<body class="site page">
{nav(prefix, 'violations')}
<main class="wrap" id="main">
  {crumbs([("首頁", "../../"), ("違規圖鑑", "../"), (v['name'], None)])}
  <article class="vdetail">
    <header class="ticket r{r}">
      <div class="ticket-in">
        <div class="ticket-l">
          <p class="ticket-cat">{icon(v['category'], 18)}<span>{CATEGORIES[v['category']]}</span><span class="ticket-no">No.{idx+1:02d}</span></p>
          <h1>{phr(q0 + '罰多少？' if is_yield else v['name'])}</h1>
          {stars(r)}
          <p class="ticket-sum">{e(v['summary'])}</p>
          {detail}
        </div>
        <dl class="ticket-r">
          <div><dt>法定罰鍰</dt><dd class="big">{fine_html(v)}<svg class="hanko" viewBox="0 0 64 64" aria-hidden="true" focusable="false"><use href="#seal"/></svg></dd></div>
          <div><dt>法條依據</dt><dd><a href="{law_url(v)}" target="_blank" rel="noopener">道路交通管理處罰條例 {e(v['article'])}</a></dd></div>
{extra}
        </dl>
      </div>
    </header>

    <section class="block quick-answer" aria-labelledby="qa-h">
      <h2 id="qa-h">{ORN}{'汽車與機車各罰多少？' if is_yield else phr(q0) + '罰多少？'}</h2>
      {quick}
      <div class="case-actions"><a class="btn-primary sm" href="../../practice/?case={v['slug']}">練習這個情境　→</a>
        <a class="btn-ghost sm" href="../../calculator/?case={v['slug']}">查罰鍰、記點與檢舉</a></div>
    </section>

    <section class="block">
      <h2>{ORN}常見違規情境</h2>
      <ol class="scen">{scen}</ol>
    </section>

    <section class="block game-block">
      {game_block(v)}{'<p><a href="../../freeway/">開上全台高速公路，練習依路段速限行駛</a></p>' if v["slug"] in ("highway-speed","severe-speeding","following-distance","highway-lane-change") else ""}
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

    <p class="note">罰鍰金額為法定範圍，實際依「違反道路交通管理事件統一裁罰基準」、車種、是否於期限內到案等因素決定。法規可能修正，請以<a href="{law_url(v)}" target="_blank" rel="noopener">全國法規資料庫</a>為準。最後更新：<time datetime="{modified}">{modified}</time></p>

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


def game_head(folder="game"):
    """Import map and styles shared by the pages that run the game."""
    # A new entry URL alone would leave relative imports (including the HUD and car)
    # cached independently. Map their fully resolved local URLs as well.
    three = "https://cdn.jsdelivr.net/npm/three@0.160.0/"
    imports = {"three": three + "build/three.module.js", "three/addons/": three + "examples/jsm/"}
    modules = sorted((Path(ROOT) / "assets/js" / folder).glob("*.js"))
    paths = [f"assets/js/{folder}/{m.name}" for m in modules]
    css = f'<link rel="stylesheet" href="../{asset("assets/css/street.css")}">' if folder == "game" else ""
    if folder == "game":
        paths.extend(["assets/js/violations-data.js", "assets/js/sectools-data.js", "assets/js/rank-data.js"])
    else:
        paths.append("assets/js/game/quality.js")
    for path in paths:
        imports["../" + path] = "../" + asset(path)
    return f"""<script type="importmap">{json.dumps({"imports": imports}, separators=(",", ":"))}</script>
<link rel="modulepreload" href="{three}build/three.module.js" crossorigin>
<link rel="modulepreload" href="../{asset(f"assets/js/{folder}/main.js")}">
<link rel="stylesheet" href="../{asset(f"assets/css/{folder}.css")}">
{css}
"""


def build_ride():
    title = f"星港夜騎・第一人稱重機模擬｜{SITE_NAME}"
    desc = "騎重機穿越晴空市的 4.8 公里夜間高架。觀察後照鏡、切換巡航跟車，依照導航與速限通過五個檢查點。"
    ld = [{
        "@context": "https://schema.org", "@type": "VideoGame", "name": f"{SITE_NAME}：星港夜騎",
        "url": BASE_URL + "/ride/", "description": desc, "inLanguage": "zh-TW",
        "image": BASE_URL + "/assets/img/og-ride.jpg", "gamePlatform": "Web browser",
        "genre": ["Driving", "Simulation", "Educational"], "isAccessibleForFree": True,
        "publisher": PUBLISHER, "author": AUTHOR,
    }, breadcrumb([("首頁", "/"), ("星港夜騎", "/ride/")])]
    body = (Path(ROOT) / "tools/ride.html").read_text(encoding="utf-8")
    write("ride/index.html", head(title=title, desc=desc, path="/ride/", prefix="../", jsonld=ld,
          image="og-ride.jpg", image_alt="騎重機沿晴空高架前往星港碼頭", extra_head=game_head("ride")) + body)


def build_play():
    prefix = "../"
    title = f"開始遊戲｜{SITE_NAME} 3D 開放世界交通違規遊戲"
    desc = "可單機遊玩，也能多人即時連線，在晴空市或真實台北一起出發、查看即時罰單排行。沿國道 5 號穿越雪山隧道，從每 100 公尺的駕駛紀錄練習保持車距與車道。也能開車逛晴空市、收集星星、挑戰連續守法駕駛 500 公尺，或開警車巡邏、騎機車、當行人檢舉違停。"
    ld = [{
        "@context": "https://schema.org", "@type": "VideoGame", "name": SITE_NAME, "alternateName": SITE_EN,
        "url": BASE_URL + "/play/", "description": desc, "inLanguage": "zh-TW", "image": BASE_URL + "/assets/img/og.png",
        "genre": ["Driving", "Open world", "Educational"], "gamePlatform": "Web browser", "playMode": ["SinglePlayer", "MultiPlayer"],
        "applicationCategory": "Game", "operatingSystem": "Any", "isAccessibleForFree": True,
        "offers": {"@type": "Offer", "price": "0", "priceCurrency": "TWD"},
        "publisher": PUBLISHER, "author": AUTHOR, "sameAs": [GITHUB_URL],
    }, breadcrumb([("首頁", "/"), ("開始遊戲", "/play/")])]
    links = "".join(f'<a href="../violations/{v["slug"]}/">{e(v["name"])}</a>' for v in PLAYABLE)
    body = f"""<body class="game">
<div id="app">
  <canvas id="scene" aria-label="3D 遊戲畫面"></canvas>
  <div id="ui"></div>
  <div id="loading" role="status">
    <img src="../assets/img/wordmark.svg" width="488" height="144" alt="罰單物語">
    <p>正在載入晴空市…</p>
    <small><strong class="safety-line">{SAFETY_SLOGAN}</strong>交通教育模擬，實際處罰依政府法規為準。</small>
    <a href="../">回首頁</a>
  </div>
</div>
<noscript><div class="nojs">此遊戲需要啟用 JavaScript 與 WebGL。</div></noscript>
<section class="sr-only">
  <h1>{SITE_NAME}：3D 開放世界交通違規遊戲</h1>
  <p>{e(desc)}</p>
  <h2>遊戲中可觸發的違規</h2>
  <nav>{links}</nav>
</section>
<script type="module">
const loading = document.getElementById("loading");
let online;
window.finesStats?.attempt();
try {{
  if (new URLSearchParams(location.search).get("mode") === "online") {{
    const {{ joinMap }} = await import("../assets/js/game/online.js");
    online = joinMap("../{asset('assets/data/xinyi.json')}");
  }}
  await import("../assets/js/game/main.js");
  loading.remove();
}} catch (error) {{
  window.finesStats?.fail();
  online?.leave();
  console.error(error);
  loading.querySelector("p").textContent = "遊戲載入失敗，請檢查網路連線和瀏覽器的 WebGL 支援。";
  const retry = document.createElement("a");
  retry.href = location.href;
  retry.textContent = "重新載入";
  loading.append(retry);
}}
</script>
</body>
</html>
"""
    write("play/index.html", head(title=title, desc=desc, path="/play/", prefix=prefix, jsonld=ld, extra_head=game_head() + f'<link rel="stylesheet" href="../{asset("assets/css/online.css")}">\n') + body)


def build_taipei():
    prefix = "../"
    title = f"真實台北・信義區 3D 開車模擬｜{SITE_NAME}"
    desc = "坐上駕駛座，在真實的台北信義區街道開車或騎機車。忠孝東路、仁愛路、市府路、信義路與台北 101 都依開放街圖重建，有導航、號誌、機慢車停等區與違規罰單。"
    ld = [{
        "@context": "https://schema.org", "@type": "VideoGame", "name": f"{SITE_NAME}：真實台北・信義區", "url": BASE_URL + "/taipei/",
        "description": desc, "inLanguage": "zh-TW", "image": BASE_URL + "/assets/img/og-taipei.jpg", "genre": ["Driving", "Simulation", "Educational"],
        "gamePlatform": "Web browser", "playMode": "SinglePlayer", "applicationCategory": "Game", "operatingSystem": "Any", "isAccessibleForFree": True,
        "offers": {"@type": "Offer", "price": "0", "priceCurrency": "TWD"}, "publisher": PUBLISHER, "author": AUTHOR,
        "contentLocation": {"@type": "Place", "name": "臺北市信義區", "geo": {"@type": "GeoCoordinates", "latitude": 25.0372, "longitude": 121.5645}},
    }, breadcrumb([("首頁", "/"), ("真實台北", "/taipei/")])]
    data = "../" + asset("assets/data/xinyi.json")
    preload = f'<link rel="preload" as="fetch" crossorigin href="{data}">\n'
    body = f"""<body class="game" data-map="{data}">
<div id="app">
  <canvas id="scene" aria-label="3D 遊戲畫面"></canvas>
  <div id="ui"></div>
  <div id="loading">
    <img src="../assets/img/wordmark.svg" width="488" height="144" alt="罰單物語">
    <h1>真實台北・信義區</h1>
    <strong class="safety-line">{SAFETY_SLOGAN}</strong>
    <p role="status">從市府路出發，台北 101 就在前方。</p>
    <div class="go"><button type="button" data-role="car">開車出發</button><button type="button" data-role="police" class="second">警察巡邏</button><button type="button" data-role="scooter" class="second">騎機車出發</button></div>
    <small class="src">街道與建物資料 © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap 貢獻者</a>（ODbL）。號誌秒數、車流與部分標線為模擬，請勿當作實際導航。</small>
    <a class="home" href="../">回首頁</a>
  </div>
</div>
<noscript><div class="nojs">此遊戲需要啟用 JavaScript 與 WebGL。</div></noscript>
<section class="sr-only">
  <h2>在真實的信義區街道練習守法駕駛</h2>
  <p>{e(desc)}</p>
  <p>導航目的地包含台北 101、臺北市政府、國父紀念館、信義商圈、市府轉運站、臺北大巨蛋、四四南村與世貿中心。</p>
  <nav><a href="../play/">晴空市自由探索</a><a href="../violations/">違規圖鑑</a><a href="../learn/">交通學院</a></nav>
</section>
<script type="module">
const loading = document.getElementById("loading"), status = loading.querySelector("p"), go = loading.querySelector(".go");
const start = async (role) => {{
  const url = new URL(location.href);
  if (role === "scooter" || role === "police") url.searchParams.set("role", role); else url.searchParams.delete("role");
  history.replaceState(null, "", url);
  window.finesStats?.attempt();
  go.hidden = true;
  status.textContent = "正在鋪設信義區的街道…";
  try {{
    await new Promise(done => setTimeout(done, 60)); // let the message paint
    await import("../assets/js/game/main.js");
    // the first frame compiles every shader: keep the cover until it is on screen
    await Promise.race([new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))), new Promise(done => setTimeout(done, 5000))]);
    loading.remove();
  }} catch (error) {{
    window.finesStats?.fail();
    console.error(error);
    status.textContent = "遊戲載入失敗，請檢查網路連線和瀏覽器的 WebGL 支援。";
    const retry = document.createElement("a");
    retry.href = location.href;
    retry.textContent = "重新載入";
    loading.append(retry);
  }}
}};
go.addEventListener("click", ev => {{ const b = ev.target.closest("button"); if (b) start(b.dataset.role); }});
const asked = new URLSearchParams(location.search).get("role");
if (asked) start(asked);
</script>
</body>
</html>
"""
    write("taipei/index.html", head(title=title, desc=desc, path="/taipei/", prefix=prefix, image="og-taipei.jpg", image_alt="坐在駕駛座上沿市府路前進，台北 101 在擋風玻璃前方", jsonld=ld, extra_head=game_head() + preload) + body)


def st_card(s, note=""):
    """SecTools 作品卡：印章字＋名稱＋網址＋一句介紹，另開分頁。"""
    return (f'<a class="stcard c-{s["cat"]}" href="{s["url"]}" target="_blank" rel="noopener">'
            f'<span class="st-seal" aria-hidden="true">{s["seal"]}</span>'
            f'<span class="st-main"><b>{e(s["name"])}</b><small>{s["host"]}</small><span class="st-desc">{e(note or s["desc"])}</span></span>'
            f'<span class="st-go" aria-hidden="true">{use("i-arrow")}</span></a>')


def guide_cards(prefix, items=None):
    out = ""
    for g in (items or GUIDES):
        out += f"""<a class="gcard" href="{prefix}guides/{g['slug']}/"><small>{e(g['kicker'])}</small><h3>{phr(g['short'])}</h3><p>{e(g['desc'][:70])}{'…' if len(g['desc']) > 70 else ''}</p><span class="go">閱讀專題 {use("i-arrow")}</span></a>"""
    return out


def dates_table(rows):
    """新制專題的施行日期對照表。"""
    trs = "".join(f'<tr role="row"><td role="cell">{e(what)}</td><td role="cell" class="art">{e(art)}</td><td role="cell" class="num">{e(day)}</td></tr>' for what, art, day in rows)
    return (f'<section class="block"><h2>{ORN}先看日期</h2><div class="table-wrap"><table class="ftable" role="table"><thead role="rowgroup"><tr role="row">'
            '<th role="columnheader" scope="col">內容</th><th role="columnheader" scope="col">條文</th><th role="columnheader" scope="col">施行日（2026 年）</th></tr></thead>'
            f'<tbody role="rowgroup">{trs}</tbody></table></div></section>')


def guide_chip(guide, slug):
    # For example, a freeway article must not show the ordinary-road fine for unlit headlights.
    label = guide.get("labels", {}).get(slug)
    if not label:
        v = BY_SLUG[slug]
        label = v["short"] + " · " + fine_text(v).replace("新臺幣 ", "NT$ ")
    return f'<a class="chip-v" href="../../violations/{slug}/">{e(label)}</a>'


def build_guides():
    prefix = "../"
    title = f"台灣交通專題｜國道車距試算、雪隧速限、交通新制與檢舉｜{SITE_NAME}"
    desc = "試算高速公路安全距離，查雪山隧道速限和變換車道罰鍰。也能查 2026 年 12 月 31 日交通新制、違規檢舉期限、機車兩段式左轉和行人停讓規定。"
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
        road = g.get("road")
        modified = max(REVIEWED, g.get("published", PUBLISHED))
        secs = dates_table(g["dates"]) if g.get("dates") else ""
        if road:
            secs = distance.calculator(road) + gap_links(p2, g["slug"])
            if road == "freeway":
                secs += distance.examples()
        for h, text, rel in g["sections"]:
            links = "".join(guide_chip(g, r) for r in rel)
            if g["slug"] == "pedestrian-first" and h == "怎樣才算停讓？":
                links = '<a class="chip-v" href="../../violations/pedestrian-yield/">未禮讓行人罰多少？查汽車與機車金額</a>'
            secs += f'<section class="block"><h2>{ORN}{phr(h)}</h2><p>{e(text)}</p>{f"<div class=chips-v>{links}</div>" if links else ""}</section>'
        faq_html = "".join(f'<details><summary>{e(q)}</summary><p>{e(a)}</p></details>' for q, a in g["faq"])
        others = [x for x in GUIDES if x is not g]
        ld2 = [{
            "@context": "https://schema.org", "@type": "Article", "headline": g["title"], "description": g["desc"],
            "inLanguage": "zh-TW", "url": BASE_URL + path, "dateModified": modified, "image": BASE_URL + "/assets/img/og.png",
            "author": AUTHOR, "publisher": PUBLISHER, "datePublished": g.get("published", PUBLISHED),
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
    <section class="block game-block"><h2>{ORN}{phr('開進雪山隧道練習跟車' if road else '到晴空市親身體驗')}</h2><p>{'按 B 繫安全帶，按住 W 或手機油門往頭城。遊戲路段縮短為 300 公尺，停車後可查看三段駕駛紀錄並挑戰隨堂測驗。' if road else '從駕駛、騎士與行人的角度認識道路風險。'}遊戲採簡化判定，實際處罰請以政府法規為準。<a href="../../game-rules/">看完整說明</a></p><a class="btn-primary sm" href="../../play/{g.get("role", "")}">{use("i-play")}<span>開始遊戲</span></a></section>
    <section class="block"><h2>{ORN}常見問題</h2><div class="faq">{faq_html}</div></section>
    <p class="note">本文供交通安全學習參考。{g.get("source", "")}法規可能修正，請以<a href="https://law.moj.gov.tw/LawClass/LawAll.aspx?pcode={LAW_PCODE}" target="_blank" rel="noopener">全國法規資料庫</a>為準。最後更新：<time datetime="{modified}">{modified}</time></p>
  </article>
  <section class="vgroup"><h2 class="vgroup-h"><span>其他專題</span></h2><div class="ggrid">{guide_cards(p2, others)}</div></section>
</main>
{footer(p2)}
</body>
</html>
"""
        write(f"guides/{g['slug']}/index.html", head(title=f"{g['title']}｜{SITE_NAME}", desc=g["desc"], path=path, prefix=p2, jsonld=ld2, og_type="article", extra_head=gap_assets(p2) if road else "") + body2)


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


def build_notices():
    for slug, (name, kicker, intro, sections) in NOTICES.items():
        updated = max(REVIEWED, ONLINE_RELEASE, freeway.PUBLISHED) if slug in ('game-rules', 'privacy') else REVIEWED
        if slug in ('game-rules','privacy'):
            updated = max(updated, MOBILE_RELEASE)
        path = f"/{slug}/"
        related = "".join(f'<a href="../{key}/">{info[0]}</a>' for key, info in NOTICES.items() if key != slug)
        copy = "".join(f'<section><h2>{e(heading)}</h2><p>{text}</p></section>' for heading, text in sections)
        body = f"""<body class="site page">
{nav("../", "")}
<main class="wrap notice-page" id="main">
  {crumbs([("首頁", "../"), (name, None)])}
  <article>
    <header class="page-head"><p class="eyebrow">{kicker}</p><h1>{name}</h1>
      <p class="lead">{e(intro)}</p>
      <small>更新日期 <time datetime="{updated}">{updated}</time></small>
    </header>
    {copy}
  </article>
  <nav class="notice-links" aria-label="相關說明">{related}<a href="../violations/">查違規圖鑑</a></nav>
</main>
{footer("../")}
</body></html>
"""
        write(slug + "/index.html", head(title=f"{name}｜{SITE_NAME}", desc=intro, path=path, prefix="../",
              jsonld=[breadcrumb([("首頁", "/"), (name, path)])]) + body)


def build_sitemap():
    urls = ["/", "/play/", "/taipei/", "/ride/", "/violations/", "/learn/", "/stats/", "/ranking/", "/guides/"] + [f"/violations/{v['slug']}/" for v in VIOLATIONS] + [f"/guides/{g['slug']}/" for g in GUIDES]
    urls += freeway.PATHS + [path for feature in FEATURES for path in feature.PATHS]
    urls += [f"/{slug}/" for slug in NOTICES]
    # Only emit dates for URLs with a recorded substantive update.
    changed = {"/", "/play/", "/guides/", "/game-rules/", "/violations/following-distance/"}
    changed.update(f"/guides/{g['slug']}/" for g in distance.GUIDES)
    stamps = {u: f"<lastmod>{distance.CHECKED}</lastmod>" for u in changed}
    for u in ("/", "/play/", "/privacy/", "/game-rules/"):
        stamps[u] = f"<lastmod>{ONLINE_RELEASE}</lastmod>"
    for u in ["/", "/game-rules/", "/privacy/", "/violations/highway-speed/", "/violations/severe-speeding/", "/violations/following-distance/", "/violations/highway-lane-change/"]:
        stamps[u] = f"<lastmod>{freeway.PUBLISHED}</lastmod>"
    for u in ("/", "/play/", "/ride/", "/taipei/", "/privacy/", "/game-rules/"):
        stamps[u] = f"<lastmod>{MOBILE_RELEASE}</lastmod>"
    for u in freeway.PATHS:
        stamps[u] = f"<lastmod>{freeway.UPDATED}</lastmod>"
    for u in urls:
        if u.startswith(("/violations/", "/freeway/")) or any(u in feature.PATHS for feature in FEATURES):
            stamps[u] = f"<lastmod>{MOBILE_RELEASE}</lastmod>"
    items = "\n".join(f"  <url><loc>{BASE_URL}{u}</loc>{stamps.get(u, '')}</url>" for u in urls)
    write("sitemap.xml", f'<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n{items}\n</urlset>\n')
    write("robots.txt", f"User-agent: *\nAllow: /\n\nSitemap: {BASE_URL}/sitemap.xml\n")
    write(".nojekyll", "")


def build_js_data():
    """只匯出遊戲能觸發的違規，圖鑑總數與「全圖鑑」成就才集得滿。"""
    data = [{
        "slug": v["slug"], "name": v["name"], "short": v["short"], "category": v["category"],
        "categoryName": CATEGORIES[v["category"]], "article": v["article"], "fine": v["fine"],
        "extra": v["extra"], "summary": v["summary"], "rarity": rarity(v),
        "remind": REAL_LIFE[v["slug"]],
    } for v in PLAYABLE]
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
    write("assets/js/rank-data.js",
          "// 由 tools/build.py 依 tools/rank_data.py 產生，請勿手動編輯\nexport const REAL = "
          + json.dumps(rank_data.js(), ensure_ascii=False, indent=1) + ";\n")


# ---------------------------------------------------------------- PNG（只在輸入改變時重畫）

ART_MANIFEST = "tools/art/manifest.json"


class ArtUnavailable(Exception):
    """這台機器缺少重畫圖片需要的套件或字型。"""


def art_digest(draw, inputs):
    """繪圖程式碼＋輸入（字串或檔案路徑）的雜湊。不看輸出檔，因為字型與 Pillow 版本會讓位元組不同。"""
    h = hashlib.sha256(inspect.getsource(draw).encode())
    for item in inputs:
        h.update(b"\0" + (item.read_bytes() if isinstance(item, Path) else str(item).encode()))
    return h.hexdigest()[:16]


def build_art(force=False):
    """依 ART_MANIFEST 判斷要不要重畫 PNG。回傳無法重畫的項目（該重畫但這台機器做不到）。"""
    root = Path(ROOT)
    jobs = [
        ("icons", build_icons, [], ["favicon-48.png", "apple-touch-icon.png", "icon-192.png", "icon-512-maskable.png"]),
        ("og", build_og, [root / "tools/art/og-game.jpg", SITE_NAME, len(VIOLATIONS)], ["og.png"]),
    ]
    path = root / ART_MANIFEST
    done = json.loads(path.read_text(encoding="utf-8")) if path.exists() else {}
    failed = []
    for name, draw, inputs, outputs in jobs:
        digest = art_digest(draw, inputs)
        if not force and done.get(name) == digest and all((root / "assets/img" / f).exists() for f in outputs):
            continue
        try:
            draw()
        except (ImportError, ArtUnavailable) as err:
            failed.append(f"{'、'.join(outputs)}（{err}）")
            continue
        done[name] = digest
        print("重畫 " + "、".join(outputs))
    write(ART_MANIFEST, json.dumps(done, indent=2, sort_keys=True) + "\n")
    return failed


def build_readme():
    """README 的違規數量：<!-- n:site -->34<!-- /n -->（網站收錄）、<!-- n:game -->（遊戲可觸發）。"""
    counts = {"site": len(VIOLATIONS), "game": len(PLAYABLE)}
    text = (Path(ROOT) / "README.md").read_text(encoding="utf-8")
    write("README.md", re.sub(r"(<!-- n:(\w+) -->)\d+(<!-- /n -->)", lambda m: f"{m[1]}{counts[m[2]]}{m[3]}", text))


def build_og():
    """1200×630 分享圖：遊戲實際畫面（tools/art/og-game.jpg）＋左側白色漸層上的標題、印章與號誌色條。"""
    from PIL import Image, ImageDraw, ImageFont
    W, H = 1200, 630
    S = 2
    w, h = W * S, H * S
    bg = Image.open(os.path.join(ROOT, "tools/art/og-game.jpg")).convert("RGB").resize((w, h), Image.LANCZOS)
    img = Image.new("RGBA", (w, h), (243, 247, 252, 255))
    img.paste(bg, (230 * S, 0))              # 遊戲畫面往右移，車子不被左側標題區蓋住
    # 左側白色漸層，讓標題壓得住
    fade = Image.new("RGBA", (w, h), (243, 247, 252, 0))
    fm = Image.new("L", (w, 1))
    for x in range(w):
        t = x / S
        a = 1.0 if t < 500 else max(0.0, 1 - (t - 500) / 240)
        fm.putpixel((x, 0), int(240 * a))
    fade.putalpha(fm.resize((w, h)))
    img = Image.alpha_composite(img, fade)
    d = ImageDraw.Draw(img)
    font_path = "/System/Library/Fonts/STHeiti Medium.ttc"
    try:
        f_big = ImageFont.truetype(font_path, 136 * S)
        f_mid = ImageFont.truetype(font_path, 36 * S)
        f_en = ImageFont.truetype(font_path, 24 * S)
        f_seal = ImageFont.truetype(font_path, 54 * S)
    except OSError:                          # 預設字型沒有中文，畫出來會是缺字方框
        raise ArtUnavailable(f"找不到中文字型 {font_path}") from None
    # 號誌三色條
    for k, col in enumerate(((232, 52, 58), (255, 194, 26), (18, 161, 80))):
        d.rounded_rectangle(((80 + k * 46) * S, 92 * S, (116 + k * 46) * S, 104 * S), radius=6 * S, fill=col)
    ex = 82 * S
    for ch in "FINES · OPEN WORLD TRAFFIC":
        if ch == " ":
            ex += 11 * S
            continue
        if ch == "·":
            d.ellipse((ex, 146 * S, ex + 5 * S, 151 * S), fill=(232, 52, 58))
            ex += 10 * S
            continue
        d.text((ex, 138 * S), ch, font=f_en, fill=(27, 95, 214))
        ex += d.textlength(ch, font=f_en) + 5 * S
    tx, ty = 76, 178
    d.text((tx * S, ty * S), SITE_NAME, font=f_big, fill=(20, 33, 61))
    tb = d.textbbox((tx * S, ty * S), SITE_NAME, font=f_big)
    d.rounded_rectangle((tx * S, tb[3] + 14 * S, (tx + 150) * S, tb[3] + 26 * S), radius=6 * S, fill=(255, 194, 26))
    d.text((82 * S, 418 * S), "違規就有警察出現的 3D 開放世界", font=f_mid, fill=(20, 33, 61), anchor="lm")
    d.text((82 * S, 470 * S), f"＋ {len(VIOLATIONS)} 種台灣交通罰單圖鑑，免費即玩", font=f_mid, fill=(68, 82, 107), anchor="lm")
    # 印章
    seal = Image.new("RGBA", (w, h), (232, 52, 58, 0))
    sd = ImageDraw.Draw(seal)
    ss = 92 * S
    sx, sy = tb[2] + 26 * S, (tb[1] + tb[3]) / 2 - ss / 2
    sd.rounded_rectangle((sx, sy, sx + ss, sy + ss), radius=20 * S, fill=(232, 52, 58, 240))
    sd.rounded_rectangle((sx + 8 * S, sy + 8 * S, sx + ss - 8 * S, sy + ss - 8 * S), radius=14 * S, outline=(255, 255, 255, 255), width=3 * S)
    sd.text((sx + ss / 2, sy + ss / 2 + 2 * S), "罰", font=f_seal, fill=(255, 255, 255, 255), anchor="mm")
    seal = seal.rotate(-10, resample=Image.BICUBIC, center=(sx + ss / 2, sy + ss / 2))
    img = Image.alpha_composite(img, seal)
    os.makedirs(os.path.join(ROOT, "assets/img"), exist_ok=True)
    img.convert("RGB").resize((W, H), Image.LANCZOS).save(os.path.join(ROOT, "assets/img/og.png"), optimize=True)


def build_favicon():
    # 朱紅印章「罰」：以幾何筆畫繪製（不依賴使用者字型）
    write("assets/img/favicon.svg", """<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect x="2" y="2" width="60" height="60" rx="13" fill="#E8343A"/><rect x="6.5" y="6.5" width="51" height="51" rx="9" fill="none" stroke="#FFFFFF" stroke-width="2"/><g fill="none" stroke="#FFFFFF" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"><rect x="15" y="12" width="34" height="9.5" rx="1.5"/><path d="M26.3 12v9.5M37.7 12v9.5M20.5 26h6M14.5 31h18M17 36h12.5M17 41h12.5"/><rect x="17" y="45.5" width="12.5" height="7" rx="1"/><path d="M39.5 29v14M48 26v23.5q0 3-3 3h-2.5"/></g></svg>
""")


def build_icons():
    """PNG 圖示（Google 搜尋結果 favicon 48px、iOS 主畫面 180px、PWA 192/512px）。
    以與 favicon.svg 相同的幾何筆畫繪製「罰」字印章。"""
    from PIL import Image, ImageDraw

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
        d.rounded_rectangle(R(2, 2, 60, 60), radius=13 * u, fill="#E8343A")
        d.rounded_rectangle(R(6.5, 6.5, 51, 51), radius=9 * u, outline="#FFFFFF", width=max(1, round(2 * u)))
        w = max(1, round(3.4 * u))
        col = "#FFFFFF"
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
    seal(180, pad=0.08, bg=(243, 247, 252, 255)).convert("RGB").save(os.path.join(out, "apple-touch-icon.png"), optimize=True)
    seal(192).save(os.path.join(out, "icon-192.png"), optimize=True)
    seal(512, pad=0.1, bg=(243, 247, 252, 255)).save(os.path.join(out, "icon-512-maskable.png"), optimize=True)


def build_webmanifest():
    manifest = {
        "name": f"{SITE_NAME} {SITE_EN}", "short_name": SITE_NAME, "lang": "zh-Hant-TW",
        "description": "3D 開放世界交通違規遊戲 × 台灣罰單圖鑑與交通知識",
        "start_url": "/", "scope": "/", "display": "standalone",
        "background_color": "#F3F7FC", "theme_color": "#F3F7FC",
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
        "inLanguage": "zh-TW", "url": BASE_URL + path, "dateModified": REVIEWED, "image": BASE_URL + "/assets/img/og.png",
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
    <div class="l-head"><small>CHAPTER 04</small><h2>罰多少？快問快答</h2><p>從 {len(PLAYABLE)} 種違規隨機出 6 題，猜猜看法定罰鍰是多少。</p></div>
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
  <p class="note">本頁為交通安全教育整理，不構成法律意見。罰鍰與程序依《道路交通管理處罰條例》及「違反道路交通管理事件統一裁罰基準及處理細則」，法規可能修正，請以<a href="https://law.moj.gov.tw/LawClass/LawAll.aspx?pcode={LAW_PCODE}" target="_blank" rel="noopener">全國法規資料庫</a>為準。最後更新：<time datetime="{REVIEWED}">{REVIEWED}</time></p>
  </div>
</main>
{footer(prefix)}
<script type="importmap">{{"imports":{{"../assets/js/violations-data.js":"../{asset('assets/js/violations-data.js')}"}}}}</script>
<script type="module" src="../{asset('assets/js/learn.js')}"></script>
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
    anchor = c["id"] if c["id"] != c["section"] else c["id"] + "-chart"
    return f"""<figure class="chart" id="{anchor}" data-chart="{c['id']}">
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
  <section class="block game-block">
    <h2>{ORN}白天、夜晚、雨天各有哪些陷阱？</h2>
    <p>把 40 萬件傷亡事故依時段和天氣重新排名，再和你在遊戲裡收到的罰單比一比。</p>
    <a class="btn-primary sm" href="../ranking/">{use("i-rank")}<span>看排行榜</span></a>
  </section>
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


def rank_card(kind, name, sub, body, cls=""):
    icons = {"day": "i-sun", "night": "i-moon", "rain": "i-rain"}
    return f'''<article class="rk-card rk-{kind}{cls}"><header><span class="rk-ico" aria-hidden="true">{use(icons[kind])}</span><h3>{name}</h3><p>{sub}</p></header>
{body}</article>'''


def rank_rows(rows):
    """rows: (名稱, 數值文字, 補充, 長條比例 0–1, 連結)"""
    out = ""
    for name, value, note, width, slug in rows:
        label = f'<a href="../violations/{slug}/">{e(name)}</a>' if slug else e(name)
        out += f'<li><b>{label}</b><span class="rk-n">{value}<small>{note}</small></span><i style="--w:{width * 100:.1f}%"></i></li>'
    return f'<ol class="rk-list">{out}</ol>'


def build_ranking():
    R = rank_data
    prefix, path = "../", "/ranking/"
    names = {k: n for k, n, _ in R.CONDITIONS}
    pct = lambda v, d=1: f"{v * 100:.{d}f}%"
    real = ""
    for k, name, span in R.CONDITIONS:
        rows = R.top(k)
        lead = rows[0]["n"]
        base = "夜晚" if k == "day" else "白天"
        more = "".join(f'<li><b>{f"""<a href="../violations/{r["slug"]}/">{e(r["name"])}</a>""" if r["slug"] else e(r["name"])}</b><span>占 {pct(r["share"])}，{base} {pct(r["base"])}</span><em>{r["times"]:.1f} 倍</em></li>' for r in R.stands_out(k))
        body = rank_rows([(r["name"], f'{r["n"]:,} 件', pct(r["share"]), r["n"] / lead, r["slug"]) for r in rows])
        body += f'<div class="rk-more"><h4>占比比{base}高最多的原因</h4><ul>{more}</ul></div>'
        real += rank_card(k, name, f"{span}<br>共 {R.cases(k):,} 件傷亡事故", body)
    tickets = rank_rows([(n, f"{v:,} 件", "", v / R.TICKETS[0][1], slug) for n, v, slug in R.TICKETS])
    game = "".join(rank_card(k, name, {"day": "遊戲裡的白天", "night": "遊戲裡的黃昏與夜晚", "rain": "遊戲裡的雨天"}[k], f'<div class="rk-mine" data-when="{k}"><p class="rk-none">正在讀取紀錄…</p></div>') for k, name, _ in R.CONDITIONS)
    drunk = next(r for r in R.stands_out("night") if r["slug"] == "drunk-driving")
    walk = next(r for r in R.stands_out("rain") if r["slug"] == "pedestrian-yield")
    fatal = {k: R.fatal_per_1000(k) for k in names}
    tiles = "".join(f'<li class="s-tile{" hot" if hot else ""}"><small>{a}</small><b>{b}<em>{c}</em></b><span>{d}</span></li>' for hot, a, b, c, d in [
        (True, "三種情況的共同第一名", "未保持", "安全距離", f'白天 {pct(R.top("day")[0]["share"])}、夜晚 {pct(R.top("night")[0]["share"])}、雨天 {pct(R.top("rain")[0]["share"])}'),
        (False, "夜晚：酒後駕駛的占比", f'{drunk["times"]:.1f}', "倍", f'占夜晚事故 {pct(drunk["share"])}，白天是 {pct(drunk["base"])}'),
        (False, "雨天：沒停讓行人的占比", f'{walk["times"]:.1f}', "倍", f'占雨天事故 {pct(walk["share"])}，白天是 {pct(walk["base"])}'),
        (False, "夜晚每千件事故的死亡事故", f'{fatal["night"]:.1f}', "件", f'白天 {fatal["day"]:.1f} 件、雨天 {fatal["rain"]:.1f} 件（24 小時內死亡）'),
    ])
    faq = [
        ("白天、夜晚、雨天最常見的肇事原因是什麼？",
         f"依警政署 {R.YEAR} 年傷亡事故資料，三種情況的前三名相同：未保持行車安全距離、恍神或分心駕駛、有號誌路口轉彎車未讓直行車。差別在占比：夜晚的酒後駕駛占比是白天的 {drunk['times']:.1f} 倍，雨天沒停讓行人的占比是白天的 {walk['times']:.1f} 倍。"),
        ("這是最常被開罰單的排行嗎？",
         "上面依日夜雨天分的是「肇事原因」排行，不是罰單數。目前找到的官方罰單統計沒有依時段或天氣公布，所以罰單只列全年排行。"),
        ("遊戲排行會和其他玩家比較嗎？",
         "不會。遊戲紀錄只存在你這台裝置的瀏覽器裡，沒有上傳，所以排的是你自己的紀錄。清除紀錄或換瀏覽器就會重新開始。"),
    ]
    faq_html = "".join(f"<details><summary>{e(q)}</summary><p>{e(a)}</p></details>" for q, a in faq)
    skip = "、".join(f"{names[k]} {pct(R.skipped(k))}" for k in names)
    ld = [{
        "@context": "https://schema.org", "@type": "Article", "headline": R.TITLE, "description": R.DESC, "inLanguage": "zh-TW",
        "url": BASE_URL + path, "datePublished": R.UPDATED, "dateModified": R.UPDATED, "image": BASE_URL + "/assets/img/og.png",
        "author": AUTHOR, "publisher": PUBLISHER, "mainEntityOfPage": {"@type": "WebPage", "@id": BASE_URL + path},
    }, {
        "@context": "https://schema.org", "@type": "Dataset", "name": R.TITLE, "description": R.DESC, "url": BASE_URL + path, "inLanguage": "zh-TW",
        "isAccessibleForFree": True, "license": "https://data.gov.tw/license", "temporalCoverage": str(R.YEAR),
        "spatialCoverage": {"@type": "Place", "name": "臺灣"}, "creator": {"@type": "GovernmentOrganization", "name": R.SOURCE["org"], "url": R.SOURCE["url"]},
        "isBasedOn": R.SOURCE["url"], "variableMeasured": "主要肇事原因件數",
    }, {
        "@context": "https://schema.org", "@type": "FAQPage",
        "mainEntity": [{"@type": "Question", "name": q, "acceptedAnswer": {"@type": "Answer", "text": a}} for q, a in faq],
    }, breadcrumb([("首頁", "/"), ("排行榜", path)])]
    body = f"""<body class="site page stats ranking">
{nav(prefix, 'ranking')}
<main class="wrap" id="main">
  {crumbs([("首頁", "../"), ("排行榜", None)])}
  <header class="page-head">
    <p class="eyebrow">DAY · NIGHT · RAIN</p>
    <h1>{phr("白天、夜晚、雨天，台灣人最常栽在哪？")}</h1>
    <p class="lead">把 {R.YEAR} 年 {R.CASES:,} 件傷亡事故依時段和天氣重新排名，再和你在遊戲裡收到的罰單比一比。</p>
    <nav class="chips" aria-label="章節"><a href="#real">真實事件</a><a href="#tickets">全年罰單</a><a href="#game">你的遊戲紀錄</a><a href="#method">資料說明</a><a href="../play/?mode=online#rank">連線看即時罰單榜 ↗</a></nav>
  </header>
  <ul class="s-tiles" aria-label="重點數字">{tiles}</ul>
  <section class="s-sec" id="real">
    <h2>{ORN}{phr("真實事件：哪些原因最常釀成事故")}</h2>
    <p class="s-lead">排的是警方研判的主要肇因，不是罰單數。前幾名三種情況差不多，真正的差別在每張卡片下方：那些原因到了夜晚或雨天，占比會明顯變高。</p>
    <div class="rk-grid">{real}</div>
  </section>
  <section class="s-sec" id="tickets">
    <h2>{ORN}{phr("真實事件：全年最常被開的罰單")}</h2>
    <p class="s-lead">{R.YEAR} 年警察機關舉發件數。我們沒有找到依時段或天氣公布的官方罰單數，所以只列全年排行。<a href="../stats/">看歷年趨勢</a></p>
    <article class="rk-card rk-wide">{tickets}</article>
  </section>
  <section class="s-sec" id="game">
    <h2>{ORN}{phr("遊戲事件：你自己的排行")}</h2>
    <p class="s-lead" id="mine-sum">這裡使用本機存檔，與多人連線期間的金額榜分開計算。</p>
    <div class="rk-grid">{game}</div>
    <p class="center more"><a class="btn-primary sm" href="../play/">{use("i-play")}<span>去晴空市開車</span></a></p>
  </section>
  <section class="s-sec s-method block" id="method">
    <h2>{ORN}資料怎麼來的</h2>
    <ul>
      <li>來源：<a href="{e(R.SOURCE['url'])}" target="_blank" rel="noopener">{e(R.SOURCE['name'])}</a>，政府資料開放平臺，逐案的 A1（24 小時內死亡）與 A2（受傷或超過 24 小時死亡）事故。一件事故有多位當事人時只算一次。</li>
      <li>雨天是天候記錄為「雨」的事故，不分日夜；其餘依發生時間分成白天（06:00–17:59）與夜晚（18:00–05:59），三類不重疊。</li>
      <li>原因是警方登記的「肇因研判子類別－主要」，屬於初步研判，不等於最後的責任認定。名稱過長的有縮短。</li>
      <li>「其他不當駕車行為」「尚未發現肇事因素」等看不出是什麼行為的分類不列入排名，占比：{skip}。百分比的分母仍是該情況的全部事故。</li>
      <li>「幾倍」比的是占比，不是發生機率：沒有各時段的車流量，不能推論夜晚或雨天開車的風險是幾倍。件數少於 500 件的原因不列入比較。</li>
      <li>全年罰單件數取自內政部通報，出處見<a href="../stats/#method">交通數據</a>頁。</li>
    </ul>
  </section>
  <section class="s-sec block"><h2>{ORN}常見問題</h2><div class="faq">{faq_html}</div></section>
  <p class="note">依政府資料開放授權條款使用，排名由罰單物語整理。最後更新：<time datetime="{R.UPDATED}">{R.UPDATED}</time></p>
</main>
{footer(prefix)}
<script type="importmap">{{"imports":{{"../assets/js/violations-data.js":"../{asset('assets/js/violations-data.js')}","../assets/js/game/conditions.js":"../{asset('assets/js/game/conditions.js')}"}}}}</script>
<script type="module" src="../{asset('assets/js/ranking.js')}"></script>
</body>
</html>
"""
    write("ranking/index.html", head(title=f"{R.TITLE}｜{SITE_NAME}", desc=R.DESC, path=path, prefix=prefix, jsonld=ld, og_type="article") + body)




if __name__ == "__main__":
    build_js_data()
    build_home()
    build_index()
    for i, v in enumerate(VIOLATIONS):
        build_violation(v, i)
    build_play()
    build_taipei()
    build_ride()
    freeway.build(head,nav,footer,write,asset,crumbs,breadcrumb,BASE_URL)
    for feature in FEATURES:
        feature.build(head=head,nav=nav,footer=footer,write=write,asset=asset,base=BASE_URL)
    build_guides()
    build_learn()
    build_stats()
    build_ranking()
    build_404()
    build_notices()
    build_sitemap()
    build_favicon()
    build_webmanifest()
    build_readme()
    missing = build_art(force="--force-art" in sys.argv[1:])
    print(f"built {len(VIOLATIONS)} violation pages（遊戲可觸發 {len(PLAYABLE)} 種）")
    if missing:
        sys.exit("以下圖片的輸入已改變，但這台機器無法重畫，請在有 Pillow 與中文字型的 macOS 上重跑並一起提交：\n  " + "\n  ".join(missing))
