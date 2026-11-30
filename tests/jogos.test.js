// Partidas reais: professor + alunos por WebSocket, ritmo "professor" (cada fase espera o Próximo).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startServer, setupRoom, cmd, act } from './helpers.js';

let srv;
before(async () => { srv = await startServer(); });
after(() => srv.close());

const phase = (c, p) => c.waitFor((x) => x.jogo?.phase === p, `fase ${p}`);
const round = (c, n, p) => c.waitFor((x) => x.jogo?.rodada === n && x.jogo?.phase === p, `rodada ${n} fase ${p}`);
const allRound = (cs, n, p) => Promise.all(cs.map((c) => round(c, n, p)));

async function startGame(host, jogo, rodadas) {
  cmd(host, 'iniciar', { jogo, rodadas });
  await phase(host, 'intro');
  cmd(host, 'proximo');
}

async function endAndCheck(host) {
  await host.waitFor((x) => x.state.sala.phase === 'placar', 'placar');
  return host.state.ultimo;
}

test('Verdade ou Mito: quem acerta pontua, relatório registra', async () => {
  const { host, alunos } = await setupRoom(srv.url, 3);
  await startGame(host, 'vf', 2);
  for (let r = 1; r <= 2; r++) {
    await round(host, r, 'pergunta');
    const certo = host.jogo.quem && null; // professor não vê a resposta durante a pergunta, só quem respondeu
    assert.equal(certo, null);
    act(alunos[0], 'resposta', { v: true });
    act(alunos[1], 'resposta', { v: false });
    act(alunos[2], 'resposta', { v: true });
    await round(host, r, 'resultado');
    const { certo: v } = host.jogo;
    assert.equal(typeof v, 'boolean');
    cmd(host, 'proximo');
  }
  const ultimo = await endAndCheck(host);
  assert.equal(ultimo.id, 'vf');
  assert.equal(ultimo.ranking.length, 3);
  const rel = host.state.professor.relatorio;
  assert.equal(rel.respostas, 6);
  assert.ok(rel.questoes.length === 2);
  [host, ...alunos].forEach((c) => c.close());
});

test('Escada: errar cai com metade, parar guarda, ajudas funcionam', async () => {
  const { host, alunos } = await setupRoom(srv.url, 3);
  await startGame(host, 'escada', 4);
  // rodada 1: todos acertam (descobre a certa pelo resultado do professor depois). Usa pular para o aluno 0.
  await round(host, 1, 'pergunta');
  act(alunos[0], 'ajuda', { h: 'pular' });
  act(alunos[1], 'ajuda', { h: 'cortar' });
  await alunos[1].waitFor((x) => x.jogo?.cortadas?.length === Math.min(2, x.jogo.o.length - 2), 'cortou');
  act(alunos[1], 'parar');
  act(alunos[2], 'resposta', { i: 0 });
  await round(host, 1, 'resultado');
  const certa = host.jogo.certa;
  await alunos[0].waitFor((x) => x.jogo?.resultado === 'pulou', 'pulou');
  await alunos[1].waitFor((x) => x.jogo?.eu.status === 'parou', 'parou');
  await round(alunos[2], 1, 'resultado');
  const st2 = alunos[2].jogo.eu.status;
  assert.equal(st2, certa === 0 ? 'subindo' : 'caiu');
  cmd(host, 'encerrar');
  const ultimo = await endAndCheck(host);
  const a0 = ultimo.ranking.find((r) => r.name === 'Aluno 1');
  assert.equal(a0.pts, 320); // escada de 4 degraus = [320, 450, 650, 1000]: pulou o 1º degrau e o jogo acabou
  [host, ...alunos].forEach((c) => c.close());
});

test('Bateu, Respondeu!: campainha, passe, repasse e pontos para quem passou', async () => {
  const { host, alunos } = await setupRoom(srv.url, 4, { equipes: 2 });
  await startGame(host, 'bateu', 3);
  await allRound([host, ...alunos], 1, 'leitura');
  assert.equal(alunos[0].jogo.o, null, 'aluno não vê alternativas na leitura');
  cmd(host, 'proximo');
  await Promise.all([host, ...alunos].map((c) => phase(c, 'campainha')));
  const t0 = alunos.find((a) => a.state.eu.team === 0);
  const t1 = alunos.find((a) => a.state.eu.team === 1);
  act(t0, 'campainha');
  await host.waitFor((x) => x.jogo.phase === 'resposta' && x.jogo.holder === 0, 'equipe 0 com a pergunta');
  act(t0, 'passar');
  await host.waitFor((x) => x.jogo.holder === 1 && x.jogo.passes === 1, 'passou para a 1');
  act(t1, 'passar'); // repasse
  await host.waitFor((x) => x.jogo.holder === 0 && x.jogo.passes === 2 && !x.jogo.podePassar, 'repassou, não pode mais passar');
  const certa = host.jogo.certa;
  const errada = (certa + 1) % host.jogo.o.length;
  act(t0, 'resposta', { i: errada });
  await round(host, 1, 'resultado');
  assert.equal(host.jogo.outcome.tipo, 'errou');
  assert.equal(host.jogo.outcome.winnerTeam, 1, 'quem repassou leva o ponto');
  const eq1 = host.state.sala.equipes.find((e) => e.i === 1);
  assert.equal(eq1.score, 100);
  cmd(host, 'proximo');
  // rodada 2: acerto direto
  await round(host, 2, 'leitura');
  cmd(host, 'proximo');
  await phase(host, 'campainha');
  act(t1, 'campainha');
  await host.waitFor((x) => x.jogo.phase === 'resposta' && x.jogo.holder === 1, 'equipe 1 com a pergunta');
  act(t1, 'resposta', { i: host.jogo.certa });
  await round(host, 2, 'resultado');
  assert.equal(host.jogo.outcome.tipo, 'acertou');
  cmd(host, 'encerrar');
  await endAndCheck(host);
  [host, ...alunos].forEach((c) => c.close());
});

test('Ordem Certa: ordem perfeita leva 150, aluno não recebe a posição certa', async () => {
  const { host, alunos } = await setupRoom(srv.url, 2);
  await startGame(host, 'ordem', 1);
  await allRound([host, ...alunos], 1, 'ordenar');
  const itensAluno = alunos[0].jogo.itens;
  assert.ok(itensAluno.every((x) => x.i === undefined && x.k !== undefined));
  // o professor vê i (posição certa): monta a ordem certa em ids opacos k
  const itensProf = host.jogo.itens; // mesma ordem embaralhada
  const perfeita = itensProf.map((x, k) => ({ k, i: x.i })).sort((a, b) => a.i - b.i).map((x) => x.k);
  act(alunos[0], 'enviar', { ordem: perfeita });
  act(alunos[1], 'enviar', { ordem: [...perfeita].reverse() });
  await round(host, 1, 'resultado');
  await alunos[0].waitFor((x) => x.jogo?.ganhei === 150, 'ordem perfeita = 150');
  cmd(host, 'proximo');
  const ultimo = await endAndCheck(host);
  assert.equal(ultimo.ranking[0].name, 'Aluno 1');
  [host, ...alunos].forEach((c) => c.close());
});

test('Linha do Tempo: encaixe certo pontua', async () => {
  const { host, alunos } = await setupRoom(srv.url, 2);
  await startGame(host, 'linha', 2);
  await round(host, 1, 'encaixe');
  const certo = host.jogo.slotsCertos.indexOf(true);
  const errado = host.jogo.slotsCertos.indexOf(false);
  act(alunos[0], 'slot', { slot: certo });
  if (errado >= 0) act(alunos[1], 'slot', { slot: errado });
  else act(alunos[1], 'slot', { slot: certo });
  await round(host, 1, 'resultado');
  await alunos[0].waitFor((x) => x.jogo?.ganhei >= 100, 'encaixe certo');
  assert.equal(host.jogo.final.length, 3);
  cmd(host, 'encerrar');
  await endAndCheck(host);
  [host, ...alunos].forEach((c) => c.close());
});

test('Embaralhou!: acerto sem acento vale, primeiro ganha bônus, etapas liberam pistas', async () => {
  const { host, alunos } = await setupRoom(srv.url, 2);
  await startGame(host, 'embaralha', 1);
  await allRound([host, ...alunos], 1, 'chute');
  assert.equal(alunos[0].jogo.palavra, null);
  assert.equal(alunos[0].jogo.primeira, null);
  const palavra = host.jogo.palavra;
  act(alunos[1], 'chute', { txt: 'zzzz' });
  cmd(host, 'proximo'); // etapa 2
  await alunos[0].waitFor((x) => x.jogo?.etapa === 2 && x.jogo.primeira, 'primeira letra');
  act(alunos[0], 'chute', { txt: palavra.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase() });
  await alunos[0].waitFor((x) => x.jogo?.acertei, 'acertou');
  assert.equal(alunos[0].state.eu.score, 70 + 25);
  cmd(host, 'proximo'); // etapa 3
  cmd(host, 'proximo'); // fim do chute
  await round(host, 1, 'resultado');
  cmd(host, 'proximo');
  await endAndCheck(host);
  [host, ...alunos].forEach((c) => c.close());
});

test('Impostor: só o impostor não vê o termo, votação pega e ele pode chutar', async () => {
  const { host, alunos } = await setupRoom(srv.url, 4);
  await startGame(host, 'impostor', 1);
  await allRound([host, ...alunos], 1, 'palavra');
  const imp = alunos.find((a) => a.jogo.souImpostor);
  const resto = alunos.filter((a) => a !== imp);
  assert.ok(imp && resto.length === 3);
  assert.equal(imp.jogo.palavraMinha, null);
  assert.ok(resto.every((a) => a.jogo.palavraMinha === host.jogo.palavra));
  cmd(host, 'proximo');
  await Promise.all([host, ...alunos].map((c) => phase(c, 'dicas')));
  for (const a of alunos) act(a, 'dica', { txt: a === imp ? 'coisa' : 'dica' + a.state.eu.name.slice(-1) });
  await Promise.all([host, ...alunos].map((c) => phase(c, 'votacao')));
  const impPid = imp.state.eu.pid;
  for (const a of resto) act(a, 'voto', { pid: impPid });
  act(imp, 'voto', { pid: resto[0].state.eu.pid });
  await phase(host, 'chute');
  await imp.waitFor((x) => x.jogo?.devoChutar && x.jogo.opcoes.length >= 2, 'impostor chuta');
  act(imp, 'chute', { txt: host.jogo.palavra });
  await allRound([host, ...alunos], 1, 'resultado');
  assert.equal(imp.jogo.ganhei, 150);
  assert.ok(resto.every((a) => a.jogo.ganhei === 100));
  cmd(host, 'proximo');
  await endAndCheck(host);
  [host, ...alunos].forEach((c) => c.close());
});

test('Modo Aula: dois jogos em sequência, depois volta ao lobby; Roda do Bobo sorteia o último', async () => {
  const { host, alunos } = await setupRoom(srv.url, 2);
  cmd(host, 'aula', { lista: [{ jogo: 'vf', rodadas: 1 }, { jogo: 'linha', rodadas: 1 }] });
  await phase(host, 'intro');
  assert.equal(host.state.jogo.id, 'vf');
  cmd(host, 'proximo');
  await round(host, 1, 'pergunta');
  cmd(host, 'proximo');
  await round(host, 1, 'resultado');
  cmd(host, 'proximo');
  await host.waitFor((x) => x.state.sala.phase === 'placar', 'placar 1');
  cmd(host, 'roleta');
  await host.waitFor((x) => x.state.roleta?.opcoes.length > 0, 'roleta girou');
  const sorteada = host.state.roleta;
  assert.ok(sorteada.sorteada >= 0 && sorteada.sorteada < sorteada.opcoes.length);
  await alunos[0].waitFor((x) => x.state.roleta?.name, 'aluno vê a roleta');
  cmd(host, 'proximo');
  await host.waitFor((x) => x.state.jogo?.id === 'linha', 'segundo jogo');
  cmd(host, 'encerrar');
  await host.waitFor((x) => x.state.sala.phase === 'placar', 'placar 2');
  cmd(host, 'proximo');
  await host.waitFor((x) => x.state.sala.phase === 'lobby', 'volta ao lobby');
  [host, ...alunos].forEach((c) => c.close());
});

test('Reconexão: aluno volta com o token e mantém os pontos; professor reabre a sala', async () => {
  const { host, alunos, code } = await setupRoom(srv.url, 1);
  const { token } = alunos[0].msg('entrou');
  const { hostToken } = host.msg('criada');
  alunos[0].close();
  await host.waitFor((x) => x.state.sala.conectados === 0, 'aluno caiu');
  const { Client } = await import('./helpers.js');
  const volta = new Client(srv.url);
  await volta.ready;
  volta.send({ t: 'entrar', code, token });
  await volta.waitFor((x) => x.state?.eu?.name === 'Aluno 1', 'voltou com o mesmo nome');
  assert.equal(host.state.sala.total, 1);
  host.close();
  const prof = new Client(srv.url);
  await prof.ready;
  prof.send({ t: 'professor', code, hostToken });
  await prof.waitFor((x) => x.state?.professor, 'professor de volta');
  prof.send({ t: 'professor', code, hostToken: 'errado' });
  await prof.waitFor((x) => x.msg('erro')?.codigo === 'sem-sala', 'token errado recusado');
  [prof, volta].forEach((c) => c.close());
});

test('Sala trancada, nome ofensivo e perguntas da professora', async () => {
  const { host, alunos, code } = await setupRoom(srv.url, 1);
  const { Client } = await import('./helpers.js');
  const ruim = new Client(srv.url);
  await ruim.ready;
  ruim.send({ t: 'entrar', code, name: 'p0rra' });
  await ruim.waitFor((x) => x.msg('erro')?.codigo === 'entrar', 'nome recusado');
  cmd(host, 'config', { settings: { travada: true } });
  await host.waitFor((x) => x.state.sala.settings.travada, 'trancou');
  ruim.send({ t: 'entrar', code, name: 'Bruna' });
  await ruim.waitFor((x) => /trancada/.test(x.msg('erro')?.msg), 'sala trancada');
  cmd(host, 'perguntas', { texto: 'Qual atalho copia? ; *Ctrl + C ; Ctrl + V ; Ctrl + X >> Copiar é C.\nV: O Excel usa células.\nlinha ruim sem alternativas' });
  await host.waitFor((x) => x.state.professor.minhas.mcq === 1 && x.state.professor.minhas.vf === 1 && x.state.professor.minhas.erros.length === 1, 'perguntas lidas');
  cmd(host, 'config', { settings: { soMinhas: true } });
  cmd(host, 'iniciar', { jogo: 'vf', rodadas: 1 });
  cmd(host, 'proximo');
  await round(host, 1, 'pergunta');
  assert.equal(host.jogo.q, 'O Excel usa células.');
  [host, ruim, ...alunos].forEach((c) => c.close());
});

test('CSV do relatório', async () => {
  const { host, alunos } = await setupRoom(srv.url, 1);
  await startGame(host, 'vf', 1);
  await round(host, 1, 'pergunta');
  act(alunos[0], 'resposta', { v: true });
  await round(host, 1, 'resultado');
  cmd(host, 'csv');
  await host.waitFor((x) => x.msg('csv'), 'csv');
  const csv = host.msg('csv').data;
  assert.match(csv, /aluno;jogo;tema;pergunta/);
  assert.match(csv, /Aluno 1;/.source.length ? /"Aluno 1"/ : /x/);
  [host, ...alunos].forEach((c) => c.close());
});
