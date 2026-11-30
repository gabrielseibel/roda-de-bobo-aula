// Telas de cada jogo. Cada jogo tem:
//   aluno(j, ctx)  — o celular do aluno (com botões)
//   palco(j, ctx)  — o telão (e a prévia no painel do professor)
//   prof(j, ctx)   — informações só do professor: gabarito e quem já respondeu
// ctx = { s: estado completo, local: estado local da rodada (seleções, rascunhos) }
import { esc, cls, timerHtml } from './dom.js';
import { options, answered, expBox, roundHead, avatar, who, teamBadge, teamsBoard, team, temaTag, SHAPES } from './ui.js';

const T = (j) => timerHtml(j, j.duracao);
const fora = '<div class="feedback wait"><div class="big">⏳</div><p>Você entra na próxima rodada. Acompanhe pelo telão!</p></div>';
const espera = (txt = 'Resposta enviada!') => `<div class="feedback wait"><div class="big">👍</div><p><b>${esc(txt)}</b><br><span class="muted">Aguarde os colegas…</span></p></div>`;
const ganhou = (pts, txtOk = 'Acertou!', txtNo = 'Não foi dessa vez') => pts > 0
  ? `<div class="feedback ok"><div class="big">${esc(txtOk)}</div><p class="pill yellow" style="font-size:18px">+${pts} pontos</p></div>`
  : `<div class="feedback no"><div class="big">${esc(txtNo)}</div><p class="muted">Leia a explicação e se prepare para a próxima!</p></div>`;
const letra = (i) => SHAPES[i] + ' ' + 'ABCDEF'[i];

/** Grade de alunos com o status da rodada (painel do professor). */
export function statusGrid(s, quem, { ok = (q) => q?.ok, label = () => '' } = {}) {
  const players = s.jogadores;
  return `<div class="status-grid">${players.map((p) => {
    const q = quem?.[p.pid];
    const st = q == null ? '' : ok(q) === true ? 'ok' : ok(q) === false ? 'no' : 'done';
    const mark = q == null ? '…' : st === 'ok' ? '✅' : st === 'no' ? '❌' : '✋';
    return `<div class="${cls('sg', st, !p.connected && 'off')}">${avatar(p.avatar, 'sm', !p.connected)}<span class="nm">${esc(p.name)}</span><span class="mark">${label(q) || mark}</span></div>`;
  }).join('')}</div>`;
}

// ---------------------------------------------------------------- Verdade ou Mito
const vf = {
  aluno(j) {
    if (j.joga === false) return fora;
    const btns = (picked, certo) => `<div class="opts vf">
      ${[true, false].map((val, k) => {
        const state = certo != null ? (val === certo ? 'right' : val === picked ? 'wrong' : 'faded') : picked != null ? (val === picked ? 'picked' : 'faded') : '';
        const tag = picked == null && certo == null ? 'button' : 'div';
        return `<${tag} class="${cls('opt', state)}" data-i="${k === 0 ? 3 : 0}" ${tag === 'button' ? `data-a="resposta" data-v="${val ? 1 : 0}"` : ''}>
          <span class="shape">${val ? '✔' : '✘'}</span><span>${esc(j.labels[k])}</span></${tag}>`;
      }).join('')}</div>`;
    if (j.phase === 'pergunta') return `${roundHead(j, j.tema)}${T(j)}<div class="question">${esc(j.q)}</div>${btns(j.minha, null)}${j.minha != null ? espera() : ''}`;
    return `${roundHead(j, j.tema)}${ganhou(j.ganhei, 'Acertou!', j.minha == null ? 'Sem resposta' : 'Errou!')}
      <div class="question">${esc(j.q)}</div>${btns(j.minha, j.certo)}${expBox(j.exp)}`;
  },
  palco(j) {
    const done = j.phase === 'resultado';
    const opts = [true, false].map((val, k) => {
      const state = done ? (val === j.certo ? 'right' : 'faded') : '';
      return `<div class="${cls('opt', state)}" data-i="${k === 0 ? 3 : 0}"><span class="shape">${val ? '✔' : '✘'}</span><span>${esc(j.labels[k])}</span>${j.contagem ? `<span class="count">${val ? j.contagem.v : j.contagem.f}</span>` : ''}</div>`;
    }).join('');
    return `${roundHead(j, j.tema)}${done ? '' : T(j)}<div class="question">${esc(j.q)}</div><div class="opts vf">${opts}</div>
      ${done ? expBox(j.exp) + topRodada(j.top) : answered(j.respondidos, j.total)}`;
  },
  prof(j, { s }) {
    const done = j.phase === 'resultado';
    return `${done ? '' : `<div class="key">${j.labels[0]} ou ${j.labels[1]}? A resposta aparece no fim da rodada.</div>`}
      ${statusGrid(s, j.quem, { label: (q) => (q && !done ? (q.v ? '✔' : '✘') : '') })}`;
  },
};

function topRodada(top) {
  if (!top?.length) return '';
  return `<div class="row" style="justify-content:center">${top.map((t) => `<span class="pill">${avatar(t.avatar, 'sm')} ${esc(t.name)} +${t.pts}</span>`).join('')}</div>`;
}

// ---------------------------------------------------------------- Subindo a Escada
function miniLadder(j, level) {
  return `<div class="mini-ladder">${j.degraus.map((_, k) => `<i class="${cls(k < level && 'done', k === j.degrau - 1 && 'now')}"></i>`).join('')}</div>`;
}
const escada = {
  aluno(j) {
    if (!j.q) return '';
    const eu = j.eu;
    const saiu = eu.status !== 'subindo' && !(j.phase === 'resultado' && j.resultado);
    if (eu.status === 'caiu' && j.phase !== 'resultado') return `<div class="feedback no"><div class="big">Você caiu da escada</div><p>Saiu com <b>${eu.final} pontos</b>. Assista os colegas até o topo!</p></div>`;
    if ((eu.status === 'parou' || eu.status === 'topo') && saiu) return `<div class="feedback ok"><div class="big">${eu.status === 'topo' ? '🏆 Topo!' : 'Você parou'}</div><p>Garantiu <b>${eu.final} pontos</b>. Agora é torcer!</p></div>`;
    if (j.joga === false && j.phase !== 'resultado') return fora;
    const head = `${roundHead(j, j.tema)}${miniLadder(j, eu.level)}
      <div class="row between"><span class="pill yellow">Vale ${j.vale}</span><span class="pill green">Garantido ${eu.garantido}</span><span class="pill red">Se errar: ${eu.seCair}</span></div>`;
    if (j.phase === 'pergunta') {
      const m = j.minha;
      if (m) return `${head}${T(j)}<div class="question">${esc(j.q)}</div>${m.parou ? espera(`Você parou com ${eu.garantido} pontos`) : m.pulou ? espera('Pulou! Você sobe sem responder.') : options(j.o, { picked: m.i })}`;
      return `${head}${T(j)}<div class="question">${esc(j.q)}</div>${j.ctx ? `<div class="ctx">${esc(j.ctx)}</div>` : ''}
        ${options(j.o, { act: 'resposta', cut: j.cortadas })}
        <div class="helps">
          <button class="btn sm" data-a="ajuda" data-h="cortar" ${eu.ajudas.cortar ? '' : 'disabled'}>✂️ Cortar 2</button>
          <button class="btn sm" data-a="ajuda" data-h="pular" ${eu.ajudas.pular ? '' : 'disabled'}>⏭️ Pular</button>
          <span class="spacer"></span>
          <button class="btn sm yellow" data-a="parar">✋ Parar com ${eu.garantido}</button>
        </div>`;
    }
    const res = j.resultado;
    const msg = { subiu: ganhou(j.vale, 'Subiu! 🪜'), pulou: '<div class="feedback ok"><div class="big">Pulou ⏭️</div></div>', caiu: `<div class="feedback no"><div class="big">Caiu! 😱</div><p>Você sai com ${eu.final} pontos.</p></div>`, parou: `<div class="feedback ok"><div class="big">Parou ✋</div><p>Você leva ${eu.final} pontos.</p></div>` }[res] || '';
    return `${head}${msg}<div class="question">${esc(j.q)}</div>${options(j.o, { picked: j.minha?.i, correct: j.certa })}${expBox(j.exp)}`;
  },
  palco(j) {
    if (!j.q) return '';
    const done = j.phase === 'resultado';
    const faces = (lvl) => (j.naEscada || []).filter((p) => p.level === lvl && (p.status === 'subindo' || p.status === 'topo')).slice(0, 14).map((p) => avatar(p.avatar)).join('');
    const ladder = `<div class="ladder"><div class="rung"><span>Largada</span><span class="faces">${faces(0)}</span></div>
      ${j.degraus.map((v, k) => `<div class="${cls('rung', k + 1 < j.degrau && 'done', k + 1 === j.degrau && 'now')}"><span>${k + 1}º · ${v}</span><span class="faces">${faces(k + 1)}</span></div>`).join('')}</div>`;
    return `<div class="split"><div class="stack">${roundHead(j, j.tema)}${done ? '' : T(j)}
      <div class="question">${esc(j.q)}</div>${j.ctx ? `<div class="ctx">${esc(j.ctx)}</div>` : ''}
      ${options(j.o, { correct: done ? j.certa : null, dist: done ? j.dist : null })}
      ${done ? expBox(j.exp) : answered(j.respondidos, j.total)}</div>
      <div class="stack"><div class="row"><span class="pill green">🧗 ${j.status.subindo} subindo</span><span class="pill">✋ ${j.status.parou} pararam</span><span class="pill red">😱 ${j.status.caiu} caíram</span></div>${ladder}</div></div>`;
  },
  prof(j, { s }) {
    if (!j.q) return '';
    return `<div class="key">Resposta: ${j.certa != null ? letra(j.certa) + ' · ' + esc(j.o[j.certa]) : 'aparece no resultado'}</div>
      ${statusGrid(s, j.quem, { label: (q) => (q?.parou ? '✋' : q?.pulou ? '⏭️' : q && q.ok == null ? SHAPES[q.i] : '') })}`;
  },
};

// ---------------------------------------------------------------- Bateu, Respondeu!
const bateu = {
  aluno(j, { s }) {
    const minha = teamBadge(s, j.minhaEquipe);
    const head = `${roundHead(j, j.tema)}<div class="row between">${minha}</div>`;
    const q = `<div class="question">${esc(j.q)}</div>${j.ctx ? `<div class="ctx">${esc(j.ctx)}</div>` : ''}`;
    if (j.minhaEquipe == null) return `${head}<div class="feedback wait">Você ainda não está em uma equipe. Peça ao professor!</div>`;
    if (j.phase === 'leitura') return `${head}${q}<button class="buzzer" disabled>Prepare…</button><p class="center muted">Leia a pergunta. A campainha já vai liberar!</p>`;
    if (j.phase === 'campainha') return `${head}${q}${j.bati ? '<button class="buzzer" disabled>Bateu! 🔔</button>' : '<button class="buzzer" data-a="campainha">BATE!</button>'}${T(j)}`;
    if (j.phase === 'resposta') {
      const holder = team(s, j.holder);
      if (j.minhaVez) return `${head}<div class="feedback ok"><div class="big">Sua equipe está com a pergunta!</div><p>Qualquer um da equipe pode responder. Combinem rápido!</p></div>${T(j)}${q}
        ${options(j.o, { act: 'resposta' })}
        ${j.podePassar ? `<button class="btn full pink big" data-a="passar">${j.passes === 0 ? '➡️ Passar para a outra equipe' : '↩️ Repassar de volta'}</button>` : '<p class="center muted">Não dá mais para passar: tem que responder!</p>'}`;
      return `${head}<div class="feedback wait"><div class="big">${holder?.emoji || ''} ${esc(holder?.nome || '')}</div><p>está com a pergunta…</p></div>${T(j)}${q}${options(j.o)}`;
    }
    const oc = j.outcome || {};
    const myTeamLost = oc.torta === j.minhaEquipe && oc.tipo !== 'ninguem';
    const msg = oc.tipo === 'ninguem' ? '<div class="feedback wait"><div class="big">Ninguém bateu 😴</div></div>'
      : oc.winnerTeam === j.minhaEquipe ? `<div class="feedback ok"><div class="big">Ponto para a sua equipe! 🎉</div><p>+100</p></div>`
      : myTeamLost ? '<div class="pie">🥧</div><div class="feedback no"><div class="big">Torta na cara!</div></div>'
      : '<div class="feedback wait"><div class="big">Ponto para a outra equipe</div></div>';
    return `${head}${msg}${q}${j.o ? options(j.o, { picked: j.answer?.i, correct: j.certa }) : ''}${expBox(j.exp)}`;
  },
  palco(j, { s }) {
    const q = `<div class="question">${esc(j.q)}</div>${j.ctx ? `<div class="ctx">${esc(j.ctx)}</div>` : ''}`;
    const holder = j.holder != null ? team(s, j.holder) : null;
    let banner = '';
    if (j.phase === 'leitura') banner = '<div class="feedback wait"><div class="big">📖 Leiam a pergunta…</div></div>';
    if (j.phase === 'campainha') banner = '<div class="feedback ok"><div class="big">🔔 CAMPAINHA LIBERADA!</div></div>';
    if (j.phase === 'resposta') banner = `<div class="feedback ok" style="border-color:${holder?.cor}"><div class="big">${holder?.emoji} ${esc(holder?.nome)} está com a pergunta</div>
      <p>${j.buzzer ? `🔔 ${esc(j.buzzer.name)} bateu em ${(j.buzzer.ms / 1000).toFixed(1)} s` : ''}${(j.passeLog || []).map((p) => ` · ${esc(team(s, p.de)?.nome)} ${j.passes > 1 && p === j.passeLog[1] ? 'repassou' : 'passou'}`).join('')}</p></div>`;
    if (j.phase === 'resultado') {
      const oc = j.outcome || {};
      const win = oc.winnerTeam != null ? team(s, oc.winnerTeam) : null;
      const lost = oc.torta != null ? team(s, oc.torta) : null;
      banner = oc.tipo === 'ninguem' ? '<div class="feedback wait"><div class="big">Ninguém bateu 😴</div></div>'
        : oc.tipo === 'acertou' ? `<div class="feedback ok"><div class="big">✅ ${esc(j.answer?.name)} acertou! +100 para ${esc(win?.nome)}</div></div>`
        : `<div class="pie">🥧</div><div class="feedback no"><div class="big">${oc.tipo === 'tempo' ? '⏰ Tempo esgotado' : '❌ Errou'}! Torta no ${esc(lost?.nome)}</div><p>${win ? `+100 para ${esc(win.nome)}` : 'Ninguém pontua'}</p></div>`;
    }
    return `${roundHead(j, j.tema)}${['campainha', 'resposta'].includes(j.phase) ? T(j) : ''}${banner}${q}
      ${j.o ? options(j.o, { correct: j.phase === 'resultado' ? j.certa : null, picked: j.phase === 'resultado' ? j.answer?.i : null }) : ''}
      ${j.phase === 'resultado' ? expBox(j.exp) : ''}${teamsBoard(s.sala.equipes)}`;
  },
  prof(j) {
    return `<div class="key">Resposta: ${letra(j.certa)} · ${esc(j.o?.[j.certa])}</div>`;
  },
};

// ---------------------------------------------------------------- Linha do Tempo
function timeline(list, { slots = false, picked = null, dist = null, certos = null, disabled = false } = {}) {
  const parts = [];
  const slot = (k) => {
    if (!slots) return '<div class="tl-gap"></div>';
    const on = picked === k;
    const okc = certos?.[k];
    const label = k === 0 ? `Antes de ${list[0]?.y ?? ''}` : k === list.length ? `Depois de ${list[k - 1].y}` : `Entre ${list[k - 1].y} e ${list[k].y}`;
    const tag = disabled ? 'div' : 'button';
    return `<${tag} class="${cls('tl-slot', on && 'on', okc && 'ok')}" ${tag === 'button' ? `data-a="slot" data-slot="${k}"` : ''}>${on ? '👉 ' : '＋ '}${label}${dist ? `<span class="n">${dist[k]}</span>` : ''}</${tag}>`;
  };
  list.forEach((e, k) => { parts.push(slot(k)); parts.push(`<div class="${cls('tl-event', e.novo && 'novo')}"><span class="yr">${e.y}</span><span>${esc(e.t)}</span></div>`); });
  parts.push(slot(list.length));
  return `<div class="timeline">${parts.join('')}</div>`;
}
const linha = {
  aluno(j) {
    if (!j.card) return '';
    if (j.joga === false && j.phase === 'encaixe') return fora;
    if (j.phase === 'encaixe') return `${roundHead(j, j.card.tema)}${T(j)}<div class="card-event">${esc(j.card.t)}</div>
      <p class="center muted">${j.minha == null ? 'Toque onde esse acontecimento entra na linha:' : 'Escolha feita! Aguarde os colegas…'}</p>
      ${timeline(j.linha, { slots: true, picked: j.minha, disabled: j.minha != null })}`;
    return `${roundHead(j, j.card.tema)}${ganhou(j.ganhei, 'Encaixou!', j.minha == null ? 'Sem resposta' : 'Fora do lugar')}
      <div class="card-event">${esc(j.card.t)} · <span style="color:var(--yellow)">${j.card.y}</span></div>${timeline(j.final)}`;
  },
  palco(j) {
    if (!j.card) return '';
    const done = j.phase === 'resultado';
    return `${roundHead(j, j.card.tema)}${done ? '' : T(j)}<div class="card-event">${esc(j.card.t)}${done ? ` · <span style="color:var(--yellow)">${j.card.y}</span>` : ' · <span style="color:var(--yellow)">????</span>'}</div>
      ${done ? `<p class="center"><b>${j.acertos}</b> de ${j.total} encaixaram certo</p>${timeline(j.final)}` : `${answered(j.respondidos, j.total)}${timeline(j.linha)}`}`;
  },
  prof(j) {
    if (!j.card) return '';
    return `<div class="key">Ano: ${j.card.y ?? ''}</div>${timeline(j.linha, { slots: true, dist: j.dist, certos: j.slotsCertos, disabled: true })}`;
  },
};

// ---------------------------------------------------------------- Ordem Certa
const ordem = {
  aluno(j, { local }) {
    if (j.joga === false && j.phase === 'ordenar') return fora;
    if (j.phase === 'ordenar') {
      if (j.enviei) {
        const byK = Object.fromEntries(j.itens.map((x) => [x.k, x.txt]));
        return `${roundHead(j, j.tema)}${T(j)}<div class="question">${esc(j.t)}</div>${espera('Ordem enviada!')}
          <div class="order-pick">${(j.minha || []).map((k, p) => `<button class="on" disabled><span class="n">${p + 1}</span>${esc(byK[k])}</button>`).join('')}</div>`;
      }
      const sel = local.sel || [];
      return `${roundHead(j, j.tema)}${T(j)}<div class="question">${esc(j.t)}</div>
        <p class="muted center">Toque na ordem certa: o primeiro que tocar é o 1º.</p>
        <div class="order-pick">${j.itens.map((x) => {
          const pos = sel.indexOf(x.k);
          return `<button class="${cls(pos >= 0 && 'on')}" data-a="ordem-toque" data-k="${x.k}"><span class="n">${pos >= 0 ? pos + 1 : ''}</span>${esc(x.txt)}</button>`;
        }).join('')}</div>
        <div class="row"><button class="btn ghost" data-a="ordem-limpar" ${sel.length ? '' : 'disabled'}>Limpar</button><span class="spacer"></span>
        <button class="btn green big" data-a="ordem-enviar" ${sel.length === j.itens.length ? '' : 'disabled'}>Enviar ✔</button></div>`;
    }
    return `${roundHead(j, j.tema)}${ganhou(j.ganhei, j.certos === j.certa?.length ? 'Ordem perfeita! 🎯' : `${j.certos} no lugar certo`, j.minhaTxt ? 'Nenhum no lugar' : 'Sem resposta')}
      <div class="question">${esc(j.t)}</div>
      <div class="grid2"><div><b>A sua ordem</b><div class="order-pick">${(j.minhaTxt || []).map((x, p) => `<button class="${x.ok ? 'ok' : 'no'}" disabled><span class="n">${p + 1}</span>${esc(x.txt)} ${x.ok ? '✅' : '❌'}</button>`).join('') || '<p class="muted">—</p>'}</div></div>
      <div><b>A ordem certa</b><div class="order-pick">${(j.certa || []).map((t, p) => `<button class="ok" disabled><span class="n">${p + 1}</span>${esc(t)}</button>`).join('')}</div></div></div>${expBox(j.exp)}`;
  },
  palco(j) {
    const done = j.phase === 'resultado';
    if (!done) return `${roundHead(j, j.tema)}${T(j)}<div class="question">${esc(j.t)}</div>
      <div class="order-pick">${j.itens.map((x) => `<button disabled><span class="n">?</span>${esc(x.txt)}</button>`).join('')}</div>${answered(j.respondidos, j.total, 'enviaram')}`;
    return `${roundHead(j, j.tema)}<div class="question">${esc(j.t)}</div>
      <div class="order-pick">${j.certa.map((t, p) => `<button class="ok" disabled><span class="n">${p + 1}</span>${esc(t)}<span class="spacer"></span><span class="pill">${j.porPosicao?.[p] ?? 0} acertaram</span></button>`).join('')}</div>
      <p class="center"><b>${j.perfeitos}</b> fizeram a ordem perfeita</p>${expBox(j.exp)}${topRodada(j.top)}`;
  },
  prof(j) {
    if (j.phase === 'resultado') return '';
    const certa = [...j.itens].sort((a, b) => a.i - b.i).map((x) => x.txt);
    return `<div class="key">${certa.map((t, p) => `${p + 1}. ${esc(t)}`).join(' · ')}</div>`;
  },
};

// ---------------------------------------------------------------- Embaralhou!
function tiles(j) {
  return `<div class="tiles">${j.letras.map((l, k) => `<span class="tile" style="animation-delay:${k * 40}ms">${esc(l)}</span>`).join('')}</div>`;
}
function slotsRow(j) {
  return `<div class="slots">${Array.from({ length: j.tamanho }, (_, k) => {
    const ch = j.palavra ? [...j.palavra.toUpperCase()].filter((c) => /[A-ZÀ-Ý]/i.test(c))[k] : k === 0 ? j.primeira : k === j.tamanho - 1 ? j.ultima : null;
    return `<span>${esc(ch || '')}</span>`;
  }).join('')}</div>`;
}
const etapas = (j) => `<div class="row" style="justify-content:center">${[1, 2, 3].map((e) => `<span class="${cls('pill', e === j.etapa && 'yellow')}">${e === 1 ? 'Dica' : e === 2 ? '1ª letra' : 'Última letra'} · ${[100, 70, 40][e - 1]}</span>`).join('')}</div>`;
const embaralha = {
  aluno(j) {
    if (j.joga === false && j.phase === 'chute') return fora;
    const head = `${roundHead(j, j.tema)}`;
    if (j.phase === 'chute') {
      if (j.acertei) return `${head}${T(j)}<div class="feedback ok"><div class="big">Acertou! 🎉</div><p>Agora espere os colegas…</p></div>${slotsRow({ ...j, palavra: null })}`;
      return `${head}${T(j)}${etapas(j)}<p class="center" style="font-size:19px;font-weight:800">💡 ${esc(j.dica)}</p>${tiles(j)}${slotsRow(j)}
        <form data-f="chute" class="row" autocomplete="off">
          <input class="input" name="txt" maxlength="40" placeholder="Seu chute" autocapitalize="characters" autocorrect="off" spellcheck="false" style="flex:1">
          <button class="btn yellow big">Chutar</button>
        </form>
        ${j.ultimo && !j.acertei ? `<p class="center muted">❌ "${esc(j.ultimo)}" não é. Tente de novo! (${j.tentativas} tentativa${j.tentativas === 1 ? '' : 's'})</p>` : ''}`;
    }
    return `${head}${ganhou(j.ganhei)}<div class="secret"><div class="w">${esc(j.palavra)}</div><p>${esc(j.dica)}</p></div>`;
  },
  palco(j) {
    const done = j.phase === 'resultado';
    return `${roundHead(j, j.tema)}${done ? '' : T(j) + etapas(j)}<p class="center question" style="font-size:1.3em">💡 ${esc(j.dica)}</p>
      ${done ? `<div class="secret"><div class="w">${esc(j.palavra)}</div></div>` : tiles(j) + slotsRow({ ...j, palavra: null })}
      <p class="center"><b>${j.acertaram}</b> de ${j.total} acertaram${j.primeiro ? ` · primeiro: <b>${esc(j.primeiro)}</b> ⚡` : ''}</p>
      <div class="row" style="justify-content:center">${(j.quemAcertou || []).slice(0, 12).map((p) => `<span class="pill">${avatar(p.avatar, 'sm')} ${esc(p.name)}</span>`).join('')}</div>`;
  },
  prof(j) {
    return `<div class="key">${esc(j.palavra)}</div>
      ${j.chutes?.length ? `<div class="list">${j.chutes.map((c) => `<div class="li"><b>${esc(c.name)}</b><span class="muted">${c.ok ? '✅ acertou' : `"${esc(c.ultimo)}"`}</span><span class="pts">${c.n}×</span></div>`).join('')}</div>` : ''}`;
  },
};

// ---------------------------------------------------------------- Impostor
const impostor = {
  aluno(j, { s }) {
    if (j.joga === false && j.phase !== 'resultado') return fora;
    const head = `${roundHead(j, j.tema)}`;
    const secret = j.souImpostor
      ? `<div class="secret imp"><div style="font-size:44px">🕵️</div><div class="w">IMPOSTOR</div><p>Você não sabe o termo! O tema é <b>${esc(j.temaNome)}</b>. Disfarce bem.</p></div>`
      : `<div class="secret"><p class="muted">O termo é</p><div class="w">${esc(j.palavraMinha)}</div><p>Tema: ${esc(j.temaNome)}</p></div>`;
    if (j.phase === 'palavra') return `${head}${T(j)}${secret}<p class="center muted">Não mostre a tela para ninguém! 🤫</p>`;
    if (j.phase === 'dicas') return `${head}${T(j)}${secret}
      ${j.minhaDica ? espera(`Sua dica: ${j.minhaDica}`) : `<form data-f="dica" class="stack" autocomplete="off">
        <label class="lab">Sua dica (uma palavra só):</label>
        <div class="row"><input class="input" name="txt" maxlength="20" placeholder="Ex.: proteção" style="flex:1" autocorrect="off"><button class="btn yellow big">Enviar</button></div>
        <p class="muted">Nem óbvia demais (o impostor descobre), nem vaga demais (acham que é você).</p></form>`}`;
    if (j.phase === 'votacao') return `${head}${T(j)}<h3 class="center" style="margin:0">Quem é o impostor? 🕵️</h3>
      <div class="clues">${j.dicas.map((d) => {
        const isMe = d.pid === s.eu?.pid;
        return `<button class="${cls('clue', j.meuVoto === d.pid && 'on')}" ${j.meuVoto || isMe ? 'disabled' : ''} data-a="voto" data-pid="${d.pid}">${avatar(d.avatar, 'sm')}<span><small>${esc(d.name)}</small><b>${esc(d.dica || '—')}</b></span></button>`;
      }).join('')}</div>${j.meuVoto ? espera('Voto registrado!') : '<p class="center muted">Toque na pessoa que você acha que é o impostor.</p>'}`;
    if (j.phase === 'chute') {
      if (j.devoChutar) return `${head}${T(j)}<div class="feedback no"><div class="big">Te pegaram! 😬</div><p>Última chance: qual era o termo?</p></div>
        <div class="opts">${j.opcoes.map((o, i) => `<button class="opt" data-i="${i}" data-a="chute-imp" data-txt="${esc(o)}"><span class="shape">${SHAPES[i]}</span><span>${esc(o)}</span></button>`).join('')}</div>`;
      return `${head}${T(j)}<div class="feedback wait"><div class="big">🕵️ Pegos: ${esc((j.pegos || []).join(', '))}</div><p>Eles estão tentando adivinhar o termo…</p></div>`;
    }
    return `${head}${ganhou(j.ganhei, 'Pontuou!', 'Sem pontos')}${impostor.revela(j)}`;
  },
  revela(j) {
    return `<div class="secret"><p class="muted">O termo era</p><div class="w">${esc(j.palavra)}</div><p>${esc(j.dica)}</p></div>
      <div class="stack">${(j.impostores || []).map((x) => `<div class="li">${avatar(x.avatar)}<b>${esc(x.name)}</b> era impostor
        <span class="spacer"></span>${x.pego ? (x.chute ? (x.chute === j.palavra ? '<span class="pill green">pego, mas acertou o termo!</span>' : '<span class="pill red">pego e errou o chute</span>') : '<span class="pill red">pego</span>') : '<span class="pill yellow">escapou! 😎</span>'}</div>`).join('')}</div>`;
  },
  palco(j) {
    const head = roundHead(j, j.tema);
    if (j.phase === 'palavra') return `${head}${T(j)}<div class="secret"><div style="font-size:60px">📱</div><div class="w">Olhem o celular!</div>
      <p>Todo mundo recebeu o mesmo termo de <b>${esc(j.temaNome)}</b>… menos ${j.nImpostores === 1 ? 'um impostor' : `${j.nImpostores} impostores`}. 🤫</p></div>`;
    if (j.phase === 'dicas') return `${head}${T(j)}<div class="secret"><div class="w">✍️ Escrevam a dica</div><p>Uma palavra só. Tema: <b>${esc(j.temaNome)}</b></p></div>${answered(j.dicasEnviadas, j.total, 'enviaram')}`;
    const clues = `<div class="clues">${(j.dicas || []).map((d) => `<div class="clue">${avatar(d.avatar, 'sm')}<span><small>${esc(d.name)}</small><b>${esc(d.dica || '—')}</b></span></div>`).join('')}</div>`;
    if (j.phase === 'votacao') return `${head}${T(j)}<h2 class="center">Quem é o impostor? Votem no celular!</h2>${clues}${answered(j.votos, j.total, 'votaram')}`;
    if (j.phase === 'chute') return `${head}${T(j)}<div class="feedback no"><div class="big">🕵️ Pegos: ${esc((j.pegos || []).join(', '))}</div><p>Valendo a salvação: eles estão chutando o termo!</p></div>${clues}`;
    return `${head}${impostor.revela(j)}
      <div class="row" style="justify-content:center">${(j.tally || []).slice(0, 8).map((t) => `<span class="${cls('pill', t.impostor && 'pink')}">${esc(t.name)}: ${t.n} voto${t.n === 1 ? '' : 's'}</span>`).join('')}</div>${clues}`;
  },
  prof(j) {
    return `<div class="key">Termo: ${esc(j.palavra)} · Impostor${(j.impostoresAgora || []).length > 1 ? 'es' : ''}: ${esc((j.impostoresAgora || []).join(', '))}</div>
      <div class="scroll-x"><table class="t"><tr><th>Aluno</th><th>Dica</th><th>Votou em</th></tr>
      ${(j.dicasAoVivo || []).map((d) => `<tr><td>${d.impostor ? '🕵️ ' : ''}${esc(d.name)}</td><td>${esc(d.dica || '…')}</td><td>${esc(d.voto || '…')}</td></tr>`).join('')}</table></div>`;
  },
};

export const JOGOS = { vf, escada, bateu, linha, ordem, embaralha, impostor };
export { who, temaTag };
