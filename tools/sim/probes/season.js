// 整局統計模組。每個模組：
//   create(run) → { attach(w), second(w), finish(w) → 這一局的資料 }   （run = { audience, groupOf(id), meta }）
//   summarize(局資料陣列) → { metrics: { 'key': 數字 }, sections: [{ title, md }] }
// 新系統要統計，就照這個格式加一個模組，放進 probes/index.js。掛勾找不到會在報告最上面警告。
const S = require('../engine/stats');
const { median, mean, r1, r2, pct, fmtRange } = S;
const T = (w) => +w.H.toFixed(2);   // 跨場（讀檔接續）也連續的小時數
const lvBand = (lv, cap = 50) => Math.min(cap, Math.floor(lv / 5) * 5) || 1;

// ---------- 升級節奏 ----------
const pace = {
  key: 'pace', name: '升級節奏',
  create(run) {
    const hit = {}, hourly = [];
    return {
      second(w) {
        if (w.t % 60000) return;
        for (const g of run.groups) {
          const ls = run.slimesOf(w, g.key).map((x) => x.level);
          if (!ls.length) continue;
          const m = Math.floor(median(ls));
          const H = (hit[g.key] = hit[g.key] || {});
          for (let L = 1; L <= m; L++) if (H[L] == null) H[L] = T(w);
        }
        if (w.t % 3600000 === 0) hourly.push(Object.fromEntries(run.groups.map((g) => [g.key, Math.floor(median(run.slimesOf(w, g.key).map((x) => x.level)) || 0)])));
      },
      finish(w) {
        const final = {}, all = w.slimes.map((x) => x.level);
        for (const g of run.groups) final[g.key] = Math.floor(median(run.slimesOf(w, g.key).map((x) => x.level)) || 0);
        return { hit, hourly, final, all: Math.floor(median(all) || 0), jobs: w.slimes.map((x) => w.NV.JOBS[x.job].name + x.level) };
      },
    };
  },
  summarize(runs, ctx) {
    const metrics = {}, groups = ctx.groups;
    const marks = [5, 10, 15, 20, 25, 30, 32, 35, 40, 45, 50];
    let md = '| 組別 | 25h（最後）等級 | ' + marks.map((L) => 'Lv' + L).join(' | ') + ' |\n|---|---|' + marks.map(() => '---').join('|') + '|\n';
    for (const g of groups) {
      const fin = runs.map((r) => r.final[g.key]);
      metrics['pace.' + g.key + '.final'] = median(fin);
      const cells = marks.map((L) => { const hs = runs.map((r) => (r.hit[g.key] || {})[L]); const got = hs.filter((x) => x != null); metrics['pace.' + g.key + '.hitLv' + L] = got.length === runs.length ? median(got) : null; return got.length ? r1(median(got)) + 'h' + (got.length < runs.length ? '（' + got.length + '/' + runs.length + ' 局到）' : '') : '-'; });
      md += '| ' + g.name + ' | ' + fin.join('、') + ' | ' + cells.join(' | ') + ' |\n';
    }
    metrics['pace.all.final'] = median(runs.map((r) => r.all));
    md += '\n（各組的中位數等級；到達時間是各局中位數，小時）\n';
    return { metrics, sections: [{ title: '升級節奏', md }] };
  },
};

// ---------- 頭目戰 ----------
const boss = {
  key: 'boss', name: '頭目戰',
  create(run) {
    const BF = [];
    return {
      attach(w) {
        const C = w.C, NV = w.NV;
        w.wrap('BossFight.hurt', (next, self, args) => {
          const [x, raw, m] = args; const r = next();
          if (m && x.state === 'ghost' && !(self._dead || (self._dead = new Set())).has(x)) {
            self._dead.add(x); const k = (Math.round(raw / m.atk * 10) / 10) + (self.enraged ? '狂' : '');
            (self._dk = self._dk || {})[k] = (self._dk[k] || 0) + 1;
          }
          if (self.boss) self._minHp = Math.min(self._minHp ?? 1, self.boss.hp / self.boss.maxHp);
          return r;
        });
        w.wrap('BossFight.end', (next, self, args) => {
          const [won] = args; const s = w.s;
          const f = [...self.stat.keys()].filter((sl) => s.slimes.get(sl.id) === sl);
          BF.push({ t: T(w), boss: self.def.short, zone: self.def.zone, won: !!won, left: Math.round(Math.max(0, self.boss.hp) / self.boss.maxHp * 100),
            sec: Math.round(s.rt - (self.endAt - C.bossTimeLimitSec)), n: f.length, alive: f.filter((x) => x.alive).length,
            lv: Math.floor(median(f.map((x) => x.level)) || 0), eq: Math.floor(median(f.map((x) => C.equipTiers[Math.min(...NV.EQUIP_SLOTS.map((q) => x.equip[q]))] || 0)) || 0),
            dk: self._dk || {} });
          return next();
        });
      },
      finish() { return { BF }; },
    };
  },
  summarize(runs, ctx) {
    const metrics = {}; const names = [...new Set(runs.flatMap((r) => r.BF.map((b) => b.boss)))];
    const order = ctx.NV ? ctx.NV.BOSSES.map((b) => b.short) : names;
    let md = '| 頭目 | 有打到的局 | 第一次就贏 | 首勝時間 | 首勝前輸幾場 | 全部勝率 | 輸的時候剩血 | 第一次打的等級／裝備 |\n|---|---|---|---|---|---|---|---|\n';
    const deathMd = [];
    for (const b of order.filter((x) => names.includes(x))) {
      const per = runs.map((r) => r.BF.filter((x) => x.boss === b));
      const reached = per.filter((p) => p.length);
      const first = reached.map((p) => p[0]);
      const firstWin = first.filter((x) => x.won).length;
      const fw = reached.map((p) => p.find((x) => x.won)).filter(Boolean);
      const lossesBefore = reached.map((p) => { const i = p.findIndex((x) => x.won); return i < 0 ? p.length : i; });
      const all = per.flat(); const wins = all.filter((x) => x.won).length;
      const leftLoss = all.filter((x) => !x.won).map((x) => x.left);
      metrics['boss.' + b + '.reached'] = reached.length / runs.length;
      metrics['boss.' + b + '.firstTryWin'] = reached.length ? firstWin / reached.length : null;
      metrics['boss.' + b + '.winRate'] = all.length ? wins / all.length : null;
      metrics['boss.' + b + '.firstWinHour'] = fw.length ? median(fw.map((x) => x.t)) : null;
      md += '| ' + b + ' | ' + reached.length + '/' + runs.length + ' | ' + firstWin + '/' + reached.length + ' | ' + fmtRange(fw.map((x) => x.t), r1) + 'h | ' + fmtRange(lossesBefore)
        + ' | ' + wins + '/' + all.length + ' | ' + (leftLoss.length ? median(leftLoss) + '%' : '-') + ' | Lv' + fmtRange(first.map((x) => x.lv)) + '／' + fmtRange(first.map((x) => x.eq)) + ' 階 |\n';
      const dk = {}; for (const x of all) for (const k in x.dk) dk[k] = (dk[k] || 0) + x.dk[k];
      const top = Object.entries(dk).sort((p, q) => q[1] - p[1]).slice(0, 3);
      if (top.length) deathMd.push(b + '：' + top.map(([k, n]) => k.replace('狂', '') + ' 倍攻擊' + (k.includes('狂') ? '（狂暴）' : '') + ' ' + n + ' 次').join('、'));
    }
    if (!names.length) md = '這次沒有打頭目。\n';
    if (deathMd.length) md += '\n倒地最多的招式（傷害÷頭目攻擊）：' + deathMd.join('；') + '\n';
    return { metrics, sections: [{ title: '頭目戰', md }] };
  },
};

// ---------- 建築與倉庫 ----------
const build = {
  key: 'build', name: '建築',
  create(run) {
    const log = [], hourly = [];
    return {
      attach(w) {
        w.wrap('Village.build', (next, self, args) => { const r = next(); if (r) log.push([T(w), args[0], self.levels[args[0]]]); return r; });
      },
      second(w) {
        if (w.t % 3600000) return;
        const V = w.s.village;
        hourly.push({ h: T(w), total: Object.values(V.levels).reduce((a, b) => a + b, 0), costMul: r2(V.costMul ? V.costMul() : 1), online: r1(V.avgOnline ? V.avgOnline() : w.slimes.length), storage: Object.assign({}, V.storage), statue: V.statueStage ? V.statueStage() : null });
      },
      finish(w) {
        const NV = w.NV, V = w.s.village;
        const maxSum = NV.BUILDING_DEFS.reduce((a, d) => a + d.max, 0), startSum = NV.BUILDING_DEFS.reduce((a, d) => a + (d.start || 0), 0);
        const total = Object.values(V.levels).reduce((a, b) => a + b, 0);
        let full = null; { let sum = startSum; for (const [t] of log) { sum++; if (sum >= maxSum && full == null) full = t; } }
        return { log, hourly, total, maxSum, full, levels: Object.assign({}, V.levels), statue: V.statueStage ? V.statueStage() : null };
      },
    };
  },
  summarize(runs) {
    const maxSum = runs[0].maxSum;
    const metrics = { 'build.total': median(runs.map((r) => r.total)), 'build.fullRate': runs.filter((r) => r.full != null).length / runs.length,
      'build.fullHour': median(runs.map((r) => r.full).filter((x) => x != null)), 'statue.stage': median(runs.map((r) => r.statue)) };
    let md = '- 最後建築總等級（滿 ' + maxSum + '）：' + runs.map((r) => r.total).join('、') + '；蓋滿 ' + runs.filter((r) => r.full != null).length + '/' + runs.length + ' 局'
      + (metrics['build.fullHour'] != null ? '（' + fmtRange(runs.map((r) => r.full).filter((x) => x != null), r1) + 'h）' : '') + '\n';
    md += '- 王之雕像最後階段：' + runs.map((r) => r.statue).join('、') + '\n';
    const hs = [5, 10, 15, 20, 25];
    md += '- 建築總等級（各局中位數）：' + hs.map((h) => { const v = median(runs.map((r) => (r.hourly.find((x) => Math.round(x.h) === h) || {}).total)); return h + 'h ' + (v ?? '-'); }).join('、') + '\n';
    md += '- 建築花費倍率（各局中位數）：' + hs.map((h) => { const v = median(runs.map((r) => (r.hourly.find((x) => Math.round(x.h) === h) || {}).costMul)); return h + 'h ×' + (v ?? '-'); }).join('、') + '\n';
    return { metrics, sections: [{ title: '建築', md }] };
  },
};

// ---------- 倒地 ----------
const deaths = {
  key: 'deaths', name: '倒地',
  create(run) {
    const byGroup = {}, bySrc = {};
    return {
      attach(w) {
        let dmgBattle = null;   // 倒地時已經離開戰鬥了，所以在受傷那一刻先記下是哪一場
        w.wrap('Slime.takeDamage', (next, self) => { const pv = dmgBattle; dmgBattle = self.battle; try { return next(); } finally { dmgBattle = pv; } });
        w.wrap('Slime.setState', (next, self, args) => {
          const b = self.battle || dmgBattle, was = self.state; const r = next();
          if (args[0] === 'ghost' && was !== 'ghost') {
            const g = run.groupOf(self.id); byGroup[g] = (byGroup[g] || 0) + 1;
            const kind = !b ? 'other' : b.isBoss ? 'boss' : b.band ? (b.fierce ? 'surge' : 'band') : (b.kind || 'event');
            bySrc[kind] = (bySrc[kind] || 0) + 1;
          }
          return r;
        });
      },
      finish(w) { const n = {}; for (const g of run.groups) n[g.key] = run.slimesOf(w, g.key).length; return { byGroup, bySrc, n, hours: w.hours }; },
    };
  },
  summarize(runs, ctx) {
    const metrics = {}; const rate = (r, g) => (r.n[g] ? (r.byGroup[g] || 0) / r.n[g] / r.hours : null);
    const allRate = runs.map((r) => Object.values(r.byGroup).reduce((a, b) => a + b, 0) / Object.values(r.n).reduce((a, b) => a + b, 0) / r.hours);
    metrics['deaths.perHour'] = median(allRate);
    let md = '- 每小時每隻倒地：全體 ' + fmtRange(allRate, r2);
    for (const g of ctx.groups) { const v = runs.map((r) => rate(r, g.key)); metrics['deaths.' + g.key] = median(v); md += '；' + g.name + ' ' + fmtRange(v, r2); }
    const src = {}; for (const r of runs) for (const k in r.bySrc) src[k] = (src[k] || 0) + r.bySrc[k];
    const tot = Object.values(src).reduce((a, b) => a + b, 0) || 1;
    const NAMES = { band: '一般打怪', surge: '怪物潮', boss: '頭目', other: '其他', event: '事件戰' };
    const evName = (k) => { const d = ctx.NV && ctx.NV.EVENTS && ctx.NV.EVENTS.find((e) => e.key === k); return d ? d.name : k; };
    md += '\n- 倒地來源：' + Object.entries(src).sort((a, b) => b[1] - a[1]).map(([k, v]) => (NAMES[k] || evName(k)) + ' ' + pct(v / tot)).join('、') + '\n';
    return { metrics, sections: [{ title: '倒地', md }] };
  },
};

// ---------- 收入（打怪時每分鐘實際賺多少，對企劃 incomePerMin） ----------
const income = {
  key: 'income', name: '收入',
  create(run) {
    const earn = {};
    return {
      attach(w) {
        w.wrap('Battle.killMonster', (next, self) => {
          if (self.isBoss || self.constructor !== w.NV.Battle) return next();
          const before = new Map(self.members.map((x) => [x, x.gold])); const r = next();
          for (const [x, g] of before) { const e = (earn[lvBand(x.level)] = earn[lvBand(x.level)] || { g: 0, sec: 0 }); e.g += x.gold - g; }
          return r;
        });
      },
      second(w) {
        for (const x of w.s.slimes.values()) if (['hunting', 'fighting'].includes(x.state) && w.s.zoneAt(x)) { const e = (earn[lvBand(x.level)] = earn[lvBand(x.level)] || { g: 0, sec: 0 }); e.sec++; }
      },
      finish(w) {
        const out = {};
        for (const b in earn) if (earn[b].sec > 600) out[b] = { perMin: earn[b].g / earn[b].sec * 60, plan: w.C.incomePerMin(+b) };
        return out;
      },
    };
  },
  summarize(runs) {
    const metrics = {}; const bands = [...new Set(runs.flatMap((r) => Object.keys(r)))].map(Number).sort((a, b) => a - b);
    const cells = bands.map((b) => { const v = runs.map((r) => (r[b] ? r[b].perMin / r[b].plan : null)).filter((x) => x != null); metrics['income.Lv' + b] = median(v); return 'Lv' + b + ' ' + r2(median(v)); });
    return { metrics, sections: [{ title: '收入（打怪時實際每分鐘收入 ÷ 企劃）', md: cells.join('、') + '\n' }] };
  },
};

// ---------- 寶物 ----------
const treasure = {
  key: 'treasure', name: '寶物',
  create(run) {
    const zoneSec = {}, drops = { zone: {}, any: {}, boss: 0, other: 0 };
    return {
      attach(w) {
        w.wrap('Slime.giveTreasure', (next, self, args) => {
          const [id, from] = args; const t = w.NV.treasureDef ? w.NV.treasureDef(id) : null; const z = w.s.zoneAt(self);
          if (t) { if (from) drops[t.src === 'boss' ? 'boss' : 'other']++; else if (t.src === 'any') drops.any[z] = (drops.any[z] || 0) + 1; else drops.zone[t.src] = (drops.zone[t.src] || 0) + 1; }
          return next();
        });
      },
      second(w) { for (const x of w.s.slimes.values()) { const z = w.s.zoneAt(x); if (z && ['hunting', 'fighting'].includes(x.state)) zoneSec[z] = (zoneSec[z] || 0) + 1; } },
      finish(w) { return { zoneSec, drops, own: median(w.slimes.map((x) => Object.keys(x.treasures || {}).length)) }; },
    };
  },
  summarize(runs) {
    const metrics = {}; let md = '';
    for (const z of [1, 2, 3]) {
      const per = runs.map((r) => (r.drops.zone[z] ? r.zoneSec[z] / 60 / r.drops.zone[z] : null)).filter((x) => x != null);
      const any = runs.map((r) => (r.drops.any[z] ? (r.zoneSec[z] || 0) / 60 / r.drops.any[z] : null)).filter((x) => x != null);
      metrics['treasure.zone' + z + '.minPer'] = median(per);
      md += '- 區' + z + '：區域寶物每 ' + (per.length ? Math.round(median(per)) : '-') + ' 人分鐘一個、不限區每 ' + (any.length ? Math.round(median(any)) : '-') + ' 人分鐘一個\n';
    }
    metrics['treasure.own'] = median(runs.map((r) => r.own));
    md += '- 最後每人寶物數（中位數）：' + runs.map((r) => r.own).join('、') + '；頭目寶物 ' + runs.map((r) => r.drops.boss).join('、') + '\n';
    return { metrics, sections: [{ title: '寶物', md }] };
  },
};

// ---------- 隨機事件 ----------
const events = {
  key: 'events', name: '隨機事件',
  create(run) {
    const count = {}, fights = {};
    return {
      attach(w) {
        w.wrap('EventManager.start', (next, self, args) => { const r = next(); if (self.cur && self.cur.def) count[self.cur.def.key] = (count[self.cur.def.key] || 0) + 1; return r; });
        w.wrap('EventManager.fightDone', (next, self, args) => { const [f, won] = args; const k = f.kind || '?'; const e = (fights[k] = fights[k] || { win: 0, lose: 0 }); won ? e.win++ : e.lose++; return next(); });
      },
      finish() { return { count, fights }; },
    };
  },
  summarize(runs, ctx) {
    const metrics = {}; const name = (k) => { const d = ctx.NV && ctx.NV.EVENTS.find((e) => e.key === k); return d ? d.name : k; };
    const keys = [...new Set(runs.flatMap((r) => Object.keys(r.count)))];
    let md = '- 每局次數（中位數）：' + keys.map((k) => name(k) + ' ' + median(runs.map((r) => r.count[k] || 0))).join('、') + '\n';
    const fk = [...new Set(runs.flatMap((r) => Object.keys(r.fights)))];
    for (const k of fk) {
      const w = runs.reduce((a, r) => a + ((r.fights[k] || {}).win || 0), 0), l = runs.reduce((a, r) => a + ((r.fights[k] || {}).lose || 0), 0);
      metrics['event.' + k + '.lossRate'] = w + l ? l / (w + l) : null;
      md += '- ' + name(k) + '：輸 ' + l + '/' + (w + l) + '（' + pct(l / (w + l || 1)) + '）\n';
    }
    return { metrics, sections: [{ title: '隨機事件', md }] };
  },
};

// ---------- 經驗分成（各職業拿到的經驗份數，1＝平均分） ----------
const share = {
  key: 'share', name: '經驗分成',
  create(run) {
    const SH = {};
    return {
      attach(w) {
        w.wrap('Battle.killMonster', (next, self, args) => {
          const mem = self.members;
          if (!self.isBoss && mem && mem.length > 1 && typeof self.expShare === 'function') {
            for (const x of mem) { const e = (SH[x.job] = SH[x.job] || { n: 0, share: 0 }); e.n++; e.share += self.expShare(x, mem) * mem.length; }
          }
          return next();
        });
      },
      finish() { return SH; },
    };
  },
  summarize(runs, ctx) {
    const agg = {}; for (const r of runs) for (const j in r) { const a = (agg[j] = agg[j] || { n: 0, share: 0 }); a.n += r[j].n; a.share += r[j].share; }
    const metrics = {}; const name = (j) => (ctx.NV && ctx.NV.JOBS[j] ? ctx.NV.JOBS[j].name : j);
    const rows = Object.entries(agg).filter(([, a]) => a.n > 50).map(([j, a]) => { metrics['share.' + j] = a.share / a.n; return [j, a.share / a.n]; }).sort((a, b) => b[1] - a[1]);
    return { metrics, sections: [{ title: '經驗分成（組隊時，1＝平均分）', md: rows.map(([j, v]) => name(j) + ' ' + r2(v)).join('、') + '\n' }] };
  },
};

// ---------- 經濟與指令 ----------
const economy = {
  key: 'economy', name: '經濟與指令',
  create(run) {
    const specials = {};
    return {
      attach(w) {
        w.wrap('Slime.buySpecial', (next, self, args) => { const r = next(); if (r) { const k = String(args[0]); specials[k] = (specials[k] || 0) + 1; } return r; });
      },
      finish(w) { return { specials, gold: median(w.slimes.map((x) => x.gold)), cmds: Object.assign({}, run.audience.cmdCount) }; },
    };
  },
  summarize(runs, ctx) {
    const sp = {}; for (const r of runs) for (const k in r.specials) sp[k] = (sp[k] || 0) + r.specials[k];
    const cmds = {}; for (const r of runs) for (const k in r.cmds) cmds[k] = (cmds[k] || 0) + r.cmds[k];
    const unused = (ctx.gameCommands || []).filter((c) => !cmds[c]);
    let md = '- 最後身上金幣中位數：' + runs.map((r) => Math.round(r.gold)).join('、') + '\n';
    md += '- 特殊食物藥水（每局平均）：' + (Object.keys(sp).map((k) => k + ' ' + r1(sp[k] / runs.length)).join('、') || '無') + '\n';
    md += '- 假觀眾打的指令（每局平均）：' + Object.entries(cmds).sort((a, b) => b[1] - a[1]).map(([k, v]) => k + ' ' + Math.round(v / runs.length)).join('、') + '\n';
    if (unused.length) md += '- **這次假觀眾沒用到的指令**：' + unused.join(' ') + '（之後如果這些會影響平衡，要加行為模組）\n';
    return { metrics: { 'economy.gold': median(runs.map((r) => r.gold)) }, sections: [{ title: '經濟與指令', md }] };
  },
};

module.exports = { pace, boss, build, deaths, income, treasure, events, share, economy };
