/** À plusieurs : signes, cartons passés, « tope là », postes, défi d'équipe, palmarès et matin qui attend tout le monde. */
import { describe, expect, it } from 'vitest';
import { COOP_CROWD, MAX_PLAYERS, coopExtra, xpForLevel } from '../data/progression';
import { FIVE_BOOST, FIVE_TIME, JOBS, SIGNS, findSign } from '../data/team';
import { TROPHIES } from '../data/trophies';
import { choiceFor } from '../sim/actions';
import { apply, armful } from '../sim/commands';
import { crowdMax, expectedCustomers } from '../sim/demand';
import { releasePlayer } from '../sim/day';
import { type Ray, pick, pointAt, spotOf } from '../sim/pick';
import { seeded } from '../sim/rng';
import { capacity } from '../sim/space';
import { heldBox, newGame, newPlayer, playerStats } from '../sim/state';
import { awards, challengeText, challengeValue, doing, jobOf, notReady, signFor, teamChallenge, waitsForFive } from '../sim/team';
import { tick } from '../sim/tick';
import { countOf } from '../sim/trophies';
import type { Command, GameState } from '../sim/types';
import { upgrade } from '../sim/upgrade';

const NAMES = ['Alix', 'Basile', 'Chloé', 'Dries', 'Emma', 'Fons'];
const game = (players = 2) => {
  const s = newGame({ id: 'equipe', name: 'Chez Nous', city: 'namur', start: '2027-01-04', seed: 'equipe' });
  NAMES.slice(0, players).forEach((name, i) => { const id = 'abcdef'[i]; s.players[id] = newPlayer(id, name, `#00${i}`, null); });
  return s;
};
const ok = (s: GameState, cmd: Command, pid = 'a') => { const r = apply(s, pid, cmd); if (!r.ok) throw new Error(`${cmd.k} : ${r.why}`); };
const why = (s: GameState, cmd: Command, pid = 'a') => { const r = apply(s, pid, cmd); return r.ok ? '' : r.why; };
const last = (s: GameState, k: string) => [...s.events].reverse().find((e) => e.k === k);
const loose = (s: GameState) => Object.values(s.boxes).filter((b) => b.at.k !== 'main');
const look = (x: number, z: number, to: [number, number, number], y = 1.62): Ray => {
  const d = [to[0] - x, to[1] - y, to[2] - z];
  const n = Math.hypot(...d);
  return { ox: x, oy: y, oz: z, dx: d[0] / n, dy: d[1] / n, dz: d[2] / n };
};
const close = (s: GameState) => { s.env.phase = 'soir'; s.customers = {}; ok(s, { k: 'endDay' }); };

describe('signes', () => {
  it('chaque signe de la roue a son texte, son geste et son numéro', () => {
    expect(SIGNS).toHaveLength(8);
    expect(new Set(SIGNS.map((x) => x.id)).size).toBe(8);
    for (const x of SIGNS) { expect(x.label.length).toBeLessThanOrEqual(15); expect(findSign(x.id)).toBe(x); }
  });
  it('se voit au-dessus de la tête, dans les messages, et plante un repère', () => {
    const s = game();
    ok(s, { k: 'sign', id: 'ici', x: 3.123456, y: 1, z: 4, p: 'cuberdon' });
    expect(s.players.a.sign).toMatchObject({ id: 'ici', x: 3.12, y: 1, z: 4, t: 'Par ici : Cuberdons' });
    expect(s.players.a.say?.t).toBe('Par ici : Cuberdons');
    expect(last(s, 'signe')).toMatchObject({ by: 'a', t: '👉 Par ici : Cuberdons' });
    // « Coucou » ne montre rien, même si on lui donne un endroit.
    ok(s, { k: 'sign', id: 'coucou', x: 1, y: 1, z: 1 }, 'b');
    expect(s.players.b.sign?.x).toBeUndefined();
    expect(playerStats(s, 'a').signs).toBe(1);
  });
  it('refuse ce qui n’existe pas et ignore un endroit abîmé', () => {
    const s = game();
    expect(why(s, { k: 'sign', id: 'nimporte' as 'ici' })).toMatch(/existe pas/);
    expect(why(s, { k: 'sign', id: 'tope' })).toMatch(/existe pas/);
    ok(s, { k: 'sign', id: 'ici', x: Number.NaN, y: 0, z: 0, p: 'rien-de-tel' });
    expect(s.players.a.sign).toMatchObject({ t: 'Regarde ici !' });
    expect(s.players.a.sign?.x).toBeUndefined();
  });
  it('devine le bon signe selon ce qu’on montre, même de loin', () => {
    const s = game();
    const me = { x: 1.2, z: 7.6 };
    const shelf = Object.values(s.furniture).find((f) => f.t === 'etagere')!;
    shelf.s[0] = { p: 'cuberdon', n: 1 };
    const spot = spotOf(s, { k: 'slot', f: shelf.id, i: 0 }, 0)!;
    const ray = look(shelf.x, shelf.z + 4.6, [spot[0], spot[1] - 0.15, spot[2]]);
    // Trop loin pour se servir, assez près pour montrer.
    expect(pick(s, ray, 0, { box: false, parcel: false })?.k).not.toBe('slot');
    const aim = pointAt(s, ray, 0, []);
    expect(aim.t).toEqual({ k: 'slot', f: shelf.id, i: 0 });
    expect(signFor(s, aim, null, me)).toMatchObject({ id: 'remplir', p: 'cuberdon' });
    shelf.s[0].n = capacity('cuberdon', 'etagere', 0);
    expect(signFor(s, aim, null, me)).toMatchObject({ id: 'ici', p: 'cuberdon' });
    const till = Object.values(s.tills)[0];
    expect(signFor(s, { t: { k: 'till', f: till.id }, x: 0, y: 0, z: 0 }, null, me).id).toBe('caisse');
    expect(signFor(s, { t: { k: 'ami', id: 'b' }, x: 0, y: 0, z: 0 }, null, me).id).toBe('coucou');
    expect(signFor(s, { t: null, x: 1, y: 0.4, z: 2 }, null, me)).toEqual({ k: 'sign', id: 'ici', x: 1, y: 0.4, z: 2 });
    // « À la caisse » montre le comptoir même si on regarde ailleurs ; « un coup de main » reste sur moi.
    const desk = s.furniture[till.id];
    expect(signFor(s, { t: null, x: 1, y: 1, z: 1 }, 'caisse', me)).toMatchObject({ x: desk.x, z: desk.z });
    expect(signFor(s, { t: null, x: 1, y: 1, z: 1 }, 'aide', me)).toMatchObject({ x: me.x, z: me.z });
  });
  it('sans rien devant, le repère se pose sur le mur ou par terre', () => {
    const s = game();
    s.furniture = {}; s.boxes = {};
    const wall = pointAt(s, look(3, 4, [3, 1.62, 0]), 0, []);
    expect(wall.t).toBeNull();
    expect(wall.z).toBeGreaterThan(-0.3);
    const ground = pointAt(s, look(3, 6, [3, 0, 4]), 0, []);
    expect(ground.x).toBeCloseTo(3, 3);
    expect(ground.y).toBeLessThan(0.5);
  });
});

describe('de main en main', () => {
  it('on vise un ami tout près, pas à travers le mur ni à l’autre bout du magasin', () => {
    const s = game();
    const hands = (x: number, z: number) => ({ box: false, parcel: false, friends: [{ id: 'b', x, z }] });
    expect(pick(s, look(2, 5, [2, 1.3, 6.5]), 0, hands(2, 6.5))).toEqual({ k: 'ami', id: 'b' });
    expect(pick(s, look(2, 3, [2, 1.4, 6.5]), 0, hands(2, 6.5))).toBeNull();
    expect(pick(s, look(2, 0.5, [2, 1.3, -1.2]), 0, hands(2, -1.2))?.k).not.toBe('ami');
  });
  it('le carton change de mains, avec l’aide qui va avec', () => {
    const s = game();
    const box = loose(s)[0];
    expect(why(s, { k: 'pass', to: 'b' })).toMatch(/rien dans les mains/);
    ok(s, { k: 'take', box: box.id });
    expect(choiceFor(s, 'a', { k: 'ami', id: 'b' }, 0)?.main).toMatchObject({ label: 'Lui passer le carton', cmd: { k: 'pass', to: 'b' } });
    const xp = s.eco.xp;
    ok(s, { k: 'pass', to: 'b' });
    expect(s.players.a.hold).toBeNull();
    expect(heldBox(s, 'b')?.id).toBe(box.id);
    expect(s.boxes[box.id].at).toEqual({ k: 'main', by: 'b' });
    expect(s.eco.xp).toBe(xp + 2);
    expect(last(s, 'passe')).toMatchObject({ by: 'a', to: 'b' });
    expect(doing(s, 'b')?.text).toMatch(/^porte /);
    expect(why(s, { k: 'pass', to: 'b' }, 'b')).toMatch(/plus personne/);
    expect(why(s, { k: 'pass', to: 'z' }, 'b')).toMatch(/plus personne/);
  });
  it('un carton ne compte qu’une fois par jour', () => {
    const s = game();
    ok(s, { k: 'take', box: loose(s)[0].id });
    for (let i = 0; i < 6; i++) ok(s, { k: 'pass', to: i % 2 ? 'a' : 'b' }, i % 2 ? 'b' : 'a');
    expect(s.stats.passes).toBe(1);
    expect(playerStats(s, 'a').passed).toBe(1);
    expect(playerStats(s, 'b').passed).toBe(0);
  });
  it('on ne charge pas quelqu’un d’occupé', () => {
    const s = game();
    const [one, two] = loose(s);
    ok(s, { k: 'take', box: one.id });
    ok(s, { k: 'take', box: two.id }, 'b');
    expect(why(s, { k: 'pass', to: 'b' })).toBe('Basile a déjà les mains pleines.');
    expect(choiceFor(s, 'a', { k: 'ami', id: 'b' }, 0)).toMatchObject({ main: null, why: 'Basile a déjà les mains pleines.' });
    ok(s, { k: 'drop', x: 3, z: 10.8, r: 0 }, 'b');
    ok(s, { k: 'till', f: Object.keys(s.tills)[0] }, 'b');
    expect(why(s, { k: 'pass', to: 'b' })).toBe('Basile tient la caisse.');
  });
  it('un colis se passe aussi, et revient sur l’étagère si son porteur s’en va', () => {
    const s = game();
    s.parcels.k1 = { id: 'k1', n: 321, at: { k: 'main', by: 'a' }, for: null };
    s.players.a.hold = { k: 'parcel', id: 'k1' };
    ok(s, { k: 'pass', to: 'b' });
    expect(s.players.b.hold).toEqual({ k: 'parcel', id: 'k1' });
    expect(s.stats.passes).toBe(0);
    releasePlayer(s, 'b');
    expect(s.players.b.hold).toBeNull();
  });
});

describe('tope là', () => {
  it('l’un lève la main, l’autre tape : super-vitesse une fois par jour et par duo', () => {
    const s = game(3);
    ok(s, { k: 'five', to: 'b' });
    expect(waitsForFive(s, 'a', 'b')).toBe(true);
    expect(waitsForFive(s, 'a', 'c')).toBe(false);
    expect(choiceFor(s, 'b', { k: 'ami', id: 'a' }, 0)?.main?.label).toBe('Taper dans sa main !');
    expect(choiceFor(s, 'c', { k: 'ami', id: 'a' }, 0)?.main?.label).toBe('Tope là !');
    const xp = s.eco.xp;
    ok(s, { k: 'five', to: 'a' }, 'b');
    expect(s.eco.xp).toBe(xp + 12);
    expect(s.stats.fives).toBe(1);
    for (const id of ['a', 'b']) expect(s.players[id].fries).toBe(s.env.clock + FIVE_BOOST);
    expect(s.players.c.fries).toBeLessThan(0);
    expect(last(s, 'tope')?.t).toContain('Basile et Alix');
    expect(waitsForFive(s, 'a', 'b')).toBe(false);
    // Encore une fois : pour le plaisir, sans gagner.
    ok(s, { k: 'five', to: 'b' });
    ok(s, { k: 'five', to: 'a' }, 'b');
    expect(s.eco.xp).toBe(xp + 12);
    expect(last(s, 'tope')?.t).toBe('');
    // Un autre duo, lui, y a droit.
    ok(s, { k: 'five', to: 'a' }, 'c');
    ok(s, { k: 'five', to: 'c' });
    expect(s.eco.xp).toBe(xp + 24);
  });
  it('une main levée trop longtemps retombe', () => {
    const s = game();
    ok(s, { k: 'five', to: 'b' });
    s.env.clock += FIVE_TIME + 0.1;
    ok(s, { k: 'five', to: 'a' }, 'b');
    expect(s.stats.fives).toBe(0);
    expect(waitsForFive(s, 'b', 'a')).toBe(true);
  });
  it('pas avec un carton dans les mains', () => {
    const s = game();
    ok(s, { k: 'take', box: loose(s)[0].id });
    expect(why(s, { k: 'five', to: 'b' })).toMatch(/mains libres/);
    expect(choiceFor(s, 'b', { k: 'ami', id: 'a' }, 0)?.main).toBeNull();
  });
});

describe('fritkot', () => {
  it('tournée générale : chacun paie… avec la caisse, et tout le monde file', () => {
    const s = game(3);
    const { money } = s.eco;
    const spot = choiceFor(s, 'a', { k: 'fritkot' }, 0);
    expect(spot?.main?.cmd).toEqual({ k: 'fries' });
    expect(spot?.alt).toMatchObject({ label: expect.stringContaining('Tournée générale'), cmd: { k: 'fries', all: true } });
    ok(s, { k: 'fries', all: true });
    expect(money - s.eco.money).toBe(3 * 350);
    expect(s.stats.fries).toBe(3);
    for (const p of Object.values(s.players)) expect(p.fries).toBe(s.env.clock + 90);
    expect(why(s, { k: 'fries', all: true }, 'b')).toMatch(/Toute l’équipe/);
    // Seul, on ne propose qu'un cornet.
    expect(choiceFor(game(1), 'a', { k: 'fritkot' }, 0)?.alt).toBeNull();
  });
});

describe('postes', () => {
  it('ne comptent qu’à partir de deux joueurs', () => {
    const s = game(1);
    ok(s, { k: 'job', id: 'livraison' });
    expect(jobOf(s, 'a')).toBeNull();
    expect(armful(s, 'a')).toBe(1);
    s.players.b = newPlayer('b', 'Basile', '#00f', null);
    expect(jobOf(s, 'a')).toBe('livraison');
    expect(armful(s, 'a')).toBe(2);
    expect(armful(s, 'b')).toBe(1);
    ok(s, { k: 'job', id: null });
    expect(armful(s, 'a')).toBe(1);
    expect(why(s, { k: 'job', id: 'patron' as 'caisse' })).toMatch(/existe pas/);
    expect(JOBS).toHaveLength(4);
  });
  it('livraisons : deux cartons du même article sans la compétence', () => {
    const s = game();
    const [one, two] = loose(s);
    two.p = one.p; two.n = one.n;
    ok(s, { k: 'take', box: one.id });
    expect(why(s, { k: 'merge', box: two.id })).toMatch(/Bras costauds/);
    ok(s, { k: 'job', id: 'livraison' });
    ok(s, { k: 'merge', box: two.id });
    expect(heldBox(s, 'a')?.c).toBe(2);
  });
  it('accueil : plus de monde et des voleurs qui rapportent double', () => {
    const s = game();
    const before = expectedCustomers(s);
    ok(s, { k: 'job', id: 'accueil' });
    expect(expectedCustomers(s) / before).toBeCloseTo(1.08, 5);
  });
  it('plus on est, plus il vient de monde, jusqu’à quatre', () => {
    expect(MAX_PLAYERS).toBe(6);
    expect([1, 2, 3, 4, 5, 6].map(coopExtra)).toEqual([0, 1, 2, 3, 3, 3]);
    const [one, two, six] = [game(1), game(2), game(6)];
    expect(expectedCustomers(two) / expectedCustomers(one)).toBeCloseTo(1 + COOP_CROWD, 5);
    expect(crowdMax(six)).toBe(crowdMax(game(4)));
  });
});

describe('défi d’équipe', () => {
  it('arrive à deux, se gagne une fois, et change le lendemain', () => {
    const s = game(1);
    teamChallenge(s);
    expect(s.defi).toBeNull();
    s.players.b = newPlayer('b', 'Basile', '#00f', null);
    teamChallenge(s);
    expect(s.defi).toMatchObject({ done: false });
    expect(last(s, 'defi')?.t).toContain(challengeText(s.defi!));
    s.defi = { k: 'chacunRayon', n: 5, arg: 'a b', xp: 50, cash: 2000, done: false };
    playerStats(s, 'a').put = 30;
    expect(challengeValue(s, s.defi)).toBe(0);
    playerStats(s, 'b').put = 4;
    teamChallenge(s);
    expect(s.defi.done).toBe(false);
    expect(challengeValue(s, s.defi)).toBe(4);
    playerStats(s, 'b').put = 5;
    const { money, xp } = s.eco;
    teamChallenge(s);
    teamChallenge(s);
    expect(s.defi.done).toBe(true);
    expect([s.eco.money - money, s.eco.xp - xp]).toEqual([2000, 50]);
    expect(countOf(s, 'defis')).toBe(1);
    close(s);
    ok(s, { k: 'nextDay', now: true });
    expect(s.defi).toBeNull();
    expect(countOf(s, 'defis')).toBe(1);
    expect(countOf(s, 'duo')).toBe(1);
  });
  it('un joueur parti ou arrivé en cours de route ne le bloque pas', () => {
    const s = game(3);
    s.defi = { k: 'chacunCaisse', n: 3, arg: 'a b', xp: 1, cash: 100, done: false };
    playerStats(s, 'a').served = 3;
    expect(challengeValue(s, s.defi)).toBe(0);
    releasePlayer(s, 'b');
    delete s.players.b;
    expect(challengeValue(s, s.defi)).toBe(3);
  });
  it('tous les défis se proposent et restent faisables à chaque niveau', () => {
    const seen = new Set<string>();
    for (let day = 1; day < 60; day++) for (const lvl of [1, 10, 30]) {
      const s = game(2 + (day % 5));
      s.env.day = day;
      s.eco.xp = xpForLevel(lvl);
      teamChallenge(s);
      const g = s.defi!;
      seen.add(g.k);
      expect(challengeText(g)).toMatch(/\d/);
      expect(g.n).toBeGreaterThan(0);
      if (g.k === 'chacunCaisse') expect(g.n * 6).toBeLessThan(40 + lvl * 8);
    }
    expect(seen.size).toBe(5);
  });
  it('trop tard dans la journée, on n’en lance plus', () => {
    const s = game();
    s.env.phase = 'ouvert';
    s.env.minute = 15 * 60;
    teamChallenge(s);
    expect(s.defi).toBeNull();
  });
});

describe('le soir', () => {
  it('le palmarès donne un titre à chacun, le meilleur d’abord', () => {
    const s = game(3);
    Object.assign(playerStats(s, 'a'), { served: 20, put: 100 });
    Object.assign(playerStats(s, 'b'), { served: 4, put: 30 });
    const list = awards(s);
    expect(list.map((x) => x.name)).toEqual(['Alix', 'Basile', 'Chloé']);
    expect(list[0].title).toMatch(/Tornade des rayons|As de la caisse/);
    expect(list[1].title).toMatch(/Renfort en caisse|Coup de main en rayon/);
    expect(list[2].title).toBe('Mascotte de l’équipe');
    expect(awards(game(1))).toEqual([]);
  });
  it('le matin attend que tout le monde soit prêt', () => {
    const s = game(3);
    close(s);
    expect(s.report?.team).toHaveLength(3);
    ok(s, { k: 'nextDay' });
    expect(s.env).toMatchObject({ day: 1, phase: 'bilan' });
    expect(notReady(s).map((p) => p.name)).toEqual(['Basile', 'Chloé']);
    ok(s, { k: 'nextDay' }, 'b');
    expect(s.env.day).toBe(1);
    ok(s, { k: 'nextDay' }, 'c');
    expect(s.env).toMatchObject({ day: 2, phase: 'matin' });
    // Et le lendemain soir, il faut recommencer.
    close(s);
    ok(s, { k: 'nextDay' });
    expect(s.env).toMatchObject({ day: 2, phase: 'bilan' });
    ok(s, { k: 'nextDay', now: true });
    expect(s.env.day).toBe(3);
  });
  it('si le dernier à lire s’en va, la journée commence toute seule', () => {
    const s = game(2);
    close(s);
    ok(s, { k: 'nextDay' });
    tick(s, 0.1, seeded('x'));
    expect(s.env.day).toBe(1);
    releasePlayer(s, 'b');
    delete s.players.b;
    tick(s, 0.1, seeded('x'));
    expect(s.env).toMatchObject({ day: 2, phase: 'matin' });
  });
  it('seul, rien ne change : on passe tout de suite au lendemain', () => {
    const s = game(1);
    close(s);
    expect(s.report?.team).toEqual([]);
    ok(s, { k: 'nextDay' });
    expect(s.env.day).toBe(2);
  });
});

describe('trophées et vieilles parties', () => {
  it('la bande au complet, et un groupe de trophées à part', () => {
    const s = game(4);
    expect(countOf(s, 'band')).toBe(4);
    for (const id of ['b', 'c', 'd']) delete s.players[id];
    expect(countOf(s, 'band')).toBe(1);
    expect(TROPHIES.filter((t) => t.group === 'equipe')).toHaveLength(7);
  });
  it('une partie d’avant la mise à jour reçoit ce qui lui manque', () => {
    const s = game(1);
    const old = JSON.parse(JSON.stringify(s)) as Record<string, unknown> & GameState;
    delete (old as Partial<GameState>).defi;
    delete (old.stats as Partial<GameState['stats']>).passes;
    old.stats.players.x = { name: 'Alix', put: 3, served: 2, caught: 0, recycled: 1 } as GameState['stats']['players'][string];
    const now = upgrade(old);
    expect(now.defi).toBeNull();
    expect(now.stats.passes).toBe(0);
    expect(now.stats.players.x).toEqual({ name: 'Alix', put: 3, served: 2, caught: 0, recycled: 1, passed: 0, loaded: 0, shooed: 0, signs: 0, tips: 0 });
  });
});
