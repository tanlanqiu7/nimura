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
    this.mode = data.mode === 'train' ? 'train' : 'hunt';   // hunt | train
    this.follow = null;          // 跟隨對象的 userId
    this.buffs = {};             // key -> { until, v }
    this.cds = {};               // 技能冷卻：key -> 可再施放的遊戲時間
    this.initPerks(data);        // 天賦、寶物、需求值（perks.js）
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
    this.baseColor = NV.SLIME_COLORS[U.hash(this.id) % NV.SLIME_COLORS.length];
    this.color = this.baseColor;
    this.buildSprite();
    if (this.skin >= 0) this.setSkin(this.skin, true);
    this.setState('spawn');
  }

  buildSprite() {
    const s = this.scene, U = NV.util;
    this.body = s.add.container(this.x, this.y).setDepth(this.y);
    // 手繪動畫（art.js）；素材沒載到就用色塊占位圖
    const useArt = !!(NV.art && NV.art.on);
    this.art = useArt ? new NV.art.Actor(s) : null;
    this.bodyG = s.add.graphics();
    this.deco = s.add.text(0, -20, '', U.textStyle(16)).setOrigin(0.5);
    this.gfx = s.add.container(0, 0, useArt ? [this.bodyG, this.art.sprite, this.deco] : [this.bodyG, this.deco]);
    // 忍者影分身：半透明的分身站在本體斜後方，動作（普攻衝刺、彈跳、轉向）每幀照抄本體。平常隱藏
    this.cloneG = s.add.graphics();
    this.cloneArt = useArt ? s.add.sprite(0, NV.ART.footY, SpriteKit.KEY, this.art.sprite.frame.name)
      .setOrigin(this.art.sprite.originX, this.art.sprite.originY).setScale(NV.ART.scale).setTint(0xb8a8ff) : null;
    this.cloneGfx = s.add.container(-30, 8, useArt ? [this.cloneG, this.cloneArt] : [this.cloneG]).setAlpha(0.5).setVisible(false);
    this.drawBody();
    this.body.add(this.cloneGfx);
    this.body.add(this.gfx);
    // 排行榜：前 3 名的名牌框、第一名的稱號
    this.frame = s.add.graphics();
    this.body.add(this.frame);
    this.label = s.add.text(0, -36, '', U.textStyle(15)).setOrigin(0.5, 1);
    this.body.add(this.label);
    this.titleText = s.add.text(0, -58, '', U.textStyle(15, '#ffe066')).setOrigin(0.5, 1);
    this.body.add(this.titleText);
    this.needIcon = s.add.text(-24, -26, '', U.textStyle(16)).setOrigin(0.5);
    this.body.add(this.needIcon);
    this.hpBar = s.add.graphics();
    this.body.add(this.hpBar);
    this.icon = s.add.text(22, -26, '', U.textStyle(18)).setOrigin(0.5);
    this.body.add(this.icon);
    this.updateLabel();
    // 占位圖靠彈跳表示走路；手繪版有自己的 move 動畫
    this.bounce = useArt ? { isPlaying: () => false, resume() {}, pause() {}, remove() {} } : s.tweens.add({
      targets: this.gfx, scaleY: 0.86, scaleX: 1.08, duration: 260,
      yoyo: true, repeat: -1, ease: 'Sine.easeInOut', paused: true,
    });
  }

  // 播一次性動作（attack / cast / heal / buff / hit / jump / death / revive）
  act(name) { if (this.art) this.art.play(name); }

  drawBody() {
    for (const g of [this.bodyG, this.cloneG]) {
      if (!g) continue;
      g.clear();
      g.fillStyle(0x000000, 0.18).fillEllipse(0, 14, this.art ? 52 : 38, 10);
      if (this.art) continue;
      g.fillStyle(this.color, 1).fillEllipse(0, 0, 40, 32);
      if (g === this.cloneG) g.lineStyle(2, 0xb8a8ff, 1).strokeEllipse(0, 0, 40, 32);
      g.fillStyle(0xffffff, 0.25).fillEllipse(-8, -8, 14, 8);
      g.fillStyle(0x2a1d12, 1).fillCircle(-7, -1, 3).fillCircle(7, -1, 3);
    }
  }

  // 影分身：buff 期間顯示分身，位置偏移、衝刺、縮放跟本體同步（傷害 ×2 在 battle.hit 算，分身本身不打、不會被打）
  updateClone() {
    if (!this.cloneGfx) return;
    const on = !!this.buff('clone') && this.alive;
    if (on && !this.cloneGfx.visible) this.scene.floatText(this.x - 30, this.y - 30, '分身！', '#c8b8ff', 14);
    this.cloneGfx.setVisible(on);
    if (!on) return;
    const g = this.gfx, dir = g.scaleX < 0 ? -1 : 1;
    this.cloneGfx.x = -30 * dir + g.x;
    this.cloneGfx.y = 8 + g.y;
    this.cloneGfx.setScale(g.scaleX, g.scaleY);
    if (this.cloneArt) this.cloneArt.setFrame(this.art.sprite.frame.name);
  }

  // 本體放技能時，分身也閃一下（表示一起放）
  cloneFlash() {
    if (!this.cloneGfx || !this.cloneGfx.visible) return;
    this.scene.tweens.add({ targets: this.cloneGfx, alpha: 0.85, duration: 120, yoyo: true, onComplete: () => this.cloneGfx.setAlpha(0.5) });
  }

  // 造型（扭蛋抽到的，跨場保留）。-1＝原本的樣子
  setSkin(i, quiet) {
    const sk = NV.GACHA.skins[i];
    this.skin = sk ? i : -1;
    this.color = sk ? sk.color : this.baseColor;
    this.deco.setText(sk ? sk.deco : '');
    // 手繪版：造型先用染色表示（之後換成泥球畫的 skin）
    if (this.art) sk ? this.art.sprite.setTint(sk.color) : this.art.sprite.clearTint();
    this.drawBody();
    if (!quiet) this.scene.floatText(this.x, this.y - 50, sk ? '換上 ' + sk.name : '換回原本的樣子', '#fff3b0');
  }

  updateLabel() {
    const j = NV.JOBS[this.job];
    this.label.setText((j.icon ? j.icon + ' ' : '') + 'Lv' + this.level + ' ' + this.name);
    this.drawFrame();
  }

  // 排行榜名次：title＝第一名稱號，rank＝三榜最好名次（1 金框、2 銀框、3 銅框）
  setRank(title, rank) {
    if (this.rankTitle === title && this.rank === rank) return;
    this.rankTitle = title; this.rank = rank;
    this.titleText.setText(title ? '「' + title + '」' : '');
    this.drawFrame();
  }

  drawFrame() {
    if (!this.frame) return;
    this.frame.clear();
    const c = { 1: 0xffd34a, 2: 0xd8e0e8, 3: 0xd08a4a }[this.rank];
    if (!c) return;
    const w = this.label.width + 14, h = this.label.height + 4;
    this.frame.fillStyle(0x2a1d12, 0.55).fillRoundedRect(-w / 2, -36 - h + 1, w, h, 8);
    this.frame.lineStyle(3, c, 1).strokeRoundedRect(-w / 2, -36 - h + 1, w, h, 8);
  }

  // ---------- 能力值 ----------
  get jobDef() { return NV.JOBS[this.job]; }
  // 這趟實際要去的區（路痴可能走錯）
  get huntZone() { return this.wrongZone && NV.ZONES[this.wrongZone - 1].unlocked ? this.wrongZone : this.zone; }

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
    // 天賦、寶物收藏、配戴的固定效果
    const pm = this.staticMods();
    st.maxHp *= 1 + pm.hp + pm.all;
    st.atk *= 1 + pm.atk + pm.all;
    st.def *= 1 + pm.def + pm.all;
    st.atkInterval /= Math.max(0.3, 1 + pm.spd + pm.all);   // 全能力＝攻擊、防禦、HP、攻速
    st.moveSpeed *= Math.max(0.3, 1 + pm.move);
    st.dodge += pm.dodge;
    st.crit += pm.crit;
    st.critDmg += pm.critDmg;
    st.expMul += pm.exp;
    st.goldMul = 1 + pm.gold;
    st.dropMul = 1 + pm.drop;
    st.potionMax = NV.CONFIG.potionSlots + pm.potion;
    // 被動技能
    this.job && this.skills.forEach((s) => {
      if (s.key === 'taunt') st.maxHp *= 1.15;
      if (s.key === 'agile') st.atkInterval /= 1.1;
      if (s.key === 'lethal') st.critDmg += 0.3;
      if (s.key === 'wise') st.expMul += 0.1;
      if (s.key === 'gale') { st.moveSpeed *= 1.2; st.dodge += 0.15; }
    });
    st.dodge = Math.min(C.maxDodge, st.dodge);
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

  // 手繪版的 ghost 動畫本身已半透明，整體只再淡一點
  get ghostAlpha() { return this.art ? 0.8 : 0.45; }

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
        const z = NV.ZONES[this.huntZone - 1];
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
      case 'toEvent': {
        // 倉庫小偷：全體回村防守
        const f = this.eventFight;
        this.path = this.exitPath();
        this.path.push({ x: f.x - 60 + U.rand(-60, 30), y: f.y + U.rand(-70, 70) });
        this.icon.setText('❗');
        break;
      }
      case 'ghost':
        this.timer = C.ghostWaitSec;
        this.body.setAlpha(this.ghostAlpha);
        this.act('death');
        this.icon.setText('👻');
        this.hpBar.clear();
        break;
      case 'ghostFloat': {
        const t = NV.BUILDING_DEFS.find((x) => x.key === 'temple');
        this.body.setAlpha(this.ghostAlpha);
        this.icon.setText('👻');
        this.path = this.exitPath();
        this.path.push({ x: t.x + U.rand(-70, 70), y: t.y + 45 + U.rand(5, 25) });
        break;
      }
      case 'reviving':
        this.timer = this.reviveTime();
        this.body.setAlpha(this.ghostAlpha);
        break;
    }
    if (['toZone', 'toVillage', 'toTraining', 'bossGather', 'toEvent'].includes(st)) this.path = this.viaStreets(this.path);
  }

  // 村裡的路段改沿著街道走（幽靈用飄的，不繞）
  viaStreets(path) {
    const S = NV.STREETS, v = NV.VILLAGE, out = [];
    const inside = (p) => p.x >= v.x - 5 && p.x <= v.x + v.w + 5 && p.y >= v.y && p.y <= v.y + v.h + 35;
    let a = this;
    for (const b of path) {
      if (inside(a) && inside(b)) {
        const ya = Math.min(a.y, S.south), yb = Math.min(b.y, S.south);
        if (Math.abs(ya - yb) > 45) {
          const cost = (x) => Math.abs(a.x - x) + Math.abs(b.x - x);
          const x = S.x.reduce((m, q) => (cost(q) < cost(m) ? q : m)) + (a.x - Math.floor(a.x) - 0.5) * 24;   // 稍微錯開，不要排成一條線
          out.push({ x, y: ya }, { x, y: yb });
        }
      }
      out.push(b);
      a = b;
    }
    return out;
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
    this.wrongZone = 0;
    if (this.mode !== 'train' && this.hasT('lost') && !this.wears(13) && Math.random() < 0.2) {
      const other = NV.ZONES.filter((z) => z.unlocked && z.id !== this.zone);
      if (other.length) {
        this.wrongZone = NV.util.pick(other).id;
        this.scene.floatText(this.x, this.y - 50, '走錯路了…', '#ffb0a0');
      }
    }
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
    const step = this.stats.moveSpeed * speedMul * this.moveMul() * dt;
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
    const moving = ['toZone', 'hunting', 'toVillage', 'toTraining', 'ghostFloat', 'bossGather', 'toEvent'].includes(this.state)
      || (this.state === 'fighting' && this.path.length > 0);
    if (moving && !this.bounce.isPlaying()) this.bounce.resume();
    if (!moving && this.bounce.isPlaying()) { this.bounce.pause(); this.gfx.setScale(1, 1); }

    switch (this.state) {
      case 'spawn':
        this.timer -= realDt;
        if (this.timer <= 0) this.goOut();
        break;
      case 'toZone':
        if (this.moveAlong(dt)) { this.enterZoneAt = this.scene.rt; this.setState('hunting'); }
        break;
      case 'hunting': {
        if (this.needsReturn()) { this.setState('toVillage'); break; }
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
        if (this.moveAlong(dt)) { this.villageVisit(); this.setState('resting'); }
        break;
      case 'resting': {
        this.hp = Math.min(this.stats.maxHp, this.hp + this.stats.maxHp * C.innHealPerSec * this.restMul() * realDt);
        if (this.hp >= this.stats.maxHp) this.goOut();
        break;
      }
      case 'toTraining':
        if (this.moveAlong(dt)) this.setState('training');
        break;
      case 'training': {
        // 掛機經驗＝正常打怪的 30～60%（訓練場等級），潛水者 +50%
        const tLv = Math.max(1, this.scene.village.level('training'));
        const mul = NV.BUILD_FX.training.exp[tLv] * (this.hasT('lurker') ? 1.5 : 1) * this.expMulNow();
        this.hp = Math.min(this.stats.maxHp, this.hp + this.stats.maxHp * 0.05 * dt);
        this.gainExp(C.expPerMin(this.level) / 60 * realDt * mul * this.scene.catchUpMul(this));
        break;
      }
      case 'bossGather':
        if (this.moveAlong(dt)) {
          this.setState('bossWait');
          this.scene.boss && this.scene.boss.arrive(this);
        }
        break;
      case 'toEvent':
        if (this.moveAlong(dt)) {
          const f = this.eventFight;
          this.eventFight = null;
          if (f && !f.done) f.addSlime(this); else this.goOut();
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

    this.updateNeeds(realDt);
    this.body.setPosition(this.x, this.y).setDepth(this.state === 'ghostFloat' ? 2000 : this.y);
    if (this.art) this.art.update(!this.alive ? 'ghost' : (moving && this.path.length ? 'move' : 'idle'), realDt);
    this.updateClone();
    if (NV.fx) NV.fx.aura(this);
    if (NV.bossFx) NV.bossFx.slime(this);
    if (this.state === 'fighting') this.drawHp();
  }

  revive(ratio) {
    this.hp = this.stats.maxHp * ratio;
    this.state = 'idle';   // 先脫離幽靈狀態，goOut 才會動
    this.body.setAlpha(1);
    this.act('revive');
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
    if (dmg > 0) this.act('hit');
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
      // 紅寶石護符：每趟出門 25% 原地復活一次
      if (this.wears(1) && !this.rubyUsed && Math.random() < 0.25) {
        this.rubyUsed = true;
        this.hp = this.stats.maxHp * 0.5;
        this.scene.floatText(this.x, this.y - 50, '紅寶石護符！', '#ff8a9a', 20);
        return dmg;
      }
      // 超級巧克力：原地用 30% 體力站起來，用一次就沒了
      if (this.choco) {
        this.choco = false;
        this.hp = this.stats.maxHp * NV.SPECIALS.find((x) => x.key === 'choco').revive;
        this.scene.floatText(this.x, this.y - 50, '🍫 超級巧克力！', '#e8b080', 20);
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
      if (this.wears(8)) { this.hp = this.stats.maxHp; this.setRbuff('record', 300); }
      this.updateLabel();
      this.act('jump');
      if (NV.bossFx) NV.bossFx.level(this);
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
      matGiven: this.matGiven, bossDmg: this.bossDmg,
      talents: this.talents, treasures: this.treasures, relic: this.relic, food: Math.round(this.food), mood: Math.round(this.mood),
      potions: this.potions, ticket: this.ticket, pity: this.pity, skin: this.skin, choco: this.choco, mode: this.sulk ? this.modeBeforeSulk : this.mode };
  }

  destroy() {
    this.leaveBattle();
    this.bounce.remove();
    this.body.destroy();
  }
};
