// 皮卡卡（真實狀態）：先跑整局，在「大家決定第一次打皮卡卡」那一刻存下來，從那裡分身打很多場
module.exports = {
  name: '皮卡卡第一次打（真實狀態）',
  description: '建築、裝備、天賦、寶物、職業都是整局自然長出來的。起點＝假觀眾第一次決定召喚皮卡卡的那一刻（全體中位數 Lv45）。',
  type: 'fight',
  from: { season: { viewers: 10, hours: 30 }, at: 'summon:3' },
  fight: { boss: 3, curse: true },
  repsPerStart: 6,
  reps: { min: 30, max: 120, ci: 0.12 },
  targets: [{ metric: 'fight.winRate', label: '皮卡卡第一次打勝率', min: 0.4, max: 0.6, note: '企劃：Lv45 約五成' }],
};
