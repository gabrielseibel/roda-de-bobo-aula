// Sala de aula: alunos, equipes, professor (painel), telão, placar, relatório e Roda do Bobo.
// O servidor é a autoridade: guarda as respostas e manda para cada conexão só o que ela pode ver.
import { roomCode, token, cleanName, shuffle, pickOne, clamp } from './util.js';
import { GAMES, CATALOGO } from './games/index.js';
import { TEMAS, TEMA_IDS, countsByTema, parseCustom, temaNome, MISSOES } from './bank.js';

export const LIMITS = { rooms: 300, players: 80, idleMs: 45 * 60_000, maxAgeMs: 6 * 3600_000 };

export const EQUIPES = [
  { nome: 'Time Bit', cor: '#3b82f6', emoji: '🔷' },
  { nome: 'Time Byte', cor: '#f97316', emoji: '🔶' },
  { nome: 'Time Pixel', cor: '#22c55e', emoji: '🟩' },
  { nome: 'Time Nuvem', cor: '#a855f7', emoji: '🟣' },
];
const REACOES = ['👏', '😂', '😮', '🔥', '🤔', '❤️'];
const AVATAR_EMOJIS = ['🦊', '🐼', '🐸', '🐙', '🦁', '🐯', '🐨', '🐵', '🦄', '🐧', '🐢', '🦉', '🐝', '🐳', '🦖', '🐱', '🐶', '🐰', '🤖', '👾', '🎃', '🌵', '🍕', '⚡'];
const CORES = ['#ef4444', '#f97316', '#eab308', '#22c55e', '#14b8a6', '#3b82f6', '#8b5cf6', '#ec4899'];

export const DEFAULT_SETTINGS = {
  temas: [...TEMA_IDS],
  dificuldade: 'misto', // 'misto' | 1 | 2 | 3
  equipes: 2, // 0 = sem equipes
  ritmo: 'auto', // 'auto': avança sozinho · 'professor': espera o botão Próximo
  tempo: 1, // multiplicador dos cronômetros
  bobo: true, // Roda do Bobo no fim de cada jogo
  reacoes: true,
  travada: false, // não deixa ninguém novo entrar
  soMinhas: false,
};

export class Room {
  constructor(code, onEmpty) {
    this.code = code;
    this.hostToken = token();
    this.screenKey = token(6);
    this.createdAt = Date.now();
    this.lastActivity = Date.now();
    this.onEmpty = onEmpty;
    this.settings = { ...DEFAULT_SETTINGS, temas: [...DEFAULT_SETTINGS.temas] };
    this.players = new Map(); // pid -> player
    this.conns = new Set(); // { ws, role, pid }
    this.phase = 'lobby'; // lobby | jogo | placar
    this.game = null;
    this.lastGame = null; // { id, nome, ranking, teamRanking }
    this.aula = null; // { lista: [{ jogo, rodadas }], idx }
    this.history = [];
    this.teamBonus = [0, 0, 0, 0];
    this.gameTeamBonus = [0, 0, 0, 0];
    this.custom = { mcq: [], vf: [] };
    this.customText = '';
    this.used = new Set();
    this.log = []; // uma linha por resposta, para o relatório e o CSV
    this.roleta = null;
    this.feed = [];
    this.seq = 0;
    this._dirty = false;
  }

  // ---------------------------------------------------------------- conexões
  attach(ws, role, pid = null) {
    const conn = { ws, role, pid, lastReaction: 0 };
    this.conns.add(conn);
    ws.roomConn = conn;
    ws.room = this;
    if (pid) {
      const p = this.players.get(pid);
      const wasOff = !p.connected;
      p.connected = true;
      if (wasOff && p.everConnected) this.event(`${p.name} voltou`);
      p.everConnected = true;
    }
    this.touch();
    this.update();
    return conn;
  }

  detach(ws) {
    const conn = ws.roomConn;
    if (!conn) return;
    this.conns.delete(conn);
    if (conn.pid) {
      const stillOn = [...this.conns].some((c) => c.pid === conn.pid);
      const p = this.players.get(conn.pid);
      if (p && !stillOn) {
        p.connected = false;
        p.offSince = Date.now();
        this.event(`${p.name} caiu`);
        this.game?.onDisconnect?.(conn.pid);
      }
    }
    this.update();
  }

  touch() { this.lastActivity = Date.now(); }

  event(text) {
    this.feed.unshift({ t: Date.now(), text });
    this.feed.length = Math.min(this.feed.length, 30);
  }

  // ---------------------------------------------------------------- alunos
  join({ name, avatar, token: tk }) {
    if (tk) {
      const back = [...this.players.values()].find((p) => p.token === tk);
      if (back) return { player: back };
    }
    if (this.settings.travada) return { error: 'A sala está trancada pelo professor.' };
    if (this.players.size >= LIMITS.players) return { error: 'A sala está cheia.' };
    const clean = cleanName(name);
    if (clean.error) return clean;
    let finalName = clean.name;
    const taken = (n) => [...this.players.values()].some((p) => p.name.toLowerCase() === n.toLowerCase());
    for (let i = 2; taken(finalName); i++) finalName = `${clean.name.slice(0, 13)} ${i}`;
    const av = {
      e: AVATAR_EMOJIS.includes(avatar?.e) ? avatar.e : pickOne(AVATAR_EMOJIS),
      c: CORES.includes(avatar?.c) ? avatar.c : pickOne(CORES),
    };
    const p = {
      id: token(6), token: token(), name: finalName, avatar: av, team: this.smallestTeam(),
      score: 0, gameScore: 0, connected: false, everConnected: false, joinedAt: Date.now(), streak: 0,
    };
    this.players.set(p.id, p);
    this.event(`${p.name} entrou`);
    return { player: p };
  }

  smallestTeam() {
    const n = this.settings.equipes;
    if (!n) return null;
    const counts = Array(n).fill(0);
    for (const p of this.players.values()) if (p.team != null && p.team < n) counts[p.team]++;
    return counts.indexOf(Math.min(...counts));
  }

  balanceTeams() {
    const n = this.settings.equipes;
    const list = shuffle([...this.players.values()]);
    list.forEach((p, i) => { p.team = n ? i % n : null; });
  }

  /** Conectados e jogando agora. */
  activeIds() {
    return [...this.players.values()].filter((p) => p.connected).map((p) => p.id);
  }

  award(pid, pts) {
    const p = this.players.get(pid);
    if (!p || !pts) return;
    p.score += pts;
    p.gameScore += pts;
  }

  awardTeam(team, pts) {
    if (team == null) return;
    this.teamBonus[team] += pts;
    this.gameTeamBonus[team] = (this.gameTeamBonus[team] || 0) + pts;
  }

  teamScores(field = 'score') {
    const n = this.settings.equipes;
    if (!n) return [];
    return EQUIPES.slice(0, n).map((t, i) => {
      const members = [...this.players.values()].filter((p) => p.team === i);
      const bonus = field === 'score' ? this.teamBonus[i] : this.gameTeamBonus?.[i] || 0;
      return { i, ...t, membros: members.length, score: members.reduce((s, p) => s + p[field], 0) + bonus };
    });
  }

  /** Uma linha do relatório. `item` precisa de id, tema e texto (q). */
  record(pid, game, item, { correct, ms = null, answer = '', partial = null }) {
    const p = this.players.get(pid);
    if (!p) return;
    p.streak = correct ? p.streak + 1 : 0;
    this.log.push({
      t: Date.now(), pid, aluno: p.name, jogo: game.constructor.id, jogoNome: game.constructor.nome,
      qid: item.id, tema: item.tema, pergunta: item.q || item.t || item.w, resposta: String(answer).slice(0, 120),
      certa: item.certaTexto ?? '', correct: !!correct, partial, ms, exp: item.exp || item.dica || '',
    });
  }

  // ---------------------------------------------------------------- jogos
  startGame(id, opts = {}) {
    const G = GAMES[id];
    if (!G) return 'Jogo desconhecido.';
    const n = this.activeIds().length;
    if (n < G.min) return `${G.nome} precisa de pelo menos ${G.min} aluno${G.min > 1 ? 's' : ''} conectado${G.min > 1 ? 's' : ''}.`;
    if (G.equipes && this.settings.equipes < 2) {
      this.settings.equipes = 2;
      this.balanceTeams();
    }
    this.game?.stop();
    this.roleta = null;
    for (const p of this.players.values()) p.gameScore = 0;
    this.gameTeamBonus = [0, 0, 0, 0];
    const rodadas = clamp(Number(opts.rodadas) || G.rodadas, 1, G.maxRodadas || 20);
    this.game = new G(this, { rodadas });
    this.phase = 'jogo';
    this.event(`Começou: ${G.nome}`);
    this.game.start();
    this.update();
    return null;
  }

  /** Chamado pelo jogo quando ele termina. */
  gameOver(game) {
    if (this.game !== game) return;
    const ranking = [...this.players.values()]
      .filter((p) => game.everPlayed.has(p.id))
      .sort((a, b) => b.gameScore - a.gameScore)
      .map((p) => ({ pid: p.id, name: p.name, avatar: p.avatar, team: p.team, pts: p.gameScore }));
    this.lastGame = { id: game.constructor.id, nome: game.constructor.nome, emoji: game.constructor.emoji, ranking, equipes: this.teamScores('gameScore') };
    this.history.push({ id: this.lastGame.id, nome: this.lastGame.nome, at: Date.now(), ranking: ranking.slice(0, 5).map((r) => ({ name: r.name, pts: r.pts })) });
    game.stop();
    this.game = null;
    this.phase = 'placar';
    this.fx('fanfarra');
    this.event(`Terminou: ${game.constructor.nome}`);
    this.update();
  }

  nextInAula() {
    if (!this.aula) return false;
    this.aula.idx++;
    const item = this.aula.lista[this.aula.idx];
    if (!item) { this.aula = null; return false; }
    const err = this.startGame(item.jogo, item);
    if (err) { this.event(err); return false; }
    return true;
  }

  // ---------------------------------------------------------------- Roda do Bobo
  spinRoleta(mode = 'ultimo') {
    let candidates;
    const conectados = [...this.players.values()].filter((p) => p.connected);
    if (!conectados.length) return 'Ninguém conectado para girar a roda.';
    if (mode === 'ultimo' && this.lastGame?.ranking.length) {
      const ranked = this.lastGame.ranking.filter((r) => this.players.get(r.pid)?.connected);
      const min = Math.min(...ranked.map((r) => r.pts));
      candidates = ranked.filter((r) => r.pts === min).map((r) => r.pid);
    }
    if (!candidates?.length) candidates = conectados.map((p) => p.id);
    const pid = mode === 'mesmo' && this.roleta ? this.roleta.pid : pickOne(candidates);
    const opcoes = shuffle(MISSOES).slice(0, 8);
    this.roleta = { pid, name: this.players.get(pid)?.name, avatar: this.players.get(pid)?.avatar, opcoes, sorteada: randomIndex(opcoes.length), giradaEm: Date.now(), seq: ++this.seq };
    this.fx('roleta');
    this.update();
    return null;
  }

  // ---------------------------------------------------------------- comandos do professor
  hostCommand(msg) {
    const c = msg.c;
    this.touch();
    const g = this.game;
    switch (c) {
      case 'config': return this.applySettings(msg.settings || {});
      case 'perguntas': {
        const text = String(msg.texto ?? '').slice(0, 40_000);
        const parsed = parseCustom(text);
        this.customText = text;
        this.custom = { mcq: parsed.mcq, vf: parsed.vf };
        this.customErros = parsed.erros;
        this.update();
        return null;
      }
      case 'iniciar': this.aula = null; return this.startGame(msg.jogo, msg);
      case 'aula': {
        const lista = (Array.isArray(msg.lista) ? msg.lista : []).filter((x) => GAMES[x?.jogo]).slice(0, 12);
        if (!lista.length) return 'Escolha pelo menos um jogo para a aula.';
        this.aula = { lista, idx: 0 };
        const err = this.startGame(lista[0].jogo, lista[0]);
        if (err) this.aula = null;
        return err;
      }
      case 'proximo': {
        if (this.phase === 'jogo' && g) { g.advance(); this.update(); return null; }
        if (this.phase === 'placar') {
          this.roleta = null;
          if (this.nextInAula()) return null;
          this.phase = 'lobby';
          this.update();
        }
        return null;
      }
      case 'pausar': g?.pause(); this.update(); return null;
      case 'retomar': g?.resume(); this.update(); return null;
      case 'encerrar': if (g) { this.aula = null; g.finish(); } return null;
      case 'cancelar': if (g) { g.stop(); this.game = null; this.aula = null; this.phase = 'lobby'; this.update(); } return null;
      case 'lobby': g?.stop(); this.game = null; this.aula = null; this.roleta = null; this.phase = 'lobby'; this.update(); return null;
      case 'roleta': return this.spinRoleta(msg.modo);
      case 'fecharRoleta': this.roleta = null; this.update(); return null;
      case 'expulsar': {
        const p = this.players.get(msg.pid);
        if (!p) return null;
        for (const conn of [...this.conns]) if (conn.pid === p.id) { this.send(conn.ws, { t: 'expulso' }); conn.ws.close(); }
        this.players.delete(p.id);
        g?.onDisconnect?.(p.id);
        this.event(`${p.name} foi removido`);
        this.update();
        return null;
      }
      case 'renomear': {
        const p = this.players.get(msg.pid);
        const clean = cleanName(msg.name);
        if (!p) return null;
        if (clean.error) return clean.error;
        p.name = clean.name;
        this.update();
        return null;
      }
      case 'equipe': {
        const p = this.players.get(msg.pid);
        const t = Number(msg.team);
        if (p && Number.isInteger(t) && t >= 0 && t < this.settings.equipes) p.team = t;
        this.update();
        return null;
      }
      case 'sortearEquipes': this.balanceTeams(); this.update(); return null;
      case 'zerar':
        for (const p of this.players.values()) { p.score = 0; p.gameScore = 0; }
        this.teamBonus = [0, 0, 0, 0];
        this.update();
        return null;
      default: return 'Comando desconhecido.';
    }
  }

  applySettings(s) {
    const st = this.settings;
    if (Array.isArray(s.temas)) st.temas = s.temas.filter((t) => TEMA_IDS.includes(t));
    if (s.dificuldade !== undefined) st.dificuldade = [1, 2, 3].includes(Number(s.dificuldade)) ? Number(s.dificuldade) : 'misto';
    if (s.equipes !== undefined) {
      const n = clamp(Number(s.equipes) || 0, 0, 4);
      const changed = n !== st.equipes;
      st.equipes = n === 1 ? 2 : n;
      if (changed && this.phase !== 'jogo') this.balanceTeams();
    }
    if (s.ritmo !== undefined) st.ritmo = s.ritmo === 'professor' ? 'professor' : 'auto';
    if (s.tempo !== undefined) st.tempo = [0.75, 1, 1.5, 2].includes(Number(s.tempo)) ? Number(s.tempo) : 1;
    for (const k of ['bobo', 'reacoes', 'travada', 'soMinhas']) if (s[k] !== undefined) st[k] = !!s[k];
    this.update();
    return null;
  }

  reaction(conn, emoji) {
    if (!this.settings.reacoes || !REACOES.includes(emoji) || !conn.pid) return;
    const now = Date.now();
    if (now - conn.lastReaction < 1200) return;
    conn.lastReaction = now;
    const p = this.players.get(conn.pid);
    for (const c of this.conns) if (c.role !== 'aluno') this.send(c.ws, { t: 'reacao', e: emoji, name: p?.name, cor: p?.avatar.c });
  }

  // ---------------------------------------------------------------- envio
  fx(som) {
    for (const c of this.conns) this.send(c.ws, { t: 'som', s: som });
  }

  send(ws, data) {
    if (ws?.readyState === 1) ws.send(JSON.stringify(data));
  }

  connOf(pid) {
    for (const c of this.conns) if (c.pid === pid) return c.ws;
    return null;
  }

  /** Junta as atualizações do mesmo instante num envio só. */
  update() {
    if (this._dirty) return;
    this._dirty = true;
    setImmediate(() => {
      this._dirty = false;
      this.broadcast();
    });
  }

  broadcast() {
    let hostView = null, screenView = null;
    for (const c of this.conns) {
      let v;
      if (c.role === 'professor') v = hostView ??= this.view('professor');
      else if (c.role === 'telao') v = screenView ??= this.view('telao');
      else v = this.view('aluno', c.pid);
      this.send(c.ws, { t: 'estado', s: v });
    }
  }

  view(role, pid = null) {
    const players = [...this.players.values()];
    const ranked = [...players].sort((a, b) => b.score - a.score);
    const pub = (p) => ({ pid: p.id, name: p.name, avatar: p.avatar, team: p.team, score: p.score, gameScore: p.gameScore, connected: p.connected });
    const v = {
      agora: Date.now(),
      role,
      sala: {
        code: this.code,
        phase: this.phase,
        settings: this.settings,
        equipes: this.teamScores(),
        aula: this.aula && { lista: this.aula.lista.map((x) => ({ ...x, nome: GAMES[x.jogo].nome, emoji: GAMES[x.jogo].emoji })), idx: this.aula.idx },
        conectados: players.filter((p) => p.connected).length,
        total: players.length,
      },
      jogadores: ranked.map(pub),
      jogo: this.game ? this.game.view(role, pid) : null,
      ultimo: this.phase === 'placar' ? this.lastGame : null,
      roleta: this.roleta,
    };
    if (role === 'aluno') {
      const me = this.players.get(pid);
      if (me) v.eu = { ...pub(me), rank: ranked.indexOf(me) + 1, streak: me.streak };
      // aluno não precisa da lista completa durante o jogo: manda só o top 10 + ele mesmo
      if (this.phase === 'jogo') v.jogadores = v.jogadores.slice(0, 10);
    }
    if (role === 'professor') {
      v.professor = {
        screenKey: this.screenKey,
        catalogo: CATALOGO,
        temas: TEMAS,
        contagem: countsByTema(),
        minhas: { mcq: this.custom.mcq.length, vf: this.custom.vf.length, erros: this.customErros || [], texto: this.customText },
        feed: this.feed.slice(0, 12),
        historico: this.history,
        relatorio: this.report(),
      };
    }
    return v;
  }

  // ---------------------------------------------------------------- relatório
  report() {
    const porAluno = {}, porQuestao = {}, porTema = {};
    for (const r of this.log) {
      const a = (porAluno[r.pid] ??= { pid: r.pid, name: r.aluno, total: 0, certas: 0, ms: 0, nms: 0, temas: {} });
      a.total++; if (r.correct) a.certas++;
      if (r.ms != null) { a.ms += r.ms; a.nms++; }
      const at = (a.temas[r.tema] ??= [0, 0]); at[1]++; if (r.correct) at[0]++;
      const key = `${r.jogo}:${r.qid}`;
      const q = (porQuestao[key] ??= { qid: r.qid, jogo: r.jogoNome, tema: r.tema, temaNome: temaNome(r.tema), pergunta: r.pergunta, certa: r.certa, exp: r.exp, total: 0, certas: 0, respostas: {} });
      q.total++; if (r.correct) q.certas++;
      if (!r.correct && r.resposta) q.respostas[r.resposta] = (q.respostas[r.resposta] || 0) + 1;
      const t = (porTema[r.tema] ??= { tema: r.tema, nome: temaNome(r.tema), total: 0, certas: 0 }); t.total++; if (r.correct) t.certas++;
    }
    const alunos = Object.values(porAluno).map((a) => ({ ...a, mediaMs: a.nms ? Math.round(a.ms / a.nms) : null }));
    const questoes = Object.values(porQuestao)
      .map((q) => ({ ...q, erroComum: Object.entries(q.respostas).sort((x, y) => y[1] - x[1])[0]?.[0] || null, respostas: undefined }))
      .sort((x, y) => x.certas / x.total - y.certas / y.total || y.total - x.total);
    return { respostas: this.log.length, alunos, questoes: questoes.slice(0, 60), temas: Object.values(porTema) };
  }

  csv() {
    const head = ['horario', 'aluno', 'jogo', 'tema', 'pergunta', 'resposta', 'resposta_certa', 'acertou', 'parcial', 'tempo_s'];
    const esc = (s) => `"${String(s ?? '').replace(/"/g, '""')}"`;
    const rows = this.log.map((r) => [
      new Date(r.t).toLocaleTimeString('pt-BR', { timeZone: 'America/Sao_Paulo' }), r.aluno, r.jogoNome, temaNome(r.tema), r.pergunta,
      r.resposta, r.certa, r.correct ? 'sim' : 'não', r.partial ?? '', r.ms != null ? (r.ms / 1000).toFixed(1).replace('.', ',') : '',
    ].map(esc).join(';'));
    return '﻿' + [head.join(';'), ...rows].join('\r\n');
  }

  destroy() {
    this.game?.stop();
    for (const c of this.conns) { this.send(c.ws, { t: 'fechada' }); c.ws.close(); }
    this.conns.clear();
  }
}

function randomIndex(n) { return Math.floor(Math.random() * n); }

// ---------------------------------------------------------------- registro de salas
export class Rooms {
  constructor() {
    this.map = new Map();
    this.sweeper = setInterval(() => this.sweep(), 60_000);
    this.sweeper.unref?.();
  }

  create() {
    if (this.map.size >= LIMITS.rooms) this.sweep(true);
    if (this.map.size >= LIMITS.rooms) return null;
    const code = roomCode((c) => this.map.has(c));
    const room = new Room(code);
    this.map.set(code, room);
    return room;
  }

  get(code) { return this.map.get(String(code ?? '').toUpperCase().trim()); }

  sweep(aggressive = false) {
    const now = Date.now();
    for (const [code, r] of this.map) {
      const idle = now - r.lastActivity;
      const empty = r.conns.size === 0;
      if ((empty && idle > (aggressive ? 5 * 60_000 : LIMITS.idleMs)) || now - r.createdAt > LIMITS.maxAgeMs) {
        r.destroy();
        this.map.delete(code);
      }
    }
  }

  stop() { clearInterval(this.sweeper); for (const r of this.map.values()) r.destroy(); this.map.clear(); }
}
