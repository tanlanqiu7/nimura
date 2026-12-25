// 泥村物語 原型：主播後台畫面（admin.html）。資料全部來自遊戲頁（admin-bridge.js），這裡只顯示和送出動作
(() => {
  const COLS = [
    ['name', '名字'], ['job', '職業'], ['level', '等級'], ['gold', '金幣'], ['hp', 'HP'], ['state', '狀態'],
    ['zone', '區'], ['equip', '裝備'], ['mood', '心情'], ['food', '飽足'], ['kills', '擊殺'], ['bossDmg', '頭目傷害'], ['idle', '沒講話'],
  ];
  const PASS_KEY = 'nimura_admin_obs';
  let snap = null, lastSnap = 0, tab = 'players', sel = null, formFor = null, sortKey = 'level', sortDir = -1, filter = '', armed = {};
  const $ = (id) => document.getElementById(id);
  const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const num = (n) => (n >= 10000 ? (n / 10000).toFixed(1) + '萬' : String(Math.round(n)));
  const mins = (sec) => (sec < 60 ? sec + ' 秒' : Math.floor(sec / 60) + ' 分');

  // ---------- 連線 ----------
  const link = new NV.AdminLink(onMsg, () => { if (tab === 'setup') renderSetup(); });
  const saved = JSON.parse(localStorage.getItem(PASS_KEY) || 'null');
  if (saved && saved.on) link.connectObs(saved.pass, saved.port);
  setInterval(() => link.send({ type: 'ping' }), 2000);
  link.send({ type: 'ping' });
  setInterval(() => {
    const ok = Date.now() - lastSnap < 4000;
    $('conn').className = ok ? 'ok' : 'bad';
    $('conn').textContent = ok ? '● 已連上遊戲' : '未連上遊戲';
    if (!ok && !snap && tab !== 'setup' && !$('cover')) render();
  }, 1000);

  function onMsg(m) {
    if (m.type === 'snap') {
      const first = !snap;
      snap = m.snap; lastSnap = Date.now();
      if (first || $('cover')) render(); else refresh();
    } else if (m.type === 'done' && m.msg) say(m.msg);
  }

  function say(t) { $('msg').textContent = t; clearTimeout(say.t); say.t = setTimeout(() => ($('msg').textContent = ''), 4000); }
  function send(act, args, id) { link.send({ type: 'act', act, id: id === undefined ? sel : id, args: args || {} }); }

  // ---------- 畫面 ----------
  function render() {
    document.querySelectorAll('header [data-tab]').forEach((b) => b.classList.toggle('on', b.dataset.tab === tab));
    const body = $('body');
    if (tab === 'setup') return renderSetup();
    if (!snap) {
      body.innerHTML = `<div class="card" id="cover"><h3>還沒連上遊戲</h3>
        遊戲頁要開著，而且要開在同一個瀏覽器，或是兩邊都連上 OBS WebSocket。<br>到「連線設定」看步驟。</div>`;
      return;
    }
    formFor = null;
    if (tab === 'players') {
      body.innerHTML = `<div class="split"><div class="tablewrap">
        <div class="line"><input id="filter" placeholder="搜尋名字" value="${esc(filter)}"><span class="dim" id="count"></span><span style="flex:1"></span>
        <button data-act="allRevive">全部復活</button><button data-act="allHeal">全部補滿</button>
        <input type="number" id="allGold" placeholder="金幣"><button data-act="allGold">全體發金幣</button></div>
        <table><thead><tr>${COLS.map(([k, n]) => `<th data-sort="${k}">${n}${sortKey === k ? (sortDir < 0 ? '▼' : '▲') : ''}</th>`).join('')}</tr></thead><tbody id="rows"></tbody></table>
        </div><div id="detail"></div></div>`;
    } else if (tab === 'village') body.innerHTML = '<div id="village"></div>';
    else renderOps(body);
    refresh();
  }

  function refresh() {
    if (tab === 'players') { renderTable(); renderDetail(); }
    else if (tab === 'village') renderVillage();
    else if (tab === 'ops') { const b = $('bans'); if (b) b.innerHTML = bansHtml(); }
  }

  function val(x, k) {
    switch (k) {
      case 'job': return x.jobName;
      case 'level': return x.level + x.exp / x.expNeed;
      case 'hp': return x.alive ? x.hp / x.maxHp : -1;
      case 'equip': return x.equip.reduce((a, b) => a + b, 0);
      default: return x[k];
    }
  }

  function stateText(x) {
    const t = x.state + (x.train ? '（訓練模式）' : '') + (x.sulk ? '😤' : '');
    return x.alive ? t : '<span class="ghost">' + t + '</span>';
  }

  function cell(x, k) {
    switch (k) {
      case 'name': return esc(x.name);
      case 'job': return x.jobIcon + x.jobName;
      case 'level': return 'Lv' + x.level + ' <span class="dim">' + Math.floor(x.exp / x.expNeed * 100) + '%</span>';
      case 'gold': return num(x.gold);
      case 'hp': return x.alive ? Math.round(x.hp / x.maxHp * 100) + '%' : '<span class="ghost">👻</span>';
      case 'state': return stateText(x);
      case 'zone': return x.zoneName;
      case 'equip': return x.equip.join('/');
      case 'kills': case 'bossDmg': return num(x[k]);
      case 'idle': return mins(x.idle);
      default: return x[k];
    }
  }

  function renderTable() {
    const tb = $('rows');
    if (!tb) return;
    let list = snap.slimes.slice();
    if (filter) list = list.filter((x) => x.name.toLowerCase().includes(filter.toLowerCase()));
    list.sort((a, b) => { const x = val(a, sortKey), y = val(b, sortKey); return (x < y ? -1 : x > y ? 1 : 0) * sortDir; });
    tb.innerHTML = list.map((x) => `<tr class="row${x.id === sel ? ' sel' : ''}" data-id="${esc(x.id)}">${COLS.map(([k]) => '<td>' + cell(x, k) + '</td>').join('')}</tr>`).join('');
    $('count').textContent = list.length + ' / ' + snap.slimes.length + ' 隻';
  }

  const cur = () => sel && snap.slimes.find((x) => x.id === sel);
  const opts = (arr, v, l, pick) => arr.map((o) => `<option value="${esc(o[v])}"${pick && pick(o) ? ' selected' : ''}${o.open === false ? ' disabled' : ''}>${esc(l(o))}</option>`).join('');

  // 詳細欄：即時資訊每秒更新；編輯欄只在換人時重畫，避免打字到一半被蓋掉
  function renderDetail() {
    const box = $('detail');
    if (!box) return;
    const x = cur();
    if (!x) { if (formFor !== 'none') { box.innerHTML = '<div class="card dim">點左邊一隻薯來姆看詳細、做管理</div>'; formFor = 'none'; } return; }
    if (formFor !== x.id) {
      const L = snap.lists;
      box.innerHTML = `<div class="card"><h3>${esc(x.name)}</h3><div id="live"></div></div>
      <div class="card"><h3>修改</h3><div class="grid">
        <span>等級</span><span class="line"><input type="number" id="aLv" value="${x.level}"><button data-act="setLv" data-in="aLv">設定</button><span class="dim">（經驗歸零）</span></span>
        <span>經驗</span><span class="line"><input type="number" id="aExp" placeholder="加多少"><button data-act="addExp" data-in="aExp">加經驗</button></span>
        <span>金幣</span><span class="line"><input type="number" id="aGold" value="${x.gold}"><button data-act="setGold" data-in="aGold">設定</button></span>
        <span>心情</span><span class="line"><input type="number" id="aMood" value="${x.mood}"><button data-act="setMood" data-in="aMood">設定</button></span>
        <span>飽足</span><span class="line"><input type="number" id="aFood" value="${x.food}"><button data-act="setFood" data-in="aFood">設定</button></span>
        <span>職業</span><span class="line"><select id="aJob">${opts(L.jobs, 'k', (o) => o.name, (o) => o.k === x.job)}</select><button data-act="setJob" data-in="aJob">改職業</button></span>
        <span>位置</span><span class="line"><select id="aZone">${opts(L.zones, 'id', (o) => o.name + (o.open ? '' : '（未開）'), (o) => o.id === x.zone)}</select><button data-act="hunt" data-in="aZone">去打怪</button><button data-act="train">去訓練</button></span>
        <span>天賦</span><span class="line"><select id="aTal">${opts(L.talents, 'k', (o) => o.name)}</select><button data-act="addTal" data-in="aTal">給</button></span>
        <span>寶物</span><span class="line"><select id="aTre">${opts(L.treasures, 'id', (o) => o.id + '. ' + o.name)}</select><button data-act="addTre" data-in="aTre">給（有了就 +1）</button></span>
        <span>造型</span><span class="line"><select id="aSkin">${opts(L.skins, 'i', (o) => (o.i + 1) + '. ' + o.name)}</select><button data-act="giveSkin" data-in="aSkin">送造型並換上</button></span>
      </div></div>
      <div class="card"><h3>處置</h3><div class="line">
        <button data-act="revive">復活／補滿 HP</button>
        <button class="warn" data-act="kick" data-confirm>踢出</button>
        <button class="warn" data-act="ban" data-confirm>踢出＋這場不能再加入</button></div>
        <div class="dim">踢出會清掉這隻薯來姆的等級、金幣、天賦、寶物；造型跨場保留，要拿走請在上面按 ✕。危險按鈕要連按兩次。</div></div>`;
      formFor = x.id;
    }
    const tal = x.talents.map((t) => `<span class="${t.neg ? 'bad' : ''}">${esc(t.name)}<i data-act="rmTal" data-v="${t.key}">✕</i></span>`).join('') || '<span class="dim">無</span>';
    const tre = x.treasures.map((t) => `<span>${t.worn ? '💎' : ''}${esc(t.name)} +${t.lv}<i data-act="rmTre" data-v="${t.id}">✕</i></span>`).join('') || '<span class="dim">無</span>';
    const sk = x.skins.map((k) => `<span>${k.cur ? '👕' : ''}${esc(k.name)}<i data-act="rmSkin" data-v="${k.i}">✕</i></span>`).join('') || '<span class="dim">無</span>';
    $('live').innerHTML = `<div class="grid">
      <span>職業</span><span>${x.jobName}　Lv${x.level}（${x.exp} / ${x.expNeed}）</span>
      <span>狀態</span><span>${stateText(x)}　${x.zoneName}${x.follow ? '　跟隨 ' + esc(x.follow) : ''}</span>
      <span>HP</span><span>${x.hp} / ${x.maxHp}${x.shield ? '　護盾 ' + x.shield : ''}</span>
      <span>能力</span><span>攻 ${x.atk}　防 ${x.def}　攻速 ${x.spd}s　閃 ${x.dodge}%　暴 ${x.crit}%</span>
      <span>金幣</span><span>${num(x.gold)}</span>
      <span>裝備</span><span>武器 ${x.equip[0]}階　衣服 ${x.equip[1]}階　帽子 ${x.equip[2]}階　鞋子 ${x.equip[3]}階</span>
      <span>需求</span><span>心情 ${x.mood}　飽足 ${x.food}　藥水 ${x.potions}${x.choco ? '　🍫' : ''}</span>
      <span>天賦</span><span class="chips">${tal}${x.ticket ? '　🎫 有天賦券' : ''}</span>
      <span>寶物</span><span class="chips">${tre}</span>
      <span>造型</span><span class="chips">${sk}　碎片 ${x.frag}　保底 ${x.pity.epic}/${x.pity.skin}</span>
      <span>成績</span><span>擊殺 ${num(x.kills)}　頭目傷害 ${num(x.bossDmg)}　捐素材 ${num(x.matGiven)}</span>
      <span>上次講話</span><span>${mins(x.idle)}前</span></div>`;
  }

  function renderVillage() {
    const box = $('village');
    if (!box) return;
    const V = snap.village;
    const vote = V.vote ? '剩 ' + V.vote.left + ' 秒<br>' + V.vote.options.map((o, i) => (i + 1) + '. ' + esc(o.name) + '　' + o.votes + ' 票').join('<br>') : '<span class="dim">沒有投票</span>';
    box.innerHTML = `<div class="split"><div style="flex:1">
      <div class="card"><h3>總覽</h3><div class="grid">
        <span>薯來姆</span><span>${V.count} 隻（中位數 Lv${V.median}）</span>
        <span>在線</span><span>${V.online} 人（1 小時平均 ${V.avgOnline}）</span>
        <span>建築花費</span><span>×${V.costMul}</span>
        <span>王之雕像</span><span>第 ${V.statueStage} 階，累計 ${num(V.statueGold)} 金</span>
        <span>開放區域</span><span>${V.zones}</span>
        <span>頭目</span><span>${esc(V.boss)}</span>
        <span>事件</span><span>${V.event ? esc(V.event) : '<span class="dim">沒有</span>'}</span>
        <span>開台時間</span><span>${mins(V.rt)}</span></div></div>
      <div class="card"><h3>建築投票</h3>${vote}</div></div>
      <div style="flex:1"><div class="card"><h3>建築</h3><table>${V.buildings.map((b) => `<tr><td>${b.name}</td><td>${b.lv} / ${b.max}</td></tr>`).join('')}</table></div>
      <div class="card"><h3>倉庫</h3><table>${V.storage.map((m) => `<tr><td>${m.name}</td><td>${num(m.n)}</td></tr>`).join('')}</table></div></div></div>`;
  }

  function bansHtml() {
    return snap.banned.length ? snap.banned.map((b) => `<span>${esc(b.name)}<i data-act="unban" data-v="${esc(b.id)}" data-noid>✕</i></span>`).join('') : '<span class="dim">沒有</span>';
  }

  function renderOps(body) {
    const L = snap.lists;
    body.innerHTML = `
      <div class="card"><h3>頭目與建築</h3>
        <div class="line"><select id="oBoss">${opts(L.bosses, 'id', (o) => o.name)}</select><button data-act="summon" data-in="oBoss" data-noid>召喚頭目</button><span class="dim">（不管冷卻）</span></div>
        <div class="line"><button data-act="veto" data-noid>否決目前投票</button><select id="oBld">${L.buildings.map((n) => `<option>${n}</option>`).join('')}</select><button data-act="designate" data-in="oBld" data-noid>指定蓋這個</button></div></div>
      <div class="card"><h3>事件</h3><div class="line"><select id="oEv">${opts(L.events, 'k', (o) => o.name)}</select><button data-act="event" data-in="oEv" data-noid>觸發</button></div></div>
      <div class="card"><h3>存檔</h3><div class="line">
        <button data-act="save" data-noid>存檔</button><button data-act="load" data-noid data-confirm>讀存檔</button><button data-act="loadAuto" data-noid data-confirm>讀自動存檔（當機救援）</button><button data-act="summary" data-noid>結算</button></div>
        <div class="dim">讀檔會把現在場上的進度換成存檔內容，要連按兩次。</div></div>
      <div class="card"><h3>這場不能加入的人</h3><div class="chips" id="bans">${bansHtml()}</div></div>
      <div class="card"><h3>重置</h3><div class="line"><button class="warn" data-act="reset" data-noid data-confirm>清空這一局，重新開始</button></div>
        <div class="dim">所有薯來姆、建築、倉庫回到開局，名人堂和造型保留。按一次變紅，3 秒內再按一次才執行。</div></div>`;
  }

  function renderSetup() {
    document.querySelectorAll('header [data-tab]').forEach((b) => b.classList.toggle('on', b.dataset.tab === tab));
    const s = JSON.parse(localStorage.getItem(PASS_KEY) || 'null') || { on: false, pass: '', port: 4455 };
    const body = $('body');
    const st = link.obsState;
    if ($('setupForm')) { $('obsState').textContent = st; return; }
    body.innerHTML = `<div class="card" id="setupForm"><h3>連線方式</h3>
      <p><b>A. 遊戲在 OBS、後台在 Chrome（透過 OBS WebSocket）</b></p>
      <ol><li>OBS 上方選單「工具 → WebSocket 伺服器設定」，勾「啟用 WebSocket 伺服器」，連接埠用 4455，設一組密碼。</li>
      <li>OBS 裡遊戲的瀏覽器來源網址後面加上 <code>&amp;obs=你的密碼</code>，例如<br><code>https://tanlanqiu7.github.io/nimura/?channel=頻道名&amp;obs=你的密碼</code></li>
      <li>下面填同一組密碼，按「連線」。上方顯示「已連上遊戲」就好了。</li></ol>
      <div class="line">密碼 <input id="sPass" type="password" value="${esc(s.pass || '')}"> 連接埠 <input id="sPort" type="number" value="${s.port || 4455}">
        <button id="sConnect">連線</button><button id="sOff">不用 OBS</button>　OBS 狀態：<span id="obsState">${st}</span></div>
      <p><b>B. 遊戲和後台開在同一個瀏覽器</b>（例如都在 Chrome）：不用設定，直接就會連上。</p>
      <p class="dim">密碼只存在這台電腦的瀏覽器裡。後台只能控制你自己電腦上的遊戲，觀眾就算打開這一頁也碰不到你的遊戲。</p></div>`;
  }

  // ---------- 按鈕 ----------
  document.addEventListener('click', (e) => {
    const t = e.target;
    if (t.dataset.tab) { tab = t.dataset.tab; return render(); }
    if (t.id === 'sConnect') { const s = { on: true, pass: $('sPass').value, port: +$('sPort').value || 4455 }; localStorage.setItem(PASS_KEY, JSON.stringify(s)); link.connectObs(s.pass, s.port); return; }
    if (t.id === 'sOff') { localStorage.setItem(PASS_KEY, JSON.stringify({ on: false })); link.connectObs(null); return; }
    if (t.dataset.sort) { if (sortKey === t.dataset.sort) sortDir = -sortDir; else { sortKey = t.dataset.sort; sortDir = sortKey === 'name' ? 1 : -1; } return render(); }
    if (t.dataset.act) {
      const a = t.dataset.act;
      if (t.dataset.confirm !== undefined) {
        if (!(armed[a] > Date.now())) { armed[a] = Date.now() + 3000; t.classList.add('armed'); say('再按一次確認'); setTimeout(() => t.classList.remove('armed'), 3000); return; }
        armed[a] = 0; t.classList.remove('armed');
      }
      if (a === 'allGold') { send(a, { v: $('allGold').value }, null); $('allGold').value = ''; return; }
      const v = t.dataset.in ? $(t.dataset.in).value : t.dataset.v;
      if (t.dataset.in === 'aExp') $('aExp').value = '';
      return send(a, { v }, t.dataset.noid !== undefined ? null : sel);
    }
    const row = t.closest('tr.row');
    if (row) { sel = row.dataset.id; renderTable(); renderDetail(); }
  });
  document.addEventListener('input', (e) => { if (e.target.id === 'filter') { filter = e.target.value.trim(); renderTable(); } });

  render();
})();
