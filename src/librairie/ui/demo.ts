/** La librairie du menu : un magasin bien rempli, qui vit tout seul derrière les boutons. */
import type { CityId } from '../data/cities';
import type { FurnitureId } from '../data/furniture';
import { STAFF_BASE } from '../data/people';
import { LICENCES, PRODUCTS, inSeason } from '../data/products';
import { hireStaff } from '../sim/staff';
import { seeded } from '../sim/rng';
import { accepts, capacity } from '../sim/space';
import { makeFurniture, newGame, today } from '../sim/state';
import type { GameState, Quarter } from '../sim/types';

const PLAN: [FurnitureId, number, number, Quarter][] = [
  ['murmag', 0.21, 1.6, 1], ['murmag', 0.21, 3.3, 1], ['etagere', 5.6, 0.28, 0], ['gondole', 3.2, 4.2, 1], ['colonne', 5, 7.3, 0], ['tourniquet', 2.2, 2.6, 0], ['armoire', 7.2, 5.9, 3], ['tapis', 4.4, 2.3, 0],
];
/** Remplit tous les rayons avec ce qui s'y range. */
export function stockUp(s: GameState, fill = 0.85) {
  const { md } = today(s);
  let k = 0;
  for (const f of Object.values(s.furniture))
    f.s.forEach((slot, i) => {
      const list = PRODUCTS.filter((p) => accepts(f.t, p.id) && inSeason(p, md) && s.eco.licences.includes(p.licence));
      if (!list.length) return;
      const p = list[k++ % list.length];
      slot.p = p.id;
      slot.n = Math.max(1, Math.round(capacity(p.id, f.t, i) * (fill - (k % 4) * 0.12)));
    });
}
export function demoShop(name: string, city: CityId, start: string): GameState {
  const s = newGame({ id: 'vitrine', name, city, start, seed: 'vitrine' });
  s.eco.licences = LICENCES.map((l) => l.id);
  s.eco.xp = 4000;
  s.eco.rep = 80;
  s.tuto = -1;
  s.boxes = {};
  for (const [t, x, z, r] of PLAN) makeFurniture(s, t, x, z, r);
  stockUp(s);
  const e = hireStaff(s, 'caissier', seeded('vitrine'));
  e.look = STAFF_BASE + 1;
  Object.assign(s.env, { phase: 'ouvert', minute: 9.5 * 60, weather: 'soleil', nextCustomer: 1 });
  return s;
}
