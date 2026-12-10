// 職業平衡模擬：同職業 N 隻鎖在固定等級、穿滿當級裝備，量每小時經驗、金幣、倒地次數
// 用法：node tools/jobs.js [人數=5] [分鐘=30]
const { chromium } = require('playwright');
const path = require('path');
(async () => {
  const N = parseInt(process.argv[2] || '5', 10), MIN = parseInt(process.argv[3] || '30', 10);
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 640, height: 360 } });
  p.on('pageerror', (e) => console.log('ERR', e.message));
  await p.goto('file://' + path.resolve(__dirname, '../index.html'));
  await p.waitForFunction(() => window.NV && NV.scene && NV.scene.village);
  // 第三個參數可指定等級（逗號分隔），例如 12 或 25,45
  const only = (process.argv[4] || '12,25,35,45').split(',').map(Number);
  const cases = [];
  if (only.includes(12)) for (const j of ['novice', 'guard', 'archer', 'scholar', 'rogue']) cases.push([j, 12, 1]);
  for (const j of ['knight', 'warrior', 'ranger', 'hunter', 'wizard', 'priest', 'assassin', 'ninja']) {
    for (const [L, z] of [[25, 2], [35, 2], [45, 3]]) if (only.includes(L)) cases.push([j, L, z]);
  }
  const rows = [];
  for (const [job, L, zone] of cases) {
    const r = await p.evaluate(([job, L, zone, N, MIN]) => {
      const s = NV.scene; s.game.loop.sleep();
      for (const x of s.slimes.values()) x.destroy(); s.slimes.clear();
      s.battles.forEach((b) => b.done || b.finish(false)); s.battles = [];
      s.floatText = () => {}; s.log = () => {}; s.banner2 = () => {};
      s.tweens.add = () => ({ remove() {}, isPlaying() { return false; }, pause() {}, resume() {} });
      s.village.levels.smithy = 4; s.village.levels.watchtower = 2; s.village.applyEffects('watchtower');
      s.village.update = () => {}; s.events.update = () => {};   // 不出隨機事件，只比職業
      const oldE = NV.CONFIG.expToNext; NV.CONFIG.expToNext = () => 1e12;
      let D = 0; const o = NV.Slime.prototype.setState;
      NV.Slime.prototype.setState = function (st) { if (st === 'ghost') D++; return o.call(this, st); };
      s.addBots(N);
      for (const x of s.slimes.values()) {
        x.job = job; x.talents = []; x.setLevel(L); x.zone = zone;   // 拿掉天賦，只比職業
        const t = s.maxEquipTier(x); for (const k of NV.EQUIP_SLOTS) x.equip[k] = t;
        x.recalcStats(); x.hp = x.stats.maxHp; x.updateLabel();
      }
      s.refreshStats();
      let t = 0; const T = MIN * 60 * 1000;
      while (t < T) { s.update(t, 100); t += 100; if (t % 300000 === 0) for (const x of s.slimes.values()) { x.lastChat = s.rt; x.talk(); } }
      const list = [...s.slimes.values()];
      const exp = list.reduce((a, x) => a + x.exp, 0) / N, gold = list.reduce((a, x) => a + x.gold, 0) / N;
      const kills = list.reduce((a, x) => a + x.kills, 0) / N;
      NV.CONFIG.expToNext = oldE; NV.Slime.prototype.setState = o;
      return { job: NV.JOBS[job].name, L, zone, expH: Math.round(exp / MIN * 60), goldMin: +(gold / MIN).toFixed(1), killsMin: +(kills / MIN).toFixed(2), deathsH: +(D / N / MIN * 60).toFixed(1) };
    }, [job, L, zone, N, MIN]);
    rows.push(r);
    console.log(JSON.stringify(r));
  }
  await b.close();
})();
