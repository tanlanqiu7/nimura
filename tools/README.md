# 開發工具（不影響遊戲）

- `sim/`：平衡模擬器（不用瀏覽器）。用法見 [sim/README.md](sim/README.md)。
  - 改完程式先跑 `node tools/sim smoke` 確認沒壞。
- `shot.js`：截圖（需要 playwright）。
- `kitegif.js`：錄遛怪示範 GIF（需要 playwright）。
- `scene/`：場景圖（地圖、建築、雲霧）的畫圖程式，`node tools/scene/build.js` 重出到 `assets/scene/`（需要 playwright）。
