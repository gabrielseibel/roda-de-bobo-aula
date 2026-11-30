// Servidor HTTP (site + API) e WebSocket (o jogo em tempo real), num processo só.
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize as normPath, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';
import QRCode from 'qrcode';
import { Rooms } from './rooms.js';
import { parseCustom } from './bank.js';

const PUBLIC = fileURLToPath(new URL('../public/', import.meta.url));
const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json', '.txt': 'text/plain; charset=utf-8',
};

export function createApp() {
  const rooms = new Rooms();
  const startedAt = Date.now();

  const server = createServer(async (req, res) => {
    const url = new URL(req.url, 'http://x');
    try {
      if (url.pathname.startsWith('/api/')) return await api(url, req, res);
      return await serveStatic(url.pathname, res);
    } catch (err) {
      console.error(err);
      if (!res.headersSent) res.writeHead(500, { 'content-type': 'text/plain; charset=utf-8' });
      res.end('Erro no servidor');
    }
  });

  async function api(url, req, res) {
    res.setHeader('access-control-allow-origin', '*');
    res.setHeader('cache-control', 'no-store');
    if (url.pathname === '/api/saude') {
      res.writeHead(200, { 'content-type': 'application/json' });
      return res.end(JSON.stringify({ ok: true, salas: rooms.map.size, desde: startedAt }));
    }
    if (url.pathname === '/api/qr') {
      const d = (url.searchParams.get('d') || '').slice(0, 500);
      const svg = await QRCode.toString(d || ' ', { type: 'svg', margin: 1, errorCorrectionLevel: 'M', color: { dark: '#0b1026', light: '#ffffff' } });
      res.writeHead(200, { 'content-type': 'image/svg+xml', 'cache-control': 'public, max-age=86400' });
      return res.end(svg);
    }
    if (url.pathname === '/api/sala') {
      const room = rooms.get(url.searchParams.get('c'));
      res.writeHead(200, { 'content-type': 'application/json' });
      return res.end(JSON.stringify(room ? { existe: true, travada: room.settings.travada, fase: room.phase } : { existe: false }));
    }
    res.writeHead(404, { 'content-type': 'application/json' });
    res.end('{"erro":"não encontrado"}');
  }

  async function serveStatic(pathname, res) {
    let rel = decodeURIComponent(pathname);
    if (rel.endsWith('/')) rel += 'index.html';
    const file = normPath(join(PUBLIC, rel));
    if (!file.startsWith(PUBLIC.endsWith(sep) ? PUBLIC : PUBLIC + sep)) { res.writeHead(403); return res.end(); }
    let target = file;
    try {
      const st = await stat(target);
      if (st.isDirectory()) target = join(target, 'index.html');
    } catch {
      // rotas do site sem arquivo: devolve o index (o roteamento é feito no navegador)
      if (!extname(file)) target = join(PUBLIC, 'index.html');
      else { res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' }); return res.end('Não encontrado'); }
    }
    const body = await readFile(target);
    const ext = extname(target);
    res.writeHead(200, {
      'content-type': MIME[ext] || 'application/octet-stream',
      'cache-control': ext === '.html' ? 'no-cache' : 'public, max-age=300',
      'x-content-type-options': 'nosniff',
    });
    res.end(body);
  }

  // ---------------------------------------------------------------- WebSocket
  const wss = new WebSocketServer({ server, path: '/ws', maxPayload: 64 * 1024 });

  wss.on('connection', (ws) => {
    ws.isAlive = true;
    ws.bucket = { n: 0, t: Date.now() };
    ws.on('pong', () => { ws.isAlive = true; });
    ws.on('message', (raw) => {
      // limite simples: 25 mensagens por segundo por conexão
      const now = Date.now();
      if (now - ws.bucket.t > 1000) ws.bucket = { n: 0, t: now };
      if (++ws.bucket.n > 25) return;
      let msg;
      try { msg = JSON.parse(raw); } catch { return; }
      if (!msg || typeof msg !== 'object') return;
      try { handle(ws, msg); } catch (err) { console.error('Erro ao tratar mensagem', msg?.t, err); send(ws, { t: 'erro', msg: 'Algo deu errado. Tente de novo.' }); }
    });
    ws.on('close', () => ws.room?.detach(ws));
  });

  const heartbeat = setInterval(() => {
    for (const ws of wss.clients) {
      if (!ws.isAlive) { ws.terminate(); continue; }
      ws.isAlive = false;
      ws.ping();
    }
  }, 25_000);
  heartbeat.unref?.();

  function send(ws, data) { if (ws.readyState === 1) ws.send(JSON.stringify(data)); }

  function leaveCurrent(ws) {
    if (ws.room) { ws.room.detach(ws); ws.room = null; ws.roomConn = null; }
  }

  function handle(ws, msg) {
    const conn = ws.roomConn;
    const room = ws.room;
    switch (msg.t) {
      case 'ping': return send(ws, { t: 'pong', agora: Date.now() });

      case 'criar': {
        leaveCurrent(ws);
        const r = rooms.create();
        if (!r) return send(ws, { t: 'erro', msg: 'O servidor está cheio agora. Tente em alguns minutos.' });
        if (msg.settings) r.applySettings(msg.settings);
        if (msg.perguntas) {
          const parsed = parseCustom(String(msg.perguntas).slice(0, 40_000));
          r.custom = { mcq: parsed.mcq, vf: parsed.vf };
          r.customText = String(msg.perguntas).slice(0, 40_000);
          r.customErros = parsed.erros;
        }
        r.attach(ws, 'professor');
        return send(ws, { t: 'criada', code: r.code, hostToken: r.hostToken, screenKey: r.screenKey });
      }

      case 'professor': {
        const r = rooms.get(msg.code);
        if (!r || r.hostToken !== msg.hostToken) return send(ws, { t: 'erro', codigo: 'sem-sala', msg: 'Essa sala não existe mais. Crie uma nova.' });
        leaveCurrent(ws);
        r.attach(ws, 'professor');
        return send(ws, { t: 'criada', code: r.code, hostToken: r.hostToken, screenKey: r.screenKey });
      }

      case 'telao': {
        const r = rooms.get(msg.code);
        if (!r || r.screenKey !== msg.key) return send(ws, { t: 'erro', codigo: 'sem-sala', msg: 'Link do telão inválido ou sala encerrada.' });
        leaveCurrent(ws);
        r.attach(ws, 'telao');
        return send(ws, { t: 'telao-ok', code: r.code });
      }

      case 'entrar': {
        const r = rooms.get(msg.code);
        if (!r) return send(ws, { t: 'erro', codigo: 'sem-sala', msg: 'Não achei essa sala. Confira o código na tela.' });
        const res = r.join(msg);
        if (res.error) return send(ws, { t: 'erro', codigo: 'entrar', msg: res.error });
        leaveCurrent(ws);
        r.attach(ws, 'aluno', res.player.id);
        return send(ws, { t: 'entrou', code: r.code, pid: res.player.id, token: res.player.token, name: res.player.name });
      }

      case 'sair': {
        if (room && conn?.pid) {
          const p = room.players.get(conn.pid);
          room.players.delete(conn.pid);
          room.game?.onDisconnect?.(conn.pid);
          if (p) room.event(`${p.name} saiu`);
        }
        leaveCurrent(ws);
        return;
      }

      case 'jogo': {
        if (!room || conn?.role !== 'aluno' || !room.game) return;
        room.touch();
        room.game.handle(conn.pid, msg);
        return;
      }

      case 'reacao': if (room && conn) room.reaction(conn, msg.e); return;

      case 'cmd': {
        if (!room || conn?.role !== 'professor') return;
        if (msg.c === 'csv') return send(ws, { t: 'csv', nome: `roda-${room.code}-${new Date().toISOString().slice(0, 10)}.csv`, data: room.csv() });
        if (msg.c === 'fecharSala') { room.destroy(); rooms.map.delete(room.code); return; }
        const err = room.hostCommand(msg);
        if (err) send(ws, { t: 'erro', msg: err });
        return;
      }
    }
  }

  return {
    server, rooms,
    close() { clearInterval(heartbeat); rooms.stop(); wss.close(); server.close(); },
  };
}
