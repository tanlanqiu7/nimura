// 統計小工具
const median = (a) => { const s = a.filter((x) => x != null && !Number.isNaN(x)).sort((x, y) => x - y); if (!s.length) return null; const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const mean = (a) => { const s = a.filter((x) => x != null && !Number.isNaN(x)); return s.length ? s.reduce((x, y) => x + y, 0) / s.length : null; };
const sum = (a) => a.reduce((x, y) => x + (y || 0), 0);
const quantile = (a, q) => { const s = a.filter((x) => x != null).sort((x, y) => x - y); if (!s.length) return null; const i = (s.length - 1) * q, lo = Math.floor(i), hi = Math.ceil(i); return s[lo] + (s[hi] - s[lo]) * (i - lo); };
const range = (a) => { const s = a.filter((x) => x != null); return s.length ? [Math.min(...s), Math.max(...s)] : null; };
// 勝率的 95% 信賴區間（Wilson）：場數少時不會誤以為很準
function wilson(k, n, z = 1.96) {
  if (!n) return { p: null, lo: 0, hi: 1, half: 0.5 };
  const p = k / n, d = 1 + z * z / n, c = (p + z * z / (2 * n)) / d, h = z * Math.sqrt(p * (1 - p) / n + z * z / (4 * n * n)) / d;
  return { p, lo: Math.max(0, c - h), hi: Math.min(1, c + h), half: h };
}
// 平均值的 95% 信賴區間半寬
function ciHalf(a) { const s = a.filter((x) => x != null); if (s.length < 2) return Infinity; const m = mean(s); const sd = Math.sqrt(sum(s.map((x) => (x - m) ** 2)) / (s.length - 1)); return 1.96 * sd / Math.sqrt(s.length); }
const r1 = (x) => (x == null ? null : Math.round(x * 10) / 10);
const r2 = (x) => (x == null ? null : Math.round(x * 100) / 100);
const pct = (x) => (x == null ? '-' : Math.round(x * 100) + '%');
const fmtRange = (a, f = (x) => x) => { const r = range(a); if (!r) return '-'; return r[0] === r[1] ? String(f(r[0])) : f(r[0]) + '～' + f(r[1]); };
module.exports = { median, mean, sum, quantile, range, wilson, ciHalf, r1, r2, pct, fmtRange };
