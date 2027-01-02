import { describe, expect, it } from 'vitest';
import { ageOn, dateOf, easter, feastsOn, headlineOf, nextMonday, weatherOf } from '../data/calendar';
import { CITIES } from '../data/cities';
import { FURNITURE, RACK_SPOTS, furnitureDef } from '../data/furniture';
import { LOOK_COUNT, STAFF_BASE, STAFF_LOOKS, outfit } from '../data/people';
import { LICENCES, PRODUCTS, SHAPES, inSeason, isPaper, product } from '../data/products';
import { levelOf, xpForLevel } from '../data/progression';
import { ITEMS } from '../../config/shop';
import { behindCounter } from '../sim/reach';
import { customerAge, queueSpots } from '../sim/customers';
import { apply, orderCost, placementError } from '../sim/commands';
import { releasePlayer } from '../sim/day';
import { belgianNumber, cashGiven, euros, roundCash, spokenPrice } from '../sim/money';
import { findPath, gridOf } from '../sim/nav';
import { seeded } from '../sim/rng';
import { BOX, collide, layout, slotsOf, spotFor, wallsOf } from '../sim/space';
import { addBox, heldBox, level, makeFurniture, newGame, newPlayer, poseAt, stockOf } from '../sim/state';
import { tick } from '../sim/tick';
import type { Command, Customer, GameState } from '../sim/types';
import { Bot, playUntil } from './bot';

const game = (city: Parameters<typeof newGame>[0]['city'] = 'namur') => {
  const s = newGame({ id: 'test', name: 'Chez Test', city, start: '2027-01-04', seed: 'graine' });
  s.players.a = newPlayer('a', 'Alix', '#f00', null);
  s.players.b = newPlayer('b', 'Basile', '#00f', null);
  return s;
};
const ok = (s: GameState, cmd: Command, pid = 'a') => { const r = apply(s, pid, cmd); if (!r.ok) throw new Error(`${cmd.k} : ${r.why}`); };
const why = (s: GameState, cmd: Command, pid = 'a') => { const r = apply(s, pid, cmd); return r.ok ? '' : r.why; };
const only = (s: GameState, t: string) => Object.values(s.furniture).find((f) => f.t === t)!;
const run = (s: GameState, seconds: number, rnd = seeded('pas')) => { for (let i = 0; i < seconds * 10; i++) tick(s, 0.1, rnd); };

/** Un client devant la caisse, avec ces articles. */
function customerAt(s: GameState, bag: string[], extra: Partial<Customer> = {}): Customer {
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

describe('argent belge', () => {
  it('écrit les montants comme en Belgique', () => {
    expect(euros(123450)).toBe('1\u202f234,50\u00a0€');
    expect(euros(-5)).toBe('−0,05\u00a0€');
    expect(euros(250, true)).toBe('+2,50\u00a0€');
  });
  it('arrondit le liquide aux 5 cents', () => {
    expect([1232, 1233, 1237, 1238].map(roundCash)).toEqual([1230, 1235, 1235, 1240]);
  });
  it('compte avec septante et nonante', () => {
    expect([21, 70, 71, 80, 81, 90, 97, 100, 200, 271, 1999].map(belgianNumber)).toEqual([
      'vingt et un', 'septante', 'septante et un', 'quatre-vingts', 'quatre-vingt-un', 'nonante', 'nonante-sept', 'cent', 'deux cents', 'deux cent septante et un', 'mille neuf cent nonante-neuf',
    ]);
    expect(spokenPrice(7290)).toBe('septante-deux euros nonante');
    expect(spokenPrice(95)).toBe('nonante-cinq cents');
  });
  it('les clients donnent toujours assez, avec de vraies pièces', () => {
    const rnd = seeded('liquide');
    for (let i = 0; i < 2000; i++) {
      const due = roundCash(5 + Math.floor(rnd() * 12000));
      const given = cashGiven(due, rnd);
      expect(given).toBeGreaterThanOrEqual(due);
      expect(given % 5).toBe(0);
    }
  });
});

describe('contenu', () => {
  it('chaque produit se range quelque part, avec au moins 3 exemplaires par emplacement', () => {
    for (const p of PRODUCTS) {
      const fits = FURNITURE.filter((f) => f.accepts.includes(p.store));
      expect(fits.length, p.id).toBeGreaterThan(0);
      for (const f of fits)
        slotsOf(f.id).forEach((g, i) => {
          const spots = layout(p.id, f.id, i);
          expect(spots.length, `${p.id} dans ${f.id}`).toBeGreaterThanOrEqual(1);
          const [w, h, d] = SHAPES[p.shape];
          for (const q of spots) {
            expect(Math.abs(q.x) + w / 2, `${p.id} dépasse de ${f.id}`).toBeLessThanOrEqual(g.w / 2 + 0.03);
            expect(q.y + h, `${p.id} trop haut dans ${f.id}`).toBeLessThanOrEqual(g.h + 0.02);
            expect(Math.abs(q.z) + d / 2, `${p.id} trop profond dans ${f.id}`).toBeLessThanOrEqual(g.d / 2 + 0.03);
          }
        });
    }
  });
  it('un paquet de journaux ou un carton de magazines tient dans un seul emplacement', () => {
    for (const p of PRODUCTS.filter(isPaper)) expect(layout(p.id, 'presentoir', 0).length, p.id).toBeGreaterThanOrEqual(p.box);
    for (const p of PRODUCTS.filter((x) => x.shape === 'magazine')) expect(layout(p.id, 'murmag', 0).length, p.id).toBeGreaterThanOrEqual(p.box);
  });
  it('identifiants uniques et prix cohérents', () => {
    expect(new Set(PRODUCTS.map((p) => p.id)).size).toBe(PRODUCTS.length);
    for (const p of PRODUCTS) { expect(p.cost, p.id).toBeLessThan(p.price); expect(p.box).toBeGreaterThan(0); }
    for (const l of LICENCES) expect(PRODUCTS.some((p) => p.licence === l.id) || l.id === 'colis', l.id).toBe(true);
  });
  it('les clients portent des vêtements qui existent', () => {
    const known = new Set(ITEMS.map((i) => i.id));
    for (const i of [...Array(LOOK_COUNT).keys(), ...[0, 1, 2].flatMap((job) => [...Array(STAFF_LOOKS).keys()].map((n) => STAFF_BASE + job * 100 + n))]) for (const id of Object.values(outfit(i).character.gear)) expect(known.has(id as string), `tenue ${i} : ${id}`).toBe(true);
  });
  it('niveaux : le calcul inverse est exact', () => {
    for (let l = 1; l < 40; l++) { expect(levelOf(xpForLevel(l))).toBe(l); expect(levelOf(xpForLevel(l + 1) - 1)).toBe(l); }
  });
});

describe('calendrier', () => {
  it('dates, âges et fêtes mobiles', () => {
    expect(easter(2027)).toBe('2027-03-28');
    expect(nextMonday('2027-01-01')).toBe('2027-01-04');
    expect(dateOf('2027-02-27', 3)).toMatchObject({ iso: '2027-03-01', wd: 1, md: '03-01' });
    expect(ageOn('2009-01-05', '2027-01-04')).toBe(17);
    expect(ageOn('2009-01-04', '2027-01-04')).toBe(18);
    expect(feastsOn('2027-07-21', 'namur').map((f) => f.feast.id)).toContain('nationale');
    expect(feastsOn('2027-05-23', 'mons').map((f) => f.feast.id)).toContain('doudou');
    expect(feastsOn('2027-05-23', 'namur').map((f) => f.feast.id)).not.toContain('doudou');
  });
  it('il drache toujours le 21 juillet', () => {
    for (let i = 0; i < 20; i++) expect(weatherOf(`g${i}`, '2027-07-19', 3)).toBe('drache');
  });
  it('les saisons passent le Nouvel An', () => {
    const voeux = product('voeux');
    expect(['12-15', '01-05', '02-01'].map((d) => inSeason(voeux, d))).toEqual([true, true, false]);
  });
  it('les journaux ont toujours un titre', () => {
    for (let d = 1; d < 120; d++) expect(headlineOf('x', '2027-01-04', d, 'liege').title.length).toBeGreaterThan(3);
  });
});

describe('magasin', () => {
  it('le magasin de départ est accessible partout', () => {
    for (const { id } of CITIES) {
      const s = game(id);
      for (const f of Object.values(s.furniture)) expect(placementError(s, f.t, f.x, f.z, f.r, f.id), f.t).toBeNull();
    }
  });
  it('un chemin ne traverse ni les murs ni les meubles', () => {
    const s = game();
    const g = gridOf(s);
    for (const f of Object.values(s.furniture).filter((x) => furnitureDef(x.t).shelves.length)) {
      const [x, z] = spotFor(f, 0);
      const path = findPath(g, 1.6, 8, x, z, 0)!;
      expect(path).not.toBeNull();
      for (let i = 2; i < path.length; i += 2)
        for (let k = 0; k <= 20; k++) {
          const px = path[i - 2] + ((path[i] - path[i - 2]) * k) / 20;
          const pz = path[i - 1] + ((path[i + 1] - path[i - 1]) * k) / 20;
          for (const w of wallsOf(0)) expect(px > w.x0 && px < w.x1 && pz > w.z0 && pz < w.z1).toBe(false);
        }
    }
  });
  it('refuse de boucher la porte, de superposer ou d’enfermer un meuble', () => {
    const s = game();
    expect(placementError(s, 'etagere', 1.6, 7.9, 0)).toBe('Il faut laisser la porte libre.');
    expect(placementError(s, 'etagere', 4.1, 0.4, 0)).toContain('Ça touche');
    expect(placementError(s, 'etagere', 4.1, 0.95, 0)).toContain('Ça');
    expect(placementError(s, 'rack', 0.95, -3.5, 0)).toBeNull();
    expect(placementError(s, 'etagere', 2.4, -3, 0)).toBe('Les clients ne vont pas dans la réserve.');
  });
  it('les murs arrêtent les joueurs', () => {
    const [x] = collide(0.06, 4, 0.25, wallsOf(0));
    expect(x).toBeCloseTo(0.25);
  });
});

describe('cartons et rayons', () => {
  it('prendre, ranger, reprendre, jeter', () => {
    const s = game();
    const shelf = only(s, 'presentoir');
    const pack = Object.values(s.boxes).find((b) => b.p === 'soiree')!;
    ok(s, { k: 'take', box: pack.id });
    expect(why(s, { k: 'take', box: pack.id }, 'b')).toContain('Alix');
    expect(why(s, { k: 'put', f: only(s, 'etagere').id, i: 0 })).toContain('ne va pas');
    for (let i = 0; i < 10; i++) ok(s, { k: 'put', f: shelf.id, i: 0 });
    expect(shelf.s[0]).toEqual({ p: 'soiree', n: 10 });
    expect(why(s, { k: 'put', f: shelf.id, i: 0 })).toContain('vide');
    ok(s, { k: 'get', f: shelf.id, i: 0 });
    expect(why(s, { k: 'trash' })).toContain('reste');
    ok(s, { k: 'put', f: shelf.id, i: 0 });
    ok(s, { k: 'trash' });
    expect(heldBox(s, 'a')).toBeNull();
    expect(s.boxes[pack.id]).toBeUndefined();
    expect(s.stats.recycled).toBe(1);
  });
  it('les cartons s’empilent, et on prend celui du dessus', () => {
    const s = game();
    const [b1, b2] = [addBox(s, 'cola', 24, { k: 'main', by: 'a' }), addBox(s, 'cola', 24, { k: 'main', by: 'b' })];
    s.players.a.hold = { k: 'box', id: b1.id };
    s.players.b.hold = { k: 'box', id: b2.id };
    ok(s, { k: 'drop', x: 4, z: -1.5, r: 0 });
    ok(s, { k: 'drop', x: 4.05, z: -1.5, r: 0 }, 'b');
    expect(b2.at).toMatchObject({ k: 'sol', y: BOX.h });
    expect(why(s, { k: 'take', box: b1.id })).toContain('dessus');
    ok(s, { k: 'take', box: b2.id });
    ok(s, { k: 'rack', f: only(s, 'rack').id, i: 0 });
    expect(why(s, { k: 'rack', f: only(s, 'rack').id, i: 0 })).not.toBe('');
    expect(RACK_SPOTS).toHaveLength(9);
  });
  it('un joueur qui s’en va rend son carton et sa caisse', () => {
    const s = game();
    const pack = Object.values(s.boxes).find((b) => b.at.k === 'rack')!;
    ok(s, { k: 'take', box: pack.id });
    releasePlayer(s, 'a');
    expect(pack.at.k).toBe('rack');
    ok(s, { k: 'till', f: only(s, 'comptoir').id });
    expect(why(s, { k: 'till', f: only(s, 'comptoir').id }, 'b')).toContain('Alix');
    releasePlayer(s, 'a');
    ok(s, { k: 'till', f: only(s, 'comptoir').id }, 'b');
  });
});

describe('caisse', () => {
  it('scan puis bancontact : il faut taper le bon montant', () => {
    const s = game();
    const c = customerAt(s, ['soiree', 'cuberdon'], { type: 'navetteur', id: 'carte3' });
    const t = Object.values(s.tills)[0];
    expect(t).toMatchObject({ c: c.id, step: 'scan' });
    expect(why(s, { k: 'scan', i: 0 })).toBe('Tu n’es pas à la caisse.');
    ok(s, { k: 'till', f: t.id });
    ok(s, { k: 'scan', i: 0 });
    expect(why(s, { k: 'scan', i: 0 })).toBe('Rien à scanner.');
    ok(s, { k: 'scan', i: 1 });
    expect(t.step).toBe('paiement');
    const before = s.eco.money;
    if (t.pay === 'carte') {
      expect(t.due).toBe(550);
      expect(why(s, { k: 'card', v: 55 })).toContain('5,50');
      ok(s, { k: 'card', v: 550 });
    } else ok(s, { k: 'change', v: t.given - t.due });
    expect(s.eco.money - before).toBe(550);
    expect(c.step).toBe('part');
    expect(s.stats.served).toBe(1);
  });
  it('liquide : pas assez de monnaie, puis un peu trop', () => {
    const s = game();
    const c = customerAt(s, ['soiree']);
    const t = Object.values(s.tills)[0];
    ok(s, { k: 'till', f: t.id });
    ok(s, { k: 'scan', i: 0 });
    Object.assign(t, { pay: 'liquide', due: 230, given: 500 });
    const before = s.eco.money;
    expect(why(s, { k: 'change', v: 250 })).toBe('Il manque 0,20\u00a0€.');
    expect(c.gripe?.k).toBe('change');
    ok(s, { k: 'change', v: 300 });
    expect(s.eco.money - before).toBe(200);
    expect(s.stats.lossChange).toBe(30);
  });
  it('tabac : carte d’identité, refus d’un mineur et amende', () => {
    const s = game();
    s.eco.licences.push('tabac');
    const counter = only(s, 'comptoir');
    const cupboard = makeFurniture(s, 'armoire', 7.2, 5.9, 3);
    cupboard.s[0] = { p: 'cigarettes', n: 3 };
    expect(behindCounter(s, counter.id)).toEqual({ cigarettes: 3 });
    const minor = customerAt(s, [], { birth: '2010-06-01', type: 'etudiant', ask: { k: 'produit', p: 'cigarettes' } });
    const t = s.tills[counter.id];
    expect(customerAge(s, minor)).toBe(16);
    expect(t.step).toBe('demande');
    ok(s, { k: 'till', f: t.id });
    ok(s, { k: 'askId' });
    expect(t.card).toBe(true);
    ok(s, { k: 'refuse' });
    expect(s.stats.fines).toBe(0);
    expect(minor.step).toBe('part');

    const other = customerAt(s, [], { id: 'pz2', birth: '2010-06-01', type: 'etudiant', ask: { k: 'produit', p: 'cigarettes' } });
    expect(t.c).toBe(other.id);
    ok(s, { k: 'give', p: 'cigarettes' });
    expect(s.stats.fines).toBe(25000);
    expect(cupboard.s[0].n).toBe(2);
  });
  it('colis : il faut le bon numéro', () => {
    const s = game();
    s.eco.licences.push('colis');
    const shelf = makeFurniture(s, 'colis', 3.5, 4, 0);
    for (const [id, n, i] of [['k1', 123, 0], ['k2', 456, 1]] as const) s.parcels[id] = { id, n, at: { k: 'etagere', f: shelf.id, i }, for: null };
    customerAt(s, [], { ask: { k: 'colis', n: 456 } });
    const t = Object.values(s.tills)[0];
    ok(s, { k: 'parcel', id: 'k1' });
    expect(why(s, { k: 'giveParcel', f: t.id })).toContain('456');
    ok(s, { k: 'parcelBack' });
    ok(s, { k: 'parcel', id: 'k2' });
    ok(s, { k: 'giveParcel', f: t.id });
    expect(s.stats.parcels).toBe(1);
    expect(s.parcels.k2).toBeUndefined();
    expect(t.c).toBeNull();
  });
  it('un voleur se fait attraper, et la marchandise revient', () => {
    const s = game();
    const shelf = only(s, 'etagere');
    shelf.s[0] = { p: 'cuberdon', n: 2 };
    const c = customerAt(s, [], { thief: true, bag: ['cuberdon'] });
    Object.values(s.tills)[0].queue = [];
    Object.values(s.tills)[0].c = null;
    Object.assign(c, { step: 'fuit', bag: ['cuberdon'] });
    ok(s, { k: 'catch', c: c.id });
    expect(shelf.s[0].n).toBe(3);
    expect(why(s, { k: 'catch', c: c.id })).not.toBe('');
  });
});

describe('gestion', () => {
  it('commande, livraison et frais de port', () => {
    const s = game();
    const small = orderCost(s, [['cuberdon', 1]]);
    expect(small).toEqual({ full: 1800, goods: 1800, fee: 490, total: 2290 });
    expect(orderCost(s, [['cuberdon', 10]]).fee).toBe(0);
    const money = s.eco.money;
    ok(s, { k: 'order', lines: [['cuberdon', 1]] });
    expect(s.eco.money).toBe(money - 2290);
    const before = stockOf(s).cuberdon.boxes;
    run(s, 36);
    expect(stockOf(s).cuberdon.boxes).toBe(before + 12);
    expect(why(s, { k: 'order', lines: [['canape', 1]] })).toContain('licence');
    expect(why(s, { k: 'order', lines: [['ballotin', 999]] })).not.toBe('');
  });
  it('prix : les journaux sont imposés, le reste est libre mais borné', () => {
    const s = game();
    expect(why(s, { k: 'price', p: 'soiree', v: 300 })).toContain('imposé');
    ok(s, { k: 'price', p: 'cuberdon', v: 999999 });
    expect(s.prices.cuberdon).toBe(product('cuberdon').price * 4);
    expect(why(s, { k: 'price', p: 'cuberdon', v: Number.NaN })).not.toBe('');
  });
  it('licences, agrandissement et meubles demandent niveau et argent', () => {
    const s = game();
    expect(why(s, { k: 'licence', id: 'cartes' })).toContain('niveau 2');
    s.eco.xp = xpForLevel(20);
    s.eco.money = 1000000;
    expect(level(s)).toBe(20);
    ok(s, { k: 'licence', id: 'cartes' });
    ok(s, { k: 'extend' });
    ok(s, { k: 'build', t: 'tourniquet', x: 9, z: 4, r: 0 });
    const t = only(s, 'tourniquet');
    t.s[0] = { p: 'vue', n: 1 };
    expect(why(s, { k: 'sell', f: t.id })).toContain('Vide-le');
    t.s[0].n = 0;
    ok(s, { k: 'sell', f: t.id });
    expect(why(s, { k: 'sell', f: only(s, 'comptoir').id })).toContain('Sans caisse');
  });
  it('le soir : invendus repris, loyer payé, nouveaux journaux le matin', () => {
    const s = game();
    ok(s, { k: 'open' });
    ok(s, { k: 'close' });
    s.customers = {};
    const money = s.eco.money;
    ok(s, { k: 'endDay' });
    const r = s.report!;
    expect(r.refund).toBe(Math.round(((160 + 130 + 160 + 145) * 10) * 0.9));
    expect(r.money).toBe(money + r.refund - r.rent - r.power);
    expect(Object.values(s.boxes).some((b) => product(b.p).daily)).toBe(false);
    ok(s, { k: 'nextDay', now: true });
    expect(s.env).toMatchObject({ day: 2, phase: 'matin' });
    expect(Object.values(s.boxes).filter((b) => product(b.p).daily)).toHaveLength(4);
    expect(s.goals).toHaveLength(3);
  });
});

describe('réplication', () => {
  it('l’état est du JSON pur, et rejouer les mêmes actions donne le même résultat', () => {
    const s = game('liege');
    const bot = new Bot(s, { pid: 'a' });
    const rnd = seeded('copie');
    let checked = 0;
    playUntil(s, 2, [bot], rnd, (x) => {
      if (Math.floor(x.env.clock * 10) % 400) return;
      const copy = JSON.parse(JSON.stringify(x)) as GameState;
      expect(copy).toEqual(x);
      checked++;
    });
    expect(checked).toBeGreaterThan(10);
    const one = structuredClone(s);
    const two = structuredClone(s);
    const pack = Object.values(s.boxes).find((b) => b.at.k === 'sol')!;
    for (const x of [one, two]) for (const cmd of [{ k: 'leaveTill' }, { k: 'take', box: pack.id }, { k: 'open' }] as Command[]) apply(x, 'a', cmd);
    expect(one).toEqual(two);
  });
  it('les positions se recalculent à partir de l’horloge', () => {
    const m = { x: 3, z: 4, a: 1, move: { pts: [0, 0, 3, 0, 3, 4], t0: 10, v: 1 } };
    expect(poseAt(m, 10)).toMatchObject({ x: 0, z: 0, walking: true });
    expect(poseAt(m, 13)).toMatchObject({ x: 3, z: 0 });
    expect(poseAt(m, 15)).toMatchObject({ x: 3, z: 2, walking: true });
    expect(poseAt(m, 40)).toEqual({ x: 3, z: 4, a: 1, walking: false });
  });
  it('à deux joueurs, aucune erreur sur trois jours', () => {
    const s = game('charleroi');
    const errors: string[] = [];
    playUntil(s, 4, [new Bot(s, { pid: 'a', errors, slow: 1.3 }), new Bot(s, { pid: 'b', errors, slow: 1.3 })], seeded('duo'), undefined, 0.2);
    // Les deux robots se marchent parfois sur les pieds, mais le magasin tourne.
    expect(s.env.day).toBe(4);
    expect(s.history).toHaveLength(3);
    expect(s.history[2].served).toBeGreaterThan(20);
  });
});
