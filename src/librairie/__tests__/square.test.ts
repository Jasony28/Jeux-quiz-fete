import { describe, expect, it } from 'vitest';
import { LICENCES, PRODUCTS } from '../data/products';
import { xpForLevel } from '../data/progression';
import { SKILLS } from '../data/skills';
import { BOOKS, PROJECTS, type ProjectId } from '../data/square';
import { TROPHIES } from '../data/trophies';
import { decode, encode } from '../net/codec';
import { adviceFor } from '../sim/advice';
import { apply } from '../sim/commands';
import { spawnCustomer } from '../sim/customers';
import { boosts, expectedCustomers } from '../sim/demand';
import { pick } from '../sim/pick';
import { seeded } from '../sim/rng';
import { pointsEarned } from '../sim/skills';
import { SIDEWALK, collide, streetBlocks } from '../sim/space';
import { BENCHES, CROSSING, SPOTS, SQUARE, TREES, built, builtProjects, onCrossing, squareBlocks, squareKey, squarePoints, underway, visitGift, visited } from '../sim/square';
import { newGame, newPlayer } from '../sim/state';
import { tick } from '../sim/tick';
import { countOf } from '../sim/trophies';
import type { Command, GameState } from '../sim/types';
import { upgrade } from '../sim/upgrade';
import { Bot } from './bot';

const game = () => {
  const s = newGame({ id: 'test', name: 'Chez Test', city: 'namur', start: '2027-01-04', seed: 'graine' });
  s.players.a = newPlayer('a', 'Alix', '#f00', null);
  s.players.b = newPlayer('b', 'Basile', '#00f', null);
  return s;
};
/** Une partie riche et avancée : tout peut être financé. */
const rich = () => { const s = game(); s.eco.money = 20_000_000; s.eco.xp = xpForLevel(30); return s; };
const ok = (s: GameState, cmd: Command, pid = 'a') => { const r = apply(s, pid, cmd); if (!r.ok) throw new Error(`${cmd.k} : ${r.why}`); };
const why = (s: GameState, cmd: Command, pid = 'a') => { const r = apply(s, pid, cmd); return r.ok ? '' : r.why; };
const withSquare = (s: GameState, ...ids: ProjectId[]) => { for (const id of ids) s.square[id] = { paid: 1, day: s.env.day }; return s; };
const ALL = PROJECTS.map((x) => x.id);
/** Le robot joue jusqu'au lendemain matin. */
function nextMorning(s: GameState) {
  const day = s.env.day;
  const bot = new Bot(s, { extras: false });
  const rnd = seeded('journée');
  for (let i = 0; s.env.day === day; i++) { if (i > 26000) throw new Error('Journée sans fin'); tick(s, 0.1, rnd); bot.act(); }
}

describe('la place du quartier', () => {
  it('les projets vont du moins cher au plus cher, et leurs effets visent des rayons qui existent', () => {
    const tags = new Set<string>([...PRODUCTS.flatMap((p) => p.tags), ...LICENCES.map((l) => l.id)]);
    expect(new Set(ALL).size).toBe(PROJECTS.length);
    for (const [i, x] of PROJECTS.entries()) {
      if (i) { expect(x.cost).toBeGreaterThan(PROJECTS[i - 1].cost); expect(x.level).toBeGreaterThan(PROJECTS[i - 1].level); }
      for (const t of Object.keys(x.gains.boost ?? {})) expect(tags.has(t), `${x.id} → ${t}`).toBe(true);
      expect(Object.keys(x.gains).length, x.id).toBeGreaterThan(0);
    }
    expect(new Set(BOOKS).size).toBe(BOOKS.length);
  });

  it('on paie en plusieurs fois, et le projet ouvre le lendemain matin', () => {
    const s = game();
    s.eco.money = 200_000;
    expect(why(s, { k: 'fund', id: 'paves', v: 50_000 })).toBe('Dès le niveau 6.');
    s.eco.xp = xpForLevel(12);
    expect(why(s, { k: 'fund', id: 'bancs', v: 50_000 })).toBe('D’abord une vraie place.');
    expect(why(s, { k: 'fund', id: 'paves', v: 0 })).toBe('Rien à verser.');
    ok(s, { k: 'fund', id: 'paves', v: 50_000 });
    expect(s.square.paves).toEqual({ paid: 50_000, day: 0 });
    expect(s.eco.money).toBe(150_000);
    // Le dernier versement ne prend que ce qui manque.
    ok(s, { k: 'fund', id: 'paves', v: 999_999 }, 'b');
    expect(s.eco.money).toBe(50_000);
    expect([built(s, 'paves'), underway(s, 'paves'), squarePoints(s)]).toEqual([false, true, 0]);
    expect(why(s, { k: 'fund', id: 'paves', v: 100 })).toBe('Ce projet est déjà payé.');
    // Les travaux suffisent pour passer au projet suivant.
    ok(s, { k: 'fund', id: 'bancs', v: 10_000 });
    expect(why(s, { k: 'fund', id: 'bancs', v: 240_000 })).toContain('caisse');
    const before = pointsEarned(s);
    s.events = [];
    nextMorning(s);
    expect([built(s, 'paves'), underway(s, 'paves'), squareKey(s)]).toEqual([true, false, '2000000000']);
    expect(pointsEarned(s)).toBeGreaterThan(before);
    expect(countOf(s, 'projects')).toBe(1);
  }, 30_000);

  it('chaque projet change le jeu', () => {
    const base = rich();
    const calm = expectedCustomers(base);
    expect(expectedCustomers(withSquare(rich(), 'paves'))).toBeCloseTo(calm * 1.03, 5);
    expect(expectedCustomers(withSquare(rich(), 'guirlandes'))).toBeCloseTo(calm * 1.05, 5);
    // Le kiosque n'attire que le week-end (le 9 janvier 2027 est un samedi).
    const band = withSquare(rich(), 'kiosque');
    expect(expectedCustomers(band)).toBeCloseTo(calm, 5);
    const [sat, satBand] = [rich(), withSquare(rich(), 'kiosque')];
    sat.env.day = satBand.env.day = 6;
    expect(expectedCustomers(satBand)).toBeCloseTo(expectedCustomers(sat) * 1.18, 5);
    expect(boosts(withSquare(rich(), 'boite')).romans / (boosts(rich()).romans ?? 1)).toBeCloseTo(1.25, 5);
    const mood = (s: GameState) => { spawnCustomer(s, seeded('client')); return Object.values(s.customers)[0].mood; };
    expect(mood(withSquare(rich(), 'bancs'))).toBe(mood(rich()) + 4);
    // Toute la place : nettement plus de monde, sans doubler la clientèle.
    const all = withSquare(rich(), ...ALL);
    expect(expectedCustomers(all) / calm).toBeGreaterThan(1.2);
    expect(expectedCustomers(all) / calm).toBeLessThan(1.5);
    expect(squarePoints(all)).toBe(PROJECTS.reduce((n, x) => n + x.points, 0));
  });

  it('avec la place, il y a assez de points pour tout l’arbre', () => {
    const tree = SKILLS.reduce((n, x) => n + x.steps.reduce((a) => a + x.cost, 0), 0);
    const points = squarePoints(withSquare(rich(), ...ALL)) + TROPHIES.reduce((n, t) => n + (t.points ?? 1), 0);
    expect(points).toBeGreaterThan(tree * 0.6);
  });

  it('une petite action par jour et par joueur', () => {
    const s = withSquare(rich(), ...ALL);
    expect(why(game(), { k: 'visit', id: 'boite' })).toBe('Rien à faire ici pour l’instant.');
    expect(why(s, { k: 'visit', id: 'bancs' })).toBe('Rien à faire ici pour l’instant.');
    const xp = s.eco.xp;
    ok(s, { k: 'visit', id: 'boite' });
    expect(s.books).toHaveLength(1);
    expect(s.eco.xp).toBe(xp + 15);
    expect([visited(s, 'boite', 'a'), visited(s, 'boite', 'b')]).toEqual([true, false]);
    expect(why(s, { k: 'visit', id: 'boite' })).toContain('Reviens demain');
    ok(s, { k: 'visit', id: 'boite' }, 'b');
    expect(new Set(s.books).size).toBe(2);
    const money = s.eco.money;
    const gift = visitGift(s, 'fontaine', 'a')!;
    ok(s, { k: 'visit', id: 'fontaine' });
    expect(s.eco.money - money).toBe(gift.cash);
    spawnCustomer(s, seeded('client'));
    const c = Object.values(s.customers)[0];
    const mood = c.mood;
    ok(s, { k: 'visit', id: 'kiosque' });
    expect(c.mood).toBe(Math.min(100, mood + 8));
    // Vingt jours de trouvailles complètent la collection, sans doublon.
    for (let d = 0; d < 20; d++) { s.env.day++; s.env.visits = []; ok(s, { k: 'visit', id: 'boite' }); }
    expect(new Set(s.books).size).toBe(BOOKS.length);
    expect(s.books).toHaveLength(BOOKS.length);
  });

  it('on ne traverse la rue que par le passage piéton, une fois la place ouverte', () => {
    const closed = rich();
    const open = withSquare(rich(), ...ALL);
    const blocks = (s: GameState) => [...streetBlocks(s.eco.size, built(s, 'paves')), ...squareBlocks(s)];
    /** Un joueur tient-il debout ici sans être repoussé ? */
    const ok2 = (s: GameState, x: number, z: number) => { const [a, b] = collide(x, z, 0.28, blocks(s)); return Math.hypot(a - x, b - z) < 1e-6; };
    const mid = (CROSSING.x0 + CROSSING.x1) / 2;
    // Avant : le bord du trottoir arrête tout le monde.
    expect(ok2(closed, mid, SIDEWALK.z1 + 0.3)).toBe(false);
    for (let z = SIDEWALK.z1 - 1; z < SQUARE.z0 + 1.5; z += 0.1) expect(ok2(open, mid, z), `z ${z.toFixed(1)}`).toBe(true);
    for (const x of [-10, 2, 6, 13, 25]) expect(ok2(open, x, 15), `x ${x}`).toBe(false);
    expect([onCrossing({ x: mid, z: 15 }), onCrossing({ x: mid, z: 10 }), onCrossing({ x: 2, z: 15 })]).toEqual([true, false, false]);
    // On peut aller partout où il y a quelque chose à faire, et aucun objet n'en chevauche un autre.
    const start: [number, number] = [mid, 20];
    const key = (x: number, z: number) => `${Math.round(x * 4)},${Math.round(z * 4)}`;
    const seen = new Set([key(...start)]);
    const queue = [start];
    while (queue.length) { const [x, z] = queue.pop()!; for (const [dx, dz] of [[0.25, 0], [-0.25, 0], [0, 0.25], [0, -0.25]]) { const [a, b] = [x + dx, z + dz]; const k = key(a, b); if (!seen.has(k) && b > 18.7 && ok2(open, a, b)) { seen.add(k); queue.push([a, b]); } } }
    const near = (id: ProjectId) => [...seen].some((k) => { const [x, z] = k.split(',').map((n) => Number(n) / 4); return Math.hypot(x - SPOTS[id].x, z - SPOTS[id].z) < 2.6; });
    for (const x of PROJECTS) if (x.visit) expect(near(x.id), x.id).toBe(true);
    for (const [x, z] of [...BENCHES, ...TREES]) expect(x > SQUARE.x0 && x < SQUARE.x1 && z > SQUARE.z0 && z < SQUARE.z1).toBe(true);
  });

  it('on vise la boîte à livres depuis la place, pas depuis le magasin', () => {
    const s = withSquare(rich(), ...ALL);
    const at = SPOTS.boite;
    const aim = (x: number, z: number) => { const d = Math.hypot(at.x - x, at.z - z); return pick(s, { ox: x, oy: 1.5, oz: z, dx: (at.x - x) / d, dy: 0, dz: (at.z - z) / d }, s.env.clock, { box: false, parcel: false }); };
    expect(aim(at.x, at.z - 1.4)).toEqual({ k: 'place', id: 'boite' });
    expect(aim(at.x, 11)?.k).not.toBe('place');
  });

  it('la place voyage en coop et dans les sauvegardes, même anciennes', () => {
    const s = withSquare(rich(), 'paves', 'boite');
    ok(s, { k: 'visit', id: 'boite' });
    const back = decode(encode(s))!;
    expect([back.square, back.books, back.env.visits]).toEqual([s.square, s.books, s.env.visits]);
    const empty = decode(encode(game()))!;
    expect([empty.square, empty.books, empty.env.visits]).toEqual([{}, [], []]);
    const old = JSON.parse(JSON.stringify(game())) as Record<string, unknown> & { env: Record<string, unknown> };
    delete old.square; delete old.books; delete old.env.visits;
    const fresh = upgrade(old as unknown as GameState);
    expect([fresh.square, fresh.books, fresh.env.visits]).toEqual([{}, [], []]);
  });

  it('la tablette conseille la place quand tout le reste est acheté', () => {
    const s = rich();
    s.eco.licences = LICENCES.map((l) => l.id);
    s.eco.size = 99;
    expect(adviceFor(s).some((a) => a.tab === 'place')).toBe(true);
    for (const x of PROJECTS) s.square[x.id] = { paid: x.cost, day: 1 };
    expect(adviceFor(s).some((a) => a.tab === 'place')).toBe(false);
    expect(builtProjects(s)).toHaveLength(PROJECTS.length);
  });
});
