import { shuffle } from './shuffle';

/**
 * Historique des questions déjà jouées, mémorisé sur le PC Hôte (localStorage
 * `usedQuestionIds_{mode}`), du plus ancien au plus récent.
 * Une question jouée n'est plus tirée tant qu'il reste des questions jamais jouées ;
 * quand le paquet est épuisé, on repart automatiquement des plus anciennes
 * (nouveau cycle, nouveau mélange).
 */
export const historyKey = (mode: string) => `usedQuestionIds_${mode}`;

interface KeyValueStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

/** Repli en mémoire (tests Node, navigation privée stricte, quota plein…). */
const memory = new Map<string, string>();
const memoryStore: KeyValueStore = {
  getItem: (k) => memory.get(k) ?? null,
  setItem: (k, v) => void memory.set(k, v),
  removeItem: (k) => void memory.delete(k),
};

function store(): KeyValueStore {
  try {
    if (typeof localStorage !== 'undefined') return localStorage;
  } catch {
    /* accès refusé */
  }
  return memoryStore;
}

export function loadHistory(mode: string): string[] {
  try {
    const raw = JSON.parse(store().getItem(historyKey(mode)) || '[]');
    return Array.isArray(raw) ? raw.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

function saveHistory(mode: string, ids: string[]) {
  try {
    store().setItem(historyKey(mode), JSON.stringify(ids));
  } catch {
    memoryStore.setItem(historyKey(mode), JSON.stringify(ids));
  }
}

/** Marque des questions comme jouées (elles passent en fin d'historique). */
export function markPlayed(mode: string, ids: string[]) {
  if (!ids.length) return;
  const set = new Set(ids);
  saveHistory(mode, [...loadHistory(mode).filter((id) => !set.has(id)), ...ids]);
}

/** Efface l'historique d'un mode, ou de tous les modes. */
export function resetHistory(modes: readonly string[]) {
  for (const m of modes) {
    try {
      store().removeItem(historyKey(m));
    } catch {
      /* ignore */
    }
    memoryStore.removeItem(historyKey(m));
  }
}

/** Nombre de questions du paquet déjà jouées. */
export function playedCount(mode: string, allIds: readonly string[]): number {
  const played = new Set(loadHistory(mode));
  return allIds.filter((id) => played.has(id)).length;
}

/**
 * Tire `count` questions (0 = toutes) d'un paquet, sans répétition :
 * 1. les questions jamais jouées, mélangées (Fisher–Yates) ;
 * 2. si elles ne suffisent pas, les plus anciennes déjà jouées (re-mélangées).
 * Deux questions d'un même `group` (même chanson, même sujet) ne sont jamais tirées ensemble :
 * `usedGroups` est partagé entre plusieurs tirages d'une même partie.
 */
export function drawQuestions<T extends { id: string; group?: string }>(
  pool: readonly T[],
  count: number,
  history: readonly string[],
  usedGroups: Set<string> = new Set(),
): T[] {
  const want = count > 0 ? Math.min(count, pool.length) : pool.length;
  const age = new Map(history.map((id, i) => [id, i]));
  const fresh = shuffle(pool.filter((q) => !age.has(q.id)));
  const old = pool.filter((q) => age.has(q.id)).sort((a, b) => age.get(a.id)! - age.get(b.id)!);
  // Parmi les déjà jouées, on mélange la moitié la plus ancienne (au moins ce qu'il faut) pour varier les cycles.
  const window = Math.max(want - fresh.length, Math.ceil(old.length / 2));
  const candidates = [...fresh, ...shuffle(old.slice(0, window)), ...old.slice(window)];
  const out: T[] = [];
  for (const q of candidates) {
    if (out.length >= want) break;
    if (q.group && usedGroups.has(q.group)) continue;
    if (q.group) usedGroups.add(q.group);
    out.push(q);
  }
  return out;
}

/** Variante qui lit l'historique du mode (localStorage). */
export function pickRandomQuestions<T extends { id: string; group?: string }>(
  mode: string,
  pool: readonly T[],
  count: number,
  usedGroups?: Set<string>,
): T[] {
  return drawQuestions(pool, count, loadHistory(mode), usedGroups);
}
