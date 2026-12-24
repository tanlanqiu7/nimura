// 泥村物語 原型：薯來姆的手繪動畫（素材由 game-sprite-anim 產生，在 assets/chars/）
// 素材沒載到（例如直接雙擊 index.html 開檔、無畫面模擬器）就沿用 slime.js 的色塊占位圖。
window.NV = window.NV || {};

NV.ART = {
  name: '幼年薯來姆',
  scale: 0.6,          // 圖集裡身體寬約 88px → 畫面上約 53px
  footY: 18,           // 腳底相對於薯來姆座標的高度
};

// 數字大的可以打斷數字小的；同級重新播放
const PRIORITY = { blink: 0, hit: 1, attack: 2, cast: 3, heal: 3, buff: 3, jump: 3, revive: 4, death: 5 };

// 技能 → 動作（沒列的用 cast 施法）
const SKILL_ACT = { heal: 'heal', holyLight: 'heal', shield: 'buff', holyShield: 'buff', clone: 'buff', arrowRain: 'buff', mark: 'buff' };

NV.art = {
  preload(scene) {
    if (location.protocol === 'file:') return;   // 瀏覽器不准 file:// 讀圖集
    SpriteKit.preload(scene, 'assets/chars/');
  },
  create(scene) {
    if (!scene.textures.exists(SpriteKit.KEY) || !scene.cache.json.exists(SpriteKit.KEY + '-anims')) return;
    SpriteKit.createAnims(scene);
    this.on = true;
  },
  skillAct(key) { return SKILL_ACT[key] || 'cast'; },

  // 一隻薯來姆的圖與動作狀態
  Actor: class {
    constructor(scene) {
      this.sprite = SpriteKit.add(scene, 0, NV.ART.footY, NV.ART.name).setScale(NV.ART.scale);
      this.shot = null;                       // 正在播的單次動作
      this.blinkIn = NV.util.rand(2.5, 5);
      this.sprite.on('animationcomplete', () => { this.shot = null; });
    }

    play(act) {
      if (this.shot && PRIORITY[act] < PRIORITY[this.shot]) return;
      this.shot = act;
      this.sprite.play(NV.ART.name + '/' + act);
    }

    // base＝沒有單次動作時的循環動作：idle / move / ghost
    update(base, sec) {
      // 倒下後的 death 播完才換幽靈；幽靈狀態不被其他動作蓋掉（復活除外）
      if (base === 'ghost' && this.shot && this.shot !== 'death') this.shot = null;
      if (base === 'idle' && !this.shot) {
        this.blinkIn -= sec;
        if (this.blinkIn <= 0) { this.blinkIn = NV.util.rand(2.5, 5); this.play('blink'); }
      }
      if (this.shot === 'blink' && base !== 'idle') this.shot = null;
      if (!this.shot) this.sprite.play(NV.ART.name + '/' + base, true);
    }
  },
};
