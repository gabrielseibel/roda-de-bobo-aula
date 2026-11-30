// LINHA DO TEMPO — sai um acontecimento da tecnologia sem o ano. Todo mundo escolhe em que
// ponto da linha ele entra. Acertou o encaixe: 100 (+ até 30 pela rapidez). A linha cresce.
import { BaseGame } from './base.js';
import { pick } from '../bank.js';

export function slotOk(timeline, slot, year) {
  const before = timeline[slot - 1];
  const after = timeline[slot];
  return (!before || before.y <= year) && (!after || year <= after.y);
}

export class LinhaGame extends BaseGame {
  static id = 'linha';
  static nome = 'Linha do Tempo';
  static emoji = '🕰️';
  static rodadas = 8;
  static maxRodadas = 15;
  static regras = [
    'Sai um acontecimento da história da tecnologia, <b>sem o ano</b>.',
    'Escolha em que ponto da linha do tempo ele entra.',
    'Acertou o encaixe: 100 pontos, mais um bônus pela rapidez.',
    'A cada rodada a linha cresce e fica mais difícil!',
  ];

  constructor(room, opts) {
    super(room, opts);
    let cards = pick(room, 'linha', this.totalRounds + 2);
    // evita começar com dois anos iguais
    const first = cards.shift();
    const second = cards.find((c) => c.y !== first.y) || cards[0];
    cards = cards.filter((c) => c !== second);
    this.timeline = [first, second].filter(Boolean).sort((a, b) => a.y - b.y);
    this.deck = cards.slice(0, this.totalRounds);
    this.totalRounds = this.deck.length;
    this.r = null;
  }

  startRound() {
    const ms = this.secs(25) * 1000;
    this.r = { card: this.deck[this.roundNo - 1], ids: this.roundIds(), picks: {}, times: {}, hits: [], start: Date.now(), ms, pts: {} };
    this.phaseTo('encaixe', ms, () => this.reveal());
  }

  reveal() {
    if (this.phase !== 'encaixe') return;
    const r = this.r;
    const item = { ...r.card, q: r.card.t, certaTexto: String(r.card.y) };
    for (const id of r.ids) {
      const slot = r.picks[id];
      if (slot == null) {
        if (this.connected(id)) this.room.record(id, this, item, { correct: false, answer: '(sem resposta)' });
        continue;
      }
      const ok = slotOk(this.timeline, slot, r.card.y);
      if (ok) {
        r.hits.push(id);
        r.pts[id] = this.speedPoints(100, 30, r.times[id], r.ms);
        this.award(id, r.pts[id]);
      }
      this.room.record(id, this, item, { correct: ok, ms: r.times[id], answer: describeSlot(this.timeline, slot) });
    }
    r.before = [...this.timeline];
    this.timeline = [...this.timeline, r.card].sort((a, b) => a.y - b.y);
    this.room.fx(r.hits.length ? 'acerto' : 'erro');
    this.toResult(9000);
  }

  handle(pid, msg) {
    const r = this.r;
    if (this.phase !== 'encaixe' || msg.a !== 'slot' || !r.ids.includes(pid) || pid in r.picks) return;
    const slot = Number(msg.slot);
    if (!Number.isInteger(slot) || slot < 0 || slot > this.timeline.length) return;
    r.picks[pid] = slot;
    r.times[pid] = Date.now() - r.start;
    if (this.allDone(r.ids, (id) => id in r.picks)) this.reveal();
    else this.room.update();
  }

  viewFor(role, pid) {
    const r = this.r;
    if (!r) return { linha: this.timeline.map((e) => ({ t: e.t, y: e.y })) };
    const done = this.phase === 'resultado';
    const v = {
      card: { t: r.card.t, y: done ? r.card.y : null, tema: r.card.tema },
      linha: (done ? r.before : this.timeline).map((e) => ({ t: e.t, y: e.y })),
      final: done ? this.timeline.map((e) => ({ t: e.t, y: e.y, novo: e === r.card })) : null,
      respondidos: Object.keys(r.picks).length, total: r.ids.length,
      acertos: done ? r.hits.length : null,
    };
    if (done || role === 'professor') {
      const tl = done ? r.before : this.timeline;
      v.dist = Array.from({ length: tl.length + 1 }, (_, s) => Object.values(r.picks).filter((x) => x === s).length);
      v.slotsCertos = Array.from({ length: tl.length + 1 }, (_, s) => slotOk(tl, s, r.card.y));
    }
    if (role === 'aluno') {
      v.minha = r.picks[pid] ?? null;
      v.joga = r.ids.includes(pid);
      if (done) v.ganhei = r.pts[pid] || 0;
    }
    return v;
  }
}

function describeSlot(tl, slot) {
  const before = tl[slot - 1], after = tl[slot];
  if (!before) return `antes de ${after.y}`;
  if (!after) return `depois de ${before.y}`;
  return `entre ${before.y} e ${after.y}`;
}
