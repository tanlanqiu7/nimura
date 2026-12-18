// 在線人數會變：開台人少、中段人多、尾段有人先走；總共 14 個不同的人來過
module.exports = {
  name: '人數變動的台',
  description: '開台 6 人，1 小時後到 10 人，4 小時後慢慢掉到 7 人，之後每 5 小時重複一次（像每天開台 5 小時）。總共 14 個不同的人輪流來。',
  type: 'season',
  viewers: 14,
  hours: 25,
  runs: 6,
  audience: {
    online: [0, 5, 10, 15, 20].flatMap((h) => [[h, 6], [h + 1, 10], [h + 4, 10], [h + 4.99, 7]]),
    joinSpread: 300,
  },
};
