# 開發工具（不影響遊戲）

- `sim/`：平衡模擬器（不用瀏覽器）。用法見 [sim/README.md](sim/README.md)。
  - 改完程式先跑 `node tools/sim smoke` 確認沒壞。
- `mobs/`：一般怪物的長相與動作，`python3 tools/mobs/build.py` 重出 `assets/mobs/` 圖集。
- `shot.js`：截圖（需要 playwright）。
- `kitegif.js`：錄遛怪示範 GIF（需要 playwright）。
- `scene/`：場景圖（地圖、建築、雲霧）的畫圖程式，`node tools/scene/build.js` 重出到 `assets/scene/`（需要 playwright）。
  - `n_建築_等級.png` 是夜晚才疊上去的燈光（位置照 Claude 畫的建築）。建築換成自己的圖時，把同名的 `n_` 圖換成透明的，或另外畫一張。
  - 天氣與日夜的零件在 `scene/paint-weather.js`，擺放、顏色、週期長度在 `src/sky.js` 最上面。網址加 `?sky=off` 關閉、`?sky=night` 固定夜晚。
