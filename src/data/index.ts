import type { FamilleQuestion, GameMode, QuizQuestion } from '../types';
import cultureG from './culture_g.json';
import generations from './generations.json';
import musique from './musique.json';
import noelFamille from './noel_famille.json';
import { STRESS_FAMILLE, STRESS_MUSIC, STRESS_QUIZ, isStressTest } from '../dev/stressTest';

const stress = isStressTest();

/** En stress-test, les pools sont remplacés par des questions « pires cas » (très longues). */
export const DATA = {
  culture_g: stress ? STRESS_QUIZ : (cultureG as QuizQuestion[]),
  generations: generations as QuizQuestion[],
  musique: stress ? STRESS_MUSIC : (musique as QuizQuestion[]),
  famille: stress ? STRESS_FAMILLE : (noelFamille as FamilleQuestion[]),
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
