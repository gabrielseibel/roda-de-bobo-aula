// Efeitos sonoros sintetizados (sem arquivos de áudio). Tocam no telão e no painel do professor;
// no celular do aluno, só vibração (para a sala não virar uma orquestra de 30 celulares).
let ctx = null;
let enabled = false;

export function enableSound(on = true) {
  enabled = on;
  if (on && !ctx) {
    try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch { ctx = null; }
  }
  ctx?.resume?.();
}
export const soundOn = () => enabled && !!ctx;

function tone(freq, start, dur, type = 'sine', vol = 0.18) {
  const t = ctx.currentTime + start;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.02);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(ctx.destination);
  o.start(t);
  o.stop(t + dur + 0.05);
}

const SONS = {
  acerto: () => { tone(660, 0, 0.15, 'triangle'); tone(880, 0.12, 0.25, 'triangle'); },
  erro: () => { tone(220, 0, 0.3, 'sawtooth', 0.1); tone(160, 0.18, 0.35, 'sawtooth', 0.1); },
  revela: () => { tone(523, 0, 0.12, 'triangle'); tone(659, 0.1, 0.12, 'triangle'); tone(784, 0.2, 0.3, 'triangle'); },
  tick: () => tone(1200, 0, 0.05, 'square', 0.06),
  campainha: () => { tone(988, 0, 0.12, 'square', 0.08); tone(988, 0.16, 0.12, 'square', 0.08); },
  buzz: () => { tone(330, 0, 0.5, 'square', 0.14); tone(335, 0, 0.5, 'sawtooth', 0.08); },
  passa: () => { tone(500, 0, 0.1, 'triangle'); tone(400, 0.1, 0.15, 'triangle'); },
  torta: () => { tone(300, 0, 0.12, 'sawtooth', 0.12); tone(150, 0.1, 0.4, 'sawtooth', 0.14); },
  risada: () => { [0, 0.14, 0.28, 0.42].forEach((t, i) => tone(520 - i * 40, t, 0.1, 'triangle')); },
  dica: () => tone(740, 0, 0.18, 'sine'),
  roleta: () => { for (let i = 0; i < 26; i++) tone(900, i * (0.05 + i * 0.006), 0.03, 'square', 0.05); },
  fanfarra: () => { [523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.13, 0.28, 'triangle', 0.16)); tone(1047, 0.55, 0.6, 'triangle', 0.14); },
  entrou: () => tone(880, 0, 0.08, 'sine', 0.08),
};

export function play(name) {
  if (!soundOn()) return;
  try { SONS[name]?.(); } catch { /* áudio bloqueado */ }
}

export function vibrate(pattern) {
  try { navigator.vibrate?.(pattern); } catch { /* sem suporte */ }
}
