// SUBINDO A ESCADA — quiz de 10 degraus, do fácil ao difícil. Todo mundo responde a mesma
// pergunta. Acertou: sobe. Errou: cai e leva metade do degrau em que estava. Pode parar a
// qualquer momento e levar o que já tem. Ajudas (uma vez cada): Cortar 2 e Pular.
import { BaseGame } from './base.js';
import { pick, shuffledMcq } from '../bank.js';

export const DEGRAUS = [20, 40, 60, 100, 150, 220, 320, 450, 650, 1000];
const DIFICULDADE = [1, 1, 1, 2, 2, 2, 2, 3, 3, 3];

export class EscadaGame extends BaseGame {
  static id = 'escada';
  static nome = 'Subindo a Escada';
  static emoji = '🪜';
  static rodadas = 10;
  static maxRodadas = 10;
  static regras = [
    '10 degraus, do fácil ao difícil. Todo mundo responde a mesma pergunta.',
    'Acertou: sobe um degrau. <b>Errou: cai</b> e leva metade do que tinha.',
    'Com medo? Toque em <b>Parar</b> e leve os pontos do degrau.',
    'Ajudas, uma vez cada: ✂️ Cortar 2 alternativas · ⏭️ Pular a pergunta.',
  ];

  constructor(room, opts) {
    super(room, opts);
    const n = this.totalRounds;
    // Se a professora pediu menos degraus, usa os do topo da escada (mais valiosos).
    this.ladder = DEGRAUS.slice(DEGRAUS.length - n);
    this.diffs = DIFICULDADE.slice(DIFICULDADE.length - n);
    this.deck = this.diffs.map((d) => pick(room, 'mcq', 1, { d })[0]).filter(Boolean).map(shuffledMcq);
    this.totalRounds = this.deck.length;
    this.ps = {}; // pid -> { level, status: 'subindo'|'parou'|'caiu'|'topo', ajudas, final }
    this.r = null;
  }

  state(pid) {
    return (this.ps[pid] ??= { level: 0, status: 'subindo', ajudas: { cortar: true, pular: true }, final: null });
  }

  prize(level) { return level > 0 ? this.ladder[level - 1] : 0; }

  shouldEnd() {
    // acaba antes se ninguém conectado está mais subindo
    return this.roundNo > 0 && !this.room.activeIds().some((id) => this.state(id).status === 'subindo');
  }

  startRound() {
    const q = this.deck[this.roundNo - 1];
    const ms = this.secs(30) * 1000;
    const ids = this.roundIds().filter((id) => {
      const st = this.state(id);
      // quem entrou no meio do jogo começa do zero, mas joga
      return st.status === 'subindo';
    });
    this.r = { q, ids, answers: {}, cuts: {}, start: Date.now(), ms, out: {} };
    this.phaseTo('pergunta', ms, () => this.reveal());
  }

  reveal() {
    if (this.phase !== 'pergunta') return;
    const r = this.r;
    const level = this.roundNo;
    for (const id of r.ids) {
      const st = this.state(id);
      if (st.status !== 'subindo') continue;
      const ans = r.answers[id];
      const item = { ...r.q, certaTexto: r.q.o[r.q.a] };
      if (!ans) {
        // sem resposta (ou caiu a conexão): para com o que tem, para não punir internet ruim
        st.status = 'parou'; st.final = this.prize(st.level); r.out[id] = 'parou';
        if (this.connected(id)) this.room.record(id, this, item, { correct: false, answer: '(sem resposta)' });
        continue;
      }
      if (ans.parou) { st.status = 'parou'; st.final = this.prize(st.level); r.out[id] = 'parou'; continue; }
      if (ans.pulou) { st.level = level; r.out[id] = 'pulou'; }
      else if (ans.i === r.q.a) { st.level = level; r.out[id] = 'subiu'; }
      else { st.status = 'caiu'; st.final = Math.floor(this.prize(st.level) / 2); r.out[id] = 'caiu'; }
      if (!ans.pulou) this.room.record(id, this, item, { correct: ans.i === r.q.a, ms: ans.ms, answer: r.q.o[ans.i] });
      if (st.status === 'subindo' && level >= this.totalRounds) { st.status = 'topo'; st.final = this.prize(st.level); }
    }
    this.room.fx('revela');
    this.toResult(8000);
  }

  finish() {
    if (this.stopped) return;
    // quem ainda está subindo quando o jogo acaba leva o degrau em que está
    for (const [id, st] of Object.entries(this.ps)) {
      if (st.final == null) st.final = this.prize(st.level);
      if (st.status === 'subindo') st.status = st.level >= this.ladder.length ? 'topo' : 'parou';
      this.award(id, st.final);
    }
    super.finish();
  }

  handle(pid, msg) {
    const r = this.r;
    if (this.phase !== 'pergunta' || !r.ids.includes(pid) || r.answers[pid]) return;
    const st = this.state(pid);
    if (msg.a === 'resposta') {
      const i = Number(msg.i);
      if (!Number.isInteger(i) || i < 0 || i >= r.q.o.length || r.cuts[pid]?.includes(i)) return;
      r.answers[pid] = { i, ms: Date.now() - r.start };
    } else if (msg.a === 'parar') {
      r.answers[pid] = { parou: true };
    } else if (msg.a === 'ajuda' && msg.h === 'cortar' && st.ajudas.cortar) {
      st.ajudas.cortar = false;
      const wrong = r.q.o.map((_, i) => i).filter((i) => i !== r.q.a);
      r.cuts[pid] = wrong.sort(() => Math.random() - 0.5).slice(0, Math.min(2, wrong.length - 1));
      return this.room.update();
    } else if (msg.a === 'ajuda' && msg.h === 'pular' && st.ajudas.pular) {
      st.ajudas.pular = false;
      r.answers[pid] = { pulou: true };
    } else return;
    if (this.allDone(r.ids, (id) => r.answers[id])) this.reveal();
    else this.room.update();
  }

  viewFor(role, pid) {
    const r = this.r;
    const base = { degraus: this.ladder };
    const statuses = { subindo: 0, parou: 0, caiu: 0, topo: 0 };
    for (const id of Object.keys(this.ps)) statuses[this.state(id).status]++;
    base.status = statuses;
    if (!r) return base;
    const done = this.phase === 'resultado';
    Object.assign(base, {
      q: r.q.q, ctx: r.q.ctx, o: r.q.o, tema: r.q.tema, degrau: this.roundNo, vale: this.prize(this.roundNo),
      respondidos: Object.keys(r.answers).length, total: r.ids.length,
      certa: done ? r.q.a : null, exp: done ? r.q.exp : null,
    });
    if (done || role === 'professor') {
      const dist = r.q.o.map(() => 0);
      for (const a of Object.values(r.answers)) if (a.i != null) dist[a.i]++;
      base.dist = dist;
    }
    if (role === 'aluno') {
      const st = this.state(pid);
      base.eu = { level: st.level, status: st.status, ajudas: st.ajudas, final: st.final, garantido: this.prize(st.level), seCair: Math.floor(this.prize(st.level) / 2) };
      base.joga = r.ids.includes(pid);
      base.minha = r.answers[pid] ?? null;
      base.cortadas = r.cuts[pid] || [];
      if (done) base.resultado = r.out[pid] || null;
    }
    if (role !== 'aluno') {
      // quem está em cada degrau (telão mostra os avatares na escada)
      base.naEscada = Object.entries(this.ps).map(([id, st]) => {
        const p = this.room.players.get(id);
        return p && { pid: id, name: p.name, avatar: p.avatar, level: st.level, status: st.status };
      }).filter(Boolean);
    }
    if (role === 'professor') base.quem = Object.fromEntries(r.ids.map((id) => {
      const a = r.answers[id];
      return [id, a ? { i: a.i, parou: a.parou, pulou: a.pulou, ok: done && a.i != null ? a.i === r.q.a : null } : null];
    }));
    return base;
  }
}
