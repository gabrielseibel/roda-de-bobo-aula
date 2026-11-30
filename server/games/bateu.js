// BATEU, RESPONDEU! — jogo de equipes com campainha.
//   leitura (pergunta sem alternativas) → campainha liberada → a equipe que bateu primeiro
//   responde ou PASSA → a outra responde ou REPASSA (uma vez) → quem ficou com ela tem que responder.
// Acertou: +100 para quem respondeu (e a equipe). Errou: +100 para a equipe que passou a pergunta
// (com duas equipes, errar sem ter recebido passe dá o ponto para a outra). Quem erra leva torta 🥧.
import { BaseGame } from './base.js';
import { pick, shuffledMcq } from '../bank.js';

const PONTOS = 100;

export class BateuGame extends BaseGame {
  static id = 'bateu';
  static nome = 'Bateu, Respondeu!';
  static emoji = '🔔';
  static min = 2;
  static rodadas = 10;
  static equipes = true;
  static regras = [
    'Equipes contra equipes. A pergunta aparece e, em seguida, a <b>campainha</b> libera.',
    'A equipe que bater primeiro fica com a pergunta: <b>responde</b> ou <b>passa</b>.',
    'Quem recebeu o passe pode responder ou <b>repassar</b>. Repassou, a outra tem que responder.',
    'Acertou: +100. Errou: os pontos vão para a equipe que passou… e leva torta 🥧.',
  ];

  constructor(room, opts) {
    super(room, opts);
    this.deck = pick(room, 'mcq', this.totalRounds).map(shuffledMcq);
    this.totalRounds = this.deck.length;
    this.r = null;
  }

  teamsInPlay() {
    const n = this.s.equipes;
    const teams = [];
    for (let t = 0; t < n; t++) if ([...this.room.players.values()].some((p) => p.team === t && p.connected)) teams.push(t);
    return teams;
  }

  startRound() {
    const q = this.deck[this.roundNo - 1];
    this.r = { q, ids: this.roundIds(), buzzOrder: [], holder: null, passedBy: null, passes: 0, chain: [], answer: null, outcome: null, start: null };
    this.phaseTo('leitura', this.secs(5) * 1000, () => this.openBuzzer());
  }

  openBuzzer() {
    if (this.phase !== 'leitura') return;
    this.r.start = Date.now();
    this.phaseTo('campainha', this.secs(15) * 1000, () => this.noBuzz());
    this.room.fx('campainha');
  }

  noBuzz() {
    if (this.phase !== 'campainha') return;
    this.r.outcome = { tipo: 'ninguem' };
    this.toResult(7000);
  }

  giveTo(team, byTeam = null) {
    const r = this.r;
    r.holder = team;
    r.passedBy = byTeam;
    r.chain.push(team);
    r.holdStart = Date.now();
    this.phaseTo('resposta', this.secs(15) * 1000, () => this.timeout());
  }

  timeout() {
    if (this.phase !== 'resposta') return;
    this.settle(null, null);
  }

  nextTeam(team) {
    const teams = this.teamsInPlay();
    if (teams.length < 2) return null;
    // com mais de duas equipes, o passe vai para a que bateu em segundo (ou a próxima da lista)
    const second = this.r.buzzOrder.map((pid) => this.room.players.get(pid)?.team).find((t) => t != null && t !== team);
    if (second != null) return second;
    return teams[(teams.indexOf(team) + 1) % teams.length];
  }

  settle(pid, i) {
    const r = this.r;
    const correct = i != null && i === r.q.a;
    const team = r.holder;
    r.answer = { pid, i, name: pid ? this.room.players.get(pid)?.name : null };
    let winnerTeam = null;
    if (correct) {
      winnerTeam = team;
      this.room.award(pid, PONTOS);
    } else {
      const teams = this.teamsInPlay();
      winnerTeam = r.passedBy ?? (teams.length === 2 ? teams.find((t) => t !== team) : null);
      if (winnerTeam != null) this.room.awardTeam(winnerTeam, PONTOS);
    }
    r.outcome = { tipo: correct ? 'acertou' : i == null ? 'tempo' : 'errou', team, winnerTeam, torta: correct ? null : team };
    // relatório: só quem respondeu de fato
    if (pid) this.room.record(pid, this, { ...r.q, certaTexto: r.q.o[r.q.a] }, { correct, ms: Date.now() - r.holdStart, answer: r.q.o[i] });
    this.room.fx(correct ? 'acerto' : 'torta');
    this.toResult(9000);
  }

  handle(pid, msg) {
    const r = this.r;
    const p = this.room.players.get(pid);
    if (!r || !p || p.team == null) return;
    if (msg.a === 'campainha') {
      if (this.phase === 'leitura') return; // bateu antes da hora: ignora
      if (this.phase !== 'campainha' || r.buzzOrder.includes(pid)) return;
      r.buzzOrder.push(pid);
      r.buzzer = { pid, name: p.name, team: p.team, ms: Date.now() - r.start };
      this.room.fx('buzz');
      this.giveTo(p.team);
      return this.room.update();
    }
    if (this.phase !== 'resposta' || p.team !== r.holder) {
      // também registra quem bateu depois (para mostrar a ordem)
      if (msg.a === 'campainha' && !r.buzzOrder.includes(pid)) r.buzzOrder.push(pid);
      return;
    }
    if (msg.a === 'resposta') {
      const i = Number(msg.i);
      if (!Number.isInteger(i) || i < 0 || i >= r.q.o.length) return;
      return this.settle(pid, i);
    }
    if (msg.a === 'passar' && r.passes < 2) {
      // 1º passe: da equipe que bateu para outra. 2º (repasse): volta, e aí não pode mais passar.
      const to = r.passes === 0 ? this.nextTeam(r.holder) : r.passedBy;
      if (to == null) return;
      r.passes++;
      r.passeLog = [...(r.passeLog || []), { de: r.holder, para: to, por: p.name }];
      this.room.fx('passa');
      this.giveTo(to, r.holder);
      this.room.update();
    }
  }

  viewFor(role, pid) {
    const r = this.r;
    if (!r) return {};
    const done = this.phase === 'resultado';
    const showOptions = this.phase === 'resposta' || done || role === 'professor';
    const me = pid ? this.room.players.get(pid) : null;
    const v = {
      q: r.q.q, ctx: r.q.ctx, tema: r.q.tema,
      o: showOptions ? r.q.o : null,
      holder: r.holder, passedBy: r.passedBy, passes: r.passes, buzzer: r.buzzer || null, passeLog: r.passeLog || [],
      podePassar: this.phase === 'resposta' && r.passes < 2 && (r.passes === 0 ? this.nextTeam(r.holder) != null : true),
      certa: done || role === 'professor' ? r.q.a : null,
      exp: done ? r.q.exp : null, answer: done ? r.answer : null, outcome: done ? r.outcome : null,
    };
    if (role === 'aluno' && me) {
      v.minhaEquipe = me.team;
      v.bati = r.buzzOrder.includes(pid);
      v.minhaVez = this.phase === 'resposta' && me.team === r.holder;
    }
    return v;
  }
}
