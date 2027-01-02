import { describe, expect, it } from 'vitest';
import { FEASTS, dateOf, feastStrength, feastsOn } from '../data/calendar';
import { CITIES } from '../data/cities';
import { DECORS, decorKey } from '../data/decor';
import { HAPPENINGS, happeningOf } from '../data/happenings';
import { NEIGHBOURS, findNeighbour } from '../data/neighbours';
import { STAFF_BASE } from '../data/people';
import { LICENCES, PRODUCTS, product } from '../data/products';
import { xpForLevel } from '../data/progression';
import { decode, encode } from '../net/codec';
import { apply, orderCost } from '../sim/commands';
import { queueSpots, spawnCustomer } from '../sim/customers';
import { crowdMax, expectedCustomers, happening, wishList } from '../sim/demand';
import { inspect, inspectionScore } from '../sim/inspection';
import { drawRequest, loadBike, renewRequests, requestCash, requestFor } from '../sim/requests';
import { seeded } from '../sim/rng';
import { adviceFor } from '../sim/advice';
import { behindCounter, lostCabinets, reachNote } from '../sim/reach';
import { addBox, charm, heldBox, makeFurniture, newGame, newPlayer, restock } from '../sim/state';
import { tick } from '../sim/tick';
import type { Command, Customer, GameState } from '../sim/types';
import { upgrade } from '../sim/upgrade';

const game = (city: Parameters<typeof newGame>[0]['city'] = 'namur', seed = 'graine') => {
  const s = newGame({ id: 'test', name: 'Chez Test', city, start: '2027-01-04', seed });
  s.players.a = newPlayer('a', 'Alix', '#f00', null);
  s.players.b = newPlayer('b', 'Basile', '#00f', null);
  return s;
};
const ok = (s: GameState, cmd: Command, pid = 'a') => { const r = apply(s, pid, cmd); if (!r.ok) throw new Error(`${cmd.k} : ${r.why}`); };
const why = (s: GameState, cmd: Command, pid = 'a') => { const r = apply(s, pid, cmd); return r.ok ? '' : r.why; };
const only = (s: GameState, t: string) => Object.values(s.furniture).find((f) => f.t === t)!;
/** Une partie dont le jour en cours a cet évènement. */
function onDay(id: string): GameState {
  for (let g = 0; g < 400; g++) {
    const s = game('namur', `rue${g}`);
    for (let day = 3; day < 60; day++) if (happeningOf(s.shop.seed, s.shop.start, day)?.id === id) { s.env.day = day; return s; }
  }
  throw new Error(`« ${id} » n’arrive jamais`);
}

describe('affluence', () => {
  it('le magasin contient plus de monde quand il grandit et quand l’équipe grandit', () => {
    const s = game();
    s.players = { a: s.players.a };
    const alone = crowdMax(s);
    s.eco.size = 3;
    expect(crowdMax(s)).toBe(alone * 2);
    s.players.b = newPlayer('b', 'Basile', '#00f', null);
    s.players.c = newPlayer('c', 'Chloé', '#0f0', null);
    expect(crowdMax(s)).toBe(alone * 2 + 8);
    // Les invités absents ne comptent pas.
    s.players.c.online = false;
    expect(crowdMax(s)).toBe(alone * 2 + 4);
  });
  it('magasin plein : les passants sont comptés, et la tablette propose d’agrandir', () => {
    const s = game();
    ok(s, { k: 'open' });
    while (Object.keys(s.customers).length < crowdMax(s)) spawnCustomer(s, seeded(`foule${Object.keys(s.customers).length}`));
    for (let i = 0; i < 12; i++) { s.env.nextCustomer = 0; for (const c of Object.values(s.customers)) { c.next = 1e9; c.move = null; } tick(s, 0.01, seeded('porte')); }
    expect(s.stats.full).toBeGreaterThan(8);
    expect(adviceFor(s).find((a) => a.tab === 'magasin')?.text).toMatch(/n’ont pas pu entrer/);
  });
  it('tous les bonus de passage comptent encore à haut niveau', () => {
    const s = game();
    s.eco.xp = xpForLevel(30);
    const base = expectedCustomers(s);
    s.skills.adresse = 3;
    expect(expectedCustomers(s) / base).toBeCloseTo(1.12, 2);
    // Mais le niveau seul n'attire pas sans fin : quinze niveaux de plus n'amènent presque personne.
    s.eco.rep = 100;
    const high = expectedCustomers(s);
    s.eco.xp = xpForLevel(45);
    expect(expectedCustomers(s) / high).toBeGreaterThan(1);
    expect(expectedCustomers(s) / high).toBeLessThan(1.15);
  });
  it('une longue file fait proposer un comptoir de plus, ou quelqu’un pour le tenir', () => {
    const s = game();
    s.eco.xp = xpForLevel(12);
    const till = Object.values(s.tills)[0];
    till.by = 'a';
    till.queue = ['x1', 'x2', 'x3', 'x4', 'x5'];
    expect(adviceFor(s).find((a) => a.icon === '🧾')?.tab).toBe('meubles');
    till.by = null;
    expect(adviceFor(s).find((a) => a.icon === '🧾')?.tab).toBe('equipe');
  });
});

describe('villes et fêtes', () => {
  it('chaque ville a des clients et un loyer', () => {
    expect(new Set(CITIES.map((c) => c.id)).size).toBe(CITIES.length);
    for (const c of CITIES) { expect(c.rent, c.id).toBeGreaterThan(0); expect(expectedCustomers(game(c.id)), c.id).toBeGreaterThan(8); }
  });
  it('les fêtes arrivent toutes dans l’année, dans leur ville, et ne boostent que ce qui se vend', () => {
    const tags = new Set<string>([...PRODUCTS.flatMap((p) => p.tags), ...LICENCES.map((l) => l.id)]);
    const seen = new Set<string>();
    for (const c of CITIES) for (let day = 1; day <= 365; day++) for (const f of feastsOn(dateOf('2027-01-04', day).iso, c.id)) {
      if (f.inDays === 0) seen.add(f.feast.id);
      const k = feastStrength(f);
      expect(k).toBeGreaterThanOrEqual(0);
      expect(k).toBeLessThanOrEqual(1);
    }
    expect(FEASTS.filter((f) => !seen.has(f.id)).map((f) => f.id)).toEqual([]);
    for (const f of FEASTS) for (const t of Object.keys(f.boost)) expect(tags.has(t), `${f.id} → ${t}`).toBe(true);
  });
});

describe('évènements du quartier', () => {
  it('ils arrivent tous, jamais les deux premiers jours, et jamais deux fois dans la semaine', () => {
    const seen = new Set<string>();
    for (let g = 0; g < 25; g++) {
      const days = Array.from({ length: 400 }, (_, i) => happeningOf(`g${g}`, '2027-01-04', i + 1)?.id ?? null);
      expect(days.slice(0, 2)).toEqual([null, null]);
      days.forEach((id, i) => { if (id) { seen.add(id); expect(days.slice(i + 1, i + 6)).not.toContain(id); } });
      const share = days.filter(Boolean).length / days.length;
      expect(share).toBeGreaterThan(0.3);
      expect(share).toBeLessThan(0.6);
    }
    expect(HAPPENINGS.filter((h) => !seen.has(h.id)).map((h) => h.id)).toEqual([]);
  });
  it('chacun change quelque chose, et ne parle que de rayons qui existent', () => {
    const tags = new Set<string>([...PRODUCTS.flatMap((p) => p.tags), ...LICENCES.map((l) => l.id)]);
    for (const h of HAPPENINGS) {
      expect(h.traffic || h.boost || h.crowd || h.rush || h.noCards || h.supplier || h.check, h.id).toBeTruthy();
      for (const t of Object.keys(h.boost ?? {})) expect(tags.has(t), `${h.id} → ${t}`).toBe(true);
      expect(h.lines.length, h.id).toBeGreaterThan(0);
    }
  });
  it('un groupe débarque au complet, à l’heure dite', () => {
    const h = HAPPENINGS.find((x) => x.rush)!;
    const s = onDay(h.id);
    ok(s, { k: 'open' });
    s.env.nextCustomer = Infinity;
    s.env.minute = h.rush!.at - 1;
    const rnd = seeded('groupe');
    const seen = new Set<string>();
    for (let t = 0; t < h.rush!.during + 30; t += 0.5) { tick(s, 0.5, rnd); for (const c of Object.values(s.customers)) if (c.type === h.rush!.type) seen.add(c.id); s.env.nextCustomer = Infinity; }
    expect(seen.size).toBe(h.rush!.n);
    expect(s.env.rush).toBe(h.rush!.n);
  });
  it('panne de bancontact : tout le monde paie en liquide', () => {
    const s = onDay(HAPPENINGS.find((x) => x.noCards)!.id);
    const till = Object.values(s.tills)[0];
    ok(s, { k: 'till', f: till.id });
    for (let i = 0; i < 40; i++) {
      const [x, z, a] = queueSpots(s, till.id)[0];
      const c: Customer = {
        ...spawnCustomer(s, seeded(`c${i}`), 'etudiant'), step: 'file', wishes: [], bag: ['cuberdon', 'cola', 'cola'], ask: null, thief: false, x, z, a, move: null, queued: s.env.clock,
      };
      s.customers = { [c.id]: c };
      till.queue = [c.id];
      tick(s, 0.05, seeded(`p${i}`));
      for (let k = 0; k < 3; k++) ok(s, { k: 'scan', i: k });
      expect(till.pay).toBe('liquide');
      ok(s, { k: 'change', v: till.given - till.due });
    }
  });
  it('le grossiste déstocke : 15 % de moins, et ça s’ajoute à la négociation', () => {
    const s = onDay('grossiste');
    const { full, goods } = orderCost(s, [['cuberdon', 4]]);
    expect(goods / full).toBeCloseTo(0.85, 3);
    s.skills = { negociation: 3 };
    expect(orderCost(s, [['cuberdon', 4]]).goods / full).toBeCloseTo(0.85 * 0.9, 3);
  });
  it('contrôle : une seule fois, et la note suit l’état du magasin', () => {
    const s = onDay('controle');
    for (const b of Object.values(s.boxes)) if (b.at.k === 'sol') delete s.boxes[b.id];
    expect(inspectionScore(s)).toBe(40);
    Object.assign(only(s, 'presentoir').s[0], { p: 'canape', n: 4 });
    expect(inspectionScore(s)).toBe(100);
    for (let i = 0; i < 3; i++) addBox(s, 'cuberdon', 5, { k: 'sol', x: 2 + i, y: 0, z: 3, r: 0 });
    expect(inspectionScore(s)).toBe(73);
    const [rep, money] = [s.eco.rep, s.eco.money];
    inspect(s);
    expect([s.eco.rep, s.eco.money]).toEqual([rep, money]);
    for (const b of Object.values(s.boxes)) delete s.boxes[b.id];
    ok(s, { k: 'open' });
    s.env.minute = HAPPENINGS.find((h) => h.id === 'controle')!.check! - 0.05;
    s.env.nextCustomer = Infinity;
    for (let i = 0; i < 50; i++) tick(s, 0.1, seeded('contrôle'));
    expect(s.events.filter((e) => e.k === 'bravo' && /inspectrice/.test(e.t ?? '')).length).toBe(1);
    expect(s.eco.money).toBeGreaterThan(money);
  });
});

describe('commandes du quartier', () => {
  it('chaque voisin veut des choses qui existent', () => {
    for (const n of NEIGHBOURS) expect(PRODUCTS.some((p) => n.wants.includes(p.licence) || p.tags.some((t) => n.wants.includes(t))), n.id).toBe(true);
  });
  it('rien au niveau 1, puis au plus trois à la fois, jamais deux fois le même voisin ni le même article', () => {
    const s = game();
    renewRequests(s);
    expect(s.requests).toEqual([]);
    s.eco.xp = xpForLevel(12);
    s.eco.licences = LICENCES.map((l) => l.id);
    for (let day = 2; day < 60; day++) {
      s.env.day = day;
      renewRequests(s);
      expect(s.requests.length).toBeLessThanOrEqual(3);
      expect(new Set(s.requests.map((r) => r.who)).size).toBe(s.requests.length);
      const asked = s.requests.flatMap((r) => r.lines.map((l) => l.p));
      expect(new Set(asked).size).toBe(asked.length);
      for (const p of asked) { expect(product(p).daily).toBeFalsy(); expect(product(p).adult).toBeFalsy(); }
      for (const r of s.requests) { expect(r.due).toBeGreaterThanOrEqual(day); expect(r.cash).toBeGreaterThan(0); }
    }
  });
  it('remplir le vélo paie, compte une fois, et refuse ce que personne n’a demandé', () => {
    const s = game();
    s.eco.xp = xpForLevel(3);
    const r = drawRequest(s, seeded('commande'))!;
    s.requests = [r];
    const [line] = r.lines;
    const other = PRODUCTS.find((p) => !r.lines.some((l) => l.p === p.id))!;
    expect(loadBike(s, 'a')).toMatchObject({ ok: false });
    const wrong = addBox(s, other.id, 3, { k: 'sol', x: 4, y: 0, z: 4, r: 0 });
    ok(s, { k: 'take', box: wrong.id });
    expect(why(s, { k: 'load' })).toMatch(/Personne n’a commandé/);
    const box = addBox(s, line.p, line.n + 2, { k: 'sol', x: 5, y: 0, z: 4, r: 0 });
    ok(s, { k: 'take', box: box.id }, 'b');
    const [money, rep, xp] = [s.eco.money, s.eco.rep, s.eco.xp];
    for (let i = 0; i < line.n; i++) { expect(requestFor(s, line.p)).toBe(r); ok(s, { k: 'load' }, 'b'); }
    expect(s.requests).toEqual([]);
    expect([s.eco.money - money, s.eco.xp - xp, s.stats.requests]).toEqual([requestCash(s, r), r.xp, 1]);
    expect(s.eco.rep).toBeGreaterThan(rep);
    expect(heldBox(s, 'b')!.n).toBe(2);
    expect(why(s, { k: 'load' }, 'b')).toMatch(/n’attend rien/);
    expect(findNeighbour(r.who).name.length).toBeGreaterThan(2);
  });
  it('une commande en retard s’en va le matin', () => {
    const s = game();
    s.eco.xp = xpForLevel(3);
    s.requests = [{ ...drawRequest(s, seeded('tard'))!, due: 1 }];
    const id = s.requests[0].id;
    s.env.day = 2;
    renewRequests(s);
    expect(s.requests.some((r) => r.id === id)).toBe(false);
    expect(s.events.some((e) => /n’a pas pu attendre/.test(e.t ?? ''))).toBe(true);
  });
});

describe('employés', () => {
  const hire = (role: 'vigile' | 'etalagiste') => {
    const s = game();
    s.eco.xp = xpForLevel(16);
    s.eco.money = 900000;
    ok(s, { k: 'hire', role });
    expect(why(s, { k: 'hire', role })).not.toBe('');
    return s;
  };
  it('le vigile attrape un voleur à la porte et fait bouger les lecteurs gratuits', () => {
    const s = hire('vigile');
    ok(s, { k: 'open' });
    s.env.nextCustomer = Infinity;
    const rnd = seeded('vigile');
    for (let i = 0; i < 300; i++) { tick(s, 0.1, rnd); s.env.nextCustomer = Infinity; }
    const st = Object.values(s.staff)[0];
    const c = spawnCustomer(s, seeded('voleur'), 'etudiant');
    Object.assign(c, { thief: true, step: 'fuit', bag: ['cuberdon'], x: st.x + 1, z: st.z, move: { pts: [st.x + 1, st.z, st.x + 1, st.z + 6], t0: s.env.clock, v: 1 } });
    tick(s, 0.1, rnd);
    expect(s.stats.caught).toBe(1);
    expect(c.bag).toEqual([]);

    const shelf = only(s, 'presentoir');
    const reader = spawnCustomer(s, seeded('lecteur'), 'etudiant');
    Object.assign(reader, { thief: false, step: 'lit', x: shelf.x, z: shelf.z + 0.9, a: Math.PI, move: null, next: s.env.clock + 33, target: { f: shelf.id, i: 0 } });
    for (let i = 0; i < 300 && !reader.shooed; i++) tick(s, 0.1, rnd);
    expect(reader.shooed).toBe(true);
    expect(s.stats.shooed).toBe(1);
  });
  it('l’étalagiste apporte de l’ambiance', () => {
    const s = hire('etalagiste');
    const before = charm({ ...s, staff: {} });
    expect(charm(s) - before).toBe(5);
  });
});

describe('décors et articles reposés', () => {
  it('un décor s’achète une fois, puis se change gratuitement', () => {
    const s = game();
    s.eco.money = 100000;
    const style = DECORS.wall.styles[1];
    expect(why(s, { k: 'decor', part: 'wall', id: style.id })).toMatch(/niveau/);
    s.eco.xp = xpForLevel(style.level);
    const calm = charm(s);
    ok(s, { k: 'decor', part: 'wall', id: style.id });
    expect([s.eco.money, s.decor.wall, s.decor.owned]).toEqual([100000 - style.price, style.id, [decorKey('wall', style.id)]]);
    expect(charm(s) - calm).toBe(style.charm);
    ok(s, { k: 'decor', part: 'wall', id: DECORS.wall.styles[0].id });
    ok(s, { k: 'decor', part: 'wall', id: style.id });
    expect(s.eco.money).toBe(100000 - style.price);
    expect(why(s, { k: 'decor', part: 'floor', id: 'moquette' })).toMatch(/inconnu/);
  });
  it('un article reposé ne tombe pas dans le carton qu’un joueur porte', () => {
    const s = game();
    for (const f of Object.values(s.furniture)) for (const x of f.s) if (x.p === 'cuberdon') { x.p = null; x.n = 0; }
    const held = addBox(s, 'cuberdon', 2, { k: 'sol', x: 4, y: 0, z: 4, r: 0 });
    ok(s, { k: 'take', box: held.id });
    const floor = addBox(s, 'cuberdon', 2, { k: 'sol', x: 5, y: 0, z: 4, r: 0 });
    restock(s, 'cuberdon');
    expect([s.boxes[held.id].n, s.boxes[floor.id].n]).toEqual([2, 3]);
  });
  it('les clients ne demandent jamais un article dont on n’a pas le rayon', () => {
    const s = game();
    s.eco.xp = xpForLevel(20);
    const rnd = seeded('envies');
    for (let i = 0; i < 500; i++) for (const w of wishList(s, 'parent', rnd).wishes) expect(s.eco.licences).toContain(product(w.p).licence);
  });
});

describe('distance à la caisse', () => {
  it('prévient quand l’armoire de comptoir est trop loin, à la pose et dans les conseils', () => {
    const s = game();
    s.eco.xp = xpForLevel(12);
    s.eco.money = 900000;
    s.eco.size = 3;
    const till = only(s, 'comptoir');
    expect(reachNote(s, 'armoire', till.x + 1, till.z)?.ok).toBe(true);
    expect(reachNote(s, 'armoire', till.x + 9, till.z)).toMatchObject({ ok: false });
    expect(reachNote(s, 'etagere', till.x + 9, till.z)).toBeNull();
    expect(lostCabinets(s)).toEqual([]);
    const cabinet = makeFurniture(s, 'armoire', till.x + 9, till.z, 0);
    Object.assign(cabinet.s[0], { p: 'cigarettes', n: 5 });
    expect(lostCabinets(s)).toEqual([cabinet]);
    expect(behindCounter(s, till.id)).toEqual({});
    expect(adviceFor(s).some((a) => /à plus de 4 m de la caisse/.test(a.text))).toBe(true);
    // Une deuxième caisse à côté de l'armoire : les fumeurs vont à celle-là, même si la file y est plus longue.
    const other = makeFurniture(s, 'comptoir', till.x + 9, till.z + 2, 0);
    expect(lostCabinets(s)).toEqual([]);
    expect(reachNote(s, 'comptoir', till.x + 1, till.z, other.id)).toMatchObject({ ok: false });
    s.eco.licences.push('tabac');
    ok(s, { k: 'open' });
    s.env.nextCustomer = Infinity;
    const c = spawnCustomer(s, seeded('fumeur'), 'ouvrier');
    Object.assign(c, { wishes: [], bag: [], ask: { k: 'produit', p: 'cigarettes' }, thief: false });
    for (let i = 0; i < 300 && !s.tills[other.id].queue.includes(c.id) && s.tills[other.id].c !== c.id; i++) tick(s, 0.1, seeded('file'));
    expect(s.tills[other.id].queue.includes(c.id) || s.tills[other.id].c === c.id).toBe(true);
  });
});

describe('vieilles sauvegardes et réseau', () => {
  it('une partie de la première version reçoit ce qui lui manque, sans rien perdre', () => {
    const s = game();
    s.eco.xp = xpForLevel(7);
    s.env.day = 12;
    s.history = [{ day: 10, sales: 12000, net: 1, served: 30, rep: 50, money: 1 }, { day: 11, sales: 25000, net: 1, served: 41, rep: 51, money: 1 }];
    ok(s, { k: 'hire', role: 'caissier' });
    const old = JSON.parse(JSON.stringify(s)) as Record<string, Record<string, unknown>>;
    for (const key of ['skills', 'trophies', 'totals', 'requests', 'decor']) delete old[key];
    delete old.env.promo; delete old.env.rush; delete old.eco.auto;
    for (const key of ['tips', 'requests', 'fries', 'shooed']) delete old.stats[key];
    for (const st of Object.values(old.staff) as { look: number }[]) st.look = 51;
    old.prices.disparu = 100 as unknown as never;
    old.boxes.zz = { id: 'zz', p: 'disparu', n: 4, at: { k: 'sol', x: 1, y: 0, z: 1, r: 0 } };
    const g = upgrade(old as unknown as GameState);
    expect([g.skills, g.trophies, g.requests, g.decor.wall, g.env.rush, g.eco.auto, g.stats.tips]).toEqual([{}, {}, [], 'rayures', 0, true, 0]);
    expect(g.totals).toMatchObject({ served: 71, sales: 37000, best: 25000, days: 11 });
    expect(g.boxes.zz).toBeUndefined();
    expect(Object.values(g.staff)[0].look).toBeGreaterThanOrEqual(STAFF_BASE);
    expect([g.eco.money, g.env.day, g.history.length]).toEqual([s.eco.money, 12, 2]);
    ok(g, { k: 'open' });
    for (let i = 0; i < 600; i++) tick(g, 0.1, seeded('reprise'));
  });
  it('compétences, trophées, commandes, décors et cartons groupés voyagent sur le réseau', () => {
    const s = game();
    s.eco.xp = xpForLevel(8);
    ok(s, { k: 'learn', id: 'jambes' });
    ok(s, { k: 'learn', id: 'bras' });
    const [one, two] = [addBox(s, 'cola', 24, { k: 'sol', x: 4, y: 0, z: 4, r: 0 }), addBox(s, 'cola', 24, { k: 'sol', x: 5, y: 0, z: 4, r: 0 })];
    ok(s, { k: 'take', box: one.id });
    ok(s, { k: 'merge', box: two.id });
    s.requests = [drawRequest(s, seeded('réseau'))!];
    s.trophies.test = 3;
    s.decor.owned.push('wall:pois');
    const copy = decode(JSON.parse(JSON.stringify(encode(s))))!;
    expect({ ...copy, events: [] }).toEqual({ ...JSON.parse(JSON.stringify(s)), events: [] });
    expect(copy.boxes[one.id].c).toBe(2);
    expect(happening(copy)).toBe(happening(s));
  });
});
