// 模擬器自己的檢查（node tools/sim selftest，約 1 分鐘）。改了模擬器或遊戲大改之後跑一次。
const { World, gameCommands } = require('./engine/world');
const { runSeason, parseTrigger, fightOnce } = require('./engine/runner');

const results = [];
function check(name, ok, info) { results.push([name, ok, info]); console.log((ok ? '✅ ' : '❌ ') + name + (info ? '　' + info : '')); }

function sig(w) { return w.slimes.map((x) => x.level + ':' + Math.round(x.gold) + ':' + x.job).join(' ') + '|' + JSON.stringify(w.s.village.levels); }

function main() {
  const t0 = Date.now();
  // 1. 同種子同結果
  const mk = (seed) => { const w = new World({ seed }); for (let i = 0; i < 6; i++) w.chat('v' + i, '薯' + i, '!加入'); return w; };
  const a = mk(3), b = mk(3), c = mk(4);
  a.run(3 * 3600e3); b.run(3 * 3600e3); c.run(3 * 3600e3);
  check('同一個種子跑兩次結果一模一樣', sig(a) === sig(b));
  check('不同種子結果不同', sig(a) !== sig(c));
  // 2. 分身：同一刻分出兩個、用同一個種子繼續 → 一樣；原本的世界不受影響
  const before = sig(a);
  const f1 = a.fork(9), f2 = a.fork(9);
  f1.run(3600e3); f2.run(3600e3);
  check('分身：同起點同種子結果一樣', sig(f1) === sig(f2));
  check('分身：不影響原本的世界', sig(a) === before);
  // 3. 存檔讀檔：讀回來的薯來姆和建築一樣
  const data = a.save(); const d = new World({ seed: 1 }); d.load(data);
  check('存檔→讀檔後薯來姆、建築相同', sig(d) === sig(a), d.slimes.length + ' 隻');
  // 4. 指令冷卻有作用（5 秒內第二個指令被擋）
  const e = mk(5); e.run(60e3);
  const x = e.slimes[0]; x.gold = 1e7;
  e.chat(x.id, x.name, '!買'); const eq1 = JSON.stringify(x.equip); x.equip.weapon = -1; e.chat(x.id, x.name, '!買');
  check('指令冷卻：5 秒內第二個指令被擋', x.equip.weapon === -1, '第一次買完 ' + eq1);
  // 5. 掛勾找不到會警告
  const g = mk(6); g.wrap('Slime.不存在的函式', (n) => n());
  check('掛勾找不到時會警告', g.warnings.length === 1, g.warnings[0]);
  // 6. 能從原始碼抓到指令清單
  const cmds = gameCommands();
  check('抓得到遊戲指令清單', cmds.includes('!加入') && cmds.includes('!買'), cmds.length + ' 個');
  // 7. 整局跑 3 小時不出錯、統計模組都有資料
  const r = runSeason({ viewers: 6, hours: 3 }, 1);
  check('整局 3 小時不出錯', !r.error, r.error ? r.error.split('\n')[0] : '');
  check('統計掛勾全部有效', !r.warnings.length, r.warnings.join('；'));
  check('假觀眾有在下指令', r.data && r.data.economy && r.data.economy.cmds['!買'] > 0, JSON.stringify(r.data && r.data.economy && r.data.economy.cmds));
  // 8. 分場接續（存檔→重開→讀檔）
  const r2 = runSeason({ viewers: 6, sessions: [1.5, 1.5] }, 1);
  check('分場接續不出錯、時間連續', !r2.error && Math.abs(r2.hours - 3) < 0.01, r2.error ? r2.error.split('\n')[0] : r2.hours.toFixed(2) + ' 小時');
  // 9. 從真實狀態開打
  const st = runSeason({ viewers: 10, hours: 12, probes: [] }, 2, { stopAt: parseTrigger('summon:1') });
  const ok = st.stopped && !st.error;
  let fr = null; if (ok) fr = fightOnce(st.world.fork(1), { boss: 1, natural: true }, (id) => st.audience.byId(id).group.key);
  check('整局中途存下起點、分身打頭目', ok && fr && fr.n > 0, ok ? '第 ' + st.world.H.toFixed(1) + ' 小時，' + (fr.won ? '贏' : '輸，剩血 ' + fr.left + '%') + '，' + fr.n + ' 人' : '沒到起點');
  const bad = results.filter((x) => !x[1]).length;
  console.log('\n' + (bad ? '❌ ' + bad + ' 項沒過' : '✅ 全部通過') + '（' + Math.round((Date.now() - t0) / 1000) + ' 秒）');
  if (bad) process.exitCode = 1;
}
module.exports = { main };
if (require.main === module) main();
