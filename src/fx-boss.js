// 泥村物語 原型：頭目招式、登場擊倒、升級轉職特效的「編排」部分（圖在 fx-boss-paint.js）
// 只管畫面，不碰任何數值。NV.fx 沒啟動（?fx=0、直接開檔、模擬器）就整個不做事。
// 會回傳毫秒的函式＝特效多久後打中，呼叫的人用它延後傷害數字。
window.NV = window.NV || {};

NV.BOSS_FX = {
  pal: ['', 'fry', 'snail', 'yellow'],        // 區號 → 頭目的代表色
  // 召喚時先畫好這一戰會用到的圖，打完就從記憶體移除
  prep: {
    all: { sigil: [], pillar: [], impact: [], motes: [], dust: ['dust'], poof: ['shadow'], crack: ['dust'], firework: ['red', 'yellow', 'teal'], ribbon: ['gold'] },
    1: { shrimptail: ['fry'], lash: ['fry'], soundwave: ['song'], note: ['song', 'yellow', 'teal', 'violet'], brush: ['gold'], paint: ['gold'], frame: ['gold'], papertear: ['gold'] },
    2: { bigshell: ['snail'], shellbreak: ['snail'], zap: ['yellow'], roarwave: ['snail'], rage: ['red'], anger: ['red'], bomb: ['snail'], impact: ['fire'] },
    3: { sigil: ['violet'], judge: ['yellow'], dice: ['violet'], powerup: ['red'], badshield: ['violet'], graywind: ['silver'], ancfruit: ['fruit'], impact: ['fruit'], healup: ['heal'], poof: ['violet'] },
  },
};

NV.bossFx = {
  temp: new Map(),      // 用完就丟的圖：key -> { n 正在用的數量, at 最後使用時間 }

  get on() { return !!(NV.fx && NV.fx.on); },
  get s() { return NV.fx.scene; },

  create(scene) {
    if (!this.on) return;
    this.temp.clear();
    NV.fxPaint.bake(scene, 'levelup', 'gold', NV.fx.S);
    scene.time.addEvent({ delay: 10000, loop: true, callback: () => this.sweep() });
  },

  // ---------- 圖的準備與回收 ----------
  bake(name, pal) {
    const key = 'fxp-' + name + '-' + pal;
    if (this.s.textures.exists(key)) return;
    NV.fxPaint.bake(this.s, name, pal, NV.fx.S);
    this.temp.set(key, { n: 0, at: this.s.time.now });
  },
  // 一次畫一張，分散在好幾個畫面更新裡，才不會卡一下；畫完呼叫 then
  prep(list, then) {
    list = list.filter(([n, p]) => !this.s.textures.exists('fxp-' + n + '-' + p));
    const next = (i) => { if (i >= list.length) { if (then) then(); return; } this.bake(...list[i]); NV.fx.at(30, () => next(i + 1)); };
    next(0);
  },
  // fx.js 每播一段特效就通知一次
  track(key, sp) {
    const t = this.temp.get(key); if (!t) return;
    t.n++;
    sp.once('destroy', () => { t.n--; t.at = NV.fx.scene.time.now; });
  },
  sweep() {
    if (this.s.boss) return;
    for (const [key, t] of this.temp) {
      if (t.n > 0 || this.s.time.now - t.at < 20000) continue;
      this.s.anims.remove(key); this.s.textures.remove(key); this.temp.delete(key);
    }
  },

  // ---------- 基本零件 ----------
  clip(name, pal, x, y, o) { this.bake(name, pal); return NV.fx.clip(name, pal, x, y, o); },
  at(ms, fn) { NV.fx.at(ms, fn); },
  quake(ms = 260, k = 0.003) { this.s.cameras.main.shake(ms, k); },
  // 地上會轉的法陣（容器壓扁成地面透視）。into＝放進薯來姆身上
  sigil(pal, x, y, scale, into) {
    const img = this.clip('sigil', pal, 0, 0), box = this.s.add.container(x, y, [img]).setScale(scale, scale * 0.42).setDepth(0.5);
    this.s.tweens.add({ targets: img, angle: 360, duration: 9000, repeat: -1 });
    box.once('destroy', () => this.s && this.s.tweens.killTweensOf(img));
    if (into) into.addAt(box, 0);
    return box;
  },
  // 法陣出現 → 停留 → 消失
  sigilFor(pal, x, y, scale, ms, into) {
    const b = this.sigil(pal, x, y, scale, into), k = { v: 0 }, set = () => b.active && b.setScale(scale * k.v, scale * k.v * 0.42);
    set();
    this.s.tweens.add({ targets: k, v: 1, duration: 260, ease: 'Back.easeOut', onUpdate: set });
    this.s.tweens.add({ targets: b, alpha: 0, delay: ms - 300, duration: 300, onComplete: () => b.destroy() });
    return b;
  },
  // 往外擴的波紋
  wave(name, pal, x, y, from, to, ms, flat = 0.55) {
    const w = this.clip(name, pal, x, y, { depth: 1900 }).setAlpha(0.85), k = { v: from }, S = NV.fx.S, set = () => w.active && w.setScale(k.v / S, k.v / S * flat);
    set();
    this.s.tweens.add({ targets: k, v: to, duration: ms, ease: 'Quad.easeOut', onUpdate: set });
    this.s.tweens.add({ targets: w, alpha: 0, delay: ms * 0.55, duration: ms * 0.45, onComplete: () => w.destroy() });
  },
  // 頭上轉圈的星星（暈眩）；box＝薯來姆或怪物的容器，每幀呼叫
  orbit(o, box, on, y, R, scale) {
    if (on && !o.fxOrbit) { o.fxOrbit = [0, 1, 2].map(() => { const st = NV.fx.img(0, y, 'star', 0xffe680).setScale(scale); box.add(st); return st; }); }
    if (!o.fxOrbit) return;
    if (!on) { o.fxOrbit.forEach((x) => x.destroy()); o.fxOrbit = null; return; }
    o.fxOrbit.forEach((x, i) => { const a = this.s.time.now / 150 + i * 2.1; x.setPosition(Math.cos(a) * R, y + Math.sin(a) * R * 0.32); });
  },

  // ---------- 集合、登場 ----------
  gather(b) {
    const z = b.def.zone, main = NV.BOSS_FX.pal[z], P = NV.BOSS_FX.prep, a = NV.ZONES[z - 1].arena, list = [];
    for (const set of [P.all, P[z]]) for (const n in set) for (const p of set[n].length ? set[n] : [main]) list.push([n, p]);
    this.prep(list);
    b.fxSigil = this.sigil(main, a.x + 60, a.y + 36, 0.9).setAlpha(0);
  },
  // 越多人到場越亮
  gatherTick(b, ratio) { if (b.fxSigil) b.fxSigil.alpha += (0.25 + 0.75 * Math.min(1, ratio) - b.fxSigil.alpha) * 0.04; },
  clearSigil(b) {
    const g = b.fxSigil; if (!g) return;
    b.fxSigil = null;
    this.s.tweens.add({ targets: g, alpha: 0, duration: 700, onComplete: () => g.destroy() });
  },
  arrive(fight, b) {
    const m = fight.boss, z = fight.def.zone, pal = NV.BOSS_FX.pal[z], x = m.x, y = m.y, foot = y + m.r - 6, box = m.sprite;
    if (b.fxSigil) b.fxSigil.alpha = 1;
    this.clip('pillar', pal, x, foot, { scale: 1.45 });
    box.setAlpha(0);
    this.at(480, () => {
      if (!box.active) return;
      box.setAlpha(1).y = y - 420;
      this.s.tweens.add({ targets: box, y, duration: 330, ease: 'Quad.easeIn', onComplete: () => {
        this.clip('crack', 'dust', x, foot, { scale: 1.7, depth: 0.6 });
        this.clip('impact', pal, x, foot - 10, { scale: 1.25, depth: y - 1 });
        for (let i = 0; i < 9; i++) { const q = i / 9 * Math.PI * 2, d = this.clip('dust', 'dust', x + Math.cos(q) * 50, foot + Math.sin(q) * 20, { scale: 0.95, depth: 1980 }); this.s.tweens.add({ targets: d, x: x + Math.cos(q) * 135, y: foot + Math.sin(q) * 52, duration: 480, ease: 'Quad.easeOut' }); }
        this.quake(320, 0.004);
        if (box.active) this.s.tweens.add({ targets: box, scaleY: 0.8, scaleX: 1.14, duration: 90, yoyo: true });
        this.clearSigil(b);
      } });
    });
  },

  // ---------- 打贏、離開 ----------
  win(fight, fighters) {
    const s = this.s, m = fight.boss, box = m.sprite, x = m.x, y = m.y, U = NV.util, pal = NV.BOSS_FX.pal[fight.def.zone], R = fight.zone.rect;
    s.tweens.killTweensOf(box); box.setPosition(x, y).setAlpha(1).setScale(1);
    for (let i = 0; i < 4; i++) this.at(i * 140, () => { const g = NV.fx.img(x, y, 'glow', 0xffffff).setScale(m.r / 14); NV.fx.tween(g, { alpha: 0, duration: 120 }); this.s.tweens.add({ targets: box, alpha: 0.35, duration: 60, yoyo: true }); });
    this.at(580, () => {
      this.clip('motes', pal, x, y, { scale: 1.25 }); this.clip('impact', pal, x, y, { scale: 1.1 }); this.quake(220);
      s.tweens.add({ targets: box, alpha: 0, scale: 1.25, duration: 260, onComplete: () => box.destroy() });
    });
    for (let i = 0; i < 6; i++) {                                    // 煙火：先升空再炸開
      const fx = U.clamp(x + (i % 2 ? 1 : -1) * U.rand(60, 240), R.x + 80, R.x + R.w - 80), fy = Math.max(110, y - U.rand(90, 220)), c = ['red', 'yellow', 'teal'][i % 3];
      this.at(900 + i * 380, () => {
        const t = this.s.add.graphics().setDepth(6999), k = { v: 0 };
        s.tweens.add({ targets: k, v: 1, duration: 340, ease: 'Quad.easeOut', onUpdate: () => { const py = fy + 190 * (1 - k.v); t.clear().lineStyle(4, 0xfff2b0, 0.9).lineBetween(fx, py, fx, py + 34 * (1 - k.v) + 4); }, onComplete: () => { t.destroy(); this.clip('firework', c, fx, fy, { scale: U.rand(0.95, 1.35), depth: 7000 }); } });
      });
    }
    for (let i = 0; i < 44; i++) this.at(900 + i * 45, () => {       // 彩帶飄落
      const r = this.clip('ribbon', 'gold', U.clamp(x + U.rand(-300, 300), R.x + 16, R.x + R.w - 16), Math.max(60, y - U.rand(190, 270)), { still: true, depth: 6990, scale: U.rand(0.6, 0.95) }).setFrame(i % 6);
      s.tweens.add({ targets: r, angle: U.rand(-500, 500), x: r.x + U.rand(-50, 50), duration: 2300 });
      s.tweens.add({ targets: r, y: r.y + U.rand(250, 330), duration: 2300 }); s.tweens.add({ targets: r, alpha: 0, delay: 1900, duration: 400, onComplete: () => r.destroy() });
    });
    for (const t of [900, 1700, 2500]) fighters.forEach((sl, i) => this.at(t + (i % 5) * 50, () => { if (sl.body.active && sl.alive) sl.act('jump'); }));
  },
  leave(fight) {
    const m = fight.boss, box = m.sprite, x = box.x, y = box.y;
    [[0, 0, 0], [-34, 16, 60], [34, 14, 100], [-16, -30, 150], [20, -26, 190]].forEach(([dx, dy, t]) => this.at(t, () => this.clip('poof', 'shadow', x + dx, y + dy, { scale: 1.3 })));
    this.s.tweens.add({ targets: box, alpha: 0, delay: 120, duration: 200, onComplete: () => box.destroy() });
  },

  // ---------- 每幀：掛在頭目、薯來姆身上的持續效果 ----------
  tick(fight) {
    const s = this.s, m = fight.boss, box = m && m.sprite, now = s.gt; if (!box || !box.active || m.hp <= 0) return;
    const shell = fight.shellUntil > now, t = s.time.now;
    if (shell && !m.fxShell) {
      m.fxShell = this.clip('bigshell', 'snail', 0, -4, { scale: m.r / 52 });
      box.addAt(m.fxShell, box.length - 2);                         // 名牌底下
      const k = m.fxShell.scale; m.fxShell.setScale(k * 0.2);
      s.tweens.add({ targets: m.fxShell, scale: k, duration: 300, ease: 'Back.easeOut' });
    }
    if (!shell && m.fxShell) { m.fxShell.destroy(); m.fxShell = null; this.clip('shellbreak', 'snail', m.x, m.y - 4); }
    if (fight.enraged && !m.fxRage) {
      m.fxRage = this.clip('rage', 'red', 0, 0, { scale: m.r / 46 }); box.addAt(m.fxRage, 0);
      const a = this.clip('anger', 'red', m.r * 0.72, -m.r * 0.72, { scale: 1.1 }); box.addAt(a, box.length - 2);
      s.tweens.add({ targets: a, scale: a.scale * 1.25, duration: 260, yoyo: true, repeat: -1 });
      a.once('destroy', () => s.tweens.killTweensOf(a));
      this.quake();
    }
    if ((shell || fight.enraged) && t > (m.fxZapAt || 0)) {          // 偶爾閃一下電光
      m.fxZapAt = t + (shell ? 650 : 380) * NV.util.rand(0.7, 1.3);
      const a = NV.util.rand(0, 6.28), z = this.clip('zap', 'yellow', Math.cos(a) * m.r * 1.2, Math.sin(a) * m.r * 1.1, { angle: a * 57, scale: 0.8 }); box.add(z);
    }
    if (fight.enraged) {                                            // 跑過的地方揚起煙塵
      const p = m.fxPrev || (m.fxPrev = { x: box.x, y: box.y });
      if (Math.hypot(box.x - p.x, box.y - p.y) > 26) { this.clip('dust', 'dust', p.x, p.y + m.r - 6, { depth: box.y - 1, scale: 0.9 }); p.x = box.x; p.y = box.y; }
      box.setDepth(box.y);
    }
    this.orbit(m, box, (m.fxDizzyUntil || 0) > now && t > m.fxDizzyAt, -m.r - 4, m.r * 0.8, 0.34);
  },
  slime(sl) {
    if (!this.on) return;
    const stun = sl.alive && !!sl.buff('stun'), song = sl.alive && !!sl.buff('song'), t = this.s.time.now;
    if (stun || sl.fxOrbit) this.orbit(sl, sl.body, stun, -26, 20, 0.18);
    if (song) {                                                     // 跟著左右搖擺，頭上飄音符
      sl.fxDance = true; sl.gfx.angle = Math.sin(t / 130) * 14;
      if (t > (sl.fxNoteAt || 0)) { sl.fxNoteAt = t + NV.util.rand(700, 1300); this.note(sl.x + NV.util.rand(-14, 14), sl.y - 34, 0.6); }
    } else if (sl.fxDance) { sl.fxDance = false; sl.gfx.angle = 0; }
  },
  note(x, y, scale, dx = NV.util.rand(-24, 24), dy = -60) {
    const U = NV.util, n = this.clip('note', U.pick(['song', 'yellow', 'teal', 'violet']), x, y, { still: true, scale }).setFrame(U.randInt(0, 2)), k = { v: 0 }, w = U.rand(0, 6);
    this.s.tweens.add({ targets: k, v: 1, duration: 1300, onUpdate: () => n.active && n.setPosition(x + dx * k.v + Math.sin(k.v * 7 + w) * 9, y + dy * k.v).setAngle(Math.sin(k.v * 8 + w) * 16).setAlpha(Math.min(1, (1 - k.v) * 3)), onComplete: () => n.destroy() });
  },

  // ---------- 艾比可 ----------
  tail(m, sl) {
    const a = Math.atan2(sl.y - m.y, sl.x - m.x) * 180 / Math.PI, flip = sl.x < m.x, d = Math.hypot(sl.x - m.x, sl.y - m.y);
    this.clip('shrimptail', 'fry', m.x, m.y, { flip, angle: flip ? a - 180 : a, scale: NV.util.clamp(d / 172, 0.75, 1.7) });
    this.at(330, () => { this.clip('lash', 'fry', sl.x, sl.y, { flip }); this.quake(160, 0.002); if (sl.body.active) this.s.tweens.add({ targets: sl.gfx, x: flip ? -16 : 16, duration: 70, yoyo: true }); });
    return 330;
  },
  song(m) {
    for (let i = 0; i < 3; i++) this.at(i * 340, () => this.wave('soundwave', 'song', m.x, m.y + 10, 0.25, 2.1, 900));
    for (let i = 0; i < 10; i++) this.at(i * 110, () => { const a = i * 2.4; this.note(m.x + Math.cos(a) * 40, m.y - 20 + Math.sin(a) * 26, 1, Math.cos(a) * 130, Math.sin(a) * 60 - 50); });
  },
  // 畫筆刷顏料 → 畫框 → 分身跳出來
  painting(add) {
    const s = this.s, x = add.x, y = add.y, fx = x + 40, K = 0.72, box = add.sprite; add.fxPainted = true;
    box.setAlpha(0);
    this.clip('paint', 'gold', fx, y, { scale: K });
    const b = this.clip('brush', 'gold', fx, y, { depth: 2002 }), k = { v: 0 };
    s.tweens.add({ targets: k, v: 1, duration: 640, onUpdate: () => { if (!b.active) return; const q = Math.min(3.999, k.v * 4), i = Math.floor(q), d = i % 2 ? -1 : 1; b.setPosition(fx + (-72 + 144 * (q - i)) * d * K, y + (-50 + i * 33) * K); }, onComplete: () => NV.fx.tween(b, { alpha: 0, y: b.y - 30, duration: 220 }) });
    this.at(620, () => {
      const f = this.clip('frame', 'gold', fx, y, { depth: y - 2 }), k0 = f.scale; f.setScale(k0 * 0.2);
      s.tweens.add({ targets: f, scale: k0, duration: 240, ease: 'Back.easeOut' });
      s.tweens.add({ targets: f, alpha: 0, delay: 1300, duration: 350, onComplete: () => f.destroy() });
    });
    this.at(900, () => {
      if (!box.active || add.dead) return;
      const q = { v: 0 }; box.setAlpha(1);
      s.tweens.add({ targets: q, v: 1, duration: 360, onUpdate: () => box.active && box.setPosition(fx + (x - 24 - fx) * q.v, y - 46 * 4 * q.v * (1 - q.v)).setScale(0.4 + 0.6 * q.v), onComplete: () => { add.x = x - 24; this.clip('dust', 'dust', add.x, y + 14, { scale: 0.6, depth: y - 1 }); } });
    });
  },
  tear(m) { this.at(this.s.fxDelay || 0, () => this.clip('papertear', 'gold', m.x, m.y)); },

  // ---------- 千松雷 ----------
  clank(m) {                                                        // 打在殼上：叩
    const t = this.s.time.now; if (t < (m.fxClankAt || 0)) return;
    m.fxClankAt = t + 420;
    const a = NV.util.rand(2.2, 4.1), x = m.x + Math.cos(a) * m.r * 1.1, y = m.y + Math.sin(a) * m.r;
    this.clip('glint', 'silver', x, y, { scale: 0.9 }); this.s.floatText(x - 10, y - 8, '叩', '#e6f4ff', 15);
  },
  roar(m) {
    this.clip('impact', 'snail', m.x - m.r * 0.8, m.y, { scale: 0.75 });
    for (let i = 0; i < 3; i++) this.at(60 + i * 170, () => this.wave('roarwave', 'snail', m.x - 14, m.y, 0.2, 2.5, 620, 0.62));
    this.quake(420, 0.003);
    return 260;
  },
  bombs(m, sl) {
    const x0 = m.x, y0 = m.y - 20, x1 = sl.x, y1 = sl.y + 4, b = this.clip('bomb', 'snail', x0, y0), k = { v: 0 };
    this.s.tweens.add({ targets: k, v: 1, duration: 520, onUpdate: () => b.active && b.setPosition(x0 + (x1 - x0) * k.v, y0 + (y1 - y0) * k.v - 130 * 4 * k.v * (1 - k.v)).setAngle(-400 * k.v), onComplete: () => { b.destroy(); this.clip('impact', 'fire', x1, y1, { scale: 0.6 }); this.clip('shellbreak', 'snail', x1, y1, { scale: 0.45 }); } });
    return 520;
  },

  // ---------- 皮卡卡 ----------
  judge(list) {
    list.forEach((sl, i) => {
      const x = sl.x, y = sl.y + 14; this.sigilFor('yellow', x, y, 0.32, 800);
      this.at(450 + i * 40, () => { this.clip('judge', 'yellow', x, y, { scale: 0.92 }); this.clip('crack', 'dust', x, y, { scale: 0.7, depth: 0.6 }); });
    });
    this.at(450, () => this.quake(200, 0.0025));
    return 480;
  },
  // 骰子掉下來彈兩下，停在點數。回傳多久後結果生效（只影響畫面）
  dice(m, n, wait = 0) {
    const s = this.s, x = m.x + 74, y = m.y + 66, U = NV.util;
    this.at(wait, () => {
      const d = this.clip('dice', 'violet', x - 60, y - 400, { still: true, depth: 2100 }), q = { h: 380, x: x - 70 }; let spin = 0, rest = false;
      const put = () => { if (d.active) d.setPosition(q.x, y - q.h).setFrame(rest ? n - 1 : 6 + (Math.floor(spin++ / 3) % 8)); };
      const hop = (h, ms, then) => s.tweens.add({ targets: q, h, x: q.x + 12, duration: ms, ease: 'Quad.easeOut', onUpdate: put, onComplete: () => s.tweens.add({ targets: q, h: 0, x: q.x + 12, duration: ms, ease: 'Quad.easeIn', onUpdate: put, onComplete: then }) });
      const land = (k) => this.clip('dust', 'dust', q.x, y + 34, { scale: k, depth: 2099 });
      put();
      s.tweens.add({ targets: q, h: 0, x: x - 48, duration: 360, ease: 'Quad.easeIn', onUpdate: put, onComplete: () => {
        land(1.1); this.quake(120, 0.002);
        hop(64, 150, () => { land(0.8); hop(22, 90, () => {
          land(0.6); rest = true; put();
          const c = [0, 0xff6a4a, 0x66e88c, 0xffe02e, 0xa070ff, 0xc0d0e4, 0xa070ff][n], g = NV.fx.img(d.x, d.y, 'glow', c, 2099).setScale(1);
          NV.fx.tween(g, { scale: 5, alpha: 0, duration: 700 });
          s.tweens.add({ targets: d, scale: d.scale * 1.2, duration: 120, yoyo: true });
          s.tweens.add({ targets: d, alpha: 0, y: d.y - 20, delay: 1700, duration: 350, onComplete: () => d.destroy() });
        }); });
      } });
    });
    return wait + 960;
  },
  diceResult(m, n, all, adds, ms) {
    const s = this.s, each = (gap, fn) => all.forEach((sl, i) => this.at(ms + i * gap, () => { if (sl.body.active && sl.alive) fn(sl); }));
    if (n === 1) each(25, (sl) => sl.body.add(this.clip('powerup', 'red', 0, 14)));
    if (n === 2) each(25, (sl) => sl.body.add(this.clip('healup', 'heal', 0, 16)));
    if (n === 3) { m.fxDizzyUntil = s.gt + 5; m.fxDizzyAt = s.time.now + ms; }
    if (n === 4) each(25, (sl) => sl.body.add(this.clip('badshield', 'violet', 0, -72, { scale: 0.62 })));
    if (n === 5) this.at(ms, () => { for (const [dx, dy, t] of [[-90, -60, 0], [-110, 70, 160]]) this.at(t, () => this.clip('graywind', 'silver', m.x + dx, m.y + dy, { scale: 1.15 })); });
    if (n === 6) adds.forEach((a) => {
      const box = a.sprite; box.setAlpha(0);
      this.at(ms, () => {
        this.sigilFor('violet', a.x, a.y + 14, 0.36, 1500); this.clip('poof', 'violet', a.x, a.y, { scale: 0.8, depth: 1990 });
        if (!box.active || a.dead) return;
        box.y = a.y + 22; s.tweens.add({ targets: box, y: a.y, alpha: 1, delay: 250, duration: 420, ease: 'Quad.easeOut' });
      });
    });
  },
  // 果實浮在頭上 → 咬一口 → 爆出金綠色的光
  fruit(m) {
    const s = this.s, x = m.x, y = m.y - m.r - 62, f = this.clip('ancfruit', 'fruit', x, y, { still: true, depth: 2100 }), k = f.scale;
    f.setScale(k * 0.2); s.tweens.add({ targets: f, scale: k, duration: 260, ease: 'Back.easeOut' });
    s.tweens.add({ targets: f, y: y + 8, duration: 280, yoyo: true });
    this.at(600, () => { if (!f.active) return; f.setFrame(1); this.clip('pop', 'fruit', x + 24, y, { scale: 0.7, depth: 2101 }); s.tweens.add({ targets: f, angle: 14, duration: 60, yoyo: true, repeat: 1 }); });
    this.at(950, () => { NV.fx.tween(f, { alpha: 0, scale: k * 0.4, y: m.y, duration: 160 }); });
    this.at(1080, () => { this.clip('impact', 'fruit', m.x, m.y, { scale: 1.3 }); this.clip('healup', 'heal', m.x, m.y + m.r, { scale: 1.6 }); });
    return 1200;
  },

  // ---------- 升級、轉職 ----------
  level(sl) {
    if (!this.on) return;
    if (NV.fx.use(3, 45)) sl.body.addAt(this.clip('levelup', 'gold', 0, 17), 0);
    else if (NV.fx.use(1, 90)) this.clip('pop', 'gold', sl.x, sl.y - 6, { scale: 0.7 });   // 很多人同時升級：簡化
  },
  job(sl) {
    if (!this.on) return;
    const pal = NV.FX_JOB_PAL[sl.job], j = NV.JOBS[sl.job], two = j.tier === 2, body = sl.body, s = this.s, Z = two ? 1.3 : 1;
    const icon = { sword: 0, bow: 1, staff: 2, dagger: 3 }[j.weapon], end = two ? 3000 : 2000, T = two ? 1750 : 1050;
    let beam;
    const front = (sp, on = sl.gfx) => { body.addAt(sp, body.getIndex(on) + 1); return sp; }, go = (ms, fn) => this.at(ms, () => { if (body.active) fn(); });
    this.prep([['sigil', pal], ['jobbeam', pal], ['emblem', pal]].concat(two ? [['helix', pal], ['impact', pal]] : []), () => {
      if (!body.active) return;
      this.sigilFor(pal, 0, 17, 0.42 * Z, end, body);
      go(150, () => { beam = front(this.clip('jobbeam', pal, 0, 18, { scale: 0.85 * Z })); beam.anims.timeScale = two ? 0.62 : 1; sl.act('buff'); });
      if (two) { go(500, () => front(this.clip('helix', pal, 0, 16, { scale: 0.95 }), beam && beam.active ? beam : sl.gfx)); go(T, () => { this.clip('impact', pal, sl.x, sl.y - 6, { depth: sl.y - 1 }); }); }
      go(T, () => {
        const e = this.clip('emblem', pal, 0, -50, { still: true }).setFrame(icon), k = e.scale * (two ? 1.1 : 0.85); body.add(e);
        e.setScale(k * 0.2); s.tweens.add({ targets: e, scale: k, y: -108, duration: 320, ease: 'Back.easeOut' });
        s.tweens.add({ targets: e, alpha: 0, y: -128, delay: end - T - 100, duration: 300, onComplete: () => e.destroy() });
        sl.act('jump');
      });
    });
  },
};
