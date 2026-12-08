// 泥村物語 原型：薯來姆（觀眾角色）
window.NV = window.NV || {};

NV.EQUIP_SLOTS = ['weapon', 'armor', 'hat', 'shoes'];
NV.EQUIP_NAMES = { weapon: '武器', armor: '衣服', hat: '帽子', shoes: '鞋子' };

NV.Slime = class {
  constructor(scene, data) {
    const U = NV.util;
    this.scene = scene;
    this.id = data.id;
    this.name = data.name;
    this.level = data.level || 1;
    this.exp = data.exp || 0;
    this.gold = data.gold || 0;
    this.kills = data.kills || 0;
    this.zone = data.zone || 1;
    this.job = data.job || 'novice';
    this.equip = Object.assign({ weapon: -1, armor: -1, hat: -1, shoes: -1 }, data.equip || {});
    this.matGiven = data.matGiven || 0;
    this.bossDmg = data.bossDmg || 0;
    if (this.zone > 1 && !NV.ZONES[this.zone - 1].unlocked) this.zone = 1;
    this.mode = 'hunt';          // hunt | train
    this.follow = null;          // 跟隨對象的 userId
    this.buffs = {};             // key -> { until, v }
    this.cds = {};               // 技能冷卻：key -> 可再施放的遊戲時間
    this.recalcStats();
    this.hp = this.stats.maxHp;
    this.shield = 0;
    this.state = 'idle';
    this.path = [];
    this.timer = 0;
    this.attackTimer = U.rand(0, 1);
    this.battle = null;
    this.lastChat = scene.rt;

    const b = NV.BUILDING_DEFS.find((x) => x.key === 'temple');
    this.x = b.x + U.rand(-60, 60);
    this.y = b.y + 45 + U.rand(10, 30);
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
    const j = NV.JOBS[this.job];
    this.label.setText((j.icon ? j.icon + ' ' : '') + 'Lv' + this.level + ' ' + this.name);
  }

  // ---------- 能力值 ----------
  get jobDef() { return NV.JOBS[this.job]; }

  // 目前可用的技能（1 轉職業的技能 + 2 轉職業的技能，依等級）
  get skills() {
    const j = NV.JOBS[this.job];
    const list = [];
    if (j.tier === 1) list.push(...NV.SKILLS[this.job]);
    if (j.tier === 2) list.push(...NV.SKILLS[j.base], ...NV.SKILLS[this.job]);
    return list.filter((s) => s.lv <= this.level);
  }

  has(key) { return this.skills.some((s) => s.key === key); }

  recalcStats() {
    const C = NV.CONFIG, E = C.equipStats;
    const b = C.baseStats(this.level);
    const j = NV.JOBS[this.job];
    const w = NV.WEAPONS[j.weapon];
    const tierLv = (i) => C.equipTiers[i];
    const st = {
      maxHp: b.maxHp * j.hp,
      atk: b.atk * j.atk * w.atk,
      def: b.def * j.def,
      atkInterval: b.atkInterval * w.spd,
      moveSpeed: b.moveSpeed,
      crit: C.baseCrit + (w.crit || 0),
      critDmg: C.baseCritDmg + (w.critDmg || 0),
      dodge: j.dodge || 0,
      expMul: 1,
    };
    if (this.equip.weapon >= 0) st.atk += E.weaponAtk(tierLv(this.equip.weapon)) * w.atk;
    if (this.equip.armor >= 0) st.maxHp += E.armorHp(tierLv(this.equip.armor)) * j.hp;
    if (this.equip.hat >= 0) st.def += E.hatDef(tierLv(this.equip.hat)) * j.def;
    if (this.equip.shoes >= 0) {
      st.moveSpeed *= 1 + E.shoesMove(this.equip.shoes);
      st.dodge += E.shoesDodge(this.equip.shoes);
    }
    if (w.defAdd) st.def *= 1 + w.defAdd;
    // 被動技能
    this.job && this.skills.forEach((s) => {
      if (s.key === 'taunt') st.maxHp *= 1.15;
      if (s.key === 'agile') st.atkInterval /= 1.1;
      if (s.key === 'lethal') st.critDmg += 0.3;
      if (s.key === 'wise') st.expMul += 0.1;
      if (s.key === 'gale') { st.moveSpeed *= 1.2; st.dodge += 0.15; }
    });
    st.crit = Math.min(C.maxCrit, st.crit);
    st.critDmg = Math.min(C.maxCritDmg, st.critDmg);
    const ratio = this.stats ? this.hp / this.stats.maxHp : 1;
    this.stats = st;
    if (this.hp !== undefined) this.hp = Math.min(st.maxHp, Math.max(1, ratio * st.maxHp));
  }

  buff(key) {
    const b = this.buffs[key];
    return b && b.until > this.scene.gt ? b : null;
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
        this.path = this.exitPath();
        if (this.scene.zoneAt(this) !== z.id) this.path.push({ x: z.gate.x, y: z.gate.y + U.rand(-20, 20) });
        this.path.push(this.scene.huntPoint(this));
        break;
      }
      case 'hunting': {
        this.path = [this.scene.huntPoint(this)];
        break;
      }
      case 'toVillage': {
        const inn = NV.BUILDING_DEFS.find((x) => x.key === 'inn');
        this.path = this.exitPath();
        this.path.push({ x: inn.x + U.rand(-50, 50), y: inn.y + 40 + U.rand(4, 20) });
        break;
      }
      case 'resting':
        this.icon.setText('💤');
        break;
      case 'toTraining': {
        const t = NV.BUILDING_DEFS.find((x) => x.key === 'training');
        this.path = this.exitPath();
        this.path.push({ x: t.x + U.rand(-80, 80), y: t.y + U.rand(-20, 25) });
        break;
      }
      case 'training':
        this.icon.setText('💪');
        break;
      case 'bossGather': {
        // 先回村補滿，再到頭目區集合
        const boss = this.scene.boss;
        const z = NV.ZONES[boss.def.zone - 1];
        this.path = this.exitPath();
        if (!this.inVillage()) this.path.push({ x: 960 + U.rand(-60, 60), y: 380 + U.rand(-30, 30) });
        this.path.push({ x: z.gate.x, y: z.gate.y + U.rand(-15, 15), heal: true });
        const a = z.arena;
        this.path.push({ x: a.x - 120 + U.rand(-60, 30), y: a.y + U.rand(-90, 90) });
        this.icon.setText('🚩');
        break;
      }
      case 'bossWait':
        this.icon.setText('🚩');
        break;
      case 'ghost':
        this.timer = C.ghostWaitSec;
        this.body.setAlpha(0.45);
        this.icon.setText('👻');
        this.hpBar.clear();
        break;
      case 'ghostFloat': {
        const t = NV.BUILDING_DEFS.find((x) => x.key === 'temple');
        this.body.setAlpha(0.45);
        this.icon.setText('👻');
        this.path = this.exitPath();
        this.path.push({ x: t.x + U.rand(-70, 70), y: t.y + 45 + U.rand(5, 25) });
        break;
      }
      case 'reviving':
        this.timer = C.reviveSec;
        this.body.setAlpha(0.45);
        break;
    }
  }

  // 在狩獵區時，先走回自己所在區域的村口
  exitPath() {
    const zid = this.scene.zoneAt(this);
    if (!zid) return [];
    const z = NV.ZONES[zid - 1];
    return [{ x: z.gate.x, y: z.gate.y + NV.util.rand(-20, 20) }];
  }

  inVillage() {
    const v = NV.VILLAGE;
    return this.x >= v.x && this.x <= v.x + v.w && this.y >= v.y && this.y <= v.y + v.h;
  }

  goOut() {
    if (!this.alive) return;
    this.leaveBattle();
    const boss = this.scene.boss;
    if (boss && boss.participants.has(this.id) && boss.phase !== 'done') { this.setState('bossGather'); return; }
    // 跟隨：跟著對方換區
    const f = this.follow && this.scene.slimes.get(this.follow);
    if (f && NV.ZONES[f.zone - 1].unlocked) this.zone = f.zone;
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
      if (p.heal) { this.hp = this.stats.maxHp; }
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
    const moving = ['toZone', 'hunting', 'toVillage', 'toTraining', 'ghostFloat', 'bossGather'].includes(this.state)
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
        // 路上看到附近有人在打就加入（有跟隨對象就優先加入對方那場）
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
      case 'resting': {
        const innLv = this.scene.village.level('inn');
        const mul = 1 + C.innHealPerLevel * Math.max(0, innLv - 1);
        this.hp = Math.min(this.stats.maxHp, this.hp + this.stats.maxHp * C.innHealPerSec * mul * realDt);
        if (this.hp >= this.stats.maxHp) this.goOut();
        break;
      }
      case 'toTraining':
        if (this.moveAlong(dt)) this.setState('training');
        break;
      case 'training': {
        const tLv = this.scene.village.level('training');
        const mul = (1 + C.trainingExpPerLevel * Math.max(0, tLv - 1)) * this.stats.expMul;
        this.hp = Math.min(this.stats.maxHp, this.hp + this.stats.maxHp * 0.05 * dt);
        this.gainExp(C.trainExpPerSec(this.level) * dt * mul * this.scene.catchUpMul(this));
        break;
      }
      case 'bossGather':
        if (this.moveAlong(dt)) {
          this.setState('bossWait');
          this.scene.boss && this.scene.boss.arrive(this);
        }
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
        if (this.timer <= 0) this.revive(1);
        break;
    }

    this.body.setPosition(this.x, this.y).setDepth(this.y);
    if (this.state === 'fighting') this.drawHp();
  }

  revive(ratio) {
    this.hp = this.stats.maxHp * ratio;
    this.state = 'idle';   // 先脫離幽靈狀態，goOut 才會動
    this.body.setAlpha(1);
    this.scene.floatText(this.x, this.y - 40, '復活！', '#fff3b0');
    this.goOut();
  }

  drawHp() {
    const r = NV.util.clamp(this.hp / this.stats.maxHp, 0, 1);
    this.hpBar.clear();
    this.hpBar.fillStyle(0x2a1d12, 0.8).fillRect(-20, 20, 40, 5);
    this.hpBar.fillStyle(r > 0.35 ? 0x6fd16f : 0xe05a4a, 1).fillRect(-19, 21, 38 * r, 3);
    if (this.shield > 0) this.hpBar.fillStyle(0xbfe6ff, 1).fillRect(-19, 18, 38 * Math.min(1, this.shield / this.stats.maxHp), 2);
  }

  // 受到傷害（已扣過防禦）。回傳實際扣的血量
  takeDamage(dmg) {
    if (this.buff('invuln')) return 0;
    if (this.shield > 0) {
      const a = Math.min(this.shield, dmg);
      this.shield -= a; dmg -= a;
    }
    this.hp -= dmg;
    if (this.hp <= 0) {
      // 不滅：致命傷留 1 點血、無敵 3 秒；一場戰鬥一次、冷卻 10 分鐘（實際時間）
      if (this.has('undying') && this.battle && !this.battle.undyingUsed.has(this)
          && (this.cds.undying || 0) <= this.scene.rt) {
        this.battle.undyingUsed.add(this);
        this.cds.undying = this.scene.rt + 600;
        this.hp = 1;
        this.buffs.invuln = { until: this.scene.gt + 3 };
        this.scene.floatText(this.x, this.y - 50, '不滅！', '#ffe066', 20);
        return dmg;
      }
      this.hp = 0;
      this.shield = 0;
      this.leaveBattle();
      this.buffs = {};
      this.scene.floatText(this.x, this.y - 30, '倒下了…', '#c8c8ff');
      this.setState('ghost');
    }
    return dmg;
  }

  heal(amount) {
    const before = this.hp;
    this.hp = Math.min(this.stats.maxHp, this.hp + amount);
    return this.hp - before;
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
      this.recalcStats();
      this.updateLabel();
      this.scene.floatText(this.x, this.y - 56, 'LEVEL UP!', '#ffe066', 22);
      this.scene.log(this.name + ' 升到 Lv' + this.level + '！');
    }
  }

  setLevel(lv) {
    this.level = NV.util.clamp(lv, 1, NV.CONFIG.maxLevel);
    this.exp = 0;
    this.recalcStats();
    this.hp = this.stats.maxHp;
    this.updateLabel();
  }

  serialize() {
    return { id: this.id, name: this.name, level: this.level, exp: this.exp,
      gold: this.gold, kills: this.kills, zone: this.zone, job: this.job, equip: this.equip,
      matGiven: this.matGiven, bossDmg: this.bossDmg };
  }

  destroy() {
    this.leaveBattle();
    this.bounce.remove();
    this.body.destroy();
  }
};
