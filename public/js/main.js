// Entrada do site: rotas, conexão e eventos.
//   #/                     início (entrar com código ou ser professor)
//   ?sala=ABCD             link do convite → tela de entrar
//   #/sala/ABCD            aluno
//   #/professor            painel do professor
//   #/telao/ABCD/chave     telão para o projetor
//   #/relatorios           relatórios salvos neste navegador
import { esc, morph, toast, store, syncClock, startTicker, confetti, download } from './dom.js';
import { createNet, apiUrl, sameOrigin } from './net.js';
import { animateRoleta } from './ui.js';
import { aluno } from './aluno.js';
import { professor } from './professor.js';
import { telao, floatReaction } from './telao.js';
import { reportHtml, savedReports, deleteReport, summaryCsv } from './relatorio.js';
import { enableSound, soundOn, play } from './som.js';

const root = document.getElementById('app');

const app = {
  mode: null, // 'aluno' | 'professor' | 'telao' | null
  code: null,
  key: null,
  state: null,
  local: {},
  net: null,
  netStatus: 'online',
  joinError: '',
  render,
  toast,
  send(msg) { ensureNet().send(msg); },
  createRoom() {
    store.del('roda-prof');
    this.send({ t: 'criar', perguntas: store.get('roda-minhas', ''), settings: store.get('roda-ajustes', undefined) });
  },
  resumeRoom() {
    const p = store.get('roda-prof');
    if (p) this.send({ t: 'professor', code: p.code, hostToken: p.hostToken });
  },
  toggleSound() { enableSound(!soundOn()); store.set('roda-som-' + this.mode, soundOn()); render(); },
};

// ---------------------------------------------------------------- rede
function ensureNet() {
  if (app.net) return app.net;
  app.net = createNet({
    onOpen() { reauth(); },
    onStatus(st) { app.netStatus = st; renderStatus(); },
    onMessage,
  });
  return app.net;
}

function reauth() {
  if (app.mode === 'aluno') {
    const saved = store.get('roda-aluno');
    if (saved?.code === app.code && saved.token) app.send({ t: 'entrar', code: app.code, token: saved.token });
  } else if (app.mode === 'professor') {
    const p = store.get('roda-prof');
    if (p && app.state) app.send({ t: 'professor', code: p.code, hostToken: p.hostToken });
  } else if (app.mode === 'telao') {
    app.send({ t: 'telao', code: app.code, key: app.key });
  }
}

let lastPhaseKey = '';
function onMessage(m) {
  switch (m.t) {
    case 'estado': {
      syncClock(m.s.agora);
      if (app.mode === 'professor' && m.s.role !== 'professor') return;
      app.state = m.s;
      if (app.mode === 'professor') store.set('roda-ajustes', m.s.sala.settings);
      const phaseKey = `${m.s.sala.phase}:${m.s.jogo?.id}:${m.s.jogo?.rodada}:${m.s.jogo?.phase}`;
      if (phaseKey !== lastPhaseKey) {
        const noPodio = m.s.ultimo?.ranking.slice(0, 3).some((r) => r.pid === m.s.eu?.pid);
        if (m.s.sala.phase === 'placar' && !lastPhaseKey.startsWith('placar') && (app.mode === 'telao' || noPodio)) confetti();
        lastPhaseKey = phaseKey;
      }
      return render();
    }
    case 'entrou':
      store.set('roda-aluno', { code: m.code, token: m.token, pid: m.pid });
      app.joinError = '';
      return;
    case 'criada':
      store.set('roda-prof', { code: m.code, hostToken: m.hostToken, screenKey: m.screenKey });
      app.code = m.code;
      return;
    case 'telao-ok': return;
    case 'erro':
      if (m.codigo === 'sem-sala') {
        if (app.mode === 'aluno') { store.del('roda-aluno'); app.state = null; app.joinError = m.msg; app.roomGone = true; }
        if (app.mode === 'professor') { store.del('roda-prof'); app.state = null; }
        if (app.mode === 'telao') { app.state = null; app.fatal = m.msg; }
        render();
      } else if (m.codigo === 'entrar' && app.mode === 'aluno' && !app.state) {
        app.joinError = m.msg;
        render();
      }
      return toast(m.msg);
    case 'som': if (app.mode !== 'aluno') play(m.s); return;
    case 'reacao': if (app.mode === 'telao') floatReaction(m.e, m.name, m.cor); return;
    case 'expulso': store.del('roda-aluno'); app.state = null; app.fatal = 'Você foi removido da sala pelo professor.'; return render();
    case 'fechada': store.del('roda-aluno'); app.state = null; app.fatal = 'A sala foi encerrada. Obrigado por jogar! 🎉'; return render();
    case 'csv': return download(m.nome, m.data);
  }
}

// ---------------------------------------------------------------- rotas
function parseRoute() {
  const params = new URLSearchParams(location.search);
  const sala = params.get('sala');
  if (sala && !location.hash.startsWith('#/sala/')) {
    history.replaceState(null, '', location.pathname + (params.get('servidor') ? `?servidor=${encodeURIComponent(params.get('servidor'))}` : '') + `#/sala/${sala.toUpperCase()}`);
  }
  const parts = location.hash.replace(/^#\/?/, '').split('/').filter(Boolean);
  return parts;
}

function route() {
  const [r, a, b] = parseRoute();
  app.fatal = null;
  app.roomGone = false;
  const prevMode = app.mode;
  if (r === 'sala' && a) {
    app.mode = 'aluno';
    app.code = a.toUpperCase().slice(0, 4);
    app.state = null;
    ensureNet();
    if (app.net.online) reauth();
  } else if (r === 'professor') {
    app.mode = 'professor';
    app.local = { tab: 'aovivo' };
    app.state = null;
    if (store.get('roda-som-professor')) enableSound(true);
    ensureNet();
  } else if (r === 'telao' && a && b) {
    app.mode = 'telao';
    app.code = a.toUpperCase();
    app.key = b;
    app.state = null;
    document.title = `Telão · sala ${app.code} · Roda de Bobo`;
    ensureNet();
    if (app.net.online) reauth();
  } else {
    app.mode = r === 'relatorios' ? 'relatorios' : null;
    if (prevMode === 'aluno' || prevMode === 'telao') { app.state = null; }
    if (!sameOrigin) fetch(apiUrl('/api/saude')).catch(() => {}); // acorda o servidor enquanto a pessoa lê a página
  }
  render();
}

// ---------------------------------------------------------------- telas sem sala
function home() {
  const saved = store.get('roda-aluno');
  return `<div class="wrap">
    <div class="logo" style="margin-top:4vh"><span class="l1"><span class="wheel">🎡</span> Roda de Bobo</span><span class="l2">edição sala de aula</span></div>
    <p class="center muted" style="margin:0;font-weight:700">Minigames de programa de auditório para revisar a matéria jogando com a turma.</p>
    <div class="home-cards">
      <form class="card stack marquee" data-f="codigo" autocomplete="off">
        <h2 class="center" style="margin:0">Sou aluno 🙋</h2>
        <label class="lab center" for="cod">Digite o código que está no telão</label>
        <input id="cod" class="input code" name="code" maxlength="4" required minlength="4" placeholder="ABCD" autocapitalize="characters" inputmode="text" autocorrect="off" spellcheck="false">
        <button class="btn yellow big full">Entrar</button>
        ${saved?.code ? `<a class="btn ghost full" href="#/sala/${esc(saved.code)}">↩️ Voltar para a sala ${esc(saved.code)}</a>` : ''}
      </form>
      <div class="card stack">
        <h2 style="margin:0">Sou professor 🧑‍🏫</h2>
        <p class="muted" style="margin:0">Crie a sala, mostre o QR code no projetor e acompanhe quem acertou cada pergunta. No fim, o relatório diz o que revisar.</p>
        <a class="btn pink full" href="#/professor">Abrir o painel do professor</a>
      </div>
    </div>
    <p class="foot">7 jogos · perguntas de Word, Excel, PowerPoint, Informática, Internet, Segurança e Redes · funciona no celular</p>
  </div>`;
}

function relatorios() {
  const list = savedReports();
  const sel = app.local.rel ? list.find((r) => r.id === app.local.rel) : null;
  if (sel) return `<div class="wrap wide"><div class="row"><button class="btn sm ghost" data-a="rel-voltar">← Relatórios</button><h2 style="margin:0">Sala ${esc(sel.code)} · ${new Date(sel.data).toLocaleString('pt-BR')}</h2></div>
    ${reportHtml(sel.relatorio, { historico: sel.historico || [], live: false })}</div>`;
  return `<div class="wrap"><div class="row"><a class="btn sm ghost" href="#/professor">← Painel</a><h2 style="margin:0">Relatórios salvos</h2></div>
    <p class="muted">Ficam só neste navegador. As 20 aulas mais recentes.</p>
    ${list.length ? `<div class="list">${list.map((r) => `<div class="li"><b>Sala ${esc(r.code)}</b><span class="muted">${new Date(r.data).toLocaleString('pt-BR')}</span><span class="spacer"></span><span class="pill">${r.relatorio.alunos.length} alunos</span>
      <button class="btn xs" data-a="rel-abrir" data-id="${esc(r.id)}">Abrir</button><button class="btn xs ghost" data-a="rel-apagar" data-id="${esc(r.id)}">Apagar</button></div>`).join('')}</div>` : '<div class="card center muted">Nenhum relatório ainda. Eles aparecem depois que a turma joga.</div>'}</div>`;
}

function fatalScreen(msg) {
  return `<div class="wrap"><div class="logo small"><span class="l1">🎡 Roda de Bobo</span></div><div class="card center stack"><div style="font-size:48px">👋</div><h2>${esc(msg)}</h2><a class="btn yellow" href="#/">Ir para o início</a></div></div>`;
}

// ---------------------------------------------------------------- render
let renderQueued = false;
function render() {
  if (renderQueued) return;
  renderQueued = true;
  requestAnimationFrame(() => { renderQueued = false; doRender(); });
}

function doRender() {
  let html = '';
  document.body.classList.toggle('is-telao', app.mode === 'telao');
  if (app.fatal) html = fatalScreen(app.fatal);
  else if (app.mode === 'aluno') {
    if (app.state?.role === 'aluno' && app.state.sala.code === app.code) html = aluno.render(app.state, app);
    else if (app.roomGone) html = `<div class="wrap"><div class="card center stack"><div style="font-size:48px">🤔</div><h2>${esc(app.joinError)}</h2><a class="btn yellow" href="#/">Digitar outro código</a></div></div>`;
    else if (store.get('roda-aluno')?.code === app.code && app.netStatus !== 'online') html = '<div class="wrap"><div class="card center">Voltando para a sala…</div></div>';
    else html = aluno.joinForm(app, app.code, app.joinError);
  } else if (app.mode === 'professor') {
    html = app.state?.role === 'professor' ? professor.render(app.state, app) : store.get('roda-prof') && app.netStatus !== 'online' ? '<div class="wrap"><div class="card center">Conectando ao servidor…</div></div>' : professor.start(app);
  } else if (app.mode === 'telao') {
    html = app.state ? telao.render(app.state) : '<div class="wrap"><div class="card center">Conectando o telão…</div></div>';
  } else if (app.mode === 'relatorios') html = relatorios();
  else html = home();
  morph(root, html);
  animateRoleta(root, render);
  autofocus();
}

let lastFocusKey = '';
function autofocus() {
  if (app.mode !== 'aluno') return;
  const input = root.querySelector('form[data-f="chute"] input, form[data-f="dica"] input');
  const key = app.state?.jogo ? `${app.state.jogo.id}:${app.state.jogo.rodada}:${app.state.jogo.phase}` : '';
  if (input && key !== lastFocusKey && document.activeElement?.tagName !== 'INPUT') { lastFocusKey = key; input.focus({ preventScroll: true }); }
}

function renderStatus() {
  let el = document.getElementById('net-status');
  const show = app.mode && app.mode !== 'relatorios' && app.netStatus !== 'online';
  if (!show) { el?.remove(); return; }
  if (!el) { el = document.createElement('div'); el.id = 'net-status'; el.className = 'status'; el.setAttribute('role', 'status'); document.body.appendChild(el); }
  const txt = app.netStatus === 'acordando'
    ? 'Acordando o servidor… a primeira conexão do dia pode levar até 1 minuto.'
    : app.netStatus === 'conectando' ? 'Conectando…' : 'Conexão caiu. Reconectando…';
  el.innerHTML = `<span class="spin"></span>${esc(txt)}`;
  render();
}

// ---------------------------------------------------------------- eventos
const current = () => (app.mode === 'aluno' ? aluno : app.mode === 'professor' ? professor : null);

document.addEventListener('click', (ev) => {
  const el = ev.target.closest('[data-a]');
  if (!el || el.disabled) return;
  if (el.dataset.a === 'fechar-modal' && ev.target.closest('[data-stop]') && el.classList.contains('modal-bg')) return;
  const a = el.dataset.a;
  if (a === 'som') {
    if (app.mode === 'telao') { enableSound(true); store.set('roda-som-telao', true); render(); } else app.toggleSound();
    return;
  }
  if (a === 'rel-abrir') { app.local.rel = el.dataset.id; return render(); }
  if (a === 'rel-voltar') { app.local.rel = null; return render(); }
  if (a === 'rel-apagar') { if (confirm('Apagar este relatório do navegador?')) deleteReport(el.dataset.id); return render(); }
  if (a === 'imprimir' && app.mode === 'relatorios') return print();
  if (a === 'csv-resumo') {
    const r = savedReports().find((x) => x.id === app.local.rel);
    if (r) summaryCsv(r.relatorio, `roda-${r.code}-resumo.csv`);
    return;
  }
  current()?.onAction(a, el.dataset, app, el);
});

document.addEventListener('submit', (ev) => {
  const form = ev.target.closest('form[data-f]');
  if (!form) return;
  ev.preventDefault();
  const f = form.dataset.f;
  if (f === 'codigo') {
    const code = String(new FormData(form).get('code') || '').toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4);
    if (code.length === 4) location.hash = `#/sala/${code}`;
    return;
  }
  current()?.onSubmit?.(f, new FormData(form), app, form);
});

document.addEventListener('change', (ev) => {
  const el = ev.target.closest('[data-c]');
  if (el && app.mode === 'professor') professor.onChange(el.dataset.c, el, app);
});

// o primeiro toque em qualquer lugar do telão libera o som
document.addEventListener('pointerdown', () => {
  if (app.mode === 'telao' && !soundOn() && store.get('roda-som-telao', true)) { enableSound(true); render(); }
}, { once: false });

window.addEventListener('hashchange', route);
startTicker((secs) => { if (app.mode === 'telao' && secs <= 3) play('tick'); });
setInterval(() => { if (app.state?.roleta) render(); }, 1000);
route();
