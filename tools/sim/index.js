#!/usr/bin/env node
// 泥村物語 平衡模擬器（無瀏覽器）
// 用法見 tools/sim/README.md。常用：
//   node tools/sim run 整局                         跑一個劇本，產出報告
//   node tools/sim run 整局 --runs 8 --viewers 7    命令列臨時改條件
//   node tools/sim run 整局 --set CONFIG.lateExpMul=1.0
//   node tools/sim compare 整局 --ref main          改前（main）vs 改後（目前程式），同一批種子
//   node tools/sim compare 整局 --set BOSSES.0.hpMul=0.8   原本 vs 改這個數值
//   node tools/sim tune 反推_艾比可血量              自動反推數值
//   node tools/sim smoke                            冒煙測試：跑幾局、確認沒壞、跟基準線比
//   node tools/sim baseline                         把目前結果存成基準線
//   node tools/sim selftest                         模擬器自己的檢查（同種子同結果、分身、存讀檔）
//   node tools/sim list                             列出所有劇本
const path = require('path');
const fs = require('fs');
const S = require('./engine/stats');
const { load, expand, applyOverrides } = require('./engine/scenario');
const { Pool } = require('./engine/pool');
const report = require('./report/report');

const OUT = path.join(__dirname, 'out');
const BASE = path.join(__dirname, 'baselines');

function parseArgs(argv) {
  const o = { _: [], set: {} };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith('--')) { o._.push(a); continue; }
    const k = a.slice(2), nx = argv[i + 1];
    if (k === 'set') { const [p, ...rest] = nx.split('='); o.set[p] = parseVal(rest.join('=')); i++; }
    else if (['quiet', 'no-docx', 'all'].includes(k)) o[k] = true;
    else { o[k] = parseVal(nx); i++; }
  }
  return o;
}
function parseVal(x) { if (x === undefined) return true; try { return JSON.parse(x); } catch (e) { return x; } }
function overridesFrom(o) {
  const ov = {};
  for (const k of ['runs', 'hours', 'viewers', 'seed', 'ref', 'repsPerStart']) if (o[k] != null) ov[k] = o[k];
  if (Object.keys(o.set).length) ov.set = o.set;
  if (o.sweep) ov.sweep = o.sweep;
  return ov;
}
const stamp = () => { const d = new Date(Date.now() + 8 * 3600e3); return d.toISOString().slice(0, 16).replace(/[-:]/g, '').replace('T', '-'); };
const log = (...a) => process.stderr.write(a.join(' ') + '\n');

// 跑一個劇本（所有 variant × 種子）。頭目戰劇本會「跑夠就停」
async function runScenario(sc, ov, pool, quiet) {
  const s2 = applyOverrides(sc, ov);
  const variants = expand(s2);
  const t0 = Date.now();
  const results = variants.map(() => []);
  const base = s2.seed || 1;
  let done = 0;
  const one = (vi, seed) => pool.run({ file: sc.file, overrides: ov, variant: vi, seed }).then((r) => {
    results[vi].push(r); done++;
    if (!quiet) log('  [' + done + '] ' + variants[vi].label + ' 種子 ' + seed + (r.error ? ' ✗ 出錯' : ' ✓') + (r.ms ? ' ' + (r.ms / 1000).toFixed(1) + ' 秒' : ''));
    return r;
  });
  if ((s2.type || 'season') === 'fight' && s2.reps) {
    // 跑夠就停：每組條件一批一批加種子，直到勝率的 95% 區間夠窄
    const R = Object.assign({ min: 20, max: 200, ci: 0.1, maxSeeds: 24 }, s2.reps);
    const next = variants.map(() => 0);
    const enough = (vi) => { const f = results[vi].flatMap((r) => r.fights || []); const k = f.filter((x) => x.won).length; const h = S.wilson(k, f.length).half; return f.length >= R.max || (f.length >= R.min && h <= R.ci) || next[vi] >= R.maxSeeds; };
    await Promise.all(variants.map(async (v, vi) => {
      while (!enough(vi)) {
        const batch = Math.max(1, Math.ceil(pool.n / variants.length));
        const ps = []; for (let i = 0; i < batch; i++) ps.push(one(vi, base + next[vi]++));
        await Promise.all(ps);
        if (results[vi].every((r) => r.error)) break;
      }
    }));
  } else {
    const runs = s2.runs || 1, ps = [];
    for (let vi = 0; vi < variants.length; vi++) for (let i = 0; i < runs; i++) ps.push(one(vi, base + i));
    await Promise.all(ps);
  }
  for (const r of results) r.sort((a, b) => a.seed - b.seed);
  return { sc: s2, variants, results, ms: Date.now() - t0 };
}

function save(name, built, raw) {
  const dir = path.join(OUT, stamp() + '_' + name.replace(/[\\/:*?"<>| ]/g, '_'));
  const f = report.write(dir, 'report', built.md, raw);
  log('\n報告：' + f.md + (f.docx ? '\n　　　' + f.docx : ''));
  return f;
}

async function cmdRun(o, pool) {
  const sc = load(o._[1]);
  log('跑劇本「' + (sc.name || o._[1]) + '」…（' + pool.n + ' 核心平行）');
  const r = await runScenario(sc, overridesFrom(o), pool, o.quiet);
  const built = report.build(r);
  save(sc.name || o._[1], built, { variants: r.variants.map((v) => v.label), results: r.results });
  printTargets(built.md);
}

// A/B：--ref main（git 版本對目前程式）或 --set（原本 vs 改數值）。同一批種子
async function cmdCompare(o, pool) {
  const sc = load(o._[1]);
  const ov = overridesFrom(o);
  if (o.ref != null) { delete ov.ref; ov.variants = [{ label: '改前（' + o.ref + '）', ref: o.ref }, { label: '改後（目前程式）', ref: null }]; }
  else if (ov.set) { ov.variants = [{ label: '原本' }, Object.assign({ label: '改成 ' + Object.entries(ov.set).map(([k, v]) => k.replace(/^CONFIG\./, '') + '=' + JSON.stringify(v)).join('、') }, ov.set)]; delete ov.set; }
  else throw new Error('compare 要給 --ref <git 版本> 或 --set 路徑=值');
  log('比較「' + (sc.name || o._[1]) + '」…');
  const r = await runScenario(sc, ov, pool, o.quiet);
  const built = report.build(Object.assign(r, { title: (sc.name || o._[1]) + '：比較' }));
  save((sc.name || o._[1]) + '_比較', built, { variants: r.variants.map((v) => v.label), results: r.results });
  printTargets(built.md);
}

// 反推：在 lo～hi 之間二分搜尋，讓 metric 接近 target（假設數值越大 metric 越單調變化）
async function cmdTune(o, pool) {
  const sc = load(o._[1]);
  const t = Object.assign({ iters: 5 }, sc.tune, o.path ? { path: o.path } : {}, o.lo != null ? { lo: o.lo } : {}, o.hi != null ? { hi: o.hi } : {}, o.metric ? { metric: o.metric } : {}, o.target != null ? { target: o.target } : {});
  if (!t.path || t.lo == null || t.hi == null || !t.metric || t.target == null) throw new Error('tune 需要 path、lo、hi、metric、target（劇本的 tune: {} 或命令列 --path 等）');
  const tried = [];
  const evalAt = async (x) => {
    x = Math.round(x * 1000) / 1000;
    log('\n試 ' + t.path + ' = ' + x);
    const ov = Object.assign(overridesFrom(o), { extraPatches: { [t.path]: x } });
    const r = await runScenario(sc, ov, pool, true);
    const sum = report.summarize(r.variants[0], r.results[0]);
    const y = sum.metrics[t.metric];
    const n = r.results[0].length;
    tried.push({ x, y, n, extra: sum.st ? sum.st.n + ' 場' : n + ' 局' });
    log('  → ' + t.metric + ' = ' + report.fmt(t.metric, y));
    return y;
  };
  let lo = t.lo, hi = t.hi;
  let ylo = await evalAt(lo), yhi = await evalAt(hi);
  let answer = null;
  if (ylo == null || yhi == null) answer = null;
  else if ((ylo - t.target) * (yhi - t.target) > 0) answer = Math.abs(ylo - t.target) < Math.abs(yhi - t.target) ? lo : hi;
  else {
    for (let i = 0; i < t.iters; i++) {
      const mid = (lo + hi) / 2, ym = await evalAt(mid);
      if (ym == null) break;
      if ((ym - t.target) * (ylo - t.target) <= 0) { hi = mid; yhi = ym; } else { lo = mid; ylo = ym; }
    }
    answer = ylo === yhi ? (lo + hi) / 2 : lo + (t.target - ylo) * (hi - lo) / (yhi - ylo);
  }
  tried.sort((a, b) => a.x - b.x);
  const top = '## 反推結果\n\n目標：`' + t.metric + '` = ' + report.fmt(t.metric, t.target) + '；調整 `' + t.path + '`（範圍 ' + t.lo + '～' + t.hi + '）\n\n'
    + (answer == null ? '**沒有找到答案**（範圍內的結果都在目標同一邊，或沒資料）。\n' : '**建議值：約 ' + (Math.round(answer * 100) / 100) + '**（在最接近的兩個試驗點之間內插）\n')
    + '\n| ' + t.path + ' | ' + t.metric + ' | 樣本 |\n|---|---|---|\n' + tried.map((x) => '| ' + x.x + ' | ' + report.fmt(t.metric, x.y) + ' | ' + x.extra + ' |').join('\n') + '\n';
  // 用建議值再跑一次完整報告
  let built;
  if (answer != null) {
    log('\n用建議值 ' + (Math.round(answer * 100) / 100) + ' 跑完整報告…');
    const r = await runScenario(sc, Object.assign(overridesFrom(o), { extraPatches: { [t.path]: Math.round(answer * 100) / 100 } }), pool, true);
    built = report.build(Object.assign(r, { title: (sc.name || o._[1]) + '：反推', extraTop: top }));
  } else built = { md: '# ' + (sc.name || o._[1]) + '：反推\n\n' + top };
  save((sc.name || o._[1]) + '_反推', built, { tried, answer });
}

// 冒煙測試：跑 smoke 劇本，檢查有沒有出錯、掛勾有沒有失效、關鍵數字跟基準線差多少
const TOL = [
  [/^pace\.[^.]+\.final$/, { abs: 3 }], [/hitLv/, { rel: 0.3, abs: 0.5 }], [/(winRate|firstTryWin|lossRate|reached|fullRate)$/, { abs: 0.4 }],
  [/^build\.total$/, { abs: 6 }], [/Hour$/, { rel: 0.3, abs: 1 }], [/^income\./, { rel: 0.2 }], [/./, { rel: 0.3 }],
];
async function cmdSmoke(o, pool, saveBaseline) {
  const sc = load(o._[1] || 'smoke');
  log((saveBaseline ? '存基準線' : '冒煙測試') + '：' + (sc.name || 'smoke') + '…');
  const r = await runScenario(sc, overridesFrom(o), pool, o.quiet);
  const sum = report.summarize(r.variants[0], r.results[0]);
  const errs = r.results[0].filter((x) => x.error), warns = [...new Set(r.results[0].flatMap((x) => x.warnings || []))];
  const file = path.join(BASE, (sc.baselineName || 'smoke') + '.json');
  if (saveBaseline) {
    if (errs.length) { log('有局出錯，不存基準線：\n' + errs[0].error); process.exitCode = 1; return; }
    fs.mkdirSync(BASE, { recursive: true });
    fs.writeFileSync(file, JSON.stringify({ date: new Date().toISOString().slice(0, 10), git: require('child_process').execSync('git rev-parse --short HEAD', { cwd: path.join(__dirname, '../..') }).toString().trim(), metrics: sum.metrics }, null, 1));
    log('已存：' + file); return;
  }
  const L = ['# 冒煙測試\n', (errs.length ? '❌ **有 ' + errs.length + ' 局出錯**\n\n```\n' + String(errs[0].error).split('\n').slice(0, 6).join('\n') + '\n```\n' : '✅ ' + r.results[0].length + ' 局都跑完，沒有出錯\n')];
  if (warns.length) L.push('⚠️ 統計掛勾失效：\n' + warns.map((x) => '- ' + x).join('\n') + '\n');
  let drift = 0;
  if (fs.existsSync(file)) {
    const b = JSON.parse(fs.readFileSync(file, 'utf8'));
    L.push('\n## 跟基準線比（' + b.date + '，' + b.git + '）\n\n| 數字 | 基準 | 現在 | |\n|---|---|---|---|');
    const keys = [...new Set([...Object.keys(b.metrics), ...Object.keys(sum.metrics)])].filter((k) => !/^(economy|treasure)\./.test(k)).sort();
    for (const k of keys) {
      const a = b.metrics[k], c = sum.metrics[k];
      if (a == null && c == null) continue;
      const tol = TOL.find(([re]) => re.test(k))[1];
      let ok = a != null && c != null && Math.abs(c - a) <= Math.max(tol.abs || 0, (tol.rel || 0) * Math.abs(a));
      if (!ok) drift++;
      L.push('| ' + k + ' | ' + report.fmt(k, a) + ' | ' + report.fmt(k, c) + ' | ' + (ok ? '' : '⚠️ 差很多') + ' |');
    }
    L.push('\n' + (drift ? '⚠️ **' + drift + ' 個數字跟基準線差很多**：如果這次本來就有改平衡，這是預期的（確認後用 `node tools/sim baseline` 更新基準線）；如果只是改畫面或功能，可能不小心動到平衡了。' : '✅ 關鍵數字都在基準線的正常範圍內。'));
  } else L.push('\n（還沒有基準線：跑 `node tools/sim baseline` 建立）');
  const md = L.join('\n');
  console.log(md);
  save('冒煙測試', { md }, null);
  if (errs.length) process.exitCode = 1;
}

function printTargets(md) {
  const m = /## 目標檢查\n\n([\s\S]*?)\n\n/.exec(md);
  if (m) console.log('\n目標檢查：\n' + m[1]);
}

function cmdList() {
  const dir = path.join(__dirname, 'scenarios');
  for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.js')).sort()) {
    try { const sc = require(path.join(dir, f)); console.log(f.replace(/\.js$/, '').padEnd(24) + ' ' + (sc.name || '') + (sc.description ? '：' + sc.description.trim().split('\n')[0] : '')); }
    catch (e) { console.log(f + ' （讀不到：' + e.message + '）'); }
  }
}

(async () => {
  const o = parseArgs(process.argv.slice(2));
  const cmd = o._[0];
  if (!cmd || cmd === 'help') { console.log(fs.readFileSync(__filename, 'utf8').split('\n').slice(1, 14).map((l) => l.replace(/^\/\/ ?/, '')).join('\n')); return; }
  if (cmd === 'list') return cmdList();
  if (cmd === 'selftest') return require('./selftest').main();
  const pool = new Pool(o.jobs);
  try {
    if (cmd === 'run') await cmdRun(o, pool);
    else if (cmd === 'compare') await cmdCompare(o, pool);
    else if (cmd === 'tune') await cmdTune(o, pool);
    else if (cmd === 'smoke') await cmdSmoke(o, pool, false);
    else if (cmd === 'baseline') await cmdSmoke(o, pool, true);
    else throw new Error('不認得的指令 ' + cmd + '（run / compare / tune / smoke / baseline / selftest / list）');
  } catch (e) { log('錯誤：' + (e.message || e)); process.exitCode = 1; }
  finally { pool.close(); }
})();
