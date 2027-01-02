/** Objectifs du jour et tutoriel. */
import { LICENCES, isPaper, product } from '../data/products';
import { euros } from './money';
import { type Rnd, intBetween, pickOne, seeded } from './rng';
import type { DayStats, GameState, Goal } from './types';

interface GoalKind {
  /** À partir de ce niveau. */
  level: number;
  make: (s: GameState, level: number, rnd: Rnd) => { n: number; arg?: string };
  text: (g: Goal) => string;
  value: (st: DayStats, g: Goal) => number;
}

const KINDS: Record<string, GoalKind> = {
  papers: { level: 1, make: (_, l) => ({ n: 6 + l }), text: (g) => `Vendre ${g.n} journaux avant 10 h`, value: (st) => st.earlyPapers },
  serve: { level: 1, make: (_, l) => ({ n: 12 + l * 4 }), text: (g) => `Servir ${g.n} clients`, value: (st) => st.served },
  sales: { level: 1, make: (_, l) => ({ n: (60 + l * 45) * 100 }), text: (g) => `Faire ${euros(g.n).replace(',00', '')} de ventes`, value: (st) => st.sales },
  fast: { level: 2, make: (_, l) => ({ n: 4 + l }), text: (g) => `Encaisser ${g.n} clients en moins de 15 s`, value: (st) => st.fast },
  recycle: { level: 2, make: (_, l) => ({ n: Math.min(10, 2 + Math.ceil(l / 2)) }), text: (g) => `Recycler ${g.n} cartons vides`, value: (st) => st.recycled },
  sell: {
    level: 2,
    make: (s, l, rnd) => ({ n: 5 + l, arg: pickOne(s.eco.licences.filter((id) => id !== 'colis' && id !== 'quotidiens'), rnd) }),
    text: (g) => `Vendre ${g.n} articles du rayon ${LICENCES.find((x) => x.id === g.arg)?.name ?? ''}`,
    value: (st, g) => Object.entries(st.sold).reduce((n, [p, k]) => n + (product(p).licence === g.arg ? k : 0), 0),
  },
  parcels: { level: 9, make: (_, l) => ({ n: Math.min(8, 2 + Math.floor(l / 4)) }), text: (g) => `Remettre ${g.n} colis`, value: (st) => st.parcels },
  basket: { level: 4, make: (_, l) => ({ n: 25 + l * 9 }), text: (g) => `Vendre ${g.n} articles`, value: (st) => st.items },
  variety: { level: 5, make: (_, l) => ({ n: Math.min(60, 12 + l * 2) }), text: (g) => `Vendre ${g.n} articles différents`, value: (st) => Object.keys(st.sold).length },
  asked: { level: 3, make: (_, l) => ({ n: l < 12 ? 1 : 2 }), text: (g) => (g.n > 1 ? `Livrer ${g.n} commandes du quartier` : 'Livrer une commande du quartier'), value: (st) => st.requests },
  coffee: { level: 7, make: (_, l) => ({ n: 6 + Math.floor(l / 2) }), text: (g) => `Servir ${g.n} boissons chaudes`, value: (st) => Object.entries(st.sold).reduce((n, [p, k]) => n + (product(p).licence === 'cafe' ? k : 0), 0) },
};
/** Certains objectifs demandent un rayon, ou une commande en attente. */
const possible = (s: GameState, k: string) => (k === 'parcels' ? s.eco.licences.includes('colis') : k === 'coffee' ? s.eco.licences.includes('cafe') : k === 'asked' ? s.requests.length > 1 : true);

export const goalText = (g: Goal) => KINDS[g.k]?.text(g) ?? '';
export const goalValue = (st: DayStats, g: Goal) => Math.min(g.n, KINDS[g.k]?.value(st, g) ?? 0);

/** Trois objectifs par jour, les mêmes pour toute l'équipe. */
export function goalsFor(s: GameState): Goal[] {
  const rnd = seeded(`${s.shop.seed}:objectifs:${s.env.day}`);
  let level = 1;
  for (const l of LICENCES) if (s.eco.licences.includes(l.id)) level = Math.max(level, l.level);
  const keys = Object.keys(KINDS).filter((k) => KINDS[k].level <= level && possible(s, k));
  const out: Goal[] = [];
  while (out.length < 3 && keys.length) {
    const k = keys.splice(intBetween(0, keys.length - 1, rnd), 1)[0];
    out.push({ k, ...KINDS[k].make(s, level, rnd), xp: 20 + level * 9, cash: (8 + level * 4) * 100, done: false });
  }
  return out;
}

/* ---- Tutoriel ----------------------------------------------------------- */

export interface TutoStep { text: string; hint: string; done: (s: GameState) => boolean }
const papersOut = (s: GameState) => Object.values(s.furniture).reduce((n, f) => n + f.s.reduce((k, x) => k + (x.p && isPaper(product(x.p)) ? x.n : 0), 0), 0);
const sweetsOut = (s: GameState) => Object.values(s.furniture).reduce((n, f) => n + f.s.reduce((k, x) => k + (x.p && product(x.p).licence === 'bonbons' ? x.n : 0), 0), 0);

export const TUTORIAL: TutoStep[] = [
  { text: 'Prends un paquet de journaux devant la vitrine', hint: 'Ils sont posés sur le trottoir. Regarde un paquet et appuie sur E.', done: (s) => Object.values(s.boxes).some((b) => b.at.k === 'main') || papersOut(s) > 0 },
  { text: 'Range 8 journaux dans le présentoir', hint: 'Entre, regarde un étage du présentoir et garde E enfoncé.', done: (s) => papersOut(s) >= 8 || s.stats.served > 0 },
  { text: 'Jette l’emballage vide dans la bulle à papier', hint: 'C’est la grosse cloche bleue sur le trottoir, à gauche de la porte.', done: (s) => s.stats.recycled > 0 || s.stats.served > 0 },
  { text: 'Mets des bonbons dans l’étagère', hint: 'Les cartons sont dans la réserve, derrière la petite porte du fond.', done: (s) => sweetsOut(s) >= 8 || s.stats.served > 2 },
  { text: 'Ouvre le magasin', hint: 'Regarde le panneau « Fermé », à droite de la porte, et appuie sur E.', done: (s) => s.env.phase !== 'matin' || s.env.day > 1 },
  { text: 'Encaisse ton premier client', hint: 'Mets-toi derrière la caisse et appuie sur E.', done: (s) => s.stats.served > 0 || s.env.day > 1 },
  { text: 'Commande de quoi remplir les rayons', hint: 'Plus il y a de choix, plus il vient de monde. Appuie sur Tab pour ouvrir la tablette, puis « Commander ».', done: (s) => Object.keys(s.orders).length > 0 || s.stats.bought > 0 || s.env.day > 1 },
  { text: 'Tiens jusqu’à 19 h, puis clôture la journée', hint: 'Quand le dernier client est parti, reviens au panneau et appuie sur E.', done: (s) => s.env.day > 1 },
];
