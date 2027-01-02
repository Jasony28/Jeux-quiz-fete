/** Trophées : ce qu'on a déjà fait, et ceux qui viennent de tomber. */
import { type CountKey, TROPHIES, type Trophy } from '../data/trophies';
import { rankOf } from './skills';
import { builtProjects } from './square';
import { charm, emit, onlinePlayers } from './state';
import type { GameState } from './types';
import { SKILLS } from '../data/skills';

/** Compteurs qui s'additionnent de jour en jour, avec leur valeur du jour. */
const DAILY: Partial<Record<CountKey, (s: GameState) => number>> = {
  served: (s) => s.stats.served, sales: (s) => s.stats.sales, fast: (s) => s.stats.fast, caught: (s) => s.stats.caught, shooed: (s) => s.stats.shooed, parcels: (s) => s.stats.parcels,
  recycled: (s) => s.stats.recycled, requests: (s) => s.stats.requests, goals: (s) => s.goals.filter((g) => g.done).length, fries: (s) => s.stats.fries, tips: (s) => s.stats.tips,
  passes: (s) => s.stats.passes, fives: (s) => s.stats.fives, defis: (s) => (s.defi?.done ? 1 : 0),
};
const NOW: Partial<Record<CountKey, (s: GameState) => number>> = {
  best: (s) => Math.max(s.totals.best ?? 0, s.stats.sales),
  rep: (s) => Math.floor(s.eco.rep),
  shown: (s) => new Set(Object.values(s.furniture).flatMap((f) => f.s.flatMap((x) => (x.p && x.n > 0 ? [x.p] : [])))).size,
  licences: (s) => s.eco.licences.length,
  size: (s) => s.eco.size,
  staff: (s) => Object.keys(s.staff).length,
  charm: (s) => Math.floor(charm(s)),
  cat: (s) => Object.values(s.furniture).filter((f) => f.t === 'chat').length,
  skills: (s) => SKILLS.reduce((n, x) => n + rankOf(s, x.id), 0),
  decor: (s) => s.decor.owned.length,
  projects: (s) => builtProjects(s).length,
  books: (s) => s.books.length,
  band: (s) => Math.max(s.totals.band ?? 0, onlinePlayers(s).length),
};

/** Où on en est pour un compteur. Le soir du bilan, la journée est déjà dans les totaux. */
export function countOf(s: GameState, key: CountKey): number {
  const now = NOW[key];
  if (now) return now(s);
  return (s.totals[key] ?? 0) + (s.env.phase === 'bilan' ? 0 : DAILY[key]?.(s) ?? 0);
}

/** Fin de journée : on ajoute la journée aux totaux. */
export function addToTotals(s: GameState, feast: boolean) {
  const t = s.totals;
  for (const [key, get] of Object.entries(DAILY)) t[key] = (t[key] ?? 0) + get(s);
  t.best = Math.max(t.best ?? 0, s.stats.sales);
  t.days = (t.days ?? 0) + 1;
  if (feast) t.feasts = (t.feasts ?? 0) + 1;
  if (onlinePlayers(s).length > 1) t.duo = (t.duo ?? 0) + 1;
  t.band = Math.max(t.band ?? 0, onlinePlayers(s).length);
  if (s.goals.length && s.goals.every((g) => g.done) && !s.stats.lost) t.perfect = (t.perfect ?? 0) + 1;
}

/** Donne au plus un trophée à la fois, pour laisser le temps de le savourer. */
export function checkTrophies(s: GameState): Trophy | null {
  const won = TROPHIES.find((t) => !(t.id in s.trophies) && countOf(s, t.count) >= t.goal);
  if (!won) return null;
  s.trophies[won.id] = s.env.day;
  emit(s, 'trophee', { v: won.points, t: `Trophée « ${won.name} » ! +${won.points} point${won.points > 1 ? 's' : ''} de compétence.` });
  return won;
}
