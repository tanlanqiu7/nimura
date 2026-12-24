// 其餘建築與王之雕像（零件與畫法見 paint.js；原點＝地面中央，往上是負，高度別超過約 108）
const dice = (g, x, y, s = 1, tilt = 0) => {   // 聖王冥言骰
  g.save(); g.translate(x, y); g.rotate(tilt); box(g, -10 * s, -10 * s, 20 * s, 20 * s, '#fbf6ea', 2.6);
  for (const [a, b] of [[-5, -5], [5, -5], [-5, 5], [5, 5]]) oval(g, a * s, b * s, 1.9 * s, 1.9 * s, INK, 0);
  oval(g, 0, 0, 2.4 * s, 2.4 * s, '#c02626', 0); g.restore();
};
const flame = (g, x, y, s = 1, a = '#ff9a3a', b = '#ffe07a') => {
  poly(g, [[x - 7 * s, y], [x - 8 * s, y - 9 * s], [x - 3 * s, y - 12 * s], [x, y - 23 * s], [x + 5 * s, y - 13 * s], [x + 8 * s, y - 8 * s], [x + 6 * s, y]], a, 2.4);
  smooth(g, [[x - 3.5 * s, y - 1], [x - 3 * s, y - 7 * s], [x, y - 12 * s], [x + 3.5 * s, y - 6 * s], [x + 3 * s, y - 1]], true); paint(g, b, 0);
};
const column = (g, x, y, h, w = 9, c = '#fbf8f0') => { box(g, x - w / 2, y - h, w, h, c, 2.4); box(g, x - w / 2 - 2.5, y - h - 2, w + 5, 5, c, 2.2); box(g, x - w / 2 - 2.5, y - 4, w + 5, 5, c, 2.2); };
const banner = (g, x, y, w, h, c, mark) => { poly(g, [[x - w / 2, y], [x + w / 2, y], [x + w / 2, y + h], [x, y + h - 6], [x - w / 2, y + h]], c, 2.4); if (mark) star5(g, x, y + h * 0.42, w * 0.3, mark); };
const flag = (g, x, y, h, c, dir = 1) => { line(g, [[x, y], [x, y - h]], 3); poly(g, [[x, y - h], [x + 19 * dir, y - h + 6], [x, y - h + 13]], c, 2.4); };
const crescent = (g, x, y, r, c = '#ffd95e') => {
  const p = []; for (let i = 0; i <= 12; i++) { const a = -1.9 + i / 12 * 3.8 + Math.PI; p.push([x + Math.cos(a) * r, y + Math.sin(a) * r]); }
  for (let i = 0; i <= 8; i++) { const a = 1.5 - i / 8 * 3; p.push([x + r * 0.42 - Math.cos(a) * r * 0.72, y + Math.sin(a) * r * 0.76]); }
  poly2(g, p, c, 1.3);
};
const planks = (g, x, y, w, h, c, n, ink = '#7c522c') => { box(g, x, y, w, h, c); for (let i = 1; i < n; i++) line(g, [[x + 3, y + h * i / n], [x + w - 3, y + h * i / n]], 1.5, ink); };
const dummy = (g, x, y, s = 1, gold) => {   // 木樁假人
  line(g, [[x, y], [x, y - 20 * s]], 4.5); line(g, [[x - 14 * s, y - 25 * s], [x + 14 * s, y - 27 * s]], 5);
  poly(g, [[x - 8 * s, y - 36 * s], [x + 8 * s, y - 36 * s], [x + 9 * s, y - 12 * s], [x - 9 * s, y - 12 * s]], gold ? '#ffc63d' : '#d9b169', 2.6);
  line(g, [[x - 8 * s, y - 21 * s], [x + 8 * s, y - 21 * s]], 1.8); oval(g, x, y - 42 * s, 8.5 * s, 8.5 * s, gold ? '#ffd968' : '#ecca8a', 2.6);
  oval(g, x - 3 * s, y - 43 * s, 1.1, 1.6, INK, 0); oval(g, x + 3 * s, y - 43 * s, 1.1, 1.6, INK, 0);
};
const target = (g, x, y, r) => { line(g, [[x - r * 0.7, y], [x, y - r * 2]], 3); line(g, [[x + r * 0.7, y], [x, y - r * 2]], 3); oval(g, x, y - r * 1.5, r, r, '#fbf3e0', 2.6); oval(g, x, y - r * 1.5, r * 0.64, r * 0.64, '#e2604a', 1.8); oval(g, x, y - r * 1.5, r * 0.25, r * 0.25, '#ffd257', 1.4); };
const sword = (g, x, y, h, c = '#cfd8dc') => { poly(g, [[x - 2.6, y - 9], [x - 2.6, y - h + 5], [x, y - h], [x + 2.6, y - h + 5], [x + 2.6, y - 9]], c, 2); line(g, [[x - 6, y - 9], [x + 6, y - 9]], 3); line(g, [[x, y - 8], [x, y]], 3.4, '#8a5a34'); };
const shieldPic = (g, x, y, s, c = '#c9503f') => { poly(g, [[x - 12 * s, y - 12 * s], [x, y - 15 * s], [x + 12 * s, y - 12 * s], [x + 11 * s, y + 3 * s], [x, y + 15 * s], [x - 11 * s, y + 3 * s]], c, 2.8); line(g, [[x, y - 12 * s], [x, y + 11 * s]], 2.4, '#ffd98a'); line(g, [[x - 9 * s, y - 2 * s], [x + 9 * s, y - 2 * s]], 2.4, '#ffd98a'); };
const dome = (g, x, y, rx, ry, c) => { const p = []; for (let i = 0; i <= 14; i++) { const a = Math.PI + i / 14 * Math.PI; p.push([x + Math.cos(a) * rx, y + Math.sin(a) * ry]); } p.push([x + rx, y + 3], [x - rx, y + 3]); smooth(g, p, true); paint(g, c, LW); };
const crystalBall = (g, x, y, r, glow) => { if (glow) oval(g, x, y, r * 1.35, r * 1.35, '#e3c8ff', 0); oval(g, x, y, r, r, '#a9dcee', 2.6); curve(g, [[x - r * 0.6, y - r * 0.1], [x - r * 0.45, y - r * 0.5], [x - r * 0.1, y - r * 0.65]], 2.2, '#ffffff'); poly(g, [[x - r * 0.7, y + r * 1.35], [x - r * 0.5, y + r * 0.8], [x + r * 0.5, y + r * 0.8], [x + r * 0.7, y + r * 1.35]], '#e0b040', 2.4); };
const rockBlock = (g, x, y, w, h, c = '#a9a4a0') => poly(g, [[x - w / 2, y], [x - w / 2 + 2, y - h * 0.8], [x - w * 0.2, y - h], [x + w * 0.3, y - h * 0.94], [x + w / 2, y - h * 0.7], [x + w / 2, y]], c, 2.8);
const bamboo = (g, x1, x2, y, h) => { const n = Math.round((x2 - x1) / 9); for (let i = 0; i <= n; i++) { const x = x1 + (x2 - x1) * i / n, k = h + (i % 2) * 4; box(g, x - 4, y - k, 8, k, i % 2 ? '#a9bf62' : '#95ae52', 2.2); } line(g, [[x1 - 5, y - h * 0.55], [x2 + 5, y - h * 0.55]], 3.6, '#7a5636'); };

Object.assign(BUILDINGS, {
  temple: [1, 2, 3, 4].map((lv) => (g) => {   // 白石柱、彩色玻璃
    const W = [56, 62, 68, 68][lv - 1], H = [34, 38, 41, 41][lv - 1], R = [24, 27, 29, 29][lv - 1];
    shadow(g, W * 2 + 26);
    box(g, -W - 7, -7, W * 2 + 14, 8, '#d9d2c2'); box(g, -W - 1, -14, W * 2 + 2, 8, '#e8e2d2');
    box(g, -W + 5, -14 - H, W * 2 - 10, H, '#efe7d6');
    door(g, 0, -13, 24, 29, '#7a5a8c');
    for (const s of [-1, 1]) {   // 彩色玻璃長窗
      const x = s * W * 0.5; poly(g, [[x - 7, -19], [x - 7, -34], [x, -42], [x + 7, -34], [x + 7, -19]], '#7cc4e0', 2.4);
      if (lv >= 2) { g.fillStyle = '#f59ab8'; g.fillRect(x - 5.5, -26, 11, 6); g.fillStyle = '#ffd257'; g.fillRect(x - 5.5, -34, 11, 7); line(g, [[x - 6, -26], [x + 6, -26]], 1.5); line(g, [[x - 6, -34], [x + 6, -34]], 1.5); }
      line(g, [[x, -20], [x, -40]], 1.5);
    }
    for (const x of [-W + 6, -W * 0.27, W * 0.27, W - 6]) column(g, x, -14, H, 9);
    box(g, -W - 3, -14 - H - 8, W * 2 + 6, 9, lv >= 3 ? '#ffd968' : '#fbf8f0');
    poly(g, [[-W - 8, -21 - H], [0, -22 - H - R], [W + 8, -21 - H]], '#fbf8f0');
    const cy = -22 - H - R * 0.36; oval(g, 0, cy, 9, 8.5, '#ffd257', 2.4);
    if (lv >= 2) for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3; g.beginPath(); g.moveTo(0, cy); g.arc(0, cy, 7, a, a + Math.PI / 3); g.closePath(); paint(g, ['#e2604a', '#7cc4e0', '#ffd257'][i % 3], 1.2); }
    else { line(g, [[0, cy - 8], [0, cy + 8]], 1.5); line(g, [[-8, cy], [8, cy]], 1.5); }
    if (lv >= 3) { pot(g, -W - 5, 1, 0.85); pot(g, W + 5, 1, 0.85); star5(g, -W + 1, -30 - H, 6, '#ffd257'); star5(g, W - 1, -30 - H, 6, '#ffd257'); }
    if (lv >= 4) { dice(g, 0, -27 - H - R, 0.95, 0.2); sparkle(g, -24, -20 - H - R, 6); sparkle(g, 26, -16 - H - R); }
  }),
  inn: [1, 2, 3, 4].map((lv) => (g) => {   // 兩層木屋、月亮招牌
    const W = [42, 48, 54, 54][lv - 1], F = 30, S = 25, T = -F - S;
    shadow(g, W * 2 + 26);
    planks(g, -W, T, W * 2, S + 2, '#e3b67e', 3); planks(g, -W - 3, -F, W * 2 + 6, F, '#c98d52', 3);
    poly(g, [[-W - 11, T + 4], [-W + 10, T - 26], [W - 10, T - 26], [W + 11, T + 4]], '#5a78a8');
    for (const x of [-0.5, 0, 0.5]) line(g, [[x * W * 1.1, T - 21], [x * W * 1.4, T - 3]], 1.6, '#3d5682');
    poly(g, [[-W - 8, -F + 4], [-W - 1, -F - 4], [W + 1, -F - 4], [W + 8, -F + 4]], '#5a78a8', 2.8);
    door(g, 0, 0, 20, 25);
    for (const x of lv >= 3 ? [-34, 0, 34] : [-22, 22]) windowLit(g, x - 8, T + 5, 16, 14, lv >= 2);
    windowLit(g, -W + 6, -22, 16, 13, lv >= 2); windowLit(g, W - 22, -22, 16, 13, lv >= 2);
    oval(g, 0, T - 12, 14, 12, '#2f3f63', 2.6); crescent(g, 1, T - 12, 9);
    if (lv >= 2) { box(g, -W + 1, T - 34, 12, 13, '#a8624a', 2.6); pot(g, -W - 4, 1, 0.85); pot(g, W + 4, 1, 0.85); }
    if (lv >= 3) { lantern(g, -15, -F + 12, 0.75, '#ffdc7a'); lantern(g, 15, -F + 12, 0.75, '#ffdc7a'); star5(g, -26, T - 13, 5, '#ffd257'); star5(g, 26, T - 13, 5, '#ffd257'); }
    if (lv >= 4) { batterDrip(g, -W + 9, W - 9, T - 27, 11, 9); shrimpTail(g, W + 1, T - 4, 0.85); sparkle(g, -W - 2, T - 14, 6);  }
  }),
  smithy: [1, 2, 3, 4].map((lv) => (g) => {   // 石屋、火爐、鐵砧
    const W = [46, 51, 57, 57][lv - 1], H = [40, 43, 46, 46][lv - 1];
    shadow(g, W * 2 + 24);
    if (lv >= 4) snailShell(g, -W + 10, -H - 24, 25);
    box(g, W - 32, -H - 42, 20, 40, '#8d8a88'); box(g, W - 35, -H - 46, 26, 8, '#a9a4a0');
    box(g, -W, -H, W * 2, H, '#b9b3aa');
    for (const [x, y] of [[-0.86, 12], [-0.72, 24], [-0.88, 34], [0.18, 32], [0.08, 14], [-0.2, 37]]) curve(g, [[x * W, -y], [x * W + 5, -y - 3], [x * W + 11, -y]], 1.8, '#86807a');
    poly(g, [[-W - 8, -H + 4], [-W + 12, -H - 24], [W - 12, -H - 24], [W + 8, -H + 4]], '#5c5f6b');
    for (const x of [-0.4, 0.05]) line(g, [[x * W, -H - 19], [x * W * 1.2, -H - 3]], 1.6, '#3c3e48');
    door(g, -W * 0.42, 0, 21, 28, '#6d4c34');
    poly(g, [[W * 0.2, 0], [W * 0.2, -20], [W * 0.36, -31], [W * 0.68, -31], [W * 0.84, -20], [W * 0.84, 0]], '#4a3430', 2.8);
    flame(g, W * 0.52, -2, lv >= 3 ? 1.12 : 0.92);
    // 鐵砧
    const ax = -2; poly(g, [[ax - 13, -13], [ax + 12, -13], [ax + 9, -8], [ax + 4, -6], [ax + 6, 2], [ax - 6, 2], [ax - 4, -6], [ax - 7, -8]], '#6c727c', 2.6);
    if (lv >= 2) shieldPic(g, -W * 0.18, -H - 9, 0.72);
    if (lv >= 3) { sword(g, -W - 3, 1, 34); sword(g, -W - 13, 2, 29, '#e8c868'); lantern(g, W + 4, -H + 18, 0.95, '#ffb04a'); shieldPic(g, W + 3, -8, 0.72, '#4f7fa8'); }
    if (lv >= 4) { sparkle(g, 8, -H - 32, 6); sparkle(g, W + 6, -H - 24); }
  }),
  training: [1, 2, 3, 4].map((lv) => (g) => {   // 圍欄、木樁假人（平的場地，薯來姆站在上面）
    smooth(g, wob([[-78, -80], [78, -80], [80, 0], [-80, 0]], true, 2, 24), true); paint(g, '#dcc290', 3, '#9b784e');
    oval(g, 0, -36, 50, 23, null, 2.4, '#b99a66');
    fenceH(g, -76, 76, -78, 19);
    dummy(g, -56, -44); dummy(g, 56, -44);
    if (lv >= 2) { target(g, -26, -58, 13); target(g, 26, -58, 13); }
    if (lv >= 3) { flag(g, -78, 0, 42, '#e2604a', 1); flag(g, 78, 0, 42, '#7cc4e0', -1); for (const x of [-8, 0, 8]) sword(g, x, -62, 26, x ? '#cfd8dc' : '#e8c868'); }
    if (lv >= 4) { batterDrip(g, -40, 40, -96, 8, 9); shrimpTail(g, 0, -95, 0.72); sparkle(g, -42, -92, 5); sparkle(g, 42, -92, 5); }
  }),
  watchtower: [1, 2].map((lv) => (g) => {   // 高木塔加旗子，2 級加望遠鏡
    g.scale(1, 0.89); shadow(g, 88);
    for (const s of [-1, 1]) line(g, [[s * 29, 0], [s * 19, -58]], 7);
    for (const s of [-1, 1]) line(g, [[s * 29, 0], [s * 19, -58]], 3.4, '#b98652');
    for (const [a, b] of [[[-27, -8], [22, -40]], [[27, -8], [-22, -40]]]) { line(g, [a, b], 6); line(g, [a, b], 2.6, '#b98652'); }
    line(g, [[-6, 0], [-5, -56]], 2.4); line(g, [[6, 0], [5, -56]], 2.4); for (let y = -8; y > -56; y -= 9) line(g, [[-6, y], [6, y]], 2.2);
    planks(g, -30, -76, 60, 19, '#c98d52', 2);
    box(g, -22, -91, 5, 15, '#a87545', 2.2); box(g, 17, -91, 5, 15, '#a87545', 2.2);
    poly(g, [[-32, -88], [0, lv === 2 ? -108 : -105], [32, -88]], lv === 2 ? '#d8743c' : '#7fa05c');
    if (lv === 1) flag(g, 26, -74, 28, '#e2604a');
    else {
      flag(g, -28, -74, 30, '#e2604a', -1); flag(g, 40, 0, 40, '#ffd257'); lantern(g, -14, -80, 0.7, '#ffdc7a');
      g.save(); g.translate(18, -80); g.rotate(-0.34); box(g, -8, -5, 22, 10, '#e0b040', 2.6); box(g, 14, -7, 12, 14, '#c98f2c', 2.6); oval(g, 27, 0, 2.5, 6, '#a9dcee', 1.8); g.restore();
    }
  }),
  altar: [1, 2, 3, 4].map((lv) => (g) => {   // 石陣與火盆
    const glow = lv >= 3;
    oval(g, 0, -20, 66, 25, '#8f8894', 3); oval(g, 0, -24, 66, 25, '#b5aebb', 3); oval(g, 0, -24, 48, 17, glow ? '#d7b6ff' : '#c9c3cf', 2.2);
    const n = [[-50, -30, 15, 38], [50, -30, 15, 38]]; if (lv >= 2) n.unshift([-27, -40, 15, 46], [27, -40, 15, 46]);
    for (const [x, y, w, h] of n) { rockBlock(g, x, y, w + (lv > 1 ? 2 : 0), h + (glow ? 8 : 0), '#a39cab'); if (lv >= 2) line(g, [[x - 2, y - h * 0.62], [x + 3, y - h * 0.48], [x - 2, y - h * 0.32]], 2.4, glow ? '#c27bff' : '#77707f'); }
    poly(g, [[-17, -36], [17, -36], [11, -24], [7, -14], [-7, -14], [-11, -24]], '#c98a4a', 2.8);
    flame(g, 0, -36, lv >= 3 ? 1.6 : lv === 2 ? 1.35 : 1.1, glow ? '#a06cf0' : '#ff9a3a', glow ? '#f0d8ff' : '#ffe07a');
    if (lv >= 2) for (const x of [-34, 34]) { poly(g, [[x - 8, -13], [x + 8, -13], [x + 4, -3], [x - 4, -3]], '#c98a4a', 2.4); flame(g, x, -13, 0.62, glow ? '#a06cf0' : '#ff9a3a', glow ? '#f0d8ff' : '#ffe07a'); }
    if (lv >= 4) { dice(g, 0, -90, 1.1, 0.35); sparkle(g, -24, -92, 6); sparkle(g, 24, -84, 6); }
  }),
  guild: [(g) => {   // 掛盾牌與布旗的大木屋
    shadow(g, 146);
    planks(g, -62, -48, 124, 48, '#b77c48', 5);
    for (const x of [-60, 60]) box(g, x - 4, -50, 8, 50, '#8a5a34', 2.6);
    poly(g, [[-72, -43], [0, -92], [72, -43], [60, -40], [0, -78], [-60, -40]], '#8a3f34');
    poly(g, [[-55, -45], [0, -80], [55, -45]], '#d3a063', 2.8);
    sword(g, -9, -50, 28); sword(g, 9, -50, 28); shieldPic(g, 0, -62, 1, '#4f7fa8');
    door(g, 0, 0, 30, 34, '#6d4326'); line(g, [[0, -1], [0, -32]], 1.8);
    banner(g, -36, -42, 17, 33, '#c9503f', '#ffd257'); banner(g, 36, -42, 17, 33, '#c9503f', '#ffd257');
    flag(g, 0, -90, 18, '#ffd257'); pot(g, -56, 2, 0.8); pot(g, 56, 2, 0.8);
  }],
  fortune: [1, 2, 3, 4].map((lv) => (g) => {   // 紫色帳篷、水晶球
    const W = [46, 51, 57, 57][lv - 1], H = [72, 78, 84, 84][lv - 1], A = '#8c6bb8', B = '#b79ad8';
    shadow(g, W * 2 + 20);
    const body = () => smooth(g, [[-W + 6, 0], [-W + 2, -H * 0.46], [W - 2, -H * 0.46], [W - 6, 0]], true);
    poly(g, [[-W + 5, 0], [-W + 1, -H * 0.5], [W - 1, -H * 0.5], [W - 5, 0]], A); void body;
    poly(g, [[-W * 0.45, 0], [-W * 0.2, -H * 0.45], [W * 0.2, -H * 0.45], [W * 0.45, 0]], '#3b2b55', 2.8);
    const top = [[-W - 7, -H * 0.42], [-W * 0.5, -H * 0.66], [-3, -H], [3, -H], [W * 0.5, -H * 0.66], [W + 7, -H * 0.42]];
    const scal = []; for (let i = 5; i >= 0; i--) { const u = (W * 2 + 14) / 6, x = -W - 7 + u * i; scal.push([x + u * 0.8, -H * 0.42 + 6], [x + u * 0.5, -H * 0.42 + 9], [x + u * 0.2, -H * 0.42 + 6], [x, -H * 0.42]); }
    smooth(g, top.concat(scal), true); g.save(); paint(g, A, 0); g.clip();
    for (const i of [-2, 0, 2]) { g.fillStyle = B; g.beginPath(); g.moveTo(0, -H); g.lineTo((i - 0.55) * (W + 7) / 3, -H * 0.3); g.lineTo((i + 0.55) * (W + 7) / 3, -H * 0.3); g.fill(); }
    g.restore(); smooth(g, top.concat(scal), true); paint(g, null, LW);
    crystalBall(g, 0, -17, lv >= 3 ? 11 : 9, lv >= 3);
    if (lv < 4) star5(g, 0, -H - 5, 8, '#ffd257');
    if (lv >= 2) { star5(g, -W * 0.5, -H * 0.54, 5, '#ffd257'); crescent(g, W * 0.48, -H * 0.54, 5.5); flag(g, -W - 6, 0, 34, '#ffd257', -1); }
    if (lv >= 3) { lantern(g, -W * 0.68, -17, 0.8, '#ffdc7a'); lantern(g, W * 0.68, -17, 0.8, '#ffdc7a'); flag(g, W + 6, 0, 34, '#7cc4e0', 1); }
    if (lv >= 4) { dice(g, 0, -H - 8, 0.95, 0.3); dice(g, W - 3, -6, 0.6, -0.2); sparkle(g, -20, -H - 2, 6); sparkle(g, 21, -H + 6); }
  }),
  onsen: [1, 2, 3, 4].map((lv) => (g) => {   // 泥池、竹籬
    const W = [54, 59, 64, 64][lv - 1];
    if (lv >= 4) snailShell(g, W - 16, -62, 24);
    bamboo(g, -W, W, -36, lv >= 3 ? 32 : 26);
    if (lv >= 2) {   // 入口暖簾
      const x = -W + 22; box(g, x - 21, -74, 5, 40, '#8a5a34', 2.4); box(g, x + 16, -74, 5, 40, '#8a5a34', 2.4); poly(g, [[x - 28, -72], [x - 21, -84], [x + 21, -84], [x + 28, -72]], '#a8624a', 2.8);
      for (const i of [-1, 0, 1]) poly(g, [[x + i * 11 - 5.5, -71], [x + i * 11 + 5.5, -71], [x + i * 11 + 5, -52], [x + i * 11 - 5, -52]], '#4f7fa8', 2);
    }
    oval(g, 0, -20, W, 23, '#b9b0a2', 3);
    for (let i = 0; i < 13; i++) { const a = i / 13 * Math.PI * 2 + 0.2; oval(g, Math.cos(a) * (W - 3), -20 + Math.sin(a) * 20, 8.5, 6.5, i % 2 ? '#cfc6b6' : '#b9b0a2', 2.4); }
    oval(g, 0, -20, W - 12, 15.5, '#8a6242', 2.8);
    oval(g, -14, -23, 13, 4, '#a57a54', 0); oval(g, 16, -15, 10, 3, '#a57a54', 0); oval(g, 4, -22, 3.4, 2.8, '#b88c64', 1.6); oval(g, -24, -15, 2.6, 2.2, '#b88c64', 1.6);
    if (lv >= 2) { box(g, W - 13, -9, 17, 11, '#d6a566', 2.4); line(g, [[W - 13, -4], [W + 4, -4]], 1.6); }
    if (lv >= 3) { lantern(g, 8, -72, 0.95); line(g, [[8, -40], [8, -64]], 0.1); lantern(g, W + 4, -50, 0.9); stone(g, -W + 2, 3, 0.7); }
    if (lv >= 4) { sparkle(g, W - 40, -84, 6); sparkle(g, -4, -48); }
  }),
  museum: [1, 2, 3, 4].map((lv) => (g) => {   // 圓頂、玻璃展示櫃
    const W = [50, 55, 60, 60][lv - 1], H = [34, 37, 40, 40][lv - 1], R = [25, 28, 31, 31][lv - 1];
    shadow(g, W * 2 + 22);
    dome(g, 0, -H - 6, R * 1.1, R, lv >= 3 ? '#ffd257' : '#79aeb0');
    for (const s of [-0.45, 0, 0.45]) curve(g, [[s * R * 1.5, -H - 8], [s * R * 1.2, -H - R * 0.6], [s * R * 0.4, -H - R - 3]], 1.7, lv >= 3 ? '#b98220' : '#4d7c7e');
    box(g, -W, -H, W * 2, H, '#f1dfb4'); box(g, -W - 5, -H - 6, W * 2 + 10, 9, '#fbf3e0');
    box(g, -W - 4, -5, W * 2 + 8, 6, '#d9c79a', 2.6);
    door(g, 0, -4, 22, 27, '#8a5a34');
    for (const s of [-1, 1]) {   // 展示窗
      const x = s * W * 0.58; box(g, x - 13, -H + 7, 26, 21, '#cfeaf0', 2.6);
      if (s < 0) { poly2(g, [[x, -H + 11], [x + 7, -H + 16], [x, -H + 25], [x - 7, -H + 16]], '#e2604a', 2); } else { poly2(g, [[x - 7, -H + 25], [x - 8, -H + 13], [x - 3, -H + 18], [x, -H + 11], [x + 3, -H + 18], [x + 8, -H + 13], [x + 7, -H + 25]], '#ffd257', 2); }
    }
    if (lv >= 2) { column(g, -W + 3, -5, H - 1, 7); column(g, W - 3, -5, H - 1, 7); column(g, -16, -5, H - 1, 6); column(g, 16, -5, H - 1, 6); }
    if (lv < 4) { line(g, [[0, -H - R - 5], [0, -H - R - 13]], 2.6); oval(g, 0, -H - R - 15, 4, 4, '#ffd257', 2); }
    if (lv >= 3) { banner(g, -W + 14, -H - 24, 12, 20, '#8c6bb8', '#ffd257'); banner(g, W - 14, -H - 24, 12, 20, '#8c6bb8', '#ffd257'); pot(g, -W - 6, 1, 0.8); pot(g, W + 6, 1, 0.8); }
    if (lv >= 4) { dice(g, 0, -H - R - 14, 1, 0.25); sparkle(g, -22, -H - R - 4, 6); sparkle(g, 24, -H - R + 2, 6); }
  }),
});

// 王之雕像 0～5 階：本體是泥球親手畫的國王（king.png，去背原圖，由 build.js 載入成 KING），
// 只把身體的顏色從石頭一步步換成全金，其餘（表情、披風、長斧）照原圖；底座越來越氣派
const KING_BODY = [   // [描邊, 填色]
  ['#77706a', '#cbc5bb'], ['#857857', '#d3cab2'], ['#947a3c', '#dfcb94'], ['#a87c24', '#ecce74'], ['#bb7f14', '#f8d158'], ['#c98408', '#ffd23c'],
];
function kingImage([edge, fill]) {
  const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const E = rgb(edge), F = rgb(fill), c = document.createElement('canvas'); c.width = KING.width; c.height = KING.height;
  const g = c.getContext('2d'); g.drawImage(KING, 0, 0);
  const im = g.getImageData(0, 0, c.width, c.height), d = im.data, cl = (v) => Math.max(0, Math.min(1, v));
  for (let i = 0; i < d.length; i += 4) {
    const w = cl((d[i + 1] - d[i + 2] - 8) / 22) * cl((d[i + 1] - 70) / 40);   // 橘／膚色才換；紅披風、腮紅、黑白不動
    const t = cl((d[i + 2] - 24) / 136);
    for (let k = 0; k < 3; k++) d[i + k] = d[i + k] * (1 - w) + (E[k] + (F[k] - E[k]) * t) * w;
  }
  g.putImageData(im, 0, 0);
  // 分兩次縮小，線條才不會鋸齒
  const h = document.createElement('canvas'); h.width = c.width / 2; h.height = c.height / 2; const hg = h.getContext('2d'); hg.imageSmoothingQuality = 'high'; hg.drawImage(c, 0, 0, h.width, h.height);
  return h;
}
// 蠟筆筆觸：沿著線撒小點，邊緣毛毛的，跟國王的原圖同一種線
function crayon(g, pts, w, color, closed = true) {
  const n = closed ? pts.length : pts.length - 1; g.fillStyle = color;
  for (let i = 0; i < n; i++) {
    const [x1, y1] = pts[i], [x2, y2] = pts[(i + 1) % pts.length], L = Math.hypot(x2 - x1, y2 - y1), dx = (x2 - x1) / L, dy = (y2 - y1) / L;
    for (let t = 0; t < L; t += 0.35) for (let k = 0; k < 3; k++) {
      const o = (rnd() + rnd() - 1) * w * 0.62, r = rnd(0.35, 0.8);
      g.globalAlpha = rnd(0.65, 1); g.beginPath(); g.arc(x1 + dx * t - dy * o, y1 + dy * t + dx * o, r, 0, 7); g.fill();
    }
  }
  g.globalAlpha = 1;
}
const arc = (x, y, rx, ry, a, b, n = 30) => Array.from({ length: n + 1 }, (_, i) => { const t = a + (b - a) * i / n; return [x + Math.cos(t) * rx, y + Math.sin(t) * ry]; });
const fillPts = (g, pts, c) => { g.beginPath(); pts.forEach((p, i) => (i ? g.lineTo(...p) : g.moveTo(...p))); g.closePath(); g.fillStyle = c; g.fill(); };
// 圓形石台的一層：頂面橢圓＋側面
function drum(g, y, rx, h, topC, sideC, edge) {
  const ry = rx * 0.2, side = arc(0, y, rx, ry, 0, Math.PI).concat(arc(0, y - h, rx, ry, Math.PI, 0));
  fillPts(g, side, sideC); crayon(g, side, 3, edge);
  const top = arc(0, y - h, rx, ry, 0, Math.PI * 2); fillPts(g, top, topC); crayon(g, top.slice(0, -1), 3, edge);
}
// 紅毯從台面垂到前面，下緣一圈白毛邊（跟披風同一套）
function carpet(g, y, h, rx, w) {
  const ry = rx * 0.2, front = (x) => y - h + ry * Math.sqrt(1 - (x / rx) ** 2);
  const xs = Array.from({ length: 13 }, (_, i) => -w + w * 2 * i / 12);
  const p = [[-w * 0.92, y - h - ry * 0.35], [w * 0.92, y - h - ry * 0.35]].concat(xs.slice().reverse().map((x) => [x, front(x) + h - 2.5]));
  fillPts(g, p, '#b00a04'); crayon(g, p, 2.2, '#1c1410');
  const hem = xs.map((x) => [x, front(x) + h - 3]);
  g.beginPath(); hem.forEach((q, i) => (i ? g.lineTo(...q) : g.moveTo(...q))); g.lineWidth = 5; g.lineCap = 'round'; g.strokeStyle = '#f1eeea'; g.stroke();
  crayon(g, hem, 6, '#fbfaf8', false);
}
const STATUE = [0, 1, 2, 3, 4, 5].map((st) => (g) => {
  const [top, side, edge] = [
    ['#cbc5bb', '#aba49a', '#77706a'], ['#d3cdc0', '#b3ab9c', '#857857'], ['#ddd5c3', '#bdb29c', '#947a3c'],
    ['#e6dcc4', '#cbbd98', '#a87c24'], ['#fbf4e2', '#ecdcb0', '#bb7f14'], ['#fff3c4', '#ffd23c', '#c98408'],
  ][st];
  const R = 48;
  g.fillStyle = 'rgba(50,32,16,.28)'; g.beginPath(); g.ellipse(0, -5, (st >= 3 ? 62 : R) + 9, 14, 0, 0, 7); g.fill();
  let y = -10;
  if (st >= 3) { drum(g, y, 60, 7, top, side, edge); y -= 9; }
  const h = st >= 3 ? 12 : 13;
  drum(g, y, R, h, top, side, edge);
  if (st === 1 || st >= 4) crayon(g, arc(0, y - h * 0.45, R, R * 0.2, 0.1, Math.PI - 0.1), 2.4, st >= 5 ? '#fff6cf' : '#e0a21c', false);
  if (st >= 2) carpet(g, y, h, R, 25);
  const foot = y - h + 3;
  const k = 0.205, img = kingImage(KING_BODY[st]);   // 原圖身體中心 x≈286、腳底 y≈362
  g.imageSmoothingQuality = 'high'; g.drawImage(img, -286 * k, foot - 358 * k, KING.width * k, KING.height * k);
  if (st >= 5) { sparkle(g, -47, foot - 58, 7); sparkle(g, 43, foot - 50, 6); }
});
