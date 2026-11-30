// Base dos jogos. Cada jogo é uma máquina de fases:
//   intro (regras na tela) → rodada (fase de jogo própria) → resultado → próxima rodada … → fim
// O professor pode adiantar qualquer fase com "Próximo", pausar e retomar.
// Com ritmo "professor", as telas de resultado esperam o botão em vez de avançar sozinhas.

export class BaseGame {
  static id = 'base';
  static nome = 'Jogo';
  static emoji = '🎲';
  static min = 1;
  static rodadas = 8;
  static maxRodadas = 20;
  static equipes = false;

  constructor(room, opts = {}) {
    this.room = room;
    this.totalRounds = opts.rodadas ?? this.constructor.rodadas;
    this.roundNo = 0;
    this.phase = 'intro';
    this.timer = null;
    this.deadline = null;
    this.timerFn = null;
    this.paused = false;
    this.remaining = null;
    this.everPlayed = new Set();
    this.stopped = false;
  }

  get s() { return this.room.settings; }

  /** Segundos de resposta já ajustados pelo multiplicador de tempo da sala. */
  secs(base) { return Math.round(base * (this.s.tempo || 1)); }

  start() {
    this.phase = 'intro';
    this.setTimer(this.s.ritmo === 'professor' ? null : 9000, () => this.nextRound());
  }

  nextRound() {
    if (this.stopped) return;
    if (this.roundNo >= this.totalRounds || this.shouldEnd?.()) return this.finish();
    this.roundNo++;
    this.startRound();
    this.room.update();
  }

  /** Define a fase e um cronômetro (ms = null: sem cronômetro, espera o professor). */
  phaseTo(phase, ms, fn) {
    this.phase = phase;
    this.setTimer(ms, fn);
  }

  setTimer(ms, fn) {
    clearTimeout(this.timer);
    this.timer = null;
    this.timerFn = fn;
    const resuming = this.paused && this.remaining != null;
    this.paused = false;
    this.remaining = null;
    if (!resuming) this.duration = ms;
    if (ms == null) { this.deadline = null; return; }
    this.deadline = Date.now() + ms;
    this.timer = setTimeout(() => {
      this.timer = null;
      this.deadline = null;
      if (!this.stopped) { fn(); this.room.update(); }
    }, ms);
  }

  /** Tela de resultado da rodada. */
  toResult(ms = 9000) {
    this.room.update();
    this.phaseTo('resultado', this.s.ritmo === 'professor' ? null : ms, () => this.nextRound());
  }

  pause() {
    if (this.paused || !this.timer) { this.paused = true; return; }
    this.remaining = Math.max(500, this.deadline - Date.now());
    clearTimeout(this.timer);
    this.timer = null;
    this.paused = true;
  }

  resume() {
    if (!this.paused) return;
    this.paused = false;
    if (this.remaining != null && this.timerFn) this.setTimer(this.remaining, this.timerFn);
  }

  /** Botão "Próximo" do professor. */
  advance() {
    if (this.paused) this.resume();
    if (this.phase === 'intro' || this.phase === 'resultado') return this.nextRound();
    this.skip();
  }

  /** Encerrar a fase de jogo atual (todos responderam, tempo acabou ou o professor adiantou). */
  skip() { this.timerFn?.(); }

  finish() {
    if (this.stopped) return;
    this.stop();
    this.room.gameOver(this);
  }

  stop() {
    this.stopped = true;
    clearTimeout(this.timer);
    this.timer = null;
  }

  connected(pid) { return !!this.room.players.get(pid)?.connected; }

  /** Quem participa da rodada: todos conectados agora. */
  roundIds() {
    const ids = this.room.activeIds();
    ids.forEach((id) => this.everPlayed.add(id));
    return ids;
  }

  /** Todos que podem responder já responderam? */
  allDone(ids, done) {
    return ids.every((id) => done(id) || !this.connected(id));
  }

  award(pid, pts) { this.room.award(pid, Math.round(pts)); }

  /** Pontos de velocidade: de `base` (no fim do tempo) até `base + bonus` (resposta imediata). */
  speedPoints(base, bonus, ms, totalMs) {
    const f = Math.max(0, Math.min(1, 1 - ms / totalMs));
    return Math.round(base + bonus * f);
  }

  view(role, pid) {
    const G = this.constructor;
    return {
      id: G.id, nome: G.nome, emoji: G.emoji, regras: G.regras,
      phase: this.phase, rodada: this.roundNo, rodadas: this.totalRounds,
      deadline: this.paused ? null : this.deadline, pausado: this.paused, restante: this.paused ? this.remaining : null, duracao: this.duration ?? null,
      participa: pid ? this.everPlayed.has(pid) || this.phase === 'intro' : true,
      ...this.viewFor(role, pid),
    };
  }

  viewFor() { return {}; }
}
