// 迷霧蝸林、渾沌祭壇的地貌，以及三個出入口（零件見 paint.js、paint-buildings.js）
const spiral = (g, x, y, r, turns, w, ink, flip = 1) => { const p = []; for (let i = 0; i <= 34; i++) { const a = i / 34 * Math.PI * 2 * turns, q = r * (1 - i / 36); p.push([x + Math.cos(a) * q * flip, y + Math.sin(a) * q]); } curve(g, p, w, ink); };
// 螺旋紋的樹：樹冠是一球，上面捲一圈
const snailTree = (g, x, y, s, c, ink = '#3f6446') => {
  g.fillStyle = 'rgba(30,45,28,.25)'; g.beginPath(); g.ellipse(x, y, 25 * s, 7 * s, 0, 0, 7); g.fill();
  poly(g, [[x - 8 * s, y], [x - 5 * s, y - 26 * s], [x + 5 * s, y - 26 * s], [x + 8 * s, y]], '#8a6448', 2.8);
  oval(g, x, y - 46 * s, 27 * s, 25 * s, c, 3.2); spiral(g, x, y - 46 * s, 19 * s, 1.9, 2.4, ink, x < 960 ? 1 : -1);
};
const mushroom = (g, x, y, s, c = '#d2493f') => {
  box(g, x - 4.5 * s, y - 12 * s, 9 * s, 12 * s, '#f6ecd6', 2.6);
  const p = []; for (let i = 0; i <= 10; i++) { const a = Math.PI + i / 10 * Math.PI; p.push([x + Math.cos(a) * 15 * s, y - 11 * s + Math.sin(a) * 14 * s]); } p.push([x + 14 * s, y - 8 * s], [x - 14 * s, y - 8 * s]);
  smooth(g, p, true); paint(g, c, 2.8);
  for (const [a, b, r] of [[-7, -15, 2.4], [2, -20, 2.8], [8, -13, 2]]) oval(g, x + a * s, y + b * s, r * s, r * s, '#fbf3e0', 0);
};
const mossShell = (g, x, y, r, c) => { g.fillStyle = 'rgba(30,45,28,.22)'; g.beginPath(); g.ellipse(x, y, r * 1.15, r * 0.3, 0, 0, 7); g.fill(); snailShell(g, x, y - r * 0.85, r, c); smooth(g, bumpy([[x - r * 0.75, y - r * 1.4], [x - r * 0.2, y - r * 1.82], [x + r * 0.4, y - r * 1.75], [x + r * 0.2, y - r * 1.45], [x - r * 0.3, y - r * 1.3]], 9, 1.6), true); paint(g, '#8fb35c', 2.2); };
const fern = (g, x, y, s, c) => { for (const d of [-1, -0.35, 0.35, 1]) curve(g, [[x, y], [x + d * 7 * s, y - 11 * s], [x + d * 15 * s, y - 9 * s]], 2.2, c); };

function drawForest(g, NV) {
  const z = NV.ZONES[1], r = z.rect, cx = z.gate.x;
  srand(211);
  const edge = blobRect(r, 3.5, 34);
  g.save(); smooth(g, edge, true); g.fillStyle = '#6f9a78'; g.fill(); g.clip();
  // 從村口往左右兩側：林間空地 → 森林 → 深林
  const band = (d, amp, f) => { const a = [], b = []; for (let y = r.y - 40; y <= r.y + r.h + 40; y += 14) { a.push([cx - d + Math.sin(y * f) * amp, y]); b.unshift([cx + d + Math.sin(y * f + 2) * amp, y]); } return a.concat(b); };
  smooth(g, band(600, 14, 0.024), true); paint(g, '#8db384', 3, '#5d8562');
  smooth(g, band(330, 14, 0.021), true); paint(g, '#b3cc92', 3, '#82a266');
  smooth(g, wob([[cx - 28, 712], [cx + 28, 712], [cx + 24, 850], [cx - 24, 850]], true, 2.5, 22), true); paint(g, '#d8cb9c', 2.4, '#a9a468');
  // 地面小紋理
  for (let i = 0; i < 34; i++) tuft(g, rnd(cx - 310, cx + 310), rnd(745, 1040), rnd(5, 8), '#8aa862');
  for (let i = 0; i < 12; i++) flower(g, rnd(cx - 300, cx + 300), rnd(750, 1035), ['#fffaf0', '#d9b8ee', '#ffe28a'][i % 3]);
  for (const s of [-1, 1]) {
    for (let i = 0; i < 16; i++) fern(g, cx + s * rnd(350, 585), rnd(760, 1035), rnd(0.55, 0.8), '#6b9566');
    for (let i = 0; i < 9; i++) spiral(g, cx + s * rnd(370, 580), rnd(780, 1010), rnd(8, 13), 1.5, 2, '#77a072', s);
    for (let i = 0; i < 15; i++) spiral(g, cx + s * rnd(630, 910), rnd(780, 1010), rnd(10, 18), 1.7, 2.2, '#5a8364', s);
    for (let i = 0; i < 14; i++) fern(g, cx + s * rnd(625, 915), rnd(770, 1035), rnd(0.6, 0.9), '#547c5e');
  }
  // 千松雷的螺旋石陣
  const a = z.arena;
  oval(g, a.x, a.y + 7, 138, 70, '#8f9684', 3.2); oval(g, a.x, a.y, 138, 68, '#cbd0b8', 3.2);
  const sp = []; for (let i = 0; i <= 80; i++) { const t = i / 80 * Math.PI * 2 * 3.1, q = 1 - i / 84; sp.push([a.x + Math.cos(t) * 120 * q, a.y + Math.sin(t) * 56 * q]); } curve(g, sp, 3, '#9ea78c');
  for (const t of [-2.75, -2.2, -0.94, -0.39]) rockBlock(g, a.x + Math.cos(t) * 146, a.y + Math.sin(t) * 74 + 8, 20, 34, '#aab09c');
  for (const t of [0.55, 1.1, 2.04, 2.6]) rockBlock(g, a.x + Math.cos(t) * 146, a.y + Math.sin(t) * 74 + 8, 18, 18, '#aab09c');
  // 上下兩排樹，越外側越密越高（中間留給打怪）
  const C = ['#7fae6e', '#6b9e6c', '#5b8f68'];
  // 深林後排
  for (const s of [-1, 1]) for (let d = 618; d < 930; d += 44) snailTree(g, cx + s * (d + rnd(-9, 9)), 762 + rnd(-6, 4), rnd(0.66, 0.8), '#4f8060', '#3a6249');
  for (const s of [-1, 1]) {
    for (const [d, k, c] of [[352, 0.62, 0], [430, 0.7, 1], [505, 0.74, 0], [578, 0.82, 1], [640, 0.88, 2], [700, 0.94, 1], [762, 0.92, 2], [826, 1, 1], [892, 0.96, 2]]) snailTree(g, cx + s * d + rnd(-10, 10), 778 + rnd(-6, 12) + k * 10, k * rnd(0.88, 1.12), C[c]);
    for (const [d, k, c] of [[575, 0.72, 0], [655, 0.8, 2], [735, 0.78, 1], [812, 0.84, 2], [884, 0.86, 1]]) if (!(s < 0 && d > 690)) snailTree(g, cx + s * d + rnd(-12, 12), 1052 + rnd(-8, 5), k * rnd(0.88, 1.12), C[c]);
    mushroom(g, cx + s * 215, 772, 0.85); mushroom(g, cx + s * 240, 778, 0.6, '#e0a040'); mushroom(g, cx + s * 460, 1044, 1.1); mushroom(g, cx + s * 492, 1050, 0.75, '#a06cc0'); mushroom(g, cx + s * 905, 880, 1.1, '#a06cc0'); mushroom(g, cx + s * 882, 890, 0.7);
    mossShell(g, cx + s * 390, 1046, 21, '#c9a878'); mossShell(g, cx + s * 610, 800, 17, '#b9a0c8'); mossShell(g, cx + s * 902, 985, 25, '#8fa9b8');
  }
  stone(g, cx - 150, 1046, 0.9); stone(g, cx + 170, 1044, 1); roundTree(g, cx - 300, 790, 0.7, '#9fc06c'); roundTree(g, cx + 296, 788, 0.75, '#9fc06c');
  g.restore(); smooth(g, edge, true); paint(g, null, 5);
}

const crystal = (g, x, y, s, c = '#b07cf0') => { for (const [dx, h, w, t] of [[-9, 20, 7, -5], [9, 17, 7, 5], [0, 32, 9, 0]]) poly2(g, [[x + (dx - w * 0.6) * s, y], [x + (dx + t - w * 0.6) * s, y - h * 0.72 * s], [x + (dx + t) * s, y - h * s], [x + (dx + t + w * 0.6) * s, y - h * 0.72 * s], [x + (dx + w * 0.6) * s, y]], c, 2.6); };
const snowPile = (g, x, y, s) => { const p = []; for (let i = 0; i <= 12; i++) { const a = Math.PI + i / 12 * Math.PI; p.push([x + Math.cos(a) * 26 * s, y + Math.sin(a) * (13 + (i % 3) * 2) * s]); } smooth(g, p, true); paint(g, '#fbfdff', 2.8); curve(g, [[x - 8 * s, y - 6 * s], [x, y - 9 * s], [x + 7 * s, y - 6 * s]], 1.8, '#a9b8cc'); };
const snowPine = (g, x, y, s) => {
  box(g, x - 4 * s, y - 12 * s, 8 * s, 12 * s, '#7a5a56', 2.6);
  for (const [b, w, h] of [[-8, 23, 24], [-24, 18, 22], [-39, 12, 20]]) { poly(g, [[x - w * s, y + b * s], [x, y + (b - h) * s], [x + w * s, y + b * s]], '#5f8f94', 2.8); smooth(g, [[x - w * 0.5 * s, y + (b - h * 0.5) * s], [x, y + (b - h) * s + 1], [x + w * 0.5 * s, y + (b - h * 0.5) * s], [x + w * 0.2 * s, y + (b - h * 0.36) * s], [x - w * 0.15 * s, y + (b - h * 0.52) * s]], true); paint(g, '#fbfdff', 1.6); }
};
const brokenCol = (g, x, y, h, w = 16) => { box(g, x - w / 2 - 4, y - 6, w + 8, 7, '#e6dfee', 2.6); poly(g, [[x - w / 2, y - 5], [x - w / 2, y - h], [x - w * 0.12, y - h + 7], [x + w * 0.15, y - h - 4], [x + w / 2, y - h + 5], [x + w / 2, y - 5]], '#f3eef6', 2.8); line(g, [[x - w * 0.12, y - 10], [x - w * 0.12, y - h + 14]], 1.6, '#b3a7c2'); line(g, [[x + w * 0.2, y - 10], [x + w * 0.2, y - h + 10]], 1.6, '#b3a7c2'); };
const candle = (g, x, y, s = 1) => { line(g, [[x, y], [x, y - 24 * s]], 3.4, '#a8842c'); line(g, [[x - 7 * s, y], [x + 7 * s, y]], 3.6, INK); oval(g, x, y - 25 * s, 7 * s, 2.6 * s, '#e0b040', 2.2); box(g, x - 3.5 * s, y - 38 * s, 7 * s, 12 * s, '#fbf3e0', 2.2); };

function drawAltarZone(g, NV) {
  const z = NV.ZONES[2], r = z.rect, R = r.x + r.w;
  srand(307);
  const edge = blobRect(r, 3.5, 34);
  g.save(); smooth(g, edge, true); g.fillStyle = '#a898bd'; g.fill(); g.clip();
  const rightOf = (x0, amp, f, jag) => { const p = [[R + 60, -40]], q = []; for (let y = -40; y <= 800; y += 14) q.push([x0 + Math.sin(y * f) * amp + (jag ? (Math.round(y / 14) % 2 ? jag : 0) : 0), y]); return p.concat(q, [[R + 60, 800]]); };
  smooth(g, rightOf(1500, 13, 0.022), true); paint(g, '#dbe4ef', 3, '#97a5bd');
  // 聖殿地板：方石板，邊緣缺角
  const fl = rightOf(1672, 0, 0.02, 0).map(([x, y], i) => [x + (x < R ? (Math.floor(y / 42) % 2 ? 0 : 14) : 0), y]);
  g.beginPath(); fl.forEach((p, i) => (i ? g.lineTo(...p) : g.moveTo(...p))); g.closePath(); paint(g, '#cdc0dc', 3, '#8b7ba3');
  for (let y = 44, i = 0; y < 700; y += 42, i++) { line(g, [[1690, y], [R, y]], 1.8, '#ab9cc0'); for (let x = 1690 + (i % 2 ? 20 : 48); x < R; x += 56) line(g, [[x, y + 2], [x, y + 40]], 1.8, '#ab9cc0'); }
  for (const [x, y] of [[1730, 190], [1838, 300], [1760, 560], [1850, 470]]) curve(g, [[x, y], [x + 9, y + 8], [x + 6, y + 16], [x + 17, y + 25]], 2, '#8b7ba3');
  // 小路
  smooth(g, wob([[1262, 356], [1400, 360], [1500, 400], [1540, 440], [1500, 462], [1440, 420], [1380, 404], [1262, 404]], true, 2.5, 22), true); paint(g, '#c9bcd2', 2.4, '#8b7ba3');
  // 地面小紋理
  for (let i = 0; i < 24; i++) { const x = rnd(1312, 1480), y = rnd(70, 680); poly(g, [[x - 6, y], [x - 3, y - 5], [x + 4, y - 5], [x + 7, y]], '#b9abcb', 1.8, '#8473a0'); }
  for (let i = 0; i < 8; i++) { const x = rnd(1315, 1475), y = rnd(80, 670); curve(g, [[x, y], [x + 10, y + 5], [x + 15, y + 1], [x + 27, y + 8]], 2.2, '#8473a0'); }
  for (let i = 0; i < 26; i++) { const x = rnd(1525, 1650), y = rnd(70, 680); curve(g, [[x - 8, y + 2], [x, y - 2], [x + 8, y + 2]], 2, '#aab8cd'); }
  // 皮卡卡的祭壇法陣
  const a = z.arena;
  oval(g, a.x, a.y + 9, 134, 74, '#6d5c86', 3.2); oval(g, a.x, a.y, 134, 72, '#9a88b6', 3.2);
  oval(g, a.x, a.y, 114, 60, '#b9a2dc', 3, '#ecdcff'); oval(g, a.x, a.y, 84, 43, null, 2.6, '#ecdcff');
  const st = Array.from({ length: 6 }, (_, i) => [a.x + Math.cos(i * Math.PI / 3 + Math.PI / 6) * 84, a.y + Math.sin(i * Math.PI / 3 + Math.PI / 6) * 43]);
  for (const o of [0, 1]) { g.beginPath(); [0, 2, 4].forEach((k, i) => (i ? g.lineTo(...st[k + o]) : g.moveTo(...st[k + o]))); g.closePath(); paint(g, null, 2.6, '#ecdcff'); }
  for (let i = 0; i < 12; i++) { const t = i * Math.PI / 6; oval(g, a.x + Math.cos(t) * 99, a.y + Math.sin(t) * 51.5, 3, 2.4, '#ecdcff', 0); }
  for (const [t, h] of [[-2.7, 34], [-0.44, 34], [2.7, 18], [0.44, 18]]) rockBlock(g, a.x + Math.cos(t) * 142, a.y + Math.sin(t) * 78 + 8, 20, h, '#8a7aa6');
  // 邊緣的立體裝飾
  crystal(g, 1326, 110, 1.05); crystal(g, 1372, 92, 0.75, '#d79af0'); crystal(g, 1450, 108, 0.9); crystal(g, 1322, 560, 0.8, '#d79af0'); crystal(g, 1466, 684, 1);
  rockBlock(g, 1412, 100, 30, 26, '#8d7ca6'); rockBlock(g, 1318, 250, 22, 22, '#8d7ca6');
  snowPine(g, 1524, 112, 0.95); snowPine(g, 1574, 100, 0.8); snowPine(g, 1650, 114, 0.9); snowPile(g, 1612, 104, 0.9); snowPile(g, 1540, 684, 1); snowPine(g, 1592, 688, 0.95); snowPile(g, 1640, 688, 0.75); snowPile(g, 1520, 250, 0.6);
  for (const [x, h] of [[1716, 52], [1786, 34], [1862, 58]]) brokenCol(g, x, 106, h);
  brokenCol(g, 1716, 688, 30); brokenCol(g, 1866, 684, 44); candle(g, 1752, 104); candle(g, 1826, 102); candle(g, 1790, 688); candle(g, 1880, 300); candle(g, 1880, 560);
  g.restore(); smooth(g, edge, true); paint(g, null, 5);
}

Object.assign(PROPS, {
  mist: [360, 110, (g) => { smooth(g, bumpy([[-150, -22], [-96, -60], [-20, -78], [60, -64], [146, -30], [96, -12], [-90, -10]], 50, 9), true); paint(g, '#f2f7ef', 0); }],
  flame: [30, 40, (g) => flame(g, 0, -2, 0.9)],
  steam: [40, 40, (g) => curve(g, [[-3, 0], [4, -8], [-3, -16], [3, -26], [-1, -32]], 4, '#fbf3e0')],
  shard: [34, 44, (g) => { poly2(g, [[0, -2], [-9, -16], [-4, -34], [6, -38], [11, -20]], '#c79bff', 2.6); line(g, [[-4, -33], [1, -19], [0, -4]], 1.6); line(g, [[1, -19], [10, -20]], 1.6); }],
  // 出入口（原點＝路中央正下方的前緣；從側面穿過的門做成前後兩根柱子加橫樑）
  gate_w: [70, 170, (g) => {
    line(g, [[-2, -128], [-2, -56]], 10); line(g, [[-2, -128], [-2, -56]], 5.5, '#a87545');
    for (const y of [-75, 0]) box(g, -9, y - 52, 14, 52, '#b98652', 3);
    for (const y of [-128, -53]) { smooth(g, bumpy(ell(-2, y, 11, 6, 8), 7, 1.8), true); paint(g, '#efae48', 2.6); }
    shrimpTail(g, -2, -131, 0.62);
  }],
  gate_e: [70, 170, (g) => {
    line(g, [[0, -126], [0, -54]], 16); line(g, [[0, -126], [0, -54]], 10.5, '#b3a7c4');
    for (const b of [-75, 0]) { box(g, -11, b - 17, 22, 17, '#a394b8', 3); box(g, -9, b - 35, 18, 18, '#b9adca', 3); box(g, -10, b - 53, 20, 18, '#a394b8', 3); }
    poly2(g, [[0, -100], [6, -90], [0, -79], [-6, -90]], '#c27bff', 2.2);
  }],
  gate_s: [170, 110, (g) => {   // 樹洞：中間挖空
    g.beginPath(); const o = wob([[-66, 0], [-50, -30], [-48, -62], [-30, -84], [30, -84], [48, -62], [50, -30], [66, 0], [33, 0], [33, -36], [18, -56], [-18, -56], [-33, -36], [-33, 0]], true, 1, 16);
    smooth(g, o, true); paint(g, '#8a6448', 3.4);
    line(g, [[-52, -6], [-42, -36], [-40, -58]], 2, '#5f422e'); line(g, [[52, -6], [42, -38], [40, -58]], 2, '#5f422e'); spiral(g, 0, -70, 8, 1.6, 2.2, '#5f422e');
    for (const [x, y, w] of [[-44, -80, 25], [44, -80, 25], [0, -90, 34]]) { smooth(g, bumpy(ell(x, y, w, 12, 9), 15, 3), true); paint(g, '#7fae6e', 3); }
    mushroom(g, 57, 1, 0.7);
  }],
});
