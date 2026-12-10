// 泥村物語 原型：第三階段資料（天賦、寶物、建築各級效果、扭蛋、隨機事件）。名稱與數值對應企劃書 v0.3，直接改這裡。
window.NV = window.NV || {};

// ---------- 天賦 ----------
// cat：pos 正面、neg 純負面、mix 有好有壞、rare 超稀有（抽法：rare 1%、neg 15%、mix 15%、pos 69%）
// s＝固定加成（攻擊 atk、防禦 def、HP hp、攻速 spd、移速 move、閃避 dodge、暴擊 crit、暴傷 critDmg、經驗 exp、金幣 gold、掉寶 drop、全能力 all、藥水欄 potion）
// 沒寫在 s 裡的（跟區域、職業、頭目、聊天有關的）在 perks.js 依 key 判斷
NV.TALENTS = [
  // 通用
  { key: 'strong',   name: '力大',   cat: 'pos', desc: '攻擊 +10%', s: { atk: 0.10 } },
  { key: 'tough',    name: '皮糙',   cat: 'pos', desc: '防禦 +10%', s: { def: 0.10 } },
  { key: 'beefy',    name: '肉厚',   cat: 'pos', desc: 'HP +15%', s: { hp: 0.15 } },
  { key: 'quickHand',name: '快手',   cat: 'pos', desc: '攻速 +10%', s: { spd: 0.10 } },
  { key: 'longLeg',  name: '腿長',   cat: 'pos', desc: '移速 +30%', s: { move: 0.30 } },
  { key: 'slippery', name: '滑溜',   cat: 'pos', desc: '閃避 +10%', s: { dodge: 0.10 } },
  { key: 'hawk',     name: '鷹眼',   cat: 'pos', desc: '暴擊率 +10%', s: { crit: 0.10 } },
  { key: 'studious', name: '好學',   cat: 'pos', desc: '經驗 +10%', s: { exp: 0.10 } },
  { key: 'copper',   name: '銅香味', cat: 'pos', desc: '金幣 +15%', s: { gold: 0.15 } },
  { key: 'unyield',  name: '不屈',   cat: 'pos', desc: '倒下後復活時間 −50%' },
  { key: 'lucky',    name: '好運',   cat: 'pos', desc: '掉寶率 +10%', s: { drop: 0.10 } },
  { key: 'cozy',     name: '安逸',   cat: 'pos', desc: '在村裡回血 +50%' },
  { key: 'pillbox',  name: '藥罐子', cat: 'pos', desc: '藥水欄 +1', s: { potion: 1 } },
  // 區域
  { key: 'fan',      name: '忠實粉絲', cat: 'pos', desc: '在金蝦平原攻擊 +20%' },
  { key: 'loveTaste',name: '愛之味',   cat: 'pos', desc: '在迷霧蝸林經驗 +10%、掉寶率 +5%' },
  { key: 'mountain', name: '不動如山', cat: 'pos', desc: '在渾沌祭壇受到傷害 −25%' },
  { key: 'myopia',   name: '近視',     cat: 'neg', desc: '在迷霧蝸林命中 −20%' },
  { key: 'restless', name: '浮躁',     cat: 'neg', desc: '在渾沌祭壇攻擊 −15%' },
  // 職業
  { key: 'brave',    name: '勇敢',   cat: 'pos', desc: '守衛系防禦 +20%' },
  { key: 'sharpEye', name: '銳目',   cat: 'pos', desc: '弓箭手系暴擊 +15%' },
  { key: 'bookworm', name: '書蟲',   cat: 'pos', desc: '學者系技能傷害 +20%' },
  { key: 'nimble',   name: '靈巧',   cat: 'pos', desc: '盜賊系閃避 +15%' },
  { key: 'lateBloom',name: '大器晚成', cat: 'mix', desc: '2 轉前經驗 −10%，2 轉後全能力 +10%' },
  // 頭目
  { key: 'headHunter', name: '獵頭者', cat: 'pos', desc: '對頭目傷害 +25%' },
  { key: 'inspire',  name: '鼓舞者', cat: 'pos', desc: '頭目戰時全場攻擊 +10%（不疊加）' },
  { key: 'coward',   name: '膽小鬼', cat: 'mix', desc: '頭目戰傷害 −10%，但頭目最後才打你' },
  // 聊天與群體
  { key: 'chatty',   name: '話癆',   cat: 'pos', desc: '10 分鐘內有講話攻擊 +15%' },
  { key: 'lurker',   name: '潛水者', cat: 'pos', desc: '訓練場掛機經驗 +50%' },
  { key: 'crowd',    name: '愛熱鬧', cat: 'pos', desc: '同區每多一隻薯來姆攻擊 +2%（最多 +20%）' },
  { key: 'loner',    name: '獨行俠', cat: 'pos', desc: '同區薯來姆少於 3 隻時攻擊 +25%' },
  // 混合與負面
  { key: 'glass',    name: '玻璃大砲', cat: 'mix', desc: '攻擊 +20%，防禦 −20%', s: { atk: 0.20, def: -0.20 } },
  { key: 'careful',  name: '慎重勇者', cat: 'mix', desc: '移速 −30%，攻擊 +15%', s: { move: -0.30, atk: 0.15 } },
  { key: 'bigEater', name: '大胃王',   cat: 'mix', desc: '飽足掉得快，吃飽 buff 加倍' },
  { key: 'lost',     name: '路痴',     cat: 'mix', desc: '出門 20% 機率走錯區域' },
  { key: 'glutton',  name: '貪吃',     cat: 'mix', desc: '休息時間 +50%，吃飽回來攻擊 +20% 5 分鐘' },
  { key: 'lazy',     name: '懶散',     cat: 'neg', desc: '經驗 −15%', s: { exp: -0.15 } },
  { key: 'spender',  name: '敗家',     cat: 'neg', desc: '花錢多 25%' },
  { key: 'dull',     name: '遲鈍',     cat: 'neg', desc: '攻速 −10%', s: { spd: -0.10 } },
  { key: 'weak',     name: '軟弱',     cat: 'neg', desc: '防禦 −10%', s: { def: -0.10 } },
  { key: 'limp',     name: '手軟',     cat: 'neg', desc: 'HP 低於 50% 時攻擊 −15%' },
  // 超稀有
  { key: 'king',     name: '王之認可',       cat: 'rare', desc: '全能力 +10%', s: { all: 0.10 } },
  { key: 'diva',     name: '宇宙歌姬之祝福', cat: 'rare', desc: '金幣、經驗、掉寶率 +10%', s: { gold: 0.10, exp: 0.10, drop: 0.10 } },
];
NV.TALENT_RATES = { rare: 0.01, neg: 0.15, mix: 0.15, pos: 0.69 };
NV.TALENT_MAX = 5;

// ---------- 寶物 ----------
// 編號＝陣列順序 +1（!寶 編號）。src：any 不限區、1/2/3 該區掉、boss 頭目（bossZone）。
// c＝收藏加成（每升一級多 0.5 倍）；配戴效果在 perks.js 依 id 判斷
NV.TREASURES = [
  { name: '紅寶石護符', src: 'any', c: { def: 0.03 },     desc: '每趟出門被打倒時 25% 原地復活一次' },
  { name: '金色卷軸',   src: 'any', c: { gold: 0.03 },    desc: '金幣 +15%，同區最低等的也拿 30% 經驗' },
  { name: '羽毛筆',     src: 'any', c: { hp: 0.03 },      desc: '經驗 +15%，同區最低等的也拿 30% 金幣' },
  { name: '王之披風',   src: 'any', c: { move: 0.03 },    desc: '頭目集合移速翻倍，到場後全場攻擊 +5%' },
  { name: '王之長槍',   src: 'any', c: { atk: 0.03 },     desc: '對頭目傷害 +20%' },
  { name: '彈彈蝦球',   src: 1, c: { atk: 0.02 },   desc: '進打怪區 5 分鐘內攻擊 +20%' },
  { name: '吉拿棒',     src: 1, c: { spd: 0.02 },   desc: '在打怪區也會慢慢回血' },
  { name: '神秘唱片',   src: 1, c: { def: 0.02 },   desc: '升級時回滿血，全能力 +5% 5 分鐘' },
  { name: '黃金布丁',   src: 1, c: { crit: 0.02 },  desc: '心情掉得慢一半，抵銷「浮躁」' },
  { name: '閃亮蝦殼',   src: 1, c: { dodge: 0.02 }, desc: '被打時 10% 立刻反擊一下' },
  { name: '小蝸殼',     src: 2, c: { def: 0.02 },   desc: '移速 −20%，防禦 +20%' },
  { name: '優酪乳',     src: 2, c: { spd: 0.02 },   desc: '藥水效果 +30%' },
  { name: '古歌地圖',   src: 2, c: { move: 0.02 },  desc: '往返村莊時間 −50%，抵銷「路痴」' },
  { name: '燈籠果',     src: 2, c: { crit: 0.02 },  desc: '攻擊 10% 疊攻速 +5%（最多 6 層、15 秒）' },
  { name: '小豬撲滿',   src: 2, c: { dodge: 0.02 }, desc: '每 10 分鐘自動存一筆金幣，掛機也有' },
  { name: '雷火冥燈',   src: 3, c: { spd: 0.02 },   desc: '放技能後攻速 +20% 5 秒' },
  { name: '水晶球',     src: 3, c: { exp: 0.01 },   desc: '洗天賦費用 −50%' },
  { name: '狐狸毛',     src: 3, c: { dodge: 0.02 }, desc: '掉寶率 +10%' },
  { name: '怪物課本',   src: 3, c: { critDmg: 0.05 }, desc: '對每隻怪的第一下傷害 1.5 倍' },
  { name: '渾沌符石',   src: 3, c: { spd: 0.02 },   desc: '全能力 +10%，同區每有 1 人戴就 −2%' },
  { name: '炸蝦髮夾',   src: 'boss', bossZone: 1, c: { all: 0.01 }, desc: '同區全體全能力 +1%（多人戴可疊）' },
  { name: '綠色巨殼',   src: 'boss', bossZone: 2, c: { all: 0.01 }, desc: '被打時 10% 完全免疫' },
  { name: '豪賭領巾',   src: 'boss', bossZone: 3, c: { all: 0.01 }, desc: '攻擊 15% 傷害翻倍、10% 落空' },
  { name: '牧捲',       src: 'boss', bossZone: 1, c: { hp: 0.05 },   desc: '無效果但是很可愛' },
  { name: '小毛',       src: 'boss', bossZone: 2, c: { def: 0.05 },  desc: '無效果但是小毛死了555' },
  { name: '金蘋果',     src: 'boss', bossZone: 3, c: { move: 0.05 }, desc: '無效果但是看起來很好吃' },
];
NV.TREASURES.forEach((t, i) => { t.id = i + 1; });
NV.TREASURE_MAX_LV = 3;            // 短局版最高 +3
NV.STAT_NAMES = { atk: '攻擊', def: '防禦', hp: 'HP', spd: '攻速', move: '移速', dodge: '閃避', crit: '暴擊',
  critDmg: '暴傷', exp: '經驗', gold: '金幣', drop: '掉寶', all: '全能力' };

// ---------- 建築各級效果（索引＝等級，0 級＝沒蓋） ----------
NV.BUILD_FX = {
  temple:   { revive: [0, 0, 0.15, 0.30, 0.50] },            // 復活時間 −%
  inn:      { rest: [0, 0, 0.25, 0.50, 1.00] },              // 休息速度 +%
  food:     { atk: [0, 0, 0.05, 0.08, 0.12], min: 10 },      // 2 級起變餐廳，吃飽 buff 攻擊 +%，持續分鐘
  potion:   { heal: [0, 0.20, 0.25, 0.30, 0.35] },           // 藥水補最大體力 %（模擬後比企劃少 5%）
  training: { exp: [0, 0.30, 0.40, 0.50, 0.60] },            // 掛機經驗＝正常打怪的 %
  altar:    { bonus: [0, 0, 0.10, 0.20, 0.30], extraMat: 3, treasure: [0, 0, 0.05, 0.10, 0.15] },
  fortune:  { off: [0, 0, 0.15, 0.30, 0.50] },               // 洗天賦費用 −%
  onsen:    { all: [0, 0.03, 0.05, 0.07, 0.10], min: 10 },   // 泡完全能力 +%
  museum:   { per: [0, 0.005, 0.0075, 0.01, 0.015] },        // 全村每收集 1 種寶物，全體收藏加成 +%
  gacha:    { off: [0, 0, 0.10, 0.20, 0.30] },               // 扭蛋價格 −%
};

// ---------- 特殊食物／藥水（第五輪）：食物 !吃 名稱（餐廳）、飲料 !喝 名稱（藥水鋪） ----------
// 價格＝買的人等級的每分標準收入 × min（畫面顯示真實金額）。同一種不能疊加；吉拿棒與詛咒優酪乳互斥。
NV.SPECIALS = [
  { key: 'carrot', name: '紅蘿蔔汁',   icon: '🥕', shop: 'potion', lv: 2, min: 30, sec: 3600, alias: ['紅蘿蔔', '蘿蔔汁', '蘿蔔'],
    desc: '60 分鐘內飽足不下降' },
  { key: 'curse',  name: '詛咒優酪乳', icon: '😈', shop: 'potion', lv: 3, min: 40, sec: 1800, alias: ['詛咒', '詛咒優格'],
    desc: '30 分鐘全能力 +8%，掉寶率 −50%', all: 0.08, drop: 0.5, excl: 'churro' },
  { key: 'churro', name: '幸運吉拿棒', icon: '🥖', shop: 'food',   lv: 2, min: 60, sec: 1800, alias: ['吉拿棒', '幸運'],
    desc: '30 分鐘掉寶率 +50%', drop: 1.5, excl: 'curse' },
  { key: 'choco',  name: '超級巧克力', icon: '🍫', shop: 'food',   lv: 3, min: 40, alias: ['巧克力', '超巧'],
    desc: '下次倒地時原地用 30% 體力站起來（一次，最多 1 個）', revive: 0.3 },
];

// ---------- 扭蛋 ----------
NV.GACHA = {
  priceMinutes: 10,               // 一抽約 10 分鐘收入（隨等級段）
  rates: [['common', 0.55], ['rare', 0.28], ['epic', 0.12], ['legend', 0.05]],
  pityEpic: 10,                   // 每 10 抽必出史詩以上
  pitySkin: 40,                   // 造型 40 抽保底
  deluxeMul: 10,                  // 豪華扭蛋（!抽 10／!豪華）＝10 連抽、必出史詩以上
  fragNeed: 3,                    // 重複造型給 1 片造型碎片，集滿 3 片用 !換 編號 換指定造型
  skins: [                        // 佔位造型（之後換成泥球手繪），只換顏色與小裝飾
    { name: '草莓薯', color: 0xf07a8a, deco: '🍓' },
    { name: '抹茶薯', color: 0x8fbf6a, deco: '🍵' },
    { name: '海鹽薯', color: 0x7fb8e0, deco: '🌊' },
    { name: '黃金薯', color: 0xf0c840, deco: '👑' },
    { name: '芋頭薯', color: 0xa88ad0, deco: '🌙' },
    { name: '黑糖薯', color: 0x5a3a22, deco: '🍮' },
  ],
};

// ---------- 隨機事件 ----------
// 大約每 15～20 分鐘一個，同時最多 1 個，頭目戰期間不出。type 抽選比例：天氣 35%、訪客 20%、怪物 30%、聊天 15%
NV.EVENT_TYPES = [['weather', 0.35], ['visitor', 0.20], ['monster', 0.30], ['chat', 0.15]];
NV.EVENTS = [
  { key: 'rain',    type: 'weather', name: '雨天',   icon: '🌧', min: 10, desc: '全區經驗 +15%，移動變慢' },
  { key: 'fog',     type: 'weather', name: '濃霧',   icon: '🌫', min: 10, desc: '全區命中 −20%，金幣 +20%' },
  { key: 'heat',    type: 'weather', name: '熱浪',   icon: '🔥', min: 10, desc: '全區受到傷害 +20%，素材 +50%' },
  { key: 'meteor',  type: 'weather', name: '流星雨', icon: '🌠', min: 10, desc: '全區掉寶率 +30%' },
  { key: 'merchant',type: 'visitor', name: '流浪商人', icon: '🧳', min: 5, desc: '帶寶物來賣，回村錢夠自動買' },
  { key: 'bard',    type: 'visitor', name: '吟遊詩人', icon: '🎻', min: 0, desc: '全體心情回滿' },
  { key: 'seer',    type: 'visitor', name: '神秘占卜師', icon: '🔮', min: 10, desc: '這段時間 !洗 免費（每人一次）' },
  { key: 'stylist', type: 'visitor', name: '迷路的造型師', icon: '✂', min: 10, desc: '這段時間 !抽 半價（每人一次）' },
  { key: 'surge',   type: 'monster', name: '怪物潮', icon: '🌊', min: 10, desc: '某區怪物加倍、經驗 +50%' },
  { key: 'elite',   type: 'monster', name: '菁英出沒', icon: '💀', min: 5, desc: '同區自動圍毆，打倒有賞' },
  { key: 'golden',  type: 'monster', name: '金色薯來姆', icon: '✨', min: 2, desc: '打中就有錢，2 分鐘後逃跑' },
  { key: 'thief',   type: 'monster', name: '倉庫小偷', icon: '🦝', min: 3, desc: '全體回村防守，3 分鐘打倒 5 隻' },
  { key: 'yogurtRain',type: 'chat', name: '天降優酪乳', icon: '🥛', min: 2, desc: '2 分鐘內有講話的人拿 10 分鐘經驗' },
  { key: 'choice',  type: 'chat', name: '村民二選一', icon: '🗳', min: 1, desc: '!選 1 金幣 +30%　!選 2 經驗 +30%（15 分鐘）' },
  { key: 'chest',   type: 'chat', name: '神秘寶箱', icon: '🎁', min: 1, desc: '第一個打 !開 拿寶物，2～5 名拿金幣' },
  { key: 'king',    type: 'streamer', name: '薯來姆之王降臨', icon: '👑', min: 5, desc: '全體全能力 +20%' },
];

// ---------- 排行榜（只給面子不給數值） ----------
NV.fmtNum = (n) => (n >= 10000 ? (n / 10000).toFixed(1) + '萬' : String(Math.round(n)));
NV.BOARDS = [
  { key: 'lv',   name: '等級榜',     icon: '🏆', title: '無敵鐵金肝', val: (x) => x.level + x.exp / NV.CONFIG.expToNext(x.level), fmt: (x) => 'Lv' + x.level },
  { key: 'boss', name: '頭目輸出榜', icon: '⚔', title: '第一拳丸',   val: (x) => x.bossDmg, fmt: (x) => NV.fmtNum(x.bossDmg) },
  { key: 'mat',  name: '素材貢獻榜', icon: '📦', title: '牛馬之王',   val: (x) => x.matGiven, fmt: (x) => NV.fmtNum(x.matGiven) },
];
