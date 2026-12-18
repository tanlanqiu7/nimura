// 多核心平行跑：每個核心一個子行程。CPU 數由 os.cpus() 決定，也可以用 --jobs 指定。
const { fork } = require('child_process');
const os = require('os');
const path = require('path');

class Pool {
  constructor(n) {
    this.n = Math.max(1, n || os.cpus().length);
    this.workers = []; this.queue = []; this.waiting = new Map(); this.idle = []; this.nextId = 1;
    for (let i = 0; i < this.n; i++) this.spawn();
  }
  spawn() {
    const w = fork(path.join(__dirname, 'worker.js'), [], { stdio: ['ignore', 'inherit', 'inherit', 'ipc'] });
    w.on('message', (m) => { const cb = this.waiting.get(m.id); this.waiting.delete(m.id); w.busy = null; this.idle.push(w); cb.resolve(m.res); this.pump(); });
    w.on('exit', (code) => {
      if (this.closing) return;
      if (w.busy) { const cb = this.waiting.get(w.busy); this.waiting.delete(w.busy); cb.resolve({ error: '子行程結束（代碼 ' + code + '）' }); }
      this.workers = this.workers.filter((x) => x !== w); this.idle = this.idle.filter((x) => x !== w); this.spawn(); this.pump();
    });
    this.workers.push(w); this.idle.push(w);
  }
  run(task) { return new Promise((resolve) => { const id = this.nextId++; this.queue.push({ id, task, resolve }); this.pump(); }); }
  pump() {
    while (this.idle.length && this.queue.length) {
      const w = this.idle.shift(), { id, task, resolve } = this.queue.shift();
      w.busy = id; this.waiting.set(id, { resolve });
      w.send(Object.assign({ id }, task));
    }
  }
  close() { this.closing = true; for (const w of this.workers) w.kill(); }
}
module.exports = { Pool };
