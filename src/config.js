// 泥村物語 原型：可調數值集中在這裡，開台實測後直接改這個檔案。
window.NV = window.NV || {};

NV.CONFIG = {
  width: 1920,
  height: 1080,
  font: '"Microsoft JhengHei", "Noto Sans TC", "PingFang TC", sans-serif',

  // 聊天室：填你的 Twitch 頻道名稱（網址 ?channel= 會優先）
  channel: '',
  commandCooldownMs: 5000,     // 同一人所有指令共用冷卻（主播不受限）
  cmdCooldowns: {             // 各自冷卻（秒），同一組共用
    '!抽,!g,!豪華,!gg': 15, '!洗,!rr': 15, '!捐,!d': 15,
    '!我,!me': 30, '!寶,!r': 30, '!天賦,!tl': 30, '!排行,!rank': 30,
  },
  maxSlimes: 150,

  // 畫面 UI
  tipRotateSec: 8,    // 左上指令提示幾秒換一條
  boardShowSec: 20,   // !排行 顯示幾秒

  // 整體遊戲速度（泥球實測 0.5 倍剛好）。幽靈、復活、休息等計時以實際秒數為準，不受影響。
  gameSpeed: 0.5,

  // 薯來姆成長
  maxLevel: 50,
  // 升級所需經驗（Lv1→2 起算，共 49 格）。用 tools/calibrate.py 跑整局模擬反推（10 人、看半活躍組＝一般觀眾；12-09 第四輪重算）：
  // Lv5 約 20 分、Lv10 約 1.4 小時、Lv20 約 5 小時、Lv32 約 14 小時、Lv50 約 25 小時。
  // 第八輪：Lv15 以後每 5 級一段、段內總量不變，把單級大跳（Lv20→21、Lv23→24、Lv41→42、Lv44→45、Lv47→48 等）抹平（Lv30 前後總量也不變）
  expTable: [
    10, 130, 1350, 140, 650, 7480, 240, 480, 15310, 660,
    390, 20820, 14290, 520, 18640, 18640, 18640, 28750, 44350, 119970,
    185060, 285490, 273830, 262650, 199970, 191810, 183980, 174230, 165000, 153300,
    145170, 137480, 132770, 128220, 113330, 109440, 105690, 120200, 136710, 194160,
    220830, 251160, 232570, 215360, 168620, 156140, 144590, 144590, 144590,
  ],
  // 第五輪：Lv5～20 這段升級需求 ×earlyExpMul（約 −18%），後期不動；planMinPerLevel 同步縮，「N 分鐘經驗」的獎勵不變
  earlyExpMul: 0.82, earlyExpFrom: 5, earlyExpTo: 19,
  lateExpMul: 0.9, lateExpFrom: 30,   // 第八輪：0.75→0.9（假觀眾照真人玩以後 0.75 會到 Lv50；推算 0.9 中位數約 Lv48）
  midExpMul: 0.75, midExpFrom: 20, midExpTo: 29,   // 12-24：Lv20～29 升級需求 ×0.75（經驗表抹平後頭目給的經驗變少，這段卡約 13 小時）；「N 分鐘經驗」的獎勵不變
  earlyMul: (lv) => {
    const C = NV.CONFIG;
    if (lv >= C.earlyExpFrom && lv <= C.earlyExpTo) return C.earlyExpMul;
    if (lv >= C.midExpFrom && lv <= C.midExpTo) return C.midExpMul;
    return lv >= C.lateExpFrom ? C.lateExpMul : 1;
  },
  expToNext: (lv) => (NV.CONFIG.expTable[lv - 1] || Infinity) * NV.CONFIG.earlyMul(lv),
  baseStats: (lv) => ({
    maxHp: 60 + 14 * (lv - 1),
    atk: 10 + 2.6 * (lv - 1),
    def: 2 + 1.1 * (lv - 1),
    atkInterval: 1.2,        // 秒
    moveSpeed: 110,          // 像素/秒
  }),
  // 企劃節奏：每一級預計打幾分鐘（實際分鐘），用來算「約等於打 N 分鐘」的經驗獎勵
  planMinPerLevel: [
    2.9, 4.1, 5.0, 8.1, 11.9, 12.1, 12.5, 13.1, 13.8, 14.8,
    15.9, 17.1, 18.5, 20.1, 21.9, 23.8, 25.9, 28.1, 30.6, 34.3,
    38.6, 42.3, 45.2, 47.4, 48.8, 49.6, 49.6, 48.9, 47.5, 46.0,
    44.7, 43.4, 42.2, 41.0, 40.0, 38.9, 37.9, 37.0, 36.1, 35.8,
    35.5, 35.4, 35.3, 35.3, 35.4, 35.5, 35.8, 36.1, 36.4,
  ],
  expPerMin: (lv) => NV.CONFIG.expToNext(Math.min(lv, 49)) / (NV.CONFIG.planMinPerLevel[Math.min(lv, 49) - 1] * NV.CONFIG.earlyMul(Math.min(lv, 49))),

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

  // 回村休息（旅店各級加速在 data3.js 的 BUILD_FX）
  innHealPerSec: 0.12,         // 每秒回最大體力的比例

  // 需求值（0～100，實際分鐘）
  foodPerMin: 1,               // 在外面每分鐘飽足 −1（大胃王 ×1.5）
  foodReturn: 30,              // 低於 30 攻擊 −10% 並回村吃飯；0 時攻擊 −25%、移速 −20%
  mealMinutes: 1.5,            // 一餐約 N 分鐘收入（沒錢也能吃，只是沒有餐廳 buff）
  moodPerTalk: 10,             // 講話 +10（每分鐘最多一次）
  moodDecayPerMin: 1.7,        // 70 以上 +10%、低於 30 −10%、0 只去訓練場
  moodGraceSec: 600,           // 講話後 10 分鐘內心情不掉（1 小時沒講話：60 分 → 10 分鐘後開始掉）
  // 王之雕像（12-09）：全村累計捐款門檻（10 人基準，隨人數縮放），每階全體全能力 +2%
  statueSteps: [100000, 1200000, 3000000, 5500000, 9000000],   // 模擬：第1階約5小時、第5階約21~22小時
  statueAll: 0.02,
  statueExpRate: 0.2,              // 捐 10 分鐘收入拿 2 分鐘經驗（12-09 第四輪：取消自動捐後只有常 !捐 的人拿，0.5 會把其他人甩開 15 級以上）
  statuePoint: 1,                  // 每捐 1 分鐘收入算 1 點素材貢獻
  statueDonateMinMin: 1,          // !捐 最少要捐 1 分鐘收入（防洗版）
  statueCmdMin: 10,                // !捐 一次捐 10 分鐘收入
  moodExpBonus: 0.20,          // 心情 70 以上經驗 +20%（攻擊 +10%）
  onsenMood: 50,

  // 藥水
  potionSlots: 3,
  potionAt: 0.35,              // 戰鬥中體力低於 35% 自動喝
  potionMinutes: 0.5,          // 一瓶約 N 分鐘收入，回村自動補滿

  // 寶物掉落：每隻怪、每個參戰者各擲一次（依區 1/2/3）。用 tools/treasure.js 量擊殺速度反推：
  // 區域寶物每人在該區約 45 分鐘一個、不限區三區各約 2 小時一個（12-09 第四輪分區調）
  treasureZoneRate: [0.00127, 0.0009, 0.0006],
  treasureAnyRate:  [0.000435, 0.000252, 0.000277],
  bossTreasureTop: 0.25, bossTreasureMvp: 0.50,
  piggyMinutes: 3,             // 小豬撲滿每 10 分鐘存 N 分鐘收入
  churroRegen: 0.004,          // 吉拿棒：每秒回最大體力的比例

  // 隨機事件
  eventEveryMin: [15, 20],
  eliteHpMul: 8,               // 菁英血量＝同級小怪 × 8
  goldenHits: 30,              // 金色薯來姆被打幾下會倒（每下給 1 分鐘收入）
  // 倉庫小偷：等級＝中位數 +2、攻擊 1.2 倍；血量隨回村防守人數（每人 thiefHpPerDefender 倍同級小怪血量，5 隻平分）
  thiefMinMedian: 10,          // 中位數等級到這裡以後才會隨機出現（主播 !事件 不受限）
  // 皮卡卡雷霆審判（第六輪：攻擊 ×2.5、劈參戰人數 1/3 四捨五入、最少 2 人；pikaThunderN 給數字可改回固定人數）
  pikaThunderMul: 3, pikaThunderN: 0, pikaThunderFrac: 1 / 3, pikaThunderMin: 2,
  // 經驗分成權重（第五輪）：補血 ×3、buff ×1
  expHealWeight: 3, expBuffWeight: 1, expTankWeight: 2,
  expShareEqual: 0.5,    // 第六輪：經驗 50% 平分＋50% 照貢獻
  thiefCount: 5, thiefLvAdd: 2, thiefAtkMul: 1.2, thiefHpPerDefender: 15, thiefReward: 30, thiefSteal: 0.05,
  choiceMin: 15,
  rerollMinutes: 5,            // 洗天賦：身上每 1 個天賦多 5 分鐘收入

  // 怪物比自己低 5 級以上，每低 1 級經驗 −10%，最低 30%
  lowLevelExpFrom: 5, lowLevelExpStep: 0.10, lowLevelExpMin: 0.30,
  // 每隻怪各素材掉 1 個的機率（12-09 定案：金蝦粉多、後區也掉前區素材）
  materialRates: {
    1: { powder: 0.12 },
    2: { wood: 0.07, powder: 0.06 },
    3: { chaos: 0.04, wood: 0.04, powder: 0.04 },
  },

  // 小怪強度與掉錢：第三階段加了藥水、天賦、寶物後太安全、錢太多，模擬後調整
  // 12-09 第四輪：小怪的等級加成微降（全脆皮隊也打得動），菁英、怪物潮、頭目、小偷維持原本兇度（要前後排）
  monsterAtkPerLv: 0.015,
  monsterAtkMul: (lv) => 1.15 + NV.CONFIG.monsterAtkPerLv * lv,
  fierceAtkMul: (lv) => 1.15 + 0.02 * lv,
  // 遠程脆皮（巫師、獵手、遊俠）打小怪時被怪攻擊會自動後退躲開：只在自己站位附近的小範圍內移動
  kiteJobs: ['wizard', 'hunter', 'ranger'],
  kiteCdSec: 6,          // 兩次後退至少隔幾秒（遊戲秒），避免來回抖動
  kiteBack: 55,          // 後退距離（像素），離自己的站位最多這麼遠
  kitePauseSec: 2.5,    // 退完要重新瞄準，延後 N 秒才攻擊（遛怪的代價：不太會倒，但打得比較慢）
  chaseSpeed: 80,        // 第五輪：脆皮後退時怪追過去的速度（像素/遊戲秒）
  chaseGap: 40,          // 追到離脆皮多近停下（怪站在脆皮右邊）
  kiteSide: 28,          // 已經在後排時只左右（上下）小移，最多偏 N 像素
  zoneGoldMul: { 3: 1.1 },      // 12-09 第四輪：祭壇怪變硬，掉錢 +10%
  monsterGoldMul: (lv) => Math.max(0.22, 0.6 - 0.0075 * lv) * (lv >= 20 && lv <= 45 ? 1.15 : 1),   // 讓打怪實際收入接近 incomePerMin；第六輪 Lv20～45 +15%

  // 暴擊
  baseCrit: 0.05, baseCritDmg: 1.5, maxCrit: 0.6, maxCritDmg: 2.5, maxDodge: 0.5,

  // 轉職
  job1Level: 5,
  job2Level: 20,

  // 裝備：每 5 級一階；鍛造屋 1/2/3/4 級可買到的最高階
  equipTiers: [1, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50],
  smithyCap: [0, 15, 30, 45, 50],
  equipPriceMinutes: 5,                     // 一格約打 N 分鐘的收入
  // 估計每分鐘收入（實際分鐘、預設速度），用來定價；模擬後更新
  incomePerMin: (lv) => 30 * Math.max(1, lv),
  equipStats: {
    weaponAtk: (T) => 2 + 0.9 * T,          // 再乘武器攻擊倍率
    armorHp: (T) => 8 + 4.5 * T,
    hatDef: (T) => 1 + 0.4 * T,
    shoesMove: (i) => 0.02 * (i + 1),       // i＝第幾階（0 起）
    shoesDodge: (i) => 0.008 * (i + 1),
  },

  // 建築
  buildCostMul: 1.0,   // 一局 25 小時版本預計 ×0.8，模擬後決定
  // 第八輪：建築花費（頭目素材以外）×（過去 1 小時平均在線人數 ÷ buildCostRefN），最低 buildCostMinMul、最高 1。在線＝1 小時內有講話（同頭目集合）
  buildCostRefN: 10, buildCostMinMul: 0.5, onlineSampleSec: 60,
  buildCostWarmupSec: 1800,   // 每次開台前 30 分鐘原價，之後用已記到的平均（滿 1 小時後就是過去 1 小時平均）
  voteSec: 90,                              // 投票時間（實際秒）
  voteCooldownSec: 120,                     // 投票結束後多久才能開下一次
  voteRetrySec: 900,                        // 選「再存一下」後，素材沒變多的話多久再問

  // 頭目
  bossSummonNeed: 3,                        // 1 分鐘內幾人打 !BOSS
  bossSummonWindowSec: 60,
  bossCooldownSec: 3600,                    // 三區共用冷卻
  bossGatherMaxSec: 180,
  bossGatherRatio: 0.8,
  bossActiveSec: 3600,                      // 1 小時內有講話才算活躍、會去集合
  bossTimeLimitSec: 300,                    // 戰鬥限時
  // 第七輪：頭目人數分檔（血量照人數加以後再乘檔位係數；三隻頭目共用，太難太易就改該頭目的 hpMul）。召喚要 3 人，第一檔就是 3 人。[人數上限, 係數]，最後一檔 999＝以上都算
  bossTiers: [[3, 0.55], [6, 0.75], [9, 1.15], [999, 1.35]],
  bossTier: (n) => {
    const T = NV.CONFIG.bossTiers; let lo = 1;
    for (const [hi, mul] of T) { if (n <= hi) return { lo, hi, mul, label: lo === 1 ? hi + ' 人' : hi >= 999 ? lo + ' 人以上' : lo + '～' + hi + ' 人' }; lo = hi + 1; }
    return { lo: 1, hi: 999, mul: 1, label: '' };
  },
  // 千松雷縮殼：每 shellEvery 秒縮 shellSec 秒，期間受傷 ×shellDmg、每秒回 shellHeal 最大血量
  roarEvery: 20, roarMul: 0.6, roarStun: 2,   // 千松雷蝸雷亂吼：每 roarEvery 秒打全體 攻擊×roarMul 並暈 roarStun 秒
  shellEvery: 30, shellSec: 8, shellDmg: 0.2, shellHeal: 0,   // 第七輪：縮殼不回血（原本每秒 1%），血量倍率維持 1.8
  bossHpPerPlayer: 18,                      // 頭目血量＝同等級小怪 × 這個 × 參加人數（至少 3 人）
  bossAtkMul: 2.6,
  bossGoldMinutes: 30, bossExpMinutes: 20,  // 獎勵約等於打 N 分鐘
  bossTopBonus: 0.5,                        // 三榜前 3 名金幣 +50%

  // 存檔
  autosaveSec: 60,
  saveKey: 'nimura_save_v1',
  hofKey: 'nimura_hall_of_fame',            // 名人堂（跨局）
  skinKey: 'nimura_skins',                  // 扭蛋造型（跨場，綁 Twitch 帳號）
};
