// Componentes de tela usados pelo aluno, pelo professor e pelo telão.
import { esc, cls, now } from './dom.js';

export const SHAPES = ['▲', '◆', '●', '■', '★', '⬟'];
export const TEMAS = {
  computador: ['💻', 'Computador'], internet: ['🌐', 'Internet'], seguranca: ['🛡️', 'Segurança'], redes: ['🔌', 'Redes'],
  word: ['📝', 'Word'], excel: ['📊', 'Excel'], ppt: ['🎨', 'PowerPoint'], office: ['🗂️', 'Office'], minhas: ['✍️', 'Do professor'],
};
export const temaTag = (t) => (TEMAS[t] ? `<span class="pill">${TEMAS[t][0]} ${TEMAS[t][1]}</span>` : '');

export function avatar(av, size = '', off = false) {
  if (!av) return '';
  return `<span class="${cls('av', size, off && 'off')}" style="--c:${esc(av.c)}" aria-hidden="true">${esc(av.e)}</span>`;
}

export function who(p, size = '') {
  if (!p) return '';
  return `<span class="who">${avatar(p.avatar, size, p.connected === false)}<span class="nm">${esc(p.name)}</span></span>`;
}

export function team(s, i) {
  return s?.sala?.equipes?.find((e) => e.i === i) || null;
}

export function teamBadge(s, i) {
  const t = team(s, i);
  return t ? `<span class="team-badge" style="--c:${t.cor}">${t.emoji} ${esc(t.nome)}</span>` : '';
}

export function teamsBoard(equipes, field = 'score') {
  if (!equipes?.length) return '';
  const max = Math.max(...equipes.map((e) => e[field]));
  return `<div class="teams">${equipes.map((e) => `
    <div class="${cls('team', e[field] === max && max > 0 && 'lead')}" style="--c:${e.cor}">
      <div class="tn">${e.emoji} ${esc(e.nome)}</div>
      <div class="ts">${e[field]}</div>
      <div class="dim">${e.membros} aluno${e.membros === 1 ? '' : 's'}</div>
    </div>`).join('')}</div>`;
}

/**
 * Grade de alternativas.
 * o: textos · act: nome da ação (null = só mostrar) · picked, correct, cut: índices · dist: contagem por opção
 */
export function options(o, { act = null, picked = null, correct = null, cut = [], dist = null, extra = '' } = {}) {
  return `<div class="opts">${o.map((txt, i) => {
    const isCut = cut.includes(i);
    const state = correct != null ? (i === correct ? 'right' : i === picked ? 'wrong' : 'faded') : picked != null ? (i === picked ? 'picked' : 'faded') : '';
    const tag = act && correct == null && picked == null && !isCut ? 'button' : 'div';
    const attrs = tag === 'button' ? `data-a="${act}" data-i="${i}" ${extra}` : `data-i="${i}"`;
    return `<${tag} class="${cls('opt', state, isCut && 'cut')}" ${attrs}>
      <span class="shape" aria-hidden="true">${SHAPES[i]}</span><span>${esc(txt)}</span>
      ${dist ? `<span class="count">${dist[i] ?? 0}</span>` : ''}
    </${tag}>`;
  }).join('')}</div>`;
}

export function answered(n, total, verb = 'responderam') {
  return `<div class="answered">✋ ${n} de ${total} ${verb}</div>`;
}

export const expBox = (exp) => (exp ? `<div class="exp">${esc(exp)}</div>` : '');

export function intro(jogo, extra = '') {
  return `<div class="intro stack">
    <div class="ge">${jogo.emoji}</div>
    <h1>${esc(jogo.nome)}</h1>
    <ol>${(jogo.regras || []).map((r) => `<li>${r}</li>`).join('')}</ol>
    <div class="muted center">${jogo.rodadas} rodada${jogo.rodadas === 1 ? '' : 's'} · ${jogo.deadline ? 'começa em instantes…' : 'o professor dá a largada'}</div>
    ${extra}
  </div>`;
}

export function roundHead(jogo, tema) {
  return `<div class="qhead"><span class="pill yellow">${jogo.emoji} Rodada ${jogo.rodada}/${jogo.rodadas}</span>${temaTag(tema)}</div>`;
}

export function podium(ranking = []) {
  const [a, b, c] = ranking;
  const step = (r, n) => (r ? `<div class="step p${n}">${avatar(r.avatar, 'lg')}<div class="nm">${esc(r.name)}</div><div class="block">${n}º</div><div class="pill yellow">${r.pts} pts</div></div>` : '<div></div>');
  return `<div class="podium">${step(b, 2)}${step(a, 1)}${step(c, 3)}</div>`;
}

export function rankList(list, { me = null, field = 'score', start = 0, limit = 10 } = {}) {
  return `<div class="list">${list.slice(start, start + limit).map((p, i) => `
    <div class="${cls('li', p.pid === me && 'me')}"><span class="pos">${start + i + 1}</span>${who(p, 'sm')}<span class="pts">${p[field] ?? p.pts ?? 0}</span></div>`).join('')}</div>`;
}

// ---------------------------------------------------------------- Roda do Bobo
const SEG_COLORS = ['#ff4f8b', '#ffd23f', '#33e1d0', '#9b5de5', '#ff9f1c', '#2fd27a', '#2d7ff9', '#e8384f'];
export const ROLETA_MS = 4800;

export function roletaHtml(r, { big = false, me = null } = {}) {
  if (!r) return '';
  const n = r.opcoes.length;
  const seg = 360 / n;
  const grad = r.opcoes.map((_, i) => `${SEG_COLORS[i % SEG_COLORS.length]} ${i * seg}deg ${(i + 1) * seg}deg`).join(',');
  const revealed = now() >= r.giradaEm + ROLETA_MS;
  const isMe = me && r.pid === me;
  return `<div class="roleta-wrap">
    <h2 class="center" style="margin:0;font-family:var(--display);font-size:${big ? 'clamp(30px,4vw,64px)' : '26px'}">🤡 Roda do Bobo</h2>
    <div class="who" style="font-size:${big ? '1.6em' : '1.2em'}">${avatar(r.avatar, big ? 'lg' : '')}<span>${isMe ? 'A Roda escolheu <b>você</b>!' : `A Roda escolheu <b>${esc(r.name)}</b>`}</span></div>
    <div class="roleta" data-key="roleta-${r.seq}">
      <div class="pin"></div>
      <div class="disc" data-static data-seq="${r.seq}" data-target="${r.sorteada}" data-n="${n}" style="background:conic-gradient(${grad})"></div>
      <div class="hub">🤡</div>
    </div>
    ${revealed ? `<div class="missao" data-key="missao-${r.seq}">${esc(r.opcoes[r.sorteada])}</div>` : '<div class="muted">girando…</div>'}
  </div>`;
}

/** Depois de cada render: gira o disco novo até a missão sorteada. Devolve ms até revelar. */
export function animateRoleta(root, rerender) {
  const disc = root.querySelector('.roleta .disc');
  if (!disc || disc.dataset.spun === disc.dataset.seq) return;
  disc.dataset.spun = disc.dataset.seq;
  const n = Number(disc.dataset.n), k = Number(disc.dataset.target);
  const seg = 360 / n;
  const center = k * seg + seg / 2;
  const final = 6 * 360 + (360 - center);
  requestAnimationFrame(() => { disc.style.transform = `rotate(${final}deg)`; });
  setTimeout(rerender, ROLETA_MS + 50);
}

export function offlineNote(eu) {
  return eu?.connected === false ? '<div class="pill red">sem conexão</div>' : '';
}
