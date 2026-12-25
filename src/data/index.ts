import type { BetisierQuestion, BluffQuestion, FamilleQuestion, GameMode, QuizQuestion } from '../types';
import betisier from './betisier.json';
import bluff from './bluff.json';
import cultureG from './culture_g.json';
import dessinsAnimes from './dessins_animes.json';
import generations from './generations.json';
import musique from './musique.json';
import noelFamille from './noel_famille.json';

export const DATA = {
  culture_g: cultureG as QuizQuestion[],
  generations: generations as QuizQuestion[],
  musique: musique as QuizQuestion[],
  dessins: dessinsAnimes as QuizQuestion[],
  famille: noelFamille as FamilleQuestion[],
  betisier: betisier as BetisierQuestion[],
  bluff: bluff as BluffQuestion[],
};

const byId = new Map<string, QuizQuestion | FamilleQuestion | BetisierQuestion | BluffQuestion>();
for (const list of Object.values(DATA)) for (const q of list) byId.set(q.id, q);

export function getQuizQuestion(id: string): QuizQuestion | undefined {
  const q = byId.get(id);
  return q && 'answer' in q ? q : undefined;
}

export function getFamilleQuestion(id: string): FamilleQuestion | undefined {
  const q = byId.get(id);
  return q && 'intensity' in q ? q : undefined;
}

export function getBetisierQuestion(id: string): BetisierQuestion | undefined {
  const q = byId.get(id);
  return q && 'ideas' in q ? q : undefined;
}

export function getBluffQuestion(id: string): BluffQuestion | undefined {
  const q = byId.get(id);
  return q && 'decoys' in q ? q : undefined;
}

/** Modes à bonnes réponses (Cash / Carré / Duo). */
export const isQuizMode = (mode: GameMode) => mode !== 'famille' && mode !== 'betisier' && mode !== 'photos' && mode !== 'selfies' && mode !== 'bluff';
/** Modes sans bonne réponse : votes entre joueurs. */
export const isPartyMode = (mode: GameMode | null | undefined) => mode === 'famille' || mode === 'betisier' || mode === 'photos' || mode === 'selfies' || mode === 'bluff';
