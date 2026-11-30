// Conexão WebSocket com reconexão automática.
// O site pode estar no mesmo servidor do jogo (Render) ou separado (GitHub Pages): nesse caso,
// config.js diz onde está o servidor. ?servidor=https://... na URL também funciona (para testes).

function serverBase() {
  const fromUrl = new URLSearchParams(location.search).get('servidor');
  if (fromUrl) { try { sessionStorage.setItem('roda-servidor', fromUrl); } catch { /* */ } }
  let saved = null;
  try { saved = sessionStorage.getItem('roda-servidor'); } catch { /* */ }
  const base = fromUrl || saved || window.RODA_CONFIG?.servidor || '';
  return (base || location.origin).replace(/\/+$/, '');
}

export const SERVER = serverBase();
export const sameOrigin = SERVER === location.origin;
export const apiUrl = (path) => SERVER + path;

export function createNet({ onMessage, onOpen, onStatus }) {
  let ws = null;
  let tries = 0;
  let closedByUs = false;
  let pingTimer = null;
  const queue = [];

  function status(s) { onStatus?.(s, tries); }

  function connect() {
    status(tries === 0 ? 'conectando' : 'reconectando');
    // acorda o servidor gratuito do Render (o WebSocket sozinho às vezes não acorda)
    if (!sameOrigin && tries % 3 === 0) fetch(apiUrl('/api/saude'), { mode: 'cors' }).catch(() => {});
    ws = new WebSocket(SERVER.replace(/^http/, 'ws') + '/ws');
    ws.onopen = () => {
      tries = 0;
      status('online');
      onOpen?.();
      while (queue.length) ws.send(queue.shift());
      clearInterval(pingTimer);
      pingTimer = setInterval(() => send({ t: 'ping' }), 20_000);
    };
    ws.onmessage = (ev) => {
      let m;
      try { m = JSON.parse(ev.data); } catch { return; }
      onMessage(m);
    };
    ws.onclose = () => {
      clearInterval(pingTimer);
      if (closedByUs) return;
      tries++;
      status(tries > 3 ? 'acordando' : 'reconectando');
      setTimeout(connect, Math.min(8000, 600 * 2 ** Math.min(tries, 4)));
    };
    ws.onerror = () => {};
  }

  function send(msg) {
    const data = JSON.stringify(msg);
    if (ws?.readyState === 1) ws.send(data);
    else if (msg.t !== 'ping') queue.push(data);
  }

  // celular que volta do bloqueio de tela: reconecta na hora
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && ws && ws.readyState > 1 && !closedByUs) { tries = 0; connect(); }
  });

  connect();
  return {
    send,
    close() { closedByUs = true; ws?.close(); },
    get online() { return ws?.readyState === 1; },
  };
}
