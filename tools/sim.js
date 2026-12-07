// 固定步長模擬：暫停 Phaser 迴圈，自己推進 scene.update，結果可重現
const { chromium } = require('playwright-core');
(async () => {
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
  const p = await b.newPage({ viewport: { width: 640, height: 360 } });
  await p.goto('file:///home/user/nimura/index.html');
  await p.waitForFunction(() => window.NV && NV.scene);
  for (const bots of [1, 5, 20]) {
    const r = await p.evaluate((bots) => {
      const s = NV.scene; s.game.loop.sleep();
      for (const x of s.slimes.values()) x.destroy(); s.slimes.clear();
      s.battles.forEach(b=>b.finish(false)); s.battles=[];
      let D=0; const o=NV.Slime.prototype.setState;
      NV.Slime.prototype.setState=function(st){if(st==='ghost')D++;return o.call(this,st);};
      s.addBots(bots);
      s.floatText=()=>{}; s.log=()=>{}; const ta=s.tweens.add.bind(s.tweens); s.tweens.add=()=>({remove(){},isPlaying(){return false},pause(){},resume(){}});
      const step=100, hit={}; let t=0;
      while (t < 150*60*1000) {
        s.update(t, step); t+=step;
        if (t % 2000 === 0) {
          s.refreshStats();
          const lv=Math.floor(s.medianLevel);
          if(!hit[lv]) hit[lv]=+(t/60000).toFixed(1);
          if (lv>=10) break;
        }
      }
      NV.Slime.prototype.setState=o;
      s.tweens.add=ta; return {bots, hit, deathsPerSlime:+(D/bots).toFixed(1)};
    }, bots);
    console.log(JSON.stringify(r));
  }
  await b.close();
})();
