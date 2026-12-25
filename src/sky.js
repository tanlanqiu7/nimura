// 泥村物語 原型：日夜變化與天氣畫面（雨天、濃霧、熱浪、流星雨）
// 只管畫面，不碰任何數值。只幫地圖與建築（貼圖名 sc- 開頭）染色，薯來姆、怪物、名牌、文字都維持原本亮度。
// 圖沒載到（直接開檔、模擬器）就整個不做事。
// 網址：?sky=off 全部關掉（直播卡頓時用）；?sky=day／dusk／night／dawn 固定在某個時間。
window.NV = window.NV || {};

NV.SKY = {
  // 一輪幾分鐘；每次開台從白天開始
  dayMin: 35, duskMin: 5, nightMin: 15, dawnMin: 5,
  day: [255, 255, 255], dusk: [255, 214, 176], night: [140, 154, 214], dawn: [250, 220, 232],
  // 天氣讓地圖偏什麼顏色（跟日夜的顏色相乘）
  weather: { rain: [204, 215, 230], fog: [232, 236, 236], heat: [255, 228, 190], meteor: [255, 255, 255] },
  fadeSec: 6,                      // 天氣淡入淡出
  noTint: /^sc-(n-|p-(flame|lamp|heat|ember|star|meteor|drop|ripple|splash)$)/,   // 自己會發光的、雨水：不染色
  drops: 150, heats: 40, embers: 22, flies: 12,
  puddles: [[150, 250, 0.8], [300, 250, 0.7], [520, 350, 0.9], [540, 560, 0.7], [330, 560, 0.8], [830, 236, 0.6], [1090, 300, 0.55], [960, 470, 0.9], [840, 560, 0.6],
    [260, 900, 0.9], [640, 880, 0.8], [760, 1010, 0.7], [1190, 1000, 0.8], [1330, 830, 0.7], [1620, 930, 0.9], [1390, 250, 0.7], [1600, 230, 0.8], [1780, 330, 0.7], [1420, 610, 0.7], [1760, 610, 0.8]],
  lamps: [[892, 368], [1028, 368]],                                               // 村中央兩支路燈（畫在地圖上）
  candles: [[1752, 56], [1826, 54], [1790, 640], [1880, 252], [1880, 512]],       // 渾沌祭壇的蠟燭
};

NV.sky = {
  on: false, lamps: [],

  addLamp(img, base = 1, zone = 0) { this.lamps.push({ img, base, zone, at: 0.08 + Math.random() * 0.72 }); },

  create(s) {
    const q = (/[?&]sky=(\w+)/.exec(location.search) || [])[1];
    this.on = !!(NV.sceneArt && NV.sceneArt.on) && q !== 'off' && s.textures.exists('sc-p-drop');
    if (!this.on) return;
    const S = NV.SKY, R = NV.util.rand;
    this.s = s; this.fix = q; this.clock = 0; this.tintAt = 0; this.meteorAt = 0;
    this.k = { rain: 0, fog: 0, heat: 0, meteor: 0 };      // 各種天氣目前的濃度 0～1
    this.wet = 0;                                          // 水窪：慢慢積、慢慢乾
    this.lit = 0;
    this.glowTexture();
    const P = (key, x, y, d) => s.add.image(x, y, 'sc-p-' + key).setScale(0.5).setDepth(d).setAlpha(0);
    const glow = (x, y, k, d = -59) => s.add.image(x, y, 'sky-glow').setScale(k).setDepth(d).setAlpha(0).setBlendMode('ADD');
    // 燈光：路燈、火把的亮圖＋地上的光暈
    for (const [x, y] of S.lamps) { this.addLamp(P('lamp', x, y + 11, -56).setOrigin(0.5, 58 / 60)); this.addLamp(glow(x, y + 14, 0.8), 0.6); }
    for (const [x, y] of S.candles) this.addLamp(glow(x, y, 0.62), 0.6, 3);
    // 雨
    this.puddles = S.puddles.map(([x, y, k]) => ({ x, y, k, at: R(0, 0.5), img: P('puddle', x, y, -59) }));
    this.drops = Array.from({ length: S.drops }, (_, i) => ({ img: P('drop', 0, 0, 0).setAngle(12).setOrigin(0.5, 1), hit: P('splash', 0, 0, 0).setOrigin(0.5, 0.9), ring: P('ripple', 0, 0, -57), t: -R(0, 1.2), n: i / S.drops }));
    // 霧：角色腳下的厚霧＋最前面很淡的一層
    this.banks = [];
    for (let i = 0; i < 14; i++) this.banks.push({ img: P('fogbank', 0, 0, -55), x: i * 830 % 2680 - 380, y: 130 + (i % 6) * 178, v: R(9, 17), a: 0.62, sc: R(0.62, 0.9), ph: R(0, 6) });
    for (let i = 0; i < 4; i++) this.banks.push({ img: P('fogbank', 0, 0, 4200), x: i * 660, y: 220 + i * 250, v: 24, a: 0.13, sc: 1.05, ph: R(0, 6) });
    // 熱浪
    this.heats = Array.from({ length: S.heats }, () => ({ img: P('heat', 0, 0, -55), t: -R(0, 3) }));
    this.embers = Array.from({ length: S.embers }, () => ({ img: P('ember', 0, 0, 0), t: -R(0, 6) }));
    this.beams = [[1500, 210, 620], [1180, 130, 500], [1760, 150, 560]].map(([x, w, h], i) => ({ g: this.beam(x, w, h), ph: i * 2.1 }));
    // 迷霧蝸林的螢火蟲
    this.flies = Array.from({ length: S.flies }, (_, i) => ({ img: glow(0, 0, 0.12, -15).setTint(0xd8ff7a), dot: glow(0, 0, 0.035, -14), x: 110 + i * 155 + R(-40, 40), y: R(800, 1020), ph: R(0, 6) }));
  },

  glowTexture() {
    if (this.s.textures.exists('sky-glow')) return;
    const c = document.createElement('canvas'); c.width = c.height = 256;
    const g = c.getContext('2d'), q = g.createRadialGradient(128, 128, 0, 128, 128, 128);
    q.addColorStop(0, 'rgba(255,200,110,.8)'); q.addColorStop(0.35, 'rgba(255,176,80,.32)'); q.addColorStop(1, 'rgba(255,150,50,0)');
    g.fillStyle = q; g.fillRect(0, 0, 256, 256);
    this.s.textures.addCanvas('sky-glow', c);
  },

  // 從畫面上緣斜斜照下來的陽光
  beam(x, w, h) {
    const g = this.s.add.graphics().setDepth(4200).setAlpha(0), n = 14;
    for (let i = 0; i < n; i++) {   // 往下越來越淡
      const a = i / n, b = (i + 1) / n, p = (t, side) => x - t * h * 0.55 + side * w * (0.5 + t * 0.35);
      g.fillStyle(0xfff0b0, 1 - a).fillPoints([{ x: p(a, -1), y: a * h }, { x: p(a, 1), y: a * h }, { x: p(b, 1), y: b * h }, { x: p(b, -1), y: b * h }], true);
    }
    return g;
  },

  // 現在幾點：回傳地圖顏色與燈亮幾成（0～1）
  hour() {
    const S = NV.SKY, U = NV.util, mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
    const a = S.dayMin, b = a + S.duskMin, c = b + S.nightMin, all = c + S.dawnMin;
    const fixed = { day: 0, dusk: a + S.duskMin * 0.5, night: b, dawn: c + S.dawnMin * 0.5 }[this.fix];
    const m = fixed === undefined ? this.clock / 60 % all : fixed;
    if (m < a) return { c: S.day, l: 0 };
    if (m < b) { const t = (m - a) / S.duskMin; return { c: t < 0.5 ? mix(S.day, S.dusk, t * 2) : mix(S.dusk, S.night, t * 2 - 1), l: U.clamp((t - 0.2) / 0.7, 0, 1) }; }
    if (m < c) return { c: S.night, l: 1 };
    const t = (m - c) / S.dawnMin;
    return { c: t < 0.5 ? mix(S.night, S.dawn, t * 2) : mix(S.dawn, S.day, t * 2 - 1), l: U.clamp(1 - (t - 0.1) / 0.7, 0, 1) };
  },

  // sec＝畫面經過的秒；rt＝遊戲計時（受 ?speed 影響）
  update(sec, rt) {
    if (!this.on) return;
    const S = NV.SKY, s = this.s, K = this.k, U = NV.util;
    sec = Math.min(0.1, sec);
    this.clock += rt;
    for (const key in K) K[key] = U.clamp(K[key] + (s.events.active(key) ? sec : -sec) / S.fadeSec, 0, 1);
    this.wet = U.clamp(this.wet + (K.rain > 0.5 ? sec / 14 : -sec / 20), 0, 1);

    // 顏色＝時間 × 天氣；流星雨一定在夜晚
    const h = this.hour(), night = K.meteor;
    let col = h.c.map((v, i) => v + (S.night[i] - v) * night);
    for (const key in K) if (K[key]) col = col.map((v, i) => v * (1 + (S.weather[key][i] / 255 - 1) * K[key]));
    const tint = col.reduce((a, v) => a * 256 + Math.round(v), 0);
    this.lit = Math.max(h.l, night);
    this.tintAt -= sec;
    if (this.tintAt <= 0) { this.tintAt = 0.1; this.paint(tint); }   // 新蓋的建築、煙也會跟上
    this.lamps = this.lamps.filter((l) => l.img.scene);
    const flick = 0.96 + 0.04 * Math.sin(s.time.now / 260);
    for (const l of this.lamps) l.img.setAlpha(l.zone && !NV.ZONES[l.zone - 1].unlocked ? 0 : U.clamp((this.lit - l.at) / 0.12, 0, 1) * l.base * flick);   // 一間一間亮

    this.rain(sec); this.fog(sec); this.heat(sec); this.meteor(sec); this.fly();
  },

  paint(tint) {
    const no = NV.SKY.noTint;
    const f = (o) => {
      if (o.list) { for (const x of o.list) f(x); return; }
      if (o.setTint && o.texture && o.tintTopLeft !== tint && o.texture.key.startsWith('sc-') && !no.test(o.texture.key)) o.setTint(tint);
    };
    for (const o of this.s.children.list) f(o);
  },

  // 落點在還沒開放的區：畫在雲霧上面，不濺水花
  locked(p) { const z = this.s.zoneAt(p); return z > 0 && !NV.ZONES[z - 1].unlocked; },
  spot() { return { x: 30 + Math.random() * 1860, y: 60 + Math.random() * 1000 }; },

  rain(sec) {
    const k = this.k.rain;
    for (const p of this.puddles) {
      const a = NV.util.clamp((this.wet - p.at) * 2, 0, 1);
      p.img.setAlpha(a * 0.85).setScale(0.5 * p.k * (0.55 + 0.45 * a));
    }
    if (!k && !this.raining) return;
    this.raining = k > 0;
    const FALL = 0.3, END = 0.62;
    for (const d of this.drops) {
      d.t += sec;
      if (d.t < 0) continue;
      if (!d.go) {
        if (d.n >= k) { d.t = -0.3; continue; }        // 雨勢越大用越多滴
        d.go = true; d.t = 0;
        const w = Math.random() < 0.22 ? this.puddles[Math.floor(Math.random() * this.puddles.length)] : null;   // 有些剛好滴在水窪
        const p = w ? { x: w.x + (Math.random() - 0.5) * 34 * w.k, y: w.y + (Math.random() - 0.5) * 9 * w.k } : this.spot();
        d.x = p.x; d.y = p.y; d.inPool = !!w && this.wet > 0.6; d.sky = this.locked(p);
        d.img.setDepth(d.sky ? 5002 : p.y);            // 跟角色一樣用腳底比前後，落在後面的雨會被角色擋住
      }
      const f = d.t / FALL, h = (d.t - FALL) / (END - FALL);
      d.img.setAlpha(f < 1 ? 0.9 * Math.min(1, f * 4) : 0).setPosition(d.x + (1 - f) * 40, d.y - (1 - f) * 190);
      const show = f >= 1 && !d.sky && h < 1;
      d.hit.setAlpha(show && !d.inPool ? 0.9 * (1 - h) : 0).setPosition(d.x, d.y).setDepth(d.y).setScale(0.3 + 0.25 * h);
      d.ring.setAlpha(show ? (d.inPool ? 0.95 : 0.5) * (1 - h) : 0).setPosition(d.x, d.y).setScale((d.inPool ? 0.25 : 0.12) + 0.4 * h);
      if (h >= 1) { d.go = false; d.t = -Math.random() * 0.35; }
    }
  },

  fog(sec) {
    const k = this.k.fog;
    if (!k && !this.foggy) return;
    this.foggy = k > 0;
    const t = this.s.time.now / 1000;
    for (const b of this.banks) {
      b.x += b.v * sec;
      if (b.x > 2300) b.x = -380;
      b.img.setPosition(b.x, b.y + Math.sin(t * 0.25 + b.ph) * 10).setScale(b.sc).setAlpha(k * b.a * (0.85 + 0.15 * Math.sin(t * 0.4 + b.ph)));
    }
  },

  heat(sec) {
    const k = this.k.heat;
    if (!k && !this.hot) return;
    this.hot = k > 0;
    const t = this.s.time.now / 1000;
    for (const b of this.beams) b.g.setAlpha(k * (1 - this.lit) * (0.17 + 0.05 * Math.sin(t * 0.5 + b.ph)));   // 晚上沒有陽光
    for (const [list, dur, rise] of [[this.heats, 2.6, 34], [this.embers, 5, 150]]) for (const o of list) {
      o.t += sec;
      if (o.t < 0) continue;
      if (!o.go) {
        const p = this.spot();
        if (this.k.heat < 0.3 || this.locked(p)) { o.t = -0.2; continue; }
        o.go = true; o.t = 0; o.x = p.x; o.y = p.y; if (rise > 100) o.img.setDepth(p.y);
      }
      const u = o.t / dur;
      if (u >= 1) { o.go = false; o.t = -Math.random() * 1.2; o.img.setAlpha(0); continue; }
      const a = Math.min(1, u * 4, (1 - u) * 2.5) * k;
      if (rise < 100) o.img.setAlpha(a * 0.7).setPosition(o.x + Math.sin(o.t * 4 + o.x) * 3, o.y - u * rise).setScale(0.42 + 0.06 * Math.sin(o.t * 5), 0.42 + u * 0.14);
      else o.img.setAlpha(a).setPosition(o.x + Math.sin(o.t * 1.8 + o.y) * 22 + u * 40, o.y - u * rise).setScale(0.4 + 0.14 * Math.sin(o.t * 6));
    }
  },

  meteor(sec) {
    if (this.k.meteor < 0.6 || !this.s.events.active('meteor')) return;
    this.meteorAt -= sec;
    if (this.meteorAt > 0) return;
    this.meteorAt = 1 + Math.random();
    const s = this.s, big = Math.random() < 0.18, A = 0.52;         // 往左下劃過
    let p = this.spot();
    for (let i = 0; i < 8 && (p.y < 260 || (big && this.locked(p))); i++) p = this.spot();
    const L = big ? 760 : 560, ms = big ? 1000 : 780, dir = Math.PI - A;
    const m = s.add.image(p.x - Math.cos(dir) * L, p.y - Math.sin(dir) * L, 'sc-p-meteor').setOrigin(230 / 260, 28 / 56).setRotation(dir)
      .setScale(big ? 0.95 : 0.55).setDepth(this.locked(p) ? 5002 : -15).setAlpha(0);
    s.tweens.add({ targets: m, x: p.x, y: p.y, duration: ms, ease: 'Linear',
      onUpdate: (tw) => { const u = tw.progress; m.setAlpha(Math.min(1, u * 6, big ? 1 : (1 - u) * 3.5)); },
      onComplete: () => { m.destroy(); if (big) this.burst(p); } });
  },

  // 大流星落地：迸出小星星
  burst(p) {
    const s = this.s, ring = s.add.image(p.x, p.y, 'sky-glow').setDepth(-15).setBlendMode('ADD').setScale(0.2);
    s.tweens.add({ targets: ring, scale: 0.9, alpha: 0, duration: 700, onComplete: () => ring.destroy() });
    for (let i = 0; i < 8; i++) {
      const a = i / 8 * Math.PI * 2 + 0.3, r = 46 + Math.random() * 34, st = s.add.image(p.x, p.y, 'sc-p-star').setDepth(-14).setScale(0.2);
      s.tweens.add({ targets: st, x: p.x + Math.cos(a) * r, y: p.y + Math.sin(a) * r * 0.7, scale: 0.55, angle: 140, duration: 420, ease: 'Cubic.easeOut' });
      s.tweens.add({ targets: st, alpha: 0, delay: 620, duration: 380, onComplete: () => st.destroy() });
    }
  },

  fly() {
    const a = Math.max(0, this.lit * 2 - 1), t = this.s.time.now / 1000;
    if (!a && !this.flying) return;
    this.flying = a > 0;
    for (const f of this.flies) {
      const x = f.x + Math.sin(t * 0.31 + f.ph) * 46 + Math.sin(t * 0.83 + f.ph * 2) * 14, y = f.y + Math.cos(t * 0.27 + f.ph * 3) * 22 + Math.sin(t * 1.1 + f.ph) * 6;
      const b = a * Math.max(0, 0.35 + 0.65 * Math.sin(t * 1.4 + f.ph * 5));
      f.img.setPosition(x, y).setAlpha(b * 0.9); f.dot.setPosition(x, y).setAlpha(b);
    }
  },
};
