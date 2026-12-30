# 首頁畫面與車輛來源

首頁星燈夜市的[黃昏](../assets/img/market-dusk.webp)、[白天](../assets/img/market-day.webp)、[夜晚](../assets/img/market.webp)與[雨天](../assets/img/market-rain.webp)均取自遊戲。首頁沿用[遊戲字標](../assets/img/wordmark.svg)。一般駕駛使用車庫存檔，預設為紅色晴空小車。警察出勤時會換成警車。

## 取景方式

- 打開 `/play/?debug`，使用預設紅色塗裝，分別切換四種時段與天氣。在中正路星燈夜市旁取景，車身朝向東方。車的位置為 `x = -78`、`z = 103`。
- 暫停車流，隱藏操作介面，將鏡頭放在 `(x - 5.6, 1.62, z + 4.15)`，朝向 `(x, 1.31, z)`。垂直視角為 40 度，鏡頭繞自身 Z 軸轉動 0.04 弧度。
- 以 1920 × 1200 擷取畫面，用 Chromium 輸出品質 91 的 WebP。首頁的深色漸層和網點由 [home.css](../assets/css/home.css) 加上。下方的[白天](screenshots/game.jpg)、[夜間](screenshots/night.jpg)和[車庫](screenshots/garage.jpg)截圖保留遊戲介面。

同樣的四種環境可切換[警察](../assets/img/police-dusk.webp)與[行人](../assets/img/walk-dusk.webp)身分，輸出尺寸相同，品質 89。只在切換時才載入對應實景。

- 警車位於 `(-36, 103)`，面向東，鏡頭位於 `(-30.4, 1.36, 107.5)`，朝向 `(-36, 1.3, 103)`，視角 38 度，鏡頭轉動 -0.04 弧度。
- [行人](screenshots/walk.jpg)位於 `(-145, 109.1)`，面向第一件人行道停車案例，鏡頭位於 `(-147.6, 1.91, 108.15)`，朝向 `(-141.7, 1.58, 108.7)`，視角 45 度。行人與檢舉 NPC 的服裝、臉部、手機及關節由 [people.js](../assets/js/game/people.js) 產生。

## 車款參考紀錄

玩家預設車由 [vehicles.js](../assets/js/game/vehicles.js) 的 `sportsCar()` 組裝。[車身模型](../assets/js/game/models.js) 使用《星港夜騎》的車身截面做法。輪圈、車漆、車窗反光和 FIN-2026 車牌由程式產生。車庫沿用 `sakura` 編號，保留原有存檔與配色。

[早期插畫製作紀錄](https://github.com/stwater20/fines/blob/849b0ad/docs/key-art.md) 提到復古 MINI。紅色車身、白色車頂和圓燈的組合與 [MINI 的品牌造型](https://www.press.bmwgroup.com/usa/article/detail/T0157784EN_US/introducing-the-new-mini-the-new-original?language=en_US) 有相似之處。[上一版寫實宣傳圖](https://github.com/stwater20/fines/blob/d318343/docs/key-art.md) 則提到 BMW M3。這兩版宣傳圖都已從首頁撤下。
