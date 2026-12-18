// 讀劇本、展開成多組條件（variant）。
// 劇本是 scenarios/ 底下的 .js（可以寫函式），也可以給任意路徑。
const fs = require('fs');
const path = require('path');
const { merge } = require('../behaviors');

const TOP = new Set(['viewers', 'hours', 'sessions', 'ref', 'audience', 'behaviors', 'probes', 'speed', 'fight', 'setup', 'setupEach', 'party', 'from', 'repsPerStart', 'type']);

function resolve(name) {
  const cands = [name, name + '.js', path.join(__dirname, '..', 'scenarios', name), path.join(__dirname, '..', 'scenarios', name + '.js')];
  for (const c of cands) if (fs.existsSync(c) && fs.statSync(c).isFile()) return path.resolve(c);
  throw new Error('找不到劇本 ' + name + '（scenarios/ 底下的檔名，或檔案路徑）');
}
function load(name) {
  const file = resolve(name);
  delete require.cache[file];
  const sc = require(file);
  return Object.assign({ type: 'season', runs: 1, seed: 1 }, sc, { file });
}

// overrides：命令列給的 { runs, hours, viewers, seed, ref, set: { 路徑: 值 } }
function applyOverrides(sc, o = {}) {
  const out = Object.assign({}, sc);
  for (const k of ['runs', 'hours', 'viewers', 'seed', 'ref', 'repsPerStart']) if (o[k] != null) out[k] = o[k];
  if (o.reps) out.reps = Object.assign({}, out.reps, o.reps);
  if (o.set) out.patches = Object.assign({}, out.patches, o.set);
  if (o.sweep) out.sweep = Object.assign({}, out.sweep, o.sweep);
  if (o.variants) out.variants = o.variants;
  if (o.extraPatches) out.patches = Object.assign({}, out.patches, o.extraPatches);
  return out;
}

function labelOf(k, v) {
  if (k === 'viewers') return v + ' 人';
  if (k === 'hours') return v + ' 小時';
  if (k === 'ref') return v ? 'git ' + v : '目前程式';
  const short = k.replace(/^CONFIG\./, '');
  return short + '=' + (typeof v === 'object' ? JSON.stringify(v) : v);
}

// 展開：sweep 做笛卡兒積；variants 是明確列出的幾組（每組可以有 label）
function expand(sc) {
  let list = [{ label: '', v: Object.assign({}, sc) }];
  const sweep = sc.sweep || {};
  for (const [k, vals] of Object.entries(sweep)) {
    const next = [];
    for (const it of list) for (const val of vals) {
      const v = Object.assign({}, it.v);
      if (TOP.has(k)) v[k] = val; else v.patches = Object.assign({}, v.patches, { [k]: val });
      next.push({ label: (it.label ? it.label + '｜' : '') + labelOf(k, val), v });
    }
    list = next;
  }
  if (sc.variants && sc.variants.length) {
    const next = [];
    for (const it of list) for (const vr of sc.variants) {
      const v = Object.assign({}, it.v);
      for (const [k, val] of Object.entries(vr)) {
        if (k === 'label') continue;
        if (k === 'patches') v.patches = Object.assign({}, v.patches, val);
        else if (k === 'behaviors') v.behaviors = merge(v.behaviors || {}, val);
        else if (TOP.has(k) || k === 'patch') v[k] = val;
        else v.patches = Object.assign({}, v.patches, { [k]: val });
      }
      next.push({ label: (it.label ? it.label + '｜' : '') + (vr.label || JSON.stringify(vr)), v });
    }
    list = next;
  }
  return list.map((it, i) => Object.assign(it.v, { label: it.label || sc.name || '結果', index: i }));
}

module.exports = { load, resolve, expand, applyOverrides };
