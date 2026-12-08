// 整局節奏模擬：N 隻假觀眾從 Lv1 開始玩 H 小時，自動轉職、買裝、換區、投票、召喚頭目
// 用法：node tools/season.js [人數=8] [小時=25]
const { chromium } = require('playwright');
const path = require('path');
(async () => {
  const N = parseInt(process.argv[2] || '8', 10), H = parseFloat(process.argv[3] || '25');
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 640, height: 360 } });
  p.on('pageerror', (e) => console.log('ERR', e.message));
  p.on('console', (m) => console.log(m.text()));
  await p.goto('file://' + path.resolve(__dirname, '../index.html'));
  await p.waitForFunction(() => window.NV && NV.scene && NV.scene.village);
  const r = await p.evaluate(([N, H]) => {
    const s = NV.scene, U = NV.util, C = NV.CONFIG; s.game.loop.sleep();
    const events = [];
    const T = () => +(s.rt / 3600).toFixed(2);
    s.floatText = () => {}; s.log = () => {};
    s.banner2 = (m) => { if (!/投票開始|召喚 .* 中/.test(m)) events.push(T() + 'h ' + m); };
    s.showBossResult = (r) => events.push(T() + 'h 頭目結果 ' + (r.won ? '勝' : '敗') + ' 參加' + r.n + ' 剩血' + Math.round(s.bossHpLeft * 100) + '%');
    s.tweens.add = () => ({ remove() {}, isPlaying() { return false; }, pause() {}, resume() {} });
    let D = 0; const o = NV.Slime.prototype.setState;
    NV.Slime.prototype.setState = function (st) { if (st === 'ghost') D++; return o.call(this, st); };
    const oe = NV.BossFight.prototype.end;
    NV.BossFight.prototype.end = function (won) { s.bossHpLeft = this.boss.hp / this.boss.maxHp; return oe.call(this, won); };
    // 寶物掉落統計：各區「人在該區的時間」與掉到的寶物數
    const zoneSec = { 1: 0, 2: 0, 3: 0 }, drops = { zone: { 1: 0, 2: 0, 3: 0 }, any: { 1: 0, 2: 0, 3: 0 }, boss: 0, other: 0 };
    const og = NV.Slime.prototype.giveTreasure;
    NV.Slime.prototype.giveTreasure = function (id, from) {
      const t = NV.treasureDef(id), z = s.zoneAt(this);
      if (from) drops[t.src === 'boss' ? 'boss' : 'other']++;
      else if (t.src === 'any') drops.any[z] = (drops.any[z] || 0) + 1;
      else drops.zone[t.src]++;
      return og.call(this, id, from);
    };
    const evs = {};
    const ost = NV.EventManager.prototype.start;
    NV.EventManager.prototype.start = function (k) { evs[k] = (evs[k] || 0) + 1; return ost.call(this, k); };
    s.addBots(N);
    const hit = {}, deaths = [], mats = [];
    let t = 0, lastD = 0;
    const step = 100, end = H * 3600 * 1000;
    while (t < end) {
      s.update(t, step); t += step;
      if (t % 1000 === 0) for (const x of s.slimes.values()) { const z = s.zoneAt(x); if (z && ['hunting', 'fighting'].includes(x.state)) zoneSec[z]++; }
      // 每 5 分鐘：大家在聊天室講句話（常駐觀眾）
      if (t % (5 * 60 * 1000) === 0) for (const x of s.slimes.values()) { x.lastChat = s.rt; x.talk(); }
      if (t % 2000 === 0) {
        s.refreshStats();
        const lv = Math.floor(s.medianLevel);
        for (let L = 1; L <= lv; L++) if (!hit[L]) hit[L] = T();
      }
      // 每 10 分鐘：觀眾做決定
      if (t % (10 * 60 * 1000) === 0) {
        for (const x of s.slimes.values()) {
          if (x.job === 'novice' && x.level >= C.job1Level) s.setJob(x, U.pick(NV.FIRST_JOBS));
          if (NV.JOBS[x.job].tier === 1 && x.level >= C.job2Level && s.village.level('guild')) s.setJob(x, U.pick(NV.JOBS[x.job].next));
          s.cmdBuy(x, true);
          let z = 1;
          if (NV.ZONES[1].unlocked && x.level >= 15) z = 2;
          if (NV.ZONES[2].unlocked && x.level >= 30) z = 3;
          if (z !== x.zone) s.cmdHunt(x, String(z));
        }
        const lv = s.medianLevel;
        if (!s.boss && s.village.level('altar') && s.rt >= s.bossMgr.cooldownUntil) {
          for (const bd of NV.BOSSES.slice().reverse()) {
            if (NV.ZONES[bd.zone - 1].unlocked && lv >= bd.lv - 2) { s.bossMgr.start(bd.zone); events.push(T() + 'h 召喚 ' + bd.short + '（中位數 Lv' + Math.floor(lv) + '）'); break; }
          }
        }
      }
      if (s.village.vote && !s.village.vote.ballots.size) {
        for (const x of s.slimes.values()) s.village.castVote(x, U.randInt(1, 2));
      }
      if (t % (3600 * 1000) === 0) {
        deaths.push(D - lastD); lastD = D;
        const st = s.village.storage, zs = {};
        for (const x of s.slimes.values()) zs[x.zone] = (zs[x.zone] || 0) + 1;
        mats.push(T() + 'h 倉庫 粉' + st.powder + ' 木' + st.wood + ' 碎' + st.chaos + '　區域人數 ' + JSON.stringify(zs));
      }
    }
    const list = [...s.slimes.values()];
    const tr = [1, 2, 3].map((z) => '區' + z + ' 人在區內 ' + (zoneSec[z] / 3600).toFixed(1) + ' 小時：區域寶物 ' + drops.zone[z]
      + '（每 ' + (drops.zone[z] ? Math.round(zoneSec[z] / 60 / drops.zone[z]) : '-') + ' 分一個）、不限區 ' + drops.any[z]
      + '（每 ' + (drops.any[z] ? Math.round(zoneSec[z] / 60 / drops.any[z]) : '-') + ' 分一個）').join('\n') + '\n頭目寶物 ' + drops.boss + '、其他來源 ' + drops.other;
    events.push('事件次數 ' + JSON.stringify(evs));
    return { hit, events, mats, tr, deathsPerHourPerSlime: deaths.map((d) => +(d / N).toFixed(1)).join(' '),
      final: list.map((x) => NV.JOBS[x.job].name + x.level).join(' '), storage: s.village.storage, levels: s.village.levels,
      gold: list.map((x) => x.gold).join(' '), equip: list.map((x) => Object.values(x.equip).join('')).join(' ') };
  }, [N, H]);
  const marks = [5, 10, 15, 20, 25, 30, 32, 35, 40, 45, 50];
  console.log('中位數等級到達時間（小時）：' + marks.map((L) => 'Lv' + L + '=' + (r.hit[L] ?? '-')).join('  '));
  console.log(r.events.join('\n'));
  console.log('寶物掉落：\n' + r.tr);
  console.log('每小時倉庫存量（蓋完剩下的）：\n' + r.mats.join('\n'));
  console.log('每小時每隻倒地次數：' + r.deathsPerHourPerSlime);
  console.log('最後：' + r.final);
  console.log('金幣：' + r.gold + '\n裝備階：' + r.equip);
  console.log('倉庫：' + JSON.stringify(r.storage) + '\n建築：' + JSON.stringify(r.levels));
  if (process.env.JSON) console.log('JSON ' + JSON.stringify(r.hit));
  await b.close();
})();
