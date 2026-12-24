// 假觀眾：分組（活躍／半活躍／潛水…）、什麼時候講話、什麼時候做決定、在線人數曲線、中途加入離開。
// 假觀眾跟真人一樣只能「在聊天室打字」：!加入、!買、!打 2… 都走遊戲真正的指令解析與冷卻。
// 一個人連下好幾個指令時會排隊，照遊戲的冷卻（commandCooldownMs、cmdCooldowns）間隔送出。

// 預設分組＝泥球確認的「最後一次整局模擬」假設（2026-12-09）
const DEFAULT_GROUPS = [
  { key: 'active', name: '活躍', share: 0.3, talkEvery: [300, 300], actEvery: [600, 600], firstAct: [600, 600] },
  { key: 'semi', name: '半活躍', share: 0.5, actEvery: [1500, 2100], firstAct: [0, 1800], burst: [1, 2], burstGap: 60 },
  { key: 'lurk', name: '潛水', share: 0.2, actEvery: [3000, 4200], firstAct: [0, 3600] },
];

// 在線人數曲線：[[小時, 人數], ...]，中間線性內插；不給＝全部人從頭待到尾
function curveAt(curve, h) {
  if (!curve || !curve.length) return Infinity;
  if (h <= curve[0][0]) return curve[0][1];
  for (let i = 1; i < curve.length; i++) {
    const [h1, n1] = curve[i], [h0, n0] = curve[i - 1];
    if (h <= h1) return n0 + (n1 - n0) * (h - h0) / (h1 - h0 || 1);
  }
  return curve[curve.length - 1][1];
}

class Audience {
  // opts: { viewers, groups, online, joinSpread }
  constructor(world, opts = {}) {
    this.w = world;
    this.groups = opts.groups || DEFAULT_GROUPS;
    this.online = opts.online || null;
    this.joinSpread = opts.joinSpread ?? 0;     // 開台時大家在幾秒內陸續 !加入
    const N = opts.viewers || 10;
    this.list = [];
    // 依比例分組（跟舊 season.js 一樣：前 30% 活躍、接著 50% 半活躍…）
    const cum = []; let acc = 0; for (const g of this.groups) { acc += g.share; cum.push(acc); }
    for (let i = 0; i < N; i++) {
      const f = i / N; let gi = cum.findIndex((c) => f < c - 1e-9); if (gi < 0) gi = this.groups.length - 1;
      const id = 'v' + String(i + 1).padStart(3, '0');
      this.list.push({ id, name: '測試薯' + (i + 1), i, group: this.groups[gi], present: false, joined: false,
        queue: [], nextSendAt: 0, per: {}, nextAct: 0, nextTalk: Infinity, talkLeft: 0, nextChat: 0, sent: {} });
    }
    this.cmdCount = {};
    this.listeners = [];
  }

  get world() { return this.w; }
  byId(id) { return this.list.find((v) => v.id === id); }
  slimeOf(v) { return this.w.s.slimes.get(v.id); }
  present() { return this.list.filter((v) => v.present); }
  inGroup(key) { return this.list.filter((v) => v.group.key === key); }

  // ---- 送訊息 ----
  talk(v) { this.w.chat(v.id, v.name, '哈哈'); }
  // 立刻送（不排隊）。回傳遊戲有沒有收（冷卻中就不收）
  sendNow(v, text) {
    this.w.chat(v.id, v.name, text);
    const cmd = text.split(/\s+/)[0];
    this.cmdCount[cmd] = (this.cmdCount[cmd] || 0) + 1;
  }
  // 排隊送：item 可以是字串，或「輪到時才決定要打什麼」的函式（回傳字串或 null）
  queue(v, item, delaySec = 0) {
    v.queue.push({ item, at: this.w.rt + delaySec });
  }
  // 依遊戲設定的冷卻估計下一次能送的時間（真正擋不擋由遊戲決定）
  cooldownFor(cmd) {
    const C = this.w.C;
    const base = (C.commandCooldownMs || 0) / 1000;
    let per = 0, grp = null;
    if (C.cmdCooldowns) grp = Object.keys(C.cmdCooldowns).find((g) => g.split(',').includes(cmd.toLowerCase()));
    if (grp) per = C.cmdCooldowns[grp];
    return { base, grp, per };
  }
  flush(v) {
    const rt = this.w.rt;
    while (v.queue.length && rt >= v.nextSendAt && rt >= v.queue[0].at) {
      const head = v.queue[0];
      const text = typeof head.item === 'function' ? head.item() : head.item;
      if (!text) { v.queue.shift(); continue; }
      const cmd = text.split(/\s+/)[0];
      const cd = this.cooldownFor(cmd);
      if (cd.grp && rt < (v.per[cd.grp] || -1e9) + cd.per) { head.at = (v.per[cd.grp] || 0) + cd.per + 1; return; }
      v.queue.shift();
      this.sendNow(v, text);
      v.nextSendAt = rt + cd.base + 1 + this.w.rng() * 2;    // 真人看到冷卻會隔幾秒再打
      if (cd.grp) v.per[cd.grp] = rt;
    }
  }

  // ---- 每秒更新：誰在線、誰該講話、誰該做決定 ----
  // onAct(v) 由 runner 提供：做決定（呼叫行為模組）
  tick(onAct) {
    const w = this.w, rt = w.rt, h = rt / 3600;
    // 在線人數曲線
    const target = Math.min(this.list.length, Math.round(curveAt(this.online, h)));
    let pres = this.present();
    if (pres.length < target) {
      const away = this.list.filter((v) => !v.present);
      while (pres.length < target && away.length) { const v = away.splice(Math.floor(w.rng() * away.length), 1)[0]; this.arrive(v); pres.push(v); }
    } else if (pres.length > target && this.online) {
      while (pres.length > target) { const v = pres.splice(Math.floor(w.rng() * pres.length), 1)[0]; this.leave(v); }
    }
    for (const v of this.list) {
      if (!v.present) continue;
      if (!v.joined) { if (rt >= v.joinAt) { this.sendNow(v, '!加入'); v.joined = true; } else continue; }
      const g = v.group;
      if (g.talkEvery && rt >= v.nextChat) { this.talk(v); v.nextChat = rt + rand(w, g.talkEvery); }
      if (v.talkLeft > 0 && rt >= v.nextTalk) { this.talk(v); v.talkLeft--; v.nextTalk = rt + (g.burstGap || 60); }
      if (rt >= v.nextAct) {
        if (!g.talkEvery) this.talk(v);
        onAct(v);
        v.nextAct = rt + rand(w, g.actEvery);
        if (g.burst) { v.talkLeft = randInt(w, g.burst); v.nextTalk = rt + (g.burstGap || 60); }
      }
      this.flush(v);
    }
  }

  arrive(v) {
    const rt = this.w.rt, g = v.group;
    v.present = true;
    if (!v.joined) v.joinAt = rt + (this.joinSpread ? this.w.rng() * this.joinSpread : 0);
    v.nextAct = rt + rand(this.w, g.firstAct || g.actEvery);
    v.nextChat = rt + (g.talkEvery ? g.talkEvery[0] : Infinity);
    v.talkLeft = 0;
    if (v.joined) this.talk(v);       // 回來的人講句話
    for (const f of this.listeners) f('arrive', v);
  }
  leave(v) { v.present = false; v.queue = []; for (const f of this.listeners) f('leave', v); }

  // 下一場（讀檔後）：在線的人重新開始計時
  restart() {
    for (const v of this.list) { v.queue = []; v.nextSendAt = 0; v.per = {}; if (v.present) { v.present = false; this.arrive(v); } }
  }
}

function rand(w, [a, b]) { return a + w.rng() * (b - a); }
function randInt(w, [a, b]) { return Math.floor(a + w.rng() * (b - a + 1)); }

module.exports = { Audience, DEFAULT_GROUPS, curveAt, rand, randInt };
