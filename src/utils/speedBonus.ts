import { SPEED_BONUS_MAX } from '../config/gameConfig';

/**
 * bonus = round( (200 × (1 − rankIndex / max(1, activeCount − 1))) / 10 ) × 10
 */
export function speedBonus(rankIndex: number, activeCount: number, max = SPEED_BONUS_MAX): number {
  const ratio = 1 - rankIndex / Math.max(1, activeCount - 1);
  return Math.max(0, Math.round((max * ratio) / 10) * 10);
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
