// Painel do professor: escolher jogos, montar a aula, conduzir, acompanhar cada aluno ao vivo,
// gerenciar a turma e ver o relatório. O telão abre em outra janela (para o projetor).
import { esc, cls, store } from './dom.js';
import { avatar, who, intro, teamsBoard, rankList, TEMAS as TEMA_LABEL } from './ui.js';
import { JOGOS } from './jogos.js';
import { telao, joinLink, shortLink } from './telao.js';
import { apiUrl } from './net.js';
import { reportHtml, saveReport, summaryCsv } from './relatorio.js';
import { soundOn } from './som.js';

const TABS = [['aovivo', '🎬 Ao vivo'], ['alunos', '👥 Alunos'], ['relatorio', '📊 Relatório'], ['perguntas', '✍️ Minhas perguntas'], ['ajustes', '⚙️ Ajustes']];
export const PRESETS = [
  { nome: '⚡ Aquecimento (10 min)', lista: [{ jogo: 'vf', rodadas: 8 }, { jogo: 'embaralha', rodadas: 5 }] },
  { nome: '📚 Revisão da aula (25 min)', lista: [{ jogo: 'vf', rodadas: 8 }, { jogo: 'ordem', rodadas: 4 }, { jogo: 'escada', rodadas: 10 }] },
  { nome: '🎉 Show completo (40 min)', lista: [{ jogo: 'vf', rodadas: 6 }, { jogo: 'bateu', rodadas: 8 }, { jogo: 'linha', rodadas: 6 }, { jogo: 'impostor', rodadas: 2 }, { jogo: 'escada', rodadas: 10 }] },
];

const nextLabel = (j) => (j.phase === 'intro' ? '▶ Começar' : j.phase === 'resultado' ? (j.rodada >= j.rodadas ? '🏁 Ver resultado' : '⏭ Próxima rodada') : j.id === 'embaralha' && j.etapa < 3 ? '💡 Próxima pista' : '⏩ Encerrar rodada');

export const professor = {
  start(app) {
    const saved = store.get('roda-prof');
    return `<div class="wrap">
      <div class="logo"><span class="l1"><span class="wheel">🎡</span> Roda de Bobo</span><span class="l2">painel do professor</span></div>
      <div class="card stack">
        <h2>Criar a sala da aula</h2>
        <p class="muted" style="margin:0">Você recebe um código e um QR code. Os alunos entram pelo celular, você conduz por aqui e coloca o telão no projetor.</p>
        <button class="btn yellow big full" data-a="criar">🎬 Criar sala agora</button>
        ${saved ? `<button class="btn full" data-a="retomar">↩️ Voltar para a sala ${esc(saved.code)}</button>` : ''}
      </div>
      <div class="card soft stack">
        <b>Como funciona</b>
        <ol class="muted" style="margin:0;padding-left:20px">
          <li>Crie a sala e clique em <b>Abrir telão</b>. Arraste a janela para o projetor.</li>
          <li>A turma aponta a câmera para o QR code (ou digita o código).</li>
          <li>Escolha um jogo ou monte a sequência da aula.</li>
          <li>Acompanhe quem acertou e, no fim, use o <b>Relatório</b> para revisar o que a turma errou.</li>
        </ol>
      </div>
      <a class="btn ghost" href="#/relatorios">📊 Relatórios de aulas anteriores</a>
      <a class="btn ghost" href="#/">← Início</a>
    </div>`;
  },

  render(s, app) {
    saveReport(s);
    const L = app.local;
    L.tab ||= 'aovivo';
    const tab = L.tab;
    const nAlunos = s.sala.total;
    const top = `<div class="topbar">
      <a href="#/" class="logo small" style="text-decoration:none"><span class="l1">🎡</span></a>
      <div><div class="dim" style="font-size:12px;font-weight:800;line-height:1">SALA</div><span class="code">${esc(s.sala.code)}</span></div>
      <span class="pill">${s.sala.conectados} de ${nAlunos} online</span>
      ${s.sala.settings.travada ? '<span class="pill red">🔒 trancada</span>' : ''}
      <span class="spacer"></span>
      <button class="btn sm" data-a="convite">🔗 Convidar</button>
      <button class="btn sm yellow" data-a="telao">📺 Abrir telão</button>
      <button class="btn sm ghost" data-a="som" title="Sons no painel">${soundOn() ? '🔊' : '🔇'}</button>
    </div>`;
    const tabs = `<div class="tabs" role="tablist">${TABS.map(([id, label]) => `<button role="tab" class="${cls(tab === id && 'on')}" data-a="tab" data-tab="${id}">${label}${id === 'alunos' ? ` (${nAlunos})` : ''}</button>`).join('')}</div>`;
    const main = { aovivo: () => this.aovivo(s, app), alunos: () => this.alunos(s), relatorio: () => reportHtml(s.professor.relatorio, { historico: s.professor.historico, players: s.jogadores }), perguntas: () => this.perguntas(s, app), ajustes: () => this.ajustes(s) }[tab]();
    return `${top}<div class="wrap wide"><div class="panel"><div class="stack">${tabs}${main}</div><aside class="side">${this.side(s)}</aside></div></div>${L.modal ? this.modal(s, L.modal) : ''}`;
  },

  side(s) {
    const code = s.sala.code;
    return `<div class="card stack center">
        <img class="qr" style="max-width:170px" src="${apiUrl('/api/qr?d=' + encodeURIComponent(joinLink(code)))}" alt="QR code da sala">
        <div><span class="muted">${esc(shortLink())}</span><div class="code" style="font-family:var(--display);font-size:36px;font-weight:800;letter-spacing:5px;color:var(--yellow);line-height:1">${esc(code)}</div></div>
      </div>
      ${s.sala.equipes.length ? `<div class="card"><h3>Equipes</h3>${teamsBoard(s.sala.equipes)}</div>` : ''}
      <div class="card"><h3>Ranking geral</h3>${s.jogadores.length ? rankList(s.jogadores, { limit: 10 }) : '<p class="muted">Ninguém entrou ainda.</p>'}</div>
      <div class="card soft"><h3>Atividade</h3><div class="feed">${s.professor.feed.map((f) => `<span>${new Date(f.t).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })} · ${esc(f.text)}</span>`).join('') || '<span>—</span>'}</div></div>`;
  },

  // ---------------------------------------------------------------- ao vivo
  aovivo(s, app) {
    const phase = s.sala.phase;
    if (phase === 'jogo' && s.jogo) return this.conduzir(s);
    if (phase === 'placar') return this.placar(s);
    return this.escolher(s, app);
  },

  escolher(s, app) {
    const L = app.local;
    L.aula ||= store.get('roda-aula', []);
    L.rodadas ||= {};
    const online = s.sala.conectados;
    const cat = s.professor.catalogo;
    const cards = cat.map((g) => {
      const falta = online < g.min;
      const r = L.rodadas[g.id] ?? g.rodadas;
      const opts = [...new Set([3, 5, g.rodadas, 8, 10, 12, 15].filter((n) => n <= g.maxRodadas))].sort((a, b) => a - b);
      return `<div class="gcard">
        <div class="row between"><span class="ge">${g.emoji}</span><span class="pill">${esc(g.tag)}</span></div>
        <h3>${esc(g.nome)}</h3><p>${esc(g.desc)}</p>
        <div class="row"><span class="dim" style="font-size:13px">~${g.minutos} min</span><span class="spacer"></span>
          <select class="input" style="width:auto;padding:6px 8px;font-size:14px" data-c="rodadas" data-jogo="${g.id}" aria-label="Rodadas">${opts.map((n) => `<option value="${n}" ${n === r ? 'selected' : ''}>${n} rodadas</option>`).join('')}</select></div>
        <div class="row"><button class="btn sm yellow" style="flex:1" data-a="iniciar" data-jogo="${g.id}" ${falta ? 'disabled' : ''} title="${falta ? `Precisa de ${g.min} alunos conectados` : ''}">▶ Jogar</button>
          <button class="btn sm" data-a="aula-add" data-jogo="${g.id}">＋ Aula</button></div>
        ${falta ? `<span class="dim" style="font-size:12px">Precisa de ${g.min} aluno${g.min > 1 ? 's' : ''} conectado${g.min > 1 ? 's' : ''}</span>` : ''}
      </div>`;
    }).join('');
    const nomeDe = (id) => cat.find((g) => g.id === id);
    const aula = L.aula.length ? `<div class="aula-list">${L.aula.map((x, i) => `<div class="li"><span class="n">${i + 1}</span><span>${nomeDe(x.jogo)?.emoji} <b>${esc(nomeDe(x.jogo)?.nome)}</b> · ${x.rodadas} rodadas</span><span class="spacer"></span>
        <button class="btn xs" data-a="aula-up" data-i="${i}" ${i === 0 ? 'disabled' : ''} aria-label="Subir">↑</button><button class="btn xs" data-a="aula-down" data-i="${i}" ${i === L.aula.length - 1 ? 'disabled' : ''} aria-label="Descer">↓</button><button class="btn xs" data-a="aula-del" data-i="${i}" aria-label="Tirar">✕</button></div>`).join('')}</div>
        <div class="row"><button class="btn green" data-a="aula-iniciar" ${online ? '' : 'disabled'}>▶ Começar a aula (${L.aula.length} jogo${L.aula.length > 1 ? 's' : ''})</button><button class="btn ghost sm" data-a="aula-limpar">Limpar</button>
        <span class="dim">~${L.aula.reduce((t, x) => t + (nomeDe(x.jogo)?.minutos || 5), 0)} min</span></div>`
      : '<p class="muted" style="margin:0">Clique em <b>＋ Aula</b> nos jogos para montar a sequência, ou use um roteiro pronto:</p>';
    return `${online ? '' : `<div class="card stack"><h3>👋 Esperando a turma</h3><p class="muted" style="margin:0">Clique em <b>📺 Abrir telão</b> e coloque a janela no projetor: o QR code e o código <b>${esc(s.sala.code)}</b> aparecem em tamanho grande. Os nomes surgem conforme a turma entra.</p></div>`}
      <div class="card stack"><div class="row between"><h3 style="margin:0">🎓 Modo Aula: vários jogos em sequência</h3></div>${aula}
        <div class="row">${PRESETS.map((p, i) => `<button class="btn sm ghost" data-a="preset" data-i="${i}">${esc(p.nome)}</button>`).join('')}</div></div>
      <h3 style="margin:6px 0 0;font-family:var(--display)">Ou jogue um só:</h3>
      <div class="game-cards">${cards}</div>
      <p class="dim" style="font-size:13px">Temas ativos: ${s.sala.settings.temas.map((t) => TEMA_LABEL[t]?.[0] + ' ' + TEMA_LABEL[t]?.[1]).join(', ') || 'todos'} · dificuldade ${s.sala.settings.dificuldade === 'misto' ? 'misturada' : ['', 'fácil', 'média', 'difícil'][s.sala.settings.dificuldade]}. Mude em ⚙️ Ajustes.</p>`;
  },

  conduzir(s) {
    const j = s.jogo;
    const aula = s.sala.aula;
    const G = JOGOS[j.id];
    const controls = `<div class="controls">
      <button class="btn yellow" data-a="proximo">${nextLabel(j)}</button>
      ${j.pausado ? '<button class="btn green" data-a="retomar">▶ Retomar</button>' : '<button class="btn" data-a="pausar">⏸ Pausar</button>'}
      <span class="spacer"></span>
      ${aula ? `<span class="pill">🎓 Jogo ${aula.idx + 1} de ${aula.lista.length}</span>` : ''}
      <span class="pill">${j.emoji} ${esc(j.nome)} · rodada ${j.rodada}/${j.rodadas}</span>
      <button class="btn sm" data-a="encerrar" title="Termina o jogo e mostra o placar">🏁 Encerrar jogo</button>
      <button class="btn sm ghost" data-a="cancelar" title="Volta para o lobby sem placar">✕</button>
    </div>`;
    const preview = `<div class="stage-preview stack"><div class="dim" style="font-size:12px;font-weight:800">O QUE O TELÃO MOSTRA</div>${j.phase === 'intro' ? intro(j) : G.palco(j, { s })}</div>`;
    const extra = j.phase === 'intro' ? '' : `<div class="card stack"><h3 style="margin:0">Acompanhamento</h3>${G.prof(j, { s })}</div>`;
    const ritmo = s.sala.settings.ritmo === 'professor' ? '<p class="dim" style="margin:0;font-size:13px">Ritmo: você avança cada tela pelo botão amarelo.</p>' : '<p class="dim" style="margin:0;font-size:13px">Ritmo automático: as telas de resultado avançam sozinhas. Use o botão amarelo para adiantar.</p>';
    return `${controls}${ritmo}${extra}${preview}`;
  },

  placar(s) {
    const r = s.roleta;
    const aula = s.sala.aula;
    const prox = aula && aula.idx < aula.lista.length - 1 ? aula.lista[aula.idx + 1] : null;
    return `<div class="controls">
      ${s.sala.settings.bobo ? (r ? `<button class="btn pink" data-a="roleta" data-modo="mesmo">🔁 Outra missão</button><button class="btn" data-a="roleta" data-modo="aleatorio">🎲 Outra pessoa</button><button class="btn ghost" data-a="fecharRoleta">Fechar a roda</button>` : '<button class="btn pink" data-a="roleta" data-modo="ultimo">🤡 Girar a Roda do Bobo</button>') : ''}
      <span class="spacer"></span>
      <button class="btn yellow" data-a="proximo">${prox ? `▶ Próximo: ${esc(prox.nome)}` : '🏠 Voltar ao lobby'}</button>
    </div>
    ${s.sala.settings.bobo && !r ? '<p class="dim" style="margin:0;font-size:13px">A Roda do Bobo sorteia uma missão divertida (e sobre a matéria) para quem ficou em último neste jogo. Ela aparece no telão.</p>' : ''}
    <div class="stage-preview stack"><div class="dim" style="font-size:12px;font-weight:800">O QUE O TELÃO MOSTRA</div>${telao.placar(s)}</div>`;
  },

  // ---------------------------------------------------------------- alunos
  alunos(s) {
    const st = s.sala.settings;
    const rel = Object.fromEntries((s.professor.relatorio.alunos || []).map((a) => [a.pid, a]));
    const eq = s.sala.equipes;
    return `<div class="controls">
        ${eq.length ? '<button class="btn sm" data-a="sortearEquipes">🔀 Sortear equipes</button>' : ''}
        <button class="btn sm" data-a="cfg" data-k="travada" data-v="${st.travada ? '0' : '1'}">${st.travada ? '🔓 Destrancar a sala' : '🔒 Trancar a sala'}</button>
        <button class="btn sm ghost" data-a="zerar">↺ Zerar pontos</button>
        <span class="spacer"></span><span class="dim" style="font-size:13px">Trancada, ninguém novo entra (quem caiu ainda consegue voltar).</span>
      </div>
      <div class="card scroll-x">${s.jogadores.length ? `<table class="t"><tr><th>Aluno</th>${eq.length ? '<th>Equipe</th>' : ''}<th>Pontos</th><th>Acerto</th><th>Status</th><th></th></tr>
      ${s.jogadores.map((p) => {
        const a = rel[p.pid];
        return `<tr><td>${who(p, 'sm')}</td>
          ${eq.length ? `<td><select class="input" style="width:auto;padding:5px 8px;font-size:14px" data-c="equipe" data-pid="${p.pid}" data-sync>${eq.map((t) => `<option value="${t.i}" ${p.team === t.i ? 'selected' : ''}>${t.emoji} ${esc(t.nome)}</option>`).join('')}</select></td>` : ''}
          <td><b>${p.score}</b></td><td>${a ? `${Math.round((100 * a.certas) / a.total)}% (${a.certas}/${a.total})` : '<span class="dim">—</span>'}</td>
          <td>${p.connected ? '<span class="pill green">online</span>' : '<span class="pill red">offline</span>'}</td>
          <td class="row" style="flex-wrap:nowrap"><button class="btn xs" data-a="renomear" data-pid="${p.pid}" data-name="${esc(p.name)}">✏️ Renomear</button><button class="btn xs" data-a="expulsar" data-pid="${p.pid}" data-name="${esc(p.name)}">🚫 Remover</button></td></tr>`;
      }).join('')}</table>` : '<p class="muted center">Ninguém entrou ainda. Mostre o QR code no telão!</p>'}</div>`;
  },

  // ---------------------------------------------------------------- perguntas
  perguntas(s, app) {
    const m = s.professor.minhas;
    const texto = app.local.rascunho ?? (m.texto || store.get('roda-minhas', ''));
    return `<div class="card stack">
      <h3 style="margin:0">✍️ Suas perguntas, do jeito que você escreve</h3>
      <p class="muted" style="margin:0">Uma pergunta por linha. Elas entram em <b>Verdade ou Mito</b>, <b>Subindo a Escada</b> e <b>Bateu, Respondeu!</b>, misturadas com o banco, ou sozinhas se você marcar a opção abaixo.</p>
      <div class="ctx"># Múltipla escolha: separe com ; e marque a certa com *
Qual atalho desfaz a última ação? ; *Ctrl + Z ; Ctrl + Y ; Ctrl + X
# Explicação (opcional) depois de &gt;&gt;
Qual função soma um intervalo? ; =MÉDIA() ; *=SOMA() ; =MÁXIMO() &gt;&gt; =SOMA(A1:A5) soma de A1 até A5.
# Verdade ou mito: comece com V: ou F:
V: O roteador liga a rede da empresa à internet.
F: Todo programa gratuito pode ser usado em qualquer empresa. &gt;&gt; Depende da licença.</div>
      <form data-f="perguntas" class="stack">
        <textarea class="input" name="texto" data-c="rascunho" placeholder="Cole ou escreva suas perguntas aqui">${esc(texto)}</textarea>
        <div class="row"><button class="btn yellow">Salvar perguntas</button>
          <span class="pill green">${m.mcq} de múltipla escolha</span><span class="pill green">${m.vf} de verdade ou mito</span></div>
      </form>
      ${m.erros.length ? `<div class="card soft"><b>Linhas com problema:</b><ul style="margin:6px 0 0">${m.erros.map((e) => `<li>${esc(e)}</li>`).join('')}</ul></div>` : ''}
      <label class="check"><input type="checkbox" data-c="soMinhas" data-sync ${s.sala.settings.soMinhas ? 'checked' : ''}> Usar só as minhas perguntas (quando houver)</label>
      <p class="dim" style="margin:0;font-size:13px">As perguntas ficam guardadas neste navegador para as próximas aulas.</p>
    </div>`;
  },

  // ---------------------------------------------------------------- ajustes
  ajustes(s) {
    const st = s.sala.settings;
    const cont = s.professor.contagem;
    const seg = (k, opts) => `<div class="seg">${opts.map(([v, l]) => `<button class="${cls(String(st[k]) === String(v) && 'on')}" data-a="cfg" data-k="${k}" data-v="${v}">${l}</button>`).join('')}</div>`;
    const total = (t) => Object.values(cont[t] || {}).reduce((a, b) => a + b, 0);
    return `<div class="card stack">
        <div class="row between"><h3 style="margin:0">Temas das perguntas</h3><div class="row"><button class="btn xs" data-a="temas-todos">Todos</button><button class="btn xs" data-a="temas-nenhum">Nenhum</button></div></div>
        <div class="grid2" style="grid-template-columns:repeat(auto-fill,minmax(220px,1fr))">${s.professor.temas.map((t) => `<label class="check"><input type="checkbox" data-c="tema" data-tema="${t.id}" data-sync ${st.temas.includes(t.id) ? 'checked' : ''}> ${t.emoji} ${esc(t.nome)} <span class="dim" style="margin-left:auto">${total(t.id)}</span></label>`).join('')}</div>
        <p class="dim" style="margin:0;font-size:13px">O número é quantos itens o banco tem no tema. Se faltar item num jogo, ele completa com outros temas.</p>
      </div>
      <div class="card stack">
        <div><label class="lab">Dificuldade</label>${seg('dificuldade', [['misto', 'Misturada'], [1, '🟢 Fácil'], [2, '🟡 Média'], [3, '🔴 Difícil']])}</div>
        <div><label class="lab">Equipes</label>${seg('equipes', [[0, 'Sem equipes'], [2, '2 equipes'], [3, '3 equipes'], [4, '4 equipes']])}
          <p class="dim" style="margin:6px 0 0;font-size:13px">O Bateu, Respondeu! sempre joga em equipes. Os alunos são distribuídos sozinhos; ajuste na aba Alunos.</p></div>
        <div><label class="lab">Tempo para responder</label>${seg('tempo', [[0.75, 'Rápido'], [1, 'Normal'], [1.5, 'Mais tempo'], [2, 'Bem mais tempo']])}</div>
        <div><label class="lab">Ritmo</label>${seg('ritmo', [['auto', 'Automático'], ['professor', 'Eu avanço cada tela']])}
          <p class="dim" style="margin:6px 0 0;font-size:13px">"Eu avanço" é bom para parar e explicar cada resposta com a turma.</p></div>
        <label class="check"><input type="checkbox" data-c="bobo" data-sync ${st.bobo ? 'checked' : ''}> 🤡 Roda do Bobo no fim de cada jogo</label>
        <label class="check"><input type="checkbox" data-c="reacoes" data-sync ${st.reacoes ? 'checked' : ''}> 😂 Reações dos alunos no telão</label>
        <label class="check"><input type="checkbox" data-c="travada" data-sync ${st.travada ? 'checked' : ''}> 🔒 Sala trancada (ninguém novo entra)</label>
      </div>
      <div class="card stack"><h3 style="margin:0">Encerrar</h3><p class="muted" style="margin:0">Baixe o relatório antes: depois de encerrar, a sala some do servidor (o resumo fica salvo neste navegador).</p>
        <div class="row"><button class="btn red" data-a="fecharSala">Encerrar a sala</button></div></div>`;
  },

  modal(s, kind) {
    if (kind !== 'convite') return '';
    const link = joinLink(s.sala.code);
    return `<div class="modal-bg" data-a="fechar-modal"><div class="modal stack" data-stop>
      <div class="row between"><h2 style="margin:0">Convide a turma</h2><button class="btn sm ghost" data-a="fechar-modal">✕</button></div>
      <img class="qr" src="${apiUrl('/api/qr?d=' + encodeURIComponent(link))}" alt="QR code">
      <div class="center"><div class="code" style="font-family:var(--display);font-size:56px;font-weight:800;letter-spacing:8px;color:var(--yellow);line-height:1">${esc(s.sala.code)}</div></div>
      <div class="link-box"><input class="input" readonly value="${esc(link)}" id="link-sala"><button class="btn" data-a="copiar">📋 Copiar</button></div>
      <p class="muted" style="margin:0">Mande o link no grupo da turma ou mostre o QR code no telão. Quem estiver em casa também consegue jogar.</p>
    </div></div>`;
  },

  // ---------------------------------------------------------------- ações
  onAction(a, d, app) {
    const L = app.local;
    const cmd = (c, extra = {}) => app.send({ t: 'cmd', c, ...extra });
    const saveAula = () => store.set('roda-aula', L.aula);
    const s = app.state;
    switch (a) {
      case 'criar': return app.createRoom();
      case 'retomar': return app.resumeRoom();
      case 'tab': L.tab = d.tab; return app.render();
      case 'telao': {
        const prof = store.get('roda-prof');
        window.open(`${location.pathname}${location.search}#/telao/${prof.code}/${prof.screenKey}`, 'roda-telao', 'popup=yes,width=1280,height=760');
        return;
      }
      case 'convite': L.modal = 'convite'; return app.render();
      case 'fechar-modal': L.modal = null; return app.render();
      case 'copiar': {
        const el = document.getElementById('link-sala');
        navigator.clipboard?.writeText(el.value).then(() => app.toast('Link copiado!', true), () => { el.select(); document.execCommand('copy'); });
        return;
      }
      case 'som': return app.toggleSound();
      case 'iniciar': return cmd('iniciar', { jogo: d.jogo, rodadas: L.rodadas?.[d.jogo] });
      case 'aula-add': {
        const g = s.professor.catalogo.find((x) => x.id === d.jogo);
        L.aula.push({ jogo: d.jogo, rodadas: L.rodadas?.[d.jogo] ?? g.rodadas });
        saveAula();
        return app.render();
      }
      case 'aula-up': case 'aula-down': {
        const i = Number(d.i), k = a === 'aula-up' ? i - 1 : i + 1;
        [L.aula[i], L.aula[k]] = [L.aula[k], L.aula[i]];
        saveAula();
        return app.render();
      }
      case 'aula-del': L.aula.splice(Number(d.i), 1); saveAula(); return app.render();
      case 'aula-limpar': L.aula = []; saveAula(); return app.render();
      case 'preset': L.aula = PRESETS[Number(d.i)].lista.map((x) => ({ ...x })); saveAula(); return app.render();
      case 'aula-iniciar': return cmd('aula', { lista: L.aula });
      case 'proximo': case 'pausar': case 'retomar': case 'sortearEquipes': case 'fecharRoleta': return cmd(a);
      case 'encerrar': return cmd('encerrar');
      case 'cancelar': if (confirm('Cancelar este jogo e voltar ao lobby? Os pontos já ganhos ficam.')) cmd('cancelar'); return;
      case 'roleta': return cmd('roleta', { modo: d.modo });
      case 'zerar': if (confirm('Zerar os pontos de todo mundo? O relatório continua.')) cmd('zerar'); return;
      case 'cfg': {
        const v = d.v;
        const num = ['dificuldade', 'equipes', 'tempo'].includes(d.k) && v !== 'misto' ? Number(v) : v;
        return cmd('config', { settings: { [d.k]: d.k === 'travada' ? v === '1' : num } });
      }
      case 'temas-todos': return cmd('config', { settings: { temas: s.professor.temas.map((t) => t.id) } });
      case 'temas-nenhum': return cmd('config', { settings: { temas: [] } });
      case 'renomear': {
        const n = prompt(`Novo nome para ${d.name}:`, d.name);
        if (n && n.trim()) cmd('renomear', { pid: d.pid, name: n.trim() });
        return;
      }
      case 'expulsar': if (confirm(`Remover ${d.name} da sala?`)) cmd('expulsar', { pid: d.pid }); return;
      case 'csv': return cmd('csv');
      case 'imprimir': L.tab = 'relatorio'; app.render(); setTimeout(() => print(), 100); return;
      case 'fecharSala':
        if (!confirm('Encerrar a sala para todo mundo? Baixe o relatório antes, se quiser a planilha completa.')) return;
        saveReport(s, true);
        cmd('fecharSala');
        store.del('roda-prof');
        app.state = null;
        location.hash = '#/';
    }
  },

  onChange(c, el, app) {
    const s = app.state;
    const cmd = (settings) => app.send({ t: 'cmd', c: 'config', settings });
    if (c === 'rodadas') { app.local.rodadas[el.dataset.jogo] = Number(el.value); return; }
    if (c === 'equipe') return app.send({ t: 'cmd', c: 'equipe', pid: el.dataset.pid, team: Number(el.value) });
    if (c === 'tema') {
      const set = new Set(s.sala.settings.temas);
      el.checked ? set.add(el.dataset.tema) : set.delete(el.dataset.tema);
      return cmd({ temas: [...set] });
    }
    if (['bobo', 'reacoes', 'travada', 'soMinhas'].includes(c)) return cmd({ [c]: el.checked });
    if (c === 'rascunho') { app.local.rascunho = el.value; }
  },

  onSubmit(f, data, app) {
    if (f === 'perguntas') {
      const texto = String(data.get('texto') || '');
      store.set('roda-minhas', texto);
      app.local.rascunho = null;
      app.send({ t: 'cmd', c: 'perguntas', texto });
      app.toast('Perguntas salvas!', true);
    }
  },

  summaryCsv,
};
