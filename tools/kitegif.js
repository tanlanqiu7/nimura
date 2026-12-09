// 錄遛怪示範：6 隻遠程脆皮在迷霧蝸林打小怪，第 N 秒有一隻離開（看重排站位）。輸出 PNG 序列再用 ffmpeg 轉 GIF。
// 用法：node tools/kitegif.js 輸出資料夾 [秒數=40] [等級=25]
const { chromium } = require('playwright');
const path = require('path');
(async () => {
  const OUT = process.argv[2], SEC = +(process.argv[3] || 40), L = +(process.argv[4] || 25);
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 2 });
  p.on('pageerror', (e) => console.log('ERR', e.message));
  await p.goto('file://' + path.resolve(__dirname, '../index.html') + '?test&speed=1');
  await p.waitForFunction(() => window.NV && NV.scene && NV.scene.village);
  await p.evaluate(([L]) => {
    const s = NV.scene; s.game.loop.sleep();
    s.village.update = () => {}; s.events.update = () => {};
    s.addBots(6);
    const jobs = ['wizard', 'hunter', 'ranger', 'wizard', 'hunter', 'ranger'];
    [...s.slimes.values()].forEach((x, i) => {
      x.job = jobs[i]; x.talents = []; x.setLevel(L); x.zone = 2;
      const t = s.maxEquipTier(x); for (const k of NV.EQUIP_SLOTS) x.equip[k] = t;
      x.recalcStats(); x.hp = x.stats.maxHp; x.updateLabel();
    });
    s.refreshStats();
    window.__t = 0;
    // 只算不畫（快）；錄影時每格畫一次
    window.__sim = (ms) => { for (let k = 0; k < ms / 50; k++) { __t += 50; s.update(__t, 50); } };
    window.__step = (ms) => { __t += ms; s.game.step(__t, ms); };
    // 先跑 60 秒讓大家走到怪區開打
    __sim(60000);
    document.querySelectorAll('input,button').forEach((e) => { e.parentElement.style.display = 'none'; });
    for (let k = 0; k < 30; k++) __step(100);   // 先畫幾格把累積的飄字清掉
  }, [L]);
  let n = 0, left = false;
  for (let f = 0; f < SEC * 10; f++) {
    const info = await p.evaluate(() => {
      __step(100);
      const s = NV.scene, bt = s.battles.filter((x) => !x.done && x.members.length >= 3).sort((a, b) => b.members.length - a.members.length)[0];
      if (!bt) return null;
      const pts = [...bt.members, ...bt.aliveMonsters];
      const chase = bt.monsters.filter((m) => m.goal).length;
      return { x: pts.reduce((a, q) => a + q.x, 0) / pts.length, y: pts.reduce((a, q) => a + q.y, 0) / pts.length, n: bt.members.length, chase };
    });
    if (!info) continue;
    if (info.chase) globalThis.CH = (globalThis.CH || 0) + 1;
    if (!left && f > SEC * 5) {   // 中途一隻離開
      left = true;
      await p.evaluate(() => { const s = NV.scene, bt = s.battles.find((x) => !x.done && x.members.length >= 3); const sl = bt.members[1]; bt.removeSlime(sl); sl.setState('toVillage'); s.floatText(sl.x, sl.y - 40, '離開', '#ffcc66', 20); });
    }
    const W = 560, H = 315;
    const cx = Math.max(0, Math.min(1920 - W, info.x - W / 2)), cy = Math.max(0, Math.min(1080 - H, info.y - H / 2));
    if (!globalThis.CLIP) globalThis.CLIP = { x: cx, y: cy, width: W, height: H };   // 鏡頭固定在第一場
    await p.screenshot({ path: `${OUT}/f${String(n++).padStart(4, '0')}.png`, clip: globalThis.CLIP });
  }
  console.log('frames', n, 'chaseFrames', globalThis.CH || 0);
  await b.close();
})();
