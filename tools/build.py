# -*- coding: utf-8 -*-
"""罰單物語 靜態網站產生器。

用法：python3 tools/build.py
產生：index.html、play/、violations/、各違規獨立頁、sitemap.xml、robots.txt、404.html、
      assets/js/violations-data.js、assets/img/og.png
"""
import datetime
import html
import json
import os
import sys

sys.path.insert(0, os.path.dirname(__file__))
from violations_data import VIOLATIONS, CATEGORIES, LAW_PCODE, rarity  # noqa: E402
from guides_data import GUIDES  # noqa: E402
BY_SLUG = {v['slug']: v for v in VIOLATIONS}

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
BASE_URL = "https://fines.sectools.tw"
SITE_NAME = "罰單物語"
SITE_EN = "FINES"
TODAY = datetime.date.today().isoformat()
YEAR = datetime.date.today().year

e = html.escape


def money(n):
    return f"{n:,}"


def fine_text(v):
    a, b = v["fine"]
    return f"新臺幣 {money(a)} 元" if a == b else f"新臺幣 {money(a)}–{money(b)} 元"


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
    return '<span class="stars" aria-label="%d 星">%s</span>' % (n, "★" * n)


def head(*, title, desc, path, prefix, jsonld=None, extra_head="", robots="index,follow", og_type="website"):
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
<meta name="theme-color" content="#141a33">
<meta property="og:type" content="{og_type}">
<meta property="og:site_name" content="{SITE_NAME}">
<meta property="og:locale" content="zh_TW">
<meta property="og:title" content="{e(title)}">
<meta property="og:description" content="{e(desc)}">
<meta property="og:url" content="{url}">
<meta property="og:image" content="{BASE_URL}/assets/img/og.png">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="{e(title)}">
<meta name="twitter:description" content="{e(desc)}">
<meta name="twitter:image" content="{BASE_URL}/assets/img/og.png">
<link rel="icon" href="{prefix}assets/img/favicon.svg" type="image/svg+xml">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Noto+Sans+TC:wght@400;500;700;900&family=Noto+Serif+TC:wght@600;700;900&family=Cinzel:wght@600;700&display=swap" rel="stylesheet">
<link rel="stylesheet" href="{prefix}assets/css/site.css">
{ld}{extra_head}</head>
"""


def nav(prefix, active=""):
    def a(href, label, key, short):
        cls = ' class="on"' if key == active else ""
        return f'<a href="{prefix}{href}"{cls}><span class="nl">{label}</span><span class="ns" aria-hidden="true">{short}</span></a>'
    return f"""<header class="topbar">
  <a class="brand" href="{prefix}./" aria-label="{SITE_NAME} 首頁">
    <span class="brand-mark" aria-hidden="true">◆</span>
    <span class="brand-zh">{SITE_NAME}</span><span class="brand-en">{SITE_EN}</span>
  </a>
  <nav class="nav">
    {a('violations/', '違規圖鑑', 'violations', '圖鑑')}
    {a('learn/', '交通學院', 'learn', '學院')}
    {a('guides/', '專題', 'guides', '專題')}
    {a('play/', '開始遊戲', 'play', '開玩')}
  </nav>
</header>"""


def footer(prefix):
    return f"""<footer class="foot">
  <div class="foot-orn" aria-hidden="true">◇ ─── ◆ ─── ◇</div>
  <p>本站內容依《道路交通管理處罰條例》整理，僅供交通安全教育與遊戲參考，不構成法律意見。
  罰鍰為法定範圍，實際金額以<a href="https://law.moj.gov.tw/LawClass/LawAll.aspx?pcode={LAW_PCODE}" rel="noopener" target="_blank">全國法規資料庫</a>最新條文與各地裁罰基準為準。</p>
  <p class="foot-links"><a href="{prefix}./">首頁</a> · <a href="{prefix}violations/">違規圖鑑</a> · <a href="{prefix}learn/">交通學院</a> · <a href="{prefix}guides/">專題</a> · <a href="{prefix}play/">開始遊戲</a></p>
  <p class="foot-copy">© {YEAR} {SITE_NAME} {SITE_EN}</p>
</footer>"""


def card(v, prefix):
    r = rarity(v)
    return f"""<a class="vcard r{r}" href="{prefix}violations/{v['slug']}/">
  <div class="vcard-top">{icon(v['category'])}<span class="vcard-cat">{CATEGORIES[v['category']]}</span>{stars(r)}</div>
  <h3>{e(v['name'])}</h3>
  <p class="vcard-fine">{fine_text(v)}</p>
  <p class="vcard-art">{e(v['article'])}</p>
</a>"""


# ---------------------------------------------------------------- pages

def build_home():
    prefix = ""
    desc = "罰單物語是一款 3D 開放世界駕駛遊戲：在城市裡只要違反台灣交通法規，警察就會出現開罰單。同時收錄闖紅燈、超速、未禮讓行人等違規的法條、罰鍰與情境解說。"
    title = f"{SITE_NAME}｜3D 開放世界交通違規遊戲 × 台灣罰單圖鑑"
    ld = [{
        "@context": "https://schema.org", "@type": "WebSite", "name": SITE_NAME, "alternateName": SITE_EN,
        "url": BASE_URL + "/", "inLanguage": "zh-TW", "description": desc,
    }, {
        "@context": "https://schema.org", "@type": "VideoGame", "name": SITE_NAME, "url": BASE_URL + "/play/",
        "genre": ["Driving", "Open world", "Educational"], "gamePlatform": "Web browser",
        "applicationCategory": "Game", "operatingSystem": "Any", "inLanguage": "zh-TW",
        "description": desc, "image": BASE_URL + "/assets/img/og.png",
        "offers": {"@type": "Offer", "price": "0", "priceCurrency": "TWD"},
    }]
    top = sorted(VIOLATIONS, key=lambda v: -v["fine"][1])[:6]
    cards = "\n".join(card(v, prefix) for v in top)
    feats = [
        ("開放世界城市", "紅綠燈、斑馬線、學區、單行道、夜市、環城快速公路，一座會呼吸的城市。"),
        ("違規即時偵測", f"{len(VIOLATIONS)} 種真實台灣交通違規，越線、闖燈、手持手機，一個都逃不掉。"),
        ("警車追緝", "鳴笛閃燈的警車會追上你。乖乖靠邊，或是……試試看逃跑的下場。"),
        ("罰單圖鑑", "每張罰單都是一張收藏卡，三星到五星，收集全部違規解鎖完整圖鑑。"),
    ]
    feat_html = "\n".join(f'<li><span class="f-no">0{i+1}</span><h3>{t}</h3><p>{d}</p></li>' for i, (t, d) in enumerate(feats))
    body = f"""<body class="home">
{nav(prefix)}
<main>
<section class="hero">
  <div class="sky" aria-hidden="true">
    <div class="sun"></div><div class="cloud c1"></div><div class="cloud c2"></div><div class="cloud c3"></div>
    <svg class="skyline" viewBox="0 0 1200 260" preserveAspectRatio="none"><path d="M0 260V170h60v-40h50v60h40V90h70v80h30v-50h60v70h50V60h80v110h40v-70h60v80h50v-40h70V70h60v100h40v-60h70v70h50v-90h70v110h40v-50h60v60h30v100z"/></svg>
    <div class="road"><div class="lane"></div></div>
    <div class="beacon" aria-hidden="true"><i class="red"></i><i class="blue"></i></div>
  </div>
  <div class="hero-inner">
    <p class="eyebrow">OPEN WORLD · TAIWAN TRAFFIC LAW</p>
    <h1 class="title"><span class="title-zh">{SITE_NAME}</span><span class="title-en">{SITE_EN}</span></h1>
    <p class="lead">一座守法就平安、違規就有警察的城市。<br>開著車在開放世界裡探索、收集罰單——然後順便搞懂台灣交通法規。</p>
    <div class="cta">
      <a class="btn-primary" href="play/"><span>開始遊戲</span></a>
      <a class="btn-ghost" href="learn/">交通學院</a>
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
  <div class="sec-head"><span class="sec-orn">◆</span><h2>遊戲特色</h2><p>FEATURES</p></div>
  <ul class="feats">{feat_html}</ul>
</section>

<section class="band">
  <div class="sec-head"><span class="sec-orn">◆</span><h2>交通學院</h2><p>ACADEMY</p></div>
  <div class="academy">
    <div>
      <h3>三分鐘看懂一張罰單</h3>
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
  <div class="sec-head"><span class="sec-orn">◆</span><h2>高額罰單排行</h2><p>MOST EXPENSIVE</p></div>
  <div class="vgrid">{cards}</div>
  <p class="center"><a class="btn-ghost" href="violations/">查看全部 {len(VIOLATIONS)} 種違規</a></p>
</section>

<section class="band">
  <div class="sec-head"><span class="sec-orn">◆</span><h2>交通專題</h2><p>GUIDES</p></div>
  <div class="ggrid">{guide_cards('')}</div>
</section>

<section class="band howto">
  <div class="sec-head"><span class="sec-orn">◆</span><h2>操作方式</h2><p>CONTROLS</p></div>
  <dl class="keys">
    <div><dt>W A S D / 方向鍵</dt><dd>油門、煞車、轉向</dd></div>
    <div><dt>Space</dt><dd>手煞車（小心危險駕駛）</dd></div>
    <div><dt>Q / E</dt><dd>左 / 右方向燈</dd></div>
    <div><dt>B</dt><dd>繫上安全帶</dd></div>
    <div><dt>P</dt><dd>拿起 / 放下手機</dd></div>
    <div><dt>C</dt><dd>切換視角</dd></div>
    <div><dt>Tab</dt><dd>罰單圖鑑</dd></div>
  </dl>
</section>
</main>
{footer(prefix)}
</body>
</html>
"""
    write("index.html", head(title=title, desc=desc, path="/", prefix=prefix, jsonld=ld) + body)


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
        f'<tr><td><a href="{v["slug"]}/">{e(v["name"])}</a></td><td>{e(v["article"])}</td><td class="num">{fine_text(v).replace("新臺幣 ", "")}</td></tr>'
        for v in VIOLATIONS)
    ld = [{
        "@context": "https://schema.org", "@type": "CollectionPage", "name": title, "url": BASE_URL + "/violations/",
        "description": desc, "inLanguage": "zh-TW",
        "mainEntity": {"@type": "ItemList", "itemListElement": [
            {"@type": "ListItem", "position": i + 1, "url": f"{BASE_URL}/violations/{v['slug']}/", "name": v["name"]}
            for i, v in enumerate(VIOLATIONS)]},
    }, breadcrumb([("首頁", "/"), ("違規圖鑑", "/violations/")])]
    chips = "".join(f'<a href="#{k}">{icon(k, 16)}{l}</a>' for k, l in CATEGORIES.items())
    body = f"""<body class="page">
{nav(prefix, 'violations')}
<main class="wrap">
  <nav class="crumbs" aria-label="麵包屑"><a href="../">首頁</a><span>›</span><span>違規圖鑑</span></nav>
  <header class="page-head">
    <p class="eyebrow">VIOLATION CODEX</p>
    <h1>台灣交通違規罰單圖鑑</h1>
    <p class="lead">{e(desc)}</p>
    <div class="chips">{chips}</div>
  </header>
  {groups}
  <section class="vgroup">
    <h2 class="vgroup-h"><span>罰鍰速查表</span></h2>
    <div class="table-wrap"><table class="ftable"><thead><tr><th>違規項目</th><th>法條</th><th>罰鍰（新臺幣）</th></tr></thead><tbody>{rows}</tbody></table></div>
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
    title = f"{v['name']}罰多少？罰鍰 {money_str}・{v['article']}情境解說｜{SITE_NAME}"
    desc = f"{v['name']}依道路交通管理處罰條例{v['article']}，處{fine_text(v)}罰鍰。{v['summary']}"[:155]
    path = f"/violations/{v['slug']}/"
    faq = v["faq"] + [(f"{v['name']}罰多少錢？", f"依道路交通管理處罰條例{v['article']}，處{fine_text(v)}罰鍰。" + (f"另{v['extra']}。" if v["extra"] else ""))]
    ld = [{
        "@context": "https://schema.org", "@type": "Article", "headline": f"{v['name']}罰多少？法條、罰鍰與情境解說",
        "description": desc, "inLanguage": "zh-TW", "url": BASE_URL + path, "dateModified": TODAY,
        "image": BASE_URL + "/assets/img/og.png",
        "author": {"@type": "Organization", "name": SITE_NAME}, "publisher": {"@type": "Organization", "name": SITE_NAME},
        "about": {"@type": "Legislation", "name": "道路交通管理處罰條例", "legislationIdentifier": v["article"], "url": law_url(v)},
    }, {
        "@context": "https://schema.org", "@type": "FAQPage", "mainEntity": [
            {"@type": "Question", "name": q, "acceptedAnswer": {"@type": "Answer", "text": ans}} for q, ans in faq],
    }, breadcrumb([("首頁", "/"), ("違規圖鑑", "/violations/"), (v["name"], path)])]
    scen = "\n".join(f'<li><h3>{e(t)}</h3><p>{e(d)}</p></li>' for t, d in v["scenarios"])
    tips = "\n".join(f"<li>{e(t)}</li>" for t in v["tips"])
    faq_html = "\n".join(f'<details><summary>{e(q)}</summary><p>{e(ans)}</p></details>' for q, ans in faq)
    related = [x for x in VIOLATIONS if x["category"] == v["category"] and x is not v]
    if len(related) < 3:
        related += [x for x in VIOLATIONS if x not in related and x is not v][: 3 - len(related)]
    rel_html = "".join(card(x, prefix) for x in related[:3])
    prev_v = VIOLATIONS[idx - 1]
    next_v = VIOLATIONS[(idx + 1) % len(VIOLATIONS)]
    gl = [g for g in GUIDES if any(v['slug'] in sec[2] for sec in g['sections'])]
    rel_guides = (f'<section class="vgroup"><h2 class="vgroup-h"><span>相關專題</span></h2><div class="ggrid">{guide_cards(prefix, gl)}</div></section>' if gl else '')
    extra = f'<div><dt>附加處分</dt><dd>{e(v["extra"])}</dd></div>' if v["extra"] else ""
    body = f"""<body class="page">
{nav(prefix, 'violations')}
<main class="wrap">
  <nav class="crumbs" aria-label="麵包屑"><a href="../../">首頁</a><span>›</span><a href="../">違規圖鑑</a><span>›</span><span>{e(v['name'])}</span></nav>
  <article class="vdetail">
    <header class="ticket r{r}">
      <div class="ticket-l">
        <p class="ticket-cat">{icon(v['category'], 18)}{CATEGORIES[v['category']]}　No.{idx+1:02d}</p>
        <h1>{e(v['name'])}</h1>
        {stars(r)}
        <p class="ticket-sum">{e(v['summary'])}</p>
      </div>
      <dl class="ticket-r">
        <div><dt>罰鍰</dt><dd class="big">{fine_text(v)}</dd></div>
        <div><dt>法條依據</dt><dd><a href="{law_url(v)}" target="_blank" rel="noopener">道路交通管理處罰條例 {e(v['article'])}</a></dd></div>
        {extra}
      </dl>
    </header>

    <section class="block">
      <h2><span class="sec-orn">◆</span>常見違規情境</h2>
      <ol class="scen">{scen}</ol>
    </section>

    <section class="block game-block">
      <h2><span class="sec-orn">◆</span>在遊戲中會怎麼觸發？</h2>
      <p>{e(v['game'])}</p>
      <a class="btn-primary sm" href="../../play/"><span>進入城市試試看</span></a>
    </section>

    <section class="block">
      <h2><span class="sec-orn">◆</span>如何避免被開罰</h2>
      <ul class="tips">{tips}</ul>
    </section>

    <section class="block">
      <h2><span class="sec-orn">◆</span>常見問題</h2>
      <div class="faq">{faq_html}</div>
    </section>

    <p class="note">罰鍰金額為法定範圍，實際依「違反道路交通管理事件統一裁罰基準」、車種、是否於期限內到案等因素決定。法規可能修正，請以<a href="{law_url(v)}" target="_blank" rel="noopener">全國法規資料庫</a>為準。最後更新：{TODAY}</p>

    <nav class="pager">
      <a href="../{prev_v['slug']}/"><small>上一則</small>{e(prev_v['name'])}</a>
      <a href="../{next_v['slug']}/"><small>下一則</small>{e(next_v['name'])}</a>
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
    ld = [breadcrumb([("首頁", "/"), ("開始遊戲", "/play/")])]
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


def guide_cards(prefix, items=None):
    out = ""
    for g in (items or GUIDES):
        out += f"""<a class="gcard" href="{prefix}guides/{g['slug']}/"><small>{e(g['kicker'])}</small><h3>{e(g['short'])}</h3><p>{e(g['desc'][:70])}…</p><span>閱讀專題 →</span></a>"""
    return out


def build_guides():
    prefix = "../"
    title = f"交通專題｜民眾檢舉、台灣三寶、機車停等區、行人優先｜{SITE_NAME}"
    desc = "罰單物語交通專題：民眾檢舉怎麼運作、台灣三寶行為與罰則、機車停等區與兩段式左轉、行人優先新制，一次看懂台灣路上的眉角。"
    ld = [breadcrumb([("首頁", "/"), ("專題", "/guides/")])]
    body = f"""<body class="page">
{nav(prefix, 'guides')}
<main class="wrap">
  <nav class="crumbs" aria-label="麵包屑"><a href="../">首頁</a><span>›</span><span>專題</span></nav>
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
            secs += f'<section class="block"><h2><span class="sec-orn">◆</span>{e(h)}</h2><p>{e(text)}</p>{f"<div class=chips-v>{links}</div>" if links else ""}</section>'
        faq_html = "".join(f'<details><summary>{e(q)}</summary><p>{e(a)}</p></details>' for q, a in g["faq"])
        others = [x for x in GUIDES if x is not g]
        ld2 = [{
            "@context": "https://schema.org", "@type": "Article", "headline": g["title"], "description": g["desc"],
            "inLanguage": "zh-TW", "url": BASE_URL + path, "dateModified": TODAY, "image": BASE_URL + "/assets/img/og.png",
            "author": {"@type": "Organization", "name": SITE_NAME}, "publisher": {"@type": "Organization", "name": SITE_NAME},
        }, {
            "@context": "https://schema.org", "@type": "FAQPage", "mainEntity": [
                {"@type": "Question", "name": q, "acceptedAnswer": {"@type": "Answer", "text": a}} for q, a in g["faq"]],
        }, breadcrumb([("首頁", "/"), ("專題", "/guides/"), (g["short"], path)])]
        body2 = f"""<body class="page">
{nav(p2, 'guides')}
<main class="wrap">
  <nav class="crumbs" aria-label="麵包屑"><a href="../../">首頁</a><span>›</span><a href="../">專題</a><span>›</span><span>{e(g['short'])}</span></nav>
  <article class="guide">
    <header class="page-head left"><p class="eyebrow">{e(g['kicker'])}</p><h1>{e(g['title'])}</h1><p class="lead">{e(g['desc'])}</p></header>
    {secs}
    <section class="block game-block"><h2><span class="sec-orn">◆</span>到晴空市親身體驗</h2><p>在 3D 開放世界裡遇見三寶、檢舉魔人與機車海，違規就會有警察來開罰單。</p><a class="btn-primary sm" href="../../play/"><span>開始遊戲</span></a></section>
    <section class="block"><h2><span class="sec-orn">◆</span>常見問題</h2><div class="faq">{faq_html}</div></section>
    <p class="note">本文為交通安全教育整理，不構成法律意見；法規可能修正，請以<a href="https://law.moj.gov.tw/LawClass/LawAll.aspx?pcode={LAW_PCODE}" target="_blank" rel="noopener">全國法規資料庫</a>為準。最後更新：{TODAY}</p>
  </article>
  <section class="vgroup"><h2 class="vgroup-h"><span>其他專題</span></h2><div class="ggrid">{guide_cards(p2, others)}</div></section>
</main>
{footer(p2)}
</body>
</html>
"""
        write(f"guides/{g['slug']}/index.html", head(title=f"{g['title']}｜{SITE_NAME}", desc=g["desc"], path=path, prefix=p2, jsonld=ld2, og_type="article") + body2)


def build_404():
    body = f"""<body class="page">
{nav('/')}
<main class="wrap center notfound">
  <p class="eyebrow">ERROR 404</p>
  <h1>這條路不存在</h1>
  <p class="lead">你好像開進了一條還沒鋪好的道路。小心，逆向也是會被開罰單的。</p>
  <p><a class="btn-primary" href="/"><span>回到首頁</span></a></p>
</main>
{footer('/')}
</body>
</html>
"""
    write("404.html", head(title=f"找不到頁面｜{SITE_NAME}", desc="找不到這個頁面。", path="/404.html", prefix="/", robots="noindex") + body)


def build_sitemap():
    urls = ["/", "/play/", "/violations/", "/learn/", "/guides/"] + [f"/violations/{v['slug']}/" for v in VIOLATIONS] + [f"/guides/{g['slug']}/" for g in GUIDES]
    items = "\n".join(f"  <url><loc>{BASE_URL}{u}</loc><lastmod>{TODAY}</lastmod></url>" for u in urls)
    write("sitemap.xml", f'<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n{items}\n</urlset>\n')
    write("robots.txt", f"User-agent: *\nAllow: /\n\nSitemap: {BASE_URL}/sitemap.xml\n")
    write(".nojekyll", "")


def build_js_data():
    data = [{
        "slug": v["slug"], "name": v["name"], "short": v["short"], "category": v["category"],
        "categoryName": CATEGORIES[v["category"]], "article": v["article"], "fine": v["fine"],
        "extra": v["extra"], "summary": v["summary"], "rarity": rarity(v),
    } for v in VIOLATIONS]
    write("assets/js/violations-data.js",
          "// 由 tools/build.py 產生，請勿手動編輯\nexport const VIOLATIONS = "
          + json.dumps(data, ensure_ascii=False, indent=1) + ";\n"
          + "export const BY_SLUG = Object.fromEntries(VIOLATIONS.map(v => [v.slug, v]));\n")


def build_og():
    try:
        from PIL import Image, ImageDraw, ImageFilter, ImageFont
    except ImportError:
        print("Pillow 不存在，略過 og.png")
        return
    W, H = 1200, 630
    img = Image.new("RGB", (W, H))
    px = img.load()
    top, mid, bot = (28, 34, 78), (93, 92, 168), (247, 178, 140)
    for y in range(H):
        t = y / H
        if t < 0.6:
            k = t / 0.6
            c = tuple(int(top[i] + (mid[i] - top[i]) * k) for i in range(3))
        else:
            k = (t - 0.6) / 0.4
            c = tuple(int(mid[i] + (bot[i] - mid[i]) * k) for i in range(3))
        for x in range(W):
            px[x, y] = c
    glow = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    g = ImageDraw.Draw(glow)
    g.ellipse((780, 300, 1100, 620), fill=(255, 225, 170, 170))
    g.ellipse((80, 120, 260, 300), fill=(255, 60, 90, 120))
    g.ellipse((230, 120, 410, 300), fill=(70, 140, 255, 120))
    glow = glow.filter(ImageFilter.GaussianBlur(60))
    img = Image.alpha_composite(img.convert("RGBA"), glow)
    d = ImageDraw.Draw(img)
    # skyline
    import random
    random.seed(7)
    x = 0
    while x < W:
        w = random.randint(40, 90)
        h = random.randint(60, 200)
        d.rectangle((x, H - 110 - h, x + w, H - 110), fill=(36, 38, 82))
        for wy in range(H - 100 - h, H - 120, 22):
            for wx in range(x + 8, x + w - 10, 18):
                if random.random() < 0.45:
                    d.rectangle((wx, wy, wx + 8, wy + 10), fill=(255, 214, 140))
        x += w + random.randint(2, 10)
    d.rectangle((0, H - 110, W, H), fill=(44, 46, 70))
    for lx in range(0, W, 120):
        d.rectangle((lx, H - 58, lx + 60, H - 50), fill=(245, 235, 210))
    font_path = "/System/Library/Fonts/STHeiti Medium.ttc"
    try:
        f_big = ImageFont.truetype(font_path, 150)
        f_mid = ImageFont.truetype(font_path, 40)
        f_en = ImageFont.truetype(font_path, 34)
    except OSError:
        f_big = f_mid = f_en = ImageFont.load_default()
    d.text((84, 170), SITE_NAME, font=f_big, fill=(255, 241, 205), stroke_width=4, stroke_fill=(120, 84, 40))
    d.text((90, 122), "F I N E S  ·  OPEN WORLD TRAFFIC", font=f_en, fill=(232, 205, 140))
    d.text((90, 350), "違規就有警察出現的 3D 開放世界", font=f_mid, fill=(255, 255, 255))
    d.text((90, 404), f"＋ {len(VIOLATIONS)} 種台灣交通罰單圖鑑", font=f_mid, fill=(255, 232, 190))
    d.line((90, 330, 560, 330), fill=(232, 205, 140), width=2)
    os.makedirs(os.path.join(ROOT, "assets/img"), exist_ok=True)
    img.convert("RGB").save(os.path.join(ROOT, "assets/img/og.png"), optimize=True)


def build_favicon():
    write("assets/img/favicon.svg", """<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffe7a8"/><stop offset="1" stop-color="#c9973f"/></linearGradient></defs><path d="M32 2 62 32 32 62 2 32Z" fill="#1c2244" stroke="url(#g)" stroke-width="4"/><path d="M24 18h18v6H31v6h9v6h-9v10h-7z" fill="url(#g)"/></svg>
""")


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
        "author": {"@type": "Organization", "name": SITE_NAME}, "publisher": {"@type": "Organization", "name": SITE_NAME},
    }, {
        "@context": "https://schema.org", "@type": "FAQPage", "mainEntity": [
            {"@type": "Question", "name": q, "acceptedAnswer": {"@type": "Answer", "text": a}} for q, a in L.FAQ],
    }, breadcrumb([("首頁", "/"), ("交通學院", path)])]
    body = f"""<body class="page learn">
{nav(prefix, 'learn')}
<main>
  <section class="l-hero">
    <div class="l-hero-in wrap">
      <nav class="crumbs" aria-label="麵包屑"><a href="../">首頁</a><span>›</span><span>交通學院</span></nav>
      <p class="eyebrow">TRAFFIC ACADEMY</p>
      <h1>交通學院<span>三分鐘看懂一張罰單</span></h1>
      <p class="lead">罰單不只是一個金額。它從哪裡來、什麼時候要處理、覺得不合理又該怎麼辦——這裡用最短的篇幅講清楚。</p>
      <nav class="l-toc" aria-label="章節">
        <a href="#journey"><b>01</b>罰單的旅程</a><a href="#glossary"><b>02</b>術語對照</a><a href="#myths"><b>03</b>迷思破解</a><a href="#quiz"><b>04</b>罰多少？測驗</a>
      </nav>
    </div>
  </section>

  <div class="wrap">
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
      <div class="quiz-start"><p class="q-big">你對罰單金額的直覺準不準？</p><button class="btn-primary" type="button" data-act="start"><span>開始測驗</span></button></div>
    </div>
  </section>

  <section class="block game-block">
    <h2><span class="sec-orn">◆</span>學完了？到晴空市實習</h2>
    <p>在 3D 開放世界裡開車，違規就有警車鳴笛追上來，當場開出罰單卡。看看你能收集幾張。</p>
    <a class="btn-primary sm" href="../play/"><span>開始遊戲</span></a>
  </section>

  <section class="block"><h2><span class="sec-orn">◆</span>常見問題</h2><div class="faq">{L.faq_html()}</div></section>
  <p class="note">本頁為交通安全教育整理，不構成法律意見。罰鍰與程序依《道路交通管理處罰條例》及「違反道路交通管理事件統一裁罰基準及處理細則」，法規可能修正，請以<a href="https://law.moj.gov.tw/LawClass/LawAll.aspx?pcode={LAW_PCODE}" target="_blank" rel="noopener">全國法規資料庫</a>為準。最後更新：{TODAY}</p>
  </div>
</main>
{footer(prefix)}
<script type="module" src="../assets/js/learn.js"></script>
</body>
</html>
"""
    write("learn/index.html", head(title=title, desc=desc, path=path, prefix=prefix, jsonld=ld, og_type="article") + body)


if __name__ == "__main__":
    build_home()
    build_index()
    for i, v in enumerate(VIOLATIONS):
        build_violation(v, i)
    build_play()
    build_guides()
    build_learn()
    build_404()
    build_sitemap()
    build_js_data()
    build_favicon()
    build_og()
    print(f"built {len(VIOLATIONS)} violation pages")
