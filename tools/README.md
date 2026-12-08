# 模擬與截圖工具（開發用，不影響遊戲）

需要 Node 與 playwright（`npm i playwright` 並安裝 Chromium）。

- `season.js [人數] [小時]`：整局模擬。假觀眾從 Lv1 開始，每 10 分鐘自動轉職、!買、換到打得動的最遠區、隨機投票，中位數等級到頭目等級 −2 就召喚頭目。印出中位數等級到達時間、建築與頭目事件、隨機事件、倒地次數，以及各區寶物多久掉一個（用來反推 `config.treasureZoneRate`／`treasureAnyRate`）。假觀眾每 5 分鐘講一句話（心情維持高檔）。
- `jobs.js [人數] [分鐘] [等級]`：職業平衡。同職業 N 隻鎖在固定等級、穿滿當級裝備，量每小時經驗、金幣、倒地。
- `calibrate.py [人數]`：跑一次整局模擬，依結果反推 `config.expTable`，讓升級節奏接近企劃（Lv5 20 分、Lv20 5 小時、Lv50 25 小時），直接寫回 config.js。跑 2～3 次會收斂。
- `sim.js`、`rate.js`、`shot.js`：第一階段留下的舊工具（用 google-chrome + playwright-core）。
