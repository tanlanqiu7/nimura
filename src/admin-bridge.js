// 泥村物語 原型：遊戲這一端的主播後台接口（後台畫面在 admin.html）
// 後台每 2 秒打招呼；最近 6 秒內有後台在看，遊戲才每秒送一次全部資料，平常不花力氣
window.NV = window.NV || {};

NV.AdminBridge = (() => {
  const STATE_NAMES = {
    spawn: '出生', idle: '待機', toZone: '出門', hunting: '找怪', fighting: '戰鬥', toVillage: '回村',
    resting: '休息', toTraining: '去訓練', training: '訓練', ghost: '幽靈', ghostFloat: '幽靈回村', reviving: '復活中',
    bossGather: '頭目集合', bossWait: '頭目等待', toEvent: '去事件',
  };
  let link, lastPing = -1e9;
  const S = () => NV.scene;

  function start() {
    const q = new URLSearchParams(location.search);
    link = new NV.AdminLink(onMsg);
    if (q.get('obs') !== null) link.connectObs(q.get('obs'), parseInt(q.get('obsport') || '4455', 10));
    setInterval(() => { if (S() && Date.now() - lastPing < 6000) link.send({ type: 'snap', snap: snapshot() }); }, 1000);
  }

  function onMsg(m) {
    if (!S()) return;
    if (m.type === 'ping') { lastPing = Date.now(); return; }
    if (m.type === 'act') {
      let r;
      try { r = act(m.act, m.id, m.args || {}); } catch (e) { r = '出錯了：' + e.message; }
      link.send({ type: 'done', act: m.act, msg: r || '' });
      link.send({ type: 'snap', snap: snapshot() });
    }
  }

  // ---------- 送給後台的資料 ----------
  function slimeInfo(sl) {
    const s = S(), C = NV.CONFIG, st = sl.stats, sk = s.skins[sl.id];
    const f = sl.follow && s.slimes.get(sl.follow);
    return {
      id: sl.id, name: sl.name, job: sl.job, jobName: NV.JOBS[sl.job].name, jobIcon: NV.JOBS[sl.job].icon || '',
      level: sl.level, exp: Math.floor(sl.exp), expNeed: C.expToNext(sl.level), gold: Math.round(sl.gold),
      hp: Math.round(sl.hp), maxHp: Math.round(st.maxHp), shield: Math.round(sl.shield || 0), alive: sl.alive,
      state: STATE_NAMES[sl.state] || sl.state, train: sl.mode === 'train', sulk: !!sl.sulk,
      zone: sl.zone, zoneName: NV.ZONES[sl.zone - 1].name, follow: f ? f.name : '',
      equip: NV.EQUIP_SLOTS.map((k) => sl.equip[k] + 1),
      mood: Math.round(sl.mood), food: Math.round(sl.food), potions: sl.potions, choco: !!sl.choco,
      kills: sl.kills, bossDmg: Math.round(sl.bossDmg), matGiven: sl.matGiven, idle: Math.floor(s.rt - sl.lastChat),
      atk: Math.round(st.atk), def: Math.round(st.def), spd: +st.atkInterval.toFixed(2), dodge: Math.round(st.dodge * 100), crit: Math.round(st.crit * 100),
      talents: sl.talents.map((k) => { const t = NV.talentDef(k); return { key: k, name: t.name, neg: t.cat === 'neg' }; }),
      treasures: Object.entries(sl.treasures).map(([id, lv]) => ({ id: +id, name: NV.treasureDef(+id).name, lv, worn: +id === sl.relic })),
      ticket: !!sl.ticket,
      skins: sk ? sk.own.map((i) => ({ i, name: NV.GACHA.skins[i].name, cur: i === sk.cur })) : [], frag: sk ? sk.frag || 0 : 0,
      pity: sl.pity,
    };
  }

  function snapshot() {
    const s = S(), V = s.village, B = s.bossMgr;
    const b = s.boss;
    const boss = b ? b.def.name + '（' + (b.phase === 'gather' ? '集合中 ' + b.arrived.size + '/' + b.participants.size : '戰鬥中 ' + b.participants.size + ' 人') + '）'
      : (s.rt < B.cooldownUntil ? '冷卻中，還要 ' + Math.ceil((B.cooldownUntil - s.rt) / 60) + ' 分' : '可以召喚');
    const e = s.events.cur;
    let vote = null;
    if (V.vote) { const t = V.tally(); vote = { left: Math.ceil(V.vote.endAt - s.rt), options: V.vote.options.map((o, i) => ({ name: V.optionName(o), votes: t[i] })) }; }
    return {
      slimes: [...s.slimes.values()].map(slimeInfo),
      village: {
        count: s.slimes.size, median: Math.floor(s.medianLevel), online: V.onlineNow(), avgOnline: +V.avgOnline().toFixed(1),
        costMul: +V.costMul().toFixed(2), statueStage: V.statueStage(), statueGold: Math.round(V.statueGold),
        zones: NV.ZONES.filter((z) => z.unlocked).map((z) => z.name).join('、'), boss,
        event: e ? e.def.icon + ' ' + e.def.name + (e.endAt ? '（剩 ' + Math.ceil((e.endAt - s.rt) / 60) + ' 分）' : '') : '',
        rt: Math.floor(s.rt), vote,
        buildings: NV.BUILDING_DEFS.map((d) => ({ name: d.name, lv: V.level(d.key), max: d.max })),
        storage: Object.entries(NV.MATERIALS).map(([k, m]) => ({ name: m.icon + ' ' + m.name, n: V.storage[k] })),
      },
      banned: s.banned ? [...s.banned.entries()].map(([id, name]) => ({ id, name })) : [],
      lists: {
        jobs: Object.entries(NV.JOBS).map(([k, j]) => ({ k, name: j.name })),
        zones: NV.ZONES.map((z) => ({ id: z.id, name: z.name, open: z.unlocked })),
        talents: NV.TALENTS.map((t) => ({ k: t.key, name: t.name })),
        treasures: NV.TREASURES.map((t, i) => ({ id: i + 1, name: t.name })),
        skins: NV.GACHA.skins.map((k, i) => ({ i, name: k.name })),
        bosses: NV.BOSSES.map((x, i) => ({ id: i + 1, name: x.name })),
        buildings: NV.BUILDING_DEFS.map((d) => d.name),
        events: NV.EVENTS.map((x) => ({ k: x.key, name: x.icon + ' ' + x.name })),
      },
    };
  }

  // ---------- 後台按下的動作 ----------
  function heal(sl) { if (!sl.alive) sl.revive(1); else sl.hp = sl.stats.maxHp; }

  function kick(sl, ban) {
    const s = S();
    sl.destroy();
    s.slimes.delete(sl.id);
    if (s.boss) { s.boss.participants.delete(sl.id); s.boss.arrived.delete(sl.id); }
    for (const x of s.slimes.values()) if (x.follow === sl.id) x.follow = null;
    if (ban) { s.banned = s.banned || new Map(); s.banned.set(sl.id, sl.name); }
    s.log(sl.name + ' 離開了泥村');
  }

  function act(a, id, g) {
    const s = S(), sl = id && s.slimes.get(id), U = NV.util;
    const per = ['setLv', 'addExp', 'setGold', 'setMood', 'setFood', 'setJob', 'hunt', 'train', 'addTal', 'rmTal', 'addTre', 'rmTre', 'giveSkin', 'rmSkin', 'revive', 'kick', 'ban'];
    if (per.includes(a) && !sl) return '找不到這隻薯來姆（可能離開了）';
    const v = +g.v;
    switch (a) {
      case 'setLv': if (v > 0) { sl.setLevel(v); s.log('主播把 ' + sl.name + ' 調成 Lv' + sl.level); return '等級改好了'; } return;
      case 'addExp': if (v > 0) { sl.gainExp(v); return '加了 ' + v + ' 經驗'; } return;
      case 'setGold': if (v >= 0) { sl.gold = Math.round(v); return '金幣改好了'; } return;
      case 'setMood': if (!isNaN(v)) { sl.mood = U.clamp(v, 0, 100); return '心情改好了'; } return;
      case 'setFood': if (!isNaN(v)) { sl.food = U.clamp(v, 0, 100); return '飽足改好了'; } return;
      case 'setJob': if (NV.JOBS[g.v]) { s.setJob(sl, g.v); return '職業改好了'; } return;
      case 'hunt': sl.mode = 'train'; s.cmdHunt(sl, String(v)); return '出發去打怪';
      case 'train': s.cmdTrain(sl); return '去訓練了';
      case 'addTal': if (sl.hasT(g.v)) return '已經有這個天賦'; sl.addTalent(g.v); return '給了天賦';
      case 'rmTal': sl.talents = sl.talents.filter((k) => k !== g.v); sl.recalcStats(); return '拿掉天賦';
      case 'addTre': sl.giveTreasure(v, '主播'); return '給了寶物';
      case 'rmTre': delete sl.treasures[v]; if (sl.relic === v) sl.relic = 0; sl.recalcStats(); s.village.dirtyMuseum = true; return '拿掉寶物';
      case 'giveSkin': {
        const k = NV.GACHA.skins[v]; if (!k) return;
        const own = s.skinOf(sl);
        if (!own.own.includes(v)) own.own.push(v);
        own.cur = v; sl.setSkin(v, true);
        s.writeStore(NV.CONFIG.skinKey, s.skins);
        s.banner2('🎁 主播送給 ' + sl.name + ' 造型「' + k.name + '」！', 6);
        return '送出造型「' + k.name + '」';
      }
      case 'rmSkin': {
        const own = s.skinOf(sl);
        own.own = own.own.filter((x) => x !== v);
        if (own.cur === v) { own.cur = -1; sl.setSkin(-1, true); }
        s.writeStore(NV.CONFIG.skinKey, s.skins);
        return '拿掉造型';
      }
      case 'revive': heal(sl); return '補好了';
      case 'kick': kick(sl, false); return '踢出了';
      case 'ban': kick(sl, true); return '踢出了，這場不能再加入';
      case 'unban': if (s.banned) s.banned.delete(g.v); return '解除了';
      case 'allRevive': for (const x of s.slimes.values()) if (!x.alive) heal(x); return '全部復活';
      case 'allHeal': for (const x of s.slimes.values()) heal(x); return '全部補滿';
      case 'allGold': if (v > 0) { for (const x of s.slimes.values()) x.gold += v; s.log('主播發給每隻薯來姆 ' + v + ' 金幣！'); return '每隻發了 ' + v + ' 金幣'; } return;
      case 'summon': { const why = s.bossMgr.blocker(v, true); if (why) return why; s.bossMgr.force(v); return '召喚了'; }
      case 'veto': if (!s.village.vote) return '沒有投票'; s.village.closeVote('veto'); return '否決了';
      case 'designate': s.village.designate(g.v); return '指定了 ' + g.v;
      case 'event': s.events.start(g.v); return '觸發事件';
      case 'save': s.saveGame(true); return '已存檔';
      case 'load': s.loadGame(true, false); return '讀了存檔';
      case 'loadAuto': s.loadGame(true, true); return '讀了自動存檔';
      case 'summary': s.showSummary(); return '結算畫面出來了';
      case 'reset': {
        const q = new URLSearchParams(location.search); q.delete('load'); q.delete('bots');
        setTimeout(() => { location.search = q.toString(); }, 300);
        return '遊戲重新開始';
      }
    }
  }

  return { start, snapshot, act };
})();

NV.AdminBridge.start();
