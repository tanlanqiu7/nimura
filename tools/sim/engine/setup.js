// 手動設定遊戲狀態（固定狀態測試用）。每一項都可省略。
// {
//   viewers: 10,                       // 沒有薯來姆時先加入幾隻（分組照 30/50/20）
//   buildings: 'max' | { smithy: 'max', temple: 2 },   // 建築等級（'max' 全滿）
//   statue: 3,                         // 王之雕像階段
//   level: 45, jobs: 'tier2' | 'tier1' | ['knight', ...], gear: 'max' | 0～N（裝備階）,
//   talents: 'none' | 'keep', treasures: 'none' | 'keep' | [寶物分布...] | '檔案.json',
//   noVillageUpdate: true, noEvents: true,
// }
const fs = require('fs');
const path = require('path');

function apply(w, spec = {}, opts = {}) {
  w.enter();
  const s = w.s, NV = w.NV, V = s.village, U = w.U;
  if (spec.viewers && !s.slimes.size) {
    for (let i = 0; i < spec.viewers; i++) w.chat('v' + String(i + 1).padStart(3, '0'), '測試薯' + (i + 1), '!加入');
  }
  const all = w.slimes;
  w.groupMap = w.groupMap || {};
  all.forEach((x, i) => { if (!w.groupMap[x.id]) { const f = i / all.length; w.groupMap[x.id] = f < 0.3 ? 'active' : f < 0.8 ? 'semi' : 'lurk'; } });
  if (spec.buildings && !opts.keepVillage) {
    const want = spec.buildings === 'max' ? Object.fromEntries(NV.BUILDING_DEFS.map((d) => [d.key, 'max'])) : spec.buildings;
    for (const d of NV.BUILDING_DEFS) {
      if (!(d.key in want) && spec.buildingsOthers !== 'zero') continue;
      const lv = want[d.key] === 'max' ? d.max : (want[d.key] || 0);
      V.levels[d.key] = lv; V.applyEffects(d.key, false);
    }
    V.dirtyMuseum = true;
  }
  if (spec.statue != null && !opts.keepVillage) V.statueGold = spec.statue ? V.statueNeed(spec.statue) : 0;
  if (spec.noVillageUpdate) V.update = () => {};
  if (spec.noEvents && s.events) s.events.update = () => {};
  const profiles = loadProfiles(spec.treasures);
  const tierJobs = (t) => t === 1 ? NV.FIRST_JOBS : NV.FIRST_JOBS.flatMap((j) => NV.JOBS[j].next);
  all.forEach((x, i) => {
    if (!x.alive) x.revive(1);
    if (spec.talents === 'none') x.talents = [];
    if (profiles === 'none') { x.treasures = {}; x.relic = 0; }
    else if (Array.isArray(profiles) && profiles.length) { const pr = U.pick(profiles); x.treasures = Object.assign({}, pr.treasures); x.relic = pr.relic || 0; }
    if (spec.jobs) {
      const job = Array.isArray(spec.jobs) ? spec.jobs[i % spec.jobs.length] : U.pick(tierJobs(spec.jobs === 'tier1' ? 1 : 2));
      s.setJob(x, job);
    }
    if (spec.level) x.setLevel(spec.level);
    if (spec.gear != null) { const t = spec.gear === 'max' ? s.maxEquipTier(x) : spec.gear; for (const q of NV.EQUIP_SLOTS) x.equip[q] = t; }
    x.rbuffs = {}; x.choco = false; x.curseOn = false;
    V.dirtyMuseum = true; x.recalcStats();
    x.hp = x.stats.maxHp; x.potions = x.stats.potionMax; x.food = 100; x.mood = 80; x.lastChat = s.rt;
  });
  s.refreshStats();
}

function loadProfiles(t) {
  if (!t || t === 'keep') return null;
  if (t === 'none') return 'none';
  if (Array.isArray(t)) return t;
  const p = path.isAbsolute(t) ? t : path.resolve(__dirname, '..', t);
  return JSON.parse(fs.readFileSync(p, 'utf8'));
}

module.exports = { apply };
