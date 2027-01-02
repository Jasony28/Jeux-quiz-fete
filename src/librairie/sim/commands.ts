/** Actions des joueurs. Sans hasard : l'hôte et les invités obtiennent le même résultat. */
import { type FurnitureDef, type FurnitureId, PARCEL_SPOTS, RACK_SPOTS, furnitureDef } from '../data/furniture';
import { DECORS, decorKey } from '../data/decor';
import { POINT_CASH, UNLEARN_PRICE, findSkill } from '../data/skills';
import { BOOKS, findProject } from '../data/square';
import { DELIVERY_FEE, DELIVERY_SECONDS, EXTENSIONS, FREE_DELIVERY_FROM, LOAN, STAFF_ROLES } from '../data/progression';
import { type LicenceId, findProduct, licence, product } from '../data/products';
import { catchThief, give, handParcel, payCard, payChange, refuse, scan } from './checkout';
import { shoo } from './customers';
import { closeShop, endDay, nextDay, openShop, orderRate, rentOf, shelve } from './day';
import { euros, shortEuros } from './money';
import { blockedBy } from './nav';
import { seeded } from './rng';
import { SIDEWALK, backZone, capacity, doorways, footprint, inside, overlaps, rect, shopZone, streetBlocks, wallsOf } from './space';
import { boxAt, emit, hasLicence, heldBox, level, makeFurniture, newId, onlinePlayers, playerStats, priceOf, slotRefusal, stackHeight } from './state';
import { dismiss, hireCost, hireStaff, staffMax, topped } from './staff';
import { loadBike } from './requests';
import { learnError, pointsLeft, pointsSpent, rankOf, skill, treeDone } from './skills';
import { SPOTS, built, fundText, markVisit, paidFor, projectLock, visitGift, visited } from './square';
import { highFive, jobOf, makeSign, notReady, passTo, takeJob } from './team';
import { type Box, type Cents, type Command, type Furniture, type GameState, OK, type Quarter, type Result, no } from './types';

export const FRIES_PRICE = 350;
export const FRIES_SECONDS = 90;
/** Fernand fait un prix aux amis, et remplit mieux le cornet. */
export const friesPrice = (s: GameState) => skill(s, 'fernand', FRIES_PRICE);
export const friesSeconds = (s: GameState) => FRIES_SECONDS + 45 * rankOf(s, 'fernand');

const poor = (s: GameState, cost: Cents) => (s.eco.money < cost ? no(`Il manque ${euros(cost - s.eco.money)} en caisse.`) : null);

/** Pourquoi ce meuble ne peut pas aller là ? `null` si c'est bon. */
export function placementError(s: GameState, t: FurnitureId, x: number, z: number, r: Quarter, ignore?: string): string | null {
  const def = furnitureDef(t);
  const mine = footprint({ t, x, z, r });
  const inShop = inside(mine, shopZone(s.eco.size));
  const inBack = inside(mine, backZone);
  if (!inShop && !(inBack && (def.kind === 'rack' || def.kind === 'colis' || def.kind === 'deco'))) return inBack ? 'Les clients ne vont pas dans la réserve.' : 'Il faut le placer à l’intérieur.';
  const others = Object.values(s.furniture).filter((f) => f.id !== ignore);
  for (const f of others) {
    if (def.flat !== furnitureDef(f.t).flat) continue;
    if (overlaps(mine, footprint(f), 0.01)) return `Ça touche « ${furnitureDef(f.t).name} ».`;
  }
  if (def.flat) return null;
  if (doorways.some((d) => overlaps(mine, d, 0.01))) return 'Il faut laisser la porte libre.';
  for (const b of Object.values(s.boxes)) if (b.at.k === 'sol' && overlaps(mine, rect(b.at.x, b.at.z, 0.4, 0.3))) return 'Un carton gêne.';
  const next: Furniture = { id: ignore ?? '?', t, x, z, r, s: [] };
  const stuck = blockedBy(s.eco.size, [...others, next]);
  if (stuck) return stuck.id === next.id ? 'On ne pourrait plus y accéder.' : `Ça bloque l’accès à « ${furnitureDef(stuck.t).name} ».`;
  return null;
}

/** Un joueur peut-il poser un carton ici ? */
export function dropError(s: GameState, x: number, z: number): string | null {
  const mine = rect(x, z, 0.42, 0.34);
  const street = { ...SIDEWALK, x0: -11, x1: shopZone(s.eco.size).x1 + 8 };
  if (!inside(mine, shopZone(s.eco.size)) && !inside(mine, backZone) && !inside(mine, street)) return 'Pas de place ici.';
  if (wallsOf(s.eco.size).some((b) => overlaps(mine, b)) || streetBlocks(s.eco.size).some((b) => overlaps(mine, b))) return 'Pas de place ici.';
  if (Object.values(s.furniture).some((f) => !furnitureDef(f.t).flat && overlaps(mine, footprint(f), 0.02))) return 'Pas de place ici.';
  return null;
}

/** Prix d'une commande. `full` : sans les remises. */
export const orderCost = (s: GameState, lines: [p: string, boxes: number][]) => {
  const full = lines.reduce((n, [p, k]) => n + product(p).cost * product(p).box * k, 0);
  const goods = Math.round(full * orderRate(s));
  const fee = full >= freeFrom(s) || !full ? 0 : DELIVERY_FEE;
  return { full, goods, fee, total: goods + fee };
};
/** Montant à partir duquel la livraison est offerte. */
export const freeFrom = (s: GameState) => skill(s, 'port', FREE_DELIVERY_FROM);
export const deliverySeconds = (s: GameState) => skill(s, 'camionnette', DELIVERY_SECONDS);
/** Cartons du même article qu'on peut porter à la fois. */
export const armful = (s: GameState, pid?: string) => skill(s, 'bras', 1) + (jobOf(s, pid) === 'livraison' ? 1 : 0);

export const resale = (def: FurnitureDef) => Math.round(def.price / 200) * 100;

function spend(s: GameState, cost: Cents, kind: 'bought' | 'invest') {
  s.eco.money -= cost;
  s.stats[kind] += cost;
}

/** Un emballage vide part au recyclage. */
function binned(s: GameState, pid: string, box: Box) {
  const count = box.c ?? 1;
  const refund = count * skill(s, 'tri');
  delete s.boxes[box.id];
  s.players[pid].hold = null;
  s.stats.recycled += count;
  s.eco.xp += count;
  s.eco.money += refund;
  s.stats.other += refund;
  playerStats(s, pid).recycled += count;
  emit(s, 'recycle', { by: pid, ...(refund ? { v: refund } : {}) });
}

export function apply(s: GameState, pid: string, cmd: Command): Result {
  const me = s.players[pid];
  if (!me) return no('Joueur inconnu.');
  const box = heldBox(s, pid);
  const till = me.till ? s.tills[me.till] : null;
  const handsFull = () => (me.hold ? no('Tu as déjà les mains pleines.') : null);

  switch (cmd.k) {
    /* ---- Cartons ---- */
    case 'take': {
      const b = s.boxes[cmd.box];
      if (!b) return no('Ce carton n’est plus là.');
      if (b.at.k === 'main') return no(`${s.players[b.at.by]?.name ?? s.staff[b.at.by]?.name ?? 'Quelqu’un'} l’a déjà pris.`);
      if (topped(s, b)) return no('Prends d’abord celui du dessus.');
      const full = handsFull();
      if (full) return full;
      b.at = { k: 'main', by: pid };
      me.hold = { k: 'box', id: b.id };
      emit(s, 'prend', { by: pid });
      return OK;
    }
    case 'unrack': {
      const b = boxAt(s, cmd.f, cmd.i);
      return b ? apply(s, pid, { k: 'take', box: b.id }) : no('Il n’y a pas de carton ici.');
    }
    case 'drop': {
      if (!box) return no('Tu ne portes pas de carton.');
      const [x, z] = [Math.round(cmd.x * 100) / 100, Math.round(cmd.z * 100) / 100];
      const why = dropError(s, x, z);
      if (why) return no(why);
      const y = stackHeight(s, x, z, box.id);
      if (y === null) return no('La pile est trop haute.');
      box.at = { k: 'sol', x, y, z, r: cmd.r };
      me.hold = null;
      emit(s, 'lache', { by: pid, x, z });
      return OK;
    }
    case 'rack': {
      const f = s.furniture[cmd.f];
      if (!box) return no('Tu ne portes pas de carton.');
      if (f?.t !== 'rack' || !RACK_SPOTS[cmd.i]) return no('Ce n’est pas un rayonnage.');
      if (boxAt(s, f.id, cmd.i)) return no('La place est prise.');
      if (!box.n) return no('Carton vide : direction la bulle à papier.');
      box.at = { k: 'rack', f: f.id, i: cmd.i };
      me.hold = null;
      emit(s, 'lache', { by: pid, x: f.x, z: f.z });
      return OK;
    }
    case 'trash': {
      if (!box) return no('La bulle à papier, c’est pour les cartons vides.');
      if (box.n) return no(`Il reste ${box.n} article${box.n > 1 ? 's' : ''} dedans !`);
      binned(s, pid, box);
      return OK;
    }
    case 'merge': {
      const b = s.boxes[cmd.box];
      if (!box || !b) return no('Ce carton n’est plus là.');
      if (armful(s, pid) < 2) return no('Il faut la compétence « Bras costauds ».');
      if (b.at.k === 'main') return no('Quelqu’un l’a déjà pris.');
      if (b.p !== box.p) return no('Ce n’est pas le même article.');
      if (topped(s, b)) return no('Prends d’abord celui du dessus.');
      const count = (box.c ?? 1) + (b.c ?? 1);
      if (count > armful(s, pid)) return no(`Pas plus de ${armful(s, pid)} cartons à la fois.`);
      box.n += b.n;
      box.c = count;
      delete s.boxes[b.id];
      emit(s, 'prend', { by: pid });
      return OK;
    }

    /* ---- Rayons ---- */
    case 'put': {
      const f = s.furniture[cmd.f];
      if (!box) return no('Prends d’abord un carton.');
      if (!box.n) return no('Le carton est vide : jette-le dans la bulle à papier.');
      if (!f) return no('Ce meuble n’existe plus.');
      const why = slotRefusal(f, cmd.i, box.p);
      if (why) return no(why);
      f.s[cmd.i].p = box.p;
      f.s[cmd.i].n++;
      box.n--;
      playerStats(s, pid).put++;
      emit(s, 'pose', { by: pid, x: f.x, z: f.z });
      // Carton plume : l'emballage vide part tout seul.
      if (!box.n && rankOf(s, 'plume')) binned(s, pid, box);
      return OK;
    }
    case 'get': {
      const f = s.furniture[cmd.f];
      const slot = f?.s[cmd.i];
      if (!slot?.p || !slot.n) return no('Il n’y a rien à reprendre ici.');
      if (!box) return no('Il te faut un carton pour reprendre des articles.');
      if (box.n && box.p !== slot.p) return no('Ce carton contient autre chose.');
      if (box.n >= product(slot.p).box * 2) return no('Le carton est plein.');
      box.p = slot.p;
      box.n++;
      slot.n--;
      emit(s, 'prend', { by: pid });
      return OK;
    }
    case 'unlabel': {
      const slot = s.furniture[cmd.f]?.s[cmd.i];
      if (!slot?.p) return no('Pas d’étiquette ici.');
      if (slot.n) return no('Vide d’abord l’emplacement.');
      slot.p = null;
      return OK;
    }

    /* ---- Journée ---- */
    case 'open': return openShop(s);
    case 'close': return closeShop(s);
    case 'endDay': return endDay(s);
    case 'nextDay':
      if (s.env.phase !== 'bilan') return nextDay(s);
      me.ready = s.env.day;
      return cmd.now || !notReady(s).length ? nextDay(s) : OK;

    /* ---- Gestion ---- */
    case 'price': {
      const p = findProduct(cmd.p);
      if (!p) return no('Produit inconnu.');
      if (p.fixed) return no('Prix imposé : tu ne peux pas le changer.');
      if (!Number.isFinite(cmd.v)) return no('Prix invalide.');
      s.prices[p.id] = Math.max(5, Math.min(p.price * 4, Math.round(cmd.v)));
      return OK;
    }
    case 'order': {
      const lines = cmd.lines.filter(([p, n]) => findProduct(p) && n > 0).map(([p, n]) => [p, Math.min(20, Math.floor(n))] as [string, number]);
      if (!lines.length) return no('Ton panier est vide.');
      for (const [p] of lines) {
        if (!hasLicence(s, product(p).licence)) return no(`Il faut la licence « ${licence(product(p).licence).name} ».`);
        if (product(p).daily) return no('Ça se règle dans l’onglet « Chaque matin ».');
      }
      const { total } = orderCost(s, lines);
      const wait = deliverySeconds(s);
      const broke = poor(s, total);
      if (broke) return broke;
      spend(s, total, 'bought');
      const id = newId(s, 'o');
      s.orders[id] = { id, lines, at: s.env.clock + wait, cost: total };
      emit(s, 'achat', { by: pid, v: total, t: `Commande passée par ${me.name} : livraison dans ${wait} s.` });
      return OK;
    }
    case 'sub': {
      const p = findProduct(cmd.p);
      if (!p?.daily || !hasLicence(s, p.licence)) return no('Ce titre n’est pas disponible.');
      s.subs[p.id] = Math.max(0, Math.min(60, Math.round(cmd.n)));
      return OK;
    }
    case 'licence': {
      const l = licence(cmd.id);
      if (!l) return no('Licence inconnue.');
      if (hasLicence(s, l.id)) return no('Tu as déjà cette licence.');
      if (level(s) < l.level) return no(`Il faut être au niveau ${l.level}.`);
      const broke = poor(s, l.price);
      if (broke) return broke;
      spend(s, l.price, 'invest');
      s.eco.licences.push(l.id);
      if (l.id === 'monde') for (const p of ['sous', 'nieuwtje', 'drizzle']) s.subs[p] = 5;
      if (l.id === 'pains') for (const p of ['pistoletfromage', 'pistoletamericain', 'couque']) s.subs[p] = product(p).box;
      emit(s, 'bravo', { by: pid, t: `Licence « ${l.name} » débloquée !${l.needs ? ` Il te faudra ${l.needs}.` : ''}` });
      return OK;
    }
    case 'extend': {
      const e = EXTENSIONS[s.eco.size + 1];
      if (!e) return no('Le magasin est déjà au maximum.');
      if (level(s) < e.level) return no(`Il faut être au niveau ${e.level}.`);
      const broke = poor(s, e.price);
      if (broke) return broke;
      spend(s, e.price, 'invest');
      s.eco.size++;
      emit(s, 'bravo', { by: pid, t: `Le magasin s’agrandit : ${e.name} ! Loyer : ${shortEuros(rentOf(s))} par jour.` });
      return OK;
    }
    case 'hire': {
      const role = STAFF_ROLES[cmd.role];
      if (!role) return no('Ce poste n’existe pas.');
      if (level(s) < role.level) return no(`Il faut être au niveau ${role.level}.`);
      if (Object.values(s.staff).filter((x) => x.role === cmd.role).length >= staffMax(s, cmd.role)) return no('Tu en as déjà assez.');
      const cost = hireCost(s, cmd.role);
      const broke = poor(s, cost);
      if (broke) return broke;
      spend(s, cost, 'invest');
      const st = hireStaff(s, cmd.role, seeded(`${s.shop.seed}:embauche:${s.seq.id}`));
      emit(s, 'bravo', { by: pid, t: `${st.name} rejoint l’équipe (${role.name.toLowerCase()}).` });
      return OK;
    }
    case 'fire': {
      const st = s.staff[cmd.id];
      if (!st) return no('Cette personne ne travaille plus ici.');
      dismiss(s, st);
      delete s.staff[cmd.id];
      emit(s, 'info', { by: pid, t: `${st.name} a rendu son tablier.` });
      return OK;
    }
    case 'loan': {
      if (s.eco.loan > 0) return no(`Crédit en cours : encore ${s.eco.loan} jours.`);
      if (level(s) < LOAN.level) return no(`La banque prête à partir du niveau ${LOAN.level}.`);
      s.eco.loan = LOAN.days;
      s.eco.money += LOAN.amount;
      emit(s, 'bravo', { by: pid, t: `Crédit accordé : ${shortEuros(LOAN.amount)} en caisse, ${shortEuros(LOAN.daily)} par jour pendant ${LOAN.days} jours.` });
      return OK;
    }

    /* ---- Meubles ---- */
    case 'build': {
      const def = furnitureDef(cmd.t);
      if (!def) return no('Meuble inconnu.');
      if (level(s) < def.level) return no(`Il faut être au niveau ${def.level}.`);
      if (def.unique && Object.values(s.furniture).some((f) => f.t === def.id)) return no('Un seul suffit !');
      const why = poor(s, def.price) ?? ((e) => (e ? no(e) : null))(placementError(s, cmd.t, cmd.x, cmd.z, cmd.r));
      if (why) return why;
      spend(s, def.price, 'invest');
      makeFurniture(s, cmd.t, cmd.x, cmd.z, cmd.r);
      emit(s, 'meuble', { by: pid, x: cmd.x, z: cmd.z, v: def.price });
      return OK;
    }
    case 'move': {
      const f = s.furniture[cmd.f];
      if (!f) return no('Ce meuble n’existe plus.');
      const t = s.tills[f.id];
      if (t && (t.c || (t.by && t.by !== pid) || t.queue.length)) return no('La caisse est occupée.');
      const why = placementError(s, f.t, cmd.x, cmd.z, cmd.r, f.id);
      if (why) return no(why);
      Object.assign(f, { x: cmd.x, z: cmd.z, r: cmd.r });
      emit(s, 'meuble', { by: pid, x: cmd.x, z: cmd.z });
      return OK;
    }
    case 'sell': {
      const f = s.furniture[cmd.f];
      if (!f) return no('Ce meuble n’existe plus.');
      const def = furnitureDef(f.t);
      if (f.s.some((x) => x.n > 0)) return no('Vide-le avant de le vendre.');
      if (Object.values(s.boxes).some((b) => b.at.k === 'rack' && b.at.f === f.id) || Object.values(s.parcels).some((p) => p.at.k === 'etagere' && p.at.f === f.id)) return no('Il reste des choses dessus.');
      if (f.t === 'comptoir') {
        const t = s.tills[f.id];
        if (Object.keys(s.tills).length < 2) return no('Sans caisse, pas de librairie !');
        if (t && (t.c || t.by || t.queue.length)) return no('La caisse est occupée.');
        delete s.tills[f.id];
      }
      delete s.furniture[f.id];
      s.eco.money += resale(def);
      s.stats.invest -= resale(def);
      emit(s, 'achat', { by: pid, t: `${def.name} : revendu ${shortEuros(resale(def))}.` });
      return OK;
    }

    /* ---- Caisse ---- */
    case 'till': {
      const t = s.tills[cmd.f];
      if (!t) return no('Cette caisse n’existe plus.');
      const full = handsFull();
      if (full) return full;
      if (t.by && t.by !== pid && s.players[t.by]) return no(`${s.players[t.by].name} tient déjà la caisse.`);
      if (till && till.id !== t.id) till.by = null;
      t.by = pid;
      me.till = t.id;
      return OK;
    }
    case 'leaveTill':
      if (till?.by === pid) till.by = null;
      me.till = null;
      return OK;
    case 'scan': return till ? scan(s, till, cmd.i, pid) : no('Tu n’es pas à la caisse.');
    case 'give': return till ? give(s, till, cmd.p, pid) : no('Tu n’es pas à la caisse.');
    case 'askId':
      if (!till?.c || till.step !== 'demande') return no('Pas besoin de carte d’identité.');
      till.card = true;
      return OK;
    case 'refuse': return till ? refuse(s, till) : no('Tu n’es pas à la caisse.');
    case 'card': return till ? payCard(s, till, cmd.v) : no('Tu n’es pas à la caisse.');
    case 'change': return till ? payChange(s, till, cmd.v) : no('Tu n’es pas à la caisse.');

    /* ---- Colis ---- */
    case 'parcel': {
      const p = s.parcels[cmd.id];
      if (!p) return no('Ce colis n’est plus là.');
      if (p.at.k === 'main') return no('Quelqu’un l’a déjà pris.');
      const full = handsFull();
      if (full) return full;
      p.at = { k: 'main', by: pid };
      me.hold = { k: 'parcel', id: p.id };
      emit(s, 'prend', { by: pid });
      return OK;
    }
    case 'parcelBack':
      if (me.hold?.k !== 'parcel') return no('Tu ne portes pas de colis.');
      if (!shelve(s, me.hold.id)) return no('L’étagère à colis est pleine.');
      me.hold = null;
      emit(s, 'lache', { by: pid });
      return OK;
    case 'giveParcel': {
      const t = s.tills[cmd.f];
      if (me.hold?.k !== 'parcel' || !t) return no('Tu ne portes pas de colis.');
      return handParcel(s, t, me.hold.id, pid);
    }

    /* ---- Clients et vie du quartier ---- */
    case 'shoo': {
      const c = s.customers[cmd.c];
      if (c?.step !== 'lit') return no('Trop tard, la lecture est finie.');
      playerStats(s, pid).shooed++;
      shoo(s, c, seeded(`${s.shop.seed}:${c.id}:lecture`));
      return OK;
    }
    case 'catch': {
      const c = s.customers[cmd.c];
      return c ? catchThief(s, c, pid) : no('Trop tard !');
    }
    case 'fries': {
      const table = cmd.all ? onlinePlayers(s) : [me];
      const price = friesPrice(s) * table.length;
      const broke = poor(s, price);
      if (broke) return broke;
      if (table.every((p) => p.fries > s.env.clock + 20)) return no(table.length > 1 ? 'Toute l’équipe file déjà à toute vitesse !' : 'Tu files déjà à toute vitesse !');
      s.eco.money -= price;
      s.stats.other -= price;
      s.stats.fries += table.length;
      for (const p of table) p.fries = s.env.clock + friesSeconds(s);
      emit(s, 'frites', { by: pid, t: table.length > 1 ? `Tournée générale de ${me.name} : ${friesSeconds(s)} s de super-vitesse pour tout le monde !` : `${me.name} a pris un paquet sauce andalouse : ${friesSeconds(s)} s de super-vitesse !` });
      return OK;
    }
    case 'load': return loadBike(s, pid);

    /* ---- Compétences, vitrine et décor ---- */
    case 'learn': {
      const why = learnError(s, cmd.id);
      if (why) return no(why);
      const x = findSkill(cmd.id)!;
      s.skills[x.id] = rankOf(s, x.id) + 1;
      const rank = x.steps.length > 1 ? ` (rang ${s.skills[x.id]} sur ${x.steps.length})` : '';
      emit(s, 'apprend', { by: pid, t: `${x.name}${rank} : compétence apprise !` });
      return OK;
    }
    case 'unlearn': {
      if (!pointsSpent(s)) return no('Tu n’as encore rien appris.');
      const broke = poor(s, UNLEARN_PRICE);
      if (broke) return broke;
      spend(s, UNLEARN_PRICE, 'invest');
      s.skills = {};
      s.env.promo = null;
      emit(s, 'info', { by: pid, t: 'Compétences remises à zéro : tous les points sont de nouveau disponibles.' });
      return OK;
    }
    case 'cashPoints': {
      const n = pointsLeft(s);
      if (!treeDone(s)) return no('Apprends d’abord tout l’arbre de compétences.');
      if (n < 1) return no('Il ne te reste aucun point.');
      s.eco.cashed += n;
      s.eco.money += n * POINT_CASH;
      s.stats.other += n * POINT_CASH;
      emit(s, 'bravo', { t: `${n > 1 ? `${n} points de compétence échangés` : 'Un point de compétence échangé'} : ${shortEuros(n * POINT_CASH)} de plus en caisse !` });
      return OK;
    }
    case 'promo':
      if (!rankOf(s, 'vitrine')) return no('Il faut la compétence « Vitrine du jour ».');
      if (cmd.id && !hasLicence(s, cmd.id)) return no('Tu n’as pas ce rayon.');
      s.env.promo = cmd.id;
      return OK;
    case 'auto':
      if (!rankOf(s, 'adjoint')) return no('Il faut la compétence « Bras droit ».');
      s.eco.auto = cmd.on;
      return OK;
    case 'decor': {
      const style = DECORS[cmd.part]?.styles.find((x) => x.id === cmd.id);
      if (!style) return no('Décor inconnu.');
      const key = decorKey(cmd.part, style.id);
      if (style.price && !s.decor.owned.includes(key)) {
        if (level(s) < style.level) return no(`Il faut être au niveau ${style.level}.`);
        const broke = poor(s, style.price);
        if (broke) return broke;
        spend(s, style.price, 'invest');
        s.decor.owned.push(key);
      }
      s.decor[cmd.part] = style.id;
      emit(s, 'meuble', { by: pid });
      return OK;
    }
    case 'fund': {
      const x = findProject(cmd.id);
      if (!x) return no('Projet inconnu.');
      const left = x.cost - paidFor(s, x.id);
      if (left <= 0) return no('Ce projet est déjà payé.');
      const lock = projectLock(s, x, level(s));
      if (lock) return no(`${lock}.`);
      const v = Math.min(left, Math.max(0, Math.round(cmd.v)));
      if (!v) return no('Rien à verser.');
      const broke = poor(s, v);
      if (broke) return broke;
      spend(s, v, 'invest');
      const done = v === left;
      s.square[x.id] = { paid: x.cost - left + v, day: done ? s.env.day + 1 : 0 };
      emit(s, done ? 'bravo' : 'achat', { by: pid, v, t: fundText(me.name, x, v, left - v) });
      return OK;
    }
    case 'visit': {
      const x = findProject(cmd.id);
      if (!x?.visit || !built(s, x.id)) return no('Rien à faire ici pour l’instant.');
      if (visited(s, x.id, pid)) return no('Une fois par jour, c’est la règle. Reviens demain.');
      const gift = visitGift(s, x.id, pid)!;
      const broke = gift.cash < 0 ? poor(s, -gift.cash) : null;
      if (broke) return broke;
      markVisit(s, x.id, pid);
      s.eco.money += gift.cash;
      s.stats.other += gift.cash;
      s.eco.xp += gift.xp;
      s.eco.rep = Math.min(100, s.eco.rep + gift.rep);
      if (gift.fresh) s.books.push(gift.book!);
      if (gift.mood) for (const c of Object.values(s.customers)) c.mood = Math.min(100, c.mood + gift.mood);
      const gains = [gift.xp ? `+${gift.xp} XP` : '', gift.rep ? `+${gift.rep} de réputation` : '', gift.fresh ? `${s.books.length} titres sur ${BOOKS.length}` : ''].filter(Boolean).join(', ');
      emit(s, x.id === 'kiosque' ? 'fanfare' : 'visite', { by: pid, t: `${gift.text}${gains ? ` ${gains}.` : ''}`, x: SPOTS[x.id].x, z: SPOTS[x.id].z });
      return OK;
    }
    case 'rename': {
      const name = cmd.name.trim().slice(0, 24);
      if (!name) return no('Il faut un nom.');
      s.shop.name = name;
      return OK;
    }
    case 'skipTuto':
      s.tuto = -1;
      return OK;
    case 'say': {
      const t = cmd.t.trim().slice(0, 90);
      if (!t) return no('Message vide.');
      me.say = { t, at: s.env.clock, k: 'dit' };
      emit(s, 'chat', { by: pid, t });
      return OK;
    }
    case 'sign': return makeSign(s, pid, cmd);
    case 'pass': return passTo(s, pid, cmd.to);
    case 'five': return highFive(s, pid, cmd.to);
    case 'job': return takeJob(s, pid, cmd.id);
  }
}

/** Ce qui change si on achète cette licence : de quoi afficher un conseil. */
export const licenceReady = (s: GameState, id: LicenceId) => !hasLicence(s, id) && level(s) >= licence(id).level && s.eco.money >= licence(id).price;
export { capacity, priceOf, PARCEL_SPOTS };
