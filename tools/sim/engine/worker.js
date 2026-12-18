// 平行執行用的子行程：收到 { file, overrides, variant, seed } 就跑一局，回傳結果
const { load, expand, applyOverrides } = require('./scenario');
const { runOne } = require('./runner');
process.on('message', (task) => {
  let res;
  try {
    const sc = applyOverrides(load(task.file), task.overrides);
    const v = expand(sc)[task.variant];
    const t0 = Date.now();
    res = runOne(v, task.seed);
    res.ms = Date.now() - t0;
  } catch (e) { res = { seed: task.seed, error: e.stack || String(e) }; }
  process.send({ id: task.id, res });
});
