// 職業平衡：同職業 5 隻，Lv25／35／45（取代舊的 jobs.js）
module.exports = {
  name: '職業平衡',
  description: '同一個職業 5 隻一起打，比較各職業每小時經驗、倒地。',
  type: 'party',
  party: { minutes: 30, comps: ['knight*5', 'warrior*5', 'ranger*5', 'hunter*5', 'wizard*5', 'priest*5', 'assassin*5', 'ninja*5'] },
  sweep: { party: [25, 35, 45].map((level) => ({ level, minutes: 30, comps: ['knight*5', 'warrior*5', 'ranger*5', 'hunter*5', 'wizard*5', 'priest*5', 'assassin*5', 'ninja*5'] })) },
  targets: false,
  runs: 2,
};
