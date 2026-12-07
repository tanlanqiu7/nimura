// 泥村物語 原型：名稱、地圖配置、怪物資料（名稱皆為暫名，對應企劃書 v0.3）
window.NV = window.NV || {};

// 凹字形地圖：村莊在上方中間凹口，三區從左、下、右包住村莊
NV.VILLAGE = { x: 650, y: 40, w: 620, h: 620 };

NV.ZONES = [
  {
    id: 1, name: '金蝦平原', unlocked: true,
    rect: { x: 20, y: 40, w: 610, h: 660 },
    hunt: { x: 60, y: 300, w: 520, h: 330 },   // 避開左上指令小抄
    gate: { x: 650, y: 380 },                // 村莊出口
    color: 0xe8c66a, accent: 0xb8923a,
    levelRange: [1, 15],
    // 越遠越強：從村口往外分段，薯來姆自動走到打得贏的最遠段
    bands: [
      { x: [410, 580], lv: [1, 5],   monster: { name: '圓滾滾', color: 0xf3d27a, hpMul: 1.0, atkMul: 0.9 } },
      { x: [235, 410], lv: [5, 10],  monster: { name: '饅頭怪', color: 0xf6efe0, hpMul: 1.25, atkMul: 0.8 } },
      { x: [60, 235],  lv: [10, 15], monster: { name: '炸蝦獸', color: 0xe0883a, hpMul: 0.9, atkMul: 1.15 } },
    ],
  },
  {
    id: 2, name: '迷霧蝸林', unlocked: false, unlockText: '瞭望塔 1 級開放',
    rect: { x: 20, y: 720, w: 1880, h: 340 },
    hunt: { x: 80, y: 780, w: 1760, h: 220 },
    gate: { x: 960, y: 660 },
    color: 0x7fa58a, accent: 0x4f7560,
    levelRange: [15, 32],
    // 蝸林從村口（中間上方）往左右兩側越遠越強，第二階段再細調
    bands: [
      { lv: [15, 24], monster: { name: '蔓德拉草', color: 0x9bc46a, hpMul: 1.0, atkMul: 1.0 } },
      { lv: [20, 28], monster: { name: '豬排獸', color: 0xd99a6a, hpMul: 1.1, atkMul: 1.0 } },
      { lv: [24, 32], monster: { name: '綠蝸牛', color: 0x6fbf73, hpMul: 1.3, atkMul: 0.85 } },
    ],
  },
  {
    id: 3, name: '渾沌祭壇', unlocked: false, unlockText: '瞭望塔 2 級開放',
    rect: { x: 1290, y: 40, w: 610, h: 660 },
    hunt: { x: 1340, y: 320, w: 500, h: 310 },  // 避開右上排行榜
    gate: { x: 1270, y: 380 },
    color: 0x8a76a8, accent: 0x5a4a78,
    levelRange: [30, 50],
    bands: [
      { lv: [30, 40], monster: { name: '幽影狐狸', color: 0x6a5a9a, hpMul: 0.9, atkMul: 1.25 } },
      { lv: [35, 45], monster: { name: '雪犬師', color: 0xe6f0f8, hpMul: 1.0, atkMul: 1.1 } },
      { lv: [40, 50], monster: { name: '神聖鼠人', color: 0xd9d0f0, hpMul: 1.0, atkMul: 1.1 } },
    ],
  },
];

// 開局建築（位置相對整張畫面）
NV.BUILDINGS = [
  { key: 'temple',   name: '神殿',   x: 960,  y: 130, w: 170, h: 110, color: 0xf2ead8 },
  { key: 'inn',      name: '旅店',   x: 770,  y: 270, w: 150, h: 100, color: 0xd9a66b },
  { key: 'food',     name: '小吃攤', x: 1150, y: 270, w: 150, h: 100, color: 0xe7b85c },
  { key: 'potion',   name: '藥水鋪', x: 770,  y: 420, w: 150, h: 100, color: 0x9bc7d8 },
  { key: 'smithy',   name: '鍛造屋', x: 1150, y: 420, w: 150, h: 100, color: 0xa7a7a7 },
  { key: 'training', name: '訓練場', x: 960,  y: 560, w: 200, h: 90,  color: 0xc9b48a },
];

// 投票建築的空地（第二階段才會蓋）
NV.EMPTY_LOTS = [
  { x: 960, y: 290 }, { x: 960, y: 420 },
];

// 指令小抄（畫面上只列中文）
NV.CHEATSHEET = [
  '!加入　生出你的薯來姆',
  '!打 1　去金蝦平原打怪',
  '!練　　去訓練場掛機',
  '!我　　看自己的狀態',
];

NV.SLIME_COLORS = [
  0x9b7653, 0xa8825d, 0x8c6a4a, 0xb38b63, 0x7f5f43, 0xc09a6e,
  0x94705a, 0xa47a50, 0x866448, 0xb59070,
];
