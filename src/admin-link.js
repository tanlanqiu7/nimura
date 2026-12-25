// 泥村物語 原型：主播後台和遊戲之間的連線（遊戲頁、後台頁共用）
// 兩條路同時走，收到的訊息用編號去重複：
//   1. BroadcastChannel：遊戲和後台開在同一個瀏覽器時（例如都在 Chrome）
//   2. OBS WebSocket（OBS 28 以後內建）：遊戲在 OBS 瀏覽器來源、後台在 Chrome 時，借 OBS 轉送
//      要在 OBS「工具 → WebSocket 伺服器設定」打開，兩邊填同一組密碼
window.NV = window.NV || {};

NV.AdminLink = class {
  constructor(onMsg, onStatus) {
    this.onMsg = onMsg;
    this.onStatus = onStatus || (() => {});
    this.seen = new Set();
    this.seenList = [];
    this.obsState = '未設定';
    try {
      this.bc = new BroadcastChannel('nimura_admin');
      this.bc.onmessage = (e) => this.receive(e.data);
    } catch (e) { this.bc = null; }
  }

  receive(m) {
    if (!m || !m.mid || this.seen.has(m.mid)) return;
    this.seen.add(m.mid); this.seenList.push(m.mid);
    if (this.seenList.length > 200) this.seen.delete(this.seenList.shift());
    this.onMsg(m);
  }

  send(m) {
    m.mid = Math.random().toString(36).slice(2) + Date.now().toString(36);
    this.seen.add(m.mid); this.seenList.push(m.mid);
    if (this.bc) this.bc.postMessage(m);
    if (this.ws && this.ws.readyState === 1 && this.obsReady) {
      this.ws.send(JSON.stringify({ op: 6, d: { requestType: 'BroadcastCustomEvent', requestId: m.mid, requestData: { eventData: { nimura: m } } } }));
    }
  }

  // ---------- OBS WebSocket v5 ----------
  connectObs(password, port) {
    this.obsPass = password;
    this.obsPort = port || 4455;
    if (this.ws) { this.ws.onclose = null; this.ws.close(); }
    if (password === null || password === undefined) { this.setObs('未設定'); return; }
    this.openObs();
  }

  setObs(t) { this.obsState = t; this.onStatus(t); }

  openObs() {
    let ws;
    try { ws = new WebSocket('ws://127.0.0.1:' + this.obsPort); } catch (e) { this.setObs('連不上 OBS'); return; }
    this.ws = ws;
    this.obsReady = false;
    this.setObs('連線中…');
    ws.onmessage = async (ev) => {
      let msg;
      try { msg = JSON.parse(ev.data); } catch (e) { return; }
      if (msg.op === 0) {   // Hello
        const d = { rpcVersion: 1, eventSubscriptions: 1 };   // 1＝General，CustomEvent 在這裡面
        if (msg.d.authentication) {
          if (!this.obsPass) { this.setObs('OBS 要密碼'); return; }
          d.authentication = await NV.AdminLink.auth(this.obsPass, msg.d.authentication.salt, msg.d.authentication.challenge);
        }
        ws.send(JSON.stringify({ op: 1, d }));
      } else if (msg.op === 2) {   // Identified
        this.obsReady = true;
        this.setObs('已連上 OBS');
      } else if (msg.op === 5 && msg.d.eventType === 'CustomEvent') {
        const m = msg.d.eventData && msg.d.eventData.nimura;
        if (m) this.receive(m);
      }
    };
    ws.onclose = (ev) => {
      this.obsReady = false;
      this.setObs(ev.code === 4009 ? 'OBS 密碼錯誤' : '連不上 OBS（重試中）');
      if (ev.code !== 4009) setTimeout(() => { if (this.ws === ws) this.openObs(); }, 5000);
    };
  }

  static async auth(pass, salt, challenge) {
    const sha = async (s) => {
      const h = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
      return btoa(String.fromCharCode(...new Uint8Array(h)));
    };
    return sha((await sha(pass + salt)) + challenge);
  }
};
