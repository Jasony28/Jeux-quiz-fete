import type { MusicType } from '../types';

export const MUSIC_TYPE_ORDER: MusicType[] = ['artiste', 'titre', 'paroles'];
export const RAP_TYPE_ORDER: MusicType[] = ['artiste', 'titre', 'paroles', 'culture_rap'];
export const TOON_TYPE_ORDER: MusicType[] = ['generique', 'personnage', 'replique'];

/**
 * Alterne automatiquement artiste → titre → paroles tant qu'il reste
 * des questions dans chaque paquet (les paquets vides sont sautés).
 * L'ordre interne de chaque paquet est conservé.
 */
export function alternateMusicTypes<T extends { musicType?: MusicType | null }>(
  questions: readonly T[],
  order: MusicType[] = MUSIC_TYPE_ORDER,
): T[] {
  const buckets = new Map<MusicType, T[]>(order.map((t) => [t, []]));
  for (const q of questions) {
    const t = q.musicType ?? 'artiste';
    if (!buckets.has(t)) buckets.set(t, []);
    buckets.get(t)!.push(q);
  }
  const types = [...buckets.keys()];
  const out: T[] = [];
  while (out.length < questions.length) {
    for (const t of types) {
      const b = buckets.get(t)!;
      if (b.length) out.push(b.shift()!);
    }
  }
  return out;
}
