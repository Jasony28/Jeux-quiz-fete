/** Le rythme des journées : ouverture, fermeture, bilan du soir et livraisons du matin. */
import { city } from '../data/cities';
import { weatherOf } from '../data/calendar';
import { furnitureDef } from '../data/furniture';
import { BASE_POWER, EXTENSIONS, LOAN, MORNING_AT, OPEN_AT, UNSOLD_REFUND } from '../data/progression';
import { isPaper, product } from '../data/products';
import { feastsOn } from '../data/calendar';
import { goalsFor } from './goals';
import { type Demand, demandOf, restockPlan } from './advice';
import { happening } from './demand';
import { shortEuros } from './money';
import { renewRequests } from './requests';
import { rankOf, skill } from './skills';
import { openings } from './square';
import { addToTotals } from './trophies';
import { seeded, intBetween } from './rng';
import { addBox, allSlots, deliver, deliverPapers, emit, emptyStats, hasLicence, newId, parcelFree, rackFree, today } from './state';
import { putDown, wagesOf } from './staff';
import { awards } from './team';
import { type DayReport, type GameState, OK, type Result, no } from './types';
import { inSeason } from '../data/products';

export const rentOf = (s: GameState) => Math.round((city(s.shop.city).rent + EXTENSIONS.slice(0, s.eco.size + 1).reduce((n, e) => n + e.rent, 0)) * (1 - skill(s, 'bail')));
export const powerOf = (s: GameState) => BASE_POWER + Object.values(s.furniture).reduce((n, f) => n + furnitureDef(f.t).power, 0);
export const loanOf = (s: GameState) => (s.eco.loan > 0 ? LOAN.daily : 0);
/** Ce que coûtent les livraisons du matin, seulement ce qui se vend à cette date. */
export const papersCost = (s: GameState, md = today(s).md) => Object.entries(s.subs).reduce((n, [p, k]) => n + (inSeason(product(p), md) ? product(p).cost * k : 0), 0);

export function openShop(s: GameState): Result {
  if (s.env.phase !== 'matin') return no('Le magasin est déjà ouvert.');
  s.env.phase = 'ouvert';
  s.env.minute = OPEN_AT;
  s.env.nextCustomer = s.env.clock + 1.5;
  emit(s, 'ouvre', { t: 'C’est ouvert !' });
  return OK;
}
export function closeShop(s: GameState): Result {
  if (s.env.phase !== 'ouvert') return no('Le magasin est déjà fermé.');
  s.env.phase = 'soir';
  emit(s, 'ferme', { t: 'On ferme ! Sers les derniers clients, puis clôture la journée.' });
  return OK;
}

/** Retire les journaux et le frais du jour, en rayon et en cartons. Renvoie leur valeur d'achat, journaux à part. */
function collectPapers(s: GameState): { papers: number; fresh: number } {
  const value = { papers: 0, fresh: 0 };
  const kind = (p: string) => (isPaper(product(p)) ? 'papers' : 'fresh');
  for (const { slot } of allSlots(s)) {
    if (!slot.p || !product(slot.p).daily) continue;
    value[kind(slot.p)] += product(slot.p).cost * slot.n;
    slot.n = 0;
  }
  for (const b of Object.values(s.boxes)) {
    if (!product(b.p).daily) continue;
    value[kind(b.p)] += product(b.p).cost * b.n;
    for (const p of Object.values(s.players)) if (p.hold?.k === 'box' && p.hold.id === b.id) p.hold = null;
    delete s.boxes[b.id];
  }
  return value;
}

export function endDay(s: GameState): Result {
  if (s.env.phase !== 'soir') return no('La journée n’est pas finie.');
  if (Object.values(s.customers).some((c) => c.step !== 'part' && c.step !== 'fuit')) return no('Il reste des clients dans le magasin.');
  const { stats: st, eco } = s;
  const { papers, fresh } = collectPapers(s);
  const refund = Math.round(papers * skill(s, 'invendus', UNSOLD_REFUND));
  const unsold = papers + fresh - refund;
  const [rent, power, wages, loan] = [rentOf(s), powerOf(s), wagesOf(s), loanOf(s)];
  // Les pièces des machines : distributeur, borne d'arcade, photomaton.
  const coins = Object.values(s.furniture).reduce((n, f) => { const e = furnitureDef(f.t).earn; return n + (e ? e.base + Math.round(st.visitors * e.each) : 0); }, 0);
  st.other += coins;
  eco.money += refund + coins - rent - power - wages - loan;
  st.refund = refund;
  if (eco.loan > 0) eco.loan--;
  for (const e of Object.values(s.staff)) e.days++;
  const net = st.sales + st.commission + st.other - st.goods - unsold - rent - power - wages - loan - st.fines - st.lossChange - st.stolen;
  const sold = Object.entries(st.sold).sort((a, b) => b[1] - a[1]);
  const players = Object.values(st.players).map((p) => ({ name: p.name, score: p.put * 0.2 + p.served * 3 + p.caught * 5 + p.recycled })).sort((a, b) => b.score - a.score);
  const report: DayReport = {
    day: s.env.day, sales: st.sales, goods: st.goods, refund, unsold, other: st.other, commission: st.commission, rent, power, wages, loan, bought: st.bought, invest: st.invest,
    fines: st.fines, lossChange: st.lossChange, stolen: st.stolen, net, money: eco.money, served: st.served, lost: st.lost, full: st.full, visitors: st.visitors, rep: eco.rep, repChange: eco.rep - st.rep0,
    goalsDone: s.goals.filter((g) => g.done).length, best: sold[0]?.[0] ?? null,
    missing: Object.entries(st.missing).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([p]) => p), star: players.length > 1 && players[0].score > 0 ? players[0].name : null, team: awards(s),
  };
  s.report = report;
  s.history.push({ day: s.env.day, sales: st.sales, net, served: st.served, rep: Math.round(eco.rep), money: eco.money });
  if (s.history.length > 40) s.history.shift();
  addToTotals(s, feastsOn(today(s).iso, s.shop.city).some((f) => f.inDays === 0));
  s.customers = {};
  for (const t of Object.values(s.tills)) t.queue = [];
  s.env.phase = 'bilan';
  emit(s, 'jour');
  return OK;
}

export function nextDay(s: GameState): Result {
  if (s.env.phase !== 'bilan') return no('Clôture d’abord la journée.');
  const { env } = s;
  env.day++;
  env.phase = 'matin';
  env.minute = MORNING_AT;
  env.weather = weatherOf(s.shop.seed, s.shop.start, env.day);
  env.rush = 0;
  env.visits = [];
  s.report = null;
  const yesterday = demandOf(s.stats);
  s.stats = emptyStats(s.eco.rep);
  // Une fin de saison vide les étiquettes concernées ; les restes partent à prix coûtant.
  const { md } = today(s);
  for (const { slot } of allSlots(s)) if (slot.p && !inSeason(product(slot.p), md)) { s.eco.money += slot.n * product(slot.p).cost; slot.p = null; slot.n = 0; }
  for (const b of Object.values(s.boxes)) if (!inSeason(product(b.p), md) && b.at.k !== 'main') { s.eco.money += b.n * product(b.p).cost; delete s.boxes[b.id]; }
  const cost = papersCost(s);
  s.eco.money -= cost;
  s.stats.bought += cost;
  deliverPapers(s);
  for (const o of Object.values(s.orders)) receive(s, o.id);
  deliverParcels(s);
  env.van = env.clock;
  s.goals = goalsFor(s);
  s.defi = null;
  emit(s, 'camion', { t: s.eco.licences.includes('pains') ? 'Les journaux et les pistolets sont devant la vitrine.' : 'Les journaux du matin sont devant la vitrine.' });
  helperOrder(s, yesterday);
  renewRequests(s);
  for (const x of openings(s)) emit(s, 'evenement', { t: `Inauguration : ${x.name} ! ${x.effect}` });
  const news = happening(s);
  if (news) emit(s, 'evenement', { t: `${news.name} ! ${news.tip}` });
  return OK;
}

/** Le bras droit a passé la commande à l'aube : elle arrive avec les journaux. */
function helperOrder(s: GameState, yesterday: Demand) {
  if (!rankOf(s, 'adjoint') || !s.eco.auto) return;
  const rate = orderRate(s);
  const lines = restockPlan(s, (s.eco.money * skill(s, 'adjoint')) / rate, yesterday);
  const cost = Math.round(lines.reduce((n, [p, k]) => n + product(p).cost * product(p).box * k, 0) * rate);
  if (!lines.length || cost > s.eco.money) return;
  s.eco.money -= cost;
  s.stats.bought += cost;
  for (const [p, n] of lines) for (let i = 0; i < n; i++) dropOff(s, p);
  const boxes = lines.reduce((n, [, k]) => n + k, 0);
  emit(s, 'info', { t: `Ton bras droit a commandé ${boxes} carton${boxes > 1 ? 's' : ''} pour ${shortEuros(cost)}.` });
}
/** Ce qu'on paie vraiment pour un euro de commande : négociation et promotions du grossiste. */
export const orderRate = (s: GameState) => (1 - skill(s, 'negociation')) * (happening(s)?.supplier ?? 1);

/** Un carton commandé : sur un rayonnage libre si le livreur range, sinon devant la vitrine. */
function dropOff(s: GameState, p: string) {
  const rack = rankOf(s, 'range') ? Object.values(s.furniture).find((f) => f.t === 'rack' && rackFree(s, f) >= 0) : undefined;
  if (rack) addBox(s, p, product(p).box, { k: 'rack', f: rack.id, i: rackFree(s, rack) });
  else deliver(s, p, product(p).box);
}

/** La camionnette dépose une commande. */
export function receive(s: GameState, id: string) {
  const order = s.orders[id];
  if (!order) return;
  for (const [p, n] of order.lines) for (let i = 0; i < n; i++) dropOff(s, p);
  delete s.orders[id];
  s.env.van = s.env.clock;
}

/** Nouveaux colis du matin, sur les étagères à colis. */
function deliverParcels(s: GameState) {
  if (!hasLicence(s, 'colis')) return;
  const rnd = seeded(`${s.shop.seed}:colis:${s.env.day}`);
  const shelves = Object.values(s.furniture).filter((f) => f.t === 'colis');
  const used = new Set(Object.values(s.parcels).map((p) => p.n));
  for (const f of shelves)
    for (let k = intBetween(5, 9, rnd); k > 0; k--) {
      const i = parcelFree(s, f);
      if (i < 0) break;
      let n = intBetween(101, 989, rnd);
      while (used.has(n)) n = n >= 989 ? 101 : n + 1;
      used.add(n);
      const id = newId(s, 'k');
      s.parcels[id] = { id, n, at: { k: 'etagere', f: f.id, i }, for: null };
    }
}

/** Un joueur part (ou perd la connexion) : il rend ce qu'il portait. */
export function releasePlayer(s: GameState, pid: string) {
  const p = s.players[pid];
  if (!p) return;
  for (const b of Object.values(s.boxes)) if (b.at.k === 'main' && b.at.by === pid) { if (b.n > 0) putDown(s, b); else delete s.boxes[b.id]; }
  for (const k of Object.values(s.parcels)) if (k.at.k === 'main' && k.at.by === pid) shelve(s, k.id);
  for (const t of Object.values(s.tills)) if (t.by === pid) t.by = null;
  p.hold = null;
  p.till = null;
}
/** Remet un colis sur une étagère. */
export function shelve(s: GameState, id: string): boolean {
  for (const f of Object.values(s.furniture)) {
    if (f.t !== 'colis') continue;
    const i = parcelFree(s, f);
    if (i >= 0) { s.parcels[id].at = { k: 'etagere', f: f.id, i }; return true; }
  }
  return false;
}
