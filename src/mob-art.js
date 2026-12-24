// 泥村物語 原型：一般怪物的手繪動畫（圖集由 tools/mobs/build.py 產生，在 assets/mobs/）
// 只管畫面，不影響戰鬥計算。素材沒載到（直接雙擊開檔、模擬器）或沒有圖的怪（頭目、金色薯來姆），沿用 battle.js 的圓形色塊。
window.NV = window.NV || {};

NV.MOB_ART = {
  key: 'mobs',
  origin: [800 / 1500, 1390 / 1500],   // 腳底中心在一格裡的位置
  scale: 0.62,                         // 一般怪（半徑 17）約 60px 高；菁英照半徑放大
  height: 64,                          // 腳底到名牌的距離（半徑 17 時）
  names: ['圓滾滾', '饅頭怪', '炸蝦獸', '蔓德拉草', '豬排獸', '綠蝸牛', '幽影狐狸', '雪犬師', '神聖鼠人', '倉庫小偷'],
  alias: { 小偷: '倉庫小偷' },
  // 格數要跟 tools/mobs/anim.py 一致
  act: {
    idle:   { n: 16, fps: 12, repeat: -1 },
    move:   { n: 12, fps: 14, repeat: -1 },
    attack: { n: 14, fps: 18, repeat: 0 },
    hit:    { n: 7,  fps: 16, repeat: 0 },
    death:  { n: 20, fps: 16, repeat: 0 },
  },
  strikeSec: 7 / 18,                   // 攻擊動作開始到打中的秒數
  flinchSec: 1.2,                      // 被打的反應至少隔這麼久才播一次，免得一直抖
  merchant: { from: [960, 668], stand: [846, 630], scale: 0.8 },
};

NV.mobArt = {
  on: false,

  preload(scene) {
    if (location.protocol === 'file:') return;   // 瀏覽器不准 file:// 讀圖集
    scene.load.atlas(NV.MOB_ART.key, 'assets/mobs/mobs.webp', 'assets/mobs/mobs.json');
  },

  create(scene) {
    const A = NV.MOB_ART;
    if (scene.textures.exists(A.key) !== true) return;
    for (const name of A.names.concat('流浪商人')) {
      for (const [act, a] of Object.entries(A.act)) {
        if (name === '流浪商人' && act !== 'idle' && act !== 'move') continue;
        const frames = Array.from({ length: a.n }, (_, i) => ({ key: A.key, frame: name + '/' + act + '/' + String(i).padStart(2, '0') }));
        scene.anims.create({ key: 'mob/' + name + '/' + act, frames, frameRate: a.fps, repeat: a.repeat });
      }
    }
    this.on = true;
  },

  sprite(scene, x, y, name) {
    const A = NV.MOB_ART;
    const s = scene.add.sprite(x, y, A.key, name + '/idle/00').setOrigin(A.origin[0], A.origin[1]);
    s.play({ key: 'mob/' + name + '/idle', startFrame: Math.floor(Math.random() * A.act.idle.n) });   // 錯開，不要一起呼吸
    return s;
  },

  // 有圖就回傳這隻怪的 Actor，沒有圖回傳 null
  actor(scene, m) {
    const name = NV.MOB_ART.alias[m.kind.name] || m.kind.name;
    return this.on && !m.isBoss && NV.MOB_ART.names.includes(name) ? new this.Actor(scene, m, name) : null;
  },

  Actor: class {
    constructor(scene, m, name) {
      const A = NV.MOB_ART, k = m.r / 17;
      this.scene = scene; this.m = m; this.name = name;
      this.shot = null;                // 正在播的單次動作
      this.flinchAt = 0;
      this.top = A.height * k - (m.r - 1);
      this.sprite = NV.mobArt.sprite(scene, 0, m.r - 1, name).setScale(A.scale * k);
      this.sprite.on('animationcomplete', () => { this.shot = null; });
    }

    play(act) { this.shot = act; this.sprite.play('mob/' + this.name + '/' + act); }

    loop(act) {
      this.shot = null;
      this.sprite.play('mob/' + this.name + '/' + act, true);
    }

    // 每一格戰鬥更新呼叫：walkX＝走路的水平方向（沒在走是 null）；timer＝離下一次出手的遊戲秒數
    update(walkX, timer) {
      const frozen = this.m.frozenUntil > this.scene.gt;
      if (frozen !== this.sprite.anims.isPaused) { if (frozen) this.sprite.anims.pause(); else this.sprite.anims.resume(); }
      if (frozen) return;
      if (walkX !== null) {
        this.sprite.setFlipX(walkX > 1);   // 圖面朝左
        this.loop('move');
        return;
      }
      this.sprite.setFlipX(false);
      // 提早起手，讓打中的那一格剛好對上扣血
      if (timer <= NV.MOB_ART.strikeSec * this.scene.speed && this.shot !== 'attack') this.play('attack');
      else if (!this.shot) this.loop('idle');
    }

    flinch() {
      const now = this.scene.time.now;
      if (this.shot || now < this.flinchAt || this.m.frozenUntil > this.scene.gt) return;
      this.flinchAt = now + NV.MOB_ART.flinchSec * 1000;
      this.play('hit');
    }

    // 播完倒下（最後幾格會淡出）再移除整隻
    die(delay) {
      const box = this.m.sprite;
      this.scene.time.delayedCall(delay || 0, () => {
        if (!box.active) return;
        box.each((c) => { if (c !== this.sprite) c.setVisible(false); });
        this.sprite.anims.resume();
        this.play('death');
        this.sprite.once('animationcomplete', () => box.destroy());
      });
    }
  },

  // 流浪商人：事件期間站在村子南邊，來和走都用走的
  merchant(scene, here) {
    const A = NV.MOB_ART.merchant;
    if (!this.on || !!scene.merchantSpr === here) return;
    const walk = (box, to, done) => {
      box.mob.play('mob/流浪商人/move').setFlipX(to[0] > box.x);
      scene.tweens.add({ targets: box, x: to[0], y: to[1], duration: 2600, onUpdate: () => box.setDepth(box.y), onComplete: done });
    };
    if (here) {
      const mob = this.sprite(scene, 0, 18, '流浪商人').setScale(A.scale);
      const shade = scene.add.ellipse(0, 17, 56, 11, 0x000000, 0.18);
      const label = scene.add.text(0, -66, '流浪商人', NV.util.textStyle(14, '#ffe9a8')).setOrigin(0.5, 1);
      const box = scene.add.container(A.from[0], A.from[1], [shade, mob, label]).setAlpha(0);
      box.mob = mob;
      scene.merchantSpr = box;
      scene.tweens.add({ targets: box, alpha: 1, duration: 500 });
      walk(box, A.stand, () => mob.play('mob/流浪商人/idle').setFlipX(false));
    } else {
      const box = scene.merchantSpr;
      scene.merchantSpr = null;
      scene.tweens.killTweensOf(box);
      walk(box, A.from, () => box.destroy());
      scene.tweens.add({ targets: box, alpha: 0, duration: 500, delay: 2100 });
    }
  },
};
