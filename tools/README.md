# 模擬與截圖工具（開發用，不影響遊戲）

需要 Node 與 playwright（`npm i playwright` 並安裝 Chromium）。

- `season.js [人數] [小時]`：整局模擬。假觀眾從 Lv1 開始，每 10 分鐘自動轉職、!買、換到打得動的最遠區、隨機投票，中位數等級到頭目等級 −2 就召喚頭目。印出中位數等級到達時間、建築與頭目事件、隨機事件、倒地次數，以及各區寶物多久掉一個（用來反推 `config.treasureZoneRate`／`treasureAnyRate`）。假觀眾每 5 分鐘講一句話（心情維持高檔）。
- 環境變數：`PIKA=45` 假觀眾在中位數幾級挑戰皮卡卡；`PIKATEST=44,46,48 PIKAREPS=4 PIKAHP=1.275,1.7` 整局跑完後強制打皮卡卡量勝率；`NODONATE=1` 活躍組不 !捐；`HIT=active` 升級節奏改看活躍組（預設看半活躍組）。
- `party.js [分鐘] [等級] [組合...]`：指定隊伍組合（例如 knight,priest,wizard,hunter,ranger,assassin），印每小時經驗、倒地、遠程後退次數，以及各職業的經驗分成和 傷害/承傷/補血 佔全隊的比例。`REPS=3` 重複取平均，`CFG='{"kitePauseSec":3}'` 暫時改 config。
- `jobs.js [人數] [分鐘] [等級]`：職業平衡。同職業 N 隻鎖在固定等級、穿滿當級裝備，量每小時經驗、金幣、倒地。
- `calibrate.py [人數]`：跑一次整局模擬，依結果反推 `config.expTable`，讓（半活躍組的）升級節奏接近企劃（Lv5 20 分、Lv20 5 小時、Lv50 25 小時），直接寫回 config.js。跑 2～3 次會收斂。
- `sim.js`、`rate.js`、`shot.js`：第一階段留下的舊工具（用 google-chrome + playwright-core）。
