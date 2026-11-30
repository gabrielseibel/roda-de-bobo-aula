// VERDADE OU MITO RELÂMPAGO — todo mundo responde a mesma afirmação ao mesmo tempo.
// Acertou: 50 pontos + até 50 de velocidade. Três acertos seguidos ou mais: +10 por sequência.
import { BaseGame } from './base.js';
import { pick } from '../bank.js';

export class VfGame extends BaseGame {
  static id = 'vf';
  static nome = 'Verdade ou Mito Relâmpago';
  static emoji = '⚡';
  static rodadas = 10;
  static regras = [
    'Aparece uma frase sobre o conteúdo da aula.',
    'Toque em <b>Verdade</b> ou <b>Mito</b> antes do tempo acabar.',
    'Acertou: 50 pontos, mais até 50 pela rapidez.',
    'Acertos seguidos dão bônus de sequência 🔥.',
  ];

  constructor(room, opts) {
    super(room, opts);
    this.deck = pick(room, 'vf', this.totalRounds);
    this.totalRounds = this.deck.length;
    this.r = null;
  }

  startRound() {
    const card = this.deck[this.roundNo - 1];
    const ms = this.secs(15) * 1000;
    this.r = { card, ids: this.roundIds(), answers: {}, start: Date.now(), ms, pts: {} };
    this.phaseTo('pergunta', ms, () => this.reveal());
  }

  reveal() {
    if (this.phase !== 'pergunta') return;
    const r = this.r;
    const { card } = r;
    const labels = [card.sim || 'Verdade', card.nao || 'Mito'];
    for (const id of r.ids) {
      const ans = r.answers[id];
      const correct = ans != null && ans.v === card.v;
      if (correct) {
        const p = this.room.players.get(id);
        const streakBonus = p && p.streak >= 2 ? Math.min(30, 10 * (p.streak - 1)) : 0;
        const pts = this.speedPoints(50, 50, ans.ms, r.ms) + streakBonus;
        r.pts[id] = pts;
        this.award(id, pts);
      }
      if (ans != null || this.connected(id)) {
        this.room.record(id, this, { ...card, certaTexto: card.v ? labels[0] : labels[1] }, {
          correct, ms: ans?.ms ?? null, answer: ans == null ? '(sem resposta)' : ans.v ? labels[0] : labels[1],
        });
      }
    }
    this.room.fx('revela');
    this.toResult(9000);
  }

  handle(pid, msg) {
    const r = this.r;
    if (this.phase !== 'pergunta' || msg.a !== 'resposta' || !r.ids.includes(pid) || r.answers[pid]) return;
    r.answers[pid] = { v: !!msg.v, ms: Date.now() - r.start };
    if (this.allDone(r.ids, (id) => r.answers[id])) this.reveal();
    else this.room.update();
  }

  viewFor(role, pid) {
    const r = this.r;
    if (!r) return {};
    const done = this.phase === 'resultado';
    const { card } = r;
    const count = { v: 0, f: 0 };
    for (const a of Object.values(r.answers)) a.v ? count.v++ : count.f++;
    const base = {
      q: card.q, tema: card.tema, labels: [card.sim || 'Verdade', card.nao || 'Mito'],
      respondidos: Object.keys(r.answers).length, total: r.ids.length,
      certo: done ? card.v : null, exp: done ? card.exp : null, contagem: done || role === 'professor' ? count : null,
    };
    if (role === 'aluno') {
      const mine = r.answers[pid];
      base.minha = mine ? mine.v : null;
      base.joga = r.ids.includes(pid);
      if (done) base.ganhei = r.pts[pid] || 0;
    }
    if (role === 'professor') base.quem = Object.fromEntries(r.ids.map((id) => [id, r.answers[id] ? { v: r.answers[id].v, ok: done ? r.answers[id].v === card.v : null } : null]));
    if (done) base.top = topGain(this.room, r.pts);
    return base;
  }
}

/** Quem mais pontuou na rodada (para o telão). */
export function topGain(room, pts, n = 5) {
  return Object.entries(pts)
    .sort((a, b) => b[1] - a[1])
    .slice(0, n)
    .map(([pid, p]) => ({ name: room.players.get(pid)?.name, avatar: room.players.get(pid)?.avatar, pts: p }));
}
