// WebSocket 연결 (끊기면 2초 후 재접속, 10초마다 'ping' — 서버는 깨어나지 않고 자동 응답)
export function connect(onMsg, onStatus) {
  const url = (location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/ws';
  let ws, queue = [], stopped = false, ping;
  function open() {
    ws = new WebSocket(url);
    ws.onopen = () => {
      onStatus('open');
      queue.forEach((s) => ws.send(s));
      queue = [];
      clearInterval(ping);
      ping = setInterval(() => ws.readyState === 1 && ws.send('ping'), 10000);
    };
    ws.onmessage = (e) => {
      if (e.data === 'pong') return;
      try { onMsg(JSON.parse(e.data)); } catch (err) { console.error(err); }
    };
    ws.onclose = (e) => {
      clearInterval(ping);
      if (stopped || e.code >= 4000) return; // 4000번대: 서버가 일부러 끊음 (중복 접속/개발자 도구/만원)
      onStatus('closed', e.code);
      setTimeout(open, 2000);
    };
  }
  open();
  return {
    send(o) { const s = JSON.stringify(o); if (ws.readyState === 1) ws.send(s); else if (queue.length < 20) queue.push(s); },
    stop() { stopped = true; try { ws.close(); } catch {} },
  };
}
