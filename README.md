# 罰單物語 FINES

3D 開放世界交通違規遊戲（Three.js）＋ 台灣交通違規罰單圖鑑（靜態 SEO 頁面）。

- 遊戲：`play/`，程式在 `assets/js/game/`（晴空廣播跑馬燈台詞在 `radio.js`；網址加 `?debug` 可在主控台用 `window.__game` 觸發事件）
- 地圖：`world.js` 是道路幾何、區域與速限（`roadInfo`／`zoneAt`／`roadNameAt`，違規判定靠它，改動要小心）；街景拆在 `streets.js`（街名與分區）、`signage.js`／`roadsigns.js`（國道與路牌）、`city.js`（騎樓、招牌）、`onsen.js`（湯花溫泉街）、`batches.js`／`kit.js`（合併幾何與分區繪製）
- 設計：網站與遊戲介面共用「湯街提燈 × 暖光玻璃」設計變數（`assets/css/site.css` 的 `:root`），標題字體 jf 粉圓（Huninn），內文思源黑體
- 交通學院：`learn/`，內容在 `tools/learn_page.py`，測驗與翻牌互動在 `assets/js/learn.js`
- 違規資料單一來源：`tools/violations_data.py`
- 產生所有頁面、sitemap、OG 圖：`python3 tools/build.py`（需 Pillow 產生 og.png）

罰鍰依《道路交通管理處罰條例》整理，僅供教育與遊戲參考，實際以全國法規資料庫為準。
