import WebSocket from 'ws';
import { createApp } from '../server/app.js';

export async function startServer() {
  const app = createApp();
  await new Promise((r) => app.server.listen(0, r));
  const url = `ws://127.0.0.1:${app.server.address().port}/ws`;
  return { app, url, close: () => app.close() };
}

/** Cliente de teste: guarda o último estado e espera condições. */
export class Client {
  constructor(url) {
    this.ws = new WebSocket(url);
    this.state = null;
    this.msgs = [];
    this.waiters = [];
    this.ready = new Promise((r) => this.ws.once('open', r));
    this.ws.on('message', (raw) => {
      const m = JSON.parse(raw);
      this.msgs.push(m);
      if (m.t === 'estado') this.state = m.s;
      this.check();
    });
  }

  send(m) { this.ws.send(JSON.stringify(m)); }

  check() {
    this.waiters = this.waiters.filter((w) => {
      let ok = false;
      try { ok = w.pred(this); } catch { ok = false; }
      if (ok) { clearTimeout(w.timer); w.resolve(this); }
      return !ok;
    });
  }

  waitFor(pred, label = 'condição', ms = 4000) {
    return new Promise((resolve, reject) => {
      const w = { pred, resolve };
      w.timer = setTimeout(() => reject(new Error(`Tempo esgotado esperando: ${label}. Último estado: ${JSON.stringify(this.state?.jogo ?? this.state?.sala)?.slice(0, 600)}`)), ms);
      this.waiters.push(w);
      this.check();
    });
  }

  msg(type) { return this.msgs.filter((m) => m.t === type).at(-1); }
  get jogo() { return this.state?.jogo; }
  close() { this.ws.close(); }
}

/** Cria uma sala com professor e n alunos. */
export async function setupRoom(url, n, settings = {}) {
  const host = new Client(url);
  await host.ready;
  host.send({ t: 'criar', settings: { ritmo: 'professor', ...settings } });
  await host.waitFor((c) => c.msg('criada'), 'sala criada');
  const { code } = host.msg('criada');
  const alunos = [];
  for (let i = 0; i < n; i++) {
    const c = new Client(url);
    await c.ready;
    c.send({ t: 'entrar', code, name: `Aluno ${i + 1}`, avatar: { e: '🦊', c: '#ef4444' } });
    await c.waitFor((x) => x.msg('entrou') && x.state?.eu, `aluno ${i} entrou`);
    alunos.push(c);
  }
  await host.waitFor((c) => c.state?.sala.conectados === n, 'todos conectados');
  return { host, alunos, code };
}

export const cmd = (host, c, extra = {}) => host.send({ t: 'cmd', c, ...extra });
export const act = (aluno, a, extra = {}) => aluno.send({ t: 'jogo', a, ...extra });
