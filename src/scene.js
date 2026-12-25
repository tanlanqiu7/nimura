// 泥村物語 原型：主場景（地圖、更新迴圈、畫面 UI、指令）
window.NV = window.NV || {};

NV.MainScene = class extends Phaser.Scene {
  constructor() { super('main'); }

  preload() {
    if (NV.art) NV.art.preload(this);
    if (NV.sceneArt) NV.sceneArt.preload(this);
    if (NV.fx) NV.fx.preload(this);
    if (NV.mobArt) NV.mobArt.preload(this);
  }

  create() {
    const C = NV.CONFIG;
    if (NV.art) NV.art.create(this);
    if (NV.sceneArt) NV.sceneArt.create(this);
    if (NV.fx) NV.fx.create(this);
    if (NV.mobArt) NV.mobArt.create(this);
    NV.scene = this;
    this.rt = 0;                  // 實際秒（受 ?speed 影響，不受 gameSpeed 影響）
    this.gt = 0;                  // 遊戲秒
    this.slimes = new Map();      // userId -> Slime
    this.battles = [];
    this.lastCmd = new Map();     // userId -> { text, t }
    this.medianLevel = 1;
    this.speed = NV.params.speed;
    this.saveTimer = C.autosaveSec;
    this.boss = null;
    for (const z of NV.ZONES) z.unlocked = z.id === 1;
    this.village = new NV.Village(this);
    this.bossMgr = new NV.BossManager(this);
    this.events = new NV.EventManager(this);
    this.zoneCount = {}; this.zoneWear = {};
    this.zoneRecountAt = 0;
    this.hof = this.readStore(C.hofKey, []);
    this.skins = this.readStore(C.skinKey, {});

    this.drawMap();
    this.drawUI();
    this.village.drawAll();
    if (NV.sky) NV.sky.create(this);

    this.time.addEvent({ delay: 2000, loop: true, callback: () => this.refreshStats() });
    this.time.addEvent({ delay: 500, loop: true, callback: () => this.refreshPanel() });
    this.log('泥村開張！在聊天室打 !加入 生出你的薯來姆');

    if (NV.params.load) this.loadGame(true, NV.params.load === 'auto');
    if (NV.params.bots) this.addBots(NV.params.bots);

    this.chat = new NV.Chat(NV.params.channel, (m) => this.onChat(m), (t) => this.setStatus(t));
    if (!NV.params.channel) this.setStatus('未設定頻道：網址加上 ?channel=你的頻道名稱');
  }

  // ---------- 地圖 ----------
  drawMap() {
    if (NV.sceneArt && NV.sceneArt.on) { NV.sceneArt.drawMap(this); return; }
    // 以下是圖沒載到時的色塊備援
    const C = NV.CONFIG, U = NV.util;
    const g = this.add.graphics().setDepth(-100);
    g.fillStyle(0x5a4632, 1).fillRect(0, 0, C.width, C.height);

    for (const z of NV.ZONES) {
      const r = z.rect;
      g.fillStyle(z.color, 1).fillRoundedRect(r.x, r.y, r.w, r.h, 26);
      g.lineStyle(6, z.accent, 1).strokeRoundedRect(r.x, r.y, r.w, r.h, 26);
      // 點綴：草叢／石頭
      for (let i = 0; i < 26; i++) {
        const p = U.pointInRect(r, 30);
        g.fillStyle(z.accent, 0.35).fillEllipse(p.x, p.y, U.rand(16, 40), U.rand(8, 16));
      }
      this.add.text(r.x + 24, r.y + r.h - 18, z.id + '｜' + z.name,
        U.textStyle(30, '#fff7e6')).setOrigin(0, 1).setDepth(-50);
      if (!z.unlocked) this.drawLock(z);
    }

    // 村莊（凹口）
    const v = NV.VILLAGE;
    g.fillStyle(0x8a6a48, 1).fillRoundedRect(v.x, v.y, v.w, v.h, 30);
    g.lineStyle(8, 0x6b4f33, 1).strokeRoundedRect(v.x, v.y, v.w, v.h, 30);
    for (const z of NV.ZONES) g.fillStyle(0xa07c55, 1).fillCircle(z.gate.x, z.gate.y, 30);
    this.add.text(v.x + 18, v.y + 10, '泥村', U.textStyle(28, '#fff3d0')).setDepth(-40);
  }

  drawLock(z) {
    const U = NV.util, r = z.rect;
    const lock = this.add.graphics().setDepth(5000);
    lock.fillStyle(0x1e1610, 0.55).fillRoundedRect(r.x, r.y, r.w, r.h, 26);
    const t = this.add.text(r.x + r.w / 2, r.y + r.h / 2, '🔒 ' + z.name + '\n' + z.unlockText,
      U.textStyle(30, '#e8dccb', { align: 'center' })).setOrigin(0.5).setDepth(5001);
    z.lockObjs = [lock, t];
  }

  unlockZone(id, announce) {
    const z = NV.ZONES[id - 1];
    if (z.unlocked) return;
    z.unlocked = true;
    if (NV.sceneArt && NV.sceneArt.on) NV.sceneArt.openZone(this, z, announce);
    else (z.lockObjs || []).forEach((o) => o.destroy());
    z.lockObjs = null;
    if (announce) this.banner2('🗺 ' + z.name + ' 開放了！打 !打 ' + id + ' 前往', 6);
  }

  zoneAt(p) {
    for (const z of NV.ZONES) {
      const r = z.rect;
      if (p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h) return z.id;
    }
    return 0;
  }

  readStore(key, def) {
    try { return JSON.parse(localStorage.getItem(key) || 'null') || def; } catch (e) { return def; }
  }
  writeStore(key, v) { try { localStorage.setItem(key, JSON.stringify(v)); } catch (e) { /* 無痕或 OBS 不能存就算了 */ } }

  // 每秒重算各區人數、各區配戴的寶物（愛熱鬧、獨行俠、渾沌符石、炸蝦髮夾用）
  recountZones() {
    const cnt = {}, wear = {};
    for (const sl of this.slimes.values()) {
      if (!sl.alive) continue;
      const z = this.zoneAt(sl);
      cnt[z] = (cnt[z] || 0) + 1;
      if (sl.relic) { wear[z] = wear[z] || {}; wear[z][sl.relic] = (wear[z][sl.relic] || 0) + 1; }
    }
    this.zoneCount = cnt; this.zoneWear = wear;
  }

  lowestInZone(zid, except) {
    let best = null;
    for (const sl of this.slimes.values()) {
      if (sl === except || !sl.alive || this.zoneAt(sl) !== zid) continue;
      if (!best || sl.level < best.level) best = sl;
    }
    return best;
  }

  // ---------- 畫面 UI ----------
  drawUI() {
    const U = NV.util, C = NV.CONFIG;
    // 左上（畫面最上緣）：指令提示輪播，一次一條
    // 上一局的名人堂：開場 1 小時內穿插在指令提示裡輪播
    this.hofTips = [];
    const last = this.hof[this.hof.length - 1];
    if (last) {
      for (const b of NV.BOARDS) if (last[b.key] && last[b.key].length) this.hofTips.push('🏛 名人堂（上一局）' + b.title + '：' + last[b.key].join('、'));
    }
    this.tipIndex = 0;
    this.tipText = this.add.text(24, 8, '💡 ' + NV.CHEATSHEET[0], U.textStyle(22, '#ffe7a8')).setDepth(9000);
    this.time.addEvent({ delay: C.tipRotateSec * 1000, loop: true, callback: () => {
      this.tipIndex++;
      const list = this.rt < 3600 && this.hofTips.length ? NV.CHEATSHEET.concat(this.hofTips) : NV.CHEATSHEET;
      const tip = list[this.tipIndex % list.length];
      this.tweens.add({ targets: this.tipText, alpha: 0, duration: 250, yoyo: true,
        onYoyo: () => this.tipText.setText((tip.startsWith('🏛') ? '' : '💡 ') + tip) });
    } });

    // 左上（指令提示下方）：三個排行榜，有人打 !排行 才浮現一段時間
    this.board = this.add.container(20, 46).setDepth(9000).setVisible(false);
    const bb = this.add.graphics();
    bb.fillStyle(0x2a1d12, 0.85).fillRoundedRect(0, 0, 630, 150, 14);
    this.board.add(bb);
    this.boardCols = NV.BOARDS.map((b, i) => {
      const x = 14 + i * 206;
      this.board.add(this.add.text(x, 8, b.icon + ' ' + b.name, U.textStyle(19, '#ffe7a8')));
      this.board.add(this.add.text(x, 32, '👑' + b.title, U.textStyle(15, '#ffd34a')));
      const t = this.add.text(x, 58, '', U.textStyle(17, '#ffffff', { lineSpacing: 5 }));
      this.board.add(t);
      return t;
    });

    // 頂列右側：倉庫一行；下方面板有事（頭目召喚、投票）才展開
    this.storageText = this.add.text(C.width - 24, 8, '', U.textStyle(22, '#ffe7a8')).setOrigin(1, 0).setDepth(9000);
    this.panelBg = this.add.graphics().setDepth(8990);
    this.panelText = this.add.text(C.width - 446, 56, '', U.textStyle(19, '#ffffff', { lineSpacing: 6 })).setDepth(9000);

    // 上方中間：訊息橫幅
    this.banner = this.add.text(C.width / 2, 8, '', U.textStyle(22, '#fff7e6')).setOrigin(0.5, 0).setDepth(9000);
    // 大公告（蓋好建築、頭目等）
    this.bigText = this.add.text(C.width / 2, 150, '', U.textStyle(34, '#ffe7a8', { align: 'center' })).setOrigin(0.5).setDepth(9600).setAlpha(0);
    // 頭目血條
    this.bossBar = this.add.graphics().setDepth(9500);
    this.bossText = this.add.text(C.width / 2, 48, '', U.textStyle(22, '#ffffff')).setOrigin(0.5, 0).setDepth(9501);

    // 下方：連線狀態與人數（小字）
    this.statusText = this.add.text(C.width - 16, C.height - 10, '', U.textStyle(15, '#e8dccb'))
      .setOrigin(1, 1).setDepth(9000).setAlpha(0.8);
    this.countText = this.add.text(16, C.height - 10, '', U.textStyle(15, '#e8dccb'))
      .setOrigin(0, 1).setDepth(9000).setAlpha(0.8);
  }

  setStatus(t) { this.statusText.setText(t); }

  log(msg) {
    // 只顯示最新一則，避免跟左上指令提示重疊
    this.banner.setText(msg);
  }

  // 大公告：秒數為實際時間
  banner2(msg, sec = 4) {
    this.log(msg);
    this.bigText.setText(msg).setAlpha(1);
    if (this.bigTween) this.bigTween.remove();
    this.bigTween = this.tweens.add({ targets: this.bigText, alpha: 0, delay: sec * 1000, duration: 600 });
  }

  floatText(x, y, text, color = '#ffffff', size = 18) {
    if (this.fxDelay) { const d = this.fxDelay; this.time.delayedCall(d, () => this.floatText(x, y, text, color, size)); return; }
    x = NV.util.clamp(x, 80, NV.CONFIG.width - 80);
    const t = this.add.text(x, y, String(text), NV.util.textStyle(size, color)).setOrigin(0.5).setDepth(8000);
    this.tweens.add({ targets: t, y: y - 36, alpha: 0, duration: 900, ease: 'Cubic.easeOut', onComplete: () => t.destroy() });
  }

  // 三個排行榜的前 N 名
  rankings(n = 3) {
    const list = [...this.slimes.values()];
    const out = {};
    for (const b of NV.BOARDS) out[b.key] = list.filter((x) => b.val(x) > 0).sort((x, y) => b.val(y) - b.val(x) || (y.exp - x.exp)).slice(0, n);
    return out;
  }

  refreshStats() {
    const list = [...this.slimes.values()];
    this.medianLevel = NV.util.median(list.map((s) => s.level));
    const R = this.rankings(3);
    NV.BOARDS.forEach((b, i) => {
      this.boardCols[i].setText(R[b.key].map((x, j) => (j + 1) + '. ' + x.name.slice(0, 8) + ' ' + b.fmt(x)).join('\n') || '—');
    });
    // 第一名掛稱號；三榜前 3 名掛名牌框（取最好的名次）
    const title = new Map(), rank = new Map();
    for (const b of NV.BOARDS) {
      R[b.key].forEach((x, j) => {
        if (j === 0) title.set(x, (title.get(x) ? title.get(x) + '・' : '') + b.title);
        rank.set(x, Math.min(rank.get(x) || 9, j + 1));
      });
    }
    for (const x of list) x.setRank(title.get(x) || '', rank.get(x) || 0);
    this.countText.setText('薯來姆 ' + this.slimes.size + ' 隻　中位數 Lv' + Math.floor(this.medianLevel));
  }

  refreshPanel() {
    const C = NV.CONFIG, V = this.village, B = this.bossMgr;
    // 頂列右側：倉庫一行（沒開放的素材不顯示）
    const mats = ['powder'];
    if (NV.ZONES[1].unlocked || V.storage.wood) mats.push('wood');
    if (NV.ZONES[2].unlocked || V.storage.chaos) mats.push('chaos');
    for (const k of ['batter', 'shell', 'dice']) if (V.storage[k]) mats.push(k);
    this.storageText.setText(mats.map((k) => NV.MATERIALS[k].icon + V.storage[k]).join('　'));

    // 有事才往下展開：頭目召喚／集合（戰鬥中看上方血條）、建築投票
    const lines = [];
    const b = this.boss;
    if (b && b.phase === 'gather') { const tr = C.bossTier(b.participants.size); lines.push('👹 ' + b.def.short + ' 集合中 ' + b.arrived.size + '/' + b.participants.size + '（' + tr.label + '檔 血×' + tr.mul + '）'); }
    else if (!b) {
      const pend = [1, 2, 3].map((z) => [z, B.pendingCount(z)]).filter((x) => x[1] > 0);
      if (pend.length) lines.push('👹 召喚中 ' + pend.map(([z, n]) => NV.BOSSES[z - 1].short + ' ' + n + '/' + C.bossSummonNeed).join('、'));
    }
    lines.push(...this.events.lines());
    const sk = [...this.slimes.values()].filter((x) => x.ticket);
    if (sk.length) lines.push('🎫 天賦券：' + sk.map((x) => x.name.slice(0, 8)).join('、') + ' 打 !券 1/2/0');
    if (V.vote) {
      const t = V.tally();
      lines.push('🗳 建築投票 剩 ' + Math.ceil(V.vote.endAt - this.rt) + ' 秒');
      V.vote.options.forEach((o, i) => {
        lines.push('  !蓋 ' + (i + 1) + '　' + V.optionName(o) + (o.cost ? '（' + V.costText(o.cost) + '）' : '') + (o.key === 'smithy' ? '　⚒ 下一階裝備要它' : '') + '　' + t[i] + ' 票');
      });
    }
    this.panelBg.clear();
    this.panelText.setText(lines.join('\n')).setVisible(lines.length > 0);
    if (!lines.length) return;
    const h = this.panelText.height + 20, w = Math.min(760, Math.max(300, this.panelText.width + 28));
    this.panelText.x = C.width - 20 - w + 14;
    this.panelBg.fillStyle(0x2a1d12, 0.82).fillRoundedRect(C.width - 20 - w, 46, w, h, 14);
    if (V.vote) this.panelBg.lineStyle(3, 0xffe7a8, 1).strokeRoundedRect(C.width - 20 - w, 46, w, h, 14);
  }

  drawBossBar() {
    const C = NV.CONFIG, g = this.bossBar;
    g.clear();
    const f = this.boss && this.boss.fight;
    if (!f || f.done) { this.bossText.setText(''); return; }
    const m = f.boss, r = Math.max(0, m.hp / m.maxHp), w = 700, x = C.width / 2 - w / 2;
    g.fillStyle(0x2a1d12, 0.85).fillRoundedRect(x - 8, 42, w + 16, 66, 12);
    g.fillStyle(0x5a2a20, 1).fillRect(x, 78, w, 20);
    g.fillStyle(f.shellUntil > this.gt ? 0x8ab0d0 : 0xe8604a, 1).fillRect(x, 78, w * r, 20);
    const left = Math.max(0, Math.ceil(f.endAt - this.rt));
    this.bossText.setText(f.def.name + '　' + Math.ceil(r * 100) + '%　⏱ ' + Math.floor(left / 60) + ':' + String(left % 60).padStart(2, '0') + '　👥 ' + f.members.length + (f.tier ? '（' + f.tier.label + '檔 血×' + f.tier.mul + '）' : ''));
  }

  showBoard() {
    this.refreshStats();
    if (!this.board.visible) {
      this.board.setVisible(true).setAlpha(0);
      this.tweens.add({ targets: this.board, alpha: 1, duration: 300 });
    }
    if (this.boardTimer) this.boardTimer.remove();
    this.boardTimer = this.time.delayedCall(NV.CONFIG.boardShowSec * 1000, () => {
      this.tweens.add({ targets: this.board, alpha: 0, duration: 400, onComplete: () => this.board.setVisible(false) });
    });
  }

  showBossResult(r) {
    const U = NV.util, C = NV.CONFIG;
    if (this.bossResult) this.bossResult.destroy();
    const bg = this.add.graphics();
    bg.fillStyle(0x2a1d12, 0.92).fillRoundedRect(0, 0, 860, 420, 24);
    bg.lineStyle(4, 0xffe7a8, 1).strokeRoundedRect(0, 0, 860, 420, 24);
    const parts = [bg];
    parts.push(this.add.text(430, 20, (r.won ? '🎉 擊敗 ' : '⌛ 沒打倒 ') + r.def.name + (r.won ? '' : '（還剩 ' + Math.max(1, Math.ceil(r.hpLeft * 100)) + '% 血）'), U.textStyle(34, '#ffe7a8')).setOrigin(0.5, 0));
    if (r.mvp) parts.push(this.add.text(430, 70, '👑 MVP　' + r.mvp.name, U.textStyle(28, '#fff3b0')).setOrigin(0.5, 0));
    const col = (title, list, k, x) => {
      parts.push(this.add.text(x, 130, title, U.textStyle(24, '#ffe7a8')));
      parts.push(this.add.text(x, 170, list.map((sl, i) => (i + 1) + '. ' + sl.name.slice(0, 9) + '\n    ' + Math.round(r.stat.get(sl)[k])).join('\n') || '—',
        U.textStyle(20, '#ffffff', { lineSpacing: 4 })));
    };
    col('⚔ 輸出榜', r.boards.dmg, 'dmg', 40);
    col('🛡 承傷榜', r.boards.tank, 'tank', 320);
    col('💚 治療榜', r.boards.heal, 'heal', 600);
    if (r.won) parts.push(this.add.text(430, 350, '參加者各得 💰' + r.gold + '、' + NV.MATERIALS[r.def.material].icon + '1（三榜前 3 名加碼）'
      + (r.loot && r.loot.length ? '\n💎 ' + r.loot.join('、') : ''), U.textStyle(19, '#e8dccb', { align: 'center' })).setOrigin(0.5, 0));
    this.bossResult = this.add.container(C.width / 2 - 430, 200, parts).setDepth(9900);
    this.time.delayedCall(25000 * (C.gameSpeed / this.speed), () => { if (this.bossResult) { this.bossResult.destroy(); this.bossResult = null; } });
  }

  // 晚加入追趕倍率
  catchUpMul(sl) {
    const C = NV.CONFIG;
    const d = this.medianLevel - sl.level;
    return d <= 0 ? 1 : Math.min(C.catchUpMax, 1 + C.catchUpPerLevel * d);
  }

  // ---------- 戰鬥 ----------
  findBattleNear(sl) {
    const C = NV.CONFIG;
    // 跟隨：對方在同區打就直接過去
    const f = sl.follow && this.slimes.get(sl.follow);
    if (f && f.battle && !f.battle.isBoss && !f.battle.done && !f.battle.full && f.battle.zone.id === sl.huntZone) return f.battle;
    let best = null, bd = C.joinBattleRadius;
    for (const b of this.battles) {
      if (b.done || b.isBoss || b.full || b.zone.id !== sl.huntZone || (!b.slimes.length && !b.wide)) continue;
      const d = b.wide ? 0 : NV.util.dist(sl, b);   // 菁英、金色薯來姆：同區的人都會過去
      if (d < bd) { bd = d; best = b; }
    }
    return best;
  }

  // 越遠越強：選打得贏的最遠一段（該段最低等級 ≤ 自己等級）
  bandFor(sl) {
    const z = NV.ZONES[sl.huntZone - 1];
    let band = z.bands[0];
    for (const b of z.bands) if (b.lv[0] <= sl.level) band = b;
    return band;
  }

  huntPoint(sl) {
    const z = NV.ZONES[sl.huntZone - 1], U = NV.util;
    const band = this.bandFor(sl);
    const p = U.pointInRect(z.hunt);
    if (band.x) p.x = U.rand(band.x[0], band.x[1] - 80);
    if (band.dist) {
      // 蝸林：往左或往右（跟自己現在比較近的那一側）
      const side = sl.x < z.gate.x - 20 ? -1 : sl.x > z.gate.x + 20 ? 1 : (Math.random() < 0.5 ? -1 : 1);
      p.x = z.gate.x + side * U.rand(band.dist[0], band.dist[1]);
      if (side > 0) p.x -= 60;
    }
    return p;
  }

  startBattle(sl) {
    const z = NV.ZONES[sl.huntZone - 1];
    const r = z.hunt;
    const x = NV.util.clamp(sl.x, r.x, r.x + r.w - 100);
    const y = NV.util.clamp(sl.y, r.y, r.y + r.h);
    const band = this.bandFor(sl);
    const b = new NV.Battle(this, z, band, x + 20, y, sl.level);
    this.battles.push(b);
    b.addSlime(sl);
  }

  // ---------- 指令 ----------
  onChat(m) {
    const C = NV.CONFIG;
    const sl = this.slimes.get(m.userId);
    if (sl) { sl.lastChat = this.rt; sl.talk(); if (sl.name !== m.name) { sl.name = m.name; sl.updateLabel(); } }
    const text = m.text.trim();
    if (!text.startsWith('!') && !text.startsWith('！')) return;
    const [rawCmd, ...args] = text.replace(/^！/, '!').split(/\s+/);
    const cmd = rawCmd.toLowerCase();

    // 冷卻（主播不受限）：每人所有指令共用 commandCooldownMs；部分指令另有各自冷卻 cmdCooldowns。冷卻中直接忽略、不跳字
    if (!m.isBroadcaster) {
      const now = this.time.now, prev = this.lastCmd.get(m.userId) || { t: -1e12, per: {} };
      if (now - prev.t < C.commandCooldownMs) return;
      const grp = Object.keys(C.cmdCooldowns).find((g) => g.split(',').includes(cmd));
      if (grp && now - (prev.per[grp] || -1e12) < C.cmdCooldowns[grp] * 1000) return;
      prev.t = now; if (grp) prev.per[grp] = now;
      this.lastCmd.set(m.userId, prev);
    }
    const n = parseInt(args[0], 10);

    switch (cmd) {
      case '!加入': case '!j': return this.cmdJoin(m);
      case '!打': case '!h': return this.cmdHunt(sl, args[0]);
      case '!練': case '!t': return this.cmdTrain(sl);
      case '!我': case '!me': return this.cmdMe(sl);
      case '!排行': case '!rank': return this.showBoard();
      case '!轉': case '!c': return this.cmdJob(sl, n);
      case '!買': case '!b': return this.cmdBuy(sl);
      case '!吃': return sl && sl.buySpecial(args.join(''), false, 'food');     // 餐廳：幸運吉拿棒、超級巧克力
      case '!喝': return sl && sl.buySpecial(args.join(''), false, 'potion');  // 藥水鋪：紅蘿蔔汁、詛咒優酪乳
      case '!跟': case '!f': return this.cmdFollow(sl, args.join(' '));
      case '!boss': return this.bossMgr.request(sl, n);
      case '!蓋': case '!v': return this.village.castVote(sl, n);
      case '!寶': case '!r': return isNaN(n) ? this.showCard(sl, 'relic') : sl && sl.equipRelic(n);
      case '!天賦': case '!tl': return this.showCard(sl, 'talent');
      case '!洗': case '!rr': return this.cmdReroll(sl);
      case '!券': case '!k': return this.cmdTicket(sl, n);
      case '!抽': case '!g': return this.cmdGacha(sl, n);
      case '!豪華': case '!gg': return this.cmdGacha(sl, 10);
      case '!換': return this.cmdSkinTrade(sl, n);
      case '!捐': case '!d': return this.cmdDonate(sl, args[0]);
      case '!造型': case '!s': return this.cmdSkin(sl, n);
      case '!選': return this.events.cmdChoice(sl, n);
      case '!開': return this.events.cmdOpen(sl);
    }
    if (!m.isBroadcaster) return;   // 主播專用（mod 視為一般觀眾）
    switch (cmd) {
      case '!召喚': return this.bossMgr.force(n);
      case '!否決': if (this.village.vote) this.village.closeVote('veto'); return;
      case '!指定': return this.village.designate(args.join(''));
      case '!存檔': return this.saveGame(true);
      case '!讀檔': return this.loadGame(true);
      case '!結算': return this.showSummary();
      case '!事件': return this.events.start(args.join(''));
    }
    if (!NV.params.test) return;
    // 測試用（只有網址加 ?test 時有效）
    switch (cmd) {
      case '!素材': for (const k of Object.keys(NV.MATERIALS)) this.village.addMaterial(k, n || 100); return;
      case '!升': if (sl) { sl.setLevel(n || sl.level + 5); this.log(sl.name + ' 變成 Lv' + sl.level); } return;
      case '!全升': for (const x of this.slimes.values()) x.setLevel(n || 20); return;
      case '!金': if (sl) sl.gold += n || 10000; return;
      case '!寶物': if (sl) { if (n) sl.giveTreasure(n); else NV.TREASURES.forEach((t) => sl.giveTreasure(t.id)); } return;
      case '!給天賦': if (sl) { const t = NV.TALENTS.find((x) => x.name === args[0]); if (t && !sl.hasT(t.key)) sl.addTalent(t.key); } return;
      case '!心情': if (sl) sl.mood = isNaN(n) ? 0 : n; return;
      case '!飽足': if (sl) sl.food = isNaN(n) ? 0 : n; return;
      case '!全轉':  // 讓假觀眾隨機轉職
        for (const x of this.slimes.values()) {
          if (x.level >= C.job1Level && x.job === 'novice') this.setJob(x, NV.util.pick(NV.FIRST_JOBS));
          if (x.level >= C.job2Level && NV.JOBS[x.job].tier === 1) this.setJob(x, NV.util.pick(NV.JOBS[x.job].next));
        }
        return;
    }
  }

  cmdJoin(m) {
    if (this.slimes.has(m.userId)) return;
    if (this.banned && this.banned.has(m.userId)) return;   // 主播後台踢出＋這場不能加入
    if (this.slimes.size >= NV.CONFIG.maxSlimes) return;
    const owned = this.skins[m.userId];
    const sl = new NV.Slime(this, { id: m.userId, name: m.name, skin: owned ? owned.cur : -1 });
    this.slimes.set(m.userId, sl);
    this.log(m.name + ' 加入了泥村！');
  }

  cmdHunt(sl, arg) {
    if (!sl) return;
    const id = parseInt(arg || sl.zone, 10);
    const z = NV.ZONES[id - 1];
    if (!z) return;
    if (!z.unlocked) { this.floatText(sl.x, sl.y - 50, z.name + ' 還沒開放', '#ffb0a0'); return; }
    sl.follow = null;
    const changed = sl.zone !== id || sl.mode !== 'hunt';
    if (!changed) return;
    sl.zone = id; sl.mode = 'hunt'; sl.wrongZone = 0;
    this.redirect(sl, 'toZone');
    this.floatText(sl.x, sl.y - 50, '出發去 ' + z.name, '#fff3b0');
  }

  // 換目的地：頭目戰、休息、出生中不打斷
  redirect(sl, st) {
    if (this.boss && this.boss.participants.has(sl.id)) return;
    if (sl.alive && sl.state !== 'resting' && sl.state !== 'spawn') { sl.leaveBattle(); sl.setState(st); }
  }

  cmdTrain(sl) {
    if (!sl || sl.mode === 'train') return;
    sl.mode = 'train';
    sl.follow = null;
    this.redirect(sl, 'toTraining');
    this.floatText(sl.x, sl.y - 50, '去訓練場', '#fff3b0');
  }

  cmdJob(sl, n) {
    if (!sl) return;
    const C = NV.CONFIG, j = NV.JOBS[sl.job];
    const say = (t, c = '#ffb0a0') => this.floatText(sl.x, sl.y - 50, t, c);
    if (j.tier === 0) {
      if (sl.level < C.job1Level) return say('Lv' + C.job1Level + ' 才能轉職');
      const key = NV.FIRST_JOBS[n - 1];
      if (!key) return say('!轉 1守衛 2弓箭手 3學者 4盜賊');
      this.setJob(sl, key);
    } else if (j.tier === 1) {
      if (sl.level < C.job2Level) return say('Lv' + C.job2Level + ' 才能 2 轉');
      if (this.village.level('guild') < 1) return say('要先蓋公會才能 2 轉');
      const key = j.next[n - 1];
      if (!key) return say('!轉 1 ' + NV.JOBS[j.next[0]].name + '　!轉 2 ' + NV.JOBS[j.next[1]].name);
      this.setJob(sl, key);
    }
  }

  setJob(sl, key) {
    sl.job = key;
    sl.cds = {};
    sl.recalcStats();
    sl.updateLabel();
    const j = NV.JOBS[key];
    this.floatText(sl.x, sl.y - 60, '轉職成 ' + j.name + '！', '#ffe066', 22);
    this.log(sl.name + ' 轉職成 ' + j.name + '！');
  }

  // !買：每次把錢花在最落後的那一格，買得起的最好裝備，一直買到買不起
  equipPrice(i) {
    const C = NV.CONFIG;
    return Math.round(C.equipPriceMinutes * C.incomePerMin(C.equipTiers[i]));
  }

  maxEquipTier(sl) {
    const C = NV.CONFIG;
    const cap = Math.min(sl.level, C.smithyCap[this.village.level('smithy')] || 0);
    let best = -1;
    C.equipTiers.forEach((lv, i) => { if (lv <= cap) best = i; });
    return best;
  }

  cmdBuy(sl, quiet) {
    if (!sl) return 0;
    if (sl.sulk) { if (!quiet) this.floatText(sl.x, sl.y - 50, '心情太差，不想換裝…（講講話吧）', '#ffb0a0'); return 0; }
    const max = this.maxEquipTier(sl);
    const bought = [];
    for (let guard = 0; guard < 20; guard++) {
      const slot = NV.EQUIP_SLOTS.slice().sort((a, b) => sl.equip[a] - sl.equip[b])[0];
      if (sl.equip[slot] >= max) break;
      let t = -1;
      for (let i = max; i > sl.equip[slot]; i--) if (Math.round(this.equipPrice(i) * sl.priceMul()) <= sl.gold) { t = i; break; }
      if (t < 0) break;
      sl.pay(this.equipPrice(t));
      sl.equip[slot] = t;
      bought.push(NV.EQUIP_NAMES[slot] + ' Lv' + NV.CONFIG.equipTiers[t]);
    }
    if (quiet) { if (bought.length) sl.recalcStats(); return bought.length; }
    if (bought.length) {
      sl.recalcStats();
      this.floatText(sl.x, sl.y - 56, '買了 ' + bought.join('、'), '#fff3b0', 16);
    } else {
      const slot = NV.EQUIP_SLOTS.slice().sort((a, b) => sl.equip[a] - sl.equip[b])[0];
      const next = sl.equip[slot] + 1;
      if (sl.equip[slot] >= max) this.floatText(sl.x, sl.y - 50, '裝備已經是目前最好的', '#ffb0a0');
      else this.floatText(sl.x, sl.y - 50, '金幣不夠（' + NV.EQUIP_NAMES[slot] + ' 要 ' + this.equipPrice(next) + '）', '#ffb0a0');
    }
    return bought.length;
  }

  // !洗：占卜屋洗天賦（未滿 5 個加 1 個，滿了隨機換掉 1 個）
  rerollPrice(sl) {
    const off = NV.BUILD_FX.fortune.off[this.village.level('fortune')] || 0;
    return Math.round(sl.income(NV.CONFIG.rerollMinutes * Math.max(1, sl.talents.length)) * (1 - off) * (sl.wears(17) ? 0.5 : 1));
  }

  cmdReroll(sl) {
    if (!sl) return;
    const say = (t, c = '#ffb0a0') => this.floatText(sl.x, sl.y - 50, t, c);
    if (this.village.level('fortune') < 1) return say('要先蓋占卜屋');
    const free = this.events.active('seer') && !this.events.used.seer.has(sl.id);
    const price = this.rerollPrice(sl);
    if (!free && !sl.pay(price)) return say('金幣不夠（要 ' + Math.round(price * sl.priceMul()) + '）');
    if (free) this.events.used.seer.add(sl.id);
    sl.addTalent(NV.drawTalent(sl.talents));
  }

  // !券 1/2/0：天賦券二選一，0 放棄
  cmdTicket(sl, n) {
    if (!sl || !sl.ticket) return;
    if (n === 1 || n === 2) sl.addTalent(sl.ticket[n - 1]);
    else if (n === 0) this.floatText(sl.x, sl.y - 50, '放棄天賦券', '#fff3b0');
    else return;
    sl.ticket = null;
  }

  // !抽：扭蛋屋
  gachaPrice(sl) {
    const off = NV.BUILD_FX.gacha.off[this.village.level('gacha')] || 0;
    const band = Math.max(1, Math.floor(sl.level / 5) * 5);   // 價格隨等級段，不遞增
    return Math.round(NV.CONFIG.incomePerMin(band) * NV.GACHA.priceMinutes * (1 - off));
  }

  // !抽：單抽；!抽 10（或 !豪華）：豪華扭蛋，10 連抽、約 100 分鐘收入、必出史詩以上
  cmdGacha(sl, n) {
    if (!sl) return;
    const G = NV.GACHA;
    const say = (t, c = '#ffb0a0') => this.floatText(sl.x, sl.y - 50, t, c);
    if (this.village.level('gacha') < 1) return say('要先蓋扭蛋屋');
    const deluxe = n === 10;
    const half = !deluxe && this.events.active('stylist') && !this.events.used.stylist.has(sl.id);
    const price = Math.round(this.gachaPrice(sl) * (deluxe ? G.deluxeMul : 1) * (half ? 0.5 : 1));
    if (!sl.pay(price)) return say('金幣不夠（' + (deluxe ? '豪華 10 連 ' : '一抽 ') + Math.round(price * sl.priceMul()) + '）');
    if (half) this.events.used.stylist.add(sl.id);
    if (!deluxe) {
      const r = this.gachaDraw(sl);
      this.floatText(sl.x, sl.y - 60, '🎰 ' + r.text.split('（')[0], r.color, 18);
      if (r.tier !== 'legend') this.log('🎰 ' + sl.name + ' 抽到 ' + r.text);
      return;
    }
    const res = [];
    for (let i = 0; i < 10; i++) {
      const force = i === 9 && !res.some((r) => r.tier === 'epic' || r.tier === 'legend');
      res.push(this.gachaDraw(sl, force));
    }
    const good = res.filter((r) => r.tier === 'epic' || r.tier === 'legend').map((r) => r.text.split('（')[0]);
    const cnt = (t) => res.filter((r) => r.tier === t).length;
    this.floatText(sl.x, sl.y - 60, '🎰 豪華 10 連：' + good.join('、'), '#d0a0ff', 18);
    this.log('🎰 ' + sl.name + ' 豪華 10 連：' + good.join('、') + '（另有 普通' + cnt('common') + ' 稀有' + cnt('rare') + '）');
  }

  // 抽一次；force＝這抽至少史詩
  gachaDraw(sl, force) {
    const G = NV.GACHA, U = NV.util, C = NV.CONFIG;
    sl.pity.epic++; sl.pity.skin++;
    let r = Math.random(), tier = 'common';
    for (const [t, p] of G.rates) { if (r < p) { tier = t; break; } r -= p; }
    if (sl.pity.skin >= G.pitySkin) tier = 'legend';
    else if ((force || sl.pity.epic >= G.pityEpic) && (tier === 'common' || tier === 'rare')) tier = 'epic';
    if (tier === 'epic' || tier === 'legend') sl.pity.epic = 0;
    let text;
    if (tier === 'common') {
      sl.gainExp(C.expPerMin(sl.level) * 10); text = '小經驗書';
    } else if (tier === 'rare') {
      if (Math.random() < 0.5) { sl.gainExp(C.expPerMin(sl.level) * 30); text = '大經驗書'; }
      else {
        const next = Math.min(C.equipTiers.length - 1, this.maxEquipTier(sl) + 1);
        const slot = U.pick(NV.EQUIP_SLOTS.filter((k) => sl.equip[k] < next)) || 'weapon';
        sl.equip[slot] = Math.max(sl.equip[slot], next); sl.recalcStats();
        text = '高階' + NV.EQUIP_NAMES[slot] + ' Lv' + C.equipTiers[next];
      }
    } else if (tier === 'epic') {
      if (Math.random() < 0.5 && !sl.ticket) {
        const a = NV.drawTalent(sl.talents), b = NV.drawTalent(sl.talents.concat(a));
        sl.ticket = [a, b];
        text = '天賦券（!券 1 ' + NV.talentDef(a).name + '　!券 2 ' + NV.talentDef(b).name + '　!券 0 放棄）';
      } else {
        sl.giveTreasure(U.pick(NV.TREASURES.filter((t) => t.src === 'any')).id, '扭蛋'); text = '寶物';
      }
    } else {
      sl.pity.skin = 0;
      const own = this.skinOf(sl);
      const i = U.randInt(0, G.skins.length - 1);
      if (own.own.includes(i)) {
        own.frag = (own.frag || 0) + 1;   // 重複造型 → 造型碎片
        text = '重複造型「' + G.skins[i].name + '」→ 造型碎片 ' + own.frag + '/' + G.fragNeed;
        if (own.frag >= G.fragNeed) this.floatText(sl.x, sl.y - 80, '碎片集滿！!換 編號 換指定造型', '#ffd34a');
      } else {
        own.own.push(i); own.cur = i;
        sl.setSkin(i, true);
        text = '造型「' + G.skins[i].name + '」';
        this.banner2('🌟 ' + sl.name + ' 抽到傳說造型「' + G.skins[i].name + '」！', 6);
      }
      this.writeStore(C.skinKey, this.skins);
    }
    const color = { common: '#ffffff', rare: '#8ad0ff', epic: '#d0a0ff', legend: '#ffd34a' }[tier];
    return { tier, text, color };
  }

  // !捐：捐 10 分鐘收入給王之雕像，拿 5 分鐘經驗
  // !捐（10 分鐘收入）／!捐 5000（金額）／!捐 30%（身上金幣的百分比）。不夠就捐全部；最低 1 分鐘收入
  cmdDonate(sl, arg) {
    if (!sl) return;
    const C = NV.CONFIG;
    let amt;
    const a = (arg || '').replace('％', '%');
    if (!a) amt = sl.income(C.statueCmdMin);
    else if (a.endsWith('%')) amt = sl.gold * Math.min(100, Math.max(0, parseFloat(a))) / 100;
    else amt = parseInt(a.replace(/,/g, ''), 10);
    if (!(amt > 0)) return;
    amt = Math.floor(Math.min(amt, sl.gold));
    const min = Math.ceil(sl.income(C.statueDonateMinMin));
    if (amt < min) return this.floatText(sl.x, sl.y - 50, '最少要捐 ' + NV.fmtNum(min) + ' 金幣', '#ffb0a0');
    this.village.donate(sl, amt);
    this.floatText(sl.x, sl.y - 50, '👑 捐了 ' + NV.fmtNum(amt) + ' 金幣', '#ffd34a');
  }

  skinOf(sl) { return this.skins[sl.id] || (this.skins[sl.id] = { own: [], cur: -1, frag: 0 }); }

  // !換 編號：造型碎片集滿換指定造型
  cmdSkinTrade(sl, n) {
    if (!sl) return;
    const G = NV.GACHA, own = this.skinOf(sl);
    const say = (t, c = '#ffb0a0') => this.floatText(sl.x, sl.y - 50, t, c);
    if ((own.frag || 0) < G.fragNeed) return say('造型碎片 ' + (own.frag || 0) + '/' + G.fragNeed);
    const i = n - 1;
    if (!G.skins[i]) return say('造型編號 1~' + G.skins.length);
    if (own.own.includes(i)) return say('已經有「' + G.skins[i].name + '」了');
    own.frag -= G.fragNeed; own.own.push(i); own.cur = i;
    sl.setSkin(i, true);
    this.writeStore(NV.CONFIG.skinKey, this.skins);
    this.banner2('🌟 ' + sl.name + ' 用碎片換到造型「' + G.skins[i].name + '」！', 6);
  }

  // !造型 編號：換成抽到過的造型，0 換回原本
  cmdSkin(sl, n) {
    if (!sl) return;
    const own = this.skins[sl.id] || { own: [], cur: -1 };
    if (n === 0) { own.cur = -1; sl.setSkin(-1); }
    else if (own.own.includes(n - 1)) { own.cur = n - 1; sl.setSkin(n - 1); }
    else return this.floatText(sl.x, sl.y - 50, own.own.length ? '你有的造型：' + own.own.map((i) => i + 1).join('、') : '還沒有造型（!抽）', '#ffb0a0');
    this.skins[sl.id] = own;
    this.writeStore(NV.CONFIG.skinKey, this.skins);
  }

  cmdFollow(sl, name) {
    if (!sl || !name) return;
    const key = name.replace(/^@/, '').toLowerCase();
    const t = [...this.slimes.values()].find((x) => x !== sl && (x.name.toLowerCase() === key || String(x.id).toLowerCase() === key))
      || [...this.slimes.values()].find((x) => x !== sl && x.name.toLowerCase().startsWith(key));
    if (!t) { this.floatText(sl.x, sl.y - 50, '找不到 ' + name, '#ffb0a0'); return; }
    sl.follow = t.id;
    sl.mode = 'hunt';
    this.floatText(sl.x, sl.y - 50, '跟著 ' + t.name, '#fff3b0');
    sl.wrongZone = 0;
    if (sl.zone !== t.zone && NV.ZONES[t.zone - 1].unlocked) { sl.zone = t.zone; this.redirect(sl, 'toZone'); }
  }

  // ---------- 個人小卡（!我、!天賦、!寶）----------
  // 集中排在村莊區 2 欄 × 3 列，最多 6 張；滿了就排隊，前面的消失再補上
  cardLines(sl, kind) {
    const C = NV.CONFIG;
    if (kind === 'talent') {
      return [['✨ ' + sl.name + ' 的天賦', '#ffe7a8']].concat(sl.talents.length ? sl.talents.map((k) => {
        const t = NV.talentDef(k);
        return [t.name + '｜' + t.desc, t.cat === 'neg' ? '#ffb0a0' : '#ffffff'];
      }) : [['還沒有天賦']]).concat(sl.ticket ? [['🎫 !券 1 ' + NV.talentDef(sl.ticket[0]).name + '　!券 2 ' + NV.talentDef(sl.ticket[1]).name, '#7fe0ff']] : []);
    }
    if (kind === 'relic') {
      const r = sl.relic ? NV.treasureDef(sl.relic) : null;
      const ids = Object.keys(sl.treasures);
      return [['💎 ' + sl.name + ' 的寶物', '#ffe7a8'],
        ['配戴 ' + (r ? r.id + ' ' + r.name : '—'), '#7fe0ff'],
        [r ? r.desc : (ids.length ? '打 !寶 編號 戴上' : '打怪、頭目、扭蛋會掉寶物')],
        ['收藏 ' + ids.length + ' 種' + (ids.length ? '：' + ids.map((id) => id + (sl.treasures[id] ? '+' + sl.treasures[id] : '')).join(' ') : '')]];
    }
    const stateText = {
      spawn: '剛出生', toZone: '出發中', hunting: '找怪中', fighting: '戰鬥中', toVillage: '回村中',
      resting: '休息中', toTraining: '去訓練場', training: '訓練中', ghost: '倒下了', toEvent: '回村防守',
      ghostFloat: '飄回神殿', reviving: '復活中', bossGather: '頭目集合', bossWait: '等頭目',
    }[sl.state] || sl.state;
    const j = NV.JOBS[sl.job];
    const eq = NV.EQUIP_SLOTS.map((k) => (sl.equip[k] >= 0 ? C.equipTiers[sl.equip[k]] : '－')).join('/');
    const pct = sl.level >= C.maxLevel ? 'MAX' : Math.floor(sl.exp / C.expToNext(sl.level) * 100) + '%';
    return [['📋 ' + sl.name, '#ffe7a8'],
      ['Lv' + sl.level + ' ' + j.name + '　經驗 ' + pct + (j.tier === 0 && sl.level >= C.job1Level ? '　可 !轉' : '')],
      ['❤ ' + Math.ceil(sl.hp) + '/' + Math.round(sl.stats.maxHp) + '　⚔ ' + Math.round(sl.stats.atk) + '　🧪 ' + sl.potions],
      ['🍙 ' + Math.round(sl.food) + '　😊 ' + Math.round(sl.mood) + '　💰 ' + NV.fmtNum(sl.gold) + (sl.specialIcons() ? '　' + sl.specialIcons() : '')],
      ['裝備 Lv' + eq + '　' + (sl.sulk ? '鬧脾氣中' : stateText)]];
  }

  showCard(sl, kind) {
    if (!sl) return;
    this.cards = this.cards || new Array(6).fill(null);
    this.cardQueue = this.cardQueue || [];
    // 同一隻同一種已經在顯示／排隊就不重複
    const shown = this.cards.findIndex((c) => c && c.sl === sl && c.kind === kind);
    if (shown >= 0) { this.drawCard(shown, sl, kind); return; }
    if (this.cardQueue.some((q) => q.sl === sl && q.kind === kind)) return;
    const free = this.cards.indexOf(null);
    if (free >= 0) this.drawCard(free, sl, kind);
    else if (this.cardQueue.length < 30) this.cardQueue.push({ sl, kind });
    this.drawCardQueue();
  }

  drawCard(i, sl, kind) {
    const U = NV.util, V = NV.VILLAGE, W = 290, H = 178;
    const old = this.cards[i];
    if (old) { old.obj.destroy(); old.timer.remove(); }
    const x = V.x + 12 + (i % 2) * (W + 16), y = V.y + 52 + Math.floor(i / 2) * (H + 12);
    const g = this.add.graphics();
    g.fillStyle(0x2a1d12, 0.92).fillRoundedRect(0, 0, W, H, 12);
    g.lineStyle(3, 0xffe7a8, 1).strokeRoundedRect(0, 0, W, H, 12);
    const parts = [g];
    const lines = this.cardLines(sl, kind);
    const build = (size) => {
      let yy = 10; const out = [];
      for (const [t, c] of lines) {
        const tx = this.add.text(12, yy, t, U.textStyle(size, c || '#ffffff', { wordWrap: { width: W - 22, useAdvancedWrap: true } }));
        out.push(tx); yy += tx.height + 3;
      }
      return { out, h: yy };
    };
    let r = build(17);
    if (r.h > H - 6) { r.out.forEach((o) => o.destroy()); r = build(14); }
    parts.push(...r.out);
    const obj = this.add.container(x, y, parts).setDepth(9500).setAlpha(0);
    this.tweens.add({ targets: obj, alpha: 1, duration: 200 });
    const timer = this.time.delayedCall(NV.CONFIG.cardShowSec * 1000, () => this.closeCard(i));
    this.cards[i] = { sl, kind, obj, timer };
  }

  closeCard(i) {
    const c = this.cards[i];
    if (!c) return;
    c.obj.destroy();
    this.cards[i] = null;
    // 排隊的補上（已經離開的薯來姆跳過）
    while (this.cardQueue.length) {
      const q = this.cardQueue.shift();
      if (this.slimes.get(q.sl.id) === q.sl) { this.drawCard(i, q.sl, q.kind); break; }
    }
    this.drawCardQueue();
  }

  drawCardQueue() {
    const V = NV.VILLAGE;
    if (!this.cardQueueText) this.cardQueueText = this.add.text(V.x + V.w / 2, V.y + V.h - 6, '', NV.util.textStyle(17, '#ffe7a8')).setOrigin(0.5, 1).setDepth(9501);
    this.cardQueueText.setText(this.cardQueue.length ? '還有 ' + this.cardQueue.length + ' 張排隊中' : '');
  }

  cmdMe(sl) { this.showCard(sl, 'me'); }

  // ---------- 存檔 ----------
  // 手動存檔（!存檔）和自動存檔（每分鐘，當機救援用）分開放，避免新的一場蓋掉上一場的存檔
  saveGame(announce) {
    const data = { v: 2, t: Date.now(), slimes: [...this.slimes.values()].map((s) => s.serialize()),
      village: this.village.serialize(), boss: this.bossMgr.serialize() };
    try {
      localStorage.setItem(NV.CONFIG.saveKey + (announce ? '' : '_auto'), JSON.stringify(data));
      if (announce) this.log('已存檔（' + data.slimes.length + ' 隻薯來姆）');
    } catch (e) { this.log('存檔失敗'); }
  }

  loadGame(announce, auto = false) {
    let data;
    try { data = JSON.parse(localStorage.getItem(NV.CONFIG.saveKey + (auto ? '_auto' : '')) || 'null'); } catch (e) { data = null; }
    if (!data) { if (announce) this.log('沒有存檔'); return; }
    if (this.boss) this.bossMgr.end();
    this.battles.forEach((b) => b.done || (b.isBoss ? b.end(false) : b.finish(false)));
    for (const s of this.slimes.values()) s.destroy();
    this.slimes.clear();
    if (data.village) this.village.load(data.village);   // 先開區，薯來姆才回得去原本的區
    this.bossMgr.load(data.boss);
    for (const d of data.slimes) this.slimes.set(d.id, new NV.Slime(this, d));
    this.log('讀取存檔：' + data.slimes.length + ' 隻薯來姆回來了');
    this.refreshStats();
  }

  // !結算：本場成績＋三榜前 3 名寫進名人堂（跨局保留，下一局開場輪播）
  showSummary() {
    const U = NV.util, C = NV.CONFIG;
    if (this.summary) this.summary.destroy();
    const list = [...this.slimes.values()];
    const kills = list.reduce((a, s) => a + s.kills, 0);
    const R = this.rankings(3);
    const entry = { t: Date.now() };
    for (const b of NV.BOARDS) entry[b.key] = R[b.key].map((x) => x.name);
    if (list.length) {
      this.hof.push(entry);
      this.hof = this.hof.slice(-20);
      this.writeStore(C.hofKey, this.hof);
    }
    const W = 900, H = 560;
    const bg = this.add.graphics();
    bg.fillStyle(0x2a1d12, 0.92).fillRoundedRect(0, 0, W, H, 24);
    bg.lineStyle(4, 0xffe7a8, 1).strokeRoundedRect(0, 0, W, H, 24);
    const parts = [bg];
    parts.push(this.add.text(W / 2, 26, '本場結算', U.textStyle(44, '#ffe7a8')).setOrigin(0.5, 0));
    parts.push(this.add.text(W / 2, 92, '薯來姆 ' + this.slimes.size + ' 隻　共擊敗 ' + kills + ' 隻怪物　中位數 Lv' + Math.floor(this.medianLevel),
      U.textStyle(24)).setOrigin(0.5, 0));
    NV.BOARDS.forEach((b, i) => {
      const x = 50 + i * 280;
      parts.push(this.add.text(x, 160, b.icon + ' ' + b.name, U.textStyle(26, '#ffe7a8')));
      parts.push(this.add.text(x, 198, '👑 ' + b.title, U.textStyle(20, '#ffd34a')));
      parts.push(this.add.text(x, 240, R[b.key].map((s, j) => ['🥇', '🥈', '🥉'][j] + ' ' + s.name.slice(0, 9) + '\n　 ' + b.fmt(s)).join('\n') || '—',
        U.textStyle(22, '#ffffff', { lineSpacing: 8 })));
    });
    parts.push(this.add.text(W / 2, H - 50, '🏛 前 3 名已寫進名人堂，下一局開場輪播', U.textStyle(20, '#e8dccb')).setOrigin(0.5, 0));
    this.summary = this.add.container(C.width / 2 - W / 2, C.height / 2 - H / 2, parts).setDepth(9900);
    this.time.delayedCall(30000, () => { if (this.summary) { this.summary.destroy(); this.summary = null; } });
  }

  // ---------- 測試用假觀眾 ----------
  addBots(n) {
    for (let i = 0; i < n; i++) {
      const id = 'bot' + Math.floor(Math.random() * 1e9);
      this.onChat({ userId: id, login: id, name: '測試薯' + (this.slimes.size + 1), text: '!加入', isMod: false });
    }
  }

  // ---------- 主迴圈 ----------
  update(time, deltaMs) {
    const C = NV.CONFIG;
    const dt = Math.min(0.1, deltaMs / 1000) * this.speed;
    this.gt += dt;
    this.rt += dt / C.gameSpeed;
    for (const b of this.battles) b.update(dt);
    this.battles = this.battles.filter((b) => !b.done);
    for (const s of this.slimes.values()) s.update(dt);
    if (this.rt >= this.zoneRecountAt) { this.zoneRecountAt = this.rt + 1; this.recountZones(); }
    this.village.update();
    this.bossMgr.update();
    this.events.update();
    if (NV.sky) NV.sky.update(deltaMs / 1000, dt / C.gameSpeed);
    this.drawBossBar();
    this.saveTimer -= dt / this.speed;
    if (this.saveTimer <= 0) { this.saveTimer = C.autosaveSec; this.saveGame(false); }
  }
};
