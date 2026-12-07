// 泥村物語 原型：薯來姆（觀眾角色）
window.NV = window.NV || {};

NV.Slime = class {
  constructor(scene, data) {
    const C = NV.CONFIG, U = NV.util;
    this.scene = scene;
    this.id = data.id;
    this.name = data.name;
    this.level = data.level || 1;
    this.exp = data.exp || 0;
    this.gold = data.gold || 0;
    this.kills = data.kills || 0;
    this.zone = data.zone || 1;
    this.mode = 'hunt';          // hunt | train
    this.stats = C.baseStats(this.level);
    this.hp = this.stats.maxHp;
    this.state = 'idle';
    this.path = [];
    this.timer = 0;
    this.attackTimer = U.rand(0, 1);
    this.battle = null;
    this.lastChat = scene.time.now;

    const b = NV.BUILDINGS.find((x) => x.key === 'temple');
    this.x = b.x + U.rand(-60, 60);
    this.y = b.y + b.h / 2 + U.rand(10, 30);
    this.color = NV.SLIME_COLORS[U.hash(this.id) % NV.SLIME_COLORS.length];
    this.buildSprite();
    this.setState('spawn');
  }

  buildSprite() {
    const s = this.scene, U = NV.util;
    this.body = s.add.container(this.x, this.y).setDepth(this.y);
    // 佔位圖：圓滾滾的泥巴薯
    const g = s.add.graphics();
    g.fillStyle(0x000000, 0.18).fillEllipse(0, 14, 38, 10);
    g.fillStyle(this.color, 1).fillEllipse(0, 0, 40, 32);
    g.fillStyle(0xffffff, 0.25).fillEllipse(-8, -8, 14, 8);
    g.fillStyle(0x2a1d12, 1).fillCircle(-7, -1, 3).fillCircle(7, -1, 3);
    this.gfx = s.add.container(0, 0, [g]);
    this.body.add(this.gfx);
    this.label = s.add.text(0, -36, '', U.textStyle(15)).setOrigin(0.5, 1);
    this.body.add(this.label);
    this.hpBar = s.add.graphics();
    this.body.add(this.hpBar);
    this.icon = s.add.text(22, -26, '', U.textStyle(18)).setOrigin(0.5);
    this.body.add(this.icon);
    this.updateLabel();
    this.bounce = s.tweens.add({
      targets: this.gfx, scaleY: 0.86, scaleX: 1.08, duration: 260,
      yoyo: true, repeat: -1, ease: 'Sine.easeInOut', paused: true,
    });
  }

  updateLabel() {
    this.label.setText('Lv' + this.level + ' ' + this.name);
  }

  get alive() { return !['ghost', 'ghostFloat', 'reviving'].includes(this.state); }

  // ---------- 狀態機 ----------
  setState(st) {
    const C = NV.CONFIG, U = NV.util;
    this.state = st;
    this.icon.setText('');
    this.body.setAlpha(1);
    switch (st) {
      case 'spawn':
        this.timer = 1.5;
        this.gfx.setScale(0.1);
        this.scene.tweens.add({ targets: this.gfx, scale: 1, duration: 500, ease: 'Back.easeOut' });
        break;
      case 'toZone': {
        const z = NV.ZONES[this.zone - 1];
        this.path = [{ x: z.gate.x, y: z.gate.y + U.rand(-20, 20) }, this.scene.huntPoint(this)];
        break;
      }
      case 'hunting': {
        this.path = [this.scene.huntPoint(this)];
        break;
      }
      case 'toVillage': {
        const z = NV.ZONES[this.zone - 1];
        const inn = NV.BUILDINGS.find((x) => x.key === 'inn');
        this.path = [{ x: z.gate.x, y: z.gate.y + U.rand(-20, 20) },
          { x: inn.x + U.rand(-50, 50), y: inn.y + inn.h / 2 + U.rand(8, 24) }];
        if (this.inVillage()) this.path.shift();
        break;
      }
      case 'resting':
        this.icon.setText('💤');
        break;
      case 'toTraining': {
        const t = NV.BUILDINGS.find((x) => x.key === 'training');
        this.path = [];
        if (!this.inVillage()) {
          const z = NV.ZONES[this.zone - 1];
          this.path.push({ x: z.gate.x, y: z.gate.y });
        }
        this.path.push({ x: t.x + U.rand(-80, 80), y: t.y + U.rand(-20, 25) });
        break;
      }
      case 'training':
        this.icon.setText('💪');
        break;
      case 'ghost':
        this.timer = C.ghostWaitSec;
        this.body.setAlpha(0.45);
        this.icon.setText('👻');
        this.hpBar.clear();
        break;
      case 'ghostFloat': {
        const t = NV.BUILDINGS.find((x) => x.key === 'temple');
        this.body.setAlpha(0.45);
        this.icon.setText('👻');
        this.path = [{ x: t.x + U.rand(-70, 70), y: t.y + t.h / 2 + U.rand(5, 25) }];
        break;
      }
      case 'reviving':
        this.timer = C.reviveSec;
        this.body.setAlpha(0.45);
        break;
    }
  }

  inVillage() {
    const v = NV.VILLAGE;
    return this.x >= v.x && this.x <= v.x + v.w && this.y >= v.y && this.y <= v.y + v.h;
  }

  goOut() {
    if (!this.alive) return;
    this.leaveBattle();
    this.setState(this.mode === 'train' ? 'toTraining' : 'toZone');
  }

  leaveBattle() {
    if (this.battle) this.battle.removeSlime(this);
    this.battle = null;
    this.hpBar.clear();
  }

  moveAlong(dt, speedMul = 1) {
    if (!this.path.length) return true;
    const p = this.path[0];
    const d = NV.util.dist(this, p);
    const step = this.stats.moveSpeed * speedMul * dt;
    if (d <= step) {
      this.x = p.x; this.y = p.y;
      this.path.shift();
    } else {
      this.x += (p.x - this.x) / d * step;
      this.y += (p.y - this.y) / d * step;
      this.gfx.scaleX = p.x < this.x ? -Math.abs(this.gfx.scaleX) : Math.abs(this.gfx.scaleX);
    }
    return this.path.length === 0;
  }

  update(dt) {
    const C = NV.CONFIG;
    const realDt = dt / C.gameSpeed;   // 計時類用實際秒數
    const moving = ['toZone', 'hunting', 'toVillage', 'toTraining', 'ghostFloat'].includes(this.state)
      || (this.state === 'fighting' && this.path.length > 0);
    if (moving && !this.bounce.isPlaying()) this.bounce.resume();
    if (!moving && this.bounce.isPlaying()) { this.bounce.pause(); this.gfx.setScale(1, 1); }

    switch (this.state) {
      case 'spawn':
        this.timer -= realDt;
        if (this.timer <= 0) this.goOut();
        break;
      case 'toZone':
        if (this.moveAlong(dt)) this.setState('hunting');
        break;
      case 'hunting': {
        // 路上看到附近有人在打就加入
        const near = this.scene.findBattleNear(this);
        if (near) { near.addSlime(this); break; }
        if (this.moveAlong(dt)) this.scene.startBattle(this);
        break;
      }
      case 'fighting':
        if (this.path.length) this.moveAlong(dt, 1.4);
        break;
      case 'toVillage':
        if (this.moveAlong(dt)) this.setState('resting');
        break;
      case 'resting':
        this.hp = Math.min(this.stats.maxHp, this.hp + this.stats.maxHp * C.innHealPerSec * realDt);
        if (this.hp >= this.stats.maxHp) this.goOut();
        break;
      case 'toTraining':
        if (this.moveAlong(dt)) this.setState('training');
        break;
      case 'training':
        this.hp = Math.min(this.stats.maxHp, this.hp + this.stats.maxHp * 0.05 * dt);
        this.gainExp(C.trainExpPerSec(this.level) * dt * this.scene.catchUpMul(this));
        break;
      case 'ghost':
        this.timer -= realDt;
        if (this.timer <= 0) this.setState('ghostFloat');
        break;
      case 'ghostFloat':
        if (this.moveAlong(dt, 0.8)) this.setState('reviving');
        break;
      case 'reviving':
        this.timer -= realDt;
        this.icon.setText(Math.ceil(this.timer) + '');
        if (this.timer <= 0) {
          this.hp = this.stats.maxHp;
          this.state = 'idle';   // 先脫離幽靈狀態，goOut 才會動
          this.body.setAlpha(1);
          this.scene.floatText(this.x, this.y - 40, '復活！', '#fff3b0');
          this.goOut();
        }
        break;
    }

    this.body.setPosition(this.x, this.y).setDepth(this.y);
    if (this.state === 'fighting') this.drawHp();
  }

  drawHp() {
    const r = NV.util.clamp(this.hp / this.stats.maxHp, 0, 1);
    this.hpBar.clear();
    this.hpBar.fillStyle(0x2a1d12, 0.8).fillRect(-20, 20, 40, 5);
    this.hpBar.fillStyle(r > 0.35 ? 0x6fd16f : 0xe05a4a, 1).fillRect(-19, 21, 38 * r, 3);
  }

  takeDamage(dmg) {
    this.hp -= dmg;
    if (this.hp <= 0) {
      this.hp = 0;
      this.leaveBattle();
      this.scene.floatText(this.x, this.y - 30, '倒下了…', '#c8c8ff');
      this.setState('ghost');
    }
  }

  gainExp(amount) {
    const C = NV.CONFIG;
    if (this.level >= C.maxLevel) return;
    this.exp += amount;
    let up = false;
    while (this.level < C.maxLevel && this.exp >= C.expToNext(this.level)) {
      this.exp -= C.expToNext(this.level);
      this.level++;
      up = true;
    }
    if (up) {
      const ratio = this.hp / this.stats.maxHp;
      this.stats = C.baseStats(this.level);
      this.hp = Math.max(ratio * this.stats.maxHp, this.hp);
      this.updateLabel();
      this.scene.floatText(this.x, this.y - 56, 'LEVEL UP!', '#ffe066', 22);
      this.scene.log(this.name + ' 升到 Lv' + this.level + '！');
    }
  }

  serialize() {
    return { id: this.id, name: this.name, level: this.level, exp: this.exp,
      gold: this.gold, kills: this.kills, zone: this.zone };
  }

  destroy() {
    this.leaveBattle();
    this.bounce.remove();
    this.body.destroy();
  }
};
