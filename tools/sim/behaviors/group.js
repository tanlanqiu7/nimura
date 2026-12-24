// 全體一起的行為：召喚頭目、建築投票、對隨機事件的反應。
// 每秒呼叫一次 tick(ctx, opts)。一樣只能靠「打字」影響遊戲。

// ---- 召喚頭目（最後一次整局模擬確認的規則） ----
// 1. 第一次打：在線全部人的中位數等級到頭目等級（皮卡卡用 firstLevel 覆蓋，預設 45）
// 2. 輸了：先刷，等一半以上的人每個部位都換上「鍛造屋目前能買、自己能穿」的最高階再打
// 3. 贏過：冷卻好就再打
// 召喚方式：錢夠的人（非潛水、> 60 分收入）先 !喝 詛咒優酪乳，然後幾個在線的人打 !boss 區號湊人數。
const boss = {
  key: 'boss', name: '召喚頭目',
  doc: '第一次：全體中位數等級到頭目等級（皮卡卡 Lv45）；輸了：一半以上的人換滿當下最高階裝備再打；贏過：冷卻好就打。召喚前錢夠的人喝詛咒優酪乳，再由在線的人打 !boss 湊人數',
  defaults: { every: 600, firstLevel: { 3: 45 }, curse: true, curseIncomeMin: 60, retry: 'gear' },
  init(ctx) { ctx.state.lost = {}; ctx.state.next = ctx.o.every; },
  tick(ctx) {
    const { w, a, o, state, NV, U, s } = ctx;
    if (w.rt < state.next) return;
    state.next += o.every;
    if (s.boss || state.pending) return;
    if (!s.village.level('altar') || w.rt < s.bossMgr.cooldownUntil) return;
    const all = w.slimes; if (!all.length) return;
    const lv = U.median(all.map((x) => x.level));
    for (const bd of NV.BOSSES.slice().reverse()) {
      if (!NV.ZONES[bd.zone - 1].unlocked) continue;
      let ok;
      if (!(bd.zone in state.lost)) ok = lv >= ((o.firstLevel && o.firstLevel[bd.zone]) || bd.lv);
      else if (state.lost[bd.zone]) ok = o.retry === 'now' ? true
        : all.filter((x) => Math.min(...NV.EQUIP_SLOTS.map((q) => x.equip[q])) >= s.maxEquipTier(x)).length * 2 >= all.length;
      else ok = true;
      if (!ok) continue;
      summon(ctx, bd.zone, lv);
      break;
    }
  },
};

function summon(ctx, zone, lv) {
  const { w, a, o, state, NV } = ctx;
  const pres = a.present().filter((v) => a.slimeOf(v));
  if (o.curse) for (const v of pres) if (v.group.key !== 'lurk') {
    a.queue(v, () => { const sl = a.slimeOf(v); return sl && !sl.rbuff('curse') && sl.gold > sl.income(o.curseIncomeMin) ? '!喝 詛咒' : null; });
  }
  const need = w.C.bossSummonNeed || 1;
  const callers = pres.slice().sort((x, y) => rankGroup(x) - rankGroup(y)).slice(0, need);
  if (callers.length < need) { w.streamer('!召喚 ' + zone); ctx.emit('summon', { zone, lv, by: 'streamer' }); return; }
  for (const v of callers) a.queue(v, '!boss ' + zone);
  state.pending = { zone, at: w.rt };
  ctx.emit('summon', { zone, lv, by: 'chat' });
}
function rankGroup(v) { return { active: 0, semi: 1, lurk: 2 }[v.group.key] ?? 3; }

// 下一場（讀檔後時間從 0 開始）：重排檢查時間
boss.onSession = (ctx) => { ctx.state.next = ctx.w.rt + ctx.o.every; ctx.state.pending = null; };
// 頭目戰結束時記勝敗（runner 會轉呼叫）
boss.onBossEnd = (ctx, { zone, won }) => { ctx.state.lost[zone] = !won; ctx.state.pending = null; };
boss.onSecond = (ctx) => {
  const { state, w, s } = ctx;
  if (state.pending && (s.boss || w.rt - state.pending.at > 300)) state.pending = null;   // 開打了，或 5 分鐘還沒湊到就放棄
};

// ---- 建築投票：七成照優先順序（瞭望塔、公會 → 鍛造屋（大家等級超過鍛造屋上限時）→ 其他 → 再存一下），三成亂投 ----
const vote = {
  key: 'vote', name: '建築投票',
  doc: '在線的人看到投票就投（5～40 秒內）：七成照優先順序（瞭望塔、公會 → 鍛造屋（中位數等級超過鍛造屋上限）→ 其他 → 再存一下），三成隨便投',
  defaults: { smart: 0.7, delay: [5, 40], priority: ['watchtower', 'guild'] },
  init(ctx) { ctx.state.seen = null; },
  onSession(ctx) { ctx.state.seen = null; },
  tick(ctx) {
    const { w, a, o, state, s, U, C } = ctx;
    const V = s.village;
    if (!V.vote || V.vote === state.seen) return;
    state.seen = V.vote;
    const opts = V.vote.options;
    const med = U.median(w.slimes.map((x) => x.level));
    const rank = (op) => { if (op.skip) return 3; if (o.priority.includes(op.key)) return 0;
      if (op.key === 'smithy' && med > (C.smithyCap[V.level('smithy')] || 0)) return 1; return 2; };
    for (const v of a.present()) {
      let n = 1 + Math.floor(w.rng() * opts.length);
      if (w.rng() < o.smart && opts.length >= 2) {
        const best = opts.map((op, i) => [rank(op), i]).sort((x, y) => x[0] - y[0]);
        if (best[0][0] !== best[1][0]) n = best[0][1] + 1;
      }
      a.queue(v, '!蓋 ' + n, o.delay[0] + w.rng() * (o.delay[1] - o.delay[0]));
    }
  },
};

// ---- 隨機事件的反應 ----
// 預設只有天降優酪乳（一半的人 2 分鐘內講話）。!選、!開 這類事件預設不反應（之前確認的假設沒有），劇本可以打開。
const events = {
  key: 'events', name: '事件反應',
  doc: '天降優酪乳：一半的人在 5～110 秒內講話。其他事件（村民二選一、神秘寶箱）預設不反應',
  defaults: {
    react: {
      yogurtRain: { p: 0.5, delay: [5, 110], say: null },
      // choice: { p: 0.6, delay: [5, 60], say: () => '!選 2' },
      // chest: { p: 0.4, delay: [2, 30], say: '!開' },
    },
  },
  init(ctx) { ctx.state.last = null; },
  onSession(ctx) { ctx.state.last = null; },
  tick(ctx) {
    const { w, a, o, state, s } = ctx;
    const ev = s.events && s.events.cur;
    if (!ev || ev === state.last) return;
    state.last = ev;
    const r = o.react[ev.def.key];
    if (!r) return;
    for (const v of a.present()) {
      if (w.rng() >= r.p) continue;
      const delay = r.delay[0] + w.rng() * (r.delay[1] - r.delay[0]);
      const text = typeof r.say === 'function' ? r.say(v, ctx) : r.say;
      if (text) a.queue(v, text, delay);
      else ctx.later(delay, () => a.talk(v));
    }
  },
};

module.exports = { boss, vote, events };
