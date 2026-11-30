import { randomBytes, randomInt } from 'node:crypto';

export function shuffle(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export const pickOne = (arr) => arr[randomInt(arr.length)];

/** "Ação!" → "acao" — sem acento, minúsculo, só letras, números e espaço simples. */
export function normalize(text) {
  return String(text ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9 ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Só as letras, para comparar termos: "Wi-Fi" → "wifi". */
export const lettersOnly = (text) => normalize(text).replace(/ /g, '');

// Sem I, O, 0 e 1 para ninguém confundir na lousa.
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
export function roomCode(exists) {
  for (let tries = 0; tries < 1000; tries++) {
    let c = '';
    for (let i = 0; i < 4; i++) c += CODE_ALPHABET[randomInt(CODE_ALPHABET.length)];
    if (!exists(c)) return c;
  }
  throw new Error('Sem códigos livres');
}

export const token = (bytes = 16) => randomBytes(bytes).toString('hex');

// Filtro simples de nomes. A professora ainda pode renomear ou remover alguém pelo painel.
const BLOQUEADOS = [
  'porra', 'caralho', 'buceta', 'puta', 'foder', 'foda', 'merda', 'cacete', 'viado', 'arrombad', 'cuzao', 'bosta',
  'piroca', 'pinto', 'xoxota', 'babaca', 'otario', 'vagabund', 'corno', 'retardad', 'nazi', 'hitler', 'fdp', 'pqp', 'vsf', 'tnc',
];
export function cleanName(raw) {
  const name = String(raw ?? '').replace(/[\u0000-\u001f<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, 16);
  if (name.length < 2) return { error: 'O nome precisa ter pelo menos 2 letras.' };
  const flat = lettersOnly(name).replace(/0/g, 'o').replace(/1/g, 'i').replace(/3/g, 'e').replace(/4/g, 'a');
  if (BLOQUEADOS.some((w) => flat.includes(w))) return { error: 'Escolha outro nome, por favor.' };
  return { name };
}

export const clamp = (n, min, max) => Math.min(max, Math.max(min, n));
