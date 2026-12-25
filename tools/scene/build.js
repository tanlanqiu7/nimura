// 重畫場景圖：node tools/scene/build.js（需要 playwright）→ 輸出到 assets/scene/
// 圖都是一張一檔，想換成自己畫的，直接用同名同尺寸的檔案蓋掉就好（蓋掉後別再跑這支）。
const fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const root = path.resolve(__dirname, '../..'), out = path.join(root, 'assets/scene');
(async () => {
  const b = await chromium.launch(), p = await b.newPage();
  p.on('pageerror', (e) => { console.error(e); process.exitCode = 1; });
  await p.setContent('<body></body>');
  await p.addScriptTag({ path: path.join(root, 'src/data.js') });
  await p.addScriptTag({ path: path.join(__dirname, 'paint.js') });
  for (const f of ['paint-buildings.js', 'paint-zones.js', 'paint-weather.js']) if (fs.existsSync(path.join(__dirname, f))) await p.addScriptTag({ path: path.join(__dirname, f) });
  // 泥球畫的國王（王之雕像本體）
  const king = 'data:image/png;base64,' + fs.readFileSync(path.join(__dirname, 'king.png')).toString('base64');
  await p.evaluate((src) => new Promise((ok, no) => { window.KING = new Image(); KING.onload = ok; KING.onerror = no; KING.src = src; }), king);
  const files = await p.evaluate(() => {
    const res = {};
    const make = (name, w, h, k, ox, oy, fn, type = 'image/png', q) => {
      const c = document.createElement('canvas'); c.width = w * k; c.height = h * k;
      const g = c.getContext('2d'); g.scale(k, k); g.translate(ox, oy); fn(g); res[name] = c.toDataURL(type, q).split(',')[1];
    };
    make('map.webp', 1920, 1080, 1, 0, 0, (g) => drawMap(g, NV), 'image/webp', 0.92);
    make('fog_2.webp', NV.ZONES[1].rect.w, NV.ZONES[1].rect.h, 1, 0, 0, (g) => drawFog(g, NV.ZONES[1].rect, ['#c3cfc0', '#d5dfd0', '#cad6c6', '#9fb09f']), 'image/webp', 0.92);
    make('fog_3.webp', NV.ZONES[2].rect.w, NV.ZONES[2].rect.h, 1, 0, 0, (g) => drawFog(g, NV.ZONES[2].rect, ['#a397b4', '#b8acc8', '#ada0be', '#85789a']), 'image/webp', 0.92);
    for (const [key, lvs] of Object.entries(BUILDINGS)) lvs.forEach((fn, i) => {
      let src, lights = [];
      make('b_' + key + '_' + (i + 1) + '.png', 190, 170, 2, 95, 158, (g) => { srand(100 + i); LIGHTS = lights; fn(g); LIGHTS = null; src = g.canvas; });
      if (lights.length) make('n_' + key + '_' + (i + 1) + '.png', 190, 170, 2, 95, 158, (g) => drawLights(g, lights, src));   // 夜晚的燈
    });
    STATUE.forEach((fn, i) => make('statue_' + i + '.png', 150, 120, 2, 75, 108, (g) => { srand(40); fn(g); }));
    for (const [key, [w, h, fn]] of Object.entries(PROPS)) make('p_' + key + '.png', w, h, 2, w / 2, h - 2, (g) => { srand(3); fn(g); });
    return res;
  });
  fs.mkdirSync(out, { recursive: true });
  for (const [n, d] of Object.entries(files)) fs.writeFileSync(path.join(out, n), Buffer.from(d, 'base64'));
  await b.close();
  console.log(Object.keys(files).length + ' 張圖 → assets/scene/');
})();
