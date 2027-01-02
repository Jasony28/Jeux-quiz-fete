/** Compétences : points disponibles, rangs appris et valeur de chaque effet. */
import { SKILLS, type Skill, findSkill } from '../data/skills';
import { levelOf } from '../data/progression';
import { findTrophy } from '../data/trophies';
import { squarePoints } from './square';
import type { GameState } from './types';

type Learned = Pick<GameState, 'skills'>;
export const rankOf = (s: Learned, id: string) => s.skills[id] ?? 0;
/** Valeur de l'effet au rang appris ; `base` tant que la compétence est inconnue. */
export const skill = (s: Learned, id: string, base = 0): number => findSkill(id)?.steps[rankOf(s, id) - 1] ?? base;

/** Un point par niveau gagné, ceux des trophées et ceux de la place. */
export const pointsEarned = (s: GameState) => levelOf(s.eco.xp) - 1 + Object.keys(s.trophies).reduce((n, id) => n + (findTrophy(id)?.points ?? 0), 0) + squarePoints(s);
export const pointsSpent = (s: Learned) => SKILLS.reduce((n, x) => n + rankOf(s, x.id) * x.cost, 0);
export const pointsLeft = (s: GameState) => pointsEarned(s) - pointsSpent(s) - s.eco.cashed;

export const unlocked = (s: Learned, x: Skill) => !x.needs.length || x.needs.some((id) => rankOf(s, id) > 0);
/** Pourquoi cette compétence ne peut pas monter ; `null` si c'est bon. */
export function learnError(s: GameState, id: string): string | null {
  const x = findSkill(id);
  if (!x) return 'Compétence inconnue.';
  if (rankOf(s, id) >= x.steps.length) return 'Tu la maîtrises déjà à fond.';
  if (!unlocked(s, x)) return `Il faut d’abord « ${x.needs.map((n) => findSkill(n)!.name).join(' » ou « ')} ».`;
  const missing = x.cost - pointsLeft(s);
  if (missing > 0) return `Il manque ${missing} point${missing > 1 ? 's' : ''}.`;
  return null;
}
/** Compétences qu'on peut apprendre tout de suite. */
export const learnable = (s: GameState) => SKILLS.filter((x) => !learnError(s, x.id));
/** Tout l'arbre est appris à fond. */
export const treeDone = (s: Learned) => SKILLS.every((x) => rankOf(s, x.id) >= x.steps.length);
/** Points qui servent à quelque chose maintenant : ceux que montrent les pastilles. */
export const usablePoints = (s: GameState) => (learnable(s).length || treeDone(s) ? Math.max(0, pointsLeft(s)) : 0);
