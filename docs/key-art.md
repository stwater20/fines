# 首頁畫面與車輛來源

[星燈夜市前的晴空小車](../assets/img/market.webp) 是從遊戲擷取的畫面。首頁沿用[遊戲字標](../assets/img/wordmark.svg)。三個模式都會讀取車庫存檔，第一次遊玩時使用紅色的晴空小車。

## 取景方式

- 打開 `/play/?debug`，使用預設紅色塗裝，切換至夜晚並開啟頭燈。在中正路星燈夜市旁取景，車身朝向東方。車的位置為 `x = -78`、`z = 103`。
- 暫停車流，隱藏操作介面，將鏡頭放在 `(x - 5.1, 1.55, z + 3.8)`，朝向 `(x, 1.2, z)`。垂直視角為 41 度，鏡頭繞自身 Z 軸轉動 0.042 弧度。
- 以 1920 × 1080 擷取畫面，用 Chromium 輸出品質 90 的 WebP。首頁的深色漸層和網點由 [home.css](../assets/css/home.css) 加上。下方的[白天](screenshots/game.jpg)、[夜間](screenshots/night.jpg)和[車庫](screenshots/garage.jpg)截圖保留遊戲介面。

## 車款參考紀錄

玩家預設車由 [vehicles.js](../assets/js/game/vehicles.js) 的 `sportsCar()` 組裝。[車身模型](../assets/js/game/models.js) 使用《星港夜騎》的車身截面做法。輪圈、車漆、車窗反光和 FIN-2026 車牌由程式產生。車庫沿用 `sakura` 編號，保留原有存檔與配色。

[早期插畫製作紀錄](https://github.com/stwater20/fines/blob/849b0ad/docs/key-art.md) 提到復古 MINI。紅色車身、白色車頂和圓燈的組合與 [MINI 的品牌造型](https://www.press.bmwgroup.com/usa/article/detail/T0157784EN_US/introducing-the-new-mini-the-new-original?language=en_US) 有相似之處。[上一版寫實宣傳圖](https://github.com/stwater20/fines/blob/d318343/docs/key-art.md) 則提到 BMW M3。這兩版宣傳圖都已從首頁撤下。
