// 泥村物語 原型：共用小工具
window.NV = window.NV || {};

NV.util = {
  rand: (a, b) => a + Math.random() * (b - a),
  randInt: (a, b) => Math.floor(a + Math.random() * (b - a + 1)),
  pick: (arr) => arr[Math.floor(Math.random() * arr.length)],
  shuffle: (arr) => {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  },
  clamp: (v, a, b) => Math.max(a, Math.min(b, v)),
  dist: (a, b) => Math.hypot(a.x - b.x, a.y - b.y),
  hash: (s) => {
    let h = 0;
    for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
    return Math.abs(h);
  },
  median: (arr) => {
    if (!arr.length) return 1;
    const s = [...arr].sort((a, b) => a - b);
    const m = Math.floor(s.length / 2);
    return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
  },
  pointInRect: (r, pad = 0) => ({
    x: NV.util.rand(r.x + pad, r.x + r.w - pad),
    y: NV.util.rand(r.y + pad, r.y + r.h - pad),
  }),
  textStyle: (size, color = '#ffffff', extra = {}) => Object.assign({
    fontFamily: NV.CONFIG.font,
    fontSize: size + 'px',
    color,
    stroke: '#2a1d12',
    strokeThickness: Math.max(2, Math.round(size / 5)),
  }, extra),
};
