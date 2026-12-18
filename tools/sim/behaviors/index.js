// 行為模組清單與順序。劇本用 behaviors: { 模組key: { 參數 } | { off: true } } 調整，
// 或用 extraBehaviors: [模組] 加自己的（格式見 viewer.js / group.js）。
const V = require('./viewer');
const G = require('./group');

const VIEWER_ORDER = [V.job, V.buy, V.special, V.donate, V.zone];   // 跟舊 season.js 的 decide() 同順序
const GROUP_ORDER = [G.boss, G.vote, G.events];

function merge(a, b) {
  if (!b || typeof b !== 'object' || Array.isArray(b)) return b === undefined ? a : b;
  const out = Object.assign({}, a);
  for (const k of Object.keys(b)) out[k] = a && typeof a[k] === 'object' && !Array.isArray(a[k]) && typeof b[k] === 'object' && !Array.isArray(b[k]) ? merge(a[k], b[k]) : b[k];
  return out;
}

function buildBehaviors(cfg = {}, extra = []) {
  const pick = (list) => list.filter((b) => !(cfg[b.key] && cfg[b.key].off)).map((b) => ({ b, o: merge(b.defaults || {}, cfg[b.key] || {}) }));
  const viewer = pick(VIEWER_ORDER), group = pick(GROUP_ORDER);
  for (const b of extra) (b.act ? viewer : group).push({ b, o: merge(b.defaults || {}, cfg[b.key] || {}) });
  return { viewer, group };
}

// 報告用：列出這次用了哪些行為（含參數），讓報告自己說明假設
function describe(beh) {
  const lines = [];
  for (const { b, o } of [...beh.viewer, ...beh.group]) lines.push('- **' + b.name + '**：' + (b.doc || '') + (Object.keys(o).length ? '　`' + JSON.stringify(o, (k, v) => (typeof v === 'function' ? '(函式)' : v)) + '`' : ''));
  return lines.join('\n');
}

module.exports = { buildBehaviors, describe, merge, VIEWER_ORDER, GROUP_ORDER };
