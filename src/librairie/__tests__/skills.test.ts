import { describe, expect, it } from 'vitest';
import { BRANCHES, SKILLS, POINT_CASH, UNLEARN_PRICE, findSkill } from '../data/skills';
import { TROPHIES, findTrophy } from '../data/trophies';
import { STAFF_ROLES, levelOf, xpForLevel } from '../data/progression';
import { LICENCES, product } from '../data/products';
import { parcelFee } from '../sim/checkout';
import { apply, armful, deliverySeconds, friesPrice, friesSeconds, orderCost } from '../sim/commands';
import { queueSpots, review, spawnCustomer } from '../sim/customers';
import { rentOf } from '../sim/day';
import { boosts, expectedCustomers } from '../sim/demand';
import { seeded } from '../sim/rng';
import { learnError, learnable, pointsEarned, pointsLeft, pointsSpent, rankOf, treeDone, usablePoints } from '../sim/skills';
import { hireCost, speedOf, staffMax, wageOf } from '../sim/staff';
import { addBox, charmMax, heldBox, newGame, newPlayer, slotRefusal } from '../sim/state';
import { requestCash } from '../sim/requests';
import { tick } from '../sim/tick';
import { checkTrophies, countOf } from '../sim/trophies';
import type { Command, Customer, GameState } from '../sim/types';
import { Bot } from './bot';

const game = () => {
  const s = newGame({ id: 'test', name: 'Chez Test', city: 'namur', start: '2027-01-04', seed: 'graine' });
  s.players.a = newPlayer('a', 'Alix', '#f00', null);
  s.players.b = newPlayer('b', 'Basile', '#00f', null);
  return s;
};
const ok = (s: GameState, cmd: Command, pid = 'a') => { const r = apply(s, pid, cmd); if (!r.ok) throw new Error(`${cmd.k} : ${r.why}`); };
const why = (s: GameState, cmd: Command, pid = 'a') => { const r = apply(s, pid, cmd); return r.ok ? '' : r.why; };
/** La même partie avec des compétences apprises d'office. */
const withSkills = (skills: Record<string, number>) => { const s = game(); s.skills = skills; return s; };

/** Le robot joue la journée, jusqu'au bilan du soir. */
function evening(s: GameState) {
  const bot = new Bot(s, { extras: false });
  const rnd = seeded('journée');
  for (let i = 0; s.env.phase !== 'bilan'; i++) {
    if (i > 24000) throw new Error('Journée sans fin');
    tick(s, 0.1, rnd);
    bot.act();
  }
}

function atTill(s: GameState, bag: string[], extra: Partial<Customer> = {}): Customer {
  const till = Object.values(s.tills)[0];
  const [x, z, a] = queueSpots(s, till.id)[0];
  const c: Customer = {
    id: 'pz', name: 'Josiane Peeters', look: 3, type: 'habitue', birth: '1970-01-01', step: 'file', wishes: [], bag, target: null, ask: null, mood: 72, next: 0, queued: s.env.clock,
    thief: false, shooed: false, say: null, gripe: null, x, z, a, move: null, ...extra,
  };
  s.customers[c.id] = c;
  till.queue.push(c.id);
  tick(s, 0.05, seeded('accueil'));
  return c;
}

describe('arbre de compétences', () => {
  it('chaque branche tient debout : une racine, des liens qui existent, une place par compétence', () => {
    expect(new Set(SKILLS.map((x) => x.id)).size).toBe(SKILLS.length);
    for (const b of BRANCHES) {
      const list = SKILLS.filter((x) => x.branch === b.id);
      expect(list.filter((x) => !x.needs.length).length, b.id).toBe(1);
      expect(new Set(list.map((x) => x.at.join()))).toHaveProperty('size', list.length);
      for (const x of list) for (const n of x.needs) {
        const need = findSkill(n)!;
        expect(need?.branch, `${x.id} → ${n}`).toBe(b.id);
        expect(need.at[1], `${n} au-dessus de ${x.id}`).toBeLessThan(x.at[1]);
      }
    }
  });
  it('tous les textes sont remplis, à chaque rang', () => {
    for (const x of SKILLS) for (const v of x.steps) expect(x.text(v), x.id).toMatch(/^[^{}]*[.!?]$/);
  });
  it('un point par niveau, et ceux des trophées', () => {
    const s = game();
    expect(pointsEarned(s)).toBe(0);
    s.eco.xp = xpForLevel(6);
    expect(pointsLeft(s)).toBe(5);
    s.trophies[TROPHIES[2].id] = 1;
    expect(pointsLeft(s)).toBe(5 + TROPHIES[2].points);
  });
  it('on apprend dans l’ordre, avec ses points, et pas plus haut que le dernier rang', () => {
    const s = game();
    expect(why(s, { k: 'learn', id: 'sourire' })).toMatch(/point/);
    s.eco.xp = xpForLevel(5);
    expect(why(s, { k: 'learn', id: 'scan' })).toMatch(/Il faut d’abord «\sGrand sourire\s»/);
    ok(s, { k: 'learn', id: 'sourire' });
    ok(s, { k: 'learn', id: 'scan' }, 'b');
    ok(s, { k: 'learn', id: 'scan' });
    expect(why(s, { k: 'learn', id: 'scan' })).toMatch(/à fond/);
    expect([rankOf(s, 'scan'), pointsSpent(s), pointsLeft(s)]).toEqual([2, 3, 1]);
    expect(why(s, { k: 'learn', id: 'nimporte' })).toMatch(/inconnue/);
    expect(learnable(s).every((x) => !learnError(s, x.id))).toBe(true);
  });
  it('tout oublier rend tous les points, contre 100 €', () => {
    const s = game();
    s.eco.xp = xpForLevel(5);
    ok(s, { k: 'learn', id: 'sourire' });
    const money = s.eco.money;
    ok(s, { k: 'unlearn' });
    expect([pointsLeft(s), s.eco.money]).toEqual([4, money - UNLEARN_PRICE]);
    expect(why(s, { k: 'unlearn' })).toMatch(/rien appris/);
  });
  it('les points de toute une partie suffisent à remplir l’arbre', () => {
    const tree = SKILLS.reduce((n, x) => n + x.cost * x.steps.length, 0);
    // Seul, les trophées d'équipe restent hors de portée.
    const trophies = TROPHIES.filter((t) => t.group !== 'equipe').reduce((n, t) => n + t.points, 0);
    expect(tree).toBeLessThanOrEqual(trophies + levelOf(xpForLevel(30)) - 1);
  });
  it('arbre complet : les points en trop s’échangent contre de l’argent', () => {
    const s = game();
    s.eco.xp = xpForLevel(95);
    expect(why(s, { k: 'cashPoints' })).toMatch(/tout l’arbre/);
    expect(usablePoints(s)).toBe(94);
    s.skills = Object.fromEntries(SKILLS.map((x) => [x.id, x.steps.length]));
    const left = pointsLeft(s);
    expect([treeDone(s), usablePoints(s)]).toEqual([true, left]);
    const { money } = s.eco;
    ok(s, { k: 'cashPoints' });
    expect([s.eco.money - money, pointsLeft(s), usablePoints(s)]).toEqual([left * POINT_CASH, 0, 0]);
    expect(why(s, { k: 'cashPoints' })).toMatch(/aucun point/);
    // Tout oublier ne rend pas ce qui a été échangé, mais l'arbre peut être réappris en entier.
    ok(s, { k: 'unlearn' });
    expect(pointsLeft(s)).toBe(SKILLS.reduce((n, x) => n + x.cost * x.steps.length, 0));
  });
  it('des points qui n’achètent rien ne clignotent pas', () => {
    const s = game();
    s.eco.xp = xpForLevel(2);
    expect(usablePoints(s)).toBe(1);
    // Il ne manque que les compétences les plus chères : un seul point n'y suffit pas.
    s.skills = Object.fromEntries(SKILLS.map((x) => [x.id, x.cost > 1 ? 0 : x.steps.length]));
    s.eco.cashed = pointsLeft(s) - 1;
    expect([pointsLeft(s), usablePoints(s)]).toEqual([1, 0]);
  });
});

describe('effet des compétences', () => {
  it('caisse : patience, scan groupé, pourboires et vitesse', () => {
    // Patience : à attente égale, celui qui a le sourire garde son client.
    const wait = (skills: Record<string, number>) => {
      const s = withSkills(skills);
      atTill(s, ['minute']);
      let t = 0;
      while (s.customers.pz?.step === 'caisse' && t < 400) { tick(s, 0.5, seeded('attente')); t += 0.5; }
      return t;
    };
    expect(wait({ sourire: 3 }) / wait({})).toBeCloseTo(1.36, 1);

    for (const [rank, n] of [[0, 1], [1, 2], [2, 3]]) {
      const s = withSkills({ scan: rank });
      atTill(s, ['minute', 'minute', 'minute', 'minute']);
      const till = Object.values(s.tills)[0];
      ok(s, { k: 'till', f: till.id });
      ok(s, { k: 'scan', i: 1 });
      expect(till.items.filter((x) => x.s).length).toBe(n);
    }

    const tips = (rank: number) => {
      let n = 0;
      for (let i = 0; i < 200; i++) {
        const s = withSkills({ pourboire: rank });
        s.shop.seed = `pourboire${i}`;
        s.env.clock = i * 7.3;
        atTill(s, ['minute', 'minute']);
        const till = Object.values(s.tills)[0];
        ok(s, { k: 'till', f: till.id });
        ok(s, { k: 'scan', i: 0 });
        ok(s, { k: 'scan', i: 1 });
        ok(s, till.pay === 'carte' ? { k: 'card', v: till.due } : { k: 'change', v: till.given - till.due });
        if (s.stats.tips) { n++; expect(s.stats.other).toBe(s.stats.tips); }
      }
      return n / 200;
    };
    expect(tips(0)).toBe(0);
    expect(tips(3)).toBeGreaterThan(0.38);
    expect(tips(3)).toBeLessThan(0.62);

    const fast = (skills: Record<string, number>) => {
      const s = withSkills(skills);
      atTill(s, ['minute']);
      for (let t = 0; t < 17.5; t += 0.5) tick(s, 0.5, seeded('lent'));
      const till = Object.values(s.tills)[0];
      ok(s, { k: 'till', f: till.id });
      ok(s, { k: 'scan', i: 0 });
      const xp = s.eco.xp;
      ok(s, till.pay === 'carte' ? { k: 'card', v: till.due } : { k: 'change', v: till.given - till.due });
      return [s.stats.fast, s.eco.xp - xp];
    };
    const [slow, quick] = [fast({}), fast({ eclair: 1 })];
    expect([slow[0], quick[0]]).toEqual([0, 1]);
    expect(quick[1] - slow[1]).toBeGreaterThanOrEqual(4);
  });

  it('rayons : plusieurs cartons, tri payé, carton plume', () => {
    const s = game();
    const place = () => addBox(s, 'cuberdon', 10, { k: 'sol', x: 4, y: 0, z: 3, r: 0 });
    const [one, two, three, four] = [place(), place(), place(), place()];
    two.at = { k: 'sol', x: 4.6, y: 0, z: 3, r: 0 }; three.at = { k: 'sol', x: 5.2, y: 0, z: 3, r: 0 }; four.at = { k: 'sol', x: 5.8, y: 0, z: 3, r: 0 };
    ok(s, { k: 'take', box: one.id });
    expect(why(s, { k: 'merge', box: two.id })).toMatch(/Bras costauds/);
    s.skills.bras = 2;
    expect(armful(s)).toBe(3);
    ok(s, { k: 'merge', box: two.id });
    ok(s, { k: 'merge', box: three.id });
    expect(why(s, { k: 'merge', box: four.id })).toMatch(/Pas plus de 3/);
    expect(heldBox(s, 'a')).toMatchObject({ n: 30, c: 3 });
    expect(why(s, { k: 'merge', box: addBox(s, 'lacet', 5, { k: 'sol', x: 3, y: 0, z: 3, r: 0 }).id })).toMatch(/même article|Pas plus/);

    // Trois cartons vides d'un coup : trois fois le tri.
    heldBox(s, 'a')!.n = 0;
    s.skills.tri = 2;
    const money = s.eco.money;
    ok(s, { k: 'trash' });
    expect([s.eco.money - money, s.stats.recycled, s.stats.other]).toEqual([300, 3, 300]);

    // Carton plume : le dernier article posé, l'emballage s'envole.
    s.skills.plume = 1;
    const [shelf, slot] = Object.values(s.furniture).flatMap((f) => f.s.map((_, i) => [f, i] as const)).find(([f, i]) => !slotRefusal(f, i, 'cuberdon'))!;
    const last = addBox(s, 'cuberdon', 1, { k: 'sol', x: 4, y: 0, z: 4, r: 0 });
    ok(s, { k: 'take', box: last.id });
    ok(s, { k: 'put', f: shelf.id, i: slot });
    expect([s.boxes[last.id], s.players.a.hold, s.stats.recycled]).toEqual([undefined, null, 4]);
  });

  it('rayons : le livreur range la commande en réserve', () => {
    for (const rank of [0, 1]) {
      const s = withSkills(rank ? { range: 1 } : {});
      ok(s, { k: 'order', lines: [['cuberdon', 2]] });
      for (let t = 0; t < 40; t++) tick(s, 1, seeded('camion'));
      const boxes = Object.values(s.boxes).filter((b) => b.p === 'cuberdon' && b.n === product('cuberdon').box);
      expect(boxes.filter((b) => b.at.k === (rank ? 'rack' : 'sol')).length).toBeGreaterThanOrEqual(2);
    }
  });

  it('commerce : commandes, livraison, loyer, reprises et vitrine', () => {
    const lines: [string, number][] = [['cuberdon', 3]];
    const base = orderCost(game(), lines);
    const s = withSkills({ negociation: 3, camionnette: 2, port: 2, bail: 2 });
    expect(orderCost(s, lines)).toMatchObject({ goods: Math.round(base.full * 0.9), fee: 0 });
    expect(base.fee).toBeGreaterThan(0);
    expect(deliverySeconds(s)).toBe(12);
    expect(rentOf(s) / rentOf(game())).toBeCloseTo(0.8, 2);

    const unsold = (rank: number) => {
      const g = withSkills({ invendus: rank });
      ok(g, { k: 'open' });
      g.env.minute = 19 * 60;
      tick(g, 0.1, seeded('soir'));
      g.customers = {};
      for (const t of Object.values(g.tills)) t.queue = [];
      ok(g, { k: 'endDay' });
      return g.report!.refund;
    };
    expect(unsold(2)).toBeGreaterThan(unsold(0));

    expect(why(game(), { k: 'promo', id: 'pains' })).toMatch(/Vitrine du jour/);
    const v = withSkills({ vitrine: 1 });
    const before = boosts(v)[v.eco.licences[0]] ?? 1;
    ok(v, { k: 'promo', id: v.eco.licences[0] });
    expect(boosts(v)[v.eco.licences[0]] / before).toBeCloseTo(1.7, 2);
    const missing = LICENCES.find((l) => !v.eco.licences.includes(l.id))!;
    expect(why(v, { k: 'promo', id: missing.id })).toMatch(/pas ce rayon/);
  });

  it('équipe : embauche, salaires, vitesse, places et bras droit', () => {
    const s = withSkills({ recrutement: 1, formation: 3, contrat: 3, grande: 2 });
    expect(hireCost(s, 'caissier')).toBe(STAFF_ROLES.caissier.hire / 2);
    expect(hireCost(withSkills({ recrutement: 2 }), 'vigile')).toBe(0);
    expect(Math.abs(wageOf(s, 'caissier') - STAFF_ROLES.caissier.wage * 0.75)).toBeLessThanOrEqual(5);
    expect([staffMax(s, 'caissier'), staffMax(s, 'vigile'), staffMax(game(), 'rayonniste')]).toEqual([4, 1, 2]);
    s.eco.xp = xpForLevel(8);
    ok(s, { k: 'hire', role: 'rayonniste' });
    const st = Object.values(s.staff)[0];
    expect(speedOf(s, st) / speedOf({ ...s, skills: {} }, st)).toBeCloseTo(1.25, 3);

    expect(why(game(), { k: 'auto', on: false })).toMatch(/Bras droit/);
    // Une journée entière, puis le matin : la commande est faite sans personne.
    const morning = (skills: Record<string, number>, on = true) => {
      const g = withSkills(skills);
      g.eco.money = 500000;
      g.eco.auto = on;
      evening(g);
      for (const b of Object.values(g.boxes)) if (!product(b.p).daily) delete g.boxes[b.id];
      for (const f of Object.values(g.furniture)) for (const x of f.s) if (x.p && !product(x.p).daily) x.n = 0;
      ok(g, { k: 'nextDay', now: true });
      return Object.values(g.boxes).filter((b) => !product(b.p).daily).length;
    };
    expect(morning({})).toBe(0);
    expect(morning({ adjoint: 1 })).toBeGreaterThan(3);
    expect(morning({ adjoint: 1 }, false)).toBe(0);
  });

  it('quartier : passage, humeur, voleurs, ambiance, frites, colis et réputation', () => {
    expect(expectedCustomers(withSkills({ adresse: 3 })) / expectedCustomers(game())).toBeCloseTo(1.12, 2);
    expect(expectedCustomers(withSkills({ legende: 1 })) / expectedCustomers(game())).toBeCloseTo(1.08, 2);
    const [a, b] = [game(), withSkills({ accueil: 3 })].map((s) => spawnCustomer(s, seeded('client')).mood);
    expect(b - a).toBe(9);
    const thieves = (rank: number) => {
      const s = withSkills({ lynx: rank });
      s.eco.xp = xpForLevel(6);
      const rnd = seeded('voleurs');
      let n = 0;
      for (let i = 0; i < 6000; i++) { const c = spawnCustomer(s, rnd); if (c.thief) n++; delete s.customers[c.id]; }
      return n;
    };
    expect(thieves(2) / thieves(0)).toBeLessThan(0.45);
    expect([charmMax(game()), charmMax(withSkills({ gout: 2 }))]).toEqual([24, 36]);
    expect([friesPrice(game()), friesPrice(withSkills({ fernand: 1 })), friesPrice(withSkills({ fernand: 2 }))]).toEqual([350, 175, 0]);
    expect(friesSeconds(withSkills({ fernand: 2 }))).toBe(180);
    expect([parcelFee(game()), parcelFee(withSkills({ relais: 2 }))]).toEqual([70, 130]);
    const r = { id: 'q', who: 'x', lines: [], due: 1, cash: 2000, xp: 1 };
    expect(requestCash(withSkills({ coursier: 2 }), r)).toBe(2600);

    // Institution : la réputation ne tombe plus sous 70, même après un client fâché.
    const s = withSkills({ legende: 1 });
    s.eco.rep = 70;
    const c = spawnCustomer(s, seeded('fâché'));
    c.mood = 0;
    for (let i = 0; i < 30; i++) review(s, c, 'slow', seeded(`avis${i}`));
    expect(s.eco.rep).toBeGreaterThanOrEqual(70);
  });
});

describe('trophées', () => {
  it('identifiants uniques, textes et points', () => {
    expect(new Set(TROPHIES.map((t) => t.id)).size).toBe(TROPHIES.length);
    for (const t of TROPHIES) { expect(t.points).toBeGreaterThan(0); expect(t.goal).toBeGreaterThan(0); expect(findTrophy(t.id)).toBe(t); }
  });
  it('une nouvelle partie n’en a aucun, puis ils tombent un par un', () => {
    const s = game();
    expect(checkTrophies(s)).toBeNull();
    s.stats.recycled = 60;
    s.stats.caught = 1;
    const names = [checkTrophies(s)?.name, checkTrophies(s)?.name, checkTrophies(s)?.name];
    expect(names.sort()).toEqual(['Pas si vite !', 'Roi de la bulle', undefined].sort());
    expect(Object.values(s.trophies)).toEqual([1, 1]);
    expect(s.events.filter((e) => e.k === 'trophee').length).toBe(2);
  });
  it('une journée ne compte pas deux fois au moment du bilan', () => {
    const s = game();
    evening(s);
    expect(s.stats.served).toBeGreaterThan(5);
    expect(countOf(s, 'served')).toBe(s.stats.served);
    expect(countOf(s, 'days')).toBe(1);
    const served = s.stats.served;
    ok(s, { k: 'nextDay', now: true });
    expect(countOf(s, 'served')).toBe(served);
  });
});
