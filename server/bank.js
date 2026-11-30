// Banco de perguntas: o que veio do Office Playground (banco.json) + o conteúdo escrito
// para o jogo (extra.js) + as perguntas que a professora cola no painel (tema "minhas").
import { readFileSync } from 'node:fs';
import { shuffle } from './util.js';
import { MCQ_EXTRA, VF_EXTRA, ORDEM_EXTRA, LINHA, TERMOS, MISSOES } from './data/extra.js';

const banco = JSON.parse(readFileSync(new URL('./data/banco.json', import.meta.url), 'utf8'));

export const TEMAS = [
  { id: 'computador', nome: 'Computador e softwares', emoji: '💻' },
  { id: 'internet', nome: 'Internet, e-mail e nuvem', emoji: '🌐' },
  { id: 'seguranca', nome: 'Segurança digital', emoji: '🛡️' },
  { id: 'redes', nome: 'Redes', emoji: '🔌' },
  { id: 'word', nome: 'Word', emoji: '📝' },
  { id: 'excel', nome: 'Excel', emoji: '📊' },
  { id: 'ppt', nome: 'PowerPoint', emoji: '🎨' },
  { id: 'office', nome: 'Office em geral', emoji: '🗂️' },
];
export const TEMA_IDS = TEMAS.map((t) => t.id);
export const temaNome = (id) => (id === 'minhas' ? 'Minhas perguntas' : TEMAS.find((t) => t.id === id)?.nome || id);

export const BANK = {
  mcq: [...banco.mcq, ...MCQ_EXTRA],
  vf: [...banco.vf, ...VF_EXTRA],
  ordem: [...banco.ordem, ...ORDEM_EXTRA],
  linha: LINHA,
  termo: TERMOS,
};
export { MISSOES };

export function countsByTema() {
  const out = {};
  for (const t of TEMA_IDS) {
    out[t] = Object.fromEntries(Object.entries(BANK).map(([k, list]) => [k, list.filter((x) => x.tema === t).length]));
  }
  return out;
}

/**
 * Escolhe `n` itens de um tipo, seguindo os temas e a dificuldade da sala e evitando repetir
 * o que já saiu. Se faltar, vai afrouxando: primeiro a dificuldade, depois os temas, e por fim
 * deixa repetir.
 *   opts.d: dificuldade exata pedida pelo jogo (a Escada usa) · opts.filter: filtro extra
 */
export function pick(room, kind, n, opts = {}) {
  const used = room.used;
  const temas = room.settings.temas.length ? room.settings.temas : TEMA_IDS;
  const custom = room.custom[kind] || [];
  const all = [...BANK[kind], ...custom];
  const ok = opts.filter || (() => true);
  const wantD = opts.d ?? (room.settings.dificuldade === 'misto' ? null : Number(room.settings.dificuldade));
  const temaOk = (x) => x.tema === 'minhas' || temas.includes(x.tema);
  // As perguntas da professora entram primeiro quando ela marcou "usar só as minhas".
  const onlyMine = room.settings.soMinhas && custom.some(ok);

  const tiers = onlyMine
    ? [(x) => x.tema === 'minhas' && !used.has(x.id), (x) => x.tema === 'minhas']
    : [
        (x) => temaOk(x) && (wantD == null || x.d === wantD) && !used.has(x.id),
        (x) => temaOk(x) && (wantD == null || Math.abs((x.d ?? 2) - wantD) <= 1) && !used.has(x.id),
        (x) => temaOk(x) && !used.has(x.id),
        (x) => !used.has(x.id),
        () => true,
      ];

  const chosen = [];
  const seen = new Set();
  for (const tier of tiers) {
    if (chosen.length >= n) break;
    const pool = shuffle(all.filter((x) => ok(x) && !seen.has(x.id) && tier(x)));
    for (const x of pool) {
      if (chosen.length >= n) break;
      chosen.push(x);
      seen.add(x.id);
    }
  }
  chosen.forEach((x) => used.add(x.id));
  return chosen;
}

/** Embaralha as alternativas de uma pergunta de múltipla escolha (as do extra.js têm a certa sempre em 0). */
export function shuffledMcq(q) {
  const order = shuffle(q.o.map((_, i) => i));
  return { ...q, o: order.map((i) => q.o[i]), a: order.indexOf(q.a) };
}

/**
 * Perguntas da professora, uma por linha:
 *   Qual atalho copia? ; *Ctrl + C ; Ctrl + V ; Ctrl + X >> explicação opcional
 *   V: O Excel trabalha com células. >> explicação opcional
 *   F: O Word serve para fazer planilhas.
 * A alternativa certa leva *. Separador: ponto e vírgula ou barra vertical. # comenta a linha.
 */
export function parseCustom(text) {
  const mcq = [], vf = [], erros = [];
  const lines = String(text ?? '').split(/\r?\n/).slice(0, 300);
  lines.forEach((raw, i) => {
    const line = raw.trim();
    if (!line || line.startsWith('#')) return;
    const [body, ...expParts] = line.split('>>');
    const exp = expParts.join('>>').trim().slice(0, 300);
    const vfMatch = body.match(/^\s*([VF])\s*:\s*(.+)$/i);
    if (vfMatch) {
      vf.push({ id: `minha-vf-${i}`, tema: 'minhas', d: 2, q: vfMatch[2].trim().slice(0, 300), v: vfMatch[1].toUpperCase() === 'V', exp });
      return;
    }
    const parts = body.split(/[;|]/).map((s) => s.trim()).filter(Boolean);
    if (parts.length < 3) return erros.push(`Linha ${i + 1}: precisa da pergunta e de pelo menos 2 alternativas.`);
    const [q, ...ops] = parts;
    const a = ops.findIndex((o) => o.startsWith('*'));
    if (a < 0) return erros.push(`Linha ${i + 1}: marque a alternativa certa com *.`);
    if (ops.length > 6) return erros.push(`Linha ${i + 1}: no máximo 6 alternativas.`);
    mcq.push({ id: `minha-mcq-${i}`, tema: 'minhas', d: 2, q: q.slice(0, 300), o: ops.map((o) => o.replace(/^\*/, '').trim().slice(0, 120)), a, exp });
  });
  return { mcq, vf, erros };
}
