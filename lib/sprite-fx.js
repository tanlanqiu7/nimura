// sprite-fx.js — 用 fx.png / fx.json 的白色零件組合技能特效（Phaser 3.60+）
//
//   preload() { SpriteFX.preload(this, 'assets/fx/'); }
//   SpriteFX.slash(this, x, y, { color: 0xffd34a, flip: false, scale: 1, depth: 2000 });
//   SpriteFX.explosion / heal / lightning / frost 用法相同。(x, y)＝目標的腳底中心。
//   物件與粒子播完會自己銷毀。
window.SpriteFX = {
  KEY: 'fx',
  preload(scene, base = '') { scene.load.atlas(this.KEY, base + 'fx.png', base + 'fx.json'); },

  _img(scene, x, y, frame, color, o) {
    return scene.add.image(x, y, this.KEY, frame).setTint(color).setDepth(o.depth ?? 2000);
  },
  _tween(scene, target, config) { scene.tweens.add({ targets: target, onComplete: () => target.destroy(), ...config }); },
  // 一次噴出一批粒子，播完銷毀
  _burst(scene, x, y, frame, count, o, config) {
    const e = scene.add.particles(x, y, this.KEY, { frame, emitting: false, ...config }).setDepth((o.depth ?? 2000) + 1);
    e.explode(count);
    scene.time.delayedCall(2000, () => e.destroy());
    return e;
  },

  slash(scene, x, y, o = {}) {
    const s = o.scale ?? 1, dir = o.flip ? -1 : 1, color = o.color ?? 0xffffff, cy = y - 45 * s;
    for (const [frame, c, k, delay] of [['slash180', color, 1.15, 0], ['slash120', 0xffffff, 1, 30]]) {
      const a = this._img(scene, x, cy, frame, c, o).setScale(0.55 * s * k * dir, 0.8 * s * k).setAngle(-70 * dir).setAlpha(0);
      scene.tweens.add({ targets: a, angle: 50 * dir, scaleX: 0.85 * s * k * dir, scaleY: 0.85 * s * k, delay, duration: 220, ease: 'Cubic.easeOut' });
      a.setAlpha(1);
      this._tween(scene, a, { alpha: 0, delay: delay + 150, duration: 170 });
    }
    this._burst(scene, x + 10 * dir * s, cy, 'spark', 8, o, { speed: { min: 80 * s, max: 240 * s }, scale: { start: 0.35 * s, end: 0 }, lifespan: 320, tint: color });
  },

  explosion(scene, x, y, o = {}) {
    const s = o.scale ?? 1, color = o.color ?? 0xff8a3c, cy = y - 35 * s;
    const flash = this._img(scene, x, cy, 'glow', 0xfff2c0, o).setScale(0.3 * s);
    this._tween(scene, flash, { scale: 1.7 * s, alpha: 0, duration: 260, ease: 'Quad.easeOut' });
    const ring = this._img(scene, x, cy, 'ring', color, o).setScale(0.2 * s);
    this._tween(scene, ring, { scale: 1.4 * s, alpha: 0, duration: 380, ease: 'Cubic.easeOut' });
    this._burst(scene, x, cy, ['smoke0', 'smoke1', 'smoke2'], 9, o, { speed: { min: 30 * s, max: 110 * s }, scale: { start: 0.35 * s, end: 0.8 * s }, alpha: { start: 0.75, end: 0 }, rotate: { min: 0, max: 360 }, lifespan: { min: 450, max: 700 }, tint: 0x8a7a70 });
    this._burst(scene, x, cy, 'dot', 18, o, { speed: { min: 120 * s, max: 320 * s }, gravityY: 420 * s, scale: { start: 0.28 * s, end: 0 }, lifespan: { min: 300, max: 600 }, tint: [color, 0xffd34a, 0xffffff] });
  },

  heal(scene, x, y, o = {}) {
    const s = o.scale ?? 1, color = o.color ?? 0x5fe08a;
    const ring = this._img(scene, x, y - 4, 'ring', color, o).setScale(0.3 * s, 0.1 * s);
    this._tween(scene, ring, { scaleX: 1.1 * s, scaleY: 0.38 * s, alpha: 0, duration: 700, ease: 'Quad.easeOut' });
    const halo = this._img(scene, x, y - 40 * s, 'glow', color, o).setScale(1.2 * s).setAlpha(0);
    this._tween(scene, halo, { alpha: 0.6, duration: 320, yoyo: true });
    for (let i = 0; i < 7; i++) {
      const p = this._img(scene, x + Phaser.Math.Between(-45, 45) * s, y - Phaser.Math.Between(5, 50) * s, i % 3 ? 'plus' : 'spark', i % 3 ? color : 0xffffff, o)
        .setScale(Phaser.Math.FloatBetween(0.3, 0.6) * s).setAlpha(0);
      this._tween(scene, p, { y: p.y - 60 * s, alpha: { from: 1, to: 0 }, delay: i * 80, duration: 620, ease: 'Sine.easeOut' });
    }
  },

  lightning(scene, x, y, o = {}) {
    const s = o.scale ?? 1, color = o.color ?? 0xffe45c, h = 260 * s;
    const strike = (i) => {
      for (const [c, w, a] of [[color, 1.5, 0.9], [0xffffff, 0.7, 1]]) {
        const b = this._img(scene, x, y, 'bolt' + i, c, o).setOrigin(0.5, 1).setDisplaySize(64 * w * s, h).setAlpha(a);
        this._tween(scene, b, { alpha: 0, duration: 130 });
      }
    };
    strike(0);
    scene.time.delayedCall(90, () => strike(1));
    scene.time.delayedCall(190, () => strike(2));
    const flash = this._img(scene, x, y - 20 * s, 'cross', 0xffffff, o).setScale(1.3 * s);
    this._tween(scene, flash, { scale: 0.3 * s, angle: 45, alpha: 0, duration: 380 });
    const crack = this._img(scene, x, y, 'crack', 0x5a4632, { depth: (o.depth ?? 2000) - 1900 }).setScale(0.9 * s, 0.34 * s);
    this._tween(scene, crack, { alpha: 0, delay: 500, duration: 500 });
    this._burst(scene, x, y - 10 * s, 'spark', 12, o, { speed: { min: 100 * s, max: 260 * s }, angle: { min: 190, max: 350 }, gravityY: 500 * s, scale: { start: 0.3 * s, end: 0 }, lifespan: 420, tint: color });
  },

  frost(scene, x, y, o = {}) {
    const s = o.scale ?? 1, color = o.color ?? 0x8fd8ff;
    const halo = this._img(scene, x, y - 30 * s, 'glow', color, o).setScale(0.6 * s);
    this._tween(scene, halo, { scale: 1.6 * s, alpha: 0, duration: 600 });
    for (let i = -3; i <= 3; i++) {   // 地面竄出的冰錐
      const h = (90 - Math.abs(i) * 16) * s;
      const c = this._img(scene, x + i * 17 * s, y + 4, 'shard', i % 2 ? 0xd8f4ff : color, o).setOrigin(0.5, 1).setAngle(i * 9).setDisplaySize(30 * s, h);
      const full = c.scaleY;
      c.scaleY = 0;
      scene.tweens.add({ targets: c, scaleY: full, delay: Math.abs(i) * 45, duration: 130, ease: 'Back.easeOut' });
      this._tween(scene, c, { alpha: 0, delay: 650, duration: 300 });
    }
    this._burst(scene, x, y - 45 * s, 'snowflake', 10, o, { speed: { min: 30 * s, max: 120 * s }, gravityY: 90 * s, rotate: { start: 0, end: 180 }, scale: { start: 0.45 * s, end: 0.15 * s }, alpha: { start: 1, end: 0 }, lifespan: { min: 600, max: 900 }, tint: [0xffffff, color] });
  },
};
