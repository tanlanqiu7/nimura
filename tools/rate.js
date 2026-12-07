const { chromium } = require('playwright-core');
(async () => {
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
  const p = await b.newPage({ viewport: { width: 640, height: 360 } });
  await p.goto('file:///home/user/nimura/index.html');
  await p.waitForFunction(() => window.NV && NV.scene);
  for (const L of [1, 3, 5, 8, 11, 14]) for (const n of [1, 5]) {
    const r = await p.evaluate(([L, n]) => {
      const s = NV.scene; s.game.loop.sleep();
      for (const x of s.slimes.values()) x.destroy(); s.slimes.clear();
      s.battles.forEach(b=>b.finish(false)); s.battles=[];
      const oldE = NV.CONFIG.expToNext; NV.CONFIG.expToNext = () => 1e12;
      s.addBots(n);
      s.floatText=()=>{}; s.log=()=>{}; const ta=s.tweens.add.bind(s.tweens); s.tweens.add=()=>({remove(){},isPlaying(){return false},pause(){},resume(){}});
      for (const x of s.slimes.values()) { x.level=L; x.stats=NV.CONFIG.baseStats(L); x.hp=x.stats.maxHp; }
      s.refreshStats();
      let t=0; const T=30*60*1000;
      while (t<T) { s.update(t,100); t+=100; }
      const avg=[...s.slimes.values()].reduce((a,x)=>a+x.exp,0)/n;
      NV.CONFIG.expToNext=oldE; s.tweens.add=ta;
      return {L, n, expPerMin:+(avg/30).toFixed(1)};
    }, [L, n]);
    console.log(JSON.stringify(r));
  }
  await b.close();
})();
