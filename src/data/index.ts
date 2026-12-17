import type { FamilleQuestion, GameMode, QuizQuestion } from '../types';
import cultureG from './culture_g.json';
import generations from './generations.json';
import musique from './musique.json';
import noelFamille from './noel_famille.json';

export const DATA = {
  culture_g: cultureG as QuizQuestion[],
  generations: generations as QuizQuestion[],
  musique: musique as QuizQuestion[],
  famille: noelFamille as FamilleQuestion[],
};

const byId = new Map<string, QuizQuestion | FamilleQuestion>();
for (const list of Object.values(DATA)) for (const q of list) byId.set(q.id, q);

export function getQuizQuestion(id: string): QuizQuestion | undefined {
  const q = byId.get(id);
  return q && 'answer' in q ? q : undefined;
}

export function getFamilleQuestion(id: string): FamilleQuestion | undefined {
  const q = byId.get(id);
  return q && 'prompt' in q ? q : undefined;
}

export const isQuizMode = (mode: GameMode) => mode !== 'famille';
