// 反推：後期經驗倍率調多少，一般觀眾 25 小時會到 Lv46～47
module.exports = {
  name: '反推：後期經驗倍率（一般觀眾 25h Lv46.5）',
  type: 'season', viewers: 10, hours: 25, runs: 4,
  probes: ['pace'],
  tune: { path: 'CONFIG.lateExpMul', lo: 0.5, hi: 1.2, metric: 'pace.semi.final', target: 46.5, iters: 4 },
};
