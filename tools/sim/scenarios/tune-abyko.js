// 反推：艾比可血量倍率調多少，第一次打（真實狀態）勝率會是五成
const base = require('./abyko-real');
module.exports = Object.assign({}, base, {
  name: '反推：艾比可血量（第一次打五成）',
  reps: { min: 30, max: 90, ci: 0.12 },
  tune: { path: 'BOSSES.0.hpMul', lo: 0.6, hi: 1.2, metric: 'fight.winRate', target: 0.5, iters: 4 },
});
