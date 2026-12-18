// 皮卡卡固定狀態：建築全滿、雕像 3 階、不帶天賦、二轉隨機、穿滿當級裝（取代舊的 pika.js）
const variants = [];
for (const lv of [45, 48]) for (const n of [6, 8, 10]) variants.push({ label: 'Lv' + lv + '｜' + n + ' 人', setupEach: { level: lv, gear: 'max' }, fight: { boss: 3, fighters: n, curse: true, giveGold: 60 } });
module.exports = {
  name: '皮卡卡（固定狀態）',
  description: '手設的「標準狀態」打皮卡卡，看 6／8／10 人、Lv45／48 的勝率。勝率夠穩就自動停。',
  type: 'fight',
  setup: { viewers: 10, buildings: 'max', statue: 3, talents: 'none', treasures: 'none', jobs: 'tier2' },
  repsPerStart: 5,
  reps: { min: 30, max: 120, ci: 0.12 },
  variants,
  targets: [],
};
