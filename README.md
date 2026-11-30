# 🎡 Roda de Bobo · Sala de Aula

Minigames de programa de auditório para revisar a matéria **jogando com a turma**. Os alunos entram pelo celular com um código ou QR code, o professor conduz por um painel e o telão vai no projetor. No fim, o relatório mostra o que a turma errou, com a explicação pronta para discutir.

O conteúdo vem das aulas do [Office Playground](https://gabrielseibel.github.io/office-playground): Word, Excel, PowerPoint, Informática Essencial, Internet, Segurança digital e Redes.

## As três telas

| Quem | Onde | O que faz |
|---|---|---|
| 🙋 **Aluno** | celular ou computador | entra com o código, escolhe nome e bicho, responde, bate a campainha, vota |
| 🧑‍🏫 **Professor** | `#/professor` no notebook | cria a sala, escolhe os jogos, monta a sequência da aula, vê quem acertou ao vivo, gerencia a turma e baixa o relatório |
| 📺 **Telão** | abre pelo painel, vai no projetor | código e QR code grandes, perguntas, placar, pódio e a Roda do Bobo |

## Os 7 jogos

| Jogo | Formato | Como funciona |
|---|---|---|
| ⚡ **Verdade ou Mito Relâmpago** | todos contra todos | frases da aula; responder rápido vale mais e acertos seguidos dão bônus |
| 🪜 **Subindo a Escada** | todos contra todos | 10 degraus de múltipla escolha, do fácil ao difícil; quem erra cai com metade; dá para parar; ajudas ✂️ Cortar 2 e ⏭️ Pular |
| 🔔 **Bateu, Respondeu!** | equipes | campainha no celular; quem bate responde ou passa; a outra equipe responde ou repassa; quem erra leva torta 🥧 |
| 🔢 **Ordem Certa** | todos contra todos | colocar passos e itens na ordem (salvar no Word, diagnóstico de rede, unidades de medida…) |
| 🕰️ **Linha do Tempo** | todos contra todos | encaixar invenções e marcos da tecnologia no lugar certo da linha |
| 🔀 **Embaralhou!** | todos contra todos | termo da aula com as letras bagunçadas; cada etapa dá uma pista e vale menos |
| 🕵️ **Impostor da Informática** | dedução | todos recebem o termo, menos o impostor; dica de uma palavra e votação |

No fim de cada jogo, a **🤡 Roda do Bobo** sorteia uma missão leve e ligada à matéria para quem ficou em último ("explique o que é um firewall em 30 segundos").

**Modo Aula:** monte uma sequência de jogos (ou use um roteiro pronto) e os pontos vão somando. **Minhas perguntas:** cole suas próprias perguntas no painel, no formato `Pergunta ; *certa ; errada ; errada`.

## Banco de perguntas

| Tipo | Itens | Origem |
|---|---|---|
| Múltipla escolha | 397 | Office Playground (369, incluindo atalhos e as aulas de licenças, chamados, ameaças e logs) + 28 de Redes escritas para o jogo |
| Verdade ou mito | 89 | Office Playground (77) + 12 de Redes |
| Ordem certa | 23 | 7 do Office Playground + 16 novas |
| Linha do tempo | 48 | marcos da computação, internet, Office, segurança e redes |
| Termos (Embaralhou! e Impostor) | 90 | vocabulário das aulas, com definição |
| Missões da Roda do Bobo | 27 | |

Para atualizar com o que mudou no Office Playground (as duas pastas lado a lado):

```bash
npm run importar
```

O conteúdo escrito para o jogo fica em `server/data/extra.js`.

## Relatório da aula

- acerto geral e **por tema**;
- **para revisar com a turma**: as questões com menos acerto, a resposta certa, o erro mais comum e a explicação;
- **por aluno**: acerto, tempo médio e o tema para reforçar;
- planilha **CSV** com todas as respostas (abre no Excel), impressão e cópia salva no navegador (`#/relatorios`).

## Rodar no computador

Precisa do Node 22.6 ou mais novo.

```bash
npm install
npm start
```

Abra http://localhost:3000. O painel fica em http://localhost:3000/#/professor.

```bash
npm test
```

Os testes jogam partidas de verdade por WebSocket (professor e alunos) em todos os jogos.

## Publicar

O jogo precisa de um servidor (o professor e os alunos conversam em tempo real e as respostas ficam guardadas no servidor, longe do DevTools). Por isso são duas partes:

1. **Render (servidor + site):** no [Render](https://render.com), *New → Blueprint* e escolha este repositório. O `render.yaml` já configura tudo (plano gratuito). O endereço fica parecido com `https://roda-de-bobo-aula.onrender.com`, e o site completo já funciona nele.
2. **GitHub Pages (site):** em *Settings → Pages*, escolha *Source: GitHub Actions*. A cada push na `main`, o workflow roda os testes e publica a pasta `public/`, apontando para o Render. Se o endereço do Render for outro, crie a variável `RODA_SERVIDOR` em *Settings → Secrets and variables → Actions → Variables*.

No plano gratuito, o Render dorme depois de 15 minutos sem uso e leva cerca de 1 minuto para acordar. Abra o painel do professor uns minutos antes da aula: a página avisa enquanto o servidor acorda.

## Como o código está organizado

```
server/
  app.js          HTTP (site, /api/saude, /api/qr) + WebSocket
  rooms.js        sala: alunos, equipes, professor, telão, placar, relatório, Roda do Bobo
  bank.js         banco de perguntas, sorteio por tema/dificuldade, perguntas do professor
  games/*.js      regras de cada jogo (o servidor guarda as respostas)
  data/           banco.json (importado) e extra.js (escrito para o jogo)
public/
  js/main.js      rotas e conexão
  js/aluno.js     tela do aluno
  js/professor.js painel do professor
  js/telao.js     telão
  js/jogos.js     telas de cada jogo (aluno, telão e professor)
  js/relatorio.js relatório
tools/            importador do Office Playground
tests/            partidas completas por WebSocket
```

Sem build e sem framework no navegador: HTML, CSS e JavaScript puros, servidos como estão.
