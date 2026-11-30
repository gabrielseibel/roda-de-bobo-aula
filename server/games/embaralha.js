// EMBARALHOU! — um termo da aula com as letras bagunçadas e uma dica. Três etapas:
// 1) letras + dica · 2) + primeira letra · 3) + última letra. Acertou cedo vale mais: 100, 70, 40.
// O primeiro a acertar ainda ganha +25.
import { BaseGame } from './base.js';
import { pick } from '../bank.js';
import { shuffle, lettersOnly } from '../util.js';

const PONTOS = [100, 70, 40];
const LETRA = /[A-ZÀ-Ý]/i;

export function scramble(word) {
  const letters = [...word.toUpperCase()].filter((ch) => LETRA.test(ch));
  const plain = letters.join('');
  for (let i = 0; i < 20; i++) {
    const mixed = shuffle(letters);
    if (mixed.join('') !== plain) return mixed;
  }
  return [...letters].reverse();
}

export class EmbaralhaGame extends BaseGame {
  static id = 'embaralha';
  static nome = 'Embaralhou!';
  static emoji = '🔀';
  static rodadas = 8;
  static regras = [
    'Um termo da aula aparece com as <b>letras bagunçadas</b>, junto com uma dica.',
    'Digite o seu chute. Pode tentar quantas vezes quiser.',
    'A cada etapa aparece mais uma pista. Acertou cedo vale mais: 100, 70, 40.',
    'O primeiro a acertar ganha <b>+25</b>.',
  ];

  constructor(room, opts) {
    super(room, opts);
    this.deck = pick(room, 'termo', this.totalRounds, { filter: (t) => lettersOnly(t.w).length >= 4 });
    this.totalRounds = this.deck.length;
    this.r = null;
  }

  startRound() {
    const card = this.deck[this.roundNo - 1];
    this.r = { card, letras: scramble(card.w), ids: this.roundIds(), etapa: 1, hits: {}, tries: {}, first: null, start: Date.now(), pts: {} };
    this.stage();
  }

  stage() {
    this.phaseTo('chute', this.secs(14) * 1000, () => {
      if (this.r.etapa < 3) { this.r.etapa++; this.room.fx('dica'); this.stage(); }
      else this.reveal();
    });
  }

  reveal() {
    if (this.phase !== 'chute') return;
    const r = this.r;
    const item = { ...r.card, q: `${r.card.dica} (${r.letras.length} letras)`, certaTexto: r.card.w };
    for (const id of r.ids) {
      const hit = r.hits[id];
      if (hit || (r.tries[id] || []).length || this.connected(id)) {
        this.room.record(id, this, item, { correct: !!hit, ms: hit?.ms ?? null, answer: hit ? r.card.w : (r.tries[id] || []).slice(-1)[0] || '(sem resposta)' });
      }
    }
    this.room.fx('revela');
    this.toResult(8000);
  }

  /** "Próximo" durante o chute: libera a próxima pista ou encerra. */
  skip() {
    if (this.phase !== 'chute') return super.skip();
    if (this.r.etapa < 3) { this.r.etapa++; this.stage(); } else this.reveal();
  }

  handle(pid, msg) {
    const r = this.r;
    if (this.phase !== 'chute' || msg.a !== 'chute' || !r.ids.includes(pid) || r.hits[pid]) return;
    const guess = String(msg.txt ?? '').slice(0, 40);
    const tries = (r.tries[pid] ??= []);
    if (!guess.trim() || tries.length >= 40) return;
    tries.push(guess);
    if (lettersOnly(guess) === lettersOnly(r.card.w)) {
      let pts = PONTOS[r.etapa - 1];
      if (!r.first) { r.first = pid; pts += 25; }
      r.hits[pid] = { ms: Date.now() - r.start, etapa: r.etapa };
      r.pts[pid] = pts;
      this.award(pid, pts);
      this.room.fx('acerto');
      if (this.allDone(r.ids, (id) => r.hits[id])) return this.reveal();
    } else {
      r.lastWrong = { pid, at: Date.now() };
    }
    this.room.update();
  }

  viewFor(role, pid) {
    const r = this.r;
    if (!r) return {};
    const done = this.phase === 'resultado';
    const plain = [...r.card.w.toUpperCase()].filter((ch) => LETRA.test(ch));
    const v = {
      letras: r.letras, dica: r.card.dica, tema: r.card.tema, etapa: r.etapa, tamanho: plain.length,
      primeira: r.etapa >= 2 || done ? plain[0] : null,
      ultima: r.etapa >= 3 || done ? plain[plain.length - 1] : null,
      acertaram: Object.keys(r.hits).length, total: r.ids.length,
      primeiro: r.first ? this.room.players.get(r.first)?.name : null,
      palavra: done ? r.card.w : null,
    };
    if (role === 'aluno') {
      v.acertei = r.hits[pid] || null;
      v.tentativas = (r.tries[pid] || []).length;
      v.ultimo = (r.tries[pid] || []).slice(-1)[0] || null;
      v.joga = r.ids.includes(pid);
      if (done) v.ganhei = r.pts[pid] || 0;
    }
    if (role === 'professor') {
      v.palavra = r.card.w;
      v.chutes = Object.entries(r.tries).map(([id, t]) => ({ name: this.room.players.get(id)?.name, n: t.length, ultimo: t[t.length - 1], ok: !!r.hits[id] }));
    }
    if (role !== 'aluno') v.quemAcertou = Object.entries(r.hits).sort((a, b) => a[1].ms - b[1].ms).map(([id, h]) => ({ name: this.room.players.get(id)?.name, avatar: this.room.players.get(id)?.avatar, etapa: h.etapa }));
    return v;
  }
}
