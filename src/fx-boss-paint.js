// 泥村物語 原型：頭目招式、登場擊倒、升級轉職特效的「畫圖」部分（筆刷共用 fx-paint.js）
// 都不畫頭目本人，換上頭目的圖之後照樣能用。
window.NV = window.NV || {};

Object.assign(NV.FX_PAL, {
  fry: { ink: '#5a2408', deep: '#cf641a', main: '#f6a73c', light: '#ffdc92', core: '#fffaea' },     // 艾比可
  song: { ink: '#5a1244', deep: '#d0439a', main: '#ff8cc8', light: '#ffd0ea', core: '#ffffff' },
  snail: { ink: '#15381c', deep: '#3f8f3e', main: '#82cf52', light: '#d6f7a0', core: '#ffffff' },   // 千松雷
  fruit: { ink: '#3c4a08', deep: '#8fae12', main: '#cfe63a', light: '#f6ff9c', core: '#fffff0' },   // 祖傳果實
});

(() => {
  const { TAU, ph, out3, outExpo, outBack, r, poly, inked, halo, cut, starPts, star, moonPts, puffs, smoke, shards, boltPts, bolt } = NV.fxPaint.tools;
  const P = NV.FX_PAL;
  const circle = (g, x, y, q) => { g.beginPath(); g.arc(x, y, Math.max(0, q), 0, TAU); };
  const rrect = (g, x, y, w, h, q) => { g.beginPath(); g.roundRect(x, y, w, h, q); };
  // 蝸牛殼（中心 0,0，半徑約 R）：圓殼＋螺旋線
  const shell = (g, pal, R, w) => {
    inked(g, pal, w * 2, pal.deep, () => circle(g, 0, 0, R));
    g.fillStyle = pal.main; circle(g, -R * 0.07, -R * 0.09, R * 0.86); g.fill();
    g.fillStyle = pal.light; circle(g, -R * 0.2, -R * 0.26, R * 0.52); g.fill();
    g.fillStyle = pal.main; circle(g, -R * 0.1, -R * 0.12, R * 0.5); g.fill();
    g.beginPath(); for (let i = 0; i <= 60; i++) { const a = i / 60 * TAU * 2.1 + 0.5, q = R * (0.06 + 0.94 * Math.pow(i / 60, 1.15)); g.lineTo(Math.cos(a) * q, Math.sin(a) * q); }
    g.lineWidth = w; g.lineCap = 'round'; g.lineJoin = 'round'; g.strokeStyle = pal.ink; g.stroke();
  };
  const PIPS = [[], [[0, 0]], [[-1, -1], [1, 1]], [[-1, -1], [0, 0], [1, 1]], [[-1, -1], [1, -1], [-1, 1], [1, 1]], [[-1, -1], [1, -1], [0, 0], [-1, 1], [1, 1]], [[-1, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [1, 1]]];

  Object.assign(NV.fxPaint.CLIPS, {
    // ---------- 共用 ----------
    // 法陣（正圓單格；放進壓扁的容器裡轉，就是地上的法陣）
    sigil: { w: 300, h: 300, ox: 150, oy: 150, n: 1, fps: 1, loop: true, draw(g, u, f, pal) {
      halo(g, 0, 0, 148, pal.main, 0.5);
      for (const [c, x] of [[pal.ink, 6], [pal.light, 0]]) {
        g.strokeStyle = c; g.lineJoin = 'round';
        for (const [q, w] of [[138, 6], [112, 3], [48, 4]]) { circle(g, 0, 0, q); g.lineWidth = w + x; g.stroke(); }
        g.lineWidth = 4 + x;
        for (const d of [0, Math.PI / 3]) { poly(g, [0, 1, 2].map((i) => [Math.cos(d + i * TAU / 3) * 112, Math.sin(d + i * TAU / 3) * 112])); g.stroke(); }
        for (let i = 0; i < 12; i++) {                              // 外圈符文
          g.save(); g.rotate(i / 12 * TAU); g.translate(125, 0); g.lineWidth = 3 + x * 0.6; g.beginPath(); g.moveTo(-6, -8); g.lineTo(6, r(i) * 12 - 6); g.lineTo(-6, 8); if (i % 2) g.lineTo(6, 9); g.stroke(); g.restore();
        }
      }
      star(g, pal, 0, 0, 6, 40, 0.3, 2);
    } },

    // 往上飄散的光點（頭目被打倒）
    motes: { w: 280, h: 300, ox: 140, oy: 190, n: 26, fps: 20, draw(g, u, f, pal) {
      halo(g, 0, 0, 120, pal.light, 1 - ph(u, 0, 0.35));
      for (let i = 0; i < 46; i++) {
        const q = ph(u, 0.35 * r(i, 1), 0.35 * r(i, 1) + 0.65); if (q <= 0 || q >= 1) continue;
        const a = r(i, 2) * TAU, d = 46 * Math.sqrt(r(i, 3)), x = Math.cos(a) * d * (1 + 1.5 * out3(q)) + Math.sin(q * 6 + i) * 7, y = Math.sin(a) * d - 150 * q * (0.5 + 0.6 * r(i, 4)), s = (4 + 8 * r(i, 5)) * Math.sin(Math.PI * Math.pow(q, 0.5));
        if (s < 0.6) continue;
        if (i % 3) inked(g, pal, 3, i % 2 ? pal.main : pal.light, () => circle(g, x, y, s * 0.7)); else inked(g, pal, 3, pal.core, () => poly(g, starPts(x, y, 4, s * 0.5, s * 1.7, 0, i, 0)));
      }
    } },

    // 煙火
    firework: { w: 210, h: 210, ox: 105, oy: 100, n: 22, fps: 20, draw(g, u, f, pal) {
      halo(g, 0, 0, 98, pal.main, 0.8 * (1 - ph(u, 0, 0.4)));
      if (f < 3) star(g, pal, 0, 0, 8, 34 + f * 6, f, 2, 1.4);
      for (const [n, R, s0] of [[14, 84, 0], [9, 50, 0.3]]) for (let i = 0; i < n; i++) {
        const a = i / n * TAU + s0, d = R * outExpo(u * 0.9), t = R * outExpo(Math.max(0, u - 0.13) * 0.9), k = 1 - Math.pow(ph(u, 0.35, 1), 1.5), dy = 24 * u * u; if (k <= 0.03) continue;
        const c = Math.cos(a), s = Math.sin(a), w = 4.5 * k;
        inked(g, pal, 3, i % 2 ? pal.main : pal.light, () => poly(g, [[c * t, s * t + dy * 0.6], [c * d - s * w, s * d + c * w + dy], [c * (d + 7 * k), s * (d + 7 * k) + dy], [c * d + s * w, s * d - c * w + dy]]));
        if (u > 0.3 && (i + f) % 3 === 0) { g.fillStyle = pal.core; poly(g, starPts(c * d, s * d + dy, 4, 2.5 * k, 9 * k, 0, i, 0)); g.fill(); }
      }
    } },
    // 彩帶：六格＝六種顏色和形狀
    ribbon: { w: 26, h: 26, ox: 13, oy: 13, n: 6, fps: 1, loop: true, draw(g, u, f) {
      const pal = [P.red, P.gold, P.teal, P.violet, P.song, P.blue][f];
      inked(g, pal, 3, pal.main, () => (f % 2 ? poly(g, [[-4, -9], [5, -7], [4, 9], [-5, 7]]) : (g.beginPath(), g.moveTo(-9, -3), g.quadraticCurveTo(-3, -9, 1, -1), g.quadraticCurveTo(4, 5, 9, 0), g.lineTo(9, 5), g.quadraticCurveTo(2, 11, -2, 4), g.quadraticCurveTo(-5, -2, -9, 3), g.closePath())));
    } },

    // ---------- 艾比可 ----------
    // 炸蝦尾巴甩過去（朝右；原點＝頭目，尾扇最後掃過右前方）
    shrimptail: { w: 400, h: 330, ox: 130, oy: 205, n: 18, fps: 24, draw(g, u, f, pal) {
      const grow = out3(ph(u, 0, 0.22)) * (1 - Math.pow(ph(u, 0.72, 1), 2)), N = 22, L = 150 * grow; if (L < 6) return;
      const ang = (k) => -2.5 + 2.68 * outExpo(ph(u - k * 0.22, 0.16, 0.62)), pts = [[0, 0]];   // 越靠尾端越慢到，甩起來像鞭子
      for (let i = 1; i <= N; i++) { const a = ang(i / N), p = pts[i - 1]; pts.push([p[0] + Math.cos(a) * L / N, p[1] + Math.sin(a) * L / N]); }
      if (u > 0.24 && u < 0.7) {                                    // 甩動的殘影
        const a1 = ang(1), a0 = Math.max(-2.5, a1 - 1.5 * (1 - ph(u, 0.42, 0.7))), w = 34 * (1 - ph(u, 0.45, 0.7));
        if (a1 - a0 > 0.08 && w > 1) { g.globalAlpha = 0.75; g.fillStyle = pal.light; poly(g, moonPts(158, a0, a1, w)); g.fill(); g.fillStyle = pal.core; poly(g, moonPts(155, a0, a1, w * 0.4)); g.fill(); g.globalAlpha = 1; }
      }
      const [ex, ey] = pts[N], ea = ang(1), red = P.red;
      g.save(); g.translate(ex, ey); g.rotate(ea);                  // 紅色尾扇
      for (const d of [-0.62, 0.62, 0]) { g.save(); g.rotate(d); inked(g, pal, 6, red.main, () => { g.beginPath(); g.moveTo(-4, -5); g.quadraticCurveTo(22, -19, 46, -5); g.quadraticCurveTo(49, 3, 42, 6); g.quadraticCurveTo(20, 15, -4, 5); g.closePath(); }); g.lineWidth = 2.5; g.strokeStyle = red.deep; g.beginPath(); g.moveTo(6, 0); g.lineTo(36, 0); g.stroke(); g.restore(); }
      g.restore();
      const R = (i) => (24 - 11 * i / N) * (0.5 + 0.5 * grow), lump = (i) => 1 + 0.16 * r(i, 4);     // 麵衣：一節節不平整
      pts.forEach(([x, y], i) => { circle(g, x, y, R(i) * lump(i) + 3); g.fillStyle = pal.ink; g.fill(); });
      pts.forEach(([x, y], i) => { circle(g, x, y, R(i) * lump(i)); g.fillStyle = pal.deep; g.fill(); });
      pts.forEach(([x, y], i) => { circle(g, x - 1, y - 3, R(i) * lump(i) * 0.82); g.fillStyle = pal.main; g.fill(); });
      for (let i = 1; i < N; i++) for (let j = 0; j < 2; j++) { const [x, y] = pts[i], q = R(i); circle(g, x + (r(i, j + 7) - 0.5) * q * 1.3, y + (r(i, j + 9) - 0.6) * q * 1.2, 2 + 2.4 * r(i, j)); g.fillStyle = r(i, j + 3) > 0.4 ? pal.light : pal.deep; g.fill(); }
    } },
    // 鞭痕＋麵衣碎屑
    lash: { w: 240, h: 210, ox: 120, oy: 105, n: 16, fps: 24, draw(g, u, f, pal) {
      halo(g, 0, 0, 90, pal.main, 0.8 * (1 - ph(u, 0, 0.5)));
      const a1 = -1.1 + 2.2 * outExpo(ph(u, 0, 0.35)), a0 = -1.1 + 2.1 * Math.pow(ph(u, 0.35, 1), 2), w = 24 * (1 - Math.pow(ph(u, 0.3, 1), 2));
      g.save(); g.translate(-72, 0);
      if (a1 - a0 > 0.08 && w > 1) { inked(g, P.red, 6, P.red.deep, () => poly(g, moonPts(82, a0, a1, w, 0.6))); g.fillStyle = P.red.main; poly(g, moonPts(82, a0, a1, w * 0.72, 0.6, 1)); g.fill(); g.fillStyle = pal.core; poly(g, moonPts(80, a0, a1, w * 0.3, 0.6, 2)); g.fill(); }
      g.restore();
      for (let i = 0; i < 20; i++) {                                // 碎屑：不規則小塊，拋物線落下
        const a = -Math.PI * r(i, 1) * 1.1 + 0.2, d = 95 * out3(u) * (0.35 + 0.75 * r(i, 2)), s = (4 + 7 * r(i, 3)) * (1 - Math.pow(ph(u, 0.55, 1), 2)); if (s < 1) continue;
        const x = Math.cos(a) * d, y = Math.sin(a) * d * 0.8 + 70 * u * u;
        inked(g, pal, 3, i % 3 ? pal.main : pal.light, () => poly(g, starPts(x, y, 4, s * 0.8, s, i + u * 6, i, 0.4)));
      }
    } },
    // 擴散的波紋（正圓單格）：soundwave 圓滑波浪、roarwave 鋸齒
    soundwave: { w: 300, h: 300, ox: 150, oy: 150, n: 1, fps: 1, loop: true, draw(g, u, f, pal) {
      const ring = (R) => { g.beginPath(); for (let i = 0; i <= 160; i++) { const a = i / 160 * TAU, q = R + 7 * Math.sin(a * 14); g.lineTo(Math.cos(a) * q, Math.sin(a) * q); } g.closePath(); };
      for (const [c, w] of [[pal.ink, 14], [pal.main, 9], [pal.core, 3.5]]) { ring(134); g.lineWidth = w; g.strokeStyle = c; g.stroke(); }
      for (const [c, w] of [[pal.deep, 5], [pal.light, 3]]) { ring(112); g.lineWidth = w; g.strokeStyle = c; g.stroke(); }
    } },
    roarwave: { w: 300, h: 300, ox: 150, oy: 150, n: 1, fps: 1, loop: true, draw(g, u, f, pal) {
      const ring = (R, k) => { g.beginPath(); for (let i = 0; i < 56; i++) { const a = i / 56 * TAU, q = R + (i % 2 ? 1 : -1) * k * (0.7 + 0.6 * r(i, 1)); g.lineTo(Math.cos(a) * q, Math.sin(a) * q); } g.closePath(); };
      g.lineJoin = 'miter';
      for (const [c, w] of [[pal.ink, 13], [pal.main, 8.5], [P.yellow.light, 3.5]]) { ring(128, 9); g.lineWidth = w; g.strokeStyle = c; g.stroke(); }
      for (const [c, w] of [[pal.ink, 7], [pal.light, 3.5]]) { ring(100, 6); g.lineWidth = w; g.strokeStyle = c; g.stroke(); }
    } },
    // 三種音符
    note: { w: 44, h: 50, ox: 22, oy: 27, n: 3, fps: 1, loop: true, draw(g, u, f, pal) {
      const heads = f === 1 ? [[-9, 11], [10, 7]] : [[-4, 11]];
      for (const [c, w, q] of [[pal.ink, 8.5, 9], [pal.main, 4, 6.8]]) {
        g.strokeStyle = g.fillStyle = c; g.lineWidth = w; g.lineCap = 'round'; g.lineJoin = 'round';
        g.beginPath(); for (const [x, y] of heads) { g.moveTo(x + 5, y - 2); g.lineTo(x + 5, y - 27); }
        if (f === 0) { g.moveTo(1, -16); g.quadraticCurveTo(12, -12, 10, -2); } if (f === 1) { g.moveTo(-4, -16); g.lineTo(15, -20); g.moveTo(-4, -11); g.lineTo(15, -15); } g.stroke();
        for (const [x, y] of heads) { g.beginPath(); g.ellipse(x, y, q, q * 0.76, -0.4, 0, TAU); g.fill(); }
      }
      g.fillStyle = pal.core; circle(g, heads[0][0] - 2, heads[0][1] - 2, 2); g.fill();
    } },
    // 畫筆（筆尖在原點，筆桿往右上）
    brush: { w: 110, h: 110, ox: 16, oy: 94, n: 1, fps: 1, loop: true, draw(g) {
      g.rotate(-Math.PI / 4);
      inked(g, P.fry, 5, '#8a5a34', () => poly(g, [[44, -5], [104, -3], [104, 3], [44, 5]]));
      inked(g, P.silver, 5, P.silver.main, () => rrect(g, 28, -8, 19, 16, 3));
      inked(g, P.song, 5, P.song.main, () => { g.beginPath(); g.moveTo(-4, 0); g.quadraticCurveTo(12, -14, 29, -8); g.lineTo(29, 8); g.quadraticCurveTo(12, 12, -4, 0); g.closePath(); });
    } },
    // 空中刷出幾道顏料
    paint: { w: 190, h: 180, ox: 95, oy: 90, n: 16, fps: 20, draw(g, u) {
      g.globalAlpha = 1 - ph(u, 0.8, 1);
      [P.song, P.gold, P.teal, P.violet].forEach((pal, i) => {
        const q = out3(ph(u, i * 0.13, i * 0.13 + 0.26)); if (q <= 0) return;
        const y = -50 + i * 33, d = i % 2 ? -1 : 1, x0 = -72 * d, x1 = x0 + 144 * d * q, up = [], dn = [];
        for (let k = 0; k <= 14; k++) { const x = x0 + (x1 - x0) * k / 14, w = 14 * Math.min(1, 0.55 + k * 0.2) * (0.8 + 0.35 * r(k, i)); up.push([x, y - w + 6 * Math.sin(k * 0.5)]); dn.unshift([x, y + w + 6 * Math.sin(k * 0.5)]); }
        inked(g, pal, 5, pal.main, () => poly(g, up.concat([[x1 + 8 * d, y - 5], [x1 + 1 * d, y], [x1 + 9 * d, y + 6]], dn)));
        g.lineWidth = 3; g.strokeStyle = pal.light; g.beginPath(); g.moveTo(x0 + 10 * d, y - 4); g.lineTo(x0 + (x1 - x0) * 0.8, y - 4 + 5 * Math.sin(5)); g.stroke();
        if (u > 0.55) { const l = 20 * ph(u, 0.55, 0.9); inked(g, pal, 4, pal.main, () => rrect(g, (r(i, 9) - 0.5) * 90, y + 9, 7, l + 4, 4)); }   // 往下滴
      });
    } },
    // 金色畫框（原點＝畫框中心）
    frame: { w: 120, h: 130, ox: 60, oy: 65, n: 1, fps: 1, loop: true, draw(g) {
      const pal = P.gold;
      halo(g, 0, 0, 60, pal.light, 0.6);
      inked(g, pal, 6, pal.deep, () => rrect(g, -48, -54, 96, 108, 7)); g.fillStyle = pal.main; rrect(g, -45, -51, 90, 102, 6); g.fill(); g.lineWidth = 3; g.strokeStyle = pal.light; rrect(g, -41, -47, 82, 94, 5); g.stroke();
      inked(g, pal, 5, '#fff6e2', () => rrect(g, -33, -39, 66, 78, 3));
      g.save(); rrect(g, -33, -39, 66, 78, 3); g.clip(); g.fillStyle = '#bfe6ff'; g.fillRect(-33, -39, 66, 50); g.fillStyle = '#a8d878'; g.beginPath(); g.ellipse(-8, 36, 50, 30, 0, 0, TAU); g.fill(); g.fillStyle = '#ffe680'; circle(g, 18, -24, 8); g.fill(); g.restore();
      for (const [x, y] of [[-47, -53], [47, -53], [-47, 53], [47, 53]]) inked(g, pal, 4, pal.light, () => poly(g, starPts(x, y, 4, 5, 11, Math.PI / 4, 1, 0)));
    } },
    // 畫被打破：碎紙和顏料
    papertear: { w: 220, h: 200, ox: 110, oy: 100, n: 20, fps: 20, draw(g, u) {
      const cols = [P.song, P.gold, P.teal, P.violet];
      if (u < 0.55) for (let i = 0; i < 9; i++) { const a = i / 9 * TAU + r(i, 1), d = 62 * out3(u * 1.6), pal = cols[i % 4], s = (13 - 5 * r(i, 2)) * (1 - ph(u, 0.25, 0.55)); if (s > 1) inked(g, pal, 4, pal.main, () => circle(g, Math.cos(a) * d, Math.sin(a) * d * 0.8, s)); }
      for (let i = 0; i < 18; i++) {
        const a = r(i, 3) * TAU, d = 80 * out3(u) * (0.35 + 0.7 * r(i, 4)), s = (9 + 9 * r(i, 5)) * (1 - ph(u, 0.75, 1)); if (s < 1) continue;
        g.save(); g.translate(Math.cos(a) * d + 9 * Math.sin(u * 9 + i), Math.sin(a) * d * 0.7 + 45 * u * u); g.rotate(i + u * 7 * (i % 2 ? 1 : -1)); g.scale(1, 0.55 + 0.45 * Math.cos(u * 14 + i));
        inked(g, P.fry, 3, '#fff6e2', () => poly(g, [[-s, -s * 0.6], [s * 0.3, -s * 0.8], [s, 0], [s * 0.4, s * 0.7], [-s * 0.7, s * 0.5]])); g.fillStyle = cols[i % 4].main; g.fillRect(-s * 0.45, -s * 0.25, s * 0.8, s * 0.4); g.restore();
      }
    } },

    // ---------- 千松雷 ----------
    // 罩住頭目的大蝸牛殼（半透明）
    bigshell: { w: 160, h: 160, ox: 80, oy: 80, n: 1, fps: 1, loop: true, draw(g, u, f, pal) {
      const c = document.createElement('canvas'); c.width = c.height = 320; const q = c.getContext('2d'); q.scale(2, 2); q.translate(80, 80); shell(q, pal, 70, 6);
      g.globalAlpha = 0.78; g.drawImage(c, -80, -80, 160, 160); g.globalAlpha = 0.8;
      g.fillStyle = '#ffffff'; g.beginPath(); g.ellipse(-34, -42, 15, 8, -0.7, 0, TAU); g.fill();
    } },
    shellbreak: { w: 260, h: 230, ox: 130, oy: 115, n: 16, fps: 22, draw(g, u, f, pal) {
      halo(g, 0, 0, 100, pal.light, 0.9 * (1 - ph(u, 0, 0.35)));
      for (let i = 0; i < 9; i++) {                                 // 弧形殼片往外飛
        const a = i / 9 * TAU + 0.2, d = 78 * outExpo(u * 0.8), k = 1 - Math.pow(ph(u, 0.45, 1), 2); if (k < 0.05) continue;
        g.save(); g.translate(Math.cos(a) * d, Math.sin(a) * d * 0.85 + 50 * u * u); g.rotate(a + u * 3 * (i % 2 ? 1 : -1)); g.scale(k, k);
        inked(g, pal, 5, i % 2 ? pal.main : pal.deep, () => poly(g, [[14, -24], [22, 0], [14, 24], [-6, 12], [2, 2], [-10, -12]])); g.fillStyle = pal.light; poly(g, [[13, -16], [18, 0], [13, 10], [9, -2]]); g.fill(); g.restore();
      }
      smoke(g, P.dust, 0, 10, ph(u, 0.1, 1), { n: 8, R: 62, r: 20, seed: 81, flat: 0.7 });
    } },
    // 小電光
    zap: { w: 90, h: 90, ox: 45, oy: 45, n: 7, fps: 20, draw(g, u, f, pal) {
      const k = 1 - Math.pow(u, 1.5); if (k <= 0.04) return;
      halo(g, 0, 0, 40, pal.main, 0.7 * k); const a = 0.5 + f;
      bolt(g, pal, [[boltPts(-32, -14, 30, 12, 5, 13, f >> 1), 1], [boltPts(0, 0, Math.cos(a) * 28, Math.sin(a) * 28, 3, 7, f), 0.6]], 3.6 * k);
    } },
    // 狂暴：身體周圍竄起的紅色怒氣（原點＝頭目中心，畫在頭目後面）
    rage: { w: 190, h: 200, ox: 95, oy: 118, n: 10, fps: 14, loop: true, draw(g, u, f, pal) {
      halo(g, 0, 0, 92, pal.main, 0.75);
      const fl = (k) => { const p = []; for (let i = 0; i <= 26; i++) { const x = i / 26, a = Math.PI * (0.88 + 1.24 * x), tip = i % 2 ? 1 : 0, up = Math.max(0, -Math.sin(a)); p.push([Math.cos(a) * (57 + tip * 14) * k, (Math.sin(a) * (50 + tip * 14) - tip * up * (20 + 14 * Math.sin(u * TAU + i * 1.9))) * k]); } return p.concat([[0, 48 * k]]); };
      inked(g, pal, 6, pal.deep, () => poly(g, fl(1))); g.fillStyle = pal.main; poly(g, fl(0.92)); g.fill(); g.fillStyle = pal.light; poly(g, fl(0.82)); g.fill();
    } },
    // 青筋（生氣符號）
    anger: { w: 50, h: 50, ox: 25, oy: 25, n: 1, fps: 1, loop: true, draw(g) {
      for (const [c, w] of [[P.red.ink, 10], ['#ff3b2c', 5.5]]) { g.lineWidth = w; g.strokeStyle = c; g.lineCap = 'round'; for (let i = 0; i < 4; i++) { g.save(); g.rotate(i * Math.PI / 2 + 0.15); g.beginPath(); g.moveTo(5, 18); g.quadraticCurveTo(5, 5, 18, 5); g.stroke(); g.restore(); } }
    } },
    // 蝸殼炸彈
    bomb: { w: 56, h: 62, ox: 28, oy: 36, n: 4, fps: 16, loop: true, draw(g, u, f, pal) {
      shell(g, pal, 19, 3); g.strokeStyle = pal.ink; g.lineWidth = 4; g.lineCap = 'round'; g.beginPath(); g.moveTo(4, -19); g.quadraticCurveTo(6, -27, 13, -26); g.stroke();
      star(g, P.fire, 14, -26, 5, 8 + (f % 2) * 3, f, 1, 1.2);
    } },

    // ---------- 皮卡卡 ----------
    // 審判落雷：一道粗雷＋地面濺光
    judge: { w: 250, h: 480, ox: 125, oy: 430, n: 13, fps: 24, draw(g, u, f, pal) {
      const k = [0.45, 1, 1, 0.8, 0.95, 0.55, 0.3, 0.12][f] || 0;
      if (k) {
        const main = boltPts(r(f >> 1, 2) * 30 - 15, -440, 0, 0, 9, 25, 3 + (f >> 1)), paths = [[main, 1]];
        for (let i = 0; i < 5; i++) { const p = main[2 + i], d = i % 2 ? 1 : -1; paths.push([boltPts(p[0], p[1], p[0] + d * (40 + 30 * r(i, f)), p[1] + 52, 4, 9, i + f), 0.35]); }
        for (let i = 0; i < 6; i++) { const a = Math.PI * (1.03 + 0.94 * i / 5), L = 70 + 34 * r(i, f + 5); paths.push([boltPts(0, -2, Math.cos(a) * L, -2 + Math.sin(a) * L * 0.42, 4, 8, i + f * 2), 0.32]); }
        for (let i = 0; i < 5; i++) halo(g, 0, -i * 95, 85, pal.main, 0.5 * k);
        bolt(g, pal, paths, 15 * k); if (f < 5) star(g, pal, 0, -6, 9, 62 * k, f, f, 1.5);
      }
      if (f > 0) shards(g, pal, 0, -6, ph(u, 0.08, 1), { n: 14, R: 104, seed: 91, len: 26, w: 7, a0: Math.PI, arc: Math.PI, g: 60 });
      if (f > 2) smoke(g, P.shadow, 0, 0, ph(u, 0.22, 1), { n: 7, R: 52, r: 15, seed: 92, up: true, flat: 0.4, rise: 10 });
    } },
    // 冥言骰：第 0～5 格＝停在 1～6 點，第 6～13 格＝翻滾
    dice: { w: 120, h: 120, ox: 60, oy: 60, n: 14, fps: 20, loop: true, draw(g, u, f) {
      const ink = P.violet.ink, pips = (n, cx, cy, ax, ay, bx, by, q) => PIPS[n].forEach(([i, j]) => { g.save(); g.transform(ax, ay, bx, by, cx + (i * ax + j * bx) * 0.52, cy + (i * ay + j * by) * 0.52); circle(g, 0, 0, n === 1 ? q * 1.6 : q); g.restore(); g.fillStyle = n === 1 ? '#e0304a' : ink; g.fill(); });
      halo(g, 0, 0, 59, P.yellow.main, 0.5);
      const face = (pts, c) => { g.lineJoin = 'round'; g.lineWidth = 6; g.strokeStyle = ink; poly(g, pts); g.stroke(); g.fillStyle = c; g.fill(); };
      if (f < 6) {
        const n = f + 1, top = [2, 3, 1, 6, 4, 5][f], side = [3, 1, 5, 2, 6, 4][f];
        face([[-36, -20], [-16, -40], [42, -40], [24, -20]], '#fffbe8'); face([[24, -20], [42, -40], [42, 16], [24, 40]], '#c9b4f2'); face([[-36, -20], [24, -20], [24, 40], [-36, 40]], '#ffffff');
        pips(n, -6, 10, 30, 0, 0, 30, 0.19); pips(top, 3, -30, 29, 0, -9, 10, 0.17); pips(side, 33, -1, 9, -10, 0, 29, 0.17);
      } else {
        g.rotate((f - 6) / 8 * TAU); const k = 1 + 0.08 * (f % 2);
        const hex = [0, 1, 2, 3, 4, 5].map((i) => [Math.cos(i * TAU / 6) * 46 * k, Math.sin(i * TAU / 6) * 46 * k]);
        [['#ffffff', 0], ['#c9b4f2', 2], ['#fffbe8', 4]].forEach(([c, i], j) => { const a = hex[i], b = hex[(i + 1) % 6], d = hex[(i + 2) % 6]; face([a, b, d, [0, 0]], c); pips(1 + (f + j * 2) % 6, b[0] / 2, b[1] / 2, (b[0] - a[0]) / 2, (b[1] - a[1]) / 2, (d[0] - b[0]) / 2, (d[1] - b[1]) / 2, 0.19); });
      }
    } },
    // 攻擊提升：往上衝的箭頭
    powerup: { w: 90, h: 130, ox: 45, oy: 106, n: 20, fps: 22, draw(g, u, f, pal) {
      halo(g, 0, -30, 44, pal.main, 0.7 * Math.sin(Math.PI * u));
      for (let i = 0; i < 4; i++) { const q = ph(u, i * 0.15, i * 0.15 + 0.5); if (q <= 0 || q >= 1) continue; const s = Math.sin(Math.PI * Math.pow(q, 0.6)), y = 12 - 90 * out3(q), x = [0, -22, 21, 2][i], w = (i % 3 ? 12 : 17) * s; if (w < 1) continue;
        inked(g, pal, 5, i % 2 ? pal.light : pal.main, () => poly(g, [[x, y - w * 1.2], [x + w, y], [x + w * 0.42, y], [x + w * 0.42, y + w], [x - w * 0.42, y + w], [x - w * 0.42, y], [x - w, y]])); }
    } },
    // 受傷增加：盾牌裂成兩半
    badshield: { w: 80, h: 84, ox: 40, oy: 42, n: 22, fps: 18, draw(g, u, f, pal) {
      const k = outBack(ph(u, 0, 0.2)), b = out3(ph(u, 0.42, 0.62)), a = 1 - ph(u, 0.8, 1); if (k <= 0 || a <= 0) return;
      g.globalAlpha = a; halo(g, 0, 0, 39, pal.main, 0.6); const Z = [[2, -30], [-6, -14], [5, -3], [-5, 10], [2, 30]];
      for (const d of [-1, 1]) {
        g.save(); g.translate(d * 6 * b, 5 * b); g.rotate(d * 0.2 * b); g.scale(k, k);
        const side = (q) => { g.beginPath(); g.moveTo(Z[0][0] * q, Z[0][1] * q); g.lineTo(d * 25 * q, -23 * q); g.quadraticCurveTo(d * 28 * q, 12 * q, Z[4][0] * q, Z[4][1] * q); for (let i = 3; i > 0; i--) g.lineTo(Z[i][0] * (u > 0.28 ? 1 : 0.1) * q, Z[i][1] * q); g.closePath(); };
        inked(g, pal, 5, pal.deep, () => side(1)); g.fillStyle = d < 0 ? pal.main : pal.deep; side(0.82); g.fill(); g.restore();
      }
    } },
    // 吹散 buff 的灰風
    graywind: { w: 440, h: 260, ox: 220, oy: 150, n: 24, fps: 22, draw(g, u, f, pal) {
      for (let i = 0; i < 11; i++) {
        const q = ph(u, i * 0.05, i * 0.05 + 0.45); if (q <= 0 || q >= 1) continue;
        const y = -120 + 210 * r(i, 1), x = 190 - 380 * out3(q), l = 120 * Math.sin(Math.PI * q), h = 9 * Math.sin(Math.PI * q);
        inked(g, pal, 4, i % 2 ? pal.light : pal.main, () => { g.beginPath(); g.moveTo(x + l, y + 8); g.quadraticCurveTo(x + l * 0.3, y - h - 8, x - l * 0.35, y); g.quadraticCurveTo(x + l * 0.3, y - h * 0.1, x + l, y + 8); g.closePath(); });
      }
      for (let i = 0; i < 24; i++) { const q = ph(u, 0.4 * r(i, 2), 0.4 * r(i, 2) + 0.55); if (q <= 0 || q >= 1) continue; const s = (3 + 5 * r(i, 4)) * Math.sin(Math.PI * q), c = [P.gold, P.heal, P.blue][i % 3]; if (s > 0.6) inked(g, c, 3, c.light, () => poly(g, starPts(160 * r(i, 3) + 20 - 230 * q, -100 + 180 * r(i, 5) + 12 * Math.sin(q * 8 + i), 4, s * 0.5, s * 1.5, 0, i, 0))); }
    } },
    // 祖傳果實：第 0 格完整、第 1 格被咬一口
    ancfruit: { w: 100, h: 104, ox: 50, oy: 56, n: 2, fps: 1, loop: true, draw(g, u, f, pal) {
      const c = document.createElement('canvas'); c.width = 200; c.height = 208; const q = c.getContext('2d'); q.scale(2, 2); q.translate(50, 56);
      const body = (k) => { q.beginPath(); q.moveTo(0, -20 * k); q.bezierCurveTo(16 * k, -34 * k, 36 * k, -16 * k, 29 * k, 8 * k); q.bezierCurveTo(24 * k, 27 * k, 9 * k, 32 * k, 0, 27 * k); q.bezierCurveTo(-9 * k, 32 * k, -24 * k, 27 * k, -29 * k, 8 * k); q.bezierCurveTo(-36 * k, -16 * k, -16 * k, -34 * k, 0, -20 * k); q.closePath(); };
      inked(q, pal, 6, pal.deep, () => body(1)); q.fillStyle = pal.main; q.save(); q.translate(-2, -2); body(0.86); q.fill(); q.translate(-5, -5); q.fillStyle = pal.light; body(0.5); q.fill(); q.restore();
      q.strokeStyle = pal.ink; q.lineWidth = 5; q.lineCap = 'round'; q.beginPath(); q.moveTo(0, -20); q.quadraticCurveTo(1, -32, 6, -37); q.stroke();
      inked(q, P.heal, 4, P.heal.deep, () => { q.beginPath(); q.moveTo(4, -29); q.quadraticCurveTo(16, -44, 30, -36); q.quadraticCurveTo(20, -24, 4, -29); q.closePath(); });
      if (f) { cut(q, () => { for (const [x, y, s] of [[34, -8, 13], [28, 6, 12], [34, 18, 11]]) { circle(q, x, y, s); q.fill(); } }); }
      halo(g, 0, 0, 49, P.gold.light, 1); g.drawImage(c, -50, -56, 100, 104);
    } },

    // ---------- 升級、轉職 ----------
    // 升級：細光柱＋光環＋小星星（畫在薯來姆後面，原點＝腳底）
    levelup: { w: 110, h: 200, ox: 55, oy: 180, n: 22, fps: 22, draw(g, u, f, pal) {
      const W = 21 * outBack(ph(u, 0, 0.2)) * (1 - Math.pow(ph(u, 0.55, 0.95), 2)), H = 165 * out3(ph(u, 0, 0.25));
      halo(g, 0, -20, 54, pal.main, 0.7 * (1 - ph(u, 0.5, 1)));
      if (W > 0.6) {
        for (const [c, k] of [[pal.deep, 1], [pal.main, 0.85], [pal.light, 0.6], [pal.core, 0.3]]) { g.fillStyle = c; g.beginPath(); g.moveTo(-W * k, -H); g.lineTo(-W * k, 0); g.ellipse(0, 0, W * k, W * k * 0.32, 0, Math.PI, 0, true); g.lineTo(W * k, -H); g.fill(); }
        g.save(); g.globalCompositeOperation = 'destination-in'; const gr = g.createLinearGradient(0, -170, 0, -60); gr.addColorStop(0, '#0000'); gr.addColorStop(1, '#000d'); g.fillStyle = gr; g.fillRect(-55, -180, 110, 200); g.restore();
      }
      const q = ph(u, 0.05, 0.75);
      if (q > 0 && q < 1) { g.save(); g.scale(1, 0.36); for (const [c, x] of [[pal.ink, 5], [pal.light, 0]]) { circle(g, 0, 0, 48 * out3(q)); g.lineWidth = (8 + x) * (1 - q); g.strokeStyle = c; g.stroke(); } g.restore(); }
      for (let i = 0; i < 6; i++) { const t = ph(u, 0.1 + i * 0.07, 0.55 + i * 0.07); if (t <= 0 || t >= 1) continue; const s = (7 + 5 * r(i, 1)) * Math.sin(Math.PI * t); if (s > 1) inked(g, pal, 3.5, i % 2 ? pal.core : pal.main, () => poly(g, starPts((i % 2 ? 1 : -1) * (17 + 22 * r(i, 2)), 4 - 130 * t * (0.6 + 0.4 * r(i, 3)), 5, s * 0.5, s, t * 3, i, 0))); }
    } },
    // 轉職光柱：半透明，罩住全身，最後散成光片
    jobbeam: { w: 170, h: 270, ox: 85, oy: 240, n: 28, fps: 20, draw(g, u, f, pal) {
      const W = 46 * outBack(ph(u, 0, 0.22)) * (1 - ph(u, 0.62, 0.8)), H = 235 * out3(ph(u, 0, 0.2));
      halo(g, 0, -30, 84, pal.main, 0.8 * (1 - ph(u, 0.55, 0.9)));
      if (W > 0.6) {
        for (const [c, k, a] of [[pal.deep, 1, 0.38], [pal.main, 0.88, 0.3], [pal.light, 0.62, 0.2]]) { g.globalAlpha = a; g.fillStyle = c; g.beginPath(); g.moveTo(-W * k, -H); g.lineTo(-W * k, 0); g.ellipse(0, 0, W * k, W * k * 0.32, 0, Math.PI, 0, true); g.lineTo(W * k, -H); g.fill(); }
        g.globalAlpha = 1; for (const d of [-1, 1]) { g.lineWidth = 5; g.strokeStyle = pal.ink; g.beginPath(); g.moveTo(d * W, -H); g.lineTo(d * W, 0); g.stroke(); g.lineWidth = 2.5; g.strokeStyle = pal.core; g.beginPath(); g.moveTo(d * W * 0.93, -H); g.lineTo(d * W * 0.93, 2); g.stroke(); }
        for (let i = 0; i < 9; i++) { const y = -((u * 2.2 + r(i, 1)) % 1) * 220, x = (r(i, 2) - 0.5) * W * 1.6; inked(g, pal, 2.5, pal.core, () => poly(g, [[x - 2, y], [x, y - 17], [x + 2, y], [x, y + 9]])); }
        g.save(); g.globalCompositeOperation = 'destination-in'; const gr = g.createLinearGradient(0, -230, 0, -90); gr.addColorStop(0, '#0000'); gr.addColorStop(1, '#000'); g.fillStyle = gr; g.fillRect(-85, -240, 170, 270); g.restore();
      }
      if (u > 0.6) shards(g, pal, 0, -34, ph(u, 0.6, 1), { n: 14, R: 72, seed: 33, len: 22, w: 7 });
    } },
    // 二轉：繞著身體往上轉的光帶
    helix: { w: 180, h: 200, ox: 90, oy: 170, n: 24, fps: 20, draw(g, u, f, pal) {
      const head = 3.4 * TAU * ph(u, 0, 0.85), tail = Math.max(0, head - 4.4 - 3 * ph(u, 0.7, 1)) + 5 * ph(u, 0.75, 1); if (head - tail < 0.2) return;
      for (const [c, w] of [[pal.ink, 17], [pal.main, 12], [pal.core, 5]]) for (const off of [0, Math.PI]) for (let a = tail; a < head; a += 0.14) {
        const pt = (q) => [Math.cos(q + off) * (66 - q * 0.8), Math.sin(q + off) * 20 - q / (3.4 * TAU) * 135], k = Math.sin(Math.PI * Math.min(1, (a - tail) / (head - tail) * 0.62 + 0.02)) * (Math.sin(a + off) < 0 ? 0.6 : 1);
        g.beginPath(); g.moveTo(...pt(a)); g.lineTo(...pt(a + 0.17)); g.lineWidth = w * k; g.lineCap = 'round'; g.strokeStyle = c; g.stroke();
      }
    } },
    // 職業武器圖案：0 劍盾、1 弓、2 法杖、3 雙匕首
    emblem: { w: 96, h: 96, ox: 48, oy: 48, n: 4, fps: 1, loop: true, draw(g, u, f, pal) {
      halo(g, 0, 0, 47, pal.main, 0.95);
      const blade = (L, w) => { inked(g, pal, 5, pal.core, () => poly(g, [[-w, 4], [-w, -L + w * 1.4], [0, -L], [w, -L + w * 1.4], [w, 4]])); g.fillStyle = pal.light; poly(g, [[0, 4], [0, -L + 2], [w - 0.5, -L + w * 1.4], [w - 0.5, 4]]); g.fill(); inked(g, pal, 5, pal.main, () => rrect(g, -w * 2.3, 3, w * 4.6, 6, 3)); inked(g, pal, 5, pal.deep, () => rrect(g, -3, 9, 6, 12, 3)); };
      if (f === 0) {
        g.save(); g.translate(13, 8); g.rotate(0.6); blade(42, 5.5); g.restore();
        g.translate(-9, 3); const sh = (q) => { g.beginPath(); g.moveTo(0, -23 * q); g.lineTo(20 * q, -17 * q); g.quadraticCurveTo(22 * q, 12 * q, 0, 26 * q); g.quadraticCurveTo(-22 * q, 12 * q, -20 * q, -17 * q); g.closePath(); };
        inked(g, pal, 6, pal.light, () => sh(1)); g.fillStyle = pal.main; sh(0.78); g.fill(); inked(g, pal, 2.5, pal.core, () => poly(g, starPts(0, -1, 4, 4, 12, 0, 0, 0)));
      } else if (f === 1) {
        g.rotate(-0.6); for (const [c, w] of [[pal.ink, 11], [pal.main, 6]]) { g.lineCap = 'round'; g.lineWidth = w; g.strokeStyle = c; g.beginPath(); g.moveTo(-6, -33); g.quadraticCurveTo(28, 0, -6, 33); g.stroke(); }
        g.lineWidth = 2.5; g.strokeStyle = pal.ink; g.beginPath(); g.moveTo(-6, -33); g.lineTo(-16, 0); g.lineTo(-6, 33); g.stroke();
        for (const [c, w] of [[pal.ink, 7], [pal.core, 3]]) { g.lineWidth = w; g.strokeStyle = c; g.beginPath(); g.moveTo(-20, 0); g.lineTo(28, 0); g.stroke(); } inked(g, pal, 4, pal.light, () => poly(g, [[39, 0], [25, -8], [28, 0], [25, 8]]));
      } else if (f === 2) {
        g.rotate(0.45); inked(g, pal, 5, pal.deep, () => rrect(g, -3.5, -14, 7, 50, 3)); for (const [c, w] of [[pal.ink, 10], [pal.main, 5.5]]) { g.lineCap = 'round'; g.lineWidth = w; g.strokeStyle = c; g.beginPath(); g.arc(0, -23, 13, 0.75, Math.PI - 0.75, true); g.stroke(); }
        inked(g, pal, 4, pal.light, () => circle(g, 0, -23, 8)); g.fillStyle = pal.core; circle(g, -2, -26, 3.5); g.fill();
      } else for (const d of [-1, 1]) { g.save(); g.translate(d * 9, 7); g.rotate(-d * 0.75); blade(33, 5); g.restore(); }
    } },
  });
})();
