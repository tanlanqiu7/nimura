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
  expScale: 3.2,             // 升級所需經驗倍率（目標：開荒約 20 分鐘到 Lv5）
  expToNext: (lv) => Math.floor(20 * NV.CONFIG.expScale * Math.pow(lv, 1.6)),   // 前快後慢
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
