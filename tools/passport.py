"""Driver passport, built with the same list of actual roads as the game."""
import freeway

PATHS = ["/passport/"]

def build(*, head, nav, footer, asset, write, base):
    desc = "在晴空市、信義區、雪山隧道、星港夜騎和台灣國道收集行車印章。查看三分鐘遊戲駕駛人格、守法挑戰與年度行車報告。"
    title = "台灣環島護照｜每日國道挑戰與駕駛人格｜罰單物語"
    meta = [{"@context":"https://schema.org","@type":"WebPage","name":title,"description":desc,
             "url":base+"/passport/","inLanguage":"zh-TW","isPartOf":{"@type":"WebSite","name":"罰單物語","url":base+"/"}}]
    html = head(title=title,desc=desc,path="/passport/",prefix="../",jsonld=meta,
                extra_head=f'<link rel="stylesheet" href="../{asset("assets/css/passport.css")}">')
    places = [
        ("city","晴空市","駕駛滿 100 公尺","play/?mode=free"),
        ("taipei","信義區","駕駛滿 100 公尺","taipei/?role=car"),
        ("tunnel","雪山隧道","無失誤通過雪隧","play/?mode=tunnel"),
        ("ride","星港夜騎","抵達終點","ride/"),
    ] + [("road-"+k,freeway.name(r),r["name"],"freeway/"+k+"/") for k,r in freeway.ROADS.items()]
    stamps="".join(f'<a href="../{href}" data-stamp="{key}"><span>{i:02}</span><strong>{name}</strong><small>{detail}</small><em>前往 →</em></a>'
                   for i,(key,name,detail,href) in enumerate(places,1))
    html+=f"""<body class="site passport">
{nav('../', 'tools', play_href='../play/?mode=free',play_label='開始駕駛')}
<main id="main" class="book">
  <header class="pp-head"><div><span class="pp-tag">TAIWAN　/　DRIVER PASSPORT</span><h1>台灣環島護照</h1>
  <p>在這台裝置累積旅程，點印章就能出發。</p></div>
  <div class="pp-level"><b id="pp-rank">Lv. 1</b><span id="pp-xp"></span><progress id="pp-meter" max="100" value="0"></progress></div></header>
  <noscript>請啟用 JavaScript 讀取這台裝置的遊戲進度。</noscript>
  <div id="pp-limited" role="status" hidden>本機儲存受限，離開後可能無法保留進度。</div>
  <section class="pit-day" id="daily">
    <div><span class="pit-tag" id="pp-date">今日國道挑戰</span><h2 data-course>跟朋友開同一段國道</h2>
    <p data-forecast></p><p id="pp-status"></p></div>
    <div class="pp-actions"><a class="btn-primary sm" href="../freeway/" data-daily>挑戰今日路段　→</a>
    <button class="btn-ghost sm" type="button" id="pp-invite">複製好友挑戰連結</button></div>
  </section>
  <div id="pp-invited" role="status"></div>
  <aside class="pp-paint"><i></i><div><strong id="pp-color">本週限定車漆</strong><p id="pp-unlock"></p></div><a href="../play/?mode=free">前往晴空市 →</a></aside>
  <div class="pp-split">
    <section id="profile"><span class="pp-tag">01　/　DRIVING STYLE</span>
    <h2 id="pp-type">三分鐘駕駛人格</h2><p id="pp-explain">累積 180 秒行駛時間，看看自己的速度習慣。停車和暫停不計時。</p>
    <progress max="180" value="0" id="pp-profile"></progress><p id="pp-sample"></p>
    <a class="btn-primary sm" href="../play/?mode=profile" id="pp-go">開始三分鐘分析 →</a>
    <details><summary>怎麼分析與升級？</summary><p>以最近一輪 180 秒行駛中未超過遊戲速限的時間占比、移動距離和主要場景描述遊戲風格。可跨次累積，僅供娛樂。駕駛和騎車會計入，步行、警車巡邏不列入分析。</p><p>每滿 100 公尺未超速行駛得 1 分，集章每枚 20 分、每日通關 50 分、不同練習答對或通過每項 5 分。每 100 分升一級。</p></details>
    </section>
    <section id="report"><span class="pp-tag">02　/　YEAR IN REVIEW</span><h2><select id="pp-year" aria-label="報告年份"></select> 行車回顧</h2>
      <dl id="pp-annual"></dl>
      <p>僅計護照啟用後的本機紀錄。國道按實際遊戲移動距離計算，縮程不放大。夜騎扣分另計。</p>
    </section>
  </div>
  <div class="pp-social"><div><strong>我的駕駛成績卡</strong><p>直式 PNG，含所選年度數據與目前的人格、等級及印章。</p></div>
    <div class="pp-actions"><button type="button" class="btn-primary sm" id="pp-download">下載成績卡</button><button type="button" class="btn-ghost sm" id="pp-share" hidden>分享圖片</button></div>
    <span role="status" id="pp-sent"></span></div>
  <section class="pp-atlas"><span class="pp-tag">03　/　ROAD TRIP</span>
    <h2>環島集章　<span id="pp-total"></span></h2>
    <p>國道各選任意一段，從起點開到終點。每條路線一枚，轉接前要先抵達所選終點。</p>
    <div class="pp-stamps">{stamps}</div>
  </section>
  <aside class="pp-info"><p>每天台灣時間午夜換題，每週一換色。邀請連結會帶入同一組起訖、縮程與天候，跨日後仍可練習。進度只保留在這個瀏覽器。<a href="../privacy/">隱私權政策</a></p>
    <button id="pp-reset" type="button">清除環島護照</button></aside>
</main>
{footer("../")}
<script type="module" src="../{asset('assets/js/passport.js')}"></script>
</body></html>"""
    write("passport/index.html",html)
