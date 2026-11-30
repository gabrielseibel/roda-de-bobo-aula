// ORDEM CERTA — itens embaralhados (iguais para todos). Toque na ordem certa e envie.
// Cada posição certa vale a sua parte de 100 pontos. Tudo certo: +50.
import { BaseGame } from './base.js';
import { pick } from '../bank.js';
import { shuffle } from '../util.js';
import { topGain } from './vf.js';

export class OrdemGame extends BaseGame {
  static id = 'ordem';
  static nome = 'Ordem Certa';
  static emoji = '🔢';
  static rodadas = 5;
  static maxRodadas = 12;
  static regras = [
    'Aparece um desafio e alguns itens <b>fora de ordem</b>.',
    'Toque nos itens na ordem certa (tocou errado? toque de novo para tirar).',
    'Cada item no lugar certo vale pontos. Tudo certo: <b>+50 de bônus</b>.',
    'Pense nos passos que a gente fez em aula!',
  ];

  constructor(room, opts) {
    super(room, opts);
    this.deck = pick(room, 'ordem', this.totalRounds);
    this.totalRounds = this.deck.length;
    this.r = null;
  }

  startRound() {
    const card = this.deck[this.roundNo - 1];
    let mixed = shuffle(card.items.map((_, i) => i));
    if (mixed.every((x, i) => x === i)) mixed = [...mixed.slice(1), mixed[0]]; // nunca já na ordem
    const ms = this.secs(20 + card.items.length * 6) * 1000;
    this.r = { card, mixed, ids: this.roundIds(), subs: {}, start: Date.now(), ms, pts: {} };
    this.phaseTo('ordenar', ms, () => this.reveal());
  }

  reveal() {
    if (this.phase !== 'ordenar') return;
    const r = this.r;
    const n = r.card.items.length;
    const item = { ...r.card, q: r.card.t, certaTexto: r.card.items.join(' > ') };
    r.acertosPorPosicao = Array(n).fill(0);
    for (const id of r.ids) {
      const sub = r.subs[id];
      if (!sub) {
        if (this.connected(id)) this.room.record(id, this, item, { correct: false, answer: '(sem resposta)', partial: `0/${n}` });
        continue;
      }
      const right = sub.order.filter((x, i) => x === i).length;
      sub.order.forEach((x, i) => { if (x === i) r.acertosPorPosicao[i]++; });
      const pts = Math.round((100 * right) / n) + (right === n ? 50 : 0);
      sub.right = right;
      if (pts) { r.pts[id] = pts; this.award(id, pts); }
      this.room.record(id, this, item, { correct: right === n, ms: sub.ms, answer: sub.order.map((x) => r.card.items[x]).join(' > '), partial: `${right}/${n}` });
    }
    this.room.fx('revela');
    this.toResult(10000);
  }

  handle(pid, msg) {
    const r = this.r;
    if (this.phase !== 'ordenar' || msg.a !== 'enviar' || !r.ids.includes(pid) || r.subs[pid]) return;
    const n = r.card.items.length;
    // o aluno manda os ids opacos (k = posição na lista embaralhada); aqui viram posições certas
    const ks = Array.isArray(msg.ordem) ? msg.ordem.map(Number) : [];
    if (ks.length !== n || new Set(ks).size !== n || ks.some((x) => !Number.isInteger(x) || x < 0 || x >= n)) return;
    const order = ks.map((k) => r.mixed[k]);
    r.subs[pid] = { order, ms: Date.now() - r.start };
    if (this.allDone(r.ids, (id) => r.subs[id])) this.reveal();
    else this.room.update();
  }

  viewFor(role, pid) {
    const r = this.r;
    if (!r) return {};
    const done = this.phase === 'resultado';
    const v = {
      t: r.card.t, tema: r.card.tema,
      itens: r.mixed.map((i) => ({ i, txt: r.card.items[i] })), // i = posição certa (o aluno não vê a lista certa até o fim)
      respondidos: Object.keys(r.subs).length, total: r.ids.length,
      certa: done ? r.card.items : null, exp: done ? r.card.exp : null,
      porPosicao: done ? r.acertosPorPosicao : null,
      perfeitos: done ? Object.values(r.subs).filter((s) => s.right === r.card.items.length).length : null,
    };
    // o índice certo não pode ir para o aluno durante a rodada: troca por um id opaco
    if (role !== 'professor' && !done) v.itens = r.mixed.map((i, k) => ({ k, txt: r.card.items[i] }));
    if (role === 'aluno') {
      const sub = r.subs[pid];
      v.enviei = !!sub;
      v.joga = r.ids.includes(pid);
      if (sub) v.minha = sub.order.map((i) => r.mixed.indexOf(i)); // devolve em ids opacos (k)
      if (done) { v.ganhei = r.pts[pid] || 0; v.certos = sub?.right ?? 0; v.minhaTxt = sub ? sub.order.map((i) => ({ txt: r.card.items[i], ok: sub.order.indexOf(i) === i })) : null; }
    }
    if (done) v.top = topGain(this.room, r.pts);
    return v;
  }
}
