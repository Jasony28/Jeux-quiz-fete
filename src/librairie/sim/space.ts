/** Géométrie du magasin : murs, emplacements des meubles et rangement des produits. Unité : le mètre. */
import { type FurnitureDef, type FurnitureId, PARCEL_SPOTS, RACK_SPOTS, furnitureDef } from '../data/furniture';
import { EXTENSIONS } from '../data/progression';
import { SHAPES, type Shape, product } from '../data/products';
import type { Furniture, Quarter } from './types';

/** Magasin : x de 0 à la largeur, z de 0 (fond) à DEPTH (vitrine). La rue est du côté +z. */
export const DEPTH = 8.5;
export const WALL = 0.2;
export const HEIGHT = 3.1;
/** Porte d'entrée et porte de la réserve : centre et largeur, le long de x. */
export const DOOR = { x: 1.6, w: 1.5 };
export const BACK_DOOR = { x: 1.15, w: 1.2 };
/** Réserve, derrière le mur du fond. */
export const BACK = { x0: 0, x1: 5.8, z0: -4, z1: -WALL };
/** Trottoir et rue. */
export const SIDEWALK = { z0: DEPTH + WALL, z1: 12 };
export const ROAD_END = 18.6;
export const HOUSES_Z = 21.4;
/** Fritkot, sur le trottoir à gauche. */
export const FRITKOT = { x: -6.4, z: 9.75, w: 3.4, d: 1.9 };
/** Bulle à papier, où l'on jette les cartons vides. */
export const BIN = { x: -0.35, z: 9.25, w: 1, d: 0.85 };
/** Vélo cargo du coursier : on y dépose les commandes du quartier. */
export const BIKE = { x: -2.75, z: 9.6, w: 2.3, d: 0.8 };
/** Zone de livraison, devant la vitrine. */
export const DELIVERY = { x: 3.5, z: 9.45, cols: 6, step: 0.62 };
/** Ligne de marche des passants. */
export const WALK_Z = 11.2;

export const BOX = { w: 0.5, h: 0.34, d: 0.4 };
export const MAX_STACK = 4;

export const shopWidth = (size: number) => EXTENSIONS[Math.min(size, EXTENSIONS.length - 1)].width;

export interface Rect { x0: number; z0: number; x1: number; z1: number }
export const rect = (x: number, z: number, w: number, d: number): Rect => ({ x0: x - w / 2, x1: x + w / 2, z0: z - d / 2, z1: z + d / 2 });
export const overlaps = (a: Rect, b: Rect, gap = 0) => a.x0 < b.x1 - gap && a.x1 > b.x0 + gap && a.z0 < b.z1 - gap && a.z1 > b.z0 + gap;
export const inside = (a: Rect, b: Rect) => a.x0 >= b.x0 - 1e-6 && a.x1 <= b.x1 + 1e-6 && a.z0 >= b.z0 - 1e-6 && a.z1 <= b.z1 + 1e-6;

const SIN = [0, 1, 0, -1];
const COS = [1, 0, -1, 0];
export const angleOf = (r: number) => (r * Math.PI) / 2;
/** Direction regardée par une face. */
export const facing = (r: number): [number, number] => [SIN[r & 3], COS[r & 3]];

type Placed = Pick<Furniture, 't' | 'x' | 'z' | 'r'>;
/** Point du repère du meuble → monde. */
export const toWorld = (f: { x: number; z: number; r: number }, lx: number, lz: number): [number, number] => {
  const [s, c] = [SIN[f.r & 3], COS[f.r & 3]];
  return [f.x + lx * c + lz * s, f.z - lx * s + lz * c];
};

export function footprint(f: Placed): Rect {
  const d = furnitureDef(f.t);
  return f.r % 2 ? rect(f.x, f.z, d.d, d.w) : rect(f.x, f.z, d.w, d.d);
}

/* ---- Emplacements d'un meuble ------------------------------------------- */

/** Un emplacement, dans le repère du meuble : (x, y, z) = milieu du bas, à l'avant de la planche. */
export interface SlotGeo { x: number; y: number; z: number; w: number; h: number; d: number; side: Quarter; tilt: number }

const slotCache = new Map<FurnitureId, SlotGeo[]>();
export function slotsOf(t: FurnitureId): SlotGeo[] {
  let list = slotCache.get(t);
  if (!list) {
    const def: FurnitureDef = furnitureDef(t);
    list = def.shelves.flatMap((s) => {
      const w = (s.w ?? def.w - 0.06) / s.cols;
      return Array.from({ length: s.cols }, (_, i) => {
        const side = s.side ?? 0;
        const [x, z] = toWorld({ x: 0, z: 0, r: side }, (i - (s.cols - 1) / 2) * w, s.z);
        return { x, y: s.y, z, w, h: s.h, d: s.d, side: side as Quarter, tilt: s.tilt ?? 0 };
      });
    });
    slotCache.set(t, list);
  }
  return list;
}

/** Combien d'exemplaires au plus, même s'il reste de la place. */
const MOST: Partial<Record<Shape, number>> = { journal: 12, magazine: 8, album: 6, livre: 12, carte: 12, canette: 24, bouteille: 12, brique: 18, ticket: 40, paquet: 30, cahier: 16, latte: 20, blister: 20, tablette: 20, mug: 12, gobelet: 18 };
/** Écart entre deux exemplaires l'un derrière l'autre. */
const GAP: Partial<Record<Shape, number>> = { journal: 0.004, magazine: 0.012, album: 0.03, carte: 0.004, cahier: 0.012, latte: 0.016, ticket: 0.014, drapeau: 0.03, livre: 0.012, blister: 0.012 };
const STACKED: Shape[] = ['boite', 'canette', 'brique', 'mug', 'gobelet'];

/** Position de chaque exemplaire dans son emplacement : x à droite, y vers le haut, z vers l'avant. On garnit d'abord le devant. */
export interface Spot { x: number; y: number; z: number }
const layoutCache = new Map<string, Spot[]>();
export function layout(p: string, t: FurnitureId, slot: number): Spot[] {
  const key = `${p}:${t}:${slot}`;
  let spots = layoutCache.get(key);
  if (spots) return spots;
  const g = slotsOf(t)[slot];
  const { shape } = product(p);
  const [w, h, d] = SHAPES[shape];
  const cols = Math.max(1, Math.floor((g.w - 0.01) / (w + 0.012)));
  const stepZ = d + (GAP[shape] ?? 0.01);
  const rows = Math.max(1, Math.floor((g.d + 0.02) / stepZ));
  const layers = STACKED.includes(shape) ? Math.max(1, Math.floor(g.h / (h + 0.002))) : 1;
  const stepX = Math.min(w + 0.05, g.w / cols);
  const max = Math.min(MOST[shape] ?? 99, cols * rows * layers);
  spots = [];
  for (let row = 0; row < rows; row++)
    for (let layer = 0; layer < layers; layer++)
      for (let col = 0; col < cols && spots.length < max; col++)
        spots.push({ x: (col - (cols - 1) / 2) * stepX, y: layer * (h + 0.001), z: g.d / 2 - d / 2 - row * stepZ });
  layoutCache.set(key, spots);
  return spots;
}
export const capacity = (p: string, t: FurnitureId, slot: number) => layout(p, t, slot).length;
export const accepts = (t: FurnitureId, p: string) => furnitureDef(t).accepts.includes(product(p).store);

/** Coin où se tient un client (ou un employé) pour se servir à cet emplacement : [x, z, angle]. */
export function spotFor(f: Placed, slot: number): [number, number, number] {
  const def = furnitureDef(f.t);
  const g = slotsOf(f.t)[slot];
  const side = g?.side ?? 0;
  const half = side % 2 ? def.w / 2 : def.d / 2;
  // Décalage latéral de l'emplacement, vu depuis sa face.
  const along = g ? g.x * COS[side] - g.z * SIN[side] : 0;
  const [lx, lz] = toWorld({ x: 0, z: 0, r: side }, along, half + 0.5);
  const [x, z] = toWorld(f, lx, lz);
  return [x, z, angleOf(f.r + side + 2)];
}
/** Places au comptoir : le client devant, le caissier derrière. */
export function tillSpots(f: Placed): { customer: [number, number, number]; cashier: [number, number, number] } {
  const d = furnitureDef(f.t).d / 2;
  const [cx, cz] = toWorld(f, 0.35, d + 0.5);
  const [bx, bz] = toWorld(f, 0.35, -d - 0.42);
  return { customer: [cx, cz, angleOf(f.r + 2)], cashier: [bx, bz, angleOf(f.r)] };
}

/** Carton rangé ou colis posé sur un meuble : position dans le monde. */
export function shelfSpot(f: Placed, i: number): [number, number, number] {
  const [x, y, z] = (f.t === 'colis' ? PARCEL_SPOTS : RACK_SPOTS)[i] ?? [0, 0, 0];
  const [wx, wz] = toWorld(f, x, z);
  return [wx, y, wz];
}

/* ---- Murs et zones ------------------------------------------------------- */

/** Murs pleins, pour les collisions et le calcul des chemins. */
export function wallsOf(size: number): Rect[] {
  const w = shopWidth(size);
  const door = { a: DOOR.x - DOOR.w / 2, b: DOOR.x + DOOR.w / 2 };
  const back = { a: BACK_DOOR.x - BACK_DOOR.w / 2, b: BACK_DOOR.x + BACK_DOOR.w / 2 };
  return [
    { x0: -WALL, x1: 0, z0: BACK.z0 - WALL, z1: DEPTH + WALL },
    { x0: w, x1: w + WALL, z0: -WALL, z1: DEPTH + WALL },
    { x0: -WALL, x1: door.a, z0: DEPTH, z1: DEPTH + WALL },
    { x0: door.b, x1: w + WALL, z0: DEPTH, z1: DEPTH + WALL },
    { x0: -WALL, x1: back.a, z0: -WALL, z1: 0 },
    { x0: back.b, x1: w + WALL, z0: -WALL, z1: 0 },
    { x0: BACK.x1, x1: BACK.x1 + WALL, z0: BACK.z0 - WALL, z1: 0 },
    { x0: BACK.x0 - WALL, x1: BACK.x1 + WALL, z0: BACK.z0 - WALL, z1: BACK.z0 },
  ];
}
/** Obstacles du trottoir et limites du quartier, pour les joueurs. */
/** `open` : la place d'en face est ouverte, le bord du trottoir est géré par `squareBlocks`. */
export function streetBlocks(size: number, open = false): Rect[] {
  const w = shopWidth(size);
  return [
    { x0: -40, x1: -WALL, z0: DEPTH, z1: DEPTH + WALL },
    { x0: w + WALL, x1: 60, z0: DEPTH, z1: DEPTH + WALL },
    ...(open ? [] : [{ x0: -40, x1: 60, z0: SIDEWALK.z1 - 0.1, z1: SIDEWALK.z1 + 1 }]),
    { x0: -12, x1: -11, z0: DEPTH, z1: 13 },
    { x0: w + 8, x1: w + 9, z0: DEPTH, z1: 13 },
    rect(FRITKOT.x, FRITKOT.z, FRITKOT.w, FRITKOT.d),
    rect(BIN.x, BIN.z, BIN.w, BIN.d),
    rect(BIKE.x, BIKE.z, BIKE.w, BIKE.d),
  ];
}
export const shopZone = (size: number): Rect => ({ x0: 0, z0: 0, x1: shopWidth(size), z1: DEPTH });
export const backZone: Rect = { ...BACK };

/** Passages à garder libres devant les portes. */
export const doorways: Rect[] = [
  { x0: DOOR.x - DOOR.w / 2, x1: DOOR.x + DOOR.w / 2, z0: DEPTH - 1.1, z1: DEPTH },
  { x0: BACK_DOOR.x - BACK_DOOR.w / 2, x1: BACK_DOOR.x + BACK_DOOR.w / 2, z0: -WALL, z1: 0.75 },
  { x0: BACK_DOOR.x - BACK_DOOR.w / 2, x1: BACK_DOOR.x + BACK_DOOR.w / 2, z0: -WALL - 0.8, z1: -WALL },
];

/** Cercle (joueur) repoussé hors des rectangles. */
export function collide(x: number, z: number, radius: number, blocks: Rect[]): [number, number] {
  for (let pass = 0; pass < 3; pass++) {
    let moved = false;
    for (const b of blocks) {
      const nx = Math.max(b.x0, Math.min(x, b.x1));
      const nz = Math.max(b.z0, Math.min(z, b.z1));
      const dx = x - nx;
      const dz = z - nz;
      const d2 = dx * dx + dz * dz;
      if (d2 >= radius * radius) continue;
      moved = true;
      if (d2 > 1e-9) {
        const d = Math.sqrt(d2);
        x = nx + (dx / d) * radius;
        z = nz + (dz / d) * radius;
      } else {
        // Centre dans l'obstacle : on sort par le côté le plus proche.
        const out = [x - b.x0, b.x1 - x, z - b.z0, b.z1 - z];
        const side = out.indexOf(Math.min(...out));
        if (side === 0) x = b.x0 - radius;
        else if (side === 1) x = b.x1 + radius;
        else if (side === 2) z = b.z0 - radius;
        else z = b.z1 + radius;
      }
    }
    if (!moved) break;
  }
  return [x, z];
}
