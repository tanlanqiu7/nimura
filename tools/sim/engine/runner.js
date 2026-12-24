// 跑「一局」：整局（season）、頭目戰（fight）、組隊（party）。回傳可以 JSON 化的結果。
// 一個 variant（劇本展開後的一組條件）＋一個種子 → 一個結果。多局、平行、彙整由 pool.js / cli.js 處理。
const { World } = require('./world');
const { Audience } = require('../audience/viewers');
const { buildBehaviors } = require('../behaviors');
const { buildProbes } = require('../probes');
const setup = require('./setup');
const S = require('./stats');

function newWorld(v, seed) {
  return new World({ seed, ref: v.ref, patches: v.patches, patch: v.patch, speed: v.speed, test: v.test });
}

// ---------------- 整局 ----------------
// stopAt(event) 回傳 true 時提早停下並回傳當下的世界（給「從真實存檔開打」用）
function runSeason(v, seed, { stopAt } = {}) {
  let w = newWorld(v, seed);
  const a = new Audience(w, { viewers: v.viewers, groups: v.audience && v.audience.groups, online: v.audience && v.audience.online, joinSpread: v.audience && v.audience.joinSpread });
  const listeners = [];
  const groupOf = (id) => { const x = a.byId(id); return x ? x.group.key : 'other'; };
  const run = {
    groups: a.groups, audience: a, groupOf,
    slimesOf: (w, g) => w.slimes.filter((x) => groupOf(x.id) === g),
    emit: (name, data) => { for (const f of listeners) f(name, data); },
  };
  const beh = buildBehaviors(v.behaviors, v.extraBehaviors);
  const timers = [];
  const gctx = beh.group.map(({ b, o }) => {
    const c = { b, o, state: {}, a, emit: run.emit, later: (sec, fn) => timers.push({ at: w.rt + sec, fn }) };
    Object.defineProperties(c, { w: { get: () => w }, s: { get: () => w.s }, NV: { get: () => w.NV }, C: { get: () => w.C }, U: { get: () => w.U } });
    if (b.init) b.init(c);
    return c;
  });
  listeners.push((name, data) => { for (const c of gctx) { const f = c.b['on' + name[0].toUpperCase() + name.slice(1)]; if (f) f(c, data); } });
  const probes = buildProbes(v.probes, v.extraProbes).map((p) => ({ p, inst: p.create(run) }));
  let stopped = null;
  const attach = (w) => {
    w.wrap('BossFight.end', (next, self, args) => { const r = next(); run.emit('bossEnd', { zone: self.def.zone, won: !!args[0] }); return r; });
    for (const { inst } of probes) if (inst.attach) inst.attach(w);
  };
  if (stopAt) listeners.push((name, data) => { if (!stopped && stopAt(name, data, w)) stopped = { name, data }; });
  attach(w);

  const onAct = (viewer) => {
    const sl = a.slimeOf(viewer); if (!sl) return;
    const ctx = { w, a, v: viewer, sl, s: w.s, C: w.C, NV: w.NV, U: w.U };
    for (const { b, o } of beh.viewer) b.act(ctx, o);
  };
  const onSecond = (w) => {
    a.tick(onAct);
    for (const c of gctx) { if (c.b.onSecond) c.b.onSecond(c); if (c.b.tick) c.b.tick(c); }
    for (let i = timers.length - 1; i >= 0; i--) if (w.rt >= timers[i].at) { const t = timers.splice(i, 1)[0]; t.fn(); }
    for (const { inst } of probes) if (inst.second) inst.second(w);
    if (v.everySecond) v.everySecond(w, a);
    if (stopAt && !stopped && stopAt('second', null, w)) stopped = { name: 'second' };
  };

  const sessions = v.sessions || [v.hours || 25];
  let error = null;
  try {
    for (let si = 0; si < sessions.length; si++) {
      if (si > 0) {
        // 下一場：照遊戲的 !存檔 → 重新開網頁 → !讀檔（短局多場、永久版都是這樣接續）
        const data = w.save(), base = w.H;
        w = newWorld(v, seed * 1000 + si); w.baseHours = base; w.load(data);
        attach(w); a.w = w; a.restart(); timers.length = 0;
        for (const c of gctx) if (c.b.onSession) c.b.onSession(c);
        run.emit('session', { index: si });
      }
      const end = w.t + sessions[si] * 3600e3;
      while (w.t < end && !stopped) w.run(1000, onSecond);
      if (stopped) break;
    }
  } catch (e) { error = (e && e.stack) || String(e); }
  if (stopAt) return { world: w, audience: a, stopped, error };
  const data = {};
  if (!error) for (const { p, inst } of probes) { try { data[p.key] = inst.finish ? inst.finish(w) : null; } catch (e) { error = 'finish ' + p.key + ': ' + e.stack; } }
  return { seed, data, warnings: [...new Set(w.warnings)], error, hours: w.H };
}

// ---------------- 頭目戰 ----------------
// 起點有兩種：
//   from: 'setup'（預設）→ 照 setup 指定的狀態（建築、等級、裝備、寶物…）
//   from: { season: {...整局劇本}, at: 'summon:3' | 'hour:14' | (name, data, w) => bool } → 先跑整局，在那一刻存下「真實狀態」再開打
// 每個種子做一個起點，從起點分身打 repsPerStart 場
function runFight(v, seed) {
  const f = v.fight || {};
  let base, groupOf = () => 'semi', startInfo = {};
  if (v.from && v.from.season) {
    // 暫時改的數值／git 版本要帶進起點那一局，不然反推、比較改頭目數值會完全沒效果
    const sv = Object.assign({}, v.from.season, { probes: [], ref: v.ref, patch: v.patch,
      patches: Object.assign({}, v.from.season.patches, v.patches) });
    const r = runSeason(sv, seed, { stopAt: parseTrigger(v.from.at) });
    if (r.error) return { seed, error: r.error, fights: [] };
    if (!r.stopped) return { seed, fights: [], error: null, note: '整局跑完都沒到起點（' + v.from.at + '）' };
    base = r.world; groupOf = (id) => { const x = r.audience.byId(id); return x ? x.group.key : 'other'; };
    startInfo = { hour: +base.H.toFixed(2), medianLv: S.median(base.slimes.map((x) => x.level)) };
  } else {
    base = newWorld(v, seed);
    setup.apply(base, v.setup || {});
    groupOf = (id) => base.groupMap[id] || 'semi';
  }
  const fights = [];
  const reps = v.repsPerStart || 1;
  let error = null;
  try {
    for (let k = 0; k < reps; k++) {
      const w = base.fork(seed * 7919 + k);
      if (v.setupEach) setup.apply(w, v.setupEach, { keepVillage: true });
      fights.push(Object.assign(fightOnce(w, Object.assign({ natural: !!(v.from && v.from.season) && !v.setupEach }, f), groupOf), startInfo));
    }
  } catch (e) { error = e.stack || String(e); }
  return { seed, fights, error, warnings: [...new Set(base.warnings)] };
}

// natural：從真實狀態開打時不重設任何東西，照假觀眾平常的做法（錢夠的人 !喝 詛咒，再由幾個人打 !boss）
function fightOnce(w, f, groupOf) {
  const zone = f.boss || 3, C = w.C, s = w.s;
  w.enter();
  if (f.natural) return fightNatural(w, f, groupOf, zone);
  if (s.events && s.events.cur) s.events.end(true);
  if (f.noEvents !== false) s.events.update = () => {};
  const all = w.slimes;
  for (const x of all) { if (!x.alive) x.revive(1); if (x.battle) x.leaveBattle(); x.hp = x.stats.maxHp; x.setState('hunting'); }
  // 參戰人數：fighters 指定時只讓前 N 隻「在線」，其他設成很久沒講話（遊戲規則：1 小時內講過話才會去集合）
  let fighters = all;
  if (f.fighters) { fighters = all.slice(0, f.fighters); all.forEach((x, i) => { x.lastChat = i < f.fighters ? s.rt : -1e9; }); }
  else fighters = all.filter((x) => s.rt - x.lastChat <= C.bossActiveSec);
  for (const x of fighters) { x.lastChat = s.rt; x.talk && x.talk(); }
  if (f.curse !== false) for (const x of fighters) if (groupOf(x.id) !== 'lurk') {
    if (f.giveGold) { x.gold = Math.max(x.gold, x.income(f.giveGold)); x.buySpecial('詛咒', true, 'potion'); }   // 給錢＝假設捨得花
    else if (x.gold > x.income(f.curseIncomeMin || 60)) x.buySpecial('詛咒', true, 'potion');
  }
  s.refreshStats();
  let res = null, minHp = 1;
  w.wrap('BossFight.end', (next, self, args) => {
    const alive = fighters.filter((x) => x.alive).length;
    res = { won: !!args[0], left: Math.round(Math.max(0, self.boss.hp) / self.boss.maxHp * 100), alive, n: [...self.stat.keys()].length };
    return next();
  });
  const t0 = s.rt;
  s.bossMgr.cooldownUntil = 0;
  w.streamer('!召喚 ' + zone);
  w.runUntil(() => res && !s.boss, (f.maxMin || 20) * 60e3, (w) => { const b = s.boss && s.boss.fight; if (b && b.boss) minHp = Math.min(minHp, b.boss.hp / b.boss.maxHp); });
  if (!res) return { won: false, left: Math.round(minHp * 100), alive: 0, n: fighters.length, min: +((s.rt - t0) / 60).toFixed(1), timeout: true };
  return Object.assign(res, { min: +((s.rt - t0) / 60).toFixed(1), lv: S.median(fighters.map((x) => x.level)), jobs: fighters.map((x) => x.job).join(',') });
}

function fightNatural(w, f, groupOf, zone) {
  const s = w.s, C = w.C;
  const online = w.slimes.filter((x) => s.rt - x.lastChat <= C.bossActiveSec);
  const name = (x) => x.name;
  if (f.curse !== false) for (const x of online) if (groupOf(x.id) !== 'lurk' && !x.rbuff('curse') && x.gold > x.income(f.curseIncomeMin || 60)) w.chat(x.id, name(x), '!喝 詛咒');
  let res = null, minHp = 1;
  w.wrap('BossFight.end', (next, self, args) => {
    res = { won: !!args[0], left: Math.round(Math.max(0, self.boss.hp) / self.boss.maxHp * 100), n: [...self.stat.keys()].length, alive: [...self.stat.keys()].filter((x) => x.alive).length };
    return next();
  });
  const t0 = s.rt;
  const order = online.slice().sort((a, b) => ({ active: 0, semi: 1, lurk: 2 }[groupOf(a.id)] ?? 3) - ({ active: 0, semi: 1, lurk: 2 }[groupOf(b.id)] ?? 3));
  const need = C.bossSummonNeed || 1;
  w.run(6000);   // 喝完隔幾秒再召喚（指令冷卻）
  if (order.length >= need) order.slice(0, need).forEach((x) => w.chat(x.id, name(x), '!boss ' + zone)); else w.streamer('!召喚 ' + zone);
  w.runUntil(() => res && !s.boss, (f.maxMin || 20) * 60e3, () => { const b = s.boss && s.boss.fight; if (b && b.boss) minHp = Math.min(minHp, b.boss.hp / b.boss.maxHp); });
  if (!res) return { won: false, left: Math.round(minHp * 100), alive: 0, n: 0, min: +((s.rt - t0) / 60).toFixed(1), timeout: true, noStart: !s.boss };
  return Object.assign(res, { min: +((s.rt - t0) / 60).toFixed(1), lv: S.median(online.map((x) => x.level)) });
}

function parseTrigger(at) {
  if (typeof at === 'function') return at;
  const [kind, val] = String(at).split(':');
  if (kind === 'summon') return (name, data) => name === 'summon' && data.zone === +val;
  if (kind === 'hour') return (name, data, w) => name === 'second' && w.H >= +val;
  if (kind === 'level') return (name, data, w) => name === 'second' && S.median(w.slimes.map((x) => x.level)) >= +val;
  throw new Error('看不懂的起點：' + at + '（可用 summon:3、hour:14、level:45 或函式）');
}

// ---------------- 組隊（職業平衡、經驗分成） ----------------
// party: { comps: ['knight,priest,wizard', 'wizard*6'], level: 45, minutes: 30 }
function runParty(v, seed) {
  const p = v.party || {};
  const out = [];
  let error = null, warnings = [];
  try {
    for (const comp of p.comps) {
      const jobs = expandComp(comp);
      const w = newWorld(v, seed);
      const r = partyOnce(w, jobs, p);
      warnings = warnings.concat(w.warnings);
      out.push(Object.assign({ comp }, r));
    }
  } catch (e) { error = e.stack || String(e); }
  return { seed, comps: out, error, warnings: [...new Set(warnings)] };
}
function expandComp(c) { return c.split(',').flatMap((x) => { const [j, n] = x.trim().split('*'); return Array(+(n || 1)).fill(j); }); }

function partyOnce(w, jobs, p) {
  const s = w.s, C = w.C, NV = w.NV, L = p.level || 45;
  const zone = p.zone || (L >= 30 ? 3 : L >= 15 ? 2 : 1);
  setup.apply(w, { buildings: p.buildings || { smithy: 'max', watchtower: 'max' }, noVillageUpdate: true, noEvents: true });
  C.expToNext = () => 1e12;   // 不升級，固定等級量經驗
  const SH = {}, D = {}; let K = 0;
  w.wrap('Battle.killMonster', (next, self, args) => {
    const mem = self.members;
    if (!self.isBoss && mem.length > 1 && typeof self.expShare === 'function') for (const x of mem) { const e = (SH[x.job] = SH[x.job] || { n: 0, share: 0 }); e.n++; e.share += self.expShare(x, mem) * mem.length; }
    return next();
  });
  w.wrap('Slime.setState', (next, self, args) => { if (args[0] === 'ghost' && self.state !== 'ghost') D[self.job] = (D[self.job] || 0) + 1; return next(); });
  w.wrap('Battle.kite', (next) => { const r = next(); if (r) K++; return r; });
  jobs.forEach((j, i) => w.chat('p' + i, '隊員' + (i + 1), '!加入'));
  const list = w.slimes;
  list.forEach((x, i) => {
    x.job = jobs[i]; if (!p.talents) x.talents = []; x.setLevel(L); x.zone = zone;
    const t = s.maxEquipTier(x); for (const k of NV.EQUIP_SLOTS) x.equip[k] = t;
    x.recalcStats(); x.hp = x.stats.maxHp;
  });
  s.refreshStats();
  const MIN = p.minutes || 30;
  w.run(MIN * 60e3, (w) => { if (w.t % 300000 === 0) for (const x of list) { x.lastChat = s.rt; x.talk(); } });
  const per = {};
  list.forEach((x) => { (per[x.job] = per[x.job] || []).push(x.exp / MIN * 60); });
  return {
    expH: S.mean(list.map((x) => x.exp)) / MIN * 60, deathsH: Object.values(D).reduce((a, b) => a + b, 0) / list.length / MIN * 60,
    kitesH: K / list.length / MIN * 60, killsMin: S.mean(list.map((x) => x.kills)) / MIN, goldMin: S.mean(list.map((x) => x.gold)) / MIN,
    perJob: Object.fromEntries(Object.entries(per).map(([j, a]) => [j, { expH: S.mean(a), deathsH: (D[j] || 0) / a.length / MIN * 60, share: SH[j] ? SH[j].share / SH[j].n : null }])),
  };
}

function runOne(v, seed) {
  const type = v.type || 'season';
  if (type === 'season') return runSeason(v, seed);
  if (type === 'fight') return runFight(v, seed);
  if (type === 'party') return runParty(v, seed);
  throw new Error('不認得的劇本類型 ' + type);
}

module.exports = { runOne, runSeason, runFight, runParty, fightOnce, parseTrigger };
