/** Ce que le joueur vise, ce que l'aide lui propose, et où se pose un meuble. */
import { describe, expect, it } from 'vitest';
import { FURNITURE, type FurnitureId, PARCEL_SPOTS, RACK_SPOTS, furnitureDef } from '../data/furniture';
import { PRODUCTS, product } from '../data/products';
import { choiceFor } from '../sim/actions';
import { adviceFor, demandOf, restockPlan } from '../sim/advice';
import { backToWall, snapPlace } from '../sim/build';
import { apply, orderCost, placementError } from '../sim/commands';
import { type Ray, SIGN, type Target, floorPoint, pick, pickFurniture } from '../sim/pick';
import { BIN, BOX, DEPTH, WALL, accepts, capacity, shelfSpot, shopWidth, slotsOf, tillSpots } from '../sim/space';
import { addBox, makeFurniture, newGame, newPlayer } from '../sim/state';
import type { Furniture, GameState, Quarter } from '../sim/types';

const EYE = 1.62;
const empty = { box: false, parcel: false };
const game = () => {
  const s = newGame({ id: 'test', name: 'Chez Test', city: 'namur', start: '2027-01-04', seed: 'graine' });
  s.players.a = newPlayer('a', 'Alix', '#f00', null);
  return s;
};
/** Magasin vide, pour tester un meuble à la fois. */
const bare = () => { const s = game(); s.furniture = {}; s.boxes = {}; s.parcels = {}; s.tills = {}; s.eco.size = 2; return s; };
const ray = (x: number, z: number, to: [number, number, number], y = EYE): Ray => {
  const d = [to[0] - x, to[1] - y, to[2] - z];
  const n = Math.hypot(...d);
  return { ox: x, oy: y, oz: z, dx: d[0] / n, dy: d[1] / n, dz: d[2] / n };
};
const world = (f: Furniture, x: number, z: number): [number, number] => { const a = (f.r * Math.PI) / 2; return [f.x + x * Math.cos(a) + z * Math.sin(a), f.z - x * Math.sin(a) + z * Math.cos(a)]; };

describe('viser', () => {
  it('atteint chaque emplacement de chaque meuble, dans les quatre sens', () => {
    for (const d of FURNITURE.filter((f) => f.shelves))
      for (const r of [0, 1, 2, 3] as Quarter[]) {
        const s = bare();
        const f = makeFurniture(s, d.id, 5, 4, r);
        slotsOf(d.id).forEach((g, i) => {
          const a = (r * Math.PI) / 2 + (g.side * Math.PI) / 2;
          // On regarde le devant de la planche, là où sont les articles.
          const [cx, cz] = world(f, g.x, g.z);
          const [x, z] = [cx + (Math.sin(a) * g.d) / 2, cz + (Math.cos(a) * g.d) / 2];
          // Les planches du bas se voient mieux en reculant d'un pas.
          const seen = [1, 1.4, 1.8].filter((back) => { const t = pick(s, ray(x + Math.sin(a) * back, z + Math.cos(a) * back, [x, g.y + g.h * 0.4, z]), 0, { box: true, parcel: false }); return t?.k === 'slot' && t.i === i; });
          expect(seen, `${d.id} ${i} tourné ${r}`).toContain(1.8);
          if (g.y > 0.5) expect(seen, `${d.id} ${i} tourné ${r}`).toHaveLength(3);
        });
      }
  });
  it('prend les cartons de la réserve et les colis de leur étagère', () => {
    for (const r of [0, 1, 2, 3] as Quarter[]) {
      const s = bare();
      const rack = makeFurniture(s, 'rack', 5, 2, r);
      const shelf = makeFurniture(s, 'colis', 5, 6, r);
      const a = (r * Math.PI) / 2;
      RACK_SPOTS.forEach((_, i) => {
        const box = addBox(s, 'cuberdon', 12, { k: 'rack', f: rack.id, i });
        const [x, y, z] = shelfSpot(rack, i);
        for (const back of [1, 1.4]) expect(pick(s, ray(x + Math.sin(a) * back, z + Math.cos(a) * back, [x, y + BOX.h / 2, z]), 0, empty), `carton ${i}`).toEqual({ k: 'box', id: box.id });
      });
      PARCEL_SPOTS.forEach((_, i) => {
        s.parcels[`p${i}`] = { id: `p${i}`, n: 100 + i, at: { k: 'etagere', f: shelf.id, i }, for: null };
        const [x, y, z] = shelfSpot(shelf, i);
        expect(pick(s, ray(x + Math.sin(a) * 1.2, z + Math.cos(a) * 1.2, [x, y + 0.15, z]), 0, empty), `colis ${i}`).toEqual({ k: 'parcel', id: `p${i}` });
      });
    }
  });
  it('range un carton dans une place libre du rayonnage', () => {
    const s = bare();
    const rack = makeFurniture(s, 'rack', 5, 2, 0);
    RACK_SPOTS.forEach((_, i) => {
      const [x, y, z] = shelfSpot(rack, i);
      expect(pick(s, ray(x, z + 1.3, [x, y + 0.2, z]), 0, { box: true, parcel: false })).toEqual({ k: 'rack', f: rack.id, i });
    });
  });
  it('voit le panneau des deux côtés du mur, mais rien à travers', () => {
    const s = game();
    for (const z of [DEPTH - 1.2, DEPTH + WALL + 1.2]) expect(pick(s, ray(SIGN.x - 0.2, z, [SIGN.x, SIGN.y, DEPTH + WALL / 2]), 0, empty)).toEqual({ k: 'sign' });
    const pack = Object.values(s.boxes).find((b) => b.at.k === 'sol')!;
    if (pack.at.k !== 'sol') throw new Error('paquet attendu au sol');
    expect(pick(s, ray(pack.at.x, pack.at.z + 1.2, [pack.at.x, 0.1, pack.at.z]), 0, empty)).toEqual({ k: 'box', id: pack.id });
    // Depuis l'intérieur, le mur sous la vitrine cache les journaux du trottoir.
    expect(pick(s, ray(pack.at.x, DEPTH - 0.5, [pack.at.x, 0.1, pack.at.z]), 0, empty)?.k).not.toBe('box');
  });
  it('trouve la caisse, la bulle à papier et le sol', () => {
    const s = game();
    const till = Object.values(s.furniture).find((f) => f.t === 'comptoir')!;
    const [x, z] = tillSpots(till).cashier;
    expect(pick(s, ray(x, z, [till.x, 1, till.z]), 0, empty)).toEqual({ k: 'till', f: till.id });
    expect(pick(s, ray(BIN.x + 0.5, BIN.z + 1.9, [BIN.x, 0.9, BIN.z]), 0, empty)).toEqual({ k: 'bin' });
    expect(pick(s, ray(3, 4, [3, 0, 5.2]), 0, { box: true, parcel: false })?.k).toBe('floor');
    const at = floorPoint(ray(3, 4, [3, 0, 5.2]));
    expect(at.x).toBeCloseTo(3);
    expect(at.z).toBeCloseTo(5.2);
  });
  it('vise un meuble entier en mode aménagement, même un tapis', () => {
    const s = bare();
    const rug = makeFurniture(s, 'tapis', 5, 4, 0);
    const plant = makeFurniture(s, 'plante', 2, 4, 0);
    expect(pickFurniture(s, ray(5, 6.2, [5, 0, 4]))).toBe(rug.id);
    expect(pickFurniture(s, ray(2, 6, [2, 0.8, 4]))).toBe(plant.id);
    expect(pickFurniture(s, ray(2, 6, [2, EYE, 8]))).toBeNull();
  });
});

describe('aide', () => {
  const help = (s: GameState, t: Target) => choiceFor(s, 'a', t, 0);
  it('propose toujours une action acceptée par le moteur', () => {
    const s = game();
    const act = (t: Target, which: 'main' | 'alt' = 'main') => {
      const cmd = help(s, t)?.[which]?.cmd;
      expect(cmd, JSON.stringify(t)).toBeTruthy();
      expect(apply(s, 'a', cmd!)).toMatchObject({ ok: true });
    };
    const pack = Object.values(s.boxes).find((b) => b.at.k === 'sol')!;
    const rack = Object.values(s.furniture).find((f) => f.t === 'presentoir')!;
    act({ k: 'box', id: pack.id });
    act({ k: 'slot', f: rack.id, i: 0 });
    act({ k: 'slot', f: rack.id, i: 0 }, 'alt');
    while (s.boxes[pack.id].n) act({ k: 'slot', f: rack.id, i: 0 });
    act({ k: 'bin' });
    expect(s.stats.recycled).toBe(1);
    act({ k: 'sign' });
    expect(s.env.phase).toBe('ouvert');
  });
  it('explique pourquoi un rayon ne convient pas', () => {
    const s = game();
    const sweets = Object.values(s.boxes).find((b) => b.at.k === 'rack')!;
    expect(apply(s, 'a', { k: 'take', box: sweets.id }).ok).toBe(true);
    const rack = Object.values(s.furniture).find((f) => f.t === 'presentoir')!;
    const c = help(s, { k: 'slot', f: rack.id, i: 0 })!;
    expect(c.main).toBeNull();
    expect(c.why).toBeTruthy();
  });
});

describe('aménager', () => {
  it('colle un meuble au mur et contre son voisin', () => {
    const s = bare();
    const d = furnitureDef('etagere');
    const a = snapPlace(s, 'etagere', 4, 0.4, 0);
    expect(placementError(s, 'etagere', a.x, a.z, 0)).toBeNull();
    expect(a.z - d.d / 2).toBeLessThan(0.1);
    makeFurniture(s, 'etagere', a.x, a.z, 0);
    const b = snapPlace(s, 'etagere', a.x + d.w + 0.08, 0.4, 0);
    expect(b.x - a.x).toBeCloseTo(d.w, 1);
    expect(placementError(s, 'etagere', b.x, b.z, 0)).toBeNull();
  });
  it('tourne le dos du meuble vers le mur le plus proche', () => {
    const s = bare();
    const w = shopWidth(s.eco.size);
    expect([backToWall(s, 4, 0.5), backToWall(s, 0.4, 4), backToWall(s, w - 0.4, 4)]).toEqual([0, 1, 3]);
  });
  it('ne propose jamais une place refusée quand il reste de l’espace', () => {
    const s = bare();
    for (const t of ['gondole', 'frigo', 'plante'] as FurnitureId[])
      for (let x = 2; x < 9; x += 0.37) { const p = snapPlace(s, t, x, 4.5, 0); expect(placementError(s, t, p.x, p.z, 0), `${t} ${x}`).toBeNull(); }
  });
});

describe('conseils', () => {
  it('réassortit les rayons sans dépasser le budget', () => {
    const s = game();
    const shelf = Object.values(s.furniture).find((f) => f.t === 'etagere')!;
    PRODUCTS.filter((p) => accepts('etagere', p.id) && p.licence === 'bonbons').slice(0, 5).forEach((p, i) => { shelf.s[i] = { p: p.id, n: i ? 1 : capacity(p.id, 'etagere', i) }; });
    s.boxes = {};
    const plan = restockPlan(s, 30000);
    expect(plan.length).toBeGreaterThan(0);
    expect(plan.some(([p]) => p === shelf.s[0].p)).toBe(false);
    expect(orderCost(s, plan).goods).toBeLessThanOrEqual(30000);
    for (const [p, n] of restockPlan(s, 2500)) expect(product(p).cost * product(p).box * n).toBeLessThanOrEqual(2500);
    expect(restockPlan(s, 0)).toEqual([]);
    // Une grosse journée demande plus que des rayons pleins ; ce qui a manqué compte aussi.
    const calm = Object.fromEntries(restockPlan(s, 1e9));
    const [id] = Object.keys(calm);
    const busy = Object.fromEntries(restockPlan(s, 1e9, demandOf({ sold: { [id]: 90 }, missing: { [id]: 10 } })));
    expect(busy[id] * product(id).box).toBeGreaterThanOrEqual(100);
    expect(busy[id]).toBeGreaterThan(calm[id]);
  });
  it('signale une licence sans meuble', () => {
    const s = game();
    expect(adviceFor(s).some((a) => a.icon === '🪑')).toBe(false);
    s.eco.licences.push('colis');
    expect(adviceFor(s).some((a) => a.icon === '🪑' && a.tab === 'meubles')).toBe(true);
  });
});
