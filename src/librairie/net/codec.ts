/**
 * Traduction de l'état du jeu vers la base temps réel : une petite chaîne JSON par objet.
 * Seuls les objets modifiés partent sur le réseau, et Firebase ne peut pas abîmer les tableaux vides ni les `null`.
 */
import type { GameEvent, GameState } from '../sim/types';

/** Chemin → JSON. */
export type Flat = Record<string, string>;

const LISTS = { furniture: 'f', tills: 't', boxes: 'b', parcels: 'k', customers: 'c', staff: 'e', players: 'p', orders: 'o' } as const;
const SINGLES = ['shop', 'eco', 'prices', 'subs', 'report', 'history', 'reviews', 'goals', 'defi', 'tuto', 'seq', 'acks', 'skills', 'trophies', 'totals', 'requests', 'decor', 'square', 'books'] as const;
/** Parties du bilan qui changent souvent, envoyées à part. */
const STATS = ['byLicence', 'sold', 'missing', 'players'] as const;
/** Derniers événements, rangés en boucle. */
const RING = 16;
/** Deux pages de versions différentes ne peuvent pas jouer ensemble. */
export const VERSION = '2';

export function encode(s: GameState): Flat {
  const out: Flat = { ver: VERSION };
  for (const [key, short] of Object.entries(LISTS)) for (const [id, item] of Object.entries(s[key as keyof typeof LISTS])) out[`${short}/${id}`] = JSON.stringify(item);
  for (const key of SINGLES) out[key] = JSON.stringify(s[key]);
  out.env = JSON.stringify(s.env);
  const { byLicence, sold, missing, players, ...rest } = s.stats;
  out.stats = JSON.stringify(rest);
  for (const key of STATS) out[`s_${key}`] = JSON.stringify({ byLicence, sold, missing, players }[key]);
  for (const e of s.events) out[`v/${e.i % RING}`] = JSON.stringify(e);
  return out;
}

export function decode(flat: Flat): GameState | null {
  if (!flat.shop || !flat.env || !flat.eco) return null;
  const get = (key: string, fallback: unknown = {}) => (flat[key] === undefined ? fallback : JSON.parse(flat[key]));
  const lists: Record<string, Record<string, unknown>> = {};
  for (const key of Object.keys(LISTS)) lists[key] = {};
  const byShort = Object.fromEntries(Object.entries(LISTS).map(([key, short]) => [short, key]));
  const events: GameEvent[] = [];
  for (const [path, json] of Object.entries(flat)) {
    const cut = path.indexOf('/');
    if (cut < 0) continue;
    const short = path.slice(0, cut);
    if (short === 'v') events.push(JSON.parse(json) as GameEvent);
    else if (byShort[short]) lists[byShort[short]][path.slice(cut + 1)] = JSON.parse(json);
  }
  events.sort((a, b) => a.i - b.i);
  return {
    v: 1,
    ...Object.fromEntries(SINGLES.map((key) => [key, get(key, key === 'report' || key === 'defi' ? null : ['history', 'reviews', 'goals', 'requests', 'books'].includes(key) ? [] : key === 'tuto' ? -1 : {})])),
    env: get('env'),
    stats: { ...get('stats'), ...Object.fromEntries(STATS.map((key) => [key, get(`s_${key}`)])) },
    events,
    ...lists,
  } as unknown as GameState;
}

/** Ce qui a changé entre deux envois ; `null` = objet disparu. */
export function diff(before: Flat, after: Flat): Record<string, string | null> {
  const out: Record<string, string | null> = {};
  for (const [key, v] of Object.entries(after)) if (before[key] !== v) out[key] = v;
  for (const key of Object.keys(before)) if (!(key in after)) out[key] = null;
  return out;
}

/** Arbre lu dans la base → chemins à plat. */
export function flatten(tree: unknown): Flat {
  const out: Flat = {};
  const walk = (value: unknown, path: string) => {
    if (typeof value === 'string') out[path] = value;
    // Une liste numérotée (les événements) peut revenir sous forme de tableau à trous.
    else if (value && typeof value === 'object') for (const [k, v] of Object.entries(value)) walk(v, path ? `${path}/${k}` : k);
  };
  walk(tree, '');
  return out;
}

/** Chemins à plat → arbre, pour écrire tout l'état d'un coup. */
export function nest(flat: Flat): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [path, v] of Object.entries(flat)) {
    const [head, tail] = path.split('/');
    if (tail === undefined) out[head] = v;
    else ((out[head] ??= {}) as Record<string, string>)[tail] = v;
  }
  return out;
}
