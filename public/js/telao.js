// Telão: o que vai no projetor. Sem botões de jogo; mostra código, QR, perguntas, placar e roleta.
import { esc, cls } from './dom.js';
import { avatar, intro, podium, teamsBoard, roletaHtml, rankList } from './ui.js';
import { JOGOS } from './jogos.js';
import { apiUrl } from './net.js';
import { soundOn } from './som.js';

export function joinLink(code) {
  return `${location.origin}${location.pathname}?sala=${code}`;
}
export const shortLink = () => `${location.host}${location.pathname}`.replace(/\/$/, '').replace(/index\.html$/, '');

export const telao = {
  render(s) {
    const code = s.sala.code;
    let body = '';
    if (s.sala.phase === 'lobby') body = this.lobby(s);
    else if (s.sala.phase === 'jogo' && s.jogo) {
      const j = s.jogo;
      body = j.phase === 'intro' ? intro(j) : JOGOS[j.id].palco(j, { s, big: true });
      if (j.pausado) body = `<div class="feedback wait"><div class="big">⏸ Pausado</div></div>${body}`;
    } else if (s.sala.phase === 'placar') body = this.placar(s);
    const som = soundOn() ? '' : '<button class="btn sm yellow" data-a="som" style="position:fixed;left:1vw;bottom:1vw;z-index:30">🔊 Ativar som</button>';
    return `<div class="telao"><div class="wrap">${body}</div>
      <div class="corner">Entre em ${esc(shortLink())} · sala <b>${esc(code)}</b> · ${s.sala.conectados} 👥</div>${som}</div>`;
  },

  lobby(s) {
    const code = s.sala.code;
    const eq = s.sala.equipes;
    const players = s.jogadores;
    const grid = (list) => `<div class="avatars">${list.map((p) => `<span class="who" data-key="${p.pid}">${avatar(p.avatar, '', !p.connected)}<span class="nm">${esc(p.name)}</span></span>`).join('')}</div>`;
    const people = eq.length
      ? `<div class="teams">${eq.map((t) => `<div class="team" style="--c:${t.cor}"><div class="tn">${t.emoji} ${esc(t.nome)} · ${t.membros}</div>${grid(players.filter((p) => p.team === t.i))}</div>`).join('')}</div>`
      : grid(players);
    return `<div class="logo"><span class="l1"><span class="wheel">🎡</span> Roda de Bobo</span><span class="l2">edição sala de aula</span></div>
      <div class="marquee joinbox">
        <img class="qr" src="${apiUrl('/api/qr?d=' + encodeURIComponent(joinLink(code)))}" alt="QR code para entrar na sala">
        <div class="stack">
          <div style="font-size:1.4em;font-weight:800">📱 Aponte a câmera para o QR code<br>ou entre em <span style="color:var(--cyan)">${esc(shortLink())}</span></div>
          <div class="muted" style="font-weight:800">e digite o código da sala:</div>
          <div class="bigcode">${esc(code)}</div>
        </div>
      </div>
      <h2 class="center" style="margin:0">${players.length ? `${s.sala.conectados} na sala 🎉` : 'Esperando a turma entrar…'}</h2>
      ${people}`;
  },

  placar(s) {
    if (s.roleta) return roletaHtml(s.roleta, { big: true });
    const u = s.ultimo;
    if (!u) return '';
    return `<div class="center"><span style="font-size:3em">${u.emoji}</span><h1 style="font-family:var(--display);font-size:clamp(34px,4vw,72px);margin:0;color:var(--yellow)">${esc(u.nome)}: resultado</h1></div>
      ${podium(u.ranking)}
      ${u.equipes?.length ? teamsBoard(u.equipes) : ''}
      <div class="grid2">${rankList(u.ranking, { field: 'pts', start: 3, limit: 6 })}${u.ranking.length > 9 ? rankList(u.ranking, { field: 'pts', start: 9, limit: 6 }) : ''}</div>
      ${s.sala.aula && s.sala.aula.idx < s.sala.aula.lista.length - 1 ? `<p class="center muted">A seguir: <b>${esc(s.sala.aula.lista[s.sala.aula.idx + 1].nome)}</b></p>` : ''}`;
  },
};

export function floatReaction(e, name, cor) {
  const box = document.getElementById('reacoes');
  if (!box) return;
  const el = document.createElement('div');
  el.className = 'reacao';
  el.style.left = 5 + Math.random() * 88 + 'vw';
  el.style.setProperty('--r', `${Math.random() * 40 - 20}deg`);
  el.innerHTML = `${esc(e)}<small style="border:2px solid ${esc(cor || '#fff')}">${esc(name || '')}</small>`;
  box.appendChild(el);
  setTimeout(() => el.remove(), 3300);
}
export { cls };
