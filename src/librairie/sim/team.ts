/** À plusieurs : signes, cartons qu'on se passe, postes, défi du jour, titres du soir et « tout le monde est prêt ». */
import { FIVE_BOOST, FIVE_TIME, type JobId, type SignId, findJob, findSign } from '../data/team';
import { findProduct, isPaper, product } from '../data/products';
import { euros, shortEuros } from './money';
import type { Target } from './pick';
import { pickOne, seeded } from './rng';
import { capacity } from './space';
import { emit, heldBox, level, onlinePlayers, playerStats } from './state';
import { type Award, type Command, type GameState, type Goal, OK, type PlayerStats, type Result, no } from './types';

/* ---- Postes ------------------------------------------------------------- */

/** Le poste d'un joueur. Il ne compte qu'à partir de deux : seul, on fait tout. */
export const jobOf = (s: GameState, pid: string | null | undefined): JobId | null => (pid && onlinePlayers(s).length > 1 ? s.players[pid]?.job ?? null : null);
export const hasJob = (s: GameState, job: JobId): boolean => onlinePlayers(s).some((p) => jobOf(s, p.id) === job);
export function takeJob(s: GameState, pid: string, id: JobId | null): Result {
  const job = findJob(id);
  if (id && !job) return no('Ce poste n’existe pas.');
  s.players[pid].job = job?.id ?? null;
  if (job) emit(s, 'info', { by: pid, t: `${s.players[pid].name} prend le poste « ${job.name} ».` });
  return OK;
}

/** Ce que fait un joueur en ce moment ; `null` s'il a les mains libres. */
export function doing(s: GameState, pid: string): { icon: string; text: string } | null {
  const p = s.players[pid];
  if (!p) return null;
  if (p.till) return { icon: '🧾', text: 'tient la caisse' };
  const box = heldBox(s, pid);
  if (box) return box.n ? { icon: '📦', text: `porte ${product(box.p).name}` } : { icon: '♻️', text: isPaper(product(box.p)) ? 'porte un emballage vide' : 'porte un carton vide' };
  if (p.hold?.k === 'parcel') return { icon: '📮', text: `porte le colis n° ${s.parcels[p.hold.id]?.n ?? ''}` };
  return null;
}

/* ---- Signes ------------------------------------------------------------- */

const round = (v: number) => Math.round(v * 100) / 100;
export function makeSign(s: GameState, pid: string, cmd: Extract<Command, { k: 'sign' }>): Result {
  const def = findSign(cmd.id);
  if (!def || def.id === 'tope') return no('Ce signe n’existe pas.');
  const p = cmd.p ? findProduct(cmd.p) : null;
  const text = p && def.id === 'remplir' ? `Il manque : ${p.name}` : p && def.id === 'ici' ? `Par ici : ${p.name}` : def.text;
  const at = def.mark && Number.isFinite(cmd.x) && Number.isFinite(cmd.y) && Number.isFinite(cmd.z) ? { x: round(cmd.x!), y: round(cmd.y!), z: round(cmd.z!) } : {};
  const me = s.players[pid];
  me.sign = { id: def.id, at: s.env.clock, t: text, ...at };
  me.say = { t: text, at: s.env.clock, k: 'dit' };
  playerStats(s, pid).signs++;
  emit(s, 'signe', { by: pid, t: `${def.icon} ${text}` });
  return OK;
}

/** Ce que veut dire un signe selon ce qu'on montre. Sans signe choisi (touche à peine pressée), le bon se devine tout seul. */
export function signFor(s: GameState, aim: { t: Target | null; x: number; y: number; z: number }, id: SignId | null, me: { x: number; z: number }): Extract<Command, { k: 'sign' }> {
  const { t } = aim;
  const f = t?.k === 'slot' ? s.furniture[t.f] : null;
  const slot = f && t?.k === 'slot' ? f.s[t.i] : null;
  const p = slot?.p ?? (t?.k === 'box' ? s.boxes[t.id]?.p : null);
  const runner = Object.values(s.customers).find((c) => c.step === 'fuit');
  const low = !!(f && slot?.p && t?.k === 'slot' && slot.n < capacity(slot.p, f.t, t.i) * 0.35);
  const kind = id ?? (t?.k === 'till' ? 'caisse' : t?.k === 'client' && s.customers[t.id]?.step === 'fuit' ? 'voleur' : low ? 'remplir' : t?.k === 'ami' ? 'coucou' : 'ici');
  let at: [number, number, number] = [aim.x, aim.y, aim.z];
  // À la caisse : celle qui a le plus de monde, si on n'en montre aucune.
  if (kind === 'caisse' && t?.k !== 'till') {
    const busy = Object.values(s.tills).sort((a, b) => b.queue.length + (b.c ? 1 : 0) - a.queue.length - (a.c ? 1 : 0))[0];
    const desk = busy && s.furniture[busy.id];
    if (desk) at = [desk.x, 1.5, desk.z];
  }
  if (kind === 'voleur' && runner && t?.k !== 'client') at = [runner.x, 2.1, runner.z];
  if (kind === 'aide') at = [me.x, 2.1, me.z];
  return { k: 'sign', id: kind, x: at[0], y: at[1], z: at[2], ...(p && (kind === 'remplir' || kind === 'ici') ? { p } : {}) };
}

/* ---- De main en main ----------------------------------------------------- */

/** Donne à un ami ce qu'on porte. Chaque carton ne compte qu'une fois dans le total du jour. */
export function passTo(s: GameState, pid: string, id: string): Result {
  const me = s.players[pid];
  const to = s.players[id];
  if (!to || id === pid) return no('Il n’y a plus personne.');
  if (!me.hold) return no('Tu n’as rien dans les mains.');
  if (to.till) return no(`${to.name} tient la caisse.`);
  if (to.hold) return no(`${to.name} a déjà les mains pleines.`);
  const box = heldBox(s, pid);
  const parcel = me.hold.k === 'parcel' ? s.parcels[me.hold.id] : null;
  const thing = box ?? parcel;
  if (!thing) return no('Tu n’as rien dans les mains.');
  thing.at = { k: 'main', by: id };
  to.hold = me.hold;
  me.hold = null;
  if (box?.n && box.day !== s.env.day) {
    box.day = s.env.day;
    s.stats.passes++;
    s.eco.xp += 2;
    playerStats(s, pid).passed++;
  }
  emit(s, 'passe', { by: pid, to: id, t: `${me.name} te passe ${box ? product(box.p).name : `le colis n° ${parcel!.n}`}.` });
  return OK;
}

/** Main levée vers moi, à l'instant ? */
export const waitsForFive = (s: GameState, from: string, to: string): boolean => {
  const sign = s.players[from]?.sign;
  return sign?.id === 'tope' && sign.to === to && !sign.ok && s.env.clock - sign.at < FIVE_TIME;
};
const pair = (a: string, b: string) => `tope:${[a, b].sort().join('+')}`;
/** « Tope là ! » : le premier lève la main, le second tape dedans. Une fois par jour et par duo, ça donne des ailes. */
export function highFive(s: GameState, pid: string, id: string): Result {
  const me = s.players[pid];
  const to = s.players[id];
  if (!to || id === pid) return no('Il n’y a plus personne.');
  if (me.hold) return no('Il faut les mains libres.');
  const { clock, visits } = s.env;
  if (!waitsForFive(s, id, pid)) {
    me.sign = { id: 'tope', at: clock, t: 'Tope là !', to: id };
    me.say = { t: 'Tope là !', at: clock, k: 'dit' };
    emit(s, 'signe', { by: pid, t: `✋ Tope là, ${to.name} !` });
    return OK;
  }
  me.sign = { id: 'tope', at: clock, t: '', to: id, ok: true };
  to.sign = { id: 'tope', at: clock, t: '', to: pid, ok: true };
  to.say = null;
  s.stats.fives++;
  const first = !visits.includes(pair(pid, id));
  if (first) {
    visits.push(pair(pid, id));
    s.eco.xp += 12;
    for (const p of [me, to]) p.fries = Math.max(p.fries, clock + FIVE_BOOST);
  }
  emit(s, 'tope', { by: pid, to: id, t: first ? `${me.name} et ${to.name} se tapent dans la main : ${FIVE_BOOST} s de super-vitesse !` : '' });
  return OK;
}

/* ---- Défi d'équipe ------------------------------------------------------- */

interface Challenge { make: (level: number, team: number) => number; text: (n: number) => string; value: (s: GameState, g: Goal) => number }
/** Le score de celui qui en a fait le moins, parmi ceux qui étaient là au départ et n'ont pas quitté la partie. */
const least = (key: 'served' | 'put' | 'recycled') => (s: GameState, g: Goal) => {
  const team = (g.arg ?? '').split(' ').filter((id) => s.players[id]?.online);
  return team.length ? Math.min(...team.map((id) => s.stats.players[id]?.[key] ?? 0)) : 0;
};
const CHALLENGES: Record<string, Challenge> = {
  chacunCaisse: { make: (l) => 4 + Math.floor(l / 2), text: (n) => `Chacun encaisse ${n} clients`, value: least('served') },
  chacunRayon: { make: (l) => 14 + l * 2, text: (n) => `Chacun range ${n} articles`, value: least('put') },
  chacunTri: { make: (l) => 2 + Math.floor(l / 8), text: (n) => `Chacun recycle ${n} cartons`, value: least('recycled') },
  relais: { make: (l, team) => 2 + team + Math.floor(l / 5), text: (n) => `Se passer ${n} cartons de main en main`, value: (s) => s.stats.passes },
  foule: { make: (l, team) => Math.round((14 + l * 4) * (1 + 0.25 * (team - 1))), text: (n) => `Servir ${n} clients à vous tous`, value: (s) => s.stats.served },
};
export const challengeText = (g: Goal) => CHALLENGES[g.k]?.text(g.n) ?? '';
export const challengeValue = (s: GameState, g: Goal) => Math.min(g.n, CHALLENGES[g.k]?.value(s, g) ?? 0);

/** Après cette heure, plus le temps de lancer un défi. */
const LAST_CHALLENGE = 13 * 60;
/** Dès qu'on est deux, l'équipe reçoit un défi en plus des objectifs du jour. */
export function teamChallenge(s: GameState) {
  const { phase, minute, day } = s.env;
  const team = onlinePlayers(s);
  if (!s.defi) {
    if (team.length < 2 || (phase !== 'matin' && phase !== 'ouvert') || minute > LAST_CHALLENGE) return;
    const rnd = seeded(`${s.shop.seed}:defi:${day}`);
    const k = pickOne(Object.keys(CHALLENGES), rnd);
    const lvl = level(s);
    s.defi = { k, n: CHALLENGES[k].make(lvl, team.length), arg: team.map((p) => p.id).join(' '), xp: 30 + lvl * 12, cash: (12 + lvl * 5) * 100, done: false };
    emit(s, 'defi', { t: `Défi d’équipe : ${challengeText(s.defi)}.` });
    return;
  }
  const g = s.defi;
  if (g.done || challengeValue(s, g) < g.n) return;
  g.done = true;
  s.eco.xp += g.xp;
  s.eco.money += g.cash;
  s.stats.other += g.cash;
  emit(s, 'objectif', { t: `Défi d’équipe réussi : ${challengeText(g)}. +${shortEuros(g.cash)} et ${g.xp} XP.` });
}

/* ---- Le soir -------------------------------------------------------------- */

/** `worth` : ce qui vaut autant d'un domaine à l'autre. `title` : pour le premier ; `also` : pour les suivants. */
interface Title { key: Exclude<keyof PlayerStats, 'name'>; icon: string; title: string; also: string; worth: number; text: (v: number) => string }
const s1 = (n: number, one: string, many = `${one}s`) => `${n} ${n > 1 ? many : one}`;
const TITLES: Title[] = [
  { key: 'served', icon: '🧾', title: 'As de la caisse', also: 'Renfort en caisse', worth: 8, text: (n) => s1(n, 'client encaissé', 'clients encaissés') },
  { key: 'put', icon: '📚', title: 'Tornade des rayons', also: 'Coup de main en rayon', worth: 40, text: (n) => s1(n, 'article rangé', 'articles rangés') },
  { key: 'caught', icon: '🦸', title: 'Terreur des voleurs', also: 'Œil de lynx', worth: 1, text: (n) => s1(n, 'voleur attrapé', 'voleurs attrapés') },
  { key: 'recycled', icon: '♻️', title: 'Pro du recyclage', also: 'Ami de la bulle', worth: 5, text: (n) => s1(n, 'carton recyclé', 'cartons recyclés') },
  { key: 'passed', icon: '🤝', title: 'Roc de l’équipe', also: 'Passe décisive', worth: 3, text: (n) => s1(n, 'carton passé à un ami', 'cartons passés à un ami') },
  { key: 'loaded', icon: '🚲', title: 'Étoile du quartier', also: 'Ami du coursier', worth: 10, text: (n) => s1(n, 'article confié au coursier', 'articles confiés au coursier') },
  { key: 'tips', icon: '🪙', title: 'Sourire en or', also: 'Sourire en argent', worth: 300, text: (v) => `${euros(v)} de pourboires` },
  { key: 'shooed', icon: '👀', title: 'Gardien des lieux', also: 'Regard qui tue', worth: 2, text: (n) => s1(n, 'lecteur rappelé à l’ordre', 'lecteurs rappelés à l’ordre') },
  { key: 'signs', icon: '📣', title: 'Porte-voix', also: 'Grands gestes', worth: 12, text: (n) => s1(n, 'signe', 'signes') },
];
/** Un titre pour chacun : d'abord là où il est le meilleur, sinon là où il a le plus aidé. */
export function awards(s: GameState): Award[] {
  const team = onlinePlayers(s);
  if (team.length < 2) return [];
  const done = (id: string, key: Title['key']) => s.stats.players[id]?.[key] ?? 0;
  const ranked = TITLES.flatMap((t) => {
    const best = Math.max(...team.map((p) => done(p.id, t.key)));
    return team.filter((p) => done(p.id, t.key) > 0).map((p) => ({ id: p.id, t, v: done(p.id, t.key), first: done(p.id, t.key) === best }));
  }).sort((a, b) => Number(b.first) - Number(a.first) || b.v / b.t.worth - a.v / a.t.worth);
  return team.map((p) => {
    const x = ranked.find((r) => r.id === p.id);
    return { name: p.name, color: p.color, ...(x ? { icon: x.t.icon, title: x.first ? x.t.title : x.t.also, text: x.t.text(x.v) } : { icon: '🧸', title: 'Mascotte de l’équipe', text: 'La bonne humeur, ça compte aussi' }) };
  });
}

/** Ceux qui lisent encore le bilan. */
export const notReady = (s: GameState) => onlinePlayers(s).filter((p) => p.ready !== s.env.day);
