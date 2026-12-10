// 皮卡卡固定標準狀態測試（第七輪）：不跑整局，直接把村子設成「標準狀態」再打皮卡卡。
// 標準狀態：建築全滿、王之雕像 STATUE 階（預設 3）、不帶天賦、二轉職業隨機、
// 寶物從 PROFILES（season.js 印出的 R7 ends，多局合併的 JSON 陣列）每場每隻隨機抽一份，等於「平均寶物數」。
// BOSS=2 改打千松雷；LEVELS='{"temple":2,...}' 指定建築等級（預設全滿）。
// 另外可用 HPMUL（皮卡卡血量倍率，預設用 data.js 的 0.95）、CFG（暫時改 config）。
// 一次跑太多場 Chromium 會當掉，每次 60 場左右比較穩。
// 用法：MULS=3.5,4,4.5,5 LVS=45,48 NS=6,8,10 REPS=10 PROFILES=tools/pika_profiles.json node tools/pika.js（第七輪 5 局合併的寶物）
const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');
const list = (v, d) => (v || d).split(',').filter(Boolean).map(Number);
(async () => {
  const MULS = list(process.env.MULS, '4'), LVS = list(process.env.LVS, '45'), NS = list(process.env.NS, '6,8,10');
  const REPS = parseInt(process.env.REPS || '10', 10), STATUE = parseInt(process.env.STATUE || '3', 10);
  const PROFILES = process.env.PROFILES ? JSON.parse(fs.readFileSync(process.env.PROFILES, 'utf-8')) : [];
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 640, height: 360 } });
  p.on('pageerror', (e) => console.log('ERR', e.message));
  await p.goto('file://' + path.resolve(__dirname, '../index.html'));
  await p.waitForFunction(() => window.NV && NV.scene && NV.scene.village);
  const out = await p.evaluate(([MULS, LVS, NS, REPS, STATUE, PROFILES, NOSPECIAL, CFG, HPMUL, BOSS, LEVELS]) => {
    const s = NV.scene, U = NV.util, C = NV.CONFIG; s.game.loop.sleep();
    Object.assign(C, CFG); if (HPMUL) NV.BOSSES[BOSS - 1].hpMul = HPMUL;   // CFG='{"bossTimeLimitSec":360}'、HPMUL=1.1
    s.floatText = () => {}; s.log = () => {}; s.banner2 = () => {};
    s.tweens.add = () => ({ remove() {}, isPlaying() { return false; }, pause() {}, resume() {} });
    s.events.update = () => {};                 // 測試中不出隨機事件
    const N = Math.max(...NS);
    s.addBots(N);
    const all = [...s.slimes.values()];
    all.forEach((x, i) => { const f = i / N; x.kind = f < 0.3 ? 'active' : f < 0.8 ? 'semi' : 'lurk'; });
    // 建築全滿、開三區
    const V = s.village;
    for (const d of NV.BUILDING_DEFS) { V.levels[d.key] = LEVELS ? (LEVELS[d.key] || 0) : d.max; V.applyEffects(d.key, false); }
    if (!NV.ZONES[2].unlocked) { V.levels.watchtower = 2; V.applyEffects('watchtower', false); }
    V.dirtyMuseum = true;
    V.statueGold = STATUE ? V.statueNeed(STATUE) : 0;
    const TIER2 = NV.FIRST_JOBS.flatMap((j) => NV.JOBS[j].next);
    const pk = NV.BOSSES[BOSS - 1];
    const res = [];
    let t = 0; const step = 100;
    for (const MUL of MULS) for (const PN of NS) for (const L of LVS) for (let k = 0; k < REPS; k++) {
      C.pikaThunderMul = MUL;
      for (const x of all) {
        if (!x.alive) x.revive(1);
        x.talents = [];
        const pr = PROFILES.length ? U.pick(PROFILES) : { treasures: {}, relic: 0 };
        x.treasures = Object.assign({}, pr.treasures); x.relic = pr.relic || 0;
        s.setJob(x, U.pick(TIER2));
        x.setLevel(L); const tier = s.maxEquipTier(x); for (const q of NV.EQUIP_SLOTS) x.equip[q] = tier;
        x.rbuffs = {}; x.choco = false; x.curseOn = false;
        V.dirtyMuseum = true; x.recalcStats();
        x.hp = x.stats.maxHp; x.potions = x.stats.potionMax; x.food = 100; x.mood = 80; x.lastChat = s.rt; x.talk();
        if (x.battle) x.leaveBattle(); x.setState('hunting');
      }
      all.forEach((x, i) => { if (i >= PN) x.lastChat = -1e9; });
      const fighters = all.slice(0, PN);
      if (!NOSPECIAL) fighters.forEach((x) => { if (x.kind !== 'lurk') { x.gold = Math.max(x.gold, x.income(60)); x.buySpecial('詛咒', true, 'potion'); } });
      V.dirtyMuseum = true; for (const x of all) x.recalcStats();
      s.refreshStats();
      const treas = fighters.reduce((a, x) => a + Object.keys(x.treasures).length, 0) / PN;
      s.bossMgr.cooldownUntil = 0;
      let r = null; let lastHp = 1;
      s.showBossResult = (q) => { r = { won: q.won }; };
      const t0 = s.rt; s.bossMgr.force(BOSS);
      let guard = 0;
      while ((s.boss || !r) && guard < 20 * 60 * 10) {
        const bf = s.boss && s.boss.fight; if (bf && bf.boss) lastHp = Math.max(0, bf.boss.hp) / bf.boss.maxHp;
        s.update(t, step); t += step; guard++;
      }
      res.push({ MUL, PN, L, won: r ? r.won : false, left: Math.round(lastHp * 100), alive: fighters.filter((x) => x.alive).length,
        min: +((s.rt - t0) / 60).toFixed(1), treas: +treas.toFixed(1), jobs: fighters.map((x) => x.job).join(',') });
      for (let i = 0; i < 600; i++) { s.update(t, step); t += step; }
    }
    return res;
  }, [MULS, LVS, NS, REPS, STATUE, PROFILES, !!process.env.NOSPECIAL, JSON.parse(process.env.CFG || '{}'), parseFloat(process.env.HPMUL || '0'), parseInt(process.env.BOSS || '3', 10), process.env.LEVELS ? JSON.parse(process.env.LEVELS) : null]);
  const g = {};
  for (const x of out) { const k = '×' + x.MUL + ' ' + x.PN + '人 Lv' + x.L; (g[k] = g[k] || []).push(x); }
  for (const k in g) {
    const a = g[k], w = a.filter((x) => x.won).length, lose = a.filter((x) => !x.won);
    const wipe = lose.filter((x) => x.alive === 0).length;
    console.log(k + ' 勝 ' + w + '/' + a.length + '　敗：全滅 ' + wipe + '、時間到 ' + (lose.length - wipe)
      + (lose.length ? '（剩血中位數 ' + U_med(lose.map((x) => x.left)) + '%）' : '') + '　結束時活著 ' + (a.reduce((s, x) => s + x.alive, 0) / a.length).toFixed(1) + ' 人　平均寶物 ' + (a.reduce((s, x) => s + x.treas, 0) / a.length).toFixed(1));
  }
  console.log('PIKASTD ' + JSON.stringify(out));
  await b.close();
})();
function U_med(a) { const b = a.slice().sort((x, y) => x - y); return b[Math.floor(b.length / 2)]; }
