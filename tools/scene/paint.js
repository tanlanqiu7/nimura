// 場景美術的畫圖程式（在瀏覽器頁面裡跑，由 build.js 開啟並存成 assets/scene/ 的圖）
// 畫風：平塗、近黑粗線、細節少，跟薯來姆與一般怪物同一套。座標單位＝遊戲像素。
const INK = '#26221b';
const LW = 3.2;               // 建築外框線
const DW = 1.8;               // 內部細線

let seed = 1;
const srand = (s) => { seed = s; };
const rnd = (a = 0, b = 1) => { seed = (seed * 16807) % 2147483647; return a + (seed / 2147483647) * (b - a); };

// ---------- 手抖線條 ----------
// 把折線切成小段再抖一點，角落保留，看起來像手畫
function wob(pts, closed, amt = 0.8, step = 16) {
  const out = [], n = closed ? pts.length : pts.length - 1;
  for (let i = 0; i < n; i++) {
    const [x1, y1] = pts[i], [x2, y2] = pts[(i + 1) % pts.length];
    const k = Math.max(1, Math.round(Math.hypot(x2 - x1, y2 - y1) / step));
    for (let j = 0; j < k; j++) out.push([x1 + (x2 - x1) * j / k + rnd(-amt, amt), y1 + (y2 - y1) * j / k + rnd(-amt, amt)]);
  }
  if (!closed) out.push(pts[pts.length - 1]);
  return out;
}
// 用中點二次曲線串起來
function smooth(g, p, closed) {
  g.beginPath();
  const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  if (closed) {
    const s = mid(p[p.length - 1], p[0]); g.moveTo(...s);
    p.forEach((q, i) => g.quadraticCurveTo(...q, ...mid(q, p[(i + 1) % p.length])));
    g.closePath();
  } else {
    g.moveTo(...p[0]);
    for (let i = 1; i < p.length - 1; i++) g.quadraticCurveTo(...p[i], ...mid(p[i], p[i + 1]));
    g.lineTo(...p[p.length - 1]);
  }
}
const ell = (x, y, rx, ry, n = 22) => Array.from({ length: n }, (_, i) => [x + Math.cos(i / n * Math.PI * 2) * rx, y + Math.sin(i / n * Math.PI * 2) * ry]);

function paint(g, fill, w, ink) {
  if (fill) { g.fillStyle = fill; g.fill(); }
  if (w) { g.lineWidth = w; g.strokeStyle = ink || INK; g.lineJoin = g.lineCap = 'round'; g.stroke(); }
}
// 多邊形（角稍圓）、圓角方塊、橢圓、線
const poly = (g, pts, fill, w = LW, ink) => { smooth(g, wob(pts, true, 0.6, 9), true); paint(g, fill, w, ink); };
const box = (g, x, y, w, h, fill, lw = LW, ink) => poly(g, [[x, y], [x + w, y], [x + w, y + h], [x, y + h]], fill, lw, ink);
const oval = (g, x, y, rx, ry, fill, w = LW, ink) => { smooth(g, ell(x, y, rx, ry).map(([a, b]) => [a + rnd(-0.4, 0.4), b + rnd(-0.4, 0.4)]), true); paint(g, fill, w, ink); };
const line = (g, pts, w = DW, ink = INK) => { smooth(g, wob(pts, false, 0.5, 14), false); paint(g, null, w, ink); };
const curve = (g, pts, w = DW, ink = INK) => { smooth(g, pts, false); paint(g, null, w, ink); };
// 小「^」麵衣紋，跟炸物怪同一種
const crumb = (g, x, y, s = 5, ink = '#a8662a', w = 1.8) => curve(g, [[x - s, y + s * 0.5], [x - s * 0.3, y - s * 0.5], [x + s * 0.3, y - s * 0.5], [x + s, y + s * 0.5]], w, ink);
// 炸物的波浪邊
function bumpy(pts, size, depth) {
  const out = [];
  for (let i = 0; i < pts.length; i++) {
    const [x1, y1] = pts[i], [x2, y2] = pts[(i + 1) % pts.length], L = Math.hypot(x2 - x1, y2 - y1), k = Math.max(1, Math.round(L / size));
    const nx = (y2 - y1) / L, ny = -(x2 - x1) / L;
    for (let j = 0; j < k; j++) for (const [t, d] of [[0, 0], [0.25, 0.8], [0.5, 1], [0.75, 0.8]]) {
      const u = (j + t) / k; out.push([x1 + (x2 - x1) * u + nx * d * depth, y1 + (y2 - y1) * u + ny * d * depth]);
    }
  }
  return out;
}

// ---------- 夜晚的燈 ----------
// 畫建築時順便記下會發光的地方，build.js 再另外輸出一張只有燈光的圖（n_建築_等級.png），天黑時疊上去。
// draw(g, src)：把那個零件用亮的樣子重畫一次；src＝整棟建築的圖
let LIGHTS = null;
const lamp = (g, x, y, r, draw, c = '255,190,90') => { if (LIGHTS) LIGHTS.push({ m: g.getTransform(), seed, x, y, r, draw, c }); };
// 沒有專屬零件的地方：照原圖貼回來（保持白天的亮度）再罩一層暖色
const litArea = (g, x, y, rx, ry, r, square, c, bottom = 99) => lamp(g, x, y, r, (k, src) => {
  const m = k.getTransform();
  k.save(); k.beginPath(); square ? k.rect(x - rx, y - ry, rx * 2, ry * 2) : k.ellipse(x, y, rx, ry, 0, 0, 7); k.clip(); k.beginPath(); k.rect(-99, -200, 198, 200 + bottom); k.clip();
  k.setTransform(1, 0, 0, 1, 0, 0); k.drawImage(src, 0, 0); k.setTransform(m);
  k.fillStyle = 'rgba(255,206,110,.28)'; k.fillRect(x - rx, y - ry, rx * 2, ry * 2); k.restore();
}, c);
function drawLights(g, list, src) {
  const old = LIGHTS; LIGHTS = null;
  for (const l of list) {   // 先鋪光暈
    g.setTransform(l.m); const q = g.createRadialGradient(l.x, l.y, 0, l.x, l.y, l.r);
    q.addColorStop(0, `rgba(${l.c},.55)`); q.addColorStop(0.45, `rgba(${l.c},.2)`); q.addColorStop(1, `rgba(${l.c},0)`);
    g.fillStyle = q; g.fillRect(l.x - l.r, l.y - l.r, l.r * 2, l.r * 2);
  }
  for (const l of list) { g.setTransform(l.m); srand(l.seed); l.draw(g, src); }
  LIGHTS = old;
}

// ---------- 共用零件 ----------
const windowLit = (g, x, y, w, h, lit) => {
  lamp(g, x + w / 2, y + h / 2, w * 1.5, (k) => windowLit(k, x, y, w, h, true));
  box(g, x, y, w, h, lit ? '#ffdc7a' : '#a9cfd6', 2.4);
  line(g, [[x + w / 2, y], [x + w / 2, y + h]], 1.6); line(g, [[x, y + h / 2], [x + w, y + h / 2]], 1.6);
};
const door = (g, x, y, w, h, c = '#8a5a34') => {
  poly(g, [[x - w / 2, y], [x - w / 2, y - h * 0.65], [x - w * 0.3, y - h], [x + w * 0.3, y - h], [x + w / 2, y - h * 0.65], [x + w / 2, y]], c, 2.6);
  oval(g, x + w * 0.24, y - h * 0.42, 1.4, 1.4, '#f0c94a', 1.2);
};
const lantern = (g, x, y, s = 1, c = '#e2574a') => {
  lamp(g, x, y, 22 * s, (k) => { lantern(k, x, y, s, c); k.fillStyle = 'rgba(255,232,150,.5)'; k.beginPath(); k.ellipse(x, y, 5 * s, 5.5 * s, 0, 0, 7); k.fill(); });
  line(g, [[x, y - 11 * s], [x, y - 6 * s]], 1.8);
  oval(g, x, y, 6.5 * s, 7 * s, c, 2.2); line(g, [[x - 5 * s, y], [x + 5 * s, y]], 1.2, '#ffd98a');
};
const pot = (g, x, y, s = 1) => {
  oval(g, x, y - 14 * s, 8 * s, 7 * s, '#7fb05a', 2.2);
  poly(g, [[x - 6 * s, y - 8 * s], [x + 6 * s, y - 8 * s], [x + 4.5 * s, y], [x - 4.5 * s, y]], '#c8714a', 2.2);
};
const shrimpTail = (g, x, y, s = 1) => {
  poly(g, [[x - 5 * s, y], [x - 16 * s, y - 24 * s], [x - 5 * s, y - 27 * s], [x, y - 14 * s], [x + 5 * s, y - 27 * s], [x + 16 * s, y - 24 * s], [x + 5 * s, y]], '#e0623f', 2.8);
  line(g, [[x - 3 * s, y - 4 * s], [x - 9 * s, y - 19 * s]], 1.4); line(g, [[x + 3 * s, y - 4 * s], [x + 9 * s, y - 19 * s]], 1.4);
};
// 屋頂流下來的金麵衣（4 級的頭目素材裝飾）
const batterDrip = (g, x1, x2, y, h, n = 5) => {
  const p = [[x1, y]], w = (x2 - x1) / n;
  p.push([x2, y]);
  for (let i = n - 1; i >= 0; i--) {
    const a = x1 + w * i, d = h * (i % 2 ? 1 : 0.62);
    p.push([a + w * 0.92, y + d * 0.7], [a + w * 0.5, y + d], [a + w * 0.08, y + d * 0.7], [a, y + h * 0.25]);
  }
  smooth(g, p, true); paint(g, '#ffc63d', 2.8);
};
const sparkle = (g, x, y, s = 5, c = '#fff3b8') => poly2(g, [[x, y - s], [x + s * 0.28, y - s * 0.28], [x + s, y], [x + s * 0.28, y + s * 0.28], [x, y + s], [x - s * 0.28, y + s * 0.28], [x - s, y], [x - s * 0.28, y - s * 0.28]], c);
const poly2 = (g, pts, c, w = 1.4) => { g.beginPath(); pts.forEach((p, i) => (i ? g.lineTo(...p) : g.moveTo(...p))); g.closePath(); paint(g, c, w); };
const snailShell = (g, x, y, r, c = '#5b9b6b') => {
  oval(g, x, y, r, r * 0.95, c, 2.8);
  const p = []; for (let i = 0; i <= 30; i++) { const a = i / 30 * Math.PI * 4.2 + 0.6, q = r * 0.86 * (1 - i / 32); p.push([x + Math.cos(a) * q, y + Math.sin(a) * q * 0.95]); }
  curve(g, p, 2);
};
const shadow = (g, w) => { g.fillStyle = 'rgba(50,32,16,.28)'; g.beginPath(); g.ellipse(0, 0, w / 2, 9, 0, 0, 7); g.fill(); };
const stripes = (g, x, y, w, h, n, a, b, flare = 6) => {
  // 條紋布棚，下緣一個一個半圓
  const pts = [[x + flare, y], [x + w - flare, y], [x + w, y + h]];
  for (let i = n - 1; i >= 0; i--) { const u = w / n; pts.push([x + u * (i + 0.8), y + h + 6], [x + u * (i + 0.5), y + h + 8], [x + u * (i + 0.2), y + h + 6], [x + u * i, y + h]); }
  smooth(g, pts, true); g.save(); paint(g, a, 0); g.clip();
  for (let i = 1; i < n; i += 2) { g.fillStyle = b; g.beginPath(); const u = w / n, v = (w - flare * 2) / n; g.moveTo(x + flare + v * i, y - 4); g.lineTo(x + flare + v * (i + 1), y - 4); g.lineTo(x + u * (i + 1), y + h + 12); g.lineTo(x + u * i, y + h + 12); g.fill(); }
  g.restore(); smooth(g, pts, true); paint(g, null, 2.8);
};

// ---------- 建築（原點＝地面中央，往上是負） ----------
const BUILDINGS = {
  food: [
    (g) => {   // 1 級：布棚攤車
      shadow(g, 122);
      line(g, [[-46, -24], [-46, -70]], 4); line(g, [[46, -24], [46, -70]], 4);
      box(g, -36, -56, 72, 28, '#6b4a30', 0);
      oval(g, -14, -39, 14, 7, '#7d8288', 2.6); curve(g, [[-18, -52], [-13, -57], [-18, -62], [-13, -67]], 2, '#f4ead6');
      for (const x of [12, 21, 30]) { line(g, [[x, -36], [x, -56]], 1.6); oval(g, x, -49, 4.5, 6.5, '#efae48', 2); }
      box(g, -54, -36, 108, 25, '#c98d52'); line(g, [[-52, -24], [52, -24]], DW, '#8c5a30');
      oval(g, -32, -8, 9, 9, '#8a5a34'); oval(g, 32, -8, 9, 9, '#8a5a34'); oval(g, -32, -8, 2, 2, INK, 0); oval(g, 32, -8, 2, 2, INK, 0);
      stripes(g, -62, -86, 124, 18, 7, '#fbf3e0', '#e2604a');
      litArea(g, 0, -47, 34, 10, 52, true);
    },
    (g) => { restaurant(g, 2); }, (g) => { restaurant(g, 3); }, (g) => { restaurant(g, 4); },
  ],
  potion: [1, 2, 3, 4].map((lv) => (g) => {
    const k = [0.84, 0.93, 1, 1][lv - 1], W = 58 * k + (lv > 1 ? 4 : 0);
    shadow(g, W * 2 + 18);
    if (lv >= 4) snailShell(g, 46, -58, 29);
    // 大藥瓶屋頂
    const R = 31 * k, cy = -46 * k - R * 0.3, liq = ['#7cc4e0', '#7cc4e0', '#b08be0', '#f08fb0'][lv - 1];
    box(g, -9 * k, cy - R - 8 * k, 18 * k, 13 * k, '#dff1f2');
    oval(g, 0, cy, R * 1.12, R, '#dff1f2');
    g.save(); smooth(g, ell(0, cy, R * 1.12 - 3, R - 3), true); g.clip();
    g.fillStyle = liq; g.beginPath(); g.moveTo(-60, cy - 11); g.quadraticCurveTo(-18, cy - 19, 0, cy - 11); g.quadraticCurveTo(18, cy - 3, 60, cy - 13); g.lineTo(60, 0); g.lineTo(-60, 0); g.fill(); g.restore();
    oval(g, 0, cy, R * 1.12, R, null);
    for (const [x, y, r] of [[-12, -1, 4], [7, 3, 3], [14, -5, 2.4]]) oval(g, x * k, cy + y * k, r, r, '#ffffffaa', 1.4);
    box(g, -11 * k, cy - R - 14 * k, 22 * k, 9 * k, '#b9814c');
    litArea(g, 0, cy, R * 1.06, R * 0.94, R * 1.5, false, '190,220,255', -40 * k - 15);
    // 房身
    const T = -40 * k - 2;
    box(g, -W, T, W * 2, -T, '#f3e6c8');
    poly(g, [[-W - 7, T + 4], [-W + 7, T - 11], [W - 7, T - 11], [W + 7, T + 4]], '#5f97a8');
    door(g, 0, 0, 22, 30 * k, '#4f7f8c');
    windowLit(g, -W + 9, T + 11, 18 * k, 16 * k, lv >= 3); windowLit(g, W - 9 - 18 * k, T + 11, 18 * k, 16 * k, lv >= 3);
    if (lv >= 2) { bottle(g, -W - 2, 0, '#8fcf6a', 1); bottle(g, -W + 12, 2, '#f0a24a', 0.8); }
    if (lv >= 3) { lantern(g, -W - 3, T + 18, 0.9, '#8fcf6a'); lantern(g, W + 3, T + 18, 0.9, '#b08be0'); bottle(g, W + 1, 1, '#e76a8a', 1.05); }
    if (lv >= 4) { sparkle(g, -40, cy - 12); sparkle(g, 26, cy - 34, 6); snailShell(g, W - 14, -7, 9, '#e0c070'); }
  }),
  gacha: [1, 2, 3, 4].map((lv) => (g) => {
    const k = [0.68, 0.74, 0.8, 0.8][lv - 1], W = 53 * k;
    shadow(g, W * 2 + 30);
    if (lv >= 2) for (const s of lv >= 4 ? [1] : [-1, 1]) {   // 小旗
      line(g, [[s * (W + 12), 0], [s * (W + 12), -62]], 3); poly(g, [[s * (W + 12), -62], [s * (W + 28), -55], [s * (W + 12), -47]], s < 0 ? '#7cc4e0' : '#ffd257', 2.4);
    }
    const cy = -46 * k - 32 * k, R = 38 * k;
    oval(g, 0, cy, R * 1.05, R, '#e8f4f2');
    const cols = ['#e2604a', '#ffd257', '#7cc4e0', '#8fcf6a', '#b08be0', '#f59ab8'];
    g.save(); smooth(g, ell(0, cy, R * 1.05 - 2, R - 2), true); g.clip();
    let i = 0;
    for (let row = 0; row < 3 + (lv > 2 ? 1 : 0); row++) for (let c = -3; c <= 3; c++) {
      const x = c * 16.5 * k + (row % 2 ? 8 * k : 0), y = cy + R - 9 * k - row * 14.5 * k, r = 8.6 * k;
      oval(g, x, y, r, r, '#fff8ea', 2); g.save(); smooth(g, ell(x, y, r - 1, r - 1), true); g.clip(); g.fillStyle = cols[(i++ * 5 + row) % 6]; g.fillRect(x - r, y - r, r * 2, r); g.restore(); line(g, [[x - r, y], [x + r, y]], 1.6);
    }
    g.restore(); oval(g, 0, cy, R * 1.05, R, null);
    curve(g, [[-R * 0.72, cy - R * 0.2], [-R * 0.6, cy - R * 0.55], [-R * 0.3, cy - R * 0.75]], 3.4, '#ffffff');
    litArea(g, 0, cy, R * 0.99, R * 0.94, R * 1.6, false, undefined, -54 * k - 2);
    // 機身
    poly(g, [[-W + 3, -48 * k], [W - 3, -48 * k], [W + 3, 0], [-W - 3, 0]], '#f08fb0');
    box(g, -W - 4, -54 * k, W * 2 + 8, 11 * k, '#fbf3e0');
    oval(g, -15 * k, -26 * k, 11 * k, 11 * k, '#fbf3e0', 2.6); line(g, [[-22 * k, -26 * k], [-8 * k, -26 * k]], 4.2);
    box(g, 6 * k, -32 * k, 24 * k, 26 * k, '#6b3a4c', 2.6); oval(g, 18 * k, -12 * k, 7 * k, 6 * k, '#ffd257', 2);
    poly(g, [[-20 * k, cy - R + 5], [-13 * k, cy - R - 9 * k], [13 * k, cy - R - 9 * k], [20 * k, cy - R + 5]], '#e2604a');
    if (lv >= 3) {
      for (let a = 0; a < 7; a++) oval(g, -W + 4 + a * (W * 2 - 8) / 6, -48.5 * k, 2.6, 2.6, a % 2 ? '#ffd257' : '#ff8a70', 1.4);
      if (lv === 3) star5(g, 0, cy - R + 4, 11, '#ffd257');
    }
    if (lv >= 4) { batterDrip(g, -25, 25, cy - R - 4, 17, 5); shrimpTail(g, -W - 14, 0, 1); sparkle(g, -34, cy - 30, 6); sparkle(g, 37, cy - 24); }
  }),
};
const bottle = (g, x, y, c, s = 1) => { box(g, x - 2.5 * s, y - 20 * s, 5 * s, 7 * s, '#dff1f2', 2); oval(g, x, y - 7 * s, 7 * s, 7 * s, c, 2.4); };
const star5 = (g, x, y, r, c) => poly2(g, Array.from({ length: 10 }, (_, i) => { const a = -Math.PI / 2 + i * Math.PI / 5, q = i % 2 ? r * 0.48 : r; return [x + Math.cos(a) * q, y + Math.sin(a) * q]; }), c, 2.4);

function restaurant(g, lv) {
  const W = lv === 2 ? 54 : 61, H = lv === 2 ? 46 : 52, R = lv === 2 ? 30 : 34;
  shadow(g, W * 2 + 20);
  box(g, W - 34, -H - R - 8, 15, 28, '#a8624a'); box(g, W - 37, -H - R - 12, 21, 7, '#c8795a');   // 煙囪
  box(g, -W, -H, W * 2, H, '#f6e6c2');
  poly(g, [[-W - 9, -H + 5], [-W + 14, -H - R], [W - 14, -H - R], [W + 9, -H + 5]], '#d8743c');
  for (const x of [-26, 0, 26]) line(g, [[x * 0.9, -H - R + 6], [x * 1.1, -H - 6]], 1.6, '#9a4a22');
  stripes(g, -W + 1, -H + 3, W * 2 - 2, 9, 8, '#fbf3e0', '#e2604a', 2);
  door(g, 0, 0, 23, 29);
  windowLit(g, -W + 9, -28, 21, 16, lv >= 3); windowLit(g, W - 30, -28, 21, 16, lv >= 3);
  // 炸蝦招牌
  oval(g, 0, -H - R / 2 + 1, 20, 12, '#fbf3e0', 2.6);
  smooth(g, bumpy(ell(-3, -H - R / 2 + 1, 9, 4.5, 8), 5, 1.4), true); paint(g, '#efae48', 2);
  poly(g, [[6, -H - R / 2 + 1], [13, -H - R / 2 - 5], [13, -H - R / 2 + 6]], '#e0623f', 1.8);
  if (lv >= 3) { lantern(g, -W - 3, -H + 26); lantern(g, W + 3, -H + 26); pot(g, -W + 1, 1, 0.9); pot(g, W - 1, 1, 0.9); }
  if (lv >= 4) { batterDrip(g, -W + 12, W - 12, -H - R - 3, 11, 9); shrimpTail(g, -W + 2, -H - 14, 0.95); sparkle(g, 20, -H - R - 12, 6); sparkle(g, W + 4, -H - 12); }
}

// ---------- 地圖零件 ----------
const SOFT = '#8f6a33';
const tuft = (g, x, y, s, c) => { curve(g, [[x - s, y - s * 0.8], [x - s * 0.5, y - s * 0.2], [x - s * 0.2, y]], 2, c); curve(g, [[x, y - s * 1.3], [x, y]], 2, c); curve(g, [[x + s, y - s * 0.8], [x + s * 0.5, y - s * 0.2], [x + s * 0.2, y]], 2, c); };
const flower = (g, x, y, c) => { for (let i = 0; i < 5; i++) oval(g, x + Math.cos(i * 1.257) * 3.6, y + Math.sin(i * 1.257) * 3.2, 2.8, 2.6, c, 1.2, '#6d6a45'); oval(g, x, y, 2, 2, '#f2c33c', 0); };
const roundTree = (g, x, y, s, c = '#8fb35c') => {
  g.fillStyle = 'rgba(50,40,16,.22)'; g.beginPath(); g.ellipse(x, y, 22 * s, 7 * s, 0, 0, 7); g.fill();
  box(g, x - 5 * s, y - 24 * s, 10 * s, 24 * s, '#9a6b42', 2.8);
  smooth(g, bumpy(ell(x, y - 44 * s, 24 * s, 22 * s, 8), 18 * s, 4 * s), true); paint(g, c, 3); tuftMark(g, x - 8 * s, y - 46 * s); tuftMark(g, x + 9 * s, y - 38 * s);
};
const tuftMark = (g, x, y) => curve(g, [[x - 5, y + 2], [x - 2, y - 2], [x + 2, y - 2], [x + 5, y + 2]], 1.8, '#5f8038');
const wheat = (g, x, y, s, soft) => {
  const ink = soft ? '#b58a35' : INK, w = soft ? 1.6 : 2;
  for (const [dx, tilt] of [[-9, -5], [9, 5], [-3.5, -1.5], [4, 2]]) {
    curve(g, [[x + dx * s * 0.5, y], [x + dx * s * 0.8, y - 14 * s], [x + (dx + tilt) * s, y - 26 * s]], soft ? 1.8 : 2.4, soft ? ink : '#8a6a2a');
    const tx = x + (dx + tilt * 1.3) * s, ty = y - 30 * s;
    oval(g, tx, ty, 3.8 * s, 8.5 * s, soft ? '#efcb62' : '#f3c14a', w, ink);
    line(g, [[tx, ty - 5 * s], [tx, ty + 5 * s]], 1.1, '#b0802c');
  }
};
const stone = (g, x, y, s, c = '#c9c0a8') => { poly(g, [[x - 12 * s, y], [x - 9 * s, y - 9 * s], [x + 2 * s, y - 12 * s], [x + 11 * s, y - 6 * s], [x + 13 * s, y]], c, 2.6); };
const fencePost = (g, x, y, h) => { poly(g, [[x - 5, y], [x - 5, y - h + 5], [x, y - h], [x + 5, y - h + 5], [x + 5, y]], '#b98652', 2.6); };
function fenceH(g, x1, x2, y, h = 26) {
  box(g, x1, y - h * 0.72, x2 - x1, 5, '#a87545', 2.2); box(g, x1, y - h * 0.36, x2 - x1, 5, '#a87545', 2.2);
  const n = Math.round((x2 - x1) / 24); for (let i = 0; i <= n; i++) fencePost(g, x1 + (x2 - x1) * i / n, y, h);
}
function fenceV(g, x, y1, y2, h = 24) { const n = Math.round((y2 - y1) / 17); for (let i = 0; i <= n; i++) fencePost(g, x, y1 + (y2 - y1) * i / n, h); }
const oilPool = (g, x, y, rx, ry) => {
  smooth(g, bumpy(ell(x, y, rx, ry, 12), 14, 3), true); paint(g, '#c98234', 3);
  oval(g, x, y + 2, rx - 7, ry - 5, '#f3b93c', 2.4);
  for (const [a, b, r] of [[-0.4, 0, 4], [0.1, 0.25, 5.5], [0.45, -0.15, 3.4]]) oval(g, x + rx * a, y + ry * b, r, r * 0.85, '#ffe08a', 1.6);
};
const blobRect = (r, amt, step) => wob([[r.x + 14, r.y], [r.x + r.w - 14, r.y], [r.x + r.w, r.y + 14], [r.x + r.w, r.y + r.h - 14], [r.x + r.w - 14, r.y + r.h], [r.x + 14, r.y + r.h], [r.x, r.y + r.h - 14], [r.x, r.y + 14]], true, amt, step);
// 直的波浪分界，左邊整片塗滿
const leftOf = (x0, amp, f) => { const p = [[-60, -40]]; for (let y = -40; y <= 800; y += 14) p.push([x0 + Math.sin(y * f) * amp + Math.sin(y * f * 2.7) * amp * 0.4, y]); p.push([-60, 800]); return p; };

function drawPlain(g, NV) {
  const r = NV.ZONES[0].rect;
  srand(71);
  const edge = blobRect(r, 3.5, 34);
  g.save(); smooth(g, edge, true); g.fillStyle = '#c8d193'; g.fill(); g.clip();
  smooth(g, leftOf(425, 14, 0.021), true); paint(g, '#eed58c', 3, '#c4a552');
  const crust = leftOf(228, 10, 0.017); smooth(g, bumpy(crust, 22, 6), true); paint(g, '#e6b46a', 3.2, '#b57a34');
  // 小路：村口 → 圓盤
  smooth(g, wob([[660, 358], [560, 362], [470, 352], [380, 362], [380, 402], [470, 396], [560, 404], [660, 402]], true, 3, 24), true); paint(g, '#e3cf9a', 2.4, '#b9a263');
  // 地面小紋理（淡，不搶角色）
  for (let i = 0; i < 26; i++) tuft(g, rnd(445, 620), rnd(70, 690), rnd(5, 8), '#9dad62');
  for (let i = 0; i < 11; i++) flower(g, rnd(450, 612), rnd(70, 690), ['#fffaf0', '#f6b0a0', '#ffe28a'][i % 3]);
  for (let gy = 0; gy < 9; gy++) for (let gx = 0; gx < 4; gx++) { const x = 262 + gx * 44 + (gy % 2) * 20 + rnd(-6, 6), y = 100 + gy * 72 + rnd(-10, 10); if (Math.abs(y - 385) > 88) wheat(g, x, y, 0.72, true); }
  for (let i = 0; i < 46; i++) crumb(g, rnd(34, 212), rnd(64, 690), rnd(4, 7), '#b57a34', 2);
  // 艾比可的大圓盤石台
  const a = NV.ZONES[0].arena;
  oval(g, a.x, a.y + 8, 128, 72, '#a89a7c', 3.2); oval(g, a.x, a.y, 128, 70, '#ded3b6', 3.2);
  oval(g, a.x, a.y, 106, 56, null, 2.2, '#b3a684');
  for (let i = 0; i < 12; i++) { const t = i * Math.PI / 6 + 0.2; line(g, [[a.x + Math.cos(t) * 107, a.y + Math.sin(t) * 57], [a.x + Math.cos(t) * 126, a.y + Math.sin(t) * 68]], 2, '#b3a684'); }
  smooth(g, bumpy(ell(a.x - 12, a.y, 40, 15, 12), 12, 3), true); paint(g, null, 2.2, '#b3a684');
  smooth(g, [[a.x + 30, a.y - 4], [a.x + 62, a.y - 20], [a.x + 54, a.y], [a.x + 62, a.y + 18], [a.x + 30, a.y + 5]], true); paint(g, null, 2.2, '#b3a684');
  // 邊緣的立體裝飾
  oilPool(g, 96, 96, 48, 24); oilPool(g, 62, 596, 34, 20);
  for (const [x, y, s] of [[168, 84, 1], [40, 188, 0.8], [196, 560, 0.8]]) { smooth(g, bumpy(ell(x, y - 8 * s, 17 * s, 13 * s, 8), 11, 3), true); paint(g, '#efae48', 2.8); crumb(g, x - 4, y - 10, 4); crumb(g, x + 6, y - 5, 4); }
  roundTree(g, 468, 112, 0.95); roundTree(g, 520, 98, 0.8, '#a3c06a'); roundTree(g, 594, 128, 1.05);
  roundTree(g, 602, 640, 1); roundTree(g, 552, 676, 0.85, '#a3c06a'); stone(g, 452, 678, 1); stone(g, 604, 252, 0.9); stone(g, 590, 500, 0.75);
  g.restore(); smooth(g, edge, true); paint(g, null, 5);
}

const cobble = (g, x, y, s) => { smooth(g, wob(ell(x, y, 10 * s * rnd(0.8, 1.15), 6.5 * s * rnd(0.8, 1.1), 7), true, 0.8, 30), true); paint(g, rnd() < 0.5 ? '#dccaa2' : '#d3bf95', 1.8, '#a98a5e'); };
function drawVillage(g, NV) {
  const v = NV.VILLAGE, S = NV.STREETS;
  srand(33);
  const edge = blobRect(v, 2.5, 34);
  g.save(); smooth(g, edge, true); g.fillStyle = '#b48d60'; g.fill(); g.clip();
  // 泥巴水漬
  for (let i = 0; i < 12; i++) { oval(g, rnd(670, 1250), rnd(60, 650), rnd(18, 34), rnd(7, 12), '#a67f54', 0); }
  // 道路
  const road = '#cdb283', rim = '#9b784e';
  const strips = [];
  for (const x of S.x) strips.push([x - 27, 166, 54, 488]);
  strips.push([650, S.y - 26, 620, 52], [S.x[0] - 27, S.south - 22, S.x[1] - S.x[0] + 54, 44], [928, S.south - 10, 64, 90], [S.x[0] - 27, 160, S.x[1] - S.x[0] + 54, 34]);
  const plaza = [960, 446, 104, 66];
  for (const [x, y, w, h] of strips) { smooth(g, wob([[x, y], [x + w, y], [x + w, y + h], [x, y + h]], true, 2, 22), true); paint(g, road, 5, rim); }
  oval(g, ...plaza, road, 5, rim);
  for (const [x, y, w, h] of strips) { g.fillStyle = road; g.fillRect(x + 3, y + 3, w - 6, h - 6); }
  oval(g, plaza[0], plaza[1], plaza[2] - 3, plaza[3] - 3, road, 0);
  g.fillStyle = road; g.fillRect(860, 396, 200, 52);
  for (const [x, y, w, h] of strips) for (let yy = y + 11; yy < y + h - 7; yy += 17) for (let xx = x + 14; xx < x + w - 8; xx += 27) if (rnd() < 0.62) cobble(g, xx + rnd(-4, 4) + ((yy - y) % 2 ? 8 : 0), yy + rnd(-2, 2), 1);
  oval(g, plaza[0], plaza[1], 76, 46, null, 2.4, '#a98a5e');
  for (let i = 0; i < 16; i++) { const t = i * Math.PI / 8; cobble(g, plaza[0] + Math.cos(t) * 90, plaza[1] + Math.sin(t) * 56, 0.8); }
  // 牆邊的草
  for (let i = 0; i < 30; i++) { const s = rnd() < 0.5; tuft(g, s ? rnd(662, 818) : rnd(1102, 1258), rnd(70, 650), rnd(4, 6), '#8f9a55'); }
  g.restore(); smooth(g, edge, true); paint(g, null, 5);
  // 路燈、木箱、木桶
  for (const [x, y] of [[892, 408], [1028, 408]]) { box(g, x - 2.5, y - 40, 5, 40, '#7a5636', 2.4); lantern(g, x, y - 40, 1.05, '#ffdc7a'); }
  box(g, 672, 402, 22, 18, '#c08a52', 2.8); line(g, [[674, 411], [692, 411]], 1.8); box(g, 677, 386, 18, 16, '#d09c62', 2.6);
  for (const x of [1232, 1250]) { oval(g, x, 408, 8.5, 11, '#b07a46', 2.8); line(g, [[x - 8, 405], [x + 8, 405]], 1.8); line(g, [[x - 8, 412], [x + 8, 412]], 1.8); }
  // 圍籬（三個出口留洞）
  fenceH(g, 668, 1252, 60, 26);
  fenceV(g, 656, 74, S.y - 42); fenceV(g, 1264, 74, S.y - 42); fenceV(g, 656, S.y + 58, 650); fenceV(g, 1264, S.y + 58, 650);
  fenceH(g, 668, 912, 664, 24); fenceH(g, 1008, 1252, 664, 24);
}

function drawGates(g, NV) {
  const [w, s, e] = NV.ZONES.map((z) => z.gate);
  srand(5);
  const patch = (x, y, a, b) => { smooth(g, wob([[x - a, y - b], [x + a, y - b], [x + a, y + b], [x - a, y + b]], true, 1.5, 16), true); paint(g, '#d3bc8c', 0); };
  patch(w.x - 10, w.y, 24, 24); patch(e.x + 10, e.y, 24, 24); patch(s.x, s.y, 30, 36);
  for (const [x, y] of [[w.x - 10, w.y], [e.x + 10, e.y]]) { line(g, [[x - 24, y - 24], [x + 24, y - 24]], 3); line(g, [[x - 24, y + 24], [x + 24, y + 24]], 3); }
  line(g, [[s.x - 30, s.y - 34], [s.x - 30, s.y + 34]], 3); line(g, [[s.x + 30, s.y - 34], [s.x + 30, s.y + 34]], 3);
}

function drawMap(g, NV) {
  srand(9);
  g.fillStyle = '#5d4933'; g.fillRect(0, 0, 1920, 1080);
  for (let i = 0; i < 130; i++) { const x = rnd(0, 1920), y = rnd(0, 1080); curve(g, [[x, y], [x + 7, y - 3], [x + 14, y]], 2, '#513e2b'); }
  drawForest(g, NV); drawAltarZone(g, NV);
  drawPlain(g, NV); drawVillage(g, NV); drawGates(g, NV);
}

// 未開放區的雲霧：一朵一朵疊滿整區
function drawFog(g, r, pal) {
  srand(r.w);
  smooth(g, blobRect({ x: 3, y: 3, w: r.w - 6, h: r.h - 6 }, 3, 34), true); g.save(); paint(g, pal[0], 0); g.clip();
  const rows = Math.ceil(r.h / 62) + 1;
  for (let i = 0; i < rows; i++) for (let x = -60 + (i % 2) * 90; x < r.w + 90; x += 180) {
    const cx = x + rnd(-22, 22), cy = i * 62 + 14 + rnd(-8, 8), w = rnd(84, 112), c = pal[(i + Math.round(x / 180)) % 2 ? 1 : 2];
    smooth(g, bumpy([[cx - w, cy + 26], [cx - w * 0.62, cy - 12], [cx, cy - 34], [cx + w * 0.62, cy - 12], [cx + w, cy + 26], [cx + w * 0.8, cy + 50], [cx - w * 0.8, cy + 50]], 46, 13), true); paint(g, c, 3, pal[3]);
    curve(g, [[cx - 26, cy + 10], [cx - 14, cy + 1], [cx, cy + 8]], 2.4, pal[3]);
  }
  g.restore(); smooth(g, blobRect({ x: 3, y: 3, w: r.w - 6, h: r.h - 6 }, 1, 34), true); paint(g, null, 5);
}

// ---------- 王之雕像以外的小物 ----------
const PROPS = {
  lot: [180, 90, (g) => {   // 空地：木樁圍繩（原點＝地面中央）
    srand(4); oval(g, 0, -28, 62, 22, '#a07a50', 0);
    const P = [[-62, -50], [0, -56], [62, -50], [62, -4], [0, 2], [-62, -4]];
    for (let i = 0; i < 6; i++) { const [a, b] = [P[i], P[(i + 1) % 6]]; curve(g, [[a[0], a[1] - 12], [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2 - 5], [b[0], b[1] - 12]], 2.6, '#e8d6a8'); }
    for (const [x, y] of P) fencePost(g, x, y, 17);
  }],
  smoke: [40, 40, (g) => { smooth(g, bumpy(ell(0, -20, 11, 9, 7), 10, 3), true); paint(g, '#f6efe0', 2.4); }],
  wheat: [60, 60, (g) => { srand(8); wheat(g, 0, -4, 1.15); }],
  bubble: [24, 24, (g) => { oval(g, 0, -11, 7, 6, '#ffe08a', 2.2); }],
};
