import type { PublicQuestion } from '../types';

/** Nombre saisi (« 12 500 », « 330 m ») ; null si rien d'exploitable. */
export function parseEstimate(raw: string | null | undefined): number | null {
  const digits = String(raw ?? '').replace(/\D/g, '').slice(0, 12);
  return digits ? Number(digits) : null;
}

/** « 12 500 km », ou « 1889 » pour une année. */
export function formatEstimate(value: number, q: Pick<PublicQuestion, 'unit' | 'isYear'> | null | undefined): string {
  if (q?.isYear) return String(value);
  return `${value.toLocaleString('fr-FR')}${q?.unit ? ` ${q.unit}` : ''}`;
}

/** Écart affiché (« à 12 km près », « pile ! »). */
export function formatGap(gap: number, q: Pick<PublicQuestion, 'unit' | 'isYear'> | null | undefined): string {
  if (gap === 0) return 'pile !';
  return `à ${gap.toLocaleString('fr-FR')}${q?.isYear ? ` an${gap > 1 ? 's' : ''}` : q?.unit ? ` ${q.unit}` : ''} près`;
}
