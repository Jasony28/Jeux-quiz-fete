/** Les clients : ils entrent, cherchent, râlent, font la file… et parfois oublient de payer. */
import { ageOn, dateOf } from '../data/calendar';
import { city } from '../data/cities';
import { CUSTOMER_TYPES, FIRST_NAMES, LAST_NAMES, LINES, LOCAL_LINES, LOOKS_PER_TYPE, type CustomerType, type LineKey, PROFILES, REVIEWS, REVIEW_STARS, TYPE_LINES, type ReviewKey } from '../data/people';
import { happeningOf } from '../data/happenings';
import { product } from '../data/products';
import { euros } from './money';
import { pickType, wishList } from './demand';
import { findPath, gridOf } from './nav';
import { type Rnd, between, intBetween, pickOne } from './rng';
import { DEPTH, DOOR, WALK_Z, angleOf, capacity, shopWidth, spotFor, tillSpots } from './space';
import { rankOf, skill } from './skills';
import { squareSum } from './square';
import { IMPULSE_REACH, behindCounter } from './reach';
import { arrival, charm, emit, hasStaff, level, newId, poseAt, priceOf, restock, today } from './state';
import type { Bubble, Customer, GameState, Mover, Till, Wish } from './types';

const DOOR_OUT: [number, number] = [DOOR.x, DEPTH + 1];
const DOOR_IN: [number, number] = [DOOR.x, DEPTH - 0.7];
const QUEUE_STEP = 0.72;

/* ---- Paroles ------------------------------------------------------------ */

const fill = (text: string, data: Record<string, string | number>) => text.replace(/\{(\w)\}/g, (_, k: string) => String(data[k] ?? ''));
export function speak(s: GameState, who: { say: Bubble | null }, key: LineKey, rnd: Rnd, data: Record<string, string | number> = {}, k: Bubble['k'] = 'dit') {
  who.say = { t: fill(pickOne(LINES[key], rnd), data), at: s.env.clock, k };
}

function greet(s: GameState, c: Customer, rnd: Rnd) {
  const { nl, de, id } = city(s.shop.city);
  const r = rnd();
  const w = s.env.weather;
  if (r < nl) return speak(s, c, 'helloNl', rnd);
  if (r < nl + de) return speak(s, c, 'helloDe', rnd);
  if (rnd() < 0.35) {
    if (w === 'drache' || w === 'pluie') return speak(s, c, 'rain', rnd);
    if (w === 'canicule') return speak(s, c, 'hot', rnd);
    if (w === 'neige') return speak(s, c, 'cold', rnd);
  }
  // Le sujet du jour, puis les habitudes du client, puis le parler du coin.
  const news = happeningOf(s.shop.seed, s.shop.start, s.env.day)?.lines;
  const own = rnd() < 0.3 && news ? news : rnd() < 0.2 ? TYPE_LINES[c.type] : rnd() < 0.14 ? LOCAL_LINES[id] : undefined;
  if (own) c.say = { t: pickOne(own, rnd), at: s.env.clock, k: 'dit' };
  else speak(s, c, 'hello', rnd);
}

/* ---- Déplacements ------------------------------------------------------- */

const SPEEDS: Partial<Record<CustomerType, number>> = { senior: 1.15, navetteur: 1.9, ecolier: 1.75, cycliste: 1.7 };
const speedOf = (c: Customer) => SPEEDS[c.type] ?? 1.5;

/** Fait marcher quelqu'un jusqu'à un point, par l'intérieur du magasin. */
export function walkTo(s: GameState, m: Mover, x: number, z: number, a: number, v: number, minZ = 0, before: number[] = [], after: number[] = []) {
  const from = before.length ? before.slice(-2) : (({ x: px, z: pz }) => [px, pz])(poseAt(m, s.env.clock));
  const path = findPath(gridOf(s), from[0], from[1], x, z, minZ) ?? [from[0], from[1], x, z];
  const pts = [...before.slice(0, -2), ...path, ...after];
  m.move = { pts, t0: s.env.clock, v };
  [m.x, m.z] = [pts[pts.length - 2], pts[pts.length - 1]];
  m.a = a;
}

/** Où aller pour ce souhait : un emplacement garni, sinon une étiquette vide, sinon un meuble du même genre. */
function aim(s: GameState, c: Customer, w: Wish, rnd: Rnd): { f: string; i: number } | null {
  const { x, z } = poseAt(c, s.env.clock);
  let best: { f: string; i: number } | null = null;
  let bestScore = Infinity;
  const others: { f: string; i: number }[] = [];
  for (const f of Object.values(s.furniture))
    f.s.forEach((slot, i) => {
      if (slot.p !== w.p) {
        if (slot.p && product(slot.p).licence === product(w.p).licence) others.push({ f: f.id, i });
        return;
      }
      const score = Math.hypot(f.x - x, f.z - z) + (slot.n > 0 ? 0 : 100) + i * 0.01;
      if (score < bestScore) { bestScore = score; best = { f: f.id, i }; }
    });
  if (best) return best;
  if (others.length) return pickOne(others, rnd);
  const any = Object.values(s.furniture).filter((f) => f.s.length && f.t !== 'armoire');
  return any.length ? { f: pickOne(any, rnd).id, i: 0 } : null;
}

function goToWish(s: GameState, c: Customer, rnd: Rnd, before: number[] = []) {
  const w = c.wishes[0];
  const target = w ? aim(s, c, w, rnd) : null;
  if (!w || !target) return finishShopping(s, c, rnd, before);
  const f = s.furniture[target.f];
  const [x, z, a] = spotFor(f, target.i);
  c.target = target;
  c.step = 'cherche';
  w.seen = false;
  walkTo(s, c, x + between(-0.12, 0.12, rnd), z + between(-0.06, 0.06, rnd), a, speedOf(c), 0, before);
}

/** Courses finies : la caisse, la sortie… ou la fuite. */
function finishShopping(s: GameState, c: Customer, rnd: Rnd, before: number[] = []) {
  c.target = null;
  if (c.thief && c.bag.length) {
    c.step = 'fuit';
    c.say = { t: pickOne(['Heu… je reviens !', 'Tralala…', 'Rien trouvé, hein !'], rnd), at: s.env.clock, k: 'pense' };
    return walkOut(s, c, rnd, 1.55);
  }
  if (c.bag.length || c.ask) return joinQueue(s, c, rnd, before);
  leave(s, c, rnd, before);
}

function walkOut(s: GameState, c: Customer, rnd: Rnd, boost = 1, before: number[] = []) {
  const side = rnd() < 0.5 ? -13 : shopWidth(s.eco.size) + 11;
  const away = [...DOOR_OUT, DOOR.x + Math.sign(side - DOOR.x) * 0.6, WALK_Z + between(-0.4, 0.4, rnd), side, WALK_Z + between(-0.4, 0.4, rnd)];
  walkTo(s, c, ...DOOR_IN, 0, speedOf(c) * boost, 0, before, away);
}
export function leave(s: GameState, c: Customer, rnd: Rnd, before: number[] = []) {
  c.step = 'part';
  c.target = null;
  walkOut(s, c, rnd, 1, before);
}

/* ---- Arrivée ------------------------------------------------------------ */

export function spawnCustomer(s: GameState, rnd: Rnd, forced?: CustomerType): Customer {
  const type = forced ?? pickType(s, rnd);
  const profile = PROFILES[type];
  const now = today(s);
  const age = intBetween(profile.ages[0], profile.ages[1], rnd);
  // Né un jour au hasard, pour avoir exactement cet âge aujourd'hui.
  const birthday = dateOf(now.iso, -intBetween(0, 363, rnd));
  const birth = `${birthday.y - age}-${birthday.md === '02-29' ? '02-28' : birthday.md}`;
  const { wishes, counter } = wishList(s, type, rnd);
  const side = rnd() < 0.5 ? -13 : shopWidth(s.eco.size) + 11;
  const c: Customer = {
    id: newId(s, 'p'), name: `${pickOne(FIRST_NAMES, rnd)} ${pickOne(LAST_NAMES, rnd)}`, type, birth, look: CUSTOMER_TYPES.indexOf(type) * LOOKS_PER_TYPE + intBetween(0, LOOKS_PER_TYPE - 1, rnd),
    step: 'cherche', wishes, bag: [], target: null, ask: counter ? { k: 'produit', p: counter } : null, mood: Math.round(72 + charm(s) * 0.5 + skill(s, 'accueil') + squareSum(s, 'mood')), next: 0, queued: 0,
    thief: level(s) >= 4 && type !== 'senior' && rnd() < 0.045 * (1 - skill(s, 'lynx')), shooed: false, say: null, gripe: null, x: side, z: WALK_Z, a: 0, move: null,
  };
  if (!c.thief && !c.ask && s.eco.licences.includes('colis') && rnd() < 0.24) {
    const parcel = Object.values(s.parcels).find((p) => !p.for && p.at.k === 'etagere');
    if (parcel) {
      parcel.for = c.id;
      c.ask = { k: 'colis', n: parcel.n };
      if (rnd() < 0.55) c.wishes = [];
    }
  }
  s.customers[c.id] = c;
  s.stats.visitors++;
  const street = [side, WALK_Z + between(-0.4, 0.4, rnd), DOOR.x + Math.sign(side - DOOR.x) * 0.7, WALK_Z + between(-0.3, 0.3, rnd), ...DOOR_OUT, ...DOOR_IN];
  goToWish(s, c, rnd, street);
  return c;
}

/* ---- En rayon ----------------------------------------------------------- */

const READABLE = ['magazines', 'bd', 'quotidiens'];

function missing(s: GameState, c: Customer, w: Wish, rnd: Rnd) {
  s.stats.missing[w.p] = (s.stats.missing[w.p] ?? 0) + 1;
  speak(s, c, 'missing', rnd, { p: product(w.p).name }, 'fache');
  c.mood -= 11;
  c.gripe = { k: 'missing', p: w.p };
}

/** Le client est devant le rayon : il prend, il râle ou il lit. */
function serveHimself(s: GameState, c: Customer, rnd: Rnd) {
  const w = c.wishes[0];
  const f = c.target && s.furniture[c.target.f];
  if (!w || !f) return goToWish(s, c, rnd);
  const p = product(w.p);
  const slot = f.s.find((x) => x.p === w.p && x.n > 0);
  if (!slot) {
    const elsewhere = Object.values(s.furniture).some((o) => o.id !== f.id && o.s.some((x) => x.p === w.p && x.n > 0));
    if (elsewhere) return goToWish(s, c, rnd);
    const swap = ['quotidiens', 'boissons', 'magazines', 'bonbons'].includes(p.licence) && rnd() < 0.5
      ? Object.values(s.furniture).flatMap((o) => o.s.flatMap((x) => (x.p && x.n > 0 && product(x.p).licence === p.licence && !c.wishes.some((o2) => o2.p === x.p) ? [x.p] : []))) : [];
    missing(s, c, w, rnd);
    c.wishes.shift();
    if (swap.length) { c.wishes.unshift({ p: pickOne(swap, rnd), n: 1 }); c.mood += 6; }
    c.next = s.env.clock + 1.4;
    c.step = 'regarde';
    return;
  }
  if (!c.shooed && !c.thief && READABLE.includes(p.licence) && c.type !== 'navetteur' && rnd() < (p.licence === 'quotidiens' ? 0.02 : 0.13)) {
    c.step = 'lit';
    c.next = s.env.clock + between(28, 55, rnd);
    return speak(s, c, 'reading', rnd, {}, 'pense');
  }
  const price = priceOf(s, w.p);
  const limit = p.price * (1 + PROFILES[c.type].tolerance + skill(s, 'marge') + between(-0.1, 0.12, rnd) + (s.eco.rep - 50) / 500);
  if (!p.fixed && price > limit) {
    speak(s, c, 'pricey', rnd, { x: euros(price) }, 'fache');
    c.mood -= 8;
    c.gripe = { k: 'pricey', p: w.p };
  } else {
    const n = Math.min(w.n, slot.n);
    slot.n -= n;
    for (let i = 0; i < n; i++) c.bag.push(w.p);
    c.mood += 2;
    if (!p.fixed && price < p.price * 0.85 && rnd() < 0.5) speak(s, c, 'bargain', rnd, {}, 'content');
    // Bel étalage : devant un meuble bien garni, on prend facilement un article de plus.
    const near = f.s.filter((x) => x.p && x.n > 0 && !c.bag.includes(x.p) && !c.wishes.some((o) => o.p === x.p));
    const fill = f.s.reduce((k, x, i) => k + (x.p ? x.n / capacity(x.p, f.t, i) : 0), 0) / f.s.length;
    if (near.length && c.wishes.length === 1 && c.bag.length < 6 && rnd() < skill(s, 'etalage') * fill + (hasStaff(s, 'etalagiste') ? 0.08 : 0)) c.wishes.push({ p: pickOne(near, rnd).p!, n: 1 });
  }
  c.wishes.shift();
  c.next = s.env.clock + 0.9;
  c.step = 'regarde';
}

/* ---- File et caisse ----------------------------------------------------- */

const spotsCache = new Map<string, { key: string; spots: [number, number, number][] }>();
/** Places dans la file : le long du chemin entre la caisse et la porte. */
export function queueSpots(s: GameState, tillId: string): [number, number, number][] {
  const grid = gridOf(s);
  const known = spotsCache.get(tillId);
  if (known?.key === grid.key) return known.spots;
  const [cx, cz, ca] = tillSpots(s.furniture[tillId]).customer;
  const path = findPath(grid, cx, cz, ...DOOR_IN, 0) ?? [cx, cz, ...DOOR_IN];
  const spots: [number, number, number][] = [[cx, cz, ca]];
  let need = QUEUE_STEP;
  for (let i = 2; i < path.length; i += 2) {
    const [ax, az, bx, bz] = [path[i - 2], path[i - 1], path[i], path[i + 1]];
    const len = Math.hypot(bx - ax, bz - az);
    let at = need;
    for (; at <= len && len > 0; at += QUEUE_STEP) spots.push([ax + ((bx - ax) * at) / len, az + ((bz - az) * at) / len, Math.atan2(ax - bx, az - bz)]);
    need = at - len;
  }
  // File trop longue : elle continue sur le trottoir.
  for (let i = 0; i < 8; i++) spots.push([DOOR.x + 0.9 + i * QUEUE_STEP, DEPTH + 1.1, angleOf(3)]);
  spotsCache.set(tillId, { key: grid.key, spots });
  return spots;
}

function joinQueue(s: GameState, c: Customer, rnd: Rnd, before: number[] = []) {
  const tills = Object.values(s.tills);
  if (!tills.length) return leave(s, c, rnd, before);
  // Il lui faut quelque chose de l'armoire : il va à la caisse qui l'a sous la main.
  const ask = c.ask?.k === 'produit' ? c.ask.p : null;
  const near = ask ? tills.filter((t) => behindCounter(s, t.id)[ask] > 0) : [];
  const till = (near.length ? near : tills).reduce((a, b) => (b.queue.length + (b.c ? 1 : 0) < a.queue.length + (a.c ? 1 : 0) ? b : a));
  c.step = 'file';
  c.queued = s.env.clock;
  till.queue.push(c.id);
  // Achat d'impulsion : une colonne près de la caisse fait craquer dans la file.
  const counter = s.furniture[till.id];
  const column = Object.values(s.furniture).find((f) => f.t === 'colonne' && Math.hypot(f.x - counter.x, f.z - counter.z) < IMPULSE_REACH && f.s.some((x) => x.n > 0));
  if (column && !c.thief && rnd() < 0.38 + skill(s, 'impulsion')) {
    const slot = pickOne(column.s.filter((x) => x.p && x.n > 0), rnd);
    const p = product(slot.p!);
    if (p.price <= 800 && priceOf(s, p.id) <= p.price * 1.35) { slot.n--; c.bag.push(p.id); }
  }
  const spots = queueSpots(s, till.id);
  const [x, z, a] = spots[Math.min(spots.length - 1, till.queue.length - 1 + (till.c ? 1 : 0))];
  walkTo(s, c, x, z, a, speedOf(c), 0, before);
}

export function quitQueue(s: GameState, c: Customer) {
  for (const t of Object.values(s.tills)) t.queue = t.queue.filter((id) => id !== c.id);
}

/** Client perdu : il repose tout et s'en va fâché. */
export function giveUp(s: GameState, c: Customer, rnd: Rnd) {
  quitQueue(s, c);
  for (const t of Object.values(s.tills)) if (t.c === c.id) resetTill(t);
  c.bag.forEach((p) => restock(s, p));
  c.bag = [];
  releaseParcel(s, c);
  c.mood = Math.min(c.mood, 20);
  s.stats.lost++;
  speak(s, c, 'leaving', rnd, {}, 'fache');
  review(s, c, 'left', rnd);
  leave(s, c, rnd);
}
export const resetTill = (t: Till) => Object.assign(t, { c: null, step: 'vide', items: [], ask: null, card: false, pay: null, due: 0, given: 0 } satisfies Partial<Till>);
export function releaseParcel(s: GameState, c: Customer) {
  for (const p of Object.values(s.parcels)) if (p.for === c.id) p.for = null;
}

/** Avis en ligne et réputation, quand le client s'en va. */
export function review(s: GameState, c: Customer, key: ReviewKey, rnd: Rnd) {
  const mood = Math.max(0, Math.min(100, c.mood));
  s.eco.rep = Math.max(0, Math.min(100, s.eco.rep + (mood - s.eco.rep) * (0.33 / (18 + 5 * level(s)))));
  if (rankOf(s, 'legende')) s.eco.rep = Math.max(s.eco.rep, skill(s, 'legende'));
  const stars = Math.min(REVIEW_STARS[key] ?? 5, mood >= 84 ? 5 : mood >= 66 ? 4 : mood >= 48 ? 3 : mood >= 28 ? 2 : 1);
  if (rnd() > (stars === 1 || stars === 5 ? 0.4 : 0.22)) return;
  const text = pickOne(REVIEWS[key] as string[], rnd).replace('{p}', c.gripe?.p ? product(c.gripe.p).name : 'mon journal');
  s.reviews.unshift({ id: c.id, name: c.name, stars, text, day: s.env.day });
  s.reviews.length = Math.min(s.reviews.length, 24);
}

/** Rappelé à l'ordre pendant qu'il lisait. */
export function shoo(s: GameState, c: Customer, rnd: Rnd) {
  c.shooed = true;
  s.stats.shooed++;
  if (rnd() < 0.62) {
    speak(s, c, 'shooBuy', rnd);
    c.step = 'regarde';
    c.next = s.env.clock + 1;
  } else {
    speak(s, c, 'shooLeave', rnd, {}, 'fache');
    c.mood -= 6;
    c.wishes = [];
    finishShopping(s, c, rnd);
  }
}

/* ---- À chaque instant --------------------------------------------------- */

export function updateCustomer(s: GameState, c: Customer, rnd: Rnd) {
  const { clock } = s.env;
  const arrived = !c.move || clock >= arrival(c.move);
  if (arrived) c.move = null;
  switch (c.step) {
    case 'cherche':
      if (!arrived) return;
      if (!c.bag.length && !c.say && rnd() < 0.7) greet(s, c, rnd);
      if (c.wishes[0]) c.wishes[0].seen = true;
      c.step = 'regarde';
      c.next = clock + between(0.7, 1.9, rnd);
      return;
    case 'regarde':
      if (clock < c.next) return;
      if (!c.wishes.length) return finishShopping(s, c, rnd);
      // Le souhait suivant est peut-être ailleurs : on ne se déplace qu'une fois par souhait.
      return c.wishes[0].seen ? serveHimself(s, c, rnd) : goToWish(s, c, rnd);
    case 'lit':
      if (clock < c.next) return;
      if (rnd() < 0.45) { c.shooed = true; c.step = 'regarde'; c.next = clock; } else { c.wishes = []; finishShopping(s, c, rnd); }
      return;
    case 'file': {
      const till = Object.values(s.tills).find((t) => t.queue.includes(c.id));
      if (!till) return joinQueue(s, c, rnd);
      const waited = clock - c.queued;
      const patience = PROFILES[c.type].patience * (0.7 + c.mood / 180) * (1 + skill(s, 'sourire') + squareSum(s, 'patience'));
      if (waited > patience) return giveUp(s, c, rnd);
      if (waited > patience * 0.6 && c.gripe?.k !== 'slow') {
        c.gripe = { k: 'slow' };
        c.mood -= 10;
        speak(s, c, 'waiting', rnd, {}, 'fache');
      }
      const rank = till.queue.indexOf(c.id) + (till.c ? 1 : 0);
      const spots = queueSpots(s, till.id);
      const [x, z, a] = spots[Math.min(rank, spots.length - 1)];
      if (Math.hypot(c.x - x, c.z - z) > 0.08) return walkTo(s, c, x, z, a, speedOf(c));
      return;
    }
    case 'part':
    case 'fuit':
      if (c.step === 'fuit' && poseAt(c, clock).z > DEPTH + 1.6 && c.bag.length) {
        const value = c.bag.reduce((n, p) => n + product(p).cost, 0);
        s.stats.stolen += value;
        emit(s, 'vol', { t: `${c.name.split(' ')[0]} a filé sans payer : ${euros(c.bag.reduce((n, p) => n + priceOf(s, p), 0))} de marchandise !`, v: value });
        c.bag = [];
        c.step = 'part';
      }
      if (arrived) { releaseParcel(s, c); delete s.customers[c.id]; }
  }
}

/** Rend les articles d'un voleur ou d'un client au magasin. */
export function confiscate(s: GameState, c: Customer) {
  c.bag.forEach((p) => restock(s, p));
  c.bag = [];
}

export const customerAge = (s: GameState, c: Customer) => ageOn(c.birth, today(s).iso);
/** Reste-t-il de la place pour cet article dans le meuble visé ? (utilisé par les tests) */
export const roomFor = (s: GameState, f: string, i: number) => {
  const furniture = s.furniture[f];
  const slot = furniture.s[i];
  return slot.p ? capacity(slot.p, furniture.t, i) - slot.n : 0;
};
