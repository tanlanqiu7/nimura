// 泥村物語 原型：隨機事件（天氣、訪客、怪物、聊天互動、主播限定）
window.NV = window.NV || {};

// 事件專用戰鬥：菁英、金色薯來姆、倉庫小偷。不會因為沒人就結束，只有打倒或時間到
NV.EventFight = class extends NV.Battle {
  constructor(scene, mgr, opt) {
    super(scene, opt.zone, null, opt.x, opt.y, opt.lv);
    this.mgr = mgr;
    this.kind = opt.kind;
    this.fierce = true;
    this.wide = true;               // 同區的薯來姆都會過來
    this.maxSlimes = 14;
    this.endAt = scene.rt + opt.sec;
    this.killed = 0;
  }

  onJoin() {}

  slotPos(i) {
    const ang = Math.PI * (0.55 + 0.9 * ((i % 7) / 6)), r = 90 + Math.floor(i / 7) * 46;
    return { x: this.x + 40 + Math.cos(ang) * r, y: this.y + Math.sin(ang) * r * 0.8 };
  }

  update(dt) {
    if (this.done) return;
    if (this.scene.rt >= this.endAt) { this.conclude(false); return; }
    super.update(dt);
  }

  goldenHit(sl) { sl.gold += sl.income(1); return 1; }

  killMonster(m, killer) {
    if (m.dead) return;
    m.dead = true;
    this.killed++;
    if (m.art) m.art.die(this.scene.fxDelay);
    else this.scene.tweens.add({ targets: m.sprite, alpha: 0, scale: 0.4, duration: 300, onComplete: () => m.sprite.destroy() });
  }

  finish(won) { if (won) this.conclude(true); }

  conclude(won) {
    if (this.done) return;
    this.done = true;
    const s = this.scene, members = [...this.stat.keys()].filter((x) => s.slimes.get(x.id) === x);
    for (const m of this.monsters) if (m.hp > 0) s.tweens.add({ targets: m.sprite, alpha: 0, duration: 600, onComplete: () => m.sprite.destroy() });
    const fighting = this.slimes.slice();
    for (const sl of fighting) { sl.battle = null; sl.hpBar.clear(); sl.shield = 0; }
    this.slimes = [];
    this.mgr.fightDone(this, won, members);
    for (const sl of fighting) if (sl.state === 'fighting') sl.goOut();
  }
};

NV.EventManager = class {
  constructor(scene) {
    this.scene = scene;
    this.cur = null;              // { def, endAt, zone, ... }
    this.nextAt = this.rollNext();
    this.choiceVal = 0; this.choiceUntil = 0;
    this.used = { seer: new Set(), stylist: new Set() };
  }

  rollNext() { const [a, b] = NV.CONFIG.eventEveryMin; return this.scene.rt + NV.util.rand(a, b) * 60; }

  def(key) { return key ? NV.EVENTS.find((e) => e.key === key || e.name === key || e.name.includes(key)) : null; }
  active(key) { return !!(this.cur && this.cur.def.key === key); }
  zoneOf(key) { return this.active(key) ? this.cur.zone : 0; }
  get choice() { return this.scene.rt < this.choiceUntil ? this.choiceVal : 0; }

  update() {
    const s = this.scene;
    if (this.cur && s.rt >= this.cur.endAt && !this.cur.fight) this.end();
    if (NV.mobArt) NV.mobArt.merchant(s, !!this.cur && this.cur.def.key === 'merchant');
    if (this.cur || s.boss) return;
    if (s.rt >= this.nextAt && s.slimes.size) this.startRandom();
  }

  startRandom() {
    const U = NV.util;
    let r = Math.random(), type = 'weather';
    for (const [t, p] of NV.EVENT_TYPES) { if (r < p) { type = t; break; } r -= p; }
    // 倉庫小偷：中位數 Lv10 以後才會出（12-09 第四輪，太早出大家打不贏）
    const pool = NV.EVENTS.filter((e) => e.type === type && !(e.key === 'thief' && this.scene.medianLevel < NV.CONFIG.thiefMinMedian));
    this.start(U.pick(pool).key);
  }

  // 人最多的已開放區域
  // 人最多的已開放區域；沒有人在狩獵區就回 0（菁英、金色、怪物潮不出）
  busyZone() {
    const c = this.scene.zoneCount;
    let best = 0;
    for (const z of NV.ZONES) if (z.unlocked && (c[z.id] || 0) > (c[best] || 0)) best = z.id;
    return best;
  }

  // 主播／mod：!事件 名稱
  start(key) {
    const s = this.scene, U = NV.util, C = NV.CONFIG;
    const def = this.def(key);
    if (!def) { s.banner2('找不到事件：' + key); return; }
    if (this.cur) this.end(true);
    this.cur = { def, endAt: s.rt + def.min * 60 };
    this.nextAt = this.rollNext();
    const c = this.cur;
    if (['surge', 'elite', 'golden'].includes(def.key) && !this.busyZone()) { this.cur = null; return; }   // 狩獵區沒人就不出
    let msg = def.icon + ' ' + def.name + '！' + def.desc;
    switch (def.key) {
      case 'bard':
        for (const sl of s.slimes.values()) sl.mood = 100;
        this.cur = null;
        break;
      case 'merchant': {
        const zones = NV.ZONES.filter((z) => z.unlocked).map((z) => z.id);
        const pool = NV.TREASURES.filter((t) => t.src === 'any' || zones.includes(t.src));
        c.offers = U.shuffle(pool.slice()).slice(0, 2).map((t) => ({ id: t.id, min: t.src === 'any' ? 40 : 20, sold: 0 }));
        msg = def.icon + ' 流浪商人來了！帶著 ' + c.offers.map((o) => NV.treasureDef(o.id).name).join('、') + '（回村錢夠自動買）';
        break;
      }
      case 'seer': this.used.seer.clear(); break;
      case 'stylist': this.used.stylist.clear(); break;
      case 'surge': c.zone = this.busyZone(); msg = def.icon + ' 怪物潮！' + NV.ZONES[c.zone - 1].name + ' 怪物加倍、經驗 +50%'; break;
      case 'elite': case 'golden': {
        c.zone = this.busyZone();
        const z = NV.ZONES[c.zone - 1];
        const here = [...s.slimes.values()].filter((x) => s.zoneAt(x) === c.zone);
        const lv = Math.max(1, Math.round(U.median(here.map((x) => x.level)) || s.medianLevel));
        const band = z.bands.slice().reverse().find((b) => b.lv[0] <= lv) || z.bands[0];
        const mlv = U.clamp(lv, band.lv[0], band.lv[1]);
        const x = band.x ? (band.x[0] + band.x[1]) / 2 : z.gate.x + (Math.random() < 0.5 ? -1 : 1) * (band.dist[0] + band.dist[1]) / 2;
        const y = band.x ? z.hunt.y + z.hunt.h / 2 : z.hunt.y + z.hunt.h / 2;
        const f = new NV.EventFight(s, this, { zone: z, x, y, lv: mlv, kind: def.key, sec: def.min * 60 });
        const base = NV.monsterStats(mlv, band.monster, true);
        if (def.key === 'elite') {
          f.addMonster({ kind: band.monster, lv: mlv, label: '💀菁英 ' + band.monster.name, r: 30, x: x + 40, y,
            stats: { maxHp: base.maxHp * C.eliteHpMul, atk: base.atk * 1.5 } });
        } else {
          const m = f.addMonster({ kind: { name: '金色薯來姆', color: 0xf0c840 }, lv: mlv, label: '✨金色薯來姆', r: 22, x: x + 40, y,
            stats: { maxHp: C.goldenHits, atk: 0 } });
          m.golden = true; m.passive = true;
        }
        s.battles.push(f);
        c.fight = f;
        msg = def.icon + ' ' + (def.key === 'elite' ? '菁英' : def.name) + '出現在 ' + z.name + '！' + (def.key === 'elite' ? '同區一起圍毆！' : '快打它，2 分鐘後逃跑！');
        break;
      }
      case 'thief': {
        const v = NV.VILLAGE;
        const zone = { id: 0, name: '泥村', material: null, gate: { x: 960, y: 380 } };
        const lv = Math.min(C.maxLevel, Math.max(1, Math.floor(s.medianLevel) + C.thiefLvAdd));
        const f = new NV.EventFight(s, this, { zone, x: 940, y: 455, lv, kind: 'thief', sec: def.min * 60 });
        f.maxSlimes = 99;
        const base = NV.monsterStats(lv, { hpMul: 1, atkMul: 1 }, true);
        const defenders = [...s.slimes.values()].filter((x) => x.alive && x.state !== 'spawn' && !(s.boss && s.boss.participants.has(x.id))).length;
        const hp = base.maxHp * C.thiefHpPerDefender * Math.max(3, defenders) / C.thiefCount;
        for (let i = 0; i < C.thiefCount; i++) {
          f.addMonster({ kind: { name: '小偷', color: 0x6a6a7a }, lv, label: '🦝小偷', x: 1000 + (i % 2) * 50, y: 400 + i * 28,
            stats: { maxHp: hp, atk: base.atk * C.thiefAtkMul } });
        }
        s.battles.push(f);
        c.fight = f;
        for (const sl of s.slimes.values()) {
          if (!sl.alive || sl.state === 'spawn' || (s.boss && s.boss.participants.has(sl.id))) continue;
          sl.leaveBattle();
          sl.eventFight = f;
          sl.setState('toEvent');
        }
        msg = def.icon + ' 倉庫小偷來了！全體回村防守，3 分鐘內打倒 ' + C.thiefCount + ' 隻！';
        void v;
        break;
      }
      case 'yogurtRain': c.startRt = s.rt; msg = '🥛 天降優酪乳！2 分鐘內在聊天室講話的人拿 10 分鐘經驗'; break;
      case 'choice': c.votes = new Map(); msg = '🗳 村民二選一！!選 1 金幣 +30%　!選 2 經驗 +30%（接下來 15 分鐘）'; break;
      case 'chest': c.opened = []; msg = '🎁 神秘寶箱！第一個打 !開 的人拿寶物，2～5 名拿金幣'; break;
    }
    s.banner2(msg, 6);
  }

  end(silent) {
    const s = this.scene, c = this.cur, C = NV.CONFIG;
    if (!c) return;
    this.cur = null;
    if (c.fight && !c.fight.done) { c.fight.conclude(false); return; }
    switch (c.def.key) {
      case 'yogurtRain': {
        const got = [...s.slimes.values()].filter((x) => x.lastChat >= c.startRt);
        got.forEach((x) => x.gainExp(C.expPerMin(x.level) * 10 * x.expMulNow()));
        if (!silent) s.banner2('🥛 ' + got.length + ' 隻薯來姆喝到優酪乳！');
        return;
      }
      case 'choice': {
        const t = [0, 0];
        for (const v of c.votes.values()) t[v - 1]++;
        this.choiceVal = t[0] === t[1] ? NV.util.randInt(1, 2) : (t[0] > t[1] ? 1 : 2);
        this.choiceUntil = s.rt + C.choiceMin * 60;
        if (!silent) s.banner2('🗳 結果：接下來 ' + C.choiceMin + ' 分鐘全體' + (this.choiceVal === 1 ? '金幣' : '經驗') + ' +30%');
        return;
      }
    }
    if (!silent && c.def.min >= 1 && c.def.type !== 'chat') s.log(c.def.icon + ' ' + c.def.name + ' 結束了');
  }

  // 事件戰鬥結束（菁英、金色、小偷）
  fightDone(f, won, members) {
    const s = this.scene, C = NV.CONFIG, U = NV.util;
    if (this.cur && this.cur.fight === f) this.cur = null;
    for (const sl of s.slimes.values()) if (sl.eventFight === f) { sl.eventFight = null; if (sl.state === 'toEvent') sl.goOut(); }
    if (f.kind === 'elite') {
      if (!won) { s.banner2('💀 菁英跑掉了…'); return; }
      for (const sl of members) {
        sl.gold += sl.income(10); sl.gainExp(C.expPerMin(sl.level) * 10 * sl.expMulNow());
        if (Math.random() < 0.10 * sl.dropMulNow()) sl.giveTreasure(U.pick(NV.TREASURES.filter((t) => t.src === f.zone.id)).id, '菁英');
      }
      s.banner2('💀 打倒菁英！' + members.length + ' 人各拿 10 分鐘收入與經驗');
    } else if (f.kind === 'golden') {
      if (!won) { s.banner2('✨ 金色薯來姆逃跑了！'); return; }
      const total = members.reduce((a, x) => a + f.contribOf(x), 0) || 1;
      for (const sl of members) sl.gold += Math.round(sl.income(15) * members.length * f.contribOf(sl) / total);
      s.banner2('✨ 打倒金色薯來姆！大家分了一大筆金幣');
    } else if (f.kind === 'thief') {
      const V = s.village;
      if (won) {
        for (const z of NV.ZONES) if (z.unlocked) V.addMaterial(z.material, C.thiefReward);
        for (const sl of members) sl.gold += sl.income(10);
        s.banner2('🦝 守住倉庫了！每種素材 +' + C.thiefReward + '，參戰的人各拿 10 分鐘收入');
      } else {
        const lost = [];
        for (const k of Object.keys(V.storage)) {
          const n = Math.floor(V.storage[k] * C.thiefSteal);
          if (n > 0) { V.storage[k] -= n; lost.push(NV.MATERIALS[k].icon + n); }
        }
        s.banner2('🦝 小偷得手了…被偷走 ' + (lost.join(' ') || '一點點'));
      }
    }
  }

  // 回村時：流浪商人自動買
  onVillageVisit(sl) {
    const c = this.cur;
    if (!c || c.def.key !== 'merchant') return;
    for (const o of c.offers) {
      const lv = sl.treasures[o.id];
      if (lv !== undefined && lv >= NV.TREASURE_MAX_LV) continue;
      if (sl.pay(sl.income(o.min))) { o.sold++; sl.giveTreasure(o.id, '商人'); }
    }
  }

  cmdChoice(sl, n) {
    if (!sl || !this.active('choice') || (n !== 1 && n !== 2)) return;
    this.cur.votes.set(sl.id, n);
  }

  cmdOpen(sl) {
    const s = this.scene, c = this.cur;
    if (!sl || !this.active('chest') || c.opened.includes(sl.id) || c.opened.length >= 5) return;
    c.opened.push(sl.id);
    if (c.opened.length === 1) {
      sl.giveTreasure(NV.util.pick(NV.TREASURES.filter((t) => t.src === 'any')).id, '寶箱');
      s.banner2('🎁 ' + sl.name + ' 打開寶箱，拿到寶物！');
    } else {
      sl.gold += sl.income(5);
      s.floatText(sl.x, sl.y - 50, '💰 寶箱的零錢', '#ffe066');
    }
    if (c.opened.length >= 5) this.cur = null;
  }

  // 右側面板顯示
  lines() {
    const s = this.scene, c = this.cur, out = [];
    const mmss = (t) => { t = Math.max(0, Math.ceil(t)); return Math.floor(t / 60) + ':' + String(t % 60).padStart(2, '0'); };
    if (c) {
      const left = mmss((c.fight ? c.fight.endAt : c.endAt) - s.rt);
      let extra = c.def.desc;
      if (c.zone) extra = NV.ZONES[c.zone - 1].name + '　' + extra;
      if (c.def.key === 'merchant') extra = c.offers.map((o) => NV.treasureDef(o.id).name + '（' + o.min + ' 分鐘收入）').join('、');
      if (c.def.key === 'choice') {
        const t = [0, 0];
        for (const v of c.votes.values()) t[v - 1]++;
        extra = '!選 1 金幣 +30%　' + t[0] + ' 票　!選 2 經驗 +30%　' + t[1] + ' 票';
      }
      if (c.def.key === 'thief' && c.fight) extra = '打倒 ' + c.fight.killed + '/' + NV.CONFIG.thiefCount;
      out.push(c.def.icon + ' ' + c.def.name + '　剩 ' + left);
      out.push('  ' + extra);
    }
    if (this.choice) out.push((this.choice === 1 ? '💰 金幣' : '📘 經驗') + ' +30%　剩 ' + mmss(this.choiceUntil - s.rt));
    return out;
  }
};
