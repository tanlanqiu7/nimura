// 泥村物語 原型：主場景（地圖、更新迴圈、畫面 UI、指令）
window.NV = window.NV || {};

NV.MainScene = class extends Phaser.Scene {
  constructor() { super('main'); }

  create() {
    const C = NV.CONFIG;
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

    this.drawMap();
    this.drawUI();
    this.village.drawAll();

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
    const t = this.add.text(r.x + r.w / 2, r.y + r.h / 2 + (z.id === 3 ? 80 : 0), '🔒 ' + z.name + '\n' + z.unlockText,
      U.textStyle(30, '#e8dccb', { align: 'center' })).setOrigin(0.5).setDepth(5001);
    z.lockObjs = [lock, t];
  }

  unlockZone(id, announce) {
    const z = NV.ZONES[id - 1];
    if (z.unlocked) return;
    z.unlocked = true;
    (z.lockObjs || []).forEach((o) => o.destroy());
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

  // ---------- 畫面 UI ----------
  drawUI() {
    const U = NV.util, C = NV.CONFIG;
    // 左上（畫面最上緣）：指令提示輪播，一次一條
    this.tipIndex = 0;
    this.tipText = this.add.text(24, 8, '💡 ' + NV.CHEATSHEET[0], U.textStyle(22, '#ffe7a8')).setDepth(9000);
    this.time.addEvent({ delay: C.tipRotateSec * 1000, loop: true, callback: () => {
      this.tipIndex = (this.tipIndex + 1) % NV.CHEATSHEET.length;
      this.tweens.add({ targets: this.tipText, alpha: 0, duration: 250, yoyo: true,
        onYoyo: () => this.tipText.setText('💡 ' + NV.CHEATSHEET[this.tipIndex]) });
    } });

    // 左上：等級榜，有人打 !排行 才顯示一段時間
    this.board = this.add.container(40, 56).setDepth(9000).setVisible(false);
    const bb = this.add.graphics();
    bb.fillStyle(0x2a1d12, 0.85).fillRoundedRect(0, 0, 560, 250, 14);
    this.board.add(bb);
    this.board.add(this.add.text(16, 10, '🏆 等級榜', U.textStyle(22, '#ffe7a8')));
    this.board.add(this.add.text(300, 10, '📦 素材貢獻榜', U.textStyle(22, '#ffe7a8')));
    this.boardText = this.add.text(16, 46, '', U.textStyle(19, '#ffffff', { lineSpacing: 8 }));
    this.boardText2 = this.add.text(300, 46, '', U.textStyle(19, '#ffffff', { lineSpacing: 8 }));
    this.board.add([this.boardText, this.boardText2]);

    // 右上：常駐資訊欄（倉庫、頭目、投票）
    this.panelBg = this.add.graphics().setDepth(8990);
    this.panelText = this.add.text(C.width - 446, 56, '', U.textStyle(19, '#ffffff', { lineSpacing: 6 })).setDepth(9000);

    // 上方中間：訊息橫幅
    this.banner = this.add.text(C.width / 2 + 120, 8, '', U.textStyle(22, '#fff7e6')).setOrigin(0.5, 0).setDepth(9000);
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
    x = NV.util.clamp(x, 80, NV.CONFIG.width - 80);
    const t = this.add.text(x, y, String(text), NV.util.textStyle(size, color)).setOrigin(0.5).setDepth(8000);
    this.tweens.add({ targets: t, y: y - 36, alpha: 0, duration: 900, ease: 'Cubic.easeOut', onComplete: () => t.destroy() });
  }

  refreshStats() {
    const list = [...this.slimes.values()];
    this.medianLevel = NV.util.median(list.map((s) => s.level));
    const top = list.slice().sort((a, b) => b.level - a.level || b.exp - a.exp).slice(0, 5);
    this.boardText.setText(top.map((s, i) => (i + 1) + '. ' + s.name.slice(0, 10) + '  Lv' + s.level).join('\n') || '還沒有人加入');
    const mat = list.filter((s) => s.matGiven > 0).sort((a, b) => b.matGiven - a.matGiven).slice(0, 5);
    this.boardText2.setText(mat.map((s, i) => (i + 1) + '. ' + s.name.slice(0, 10) + '  ' + s.matGiven).join('\n') || '還沒有素材');
    this.countText.setText('薯來姆 ' + this.slimes.size + ' 隻　中位數 Lv' + Math.floor(this.medianLevel));
  }

  refreshPanel() {
    const C = NV.CONFIG, V = this.village, B = this.bossMgr;
    const lines = [];
    // 倉庫
    const mats = ['powder'];
    if (NV.ZONES[1].unlocked || V.storage.wood) mats.push('wood');
    if (NV.ZONES[2].unlocked || V.storage.chaos) mats.push('chaos');
    for (const k of ['batter', 'shell', 'dice']) if (V.storage[k]) mats.push(k);
    lines.push('🏘 倉庫　' + mats.map((k) => NV.MATERIALS[k].icon + V.storage[k]).join('　'));
    // 頭目
    let bossLine;
    const b = this.boss;
    if (b && b.phase === 'gather') bossLine = '👹 ' + b.def.short + ' 集合中 ' + b.arrived.size + '/' + b.participants.size;
    else if (b && b.phase === 'fight') bossLine = '👹 ' + b.def.short + ' 戰鬥中';
    else if (V.level('altar') < 1) bossLine = '👹 頭目：要先蓋召喚祭壇';
    else if (this.rt < B.cooldownUntil) bossLine = '👹 頭目冷卻 ' + Math.ceil((B.cooldownUntil - this.rt) / 60) + ' 分';
    else {
      const pend = [1, 2, 3].map((z) => [z, B.pendingCount(z)]).filter((x) => x[1] > 0);
      bossLine = pend.length
        ? '👹 召喚中 ' + pend.map(([z, n]) => NV.BOSSES[z - 1].short + ' ' + n + '/' + C.bossSummonNeed).join('、')
        : '👹 可召喚：!BOSS 區號';
    }
    lines.push(bossLine);
    // 投票
    if (V.vote) {
      const t = V.tally();
      lines.push('🗳 建築投票 剩 ' + Math.ceil(V.vote.endAt - this.rt) + ' 秒');
      V.vote.options.forEach((o, i) => {
        lines.push('  !蓋 ' + (i + 1) + '　' + V.optionName(o) + (o.cost ? '（' + V.costText(o.cost) + '）' : '') + '　' + t[i] + ' 票');
      });
    }
    this.panelText.setText(lines.join('\n'));
    const h = this.panelText.height + 20, w = Math.max(300, this.panelText.width + 28);
    this.panelText.x = C.width - 20 - w + 14;
    this.panelBg.clear().fillStyle(0x2a1d12, 0.82).fillRoundedRect(C.width - 20 - w, 46, w, h, 14);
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
    this.bossText.setText(f.def.name + '　' + Math.ceil(r * 100) + '%　⏱ ' + Math.floor(left / 60) + ':' + String(left % 60).padStart(2, '0') + '　👥 ' + f.members.length);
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
    parts.push(this.add.text(430, 20, (r.won ? '🎉 擊敗 ' : '⌛ 沒打倒 ') + r.def.name, U.textStyle(34, '#ffe7a8')).setOrigin(0.5, 0));
    if (r.mvp) parts.push(this.add.text(430, 70, '👑 MVP　' + r.mvp.name, U.textStyle(28, '#fff3b0')).setOrigin(0.5, 0));
    const col = (title, list, k, x) => {
      parts.push(this.add.text(x, 130, title, U.textStyle(24, '#ffe7a8')));
      parts.push(this.add.text(x, 170, list.map((sl, i) => (i + 1) + '. ' + sl.name.slice(0, 9) + '\n    ' + Math.round(r.stat.get(sl)[k])).join('\n') || '—',
        U.textStyle(20, '#ffffff', { lineSpacing: 4 })));
    };
    col('⚔ 輸出榜', r.boards.dmg, 'dmg', 40);
    col('🛡 承傷榜', r.boards.tank, 'tank', 320);
    col('💚 治療榜', r.boards.heal, 'heal', 600);
    if (r.won) parts.push(this.add.text(430, 380, '參加者各得 💰' + r.gold + '、' + NV.MATERIALS[r.def.material].icon + '1（三榜前 3 名加碼）',
      U.textStyle(19, '#e8dccb')).setOrigin(0.5, 0));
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
    if (f && f.battle && !f.battle.isBoss && !f.battle.done && !f.battle.full && f.battle.zone.id === sl.zone) return f.battle;
    let best = null, bd = C.joinBattleRadius;
    for (const b of this.battles) {
      if (b.done || b.isBoss || b.full || b.zone.id !== sl.zone || !b.slimes.length) continue;
      const d = NV.util.dist(sl, b);
      if (d < bd) { bd = d; best = b; }
    }
    return best;
  }

  // 越遠越強：選打得贏的最遠一段（該段最低等級 ≤ 自己等級）
  bandFor(sl) {
    const z = NV.ZONES[sl.zone - 1];
    let band = z.bands[0];
    for (const b of z.bands) if (b.lv[0] <= sl.level) band = b;
    return band;
  }

  huntPoint(sl) {
    const z = NV.ZONES[sl.zone - 1], U = NV.util;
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
    const z = NV.ZONES[sl.zone - 1];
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
    if (sl) { sl.lastChat = this.rt; if (sl.name !== m.name) { sl.name = m.name; sl.updateLabel(); } }
    const text = m.text.trim();
    if (!text.startsWith('!') && !text.startsWith('！')) return;
    const [rawCmd, ...args] = text.replace(/^！/, '!').split(/\s+/);
    const cmd = rawCmd.toLowerCase();

    const prev = this.lastCmd.get(m.userId);
    if (!m.isMod && prev && prev.text === text && this.time.now - prev.t < C.commandCooldownMs) return;
    this.lastCmd.set(m.userId, { text, t: this.time.now });
    const n = parseInt(args[0], 10);

    switch (cmd) {
      case '!加入': case '!j': return this.cmdJoin(m);
      case '!打': case '!h': return this.cmdHunt(sl, args[0]);
      case '!練': case '!t': return this.cmdTrain(sl);
      case '!我': case '!me': return this.cmdMe(sl);
      case '!排行': case '!rank': return this.showBoard();
      case '!轉': case '!c': return this.cmdJob(sl, n);
      case '!買': case '!b': return this.cmdBuy(sl);
      case '!跟': case '!f': return this.cmdFollow(sl, args.join(' '));
      case '!boss': return this.bossMgr.request(sl, n);
      case '!蓋': case '!v': return this.village.castVote(sl, n);
    }
    if (!m.isMod) return;
    switch (cmd) {
      case '!召喚': return this.bossMgr.force(n);
      case '!否決': if (this.village.vote) this.village.closeVote('veto'); return;
      case '!指定': return this.village.designate(args.join(''));
      case '!存檔': return this.saveGame(true);
      case '!讀檔': return this.loadGame(true);
      case '!結算': return this.showSummary();
    }
    if (!NV.params.test) return;
    // 測試用（只有網址加 ?test 時有效）
    switch (cmd) {
      case '!素材': for (const k of Object.keys(NV.MATERIALS)) this.village.addMaterial(k, n || 100); return;
      case '!升': if (sl) { sl.setLevel(n || sl.level + 5); this.log(sl.name + ' 變成 Lv' + sl.level); } return;
      case '!全升': for (const x of this.slimes.values()) x.setLevel(n || 20); return;
      case '!金': if (sl) sl.gold += n || 10000; return;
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
    if (this.slimes.size >= NV.CONFIG.maxSlimes) return;
    const sl = new NV.Slime(this, { id: m.userId, name: m.name });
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
    sl.zone = id; sl.mode = 'hunt';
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
    const max = this.maxEquipTier(sl);
    const bought = [];
    for (let guard = 0; guard < 20; guard++) {
      const slot = NV.EQUIP_SLOTS.slice().sort((a, b) => sl.equip[a] - sl.equip[b])[0];
      if (sl.equip[slot] >= max) break;
      let t = -1;
      for (let i = max; i > sl.equip[slot]; i--) if (this.equipPrice(i) <= sl.gold) { t = i; break; }
      if (t < 0) break;
      sl.gold -= this.equipPrice(t);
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

  cmdFollow(sl, name) {
    if (!sl || !name) return;
    const key = name.replace(/^@/, '').toLowerCase();
    const t = [...this.slimes.values()].find((x) => x !== sl && (x.name.toLowerCase() === key || String(x.id).toLowerCase() === key))
      || [...this.slimes.values()].find((x) => x !== sl && x.name.toLowerCase().startsWith(key));
    if (!t) { this.floatText(sl.x, sl.y - 50, '找不到 ' + name, '#ffb0a0'); return; }
    sl.follow = t.id;
    sl.mode = 'hunt';
    this.floatText(sl.x, sl.y - 50, '跟著 ' + t.name, '#fff3b0');
    if (sl.zone !== t.zone && NV.ZONES[t.zone - 1].unlocked) { sl.zone = t.zone; this.redirect(sl, 'toZone'); }
  }

  cmdMe(sl) {
    if (!sl) return;
    const U = NV.util, C = NV.CONFIG;
    if (sl.card) sl.card.destroy();
    const stateText = {
      spawn: '剛出生', toZone: '出發中', hunting: '找怪中', fighting: '戰鬥中', toVillage: '回村中',
      resting: '在旅店休息', toTraining: '去訓練場', training: '訓練中', ghost: '幽靈（等待救援）',
      ghostFloat: '飄回神殿', reviving: '神殿復活中', bossGather: '頭目集合中', bossWait: '等頭目出現',
    }[sl.state] || sl.state;
    const j = NV.JOBS[sl.job];
    const eq = NV.EQUIP_SLOTS.map((k) => NV.EQUIP_NAMES[k] + (sl.equip[k] >= 0 ? C.equipTiers[sl.equip[k]] : '－')).join(' ');
    const sk = sl.skills.map((s) => s.name).join('、');
    const f = sl.follow && this.slimes.get(sl.follow);
    const lines = [
      sl.name, 'Lv' + sl.level + '　' + j.name + (j.tier === 0 && sl.level >= C.job1Level ? '（可以 !轉 了）' : ''),
      'EXP ' + Math.floor(sl.exp) + ' / ' + C.expToNext(sl.level),
      '體力 ' + Math.ceil(sl.hp) + ' / ' + Math.round(sl.stats.maxHp) + '　攻擊 ' + Math.round(sl.stats.atk),
      '金幣 ' + sl.gold + '　擊敗 ' + sl.kills,
      '裝備 ' + eq,
    ];
    if (sk) lines.push('技能 ' + sk);
    if (f) lines.push('跟隨 ' + f.name);
    lines.push('狀態：' + stateText);
    const w = 340, h = 30 + lines.length * 28;
    const x = U.clamp(sl.x + 30, 10, C.width - w - 10), y = U.clamp(sl.y - h - 30, 10, C.height - h - 10);
    const bg = this.add.graphics();
    bg.fillStyle(0x2a1d12, 0.88).fillRoundedRect(0, 0, w, h, 14);
    bg.lineStyle(3, 0xffe7a8, 1).strokeRoundedRect(0, 0, w, h, 14);
    const txt = this.add.text(16, 14, lines.join('\n'), U.textStyle(18, '#ffffff', { lineSpacing: 6, wordWrap: { width: w - 28 } }));
    sl.card = this.add.container(x, y, [bg, txt]).setDepth(9500);
    this.time.delayedCall(8000, () => { if (sl.card) { sl.card.destroy(); sl.card = null; } });
  }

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

  showSummary() {
    const U = NV.util, C = NV.CONFIG;
    if (this.summary) this.summary.destroy();
    const list = [...this.slimes.values()];
    const top = list.slice().sort((a, b) => b.level - a.level || b.exp - a.exp).slice(0, 10);
    const kills = list.reduce((a, s) => a + s.kills, 0);
    const bg = this.add.graphics();
    bg.fillStyle(0x2a1d12, 0.92).fillRoundedRect(0, 0, 700, 620, 24);
    bg.lineStyle(4, 0xffe7a8, 1).strokeRoundedRect(0, 0, 700, 620, 24);
    const title = this.add.text(350, 30, '本場結算', U.textStyle(44, '#ffe7a8')).setOrigin(0.5, 0);
    const info = this.add.text(350, 100, '薯來姆 ' + this.slimes.size + ' 隻　共擊敗 ' + kills + ' 隻怪物',
      U.textStyle(24)).setOrigin(0.5, 0);
    const listT = this.add.text(80, 160, top.map((s, i) => (i + 1) + '. ' + s.name + '　Lv' + s.level + ' ' + NV.JOBS[s.job].name).join('\n'),
      U.textStyle(26, '#ffffff', { lineSpacing: 10 }));
    this.summary = this.add.container(C.width / 2 - 350, C.height / 2 - 310, [bg, title, info, listT]).setDepth(9900);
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
    this.village.update();
    this.bossMgr.update();
    this.drawBossBar();
    this.saveTimer -= dt / this.speed;
    if (this.saveTimer <= 0) { this.saveTimer = C.autosaveSec; this.saveGame(false); }
  }
};
