// IMPOSTOR DA INFORMÁTICA — todos recebem o mesmo termo da aula, menos o(s) impostor(es),
// que só sabem o tema. Cada um manda UMA palavra de dica; depois todos votam em quem acham
// que é o impostor. Impostor pego ainda pode chutar o termo (4 opções) para se salvar.
//   Votou num impostor: +100 · Impostor que escapou: +250 · Impostor que acertou o chute: +150
import { BaseGame } from './base.js';
import { pick, temaNome, BANK } from '../bank.js';
import { shuffle, lettersOnly, normalize } from '../util.js';

export class ImpostorGame extends BaseGame {
  static id = 'impostor';
  static nome = 'Impostor da Informática';
  static emoji = '🕵️';
  static min = 4;
  static rodadas = 3;
  static maxRodadas = 8;
  static regras = [
    'Todo mundo recebe o mesmo termo da aula, <b>menos o impostor</b>, que só sabe o tema.',
    'Mande <b>uma palavra</b> de dica. Nem óbvia demais, nem vaga demais!',
    'Depois, vote em quem você acha que é o impostor.',
    'Impostor pego ainda pode chutar o termo para se salvar.',
  ];

  constructor(room, opts) {
    super(room, opts);
    this.deck = pick(room, 'termo', this.totalRounds);
    this.totalRounds = this.deck.length;
    this.r = null;
  }

  startRound() {
    const card = this.deck[this.roundNo - 1];
    const ids = this.roundIds();
    const nImp = ids.length >= 14 ? 3 : ids.length >= 8 ? 2 : 1;
    const impostors = shuffle(ids).slice(0, nImp);
    const others = shuffle(BANK.termo.filter((t) => t.tema === card.tema && t.id !== card.id)).slice(0, 3);
    const opcoes = shuffle([card, ...others]).map((t) => t.w);
    this.r = { card, ids, impostors, clues: {}, votes: {}, guesses: {}, opcoes, caught: [], pts: {} };
    this.phaseTo('palavra', this.secs(8) * 1000, () => this.toClues());
  }

  toClues() {
    if (this.phase !== 'palavra') return;
    this.phaseTo('dicas', this.secs(40) * 1000, () => this.toVote());
  }

  toVote() {
    if (this.phase !== 'dicas') return;
    this.phaseTo('votacao', this.secs(35) * 1000, () => this.countVotes());
  }

  countVotes() {
    if (this.phase !== 'votacao') return;
    const r = this.r;
    const tally = {};
    for (const target of Object.values(r.votes)) tally[target] = (tally[target] || 0) + 1;
    r.tally = tally;
    // pegos: os impostores com pelo menos 1/3 dos votos ou entre os mais votados
    const ranked = Object.entries(tally).sort((a, b) => b[1] - a[1]);
    const cut = ranked[r.impostors.length - 1]?.[1] ?? Infinity;
    const totalVotes = Object.keys(r.votes).length || 1;
    r.caught = r.impostors.filter((id) => (tally[id] || 0) > 0 && ((tally[id] || 0) >= cut || (tally[id] || 0) / totalVotes >= 1 / 3));
    if (r.caught.length) this.phaseTo('chute', this.secs(15) * 1000, () => this.reveal());
    else this.reveal();
  }

  reveal() {
    if (!['votacao', 'chute'].includes(this.phase)) return;
    const r = this.r;
    const item = { ...r.card, q: `Impostor: ${r.card.w}`, certaTexto: r.card.w };
    for (const id of r.ids) {
      if (r.impostors.includes(id)) {
        const caught = r.caught.includes(id);
        const guessedRight = r.guesses[id] != null && normalize(r.guesses[id]) === normalize(r.card.w);
        const pts = !caught ? 250 : guessedRight ? 150 : 0;
        if (pts) { r.pts[id] = pts; this.award(id, pts); }
        continue;
      }
      const vote = r.votes[id];
      const ok = vote != null && r.impostors.includes(vote);
      if (ok) { r.pts[id] = 100; this.award(id, 100); }
      // relatório: a dica mostra se o aluno entendeu o termo
      if (r.clues[id] || this.connected(id)) this.room.record(id, this, { ...item, q: `Dica para "${r.card.w}"` }, { correct: ok, answer: r.clues[id] ? `dica: ${r.clues[id]}` : '(sem dica)' });
    }
    this.room.fx(r.caught.length ? 'acerto' : 'risada');
    this.toResult(12000);
  }

  handle(pid, msg) {
    const r = this.r;
    if (!r || !r.ids.includes(pid)) return;
    if (this.phase === 'dicas' && msg.a === 'dica' && !r.clues[pid]) {
      const clue = String(msg.txt ?? '').trim().split(/\s+/)[0]?.replace(/[<>]/g, '').slice(0, 20);
      if (!clue) return;
      if (!r.impostors.includes(pid) && lettersOnly(clue).includes(lettersOnly(r.card.w))) return this.room.send(this.room.connOf(pid), { t: 'erro', msg: 'Não vale usar o próprio termo na dica!' });
      r.clues[pid] = clue;
      if (this.allDone(r.ids, (id) => r.clues[id])) this.toVote();
      return this.room.update();
    }
    if (this.phase === 'votacao' && msg.a === 'voto' && !(pid in r.votes)) {
      if (msg.pid === pid || !r.ids.includes(msg.pid)) return;
      r.votes[pid] = msg.pid;
      if (this.allDone(r.ids, (id) => id in r.votes)) this.countVotes();
      return this.room.update();
    }
    if (this.phase === 'chute' && msg.a === 'chute' && r.caught.includes(pid) && r.guesses[pid] == null) {
      if (!r.opcoes.includes(msg.txt)) return;
      r.guesses[pid] = msg.txt;
      if (r.caught.every((id) => r.guesses[id] != null || !this.connected(id))) this.reveal();
      return this.room.update();
    }
  }

  skip() {
    if (this.phase === 'palavra') return this.toClues();
    if (this.phase === 'dicas') return this.toVote();
    if (this.phase === 'votacao') return this.countVotes();
    if (this.phase === 'chute') return this.reveal();
    return super.skip();
  }

  viewFor(role, pid) {
    const r = this.r;
    if (!r) return {};
    const done = this.phase === 'resultado';
    const showClues = ['votacao', 'chute', 'resultado'].includes(this.phase);
    const name = (id) => this.room.players.get(id)?.name;
    const av = (id) => this.room.players.get(id)?.avatar;
    const v = {
      tema: r.card.tema, temaNome: temaNome(r.card.tema), nImpostores: r.impostors.length,
      dicasEnviadas: Object.keys(r.clues).length, votos: Object.keys(r.votes).length, total: r.ids.length,
      dicas: showClues ? r.ids.map((id) => ({ pid: id, name: name(id), avatar: av(id), dica: r.clues[id] || null })) : null,
      pegos: ['chute', 'resultado'].includes(this.phase) ? r.caught.map(name) : null,
    };
    if (done) Object.assign(v, {
      palavra: r.card.w, dica: r.card.dica,
      impostores: r.impostors.map((id) => ({ name: name(id), avatar: av(id), pego: r.caught.includes(id), chute: r.guesses[id] ?? null })),
      tally: Object.entries(r.tally || {}).map(([id, n]) => ({ name: name(id), n, impostor: r.impostors.includes(id) })).sort((a, b) => b.n - a.n),
    });
    if (role === 'aluno') {
      const souImpostor = r.impostors.includes(pid);
      v.joga = r.ids.includes(pid);
      v.souImpostor = v.joga ? souImpostor : null;
      v.palavraMinha = v.joga && !souImpostor ? r.card.w : done ? r.card.w : null;
      v.minhaDica = r.clues[pid] || null;
      v.meuVoto = r.votes[pid] ?? null;
      v.devoChutar = this.phase === 'chute' && r.caught.includes(pid) && r.guesses[pid] == null;
      v.opcoes = v.devoChutar ? r.opcoes : null;
      if (done) v.ganhei = r.pts[pid] || 0;
    }
    if (role === 'professor') {
      v.palavra = r.card.w;
      v.impostoresAgora = r.impostors.map(name);
      v.dicasAoVivo = r.ids.map((id) => ({ name: name(id), dica: r.clues[id] || null, voto: r.votes[id] ? name(r.votes[id]) : null, impostor: r.impostors.includes(id) }));
    }
    return v;
  }
}
