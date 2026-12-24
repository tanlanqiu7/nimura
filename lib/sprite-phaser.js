// sprite-phaser.js — 在 Phaser 3 載入與播放 make_sprite.py 的輸出（atlas.json + atlas_N.png + anims.json）
//
//   preload() { SpriteKit.preload(this, 'assets/chars/'); }
//   create()  {
//     SpriteKit.createAnims(this);
//     const s = SpriteKit.add(this, 960, 800, '薯蝦咪');              // x, y＝腳底中心
//     s.setScale(0.5);  s.setFlipX(true);                             // 往左走
//     SpriteKit.play(s, 'attack', { onHit: () => 扣血與特效(), onDone: () => SpriteKit.play(s, 'idle') });
//   }
//
// 分層角色（make_rig.py 的輸出）：
//     SpriteKit.equip(s, '騎士盔');  SpriteKit.equip(s, '匕首_右');     // 穿上
//     SpriteKit.unequip(s, '騎士盔');  SpriteKit.unequip(s);             // 脫一件／全脫
//   裝備每一格自動跟著身體（位置、傾斜、翻轉、縮放、閃白、淡出）。整隻移除用 SpriteKit.remove(s)。
window.SpriteKit = {
  KEY: 'chars',
  preload(scene, base = '') {
    scene.load.multiatlas(this.KEY, base + 'atlas.json', base || './');
    scene.load.json(this.KEY + '-anims', base + 'anims.json');
  },
  // data 省略時讀 preload 載好的 anims.json
  createAnims(scene, data) {
    this.data = data || scene.cache.json.get(this.KEY + '-anims');
    for (const [name, c] of Object.entries(this.data.characters)) {
      for (const [act, a] of Object.entries(c.animations)) {
        const key = name + '/' + act;
        if (!scene.anims.exists(key)) {
          scene.anims.create({ key, frames: a.frames.map((frame) => ({ key: this.KEY, frame })), frameRate: a.frameRate, repeat: a.repeat });
        }
      }
    }
  },
  add(scene, x, y, name) {
    const c = this.data.characters[name];
    const s = scene.add.sprite(x, y, this.KEY, c.animations.idle.frames[0]).setOrigin(c.anchor[0], c.anchor[1]);
    s.charName = name;
    this.play(s, 'idle');
    return s;
  },
  has(sprite, act) { return !!this.data.characters[sprite.charName].animations[act]; },
  // onHit：播到命中幀時呼叫一次（傷害數字、特效放這裡）；onDone：不循環的動作播完
  // 中途換動作就取消舊的 onHit／onDone。沒有這個動作回傳 false。
  play(sprite, act, { onHit, onDone } = {}) {
    if (!this.has(sprite, act)) return false;
    const a = this.data.characters[sprite.charName].animations[act];
    const key = sprite.charName + '/' + act;
    if (sprite._kitOff) sprite._kitOff();
    let hit = false;
    const fire = () => { if (!hit && onHit) { hit = true; onHit(); } };
    const update = (anim, frame) => { if (anim.key === key && a.hitFrame !== undefined && frame.index - 1 >= a.hitFrame) fire(); };
    const done = (anim) => {
      if (anim.key !== key) return;
      off();
      if (a.hitFrame !== undefined) fire();   // 掉格時保底
      if (onDone) onDone();
    };
    const off = () => {
      sprite.off('animationstart', update); sprite.off('animationupdate', update); sprite.off('animationcomplete', done);
      sprite._kitOff = null;
    };
    sprite.on('animationstart', update); sprite.on('animationupdate', update); sprite.on('animationcomplete', done);
    sprite._kitOff = off;
    sprite.play(key);
    return true;
  },
  // ───── 分層裝備 ─────
  equip(sprite, name) {
    const it = this.data.items && this.data.items[name];
    if (!it) return false;
    this.unequip(sprite, name);
    const scene = sprite.scene;
    if (!sprite._gear) {
      sprite._gear = {};
      const sync = () => this.sync(sprite);
      scene.events.on('postupdate', sync);
      const off = () => { scene.events.off('postupdate', sync); this.unequip(sprite); };
      sprite.once('destroy', off);
    }
    const frame = it.follow === 'rigid' ? it.frame : `layer:${name}@${sprite.charName}/idle/00`;
    const img = scene.add.image(sprite.x, sprite.y, this.KEY, frame);
    const fx = scene.add.image(sprite.x, sprite.y, this.KEY, frame).setVisible(false);   // 閃白／發光色
    const origin = it.follow === 'rigid' ? it.origin : this.data.characters[sprite.charName].anchor;
    img.setOrigin(origin[0], origin[1]); fx.setOrigin(origin[0], origin[1]);
    sprite._gear[name] = { it, img, fx, origin };
    this.sync(sprite);
    return true;
  },
  unequip(sprite, name) {
    if (!sprite._gear) return;
    for (const n of name ? [name] : Object.keys(sprite._gear)) {
      const g = sprite._gear[n];
      if (g) { g.img.destroy(); g.fx.destroy(); delete sprite._gear[n]; }
    }
  },
  remove(sprite) { if (sprite._kitOff) sprite._kitOff(); sprite.destroy(); },
  sync(sprite) {
    const cur = sprite.anims && sprite.anims.currentAnim;
    if (!sprite._gear || !cur) return;
    const act = cur.key.slice(cur.key.lastIndexOf('/') + 1);
    const i = sprite.anims.currentFrame.index - 1;
    const c = this.data.characters[sprite.charName];
    if (!c.fx || !c.fx[act]) return;
    const f = c.fx[act][i];
    const mir = sprite.flipX ? -1 : 1;
    const mix = (col, k) => {   // 白 → col，比例 k（Phaser 的 tint 是相乘）
      const ch = (s) => Math.round(255 + (((col >> s) & 255) - 255) * k);
      return (ch(16) << 16) | (ch(8) << 8) | ch(0);
    };
    for (const [name, g] of Object.entries(sprite._gear)) {
      let x = sprite.x, y = sprite.y, angle = 0, frame = null;
      if (g.it.follow === 'rigid') {
        const [dx, dy, deg] = c.sockets[act][g.it.socket][i];
        let py = dy;
        if (g.it.below > 0) py = Math.min(py, -f.lift - g.it.below);   // 不掉到地面以下
        x += mir * dx * sprite.scaleX; y += py * sprite.scaleY; angle = mir * deg * g.it.rotate;
      } else {
        frame = `layer:${name}@${sprite.charName}/${act}/${String(i).padStart(2, '0')}`;
      }
      // 翻轉時原點的 x 也要鏡射
      const ox = sprite.flipX ? 1 - g.origin[0] : g.origin[0];
      for (const o of [g.img, g.fx]) {
        if (frame) o.setFrame(frame);
        o.setOrigin(ox, g.origin[1]).setPosition(x, y).setAngle(angle).setFlipX(sprite.flipX)
          .setScale(sprite.scaleX, sprite.scaleY).setDepth(sprite.depth + (g.it.z < 0 ? -0.001 : 0.001) * Math.max(1, Math.abs(g.it.z)));
      }
      const alpha = sprite.alpha * (g.it.follow === 'rigid' ? f.a : 1);
      g.img.setAlpha(alpha).setVisible(sprite.visible);
      g.img.setTint(g.it.follow === 'rigid' && !f.screen ? mix(f.tint, f.tintAmt) : 0xffffff);
      const glowAmt = f.flash > 0 ? f.flash : (f.screen ? f.tintAmt * 0.45 : 0);
      const show = g.it.follow === 'rigid' && glowAmt > 0.01 && sprite.visible;
      g.fx.setVisible(show);
      if (show) g.fx.setTintFill(f.flash > 0 ? f.flashColor : f.tint).setAlpha(alpha * glowAmt);
    }
  },
};
