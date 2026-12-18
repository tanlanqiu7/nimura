// 統計模組清單。劇本用 probes: ['pace', 'boss'] 只開某些，不給就全開；extraProbes: [模組] 加自己的。
const P = require('./season');
const ALL = [P.pace, P.boss, P.build, P.deaths, P.income, P.treasure, P.events, P.share, P.economy];
function buildProbes(keys, extra = []) {
  const list = keys && keys !== 'all' ? ALL.filter((p) => keys.includes(p.key)) : ALL.slice();
  return list.concat(extra);
}
module.exports = { buildProbes, ALL };
