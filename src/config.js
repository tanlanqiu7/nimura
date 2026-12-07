// 泥村物語 原型：可調數值集中在這裡，開台實測後直接改這個檔案。
window.NV = window.NV || {};

NV.CONFIG = {
  width: 1920,
  height: 1080,
  font: '"Microsoft JhengHei", "Noto Sans TC", "PingFang TC", sans-serif',

  // 聊天室：填你的 Twitch 頻道名稱（網址 ?channel= 會優先）
  channel: '',
  commandCooldownMs: 3000,     // 同一人指令冷卻（企劃 30 秒，原型先短一點方便測）
  maxSlimes: 150,

  // 畫面 UI
  tipRotateSec: 8,    // 左上指令提示幾秒換一條
  boardShowSec: 20,   // !排行 顯示幾秒

  // 整體遊戲速度（泥球實測 0.5 倍剛好）。幽靈、復活、休息等計時以實際秒數為準，不受影響。
  gameSpeed: 0.5,

  // 薯來姆成長
  maxLevel: 50,
  // 升級所需經驗（Lv1→2 起算，共 49 格）。依企劃書節奏反推（0.5 倍速、無倍率、5 人同區）：
  // Lv5 約 20 分、Lv10 約 1.4 小時、Lv20 約 5 小時、Lv32 約 14 小時、Lv50 約 25 小時。
  // 參考每分鐘經驗 ≈ 30 + 10.8 × 等級（原型實測）。開了蝸林、祭壇和裝備後要重測。
  expTable: [
    120, 210, 310, 590, 1000, 1150, 1320, 1530, 1760, 2040,
    2360, 2730, 3150, 3640, 4200, 4820, 5530, 6310, 7190, 8430,
    9920, 11310, 12580, 13700, 14650, 15410, 15960, 16260, 16300, 16300,
    16300, 16300, 16300, 16300, 16300, 16300, 16300, 16300, 16300, 16520,
    16790, 17100, 17450, 17830, 18250, 18710, 19220, 19780, 20380,
  ],
  expToNext: (lv) => NV.CONFIG.expTable[lv - 1] || Infinity,
  baseStats: (lv) => ({
    maxHp: 60 + 14 * (lv - 1),
    atk: 10 + 2.6 * (lv - 1),
    def: 2 + 1.1 * (lv - 1),
    atkInterval: 1.2,        // 秒
    moveSpeed: 110,          // 像素/秒
  }),

  // 晚加入追趕：倍率 = 1 + 0.2 ×（中位數等級 − 自己等級），最高 5 倍
  catchUpPerLevel: 0.2,
  catchUpMax: 5,

  // 戰鬥
  returnHpRatio: 0.30,         // 戰鬥結束時低於此比例就回村
  partyExpBonusPerPerson: 0.10,
  partyExpBonusMax: 0.30,
  joinBattleRadius: 180,
  maxSlimesPerBattle: 6,

  // 幽靈與復活
  ghostWaitSec: 10,            // 原地等聖光
  reviveSec: 150,              // 回神殿後 2～3 分鐘復活

  // 回村休息
  innHealPerSec: 0.12,         // 每秒回最大體力的比例

  // 訓練場（!練）
  trainExpPerSec: (lv) => 0.6 + 0.25 * lv,

  // 存檔
  autosaveSec: 60,
  saveKey: 'nimura_save_v1',
};
