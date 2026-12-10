// 泥村物語 原型：第三階段的加成計算（天賦、寶物、需求值、藥水、暫時 buff）。掛在 NV.Slime 上。
window.NV = window.NV || {};

NV.talentDef = (key) => NV.TALENTS.find((t) => t.key === key);
NV.treasureDef = (id) => NV.TREASURES[id - 1];

// 抽一個天賦（不重複）。開局、洗天賦、天賦券同一套機率
NV.drawTalent = (exclude = []) => {
  const R = NV.TALENT_RATES;
  let r = Math.random(), cat = 'pos';
  for (const c of ['rare', 'neg', 'mix', 'pos']) { if (r < R[c]) { cat = c; break; } r -= R[c]; }
  let pool = NV.TALENTS.filter((t) => t.cat === cat && !exclude.includes(t.key));
  if (!pool.length) pool = NV.TALENTS.filter((t) => !exclude.includes(t.key));
  return pool.length ? NV.util.pick(pool).key : null;
};

NV.startTalents = () => {
  const n = Math.random() < 0.6 ? 1 : 2;
  const out = [];
  for (let i = 0; i < n; i++) out.push(NV.drawTalent(out));
  return out.filter(Boolean);
};

const JOB_LINE = { guard: 'guard', knight: 'guard', warrior: 'guard', archer: 'archer', ranger: 'archer', hunter: 'archer',
  scholar: 'scholar', wizard: 'scholar', priest: 'scholar', rogue: 'rogue', assassin: 'rogue', ninja: 'rogue' };

Object.assign(NV.Slime.prototype, {
  initPerks(data) {
    this.talents = data.talents || NV.startTalents();
    this.treasures = Object.assign({}, data.treasures || {});   // 編號 -> 等級（0＝+0）
    this.relic = data.relic || 0;                                // 配戴中的寶物編號
    this.food = data.food ?? 100;
    this.mood = data.mood ?? 60;
    this.potions = data.potions ?? 3;
    this.ticket = data.ticket || null;                           // 天賦券的兩個選項
    this.pity = data.pity || { epic: 0, skin: 0 };
    this.skin = data.skin ?? -1;
    this.rbuffs = {};                                            // 實際時間 buff：key -> { until, v }
    this.sulk = false;                                           // 心情 0：只去訓練場
    this.lastTalkMood = this.scene.rt;                            // 加入也算講話
    this.lanterns = 0;
    this.piggyAt = 0;
    this.choco = !!data.choco;                                   // 超級巧克力（第五輪）
  },

  hasT(key) { return this.talents.includes(key); },
  wears(id) { return this.relic === id; },
  line() { return JOB_LINE[this.job] || 'novice'; },

  rbuff(key) {
    const b = this.rbuffs[key];
    return b && b.until > this.scene.rt ? b : null;
  },
  setRbuff(key, sec, v = 1) { this.rbuffs[key] = { until: this.scene.rt + sec, v }; },

  // 固定加成（天賦＋收藏＋配戴的固定效果），在 recalcStats 裡套用
  staticMods() {
    const m = { atk: 0, def: 0, hp: 0, spd: 0, move: 0, dodge: 0, crit: 0, critDmg: 0, exp: 0, gold: 0, drop: 0, all: 0, potion: 0 };
    const add = (o, k = 1) => { for (const s in o) m[s] += o[s] * k; };
    for (const key of this.talents || []) { const t = NV.talentDef(key); if (t && t.s) add(t.s); }
    const line = this.line(), tier = NV.JOBS[this.job].tier;
    if (this.hasT('brave') && line === 'guard') m.def += 0.20;
    if (this.hasT('sharpEye') && line === 'archer') m.crit += 0.15;
    if (this.hasT('nimble') && line === 'rogue') m.dodge += 0.15;
    if (this.hasT('lateBloom')) { if (tier >= 2) m.all += 0.10; else m.exp -= 0.10; }
    // 收藏加成：每升一級多 0.5 倍；寶物陳列館讓全體收藏加成再加成
    const museum = this.scene.village ? this.scene.village.museumBonus() : 0;
    for (const id in this.treasures || {}) {
      const t = NV.treasureDef(+id);
      if (t) add(t.c, (1 + 0.5 * this.treasures[id]) * (1 + museum));
    }
    // 配戴的固定效果
    if (this.wears(2)) m.gold += 0.15;
    if (this.wears(3)) m.exp += 0.15;
    if (this.wears(11)) { m.move -= 0.20; m.def += 0.20; }
    if (this.wears(18)) m.drop += 0.10;
    // 王之雕像：每階全體全能力 +2%
    if (this.scene.village) m.all += NV.CONFIG.statueAll * this.scene.village.statueStage();
    // 詛咒優酪乳：全能力 +8%（含 HP，所以放固定加成；買到和過期時 recalcStats）
    if (this.rbuff && this.rbuffs && this.rbuff('curse')) m.all += NV.SPECIALS.find((x) => x.key === 'curse').all;
    return m;
  },

  // ---------- 會隨情況變動的加成 ----------
  // 全能力類（攻擊、防禦、攻速都吃；HP 只吃固定的）：溫泉、唱片、主播降臨、渾沌符石、炸蝦髮夾
  dynAll() {
    const s = this.scene, zid = s.zoneAt(this);
    let v = 0;
    const onsen = this.rbuff('onsen'); if (onsen) v += onsen.v;
    if (this.rbuff('record')) v += 0.05;
    if (s.events && s.events.active('king')) v += 0.20;
    if (this.wears(20)) v += Math.max(0, 0.10 - 0.02 * Math.max(0, ((s.zoneWear[zid] || {})[20] || 1) - 1));   // 不算自己
    v += 0.01 * ((s.zoneWear[zid] || {})[21] || 0);
    return v;
  },

  dynAtk(battle, target) {
    const s = this.scene, zid = s.zoneAt(this);
    let v = this.dynAll();
    if (zid === 1 && this.hasT('fan')) v += 0.20;
    if (zid === 3 && this.hasT('restless') && !this.wears(9)) v -= 0.15;
    if (this.hasT('chatty') && s.rt - this.lastChat <= 600) v += 0.15;
    const n = s.zoneCount[zid] || 1;
    if (this.hasT('crowd')) v += Math.min(0.20, 0.02 * (n - 1));
    if (this.hasT('loner') && n < 3) v += 0.25;
    if (this.hasT('limp') && this.hp < this.stats.maxHp * 0.5) v -= 0.15;
    const meal = this.rbuff('meal'); if (meal) v += meal.v;
    if (this.rbuff('glutton')) v += 0.20;
    if (this.food <= 0) v -= 0.25; else if (this.food < 30) v -= 0.10;
    v += this.moodMul();
    if (this.wears(6) && s.rt - (this.enterZoneAt || -1e9) < 300) v += 0.20;
    if (battle && battle.isBoss) {
      if (this.hasT('coward')) v -= 0.10;
      if (battle.inspire) v += 0.10;
      if (battle.cape) v += 0.05;
      if (target && target.isBoss) {
        if (this.hasT('headHunter')) v += 0.25;
        if (this.wears(5)) v += 0.20;
      }
    }
    return 1 + v;
  },

  dynDef() { return 1 + this.dynAll(); },

  // 受到傷害倍率
  dynHurt() {
    const s = this.scene;
    let m = 1;
    if (s.zoneAt(this) === 3 && this.hasT('mountain')) m *= 0.75;
    if (s.events && s.events.active('heat')) m *= 1.2;
    return m;
  },

  // 命中率（近視、濃霧）
  hitChance() {
    const s = this.scene;
    let h = 1;
    if (s.zoneAt(this) === 2 && this.hasT('myopia')) h -= 0.2;
    if (s.events && s.events.active('fog')) h -= 0.2;
    return h;
  },

  atkSpdMul() {
    let v = 1 + this.dynAll();   // 全能力也加攻速
    if (this.lanterns && this.buff('lantern')) v += 0.05 * this.lanterns;
    if (this.buff('lamp')) v += 0.20;
    return v;
  },

  moveMul() {
    const s = this.scene;
    let m = 1;
    if (s.events && s.events.active('rain')) m *= 0.85;
    if (this.food <= 0) m *= 0.8;
    if (this.wears(13) && ['toZone', 'toVillage', 'ghostFloat', 'toTraining'].includes(this.state)) m *= 2;
    if (this.wears(4) && this.state === 'bossGather') m *= 2;
    return m;
  },

  // 心情（攻擊）：70 以上 +10%，低於 30 −10%
  moodMul() { return this.mood >= 70 ? 0.10 : this.mood < 30 ? -0.10 : 0; },
  // 心情對經驗：70 以上 +20%（攻擊仍 +10%），低於 30 −10%
  moodExpMul() { return this.mood >= 70 ? NV.CONFIG.moodExpBonus : this.mood < 30 ? -0.10 : 0; },

  expMulNow() {
    const s = this.scene, E = s.events, zid = s.zoneAt(this);
    let v = this.stats.expMul + this.moodExpMul();
    if (zid === 2 && this.hasT('loveTaste')) v += 0.10;
    if (E) {
      if (E.active('rain')) v += 0.15;
      if (E.zoneOf('surge') === zid && zid) v += 0.50;
      if (E.choice === 2) v += 0.30;
    }
    return Math.max(0.1, v);
  },

  goldMulNow() {
    const E = this.scene.events;
    let v = this.stats.goldMul;
    if (E && E.active('fog')) v += 0.20;
    if (E && E.choice === 1) v += 0.30;
    return v;
  },

  dropMulNow() {
    const E = this.scene.events, zid = this.scene.zoneAt(this);
    let v = this.stats.dropMul;
    if (zid === 2 && this.hasT('loveTaste')) v += 0.05;
    if (E && E.active('meteor')) v += 0.30;
    if (this.rbuff('churro')) v *= NV.SPECIALS.find((x) => x.key === 'churro').drop;
    if (this.rbuff('curse')) v *= NV.SPECIALS.find((x) => x.key === 'curse').drop;
    return v;
  },

  // 花錢倍率（敗家）
  priceMul() { return this.hasT('spender') ? 1.25 : 1; },
  pay(amount) {
    amount = Math.round(amount * this.priceMul());
    if (this.gold < amount) return false;
    this.gold -= amount;
    return true;
  },
  income(min) { return Math.round(NV.CONFIG.incomePerMin(this.level) * min); },

  // ---------- 需求值 ----------
  talk() {
    const s = this.scene, C = NV.CONFIG;
    if (s.rt - (this.lastTalkMood ?? -1e9) >= 60) {
      this.lastTalkMood = s.rt;
      this.mood = Math.min(100, this.mood + C.moodPerTalk);
    }
    if (this.sulk && this.mood > 0) {
      this.sulk = false;
      this.mode = this.modeBeforeSulk || 'hunt';
      if (this.state === 'training' || this.state === 'toTraining') this.goOut();
    }
  },

  updateNeeds(realDt) {
    const C = NV.CONFIG, s = this.scene;
    const outside = ['toZone', 'hunting', 'fighting'].includes(this.state);
    if (this.curseOn && !this.rbuff('curse')) { this.curseOn = false; this.recalcStats(); }   // 詛咒優酪乳過期
    if (outside && !this.rbuff('carrot')) this.food = Math.max(0, this.food - realDt / 60 * C.foodPerMin * (this.hasT('bigEater') ? 1.5 : 1));
    // 講話後 10 分鐘內心情不掉
    if (s.rt - (this.lastTalkMood ?? -1e9) > C.moodGraceSec) this.mood = Math.max(0, this.mood - realDt / 60 * C.moodDecayPerMin * (this.wears(9) ? 0.5 : 1));
    if (this.mood <= 0 && !this.sulk) {
      this.sulk = true;
      this.modeBeforeSulk = this.mode;
      this.mode = 'train';
      s.redirect(this, 'toTraining');
    }
    // 小豬撲滿：每 10 分鐘存一筆
    if (this.wears(15)) {
      if (!this.piggyAt) this.piggyAt = s.rt + 600;
      if (s.rt >= this.piggyAt) { this.piggyAt = s.rt + 600; this.gold += this.income(C.piggyMinutes); }
    }
    // 吉拿棒：在打怪區慢慢回血
    if (this.wears(7) && (this.state === 'hunting' || this.state === 'fighting')) {
      this.hp = Math.min(this.stats.maxHp, this.hp + this.stats.maxHp * C.churroRegen * realDt);
    }
    // 頭上小圖示：數值偏低才冒
    const w = [];
    if (this.food < 30) w.push('🍙');
    if (this.mood < 30) w.push(this.mood <= 0 ? '💢' : '😞');
    const t = w.join('');
    if (this.needIcon.text !== t) this.needIcon.setText(t);
  },

  needsReturn() { return this.food < NV.CONFIG.foodReturn; },

  // 回到村裡：吃飯、補藥水、泡溫泉、逛商人
  villageVisit() {
    const C = NV.CONFIG, s = this.scene, V = s.village, FX = NV.BUILD_FX;
    this.rubyUsed = false;
    // 吃飯：一律補滿；有錢吃好一點（餐廳 buff）
    if (this.food < 90) {
      const big = this.hasT('bigEater') ? 2 : 1;
      if (this.pay(this.income(C.mealMinutes))) {
        const lv = V.level('food');
        if (FX.food.atk[lv]) this.setRbuff('meal', FX.food.min * 60, FX.food.atk[lv] * big);
      }
      if (this.hasT('glutton')) this.setRbuff('glutton', 300);
      this.food = 100;
    }
    // 補藥水
    while (this.potions < this.stats.potionMax && this.pay(this.income(C.potionMinutes))) this.potions++;
    // 泡溫泉：心情 +50、全能力小加成
    const on = V.level('onsen');
    if (on > 0) {
      this.mood = Math.min(100, this.mood + C.onsenMood);
      this.setRbuff('onsen', FX.onsen.min * 60, FX.onsen.all[on]);
    }
    if (s.events) s.events.onVillageVisit(this);
    // 12-09 第四輪：取消自動捐款（觀眾想存錢會覺得錢不見），王之雕像只收 !捐
  },

  // !吃 名稱（餐廳食物）／!喝 名稱（藥水鋪飲料）：特殊消耗品。回傳 true＝買到
  buySpecial(name, quiet, via) {
    const s = this.scene, V = s.village;
    const q = String(name || '').trim();
    const d = NV.SPECIALS.find((x) => x.name === q || x.alias.includes(q) || (q.length >= 2 && x.name.includes(q)));
    const say = (t, c = '#ffb0a0') => { if (!quiet) s.floatText(this.x, this.y - 56, t, c, 16); return false; };
    if (!q) return say(via === 'potion' ? '要喝什麼？!喝 紅蘿蔔汁／詛咒優酪乳' : '要吃什麼？!吃 幸運吉拿棒／超級巧克力');
    if (!d) return say('沒有「' + q + '」這個東西');
    if (via && via !== d.shop) return say(d.name + (d.shop === 'food' ? '要用 !吃' : '要用 !喝'));
    const shop = NV.BUILDING_DEFS.find((b) => b.key === d.shop);
    if (V.level(d.shop) < d.lv) return say(d.name + '要' + (d.shop === 'food' ? '餐廳' : shop.name) + ' ' + d.lv + ' 級才有賣');
    if (d.key === 'choco' ? this.choco : this.rbuff(d.key)) return say(d.key === 'choco' ? '身上已經有一個超級巧克力了' : d.name + '的效果還在，不能疊加');
    const price = Math.round(this.income(d.min) * this.priceMul());
    if (!this.pay(this.income(d.min))) return say(d.name + ' 要 ' + NV.fmtNum(price) + ' 金，錢不夠');
    if (d.key === 'choco') this.choco = true;
    else this.setRbuff(d.key, d.sec);
    if (d.excl && this.rbuffs[d.excl]) delete this.rbuffs[d.excl];
    if (d.key === 'curse' || d.excl === 'curse') { this.curseOn = !!this.rbuff('curse'); this.recalcStats(); }
    if (!quiet) s.floatText(this.x, this.y - 56, d.icon + ' 買了' + d.name + '（−' + NV.fmtNum(price) + ' 金）', '#fff3b0', 16);
    return true;
  },

  specialIcons() {
    return NV.SPECIALS.filter((d) => (d.key === 'choco' ? this.choco : this.rbuff(d.key))).map((d) => d.icon).join('');
  },

  // 戰鬥中自動喝藥水
  maybeDrink() {
    const C = NV.CONFIG, s = this.scene;
    if (this.potions <= 0 || this.hp <= 0 || this.hp >= this.stats.maxHp * C.potionAt) return;
    if ((this.drinkCd || 0) > s.gt) return;
    this.drinkCd = s.gt + 2;
    this.potions--;
    const lv = Math.max(1, s.village.level('potion'));
    const amt = this.stats.maxHp * NV.BUILD_FX.potion.heal[lv] * (this.wears(12) ? 1.3 : 1);
    this.hp = Math.min(this.stats.maxHp, this.hp + amt);
    s.floatText(this.x, this.y - 34, '🧪+' + Math.round(amt), '#8af08a', 15);
  },

  reviveTime() {
    const t = NV.BUILD_FX.temple.revive[this.scene.village.level('temple')] || 0;
    return NV.CONFIG.reviveSec * (1 - t) * (this.hasT('unyield') ? 0.5 : 1);
  },

  restMul() {
    const s = this.scene;
    let m = 1 + (NV.BUILD_FX.inn.rest[s.village.level('inn')] || 0);
    if (this.hasT('cozy')) m *= 1.5;
    if (this.hasT('glutton')) m /= 1.5;
    return m;
  },

  // ---------- 寶物 ----------
  giveTreasure(id, from) {
    const s = this.scene, t = NV.treasureDef(id);
    if (!t) return;
    const lv = this.treasures[id];
    let msg;
    if (lv === undefined) { this.treasures[id] = 0; msg = '拿到寶物 ' + t.name + '！'; }
    else if (lv < NV.TREASURE_MAX_LV) { this.treasures[id] = lv + 1; msg = t.name + ' 升到 +' + (lv + 1) + '！'; }
    else { this.gold += this.income(10); msg = t.name + ' 已滿級，換成金幣'; }
    // 第一個有效果的寶物自動戴上（觀眾可以 !寶 編號 換）
    if (!this.relic && id <= 23) this.relic = id;
    this.recalcStats();
    s.floatText(this.x, this.y - 66, '💎 ' + t.name, '#7fe0ff', 20);
    s.log('💎 ' + this.name + ' ' + msg + (from ? '（' + from + '）' : ''));
    if (s.village) s.village.dirtyMuseum = true;
  },

  equipRelic(id) {
    const s = this.scene;
    if (id === 0) { this.relic = 0; this.recalcStats(); return s.floatText(this.x, this.y - 50, '拿下寶物', '#fff3b0'); }
    const t = NV.treasureDef(id);
    if (!t) return s.floatText(this.x, this.y - 50, '!寶 1～' + NV.TREASURES.length, '#ffb0a0');
    if (this.treasures[id] === undefined) return s.floatText(this.x, this.y - 50, '還沒有 ' + t.name, '#ffb0a0');
    this.relic = id;
    this.recalcStats();
    s.floatText(this.x, this.y - 50, '戴上 ' + t.name, '#7fe0ff');
  },

  // ---------- 天賦 ----------
  addTalent(key, replaceRandom) {
    if (!key) return;
    let lost = null;
    if (this.talents.length >= NV.TALENT_MAX || replaceRandom) {
      const i = NV.util.randInt(0, this.talents.length - 1);
      lost = this.talents[i];
      this.talents.splice(i, 1, key);
    } else this.talents.push(key);
    this.recalcStats();
    const t = NV.talentDef(key);
    this.scene.floatText(this.x, this.y - 60, '✨ ' + t.name, t.cat === 'neg' ? '#ffb0a0' : '#ffe066', 20);
    this.scene.log(this.name + ' 得到天賦「' + t.name + '」' + (lost ? '，失去「' + NV.talentDef(lost).name + '」' : ''));
  },
});
