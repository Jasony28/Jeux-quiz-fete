/** Commandes du quartier : tirées le matin, remplies en déposant des articles dans le vélo cargo. */
import { NEIGHBOURS, findNeighbour } from '../data/neighbours';
import { type Product, product } from '../data/products';
import { type Rnd, intBetween, pickOne, seeded } from './rng';
import { skill } from './skills';
import { emit, heldBox, level, newId, playerStats, sellable } from './state';
import { type GameState, OK, type Request, type Result, no } from './types';

/** À partir de ce niveau, les voisins comptent sur toi. */
export const REQUESTS_FROM = 2;
export const MAX_REQUESTS = 3;

/** Articles qu'un voisin peut demander : pas de journaux, rien de ce qui se vend au comptoir. */
const orderable = (s: GameState) => sellable(s).filter((p) => !p.daily && !p.adult && p.store !== 'comptoir');

export function drawRequest(s: GameState, rnd: Rnd): Request | null {
  const list = orderable(s);
  const busy = new Set(s.requests.map((r) => r.who));
  const asked = new Set(s.requests.flatMap((r) => r.lines.map((l) => l.p)));
  const match = (wants: string[]) => list.filter((p) => !asked.has(p.id) && (wants.includes(p.licence) || p.tags.some((t) => wants.includes(t))));
  const who = NEIGHBOURS.filter((n) => !busy.has(n.id) && match(n.wants).length);
  if (!who.length) return null;
  const n = pickOne(who, rnd);
  const pool = match(n.wants);
  const lvl = level(s);
  let left = Math.round(intBetween(n.n[0], n.n[1], rnd) * (0.55 + Math.min(1.1, lvl * 0.06)));
  const kinds = lvl < 4 ? 1 : intBetween(1, lvl < 10 ? 2 : 3, rnd);
  const lines: Request['lines'] = [];
  for (let i = 0; i < kinds && pool.length && left > 0; i++) {
    const p = pool.splice(intBetween(0, pool.length - 1, rnd), 1)[0];
    // Les gros articles se commandent à la pièce, les petits par poignées.
    const most = Math.max(2, Math.round(p.box * (p.price > 1500 ? 0.8 : 1.5)));
    const k = Math.max(1, Math.min(most, Math.ceil(left / (kinds - i))));
    lines.push({ p: p.id, n: k, got: 0 });
    left -= k;
  }
  const total = lines.reduce((v, l) => v + product(l.p).price * l.n, 0);
  return {
    id: newId(s, 'q'), who: n.id, lines, due: s.env.day + intBetween(1, 3, rnd), cash: Math.round((total * (1.22 + rnd() * 0.16)) / 50) * 50, xp: Math.round(14 + total / 260),
  };
}

/** Le matin : les commandes en retard s'en vont, une nouvelle arrive peut-être. */
export function renewRequests(s: GameState) {
  const late = s.requests.filter((r) => r.due < s.env.day);
  for (const r of late) emit(s, 'info', { t: `${findNeighbour(r.who).name} n’a pas pu attendre et s’est arrangé autrement.` });
  s.requests = s.requests.filter((r) => r.due >= s.env.day);
  if (level(s) < REQUESTS_FROM || s.requests.length >= MAX_REQUESTS) return;
  const rnd = seeded(`${s.shop.seed}:voisins:${s.env.day}`);
  if (s.requests.length && rnd() > 0.62) return;
  const r = drawRequest(s, rnd);
  if (!r) return;
  s.requests.push(r);
  emit(s, 'coursier', { t: `${findNeighbour(r.who).name} t’a passé une commande. Le coursier attend sur le trottoir.` });
}

/** Première commande qui attend encore cet article. */
export const requestFor = (s: GameState, p: string) => s.requests.find((r) => r.lines.some((l) => l.p === p && l.got < l.n)) ?? null;
export const requestCash = (s: GameState, r: Request) => Math.round((r.cash * (1 + skill(s, 'coursier'))) / 10) * 10;
export const requestDone = (r: Request) => r.lines.every((l) => l.got >= l.n);
/** Ce qu'il manque encore, article par article. */
export const stillWanted = (r: Request): { p: Product; n: number }[] => r.lines.filter((l) => l.got < l.n).map((l) => ({ p: product(l.p), n: l.n - l.got }));

/** Dépose un article du carton tenu dans le vélo cargo. */
export function loadBike(s: GameState, pid: string): Result {
  const box = heldBox(s, pid);
  if (!s.requests.length) return no('Le coursier n’attend rien pour l’instant.');
  if (!box) return no('Apporte un carton des articles demandés.');
  if (!box.n) return no('Le carton est vide.');
  const r = requestFor(s, box.p);
  if (!r) return no(`Personne n’a commandé « ${product(box.p).name} ».`);
  const line = r.lines.find((l) => l.p === box.p && l.got < l.n)!;
  line.got++;
  box.n--;
  playerStats(s, pid).loaded++;
  // Ces articles sont vendus, mais pas en caisse : leur prix d'achat compte dans le bilan.
  s.stats.goods += product(box.p).cost;
  if (!requestDone(r)) { emit(s, 'pose', { by: pid }); return OK; }
  const cash = requestCash(s, r);
  s.requests = s.requests.filter((x) => x.id !== r.id);
  s.eco.money += cash;
  s.stats.other += cash;
  s.stats.requests++;
  s.eco.xp += r.xp;
  s.eco.rep = Math.min(100, s.eco.rep + 1.5);
  emit(s, 'bravo', { by: pid, v: cash, t: `Commande livrée : ${findNeighbour(r.who).name} te paie ${(cash / 100).toFixed(2).replace('.', ',')} € et te remercie. +${r.xp} XP.` });
  return OK;
}
