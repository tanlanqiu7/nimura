# 泥村物語 平衡模擬器

不開瀏覽器，直接在 Node 裡跑遊戲本體（`src/` 同一份程式碼，畫面換成空殼）。一局 25 小時約 25～35 秒，4 核心可以同時跑 4 局。只需要 Node 18 以上，不用安裝任何套件。

## 常用指令

```bash
node tools/sim list                                  # 列出所有劇本
node tools/sim run season                            # 跑劇本，產出報告（tools/sim/out/日期_名稱/report.md、.docx）
node tools/sim run season --runs 8 --viewers 7       # 命令列臨時改條件
node tools/sim run season --set CONFIG.lateExpMul=1.0 --set BOSSES.0.hpMul=0.8
node tools/sim compare season --ref main             # 改前（git 的 main）vs 改後（目前程式），同一批種子
node tools/sim compare season --set CONFIG.lateExpMul=1.0   # 原本 vs 改這個數值
node tools/sim tune tune-abyko                       # 自動反推數值（二分搜尋）
node tools/sim smoke                                 # 冒煙測試：改完程式跑 4 局，確認沒壞、數字沒意外跑掉
node tools/sim baseline                              # 把目前結果存成冒煙測試的基準線
node tools/sim selftest                              # 模擬器自己的檢查
```

其他參數：`--seed 起始種子`、`--hours 小時`、`--jobs 平行數`、`--quiet` 不印每局進度。

## 內建劇本（scenarios/）

| 檔名 | 內容 |
|---|---|
| season | 整局 10 人 25 小時（最後一次整局模擬的假設） |
| season-mix | 10／7／5 人一起比 |
| sessions | 分 5 場各 5 小時，中間存檔→重開→讀檔（短局多場、永久版） |
| online | 在線人數會變動、有人中途來去 |
| pika-fixed | 皮卡卡固定狀態（取代舊 pika.js） |
| pika-real / abyko-real | 從整局的真實狀態開打（大家第一次決定召喚的那一刻） |
| party / jobs | 組隊組合、職業平衡（取代舊 party.js、jobs.js） |
| tune-abyko / tune-exp | 反推範例 |
| smoke | 冒煙測試用 |

## 劇本格式

劇本是一個 .js 檔，可以放在 `scenarios/` 或任何地方（`run 路徑/檔名.js`）。

```js
module.exports = {
  name: '整局 10 人', description: '…',
  type: 'season',              // season 整局｜fight 頭目戰｜party 組隊
  viewers: 10, hours: 25,      // 或 sessions: [5, 5, 5, 5, 5]（分場，中間存讀檔）
  runs: 8, seed: 1,            // 跑幾個種子（同種子＝同結果；比較時各組用同一批種子）
  patches: { 'CONFIG.lateExpMul': 1.0, 'BOSSES.0.hpMul': 0.8 },   // 暫時改數值（路徑從 NV 開始）
  patch: (NV, world) => { /* 複雜的改法 */ },
  audience: {
    groups: [ { key: 'active', name: '活躍', share: 0.3, talkEvery: [300, 300], actEvery: [600, 600], firstAct: [600, 600] }, … ],
    online: [[0, 6], [1, 10], [4, 10], [5, 7]],    // 在線人數曲線（小時, 人數），不給＝全部從頭待到尾
    joinSpread: 300,                                // 開台時幾秒內陸續 !加入
  },
  behaviors: { special: { off: true }, boss: { firstLevel: { 3: 44 } } },   // 關掉或調整行為模組
  probes: ['pace', 'boss'],    // 只開某些統計（不給＝全開）
  sweep: { viewers: [10, 7, 5], 'CONFIG.lateExpMul': [0.9, 1.0] },          // 各種組合全跑
  variants: [{ label: '原本' }, { label: '血 0.8', 'BOSSES.0.hpMul': 0.8 }], // 明確列出幾組
  targets: [{ metric: 'fight.winRate', label: '勝率', min: 0.4, max: 0.6 }],  // 追加目標（false＝不用預設目標表）
};
```

頭目戰劇本另外有：

- `setup`：手動狀態（`viewers`、`buildings: 'max'`、`statue`、`level`、`jobs: 'tier2'`、`gear: 'max'`、`talents: 'none'`、`treasures`）。`setupEach` 是每一場開打前再套一次（例如等級）。
- `from: { season: { viewers: 10, hours: 30 }, at: 'summon:3' }`：先跑整局，在那一刻存下真實狀態，從那裡分身打很多場。`at` 可以是 `summon:區號`（假觀眾第一次決定召喚）、`hour:14`、`level:45`（全體中位數）或函式。
- `fight: { boss: 3, fighters: 8, curse: true, giveGold: 60 }`、`repsPerStart`（每個起點打幾場）。
- `reps: { min: 30, max: 120, ci: 0.12 }`：跑夠就停，勝率 95% 區間半寬小於 ci 就停。

反推劇本加 `tune: { path: 'BOSSES.0.hpMul', lo: 0.6, hi: 1.2, metric: 'fight.winRate', target: 0.5, iters: 4 }`。能用的 metric 名稱在每份報告最後的「全部數字」。

## 目標表（targets.js）

企劃目標寫在 `targets.js`，每份報告最上面自動對照，標 ✅ 或 ⚠️。目標改了就改這個檔。

## 加新東西

- **新指令**：在 `behaviors/viewer.js`（每個人做決定時）或 `behaviors/group.js`（全體一起，例如投票）加一個模組，放進 `behaviors/index.js` 的清單。假觀眾只能打字，所以寫的是「什麼時候打什麼指令」。報告的「經濟與指令」會列出遊戲有、但假觀眾沒用到的指令，提醒要不要補。
- **新統計**：在 `probes/` 加一個模組（格式見 `probes/season.js` 開頭），放進 `probes/index.js`。用 `w.wrap('類別.方法', (next, self, args) => …)` 掛在遊戲函式上；名稱找不到時報告最上面會警告，不會默默變成 0。
- **遊戲新增 .js 檔**：只要加在 `index.html` 的 `<script src="src/…">`，模擬器會自動載入。

## 跟舊工具的差別

- 舊的 season.js、pika.js、party.js、jobs.js、calibrate.py 已拿掉（git 歷史裡還有）。截圖、GIF（shot.js、kitegif.js）還是用瀏覽器。
- 假觀眾改成真的打指令，會受指令冷卻影響；召喚頭目改成幾個人打 `!boss` 湊人數（不是直接呼叫）。
- 遊戲裡只跟畫面有關的計時器（面板、提示輪播、卡片關閉）不跑；`refreshStats` 每 2 秒照跑。
- 2026-12-18 跟舊工具比對：整局各 4 局（等級、頭目、建築、小偷、食物藥水）、皮卡卡固定狀態各 80 場，結果落在同一範圍。
