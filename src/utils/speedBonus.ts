import { SPEED_BONUS_LEVELS } from '../config/gameConfig';
import type { SpeedBonusMode } from '../types';

/**
 * bonus = round( (min + (max − min) × (1 − rankIndex / max(1, activeCount − 1))) / 10 ) × 10
 * - « fort » (cahier des charges) : 200 → 0
 * - « doux » (par défaut) : 100 → 30, tout bon répondant garde au moins 30 pts
 * - « off » : pas de bonus
 */
export function speedBonus(rankIndex: number, activeCount: number, mode: SpeedBonusMode = 'fort'): number {
  const { max, min } = SPEED_BONUS_LEVELS[mode];
  if (max <= 0) return 0;
  const ratio = Math.max(0, 1 - rankIndex / Math.max(1, activeCount - 1));
  return Math.max(0, Math.round((min + (max - min) * ratio) / 10) * 10);
}

/**
 * Rangs (0, 1, 2…) par submittedAt croissant ; égalité exacte = même rang
 * (classement « 1-1-3 »).
 */
export function computeRanks<T extends { id: string; submittedAt: number }>(entries: T[]): Map<string, number> {
  const sorted = [...entries].sort((a, b) => a.submittedAt - b.submittedAt);
  const ranks = new Map<string, number>();
  sorted.forEach((e, i) => {
    const prev = sorted[i - 1];
    ranks.set(e.id, prev && prev.submittedAt === e.submittedAt ? ranks.get(prev.id)! : i);
  });
  return ranks;
}
