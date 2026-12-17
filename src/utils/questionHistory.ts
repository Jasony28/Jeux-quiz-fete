import type { GameMode } from '../types';
import { shuffle } from './shuffle';

/**
 * Mémoire des questions déjà jouées, par mode, dans le localStorage du PC Hôte
 * (clé `usedQuestionIds_{mode}`). Une question jouée n'est plus tirée tant que
 * son paquet n'est pas épuisé ; le paquet repart alors avec un nouveau mélange.
 */

/** Stockage minimal (localStorage en vrai, objet en mémoire dans les tests). */
export interface HistoryStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

const memoryStorage = (): HistoryStorage => {
  const m = new Map<string, string>();
  return {
    getItem: (k) => m.get(k) ?? null,
    setItem: (k, v) => void m.set(k, v),
    removeItem: (k) => void m.delete(k),
  };
};

let fallback: HistoryStorage | null = null;
function defaultStorage(): HistoryStorage {
  try {
    if (typeof localStorage !== 'undefined') return localStorage;
  } catch {
    /* localStorage bloqué (navigation privée stricte) */
  }
  return (fallback ??= memoryStorage());
}

export const historyKey = (mode: GameMode | string) => `usedQuestionIds_${mode}`;

export function getUsedIds(mode: GameMode | string, storage = defaultStorage()): string[] {
  try {
    const v = JSON.parse(storage.getItem(historyKey(mode)) || '[]');
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

function setUsedIds(mode: GameMode | string, ids: string[], storage: HistoryStorage) {
  try {
    storage.setItem(historyKey(mode), JSON.stringify([...new Set(ids)]));
  } catch {
    /* quota plein : le tirage reste aléatoire, seule la mémoire est perdue */
  }
}

export function resetHistory(modes: readonly (GameMode | string)[], storage = defaultStorage()) {
  for (const m of modes) {
    try {
      storage.removeItem(historyKey(m));
    } catch {
      /* ignore */
    }
  }
}

/**
 * Tire `count` questions au hasard (Fisher–Yates) dans `pool`, en excluant
 * celles déjà jouées dans ce mode. `count <= 0` = tout le paquet.
 *
 * Paquet épuisé : on prend d'abord toutes les questions encore jamais jouées,
 * on complète avec les plus anciennes du cycle précédent, et un nouveau cycle
 * démarre (l'historique de ce paquet ne garde alors que la partie tirée).
 * L'historique est mis à jour immédiatement.
 */
export function pickFresh<T extends { id: string }>(
  mode: GameMode | string,
  pool: readonly T[],
  count: number,
  storage = defaultStorage(),
): T[] {
  const n = count > 0 ? Math.min(count, pool.length) : pool.length;
  if (n === 0) return [];
  const used = getUsedIds(mode, storage);
  const usedSet = new Set(used);
  const fresh = shuffle(pool.filter((q) => !usedSet.has(q.id)));

  if (fresh.length >= n) {
    const picked = fresh.slice(0, n);
    setUsedIds(mode, [...used, ...picked.map((q) => q.id)], storage);
    return picked;
  }

  // Paquet épuisé : on complète avec les questions jouées il y a le plus longtemps.
  const poolIds = new Set(pool.map((q) => q.id));
  const order = new Map(used.map((id, i) => [id, i]));
  const recycled = shuffle(pool.filter((q) => usedSet.has(q.id)))
    .sort((a, b) => (order.get(a.id) ?? 0) - (order.get(b.id) ?? 0))
    .slice(0, n - fresh.length);
  const picked = shuffle([...fresh, ...recycled]);
  // Nouveau cycle pour ce paquet : il ne retient que la partie qui vient d'être jouée
  // (les entrées des autres paquets du mode sont conservées).
  const others = used.filter((id) => !poolIds.has(id));
  setUsedIds(mode, [...others, ...picked.map((q) => q.id)], storage);
  return picked;
}

/** Nombre de questions du paquet déjà jouées (pour l'affichage Hôte). */
export function countUsed(mode: GameMode | string, pool: readonly { id: string }[], storage = defaultStorage()): number {
  const used = new Set(getUsedIds(mode, storage));
  return pool.filter((q) => used.has(q.id)).length;
}
