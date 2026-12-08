# 罰單物語 FINES

3D 開放世界交通違規遊戲（Three.js）＋ 台灣交通違規罰單圖鑑（靜態 SEO 頁面）。

- 遊戲：`play/`，程式在 `assets/js/game/`（晴空廣播跑馬燈台詞在 `radio.js`；網址加 `?debug` 可在主控台用 `window.__game` 觸發事件）
- 交通學院：`learn/`，內容在 `tools/learn_page.py`，測驗與翻牌互動在 `assets/js/learn.js`
- 違規資料單一來源：`tools/violations_data.py`
- 產生所有頁面、sitemap、OG 圖：`python3 tools/build.py`（需 Pillow 產生 og.png）

罰鍰依《道路交通管理處罰條例》整理，僅供教育與遊戲參考，實際以全國法規資料庫為準。
