# 開發工具（不影響遊戲）

- `sim/`：平衡模擬器（不用瀏覽器）。用法見 [sim/README.md](sim/README.md)。
  - 改完程式先跑 `node tools/sim smoke` 確認沒壞。
- `mobs/`：一般怪物的長相與動作，`python3 tools/mobs/build.py` 重出 `assets/mobs/` 圖集。
- `shot.js`：截圖（需要 playwright）。
- `kitegif.js`：錄遛怪示範 GIF（需要 playwright）。
