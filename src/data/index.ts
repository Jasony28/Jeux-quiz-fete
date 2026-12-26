import type { BetisierQuestion, BluffQuestion, EstimationQuestion, FamilleQuestion, GameMode, QuizQuestion } from '../types';
import betisier from './betisier.json';
import bluff from './bluff.json';
import cultureG from './culture_g.json';
import dessinsAnimes from './dessins_animes.json';
import estimation from './estimation.json';
import generations from './generations.json';
import musique from './musique.json';
import noelFamille from './noel_famille.json';
import rap from './rap.json';

export const DATA = {
  culture_g: cultureG as QuizQuestion[],
  generations: generations as QuizQuestion[],
  musique: musique as QuizQuestion[],
  rap: rap as QuizQuestion[],
  dessins: dessinsAnimes as QuizQuestion[],
  famille: noelFamille as FamilleQuestion[],
  betisier: betisier as BetisierQuestion[],
  bluff: bluff as BluffQuestion[],
  estimation: estimation as EstimationQuestion[],
};

const byId = new Map<string, QuizQuestion | FamilleQuestion | BetisierQuestion | BluffQuestion | EstimationQuestion>();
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

export function getEstimationQuestion(id: string): EstimationQuestion | undefined {
  const q = byId.get(id);
  return q && 'value' in q ? q : undefined;
}

/** Modes à bonnes réponses (Cash / Carré / Duo). */
export const isQuizMode = (mode: GameMode | null | undefined) => mode === 'culture_g' || mode === 'generations' || mode === 'musique' || mode === 'rap' || mode === 'dessins';
/** Les autres : votes, réponses libres, estimation (finale ×2 au lieu des mises). */
export const isPartyMode = (mode: GameMode | null | undefined) => !!mode && !isQuizMode(mode);
