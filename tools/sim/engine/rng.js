// 可重現的亂數（sfc32）。同一個種子每次跑出一模一樣的結果，改前改後才能公平比較。
function hashSeed(seed) {
  let h = 1779033703 ^ String(seed).length;
  for (const ch of String(seed)) { h = Math.imul(h ^ ch.charCodeAt(0), 3432918353); h = (h << 13) | (h >>> 19); }
  return () => { h = Math.imul(h ^ (h >>> 16), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909); return (h ^= h >>> 16) >>> 0; };
}
function makeRng(seed) {
  const g = hashSeed(seed);
  let a = g(), b = g(), c = g(), d = g();
  const next = () => {
    a >>>= 0; b >>>= 0; c >>>= 0; d >>>= 0;
    let t = (a + b) | 0; a = b ^ (b >>> 9); b = (c + (c << 3)) | 0; c = (c << 21) | (c >>> 11); d = (d + 1) | 0; t = (t + d) | 0; c = (c + t) | 0;
    return (t >>> 0) / 4294967296;
  };
  next.state = () => [a, b, c, d];
  next.setState = (s) => { [a, b, c, d] = s; };
  for (let i = 0; i < 12; i++) next();
  return next;
}
module.exports = { makeRng };
