// 泥村物語 原型：匿名讀取 Twitch 聊天室（只讀不寫、不用登入）
window.NV = window.NV || {};

NV.Chat = class {
  constructor(channel, onMessage, onStatus) {
    this.channel = (channel || '').toLowerCase().replace(/^#/, '');
    this.onMessage = onMessage;
    this.onStatus = onStatus || (() => {});
    this.retry = 0;
    if (this.channel) this.connect();
  }

  connect() {
    const ws = new WebSocket('wss://irc-ws.chat.twitch.tv:443');
    this.ws = ws;
    ws.onopen = () => {
      this.retry = 0;
      ws.send('CAP REQ :twitch.tv/tags twitch.tv/commands');
      ws.send('PASS SCHMOOPIIE');
      ws.send('NICK justinfan' + Math.floor(10000 + Math.random() * 80000));
      ws.send('JOIN #' + this.channel);
      this.onStatus('已連上 #' + this.channel);
    };
    ws.onmessage = (ev) => {
      for (const line of String(ev.data).split('\r\n')) {
        if (!line) continue;
        if (line.startsWith('PING')) { ws.send('PONG :tmi.twitch.tv'); continue; }
        const msg = NV.Chat.parse(line);
        if (msg) this.onMessage(msg);
      }
    };
    ws.onclose = () => {
      this.onStatus('聊天室斷線，重新連線中…');
      const wait = Math.min(30000, 1000 * Math.pow(2, this.retry++));
      setTimeout(() => this.connect(), wait);
    };
    ws.onerror = () => ws.close();
  }

  // 解析 PRIVMSG：回傳 { userId, login, name, text, isBroadcaster, isMod }
  static parse(line) {
    let tags = {};
    let rest = line;
    if (rest[0] === '@') {
      const sp = rest.indexOf(' ');
      for (const kv of rest.slice(1, sp).split(';')) {
        const i = kv.indexOf('=');
        tags[kv.slice(0, i)] = kv.slice(i + 1);
      }
      rest = rest.slice(sp + 1);
    }
    const m = rest.match(/^:([^!]+)![^ ]+ PRIVMSG #[^ ]+ :(.*)$/);
    if (!m) return null;
    const badges = tags.badges || '';
    const name = (tags['display-name'] || m[1]).replace(/\\s/g, ' ');
    return {
      userId: tags['user-id'] || m[1],
      login: m[1],
      name: name || m[1],
      text: m[2],
      isBroadcaster: badges.includes('broadcaster/'),
      isMod: tags.mod === '1' || badges.includes('broadcaster/'),
    };
  }
};
