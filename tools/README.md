# 模擬與截圖工具（開發用，不影響遊戲）

需要 Node 與 playwright-core（`npm i playwright-core`，放在 repo 外的資料夾），並指定 Chrome 路徑（腳本內為 /usr/bin/google-chrome）。

- `sim.js`：暫停 Phaser 迴圈、用固定 100ms 步長推進，量 1/5/20 隻假觀眾到各等級的時間（換算成預設速度下的實際分鐘）。可重現。
- `rate.js`：把薯來姆鎖在固定等級，量每分鐘經驗，用來反推 config.expTable。
- `shot.js`：開遊戲截圖並印出狀態統計。

腳本內的 file:///home/user/nimura/index.html 路徑依實際位置修改。
