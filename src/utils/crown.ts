import { hashSeed } from './shuffle';

const UNANIMOUS = ['À l’unanimité !', 'Personne n’a hésité !', 'Tout le monde est d’accord !', 'Pas une voix ne manque !'];
const MAJORITY = ['La famille a parlé !', 'Toutes nos félicitations… ou pas !', 'On s’en doutait un peu !', 'Une victoire bien méritée !', 'Le peuple a tranché !'];
const TIE = ['Égalité parfaite !', 'Impossible de les départager !', 'Un trône pour plusieurs !'];

/** Titre sous la tête couronnée, stable pour une même question. */
export function crownTitle(questionId: string, counts: Record<string, number>): string {
  const votes = Object.values(counts).filter((c) => c > 0);
  const max = Math.max(0, ...votes);
  const list = votes.filter((c) => c === max).length > 1 ? TIE : votes.length === 1 && max > 1 ? UNANIMOUS : MAJORITY;
  return list[hashSeed(questionId) % list.length];
}
