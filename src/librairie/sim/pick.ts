/** Ce que le joueur regarde : un rayon part de l'œil et s'arrête au premier objet utile. */
import { type FurnitureId, PARCEL_SPOTS, RACK_SPOTS, TOYS, furnitureDef } from '../data/furniture';
import type { ProjectId } from '../data/square';
import { BIKE, BIN, BOX, DEPTH, DOOR, FRITKOT, HEIGHT, WALL, slotsOf, wallsOf } from './space';
import { poseAt } from './state';
import { SPOTS, builtProjects } from './square';
import type { Furniture, GameState } from './types';

export type Target =
  | { k: 'box'; id: string }
  | { k: 'parcel'; id: string }
  | { k: 'slot'; f: string; i: number }
  | { k: 'rack'; f: string; i: number }
  | { k: 'colis'; f: string }
  | { k: 'till'; f: string }
  | { k: 'cat'; f: string }
  | { k: 'client'; id: string }
  /** Meuble avec lequel on peut jouer : juke-box, piano, statue… */
  | { k: 'deco'; f: string }
  /** Projet de la place où l'on peut faire quelque chose. */
  | { k: 'place'; id: ProjectId }
  /** Un autre joueur. */
  | { k: 'ami'; id: string }
  | { k: 'bin' } | { k: 'fritkot' } | { k: 'velo' } | { k: 'sign' }
  | { k: 'floor'; x: number; z: number };

export interface Ray { ox: number; oy: number; oz: number; dx: number; dy: number; dz: number }
export const REACH = 2.7;
/** Le fritkot et la bulle se voient d'un peu plus loin. */
const FAR = 3.4;
/** À portée de main d'un ami, et aussi loin qu'on peut montrer du doigt. */
const CLOSE = 2.2;
const SIGHT = 20;
/** Panneau Ouvert / Fermé : au mur, à droite de la porte. */
export const SIGN = { x: DOOR.x + DOOR.w / 2 + 0.27, y: 1.55, w: 0.42, h: 0.28 };

/** Distance d'entrée du rayon dans une boîte centrée en (cx, cy, cz) ; `Infinity` s'il passe à côté. */
function slab(o: [number, number, number], d: [number, number, number], c: [number, number, number], h: [number, number, number]): number {
  let near = 0;
  let far = Infinity;
  for (let i = 0; i < 3; i++) {
    const p = o[i] - c[i];
    if (Math.abs(d[i]) < 1e-9) { if (Math.abs(p) > h[i]) return Infinity; continue; }
    const [a, b] = [(-h[i] - p) / d[i], (h[i] - p) / d[i]];
    near = Math.max(near, Math.min(a, b));
    far = Math.min(far, Math.max(a, b));
    if (near > far) return Infinity;
  }
  return near;
}
/** La même boîte, tournée de `angle` autour de la verticale. */
function turned(r: Ray, angle: number, x: number, y: number, z: number, w: number, h: number, d: number): number {
  const [s, c] = [Math.sin(angle), Math.cos(angle)];
  const [px, pz] = [r.ox - x, r.oz - z];
  return slab([px * c - pz * s, r.oy - y, px * s + pz * c], [r.dx * c - r.dz * s, r.dy, r.dx * s + r.dz * c], [0, h / 2, 0], [w / 2, h / 2, d / 2]);
}

/** Emplacement visé sur un meuble, dans son propre repère. */
function slotHit(r: Ray, f: Furniture): { i: number; t: number } | null {
  const angle = (f.r * Math.PI) / 2;
  let best: { i: number; t: number } | null = null;
  const [s, c] = [Math.sin(angle), Math.cos(angle)];
  slotsOf(f.t).forEach((g, i) => {
    // Le fond penché d'une planche inclinée dépasse vers l'arrière.
    const back = g.tilt ? Math.sin(g.tilt) * g.h : 0;
    const a = angle + (g.side * Math.PI) / 2;
    const [sx, sz] = [Math.sin(a), Math.cos(a)];
    const [x, z] = [f.x + g.x * c + g.z * s + sx * 0.02, f.z - g.x * s + g.z * c + sz * 0.02];
    const t = turned(r, a, x, g.y - 0.045, z, g.w, g.h + 0.05, g.d + back * 0.6 + 0.07);
    // On ne se sert que par devant.
    if (t < (best?.t ?? Infinity) && r.dx * sx + r.dz * sz < 0.15) best = { i, t };
  });
  return best;
}

/** Meubles ajourés ou vitrés : on ne bloque le regard qu'au fond, pas devant ce qui y est rangé. */
const OPEN = new Set<FurnitureId>(['presentoir', 'frigo', 'rack', 'vitrine', 'etal', 'congelateur']);

/** Un autre joueur, là où on le voit : sa position ne fait pas partie de l'état du jeu. */
export interface Friend { id: string; x: number; z: number }
/** `far` : pour montrer du doigt, on vise aussi loin qu'on voit. */
export interface Hands { box: boolean; parcel: boolean; friends?: Friend[]; far?: boolean }
/** Cible la plus proche sous le regard, selon ce que le joueur a dans les mains. */
export function pick(s: GameState, r: Ray, clock: number, hands: Hands): Target | null {
  let best: Target | null = null;
  let dist = Infinity;
  const see = (t: number, target: Target | null, reach = REACH) => { if (t < dist) { dist = t; best = t <= (hands.far ? SIGHT : reach) ? target : null; } };
  const free = !hands.box && !hands.parcel;

  for (const w of wallsOf(s.eco.size)) see(slab([r.ox, r.oy, r.oz], [r.dx, r.dy, r.dz], [(w.x0 + w.x1) / 2, HEIGHT / 2, (w.z0 + w.z1) / 2], [(w.x1 - w.x0) / 2, HEIGHT / 2, (w.z1 - w.z0) / 2]), null);
  // Un peu d'épaisseur de chaque côté du mur : le panneau passe devant.
  see(turned(r, 0, SIGN.x, SIGN.y - SIGN.h / 2 - 0.06, DEPTH + WALL / 2, SIGN.w + 0.14, SIGN.h + 0.12, WALL + 0.08), { k: 'sign' });
  see(turned(r, 0, BIN.x, 0, BIN.z, BIN.w, 1.35, BIN.d), { k: 'bin' }, FAR);
  see(turned(r, 0, FRITKOT.x, 0, FRITKOT.z, FRITKOT.w, 2.7, FRITKOT.d + 0.2), { k: 'fritkot' }, FAR);
  see(turned(r, 0, BIKE.x, 0, BIKE.z, BIKE.w, 1.25, BIKE.d + 0.1), { k: 'velo' }, FAR);

  // De l'autre côté de la rue : inutile d'y penser depuis le magasin.
  if (r.oz > 18) for (const x of builtProjects(s)) if (x.visit) { const at = SPOTS[x.id]; see(turned(r, 0, at.x, 0, at.z, at.w, at.h, at.d), { k: 'place', id: x.id }, FAR); }

  for (const b of Object.values(s.boxes)) {
    if (b.at.k === 'main') continue;
    const target: Target = { k: 'box', id: b.id };
    if (b.at.k === 'sol') { see(turned(r, b.at.r, b.at.x, b.at.y, b.at.z, BOX.w, BOX.h, BOX.d), target); continue; }
    const f = s.furniture[b.at.f];
    if (!f) continue;
    const [lx, y, lz] = RACK_SPOTS[b.at.i];
    const a = (f.r * Math.PI) / 2;
    see(turned(r, a, f.x + lx * Math.cos(a) + lz * Math.sin(a), y, f.z - lx * Math.sin(a) + lz * Math.cos(a), BOX.w, BOX.h, BOX.d + 0.14), target);
  }
  if (free) for (const p of Object.values(s.parcels)) {
    if (p.at.k === 'main') continue;
    const f = s.furniture[p.at.f];
    if (!f) continue;
    const [lx, y, lz] = PARCEL_SPOTS[p.at.i];
    const a = (f.r * Math.PI) / 2;
    see(turned(r, a, f.x + lx * Math.cos(a) + lz * Math.sin(a), y, f.z - lx * Math.sin(a) + lz * Math.cos(a), 0.44, 0.36, 0.56), { k: 'parcel', id: p.id });
  }

  for (const f of Object.values(s.furniture)) {
    const d = furnitureDef(f.t);
    if (d.flat) continue;
    const a = (f.r * Math.PI) / 2;
    if (f.s.length) { const hit = slotHit(r, f); if (hit) see(hit.t, { k: 'slot', f: f.id, i: hit.i }); }
    if (f.t === 'rack' && hands.box) {
      const used = new Set(Object.values(s.boxes).flatMap((b) => (b.at.k === 'rack' && b.at.f === f.id ? [b.at.i] : [])));
      RACK_SPOTS.forEach(([lx, y], i) => { if (!used.has(i)) see(turned(r, a, f.x + lx * Math.cos(a), y - 0.06, f.z - lx * Math.sin(a), 0.6, 0.58, d.d + 0.06), { k: 'rack', f: f.id, i }); });
    }
    const body: Target | null = f.t === 'comptoir' ? { k: 'till', f: f.id } : f.t === 'chat' ? { k: 'cat', f: f.id } : TOYS[f.t] && free ? { k: 'deco', f: f.id } : f.t === 'colis' && hands.parcel ? { k: 'colis', f: f.id } : null;
    const open = OPEN.has(f.t) || (f.t === 'colis' && !hands.parcel);
    const [w, deep] = f.t === 'tourniquet' ? [d.w / 2, d.d / 2] : [d.w, open ? 0.05 : d.d];
    // Servi des deux côtés : la cloison est au milieu.
    const back = open && f.s.length && d.sides?.length !== 2 ? deep / 2 - d.d / 2 : 0;
    see(turned(r, a, f.x + Math.sin(a) * back, 0, f.z + Math.cos(a) * back, w, f.t === 'comptoir' ? d.h + 0.42 : d.h, deep), body);
  }

  for (const c of Object.values(s.customers)) {
    if (c.step !== 'lit' && c.step !== 'fuit') continue;
    const at = poseAt(c, clock);
    // Un voleur qui court est plus facile à viser.
    const wide = c.step === 'fuit' ? 0.95 : 0.6;
    see(turned(r, 0, at.x, 0, at.z, wide, 1.8, wide), { k: 'client', id: c.id }, c.step === 'fuit' ? FAR : REACH);
  }

  for (const f of hands.friends ?? []) see(turned(r, 0, f.x, 0, f.z, 0.46, 1.85, 0.46), { k: 'ami', id: f.id }, CLOSE);

  // Rien devant : le sol, pour poser un carton.
  if (r.dy < -0.05) { const t = -r.oy / r.dy; if (t < dist && t < 3.1) return { k: 'floor', x: r.ox + r.dx * t, z: r.oz + r.dz * t }; }
  return best;
}

/** Où planter le repère au-dessus de ce qu'on montre. */
export function spotOf(s: GameState, t: Target, clock: number, friends: Friend[] = []): [x: number, y: number, z: number] | null {
  const top = (id: string): [number, number, number] | null => { const f = s.furniture[id]; return f ? [f.x, furnitureDef(f.t).h + 0.25, f.z] : null; };
  const local = (id: string, lx: number, y: number, lz: number): [number, number, number] | null => {
    const f = s.furniture[id];
    if (!f) return null;
    const a = (f.r * Math.PI) / 2;
    return [f.x + lx * Math.cos(a) + lz * Math.sin(a), y, f.z - lx * Math.sin(a) + lz * Math.cos(a)];
  };
  switch (t.k) {
    case 'slot': { const f = s.furniture[t.f]; const g = f && slotsOf(f.t)[t.i]; return g ? local(t.f, g.x, g.y + g.h, g.z) : null; }
    case 'rack': return local(t.f, RACK_SPOTS[t.i][0], RACK_SPOTS[t.i][1] + 0.5, RACK_SPOTS[t.i][2]);
    case 'box': { const at = s.boxes[t.id]?.at; return !at || at.k === 'main' ? null : at.k === 'sol' ? [at.x, at.y + 0.6, at.z] : local(at.f, RACK_SPOTS[at.i][0], RACK_SPOTS[at.i][1] + 0.5, RACK_SPOTS[at.i][2]); }
    case 'parcel': { const at = s.parcels[t.id]?.at; return at?.k === 'etagere' ? local(at.f, PARCEL_SPOTS[at.i][0], PARCEL_SPOTS[at.i][1] + 0.5, PARCEL_SPOTS[at.i][2]) : null; }
    case 'till': case 'cat': case 'deco': case 'colis': return top(t.f);
    case 'client': { const c = s.customers[t.id]; if (!c) return null; const at = poseAt(c, clock); return [at.x, 2.1, at.z]; }
    case 'ami': { const f = friends.find((x) => x.id === t.id); return f ? [f.x, 2.1, f.z] : null; }
    case 'bin': return [BIN.x, 1.7, BIN.z];
    case 'fritkot': return [FRITKOT.x, 2.9, FRITKOT.z];
    case 'velo': return [BIKE.x, 1.5, BIKE.z];
    case 'sign': return [SIGN.x, SIGN.y + 0.4, DEPTH];
    case 'place': return [SPOTS[t.id].x, SPOTS[t.id].h + 0.3, SPOTS[t.id].z];
    case 'floor': return [t.x, 0.35, t.z];
  }
}
/** Ce qu'on montre du doigt, de loin : un objet, ou un simple point du décor. */
export function pointAt(s: GameState, r: Ray, clock: number, friends: Friend[]): { t: Target | null; x: number; y: number; z: number } {
  const t = pick(s, r, clock, { box: false, parcel: false, friends, far: true });
  const at = t && t.k !== 'floor' ? spotOf(s, t, clock, friends) : null;
  if (t && at) return { t, x: at[0], y: at[1], z: at[2] };
  let d = r.dy < -0.02 ? Math.min(SIGHT, -r.oy / r.dy) : SIGHT;
  for (const w of wallsOf(s.eco.size)) d = Math.min(d, slab([r.ox, r.oy, r.oz], [r.dx, r.dy, r.dz], [(w.x0 + w.x1) / 2, HEIGHT / 2, (w.z0 + w.z1) / 2], [(w.x1 - w.x0) / 2, HEIGHT / 2, (w.z1 - w.z0) / 2]));
  d = Math.max(0.5, d - 0.15);
  return { t: null, x: r.ox + r.dx * d, y: Math.max(0.35, r.oy + r.dy * d), z: r.oz + r.dz * d };
}

/** Meuble visé en mode aménagement : sa boîte entière compte, même vide ou à plat. */
export function pickFurniture(s: GameState, r: Ray, reach = 4.5): string | null {
  let best: string | null = null;
  let dist = reach;
  for (const w of wallsOf(s.eco.size)) dist = Math.min(dist, slab([r.ox, r.oy, r.oz], [r.dx, r.dy, r.dz], [(w.x0 + w.x1) / 2, HEIGHT / 2, (w.z0 + w.z1) / 2], [(w.x1 - w.x0) / 2, HEIGHT / 2, (w.z1 - w.z0) / 2]));
  for (const f of Object.values(s.furniture)) {
    const d = furnitureDef(f.t);
    const t = turned(r, (f.r * Math.PI) / 2, f.x, 0, f.z, d.w, Math.max(0.03, d.h), d.d);
    if (t < dist) { dist = t; best = f.id; }
  }
  return best;
}
/** Point du sol sous le regard, à une distance raisonnable. */
export function floorPoint(r: Ray, min = 0.9, max = 4.2): { x: number; z: number } {
  const flat = Math.hypot(r.dx, r.dz) || 1;
  const t = r.dy < -0.02 ? (-r.oy / r.dy) * flat : max;
  const d = Math.max(min, Math.min(max, t));
  return { x: r.ox + (r.dx / flat) * d, z: r.oz + (r.dz / flat) * d };
}

/** Même cible ? Évite de tout redessiner à chaque image. */
export const sameTarget = (a: Target | null, b: Target | null) => a === b || (!!a && !!b && JSON.stringify(a) === JSON.stringify(b));
