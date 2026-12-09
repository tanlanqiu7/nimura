// 隊伍組合模擬：指定一組職業（每隻一個職業）鎖在固定等級、穿滿當級裝備，量每小時經驗與倒地
// 用法：node tools/party.js [分鐘=30] [等級=45] [組合...]
// 組合用逗號分隔職業，例如 knight,priest,wizard,hunter,ranger,assassin；不給就跑內建的混隊與全脆皮隊。
// 加 REPS=3 可重複取平均；CFG='{"kiteCdSec":10}' 可暫時蓋掉 config 數值。
const { chromium } = require('playwright');
const path = require('path');
(async () => {
  const MIN = parseInt(process.argv[2] || '30', 10), L = parseInt(process.argv[3] || '45', 10);
  const REPS = parseInt(process.env.REPS || '1', 10);
  let comps = process.argv.slice(4);
  if (!comps.length) comps = [
    'knight,warrior,priest,wizard,hunter,ranger',     // 混隊（2 前排＋牧師＋3 遠程）
    'knight,priest,wizard,hunter,ranger,assassin',
    'wizard,hunter,ranger,wizard,hunter,ranger',      // 全脆皮
    'wizard,wizard,wizard,wizard,wizard,wizard',
    'hunter,hunter,hunter,hunter,hunter,hunter',
    'ranger,ranger,ranger,ranger,ranger,ranger',
    'knight,knight,knight,knight,knight,knight',
  ];
  const zone = L >= 30 ? 3 : L >= 15 ? 2 : 1;
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 640, height: 360 } });
  p.on('pageerror', (e) => console.log('ERR', e.message));
  await p.goto('file://' + path.resolve(__dirname, '../index.html'));
  await p.waitForFunction(() => window.NV && NV.scene && NV.scene.village);
  for (const comp of comps) {
    const jobs = comp.split(',');
    const dsAll = {}; let acc = { expH: 0, deathsH: 0, kites: 0, killsMin: 0 }; const per = {}, pd = {}, sh = {};
    for (let rep = 0; rep < REPS; rep++) {
      const r = await p.evaluate(([jobs, L, zone, MIN, CFG, FXO, JOBO]) => {
        Object.assign(NV.CONFIG, CFG);
        for (const k in FXO) Object.assign(NV.SKILL_FX[k], FXO[k]);
        for (const k in JOBO) Object.assign(NV.JOBS[k], JOBO[k]);   // JOBS='{"knight":{"atk":0.95}}'   // FX='{"holyShield":{"counter":0}}'
        // 傷害來源拆解：普攻／各技能／固定傷害（反擊、持續）
        const DS = {}; const BP = NV.Battle.prototype;
        const oc = BP.cast, oh = BP.hit, of = BP.hitFlat;
        BP.cast = function (sl, key) { const pv = this.__cur; this.__cur = key; try { return oc.call(this, sl, key); } finally { this.__cur = pv; } };
        BP.hit = function (sl, m, mult, opts = {}) { const r = oh.call(this, sl, m, mult, opts); const e = (DS[sl.job] = DS[sl.job] || {}); const k = this.__cur || (opts.skill ? 'skill' : 'basic'); e[k] = (e[k] || 0) + (r || 0); return r; };
        BP.hitFlat = function (sl, m, a) { const h0 = m.hp; const r = of.call(this, sl, m, a); const e = (DS[sl.job] = DS[sl.job] || {}); const k = this.__cur ? this.__cur + '(持續)' : 'flat(反擊/持續)'; e[k] = (e[k] || 0) + Math.max(0, h0 - Math.max(m.hp, 0)); return r; };
        const s = NV.scene; s.game.loop.sleep();
        for (const x of s.slimes.values()) x.destroy(); s.slimes.clear();
        s.battles.forEach((b) => b.done || b.finish(false)); s.battles = [];
        s.floatText = () => {}; s.log = () => {}; s.banner2 = () => {};
        s.tweens.add = () => ({ remove() {}, isPlaying() { return false; }, pause() {}, resume() {} });
        s.village.levels.smithy = 4; s.village.levels.watchtower = 2; s.village.applyEffects('watchtower');
        s.village.update = () => {}; s.events.update = () => {};
        const oldE = NV.CONFIG.expToNext; NV.CONFIG.expToNext = () => 1e12;
        const D = {}; const o = NV.Slime.prototype.setState;
        NV.Slime.prototype.setState = function (st) { if (st === 'ghost') D[this.job] = (D[this.job] || 0) + 1; return o.call(this, st); };
        let K = 0; const ok = NV.Battle.prototype.kite;
        if (ok) NV.Battle.prototype.kite = function (...a) { const r = ok.apply(this, a); if (r) K++; return r; };
        // 經驗分成：每殺一隻，記各職業的 expShare 和傷害／承傷／補血各佔全隊的比例
        const SH = {}; const ok2 = NV.Battle.prototype.killMonster;
        NV.Battle.prototype.killMonster = function (m, killer) {
          const mem = this.members;
          if (!m.dead && mem.length > 1) {
            const C = NV.CONFIG, hw = C.expHealWeight || 1, bw = C.expBuffWeight || 1;
            const all = mem.reduce((a, x) => a + this.contribOf(x), 0) || 1;
            for (const x of mem) {
              const o = this.st(x), e = (SH[x.job] = SH[x.job] || { n: 0, share: 0, dmg: 0, tank: 0, heal: 0, buff: 0 });
              e.n++; e.share += this.expShare(x, mem) * mem.length;
              e.dmg += o.dmg / all; e.tank += o.tank * (C.expTankWeight || 1) / all; e.heal += o.heal * hw / all; e.buff += (o.buff || 0) * bw / all;
            }
          }
          return ok2.call(this, m, killer);
        };
        s.addBots(jobs.length);
        const list = [...s.slimes.values()];
        list.forEach((x, i) => {
          x.job = jobs[i]; x.talents = []; x.setLevel(L); x.zone = zone;
          const t = s.maxEquipTier(x); for (const k of NV.EQUIP_SLOTS) x.equip[k] = t;
          x.recalcStats(); x.hp = x.stats.maxHp; x.updateLabel();
        });
        s.refreshStats();
        let t = 0; const T = MIN * 60 * 1000;
        while (t < T) { s.update(t, 100); t += 100; if (t % 300000 === 0) for (const x of list) { x.lastChat = s.rt; x.talk(); } }
        const per = {};
        list.forEach((x) => { (per[x.job] = per[x.job] || []).push(Math.round(x.exp / MIN * 60)); });
        const exp = list.reduce((a, x) => a + x.exp, 0) / list.length;
        const kills = list.reduce((a, x) => a + x.kills, 0) / list.length;
        const dsum = Object.values(D).reduce((a, b) => a + b, 0);
        NV.CONFIG.expToNext = oldE; NV.Slime.prototype.setState = o; NV.Battle.prototype.killMonster = ok2; if (ok) NV.Battle.prototype.kite = ok; BP.cast = oc; BP.hit = oh; BP.hitFlat = of;
        return { DS, SH, expH: exp / MIN * 60, deathsH: dsum / list.length / MIN * 60, kites: K / list.length / MIN * 60, killsMin: kills / MIN, per, D };
      }, [jobs, L, zone, MIN, JSON.parse(process.env.CFG || '{}'), JSON.parse(process.env.FX || '{}'), JSON.parse(process.env.JOBS || '{}')]);
      for (const k of Object.keys(acc)) acc[k] += r[k] / REPS;
      for (const j in r.DS) { const a = (dsAll[j] = dsAll[j] || {}); for (const k in r.DS[j]) a[k] = (a[k] || 0) + r.DS[j][k]; }
      for (const j in r.SH) { const e = r.SH[j], a = (sh[j] = sh[j] || { share: 0, dmg: 0, tank: 0, heal: 0, buff: 0 }); for (const k in a) a[k] += e[k] / e.n / REPS; }
      for (const j in r.per) { per[j] = (per[j] || 0) + r.per[j].reduce((a, b) => a + b, 0) / r.per[j].length / REPS; pd[j] = (pd[j] || 0) + (r.D[j] || 0) / r.per[j].length / MIN * 60 / REPS; }
    }
    console.log(comp.padEnd(48) + ' 經驗/時 ' + Math.round(acc.expH) + '　倒地/時/隻 ' + acc.deathsH.toFixed(2) + '　後退/時/隻 ' + Math.round(acc.kites) + '　殺/分 ' + acc.killsMin.toFixed(2));
    if (Object.keys(sh).length > 1) console.log('    分成（1＝平均分；括號是佔全隊 傷害/承傷/補血/buff 的比例，已乘權重）' + Object.keys(sh).map((j) => j + ' ' + sh[j].share.toFixed(2) + '（' + [sh[j].dmg, sh[j].tank, sh[j].heal, sh[j].buff].map((v) => Math.round(v * 100) + '%').join('/') + '）').join('  '));
    if (process.env.DSRC) for (const j in dsAll) { const t = Object.values(dsAll[j]).reduce((a, b) => a + b, 0) || 1; console.log('    傷害來源 ' + j + '：' + Object.entries(dsAll[j]).sort((a, b) => b[1] - a[1]).map(([k, v]) => k + ' ' + Math.round(v / t * 100) + '%').join('、') + '（總 ' + Math.round(t / REPS / MIN) + '/分）'); }
    if (Object.keys(per).length > 1) console.log('    各職業 ' + Object.keys(per).map((j) => j + ' ' + Math.round(per[j]) + '（倒 ' + pd[j].toFixed(2) + '）').join('  '));
  }
  await b.close();
})();
