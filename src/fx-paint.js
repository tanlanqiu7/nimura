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
  blue: { ink: '#12305c', deep: '#2f6fd0', main: '#62b0ff', light: '#c4e6ff', core: '#ffffff' },
  green: { ink: '#1c4a10', deep: '#4c9a1e', main: '#94e03c', light: '#dcff9a', core: '#ffffff' },
  fire: { ink: '#5a1606', deep: '#e0441a', main: '#ff8a2a', light: '#ffd860', core: '#fffbe0' },
  yellow: { ink: '#6a4400', deep: '#f0a400', main: '#ffe02e', light: '#fff69a', core: '#ffffff' },
  ice: { ink: '#1a4a86', deep: '#3f9cf0', main: '#86d8ff', light: '#d4f5ff', core: '#ffffff' },
  heal: { ink: '#0f5a34', deep: '#25b060', main: '#66e88c', light: '#c8ffd0', core: '#ffffff' },
  silver: { ink: '#2c3648', deep: '#7c8ea8', main: '#c0d0e4', light: '#eef5ff', core: '#ffffff' },
  shadow: { ink: '#0a0614', deep: '#241a3c', main: '#40306a', light: '#6c58a4', core: '#c8b8ff' },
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
  // 刀光掃過去，回傳刀尖目前的角度
  const sweep = (g, pal, u) => {
    const a1 = -2.4 + 3.6 * outExpo(ph(u, 0, 0.55)), a0 = -2.4 + 3.6 * Math.pow(ph(u, 0.12, 1), 1.5) * 0.85, b = ph(u, 0.35, 1);
    moon(g, pal, 96 + 8 * u, a0, a1, 44 * (1 - 0.55 * b), b, 4);
    return a1;
  };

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
      const a1 = sweep(g, pal, u);
      if (f > 0) shards(g, pal, Math.cos(a1) * 88, Math.sin(a1) * 88, ph(u, 0.08, 0.9), { n: 7, R: 44, seed: 12, len: 16, w: 6, a0: a1 - 0.6, arc: 2.6 });
    } },
    // 同一道刀光，不帶碎片（無畏斬）
    cleave: { w: 240, h: 240, ox: 120, oy: 120, n: 12, fps: 24, draw(g, u, f, pal) { sweep(g, pal, u); } },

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

    // 手裡劍（旋轉循環，小而簡約：兩個色階，加一圈淡淡的光和刀尖的旋光）
    shuriken: { w: 64, h: 64, ox: 32, oy: 32, n: 4, fps: 24, loop: true, draw(g, u, f, pal) {
      halo(g, 0, 0, 31, '#8fc4ff', 0.75);
      g.rotate(u * Math.PI / 2);
      g.lineCap = 'round';
      for (let i = 0; i < 4; i++) for (let k = 0; k < 5; k++) { const a = i * Math.PI / 2 - 0.2 - k * 0.2; g.globalAlpha = 0.8 * (1 - k / 5); g.lineWidth = 3.2 - k * 0.5; g.strokeStyle = k < 2 ? pal.core : '#a8d4ff'; g.beginPath(); g.arc(0, 0, 20, a - 0.2, a); g.stroke(); }
      g.globalAlpha = 1;
      const blade = (k) => poly(g, starPts(0, 0, 4, 6 * k, 20 * k, 0, 0, 0));
      inked(g, pal, 4, pal.main, () => blade(1)); g.fillStyle = pal.light; blade(0.6); g.fill();
      g.beginPath(); g.arc(0, 0, 2.6, 0, TAU); g.fillStyle = pal.ink; g.fill();
    } },
    // 手裡劍後面拖的一道細光（朝右，原點＝手裡劍）
    streak: { w: 84, h: 24, ox: 78, oy: 12, n: 1, fps: 1, loop: true, draw(g) {
      for (const [c, h, L] of [['#7fb8ff', 8, 74], ['#d8ecff', 4.5, 62], ['#ffffff', 2, 46]]) {
        const gr = g.createLinearGradient(-L, 0, 0, 0); gr.addColorStop(0, c + '00'); gr.addColorStop(1, c + 'd0');
        g.fillStyle = gr; poly(g, [[-L, 0], [0, -h], [0, h]]); g.fill();
      }
    } },
    // 手裡劍命中的一點閃光（十字星芒，很快就收掉）
    glint: { w: 72, h: 72, ox: 36, oy: 36, n: 6, fps: 24, draw(g, u, f, pal) {
      const k = 1 - u; if (k <= 0) return;
      halo(g, 0, 0, 34, '#8fc4ff', 0.9 * k);
      g.rotate(0.3); inked(g, pal, 2.5, pal.core, () => poly(g, starPts(0, 0, 4, 4.5 * k, 31 * (0.35 + 0.65 * k), 0, 0, 0)));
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

    // 橫向雷光（朝右，原點＝手上）。長度由遊戲端拉伸
    beam: { w: 480, h: 130, ox: 40, oy: 65, n: 16, fps: 24, draw(g, u, f, pal) {
      const L = 400, len = L * outExpo(ph(u, 0, 0.16)), pulse = [0, 5, 9].filter((x) => f >= x).pop(), a = f - pulse;
      const k = Math.max(0, 1 - a * 0.17) * (1 - ph(u, 0.7, 1)), seed = f >> 1;
      if (k <= 0.03) return;
      for (let i = 0; i < 6; i++) halo(g, len * i / 5, 0, 60, pal.main, 0.45 * k);
      const paths = [[boltPts(0, 0, len, 0, 11, 13, seed), 1]];
      for (const d of [1, -1]) paths.push([boltPts(4, 0, len * 0.96, 0, 13, 30, seed + 9 * d + 40), 0.36]);
      for (let i = 0; i < 6; i++) { const x = len * (0.15 + 0.14 * i), d = i % 2 ? 1 : -1; paths.push([boltPts(x, 0, x + 34, d * (28 + 22 * r(i, seed)), 3, 7, i + seed), 0.3]); }
      bolt(g, pal, paths, 11 * k + 1);
      star(g, pal, 0, 0, 7, 30 * (0.5 + 0.5 * k), f, seed, 1.4);
      star(g, pal, len, 0, 8, 38 * (0.4 + 0.6 * k), f * 0.7, seed + 1, 1.4);
    } },

    // 藍色大盾：舉起來的瞬間（最後一格就是停留的樣子）
    shield: { w: 90, h: 100, ox: 45, oy: 50, n: 8, fps: 24, draw(g, u, f, pal) {
      const k = 0.3 + 0.7 * outBack(ph(u, 0, 0.7));
      if (u < 1) halo(g, 0, 0, 44, pal.light, 0.8 * (1 - u));
      g.scale(k * 0.86, k);
      const sh = (q) => { g.beginPath(); g.moveTo(0, -38 * q); g.quadraticCurveTo(16 * q, -29 * q, 32 * q, -30 * q); g.quadraticCurveTo(36 * q, 14 * q, 0, 40 * q); g.quadraticCurveTo(-36 * q, 14 * q, -32 * q, -30 * q); g.quadraticCurveTo(-16 * q, -29 * q, 0, -38 * q); g.closePath(); };
      inked(g, pal, 6, pal.light, () => sh(1)); g.fillStyle = pal.deep; sh(0.84); g.fill();
      g.save(); sh(0.84); g.clip(); g.fillStyle = pal.main; g.fillRect(-40, -44, 40, 90); g.restore();
      inked(g, pal, 3, pal.core, () => poly(g, starPts(0, -4, 4, 5, 17, 0, 0, 0)));
      g.fillStyle = '#ffffff99'; poly(g, [[-22, -20], [-13, -21], [-21, 8], [-25, -2]]); g.fill();
    } },

    // 聖盾：淡金色的盾形光暈，籠罩整個身體（循環，慢慢呼吸）。只有光、不描深邊，才不會蓋住人
    barrier: { w: 150, h: 160, ox: 75, oy: 76, n: 16, fps: 12, loop: true, draw(g, u, f, pal) {
      const b = 0.5 + 0.5 * Math.sin(u * TAU);
      const sh = (q) => { g.beginPath(); g.moveTo(0, -56 * q); g.quadraticCurveTo(24 * q, -43 * q, 48 * q, -45 * q); g.quadraticCurveTo(54 * q, 22 * q, 0, 60 * q); g.quadraticCurveTo(-54 * q, 22 * q, -48 * q, -45 * q); g.quadraticCurveTo(-24 * q, -43 * q, 0, -56 * q); g.closePath(); };
      halo(g, 0, 0, 74, pal.main, 0.3 + 0.12 * b);
      const gr = g.createRadialGradient(0, -2, 14, 0, -2, 62);
      gr.addColorStop(0, pal.light + '14'); gr.addColorStop(0.55, pal.light + '50'); gr.addColorStop(1, pal.core + 'b8');
      sh(1); g.fillStyle = gr; g.fill();
      g.save(); sh(1); g.clip();                             // 內緣往裡暈開，再一道斜斜的反光慢慢掃過
      g.lineJoin = 'round'; for (const [w, a] of [[26, 0.1], [17, 0.14], [9, 0.22]]) { g.globalAlpha = a + 0.05 * b; g.lineWidth = w; g.strokeStyle = pal.light; sh(1); g.stroke(); }
      const x = -110 + 220 * u; g.globalAlpha = 0.4; g.fillStyle = pal.core; poly(g, [[x, -70], [x + 15, -70], [x - 25, 70], [x - 40, 70]]); g.fill(); poly(g, [[x + 21, -70], [x + 26, -70], [x - 14, 70], [x - 19, 70]]); g.fill();
      g.restore();
      g.save(); g.shadowColor = pal.deep; g.shadowBlur = 12 + 6 * b; g.lineJoin = 'round';
      g.globalAlpha = 1; g.lineWidth = 5; g.strokeStyle = pal.main; sh(1); g.stroke(); g.restore();
      g.lineWidth = 2.4; g.strokeStyle = pal.core; sh(1); g.stroke();
      g.globalAlpha = 0.5; g.lineWidth = 1.4; g.strokeStyle = pal.light; sh(0.86); g.stroke(); g.globalAlpha = 1;
    } },

    // 頭上的獵殺印記：三格＝疊 1、2、3 層
    mark: { w: 52, h: 52, ox: 26, oy: 26, n: 3, fps: 1, loop: true, draw(g, u, f, pal) {
      const hot = NV.FX_PAL.red;
      for (const [c, w] of [[pal.ink, 7], [pal.main, 3.5]]) { g.lineWidth = w; g.strokeStyle = c; g.lineCap = 'butt'; g.beginPath(); g.arc(0, 0, 14, 0, TAU); g.stroke(); for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + Math.PI / 4; g.beginPath(); g.moveTo(Math.cos(a) * 11, Math.sin(a) * 11); g.lineTo(Math.cos(a) * (w > 5 ? 23.5 : 22), Math.sin(a) * (w > 5 ? 23.5 : 22)); g.stroke(); } }
      for (let i = 0; i < 3; i++) { const a = -Math.PI / 2 + i * TAU / 3; g.beginPath(); g.arc(Math.cos(a) * 6, Math.sin(a) * 6, 4, 0, TAU); g.lineWidth = 2.5; g.strokeStyle = pal.ink; g.stroke(); g.fillStyle = i <= f ? hot.main : '#fff8'; g.fill(); }
    } },

    // 火球（朝右，循環）
    fireball: { w: 130, h: 70, ox: 95, oy: 35, n: 6, fps: 20, loop: true, draw(g, u, f, pal) {
      const j = (i, m) => (r(i, f) - 0.5) * m, tail = (k) => [[6, -21 * k], [-20 + j(1, 8), -23 * k], [-46 + j(2, 14), -19 * k], [-36, -9 * k], [-84 * (0.5 + k / 2) + j(3, 14), -5 + j(4, 8)], [-38, 5 * k], [-62 * (0.5 + k / 2) + j(5, 14), 15 * k], [-24, 17 * k], [6, 21 * k]];
      halo(g, 0, 0, 34, pal.main, 0.9);
      const body = (k) => { poly(g, tail(k)); g.moveTo(22 * k, 0); g.arc(0, 0, 22 * k, 0, -TAU, true); };
      inked(g, pal, 5, pal.deep, () => body(1)); g.fillStyle = pal.deep; body(1); g.fill();
      g.fillStyle = pal.main; body(0.78); g.fill(); g.fillStyle = pal.light; body(0.54); g.fill();
      g.beginPath(); g.arc(4, 0, 8, 0, TAU); g.fillStyle = pal.core; g.fill();
    } },

    // 身上著火
    flame: { w: 90, h: 100, ox: 45, oy: 84, n: 18, fps: 20, draw(g, u, f, pal) {
      const k = outBack(ph(u, 0, 0.2)) * (1 - Math.pow(ph(u, 0.55, 1), 2)); if (k <= 0.02) return;
      halo(g, 0, -24, 44, pal.main, 0.5 * k);
      const fl = (q) => { const p = [[-26 * q, 0]]; const n = 5; for (let i = 0; i < n; i++) { const x = (-22 + 11 * i) * q, h = (30 + 30 * (1 - Math.abs(i - 2) / 2.4) + 14 * Math.sin(f * 1.3 + i * 2)) * q * k; p.push([x + 4 * Math.sin(f + i), -h]); if (i < n - 1) p.push([x + 6 * q, -h * 0.5]); } p.push([26 * q, 0], [12 * q, 7 * q], [-12 * q, 7 * q]); return p; };
      inked(g, pal, 5, pal.deep, () => poly(g, fl(1))); g.fillStyle = pal.main; poly(g, fl(0.78)); g.fill(); g.fillStyle = pal.light; poly(g, fl(0.52)); g.fill(); g.fillStyle = pal.core; poly(g, fl(0.28)); g.fill();
    } },

    // 一片風雪掃過（橫向，貼著地面）
    blizzard: { w: 380, h: 250, ox: 190, oy: 170, n: 30, fps: 24, draw(g, u, f, pal) {
      const a = Math.min(ph(u, 0, 0.15), 1 - ph(u, 0.75, 1));
      g.save(); g.scale(1, 0.45); halo(g, 0, 0, 185, pal.light, a); halo(g, 0, 0, 185, pal.main, 0.6 * a); g.restore();   // 冰藍色的光
      for (let i = 0; i < 9; i++) {   // 風的筆觸
        const q = ph(u, i * 0.07, i * 0.07 + 0.4); if (q <= 0 || q >= 1) continue;
        const y = -130 + 155 * r(i, 1), x = -210 + 350 * out3(q), l = 120 * Math.sin(Math.PI * q), h = 9 * Math.sin(Math.PI * q);
        inked(g, pal, 4, i % 2 ? pal.light : pal.core, () => { g.beginPath(); g.moveTo(x - l, y + 8); g.quadraticCurveTo(x - l * 0.3, y - h - 6, x + l * 0.35, y); g.quadraticCurveTo(x - l * 0.3, y - h * 0.1, x - l, y + 8); g.closePath(); });
      }
      for (let i = 0; i < 26; i++) {   // 雪花
        const q = ph(u, 0.5 * r(i, 2), 0.5 * r(i, 2) + 0.5); if (q <= 0 || q >= 1) continue;
        const x = -170 + 300 * r(i, 3) + 90 * q, y = -150 + 100 * r(i, 4) + 95 * q, R = (4 + 6 * r(i, 5)) * Math.sin(Math.PI * q);
        for (const [c, w] of [[pal.ink, 4.5], [pal.core, 2]]) { g.lineWidth = w; g.strokeStyle = c; g.lineCap = 'round'; for (let k = 0; k < 3; k++) { const b = k * Math.PI / 3 + q * 3; g.beginPath(); g.moveTo(x - Math.cos(b) * R, y - Math.sin(b) * R); g.lineTo(x + Math.cos(b) * R, y + Math.sin(b) * R); g.stroke(); } }
      }
    } },

    // 地上竄出的冰晶
    ice: { w: 150, h: 120, ox: 75, oy: 96, n: 22, fps: 24, draw(g, u, f, pal) {
      halo(g, 0, -16, 66, pal.main, 0.7 * (1 - ph(u, 0.5, 1)));
      const e = ph(u, 0.72, 1);
      for (const i of [0, 6, 1, 5, 2, 4, 3]) {
        const d = i - 3, k = outBack(ph(u, Math.abs(d) * 0.05, Math.abs(d) * 0.05 + 0.16)) * (1 - e * e); if (k <= 0.03) continue;
        const h = (78 - Math.abs(d) * 14) * k, w = 11 - Math.abs(d), an = d * 0.24, x = d * 13, y = 6 - Math.abs(d) * 3;
        g.save(); g.translate(x, y); g.rotate(an);
        inked(g, pal, 4.5, pal.main, () => poly(g, [[-w, 0], [-w * 0.8, -h * 0.72], [w * 0.1, -h], [w, -h * 0.66], [w, 0], [0, 5]]));
        g.fillStyle = pal.core; poly(g, [[-w * 0.75, -2], [-w * 0.6, -h * 0.7], [w * 0.05, -h * 0.94], [-w * 0.05, -2]]); g.fill();
        g.fillStyle = pal.deep; poly(g, [[w * 0.45, 0], [w * 0.4, -h * 0.76], [w * 0.95, -h * 0.64], [w * 0.95, 0]]); g.fill();
        g.restore();
      }
      if (e > 0) shards(g, pal, 0, -30, e, { n: 11, R: 58, seed: 61, len: 16, w: 8, g: 20 });
    } },

    // 凍住的怪外面那塊冰（單格）
    iceblock: { w: 76, h: 76, ox: 38, oy: 38, n: 1, fps: 1, loop: true, draw(g, u, f, pal) {
      const p = [[-24, -20], [-10, -30], [14, -28], [27, -14], [28, 14], [16, 25], [-14, 26], [-28, 12]];
      g.globalAlpha = 0.62; g.fillStyle = pal.main; poly(g, p); g.fill(); g.globalAlpha = 1;
      g.lineJoin = 'round'; g.lineWidth = 4.5; g.strokeStyle = pal.ink; poly(g, p); g.stroke(); g.lineWidth = 2; g.strokeStyle = pal.light; poly(g, p.map(([x, y]) => [x * 0.88, y * 0.88])); g.stroke();
      g.fillStyle = '#ffffffc0'; poly(g, [[-19, -14], [-9, -23], [-4, -22], [-20, -3]]); g.fill(); poly(g, [[9, 20], [22, 7], [22, 12], [15, 20]]); g.fill();
    } },

    // 治癒光圈（貼地擴散）
    healring: { w: 400, h: 172, ox: 200, oy: 86, n: 18, fps: 24, draw(g, u, f, pal) {
      g.scale(1, 0.42);
      for (const d of [0, 0.25]) {
        const q = ph(u, d, d + 0.75); if (q <= 0 || q >= 1) continue;
        const R = 188 * out3(q), w = 26 * (1 - q);
        g.globalAlpha = 0.4 * (1 - q); g.beginPath(); g.arc(0, 0, R, 0, TAU); g.fillStyle = pal.main; g.fill(); g.globalAlpha = 1;
        for (const [c, k] of [[pal.ink, 1.45], [pal.main, 1], [pal.core, 0.4]]) { g.beginPath(); g.arc(0, 0, R, 0, TAU); g.lineWidth = w * k; g.strokeStyle = c; g.stroke(); }
      }
    } },

    // 補到血的人身上冒光
    healup: { w: 110, h: 140, ox: 55, oy: 116, n: 22, fps: 24, draw(g, u, f, pal) {
      const a = Math.sin(Math.PI * Math.pow(u, 0.7)); halo(g, 0, -30, 54, pal.main, 0.75 * a);
      for (let i = 0; i < 9; i++) {
        const q = ph(u, 0.45 * r(i, 1), 0.45 * r(i, 1) + 0.55); if (q <= 0 || q >= 1) continue;
        const x = (i / 8 - 0.5) * 82 + 5 * Math.sin(q * 7 + i), y = 12 - 100 * out3(q) * (0.6 + 0.4 * r(i, 3)), s = (6 + 6 * r(i, 4)) * Math.sin(Math.PI * Math.pow(q, 0.6));
        if (i % 3 === 2) inked(g, pal, 3, pal.core, () => poly(g, starPts(x, y, 4, s * 0.35, s * 1.3, 0, i, 0)));
        else { const b = s * 0.36; inked(g, pal, 3.5, i % 2 ? pal.main : pal.light, () => poly(g, [[x - b, y - s], [x + b, y - s], [x + b, y - b], [x + s, y - b], [x + s, y + b], [x + b, y + b], [x + b, y + s], [x - b, y + s], [x - b, y + b], [x - s, y + b], [x - s, y - b], [x - b, y - b]])); }
      }
    } },

    // 緩緩飄落的羽毛
    feathers: { w: 200, h: 210, ox: 100, oy: 185, n: 40, fps: 20, draw(g, u, f, pal) {
      for (let i = 0; i < 9; i++) {
        const q = ph(u, 0.4 * r(i, 1), 0.4 * r(i, 1) + 0.6); if (q <= 0 || q >= 1) continue;
        const sw = Math.sin(q * 9 + i * 2), x = (i / 8 - 0.5) * 140 + sw * 13, y = -165 + 175 * q, k = Math.min(1, (1 - q) * 5, q * 8) * (0.8 + 0.4 * r(i, 2));
        g.save(); g.translate(x, y); g.rotate(0.9 + sw * 0.6); g.scale(k, k);
        inked(g, pal, 3.5, pal.core, () => { g.beginPath(); g.moveTo(-15, 0); g.quadraticCurveTo(-4, -10, 14, -4); g.quadraticCurveTo(17, 0, 13, 3); g.lineTo(5, 3); g.lineTo(3, 7); g.quadraticCurveTo(-6, 7, -15, 0); g.closePath(); });
        g.lineWidth = 1.6; g.strokeStyle = pal.deep; g.beginPath(); g.moveTo(-20, 1); g.quadraticCurveTo(-4, 1, 10, -1); g.stroke(); g.restore();
      }
    } },

    // 忍者、刺客的煙（消失／出現）
    poof: { w: 130, h: 120, ox: 65, oy: 66, n: 14, fps: 24, draw(g, u, f, pal) { smoke(g, pal, 0, 0, 0.12 + 0.88 * u, { n: 8, R: 32, r: 19, seed: 71, flat: 0.9, rise: 16 }); } },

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
