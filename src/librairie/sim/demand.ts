/** La demande : combien de clients, lesquels, et ce qu'ils veulent. */
import { WEATHER, feastStrength, feastsOn } from '../data/calendar';
import { city } from '../data/cities';
import { CUSTOMER_TYPES, type CustomerProfile, type CustomerType, PROFILES } from '../data/people';
import { CLOSE_AT, COOP_CROWD, COOP_ROOM, EXTENSIONS, OPEN_AT, coopExtra } from '../data/progression';
import { type Product, isPaper } from '../data/products';
import { happeningOf } from '../data/happenings';
import { LEGEND_TRAFFIC } from '../data/skills';
import { JOB_CROWD } from '../data/team';
import { type Rnd, intBetween, weighted } from './rng';
import { rankOf, skill } from './skills';
import { builtProjects, squareSum, squareTimes } from './square';
import { type Stock, charm, level, onlinePlayers, priceOf, sellable, stockOf, today } from './state';
import { hasJob } from './team';
import type { GameState, Wish } from './types';

/** Évènement du jour, s'il y en a un. */
export const happening = (s: GameState) => happeningOf(s.shop.seed, s.shop.start, s.env.day);

/** Multiplicateurs du jour (météo, fêtes, évènement et vitrine), par thème ou par rayon. */
export function boosts(s: GameState): Record<string, number> {
  const out: Record<string, number> = { ...WEATHER[s.env.weather].boost };
  for (const active of feastsOn(today(s).iso, s.shop.city)) {
    const k = feastStrength(active);
    for (const [tag, v] of Object.entries(active.feast.boost)) out[tag] = (out[tag] ?? 1) * (1 + (v - 1) * k);
  }
  const { wd } = today(s);
  if (wd === 6) out.quotidiens = (out.quotidiens ?? 1) * 1.25;
  if (wd === 3) out.enfant = (out.enfant ?? 1) * 1.3;
  for (const [tag, v] of Object.entries(happening(s)?.boost ?? {})) out[tag] = (out[tag] ?? 1) * v;
  for (const x of builtProjects(s)) for (const [tag, v] of Object.entries(x.gains.boost ?? {})) out[tag] = (out[tag] ?? 1) * v;
  if (s.env.promo) out[s.env.promo] = (out[s.env.promo] ?? 1) * skill(s, 'vitrine', 1);
  return out;
}
export const boostFor = (p: Product, b: Record<string, number>) => p.tags.reduce((k, t) => k * (b[t] ?? 1), b[p.licence] ?? 1);

const lerpHours = (curve: [number, number][], h: number) => {
  if (h <= curve[0][0]) return curve[0][1];
  for (let i = 1; i < curve.length; i++) {
    const [[h0, v0], [h1, v1]] = [curve[i - 1], curve[i]];
    if (h <= h1) return v0 + ((v1 - v0) * (h - h0)) / (h1 - h0);
  }
  return curve[curve.length - 1][1];
};

/** Les guirlandes de la place attirent du monde à partir de 16 h. */
const EVENING_AT = 16 * 60;

/** Jours où les écoles sont fermées : week-end, mercredi après-midi et grandes vacances. */
function typeWeight(s: GameState, type: CustomerType, minute: number): number {
  const d = today(s);
  let w = (city(s.shop.city).crowd[type] ?? 1) * lerpHours(PROFILES[type].hours, minute / 60);
  const weekend = d.wd === 0 || d.wd === 6;
  const summer = d.m === 7 || d.m === 8;
  if (type === 'navetteur') w *= weekend ? 0.25 : summer ? 0.7 : 1;
  if (type === 'ecolier' && (weekend || summer || (d.wd === 3 && minute > 12 * 60))) w = (city(s.shop.city).crowd[type] ?? 1) * 0.8;
  if (type === 'touriste') w *= (weekend ? 1.4 : 0.8) * (summer ? 1.9 : [12, 1, 2, 11].includes(d.m) ? 0.6 : 1);
  if (type === 'parent' && weekend) w *= 1.5;
  if (type === 'ouvrier' && weekend) w *= 0.3;
  if (type === 'cycliste') w *= (d.m >= 3 && d.m <= 10 ? 0.7 : 0.2) * (weekend ? 1.8 : 0.7);
  // Les collectionneurs ne viennent que s'il y a quelque chose à collectionner.
  if (type === 'collectionneur') w *= s.eco.licences.includes('collection') ? 1.1 : s.eco.licences.includes('bd') ? 0.5 : 0.05;
  if (minute >= EVENING_AT) w *= 1 + squareSum(s, 'evening');
  return w * (happening(s)?.crowd?.[type] ?? 1) * squareTimes(s, type);
}
const crowd = (s: GameState, minute: number) => CUSTOMER_TYPES.reduce((n, t) => n + typeWeight(s, t, minute), 0);

/** Au-delà d'une belle journée, le niveau et le choix attirent de moins en moins : le reste se gagne avec les bonus. */
const BUSY = 110;
const soften = (n: number) => (n <= BUSY ? n : BUSY + (n - BUSY) * 0.15);
/** Clients qui tiennent dans le magasin en même temps. */
export const crowdMax = (s: GameState) => EXTENSIONS[s.eco.size].crowd + COOP_ROOM * coopExtra(onlinePlayers(s).length);

/** Clients attendus sur la journée entière. */
export function expectedCustomers(s: GameState): number {
  const shown = new Set(Object.values(s.furniture).flatMap((f) => f.s.flatMap((x) => (x.p && x.n > 0 ? [x.p] : [])))).size;
  const feasts = feastsOn(today(s).iso, s.shop.city).reduce((k, f) => k * (1 + ((f.feast.traffic ?? 1) - 1) * feastStrength(f)), 1);
  const base = 19 + 5 * (level(s) - 1);
  const team = (1 + COOP_CROWD * coopExtra(onlinePlayers(s).length)) * (hasJob(s, 'accueil') ? 1 + JOB_CROWD : 1);
  // Le choix attire : vite au début, puis un peu plus à chaque nouveau rayon.
  const choice = Math.min(1.1, 0.55 + shown / 22) + Math.min(0.4, Math.max(0, shown - 24) / 260);
  // La place attire : toute la journée, le week-end, et en fin d'après-midi (trois heures sur douze).
  const { wd } = today(s);
  const place = 1 + squareSum(s, 'traffic') + (wd === 0 || wd === 6 ? squareSum(s, 'weekend') : 0) + squareSum(s, 'evening') / 4;
  const fame = place * (1 + skill(s, 'adresse')) * (rankOf(s, 'legende') ? 1 + LEGEND_TRAFFIC : 1) * (happening(s)?.traffic ?? 1);
  return soften(base * (0.55 + s.eco.rep * 0.009) * choice) * city(s.shop.city).traffic * WEATHER[s.env.weather].traffic * feasts * (1 + charm(s) / 160) * fame * team;
}

/** Secondes avant le prochain client. */
export function nextArrival(s: GameState, rnd: Rnd): number {
  let total = 0;
  for (let m = OPEN_AT; m < CLOSE_AT; m += 60) total += crowd(s, m + 30);
  const average = total / ((CLOSE_AT - OPEN_AT) / 60);
  const perSecond = (expectedCustomers(s) / (CLOSE_AT - OPEN_AT)) * Math.max(0.25, crowd(s, s.env.minute) / average);
  // Premier jour : jamais trop longtemps sans personne, même avec trois articles en rayon.
  return (0.45 + rnd() * 1.1) / Math.max(perSecond, s.env.day === 1 ? 1 / 22 : 0);
}

export const pickType = (s: GameState, rnd: Rnd): CustomerType => weighted(CUSTOMER_TYPES, (t) => typeWeight(s, t, s.env.minute), rnd) ?? 'habitue';

/** Effet du prix sur l'envie : une bonne affaire attire, un prix gonflé refroidit. */
export const priceAppeal = (price: number, market: number) => Math.min(1.5, Math.max(0.25, 1 + (1 - price / market) * 1.3));

/** Envie d'un client pour un produit. */
function desire(s: GameState, p: Product, profile: CustomerProfile, b: Record<string, number>, stock: Record<string, Stock>): number {
  let w = p.pop * (profile.likes[p.licence] ?? 1) * boostFor(p, b);
  for (const t of p.tags) w *= profile.likes[t] ?? 1;
  if (!p.fixed) w *= priceAppeal(priceOf(s, p.id), p.price);
  // Un produit jamais mis en rayon est parfois demandé quand même : c'est un conseil pour le joueur.
  if (!stock[p.id]?.displayed) w *= 0.1;
  return w;
}

export function wishList(s: GameState, type: CustomerType, rnd: Rnd): { wishes: Wish[]; counter: string | null } {
  const profile = PROFILES[type];
  const b = boosts(s);
  const stock = stockOf(s);
  const all = sellable(s);
  const shelf = all.filter((p) => p.store !== 'comptoir');
  const wishes: Wish[] = [];
  const variety = Math.min(1, new Set(shelf.filter((p) => stock[p.id]?.displayed).map((p) => p.licence)).size / 8);
  const count = intBetween(profile.items[0], profile.items[1], rnd) + (rnd() < variety * 0.6 ? 1 : 0);
  const used = new Map<string, number>();
  for (let i = 0; i < count; i++) {
    // On achète rarement trois choses du même rayon, et un seul journal en général.
    const p = weighted(shelf.filter((x) => !wishes.some((w) => w.p === x.id)), (x) => desire(s, x, profile, b, stock) * (isPaper(x) ? 0.12 : 0.45) ** (used.get(x.licence) ?? 0), rnd);
    if (!p) break;
    used.set(p.licence, (used.get(p.licence) ?? 0) + 1);
    const cheap = p.price <= 350 && !isPaper(p);
    wishes.push({ p: p.id, n: cheap && rnd() < 0.3 ? (rnd() < 0.3 ? 3 : 2) : 1 });
  }
  const behind = all.filter((p) => p.store === 'comptoir' && stock[p.id]?.displayed);
  const appetite = behind.reduce((n, p) => n + desire(s, p, profile, b, stock), 0);
  const counter = behind.length && rnd() < Math.min(0.42, appetite * 0.06) ? weighted(behind, (p) => desire(s, p, profile, b, stock), rnd)?.id ?? null : null;
  return { wishes, counter };
}
