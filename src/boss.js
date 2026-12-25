// 泥村物語 原型：頭目召喚、集合、頭目戰
window.NV = window.NV || {};

NV.BossManager = class {
  constructor(scene) {
    this.scene = scene;
    this.requests = {};        // 區號 -> Map(userId -> 實際秒)
    this.cooldownUntil = 0;    // 實際秒
    this.current = null;       // { def, phase, participants, arrived, gatherEnd, fight }
  }

  get active() { return this.current; }
  get vfx() { return NV.bossFx && NV.bossFx.on ? NV.bossFx : null; }   // 特效（fx-boss.js），沒啟動是 null

  pendingCount(zone) {
    const m = this.requests[zone];
    if (!m) return 0;
    const rt = this.scene.rt, W = NV.CONFIG.bossSummonWindowSec;
    for (const [k, t] of m) if (rt - t > W) m.delete(k);
    return m.size;
  }

  // 為什麼不能召喚（可以就回傳 null）
  blocker(zone, force) {
    const z = NV.ZONES[zone - 1];
    if (!z) return '沒有這一區';
    if (this.scene.village.level('altar') < 1) return '要先蓋召喚祭壇';
    if (!z.unlocked) return z.name + ' 還沒開放';
    if (this.current) return '頭目戰進行中';
    if (!force && this.scene.rt < this.cooldownUntil) return '頭目冷卻中（還要 ' + Math.ceil((this.cooldownUntil - this.scene.rt) / 60) + ' 分）';
    return null;
  }

  request(sl, zone) {
    if (!sl) return;
    const why = this.blocker(zone);
    if (why) { this.scene.floatText(sl.x, sl.y - 50, why, '#ffb0a0'); return; }
    if (!this.requests[zone]) this.requests[zone] = new Map();
    this.requests[zone].set(sl.id, this.scene.rt);
    const n = this.pendingCount(zone);
    const def = NV.BOSSES[zone - 1];
    if (n >= NV.CONFIG.bossSummonNeed) this.start(zone);
    else this.scene.banner2('👹 召喚 ' + def.short + ' 中 ' + n + '/' + NV.CONFIG.bossSummonNeed + '（1 分鐘內打 !BOSS ' + zone + '）');
  }

  // 主播／mod：!召喚 區號（不用湊人數、不看冷卻）
  force(zone) {
    const why = this.blocker(zone, true);
    if (why) { this.scene.banner2('不能召喚：' + why); return; }
    this.start(zone);
  }

  start(zone) {
    const C = NV.CONFIG, s = this.scene;
    const def = NV.BOSSES[zone - 1];
    this.requests = {};
    this.cooldownUntil = s.rt + C.bossCooldownSec;
    const participants = new Set();
    for (const sl of s.slimes.values()) {
      if (s.rt - sl.lastChat <= C.bossActiveSec) participants.add(sl.id);   // 掛機的不參加
    }
    this.current = { def, phase: 'gather', participants, arrived: new Set(), gatherEnd: s.rt + C.bossGatherMaxSec, fight: null };
    s.boss = this.current;
    this.current.arrive = (sl) => this.arrive(sl);
    if (this.vfx) this.vfx.gather(this.current);
    s.banner2('👹 ' + def.name + ' 被召喚了！活躍的薯來姆到 ' + NV.ZONES[zone - 1].name + ' 集合！', 6);
    for (const id of participants) {
      const sl = s.slimes.get(id);
      if (sl && sl.alive && sl.state !== 'spawn') { sl.leaveBattle(); sl.setState('bossGather'); }
    }
  }

  arrive(sl) {
    const b = this.current;
    if (!b) return;
    b.arrived.add(sl.id);
    if (b.fight) b.fight.addSlime(sl);
  }

  update() {
    const b = this.current, s = this.scene, C = NV.CONFIG;
    if (!b) return;
    if (b.phase === 'gather') {
      const need = Math.max(1, Math.ceil(b.participants.size * C.bossGatherRatio));
      if (this.vfx) this.vfx.gatherTick(b, b.arrived.size / need);
      if (b.arrived.size >= need || s.rt >= b.gatherEnd) this.spawn();
    } else if (b.phase === 'fight') {
      if (s.rt >= b.fight.endAt) b.fight.end(false);
    }
  }

  spawn() {
    const b = this.current, s = this.scene;
    if (!b.arrived.size && !b.participants.size) { this.end(); return; }
    b.phase = 'fight';
    b.fight = new NV.BossFight(s, this, b);
    s.battles.push(b.fight);
    if (this.vfx) this.vfx.arrive(b.fight, b);
    for (const id of b.arrived) {
      const sl = s.slimes.get(id);
      if (sl && sl.state === 'bossWait') b.fight.addSlime(sl);
    }
    s.banner2('👹 ' + b.def.name + ' 出現了！', 5);
  }

  // 頭目戰結束：大家回原本的區域
  end() {
    const b = this.current, s = this.scene;
    if (!b) return;
    b.phase = 'done';
    if (this.vfx) this.vfx.clearSigil(b);
    this.current = null;
    s.boss = null;
    for (const id of b.participants) {
      const sl = s.slimes.get(id);
      if (sl && ['bossGather', 'bossWait'].includes(sl.state)) sl.goOut();
    }
  }

  serialize() { return { cooldownLeft: Math.max(0, this.cooldownUntil - this.scene.rt) }; }
  load(d) { if (d) this.cooldownUntil = this.scene.rt + (d.cooldownLeft || 0); }
};

NV.BossFight = class extends NV.Battle {
  constructor(scene, mgr, b) {
    const C = NV.CONFIG, def = b.def, z = NV.ZONES[def.zone - 1];
    super(scene, z, null, z.arena.x, z.arena.y, def.lv);
    this.isBoss = true;
    this.fierce = true;
    this.mgr = mgr;
    this.info = b;
    this.def = def;
    this.endAt = scene.rt + C.bossTimeLimitSec;
    this.t = { a: 0, b: 0, c: 0, d: 0 };       // 招式計時（遊戲秒）
    const n = Math.max(3, b.participants.size);
    this.tier = C.bossTier(b.participants.size);   // 第七輪：人數分檔
    const base = NV.monsterStats(def.lv, { hpMul: 1, atkMul: 1 }, true);
    this.boss = this.addMonster({
      kind: { name: def.name, color: def.color }, lv: def.lv, label: def.name, isBoss: true, r: 44,
      x: z.arena.x + 60, y: z.arena.y,
      stats: { maxHp: Math.round(base.maxHp * C.bossHpPerPlayer * n * (def.hpMul || 1) * this.tier.mul), atk: base.atk * C.bossAtkMul, atkInterval: 2.0, def: base.def },
    });
    this.boss.noReward = true;
    this.fruitUsed = false;
    this.shellUntil = 0;
    this.enraged = false;
  }

  get vfx() { return this.mgr.vfx; }

  onJoin() {}

  slotPos(i) {
    const a = this.def ? NV.ZONES[this.def.zone - 1].arena : { x: this.x, y: this.y };
    // 圍在頭目左側的半圓，一圈 7 隻，往外一圈圈排
    const row = Math.floor(i / 7), k = i % 7;
    const ang = Math.PI * (0.62 + 0.76 * (k / 6)) + (row % 2) * 0.1;
    const r = 120 + row * 60;
    return { x: a.x + 60 + Math.cos(ang) * r, y: a.y + Math.sin(ang) * r * 0.9 };
  }

  pickTarget() {
    const adds = this.aliveMonsters.filter((m) => !m.isBoss);
    return adds.length ? adds[0] : this.aliveMonsters[0];
  }

  // 頭目優先打最前排：嘲諷 > 前排職業 > 其他
  frontline() {
    const rank = (x) => (x.hasT('coward') ? 3 : x.has('taunt') ? 0 : x.jobDef.front ? 1 : 2);
    return this.members.filter((x) => !x.path.length).sort((a, b) => rank(a) - rank(b));
  }

  modifyMonsterDamage(m, dmg) {
    if (m === this.boss && this.shellUntil > this.scene.gt) { if (this.vfx) this.vfx.clank(m); return dmg * NV.CONFIG.shellDmg; }
    return dmg;
  }

  shout(text) {
    this.scene.floatText(this.boss.x, this.boss.y - 80, text, '#ffb347', 26);
  }

  // 特效打中後才跳傷害數字（ms＝特效回傳的時間；傷害本身照舊立刻算）
  later(ms, fn) { this.scene.fxDelay = ms || 0; fn(); this.scene.fxDelay = 0; }

  updateExtra(dt) {
    if (this.vfx) this.vfx.tick(this);
    const U = NV.util, C = NV.CONFIG, s = this.scene, now = s.gt, m = this.boss, F = this.vfx;
    if (!m || m.hp <= 0) return;
    const front = this.frontline();
    if (!front.length) return;
    // 鼓舞者（不疊加）、王之披風：全場攻擊加成
    this.inspire = front.some((x) => x.hasT('inspire'));
    this.cape = front.some((x) => x.wears(4));
    for (const k in this.t) this.t[k] += dt;

    // 普攻：打最前排
    if (m.frozenUntil <= now && this.shellUntil <= now) {
      m.timer -= dt * (this.enraged ? 1.4 : 1);
      if (m.timer <= 0) {
        m.timer = m.atkInterval * U.rand(0.9, 1.1);
        s.tweens.add({ targets: m.sprite, x: m.x - 16, duration: 100, yoyo: true });
        this.hurt(front[0], m.atk, m);
      }
    }
    if (m.frozenUntil > now) return;

    const all = () => this.members.filter((x) => !x.path.length);
    switch (this.def.zone) {
      case 1: // 艾比可
        if (this.t.a >= 9) { this.t.a = 0; this.shout('炸蝦尾鞭！'); const f = this.frontline()[0]; if (f) this.later(F && F.tail(m, f), () => this.hurt(f, m.atk * 3, m)); }
        if (this.t.b >= 25) {
          this.t.b = 0; this.shout('萬籟蝦音♪'); if (F) F.song(m);
          all().forEach((x) => { x.buffs.song = { until: now + 5 }; if (!F) s.floatText(x.x, x.y - 44, '♪', '#ffd0ff', 18); });
        }
        if (this.t.c >= 35) {
          this.t.c = 0;
          const src = U.pick(all());
          if (src) {
            this.shout('名畫降臨！');
            const add = this.addMonster({
              kind: { name: src.name + '的畫', color: src.color, hpMul: 1, atkMul: 1 }, lv: this.def.lv,
              x: m.x - 10, y: m.y + U.rand(-90, 90),
              stats: { maxHp: Math.round(src.stats.maxHp * 1.5), atk: src.stats.atk * 0.8, def: src.stats.def, atkInterval: src.stats.atkInterval * 1.5, exp: 0, gold: 0 },
            });
            add.noReward = true;
            if (F) F.painting(add);
          }
        }
        break;
      case 2: // 千松雷
        if (this.shellUntil > now) m.hp = Math.min(m.maxHp, m.hp + m.maxHp * C.shellHeal * dt);
        if (!this.enraged && this.t.a >= C.shellEvery) { this.t.a = 0; this.shellUntil = now + C.shellSec; this.shout('膽小雷（縮殼）'); }
        if (this.t.b >= C.roarEvery) {
          this.t.b = 0; this.shout('蝸雷亂吼！');
          this.later(F && F.roar(m), () => all().forEach((x) => { if (C.roarMul) this.hurt(x, m.atk * C.roarMul, m); if (C.roarStun) x.buffs.stun = { until: now + C.roarStun }; }));
        }
        if (!this.enraged && m.hp / m.maxHp < 0.25) { this.enraged = true; this.shellUntil = 0; this.shout('狂暴小雷！！'); }
        if (this.enraged) {
          if (this.t.c >= 3) {
            this.t.c = 0;
            U.shuffle(all()).slice(0, 2).forEach((x) => this.later(F && F.bombs(m, x), () => this.hurt(x, m.atk * 1.0, m)));
            const a = this.zone.arena;
            m.x = a.x + U.rand(0, 120); m.y = a.y + U.rand(-90, 90);
            m.fxRunUntil = s.time.now + 800;                          // 跑動中，被打不要抖（會跟移動打架）
            s.tweens.add({ targets: m.sprite, x: m.x, y: m.y, duration: 800 });
          }
        }
        break;
      case 3: // 皮卡卡
        if (this.t.a >= 12) {
          this.t.a = 0; this.shout('雷霆審判！');
          const C = NV.CONFIG, list = all();
          const n = C.pikaThunderN || Math.max(C.pikaThunderMin, Math.round(list.length * C.pikaThunderFrac));   // 第六輪：劈參戰人數 1/3（最少 2）
          const hit = U.shuffle(list).slice(0, n);
          this.later(F && F.judge(hit), () => hit.forEach((x) => this.hurt(x, m.atk * C.pikaThunderMul, m)));
        }
        if (this.t.b >= 30) { this.t.b = 0; this.rollDice(); }
        if (!this.fruitUsed && m.hp / m.maxHp <= 0.2) {
          this.fruitUsed = true; m.hp = m.maxHp * 0.8; this.shout('祖傳果實！'); this.rollDice(F ? F.fruit(m) : 0);
        }
        break;
    }
  }

  // wait＝骰子晚多久才掉下來（毫秒，只影響畫面）
  rollDice(wait = 0) {
    const U = NV.util, s = this.scene, now = s.gt, m = this.boss, F = this.vfx;
    const n = U.randInt(1, 6), adds = [];
    const all = this.members;
    const text = ['', '全體攻擊 +30%', '全體回 30% 血', '頭目暈 5 秒', '全體受傷 +50%', '清掉我方 buff', '召喚 2 隻神聖鼠人'][n];
    const ms = F ? F.dice(m, n, wait) : 0;
    this.later(ms, () => this.shout('🎲 ' + n + '：' + text));
    if (n === 1) all.forEach((x) => { x.buffs.diceAtk = { until: now + 15 }; });
    if (n === 2) all.forEach((x) => x.heal(x.stats.maxHp * 0.3));
    if (n === 3) m.frozenUntil = now + 5;
    if (n === 4) all.forEach((x) => { x.buffs.diceHurt = { until: now + 15 }; });
    if (n === 5) all.forEach((x) => { for (const k of ['shield', 'regen', 'arrowRain', 'clone', 'diceAtk', 'invuln']) delete x.buffs[k]; x.shield = 0; });
    if (n === 6) {
      const band = NV.ZONES[2].bands[2];
      for (let i = 0; i < 2; i++) adds.push(this.addMonster({ kind: band.monster, lv: U.randInt(band.lv[0], band.lv[1]), x: m.x - 20, y: m.y + (i ? 80 : -80) }));
    }
    if (F) F.diceResult(m, n, all, adds, ms);
  }

  killMonster(m, killer) {
    if (m.fxPainted && !m.dead && this.vfx) this.vfx.tear(m);
    super.killMonster(m, killer);
    if (m === this.boss) this.end(true);
  }

  // 人都倒光也不結束，等復活回來；只有打倒或時間到才結束（由 end() 處理）
  finish() {}

  end(won) {
    if (this.done) return;
    this.done = true;
    const s = this.scene, C = NV.CONFIG, def = this.def;
    const F = this.vfx;
    for (const m of this.monsters) {
      if (F && m === this.boss) continue;                          // 頭目的退場交給特效
      if (m.hp > 0 || m === this.boss) s.tweens.add({ targets: m.sprite, alpha: 0, duration: 800, onComplete: () => m.sprite.destroy() });
    }
    const fighters = [...this.stat.keys()].filter((sl) => s.slimes.get(sl.id) === sl);
    if (F) won ? F.win(this, fighters) : F.leave(this);
    const top = (k) => fighters.slice().sort((a, b) => this.st(b)[k] - this.st(a)[k]).filter((x) => this.st(x)[k] > 0).slice(0, 3);
    const boards = { dmg: top('dmg'), tank: top('tank'), heal: top('heal') };
    const mvp = fighters.slice().sort((a, b) => this.contribOf(b) - this.contribOf(a))[0];
    const result = { won, def, boards, mvp, stat: this.stat, n: fighters.length, hpLeft: Math.max(0, this.boss.hp / this.boss.maxHp), tier: this.tier };
    if (won) {
      const altar = s.village.level('altar'), AF = NV.BUILD_FX.altar;
      const bonus = 1 + AF.bonus[altar];
      const gold = C.incomePerMin(def.lv) * C.bossGoldMinutes * bonus;
      const exp = C.expPerMin(def.lv) * C.bossExpMinutes * bonus;
      const topSet = new Set([...boards.dmg, ...boards.tank, ...boards.heal]);
      const extraMat = altar >= AF.extraMat ? 1 : 0;
      const loot = NV.TREASURES.filter((t) => t.bossZone === def.zone);
      result.loot = [];
      for (const sl of fighters) {
        const isTop = topSet.has(sl);
        sl.gold += Math.round(gold * (isTop ? 1 + C.bossTopBonus : 1));
        sl.gainExp(exp * sl.expMulNow());
        s.village.addMaterial(def.material, (isTop ? 2 : 1) + extraMat, sl);
        // 頭目寶物：三榜前 3 名 25%、MVP 50%（召喚祭壇再加）
        const p = (sl === mvp ? C.bossTreasureMvp : isTop ? C.bossTreasureTop : 0);
        if (p && Math.random() < (p + AF.treasure[altar]) * sl.dropMulNow()) {
          const t = NV.util.pick(loot);
          sl.giveTreasure(t.id, def.short);
          result.loot.push(sl.name.slice(0, 9) + ' ' + t.name);
        }
      }
      result.gold = Math.round(gold);
      s.banner2('🎉 打倒了 ' + def.name + '！', 6);
    } else {
      s.banner2(def.name + ' 離開了…（時間到）', 6);
    }
    for (const sl of this.slimes) { sl.battle = null; sl.hpBar.clear(); sl.shield = 0; }
    this.slimes = [];
    this.mgr.end();
    // 還在場上的人回原本的區域
    for (const sl of fighters) if (sl.state === 'fighting' && !sl.battle) sl.goOut();
    s.showBossResult(result);
  }
};
