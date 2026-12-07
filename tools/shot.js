const { chromium } = require('playwright-core');
(async () => {
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--allow-file-access-from-files'] });
  const p = await b.newPage({ viewport: { width: 1920, height: 1080 } });
  const errs = [];
  p.on('pageerror', e => errs.push('PAGEERR ' + e.message));
  p.on('console', m => { if (m.type() === 'error') errs.push('CONSOLE ' + m.text()); });
  await p.goto('file:///home/user/nimura/index.html?test&bots=25&speed=' + (process.argv[2]||'4'));
  await p.waitForTimeout(parseInt(process.argv[3]||'20000'));
  await p.evaluate(() => { NV.scene.onChat({userId:'test_泥球',name:'泥球',text:'!加入',isMod:true}); });
  await p.waitForTimeout(3000);
  await p.evaluate(() => { NV.scene.onChat({userId:'test_泥球',name:'泥球',text:'!我',isMod:true}); });
  await p.waitForTimeout(500);
  await p.screenshot({ path: process.argv[4] || 'shot.png' });
  const info = await p.evaluate(() => { const s=[...NV.scene.slimes.values()]; const c={}; s.forEach(x=>c[x.state]=(c[x.state]||0)+1); return {n:s.length, states:c, lv:s.map(x=>x.level).join(','), battles:NV.scene.battles.length}; });
  console.log(JSON.stringify(info)); console.log(errs.join('\n'));
  await b.close();
})();
