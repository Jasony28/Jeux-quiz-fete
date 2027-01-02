/** Les employés : le caissier encaisse, le rayonniste remplit les rayons. */
import { FIRST_NAMES, STAFF_BASE, STAFF_LOOKS } from '../data/people';
import { STAFF_ROLES, type StaffRole, staffSpeed } from '../data/progression';
import { shoo, walkTo } from './customers';
import { autoCheckout, catchThief } from './checkout';
import { type Rnd, intBetween, pickOne } from './rng';
import { skill } from './skills';
import { BACK, BACK_DOOR, DEPTH, DOOR, angleOf, capacity, shelfSpot, spotFor, tillSpots, toWorld } from './space';
import { addBox, allSlots, arrival, newId, poseAt, rackFree, stackHeight } from './state';
import type { Box, GameState, Staff } from './types';

const HELLO: Record<StaffRole, string> = {
  caissier: 'Bonjour ! Je commence par quoi ?', rayonniste: 'Salut ! Ils sont où, les cartons ?', vigile: 'Personne ne sortira sans payer. Personne.', etalagiste: 'Oh là là. Il y a du travail, mais j’adore.',
};
export function hireStaff(s: GameState, role: StaffRole, rnd: Rnd): Staff {
  const taken = new Set(Object.values(s.staff).map((x) => x.name));
  const st: Staff = {
    id: newId(s, 'e'), name: pickOne(FIRST_NAMES.filter((n) => !taken.has(n)), rnd), role, look: STAFF_BASE + (role === 'vigile' ? 100 : role === 'etalagiste' ? 200 : 0) + intBetween(0, STAFF_LOOKS - 1, rnd), days: 0,
    task: null, next: 0, say: { t: HELLO[role], at: s.env.clock, k: 'content' }, x: BACK_DOOR.x, z: -1.6, a: 0, move: null,
  };
  s.staff[st.id] = st;
  return st;
}

/** Repose ce qu'il porte et libère la caisse. */
export function dismiss(s: GameState, st: Staff) {
  for (const t of Object.values(s.tills)) if (t.by === st.id) t.by = null;
  for (const b of Object.values(s.boxes)) if (b.at.k === 'main' && b.at.by === st.id) putDown(s, b, st.x, st.z);
}

/** Range un carton sur un rayonnage libre, sinon au sol dans la réserve. */
export function putDown(s: GameState, b: Box, x = 4.6, z = -1) {
  for (const f of Object.values(s.furniture)) {
    if (f.t !== 'rack') continue;
    const i = rackFree(s, f);
    if (i >= 0) { b.at = { k: 'rack', f: f.id, i }; return; }
  }
  const spots: [number, number][] = [[x, z], ...Array.from({ length: 24 }, (_, i) => [BACK.x0 + 2.4 + (i % 6) * 0.56, BACK.z1 - 0.5 - Math.floor(i / 6) * 0.5] as [number, number])];
  for (const [px, pz] of spots) {
    const y = stackHeight(s, px, pz, b.id);
    if (y !== null) { b.at = { k: 'sol', x: px, y, z: pz, r: 0 }; return; }
  }
  b.at = { k: 'sol', x, y: 0, z, r: 0 };
}

/** Vitesse de travail : l'ancienneté, et la formation. */
export const speedOf = (s: GameState, st: Staff) => staffSpeed(st.days) * (1 + skill(s, 'formation'));

const busy = (s: GameState, pid: string | null) => !!pid && !!s.players[pid];

function updateCashier(s: GameState, st: Staff) {
  const { clock } = s.env;
  if (st.task?.k === 'caisse') {
    const till = s.tills[st.task.f];
    if (!till || busy(s, till.by) || (till.by && till.by !== st.id)) {
      // Un joueur a pris la caisse : l'employé se pousse.
      st.task = null;
      if (till) {
        const f = s.furniture[till.id];
        const [x, z] = toWorld(f, -0.75, -0.9);
        walkTo(s, st, x, z, angleOf(f.r), 1.6, -99);
      }
      return;
    }
    if (st.move) return;
    till.by = st.id;
    autoCheckout(s, till, speedOf(s, st));
    return;
  }
  if (clock < st.next) return;
  st.next = clock + 1;
  const wanted = Object.values(s.tills).find((t) => t.by === null && !Object.values(s.staff).some((o) => o.task?.k === 'caisse' && o.task.f === t.id));
  if (!wanted) return;
  st.task = { k: 'caisse', f: wanted.id };
  const { cashier } = tillSpots(s.furniture[wanted.id]);
  walkTo(s, st, ...cashier, 1.6, -99);
}

function standNear(s: GameState, st: Staff, b: Box): [number, number, number] {
  if (b.at.k === 'rack') {
    const f = s.furniture[b.at.f];
    const [bx, , bz] = shelfSpot(f, b.at.i);
    const [sx, sz, a] = spotFor(f, 0);
    // Devant le meuble, à la hauteur du carton.
    return f.r % 2 ? [sx, bz, a] : [bx, sz, a];
  }
  const at = b.at as { x: number; z: number };
  const p = poseAt(st, s.env.clock);
  const d = Math.hypot(p.x - at.x, p.z - at.z) || 1;
  return [at.x + ((p.x - at.x) / d) * 0.55, at.z + ((p.z - at.z) / d) * 0.55, Math.atan2(at.x - p.x, at.z - p.z)];
}

const FILL_UNDER = 0.55;
/** Emplacement à remplir le plus urgent, avec le carton qui va bien. */
function findJob(s: GameState, st: Staff): { box: Box; f: string; i: number } | null {
  const taken = new Set(Object.values(s.staff).flatMap((o) => (o.id !== st.id && o.task?.k === 'carton' ? [o.task.box, `${o.task.f}:${o.task.i}`] : [])));
  const free = Object.values(s.boxes).filter((b) => b.at.k !== 'main' && b.n > 0 && !taken.has(b.id));
  const { x, z } = poseAt(st, s.env.clock);
  const jobs = allSlots(s)
    .filter(({ f, i, slot }) => slot.p && !taken.has(`${f.id}:${i}`))
    .map(({ f, i, slot }) => ({ f, i, slot, fill: slot.n / capacity(slot.p!, f.t, i) }))
    .filter((j) => j.fill < skill(s, 'prevoyance', FILL_UNDER))
    .sort((a, b) => a.fill - b.fill);
  for (const j of jobs) {
    const box = free.filter((b) => b.p === j.slot.p).sort((a, b) => a.n - b.n || dist(a, x, z) - dist(b, x, z))[0];
    if (box) return { box, f: j.f.id, i: j.i };
  }
  return null;
}
const dist = (b: Box, x: number, z: number) => (b.at.k === 'sol' ? Math.hypot(b.at.x - x, b.at.z - z) : 4);

function updateStocker(s: GameState, st: Staff) {
  const { clock } = s.env;
  if (st.move || clock < st.next) return;
  const v = 1.7 * speedOf(s, st);
  const task = st.task;
  if (!task || task.k !== 'carton') {
    const job = findJob(s, st);
    if (job) {
      st.task = { k: 'carton', box: job.box.id, f: job.f, i: job.i, stage: 0 };
      return walkTo(s, st, ...standNear(s, st, job.box), v, -99);
    }
    // Rien à remplir : il rentre les cartons qui traînent dehors, sauf les journaux.
    const outside = Object.values(s.boxes).find((b) => b.at.k === 'sol' && b.at.z > 0 && !topped(s, b));
    const rack = Object.values(s.furniture).find((f) => f.t === 'rack' && rackFree(s, f) >= 0);
    if (outside && rack) {
      st.task = { k: 'carton', box: outside.id, f: rack.id, i: -1, stage: 0 };
      return walkTo(s, st, ...standNear(s, st, outside), v, -99);
    }
    st.next = clock + 1.5;
    return;
  }
  const box = s.boxes[task.box];
  const f = s.furniture[task.f];
  const stop = () => { st.task = null; st.next = clock + 0.4; };
  if (!box || !f) { if (box?.at.k === 'main' && box.at.by === st.id) putDown(s, box); return stop(); }
  if (task.stage === 0) {
    // Un joueur l'a pris avant lui, ou un autre carton est posé dessus.
    if (box.at.k === 'main' || (box.at.k === 'sol' && topped(s, box))) return stop();
    box.at = { k: 'main', by: st.id };
    if (f.t === 'rack') {
      task.stage = 2;
      return walkTo(s, st, ...spotFor(f, 0), v, -99);
    }
    task.stage = 1;
    return walkTo(s, st, ...spotFor(f, task.i), v, -99);
  }
  if (box.at.k !== 'main' || box.at.by !== st.id) return stop();
  if (task.stage === 1) {
    const slot = f.s[task.i];
    const ok = slot && (slot.p === box.p || !slot.n) && slot.n < capacity(box.p, f.t, task.i);
    if (ok && box.n > 0) {
      slot.p = box.p;
      slot.n++;
      box.n--;
      st.next = clock + 0.28 / speedOf(s, st);
      return;
    }
    if (!box.n) { delete s.boxes[box.id]; return stop(); }
    // Il en reste : d'autres emplacements du même produit, sinon retour en réserve.
    const more = allSlots(s).find((j) => j.slot.p === box.p && j.slot.n < capacity(box.p, j.f.t, j.i));
    if (more) {
      task.f = more.f.id;
      task.i = more.i;
      return walkTo(s, st, ...spotFor(more.f, more.i), v, -99);
    }
    task.stage = 2;
    const rack = Object.values(s.furniture).find((x) => x.t === 'rack' && rackFree(s, x) >= 0);
    if (rack) return walkTo(s, st, ...spotFor(rack, 0), v, -99);
    return walkTo(s, st, 4.2, -1.4, 0, v, -99);
  }
  putDown(s, box);
  stop();
}

/** Un autre carton est-il posé dessus ? */
export const topped = (s: GameState, b: Box) => {
  const at = b.at;
  return at.k === 'sol' && Object.values(s.boxes).some((o) => o.id !== b.id && o.at.k === 'sol' && o.at.y > at.y && Math.abs(o.at.x - at.x) < 0.4 && Math.abs(o.at.z - at.z) < 0.32);
};

/** Le vigile : à la porte, un œil sur ceux qui filent et sur ceux qui lisent. */
function updateGuard(s: GameState, st: Staff, rnd: Rnd) {
  const { clock } = s.env;
  const me = poseAt(st, clock);
  for (const c of Object.values(s.customers)) {
    if (c.step !== 'fuit' || !c.bag.length) continue;
    const at = poseAt(c, clock);
    if (Math.hypot(at.x - me.x, at.z - me.z) > 2.6) continue;
    catchThief(s, c, st.id);
    st.say = { t: pickOne(['On ne bouge plus !', 'Et ça, c’est quoi ?', 'Pas aujourd’hui, l’ami.'], rnd), at: clock, k: 'dit' };
  }
  if (st.move || clock < st.next) return;
  const post: [number, number, number] = [DOOR.x + 1.15, DEPTH - 0.75, Math.PI * 1.15];
  // Il fait sa ronde jusqu'au lecteur, puis revient à son poste.
  const reader = s.env.phase === 'ouvert' ? Object.values(s.customers).find((c) => c.step === 'lit' && clock > c.next - 34) : undefined;
  if (reader) {
    const at = poseAt(reader, clock);
    if (Math.hypot(at.x - me.x, at.z - me.z) < 1.25) {
      shoo(s, reader, rnd);
      st.say = { t: pickOne(['On lit, ou on achète ?', 'Ce n’est pas une bibliothèque ici.', 'Allez hop, à la caisse.'], rnd), at: clock, k: 'dit' };
      st.next = clock + 2;
      return;
    }
    return walkTo(s, st, at.x - Math.sin(at.a) * 0.75, at.z - Math.cos(at.a) * 0.75, at.a, 1.5);
  }
  if (Math.hypot(me.x - post[0], me.z - post[1]) > 0.2) return walkTo(s, st, ...post, 1.5);
  st.next = clock + 1;
}

/** L'étalagiste : d'un rayon à l'autre, à tout redresser. */
function updateDresser(s: GameState, st: Staff, rnd: Rnd) {
  const { clock } = s.env;
  if (st.move || clock < st.next) return;
  const shelves = Object.values(s.furniture).filter((f) => f.s.length && f.t !== 'armoire');
  if (!shelves.length) { st.next = clock + 5; return; }
  const f = pickOne(shelves, rnd);
  walkTo(s, st, ...spotFor(f, intBetween(0, f.s.length - 1, rnd)), 1.35);
  st.next = arrival(st.move!) + 6 + rnd() * 9;
  if (rnd() < 0.3) st.say = { t: pickOne(['Un peu plus à gauche…', 'Le bleu avec le jaune, toujours.', 'Qui a mis ça là ?', 'Voilà. Magnifique.', 'Ça respire, maintenant.'], rnd), at: clock + 2, k: 'content' };
}

export function updateStaff(s: GameState, st: Staff, rnd: Rnd) {
  if (st.move && s.env.clock >= arrival(st.move)) st.move = null;
  if (st.role === 'caissier') updateCashier(s, st);
  else if (st.role === 'rayonniste') updateStocker(s, st);
  else if (st.role === 'vigile') updateGuard(s, st, rnd);
  else updateDresser(s, st, rnd);
}
/** Nombre d'employés permis dans ce métier. Il n'y a jamais qu'un vigile et un étalagiste. */
export const staffMax = (s: GameState, role: StaffRole) => STAFF_ROLES[role].max + (STAFF_ROLES[role].max > 1 ? skill(s, 'grande') : 0);
export const wageOf = (s: GameState, role: StaffRole) => Math.round((STAFF_ROLES[role].wage * (1 - skill(s, 'contrat'))) / 10) * 10;
export const hireCost = (s: GameState, role: StaffRole) => Math.round(STAFF_ROLES[role].hire * (1 - skill(s, 'recrutement')));

/** Salaires du jour. */
export const wagesOf = (s: GameState) => Object.values(s.staff).reduce((n, st) => n + wageOf(s, st.role), 0);
/** Utilisé par les tests et l'arrivée des colis. */
export const spareBox = (s: GameState, p: string, n: number) => { const b = addBox(s, p, n, { k: 'sol', x: 4, y: 0, z: -1, r: 0 }); putDown(s, b); return b; };
