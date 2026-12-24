// 泥村物語 原型：手繪描邊風特效的「畫圖」部分
// 開場時用程式把每個特效的每一格畫進圖集，遊戲中只要播一張圖，所以畫面豐富但很省效能。
// 招式編排（集氣→成形→命中→餘波、白芯／主色／深邊三層硬色階、用破碎代替淡出）
// 參考 Pixel VFX Codex（MIT，https://github.com/888wing/pixel-vfx-codex），圖形全部重新繪製，沒有使用它的程式或圖。
window.NV = window.NV || {};

// 色盤：ink 描邊、deep 深色、main 主色、light 亮色、core 白芯
NV.FX_PAL = {
  gold: { ink: '#5a2a08', deep: '#d9781a', main: '#ffb92e', light: '#ffe680', core: '#fffdf0' },
  red: { ink: '#4a0a12', deep: '#b81f1f', main: '#ff5a2c', light: '#ffb060', core: '#fff4e0' },
  teal: { ink: '#063a3a', deep: '#0e8a80', main: '#2fe0b8', light: '#a8ffe0', core: '#ffffff' },
  orange: { ink: '#4a1e06', deep: '#c85a10', main: '#ff9a2a', light: '#ffd98a', core: '#ffffff' },
  violet: { ink: '#241050', deep: '#5a2ad0', main: '#a070ff', light: '#dcc8ff', core: '#ffffff' },
  holy: { ink: '#7a5210', deep: '#eeb030', main: '#ffe070', light: '#fff6c0', core: '#ffffff' },
  crimson: { ink: '#3a0418', deep: '#a00a3a', main: '#ff2f62', light: '#ffa0b8', core: '#ffffff' },
  indigo: { ink: '#10123a', deep: '#2c38b8', main: '#6a7aff', light: '#b8c8ff', core: '#ffffff' },
  dust: { ink: '#5a4028', deep: '#b8925e', main: '#e6cc98', light: '#fff0cc', core: '#ffffff' },
};

NV.fxPaint = (() => {
  const TAU = Math.PI * 2;
  const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
  const ph = (t, a, b) => clamp((t - a) / (b - a));
  const out3 = (x) => 1 - Math.pow(1 - x, 3), outExpo = (x) => (x >= 1 ? 1 : 1 - Math.pow(2, -10 * x));
  const outBack = (x) => 1 + 2.7 * Math.pow(x - 1, 3) + 1.7 * Math.pow(x - 1, 2);
  const r = (k, s = 0) => { const v = Math.sin(k * 127.1 + s * 311.7 + 17.3) * 43758.5453; return v - Math.floor(v); };

  // ---------- 小工具 ----------
  const poly = (g, pts) => { g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); };
  // 先描深色粗邊再填色
  const inked = (g, pal, w, fill, path) => { path(); g.lineJoin = 'round'; g.lineWidth = w; g.strokeStyle = pal.ink; g.stroke(); g.fillStyle = fill; g.fill(); };
  const halo = (g, x, y, R, color, a) => {
    if (a <= 0 || R <= 0) return;
    const gr = g.createRadialGradient(x, y, 0, x, y, R);
    gr.addColorStop(0, color); gr.addColorStop(0.45, color + '88'); gr.addColorStop(1, color + '00');
    g.save(); g.globalAlpha *= a; g.fillStyle = gr; g.fillRect(x - R, y - R, R * 2, R * 2); g.restore();
  };
  const cut = (g, fn) => { g.save(); g.globalCompositeOperation = 'destination-out'; g.fillStyle = '#000'; g.strokeStyle = '#000'; fn(); g.restore(); };

  // 尖角星形
  const starPts = (x, y, n, R0, R1, rot, seed, jit = 0.3) => {
    const p = [];
    for (let i = 0; i < n * 2; i++) {
      const R = (i % 2 ? R0 : R1 * (1 - jit * r(i, seed))), a = rot + i / (n * 2) * TAU;
      p.push([x + Math.cos(a) * R, y + Math.sin(a) * R]);
    }
    return p;
  };
  const star = (g, pal, x, y, n, R, rot, seed, k = 1) => {
    inked(g, pal, 5, pal.deep, () => poly(g, starPts(x, y, n, R * 0.42, R, rot, seed)));
    g.fillStyle = pal.main; poly(g, starPts(x, y, n, R * 0.38, R * 0.86, rot, seed)); g.fill();
    g.fillStyle = pal.light; poly(g, starPts(x, y, n, R * 0.3, R * 0.64, rot, seed)); g.fill();
    g.fillStyle = pal.core; poly(g, starPts(x, y, n, R * 0.22 * k, R * 0.46 * k, rot, seed)); g.fill();
  };

  // 彎月刀光：a0→a1，頭部在 a1，外緣亮、內緣散成筆觸
  const moonPts = (R, a0, a1, th, head = 0.72, shift = 0) => {
    const o = [], n = 28;
    const w = (u) => th * Math.pow(Math.sin(Math.PI * Math.pow(u, Math.log(0.5) / Math.log(head))), 0.9);
    for (let i = 0; i <= n; i++) { const a = a0 + (a1 - a0) * i / n; o.push([Math.cos(a) * (R - shift), Math.sin(a) * (R - shift)]); }
    for (let i = n; i >= 0; i--) { const u = i / n, a = a0 + (a1 - a0) * u, q = R - shift - w(u); o.push([Math.cos(a) * q, Math.sin(a) * q]); }
    return o;
  };
  const moon = (g, pal, R, a0, a1, th, brk, seed) => {
    if (Math.abs(a1 - a0) < 0.05 || th < 1) return;
    inked(g, pal, 5, pal.deep, () => poly(g, moonPts(R, a0, a1, th)));
    g.fillStyle = pal.main; poly(g, moonPts(R, a0, a1, th * 0.8)); g.fill();
    g.fillStyle = pal.light; poly(g, moonPts(R, a0 + (a1 - a0) * 0.12, a1, th * 0.5, 0.74, 1)); g.fill();
    g.fillStyle = pal.core; poly(g, moonPts(R, a0 + (a1 - a0) * 0.3, a1, th * 0.26, 0.78, 2)); g.fill();
    // 筆觸缺口：越到後面缺口越大，最後碎掉
    cut(g, () => {
      for (let i = 0; i < 7; i++) {
        const q = R - th * (0.12 + 0.86 * r(i, seed)), s = a0 + (a1 - a0) * (r(i, seed + 1) * 0.45 - 0.08);
        const len = (a1 - a0) * (0.25 + 0.3 * r(i, seed + 2) + brk * 0.6);
        poly(g, moonPts(q, s, s + len, th * (0.05 + 0.42 * brk) * (0.6 + r(i, seed + 3)), 0.5)); g.fill();
      }
    });
  };

  // 卡通煙：先畫全部描邊，再畫底色和亮面，最後從內側挖空消散
  const puffs = (g, pal, list) => {
    for (const p of list) { g.beginPath(); g.arc(p.x, p.y, p.r + 2.5, 0, TAU); g.fillStyle = pal.ink; g.fill(); }
    for (const p of list) { g.beginPath(); g.arc(p.x, p.y, p.r, 0, TAU); g.fillStyle = pal.deep; g.fill(); }
    for (const p of list) { g.beginPath(); g.arc(p.x - p.r * 0.06, p.y - p.r * 0.16, p.r * 0.9, 0, TAU); g.fillStyle = pal.main; g.fill(); }
    for (const p of list) { g.beginPath(); g.arc(p.x - p.r * 0.12, p.y - p.r * 0.34, p.r * 0.62, 0, TAU); g.fillStyle = pal.light; g.fill(); }
    // 從內側挖空，剩下月牙形再消失
    cut(g, () => { for (const p of list) if (p.e > 0) { const q = p.r * 0.55; g.beginPath(); g.arc(p.x - (p.cx ?? -0.7) * q, p.y - (p.cy ?? -0.7) * q, (p.r * 1.6 + 5) * p.e, 0, TAU); g.fill(); } });
  };
  // 往外噴的煙圈
  const smoke = (g, pal, x, y, u, o) => {
    const list = [];
    for (let i = 0; i < o.n; i++) {
      const a = o.up ? Math.PI + (i + 0.5) / o.n * Math.PI : i / o.n * TAU + r(i, o.seed) * 0.5;
      const d = o.R * out3(u) * (0.75 + 0.4 * r(i, o.seed + 1));
      list.push({ x: x + Math.cos(a) * d, y: y + Math.sin(a) * d * (o.flat ?? 1) - (o.rise || 0) * u, r: o.r * (0.6 + 0.6 * r(i, o.seed + 2)) * Math.min(1, u * 6) * (1 - 0.25 * u), cx: Math.cos(a), cy: Math.sin(a), e: Math.pow(ph(u, 0.3, 1), 0.8) });
    }
    puffs(g, pal, list);
  };

  // 飛散的尖刺火花（沿方向拉長）
  const shards = (g, pal, x, y, u, o) => {
    if (u < 0.06) return;
    for (let i = 0; i < o.n; i++) {
      const a = (o.a0 ?? 0) + (o.arc ?? TAU) * (i + r(i, o.seed) * 0.8) / o.n;
      const v = o.R * (0.55 + 0.6 * r(i, o.seed + 1)), d = v * outExpo(u * 0.8) + 6;
      const len = (o.len || 20) * (1 - u) * (0.6 + 0.8 * r(i, o.seed + 2)), w = (o.w || 5) * (1 - u * u);
      if (len < 2) continue;
      const cx = x + Math.cos(a) * d, cy = y + Math.sin(a) * d + (o.g || 0) * u * u, c = Math.cos(a), s = Math.sin(a);
      const P = (l, k) => [cx + c * l - s * k, cy + s * l + c * k];
      inked(g, pal, 3, i % 3 ? pal.main : pal.light, () => poly(g, [P(len, 0), P(0, w * 0.5), P(-len * 0.7, 0), P(0, -w * 0.5)]));
    }
  };

  // 鋸齒閃電
  const boltPts = (x0, y0, x1, y1, n, jag, seed) => {
    const p = [], L = Math.hypot(x1 - x0, y1 - y0), nx = -(y1 - y0) / L, ny = (x1 - x0) / L;
    for (let i = 0; i <= n; i++) { const k = i / n, j = (i && i < n ? (r(i, seed) - 0.5) * 2 * jag : 0); p.push([x0 + (x1 - x0) * k + nx * j, y0 + (y1 - y0) * k + ny * j]); }
    return p;
  };
  const bolt = (g, pal, paths, w) => {
    g.lineJoin = 'miter'; g.lineCap = 'round';
    for (const [c, k] of [[pal.ink, 2.6], [pal.deep, 1.9], [pal.main, 1.35], [pal.core, 0.7]]) {
      g.strokeStyle = c;
      for (const [pts, m] of paths) { g.lineWidth = w * k * m; g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke(); }
    }
  };

  // ---------- 特效（u＝0..1 進度，f＝第幾格）。原點＝目標腳底或中心 ----------
  const CLIPS = {
    // 腳下魔法陣（壓扁成地面透視）
    circle: { w: 190, h: 90, ox: 95, oy: 45, n: 20, fps: 24, draw(g, u, f, pal) {
      const k = outBack(ph(u, 0, 0.25)), R = 78 * k, rot = u * 2.2, e = ph(u, 0.72, 1);
      g.scale(1, 0.42);
      halo(g, 0, 0, 94, pal.main, 0.6 * k * (1 - e));
      const ring = (q, w, c, dash) => { if (q <= 0) return; g.setLineDash(dash || []); g.lineDashOffset = -rot * 40; g.beginPath(); g.arc(0, 0, q, 0, TAU); g.lineWidth = w; g.strokeStyle = c; g.stroke(); g.setLineDash([]); };
      for (const [c, x] of [[pal.ink, 6], [pal.light, 0]]) {
        ring(R, 4 + x, c); ring(R * 0.8, 2 + x, c); ring(R * 0.36, 2.5 + x, c);
        g.lineWidth = 2.5 + x; g.strokeStyle = c; g.lineJoin = 'round';
        for (const d of [0, Math.PI / 3]) { poly(g, [0, 1, 2].map((i) => [Math.cos(-rot + d + i * TAU / 3) * R * 0.8, Math.sin(-rot + d + i * TAU / 3) * R * 0.8])); g.stroke(); }
        for (let i = 0; i < 8; i++) {   // 外圈符文
          const a = rot + i / 8 * TAU, q = R * 0.9;
          g.save(); g.translate(Math.cos(a) * q, Math.sin(a) * q); g.rotate(a); g.lineWidth = 2 + x * 0.6; g.beginPath(); g.moveTo(-4, -5); g.lineTo(4, r(i) * 8 - 4); g.lineTo(-4, 5); g.stroke(); g.restore();
        }
      }
      if (e > 0) cut(g, () => { for (let i = 0; i < 26; i++) { const a = r(i, 5) * TAU, q = R * (0.3 + 0.75 * r(i, 6)); g.beginPath(); g.arc(Math.cos(a) * q, Math.sin(a) * q, 34 * e * (0.5 + r(i, 7)), 0, TAU); g.fill(); } });
    } },

    // 集氣：光點往中心收，中間的光球變大
    charge: { w: 160, h: 160, ox: 80, oy: 80, n: 12, fps: 24, draw(g, u, f, pal) {
      halo(g, 0, 0, 58, pal.main, 0.7 * u);
      for (let i = 0; i < 14; i++) {
        const t = ph(u, r(i, 1) * 0.5, r(i, 1) * 0.5 + 0.5); if (t <= 0 || t >= 1) continue;
        const a = i / 14 * TAU + r(i) + t * 1.4, d = 48 * (1 - t * t), l = 16 * t + 5;
        const c = Math.cos(a), s = Math.sin(a);
        inked(g, pal, 3, pal.light, () => poly(g, [[c * d, s * d], [c * (d + l) - s * 2.5, s * (d + l) + c * 2.5], [c * (d + l * 1.7), s * (d + l * 1.7)], [c * (d + l) + s * 2.5, s * (d + l) - c * 2.5]]));
      }
      star(g, pal, 0, 0, 5, 7 + 17 * out3(u) + (f % 2) * 4, u * 3, f, 1.2);
    } },

    // 命中爆點：白閃→尖刺→碎煙
    impact: { w: 250, h: 240, ox: 125, oy: 122, n: 15, fps: 24, draw(g, u, f, pal) {
      halo(g, 0, 0, 105, pal.main, 0.85 * (1 - ph(u, 0, 0.6)));
      if (u > 0.12) smoke(g, pal, 0, 4, ph(u, 0.12, 1), { n: 9, R: 52, r: 25, seed: 3, flat: 0.8, rise: 14 });
      if (f < 2) star(g, { ...pal, deep: pal.light, main: pal.core, light: pal.core }, 0, 0, 9, 88 + f * 12, 0.2, 1, 1.4);
      else if (u < 0.5) { const k = 1 - ph(u, 0.13, 0.5); star(g, pal, 0, 0, 9, 84 * (0.35 + 0.65 * k), 0.2 + u, 2, 1.2 * k); }
      shards(g, pal, 0, 0, u, { n: 13, R: 92, seed: 8, len: 30, w: 8, g: 26 });
    } },

    // 地面裂痕（餘波，畫在角色下面）
    crack: { w: 220, h: 100, ox: 110, oy: 50, n: 20, fps: 20, draw(g, u, f, pal) {
      const k = outExpo(ph(u, 0, 0.16)), hot = 1 - ph(u, 0.1, 0.75), e = ph(u, 0.7, 1);
      g.globalAlpha = 1 - e; g.scale(1, 0.42);
      halo(g, 0, 0, 108, pal.deep, 0.6 * hot); g.lineJoin = 'miter'; g.lineCap = 'round';
      for (let pass = 0; pass < 2; pass++) for (let i = 0; i < 9; i++) {
        const a = i / 9 * TAU + r(i, 2) * 0.4, L = (62 + 42 * r(i, 3)) * k, pts = boltPts(0, 0, Math.cos(a) * L, Math.sin(a) * L, 5, 9, i + 20);
        if (pass && hot <= 0) continue;
        for (let j = 0; j < 5; j++) { g.beginPath(); g.moveTo(...pts[j]); g.lineTo(...pts[j + 1]); g.lineWidth = (pass ? 5 * hot : 12) * (1 - j / 5.5); g.strokeStyle = pass ? pal.light : pal.ink; g.stroke(); }
      }
    } },

    // 大刀光：從左上劈到右下
    slash: { w: 240, h: 240, ox: 120, oy: 120, n: 12, fps: 24, draw(g, u, f, pal) {
      const a1 = -2.4 + 3.6 * outExpo(ph(u, 0, 0.55)), a0 = -2.4 + 3.6 * Math.pow(ph(u, 0.12, 1), 1.5) * 0.85, b = ph(u, 0.35, 1);
      moon(g, pal, 96 + 8 * u, a0, a1, 44 * (1 - 0.55 * b), b, 4);
      if (f > 0) shards(g, pal, Math.cos(a1) * 88, Math.sin(a1) * 88, ph(u, 0.08, 0.9), { n: 7, R: 44, seed: 12, len: 16, w: 6, a0: a1 - 0.6, arc: 2.6 });
    } },

    // 細長斬痕（刺客）
    needle: { w: 280, h: 60, ox: 140, oy: 30, n: 10, fps: 24, draw(g, u, f, pal) {
      const a = -130 + 260 * outExpo(ph(u, 0, 0.35)), z = -130 + 240 * Math.pow(ph(u, 0.25, 1), 2), w = 15 * (1 - Math.pow(ph(u, 0.2, 1), 2));
      const lens = (k) => { const m = (a + z) / 2, q = w * k; return [[z + (1 - k) * 60, 0], [m, -q], [a - (1 - k) * 34, 0], [m, q * 0.7]]; };
      if (a - z < 8 || w < 0.6) return;
      inked(g, pal, 5, pal.deep, () => poly(g, lens(1)));
      g.fillStyle = pal.main; poly(g, lens(0.75)); g.fill(); g.fillStyle = pal.core; poly(g, lens(0.42)); g.fill();
    } },

    // 旋風斬：三層壓扁的刀光疊成龍捲風
    whirl: { w: 290, h: 220, ox: 145, oy: 160, n: 20, fps: 24, draw(g, u, f, pal) {
      const spin = outExpo(ph(u, 0, 0.9)) * TAU * 1.9, grow = outBack(ph(u, 0, 0.3)), b = ph(u, 0.55, 1);
      smoke(g, NV.FX_PAL.dust, 0, 8, ph(u, 0.05, 1), { n: 14, R: 112, r: 22, seed: 30, flat: 0.34 });
      [[0, 122, 46], [-38, 100, 40], [-74, 76, 32]].forEach(([y, R, th], j) => {
        const c = document.createElement('canvas'); c.width = 290 * 2; c.height = 220 * 2;   // 各層分開畫，缺口才不會挖到別層
        const q = c.getContext('2d'); q.scale(2, 2); q.translate(145, 110); q.scale(1, 0.42);
        for (const d of [0, Math.PI]) moon(q, pal, R * grow, spin + d + j * 0.9 - 2.5 * (1 - 0.6 * b), spin + d + j * 0.9, th * (1 - 0.6 * b), b, 7 + j);
        g.drawImage(c, -145, y - 110, 290, 220);
      });
      shards(g, pal, 0, -30, ph(u, 0.15, 1), { n: 12, R: 120, seed: 41, len: 22, w: 6 });
    } },

    // 落雷：雲聚集→三連劈→地面濺光
    thunder: { w: 230, h: 370, ox: 115, oy: 300, n: 20, fps: 24, draw(g, u, f, pal) {
      const cl = outBack(ph(u, 0, 0.18)) * (1 - ph(u, 0.8, 1));
      const cloud = []; for (let i = 0; i < 9; i++) cloud.push({ x: (i - 4) * 17 + Math.sin(f * 0.5 + i) * 3, y: -262 + 12 * r(i, 1) + Math.abs(i - 4) * 3, r: (24 - Math.abs(i - 4) * 2.6) * cl, e: ph(u, 0.75, 1) });
      const hits = [3, 7, 11], h = hits.filter((x) => f >= x).pop();
      if (h !== undefined && f - h < 4) {
        const a = f - h, w = [15, 11, 6, 2.5][a] * (h === 11 ? 1.35 : 1), top = (r(h, 3) - 0.5) * 70, main = boltPts(top, -250, 0, -4, 8, 30, h * 3 + (a >> 1));
        halo(g, 0, -10, 105, pal.main, [1, 0.8, 0.5, 0.2][a]);
        const paths = [[main, 1]];
        for (let i = 0; i < 4; i++) { const p = main[2 + i], d = (i % 2 ? 1 : -1) * (34 + 30 * r(i, h)); paths.push([boltPts(p[0], p[1], p[0] + d, p[1] + 40 + 20 * r(i, h + 1), 4, 9, i + h), 0.42]); }
        for (let i = 0; i < 5; i++) { const an = Math.PI * (1.05 + 0.9 * i / 4), L = 60 + 34 * r(i, h + 5); paths.push([boltPts(0, -4, Math.cos(an) * L, -4 + Math.sin(an) * L * 0.5, 4, 8, i + h * 2), 0.4]); }
        bolt(g, pal, paths, w);
        if (a < 2) star(g, { ...pal, deep: pal.light, main: pal.core, light: pal.core }, 0, -10, 8, 46 + (h === 11 ? 18 : 0), h, h, 1.4);
      }
      if (f >= 3) shards(g, pal, 0, -8, ph(u, 0.15, 0.95), { n: 14, R: 98, seed: 51, len: 24, w: 6, a0: Math.PI, arc: Math.PI, g: 60 });
      if (cl > 0) puffs(g, pal, cloud);
    } },

    // 聖光柱：細線→展開→碎成光點
    pillar: { w: 210, h: 350, ox: 105, oy: 310, n: 26, fps: 24, draw(g, u, f, pal) {
      const open = outBack(ph(u, 0.1, 0.3)) * (1 - Math.pow(ph(u, 0.62, 0.95), 2)), W = 4 * ph(u, 0, 0.05) * (1 - ph(u, 0.9, 1)) + 38 * open;
      halo(g, 0, -20, 102, pal.main, 0.9 * open);
      const col = (k, c) => { g.fillStyle = c; g.beginPath(); g.moveTo(-W * k, -330); for (let y = -330; y <= 0; y += 15) g.lineTo(-W * k * (1 + 0.07 * Math.sin(y * 0.08 + f)) - (y > -30 ? (y + 30) * 0.35 * k : 0), y); for (let y = 0; y >= -330; y -= 15) g.lineTo(W * k * (1 + 0.07 * Math.sin(y * 0.08 + f + 2)) + (y > -30 ? (y + 30) * 0.35 * k : 0), y); g.fill(); };
      if (W > 0.5) { col(1.1, pal.ink); col(1, pal.deep); col(0.86, pal.main); col(0.62, pal.light); col(0.36, pal.core); }
      if (W > 0.5) for (const [c, k] of [[pal.ink, 1.1], [pal.deep, 1], [pal.main, 0.86], [pal.light, 0.62], [pal.core, 0.36]]) { g.beginPath(); g.ellipse(0, -1, W * k + 10.5 * k, (W * k + 10) * 0.3, 0, 0, Math.PI); g.fillStyle = c; g.fill(); }
      g.save(); g.globalCompositeOperation = 'destination-in';   // 柱頂漸淡進天空
      const gr = g.createLinearGradient(0, -310, 0, -170); gr.addColorStop(0, '#0000'); gr.addColorStop(1, '#000'); g.fillStyle = gr; g.fillRect(-105, -310, 210, 360); g.restore();
      // 地面光圈兩道
      for (const d of [0.1, 0.32]) { const q = ph(u, d, d + 0.4); if (q <= 0 || q >= 1) continue; g.save(); g.scale(1, 0.38); for (const [c, x] of [[pal.ink, 6], [pal.light, 0]]) { g.beginPath(); g.arc(0, 0, 92 * out3(q), 0, TAU); g.lineWidth = 11 * (1 - q) + x * (1 - q); g.strokeStyle = c; g.stroke(); } g.restore(); }
      // 上升的羽毛光片與十字
      for (let i = 0; i < 12; i++) {
        const q = ph(u, 0.12 + 0.4 * r(i, 1), 0.55 + 0.45 * r(i, 1)); if (q <= 0 || q >= 1) continue;
        const x = (r(i, 2) - 0.5) * 150 + Math.sin(q * 6 + i) * 8, y = 10 - 190 * q * (0.6 + 0.5 * r(i, 3)), s = (7 + 7 * r(i, 4)) * Math.sin(Math.PI * q);
        inked(g, pal, 3, i % 3 ? pal.core : pal.main, () => poly(g, i % 3 ? starPts(x, y, 4, s * 0.35, s * 1.3, 0, i, 0) : [[x - s * 0.35, y - s], [x + s * 0.35, y - s], [x + s * 0.35, y - s * 0.35], [x + s, y - s * 0.35], [x + s, y + s * 0.35], [x + s * 0.35, y + s * 0.35], [x + s * 0.35, y + s * 1.2], [x - s * 0.35, y + s * 1.2], [x - s * 0.35, y + s * 0.35], [x - s, y + s * 0.35], [x - s, y - s * 0.35], [x - s * 0.35, y - s * 0.35]]));
      }
    } },

    // 能量箭（朝右，原點＝箭頭）。會循環
    arrow: { w: 150, h: 56, ox: 132, oy: 28, n: 4, fps: 24, loop: true, draw(g, u, f, pal) {
      const j = (i) => (r(i, f) - 0.5) * 7;
      halo(g, -16, 0, 28, pal.main, 0.8);
      inked(g, pal, 5, pal.deep, () => poly(g, [[0, 0], [-22, -14], [-44, -8 + j(1)], [-78, -9 + j(2)], [-66, -3], [-122, j(3)], [-70, 3], [-84, 9 + j(4)], [-44, 8 + j(5)], [-22, 14]]));
      g.fillStyle = pal.main; poly(g, [[-3, 0], [-22, -10], [-46, -4], [-104, j(3)], [-46, 4], [-22, 10]]); g.fill();
      g.fillStyle = pal.core; poly(g, [[-6, 0], [-21, -6], [-72, j(3) * 0.5], [-21, 6]]); g.fill();
    } },

    // 手裡劍（旋轉循環）
    shuriken: { w: 80, h: 80, ox: 40, oy: 40, n: 4, fps: 24, loop: true, draw(g, u, f, pal) {
      halo(g, 0, 0, 38, pal.main, 0.7);
      g.rotate(u * Math.PI / 2);
      const blade = (k) => { g.beginPath(); for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2, p = (R, d) => [Math.cos(a + d) * R * k, Math.sin(a + d) * R * k]; g[i ? 'lineTo' : 'moveTo'](...p(9, -0.75)); g.quadraticCurveTo(...p(17, -0.55), ...p(32, 0)); g.quadraticCurveTo(...p(16, 0.25), ...p(9, 0.75)); } g.closePath(); };
      inked(g, pal, 5, pal.deep, () => blade(1)); g.fillStyle = pal.light; blade(0.78); g.fill();
      g.beginPath(); g.arc(0, 0, 5, 0, TAU); g.fillStyle = pal.ink; g.fill();
      g.lineWidth = 2.5; g.strokeStyle = pal.core; for (const d of [0.4, 0.4 + Math.PI]) { g.beginPath(); g.arc(0, 0, 33, d, d + 1); g.stroke(); }
    } },

    // 衝刺氣勁（朝右，包在身體前面）。會循環
    dash: { w: 170, h: 110, ox: 110, oy: 55, n: 4, fps: 24, loop: true, draw(g, u, f, pal) {
      const j = (i) => (r(i, f) - 0.5) * 16;
      halo(g, 10, 0, 50, pal.main, 0.6);
      const cone = (k) => [[46 * k + 4, 0], [26, -27 * k], [-10, -40 * k], [-58 + j(1), -44 * k], [-34, -31 * k], [-100 + j(2), -24 * k], [-26, -21 * k], [4, -14 * k], [20, 0], [4, 14 * k], [-26, 21 * k], [-94 + j(3), 25 * k], [-34, 31 * k], [-62 + j(4), 44 * k], [-10, 40 * k], [26, 27 * k]];
      inked(g, pal, 5, pal.deep, () => poly(g, cone(1))); g.fillStyle = pal.main; poly(g, cone(0.9)); g.fill();
      g.fillStyle = pal.core; poly(g, [[44, 0], [24, -20], [-4, -30], [14, -13], [28, 0], [14, 13], [-4, 30], [24, 20]]); g.fill();
    } },

    // 小爆點（箭、手裡劍命中）
    pop: { w: 110, h: 100, ox: 55, oy: 54, n: 9, fps: 24, draw(g, u, f, pal) {
      halo(g, 0, 0, 46, pal.main, 0.8 * (1 - u));
      if (u > 0.2) smoke(g, pal, 0, 0, ph(u, 0.2, 1), { n: 6, R: 23, r: 14, seed: 13, rise: 6 });
      if (u < 0.55) star(g, pal, 0, 0, 6, 40 * (1 - ph(u, 0.1, 0.7) * 0.7), 0.3, 5, 1.3);
      shards(g, pal, 0, 0, u, { n: 7, R: 42, seed: 17, len: 15, w: 5 });
    } },

    // 揚起的塵土
    dust: { w: 110, h: 70, ox: 55, oy: 48, n: 12, fps: 24, draw(g, u, f, pal) { smoke(g, pal, 0, 0, u, { n: 6, R: 32, r: 14, seed: 23, up: true, flat: 0.5, rise: 8 }); } },
  };

  // 把一個特效的所有格畫進一張圖
  function bake(scene, name, palName, S) {
    const c = CLIPS[name], pal = NV.FX_PAL[palName], key = 'fxp-' + name + '-' + palName;
    if (scene.textures.exists(key)) return key;
    const W = Math.ceil(c.w * S), H = Math.ceil(c.h * S), cols = Math.max(1, Math.min(c.n, Math.floor(2048 / W)));
    const tex = scene.textures.createCanvas(key, cols * W, Math.ceil(c.n / cols) * H), out = tex.getContext();
    const tmp = document.createElement('canvas'); tmp.width = W; tmp.height = H;
    const g = tmp.getContext('2d');
    for (let f = 0; f < c.n; f++) {
      g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.clearRect(0, 0, W, H);
      g.save(); g.scale(S, S); g.translate(c.ox, c.oy);
      c.draw(g, c.loop ? f / c.n : f / (c.n - 1), f, pal);
      g.restore();
      const x = (f % cols) * W, y = Math.floor(f / cols) * H;
      out.drawImage(tmp, x, y); tex.add(f, 0, x, y, W, H);
    }
    tex.refresh();
    scene.anims.create({ key, frames: Array.from({ length: c.n }, (_, f) => ({ key, frame: f })), frameRate: c.fps, repeat: c.loop ? -1 : 0 });
    return key;
  }

  return { CLIPS, bake };
})();
