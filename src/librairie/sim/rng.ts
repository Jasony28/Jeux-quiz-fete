/** Hasard reproductible : la météo et les titres du jour sont les mêmes pour tous les joueurs, sans rien échanger. */
export function hash(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
}

export function seeded(seed: number | string): () => number {
  let a = typeof seed === 'string' ? hash(seed) : seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export type Rnd = () => number;
export const pickOne = <T,>(list: readonly T[], rnd: Rnd): T => list[Math.min(list.length - 1, Math.floor(rnd() * list.length))];
export const between = (min: number, max: number, rnd: Rnd) => min + (max - min) * rnd();
export const intBetween = (min: number, max: number, rnd: Rnd) => Math.floor(between(min, max + 1, rnd));

/** Tirage pondéré ; `null` si tous les poids sont nuls. */
export function weighted<T>(list: readonly T[], weight: (item: T) => number, rnd: Rnd): T | null {
  const weights = list.map((x) => Math.max(0, weight(x)));
  const total = weights.reduce((a, b) => a + b, 0);
  if (total <= 0) return null;
  let r = rnd() * total;
  for (let i = 0; i < list.length; i++) {
    r -= weights[i];
    if (r < 0) return list[i];
  }
  return list[list.length - 1];
}
