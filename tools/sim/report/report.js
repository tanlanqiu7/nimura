// 自動產出中文報告（Markdown；有 pandoc 時另存 .docx 給手機看）
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const S = require('../engine/stats');
const { World, gameCommands, ROOT } = require('../engine/world');
const { buildProbes } = require('../probes');
const { buildBehaviors, describe } = require('../behaviors');
const { DEFAULT_GROUPS } = require('../audience/viewers');
const DEFAULT_TARGETS = require('../targets');

const isRate = (k) => /(winRate|firstTryWin|lossRate|reached|fullRate|wipeRate)$/.test(k);
function fmt(k, v, unit) {
  if (v == null) return '—';
  if (isRate(k)) return Math.round(v * 100) + '%';
  if (unit === 'h' || /Hour$|hitLv/.test(k)) return (v < 1 ? S.r2(v) : S.r1(v)) + 'h';
  return String(Math.abs(v) >= 100 ? Math.round(v) : S.r2(v));
}

// ---------- 每種劇本的彙整 ----------
function summarizeSeason(v, runs) {
  const ok = runs.filter((r) => !r.error);
  const w = new World({ seed: 1, ref: v.ref, patches: v.patches, patch: v.patch });
  const ctx = { NV: w.NV, groups: v.audience && v.audience.groups || DEFAULT_GROUPS, gameCommands: gameCommands(v.ref) };
  const metrics = {}, sections = [];
  if (!ok.length) return { metrics, sections, ctx };
  for (const p of buildProbes(v.probes, v.extraProbes)) {
    const datas = ok.map((r) => r.data[p.key]).filter((x) => x != null);
    if (!datas.length) continue;
    try { const out = p.summarize(datas, ctx); Object.assign(metrics, out.metrics); sections.push(...out.sections); }
    catch (e) { sections.push({ title: p.name, md: '（彙整失敗：' + e.message + '）' }); }
  }
  return { metrics, sections, ctx };
}

function fightStats(fights) {
  const n = fights.length, k = fights.filter((x) => x.won).length;
  const lose = fights.filter((x) => !x.won), wipe = lose.filter((x) => x.alive === 0 && !x.timeout).length;
  const ci = S.wilson(k, n);
  return { n, k, ci, wipe, timeout: lose.length - wipe, leftLoss: S.median(lose.map((x) => x.left)), min: S.median(fights.map((x) => x.min)), alive: S.mean(fights.map((x) => x.alive)), startHour: S.median(fights.map((x) => x.hour)), startLv: S.median(fights.map((x) => x.medianLv ?? x.lv)) };
}
function summarizeFight(v, runs) {
  const fights = runs.flatMap((r) => r.fights || []);
  const st = fightStats(fights);
  const metrics = { 'fight.winRate': st.ci.p, 'fight.n': st.n, 'fight.wipeRate': st.n ? st.wipe / st.n : null };
  let md = '勝 ' + st.k + '/' + st.n + '（' + S.pct(st.ci.p) + '，95% 區間 ' + S.pct(st.ci.lo) + '～' + S.pct(st.ci.hi) + '）；輸的裡面全滅 ' + st.wipe + '、時間到 ' + st.timeout
    + (st.leftLoss != null ? '，輸的時候頭目剩血中位數 ' + st.leftLoss + '%' : '') + '；平均打 ' + st.min + ' 分、結束時活著 ' + S.r1(st.alive) + ' 人';
  if (st.startHour != null) md += '；起點：第 ' + st.startHour + ' 小時、全體中位數 Lv' + st.startLv;
  const notes = runs.filter((r) => r.note).map((r) => r.note);
  if (notes.length) md += '\n\n' + [...new Set(notes)].map((x) => '- ' + x + '（' + notes.filter((y) => y === x).length + ' 個種子）').join('\n');
  return { metrics, sections: [{ title: '頭目戰結果', md: md + '\n' }], st };
}
function summarizeParty(v, runs) {
  const ok = runs.filter((r) => !r.error); const metrics = {}; const w = new World({ seed: 1, ref: v.ref }); const NV = w.NV;
  const name = (j) => (NV.JOBS[j] ? NV.JOBS[j].name : j);
  let md = '| 組合 | 經驗/時 | 倒地/時/隻 | 後退/時/隻 | 殺/分 | 各職業 經驗/時（分成） |\n|---|---|---|---|---|---|\n';
  const comps = ok.length ? ok[0].comps.map((c) => c.comp) : [];
  const shareAll = {};
  for (const c of comps) {
    const rs = ok.map((r) => r.comps.find((x) => x.comp === c)).filter(Boolean);
    const m = (k) => S.mean(rs.map((x) => x[k]));
    metrics['party.' + c + '.expH'] = m('expH'); metrics['party.' + c + '.deathsH'] = m('deathsH');
    const jobs = Object.keys(rs[0].perJob);
    const cells = jobs.map((j) => { const e = S.mean(rs.map((x) => x.perJob[j].expH)), sh = S.mean(rs.map((x) => x.perJob[j].share)); if (sh != null && jobs.length > 1) (shareAll[j] = shareAll[j] || []).push(sh); return name(j) + ' ' + Math.round(e) + (sh != null ? '（' + S.r2(sh) + '）' : ''); });
    md += '| ' + c + ' | ' + Math.round(m('expH')) + ' | ' + S.r2(m('deathsH')) + ' | ' + Math.round(m('kitesH')) + ' | ' + S.r2(m('killsMin')) + ' | ' + cells.join('、') + ' |\n';
  }
  for (const j in shareAll) metrics['share.' + j] = S.mean(shareAll[j]);
  return { metrics, ctx: { NV }, sections: [{ title: '組隊結果（等級 ' + ((v.party || {}).level || 45) + '、' + ((v.party || {}).minutes || 30) + ' 分鐘）', md }] };
}
function summarize(v, runs) {
  const t = v.type || 'season';
  if (t === 'fight') return summarizeFight(v, runs);
  if (t === 'party') return summarizeParty(v, runs);
  return summarizeSeason(v, runs);
}

// ---------- 目標檢查 ----------
function targetRows(sc, variants, sums) {
  const list = (sc.targets === false ? [] : DEFAULT_TARGETS).concat(Array.isArray(sc.targets) ? sc.targets : []);
  const rows = [];
  for (const t of list) {
    const keys = t.metric.includes('*') ? [...new Set(sums.flatMap((s) => Object.keys(s.metrics)))].filter((k) => new RegExp('^' + t.metric.replace(/\./g, '\\.').replace('*', '[^.]+') + '$').test(k)) : [t.metric];
    for (const key of keys) {
      const lim = Object.assign({ min: t.min, max: t.max }, t.except && t.except[key]);
      const cells = variants.map((v, i) => {
        if (t.when && !t.when(v)) return null;
        const val = sums[i].metrics[key];
        if (val == null) return { txt: '—', ok: null };
        const ok = (lim.min == null || val >= lim.min - 1e-9) && (lim.max == null || val <= lim.max + 1e-9);
        return { txt: (ok ? '✅ ' : '⚠️ ') + fmt(key, val, t.unit) + (ok ? '' : val < lim.min ? '（偏低）' : '（偏高）'), ok };
      });
      if (cells.every((c) => c == null || c.ok === null)) continue;
      const suffix = key !== t.metric ? '：' + jobName(key, sums) : '';
      rows.push({ label: t.label + suffix, range: rangeText(lim, key, t.unit), level: t.level || 'main', note: t.note, cells });
    }
  }
  return rows;
}
function jobName(key, sums) { const j = key.split('.').pop(); for (const s of sums) if (s.ctx && s.ctx.NV && s.ctx.NV.JOBS[j]) return s.ctx.NV.JOBS[j].name; return j; }
function rangeText(l, key, unit) {
  const f = (x) => fmt(key, x, unit);
  if (l.min != null && l.max != null) return l.min === l.max ? f(l.min) : f(l.min) + '～' + f(l.max);
  return l.min != null ? '≥ ' + f(l.min) : '≤ ' + f(l.max);
}

// ---------- 組報告 ----------
function gitInfo() {
  try {
    const c = execFileSync('git', ['rev-parse', '--short', 'HEAD'], { cwd: ROOT }).toString().trim();
    const b = execFileSync('git', ['rev-parse', '--abbrev-ref', 'HEAD'], { cwd: ROOT }).toString().trim();
    const dirty = execFileSync('git', ['status', '--porcelain', 'src', 'index.html'], { cwd: ROOT }).toString().trim();
    return b + '（' + c + (dirty ? '，src 有未提交的修改' : '') + '）';
  } catch (e) { return '（不是 git 目錄）'; }
}

function build({ sc, variants, results, ms, title, extraTop }) {
  const sums = variants.map((v, i) => summarize(v, results[i]));
  const multi = variants.length > 1;
  const nRuns = results.reduce((a, r) => a + r.length, 0);
  const L = [];
  L.push('# ' + (title || sc.name || path.basename(sc.file || '模擬')) + '\n');
  L.push(new Date().toISOString().slice(0, 10) + '｜' + gitInfo() + '｜' + variants.length + ' 組條件、共 ' + nRuns + ' 個種子｜耗時 ' + Math.round(ms / 1000) + ' 秒\n');
  if (sc.description) L.push('> ' + sc.description.trim().replace(/\n/g, '\n> ') + '\n');
  if (extraTop) L.push(extraTop + '\n');
  const errs = results.flat().filter((r) => r.error);
  if (errs.length) L.push('**⚠️ 有 ' + errs.length + ' 局跑到一半出錯**（遊戲程式丟出錯誤，這幾局沒算進結果）：\n\n```\n' + [...new Set(errs.map((e) => String(e.error).split('\n').slice(0, 4).join('\n')))].join('\n---\n') + '\n```\n');
  const warns = [...new Set(results.flat().flatMap((r) => r.warnings || []))];
  if (warns.length) L.push('**⚠️ 統計可能不完整**：\n' + warns.map((x) => '- ' + x).join('\n') + '\n');

  const rows = targetRows(sc, variants, sums);
  if (rows.length) {
    L.push('## 目標檢查\n');
    L.push('| 目標 | 範圍 | ' + variants.map((v) => v.label).join(' | ') + ' |\n|---|---|' + variants.map(() => '---').join('|') + '|');
    for (const r of rows) L.push('| ' + r.label + (r.level === 'ref' ? '（參考）' : '') + ' | ' + r.range + (r.note ? '（' + r.note + '）' : '') + ' | ' + r.cells.map((c) => (c ? c.txt : '不適用')).join(' | ') + ' |');
    L.push('');
  }
  if (multi) {
    L.push('## 各組條件比較\n');
    const keys = pickKeys(sums);
    L.push('| 數字 | ' + variants.map((v) => v.label).join(' | ') + ' |\n|---|' + variants.map(() => '---').join('|') + '|');
    for (const k of keys) L.push('| ' + k + ' | ' + sums.map((s) => fmt(k, s.metrics[k])).join(' | ') + ' |');
    L.push('');
  }
  variants.forEach((v, i) => {
    L.push('## ' + (multi ? '【' + v.label + '】' : '詳細結果') + '\n');
    for (const s of sums[i].sections) L.push('### ' + s.title + '\n\n' + s.md + '\n');
  });
  L.push('## 模擬假設\n');
  L.push(assumptions(sc, variants[0]));
  L.push('\n## 全部數字\n');
  L.push('（給目標表、比較、反推用的數字名稱）\n');
  variants.forEach((v, i) => L.push((multi ? '**' + v.label + '**：' : '') + Object.entries(sums[i].metrics).filter(([, x]) => x != null).map(([k, x]) => '`' + k + '` ' + fmt(k, x)).join('、') + '\n'));
  return { md: L.join('\n'), sums };
}

function pickKeys(sums) {
  const all = [...new Set(sums.flatMap((s) => Object.keys(s.metrics)))];
  const pri = [/^pace\.[^.]+\.final$/, /^boss\.[^.]+\.(firstTryWin|firstWinHour|reached)$/, /^fight\./, /^build\.(total|fullHour)$/, /^statue/, /^deaths\.perHour$/, /^income\.Lv(20|40|45)$/, /^event\.thief/, /^share\./, /^party\..*expH$/];
  return pri.flatMap((re) => all.filter((k) => re.test(k)));
}

function assumptions(sc, v) {
  const L = [];
  const t = v.type || 'season';
  if (t === 'season') {
    const g = (v.audience && v.audience.groups) || DEFAULT_GROUPS;
    L.push('- 人數 ' + v.viewers + '、' + (v.sessions ? '分 ' + v.sessions.length + ' 場（' + v.sessions.join('＋') + ' 小時，每場之間存檔→重開→讀檔）' : (v.hours || 25) + ' 小時') + '、每組 ' + (sc.runs || 1) + ' 個種子（從 ' + (sc.seed || 1) + ' 開始）');
    L.push('- 觀眾分組：' + g.map((x) => x.name + ' ' + Math.round(x.share * 100) + '%（' + (x.talkEvery ? '每 ' + Math.round(x.talkEvery[0] / 60) + ' 分講話、' : '') + '每 ' + Math.round(x.actEvery[0] / 60) + (x.actEvery[1] !== x.actEvery[0] ? '～' + Math.round(x.actEvery[1] / 60) : '') + ' 分做決定）').join('、'));
    if (v.audience && v.audience.online) L.push('- 在線人數曲線：' + v.audience.online.map(([h, n]) => h + 'h ' + n + ' 人').join(' → '));
    L.push('- 假觀眾只能打字（!加入、!買…），走遊戲真正的指令解析與冷卻\n');
    L.push(describe(buildBehaviors(v.behaviors, v.extraBehaviors)));
  } else if (t === 'fight') {
    if (v.from && v.from.season) L.push('- 起點：先跑整局（' + (v.from.season.viewers || 10) + ' 人），在「' + v.from.at + '」那一刻存下真實狀態，從那裡分身開打；每個起點打 ' + (v.repsPerStart || 1) + ' 場');
    else L.push('- 起點：手動設定 `' + JSON.stringify(v.setup || {}) + '`');
    L.push('- 頭目戰：`' + JSON.stringify(v.fight || {}) + '`');
    if (sc.reps) L.push('- 場數：至少 ' + (sc.reps.min || 0) + ' 場，勝率 95% 區間半寬 ≤ ' + Math.round((sc.reps.ci || 0.1) * 100) + '% 就停，最多 ' + (sc.reps.max || '-') + ' 場');
  } else if (t === 'party') {
    L.push('- 組隊：`' + JSON.stringify(v.party || {}) + '`（固定等級、穿滿當級裝、不升級、不出事件）');
  }
  const patches = Object.assign({}, sc.patches);
  if (Object.keys(patches).length) L.push('- 這次暫時改的數值：' + Object.entries(patches).map(([k, x]) => '`' + k + '` = ' + JSON.stringify(x)).join('、'));
  if (sc.patch) L.push('- 另外用函式改了遊戲狀態（見劇本檔）');
  return L.join('\n') + '\n';
}

function write(outDir, name, md, raw) {
  fs.mkdirSync(outDir, { recursive: true });
  const base = path.join(outDir, name);
  fs.writeFileSync(base + '.md', md);
  if (raw) fs.writeFileSync(base + '.json', JSON.stringify(raw));
  let docx = null;
  try { execFileSync('pandoc', [base + '.md', '-o', base + '.docx'], { stdio: 'ignore' }); docx = base + '.docx'; } catch (e) { /* 沒有 pandoc 就只出 .md */ }
  return { md: base + '.md', docx };
}

module.exports = { build, write, summarize, fightStats, fmt };
