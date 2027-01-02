/** Conseils de la tablette : ce qui manque, ce qui dort et ce qu'on peut s'offrir. */
import { nextFeasts } from '../data/calendar';
import { FURNITURE, furnitureDef } from '../data/furniture';
import { EXTENSIONS, LOAN } from '../data/progression';
import { LICENCES, type Product, isPaper, product } from '../data/products';
import { findNeighbour } from '../data/neighbours';
import { PROJECTS } from '../data/square';
import { boosts, boostFor } from './demand';
import { COUNTER_REACH, lostCabinets } from './reach';
import { shortEuros } from './money';
import { learnable, pointsLeft } from './skills';
import { paidFor, projectLock } from './square';
import { capacity } from './space';
import { allSlots, hasLicence, level, sellable, stockOf, today } from './state';
import type { Cents, GameState } from './types';

/** Place libre en rayon, produit par produit (emplacements déjà étiquetés). */
export function shelfRoom(s: GameState): Record<string, number> {
  const out: Record<string, number> = {};
  for (const { f, i, slot } of allSlots(s)) if (slot.p) out[slot.p] = (out[slot.p] ?? 0) + capacity(slot.p, f.t, i) - slot.n;
  return out;
}

/** Ce qui est parti dans la journée, et ce qu'on a demandé sans le trouver : de quoi prévoir la suivante. */
export type Demand = Record<string, number>;
export const demandOf = ({ sold, missing }: Pick<GameState['stats'], 'sold' | 'missing'>): Demand => {
  const out = { ...sold };
  for (const [p, n] of Object.entries(missing)) out[p] = (out[p] ?? 0) + n;
  return out;
};
/** Clients dans la file, par caisse, à partir desquels on propose un comptoir de plus. */
const LONG_QUEUE = 5;
/** Argent à garder en caisse pour les commandes du lendemain : la moitié de la meilleure des trois dernières journées. */
export const cashToKeep = (s: GameState): Cents => Math.round(Math.max(0, ...s.history.slice(-3).map((d) => d.sales)) / 2);

/** Cartons à commander pour remplir les rayons et tenir une journée comme `demand`, les plus vides d'abord, sans dépasser le budget. */
export function restockPlan(s: GameState, budget: Cents, demand: Demand = {}): [p: string, boxes: number][] {
  const stock = stockOf(s);
  const ok = new Set(sellable(s).filter((p) => !p.daily).map((p) => p.id));
  const wanted = Object.entries(shelfRoom(s)).flatMap(([id, room]) => {
    const p = product(id);
    const shelf = stock[id]?.shelf ?? 0;
    const missing = Math.max(room, Math.ceil((demand[id] ?? 0) * 1.15) - shelf) - (stock[id]?.boxes ?? 0) - (stock[id]?.ordered ?? 0);
    // Un carton entamé vaut mieux qu'un rayon vide, mais on n'encombre pas la réserve pour deux articles.
    const boxes = missing <= 0 ? 0 : Math.max(shelf === 0 ? 1 : 0, Math.floor((missing + p.box * 0.4) / p.box));
    return ok.has(id) && boxes ? [{ id, boxes, cost: p.cost * p.box, left: shelf / (room + shelf || 1) }] : [];
  }).sort((a, b) => a.left - b.left || a.cost - b.cost);
  const out: [string, number][] = [];
  let left = budget;
  for (const w of wanted) {
    const n = Math.min(w.boxes, Math.floor(left / w.cost));
    if (n > 0) { out.push([w.id, n]); left -= n * w.cost; }
  }
  return out;
}

export type AdviceTab = 'equipe' | 'competences' | 'quartier' | 'commander' | 'matin' | 'meubles' | 'licences' | 'magasin' | 'comptes' | 'place';
export interface Advice { icon: string; text: string; tab?: AdviceTab }
const names = (list: Product[], max = 3) => list.slice(0, max).map((p) => p.name).join(', ') + (list.length > max ? `… (+${list.length - max})` : '');

export function adviceFor(s: GameState): Advice[] {
  const out: Advice[] = [];
  const stock = stockOf(s);
  const lvl = level(s);
  const shop = sellable(s);
  const has = (t: string) => Object.values(s.furniture).some((f) => f.t === t);

  const points = pointsLeft(s);
  if (points > 0 && learnable(s).length) out.push({ icon: '🎓', text: `${points > 1 ? `${points} points de compétence t’attendent` : 'Un point de compétence t’attend'} : choisis ce que tu veux apprendre.`, tab: 'competences' });
  for (const r of s.requests) if (r.due <= s.env.day) out.push({ icon: '🚲', text: `Dernier jour pour livrer ${findNeighbour(r.who).name}.`, tab: 'quartier' });

  // Une licence sans meuble pour exposer les produits ne sert à rien.
  for (const l of LICENCES) {
    if (!hasLicence(s, l.id)) continue;
    if (l.id === 'colis') { if (!has('colis')) out.push({ icon: '🪑', text: 'Le point colis attend son étagère à colis.', tab: 'meubles' }); continue; }
    const store = shop.find((p) => p.licence === l.id)?.store;
    if (store && !FURNITURE.some((d) => d.accepts.includes(store) && has(d.id))) out.push({ icon: '🪑', text: `« ${l.name} » : il te faut ${l.needs ?? (store === 'comptoir' ? 'une armoire de comptoir, près de la caisse' : 'un meuble pour les exposer')}.`, tab: 'meubles' });
  }
  if (lostCabinets(s).length) out.push({ icon: '📏', text: `L’armoire de comptoir est à plus de ${COUNTER_REACH} m de la caisse : rien ne s’y vend. Rapproche-la.`, tab: 'meubles' });
  // La file déborde : il manque une caisse, ou quelqu'un pour la tenir.
  const tills = Object.values(s.tills);
  const counter = furnitureDef('comptoir');
  if (tills.reduce((n, t) => n + t.queue.length, 0) / tills.length >= LONG_QUEUE) {
    if (tills.some((t) => !t.by)) out.push({ icon: '🧾', text: 'La file s’allonge et un comptoir est libre : mets-toi à la caisse, ou engage quelqu’un.', tab: 'equipe' });
    else if (lvl >= counter.level && tills.length < 3) out.push({ icon: '🧾', text: 'La file s’allonge : un comptoir de plus, et les clients repartiront deux fois plus vite.', tab: 'meubles' });
  }
  const gone = shop.filter((p) => !p.daily && stock[p.id]?.displayed && !stock[p.id].shelf && !stock[p.id].boxes && !stock[p.id].ordered);
  if (gone.length) out.push({ icon: '🛒', text: `En rupture : ${names(gone)}.`, tab: 'commander' });
  const room = shelfRoom(s);
  const waiting = shop.filter((p) => (stock[p.id]?.boxes ?? 0) > 0 && (!stock[p.id].displayed || (stock[p.id].shelf === 0 && room[p.id] > 0)));
  if (waiting.length) out.push({ icon: '📦', text: `En carton, mais pas en rayon : ${names(waiting)}.` });
  const never = shop.filter((p) => !p.daily && !stock[p.id] && boostFor(p, boosts(s)) >= 1.5);
  if (never.length) out.push({ icon: '🔥', text: `Très demandé en ce moment, et tu n’en as pas : ${names(never)}.`, tab: 'commander' });

  const papers = Object.entries(s.subs).reduce((n, [p, k]) => n + (isPaper(product(p)) ? k : 0), 0);
  const sold = Object.entries(s.stats.sold).reduce((n, [p, k]) => n + (isPaper(product(p)) ? k : 0), 0);
  if (!papers) out.push({ icon: '📰', text: 'Aucun journal commandé pour demain matin.', tab: 'matin' });
  else if (s.env.minute > 17 * 60 && sold < papers * 0.45) out.push({ icon: '📰', text: `Seulement ${sold} journaux vendus sur ${papers} : réduis la commande du matin.`, tab: 'matin' });
  else if (s.env.minute < 13 * 60 && s.env.phase === 'ouvert' && sold > 4 && !shop.some((p) => isPaper(p) && (stock[p.id]?.shelf || stock[p.id]?.boxes))) out.push({ icon: '📰', text: 'Plus un seul journal avant midi : commandes-en plus pour demain.', tab: 'matin' });

  const next = LICENCES.find((l) => !hasLicence(s, l.id) && lvl >= l.level);
  if (next) out.push({ icon: next.icon, text: s.eco.money >= next.price ? `Tu peux t’offrir la licence « ${next.name} ».` : `Mets de côté pour la licence « ${next.name} ».`, tab: 'licences' });
  const bigger = EXTENSIONS[s.eco.size + 1];
  if (bigger && s.stats.full > 8) out.push({ icon: '🏗️', text: `Magasin plein : ${s.stats.full} passants n’ont pas pu entrer. « ${bigger.name} » fera de la place${lvl < bigger.level ? `, dès le niveau ${bigger.level}` : ''}.`, tab: 'magasin' });
  else if (bigger && lvl >= bigger.level && s.eco.money >= bigger.price) out.push({ icon: '🏗️', text: `Tu as de quoi agrandir : « ${bigger.name} ».`, tab: 'magasin' });
  // Le reste est acheté : la place d'en face a toujours besoin d'un mécène.
  const project = next || (bigger && lvl >= bigger.level) ? undefined : PROJECTS.find((x) => !projectLock(s, x, lvl) && paidFor(s, x.id) < x.cost);
  if (project) out.push({ icon: project.icon, text: `Pour la place d’en face : « ${project.name} », encore ${shortEuros(project.cost - paidFor(s, project.id))}.`, tab: 'place' });
  if (s.eco.money < 4000 && !s.eco.loan && lvl >= LOAN.level) out.push({ icon: '🏦', text: 'La caisse est presque vide : la banque peut t’aider.', tab: 'comptes' });

  const feast = nextFeasts(today(s).iso, s.shop.city, 16)[0];
  if (feast) out.push({ icon: feast.feast.icon, text: `${feast.feast.name} ${feast.inDays === 0 ? 'aujourd’hui' : feast.inDays === 1 ? 'demain' : `dans ${feast.inDays} jours`}. ${feast.feast.tip}` });
  return out;
}

/** Meubles où ce rayon peut s'exposer, pour l'écrire sur une fiche. */
export const homesOf = (p: Product) => FURNITURE.filter((f) => f.accepts.includes(p.store)).map((f) => furnitureDef(f.id).name.toLowerCase());

/** Ce que les clients penseront d'un prix. */
export function priceOpinion(v: Cents, market: Cents): { text: string; tone: 'vert' | 'jaune' | 'tomate' } {
  const r = v / market;
  if (r <= 0.9) return { text: 'Une affaire : ça va partir vite.', tone: 'vert' };
  if (r <= 1.08) return { text: 'Prix normal, personne ne râlera.', tone: 'vert' };
  if (r <= 1.2) return { text: 'Un peu cher : certains le reposeront.', tone: 'jaune' };
  if (r <= 1.45) return { text: 'Cher : il ne reste que les touristes.', tone: 'tomate' };
  return { text: 'Hors de prix : personne n’en voudra.', tone: 'tomate' };
}
