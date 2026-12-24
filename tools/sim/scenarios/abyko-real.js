// 艾比可第一次打（真實狀態）
module.exports = {
  name: '艾比可第一次打（真實狀態）',
  description: '起點＝假觀眾第一次決定召喚艾比可的那一刻（全體中位數 Lv20），從那裡分身打很多場。',
  type: 'fight',
  from: { season: { viewers: 10, hours: 12 }, at: 'summon:1' },
  fight: { boss: 1, curse: true },
  repsPerStart: 6,
  reps: { min: 30, max: 120, ci: 0.12 },
  targets: [],
};
