/** La caisse : scanner, demandes au comptoir, carte d'identité, bancontact et rendu de monnaie. */
import { PROFILES } from '../data/people';
import { MINOR_FINE, PARCEL_FEE } from '../data/progression';
import { isPaper, product } from '../data/products';
import { happeningOf } from '../data/happenings';
import { confiscate, customerAge, leave, releaseParcel, resetTill, review, speak } from './customers';
import { cashGiven, euros, roundCash } from './money';
import { type Rnd, between, seeded } from './rng';
import { rankOf, skill } from './skills';
import { emit, hasLicence, playerStats, priceOf } from './state';
import { type Cents, type Customer, type GameState, OK, type Result, type Till, no } from './types';

/** Distance maximale entre la caisse et l'armoire de comptoir. */
export const COUNTER_REACH = 4;

/** Hasard propre à un client : le même résultat chez tous les joueurs. */
const luck = (s: GameState, c: Customer, salt: string): Rnd => seeded(`${s.shop.seed}:${c.id}:${salt}`);
const customerOf = (s: GameState, t: Till) => (t.c ? s.customers[t.c] ?? null : null);

/** Articles vendus derrière le comptoir, à portée de cette caisse : produit → quantité. */
export function behindCounter(s: GameState, tillId: string): Record<string, number> {
  const counter = s.furniture[tillId];
  const out: Record<string, number> = {};
  if (!counter) return out;
  for (const f of Object.values(s.furniture))
    if (f.t === 'armoire' && Math.hypot(f.x - counter.x, f.z - counter.z) <= COUNTER_REACH) for (const x of f.s) if (x.p) out[x.p] = (out[x.p] ?? 0) + x.n;
  return out;
}
function takeBehind(s: GameState, tillId: string, p: string): boolean {
  const counter = s.furniture[tillId];
  for (const f of Object.values(s.furniture)) {
    if (f.t !== 'armoire' || Math.hypot(f.x - counter.x, f.z - counter.z) > COUNTER_REACH) continue;
    const slot = f.s.find((x) => x.p === p && x.n > 0);
    if (slot) { slot.n--; return true; }
  }
  return false;
}

export const totalOf = (s: GameState, t: Till): Cents => t.items.reduce((n, i) => n + priceOf(s, i.p), 0);
export const scannedTotal = (s: GameState, t: Till): Cents => t.items.reduce((n, i) => n + (i.s ? priceOf(s, i.p) : 0), 0);

/** Le premier de la file pose ses articles sur le comptoir. */
export function welcome(s: GameState, t: Till, c: Customer) {
  t.queue = t.queue.filter((id) => id !== c.id);
  Object.assign(t, { c: c.id, items: c.bag.map((p) => ({ p, s: false })), ask: c.ask, card: false, pay: null, due: 0, given: 0, since: s.env.clock, next: s.env.clock + 1 } satisfies Partial<Till>);
  c.bag = [];
  c.step = 'caisse';
  t.step = t.items.length ? 'scan' : 'demande';
  if (!t.items.length) announceAsk(s, t, c);
}

function announceAsk(s: GameState, t: Till, c: Customer) {
  const rnd = luck(s, c, 'demande');
  if (t.ask?.k === 'colis') speak(s, c, 'askParcel', rnd, { n: t.ask.n });
  else if (t.ask) speak(s, c, 'ask', rnd, { p: product(t.ask.p).name });
}

/** Passe à l'étape suivante quand l'étape en cours est terminée. */
function advance(s: GameState, t: Till) {
  const c = customerOf(s, t);
  if (!c) return resetTill(t);
  if (t.items.some((i) => !i.s)) { t.step = 'scan'; return; }
  if (t.ask) {
    if (t.step !== 'demande') announceAsk(s, t, c);
    t.step = 'demande';
    return;
  }
  const total = totalOf(s, t);
  if (!total) return finish(s, t, c, 0);
  const rnd = luck(s, c, 'paiement');
  t.step = 'paiement';
  const offline = happeningOf(s.shop.seed, s.shop.start, s.env.day)?.noCards;
  t.pay = offline || rnd() < PROFILES[c.type].cash ? 'liquide' : 'carte';
  t.due = t.pay === 'liquide' ? roundCash(total) : total;
  t.given = t.pay === 'liquide' ? cashGiven(t.due, rnd) : 0;
  speak(s, c, t.pay === 'liquide' ? 'cash' : 'card', rnd, { x: euros(t.given) });
}

/** Vente terminée : argent, points, avis et départ du client. */
function finish(s: GameState, t: Till, c: Customer, extra: Cents) {
  const { stats, eco, env } = s;
  const elapsed = env.clock - t.since;
  let goods = 0;
  for (const { p } of t.items) {
    const it = product(p);
    const price = priceOf(s, p);
    goods += it.cost;
    stats.byLicence[it.licence] = (stats.byLicence[it.licence] ?? 0) + price;
    stats.sold[p] = (stats.sold[p] ?? 0) + 1;
    if (isPaper(it) && env.minute < 600) stats.earlyPapers++;
  }
  stats.sales += t.due;
  stats.goods += goods;
  stats.items += t.items.length;
  stats.served++;
  stats.lossChange += extra;
  eco.money += t.due - extra;
  const fast = elapsed <= skill(s, 'eclair', 15);
  if (fast) { stats.fast++; c.mood += 9; } else if (elapsed > 50) c.mood -= 7;
  c.mood = Math.min(100, c.mood + 8);
  const xp = 4 + t.items.length * 2 + (c.mood >= 84 ? 3 : 0) + (fast && rankOf(s, 'eclair') ? 4 : 0);
  eco.xp += xp;
  const by = t.by && s.players[t.by] ? t.by : undefined;
  if (by) playerStats(s, by).served++;
  if (t.due) emit(s, 'encaisse', { by, v: t.due, x: c.x, z: c.z });
  const rnd = luck(s, c, 'merci');
  speak(s, c, 'thanks', rnd, {}, 'content');
  if (t.due >= 200 && !c.gripe && rnd() < skill(s, 'pourboire')) {
    const tip = Math.max(20, Math.min(500, Math.round((t.due * between(0.04, 0.12, rnd)) / 10) * 10));
    eco.money += tip;
    stats.tips += tip;
    stats.other += tip;
    speak(s, c, 'tip', rnd, {}, 'content');
    emit(s, 'pourboire', { by, v: tip, x: c.x, z: c.z });
  }
  const gripe = c.gripe?.k;
  review(s, c, gripe ?? (c.mood >= 80 ? 'great' : 'good'), rnd);
  releaseParcel(s, c);
  leave(s, c, rnd);
  resetTill(t);
  t.next = env.clock + 0.6;
}

/* ---- Gestes du caissier ------------------------------------------------- */

export function scan(s: GameState, t: Till, i: number, by?: string): Result {
  const item = t.items[i] ?? t.items.find((x) => !x.s);
  if (t.step !== 'scan' || !item || item.s) return no('Rien à scanner.');
  item.s = true;
  // Scan rapide : les suivants passent dans le même geste.
  for (let more = skill(s, 'scan', 1) - 1; more > 0; more--) { const next = t.items.find((x) => !x.s); if (next) next.s = true; }
  emit(s, 'bip', { by });
  if (t.items.every((x) => x.s)) advance(s, t);
  return OK;
}

export function give(s: GameState, t: Till, p: string, by?: string): Result {
  const c = customerOf(s, t);
  if (t.step !== 'demande' || t.ask?.k !== 'produit' || !c) return no('Personne n’a rien demandé au comptoir.');
  if (p !== t.ask.p) { c.mood -= 4; return no(`Ce n’est pas ça : on te demande « ${product(t.ask.p).name} ».`); }
  if (!takeBehind(s, t.id, p)) return no('Il n’y en a plus dans l’armoire.');
  const minor = product(p).adult && customerAge(s, c) < 18;
  if (minor) {
    s.eco.money -= MINOR_FINE;
    s.stats.fines += MINOR_FINE;
    s.eco.rep = Math.max(0, s.eco.rep - 5);
    emit(s, 'alerte', { t: `Vente à un mineur (${customerAge(s, c)} ans) : amende de ${euros(MINOR_FINE)} !` });
  }
  t.items.push({ p, s: true });
  t.ask = null;
  emit(s, 'bip', { by });
  advance(s, t);
  return OK;
}

/** Refuser : mineur, rupture de stock ou colis introuvable. */
export function refuse(s: GameState, t: Till): Result {
  const c = customerOf(s, t);
  if (t.step !== 'demande' || !t.ask || !c) return no('Il n’y a rien à refuser.');
  const rnd = luck(s, c, 'refus');
  if (t.ask.k === 'colis') {
    speak(s, c, 'noParcel', rnd, {}, 'fache');
    c.mood -= 22;
    c.gripe = { k: 'missing' };
    releaseParcel(s, c);
  } else {
    const p = product(t.ask.p);
    const stock = behindCounter(s, t.id)[p.id] ?? 0;
    const age = customerAge(s, c);
    if (p.adult && age < 18) {
      speak(s, c, 'refusedMinor', rnd, {}, 'fache');
      s.eco.xp += 8;
      emit(s, 'bravo', { t: `Bien vu : ${c.name.split(' ')[0]} n’a que ${age} ans.` });
    } else if (stock > 0) {
      speak(s, c, 'refusedAdult', rnd, { a: age }, 'fache');
      c.mood -= 18;
    } else {
      speak(s, c, 'noStock', rnd);
      c.mood -= 8;
      c.gripe = { k: 'missing', p: p.id };
      s.stats.missing[p.id] = (s.stats.missing[p.id] ?? 0) + 1;
    }
  }
  t.ask = null;
  if (t.items.length) { advance(s, t); return OK; }
  // Rien d'autre à payer : il repart.
  review(s, c, c.gripe?.p ? 'missing' : 'good', rnd);
  leave(s, c, rnd);
  resetTill(t);
  return OK;
}

/** Commission par colis remis. */
export const parcelFee = (s: GameState) => PARCEL_FEE + skill(s, 'relais');
/** N'importe quel joueur peut apporter le colis demandé. */
export function handParcel(s: GameState, t: Till, parcelId: string, by: string): Result {
  const parcel = s.parcels[parcelId];
  const c = customerOf(s, t);
  if (!parcel || !c || t.ask?.k !== 'colis') return no('Personne n’attend de colis à cette caisse.');
  if (t.step !== 'demande') return no('Scanne d’abord ses articles.');
  if (parcel.n !== t.ask.n) return no(`Ce n’est pas le bon : il faut le n° ${t.ask.n}.`);
  delete s.parcels[parcelId];
  s.players[by].hold = null;
  const fee = parcelFee(s);
  s.eco.money += fee;
  s.stats.commission += fee;
  s.stats.parcels++;
  s.eco.xp += 6;
  c.mood += 8;
  t.ask = null;
  emit(s, 'encaisse', { by, v: fee });
  if (t.items.length) advance(s, t);
  else finish(s, t, c, 0);
  return OK;
}

export function payCard(s: GameState, t: Till, v: Cents): Result {
  const c = customerOf(s, t);
  if (t.step !== 'paiement' || t.pay !== 'carte' || !c) return no('Pas de paiement par carte en cours.');
  if (v !== t.due) { c.mood -= 3; return no(`Montant incorrect : il faut ${euros(t.due)}.`); }
  finish(s, t, c, 0);
  return OK;
}

export function payChange(s: GameState, t: Till, v: Cents): Result {
  const c = customerOf(s, t);
  if (t.step !== 'paiement' || t.pay !== 'liquide' || !c) return no('Pas de paiement en liquide en cours.');
  const expected = t.given - t.due;
  if (v < expected) {
    speak(s, c, 'short', luck(s, c, `court${v}`), { x: euros(expected - v) }, 'fache');
    c.mood -= 9;
    c.gripe = { k: 'change' };
    return no(`Il manque ${euros(expected - v)}.`);
  }
  const extra = v - expected;
  if (extra) emit(s, 'alerte', { t: `${euros(extra)} rendus en trop ! ${c.name.split(' ')[0]} n’a rien dit…` });
  else s.eco.xp += 2;
  finish(s, t, c, extra);
  return OK;
}

/** Voleur attrapé avant la sortie. */
export function catchThief(s: GameState, c: Customer, by: string): Result {
  const name = s.players[by]?.name ?? s.staff[by]?.name ?? 'un joueur';
  if (c.step !== 'fuit' || !c.bag.length) return no('Ce client n’a rien fait de mal.');
  confiscate(s, c);
  speak(s, c, 'caught', luck(s, c, 'voleur'), {}, 'fache');
  c.step = 'part';
  c.thief = false;
  s.eco.xp += 15;
  s.stats.caught++;
  if (s.players[by]) playerStats(s, by).caught++;
  emit(s, 'attrape', { by, t: `Voleur attrapé par ${name} !` });
  return OK;
}

/** Un employé encaisse tout seul, à son rythme. */
export function autoCheckout(s: GameState, t: Till, speed: number) {
  if (s.env.clock < t.next || !t.c) return;
  const wait = (seconds: number) => { t.next = s.env.clock + seconds / speed; };
  if (t.step === 'scan') { scan(s, t, -1); return wait(1.5); }
  const c = customerOf(s, t);
  if (!c) return resetTill(t);
  if (t.step === 'demande' && t.ask) {
    wait(3.2);
    if (t.ask.k === 'colis') {
      const n = t.ask.n;
      const parcel = Object.values(s.parcels).find((p) => p.n === n && p.at.k === 'etagere');
      if (!parcel || !hasLicence(s, 'colis')) { refuse(s, t); return; }
      delete s.parcels[parcel.id];
      s.eco.money += parcelFee(s);
      s.stats.commission += parcelFee(s);
      s.stats.parcels++;
      t.ask = null;
      if (t.items.length) advance(s, t);
      else finish(s, t, c, 0);
      return;
    }
    const p = product(t.ask.p);
    if ((p.adult && customerAge(s, c) < 18) || !(behindCounter(s, t.id)[p.id] > 0)) refuse(s, t);
    else give(s, t, p.id);
    return;
  }
  if (t.step === 'paiement') {
    if (s.env.clock < t.since + 5 / speed) return wait(1);
    finish(s, t, c, 0);
  }
}
