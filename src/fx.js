// 泥村物語 原型：技能與普攻特效（零件在 assets/fx/，全部白色、用 tint 染成職業色）
// 只管畫面：不碰任何數值。素材沒載到（直接開檔、無畫面模擬器）就整個不做事。
// 網址加 ?fx=0 可以關掉特效（直播卡頓時用）。
window.NV = window.NV || {};

NV.FX_COLORS = {
  novice: 0xf4e3c0,
  guard: 0x8fc4ff, knight: 0xffd34a, warrior: 0xff5a3c,
  archer: 0xa8e85a, ranger: 0x3fe0b8, hunter: 0xff9a2a,
  scholar: 0xff8a3c, wizard: 0xb07aff, priest: 0xfff09a,
  rogue: 0xd8e4f0, assassin: 0xff3a6a, ninja: 0x6a7aff,
};

NV.fx = {
  on: false,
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

  later(ms, fn) { if (ms > 0) this.scene.time.delayedCall(ms, fn); else fn(); },

  img(x, y, frame, color, depth = 2000) {
    return this.scene.add.image(x, y, SpriteFX.KEY, frame).setTint(color).setDepth(depth);
  },
  tween(target, config) { this.scene.tweens.add({ targets: target, onComplete: () => target.destroy(), ...config }); },

  // ---------- 基本零件 ----------
  // 打中的小火花
  spark(x, y, color, size = 0.5, frame = 'spark') {
    const p = this.img(x, y, frame, color).setScale(size * 0.5).setAngle(NV.util.rand(-30, 30));
    this.tween(p, { scale: size * 1.2, alpha: 0, duration: 220, ease: 'Quad.easeOut' });
  },

  // 一道刀痕弧線。angle＝起始角度、sweep＝掃過角度
  arc(x, y, color, o = {}) {
    const s = o.scale ?? 1, dir = o.flip ? -1 : 1, from = o.angle ?? -70, sweep = o.sweep ?? 120;
    const a = this.img(x, y, o.frame || 'slash120', color).setScale(0.6 * s * dir, 0.6 * s).setAngle(from * dir).setAlpha(o.alpha ?? 1);
    this.scene.tweens.add({ targets: a, angle: (from + sweep) * dir, duration: o.duration ?? 180, ease: 'Cubic.easeOut' });
    this.tween(a, { alpha: 0, delay: (o.duration ?? 180) * 0.7, duration: 130 });
  },

  // 飛行物：從 (x0,y0) 飛到 (x1,y1)。kind：arrow（箭）、orb（光球）、star（手裡劍）
  shot(x0, y0, x1, y1, kind, color, o = {}) {
    const s = o.scale ?? 1, ang = Math.atan2(y1 - y0, x1 - x0) * 180 / Math.PI;
    const duration = o.duration ?? 160;
    const parts = [];
    if (kind === 'arrow') {
      // 深色底邊：淺色草地上才看得清楚
      parts.push(this.img(x0, y0, 'shard', 0x2a1d12).setDisplaySize(21 * s, 58 * s).setAngle(ang + 90).setAlpha(0.75).setDepth(1999));
      parts.push(this.img(x0, y0, 'shard', color).setDisplaySize(14 * s, 48 * s).setAngle(ang + 90));
      parts.push(this.img(x0, y0, 'shard', 0xffffff).setDisplaySize(5 * s, 30 * s).setAngle(ang + 90).setDepth(2001));
    } else if (kind === 'star') {
      const p = this.img(x0, y0, 'star', color).setScale(0.55 * s);
      this.scene.tweens.add({ targets: p, angle: 720, duration });
      parts.push(p);
    } else {
      parts.push(this.img(x0, y0, 'glow', color).setScale(0.42 * s));
      parts.push(this.img(x0, y0, 'dot', color).setScale(0.8 * s).setDepth(2001));
      parts.push(this.img(x0, y0, 'dot', 0xffffff).setScale(0.32 * s).setDepth(2002));
    }
    for (const p of parts) {
      this.scene.tweens.add({
        targets: p, x: x1, y: y1, duration, ease: 'Sine.easeIn',
        onComplete: () => { p.destroy(); if (p === parts[0] && o.onHit) o.onHit(); },
      });
    }
  },

  // 腳下／身上擴開的光環
  ring(x, y, color, o = {}) {
    const s = o.scale ?? 1, flat = o.flat ? 0.36 : 1;
    const r = this.img(x, y, 'ring', color).setScale(0.25 * s, 0.25 * s * flat);
    this.tween(r, { scaleX: s, scaleY: s * flat, alpha: 0, duration: o.duration ?? 420, ease: 'Cubic.easeOut' });
  },

  // ---------- 普攻（很常發生，所以小而淡） ----------
  attack(sl, m) {
    if (!this.on || !this.use(1, 30)) return;
    const color = NV.FX_COLORS[sl.job], weapon = NV.JOBS[sl.job].weapon;
    const x = m.x, y = m.y - 6, x0 = sl.x, y0 = sl.y - 14, flip = x < x0;
    this.later(this.hitDelay(sl, 'attack'), () => {
      if (weapon === 'bow') this.shot(x0, y0, x, y, 'arrow', color, { scale: 0.75, onHit: () => this.spark(x, y, color, 0.35) });
      else if (weapon === 'staff') this.shot(x0, y0, x, y, 'orb', color, { scale: 0.8, duration: 200, onHit: () => this.spark(x, y, color, 0.45) });
      else if (weapon === 'sword') this.arc(x, y, color, { flip, scale: 0.6, alpha: 0.85 });
      else if (weapon === 'dagger') {
        this.arc(x, y - 6, color, { flip, scale: 0.42, frame: 'slash70', angle: -50 });
        this.scene.time.delayedCall(80, () => this.arc(x, y + 6, color, { flip: !flip, scale: 0.42, frame: 'slash70', angle: -50 }));
      } else this.spark(x, y, color, 0.4);
    });
  },

  // ---------- 技能 ----------
  // hits＝這次技能打到的怪（可能重複）；extra＝{ target, allies, revived }
  skill(sl, key, hits, extra = {}) {
    if (!this.on || !this.use(3, 90)) return;
    const act = NV.art ? NV.art.skillAct(key) : 'cast';
    const color = NV.FX_COLORS[sl.job];
    const sx = sl.x, sy = sl.y;
    const pts = hits.map((m) => ({ x: m.x, y: m.y, r: m.r }));
    const targets = [...new Set(hits)].map((m) => ({ x: m.x, y: m.y, r: m.r }));
    const first = pts[0] || extra.target;
    const allies = (extra.allies || []).map((a) => ({ x: a.x, y: a.y }));
    const foot = (t) => t.y + t.r - 4;          // SpriteFX 用「目標腳底」當基準
    const flip = first ? first.x < sx : false;
    const S = this.scene;
    const step = (i, ms, fn) => S.time.delayedCall(i * ms, fn);

    this.later(this.hitDelay(sl, act), () => {
      switch (key) {
        case 'shield':
          this.ring(sx, sy, color, { scale: 0.8 });
          this.ring(sx, sy + 14, color, { scale: 0.7, flat: true });
          this.tween(this.img(sx, sy, 'glow', color).setScale(0.8), { scale: 1.2, alpha: 0, duration: 420 });
          break;
        case 'holyShield':
          SpriteFX.heal(S, sx, sy + 16, { color, scale: 0.8 });
          this.ring(sx, sy - 4, color, { scale: 1.1, duration: 600 });
          break;
        case 'charge':
          if (!first) break;
          for (let i = 1; i <= 4; i++) {
            const d = this.img(sx + (first.x - sx) * i / 5, sy + (first.y - sy) * i / 5 + 8, 'smoke' + (i % 3), 0xc8b49a, 1990).setScale(0.25).setAlpha(0.7);
            this.tween(d, { scale: 0.55, alpha: 0, delay: i * 25, duration: 340 });
          }
          SpriteFX.slash(S, first.x, foot(first), { color, flip, scale: 1.05 });
          this.ring(first.x, first.y, color, { scale: 0.8 });
          for (let i = -1; i <= 1; i++) {   // 暈眩星星
            const st = this.img(first.x + i * 16, first.y - first.r - 14, 'star', color).setScale(0.22);
            this.tween(st, { angle: 240, y: st.y - 10, alpha: 0, delay: 700, duration: 500 });
          }
          break;
        case 'whirl':
          this.arc(sx, sy, color, { frame: 'slash180', scale: 1.5, angle: -180, sweep: 360, duration: 320 });
          this.arc(sx, sy, 0xffffff, { frame: 'slash120', scale: 1.2, angle: 0, sweep: 360, duration: 320, alpha: 0.8 });
          targets.forEach((t) => this.arc(t.x, t.y, color, { flip, scale: 0.8 }));
          break;
        case 'fearless':
          pts.forEach((t, i) => step(i, 140, () => SpriteFX.slash(S, t.x, foot(t), { color, flip: i % 2 ? !flip : flip, scale: 0.75 + i * 0.25 })));
          break;
        case 'powerShot':
          if (first) this.shot(sx, sy - 14, first.x, first.y, 'arrow', color, { scale: 1.6, onHit: () => { this.spark(first.x, first.y, color, 1); this.ring(first.x, first.y, color, { scale: 0.55 }); } });
          break;
        case 'volley':
          pts.forEach((t, i) => step(i, 75, () => this.shot(sx, sy - 14, t.x, t.y + NV.util.rand(-8, 8), 'arrow', color, { onHit: () => this.spark(t.x, t.y, color, 0.45) })));
          break;
        case 'arrowRain':
          for (let i = -2; i <= 2; i++) step(i + 2, 40, () => this.shot(sx + i * 6, sy - 24, sx + i * 40, sy - 180, 'arrow', color, { duration: 260 }));
          break;
        case 'weakShot': {
          if (!first) break;
          const c = this.img(first.x, first.y, 'ring', color).setScale(0.9);
          this.tween(c, { scale: 0.3, duration: 200 });
          step(1, 180, () => this.shot(sx, sy - 14, first.x, first.y, 'arrow', color, { scale: 2, duration: 110, onHit: () => {
            this.spark(first.x, first.y, 0xffffff, 1.3, 'cross'); this.spark(first.x, first.y, color, 1.1);
          } }));
          break;
        }
        case 'mark': {
          const t = extra.target;
          if (!t) break;
          const c = this.img(t.x, t.y, 'ring', color).setScale(1.2);
          const x = this.img(t.x, t.y, 'cross', color).setScale(0.9);
          this.tween(c, { scale: 0.45, alpha: 0.2, duration: 550, ease: 'Cubic.easeOut' });
          this.tween(x, { scale: 0.4, angle: 90, alpha: 0.2, duration: 550, ease: 'Cubic.easeOut' });
          break;
        }
        case 'fireball':
          targets.forEach((t) => this.shot(sx, sy - 24, t.x, t.y, 'orb', color, { scale: 1.6, duration: 260, onHit: () => SpriteFX.explosion(S, t.x, foot(t), { color, scale: 0.6 }) }));
          break;
        case 'thunder':
          targets.forEach((t, i) => step(i, 90, () => SpriteFX.lightning(S, t.x, foot(t), { color, scale: 0.75 })));
          break;
        case 'blizzard':
          targets.forEach((t, i) => step(i, 110, () => SpriteFX.frost(S, t.x, foot(t), { scale: 0.85 })));
          if (targets.length) {   // 一片落雪，讓大招看得出來
            const cx = targets[0].x, cy = targets[0].y;
            for (let i = 0; i < 14; i++) {
              const f = this.img(cx + NV.util.rand(-110, 110), cy - NV.util.rand(60, 170), 'snowflake', i % 2 ? 0xffffff : 0x9fdcff).setScale(NV.util.rand(0.25, 0.5));
              this.tween(f, { x: f.x - 40, y: f.y + 120, angle: 180, alpha: 0, delay: i * 40, duration: 800 });
            }
          }
          break;
        case 'heal':
          allies.forEach((a) => SpriteFX.heal(S, a.x, a.y + 16, { scale: 0.75 }));
          targets.forEach((t) => this.spark(t.x, t.y, color, 0.6, 'plus'));
          break;
        case 'holyLight': {
          const spots = extra.revived ? [{ x: extra.revived.x, y: extra.revived.y + 16 }] : targets.map((t) => ({ x: t.x, y: foot(t) }));
          spots.forEach((p) => {
            const beam = this.img(p.x, p.y, 'glow', color).setOrigin(0.5, 0.95).setDisplaySize(90, 300).setAlpha(0);
            this.tween(beam, { alpha: 1, duration: 260, yoyo: true, hold: 180 });
            this.ring(p.x, p.y, color, { scale: 1, flat: true, duration: 700 });
          });
          if (extra.revived) SpriteFX.heal(S, spots[0].x, spots[0].y, { color });
          else SpriteFX.heal(S, sx, sy + 16, { color, scale: 0.75 });
          break;
        }
        case 'twinBlade':
          pts.forEach((t, i) => step(i, 110, () => this.arc(t.x, t.y, color, { flip: i % 2 ? !flip : flip, scale: 0.8 })));
          break;
        case 'bloodBlade':
          pts.forEach((t, i) => step(i, 100, () => {
            SpriteFX.slash(S, t.x, foot(t), { color, flip: i % 2 ? !flip : flip, scale: 0.75 });
            for (let k = 0; k < 4; k++) {
              const d = this.img(t.x + NV.util.rand(-14, 14), t.y, 'drop', color).setScale(NV.util.rand(0.2, 0.35));
              this.tween(d, { y: d.y + NV.util.rand(24, 44), alpha: 0, duration: 420, ease: 'Quad.easeIn' });
            }
          }));
          break;
        case 'shadowBlade':
          if (!first) break;
          this.arc(first.x, first.y, 0x3a1450, { frame: 'slash180', flip, scale: 1.5, angle: -110, sweep: 200, duration: 240 });
          this.arc(first.x, first.y, color, { frame: 'slash120', flip, scale: 1.25, angle: -100, sweep: 200, duration: 240 });
          this.spark(first.x, first.y, color, 1.4, 'cross');
          break;
        case 'shuriken':
          pts.forEach((t, i) => step(i, 70, () => this.shot(sx, sy - 14, t.x, t.y + NV.util.rand(-8, 8), 'star', color, { onHit: () => this.spark(t.x, t.y, color, 0.45) })));
          break;
        case 'clone':
          for (let i = 0; i < 5; i++) {
            const p = this.img(sx - 30 + NV.util.rand(-16, 16), sy + NV.util.rand(-18, 14), 'smoke' + (i % 3), color).setScale(0.3).setAlpha(0.85);
            this.tween(p, { scale: 0.7, alpha: 0, y: p.y - 18, duration: 520 });
          }
          break;
      }
    });
  },

  // 箭雨每秒一波
  rain(sl, monsters) {
    if (!this.on || !this.use(2, 90)) return;
    const color = NV.FX_COLORS[sl.job];
    monsters.slice(0, 4).forEach((m, i) => {
      for (let k = 0; k < 2; k++) {
        const x = m.x + NV.util.rand(-20, 20), y = m.y + NV.util.rand(-6, 12);
        this.scene.time.delayedCall(i * 60 + k * 180, () => this.shot(x - 36, y - 170, x, y, 'arrow', color,
          { duration: 220, onHit: () => this.spark(x, y, color, 0.3) }));
      }
    });
  },

  // 持續型 buff 的腳下光圈（舉盾、聖盾），每幀由薯來姆呼叫
  aura(sl) {
    if (!this.on) return;
    const color = sl.buff('regen') ? NV.FX_COLORS.knight : sl.buff('shield') ? NV.FX_COLORS.guard : null;
    if (color === null || !sl.alive) { if (sl.fxAura) sl.fxAura.setVisible(false); return; }
    if (!sl.fxAura) {
      sl.fxAura = this.scene.add.image(0, 12, SpriteFX.KEY, 'ring').setDisplaySize(68, 26);
      sl.body.addAt(sl.fxAura, 0);
    }
    sl.fxAura.setVisible(true).setTint(color).setAlpha(0.6 + 0.3 * Math.sin(this.scene.rt * 8));
  },
};
