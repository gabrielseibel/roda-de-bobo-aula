// Tela do aluno (celular ou computador).
import { esc, cls, store } from './dom.js';
import { avatar, intro, podium, teamBadge, teamsBoard, roletaHtml, rankList } from './ui.js';
import { JOGOS } from './jogos.js';
import { vibrate } from './som.js';

export const AVATAR_EMOJIS = ['🦊', '🐼', '🐸', '🐙', '🦁', '🐯', '🐨', '🐵', '🦄', '🐧', '🐢', '🦉', '🐝', '🐳', '🦖', '🐱', '🐶', '🐰', '🤖', '👾', '🎃', '🌵', '🍕', '⚡'];
export const CORES = ['#ef4444', '#f97316', '#eab308', '#22c55e', '#14b8a6', '#3b82f6', '#8b5cf6', '#ec4899'];
const REACOES = ['👏', '😂', '😮', '🔥', '🤔', '❤️'];

const perfil = () => store.get('roda-perfil', { name: '', e: AVATAR_EMOJIS[Math.floor(Math.random() * AVATAR_EMOJIS.length)], c: CORES[Math.floor(Math.random() * CORES.length)] });

let lastFx = '';

export const aluno = {
  joinForm(app, code, erro = '') {
    const p = app.local.perfil ||= perfil();
    return `<div class="wrap">
      <div class="logo small"><span class="l1"><span class="wheel">🎡</span> Roda de Bobo</span></div>
      <div class="card stack">
        <div class="center"><span class="muted">Sala</span><div style="font-family:var(--display);font-size:44px;font-weight:800;letter-spacing:6px;color:var(--yellow);line-height:1">${esc(code)}</div></div>
        <div class="center">${avatar({ e: p.e, c: p.c }, 'lg')}</div>
        <form data-f="entrar" class="stack" autocomplete="off">
          <label class="lab" for="nome">Seu nome</label>
          <input id="nome" class="input" name="name" maxlength="16" required minlength="2" placeholder="Como a turma te chama" value="${esc(p.name)}" autocomplete="nickname">
          <label class="lab">Escolha seu bicho</label>
          <div class="picker">${AVATAR_EMOJIS.map((e) => `<button type="button" class="${cls(e === p.e && 'on')}" data-a="emoji" data-e="${e}" aria-label="${e}">${e}</button>`).join('')}</div>
          <label class="lab">e a sua cor</label>
          <div class="colors">${CORES.map((c) => `<button type="button" class="${cls(c === p.c && 'on')}" style="background:${c}" data-a="cor" data-c="${c}" aria-label="cor"></button>`).join('')}</div>
          ${erro ? `<div class="pill red" style="white-space:normal">${esc(erro)}</div>` : ''}
          <button class="btn yellow big full">Entrar na sala 🚀</button>
        </form>
      </div>
      <p class="foot">Use seu primeiro nome ou apelido. O professor vê o seu nome no relatório da aula.</p>
    </div>`;
  },

  render(s, app) {
    const eu = s.eu;
    if (!eu) return '<div class="wrap"><div class="card center">Entrando…</div></div>';
    const top = `<div class="topbar">${avatar(eu.avatar, 'sm')}<b class="nm" style="flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(eu.name)}</b>
      ${eu.team != null ? `<span class="team-dot" style="--c:${s.sala.equipes.find((t) => t.i === eu.team)?.cor}"></span>` : ''}
      <span class="pill yellow">${eu.score} pts</span><span class="code">${esc(s.sala.code)}</span></div>`;
    let body = '';
    const phase = s.sala.phase;
    if (phase === 'lobby') body = this.lobby(s);
    else if (phase === 'jogo' && s.jogo) {
      const j = s.jogo;
      const key = `${j.id}:${j.rodada}`;
      if (app.local.key !== key) { app.local = { key, perfil: app.local.perfil }; }
      this.feel(j);
      body = j.phase === 'intro' ? intro(j) : JOGOS[j.id].aluno(j, { s, local: app.local });
      if (j.pausado) body = `<div class="pill yellow center">⏸ Jogo pausado pelo professor</div>${body}`;
    } else if (phase === 'placar') body = this.placar(s);
    return `${top}<div class="wrap">${body}</div>`;
  },

  /** Vibra no resultado da rodada. */
  feel(j) {
    const k = `${j.id}:${j.rodada}:${j.phase}`;
    if (k === lastFx) return;
    lastFx = k;
    if (j.phase === 'resultado') {
      if (j.ganhei > 0 || j.resultado === 'subiu') vibrate(90);
      else if (j.ganhei === 0 || j.resultado === 'caiu') vibrate([60, 50, 60]);
    }
    if (j.phase === 'campainha') vibrate(40);
  },

  lobby(s) {
    const eu = s.eu;
    return `<div class="card stack center">
        <div>${avatar(eu.avatar, 'lg')}</div>
        <h2 style="margin:0">Você está na sala! 🎉</h2>
        ${eu.team != null ? `<div>${teamBadge(s, eu.team)}</div>` : ''}
        <p class="muted" style="margin:0">Espere o professor escolher o jogo. Olhe para o telão!</p>
        ${eu.score ? `<p class="pill yellow" style="align-self:center">Você está em ${eu.rank}º com ${eu.score} pontos</p>` : ''}
      </div>
      ${this.reacts(s)}
      <div class="card soft"><b>${s.sala.conectados} na sala</b>
        <div class="avatars" style="margin-top:10px">${s.jogadores.slice(0, 40).map((p) => `<span class="who" data-key="${p.pid}">${avatar(p.avatar, '', !p.connected)}<span class="nm">${esc(p.name)}</span></span>`).join('')}</div>
      </div>
      <button class="btn ghost sm" data-a="sair" style="align-self:center">Sair da sala</button>`;
  },

  reacts(s) {
    if (!s.sala.settings.reacoes) return '';
    return `<div class="reacts">${REACOES.map((e) => `<button data-a="reacao" data-e="${e}" aria-label="Reagir ${e}">${e}</button>`).join('')}</div>`;
  },

  placar(s) {
    const u = s.ultimo;
    const eu = s.eu;
    if (s.roleta) return `${roletaHtml(s.roleta, { me: eu.pid })}${this.reacts(s)}`;
    if (!u) return '';
    const pos = u.ranking.findIndex((r) => r.pid === eu.pid);
    const mine = u.ranking[pos];
    return `<div class="card center stack">
        <div style="font-size:44px">${u.emoji}</div><h2 style="margin:0">${esc(u.nome)}: fim de jogo!</h2>
        ${mine ? `<div class="feedback ${pos < 3 ? 'ok' : 'wait'}"><div class="big">${pos + 1}º lugar</div><p>${mine.pts} pontos neste jogo · ${eu.score} no total</p></div>` : ''}
      </div>
      ${podium(u.ranking)}
      ${u.equipes?.length ? teamsBoard(u.equipes) : ''}
      ${rankList(u.ranking, { me: eu.pid, field: 'pts', start: 3, limit: 7 })}
      ${this.reacts(s)}`;
  },

  onAction(a, d, app) {
    const send = (msg) => app.send({ t: 'jogo', ...msg });
    switch (a) {
      case 'emoji': app.local.perfil.e = d.e; return app.render();
      case 'cor': app.local.perfil.c = d.c; return app.render();
      case 'resposta': return d.v != null ? send({ a: 'resposta', v: d.v === '1' }) : send({ a: 'resposta', i: Number(d.i) });
      case 'parar': case 'campainha': case 'passar': return send({ a });
      case 'ajuda': return send({ a: 'ajuda', h: d.h });
      case 'slot': return send({ a: 'slot', slot: Number(d.slot) });
      case 'voto': return send({ a: 'voto', pid: d.pid });
      case 'chute-imp': return send({ a: 'chute', txt: d.txt });
      case 'ordem-toque': {
        const k = Number(d.k);
        const sel = (app.local.sel ||= []);
        const at = sel.indexOf(k);
        if (at >= 0) sel.splice(at, 1); else sel.push(k);
        return app.render();
      }
      case 'ordem-limpar': app.local.sel = []; return app.render();
      case 'ordem-enviar': return send({ a: 'enviar', ordem: app.local.sel || [] });
      case 'reacao': return app.send({ t: 'reacao', e: d.e });
      case 'sair':
        if (!confirm('Sair da sala? Seus pontos ficam com o professor.')) return;
        app.send({ t: 'sair' });
        store.del('roda-aluno');
        location.hash = '#/';
    }
  },

  onSubmit(f, data, app, form) {
    if (f === 'entrar') {
      const p = app.local.perfil;
      p.name = String(data.get('name') || '').trim();
      store.set('roda-perfil', p);
      app.joinError = '';
      app.send({ t: 'entrar', code: app.code, name: p.name, avatar: { e: p.e, c: p.c } });
      return;
    }
    if (f === 'chute' || f === 'dica') {
      const txt = String(data.get('txt') || '').trim();
      if (!txt) return;
      app.send({ t: 'jogo', a: f, txt });
      form.reset();
      form.querySelector('input')?.focus();
    }
  },
};
