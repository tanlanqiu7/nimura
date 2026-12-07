// 泥村物語 原型：主場景（地圖、更新迴圈、畫面 UI、指令）
window.NV = window.NV || {};

NV.MainScene = class extends Phaser.Scene {
  constructor() { super('main'); }

  create() {
    const C = NV.CONFIG;
    this.slimes = new Map();      // userId -> Slime
    this.battles = [];
    this.lastCmd = new Map();     // userId -> { text, t }
    this.medianLevel = 1;
    this.speed = NV.params.speed;
    this.saveTimer = C.autosaveSec;

    this.drawMap();
    this.drawUI();

    this.time.addEvent({ delay: 2000, loop: true, callback: () => this.refreshStats() });
    this.log('泥村開張！在聊天室打 !加入 生出你的薯來姆');

    if (NV.params.load) this.loadGame(true, NV.params.load === 'auto');
    if (NV.params.bots) this.addBots(NV.params.bots);

    this.chat = new NV.Chat(NV.params.channel, (m) => this.onChat(m), (t) => this.setStatus(t));
    if (!NV.params.channel) this.setStatus('未設定頻道：網址加上 ?channel=你的頻道名稱');
    NV.scene = this;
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
      if (!z.unlocked) {
        const lock = this.add.graphics().setDepth(5000);
        lock.fillStyle(0x1e1610, 0.55).fillRoundedRect(r.x, r.y, r.w, r.h, 26);
        this.add.text(r.x + r.w / 2, r.y + r.h / 2, '🔒 ' + z.name + '\n' + z.unlockText,
          U.textStyle(30, '#e8dccb', { align: 'center' })).setOrigin(0.5).setDepth(5001);
      }
    }

    // 村莊（凹口）
    const v = NV.VILLAGE;
    g.fillStyle(0x8a6a48, 1).fillRoundedRect(v.x, v.y, v.w, v.h, 30);
    g.lineStyle(8, 0x6b4f33, 1).strokeRoundedRect(v.x, v.y, v.w, v.h, 30);
    // 村莊出口
    for (const z of NV.ZONES) {
      g.fillStyle(0xa07c55, 1).fillCircle(z.gate.x, z.gate.y, 30);
    }
    for (const b of NV.BUILDINGS) {
      g.fillStyle(0x000000, 0.2).fillRoundedRect(b.x - b.w / 2 + 6, b.y - b.h / 2 + 8, b.w, b.h, 14);
      g.fillStyle(b.color, 1).fillRoundedRect(b.x - b.w / 2, b.y - b.h / 2, b.w, b.h, 14);
      g.lineStyle(4, 0x2a1d12, 0.8).strokeRoundedRect(b.x - b.w / 2, b.y - b.h / 2, b.w, b.h, 14);
      this.add.text(b.x, b.y, b.name, U.textStyle(24, '#3a2818', { stroke: '#fff6e0', strokeThickness: 4 }))
        .setOrigin(0.5).setDepth(-40);
    }
    for (const p of NV.EMPTY_LOTS) {
      g.lineStyle(3, 0xd8c4a0, 0.6).strokeRoundedRect(p.x - 70, p.y - 40, 140, 80, 12);
      this.add.text(p.x, p.y, '空地', U.textStyle(18, '#d8c4a0')).setOrigin(0.5).setDepth(-40).setAlpha(0.7);
    }
    this.add.text(v.x + v.w / 2, v.y + 4, '泥村', U.textStyle(28, '#fff3d0')).setOrigin(0.5, 0).setDepth(-40);
  }

  // ---------- 畫面 UI ----------
  drawUI() {
    const U = NV.util, C = NV.CONFIG;
    // 左上（畫面最上緣）：指令提示輪播，一次一條
    this.tipIndex = 0;
    this.tipText = this.add.text(24, 8, '💡 ' + NV.CHEATSHEET[0], U.textStyle(22, '#ffe7a8')).setDepth(9000);
    this.time.addEvent({ delay: NV.CONFIG.tipRotateSec * 1000, loop: true, callback: () => {
      this.tipIndex = (this.tipIndex + 1) % NV.CHEATSHEET.length;
      this.tweens.add({ targets: this.tipText, alpha: 0, duration: 250, yoyo: true,
        onYoyo: () => this.tipText.setText('💡 ' + NV.CHEATSHEET[this.tipIndex]) });
    } });

    // 右上：等級榜，有人打 !排行 才顯示一段時間
    this.board = this.add.container(C.width - 380, 60).setDepth(9000).setVisible(false);
    const bb = this.add.graphics();
    bb.fillStyle(0x2a1d12, 0.8).fillRoundedRect(0, 0, 340, 230, 14);
    this.board.add(bb);
    this.board.add(this.add.text(16, 10, '🏆 等級榜', U.textStyle(22, '#ffe7a8')));
    this.boardText = this.add.text(16, 46, '', U.textStyle(19, '#ffffff', { lineSpacing: 8 }));
    this.board.add(this.boardText);

    // 上方中間：訊息橫幅
    this.banner = this.add.text(C.width / 2, 8, '', U.textStyle(22, '#fff7e6')).setOrigin(0.5, 0).setDepth(9000);
    this.logs = [];

    // 下方：連線狀態與人數（小字）
    this.statusText = this.add.text(C.width - 16, C.height - 10, '', U.textStyle(15, '#e8dccb'))
      .setOrigin(1, 1).setDepth(9000).setAlpha(0.8);
    this.countText = this.add.text(16, C.height - 10, '', U.textStyle(15, '#e8dccb'))
      .setOrigin(0, 1).setDepth(9000).setAlpha(0.8);
  }

  setStatus(t) { this.statusText.setText(t); }

  log(msg) {
    this.logs.push(msg);
    if (this.logs.length > 2) this.logs.shift();
    this.banner.setText(this.logs.join('　｜　'));
  }

  floatText(x, y, text, color = '#ffffff', size = 18) {
    x = NV.util.clamp(x, 80, NV.CONFIG.width - 80);
    const t = this.add.text(x, y, String(text), NV.util.textStyle(size, color)).setOrigin(0.5).setDepth(8000);
    this.tweens.add({ targets: t, y: y - 36, alpha: 0, duration: 900, ease: 'Cubic.easeOut', onComplete: () => t.destroy() });
  }

  refreshStats() {
    const list = [...this.slimes.values()];
    this.medianLevel = NV.util.median(list.map((s) => s.level));
    const top = list.sort((a, b) => b.level - a.level || b.exp - a.exp).slice(0, 5);
    this.boardText.setText(top.map((s, i) => (i + 1) + '. ' + s.name.slice(0, 12) + '  Lv' + s.level).join('\n') || '還沒有人加入');
    this.countText.setText('薯來姆 ' + this.slimes.size + ' 隻　中位數 Lv' + Math.floor(this.medianLevel));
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

  // 晚加入追趕倍率
  catchUpMul(sl) {
    const C = NV.CONFIG;
    const d = this.medianLevel - sl.level;
    return d <= 0 ? 1 : Math.min(C.catchUpMax, 1 + C.catchUpPerLevel * d);
  }

  // ---------- 戰鬥 ----------
  findBattleNear(sl) {
    const C = NV.CONFIG;
    let best = null, bd = C.joinBattleRadius;
    for (const b of this.battles) {
      if (b.done || b.full || b.zone.id !== sl.zone || !b.slimes.length) continue;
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
    const z = NV.ZONES[sl.zone - 1];
    const band = this.bandFor(sl);
    const p = NV.util.pointInRect(z.hunt);
    if (band.x) p.x = NV.util.rand(band.x[0], band.x[1] - 80);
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
    if (sl) { sl.lastChat = this.time.now; if (sl.name !== m.name) { sl.name = m.name; sl.updateLabel(); } }
    const text = m.text.trim();
    if (!text.startsWith('!') && !text.startsWith('！')) return;
    const [rawCmd, ...args] = text.replace(/^！/, '!').split(/\s+/);
    const cmd = rawCmd.toLowerCase();

    const prev = this.lastCmd.get(m.userId);
    if (!m.isMod && prev && prev.text === text && this.time.now - prev.t < C.commandCooldownMs) return;
    this.lastCmd.set(m.userId, { text, t: this.time.now });

    switch (cmd) {
      case '!加入': case '!j': return this.cmdJoin(m);
      case '!打': case '!h': return this.cmdHunt(sl, args[0]);
      case '!練': case '!t': return this.cmdTrain(sl);
      case '!我': case '!me': return this.cmdMe(sl);
      case '!排行': case '!rank': return this.showBoard();
    }
    if (!m.isMod) return;
    switch (cmd) {
      case '!存檔': return this.saveGame(true);
      case '!讀檔': return this.loadGame(true);
      case '!結算': return this.showSummary();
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
    const changed = sl.zone !== id || sl.mode !== 'hunt';
    if (!changed) return;
    sl.zone = id; sl.mode = 'hunt';
    if (sl.alive && sl.state !== 'resting' && sl.state !== 'spawn') { sl.leaveBattle(); sl.setState('toZone'); }
    this.floatText(sl.x, sl.y - 50, '出發去 ' + z.name, '#fff3b0');
  }

  cmdTrain(sl) {
    if (!sl || sl.mode === 'train') return;
    sl.mode = 'train';
    if (sl.alive && sl.state !== 'resting' && sl.state !== 'spawn') { sl.leaveBattle(); sl.setState('toTraining'); }
    this.floatText(sl.x, sl.y - 50, '去訓練場', '#fff3b0');
  }

  cmdMe(sl) {
    if (!sl) return;
    const U = NV.util, C = NV.CONFIG;
    if (sl.card) sl.card.destroy();
    const stateText = {
      spawn: '剛出生', toZone: '出發中', hunting: '找怪中', fighting: '戰鬥中', toVillage: '回村中',
      resting: '在旅店休息', toTraining: '去訓練場', training: '訓練中', ghost: '幽靈（等待救援）',
      ghostFloat: '飄回神殿', reviving: '神殿復活中',
    }[sl.state];
    const lines = [
      sl.name, 'Lv' + sl.level + '　新手',
      'EXP ' + Math.floor(sl.exp) + ' / ' + C.expToNext(sl.level),
      '體力 ' + Math.ceil(sl.hp) + ' / ' + Math.round(sl.stats.maxHp),
      '金幣 ' + sl.gold + '　擊敗 ' + sl.kills,
      '狀態：' + stateText,
    ];
    const w = 280, h = 30 + lines.length * 28;
    const x = U.clamp(sl.x + 30, 10, C.width - w - 10), y = U.clamp(sl.y - h - 30, 10, C.height - h - 10);
    const bg = this.add.graphics();
    bg.fillStyle(0x2a1d12, 0.88).fillRoundedRect(0, 0, w, h, 14);
    bg.lineStyle(3, 0xffe7a8, 1).strokeRoundedRect(0, 0, w, h, 14);
    const txt = this.add.text(16, 14, lines.join('\n'), U.textStyle(19, '#ffffff', { lineSpacing: 6 }));
    sl.card = this.add.container(x, y, [bg, txt]).setDepth(9500);
    this.time.delayedCall(8000, () => { if (sl.card) { sl.card.destroy(); sl.card = null; } });
  }

  // ---------- 存檔 ----------
  // 手動存檔（!存檔）和自動存檔（每分鐘，當機救援用）分開放，避免新的一場蓋掉上一場的存檔
  saveGame(announce) {
    const data = { t: Date.now(), slimes: [...this.slimes.values()].map((s) => s.serialize()) };
    try {
      localStorage.setItem(NV.CONFIG.saveKey + (announce ? '' : '_auto'), JSON.stringify(data));
      if (announce) this.log('已存檔（' + data.slimes.length + ' 隻薯來姆）');
    } catch (e) { this.log('存檔失敗'); }
  }

  loadGame(announce, auto = false) {
    let data;
    try { data = JSON.parse(localStorage.getItem(NV.CONFIG.saveKey + (auto ? '_auto' : '')) || 'null'); } catch (e) { data = null; }
    if (!data) { if (announce) this.log('沒有存檔'); return; }
    for (const s of this.slimes.values()) s.destroy();
    this.slimes.clear();
    for (const d of data.slimes) this.slimes.set(d.id, new NV.Slime(this, d));
    this.log('讀取存檔：' + data.slimes.length + ' 隻薯來姆回來了');
    this.refreshStats();
  }

  showSummary() {
    const U = NV.util, C = NV.CONFIG;
    if (this.summary) this.summary.destroy();
    const top = [...this.slimes.values()].sort((a, b) => b.level - a.level || b.exp - a.exp).slice(0, 10);
    const kills = [...this.slimes.values()].reduce((a, s) => a + s.kills, 0);
    const bg = this.add.graphics();
    bg.fillStyle(0x2a1d12, 0.92).fillRoundedRect(0, 0, 700, 620, 24);
    bg.lineStyle(4, 0xffe7a8, 1).strokeRoundedRect(0, 0, 700, 620, 24);
    const title = this.add.text(350, 30, '本場結算', U.textStyle(44, '#ffe7a8')).setOrigin(0.5, 0);
    const info = this.add.text(350, 100, '薯來姆 ' + this.slimes.size + ' 隻　共擊敗 ' + kills + ' 隻怪物',
      U.textStyle(24)).setOrigin(0.5, 0);
    const list = this.add.text(80, 160, top.map((s, i) => (i + 1) + '. ' + s.name + '　Lv' + s.level).join('\n'),
      U.textStyle(26, '#ffffff', { lineSpacing: 10 }));
    this.summary = this.add.container(C.width / 2 - 350, C.height / 2 - 310, [bg, title, info, list]).setDepth(9900);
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
    const dt = Math.min(0.1, deltaMs / 1000) * this.speed;
    for (const b of this.battles) b.update(dt);
    this.battles = this.battles.filter((b) => !b.done);
    for (const s of this.slimes.values()) s.update(dt);
    this.saveTimer -= dt / this.speed;
    if (this.saveTimer <= 0) { this.saveTimer = NV.CONFIG.autosaveSec; this.saveGame(false); }
  }
};
