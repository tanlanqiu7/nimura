// 泥村物語 原型：名稱、地圖配置、怪物、職業、技能、建築、頭目資料（名稱皆為暫名，對應企劃書 v0.3）
window.NV = window.NV || {};

// 凹字形地圖：村莊在上方中間凹口，三區從左、下、右包住村莊
NV.VILLAGE = { x: 650, y: 40, w: 620, h: 620 };

// 素材（全村共用，存在倉庫）
NV.MATERIALS = {
  powder: { name: '炸蝦粉', icon: '🍤' },
  wood:   { name: '蝸紋木', icon: '🪵' },
  chaos:  { name: '渾沌碎片', icon: '💠' },
  batter: { name: '仙王金麵衣', icon: '✨' },
  shell:  { name: '千年蝸殼', icon: '🐚' },
  dice:   { name: '聖王冥言骰', icon: '🎲' },
};

NV.ZONES = [
  {
    id: 1, name: '金蝦平原', unlocked: true, material: 'powder',
    rect: { x: 20, y: 40, w: 610, h: 660 },
    hunt: { x: 60, y: 110, w: 520, h: 520 },
    gate: { x: 650, y: 380 },                // 村莊出口
    arena: { x: 300, y: 380 },               // 頭目出現的位置
    color: 0xe8c66a, accent: 0xb8923a,
    // 越遠越強：從村口往外分段，薯來姆自動走到打得贏的最遠段
    bands: [
      { x: [410, 580], lv: [1, 5],   monster: { name: '圓滾滾', color: 0xf3d27a, hpMul: 1.0, atkMul: 0.9 } },
      { x: [235, 410], lv: [5, 10],  monster: { name: '饅頭怪', color: 0xf6efe0, hpMul: 1.25, atkMul: 0.8 } },
      { x: [60, 235],  lv: [10, 15], monster: { name: '炸蝦獸', color: 0xe0883a, hpMul: 0.9, atkMul: 1.15 } },
    ],
  },
  {
    id: 2, name: '迷霧蝸林', unlocked: false, unlockText: '瞭望塔 1 級開放', material: 'wood',
    rect: { x: 20, y: 720, w: 1880, h: 340 },
    hunt: { x: 80, y: 790, w: 1760, h: 200 },
    gate: { x: 960, y: 690 },
    arena: { x: 960, y: 900 },
    color: 0x7fa58a, accent: 0x4f7560,
    // 蝸林從村口（中間上方）往左右兩側越遠越強：dist＝離村口的水平距離
    bands: [
      { dist: [60, 330],  lv: [15, 21], monster: { name: '蔓德拉草', color: 0x9bc46a, hpMul: 1.0, atkMul: 1.0 } },
      { dist: [330, 600], lv: [21, 27], monster: { name: '豬排獸', color: 0xd99a6a, hpMul: 1.1, atkMul: 1.0 } },
      { dist: [600, 860], lv: [27, 32], monster: { name: '綠蝸牛', color: 0x6fbf73, hpMul: 1.17, atkMul: 0.85 } },
    ],
  },
  {
    id: 3, name: '渾沌祭壇', unlocked: false, unlockText: '瞭望塔 2 級開放', material: 'chaos',
    rect: { x: 1290, y: 40, w: 610, h: 660 },
    hunt: { x: 1330, y: 110, w: 520, h: 520 },
    gate: { x: 1270, y: 380 },
    arena: { x: 1600, y: 470 },
    color: 0x8a76a8, accent: 0x5a4a78,
    bands: [
      { x: [1330, 1500], lv: [30, 37], monster: { name: '幽影狐狸', color: 0x6a5a9a, hpMul: 1.035, atkMul: 1.25 } },
      { x: [1500, 1670], lv: [37, 44], monster: { name: '雪犬師', color: 0xe6f0f8, hpMul: 1.15, atkMul: 1.1 } },
      { x: [1670, 1850], lv: [44, 50], monster: { name: '神聖鼠人', color: 0xd9d0f0, hpMul: 1.15, atkMul: 1.1 } },
    ],
  },
];

// 村莊建築。start＝開局等級（0＝要投票蓋）；max＝最高幾級；vote＝會不會進投票池；boss＝4 級要的頭目素材
// 各級效果在 data3.js 的 NV.BUILD_FX
NV.BUILDING_DEFS = [
  { key: 'temple',     name: '神殿',     start: 1, max: 4, vote: true,  color: 0xf2ead8, x: 960,  y: 110, w: 190, h: 90, boss: 'dice' },
  { key: 'inn',        name: '旅店',     start: 1, max: 4, vote: true,  color: 0xd9a66b, x: 745,  y: 218, boss: 'batter' },
  { key: 'food',       name: '小吃攤',   start: 1, max: 4, vote: true,  color: 0xe7b85c, x: 1175, y: 218, boss: 'batter' },
  { key: 'potion',     name: '藥水鋪',   start: 1, max: 4, vote: true,  color: 0x9bc7d8, x: 745,  y: 326, boss: 'shell' },
  { key: 'smithy',     name: '鍛造屋',   start: 1, max: 4, vote: true,  color: 0xa7a7a7, x: 1175, y: 326, boss: 'shell' },
  { key: 'training',   name: '訓練場',   start: 1, max: 4, vote: true,  color: 0xc9b48a, x: 960,  y: 570, w: 190, boss: 'batter' },
  { key: 'watchtower', name: '瞭望塔',   start: 0, max: 2, vote: true,  color: 0xb7c9a8, discount1: 0.7 },
  { key: 'altar',      name: '召喚祭壇', start: 0, max: 4, vote: true,  color: 0xc98a8a, boss: 'dice' },
  { key: 'guild',      name: '公會',     start: 0, max: 1, vote: true,  color: 0x8fa8d0 },
  { key: 'fortune',    name: '占卜屋',   start: 0, max: 4, vote: true,  color: 0xb59ad0, boss: 'dice' },
  { key: 'onsen',      name: '泥巴溫泉', start: 0, max: 4, vote: true,  color: 0x9a7a5a, boss: 'shell' },
  { key: 'museum',     name: '寶物陳列館', start: 0, max: 4, vote: true,  color: 0xe0c070, boss: 'dice' },
  { key: 'gacha',      name: '扭蛋屋',   start: 0, max: 4, vote: true,  color: 0xf0a0c0, boss: 'batter' },
];

// 投票建築的空地（依蓋好的順序填入）
NV.EMPTY_LOTS = [
  { x: 960, y: 218 }, { x: 745, y: 110 }, { x: 745, y: 460 }, { x: 1175, y: 110 },
  { x: 1175, y: 460 }, { x: 745, y: 570 }, { x: 1175, y: 570 },
];
// 村內道路：兩條直街、一條橫街（接左右出口）、南邊一條（接下方出口）。薯來姆在村裡沿路走
NV.STREETS = { x: [852, 1068], y: 380, south: 636 };
// 王之雕像：開局就在村子中央（捐金幣升階，見 village.js）
NV.STATUE = { x: 960, y: 335 };

// 武器：只有武器分職業。atk＝攻擊倍率，spd＝攻擊間隔倍率（越小越快）
NV.WEAPONS = {
  stick:  { name: '木棒',   atk: 1.0,  spd: 1.0 },
  sword:  { name: '劍盾',   atk: 1.0,  spd: 1.0, defAdd: 0.15 },
  bow:    { name: '弓',     atk: 0.8,  spd: 0.8, crit: 0.05 },
  staff:  { name: '法杖',   atk: 1.3,  spd: 1.3 },
  dagger: { name: '雙匕首', atk: 0.65, spd: 0.62, critDmg: 0.25 },
};

// 職業：hp/atk/def 為基礎能力倍率；front＝頭目戰站前排
NV.JOBS = {
  novice:   { name: '新手',   icon: '',   tier: 0, weapon: 'stick',  hp: 1.0,  atk: 1.0,  def: 1.0 },
  guard:    { name: '守衛',   icon: '🛡', tier: 1, weapon: 'sword',  hp: 1.3,  atk: 1.1,  def: 1.4, front: true, next: ['knight', 'warrior'] },
  archer:   { name: '弓箭手', icon: '🏹', tier: 1, weapon: 'bow',    hp: 0.9,  atk: 1.0,  def: 0.9, next: ['ranger', 'hunter'] },
  scholar:  { name: '學者',   icon: '📖', tier: 1, weapon: 'staff',  hp: 0.85, atk: 1.0,  def: 0.85, next: ['wizard', 'priest'] },
  rogue:    { name: '盜賊',   icon: '🗡', tier: 1, weapon: 'dagger', hp: 0.95, atk: 1.0,  def: 0.9, dodge: 0.08, front: true, next: ['assassin', 'ninja'] },
  knight:   { name: '騎士',   icon: '🛡', tier: 2, base: 'guard',   weapon: 'sword',  hp: 1.45, atk: 1.05,  def: 1.6, front: true },
  warrior:  { name: '戰士',   icon: '⚔', tier: 2, base: 'guard',   weapon: 'sword',  hp: 1.3,  atk: 1.0, def: 1.3, front: true },
  ranger:   { name: '遊俠',   icon: '🏹', tier: 2, base: 'archer',  weapon: 'bow',    hp: 0.972, atk: 1.0, def: 0.972 },   // HP、防禦 +8%（12-09）
  hunter:   { name: '獵手',   icon: '🎯', tier: 2, base: 'archer',  weapon: 'bow',    hp: 0.972, atk: 1.0, def: 0.972 },
  wizard:   { name: '巫師',   icon: '🔮', tier: 2, base: 'scholar', weapon: 'staff',  hp: 0.918, atk: 0.95, def: 0.918 },
  priest:   { name: '牧師',   icon: '✨', tier: 2, base: 'scholar', weapon: 'staff',  hp: 0.95, atk: 0.9, def: 0.95 },
  assassin: { name: '刺客',   icon: '🗡', tier: 2, base: 'rogue',   weapon: 'dagger', hp: 0.95, atk: 1.0,  def: 0.9, dodge: 0.08, front: true },
  ninja:    { name: '忍者',   icon: '🌀', tier: 2, base: 'rogue',   weapon: 'dagger', hp: 0.95, atk: 1.0,  def: 0.9, dodge: 0.08, front: true },
};
NV.FIRST_JOBS = ['guard', 'archer', 'scholar', 'rogue'];

// 技能（全部自動施放）。cd＝冷卻（遊戲秒），數值在 battle.js 的 NV.SKILL_FX
NV.SKILLS = {
  guard:    [{ lv: 5,  key: 'shield',    name: '舉盾', cd: 15 }, { lv: 10, key: 'taunt',  name: '嘲諷', passive: true }],
  knight:   [{ lv: 20, key: 'charge',    name: '衝鋒', cd: 12 }, { lv: 30, key: 'undying', name: '不滅', passive: true },
             { lv: 40, key: 'holyShield', name: '聖盾', cd: 40 }],
  warrior:  [{ lv: 20, key: 'whirl',     name: '旋風斬', cd: 10 }, { lv: 30, key: 'lastStand', name: '背水', passive: true },
             { lv: 40, key: 'fearless',  name: '無畏斬', cd: 18 }],
  archer:   [{ lv: 5,  key: 'powerShot', name: '揚弓', cd: 10 }, { lv: 10, key: 'agile',  name: '敏捷', passive: true }],
  ranger:   [{ lv: 20, key: 'volley',    name: '連矢', cd: 12 }, { lv: 30, key: 'quick', name: '速擊', passive: true },
             { lv: 40, key: 'arrowRain', name: '箭雨', cd: 30 }],
  hunter:   [{ lv: 20, key: 'weakShot',  name: '弱點射擊', cd: 12 }, { lv: 30, key: 'lethal', name: '致命', passive: true },
             { lv: 40, key: 'mark',      name: '獵殺印記', cd: 8 }],
  scholar:  [{ lv: 5,  key: 'fireball',  name: '火球', cd: 10 }, { lv: 10, key: 'wise',   name: '博識', passive: true }],
  wizard:   [{ lv: 20, key: 'thunder',   name: '雷光', cd: 12 }, { lv: 30, key: 'resonance', name: '共鳴', passive: true },
             { lv: 40, key: 'blizzard',  name: '暴雪', cd: 45 }],
  priest:   [{ lv: 20, key: 'heal',      name: '治癒', cd: 10 }, { lv: 30, key: 'aura',  name: '祝福光環', passive: true },
             { lv: 40, key: 'holyLight', name: '聖光', cd: 60 }],
  rogue:    [{ lv: 5,  key: 'twinBlade', name: '雙刃', cd: 7 }, { lv: 10, key: 'greed',  name: '貪婪', passive: true }],
  assassin: [{ lv: 20, key: 'bloodBlade', name: '血刃', cd: 6 }, { lv: 30, key: 'ambush', name: '偷襲', passive: true },
             { lv: 40, key: 'shadowBlade', name: '影刃', cd: 15 }],
  ninja:    [{ lv: 20, key: 'shuriken',  name: '手裡劍', cd: 10 }, { lv: 30, key: 'gale',  name: '疾風', passive: true },
             { lv: 40, key: 'clone',     name: '影分身', cd: 40 }],
};

// 頭目（hpMul：後面的頭目大家裝備較好，血量再乘上去，模擬約 3～5 分鐘打完）
NV.BOSSES = [
  { zone: 1, name: '炸蝦仙王－艾比可', short: '艾比可', lv: 20, hpMul: 0.7, color: 0xf0a040, material: 'batter' },
  { zone: 2, name: '蝸牛魔王－千松雷', short: '千松雷', lv: 36, hpMul: 1.8, color: 0x5aa060, material: 'shell' },
  { zone: 3, name: '冥言聖王－皮卡卡', short: '皮卡卡', lv: 50, hpMul: 0.95, color: 0xe8e060, material: 'dice' },
];

// 指令小抄（畫面上只列中文）
NV.CHEATSHEET = [
  '!加入　生出你的薯來姆',
  '!打 1/2/3　換狩獵區',
  '!轉 1~4　1守衛 2弓 3學者 4盜賊',
  '!買　自動買裝備',
  '!吃 名稱　餐廳特餐（幸運吉拿棒、超級巧克力）',
  '!喝 名稱　藥水鋪特調（紅蘿蔔汁、詛咒優酪乳）',
  '!練　去訓練場掛機',
  '!跟 名字　跟著某人打',
  '!BOSS 區號　3 人召喚頭目',
  '!蓋 1/2　建築投票',
  '!我　狀態　!排行　排行榜',
  '!寶 編號　戴寶物（只打 !寶 看收藏）',
  '!天賦　看自己的天賦',
  '!洗　占卜屋洗天賦',
  '!抽　扭蛋（!抽 10 豪華10連）',
  '!捐　捐金幣給王之雕像（全體變強）',
  '常在聊天室講話，薯來姆心情好打得更猛',
];

NV.SLIME_COLORS = [
  0x9b7653, 0xa8825d, 0x8c6a4a, 0xb38b63, 0x7f5f43, 0xc09a6e,
  0x94705a, 0xa47a50, 0x866448, 0xb59070,
];
