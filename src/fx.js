// 泥村物語 原型：技能與普攻特效的「編排」部分（圖由 fx-paint.js 開場時畫好；少數小零件在 assets/fx/）
// 只管畫面：不碰任何數值。素材沒載到（直接開檔、無畫面模擬器）就整個不做事。
// 網址加 ?fx=0 可以關掉特效（直播卡頓時用）。
window.NV = window.NV || {};

// 普攻的顏色跟著職業，技能的顏色跟著招式
NV.FX_JOB_PAL = {
  guard: 'blue', knight: 'gold', warrior: 'red', archer: 'green', ranger: 'teal', hunter: 'orange',
  scholar: 'fire', wizard: 'violet', priest: 'holy', rogue: 'silver', assassin: 'crimson', ninja: 'indigo',
};
NV.FX_SKILL = {
  // pal 色盤；travel 出手到打中（毫秒）；step 連擊時每一下的間隔；self 集氣的光畫在自己身上
  shield: { pal: 'blue' },
  charge: { pal: 'gold', travel: 130, self: 1 },
  holyShield: { pal: 'gold' },
  whirl: { pal: 'red', travel: 230 },
  fearless: { pal: 'red', travel: 40, step: 190 },
  powerShot: { pal: 'green', travel: 140, self: 1 },
  volley: { pal: 'teal', travel: 160, step: 80 },
  arrowRain: { pal: 'teal' },
  weakShot: { pal: 'orange', travel: 130, self: 1 },
  mark: { pal: 'orange' },
  fireball: { pal: 'fire', travel: 280, self: 1 },
  thunder: { pal: 'yellow', travel: 50, self: 1 },
  blizzard: { pal: 'ice', travel: 260, self: 1 },
  heal: { pal: 'heal', travel: 120, self: 1 },
  holyLight: { pal: 'holy', travel: 200, self: 1 },
  twinBlade: { pal: 'silver', travel: 40 },
  bloodBlade: { pal: 'crimson', travel: 40, step: 120 },
  shadowBlade: { pal: 'crimson', travel: 260 },
  shuriken: { pal: 'silver', travel: 190, step: 80 },
  clone: { pal: 'indigo' },
};

NV.fx = {
  on: false,
  S: 1.25,      // 圖集解析度（1＝遊戲像素）
  load: 0,      // 目前畫面上的特效量（粗估），太多就先省掉普攻、再省掉次要特效

  preload(scene) {
    if (location.protocol === 'file:' || !window.SpriteFX || /[?&]fx=0\b/.test(location.search)) return;
    SpriteFX.preload(scene, 'assets/fx/');
  },
  create(scene) {
    if (!window.SpriteFX || !scene.textures.exists(SpriteFX.KEY)) return;
    this.scene = scene;
    this.load = 0;
    this.on = true;
    // 開場先把會用到的特效畫好，遊戲中就不會卡一下
    const need = {
      blue: ['shield', 'slash', 'pop'], gold: ['charge', 'dash', 'impact', 'crack', 'slash', 'barrier', 'arrow', 'pop'], red: ['whirl', 'pop', 'slash', 'cleave'],
      green: ['charge', 'arrow', 'impact', 'pop'], teal: ['arrow', 'pop'], orange: ['charge', 'arrow', 'impact', 'needle', 'pop', 'mark'],
      fire: ['charge', 'fireball', 'impact', 'flame', 'crack', 'pop'], yellow: ['charge', 'circle', 'beam', 'pop'], ice: ['charge', 'circle', 'blizzard', 'ice', 'iceblock', 'pop'],
      violet: ['pop'], heal: ['charge', 'healring', 'healup', 'pop'], holy: ['charge', 'circle', 'pillar', 'feathers', 'healup', 'pop'],
      silver: ['slash', 'needle', 'shuriken', 'streak', 'glint', 'pop'], crimson: ['needle', 'impact', 'pop'], indigo: ['needle', 'poof', 'pop'], shadow: ['poof'], dust: ['dust'],
    };
    for (const pal in need) for (const c of need[pal]) NV.fxPaint.bake(scene, c, pal, this.S);
  },

  // 佔用額度；超過上限回傳 false（這次不畫）
  use(cost, max) {
    if (this.load + cost > max) return false;
    this.load += cost;
    this.scene.time.delayedCall(600, () => { this.load -= cost; });
    return true;
  },

  // 對準動作的命中幀（毫秒）
  hitDelay(sl, act) {
    if (!sl.art) return 0;
    const a = SpriteKit.data.characters[NV.ART.name].animations[act];
    return a && a.hitFrame ? a.hitFrame / a.frameRate * 1000 : 0;
  },
  // 從放技能到打中要多久、連擊間隔（傷害數字、怪物倒下跟著延後，數值不受影響）
  impactMs(sl, key) {
    const k = NV.FX_SKILL[key];
    return this.on && k && k.travel ? this.hitDelay(sl, NV.art.skillAct(key)) + k.travel : 0;
  },
  stepMs(key) { return this.on && NV.FX_SKILL[key] ? NV.FX_SKILL[key].step || 0 : 0; },

  // ---------- 基本零件 ----------
  at(ms, fn) { if (ms > 0) this.scene.time.delayedCall(ms, fn); else fn(); },
  img(x, y, frame, color, depth = 2000) { return this.scene.add.image(x, y, SpriteFX.KEY, frame).setTint(color).setDepth(depth); },
  tween(target, config) { return this.scene.tweens.add({ targets: target, onComplete: () => target.destroy(), ...config }); },

  // 播一段畫好的特效，播完自己消失（循環的要自己 destroy）
  clip(name, pal, x, y, o = {}) {
    const c = NV.fxPaint.CLIPS[name], key = NV.fxPaint.bake(this.scene, name, pal, this.S), k = (o.scale ?? 1) / this.S;
    const sp = this.scene.add.sprite(x, y, key, 0).setOrigin(c.ox / c.w, c.oy / c.h).setScale((o.flip ? -k : k) * (o.sx ?? 1), k).setAngle(o.angle ?? 0).setDepth(o.depth ?? 2000);
    if (c.n > 1 && !o.still) sp.play(key);
    if (!c.loop && !o.keep) sp.once('animationcomplete', () => sp.destroy());
    if (NV.bossFx) NV.bossFx.track(key, sp);
    return sp;
  },
  // 循環特效當飛行物
  fly(name, pal, x0, y0, x1, y1, o = {}) {
    const sp = this.clip(name, pal, x0, y0, { ...o, angle: o.spin ? 0 : Math.atan2(y1 - y0, x1 - x0) * 180 / Math.PI });
    this.scene.tweens.add({ targets: sp, x: x1, y: y1, duration: o.duration ?? 170, ease: o.ease || 'Quad.easeIn', onComplete: () => { sp.destroy(); if (o.onHit) o.onHit(); } });
    return sp;
  },
  // 被打到的怪抖一下
  shake(m, px = 6) {
    if (!m || !m.sprite || !m.sprite.active || m.dead || (m.fxRunUntil || 0) > this.scene.time.now) return;
    const v = { k: 1 };
    this.scene.tweens.add({ targets: v, k: 0, duration: 260, onUpdate: () => { if (m.sprite.active) m.sprite.x = m.x + Math.sin(v.k * 30) * px * v.k; } });
  },
  // 本體衝出去再回來（只移動畫面，座標不變）。steps：[{ x, y, ms, hold, alpha, face, go }]
  move(sl, steps) {
    const g = sl.gfx, S = this.scene, face = g.scaleX < 0 ? -1 : 1;
    if (sl.fxMove) return;
    sl.fxMove = true;
    const next = (i) => {
      if (!g.active) return;
      if (i >= steps.length) { g.setPosition(0, 0).setAlpha(1); g.scaleX = Math.abs(g.scaleX) * face; sl.fxMove = false; return; }
      const p = steps[i];
      if (p.face) g.scaleX = Math.abs(g.scaleX) * p.face;
      if (p.go) p.go();
      S.tweens.add({ targets: g, x: p.x, y: p.y, alpha: p.alpha ?? 1, duration: p.ms, ease: p.ease || 'Quad.easeInOut', onComplete: () => this.at(p.hold || 0, () => next(i + 1)) });
    };
    next(0);
  },

  // ---------- 普攻（很常發生，所以小而淡） ----------
  attack(sl, m) {
    if (!this.on || !this.use(1, 30)) return;
    const weapon = NV.JOBS[sl.job].weapon, pal = NV.FX_JOB_PAL[sl.job], x = m.x, y = m.y - 6, flip = x < sl.x;
    const strike = (x0, y0) => {
      if (weapon === 'bow') this.fly('arrow', pal, x0, y0, x, y, { scale: 0.5, onHit: () => this.clip('pop', pal, x, y, { scale: 0.5 }) });
      else if (weapon === 'sword') this.clip('slash', pal, x, y, { flip, scale: 0.42 });
      else if (weapon === 'dagger') { this.clip('needle', pal, x, y, { angle: -35, scale: 0.4 }); this.at(80, () => this.clip('needle', pal, x, y, { angle: 35, flip: true, scale: 0.4 })); }
      else if (weapon === 'staff') {
        const o = this.img(x0, y0, 'glow', Phaser.Display.Color.HexStringToColor(NV.FX_PAL[pal].main).color).setScale(0.4), d = this.img(x0, y0, 'dot', 0xffffff, 2001).setScale(0.6);
        this.scene.tweens.add({ targets: [o, d], x, y, duration: 200, ease: 'Sine.easeIn', onComplete: () => { o.destroy(); d.destroy(); this.clip('pop', pal, x, y, { scale: 0.55 }); } });
      } else this.tween(this.img(x, y, 'spark', 0xf4e3c0).setScale(0.2), { scale: 0.5, alpha: 0, duration: 220 });
    };
    this.at(this.hitDelay(sl, 'attack'), () => strike(sl.x, sl.y - 14));
    if (sl.buff('clone')) this.at(this.hitDelay(sl, 'attack') + 90, () => strike(sl.x - 30, sl.y - 6));   // 分身也揮一下
  },

  // ---------- 技能：起手 → 出手 → 命中 → 餘波 ----------
  // hits＝這次打到的怪（連擊會重複）；extra＝{ target, allies, revived }
  skill(sl, key, hits, extra = {}) {
    if (!this.on || !NV.FX_SKILL[key] || !this.use(3, 90)) return;
    this.cast(sl, key, hits, extra, sl.x, sl.y);
    if (sl.buff('clone') && key !== 'clone') this.at(110, () => this.cast(sl, key, hits, extra, sl.x - 30, sl.y + 8, true));
  },

  cast(sl, key, hits, extra, x, y, isClone) {
    const S = this.scene, K = NV.FX_SKILL[key], pal = K.pal, T = this.hitDelay(sl, NV.art.skillAct(key));
    const Z = sl.battle && sl.battle.isBoss ? 1 : 0.82;           // 小怪戰縮小一點，才不會蓋住怪
    const ms = [...new Set(hits)].map((m) => ({ m, x: m.x, y: m.y, foot: m.y + m.r - 4 }));
    const t0 = ms[0] || (extra.target && { m: extra.target, x: extra.target.x, y: extra.target.y, foot: extra.target.y + extra.target.r - 4 });
    if (!t0 && !extra.revived) return;
    const flip = t0 ? t0.x < x : false, dir = flip ? -1 : 1, at = (t, fn) => this.at(t, fn);
    const clip = (n, px, py, o = {}) => this.clip(n, o.pal || pal, px, py, { ...o, scale: (o.scale ?? 1) * Z });
    const ground = { depth: 0.5 };
    const move = (steps) => { if (!isClone) this.move(sl, steps); };
    const magic = ['thunder', 'blizzard', 'holyLight'].includes(key);
    if (magic) clip('circle', x, y + 14, ground);
    if (K.self) clip('charge', x + dir * 6, y - (magic ? 40 : 12), { scale: 0.8, depth: 1990 });

    switch (key) {
      case 'shield': case 'holyShield': break;                      // 盾和盾形光暈由 aura() 顯示

      case 'charge': {
        const dx = t0.x - x - dir * 34, dy = t0.y - y;
        at(T, () => {
          const d = clip('dash', x + dir * 22, y - 6, { flip });
          S.tweens.add({ targets: d, x: t0.x - dir * 8, y: t0.y, duration: 130, ease: 'Quad.easeIn', onComplete: () => d.destroy() });
          move([{ x: dx, y: dy, ms: 130, ease: 'Quad.easeIn', hold: 260 }, { x: 0, y: 0, ms: 280 }]);
          for (let i = 0; i < 3; i++) at(i * 40, () => clip('dust', x + (t0.x - x) * (0.1 + i * 0.27), y + (t0.y - y) * (0.1 + i * 0.27) + 18, { pal: 'dust', depth: 1980 }));
        });
        at(T + 130, () => {
          clip('crack', t0.x, t0.foot, ground); clip('impact', t0.x, t0.y); this.shake(t0.m, 9);
          for (let i = 0; i < 3; i++) {                            // 暈眩：星星繞頭轉
            const st = this.img(t0.x, t0.y - 30, 'star', 0xffe680, 2005).setScale(0.2), o = { a: i * 2.1 };
            S.tweens.add({ targets: o, a: o.a + 11, duration: 1500, onUpdate: () => st.setPosition(t0.m.x + Math.cos(o.a) * 22, t0.m.y - 30 + Math.sin(o.a) * 7), onComplete: () => st.destroy() });
          }
        });
        break;
      }

      case 'whirl': {                                               // 自己衝進怪群轉圈，再回原位
        const cx = ms.reduce((a, t) => a + t.x, 0) / ms.length, cy = ms.reduce((a, t) => a + t.y, 0) / ms.length;
        const spin = []; for (let i = 0; i < 6; i++) spin.push({ x: cx - x, y: cy - y, ms: 65, face: i % 2 ? 1 : -1 });
        at(T, () => {
          clip('dust', x, y + 18, { pal: 'dust', depth: 1980 });
          move([{ x: cx - x, y: cy - y, ms: 150, ease: 'Quad.easeIn' }, ...spin, { x: 0, y: 0, ms: 260, face: dir }]);
        });
        at(T + 130, () => clip('whirl', cx, cy + 20));
        ms.forEach((t, i) => at(T + 230 + i * 60, () => { clip('pop', t.x, t.y); this.shake(t.m, 8); }));
        break;
      }

      case 'fearless':                                              // 三刀，一刀比一刀大（只有刀光，沒有爆炸和地裂）
        at(T - 60, () => move([{ x: t0.x - x - dir * 46, y: t0.y - y, ms: 100, hold: 520 }, { x: 0, y: 0, ms: 260 }]));
        hits.forEach((m, i) => at(T + 40 + i * 190, () => {
          clip('cleave', m.x, m.y, { flip: i % 2 ? !flip : flip, scale: 0.55 + i * 0.28 }); this.shake(m, 5 + i * 3);
        }));
        break;

      case 'powerShot':
        at(T, () => this.fly('arrow', pal, x + dir * 18, y - 12, t0.x, t0.y, { duration: 140, scale: 1.15 * Z }));
        at(T + 140, () => { clip('impact', t0.x, t0.y, { scale: 0.7 }); this.shake(t0.m, 7); });
        break;

      case 'volley':
        hits.forEach((m, i) => at(T + i * 80, () => this.fly('arrow', pal, x + dir * 14, y - 12, m.x, m.y + NV.util.rand(-6, 6), { duration: 160, scale: 0.7 * Z, onHit: () => { clip('pop', m.x, m.y, { scale: 0.7 }); this.shake(m, 4); } })));
        break;

      case 'arrowRain':                                             // 先往天上射，落下的部分在 rain()
        for (let i = -1; i <= 1; i++) at(T + (i + 1) * 60, () => this.fly('arrow', pal, x + i * 8, y - 20, x + i * 50, y - 260, { duration: 240, scale: 0.7 * Z }));
        break;

      case 'weakShot': {
        const c = this.img(t0.x, t0.y, 'ring', 0xff9a2a).setScale(1.1).setAlpha(0);
        this.tween(c, { alpha: 1, scale: 0.42, duration: Math.max(60, T), ease: 'Cubic.easeIn' });
        at(T, () => this.fly('arrow', pal, x + dir * 20, y - 12, t0.x, t0.y, { duration: 130, scale: 1.35 * Z }));
        at(T + 130, () => {
          clip('needle', t0.x + dir * 40, t0.y, { angle: Math.atan2(t0.y - y + 12, t0.x - x) * 180 / Math.PI, scale: 1.1 });
          clip('impact', t0.x, t0.y); this.shake(t0.m, 10);
        });
        break;
      }

      case 'mark': break;                                           // 印記掛在怪頭上，由 monster() 顯示

      case 'fireball':
        at(T, () => this.fly('fireball', pal, x + dir * 12, y - 24, t0.x, t0.y, { duration: 280, scale: 0.95 * Z, ease: 'Sine.easeIn' }));
        at(T + 280, () => {
          clip('crack', t0.x, t0.foot, ground); clip('impact', t0.x, t0.y, { scale: 1.1 });
          ms.forEach((t, i) => {                                    // 燒到旁邊的怪
            if (i) this.fly('fireball', pal, t0.x, t0.y, t.x, t.y, { duration: 130, scale: 0.45 * Z });
            at(i ? 130 : 60, () => { clip('flame', t.x, t.foot + 2, { depth: 1995 }); this.shake(t.m, 8); if (i) clip('pop', t.x, t.y); });
          });
        });
        break;

      case 'thunder': {                                             // 手上射出一道黃色雷光，貫穿一直線
        const x0 = x + dir * 22, y0 = y - 14, far = Math.max(...ms.map((t) => Math.hypot(t.x - x0, t.y - y0))) + 70;
        const ang = Math.atan2(ms.reduce((a, t) => a + t.y - y0, 0), ms.reduce((a, t) => a + t.x - x0, 0));
        at(T, () => clip('beam', x0, y0, { angle: ang * 180 / Math.PI, sx: far / 400 / Z }));
        ms.forEach((t, i) => at(T + 50 + i * 50, () => { clip('pop', t.x, t.y); this.shake(t.m, 9); }));
        break;
      }

      case 'blizzard': {
        const cx = ms.reduce((a, t) => a + t.x, 0) / ms.length, cy = ms.reduce((a, t) => a + t.foot, 0) / ms.length;
        at(T - 80, () => clip('blizzard', cx, cy, { flip, scale: 1.1 }));
        ms.forEach((t) => { t.m.fxIceAt = S.time.now + T + 420; });   // 冰塊等風雪掃到才出現
        ms.forEach((t, i) => at(T + 260 + i * 60, () => { clip('ice', t.x, t.foot + 4, { scale: 0.8, depth: 1995 + t.y / 1e4 }); this.shake(t.m, 5); }));
        break;
      }

      case 'heal':
        at(T, () => clip('healring', x, y + 14, { ...ground, scale: 1.05 }));
        (extra.allies || []).forEach((a) => at(T + 120, () => { if (a.body.active) clip('healup', a.x, a.y + 16, { depth: 1995 }); }));
        ms.forEach((t) => at(T + 160, () => { clip('pop', t.x, t.y, { scale: 0.8 }); this.shake(t.m, 3); }));
        break;

      case 'holyLight':
        if (extra.revived) {                                        // 光柱照著幽靈，羽毛飄落，站起來（光跟著他走）
          const g = extra.revived, on = [clip('pillar', g.x, g.y + 16, { depth: 1 }), clip('feathers', g.x, g.y + 16)];
          at(120, () => on.push(clip('healup', g.x, g.y + 16, { depth: 1995 })));
          S.tweens.add({ targets: { k: 0 }, k: 1, duration: 1900, onUpdate: () => on.forEach((p) => p.active && p.setPosition(g.x, g.y + 16)) });
        } else {
          ms.forEach((t, i) => at(T + i * 120, () => { clip('pillar', t.x, t.foot, { scale: ms.length > 1 ? 0.75 : 1, depth: 2000 + t.foot / 1000 }); at(200, () => this.shake(t.m, 5)); }));
          at(T, () => clip('healup', x, y + 16, { depth: 1995 }));
        }
        break;

      case 'twinBlade':                                             // 兩刀同時交叉
        at(T + 40, () => { [-45, 45].forEach((a, i) => clip('needle', t0.x, t0.y, { angle: a, flip: i === 1, scale: 0.8 })); this.shake(t0.m, 6); });
        at(T + 120, () => clip('pop', t0.x, t0.y, { scale: 0.7 }));
        break;

      case 'bloodBlade':                                            // 只在怪身上
        [-38, 42].forEach((a, i) => at(T + 40 + i * 120, () => { clip('needle', t0.x, t0.y, { angle: a, flip: i === 1 }); this.shake(t0.m, 7); }));
        at(T + 270, () => {
          clip('impact', t0.x, t0.y, { scale: 0.75 });
          for (let k = 0; k < 7; k++) {                            // 血花灑落
            const d = this.img(t0.x + NV.util.rand(-10, 10), t0.y - 6, 'drop', 0xe01848).setScale(NV.util.rand(0.2, 0.4)), dx = NV.util.rand(-60, 60);
            S.tweens.add({ targets: d, x: d.x + dx, duration: 480 });
            S.tweens.add({ targets: d, y: d.y - NV.util.rand(16, 36), duration: 170, ease: 'Quad.easeOut', onComplete: () => this.tween(d, { y: d.y + 80, alpha: 0, duration: 330, ease: 'Quad.easeIn' }) });
          }
        });
        break;

      case 'shadowBlade': {                                         // 化成黑影消失，從怪背後一刀刺穿
        const bx = t0.x + dir * 44, puff = (px, py) => clip('poof', px, py, { pal: 'shadow', scale: 0.75 });
        at(T - 40, () => {
          puff(x, y);
          move([{ x: 0, y: 0, ms: 60, alpha: 0 }, { x: bx - x, y: t0.y - y, ms: 100, alpha: 0 },
            { x: bx - x, y: t0.y - y, ms: 50, face: -dir, go: () => puff(bx, t0.y), hold: 330 }, { x: bx - x, y: t0.y - y, ms: 60, alpha: 0, go: () => puff(bx, t0.y) }, { x: 0, y: 0, ms: 40, alpha: 0 }, { x: 0, y: 0, ms: 80, face: dir }]);
        });
        at(T + 260, () => { clip('needle', t0.x, t0.y, { flip: !flip, scale: 1.2 }); this.shake(t0.m, 11); });
        at(T + 320, () => clip('impact', t0.x - dir * 14, t0.y, { scale: 0.7 }));
        break;
      }

      case 'shuriken':
        hits.forEach((m, i) => at(T + i * 80, () => {
          const x0 = x + dir * 10, y0 = y - 12, y1 = m.y + NV.util.rand(-6, 6), o = { duration: 190, ease: 'Sine.easeIn' };
          this.fly('streak', pal, x0, y0, m.x, y1, { ...o, scale: 0.8, depth: 1999 });
          this.fly('shuriken', pal, x0, y0, m.x, y1, { ...o, spin: true, scale: 0.8, onHit: () => { clip('glint', m.x, y1, { scale: 0.8 }); this.shake(m, 3); } });
        }));
        break;

      case 'clone': clip('poof', x - 30, y + 4); break;
    }
  },

  // 箭雨每一波：一半瞄準怪，其餘灑滿怪群周圍。回傳第一批箭落地要多久（毫秒）
  rain(sl, monsters) {
    if (!this.on || !monsters.length) return 0;
    const pal = 'teal', U = NV.util, r = sl.buff('arrowRain'), wait = r.until - this.scene.gt > NV.SKILL_FX.arrowRain.dur - 0.5 ? 620 : 0;   // 第一波等箭先射上天
    if (!this.use(4, 90)) return wait;
    const Z = sl.battle && sl.battle.isBoss ? 1 : 0.82, xs = monsters.map((m) => m.x), ys = monsters.map((m) => m.y);
    const drop = (t, x, y, m) => this.at(wait + t, () => this.fly('arrow', pal, x - 60, y - 250, x, y, { duration: 200, scale: 0.72 * Z, onHit: () => {
      if (m) { this.clip('pop', pal, x, y, { scale: 0.65 * Z }); this.shake(m, 4); }
      this.clip('dust', 'dust', x, y + 6, { scale: 0.55 * Z, depth: 1980 });
    } }));
    monsters.slice(0, 5).forEach((m, i) => { for (let k = 0; k < 2; k++) drop(i * 50 + k * 420, m.x + U.rand(-10, 10), m.y + U.rand(-4, 8), m); });
    for (let i = 0; i < 9; i++) drop(60 + i * 130, U.rand(Math.min(...xs) - 50, Math.max(...xs) + 50), U.rand(Math.min(...ys) - 24, Math.max(...ys) + 34));
    return wait + 200;
  },

  // 聖盾反擊：從盾形光暈射出金光
  counter(sl, m) {
    if (!this.on || !this.use(1, 60)) return;
    this.fly('arrow', 'gold', sl.x + (m.x < sl.x ? -30 : 30), sl.y - 6, m.x, m.y, { duration: 140, scale: 0.7, onHit: () => { this.clip('pop', 'gold', m.x, m.y, { scale: 0.6 }); this.shake(m, 4); } });
    if (sl.fxBarrier) this.blink(sl.fxBarrier, 1);
  },
  blink(sp, base) { sp.setAlpha(1).setTintFill(0xffffff); this.scene.time.delayedCall(70, () => { if (sp.active) sp.clearTint().setAlpha(base); }); },
  // 舉盾時被打：盾閃一下
  blocked(sl) { if (this.on && sl.fxShield && sl.fxShield.visible) this.blink(sl.fxShield, 0.6); },

  // 持續型 buff（舉盾、聖盾、分身），每幀由薯來姆呼叫
  aura(sl) {
    if (!this.on) return;
    const barrier = sl.alive && !!sl.buff('regen'), shield = sl.alive && !!sl.buff('shield'), clone = sl.alive && !!sl.buff('clone');
    if (barrier && !sl.fxBarrier) { sl.fxBarrier = this.clip('barrier', 'gold', 0, -4); sl.gfx.add(sl.fxBarrier); sl.fxBarrier.setVisible(false); }
    if (sl.fxBarrier && sl.fxBarrier.visible !== barrier) {
      sl.fxBarrier.setVisible(barrier).setAlpha(1);
      if (barrier) { const k = 0.95 / this.S; sl.fxBarrier.setScale(k * 0.2); this.scene.tweens.add({ targets: sl.fxBarrier, scale: k, duration: 280, ease: 'Back.easeOut' }); } else this.clip('pop', 'gold', sl.x, sl.y - 4, { scale: 0.9 });
    }
    if (shield && !sl.fxShield) { sl.fxShield = this.clip('shield', 'blue', 24, 0, { keep: true, scale: 0.62 }); sl.gfx.add(sl.fxShield); sl.fxShield.setVisible(false); }
    if (sl.fxShield && sl.fxShield.visible !== shield) {
      sl.fxShield.setVisible(shield).setAlpha(1);
      if (shield) { sl.fxShield.play(sl.fxShield.texture.key); this.scene.tweens.add({ targets: sl.fxShield, alpha: 0.6, delay: 500, duration: 300 }); }
    }
    if (sl.fxCloned && !clone) this.clip('poof', 'indigo', sl.x - 30, sl.y + 4, { scale: 0.7 });   // 分身散掉
    sl.fxCloned = clone;
  },

  // 掛在怪身上的東西（獵殺印記、冰塊），每幀由戰鬥呼叫
  monster(m) {
    if (!this.on || !m.sprite.active) return;
    if (m.marks && m.fxMarks !== m.marks) {
      if (!m.fxMark) { m.fxMark = this.clip('mark', 'orange', 0, -(m.art ? m.art.top : m.r) - 40, { still: true }); m.sprite.add(m.fxMark); }
      m.fxMarks = m.marks;
      const k = (m.isBoss ? 1.4 : 1) / this.S;
      m.fxMark.setFrame(Math.min(3, m.marks) - 1).setScale(k * 2.4);
      this.scene.tweens.add({ targets: m.fxMark, scale: k, duration: 220, ease: 'Back.easeOut' });
    }
    const ice = (m.iceUntil || 0) > this.scene.gt;
    if (ice && !m.fxIce && this.scene.time.now >= (m.fxIceAt || 0)) { m.fxIce = this.clip('iceblock', 'ice', 0, m.art ? -12 * m.r / 17 : 0, { scale: m.r / 17 }); m.sprite.add(m.fxIce); }
    if (!ice && m.fxIce) { m.fxIce.destroy(); m.fxIce = null; this.clip('pop', 'ice', m.x, m.y); }
  },
};
