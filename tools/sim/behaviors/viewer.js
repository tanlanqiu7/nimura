// 單一觀眾「做決定」時會打的指令。每個模組一件事，可以在劇本裡關掉或改參數：
//   behaviors: { special: { off: true }, donate: { minIncomeMin: 60 } }
// 指令用「輪到時才決定」的函式排隊，這樣前一個指令（例如 !買）花掉的錢，下一個判斷看得到（跟真人一樣）。
// 新增指令時，照這個格式加一個模組，放進 index.js 的 VIEWER_ORDER 就好。

const job = {
  key: 'job', name: '轉職',
  doc: 'Lv 到了就隨機轉一個職業（一轉 1～4、二轉 1～2，二轉要有公會）',
  act({ a, v, sl, C, NV, s }) {
    const j = NV.JOBS[sl.job];
    if (j.tier === 0 && sl.level >= C.job1Level) a.queue(v, '!轉 ' + (1 + Math.floor(a.w.rng() * NV.FIRST_JOBS.length)));
    else if (j.tier === 1 && sl.level >= C.job2Level && s.village.level('guild')) a.queue(v, '!轉 ' + (1 + Math.floor(a.w.rng() * j.next.length)));
  },
};

const buy = {
  key: 'buy', name: '買裝備',
  doc: '每次做決定都打 !買',
  act({ a, v }) { a.queue(v, '!買'); },
};

// 特殊食物／藥水：錢多時買。活躍 > 60 分收入、半活躍 > 120 分收入；潛水不買
const special = {
  key: 'special', name: '特殊食物藥水',
  doc: '活躍組身上錢 > 60 分鐘收入、半活躍 > 120 分鐘就買巧克力、紅蘿蔔汁；再多 30 分鐘份買吉拿棒（喝了詛咒優酪乳就不買）。潛水組不買',
  defaults: { th: { active: 60, semi: 120 }, items: [['巧克力', 0], ['紅蘿蔔汁', 0], ['吉拿棒', 30]] },
  act({ a, v, NV }, o) {
    const th = o.th[v.group.key];
    if (th == null) return;
    for (const [name, extra] of o.items) {
      a.queue(v, () => {
        const sl = a.slimeOf(v); if (!sl) return null;
        const d = NV.SPECIALS.find((x) => x.name.includes(name) || (x.alias || []).includes(name));
        if (!d) return null;
        if (name === '吉拿棒' && sl.rbuff('curse')) return null;
        if (!(sl.gold > sl.income(th + extra))) return null;
        if (a.w.s.village.level(d.shop) < d.lv) return null;                          // 店還沒蓋到，畫面上看得出來
        if (d.key === 'choco' ? sl.choco : sl.rbuff(d.key)) return null;             // 效果還在
        return (d.shop === 'food' ? '!吃 ' : '!喝 ') + name;
      });
    }
  },
};

const donate = {
  key: 'donate', name: '捐雕像',
  doc: '活躍組買完裝還有超過 30 分鐘收入就 !捐',
  defaults: { groups: ['active'], minIncomeMin: 30 },
  act({ a, v }, o) {
    if (!o.groups.includes(v.group.key)) return;
    a.queue(v, () => { const sl = a.slimeOf(v); return sl && sl.gold > sl.income(o.minIncomeMin) ? '!捐' : null; });
  },
};

// 換區：Lv15 以上去第二區、Lv30 以上去第三區（有開才去）
const zone = {
  key: 'zone', name: '換區',
  doc: 'Lv15 去第二區、Lv30 去第三區（區域有開才去）',
  defaults: { levels: [0, 15, 30] },
  act({ a, v, sl, NV }, o) {
    let z = 1;
    o.levels.forEach((lv, i) => { if (i > 0 && NV.ZONES[i] && NV.ZONES[i].unlocked && sl.level >= lv) z = i + 1; });
    if (z !== sl.zone) a.queue(v, '!打 ' + z);
  },
};

module.exports = { job, buy, special, donate, zone };
