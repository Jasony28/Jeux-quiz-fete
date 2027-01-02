/** Création d'une partie et petites fonctions de lecture de l'état. */
import { type GameDate, dateOf, weatherOf } from '../data/calendar';
import type { CityId } from '../data/cities';
import { type FurnitureId, PARCEL_SPOTS, RACK_SPOTS, furnitureDef } from '../data/furniture';
import { DEFAULT_DECOR, decorStyle } from '../data/decor';
import { MORNING_AT, START_MONEY, type StaffRole, levelOf } from '../data/progression';
import { type LicenceId, PRODUCTS, type Product, inSeason, isPaper, product } from '../data/products';
import { goalsFor } from './goals';
import { skill } from './skills';
import { BOX, DELIVERY, MAX_STACK, accepts, capacity, overlaps, rect, slotsOf } from './space';
import type {
  Box, DayStats, EventKind, Furniture, GameEvent, GameState, Move, Mover, PlayerState, Quarter, Slot, Till,
} from './types';

export const emptyStats = (rep0: number): DayStats => ({
  sales: 0, goods: 0, bought: 0, invest: 0, refund: 0, commission: 0, lossChange: 0, fines: 0, stolen: 0, other: 0, served: 0, lost: 0, full: 0, visitors: 0, items: 0, fast: 0, earlyPapers: 0,
  recycled: 0, caught: 0, parcels: 0, tips: 0, requests: 0, fries: 0, shooed: 0, passes: 0, fives: 0, rep0, byLicence: {}, sold: {}, missing: {}, players: {},
});

export const newId = (s: GameState, prefix: string) => `${prefix}${(s.seq.id++).toString(36)}`;

const MAX_EVENTS = 14;
/** Signale quelque chose à tous les écrans (son, message). */
export function emit(s: GameState, k: EventKind, data: Omit<GameEvent, 'i' | 'k'> = {}) {
  s.events.push({ i: s.seq.ev++, k, ...data });
  if (s.events.length > MAX_EVENTS) s.events.splice(0, s.events.length - MAX_EVENTS);
}

export function makeFurniture(s: GameState, t: FurnitureId, x: number, z: number, r: Quarter): Furniture {
  const f: Furniture = { id: newId(s, 'm'), t, x, z, r, s: slotsOf(t).map(() => ({ p: null, n: 0 })) };
  s.furniture[f.id] = f;
  if (t === 'comptoir') s.tills[f.id] = emptyTill(f.id);
  return f;
}
export const emptyTill = (id: string): Till => ({
  id, by: null, c: null, step: 'vide', items: [], ask: null, card: false, pay: null, due: 0, given: 0, since: 0, queue: [], next: 0,
});

export function newGame(opts: { id: string; name: string; city: CityId; start: string; seed?: string }): GameState {
  const seed = opts.seed ?? opts.id;
  const s: GameState = {
    v: 1,
    shop: { id: opts.id, name: opts.name, city: opts.city, start: opts.start, seed },
    env: { day: 1, phase: 'matin', minute: MORNING_AT, clock: 0, weather: weatherOf(seed, opts.start, 1), van: -999, nextCustomer: 0, promo: null, rush: 0, visits: [] },
    eco: { money: START_MONEY, xp: 0, lvl: 1, rep: 55, licences: ['quotidiens', 'bonbons'], size: 0, loan: 0, auto: true, cashed: 0 },
    prices: {}, subs: { soiree: 10, minute: 10, belette: 10, avenue: 10 },
    furniture: {}, tills: {}, boxes: {}, parcels: {}, customers: {}, staff: {}, players: {}, orders: {},
    stats: emptyStats(55), report: null, history: [], reviews: [], goals: [], defi: null, tuto: 0, events: [], seq: { id: 1, ev: 1 }, acks: {},
    skills: {}, trophies: {}, totals: {}, requests: [], decor: { ...DEFAULT_DECOR, owned: [] }, square: {}, books: [],
  };
  makeFurniture(s, 'comptoir', 5.75, 5.9, 3);
  makeFurniture(s, 'presentoir', 0.35, 5.3, 1);
  makeFurniture(s, 'etagere', 4.1, 0.28, 0);
  makeFurniture(s, 'plante', 7.1, 8.1, 0);
  const rack = makeFurniture(s, 'rack', 3.4, -3.65, 0);
  ['cuberdon', 'lacet', 'chips'].forEach((p, i) => addBox(s, p, product(p).box, { k: 'rack', f: rack.id, i: 3 + i }));
  deliverPapers(s);
  s.goals = goalsFor(s);
  return s;
}

/* ---- Cartons ------------------------------------------------------------ */

export function addBox(s: GameState, p: string, n: number, at: Box['at']): Box {
  const box: Box = { id: newId(s, 'c'), p, n, at };
  s.boxes[box.id] = box;
  return box;
}

/** Hauteur à laquelle un carton posé ici tiendrait (sur le sol ou sur une pile) ; `null` si la pile est trop haute. */
export function stackHeight(s: GameState, x: number, z: number, except?: string): number | null {
  const mine = rect(x, z, BOX.w * 0.8, BOX.d * 0.8);
  let top = 0;
  for (const b of Object.values(s.boxes))
    if (b.id !== except && b.at.k === 'sol' && overlaps(mine, rect(b.at.x, b.at.z, BOX.w, BOX.d))) top = Math.max(top, b.at.y + BOX.h);
  return top > BOX.h * (MAX_STACK - 1) + 0.01 ? null : Math.round(top * 1000) / 1000;
}

/** Dépose des cartons devant la vitrine, en piles. */
export function deliver(s: GameState, p: string, n: number) {
  for (let layer = 0; layer < MAX_STACK; layer++)
    for (let i = 0; i < DELIVERY.cols * 2; i++) {
      const x = DELIVERY.x + (i % DELIVERY.cols) * DELIVERY.step;
      const z = DELIVERY.z + Math.floor(i / DELIVERY.cols) * 0.55;
      const y = stackHeight(s, x, z);
      if (y !== null && Math.abs(y - layer * BOX.h) < 0.05) return addBox(s, p, n, { k: 'sol', x, y, z, r: ((i * 7) % 5) * 0.05 - 0.1 });
    }
  return addBox(s, p, n, { k: 'sol', x: DELIVERY.x, y: 0, z: DELIVERY.z, r: 0 });
}

/** Livraisons du matin : journaux en paquets, pains en cartons. */
export function deliverPapers(s: GameState) {
  for (const [p, n] of Object.entries(s.subs)) {
    const pack = isPaper(product(p)) ? 20 : product(p).box;
    if (inSeason(product(p), today(s).md)) for (let left = n; left > 0; left -= pack) deliver(s, p, Math.min(pack, left));
  }
}

export const rackFree = (s: GameState, f: Furniture): number => {
  const used = new Set(Object.values(s.boxes).flatMap((b) => (b.at.k === 'rack' && b.at.f === f.id ? [b.at.i] : [])));
  return RACK_SPOTS.findIndex((_, i) => !used.has(i));
};
export const boxAt = (s: GameState, f: string, i: number) => Object.values(s.boxes).find((b) => b.at.k === 'rack' && b.at.f === f && b.at.i === i);

export const parcelFree = (s: GameState, f: Furniture): number => {
  const used = new Set(Object.values(s.parcels).flatMap((p) => (p.at.k === 'etagere' && p.at.f === f.id ? [p.at.i] : [])));
  return PARCEL_SPOTS.findIndex((_, i) => !used.has(i));
};

/* ---- Stock -------------------------------------------------------------- */

export interface SlotRef { f: Furniture; i: number; slot: Slot }
export const allSlots = (s: GameState): SlotRef[] => Object.values(s.furniture).flatMap((f) => f.s.map((slot, i) => ({ f, i, slot })));

export interface Stock { shelf: number; boxes: number; ordered: number; displayed: boolean }
/** Quantités de chaque produit : en rayon, en carton et en commande. */
export function stockOf(s: GameState): Record<string, Stock> {
  const out: Record<string, Stock> = {};
  const at = (p: string) => (out[p] ??= { shelf: 0, boxes: 0, ordered: 0, displayed: false });
  for (const { slot } of allSlots(s)) {
    if (!slot.p) continue;
    const e = at(slot.p);
    e.shelf += slot.n;
    e.displayed = true;
  }
  for (const b of Object.values(s.boxes)) at(b.p).boxes += b.n;
  for (const o of Object.values(s.orders)) for (const [p, n] of o.lines) at(p).ordered += n * product(p).box;
  return out;
}

export const priceOf = (s: GameState, p: string) => (product(p).fixed ? product(p).price : s.prices[p] ?? product(p).price);
export const hasLicence = (s: GameState, id: LicenceId) => s.eco.licences.includes(id);
export const today = (s: GameState): GameDate => dateOf(s.shop.start, s.env.day);
export const level = (s: GameState) => levelOf(s.eco.xp);

/** Produits que le magasin a le droit de vendre en ce moment. */
export function sellable(s: GameState): Product[] {
  const { md } = today(s);
  return PRODUCTS.filter((p) => s.eco.licences.includes(p.licence) && inSeason(p, md));
}

/** Peut-on poser ce produit dans cet emplacement ? Renvoie la raison du refus. */
export function slotRefusal(f: Furniture, i: number, p: string): string | null {
  const slot = f.s[i];
  if (!slot) return 'Pas d’emplacement ici.';
  if (!accepts(f.t, p)) return `« ${product(p).name} » ne va pas dans ce meuble (${furnitureDef(f.t).name.toLowerCase()}).`;
  if (slot.n > 0 && slot.p !== p) return 'Cet emplacement contient déjà autre chose.';
  if (slot.n >= capacity(p, f.t, i)) return 'L’emplacement est plein.';
  return null;
}

/** Remet un article en rayon (client parti, voleur attrapé) ; faute de place, dans un carton entamé. */
export function restock(s: GameState, p: string) {
  for (const { f, i, slot } of allSlots(s)) if (slot.p === p && slot.n < capacity(p, f.t, i)) { slot.n++; return; }
  const open = Object.values(s.boxes).filter((b) => b.p === p && b.n < product(p).box);
  // Plutôt un carton posé que celui que quelqu'un a dans les bras.
  const box = open.find((b) => b.at.k !== 'main') ?? open[0];
  if (box) box.n++;
}

export const hasStaff = (s: GameState, role: StaffRole) => Object.values(s.staff).some((st) => st.role === role);
/** Au-delà, les clients ne voient plus la différence. */
export const charmMax = (s: GameState) => 24 + skill(s, 'gout');
/** Ambiance apportée par la décoration, avec des rendements décroissants. */
export function charm(s: GameState): number {
  const seen: Record<string, number> = {};
  let total = 0;
  for (const f of Object.values(s.furniture)) {
    const c = furnitureDef(f.t).charm;
    if (!c) continue;
    const k = (seen[f.t] = (seen[f.t] ?? 0) + 1);
    total += c / k;
  }
  for (const part of ['wall', 'floor', 'front'] as const) total += decorStyle(part, s.decor[part]).charm;
  if (hasStaff(s, 'etalagiste')) total += 5;
  return Math.min(charmMax(s), total);
}

/* ---- Déplacements ------------------------------------------------------- */

export function moveLength(m: Move): number {
  let len = 0;
  for (let i = 2; i < m.pts.length; i += 2) len += Math.hypot(m.pts[i] - m.pts[i - 2], m.pts[i + 1] - m.pts[i - 1]);
  return len;
}
export const arrival = (m: Move) => m.t0 + moveLength(m) / m.v;

/** Position, orientation et marche d'un personnage à l'heure `clock`. */
export function poseAt(m: Mover, clock: number): { x: number; z: number; a: number; walking: boolean } {
  const mv = m.move;
  if (!mv) return { x: m.x, z: m.z, a: m.a, walking: false };
  let left = Math.max(0, (clock - mv.t0) * mv.v);
  for (let i = 2; i < mv.pts.length; i += 2) {
    const [ax, az, bx, bz] = [mv.pts[i - 2], mv.pts[i - 1], mv.pts[i], mv.pts[i + 1]];
    const len = Math.hypot(bx - ax, bz - az);
    if (left <= len && len > 0) return { x: ax + ((bx - ax) * left) / len, z: az + ((bz - az) * left) / len, a: Math.atan2(bx - ax, bz - az), walking: true };
    left -= len;
  }
  return { x: m.x, z: m.z, a: m.a, walking: false };
}

/* ---- Joueurs ------------------------------------------------------------ */

export const newPlayer = (id: string, name: string, color: string, character: PlayerState['character']): PlayerState => ({
  id, name, color, character, hold: null, till: null, online: true, fries: -999, say: null, job: null, sign: null, ready: 0,
});
export const heldBox = (s: GameState, pid: string): Box | null => {
  const h = s.players[pid]?.hold;
  return h?.k === 'box' ? s.boxes[h.id] ?? null : null;
};
export const playerStats = (s: GameState, pid: string) =>
  (s.stats.players[pid] ??= { name: s.players[pid]?.name ?? 'Joueur', put: 0, served: 0, caught: 0, recycled: 0, passed: 0, loaded: 0, shooed: 0, signs: 0, tips: 0 });
export const onlinePlayers = (s: GameState) => Object.values(s.players).filter((p) => p.online);
