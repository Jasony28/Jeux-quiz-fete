/** Aménagement : où va le meuble que le joueur est en train de placer. */
import { type FurnitureId, furnitureDef } from '../data/furniture';
import { type Rect, backZone, footprint, rect, shopZone } from './space';
import type { GameState, Quarter } from './types';

/** Distance à laquelle un meuble vient se coller au mur ou à son voisin. */
const WALL_SNAP = 0.3;
const SIDE_SNAP = 0.14;
const STEP = 0.05;
/** Un filet d'air entre deux meubles : ils se touchent sans se chevaucher. */
const AIR = 0.005;

const near = (v: number, targets: number[], reach: number) => {
  let best = v;
  let dist = reach;
  for (const t of targets) if (Math.abs(t - v) < dist) { dist = Math.abs(t - v); best = t; }
  return best;
};
const contains = (r: Rect, x: number, z: number, margin: number) => x > r.x0 - margin && x < r.x1 + margin && z > r.z0 - margin && z < r.z1 + margin;

/** Point visé au sol → position du meuble : sur la grille, collé aux murs et aligné sur ses voisins. */
export function snapPlace(s: GameState, t: FurnitureId, x: number, z: number, r: Quarter, ignore?: string): { x: number; z: number } {
  const def = furnitureDef(t);
  const size = footprint({ t, x: 0, z: 0, r });
  const [hw, hd] = [size.x1, size.z1];
  const shop = shopZone(s.eco.size);
  const zone = contains(shop, x, z, 0.6) && z > -0.1 ? shop : contains(backZone, x, z, 0.4) ? backZone : shop;
  let px = Math.round(x / STEP) * STEP;
  let pz = Math.round(z / STEP) * STEP;
  if (!def.flat) {
    const mine = rect(px, pz, hw * 2, hd * 2);
    const [xs, zs]: [number[], number[]] = [[], []];
    for (const f of Object.values(s.furniture)) {
      if (f.id === ignore || furnitureDef(f.t).flat) continue;
      const o = footprint(f);
      // Côte à côte : bord contre bord, et le dos sur la même ligne.
      if (mine.z0 < o.z1 + 0.1 && mine.z1 > o.z0 - 0.1) { xs.push(o.x0 - hw - AIR, o.x1 + hw + AIR); zs.push(o.z0 + hd, o.z1 - hd); }
      if (mine.x0 < o.x1 + 0.1 && mine.x1 > o.x0 - 0.1) { zs.push(o.z0 - hd - AIR, o.z1 + hd + AIR); xs.push(o.x0 + hw, o.x1 - hw); }
    }
    px = near(px, xs, SIDE_SNAP);
    pz = near(pz, zs, SIDE_SNAP);
  }
  // Les murs l'emportent : jamais de meuble à moitié dehors.
  const wall = (v: number, a: number, b: number) => (v < a + WALL_SNAP ? a : v > b - WALL_SNAP ? b : v);
  px = wall(px, zone.x0 + hw, zone.x1 - hw);
  pz = wall(pz, zone.z0 + hd, zone.z1 - hd);
  return { x: Math.round(px * 1000) / 1000, z: Math.round(pz * 1000) / 1000 };
}

/** Le dos au mur le plus proche : la rotation proposée au départ. */
export function backToWall(s: GameState, x: number, z: number): Quarter {
  const shop = shopZone(s.eco.size);
  const zone = z < 0 ? backZone : shop;
  const gaps: [number, Quarter][] = [[z - zone.z0, 0], [x - zone.x0, 1], [zone.z1 - z, 2], [zone.x1 - x, 3]];
  return gaps.sort((a, b) => a[0] - b[0])[0][1];
}
