// Importa as perguntas do Office Playground para o banco do jogo (server/data/banco.json).
//
// Uso:
//   node tools/importar-office-playground.mjs ../office-playground
//
// O script copia a pasta data/ do Office Playground para uma pasta temporária,
// ajusta os imports do TypeScript e carrega tudo com o Node (--experimental-strip-types,
// Node 22.6 ou mais novo). Depois converte para o formato do jogo:
//   mcq:   { id, tema, d, q, o: [..], a, exp, ctx? }
//   vf:    { id, tema, d, q, v, exp }
//   ordem: { id, tema, d, t, items: [..na ordem certa..], exp }
import { cpSync, mkdtempSync, readdirSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const raiz = resolve(process.argv[2] || '../office-playground');
const aqui = fileURLToPath(new URL('.', import.meta.url));
const saida = join(aqui, '..', 'server', 'data', 'banco.json');

if (!process.env.RODA_IMPORT_CHILD) {
  const tmp = mkdtempSync(join(tmpdir(), 'roda-import-'));
  cpSync(join(raiz, 'data'), tmp, { recursive: true });
  cpSync(join(raiz, 'types', 'game.ts'), join(tmp, 'types.ts'));
  for (const f of readdirSync(tmp).filter((x) => x.endsWith('.ts'))) {
    const p = join(tmp, f);
    const src = readFileSync(p, 'utf8')
      .replace(/from "@\/data\/([A-Za-z0-9]+)"/g, 'from "./$1.ts"')
      .replace(/from "@\/types\/game"/g, 'from "./types.ts"');
    writeFileSync(p, src);
  }
  writeFileSync(join(tmp, 'package.json'), '{"type":"module"}');
  const r = spawnSync(process.execPath, ['--experimental-strip-types', '--no-warnings', fileURLToPath(import.meta.url), tmp], {
    stdio: 'inherit',
    env: { ...process.env, RODA_IMPORT_CHILD: '1' },
  });
  rmSync(tmp, { recursive: true, force: true });
  process.exit(r.status ?? 1);
}

// ---------- processo filho: carrega os .ts e converte ----------
const dir = process.argv[2];
const A = await import(join(dir, 'activities.ts'));
const C5 = await import(join(dir, 'cursoInfoEssencialAula5.ts'));
const R2 = await import(join(dir, 'cursoInfoEssencialRedesAula2.ts'));
const atividades = Object.values(A).find((v) => Array.isArray(v) && v[0]?.prompt);

const D = { facil: 1, medio: 2, dificil: 3 };
const TEMA_INFO = {
  'arquivos-sistema': 'computador', utilitarios: 'computador', hardware: 'computador',
  internet: 'internet', 'email-agenda': 'internet', 'nuvem-google': 'internet',
  'ia-etica': 'internet', 'marketing-digital': 'internet',
  seguranca: 'seguranca', 'planilhas-essencial': 'excel', 'word-abnt': 'word',
};
function temaDe(x) {
  if (x.app === 'info') return TEMA_INFO[x.category] || 'computador';
  if (x.app === 'geral') return 'office';
  return x.app; // word, excel, ppt
}

// sorteio estável (mesmo resultado a cada importação)
function hash(s) { let h = 0; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0; return h; }
function embaralhaFixo(arr, seed) {
  const a = [...arr]; let h = hash(seed);
  for (let i = a.length - 1; i > 0; i--) { h = (h * 1103515245 + 12345) >>> 0; const j = h % (i + 1); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
function montaMcq(id, tema, d, q, certa, erradas, exp, ctx) {
  const o = embaralhaFixo([certa, ...erradas], id);
  const item = { id, tema, d, q, o, a: o.indexOf(certa), exp };
  if (ctx) item.ctx = ctx;
  return item;
}

const mcq = [], vf = [], ordem = [];
const nomeTecla = (k) => ({ ctrl: 'Ctrl', shift: 'Shift', alt: 'Alt', enter: 'Enter', tab: 'Tab', esc: 'Esc', delete: 'Delete', home: 'Home', end: 'End', space: 'Espaço' }[k] || (k.length === 1 ? k.toUpperCase() : k.toUpperCase()));
const atalho = (keys) => keys.map(nomeTecla).join(' + ');
const atalhos = atividades.filter((x) => x.type === 'shortcut');

for (const x of atividades) {
  const tema = temaDe(x), d = D[x.difficulty] || 1;
  if (x.type === 'mcq') {
    const item = { id: x.id, tema, d, q: x.prompt, o: x.options, a: x.correctIndex, exp: x.explanation };
    if (x.context) item.ctx = x.context;
    mcq.push(item);
  } else if (x.type === 'true-false') {
    vf.push({ id: x.id, tema, d, q: x.prompt, v: x.correctBool, exp: x.explanation });
  } else if (x.type === 'order') {
    ordem.push({ id: x.id, tema, d, t: x.prompt, items: x.items, exp: x.explanation });
  } else if (x.type === 'shortcut') {
    const certa = atalho(x.keys);
    const outras = [...new Set(embaralhaFixo(atalhos.filter((s) => s.id !== x.id), x.id).map((s) => atalho(s.keys)))]
      .filter((k) => k !== certa).slice(0, 3);
    mcq.push(montaMcq(x.id, tema, d, `Qual atalho serve para: ${x.prompt.toLowerCase()}?`, certa, outras, x.explanation));
  }
}

// ---------- Informática Essencial, UC2 Aula 5: softwares e licenças ----------
const LIC = Object.fromEntries(C5.LICENCAS.map((l) => [l.id, l.nome]));
C5.PROGRAMAS.forEach((p, i) => {
  const certa = LIC[p.licenca];
  mcq.push(montaMcq(`c5-lic-${i}`, 'computador', 2, `Qual é o tipo de licença do ${p.nome} (${p.uso.toLowerCase()})?`, certa,
    Object.values(LIC).filter((n) => n !== certa), p.explicacao));
});
const VEREDITO = { pode: 'Pode', nao: 'Não pode', depende: 'Depende' };
C5.SITUACOES.forEach((s, i) => {
  mcq.push({ id: `c5-sit-${i}`, tema: 'computador', d: 2, q: `Pode ou não pode? ${s.texto}`, o: ['Pode', 'Não pode', 'Depende'],
    a: ['pode', 'nao', 'depende'].indexOf(s.resposta), exp: s.explicacao });
});
C5.COMPATIBILIDADE.forEach((c, i) => {
  vf.push({ id: `c5-comp-${i}`, tema: 'computador', d: 2, q: `Computador: ${c.computador}. Programa: ${c.programa}. Ele instala?`,
    v: c.instala, exp: c.explicacao, sim: 'Instala', nao: 'Não instala' });
});
C5.CHAMADOS.forEach((c, i) => {
  mcq.push({ id: `c5-cha-${i}`, tema: 'computador', d: 2, q: `Chamado de ${c.quem}: "${c.relato}" Qual é a causa?`, o: c.causas, a: c.causaCerta,
    exp: `Solução: ${c.solucoes[c.solucaoCerta]}.` });
});
C5.VERDADE_OU_MITO_SOFTWARE.forEach((v, i) => vf.push({ id: `c5-vom-${i}`, tema: 'computador', d: 1, q: v.frase, v: v.verdade, exp: v.explicacao }));
ordem.push({ id: 'c5-desinstalar', tema: 'computador', d: 2, t: 'Desinstalar um programa no Windows 11: coloque os passos em ordem', items: C5.CAMINHO_DESINSTALAR,
  exp: 'Desinstale pelo caminho do sistema. Apagar a pasta deixa atalhos e registros para trás.' });

// ---------- Redes, UC3 Aula 2: segurança ----------
R2.GOLPES.forEach((g, i) => vf.push({ id: `r2-golpe-${i}`, tema: 'seguranca', d: 1, q: `É golpe? ${g.texto}`, v: g.golpe, exp: g.explicacao, sim: 'É golpe', nao: 'É legítimo' }));
const rotulos = (ops) => Object.fromEntries(ops.map((o) => [o.id, o.rotulo]));
const AM = rotulos(R2.AMEACAS_OPCOES), DF = rotulos(R2.DEFESA_OPCOES);
R2.AMEACAS.forEach((x, i) => {
  const id = `r2-ameaca-${i}`;
  mcq.push(montaMcq(id, 'seguranca', 2, `Qual ameaça é essa? ${x.texto}`, AM[x.certa], embaralhaFixo(Object.keys(AM).filter((k) => k !== x.certa), id).slice(0, 3).map((k) => AM[k]), x.explicacao));
});
R2.DEFESAS.forEach((x, i) => {
  const id = `r2-defesa-${i}`;
  mcq.push(montaMcq(id, 'seguranca', 2, `Qual defesa resolve? ${x.texto}`, DF[x.certa], embaralhaFixo(Object.keys(DF).filter((k) => k !== x.certa), id).slice(0, 3).map((k) => DF[k]), x.explicacao));
});
R2.LOGS.forEach((l, i) => {
  mcq.push({ id: `r2-log-${i}`, tema: 'seguranca', d: 3, q: l.enunciado, ctx: l.linhas.join('\n'), o: l.opcoes.map((o) => o.rotulo),
    a: l.opcoes.findIndex((o) => o.id === l.certa), exp: l.explicacao });
});
R2.VERDADE_OU_MITO.forEach((v, i) => vf.push({ id: `r2-vom-${i}`, tema: 'seguranca', d: 1, q: v.texto, v: v.verdade, exp: v.explicacao }));

const banco = { geradoEm: new Date().toISOString().slice(0, 10), fonte: 'office-playground', mcq, vf, ordem };
writeFileSync(saida, JSON.stringify(banco, null, 1) + '\n');
console.log(`banco.json: ${mcq.length} múltipla escolha, ${vf.length} verdadeiro/falso, ${ordem.length} ordenar`);
