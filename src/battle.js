// 泥村物語 原型：自動臨時組隊戰鬥（一群 1～4 隻怪，附近的薯來姆自動加入）＋技能
window.NV = window.NV || {};

// fierce：菁英、怪物潮、頭目、小偷用原本較兇的等級加成
NV.monsterStats = (lv, kind, fierce) => ({
  maxHp: Math.round((30 + 15 * (lv - 1)) * kind.hpMul),
  atk: (4 + 1.4 * (lv - 1)) * kind.atkMul * (fierce ? NV.CONFIG.fierceAtkMul : NV.CONFIG.monsterAtkMul)(lv),
  def: 1 + 0.8 * (lv - 1),
  atkInterval: 2.2,
  exp: 8 + 5 * (lv - 1),
  gold: Math.max(1, Math.round(2 * lv * NV.CONFIG.monsterGoldMul(lv))),   // 每隻給 等級×2 金幣（±20%）× 倍率（模擬對回企劃收入）
});

// 技能數值（倍率是「攻擊力 ×」）。改這裡就能調平衡。
NV.SKILL_FX = {
  shield:     { dur: 5, reduce: 0.5 },                 // 舉盾：自身減傷
  charge:     { mul: 1.0, stun: 1.5 },                 // 衝鋒：衝向血最多的怪，暈眩；開場先放
  holyShield: { dur: 15, shield: 0.3, regen: 0.02, counter: 2.4 },  // 聖盾：護盾 30% 最大血、每秒回 2%，期間被打反擊 防禦×2.4（第六輪 3.6→2.4）
  whirl:      { mul: 1.2 },                            // 旋風斬：全體
  lastStand:  { max: 0.3 },                            // 背水
  fearless:   { mul: 1.3, step: 0.1, hits: 3 },        // 無畏斬
  powerShot:  { mul: 2.0 },                            // 揚弓
  volley:     { mul: 0.8, arrows: 5 },                 // 連矢
  quick:      { chance: 0.1, mul: 1.0 },               // 速擊
  arrowRain:  { dur: 6, mul: 0.45 },                    // 箭雨：每秒全體
  weakShot:   { mul: 4.5 },                            // 弱點射擊：必暴擊
  mark:       { per: 0.15, max: 3 },                    // 獵殺印記
  fireball:   { mul: 0.9, targets: 2 },                // 火球
  thunder:    { mul: 1.4, targets: 2 },                // 雷光
  resonance:  { chance: 0.2 },                         // 共鳴
  blizzard:   { mul: 1.2, freeze: 0.25, freezeSec: 3 },// 暴雪
  heal:       { healMul: 1.2, dmgMul: 0.3, soloDmg: 1.3 }, // 治癒
  aura:       { def: 0.2 },                            // 祝福光環（單刷加倍）
  holyLight:  { hp: 0.4, dmgMul: 1.5 },                             // 聖光
  twinBlade:  { mul: 0.8, hits: 2 },                   // 雙刃
  greed:      { chance: 0.25 },                        // 貪婪
  bloodBlade: { mul: 1.3, hits: 2 },                   // 血刃：必暴擊雙斬，每隻怪限一次
  ambush:     { mul: 1.3 },                            // 偷襲
  shadowBlade:{ mul: 4.0, below: 0.35 },               // 影刃
  shuriken:   { mul: 1.25, min: 2, max: 5 },            // 手裡劍
  clone:      { dur: 10 },                             // 影分身：期間傷害 ×2
};

NV.Battle = class {
  constructor(scene, zone, band, x, y, level) {
    const U = NV.util;
    this.scene = scene;
    this.zone = zone;
    this.band = band;
    this.x = x; this.y = y;
    this.level = level;
    this.slimes = [];
    this.stat = new Map();        // 薯來姆 -> { dmg, tank, heal }
    this.monsters = [];
    this.undyingUsed = new Set();
    this.done = false;
    if (band) {
      // 先 1～2 隻，有人加入再加怪；怪物潮的區域加倍
      const surge = scene.events && scene.events.zoneOf('surge') === zone.id;
      this.fierce = surge;
      const n = surge ? U.randInt(2, 4) : U.randInt(1, 2);
      for (let i = 0; i < n; i++) this.addMonster();
    }
  }

  // ---------- 怪物 ----------
  addMonster(opts = {}) {
    const U = NV.util, s = this.scene;
    const kind = opts.kind || this.band.monster;
    const lv = opts.lv || U.clamp(this.level + U.randInt(-1, 0), this.band.lv[0], this.band.lv[1]);
    const st = Object.assign(NV.monsterStats(lv, kind, this.fierce), opts.stats || {});
    if (this.band) st.gold = Math.max(1, Math.round(st.gold * (NV.CONFIG.zoneGoldMul[this.zone.id] || 1)));
    const i = this.monsters.length;
    const m = {
      kind, lv, ...st, hp: st.maxHp,
      timer: U.rand(0.5, st.atkInterval),
      x: opts.x || this.x + 50 + (i % 2) * 44, y: opts.y || this.y - 30 + (i % 4) * 22,
      marks: 0, hitBy: new Set(), dots: [], frozenUntil: 0, isBoss: !!opts.isBoss, r: opts.r || 17,
    };
    m.art = NV.mobArt ? NV.mobArt.actor(s, m) : null;               // 手繪動畫；沒有圖就畫圓形色塊
    const g = s.add.graphics();
    g.fillStyle(0x000000, 0.18).fillEllipse(0, m.r - 3, m.r * 2.1, m.r * 0.6);
    if (!m.art) {
      g.fillStyle(kind.color, 1).fillCircle(0, 0, m.r);
      g.lineStyle(3, 0x2a1d12, 1).strokeCircle(0, 0, m.r);
      g.fillStyle(0x2a1d12, 1).fillCircle(-m.r * 0.35, -2, 3).fillCircle(m.r * 0.35, -2, 3);
    }
    const label = s.add.text(0, m.art ? -m.art.top : -m.r - 7, (opts.label || kind.name) + ' Lv' + lv,
      NV.util.textStyle(m.isBoss ? 20 : 13, m.isBoss ? '#ffd27a' : '#ffd9c0')).setOrigin(0.5, 1);
    const bar = s.add.graphics();
    m.sprite = s.add.container(m.x, m.y, m.art ? [g, m.art.sprite, label, bar] : [g, label, bar]).setDepth(m.y).setScale(0.1);
    m.bar = bar;
    s.tweens.add({ targets: m.sprite, scale: 1, duration: 350, ease: 'Back.easeOut' });
    this.monsters.push(m);
    this.drawMonster(m);
    return m;
  }

  drawMonster(m) {
    if (m.isBoss) return;
    const r = Math.max(0, m.hp / m.maxHp);
    m.bar.clear();
    m.bar.fillStyle(0x2a1d12, 0.8).fillRect(-18, m.r + 3, 36, 5);
    m.bar.fillStyle(0xe8604a, 1).fillRect(-17, m.r + 4, 34 * r, 3);
  }

  get aliveMonsters() { return this.monsters.filter((m) => m.hp > 0); }

  get full() { return this.slimes.length >= (this.maxSlimes || NV.CONFIG.maxSlimesPerBattle); }

  get members() { return this.slimes.filter((x) => x.state === 'fighting'); }

  st(sl) {
    let o = this.stat.get(sl);
    if (!o) { o = { dmg: 0, tank: 0, heal: 0, buff: 0 }; this.stat.set(sl, o); }
    return o;
  }

  // 第五輪：補血權重 ×expHealWeight；buff（光環減傷、暈眩／冰凍擋下的傷害）也算貢獻
  contribOf(sl) {
    const o = this.st(sl), C = NV.CONFIG;
    return o.dmg + o.tank * (C.expTankWeight || 1) + o.heal * (C.expHealWeight || 1) + o.buff * (C.expBuffWeight || 1);
  }

  // 控場算 buff 貢獻：怪被定住期間少打的傷害（只算新增的秒數）
  creditStun(sl, m, until) {
    const now = this.scene.gt;
    const add = until - Math.max(now, m.frozenUntil || 0);
    if (add <= 0) return;
    this.st(sl).buff += m.atk * add / (m.atkInterval || 2);
  }

  addSlime(sl) {
    if (this.done || this.slimes.includes(sl)) return;
    this.slimes.push(sl);
    this.st(sl);
    sl.battle = this;
    sl.state = 'fighting';
    sl.icon.setText('');
    sl.path = [this.slotPos(this.slimes.length - 1)];
    if (sl.has('charge')) sl.cds.charge = 0;   // 衝鋒：開場先放
    this.onJoin(sl);
  }

  slotPos(i) {
    return { x: this.x - 30 - (i % 2) * 42, y: this.y - 40 + Math.floor(i / 2) * 30 + (i % 2) * 14 };
  }

  onJoin() {
    // 參戰的人越多，怪越多或越強
    if (this.slimes.length > 1) {
      if (this.monsters.length < 4) this.addMonster();
      else this.aliveMonsters.forEach((m) => { m.maxHp *= 1.2; m.hp *= 1.2; });
    }
  }

  removeSlime(sl) {
    this.slimes = this.slimes.filter((x) => x !== sl);
  }

  // ---------- 傷害計算 ----------
  effAtk(sl, m) {
    let a = sl.stats.atk * sl.dynAtk(this, m);
    if (sl.has('lastStand')) a *= 1 + NV.SKILL_FX.lastStand.max * (1 - sl.hp / sl.stats.maxHp);
    if (sl.buff('diceAtk')) a *= 1.3;
    return a;
  }

  atkInterval(sl) {
    let t = sl.stats.atkInterval;
    if (sl.buff('song')) t /= 0.7;
    return t / sl.atkSpdMul();
  }

  // 薯來姆打怪：mult＝攻擊倍率；opts.crit 強制暴擊；opts.skill 是否技能
  hit(sl, m, mult, opts = {}) {
    if (!m || m.hp <= 0) return 0;
    const U = NV.util, s = this.scene;
    if (opts.skill && this.fxHits) { s.fxDelay = this.fxBase + this.fxStep * this.fxHits.length; this.fxHits.push(m); }   // 給技能特效用
    // 命中（近視、濃霧）
    if (Math.random() > sl.hitChance()) { s.floatText(m.x, m.y - 20, 'Miss', '#c8c8c8', 14); return 0; }
    let dmg = this.effAtk(sl, m) * mult * U.rand(0.9, 1.1) - m.def * 0.5;
    const crit = opts.crit || Math.random() < sl.stats.crit;
    if (crit) dmg *= sl.stats.critDmg;
    if (m.marks) dmg *= 1 + NV.SKILL_FX.mark.per * m.marks;
    const first = !m.hitBy.has(sl);
    if (sl.has('ambush') && first) dmg *= NV.SKILL_FX.ambush.mul;
    if (sl.wears(19) && first) dmg *= 1.5;                         // 怪物課本
    if (opts.skill && sl.hasT('bookworm') && sl.line() === 'scholar') dmg *= 1.2;
    if (sl.buff('clone')) dmg *= 2;
    if (sl.wears(23)) {                                             // 豪賭領巾
      const r = Math.random();
      if (r < 0.10) { s.floatText(m.x, m.y - 20, '落空', '#c8c8c8', 14); return 0; }
      if (r < 0.25) dmg *= 2;
    }
    dmg = this.modifyMonsterDamage(m, dmg);
    dmg = Math.max(1, Math.round(dmg));
    if (m.golden) dmg = this.goldenHit(sl, m);
    m.hitBy.add(sl);
    m.hp -= dmg;
    this.st(sl).dmg += dmg;
    if (m.isBoss) sl.bossDmg += dmg;
    s.floatText(m.x + U.rand(-10, 10), m.y - 20, crit ? dmg + '!' : dmg, crit ? '#ffe066' : '#ffffff', crit ? 19 : 16);
    this.drawMonster(m);
    if (m.hp <= 0) this.killMonster(m, sl);
    else if (m.art) m.art.flinch();
    return dmg;
  }

  modifyMonsterDamage(m, dmg) { return dmg; }

  goldenHit() { return 1; }

  // 怪物打薯來姆
  hurt(sl, raw, m) {
    const U = NV.util, s = this.scene, FX = NV.SKILL_FX;
    if (sl.state !== 'fighting') return 0;
    if (Math.random() < sl.stats.dodge) { s.floatText(sl.x, sl.y - 24, '閃避', '#bfe6ff', 14); return 0; }
    if (sl.wears(22) && Math.random() < 0.1) { s.floatText(sl.x, sl.y - 24, '免疫', '#bfe6ff', 14); return 0; }
    let def = sl.stats.def * sl.dynDef();
    const aura = this.auraBonus(sl);
    if (aura) {
      // 光環擋下的傷害算給牧師當 buff 貢獻
      const priests = this.members.filter((x) => x.has('aura'));
      const saved = def * aura * 0.5 / priests.length;
      priests.forEach((p) => { this.st(p).buff += saved; });
      def *= 1 + aura;
    }
    let dmg = raw * U.rand(0.9, 1.1) - def * 0.5;
    if (sl.buff('shield')) { dmg *= 1 - FX.shield.reduce; if (NV.fx) NV.fx.blocked(sl); }
    if (sl.buff('diceHurt')) dmg *= 1.5;
    dmg *= sl.dynHurt();
    dmg = Math.max(1, Math.round(dmg));
    this.st(sl).tank += dmg;
    s.floatText(sl.x, sl.y - 20, dmg, '#ff8a7a', 15);
    sl.takeDamage(dmg);
    if (sl.state !== 'fighting') return dmg;
    sl.maybeDrink();
    if (m && m.hp > 0 && sl.wears(10) && Math.random() < 0.1) this.hit(sl, m, 1);   // 閃亮蝦殼反擊
    // 聖盾期間被打就反擊
    if (m && m.hp > 0 && sl.has('holyShield') && sl.buff('regen') && sl.state === 'fighting') {
      if (NV.fx) NV.fx.counter(sl, m);
      this.hitFlat(sl, m, sl.stats.def * FX.holyShield.counter);
    }
    return dmg;
  }

  // 固定傷害（反擊、持續傷害），不看暴擊
  hitFlat(sl, m, amount) {
    if (!m || m.hp <= 0) return;
    const dmg = Math.max(1, Math.round(this.modifyMonsterDamage(m, amount)));
    m.hp -= dmg;
    this.st(sl).dmg += dmg;
    if (m.isBoss) sl.bossDmg += dmg;
    this.scene.floatText(m.x, m.y - 20, dmg, '#c8ff9a', 14);
    this.drawMonster(m);
    if (m.hp <= 0) this.killMonster(m, sl);
  }

  auraBonus(sl) {
    const priests = this.members.filter((x) => x.has('aura'));
    if (!priests.length) return 0;
    const solo = this.members.length === 1;
    return NV.SKILL_FX.aura.def * (solo ? 2 : 1);
  }

  healSlime(src, t, amount) {
    const got = t.heal(amount);
    if (got > 0) {
      this.st(src).heal += got;
      this.scene.floatText(t.x, t.y - 30, '+' + Math.round(got), '#8af08a', 15);
    }
  }

  // ---------- 技能 ----------
  pickTarget() { return this.aliveMonsters[0]; }

  randomTargets(n) {
    const a = NV.util.shuffle(this.aliveMonsters.slice());
    return a.slice(0, n);
  }

  tryCast(sl) {
    const now = this.scene.gt;
    for (const sk of sl.skills) {
      if (sk.passive || (sl.cds[sk.key] || 0) > now) continue;
      if (!this.aliveMonsters.length) return;
      const target = this.pickTarget();
      if (!this.castFx(sl, sk.key, target)) continue;
      sl.cds[sk.key] = now + sk.cd;
      if (NV.art) sl.act(NV.art.skillAct(sk.key));
      if (sl.wears(16)) sl.buffs.lamp = { until: now + 5 };          // 雷火冥燈
      this.scene.floatText(sl.x, sl.y - 48, sk.name, '#ffd0ff', 15);
      if (sl.buff('clone') && sk.key !== 'clone') sl.cloneFlash();   // 影分身期間，分身跟著放技能（畫面）
      if (sl.has('resonance') && Math.random() < NV.SKILL_FX.resonance.chance) {
        this.castFx(sl, sk.key, this.pickTarget());
        this.scene.floatText(sl.x, sl.y - 64, '共鳴！', '#ffd0ff', 14);
      }
      return;   // 一次只放一個技能
    }
  }

  // 放技能＋特效：cast 期間記下打到哪些怪
  castFx(sl, key, target) {
    this.fxHits = []; this.fxRevived = null;
    this.fxBase = this.scene.fxDelay = NV.fx ? NV.fx.impactMs(sl, key) : 0;
    this.fxStep = NV.fx ? NV.fx.stepMs(key) : 0;                    // 傷害數字等特效打中才跳（只影響畫面）
    const ok = this.cast(sl, key);
    this.scene.fxDelay = 0;
    if (ok && NV.fx) NV.fx.skill(sl, key, this.fxHits, { target, allies: key === 'heal' ? this.members : null, revived: this.fxRevived });
    this.fxHits = null;
    return ok;
  }

  // 回傳 true 表示有放出去（條件不符就不進冷卻）
  cast(sl, key) {
    const FX = NV.SKILL_FX, U = NV.util, now = this.scene.gt;
    const t = this.pickTarget();
    const solo = this.members.length === 1;
    switch (key) {
      case 'shield':
        if (sl.hp / sl.stats.maxHp > 0.85) return false;
        sl.buffs.shield = { until: now + FX.shield.dur }; return true;
      case 'charge': {
        const m = this.aliveMonsters.reduce((a, b) => (b.hp > a.hp ? b : a));
        if (!NV.fx || !NV.fx.on) this.scene.tweens.add({ targets: sl.gfx, x: Math.max(0, m.x - sl.x - 20), duration: 120, yoyo: true });
        this.hit(sl, m, FX.charge.mul, { skill: 1 });
        if (m.hp > 0) { this.creditStun(sl, m, now + FX.charge.stun); m.frozenUntil = Math.max(m.frozenUntil, now + FX.charge.stun); }
        return true;
      }
      case 'holyShield':
        sl.shield = sl.stats.maxHp * FX.holyShield.shield;
        sl.buffs.regen = { until: now + FX.holyShield.dur, v: FX.holyShield.regen }; return true;
      case 'whirl': this.aliveMonsters.forEach((m) => this.hit(sl, m, FX.whirl.mul, { skill: 1 })); return true;
      case 'fearless':
        for (let i = 0; i < FX.fearless.hits; i++) this.hit(sl, this.pickTarget(), FX.fearless.mul * (1 + FX.fearless.step * i), { skill: 1 });
        return true;
      case 'powerShot': this.hit(sl, t, FX.powerShot.mul, { skill: 1 }); return true;
      case 'volley':
        for (let i = 0; i < FX.volley.arrows; i++) {
          const m = U.pick(this.aliveMonsters); if (!m) break;
          this.hit(sl, m, FX.volley.mul, { skill: 1 }); this.quickShot(sl);
        }
        return true;
      case 'arrowRain': sl.buffs.arrowRain = { until: now + FX.arrowRain.dur, next: now }; return true;
      case 'weakShot': this.hit(sl, t, FX.weakShot.mul, { crit: true, skill: 1 }); return true;
      case 'mark':
        if (t.marks >= FX.mark.max) return false;
        t.marks++; return true;
      case 'fireball': this.randomTargets(FX.fireball.targets).forEach((m) => this.hit(sl, m, FX.fireball.mul, { skill: 1 })); return true;
      case 'thunder': this.randomTargets(FX.thunder.targets).forEach((m) => this.hit(sl, m, FX.thunder.mul, { skill: 1 })); return true;
      case 'blizzard':
        this.aliveMonsters.forEach((m) => {
          this.hit(sl, m, FX.blizzard.mul, { skill: 1 });
          if (m.hp > 0 && Math.random() < FX.blizzard.freeze) { this.creditStun(sl, m, now + FX.blizzard.freezeSec); m.frozenUntil = m.iceUntil = now + FX.blizzard.freezeSec; }
        });
        return true;
      case 'heal': {
        const dm = FX.heal.dmgMul * (solo ? FX.heal.soloDmg : 1);
        this.aliveMonsters.forEach((m) => this.hit(sl, m, dm, { skill: 1 }));
        this.members.forEach((x) => this.healSlime(sl, x, sl.stats.atk * FX.heal.healMul));
        return true;
      }
      case 'holyLight': {
        const ghost = [...this.scene.slimes.values()].find((x) => x.state === 'ghost' && this.scene.zoneAt(x) === this.zone.id);
        if (ghost) {
          this.fxRevived = ghost;
          ghost.revive(FX.holyLight.hp);
          this.st(sl).heal += ghost.stats.maxHp * FX.holyLight.hp;
          this.scene.floatText(ghost.x, ghost.y - 60, '聖光！', '#fff3b0', 20);
          return true;
        }
        // 沒有幽靈可救：改成聖光灼燒全體怪物，順便補自己
        this.aliveMonsters.forEach((m) => this.hit(sl, m, FX.holyLight.dmgMul, { skill: 1 }));
        this.healSlime(sl, sl, sl.stats.maxHp * 0.2);
        return true;
      }
      case 'twinBlade': for (let i = 0; i < FX.twinBlade.hits; i++) this.hit(sl, this.pickTarget(), FX.twinBlade.mul, { skill: 1 }); return true;
      case 'bloodBlade': {
        const m = this.aliveMonsters.find((x) => !x.bladed || !x.bladed.has(sl));
        if (!m) return false;
        (m.bladed = m.bladed || new Set()).add(sl);
        for (let i = 0; i < FX.bloodBlade.hits; i++) this.hit(sl, m, FX.bloodBlade.mul, { crit: true, skill: 1 });
        return true;
      }
      case 'shadowBlade': {
        const m = this.aliveMonsters.find((x) => x.hp / x.maxHp < FX.shadowBlade.below);
        if (!m) return false;
        this.hit(sl, m, FX.shadowBlade.mul, { skill: 1 }); return true;
      }
      case 'shuriken': {
        const n = U.randInt(FX.shuriken.min, FX.shuriken.max);
        for (let i = 0; i < n; i++) this.hit(sl, U.pick(this.aliveMonsters), FX.shuriken.mul, { skill: 1 });
        return true;
      }
      case 'clone': sl.buffs.clone = { until: now + FX.clone.dur }; return true;
    }
    return false;
  }

  quickShot(sl) {
    if (sl.has('quick') && Math.random() < NV.SKILL_FX.quick.chance) {
      const m = NV.util.pick(this.aliveMonsters);
      if (m) this.hit(sl, m, NV.SKILL_FX.quick.mul);
    }
  }

  // 持續效果：毒、箭雨、回血
  tickEffects(dt) {
    const now = this.scene.gt;
    for (const m of this.aliveMonsters) {
      for (const d of m.dots) {
        if (d.until <= now) continue;
        d.acc += d.dps * dt;
        if (d.acc >= 1 && d.acc >= d.dps) { this.hitFlat(d.src, m, d.acc); d.acc = 0; }
      }
      m.dots = m.dots.filter((d) => d.until > now);
    }
    for (const sl of this.members) {
      const r = sl.buff('arrowRain');
      if (r && r.next <= now) {
        r.next = now + 1;
        this.scene.fxDelay = NV.fx ? NV.fx.rain(sl, this.aliveMonsters) : 0;
        this.aliveMonsters.forEach((m) => this.hit(sl, m, NV.SKILL_FX.arrowRain.mul, { skill: 1 }));
        this.scene.fxDelay = 0;
      }
      const g = sl.buff('regen');
      if (g) this.healSlime(sl, sl, sl.stats.maxHp * g.v * dt);
    }
  }

  // ---------- 主迴圈 ----------
  pickSlimeTarget(m, ready) {
    const taunt = ready.filter((x) => x.has('taunt'));
    return NV.util.pick(taunt.length ? taunt : ready);
  }

  update(dt) {
    if (this.done) return;
    const U = NV.util, s = this.scene, now = s.gt;
    const ready = this.slimes.filter((sl) => sl.path.length === 0 && sl.state === 'fighting' && !sl.buff('stun'));

    this.tickEffects(dt);

    // 薯來姆攻擊、放技能
    for (const sl of ready) {
      if (sl.state !== 'fighting') continue;
      this.tryCast(sl);
      sl.attackTimer -= dt;
      if (sl.attackTimer > 0) continue;
      sl.attackTimer = this.atkInterval(sl) * U.rand(0.9, 1.1);
      const target = this.pickTarget();
      if (!target) break;
      if (!sl.fxMove) s.tweens.add({ targets: sl.gfx, x: 10, duration: 80, yoyo: true });
      sl.act('attack');
      if (NV.fx) NV.fx.attack(sl, target);
      this.hit(sl, target, 1);
      this.quickShot(sl);
      if (sl.wears(14) && Math.random() < 0.1) {                    // 燈籠果
        if (!sl.buff('lantern')) sl.lanterns = 0;
        sl.lanterns = Math.min(6, sl.lanterns + 1);
        sl.buffs.lantern = { until: now + 15 };
      }
    }

    this.aliveMonsters.forEach((m) => { if (m.art) m.art.update(m.goal ? m.goal.x - m.x : null, ready.length && !m.passive ? m.timer : Infinity); });

    // 怪物攻擊（承傷也算貢獻）
    for (const m of this.aliveMonsters) {
      if (m.isBoss || m.passive) continue;
      const alive = ready.filter((x) => x.state === 'fighting');
      if (!alive.length) break;
      if (m.frozenUntil > now) continue;
      m.timer -= dt;
      // 有限追擊（第五輪）：怪在走路時不出手，攻擊計時照跑，走到就立刻打
      if (m.goal && this.walkMonster(m, dt)) continue;
      if (m.timer > 0) continue;
      let t = this.pickSlimeTarget(m, alive);
      // 追過去的怪：換目標（或追的那隻不在了）就走回原位，這一下走到再打
      if (m.chaseSl && t !== m.chaseSl && m.home) { m.chaseSl = null; m.goal = m.home; continue; }
      m.timer = m.atkInterval * U.rand(0.9, 1.1);
      if (this.kite(t)) { this.chase(m, t); continue; }
      if (!m.art) s.tweens.add({ targets: m.sprite, x: m.x - 12, duration: 90, yoyo: true });
      this.hurt(t, m.atk, m);
    }

    if (NV.fx && NV.fx.on) this.aliveMonsters.forEach((m) => NV.fx.monster(m));

    this.updateExtra(dt);

    if (!this.aliveMonsters.length) this.finish(true);
    else if (!this.slimes.length) this.finish(false);
  }

  updateExtra() {}

  // 這一段怪區的左右邊界（追擊不會超出）
  bandXRange() {
    const b = this.band, z = this.zone;
    if (!b) return [z.hunt.x, z.hunt.x + z.hunt.w];
    if (b.x) return b.x;
    const side = this.x >= z.gate.x ? 1 : -1;
    const a = z.gate.x + side * b.dist[0], c = z.gate.x + side * b.dist[1];
    return [Math.min(a, c), Math.max(a, c)];
  }

  // 脆皮後退時，打它的那隻怪往前追一小段（最多到該段區域邊界），這一下沒打到
  chase(m, sl) {
    const U = NV.util, z = this.zone, dest = sl.path[0] || sl;
    if (!m.home) m.home = { x: m.x, y: m.y };
    const [x0, x1] = this.bandXRange();
    const gx = U.clamp(dest.x + NV.CONFIG.chaseGap, x0 + 10, x1 - 10);
    const gy = U.clamp(dest.y, z.hunt.y + 10, z.hunt.y + z.hunt.h - 10);
    m.chaseSl = sl;
    m.goal = { x: gx, y: gy };
  }

  // 走向 m.goal；回傳 true＝還在走
  walkMonster(m, dt) {
    const dx = m.goal.x - m.x, dy = m.goal.y - m.y, d = Math.hypot(dx, dy);
    const step = NV.CONFIG.chaseSpeed * dt;
    if (d <= step) {
      m.x = m.goal.x; m.y = m.goal.y;
      if (m.goal === m.home) m.home = null;
      m.goal = null;
    } else { m.x += dx / d * step; m.y += dy / d * step; }
    m.sprite.x = m.x; m.sprite.y = m.y; m.sprite.setDepth(m.y);
    return !!m.goal;
  }

  // 遠程脆皮被小怪打到前自動後退躲開（只在一般小怪戰；菁英、小偷、頭目不能遛）。
  // 範圍：自己站位往後 kiteBack 像素的「後排」；已經在後排就只上下小移，不會越跑越遠。
  // 冷卻 kiteCdSec 秒，移動中不能攻擊、退完再停 kitePauseSec 秒（遛怪的代價）。回傳 true 表示這一下躲開了。
  kite(sl) {
    const C = NV.CONFIG, U = NV.util, now = this.scene.gt;
    if (!this.band || !C.kiteJobs.includes(sl.job) || sl.state !== 'fighting') return false;
    if ((sl.kiteCd || 0) > now) return false;
    sl.kiteCd = now + C.kiteCdSec * U.rand(0.9, 1.1);
    const i = this.slimes.indexOf(sl);
    const home = this.slotPos(i < 0 ? 0 : i);
    const back = home.x - C.kiteBack;
    const r = this.zone.hunt;
    let x, y;
    if (sl.x > back + 8) { x = back; y = sl.y + U.rand(-10, 10); }          // 還在站位 → 退到後排
    else {                                                                    // 已在後排 → 上下小移
      x = back;
      y = sl.y + (sl.y > home.y ? -1 : 1) * U.rand(C.kiteSide * 0.5, C.kiteSide);
    }
    y = U.clamp(y, home.y - C.kiteSide, home.y + C.kiteSide);
    x = U.clamp(x, r.x + 10, r.x + r.w - 10);
    y = U.clamp(y, r.y + 10, r.y + r.h - 10);
    sl.path = [{ x, y }];
    sl.attackTimer = Math.max(sl.attackTimer || 0, 0) + C.kitePauseSec;
    this.scene.floatText(sl.x, sl.y - 24, '後退', '#bfe6ff', 13);
    return true;
  }

  expShare(sl, members) {
    if (members.length === 1) return 1;
    const total = members.reduce((a, x) => a + this.contribOf(x), 0) || 1;
    const eq = NV.CONFIG.expShareEqual || 0;
    return eq / members.length + (1 - eq) * this.contribOf(sl) / total;
  }

  killMonster(m, killer) {
    const s = this.scene, C = NV.CONFIG, U = NV.util;
    if (m.dead) return;
    m.dead = true;
    if (m.isBoss && NV.bossFx && NV.bossFx.on) { /* 頭目的退場在 BossFight.end() */ }
    else if (m.art) m.art.die(s.fxDelay);
    else s.tweens.add({ targets: m.sprite, alpha: 0, scale: 0.4, duration: 300, delay: s.fxDelay || 0, onComplete: () => m.sprite.destroy() });
    if (m.noReward) return;
    // 經驗按貢獻分，多人加成每人 +10%，上限 +30%
    const members = this.members;
    const bonus = 1 + Math.min(C.partyExpBonusMax, C.partyExpBonusPerPerson * (members.length - 1));
    for (const sl of members) {
      const share = this.expShare(sl, members);
      const low = sl.level - m.lv - (C.lowLevelExpFrom - 1);
      const lowMul = low > 0 ? Math.max(C.lowLevelExpMin, 1 - C.lowLevelExpStep * low) : 1;
      const exp = m.exp * bonus * share * lowMul * sl.expMulNow() * s.catchUpMul(sl);
      const gold = Math.round(m.gold * U.rand(0.8, 1.2) * sl.goldMulNow());
      sl.gainExp(exp);
      sl.gold += gold;
      sl.kills++;
      if (sl.has('greed') && Math.random() < NV.SKILL_FX.greed.chance) {
        if (Math.random() < 0.5) sl.gold += m.gold; else s.village.addMaterial(this.zone.material, 1, sl);
      }
      // 金色卷軸／羽毛筆：同區最低等的薯來姆也分到一點
      if (sl.wears(2) || sl.wears(3)) {
        const low = s.lowestInZone(this.zone.id, sl);
        if (low) { if (sl.wears(2)) low.gainExp(exp * 0.3); else low.gold += Math.round(gold * 0.3); }
      }
      this.rollTreasure(sl);
    }
    // 素材：掉 1 個該區素材，記在最後一擊的人（熱浪 +50%）
    const who = killer && members.includes(killer) ? killer : U.pick(members);
    if (!who || m.noMat) return;
    const heat = s.events && s.events.active('heat') ? 1.5 : 1;
    const rates = C.materialRates[this.zone.id] || {};
    for (const k in rates) if (Math.random() < rates[k] * heat) s.village.addMaterial(k, 1, who);
  }

  // 寶物掉落：每隻怪對每個參戰者各擲一次（該區寶物、不限區寶物）
  rollTreasure(sl) {
    const C = NV.CONFIG, z = this.zone.id;
    if (!z) return;
    const mul = sl.dropMulNow();
    if (Math.random() < C.treasureZoneRate[z - 1] * mul) {
      sl.giveTreasure(NV.util.pick(NV.TREASURES.filter((t) => t.src === z)).id);
    } else if (Math.random() < C.treasureAnyRate[z - 1] * mul) {
      sl.giveTreasure(NV.util.pick(NV.TREASURES.filter((t) => t.src === 'any')).id);
    }
  }

  finish(won) {
    this.done = true;
    const C = NV.CONFIG;
    for (const sl of this.slimes) {
      sl.battle = null;
      sl.hpBar.clear();
      sl.shield = 0;
      if (sl.state !== 'fighting') continue;
      if (sl.hp / sl.stats.maxHp < C.returnHpRatio || sl.needsReturn()) sl.setState('toVillage');
      else if (sl.mode === 'train') sl.setState('toTraining');
      else if (this.scene.boss && this.scene.boss.participants.has(sl.id) && this.scene.boss.phase !== 'done') sl.goOut();
      else sl.setState('hunting');
    }
    this.slimes = [];
    for (const m of this.monsters) {
      if (m.hp > 0) this.scene.tweens.add({ targets: m.sprite, alpha: 0, duration: 600, onComplete: () => m.sprite.destroy() });
    }
  }
};
