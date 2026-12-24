// 泥村物語 原型：手繪場景（地圖、建築、雲霧、環境小動態）
// 圖在 assets/scene/，一張一檔，由 tools/scene/ 產生；要換成自己畫的，用同名同尺寸的圖蓋掉即可。
// 地圖沒載到（直接雙擊開檔、模擬器）就整組退回色塊；某棟建築還沒有圖，只有那棟用色塊。
window.NV = window.NV || {};

NV.SCENE_ART = {
  dir: 'assets/scene/',
  buildings: { food: 4, potion: 4, gacha: 4 },     // 有圖的建築：畫到第幾級
  props: ['lot', 'smoke', 'wheat', 'bubble'],
  originY: 158 / 170,                               // 建築圖的地面線位置
};

NV.sceneArt = {
  on: false,

  preload(s) {
    if (location.protocol === 'file:') return;   // 瀏覽器不准 file:// 讀圖
    const A = NV.SCENE_ART;
    s.load.image('sc-map', A.dir + 'map.webp');
    for (const id of [2, 3]) s.load.image('sc-fog-' + id, A.dir + 'fog_' + id + '.webp');
    for (const p of A.props) s.load.image('sc-p-' + p, A.dir + 'p_' + p + '.png');
    for (const k of Object.keys(A.buildings)) for (let i = 1; i <= A.buildings[k]; i++) s.load.image('sc-b-' + k + '-' + i, A.dir + 'b_' + k + '_' + i + '.png');
  },

  create(s) { this.on = s.textures.exists('sc-map') === true; },

  // 木牌＋字（中心在 x, y）
  sign(s, x, y, str, size) {
    const t = s.add.text(0, 0, str, NV.util.textStyle(size, '#fff6e0', { stroke: '#26221b', strokeThickness: Math.max(3, size / 6) })).setOrigin(0.5);
    const w = t.width + size * 0.9, h = size * 1.42;
    const g = s.add.graphics();
    g.fillStyle(0x9a6a3e, 1).fillRoundedRect(-w / 2, -h / 2, w, h, 5);
    g.lineStyle(2.5, 0x26221b, 1).strokeRoundedRect(-w / 2, -h / 2, w, h, 5);
    return s.add.container(x, y, [g, t]);
  },

  // ---------- 地圖 ----------
  drawMap(s) {
    s.add.image(0, 0, 'sc-map').setOrigin(0).setDepth(-100);
    for (const z of NV.ZONES) {
      const r = z.rect;
      const b = this.sign(s, 0, 0, z.id + '｜' + z.name, 26).setDepth(-50);
      b.setPosition(r.x + 28 + b.list[1].width / 2 + 12, r.y + r.h - 36);
      if (!z.unlocked) this.lockZone(s, z);
    }
    const v = NV.VILLAGE;
    this.sign(s, v.x + 66, v.y + v.h - 12, '泥村', 24).setDepth(-40);
    this.ambient(s);
  },

  // 沒開放的區蓋著雲霧（兩層疊著，開放時往左右飄開淡掉）
  lockZone(s, z) {
    const r = z.rect;
    const fog = () => s.add.image(r.x, r.y, 'sc-fog-' + z.id).setOrigin(0).setDepth(5000);
    const t = this.sign(s, r.x + r.w / 2, r.y + r.h / 2, '🔒 ' + z.name + '　' + z.unlockText, 26).setDepth(5001);
    z.lockObjs = [fog(), fog(), t];
  },

  openZone(s, z, animate) {
    const o = z.lockObjs || [];
    if (!animate || o.length < 3) { o.forEach((x) => x.destroy()); return; }
    o[2].destroy();
    [-1, 1].forEach((d, i) => s.tweens.add({ targets: o[i], x: o[i].x + d * 60, alpha: 0, duration: 2600, ease: 'Sine.easeInOut', onComplete: () => o[i].destroy() }));
  },

  // 少量慢動作：麥子搖、油池冒泡
  ambient(s) {
    const R = NV.util.rand;
    for (const [x, y] of [[266, 98], [308, 90], [350, 97], [392, 91], [262, 690], [304, 696], [346, 689], [388, 695]]) {
      const w = s.add.image(x, y, 'sc-p-wheat').setOrigin(0.5, 0.97).setScale(0.5).setDepth(-60).setAngle(-3);
      s.tweens.add({ targets: w, angle: 3, duration: R(2200, 3000), yoyo: true, repeat: -1, ease: 'Sine.easeInOut', delay: x * 3 });
    }
    for (const [x, y] of [[84, 98], [110, 92], [60, 598]]) {
      const b = s.add.image(x, y, 'sc-p-bubble').setOrigin(0.5, 0.9).setScale(0.05).setDepth(-60);
      s.tweens.add({ targets: b, scale: 0.55, duration: 1500, repeat: -1, repeatDelay: R(1200, 3200), delay: R(0, 2500), ease: 'Sine.easeOut', onRepeat: () => b.setVisible(true) });
    }
  },

  // ---------- 村莊 ----------
  building(s, d, lv, p, shown) {
    const key = 'sc-b-' + d.key + '-' + lv;
    if (!s.textures.exists(key)) return null;
    const base = p.y + 40, parts = [s.add.image(0, 0, key).setOrigin(0.5, NV.SCENE_ART.originY).setScale(0.5)];
    if (d.key === 'food' && lv >= 2) parts.unshift(...this.smoke(s, lv === 2 ? 27 : 34, lv === 2 ? -88 : -98));
    parts.push(this.sign(s, 0, -1, shown + (d.max > 1 ? ' Lv' + lv : ''), 16));
    // 深度用腳底比：薯來姆的腳在座標下方 18，站在房子前面會蓋住房子、走到後面會被擋住
    return s.add.container(p.x, base, parts).setDepth(base - 18);
  },

  // 煙囪的煙（兩朵輪流）
  smoke(s, x, y) {
    return [0, 1].map((i) => {
      const c = s.add.image(x, y, 'sc-p-smoke').setOrigin(0.5, 1).setScale(0.2).setAlpha(0);
      s.tweens.add({ targets: c, y: y - 30, x: x + 9, scale: 0.55, duration: 4200, repeat: -1, delay: i * 2100, ease: 'Linear',
        onUpdate: (tw) => { const t = tw.progress; c.setAlpha(Math.min(1, t * 5, (1 - t) * 2.5) * 0.9); } });
      return c;
    });
  },

  lot(s, p) {
    const img = s.add.image(p.x, p.y + 40, 'sc-p-lot').setOrigin(0.5, 88 / 90).setScale(0.5).setDepth(-45);
    return [img, this.sign(s, p.x, p.y + 14, '空地', 14).setDepth(-44).setAlpha(0.9)];
  },
};
