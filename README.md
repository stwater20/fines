<div align="center">

<img src="assets/img/apple-touch-icon.png" width="96" height="96" alt="罰單物語 印章圖示">

# 罰單物語 FINES

**在晴空市開車、騎機車、開警車巡邏，或當行人觀察違停。**<br>
一款搞笑的 3D 開放世界交通違規遊戲，加上一座認真的台灣交通知識網站。

[**▶ 線上試玩**](https://fines.sectools.tw/play/) ・ [網站首頁](https://fines.sectools.tw/) ・ [違規圖鑑](https://fines.sectools.tw/violations/) ・ [交通學院](https://fines.sectools.tw/learn/) ・ [交通數據](https://fines.sectools.tw/stats/)

[![Live](https://img.shields.io/badge/live-fines.sectools.tw-FFC21A?style=flat-square)](https://fines.sectools.tw/)
[![License: MIT](https://img.shields.io/badge/license-MIT-1B5FD6?style=flat-square)](LICENSE)
[![GitHub stars](https://img.shields.io/github/stars/stwater20/fines?style=flat-square&color=E8343A)](https://github.com/stwater20/fines/stargazers)
[![Three.js](https://img.shields.io/badge/three.js-r160-14213D?style=flat-square)](https://threejs.org/)
[![No build step](https://img.shields.io/badge/build-none%20%E2%80%94%20static-12A150?style=flat-square)](#本機開發)

<img src="docs/screenshots/home.jpg" alt="罰單物語首頁，星燈夜市旁的晴空小車與遊戲入口" width="100%">

</div>

## 這是什麼

**罰單物語**有兩個部分：

| | 遊戲 `/play/` | 網站 |
|---|---|---|
| 調性 | 搞笑、爽快 | 清楚、正確、好讀 |
| 內容 | 在「晴空市」開車：闖紅燈、超速、不禮讓行人……警車馬上鳴笛追上來，當場開出一張扭蛋風格的罰單卡 | <!-- n:site -->34<!-- /n --> 種常見違規的法條與罰鍰、一張罰單從舉發到申訴的完整流程、歷年交通事故與取締數據圖表 |
| 目的 | 讓人笑著記住「這樣會被罰」 | 讓人真的看懂台灣交通法規 |

單機版是靜態網站，打開網址就能玩。[多人連線](https://fines.sectools.tw/play/?mode=online) 使用 Cloudflare Workers 與 Durable Objects。兩種玩法都不需要帳號。

首頁先選駕駛、警察或行人，再選單機或多人。警察開巡邏車，靠近紅標車輛至 40 公尺內按 R 或點「開單」，每班處理 3 件。行人在晴空市步行找違停。多人連線時，也能面向 16 公尺內的紅標車友按 R 或點「檢舉」。機車保留獨立入口。

點「互動」或按 Z 可開啟街頭選單，按 X 上下車。晴空市提供店家、夜市、派出所、車輛服務、地下停車與街頭活動。方向箭頭顯示直線方位。遊戲擷取最近 8 張罰單的場景，與模擬申訴、七日週報一起留在瀏覽器，行車紀錄器只提供前擋視角。可手動清除照片。

多人按 Y 傳送預設短句，點「好友集合」分享公開地圖的位置連結。靠近停妥的汽車可申請共乘，同意後才會入座。警察在車內可按 J 廣播攔查，須在原事件到期前下車接近停妥的違規車輛至 5 公尺內開單。

觸控裝置的自動畫質從較低負載起步，每 24 幀評估一次卡頓。若仍不順，可從「互動」選「流暢優先」。文字、雷達和按鍵獨立於街景的解析度。

汽車重撞會損耗耐久，剩下 35% 以下時冒煙，歸零後爆車並於 3.6 秒後原地修復。按 V 或在手機選單點「拍照」，可從不同角度拍下遊戲畫面並存成 PNG。手機可單指轉動鏡頭、雙指縮放，從「選單 → 更多 → 轉向慣用手」交換方向和踏板位置。修復期間手機「選單」會暫時變成「拍照」。

多人連線讓晴空市、真實台北各自共用一張公開地圖。兩張地圖共用 16 個連線名額。每個分頁占一個名額，額滿時繼續單機，點「單機中」手動重試。畫面顯示同地圖最近 8 位玩家。玩家位置、車輛外觀、燈號、喇叭、爆車狀態與號誌時間會同步。附近玩家的車輛可互撞。各裝置依收到的位置估算碰撞，撞擊結果可能有差異。街景破壞、電腦車流、警察追緝與天氣各自模擬。點罰單排行可看全地圖本次在線金額榜，換地圖、身分或離線後重新計算。

多人開單與檢舉只針對駕駛端遊戲已偵測、尚未開出的模擬罰單。連線服務向附近警察與行人顯示最長 30 秒的違規標記，核對地圖、角色、可見名單、距離、行人方向和事件有效性，並沿用原事件的違規與金額。第一個成功的操作會更新違規者排行，電腦警察不再重複計分。警察計入巡邏進度，行人計入累計檢舉，三件固定違停任務另外計算。伺服器不重跑完整交通模擬。發布時先更新 Worker，再發布靜態網站，舊版仍能使用原有的連線功能。

<table>
<tr>
<td width="50%"><img src="docs/screenshots/game.jpg" alt="遊戲畫面，守法挑戰的路口倒數、雷達小地圖、通緝星等與街名"></td>
<td width="50%"><img src="docs/screenshots/ticket.jpg" alt="罰單卡：違規當下彈出的扭蛋風格罰單"></td>
</tr>
<tr>
<td><img src="docs/screenshots/stats.jpg" alt="交通數據頁的酒駕事故及取締趨勢"></td>
<td><img src="docs/screenshots/phone.jpg" alt="手機直式遊玩：通知縮成頂端小膠囊，不擋路"></td>
</tr>
</table>

## 全台高速公路

[**▶ 選國道與行駛區間**](https://fines.sectools.tw/freeway/)　單機駕駛涵蓋國道 1、2、2 甲、3、3 甲、4、5、6、8、10 號與國一高架，可選原里程或十倍縮程。用 `W`、`S` 加減速，`A`、`D` 自由轉向，`C` 巡航，`V` 換視角，`Esc` 暫停。接近系統交流道時可轉接，行程統計會保留。用「複製」分享預選行程，例如[圓山到林口的雨夜座艙](https://fines.sectools.tw/freeway/1/?from=23000&to=41000&scale=10&view=cabin&period=rain#fw-form)。

- 行進間輕點方向鍵微調、按住持續轉向，鬆手後保留橫向位置。手機可一指在油門和煞車間滑動，另一指按方向鍵或使用滑桿微調。選線和暫停時都能切換轉向方式與左右手，偏好保留在裝置上。方向鍵上的橘點代表鄰車接近，跨越隧道雙白線會出現提醒。可在選線或暫停時切換日間、黃昏、夜間和雨夜。
- 跟車、座艙和車頭共三個視角。座艙有轉向、儀表、雨刷及寬螢幕後視鏡，雨夜能看到車燈倒影和輪胎飛濺。暫停可查看最近兩秒的畫格率，或切換流暢模式以減少遠景和反射負載。
- 國道一號圓山到林口、國五雪隧和國三高屏溪斜張橋可直接選段。車道數取[高公局車輛偵測器](https://data.gov.tw/dataset/37661)各線主線雙向測站最常見的實際車道數，沿線固定，不含匝道增減。
- 主線依[高公局百公尺里程樁](https://data.gov.tw/dataset/95016)繪製，國一高架依交流道座標連線。路景、車流與匝道轉接為遊戲模擬，實際行車請依現場標誌與政府規定。
- [國道固定測速清冊](https://data.gov.tw/dataset/13940)採 2026 年 7 月 20 日版，其中 170 筆依國道、方向及里程判定。匝道和速限待核對紀錄僅在各線資料頁列出。遊戲罰單沿用圖鑑、週報與本機存檔。
- 建站使用 `assets/data/freeway/` 的快照。資料更新時用 `python3 tools/freeway_data.py <下載目錄> --fetch`，核對速限表、轉接方向、排除紀錄及資料日期，再跑 `python3 tools/build.py` 與 `node --test tools/*.test.mjs`。

## 星港夜騎

[**▶ 騎上晴空高架**](https://fines.sectools.tw/ride/)　從騎士的視角出發，穿越星燈商圈、月灣大橋和海底隧道，騎完 4.8 公里抵達星港碼頭。

![夜騎經過月灣大橋，車把上有導航、轉速表和即時後照鏡，岸邊有霓虹摩天輪](docs/screenshots/ride.jpg)

- 出發時會自動跟車、過彎。按 `A` / `D` 或左右鍵換一條車道，方向燈會自動亮起。後照鏡旁出現黃色驚嘆號時，等旁車通過再換道。
- `W` 加速，`S` 或空白鍵煞車，`C` 恢復巡航跟車。手機可用左右箭頭、油門、煞車與巡航按鈕，從出發或暫停選單切換慣用手。
- `Esc` 或 `P` 暫停，`M` 切換音效，`F` 全螢幕，`H` 隱藏或顯示畫面提示。
- 從 50 分起跑，在速限內通過綠色路牌下的指定車道，每站加 10 分。五站全過可得 100 分。持續超速扣 5 分，碰撞扣 10 分。最高分存在此瀏覽器，與晴空市的罰單收藏分開。

## 真實台北・信義區

[**▶ 開進信義區**](https://fines.sectools.tw/taipei/)：坐在駕駛座上，開在依 [OpenStreetMap](https://www.openstreetmap.org/) 重建的真實街道。

[夜間開車看台北 101](https://fines.sectools.tw/taipei/?role=car&time=night) ・ [在晴空市騎機車逛夜市](https://fines.sectools.tw/play/?role=scooter&view=seat&time=night)

![從市府路看台北 101 的夜間駕駛座視角](docs/screenshots/taipei.jpg)

晴空市與信義區的車輛沿用《星港夜騎》的車身建模方式。兩地都可以按 `N` 切換白天、黃昏、夜晚和雨天。也可以在網址使用 `time=day`、`time=dusk`、`time=night` 或 `time=rain` 選擇出發時的天氣與光線。中、高畫質會額外繪製街景在路面的倒影。

- 約 1.5 公里見方，包含忠孝東路、仁愛路、信義路、市府路、松仁路、松智路與基隆路，共 844 棟建物、34 個號誌路口。台北 101、國父紀念館和大巨蛋另外建模。
- 導航會帶你到 8 個地標，提示下一個轉彎和前方燈號。按 `G` 換目的地，`C` 切換視角。汽車、機車都能開。
- 違規判定使用真實的車道方向與停止線。號誌秒數、紅線與車流為模擬，請勿當作實際導航。

## 機車與行人

- [機車上路](https://fines.sectools.tw/play/?role=scooter)以普通重型機車為例。按 `B` 戴安全帽，`P` 切換手機，`Space` 急煞。手機版有對應按鈕。[機車專區](https://fines.sectools.tw/violations/#scooter)整理安全帽、手持使用手機、禁行高速公路、酒駕和兩段式左轉的罰則。
- [行人檢舉](https://fines.sectools.tw/play/?role=walk)用 `W / S` 前後移動，`A / D` 轉向，`Space` 快走。走近紅標車並面向它，按 `R` 或點「檢舉」。完成三個情境可解鎖「街角觀察員」。遊戲不啟用相機，不受理或傳送真實檢舉。
- 在「選單 → 罰單圖鑑」可以切換身分。每次切換會重新出發，保留本機收藏。

| 機車上路 | 街角觀察員 |
| --- | --- |
| ![機車上路](docs/screenshots/scooter.jpg) | ![行人檢舉](docs/screenshots/walk.jpg) |

## 三種駕駛模式

在首頁選一種模式就能直接上路。點「開始遊戲」或直接造訪 `/play/` 會進入自由探索。

<details>
<summary>車庫與夜間試駕畫面</summary>

![星燈夜市前的第一顆星](docs/screenshots/tour.jpg)
![集星獎勵橘子汽水號](docs/screenshots/mikan.jpg)
![車庫換色和 3D 展示台](docs/screenshots/garage.jpg)
![晴空特仕版在中正路夜間行駛](docs/screenshots/night.jpg)

</details>

- [**晴空集星**](https://fines.sectools.tw/play/?mode=stars)適合初次上路的玩家。繫好安全帶，沿中正路經過星燈夜市和中正商圈，打左方向燈，左轉復興路前往號誌塔。雷達會提示方向，市區油門輔助會把加速上限控制在時速 30 公里，接近轉彎時降到 18 公里。紅燈和行人仍要自己停讓。依序開過三顆星可解鎖貓耳車「橘子汽水號」。接到罰單後，當趟已收集的星星會保留。
- **自由探索**是預設模式。逛夜市、上國道，收集違規罰單卡。網站的[違規圖鑑](https://fines.sectools.tw/violations/)支援關鍵字與法條搜尋，點「遊戲收藏」會顯示同一瀏覽器裡已收集的罰單。
- [雪山隧道試駕](https://fines.sectools.tw/play/?mode=tunnel)會從國道 5 號入口前出發。按 `B` 繫安全帶，按住 `W` 或手機油門，遊戲會輔助限速至時速 80 公里，出洞後減速。全程保持車道、車距與合規車速，就能獲得「雪隧好駕駛」成就。抵達頭城後會顯示每 100 公尺的駕駛紀錄、車速與最短車距。答對三題能取得「雪隧達人」成就。可以開回晴空市，也能在自由探索中從忠孝東路自行開上國道 5 號。
- 遊戲將雙向隧道縮短至 300 公尺，沿途紅色消防栓箱相隔 50 公尺，供練習估算車距。實際道路請依現場標誌、號誌與管制措施行駛，詳見[高公局雪山隧道常見問題](https://www.freeway.gov.tw/Publish.aspx?cnid=3814&p=126)。
- **守法挑戰**要在遊戲內累積 500 公尺的合格里程。繫上安全帶，在速限內沿車道前進，注意儀表顯示的下一個路口燈號和倒數。停車等候不會扣分，違規被舉發時里程歸零。完成後解鎖「晴空特仕版」並回到自由探索。
- 駕駛中按 `Tab` 或點手機的選單即可切換模式。挑戰進度只計當次遊玩，車庫、成就和罰單收藏會保存在瀏覽器。

## 遊戲特色

- **一座台灣城市**：紅綠燈、斑馬線、學區、夜市、騎樓商圈、紅磚老街（亭仔腳、牌樓、燈籠串），以及繞城的國道1號晴空環線（綠底指示牌、ETC 門架、隔音牆、100/60 速限）。
- **照法規畫的號誌標線**：依《道路交通標誌標線號誌設置規則》繪製：綠底路名牌、枕木紋行人穿越道、停止線、機車停等區、兩段左轉待轉區、紅綠燈倒數、會走路的小綠人、警 52 測速取締三角牌。教育用途，所以盡量不畫錯。
- **<!-- n:game -->32<!-- /n --> 種違規模擬**：闖紅燈、越線停車、超速、逆向、跨越雙黃線、未禮讓行人、手持手機、未繫安全帶、未開頭燈、國道跟車太近、酒駕與拒測、機車未兩段式左轉……規則與網站圖鑑共用同一份資料。
- **夜間酒測攔檢站**：看到告示就減速，把車停進方框受檢。直接開過去，會收到拒絕酒測的罰單。
- **駕駛座視角**：按 `C` 或手機的方向盤按鈕坐進車裡。方向盤、儀表、導航、三面後視鏡、雨刷和倒車影像都會動，拖曳畫面可以左右看；騎機車則是龍頭與兩支後照鏡。網址加上 `?view=seat` 直接從駕駛座開始。
- **撞了會倒**：三角錐、路牌、路燈、行道樹、路邊機車都撞得倒（太慢撞不倒），車子不會卡住；過一陣子沒人看時會自己扶正。
- **警車追緝**：五顆通緝星、雷達小地圖、街名顯示。乖乖靠邊，或是試試看逃跑的下場。
- **罰單卡收藏**：每張罰單都是三到五星的收藏卡，集滿解鎖完整圖鑑，也能存成圖片分享。另有今日任務、成就與車庫塗裝。
- **台灣街頭日常**：機車海、三寶、檢舉魔人、救護車、會放〈少女的祈禱〉的垃圾車、晴空廣播跑馬燈。
- **四種時段與天候**：白天、黃昏、夜晚、雨天。天黑、下雨或進隧道，記得按 `L` 開頭燈。
- **手機版**：觸控操作；手機上的通知是頂端小膠囊，不擋畫面。

### 操作方式

| 鍵盤 | 動作 | | 鍵盤 | 動作 |
|---|---|---|---|---|
| `W` `A` `S` `D` / 方向鍵 | 油門、煞車、轉向 | | `P` | 拿起 / 放下手機 |
| `Space` | 手煞車 | | `F` | 互動 |
| `Q` / `E` | 左 / 右方向燈 | | `R` | 檢舉三寶 |
| `B` | 繫上安全帶 | | `H` | 喇叭 |
| `C` | 切換視角（後方、駕駛座、近距離、俯視） | | `N` | 切換白天、黃昏、夜晚、雨天 |
| `L` | 開關頭燈 | | `M` | 音效開關 |
| `Tab` | 選單（圖鑑、成就、車庫） | | | |

手機：左手 ◀ ▶ 轉向，右手油門與煞車，拇指上方的小按鈕打方向燈、繫安全帶、開關頭燈、按喇叭、檢舉三寶。

## 網站內容

| 頁面 | 內容 |
|---|---|
| [違規圖鑑](https://fines.sectools.tw/violations/) | <!-- n:site -->34<!-- /n --> 種違規，各自一頁：法條、罰鍰範圍、記點與吊扣、真實情境、常見問題 |
| [罰鍰試算](https://fines.sectools.tw/calculator/) | 車種、超速級距、記點、檢舉條件與新制。請以政府現行法規及實際裁決為準 |
| [全台測速地圖](https://fines.sectools.tw/cameras/) | 快照搜尋、交流道里程、分享地點、預選國道練習行程 |
| [情境練習](https://fines.sectools.tw/practice/) | 圖鑑逐項練習、汽機車十題自測、事故處理觀念與錯題複習 |
| [環島護照](https://fines.sectools.tw/passport/) | 每日國道、限定車漆、行駛風格、等級、集章與年度 PNG 卡 |
| [交通學院](https://fines.sectools.tw/learn/) | 一張罰單的旅程、罰鍰 vs 罰金、迷思破解翻牌卡、「罰多少？」快問快答 |
| [交通數據](https://fines.sectools.tw/stats/) | 歷年交通事故、死亡、行人與酒駕、取締件數的互動圖表與分析，每張圖都附數據表與出處 |
| [排行榜](https://fines.sectools.tw/ranking/) | 白天、夜晚、雨天各自最常見的肇事原因、全年罰單排行，以及這台裝置上的遊戲紀錄排行 |
| [安全車距試算](https://fines.sectools.tw/guides/safe-following-distance/) | 依車種、時速試算一般國道車距，並對照[雪山隧道速限與特殊車距規定](https://fines.sectools.tw/guides/hsuehshan-tunnel/) |
| [交通專題](https://fines.sectools.tw/guides/) | 2026 年 12 月 31 日交通新制、民眾檢舉、台灣三寶、機車停等區與兩段式左轉、行人優先 |

[未禮讓行人罰多少？](https://fines.sectools.tw/violations/pedestrian-yield/)的金額、車種、再犯條件及政府附表頁碼由 `tools/build.py` 的 `build_violation` 產生。更動裁罰基準時請同步檢查 `tools/violations_data.py`、遊戲模擬金額及測試，並在實際查核後調整 `tools/notices.py` 的 `REVIEWED` 日期。

每頁都有 canonical、Open Graph、Twitter Card 與 JSON-LD（`Article`、`FAQPage`、`BreadcrumbList`、`VideoGame`、`Dataset`），另有 `sitemap.xml`、`robots.txt` 與 `site.webmanifest`。

## 本機開發

不需要 npm，也沒有打包步驟。需要 Python 3.9 以上，平常只用標準函式庫。

```bash
git clone https://github.com/stwater20/fines.git
cd fines
python3 tools/build.py          # 產生所有 HTML、sitemap、OG 圖、圖示
python3 -m http.server 8000     # 打開 http://localhost:8000/
```

- 網站頁面全部由 `tools/build.py` 產生，**不要直接改產生出來的 HTML**，改 `tools/` 裡的資料或樣板後重跑。
- 違規資料加上 `"playable": False`，就只收錄在網站，不會匯出到遊戲，也不影響「全圖鑑」成就。README 裡的違規數量由 `tools/build.py` 更新。
- OG 圖與 PNG 圖示只在輸入改變時重畫，紀錄在 `tools/art/manifest.json`。重畫需要 [Pillow](https://pypi.org/project/pillow/) 和 macOS 內建的黑體，其他機器請略過。要強制重畫，執行 `python3 tools/build.py --force-art`。
- 遊戲網址加上 `?debug`（例如 `http://localhost:8000/play/?debug`），可以在主控台用 `window.__game` 觸發事件、檢查狀態。
- 排行榜每年更新一次：從[政府資料開放平臺](https://data.gov.tw/dataset/177136)下載新年度的事故資料，執行 `python3 tools/accident_rank.py 下載的檔案.zip`，再把 `tools/rank_data.py` 的 `YEAR` 和說明改成新年度。原始檔約 43 MB，不要提交。
- 信義區地圖由 `tools/taipei_map.py` 從 OpenStreetMap 轉成 `assets/data/xinyi.json`。更新時執行 `python3 tools/taipei_map.py --fetch osm.json`（需要 shapely），再重跑 `build.py`。
- 推到 `main` 後由 GitHub Pages 自動部署到 <https://fines.sectools.tw>。

### 多人服務

啟動上面的靜態網站後，另開終端機執行 `npx wrangler dev --local --config multiplayer/wrangler.toml --ip 127.0.0.1 --port 8794`，再開 http://127.0.0.1:8000/play/?mode=online 。本機頁面只連本機的 Worker。用 Node 26 執行 `node multiplayer/smoke.mjs`，可驗證全站 16 人上限、跨圖補位、最近 8 人、即時排行與跨地圖隔離。

正式站的 Worker 獨立部署，使用 `npx wrangler deploy --config multiplayer/wrangler.toml`。在發布前、地圖無人時可用 `node multiplayer/smoke.mjs --live` 做連線測試。兩張地圖共用一個支援休眠的 Durable Object，統一管理名額，按地圖分別傳送位置與計算排行，最近狀態附在連線上，無須資料庫寫入。多人服務受 Workers 免費額度限制，連線失敗時原本的單機入口仍可使用。

### 護照與彙總報表

每日國道採台灣時間，每天輪替路段與天候，週一更換車色。挑戰連結可跨日練習。每次實際移動才會累計駕駛人格和年度里程，資料存在這台瀏覽器。查詢資料更新指令見 `tools/cameras_data.py`，調整違規資料時也請核對 `tools/calculator.py` 與 `tools/practice.py`。

使用統計與多人連線分開部署。管理者可執行 `python3 metrics/report.py` 檢視彙總，詳見[報表說明與限制](metrics/README.md)。

## 專案結構

```text
fines/
├── .github/workflows/test.yml  # 測試與產生檔案檢查
├── tools/                      # 靜態網站產生器（Python）
│   ├── build.py                #   主程式：所有頁面、sitemap、OG 圖、圖示
│   ├── ride.html               #   星港夜騎頁面樣板
│   ├── notices.py              #   遊戲判定說明、隱私權政策、免責聲明與更新日期
│   ├── violations_data.py      #   ★ 違規資料單一來源（法條、罰鍰、情境、FAQ）
│   ├── *.test.mjs              #   遊戲規則測試（node --test）
│   ├── stats_data.py           #   交通數據頁的數字、定義與出處
│   ├── accident_rank.py        #   把警政署逐案事故資料整理成 accidents_2025.json
│   ├── taipei_map.py           #   把 OpenStreetMap 轉成信義區地圖資料
│   ├── rank_data.py            #   排行榜的名稱、分類與說明
│   ├── learn_page.py           #   交通學院內容
│   ├── distance.py             #   雪隧、車距試算與對照表，互動邏輯在 assets/js/distance.js
│   └── guides_data.py          #   專題內容
├── assets/
│   ├── css/site.css            # 網站樣式與設計變數（:root）
│   ├── css/home.css            # 首頁實景、駕駛模式與玩法說明
│   ├── css/game.css            # 遊戲 HUD 樣式
│   ├── js/site.js              # 選單、實景切換、玩法說明、圖鑑搜尋與收藏
│   ├── js/stats.js             # 交通數據圖表（SVG，無外部函式庫）
│   ├── js/learn.js             # 交通學院測驗與翻牌
│   ├── js/ranking.js           # 排行榜頁讀取這台裝置的遊戲紀錄
│   ├── js/rank-data.js         # 由 build.py 產生，遊戲選單的「排行榜」讀這份
│   ├── js/violations-data.js   # 由 build.py 產生，遊戲讀這份
│   ├── js/ride/                # 星港夜騎，含道路、車流、儀表、音效與計分
│   └── js/game/                # 遊戲（Three.js ES modules）
├── assets/data/xinyi.json      # 信義區地圖（ODbL，由 taipei_map.py 產生）
├── play/ taipei/ ride/ violations/ learn/ stats/ ranking/ guides/   # 產生出來的頁面
└── docs/screenshots/           # README 截圖
```

遊戲模組：

| 檔案 | 負責 |
|---|---|
| `main.js` | 主迴圈、鏡頭、日夜、警察追緝、通緝星等 |
| `people.js` | 行人、檢舉 NPC、關節動作與手機取景姿勢 |
| `impact.js` / `blast.js` | 車輛碰撞、耐久、爆炸與修復 |
| `touch.js` / `photo.js` | 多點觸控與遊戲拍照 |
| `layout.js` | 路口、標線與號誌的位置；`roadInfo` / `zoneAt` / `roadNameAt`（違規判定靠它，改動要小心） |
| `world.js` | 依 `layout.js` 蓋出道路、標線、街區與路燈 |
| `env.js` / `sky.js` / `nature.js` / `fx.js` | 光線與地面質感、天空與遠山、樹木、影子與雨水等效果 |
| `road-light.js` | 將建築、招牌與天空的倒影投影到路面 |
| `facade.js` / `facade-shops.js` | 店面、玻璃、室內陳設與窗燈 |
| `quality.js` | 四級畫質，依實際流暢度自動調整 |
| `challenge.js` | 守法挑戰的里程計算與共用駕駛條件 |
| `hsuehshan.js`、`tunnel.js` | 國道 5 號、隧道與洞口模型、雙向通行判定和前車路線 |
| `tour.js`、`star-marker.js` | 晴空集星的路線、油門輔助、轉彎指示及 3D 星星 |
| `rules.js` | 違規判定，每條規則對應 `violations-data.js` 的一個 slug |
| `checkpoint.js` / `roadblock.js` | 夜間酒測攔檢站的判定與現場布置 |
| `chase.js` | 警車沿街道追車的路線 |
| `patrol.js` | 行人觀察目標、距離、朝向與重複檢舉判斷 |
| `conditions.js` | 白天、夜晚、雨天的分類、各自會出現的三寶，以及罰單與檢舉的紀錄（排行榜頁也使用） |
| `traffic.js` | NPC 車流、機車海、國道車流、三寶、行人 |
| `routes.js` | 車道與路口轉彎路線 |
| `chaos.js` | 檢舉魔人、救護車等街頭事件 |
| `xinyi.js` | 「真實台北」模式的入口：載入地圖、導航、警車路線、小地圖底圖 |
| `xinyi-map.js` | 信義區的道路圖、號誌時相、路線規劃與建物碰撞（純邏輯，不依賴 three.js） |
| `xinyi-world.js` / `xinyi-traffic.js` / `xinyi-rules.js` | 信義區的街景、車流行人、違規判定 |
| `streets.js` | 街名與分區（純資料） |
| `city.js` / `oldstreet.js` / `temple.js` | 騎樓店屋、招牌、號誌塔、紅磚老街、晴空宮 |
| `cafe.js` | 晴空咖啡店；進店會在新分頁開啟小額贊助頁 |
| `knock.js` | 可撞倒的路邊物件（傾倒、彈飛、碎片、自動復原） |
| `signage.js` / `roadsigns.js` | 國道設施與台灣路牌 |
| `batches.js` / `kit.js` | 合併幾何、貼圖圖集（效能） |
| `ui.js` | HUD、罰單卡、圖鑑、模式切換、觸控按鈕 |
| `vehicles.js` / `models.js` / `toon.js` / `vehicle-finish.js` | 車輛與人物模型、車漆和燈具 |
| `city-output.js` / `tyre-wear.js` | 城市明暗調整、信義區車道磨耗 |
| `brake.js` | 煞停與倒車切換 |
| `fleet.js` | 同款車輛與行人合併繪製（效能） |
| `cockpit.js` / `cockpit-trim.js` / `cockpit-sedan.js` | 駕駛座與機車龍頭視角（獨立小場景、後視鏡、雨刷、儀表） |
| `showroom.js` | 車庫的 3D 旋轉展示台與燈光 |
| `share.js` | 罰單卡存成圖片與分享 |
| `progress.js` / `daily.js` | 成就與塗裝、今日任務 |
| `radio.js` / `audio.js` | 廣播跑馬燈、合成音效 |

首頁使用遊戲中星燈夜市旁的實景，詳見[取景方式與車輛來源](docs/key-art.md)。`?mode=stars` 直接進入晴空集星，`?mode=challenge` 直接進入守法挑戰，`?mode=tunnel` 從雪山隧道前出發。`?mode=profile` 顯示三分鐘行駛分析。其他值或省略參數都會進入自由探索。

修改遊戲模組、首頁樣式或網站腳本後，請執行 `python3 tools/build.py`。產生器會依檔案內容更新資源網址，包含遊戲透過 import map 載入的相依模組。

## 測試與 CI

測試環境採用 Node.js 24 或更新版本與 Python 3，不需要額外套件。

```bash
node --test tools/*.test.mjs
```

每次 push 和 pull request，[GitHub Actions](.github/workflows/test.yml) 會跑同一組測試，再重跑 `python3 tools/build.py`。如果產生的檔案和提交的內容不同，檢查就會失敗。送出前請先在本機重跑一次，並提交所有變更。

## 資料來源與正確性

- 罰鍰、記點、吊扣依《[道路交通管理處罰條例](https://law.moj.gov.tw/LawClass/LawAll.aspx?pcode=K0040012)》整理。參考[統一裁罰基準表](https://laws.gov.taipei/Law/LawSearch/LawFileList/FL004456)。實際處罰以適用法規與主管機關裁決為準。
- [遊戲判定與真實法規](https://fines.sectools.tw/game-rules/) · [隱私權政策](https://fines.sectools.tw/privacy/) · [免責聲明](https://fines.sectools.tw/disclaimer/)
- 交通數據頁的數字來自交通部、內政部警政署公開的統計資料，每張圖下方都標了出處連結與資料定義（例如 30 日死亡與 24 小時死亡是不同的數字）。政府開放資料依[政府資料開放授權條款](https://data.gov.tw/license)使用。
- 遊戲裡的城市、街道、店名全部是虛構的。

發現法條或數字有誤？歡迎[開 issue](https://github.com/stwater20/fines/issues) 或直接送 PR 修改 `tools/violations_data.py` / `tools/stats_data.py`。

> 本專案為交通安全教育與娛樂用途，**不構成法律意見**。請遵守交通規則——在遊戲裡被開罰單很好笑，在現實裡不是。

## SecTools.tw 其他作品

罰單物語是 [SecTools.tw](https://sectools.tw/) 的作品之一。遊戲選單的「設定與更多」分頁、城裡的壁面廣告看板和晴空廣播，也會介紹這些鄰居：

| 類型 | 作品 |
|---|---|
| 3D 模擬與小遊戲 | [火車駕駛模擬](https://train.sectools.tw/)・[停好停滿 Park Formosa](https://car.sectools.tw/)・[資安航空](https://airplane.sectools.tw/)・[Roadster Rush 極速電能狂飆](https://tesla-roadster.sectools.tw/)・[戰艦大和](https://ship.sectools.tw/)・[進化狂奔](https://evo.sectools.tw/) |
| 開車族的生活工具 | [計程車跳表估算](https://taxi.sectools.tw/)・[台灣油價預測](https://oil-price.sectools.tw/)・[颱風假機率計算器](https://typhoon.sectools.tw/)・[台灣連假倒數](https://taiwan-holiday-countdown.sectools.tw/)・[台北](https://tpe-trash-countdown.sectools.tw/)／[新北](https://ntpc-trash-countdown.sectools.tw/)垃圾車倒數 |
| 資安工具 | [密碼外洩查詢與強度檢測](https://password.sectools.tw/)・[SecTools 資安工具箱](https://tools.sectools.tw/)・[台灣資安活動倒數](https://taiwan-security-deadlines.sectools.tw/) |

全部作品見 <https://sectools.tw/tools>。站內與遊戲裡的推薦清單都由 `tools/sectools_data.py` 產生。

## 致謝

- [three.js](https://threejs.org/) r160 的 ES module 壓縮版及遊戲使用的附加模組由本站提供，依 [MIT 授權](assets/vendor/three-0.160.0/LICENSE.txt) 隨附。更新版本時請一併更新版本目錄和 `tools/freeway.py` 的 `THREE_PATH`。
- 信義區地圖資料 © [OpenStreetMap 貢獻者](https://www.openstreetmap.org/copyright)，`assets/data/xinyi.json` 以 [ODbL](https://opendatacommons.org/licenses/odbl/) 授權
- [jf 粉圓 Huninn](https://fonts.google.com/specimen/Huninn) 與 [Noto Sans TC](https://fonts.google.com/noto/specimen/Noto+Sans+TC)（SIL Open Font License）
- [Shields.io](https://shields.io/) 徽章

## 維護與授權

由 **[SecTools.tw](https://sectools.tw/)**（第一個繁體中文開源資安推廣網站）維護，Coded by [Sean S. Chen](https://sectools.tw/about/sean)。

程式碼以 [MIT License](LICENSE) 釋出（地圖資料除外，見上方）。覺得好玩或有幫助的話，[到 GitHub 按個星星 ⭐](https://github.com/stwater20/fines) 吧！
