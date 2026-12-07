// 泥村物語 原型：啟動
window.NV = window.NV || {};

(function () {
  const q = new URLSearchParams(location.search);
  NV.params = {
    channel: q.get('channel') || NV.CONFIG.channel,
    test: q.has('test'),
    speed: Math.max(0.05, parseFloat(q.get('speed') || '1')) * NV.CONFIG.gameSpeed,
    bots: parseInt(q.get('bots') || '0', 10),
    load: q.get('load'),      // ?load=1 讀 !存檔 的存檔；?load=auto 讀自動存檔
  };

  new Phaser.Game({
    type: Phaser.AUTO,
    parent: 'game',
    width: NV.CONFIG.width,
    height: NV.CONFIG.height,
    backgroundColor: '#5a4632',
    scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
    scene: [NV.MainScene],
  });

  // 測試面板：?test 時顯示，可模擬聊天室輸入
  if (NV.params.test) {
    const panel = document.getElementById('test');
    panel.style.display = 'flex';
    const name = document.getElementById('tname');
    const input = document.getElementById('tcmd');
    const send = () => {
      const n = name.value.trim() || '泥球';
      NV.scene.onChat({ userId: 'test_' + n, login: n, name: n, text: input.value, isMod: n === '泥球', isBroadcaster: n === '泥球' });
      input.value = '';
    };
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter') send(); });
    document.getElementById('tsend').onclick = send;
    document.getElementById('tbots').onclick = () => NV.scene.addBots(10);
  }
})();
