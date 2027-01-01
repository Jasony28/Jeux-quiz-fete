/** Les employés : le caissier encaisse, le rayonniste remplit les rayons. */
import { FIRST_NAMES, LOOK_COUNT, STAFF_LOOKS } from '../data/people';
import { STAFF_ROLES, type StaffRole, staffSpeed } from '../data/progression';
import { walkTo } from './customers';
import { autoCheckout } from './checkout';
import { type Rnd, intBetween, pickOne } from './rng';
import { BACK, BACK_DOOR, angleOf, capacity, shelfSpot, spotFor, tillSpots, toWorld } from './space';
import { addBox, allSlots, arrival, newId, poseAt, rackFree, stackHeight } from './state';
import type { Box, GameState, Staff } from './types';

export function hireStaff(s: GameState, role: StaffRole, rnd: Rnd): Staff {
  const taken = new Set(Object.values(s.staff).map((x) => x.name));
  const st: Staff = {
    id: newId(s, 'e'), name: pickOne(FIRST_NAMES.filter((n) => !taken.has(n)), rnd), role, look: LOOK_COUNT + intBetween(0, STAFF_LOOKS - 1, rnd), days: 0,
    task: null, next: 0, say: { t: 'Bonjour ! Je commence par quoi ?', at: s.env.clock, k: 'content' }, x: BACK_DOOR.x, z: -1.6, a: 0, move: null,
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
    autoCheckout(s, till, staffSpeed(st.days));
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
    .filter((j) => j.fill < FILL_UNDER)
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
  const v = 1.7 * staffSpeed(st.days);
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
      st.next = clock + 0.28 / staffSpeed(st.days);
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

export function updateStaff(s: GameState, st: Staff) {
  if (st.move && s.env.clock >= arrival(st.move)) st.move = null;
  if (st.role === 'caissier') updateCashier(s, st);
  else updateStocker(s, st);
}

/** Salaires du jour. */
export const wagesOf = (s: GameState) => Object.values(s.staff).reduce((n, st) => n + STAFF_ROLES[st.role].wage, 0);
/** Utilisé par les tests et l'arrivée des colis. */
export const spareBox = (s: GameState, p: string, n: number) => { const b = addBox(s, p, n, { k: 'sol', x: 4, y: 0, z: -1, r: 0 }); putDown(s, b); return b; };
