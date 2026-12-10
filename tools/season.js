// 整局節奏模擬：N 隻假觀眾從 Lv1 開始玩 H 小時，自動轉職、買裝、換區、投票、召喚頭目
// 用法：node tools/season.js [人數=10] [小時=25]（召喚與投票規則見下方「最後一輪」註解；PIKA=44 改假觀眾挑戰皮卡卡的中位數等級，預設 45）
// 觀眾分佈照泥球台上（2026-12-09）：30% 活躍（每 5 分鐘講話、每 10 分鐘做決定）、50% 半活躍（每 30 分鐘左右連講 2～3 句並做決定）、
// 20% 潛水（每 60 分鐘左右才下一次指令）。環境變數 ALL=active 可改成全部活躍。升級節奏（hit/JSON）看半活躍組（一般觀眾）的中位數，HIT=active 改看活躍組。
const { chromium } = require('playwright');
const path = require('path');
(async () => {
  const N = parseInt(process.argv[2] || '10', 10), H = parseFloat(process.argv[3] || '25');
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 640, height: 360 } });
  p.on('pageerror', (e) => console.log('ERR', e.message));
  p.on('console', (m) => console.log(m.text()));
  await p.goto('file://' + path.resolve(__dirname, '../index.html'));
  await p.waitForFunction(() => window.NV && NV.scene && NV.scene.village);
  const r = await p.evaluate(([N, H, ALL, PIKA, PIKATEST, PIKAREPS, NODONATE, HITGROUP, PIKAHP, NOSPECIAL, PIKAN, CFG, WAITGEAR]) => {
    const s = NV.scene, U = NV.util, C = NV.CONFIG; s.game.loop.sleep();
    Object.assign(C, CFG);   // CFG='{"pikaThunderMul":3}' 可暫時蓋 config
    // 特殊食物／藥水購買次數（第五輪）
    const SP = {}, osp = NV.Slime.prototype.buySpecial;
    NV.Slime.prototype.buySpecial = function (n, q) { const r = osp.call(this, n, q); if (r) { const k = this.kind + ':' + n; SP[k] = (SP[k] || 0) + 1; } return r; };
    let chocoUsed = 0; const otd = NV.Slime.prototype.takeDamage;
    // ---- 分析用統計（12-09 第五輪回饋）----
    const ST = {};       // 等級段 → 狀態 → 秒（每隻每秒記一次）
    const BANDS = {};    // 等級段 → 'z區-段' → 戰鬥秒數
    const GEAR = {};     // 等級段 → { sec, eq（身上最低裝備等級）, cap（鍛造屋與等級允許的最高）, lvAllowed（只看等級） }
    const WOOD = { src: {}, use: {} };
    const ZT = {};       // 觀眾 → 各區打怪秒數
    const oam = NV.Village.prototype.addMaterial;
    NV.Village.prototype.addMaterial = function (k, n, sl) {
      if (k === 'dice' && n > 0) DICE.push([T(), n]);
      if (k === 'wood') { const st = new Error().stack.split('\n')[2] || ''; const f = /at (?:\S+\.)?(\w+)/.exec(st); const key = f ? f[1] : '?'; WOOD.src[key] = (WOOD.src[key] || 0) + n; }
      return oam.call(this, k, n, sl);
    };
    const obu = NV.Village.prototype.build;
    NV.Village.prototype.build = function (key) {
      const before = this.storage.wood; const r = obu.call(this, key);
      if (r) BLD.push([T(), key, this.levels[key]]);
      if (r) { const used = before - this.storage.wood; if (used > 0) WOOD.use[key + ' ' + this.levels[key] + '級'] = (WOOD.use[key + ' ' + this.levels[key] + '級'] || 0) + used; }
      return r;
    };
    const DICE = [], BLD = []; const SNAPS = {};   // 4 小時（艾比可時期）、14 小時（千松雷時期）的村子與寶物快照   // 第七輪：冥言骰取得時間、建築升級時間
    const DSRC = {};   // 倒地來源：每小時 × 戰鬥種類
    NV.Slime.prototype.takeDamage = function (d) {
      const c = this.choco, b = this.battle; const r = otd.call(this, d); if (c && !this.choco) chocoUsed++;
      if (this.state === 'ghost') {
        const kind = !b ? 'other' : b.isBoss ? 'boss' : b.band ? (b.fierce ? 'surge' : 'band') : (b.kind || 'event');
        const h = Math.floor(s.rt / 3600) + 1; const e = (DSRC[h] = DSRC[h] || {}); e[kind] = (e[kind] || 0) + 1;
      }
      return r;
    };
    const events = [];
    const yogurt = { n: 0, got: 0 };
    const T = () => +(s.rt / 3600).toFixed(2);
    s.floatText = () => {}; s.log = () => {};
    s.banner2 = (m) => { if (!/投票開始|召喚 .* 中/.test(m)) events.push(T() + 'h ' + m); const y = /🥛 (\d+) 隻/.exec(m); if (y) yogurt.got += +y[1]; };
    const ofd = NV.EventManager.prototype.fightDone;
    NV.EventManager.prototype.fightDone = function (f, won, members) {
      events.push(T() + 'h 事件戰 ' + f.kind + (won ? ' 勝' : ' 敗') + ' 花 ' + Math.round(s.rt - (f.endAt - NV.EVENTS.find((e) => e.key === f.kind).min * 60)) + ' 秒 ' + members.length + ' 人');
      return ofd.call(this, f, won, members);
    };
    s.showBossResult = (r) => events.push(T() + 'h 頭目結果 ' + (r.won ? '勝' : '敗') + ' 參加' + r.n + ' 剩血' + Math.round(s.bossHpLeft * 100) + '%');
    s.tweens.add = () => ({ remove() {}, isPlaying() { return false; }, pause() {}, resume() {} });
    let D = 0; const o = NV.Slime.prototype.setState;
    NV.Slime.prototype.setState = function (st) { if (st === 'ghost') D++; return o.call(this, st); };
    const oe = NV.BossFight.prototype.end;
    // 第七輪：每場頭目戰記錄參戰者等級、裝備、職業、倒地招式
    const BF = [], LOST = {};
    const ohu = NV.BossFight.prototype.hurt;
    NV.BossFight.prototype.hurt = function (x, raw, m) {
      const r = ohu.call(this, x, raw, m);
      if (m && x.state === 'ghost' && !(this._dead || (this._dead = new Set())).has(x)) {
        this._dead.add(x); const k = (Math.round(raw / m.atk * 10) / 10) + (this.enraged ? '狂' : '');
        (this._dk = this._dk || {})[k] = (this._dk[k] || 0) + 1;
      }
      if (this.boss) this._minHp = Math.min(this._minHp ?? 1, this.boss.hp / this.boss.maxHp);
      return r;
    };
    NV.BossFight.prototype.end = function (won) {
      s.bossHpLeft = this.boss.hp / this.boss.maxHp;
      const f = [...this.stat.keys()].filter((sl) => s.slimes.get(sl.id) === sl);
      BF.push({ t: T(), boss: this.def.short, blv: this.def.lv, won, left: Math.round(s.bossHpLeft * 100), min: Math.round((this._minHp ?? 1) * 100),
        sec: Math.round(s.rt - (this.endAt - C.bossTimeLimitSec)), enraged: this.enraged,
        lv: f.map((x) => x.level), eq: f.map((x) => C.equipTiers[Math.min(...NV.EQUIP_SLOTS.map((q) => x.equip[q]))] || 0),
        kind: f.map((x) => x.kind[0]), jobs: f.map((x) => x.job), alive: f.filter((x) => x.alive).length, dk: this._dk || {} });
      LOST[this.def.zone] = !won;
      return oe.call(this, won);
    };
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
    const DG = {};
    const og2 = NV.Slime.prototype.setState;
    NV.Slime.prototype.setState = function (st) { if (st === 'ghost') DG[this.kind] = (DG[this.kind] || 0) + 1; return og2.call(this, st); };
    s.addBots(N);
    // 分組
    const all = [...s.slimes.values()];
    all.forEach((x, i) => {
      const f = i / N;
      x.kind = ALL === 'active' ? 'active' : f < 0.3 ? 'active' : f < 0.8 ? 'semi' : 'lurk';
      x.nextAct = x.kind === 'active' ? 0 : U.rand(0, x.kind === 'semi' ? 1800 : 3600);
      x.talkLeft = 0;
    });
    const kinds = ['active', 'semi', 'lurk'];
    const group = (k) => all.filter((x) => x.kind === k);
    const hit = {}, deaths = [], mats = [], byHour = [];
    // 實際收入：每個等級打怪時每分鐘賺多少（用來對照 config.incomePerMin）
    const earn = {};
    const ok = NV.Battle.prototype.killMonster;
    NV.Battle.prototype.killMonster = function (m, killer) {
      const before = new Map(this.members.map((x) => [x, x.gold]));
      ok.call(this, m, killer);
      for (const [x, g] of before) { const b = Math.min(50, Math.floor(x.level / 5) * 5) || 1; const e = (earn[b] = earn[b] || { g: 0, sec: 0, k: 0 }); e.g += x.gold - g; e.k += 1 / before.size; }
    };
    const decide = (x) => {
      if (x.job === 'novice' && x.level >= C.job1Level) s.setJob(x, U.pick(NV.FIRST_JOBS));
      if (NV.JOBS[x.job].tier === 1 && x.level >= C.job2Level && s.village.level('guild')) s.setJob(x, U.pick(NV.JOBS[x.job].next));
      s.cmdBuy(x, true);
      // 第五輪特殊食物／藥水：錢多時買（活躍 > 60 分收入、半活躍 > 120 分收入；潛水不買）
      if (!NOSPECIAL && x.kind !== 'lurk') {
        const rich = (m) => x.gold > x.income(m);
        const th = x.kind === 'active' ? 60 : 120;
        if (rich(th)) x.buySpecial('巧克力', true);
        if (rich(th)) x.buySpecial('紅蘿蔔汁', true);
        if (rich(th + 30) && !x.rbuff('curse')) x.buySpecial('吉拿棒', true);
      }
      if (!NODONATE && x.kind === 'active' && x.gold > x.income(30)) s.cmdDonate(x);   // 活躍觀眾買完裝還有錢就 !捐
      let z = 1;
      if (NV.ZONES[1].unlocked && x.level >= 15) z = 2;
      if (NV.ZONES[2].unlocked && x.level >= 30) z = 3;
      if (z !== x.zone) s.cmdHunt(x, String(z));
    };
    const say = (x) => { x.lastChat = s.rt; x.talk(); };
    // 天降優酪乳：看到橫幅有 50% 的人會在 2 分鐘內講話（12-09 第四輪）
    let yogSeen = -1; const yogTalk = new Map();
    let t = 0, lastD = 0;
    const step = 100, end = H * 3600 * 1000;
    while (t < end) {
      s.update(t, step); t += step;
      const ev = s.events.cur;
      if (ev && ev.def.key === 'yogurtRain' && ev.startRt !== yogSeen) {
        yogSeen = ev.startRt; yogurt.n++;
        for (const x of s.slimes.values()) if (Math.random() < 0.5) yogTalk.set(x, s.rt + U.rand(5, 110));
      }
      if (t % 1000 === 0) for (const [x, at] of yogTalk) if (s.rt >= at) { say(x); yogTalk.delete(x); }
      if (t % 1000 === 0) for (const x of s.slimes.values()) {
        const z = s.zoneAt(x);
        {
          const b = Math.min(45, Math.floor(x.level / 5) * 5);
          const e = (ST[b] = ST[b] || {}); const stt = x.battle && x.battle.isBoss ? 'boss' : x.battle && !x.battle.band ? 'event' : x.state; e[stt] = (e[stt] || 0) + 1;
          if (x.state === 'fighting' && x.battle && x.battle.band) {
            const bi = x.battle.zone.bands.indexOf(x.battle.band); const k = x.battle.zone.id + '-' + (bi + 1);
            const bb = (BANDS[b] = BANDS[b] || {}); bb[k] = (bb[k] || 0) + 1;
          }
          if (['hunting', 'fighting'].includes(x.state)) {
            const g = (GEAR[b] = GEAR[b] || { sec: 0, eq: 0, cap: 0, lv: 0 });
            const lo = Math.min(...NV.EQUIP_SLOTS.map((q) => x.equip[q])); g.sec++;
            g.eq += lo >= 0 ? C.equipTiers[lo] : 0;
            const mt = s.maxEquipTier(x); g.cap += mt >= 0 ? C.equipTiers[mt] : 0;
            let la = 0; C.equipTiers.forEach((lv) => { if (lv <= x.level) la = lv; }); g.lv += la;
          }
          if (z && ['hunting', 'fighting'].includes(x.state)) { const zt = (ZT[x.id] = ZT[x.id] || { kind: x.kind, 1: 0, 2: 0, 3: 0 }); zt[z]++; }
        }
        if (z && ['hunting', 'fighting'].includes(x.state)) {
          zoneSec[z]++;
          const b = Math.min(50, Math.floor(x.level / 5) * 5) || 1; (earn[b] = earn[b] || { g: 0, sec: 0, k: 0 }).sec++;
        }
        // 半活躍、潛水：到時間就講話（半活躍連講 2～3 句，每分鐘一句）並做決定
        if (x.kind !== 'active') {
          if (x.talkLeft > 0 && s.rt >= x.nextTalk) { say(x); x.talkLeft--; x.nextTalk = s.rt + 60; }
          if (s.rt >= x.nextAct) {
            say(x); decide(x);
            if (x.kind === 'semi') { x.talkLeft = U.randInt(1, 2); x.nextTalk = s.rt + 60; x.nextAct = s.rt + U.rand(1500, 2100); }
            else x.nextAct = s.rt + U.rand(3000, 4200);
          }
        }
      }
      // 活躍：每 5 分鐘講話
      if (t % (5 * 60 * 1000) === 0) for (const x of group('active')) say(x);
      if (t % 2000 === 0) {
        s.refreshStats();
        const lv = Math.floor(U.median(group(HITGROUP).map((x) => x.level)));
        for (let L = 1; L <= lv; L++) if (!hit[L]) hit[L] = T();
      }
      // 每 10 分鐘：活躍觀眾做決定
      if (t % (10 * 60 * 1000) === 0) {
        for (const x of group('active')) decide(x);
        // 最後一輪（第八輪之三）召喚規則：
        // 1. 第一次打：參戰者（在線全部）中位數等級到頭目等級（艾比可 20、千松雷 36；皮卡卡用 45＝企劃「Lv45 約五成」，50 幾乎等不到）
        // 2. 輸了：先刷，等一半以上的人每個部位都換上「鍛造屋目前能買、自己等級能穿」的最高階再打
        // 3. 贏過：冷卻好就可以再打（刷）
        const all0 = [...s.slimes.values()], lv = U.median(all0.map((x) => x.level));
        if (!s.boss && s.village.level('altar') && s.rt >= s.bossMgr.cooldownUntil) {
          for (const bd of NV.BOSSES.slice().reverse()) {
            if (!NV.ZONES[bd.zone - 1].unlocked) continue;
            let ok;
            if (!(bd.zone in LOST)) ok = lv >= (bd.zone === 3 ? PIKA : bd.lv);
            else if (LOST[bd.zone]) ok = all0.filter((x) => Math.min(...NV.EQUIP_SLOTS.map((q) => x.equip[q])) >= s.maxEquipTier(x)).length * 2 >= all0.length;
            else ok = true;
            if (ok) { if (!NOSPECIAL) for (const x of s.slimes.values()) if (x.kind !== 'lurk' && x.gold > x.income(60)) x.buySpecial('詛咒', true, 'potion'); s.bossMgr.start(bd.zone); events.push(T() + 'h 召喚 ' + bd.short + '（全體中位數 Lv' + Math.floor(lv) + '）'); break; }
          }
        }
      }
      if (t % (5 * 3600 * 1000) === 0) byHour.push(T() + 'h 等級中位數 ' + kinds.map((k) => k + ' Lv' + Math.floor(U.median(group(k).map((x) => x.level)))).join('　')
        + '　訓練場 ' + all.filter((x) => x.sulk).length + ' 隻');
      if (s.village.vote && !s.village.vote.ballots.size) {
        // 建築投票：七成照優先順序（開區的瞭望塔、2 轉要的公會 → 鍛造屋（能解鎖下一階裝備時）→ 其他 → 再存一下），三成隨便投
        const V = s.village, opts = V.vote.options;
        const rank = (o) => { if (o.skip) return 3; if (o.key === 'watchtower' || o.key === 'guild') return 0;
          if (o.key === 'smithy' && U.median(all.map((x) => x.level)) > (C.smithyCap[V.level('smithy')] || 0)) return 1; return 2; };
        for (const x of s.slimes.values()) {
          let n = U.randInt(1, 2);
          if (Math.random() < 0.7 && opts.length === 2 && rank(opts[0]) !== rank(opts[1])) n = rank(opts[0]) < rank(opts[1]) ? 1 : 2;
          V.castVote(x, n);
        }
      }
      if (t === 4 * 3600 * 1000 || t === 14 * 3600 * 1000) SNAPS[t / 3600000] = { levels: Object.assign({}, s.village.levels), statue: s.village.statueStage(), ends: [...s.slimes.values()].map((x) => ({ kind: x.kind, lv: x.level, treasures: Object.assign({}, x.treasures), relic: x.relic })) };
      if (t % (3600 * 1000) === 0) {
        deaths.push(D - lastD); lastD = D;
        const st = s.village.storage, zs = {};
        for (const x of s.slimes.values()) zs[x.zone] = (zs[x.zone] || 0) + 1;
        mats.push(T() + 'h 倉庫 粉' + st.powder + ' 木' + st.wood + ' 碎' + st.chaos + '　區域人數 ' + JSON.stringify(zs));
        const gl = [...s.slimes.values()].map((x) => x.gold);
        mats.push('　　建築花費倍率 ' + s.village.costMul().toFixed(2) + '（1 小時平均在線 ' + s.village.avgOnline().toFixed(1) + '）');
        mats.push('　　雕像捐款 ' + Math.round(s.village.statueGold) + '（第 ' + s.village.statueStage() + ' 階）　身上金幣中位數 ' + Math.round(U.median(gl)));
      }
    }
    // 皮卡卡勝率測試（PIKATEST=44,46,48）：整局跑完後，把全部人設成該等級、穿滿當級裝、補滿血與藥水，
    // 由主播強制召喚皮卡卡，各打 PIKAREPS 次（天賦、寶物、雕像沿用整局結束時的狀態）
    const pika = [];
    if (PIKATEST.length) {
      events.push('---- 以下是皮卡卡測試 ----');
      const pk = NV.BOSSES[2], hp0 = pk.hpMul;
      for (const MUL of (C._pikaMul || [C.pikaThunderMul])) for (const PN of (PIKAN.length ? PIKAN : [N])) for (const HP of (PIKAHP.length ? PIKAHP : [hp0])) for (const L of PIKATEST) for (let k = 0; k < PIKAREPS; k++) {
        pk.hpMul = HP; C.pikaThunderMul = MUL;
        if (s.events.cur) s.events.end(true);
        for (const x of s.slimes.values()) {
          if (!x.alive) x.revive(1);
          x.setLevel(L); const tier = s.maxEquipTier(x); for (const q of NV.EQUIP_SLOTS) x.equip[q] = tier;
          x.recalcStats(); x.hp = x.stats.maxHp; x.potions = x.stats.potionMax; x.food = 100; x.lastChat = s.rt; x.talk();
          x.rbuffs = {}; x.choco = false; x.curseOn = false; x.recalcStats();
          if (x.battle) x.leaveBattle(); x.setState('hunting');
        }
        [...s.slimes.values()].forEach((x, i) => { if (i >= PN) x.lastChat = -1e9; });   // 只有 PN 隻參加（12-09 第五輪：測 6～8 人）
        // 頭目前：錢夠的人（活躍＋半活躍）買詛咒優酪乳（給每人 60 分收入的錢，模擬捨得花）
        if (!NOSPECIAL) [...s.slimes.values()].slice(0, PN).forEach((x) => { if (x.kind !== 'lurk') { x.gold = Math.max(x.gold, x.income(60)); x.buySpecial('詛咒', true, 'potion'); } });
        s.refreshStats();
        s.bossMgr.cooldownUntil = 0;
        let res = null; s.showBossResult = (r) => { res = { won: r.won, n: r.n, left: Math.round(s.bossHpLeft * 100), alive: [...s.slimes.values()].slice(0, PN).filter((x) => x.alive).length }; };
        const t0 = s.rt; s.bossMgr.force(3);
        let guard = 0;
        while ((s.boss || !res) && guard < 20 * 60 * 10) { s.update(t, step); t += step; guard++; }
        pika.push({ MUL, PN, L, HP, ...(res || { won: false, left: -1 }), min: +((s.rt - t0) / 60).toFixed(1) });
        for (let i = 0; i < 1200; i++) { s.update(t, step); t += step; }   // 休息 2 分鐘再打下一場
      }
    }
    const list = [...s.slimes.values()];
    const tr = [1, 2, 3].map((z) => '區' + z + ' 人在區內 ' + (zoneSec[z] / 3600).toFixed(1) + ' 小時：區域寶物 ' + drops.zone[z]
      + '（每 ' + (drops.zone[z] ? Math.round(zoneSec[z] / 60 / drops.zone[z]) : '-') + ' 分一個）、不限區 ' + drops.any[z]
      + '（每 ' + (drops.any[z] ? Math.round(zoneSec[z] / 60 / drops.any[z]) : '-') + ' 分一個）').join('\n') + '\n頭目寶物 ' + drops.boss + '、其他來源 ' + drops.other;
    const maxSum = NV.BUILDING_DEFS.reduce((a, d) => a + d.max, 0);
    const R7 = { SNAPS, SNAP14: SNAPS[14], BF, DICE, BLD, maxSum, defs: NV.BUILDING_DEFS.map((d) => [d.key, d.name, d.max]),
      ends: [...s.slimes.values()].map((x) => ({ kind: x.kind, job: x.job, lv: x.level, treasures: x.treasures, relic: x.relic, talents: x.talents })),
      statue: s.village.statueStage(), DG, H, N };
    events.push('R7 ' + JSON.stringify(R7));
    events.push('事件次數 ' + JSON.stringify(evs));
    events.push('倒地來源（每小時） ' + JSON.stringify(DSRC));
    events.push('ANALYSIS ' + JSON.stringify({ ST, BANDS, GEAR, WOOD, ZT: Object.values(ZT), earn }));
    events.push('特殊食物藥水購買 ' + JSON.stringify(SP) + '　巧克力救起 ' + chocoUsed + ' 次');
    events.push('天降優酪乳 ' + yogurt.n + ' 次，平均每次 ' + (yogurt.n ? (yogurt.got / yogurt.n).toFixed(1) : '-') + ' 人拿到（共 ' + N + ' 人）');
    const inc = Object.keys(earn).sort((a, b) => a - b).map((b) => 'Lv' + b + ' ' + Math.round(earn[b].g / Math.max(1, earn[b].sec) * 60) + '（企劃 ' + C.incomePerMin(+b) + '，殺 ' + ((earn[b].k || 0) / Math.max(1, earn[b].sec) * 60).toFixed(1) + '/分）').join('  ');
    const dg = kinds.map((k) => k + ' ' + ((DG[k] || 0) / Math.max(1, group(k).length) / H).toFixed(2)).join('  ');
    return { pika, hit, events, mats, tr, inc, dg, byHour, deathsPerHourPerSlime: deaths.map((d) => +(d / N).toFixed(1)).join(' '),
      final: list.map((x) => NV.JOBS[x.job].name + x.level).join(' '), storage: s.village.storage, levels: s.village.levels,
      gold: list.map((x) => x.gold).join(' '), equip: list.map((x) => Object.values(x.equip).join('')).join(' ') };
  }, [N, H, process.env.ALL || '', parseInt(process.env.PIKA || '45', 10),
    (process.env.PIKATEST || '').split(',').filter(Boolean).map(Number), parseInt(process.env.PIKAREPS || '4', 10), !!process.env.NODONATE, process.env.HIT || 'semi', (process.env.PIKAHP || '').split(',').filter(Boolean).map(Number), !!process.env.NOSPECIAL, (process.env.PIKAN || '').split(',').filter(Boolean).map(Number), JSON.parse(process.env.CFG || '{}'), !!process.env.WAITGEAR]);
  const marks = [5, 10, 15, 20, 25, 30, 32, 35, 40, 45, 50];
  console.log('中位數等級到達時間（小時）：' + marks.map((L) => 'Lv' + L + '=' + (r.hit[L] ?? '-')).join('  '));
  console.log(r.events.join('\n'));
  console.log('各組等級：\n' + r.byHour.join('\n'));
  console.log('每小時每隻倒地（分組）：' + r.dg);
  console.log('打怪時實際每分鐘金幣：' + r.inc);
  console.log('寶物掉落：\n' + r.tr);
  console.log('每小時倉庫存量（蓋完剩下的）：\n' + r.mats.join('\n'));
  console.log('每小時每隻倒地次數：' + r.deathsPerHourPerSlime);
  console.log('最後：' + r.final);
  console.log('金幣：' + r.gold + '\n裝備階：' + r.equip);
  console.log('倉庫：' + JSON.stringify(r.storage) + '\n建築：' + JSON.stringify(r.levels));
  if (r.pika.length) {
    console.log('皮卡卡測試：');
    const byL = {};
    for (const x of r.pika) { const k = '×' + x.MUL + ' ' + x.PN + '人 血' + x.HP + ' Lv' + x.L; (byL[k] = byL[k] || []).push(x); }
    for (const L in byL) console.log(L + ' 勝 ' + byL[L].filter((x) => x.won).length + '/' + byL[L].length + '　' + byL[L].map((x) => (x.won ? '勝' : '敗 剩' + x.left + '%') + ' ' + x.min + '分 ' + x.n + '人').join('、'));
  }
  if (process.env.JSON) console.log('JSON ' + JSON.stringify(r.hit));
  console.log('PIKA ' + JSON.stringify(r.pika));
  await b.close();
})();
