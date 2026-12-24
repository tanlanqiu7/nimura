// 無瀏覽器的遊戲世界：在 Node 的 vm 裡直接載入 src/ 的遊戲原始碼，畫面相關的 Phaser 物件全部換成空殼。
// 跑的是真正的遊戲邏輯（同一份檔案），只是不畫圖。index.html 裡新增的 <script src="src/..."> 會自動載入。
const vm = require('vm');
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const { makeRng } = require('./rng');

const ROOT = path.resolve(__dirname, '../../..');
const STEP_MS = 100;          // 每步 100ms（和瀏覽器版一樣，Phaser 每幀最多 0.1 秒）
const REFRESH_MS = 2000;      // scene.refreshStats 每 2 秒一次（遊戲裡用 time.addEvent 排的）

// ---------- 讀原始碼（可以指定 git 版本，用來比較改前改後） ----------
const srcCache = new Map();
function readSource(file, ref) {
  const key = (ref || '') + ':' + file;
  if (srcCache.has(key)) return srcCache.get(key);
  const txt = ref ? execFileSync('git', ['show', ref + ':' + file], { cwd: ROOT, maxBuffer: 64 << 20 }).toString()
    : fs.readFileSync(path.join(ROOT, file), 'utf8');
  srcCache.set(key, txt);
  return txt;
}
function gameFiles(ref) {
  const html = readSource('index.html', ref);
  // lib/ 裡的遊戲自製函式庫也要載（例如 sprite-phaser.js），只跳過 Phaser 本體和啟動檔
  return [...html.matchAll(/<script\s+src="((?:src|lib)\/[^"]+)"/g)].map((m) => m[1]).filter((f) => !/(main|phaser\.min)\.js$/.test(f));
}
const compiled = new Map();
function scriptFor(file, ref) {
  const key = (ref || '') + ':' + file;
  if (!compiled.has(key)) compiled.set(key, new vm.Script(readSource(file, ref), { filename: (ref ? ref + ':' : '') + file }));
  return compiled.get(key);
}

// ---------- 畫面空殼：任何屬性、任何呼叫都回傳自己；轉成數字是 0 ----------
const STUBS = new WeakSet();
function makeStub() {
  const fn = function () {};
  const p = new Proxy(fn, {
    get(t, k) {
      if (k === Symbol.toPrimitive) return () => 0;
      if (k === Symbol.iterator) return function* () {};
      if (k === 'then' || k === 'toJSON') return undefined;
      if (k === 'length') return 0;
      return p;
    },
    apply() { return p; },
    construct() { return p; },
    set() { return true; },
    has() { return true; },
  });
  STUBS.add(p);
  return p;
}
const STUB = makeStub();

// ---------- 深拷貝整個遊戲狀態（「分身」：從同一刻分出好幾條平行世界） ----------
function tagOf(v) { return Object.prototype.toString.call(v); }
function cloneGraph(root) {
  const memo = new Map();
  const c = (v) => {
    if (v === null || typeof v !== 'object') return v;       // 函式、數字、字串照用
    if (STUBS.has(v)) return v;
    const hit = memo.get(v); if (hit) return hit;
    const tag = tagOf(v);
    let out;
    if (Array.isArray(v)) {
      out = []; memo.set(v, out);
      for (let i = 0; i < v.length; i++) out[i] = c(v[i]);
      return out;
    }
    if (tag === '[object Map]') { out = new (v.constructor)(); memo.set(v, out); for (const [k, x] of v) out.set(c(k), c(x)); return out; }
    if (tag === '[object Set]') { out = new (v.constructor)(); memo.set(v, out); for (const x of v) out.add(c(x)); return out; }
    if (tag === '[object Date]') { out = new (v.constructor)(v.getTime()); memo.set(v, out); return out; }
    out = Object.create(Object.getPrototypeOf(v)); memo.set(v, out);
    for (const k of Reflect.ownKeys(v)) {
      const d = Object.getOwnPropertyDescriptor(v, k);
      if ('value' in d) d.value = c(d.value);
      Object.defineProperty(out, k, d);
    }
    return out;
  };
  return c(root);
}

// ---------- 路徑小工具：'CONFIG.lateExpMul'、'BOSSES.0.hpMul'（都從 NV 開始） ----------
function getPath(obj, p) { return p.split('.').reduce((o, k) => (o == null ? o : o[k]), obj); }
function setPath(obj, p, v) {
  const ks = p.split('.'); const last = ks.pop();
  const o = ks.reduce((a, k) => { if (a[k] == null) throw new Error('找不到 ' + p); return a[k]; }, obj);
  if (!(last in o)) throw new Error('找不到 ' + p + '（遊戲裡沒有這個數值，可能改名了）');
  if (v && typeof v === 'object' && !Array.isArray(v) && o[last] && typeof o[last] === 'object' && !Array.isArray(o[last])) Object.assign(o[last], v);
  else o[last] = v;
}

// ---------- 建立 vm 環境 ----------
function makeContext(ref) {
  const store = new Map();
  const ctx = {
    console,
    localStorage: { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) },
    WebSocket: class { send() {} close() {} },
    location: { search: '', protocol: 'file:' },
    document: STUB,
  };
  ctx.window = ctx;
  vm.createContext(ctx);
  // 換掉 Math.random：用目前世界的種子亂數
  const ctxMath = vm.runInContext('Math', ctx);
  const M = Object.create(ctxMath);
  M.random = () => ctx.__world.rng();
  ctx.Math = M;
  class Scene { constructor() { for (const k of ['add', 'tweens', 'cameras', 'input', 'sys', 'make', 'children', 'scale', 'game', 'anims', 'textures', 'load', 'sound', 'physics', 'lights', 'plugins', 'registry', 'data']) this[k] = STUB;
    // 沒有畫面：圖片一律當作沒載到，遊戲會改用色塊占位圖（不跑動畫邏輯）
    this.textures = { exists: () => false }; this.cache = { json: { exists: () => false } }; } }
  ctx.Phaser = new Proxy({ Scene }, { get: (t, k) => (k in t ? t[k] : STUB) });
  ctx.__store = store;
  ctx.__hooked = new Set();
  return ctx;
}

class World {
  // opts: seed、ref（git 版本，不給＝目前工作目錄）、patches（{ 'CONFIG.x': v }）、patch（(NV, world) => {}）、speed
  constructor(opts = {}) {
    this.opts = opts;
    this.seed = opts.seed ?? 1;
    this.rng = makeRng(this.seed);
    this.hooks = {};
    this.warnings = [];
    this.t = 0;
    if (opts._fork) return;              // fork() 自己填
    const ctx = this.ctx = makeContext(opts.ref);
    ctx.__world = this;
    for (const f of gameFiles(opts.ref)) scriptFor(f, opts.ref).runInContext(ctx);
    this.nv = ctx.NV;
    const NV = this.nv;
    NV.params = { channel: '', test: !!opts.test, speed: (opts.speed || 1) * NV.CONFIG.gameSpeed, bots: 0, load: null };
    applyPatches(this, opts.patches, opts.patch);
    const s = new NV.MainScene();
    s.time = {
      get now() { return ctx.NV.scene ? ctx.NV.scene.rt * 1000 : 0; },
      addEvent: () => STUB, delayedCall: () => STUB, removeAllEvents() {}, removeEvent() {},
    };
    s.create();
    if (opts.afterCreate) opts.afterCreate(NV, this);
  }

  enter() { this.ctx.NV = this.nv; this.ctx.__world = this; return this; }
  get NV() { return this.nv; }
  get s() { return this.nv.scene; }
  get C() { return this.nv.CONFIG; }
  get U() { return this.nv.util; }
  get rt() { return this.nv.scene.rt; }
  get hours() { return this.nv.scene.rt / 3600; }
  get H() { return (this.baseHours || 0) + this.nv.scene.rt / 3600; }   // 跨場連續的小時數
  get slimes() { return [...this.nv.scene.slimes.values()]; }

  // 往前跑 ms 毫秒（真實時間）。每 1 秒呼叫 onSecond(world)
  run(ms, onSecond) {
    this.enter();
    const s = this.nv.scene, end = this.t + ms;
    while (this.t < end) {
      s.update(this.t, STEP_MS);
      this.t += STEP_MS;
      if (this.t % REFRESH_MS === 0) s.refreshStats();
      if (onSecond && this.t % 1000 === 0) { onSecond(this); this.enter(); }
    }
  }
  runUntil(pred, maxMs, onSecond) {
    const end = this.t + maxMs;
    while (this.t < end && !pred(this)) this.run(1000, onSecond);
    return pred(this);
  }

  // 聊天室訊息（走遊戲真正的指令解析與冷卻）
  chat(id, name, text, flags = {}) {
    this.enter();
    this.nv.scene.onChat({ userId: id, login: id, name: name || id, text, isMod: !!flags.mod, isBroadcaster: !!flags.broadcaster });
  }
  streamer(text) { this.chat('__streamer', '泥球', text, { broadcaster: true }); }

  // 掛勾：wrap('Slime.takeDamage', (next, self, args) => { ...; const r = next(); ...; return r; })
  // 名稱第一段是 NV 底下的類別或物件（'scene' 等於 MainScene）。找不到會記警告，不會默默失效。
  wrap(name, fn) {
    const ctx = this.ctx, NV = this.nv;
    const [head, method] = name.split('.');
    const key = head === 'scene' ? 'MainScene' : head;
    const owner = NV[key];
    const target = typeof owner === 'function' ? owner.prototype : owner;
    if (!target || typeof target[method] !== 'function') { this.warnings.push('掛勾失效：找不到 ' + name + '（遊戲可能改名或拿掉了）'); return false; }
    const id = key + '.' + method;
    if (!ctx.__hooked.has(id + '@' + (typeof owner === 'function' ? 'proto' : 'obj'))) {
      ctx.__hooked.add(id + '@' + (typeof owner === 'function' ? 'proto' : 'obj'));
      const orig = target[method];
      target[method] = function (...args) {
        const w = ctx.__world, chain = w && w.hooks[id];
        if (!chain || !chain.length) return orig.apply(this, args);
        const self = this;
        const call = (k) => (k < 0 ? orig.apply(self, args) : chain[k]((...a) => { if (a.length) args = a; return call(k - 1); }, self, args));
        return call(chain.length - 1);
      };
    }
    (this.hooks[id] = this.hooks[id] || []).push(fn);
    return true;
  }

  // 分身：從現在這一刻複製出一個獨立世界（共用同一份程式碼，狀態完全分開）
  fork(seed) {
    this.enter();
    const w = new World({ ...this.opts, seed, _fork: true });
    w.ctx = this.ctx;
    w.nv = cloneGraph(this.nv);
    w.t = this.t;
    w.baseHours = this.baseHours;
    w.hooks = {};
    return w;
  }

  // 存檔／讀檔：走遊戲自己的 !存檔、!讀檔（永久版、跨場接續用）
  save() {
    this.enter();
    this.nv.scene.saveGame(true);
    return this.ctx.__store.get(this.nv.CONFIG.saveKey);
  }
  load(data) {
    this.enter();
    this.ctx.__store.set(this.nv.CONFIG.saveKey, data);
    this.nv.scene.loadGame(true);
  }

  get(p) { return getPath(this.nv, p); }
  set(p, v) { setPath(this.nv, p, v); }
}

function applyPatches(w, patches, fn) {
  for (const [p, v] of Object.entries(patches || {})) setPath(w.nv, p, v);
  if (fn) fn(w.nv, w);
}

// 列出遊戲目前所有聊天指令（從原始碼的 case '!xxx' 抓），用來提醒「哪些指令模擬沒用到」
function gameCommands(ref) {
  const cmds = new Set();
  for (const f of gameFiles(ref)) {
    const src = readSource(f, ref);
    const m = /onChat\s*\(m\)\s*\{([\s\S]*?)\n  \}\n/.exec(src);
    if (!m) continue;
    const body = m[1];
    const userPart = body.split(/if\s*\(!m\.isBroadcaster\)\s*return;\s*\/\//)[0];
    for (const line of userPart.split('\n')) {
      const cs = [...line.matchAll(/case '(![^']+)'/g)].map((x) => x[1]);
      if (cs.length) cmds.add(cs[0]);
    }
  }
  return [...cmds];
}

module.exports = { World, ROOT, STEP_MS, cloneGraph, getPath, setPath, gameCommands, gameFiles };
