// 泥村物語 原型：村莊（素材倉庫、建築等級、建築投票）
window.NV = window.NV || {};

NV.Village = class {
  constructor(scene) {
    this.scene = scene;
    this.storage = {};
    for (const k of Object.keys(NV.MATERIALS)) this.storage[k] = 0;
    this.levels = {};
    this.lots = {};           // 建築 key -> 空地編號
    for (const d of NV.BUILDING_DEFS) this.levels[d.key] = d.start;
    this.vote = null;
    this.nextVoteAt = 0;      // 實際秒
    this.skipSnapshot = null; // 選「再存一下」時的素材量
    this.sprites = {};
    this.statueGold = 0;      // 王之雕像累計捐款
  }

  def(key) { return NV.BUILDING_DEFS.find((d) => d.key === key); }
  level(key) { return this.levels[key] || 0; }

  // ---------- 成本 ----------
  cost(key, lv) {
    const C = NV.CONFIG, d = this.def(key);
    let c;
    if (lv === 1) c = { powder: 100 };
    else if (lv === 2) c = { powder: 150, wood: 100 };
    else if (lv === 3) c = { powder: 100, wood: 250, chaos: 250 };      // 12-09 第四輪：粉不夠、木碎過多
    else c = { powder: 100, wood: 250, chaos: 250, [d.boss || 'batter']: 5 };
    const mul = C.buildCostMul * (lv === 1 && d.discount1 ? d.discount1 : 1) * this.costMul();
    for (const k of Object.keys(c)) if (!['batter', 'shell', 'dice'].includes(k)) c[k] = Math.round(c[k] * mul);
    return c;
  }

  canAfford(c) { return Object.keys(c).every((k) => this.storage[k] >= c[k]); }

  // 第八輪：建築花費照「過去 1 小時平均在線人數」打折（10 人以上不打折，最低 ×0.5；頭目素材不打折）。
  // 在線＝1 小時內有講話（跟頭目集合同一個標準）。每 onlineSampleSec 記一次，取最近 1 小時的平均。
  onlineNow() { const s = this.scene, C = NV.CONFIG; let n = 0; for (const sl of s.slimes.values()) if (s.rt - sl.lastChat <= C.bossActiveSec) n++; return n; }
  sampleOnline() {
    const C = NV.CONFIG, rt = this.scene.rt;
    if (this.bootRt === undefined) this.bootRt = rt;
    if (this.nextSampleAt !== undefined && rt < this.nextSampleAt) return;
    this.nextSampleAt = rt + C.onlineSampleSec;
    const n = this.onlineNow();
    if (!n) return;   // 沒人在線（例如剛開台還沒人 !加入）就不記，免得開局第一小時被 0 拉低變半價
    (this.onlineHist = this.onlineHist || []).push(n);
    const keep = Math.max(1, Math.round(3600 / C.onlineSampleSec));
    if (this.onlineHist.length > keep) this.onlineHist.splice(0, this.onlineHist.length - keep);
  }
  avgOnline() { const h = this.onlineHist; return h && h.length ? h.reduce((a, b) => a + b, 0) / h.length : this.onlineNow(); }
  // 每次開台（網頁載入）的前 buildCostWarmupSec 秒不打折：大家還在陸續 !加入，人數不準
  costMul() {
    const C = NV.CONFIG;
    if (this.bootRt === undefined || this.scene.rt - this.bootRt < C.buildCostWarmupSec || !(this.onlineHist && this.onlineHist.length)) return 1;
    return Math.min(1, Math.max(C.buildCostMinMul, this.avgOnline() / C.buildCostRefN));
  }

  costText(c) { return Object.keys(c).map((k) => NV.MATERIALS[k].icon + c[k]).join(' '); }

  // 可以投票的選項：下一級還沒到上限、素材夠
  affordableOptions() {
    const out = [];
    for (const d of NV.BUILDING_DEFS) {
      if (!d.vote) continue;
      const next = this.level(d.key) + 1;
      if (next > d.max) continue;
      if (d.key === 'watchtower' && next === 2 && !NV.ZONES[1].unlocked) continue;
      const c = this.cost(d.key, next);
      if (this.canAfford(c)) out.push({ key: d.key, lv: next, cost: c });
    }
    return out;
  }

  // 寶物陳列館：全村（目前在場的薯來姆）收集到的寶物種類 × 每種加成
  museumBonus() {
    const lv = this.level('museum');
    if (!lv) return 0;
    if (this.dirtyMuseum !== false || this.museumKinds === undefined) {
      const kinds = new Set();
      for (const sl of this.scene.slimes.values()) for (const id in sl.treasures || {}) kinds.add(id);
      this.museumKinds = kinds.size;
      this.dirtyMuseum = false;
    }
    return NV.BUILD_FX.museum.per[lv] * this.museumKinds;
  }

  // ---------- 王之雕像 ----------
  // 全村捐金幣累積升階（共 5 階），門檻隨在場人數（至少算 5 人，10 人為基準）
  statueNeed(stage) {
    const C = NV.CONFIG, n = Math.max(5, this.scene.slimes.size);
    return C.statueSteps[stage - 1] * n / 10;
  }

  statueStage() {
    let st = 0;
    while (st < NV.CONFIG.statueSteps.length && this.statueGold >= this.statueNeed(st + 1)) st++;
    return st;
  }

  // 捐 gold 金幣：每捐 1 分鐘收入拿 0.5 分鐘經驗，也算進素材貢獻榜（1 分鐘收入＝1 點）
  donate(sl, gold) {
    const C = NV.CONFIG;
    gold = Math.floor(Math.min(gold, sl.gold));
    if (gold <= 0) return 0;
    const before = this.statueStage();
    sl.gold -= gold;
    this.statueGold += gold;
    const min = gold / C.incomePerMin(sl.level);
    sl.gainExp(C.expPerMin(sl.level) * min * C.statueExpRate);
    sl.matGiven += min * C.statuePoint;
    const after = this.statueStage();
    if (after > before) {
      for (const x of this.scene.slimes.values()) x.recalcStats();
      this.scene.banner2('👑 王之雕像升到第 ' + after + ' 階！全體全能力 +' + Math.round(after * C.statueAll * 100) + '%', 6);
    }
    this.drawStatue();
    return gold;
  }

  drawStatue() {
    const s = this.scene, U = NV.util, C = NV.CONFIG, p = NV.STATUE;
    if (!s.add) return;
    if (this.statueSpr) this.statueSpr.destroy();
    const st = this.statueStage(), max = C.statueSteps.length;
    if (NV.sceneArt && NV.sceneArt.on) {
      const lo = st ? this.statueNeed(st) : 0;
      const r = st < max ? U.clamp((this.statueGold - lo) / (this.statueNeed(st + 1) - lo), 0, 1) : null;
      this.statueSpr = NV.sceneArt.statue(s, p, st, max, r);
      return;
    }
    const g = s.add.graphics();
    g.fillStyle(0x000000, 0.2).fillEllipse(4, 34, 110, 26);
    g.fillStyle(0x9a8a70, 1).fillRoundedRect(-48, 14, 96, 26, 6);                 // 台座
    g.lineStyle(3, 0x2a1d12, 0.8).strokeRoundedRect(-48, 14, 96, 26, 6);
    const shade = [0xb8b0a0, 0xc8b890, 0xd8c070, 0xe8c858, 0xf0cc40, 0xffd34a][st];
    g.fillStyle(shade, 1).fillEllipse(0, -4, 64, 44);                              // 薯來姆身體
    g.lineStyle(3, 0x2a1d12, 0.8).strokeEllipse(0, -4, 64, 44);
    g.fillStyle(0xffd34a, 1).fillTriangle(-18, -22, -10, -40, -2, -22).fillTriangle(-6, -24, 2, -44, 10, -24).fillTriangle(6, -22, 14, -40, 22, -22);  // 王冠
    const t = s.add.text(0, 27, '王之雕像 ' + st + '/' + max, U.textStyle(15, '#fff6e0', { stroke: '#2a1d12', strokeThickness: 3 })).setOrigin(0.5);
    const parts = [g, t];
    if (st < max) {
      const a = st ? this.statueNeed(st) : 0, b = this.statueNeed(st + 1);
      const r = Math.max(0, Math.min(1, (this.statueGold - a) / (b - a)));
      const bar = s.add.graphics();
      bar.fillStyle(0x2a1d12, 0.7).fillRect(-40, 44, 80, 7);
      bar.fillStyle(0xffd34a, 1).fillRect(-39, 45, 78 * r, 5);
      parts.push(bar);
    }
    this.statueSpr = s.add.container(p.x, p.y, parts).setDepth(p.y + 22);
  }

  addMaterial(key, n, sl) {
    this.storage[key] = (this.storage[key] || 0) + n;
    if (sl) sl.matGiven += n;
  }

  // ---------- 建造 ----------
  build(key, locked) {
    const d = this.def(key);
    const next = this.level(key) + 1;
    if (next > d.max) return false;
    const c = locked || this.cost(key, next);
    for (const k of Object.keys(c)) this.storage[k] -= c[k];
    this.levels[key] = next;
    this.applyEffects(key, true);
    if (key === 'museum') { this.dirtyMuseum = true; for (const sl of this.scene.slimes.values()) sl.recalcStats(); }
    this.drawBuilding(key);
    this.scene.banner2(d.name + (next === 1 ? ' 蓋好了！' : ' 升到 ' + next + ' 級！'));
    return true;
  }

  // 建築效果（開區、解鎖等）。announce＝剛蓋好時要不要跳訊息
  applyEffects(key, announce) {
    if (key === 'watchtower') {
      const lv = this.level('watchtower');
      if (lv >= 1) this.scene.unlockZone(2, announce);
      if (lv >= 2) this.scene.unlockZone(3, announce);
    }
  }

  // ---------- 投票 ----------
  update() {
    const C = NV.CONFIG, U = NV.util, rt = this.scene.rt;
    this.sampleOnline();
    if (this.vote) {
      if (rt >= this.vote.endAt) this.closeVote();
      return;
    }
    if (rt < this.nextVoteAt) return;
    const opts = this.affordableOptions();
    if (!opts.length) return;
    // 選了「再存一下」：素材變多到能多蓋一種，或過了一段時間才再問
    if (this.skipSnapshot && opts.length <= this.skipSnapshot.n && rt < this.skipSnapshot.until) return;
    this.startVote(opts);
  }

  startVote(opts) {
    const U = NV.util, C = NV.CONFIG;
    let pick = U.shuffle(opts.slice());
    // 瞭望塔是主要開區手段，夠蓋就一定在選項裡
    const wi = pick.findIndex((o) => o.key === 'watchtower');
    if (wi > 0) pick.unshift(pick.splice(wi, 1)[0]);
    pick = pick.slice(0, 2);
    if (pick.length === 1) pick.push({ skip: true });
    this.vote = { options: pick, ballots: new Map(), endAt: this.scene.rt + C.voteSec, n: opts.length };
    this.skipSnapshot = null;
    this.scene.banner2('🗳 建築投票開始！打 !蓋 1 或 !蓋 2');
  }

  optionName(o) {
    if (o.skip) return '再存一下';
    const d = this.def(o.key);
    const name = o.key === 'food' && o.lv > 2 ? '餐廳' : d.name;
    return name + (o.lv > 1 ? ' → ' + o.lv + ' 級' : '');
  }

  castVote(sl, n) {
    if (!this.vote || !sl) return;
    if (n !== 1 && n !== 2) return;
    this.vote.ballots.set(sl.id, n);
  }

  tally(vote = this.vote) {
    const t = [0, 0];
    for (const v of vote.ballots.values()) t[v - 1]++;
    return t;
  }

  closeVote(forced) {
    const C = NV.CONFIG, U = NV.util;
    const v = this.vote;
    this.vote = null;
    this.nextVoteAt = this.scene.rt + C.voteCooldownSec;
    if (forced === 'veto') { this.scene.banner2('投票被否決了'); this.skipSnapshot = { n: v.n, until: this.scene.rt + C.voteRetrySec }; return; }
    const t = this.tally(v);
    // 沒人投就選 1；平手隨機
    const win = t[0] === t[1] ? (t[0] === 0 ? 0 : U.randInt(0, 1)) : (t[0] > t[1] ? 0 : 1);
    const o = v.options[win];
    if (o.skip) {
      this.skipSnapshot = { n: v.n, until: this.scene.rt + C.voteRetrySec };
      this.scene.banner2('投票結果：再存一下素材');
      return;
    }
    // 投票開始時已鎖價（o.cost），照鎖的價錢蓋
    if (this.canAfford(o.cost) && this.level(o.key) + 1 === o.lv) this.build(o.key, o.cost);
  }

  // 主播／mod：!指定 建築名（素材夠就直接蓋，投票中也可以）
  designate(name) {
    const d = NV.BUILDING_DEFS.find((x) => x.name === name || x.key === name || x.name.startsWith(name));
    if (!d) { this.scene.banner2('找不到建築：' + name); return; }
    const next = this.level(d.key) + 1;
    if (next > d.max) { this.scene.banner2(d.name + ' 已經是最高級'); return; }
    const c = this.cost(d.key, next);
    if (!this.canAfford(c)) { this.scene.banner2(d.name + ' 素材不夠：' + this.costText(c)); return; }
    if (this.vote) { this.vote = null; this.nextVoteAt = this.scene.rt + NV.CONFIG.voteCooldownSec; }
    this.build(d.key);
  }

  // ---------- 畫面 ----------
  posOf(key) {
    const d = this.def(key);
    if (d.x) return { x: d.x, y: d.y, w: d.w || 150, h: d.h || 80 };
    if (this.lots[key] === undefined) {
      const used = new Set(Object.values(this.lots));
      const i = NV.EMPTY_LOTS.findIndex((_, j) => !used.has(j));
      if (i < 0) return null;
      this.lots[key] = i;
    }
    const p = NV.EMPTY_LOTS[this.lots[key]];
    return { x: p.x, y: p.y, w: 150, h: 80 };
  }

  drawAll() {
    this.drawStatue();
    for (const d of NV.BUILDING_DEFS) if (this.level(d.key) > 0) this.drawBuilding(d.key);
    this.drawLots();
  }

  drawLots() {
    const s = this.scene, U = NV.util;
    if (this.lotGfx) this.lotGfx.forEach((o) => o.destroy());
    this.lotGfx = [];
    const used = new Set(Object.values(this.lots));
    NV.EMPTY_LOTS.forEach((p, i) => {
      if (used.has(i)) return;
      if (NV.sceneArt && NV.sceneArt.on) { this.lotGfx.push(...NV.sceneArt.lot(s, p)); return; }
      const g = s.add.graphics().setDepth(-45);
      g.lineStyle(3, 0xd8c4a0, 0.6).strokeRoundedRect(p.x - 70, p.y - 38, 140, 76, 12);
      const t = s.add.text(p.x, p.y, '空地', U.textStyle(18, '#d8c4a0')).setOrigin(0.5).setDepth(-40).setAlpha(0.7);
      this.lotGfx.push(g, t);
    });
  }

  drawBuilding(key) {
    const s = this.scene, U = NV.util, d = this.def(key);
    const p = this.posOf(key);
    if (!p) return;
    if (this.sprites[key]) this.sprites[key].destroy();
    const lv = this.level(key);
    const shown = key === 'food' && lv >= 2 ? '餐廳' : d.name;   // 小吃攤 2 級起變餐廳
    const drawn = NV.sceneArt && NV.sceneArt.on && NV.sceneArt.building(s, d, lv, p, shown);
    if (drawn) { this.sprites[key] = drawn; this.drawLots(); return; }
    const g = s.add.graphics();
    g.fillStyle(0x000000, 0.2).fillRoundedRect(-p.w / 2 + 6, -p.h / 2 + 8, p.w, p.h, 14);
    g.fillStyle(d.color, 1).fillRoundedRect(-p.w / 2, -p.h / 2, p.w, p.h, 14);
    g.lineStyle(4, 0x2a1d12, 0.8).strokeRoundedRect(-p.w / 2, -p.h / 2, p.w, p.h, 14);
    const name = s.add.text(0, d.max > 1 ? -8 : 0, shown, U.textStyle(22, '#3a2818', { stroke: '#fff6e0', strokeThickness: 4 })).setOrigin(0.5);
    const parts = [g, name];
    if (d.max > 1) parts.push(s.add.text(0, 20, 'Lv' + lv, U.textStyle(16, '#3a2818', { stroke: '#fff6e0', strokeThickness: 3 })).setOrigin(0.5));
    this.sprites[key] = s.add.container(p.x, p.y, parts).setDepth(-42);
    this.drawLots();
  }

  // ---------- 存檔 ----------
  serialize() {
    return { storage: this.storage, levels: this.levels, lots: this.lots, statueGold: this.statueGold };
  }

  load(d) {
    if (!d) return;
    Object.assign(this.storage, d.storage || {});
    Object.assign(this.levels, d.levels || {});
    this.lots = d.lots || {};
    this.statueGold = d.statueGold || 0;
    for (const s of Object.values(this.sprites)) s.destroy();
    this.sprites = {};
    this.drawAll();
    for (const k of Object.keys(this.levels)) this.applyEffects(k, false);
  }
};
