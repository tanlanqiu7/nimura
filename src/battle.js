// 泥村物語 原型：自動臨時組隊戰鬥（一群 1～4 隻怪，附近的薯來姆自動加入）
window.NV = window.NV || {};

NV.monsterStats = (lv, kind) => ({
  maxHp: Math.round((30 + 15 * (lv - 1)) * kind.hpMul),
  atk: (4 + 1.4 * (lv - 1)) * kind.atkMul,
  def: 1 + 0.8 * (lv - 1),
  atkInterval: 2.2,
  exp: 8 + 5 * (lv - 1),
  gold: 2 + lv,
});

NV.Battle = class {
  constructor(scene, zone, band, x, y, level) {
    const U = NV.util;
    this.scene = scene;
    this.zone = zone;
    this.band = band;
    this.x = x; this.y = y;
    this.level = level;
    this.slimes = [];
    this.contrib = new Map();
    this.monsters = [];
    this.done = false;
    const n = U.randInt(1, 2);   // 先 1～2 隻，有人加入再加怪
    for (let i = 0; i < n; i++) this.addMonster();
  }

  addMonster() {
    const U = NV.util, s = this.scene;
    const kind = this.band.monster;
    const lv = U.clamp(this.level + U.randInt(-1, 0), this.band.lv[0], this.band.lv[1]);
    const st = NV.monsterStats(lv, kind);
    const i = this.monsters.length;
    const m = {
      kind, lv, ...st, hp: st.maxHp,
      timer: U.rand(0.5, st.atkInterval),
      x: this.x + 50 + (i % 2) * 44, y: this.y - 30 + i * 22,
    };
    const g = s.add.graphics();
    g.fillStyle(0x000000, 0.18).fillEllipse(0, 14, 36, 10);
    g.fillStyle(kind.color, 1).fillCircle(0, 0, 17);
    g.lineStyle(3, 0x2a1d12, 1).strokeCircle(0, 0, 17);
    g.fillStyle(0x2a1d12, 1).fillCircle(-6, -2, 3).fillCircle(6, -2, 3);
    const label = s.add.text(0, -24, kind.name + ' Lv' + lv, NV.util.textStyle(13, '#ffd9c0')).setOrigin(0.5, 1);
    const bar = s.add.graphics();
    m.sprite = s.add.container(m.x, m.y, [g, label, bar]).setDepth(m.y).setScale(0.1);
    m.bar = bar;
    s.tweens.add({ targets: m.sprite, scale: 1, duration: 350, ease: 'Back.easeOut' });
    this.monsters.push(m);
    this.drawMonster(m);
  }

  drawMonster(m) {
    const r = Math.max(0, m.hp / m.maxHp);
    m.bar.clear();
    m.bar.fillStyle(0x2a1d12, 0.8).fillRect(-18, 20, 36, 5);
    m.bar.fillStyle(0xe8604a, 1).fillRect(-17, 21, 34 * r, 3);
  }

  get aliveMonsters() { return this.monsters.filter((m) => m.hp > 0); }

  get full() { return this.slimes.length >= NV.CONFIG.maxSlimesPerBattle; }

  addSlime(sl) {
    if (this.done || this.slimes.includes(sl)) return;
    this.slimes.push(sl);
    this.contrib.set(sl, this.contrib.get(sl) || 0);
    sl.battle = this;
    sl.state = 'fighting';
    const i = this.slimes.length - 1;
    sl.path = [{ x: this.x - 30 - (i % 2) * 42, y: this.y - 40 + Math.floor(i / 2) * 30 + (i % 2) * 14 }];
    // 參戰的人越多，怪越多或越強
    if (this.slimes.length > 1) {
      if (this.monsters.length < 4) this.addMonster();
      else this.aliveMonsters.forEach((m) => { m.maxHp *= 1.2; m.hp *= 1.2; });
    }
  }

  removeSlime(sl) {
    this.slimes = this.slimes.filter((x) => x !== sl);
  }

  update(dt) {
    if (this.done) return;
    const U = NV.util, s = this.scene;
    const ready = this.slimes.filter((sl) => sl.path.length === 0);

    // 薯來姆攻擊
    for (const sl of ready) {
      sl.attackTimer -= dt;
      if (sl.attackTimer > 0) continue;
      sl.attackTimer = sl.stats.atkInterval * U.rand(0.9, 1.1);
      const target = this.aliveMonsters[0];
      if (!target) break;
      const dmg = Math.max(1, Math.round(sl.stats.atk * U.rand(0.9, 1.1) - target.def * 0.5));
      target.hp -= dmg;
      this.contrib.set(sl, (this.contrib.get(sl) || 0) + dmg);
      s.tweens.add({ targets: sl.gfx, x: 10, duration: 80, yoyo: true });
      s.floatText(target.x, target.y - 20, dmg, '#ffffff', 16);
      this.drawMonster(target);
      if (target.hp <= 0) this.killMonster(target);
    }

    // 怪物攻擊（承傷也算貢獻）
    for (const m of this.aliveMonsters) {
      if (!ready.length) break;
      m.timer -= dt;
      if (m.timer > 0) continue;
      m.timer = m.atkInterval * U.rand(0.9, 1.1);
      const alive = ready.filter((x) => x.state === 'fighting');
      if (!alive.length) break;
      const t = U.pick(alive);
      const dmg = Math.max(1, Math.round(m.atk * U.rand(0.9, 1.1) - t.stats.def * 0.5));
      this.contrib.set(t, (this.contrib.get(t) || 0) + dmg);
      s.tweens.add({ targets: m.sprite, x: m.x - 12, duration: 90, yoyo: true });
      s.floatText(t.x, t.y - 20, dmg, '#ff8a7a', 15);
      t.takeDamage(dmg);
    }

    if (!this.aliveMonsters.length) this.finish(true);
    else if (!this.slimes.length) this.finish(false);
  }

  killMonster(m) {
    const s = this.scene, C = NV.CONFIG;
    s.tweens.add({ targets: m.sprite, alpha: 0, scale: 0.4, duration: 300, onComplete: () => m.sprite.destroy() });
    // 經驗按貢獻分，多人加成每人 +10%，上限 +30%
    const members = this.slimes.filter((x) => x.state === 'fighting');
    const bonus = 1 + Math.min(C.partyExpBonusMax, C.partyExpBonusPerPerson * (members.length - 1));
    const total = members.reduce((a, x) => a + (this.contrib.get(x) || 0), 0) || 1;
    for (const sl of members) {
      const share = members.length === 1 ? 1 : (this.contrib.get(sl) || 0) / total;
      sl.gainExp(m.exp * bonus * share * s.catchUpMul(sl));
      sl.gold += m.gold;
      sl.kills++;
    }
  }

  finish(won) {
    this.done = true;
    const C = NV.CONFIG;
    for (const sl of this.slimes) {
      sl.battle = null;
      sl.hpBar.clear();
      if (sl.state !== 'fighting') continue;
      if (sl.hp / sl.stats.maxHp < C.returnHpRatio) sl.setState('toVillage');
      else sl.setState(sl.mode === 'train' ? 'toTraining' : 'hunting');
    }
    this.slimes = [];
    for (const m of this.monsters) {
      if (m.hp > 0) this.scene.tweens.add({ targets: m.sprite, alpha: 0, duration: 600, onComplete: () => m.sprite.destroy() });
    }
  }
};
