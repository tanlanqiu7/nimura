// 企劃目標表：跑完自動對照，報告裡標 ✅（在範圍內）或 ⚠️（偏高／偏低）。
// metric 是統計模組算出的數字名稱（報告最後的「全部數字」有完整清單），可以用 * 一次比對多個。
// level: 'main' 主要目標；'ref' 參考（企劃書寫的節奏，但不是硬性要求）。
// 劇本裡可以用 targets: [...] 追加，或 targets: false 不用這張表。改目標直接改這裡。
module.exports = [
  // 升級節奏（企劃書 v0.3「一局節奏」與第六輪起的目標）
  { metric: 'pace.semi.final', label: '一般觀眾（半活躍）25h 等級', min: 46, max: 47, level: 'main', when: (v) => (v.hours || 25) >= 25, note: '第六輪目標' },
  { metric: 'pace.active.hitLv5', label: '活躍觀眾到 Lv5', min: 0.2, max: 0.45, unit: 'h', level: 'ref', note: '企劃：約 20 分鐘' },
  { metric: 'pace.active.hitLv20', label: '活躍觀眾到 Lv20', min: 4, max: 6, unit: 'h', level: 'ref', note: '企劃：約 5 小時' },
  { metric: 'pace.active.hitLv32', label: '活躍觀眾到 Lv32', min: 12, max: 16, unit: 'h', level: 'ref', note: '企劃：約 14 小時' },
  // 經驗分成：各職業 0.9～1.1（騎士 1.2 已接受）
  { metric: 'share.*', label: '經驗分成', min: 0.9, max: 1.1, level: 'main', except: { 'share.knight': { max: 1.2 } }, note: '騎士 1.2 已接受' },
  // 收入：Lv20 約企劃；後期泥球接受約 0.7～0.8
  { metric: 'income.Lv20', label: '收入 Lv20（對企劃）', min: 0.9, max: 1.1, level: 'main' },
  { metric: 'income.Lv40', label: '收入 Lv40（對企劃）', min: 0.7, max: 1.1, level: 'ref', note: '後期 0.7～0.8 已接受' },
  { metric: 'income.Lv45', label: '收入 Lv45（對企劃）', min: 0.7, max: 1.1, level: 'ref', note: '後期 0.7～0.8 已接受' },
  // 事件
  { metric: 'event.thief.lossRate', label: '倉庫小偷輸的比例', min: 0.1, max: 0.2, level: 'main' },
  // 頭目戰（固定狀態／真實存檔測試用；fight.winRate 由劇本自己的 targets 指定範圍）
];
