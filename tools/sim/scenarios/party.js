// 組隊組合：固定等級穿滿裝，量每小時經驗、倒地、經驗分成（取代舊的 party.js）
module.exports = {
  name: '組隊組合 Lv45',
  description: '各種隊伍組合鎖在 Lv45、穿滿當級裝打 30 分鐘。看經驗、倒地、各職業的經驗分成。',
  type: 'party',
  party: {
    level: 45, minutes: 30,
    comps: ['knight,warrior,priest,wizard,hunter,ranger', 'knight,priest,wizard,hunter,ranger,assassin', 'wizard,hunter,ranger,wizard,hunter,ranger', 'wizard*6', 'hunter*6', 'ranger*6', 'knight*6'],
  },
  runs: 3,
};
