// Registro dos jogos. Um jogo = classe com start/handle/skip/viewFor (ver base.js).
import { VfGame } from './vf.js';
import { EscadaGame } from './escada.js';
import { BateuGame } from './bateu.js';
import { LinhaGame } from './linha.js';
import { OrdemGame } from './ordem.js';
import { EmbaralhaGame } from './embaralha.js';
import { ImpostorGame } from './impostor.js';

const LISTA = [VfGame, EscadaGame, BateuGame, OrdemGame, LinhaGame, EmbaralhaGame, ImpostorGame];
export const GAMES = Object.fromEntries(LISTA.map((G) => [G.id, G]));

// O que o painel do professor mostra para escolher o jogo.
const INFO = {
  vf: { desc: 'Frases da aula: verdade ou mito? Rápido vale mais.', tag: 'Todos contra todos', minutos: 5, usa: 'vf' },
  escada: { desc: '10 degraus de múltipla escolha. Parar ou arriscar?', tag: 'Todos contra todos', minutos: 8, usa: 'mcq' },
  bateu: { desc: 'Campainha, passa ou repassa e torta na cara.', tag: 'Equipes', minutos: 10, usa: 'mcq' },
  ordem: { desc: 'Coloque os passos e os itens na ordem certa.', tag: 'Todos contra todos', minutos: 6, usa: 'ordem' },
  linha: { desc: 'Encaixe a invenção no lugar certo da história.', tag: 'Todos contra todos', minutos: 6, usa: 'linha' },
  embaralha: { desc: 'Desembaralhe os termos da aula com dicas.', tag: 'Todos contra todos', minutos: 6, usa: 'termo' },
  impostor: { desc: 'Quem não sabe o termo? Dicas de uma palavra e votação.', tag: 'Dedução', minutos: 8, usa: 'termo' },
};

export const CATALOGO = LISTA.map((G) => ({
  id: G.id, nome: G.nome, emoji: G.emoji, min: G.min, equipes: G.equipes,
  rodadas: G.rodadas, maxRodadas: G.maxRodadas, regras: G.regras, ...INFO[G.id],
}));
