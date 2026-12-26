import { describe, expect, it } from 'vitest';
import { FREE_ITEMS, ITEMS, PRICE_FLOORS, SLOTS, rarityOf } from '../../config/shop';
import { DATA } from '../../data';
import type { GameMode, HistoryEntry, Player, PlayerResult, RoomState, Submission } from '../../types';
import { buy, cleanWallet, coinsOf, credit, emptyWallet, gainsOf, mergeWallets, owns, payout } from '../economy';
import { applyBets } from '../modifiers';
import { computeBluffResults, computeEstimateResults, computeFreeTextResults, computeQuizResults, computeVoteResults, computeWhoseResults } from '../scoring';

const player = (over: Partial<Player> = {}): Player => ({
  name: 'X', avatar: 'santa', color: '#fff', generation: 'gen_80_90', duoId: 'Solo', score: 0, active: true, isBot: false,
  joinedAtQuestion: 0, joinedAt: 0, jokers: { double: true, shield: true, poker: true }, ...over,
});
const roomWith = (mode: GameMode, players: Record<string, Player>, points: Record<string, number>[]): RoomState => ({
  meta: { activeMode: mode, roundIndex: 1, createdAt: 1 },
  players,
  history: Object.fromEntries(points.map((p, i) => [`q${i}`, { points: p } as HistoryEntry])),
} as unknown as RoomState);

/* ---- Simulation de soirées avec les vraies règles de points -------- */

/** Hasard reproductible : le test donne toujours le même résultat. */
function seeded(seed: number) {
  let s = seed;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Niveaux d'une famille de 6 : chance de trouver, du fort au petit dernier. */
const LEVELS = [0.8, 0.68, 0.58, 0.5, 0.42, 0.3];
const IDS = LEVELS.map((_, i) => `p${i}`);
const PLAYERS = Object.fromEntries(IDS.map((id) => [id, player({ name: id })]));

function playGame(mode: GameMode, n: number, rnd: () => number): Record<string, number>[] {
  const other = (me: string) => { const l = IDS.filter((i) => i !== me); return l[Math.floor(rnd() * l.length)]; };
  const totals: Record<string, number> = Object.fromEntries(IDS.map((i) => [i, 0]));
  const out: Record<string, number>[] = [];
  for (let k = 0; k < n; k++) {
    const subs: Record<string, Submission> = {};
    const multiplier = k === n - 1 ? 2 : 1;
    let results: Record<string, PlayerResult>;
    const star = IDS[Math.floor(rnd() * IDS.length)];
    if (mode === 'culture_g') {
      const question = DATA.culture_g[Math.floor(rnd() * DATA.culture_g.length)];
      IDS.forEach((id, i) => {
        const sure = rnd() < LEVELS[i] * 0.55;
        const difficulty = sure ? 'cash' : rnd() < 0.75 ? 'carre' : 'duo';
        const ok = sure ? rnd() < 0.85 : rnd() < Math.max(LEVELS[i], difficulty === 'duo' ? 0.6 : 0);
        subs[id] = { difficulty, answerValue: ok ? question.answer : 'zzzz', submittedAt: rnd() * 1000 };
      });
      results = computeQuizResults({ question, mode, submissions: subs, eligibleIds: IDS, players: PLAYERS, allowYearTolerance: true, speedBonusMode: 'doux' });
      if (k === n - 1) applyBets(results, Object.fromEntries(IDS.map((id) => [id, { pct: [0, 25, 50, 100][Math.floor(rnd() * 4)], at: 0 }])), totals);
    } else if (mode === 'famille') {
      for (const id of IDS) subs[id] = { targetId: rnd() < 0.45 ? star : other(id), guessId: k % 3 === 0 ? (rnd() < 0.4 ? star : other(id)) : null, submittedAt: rnd() };
      results = computeVoteResults({ submissions: subs, eligibleIds: IDS, targetIds: IDS, multiplier, speedBonusEnabled: false }).results;
    } else if (mode === 'betisier') {
      const votes: Record<string, string> = {};
      for (const id of IDS) {
        subs[id] = { freeText: 'x', submittedAt: rnd() };
        votes[id] = star !== id && rnd() < 0.4 ? star : other(id);
      }
      results = computeFreeTextResults({ submissions: subs, eligibleIds: IDS, votes, authors: Object.fromEntries(IDS.map((i) => [i, i])), multiplier, pointsPerVote: 100, unanimityBonus: 200 }).results;
    } else if (mode === 'photos' || mode === 'selfies') {
      IDS.forEach((id, i) => { subs[id] = { targetId: rnd() < (mode === 'selfies' ? 0.75 : LEVELS[i]) ? star : other(id), submittedAt: rnd() }; });
      results = computeWhoseResults({ submissions: subs, eligibleIds: IDS, ownerId: star, multiplier, speedBonusMode: mode === 'selfies' ? 'doux' : undefined }).results;
    } else if (mode === 'estimation') {
      // Plus on est fort, plus on tombe près de la réponse.
      IDS.forEach((id, i) => { subs[id] = { answerValue: String(1000 + Math.round(rnd() * 900 * (1.1 - LEVELS[i]))), submittedAt: rnd() }; });
      results = computeEstimateResults({ submissions: subs, eligibleIds: IDS, value: 1000, multiplier }).results;
    } else {
      IDS.forEach((id, i) => { if (id !== star) subs[id] = { answerValue: rnd() < LEVELS[i] * 0.8 ? 't' : rnd() < 0.5 ? 'a' : 'b', submittedAt: rnd() }; });
      results = computeBluffResults({ submissions: subs, eligibleIds: IDS, authorId: star, truthId: 't', lieIds: ['a', 'b'], multiplier: 1 }).results;
    }
    for (const id of IDS) totals[id] += results[id]?.points ?? 0;
    out.push(Object.fromEntries(Object.entries(results).map(([id, r]) => [id, r.points])));
  }
  return out;
}

const SIM: [GameMode, number][] = [['culture_g', 12], ['famille', 12], ['betisier', 10], ['photos', 18], ['selfies', 6], ['bluff', 6], ['estimation', 12]];
const ROUNDS = 400;

/** Pièces moyennes par jeu et par joueur, du plus fort au plus faible. */
function averages() {
  const rnd = seeded(2026);
  return Object.fromEntries(SIM.map(([mode, n]) => {
    const sums = IDS.map(() => 0);
    for (let g = 0; g < ROUNDS; g++) {
      const room = roomWith(mode, PLAYERS, playGame(mode, n, rnd));
      IDS.forEach((id, i) => { sums[i] += payout(room, id)!.total; });
    }
    return [mode, sums.map((s) => s / ROUNDS)];
  })) as Record<string, number[]>;
}

describe('économie de la boutique', () => {
  const avg = averages();
  /** Soirée type : 5 jeux pris au hasard. */
  const evening = IDS.map((_, i) => (5 * SIM.reduce((s, [m]) => s + avg[m][i], 0)) / SIM.length);
  const mean = evening.reduce((a, b) => a + b, 0) / evening.length;
  if (import.meta.env.VITE_ECONOMY) {
    console.table(Object.fromEntries(Object.entries(avg).map(([m, v]) => [m, v.map(Math.round)])));
    console.log('Soirée de 5 jeux :', evening.map(Math.round), 'moyenne', Math.round(mean));
    const total = ITEMS.reduce((s, i) => s + i.price, 0);
    console.log(`${ITEMS.length} articles, ${total} pièces, soit ${Math.round(total / mean)} soirées pour tout avoir`);
    for (const [r, p] of Object.entries(PRICE_FLOORS)) console.log(r, ITEMS.filter((i) => rarityOf(i.price) === r).length, 'articles, dès', (p / mean).toFixed(1), 'soirée(s)');
  }

  it('tout le monde peut s’offrir une bricole dans la soirée, même le dernier', () => {
    expect(Math.min(...evening)).toBeGreaterThan(PRICE_FLOORS.commun);
  });
  it('le meilleur gagne plus, sans écraser les autres', () => {
    expect(evening[0]).toBeGreaterThan(evening[5] * 1.2);
    expect(evening[0]).toBeLessThan(evening[5] * 3);
  });
  it('rien de trop facile : épique ≥ 2 soirées, légendaire ≥ 6 soirées en moyenne', () => {
    expect(PRICE_FLOORS.rare / mean).toBeGreaterThan(0.7);
    expect(PRICE_FLOORS.epique / mean).toBeGreaterThan(2);
    expect(PRICE_FLOORS.legendaire / mean).toBeGreaterThan(6);
  });
  it('aucun jeu n’est une mine de pièces (à durée égale)', () => {
    const perQuestion = SIM.map(([m, n]) => avg[m].reduce((a, b) => a + b, 0) / n);
    expect(Math.max(...perQuestion)).toBeLessThan(Math.min(...perQuestion) * 1.6);
  });
});

describe('pièces d’un jeu', () => {
  const two = { a: player(), b: player() };
  it('ne paie que les points de ce jeu, pas les scores cumulés', () => {
    const few = payout(roomWith('culture_g', { a: player({ score: 99999 }), b: player() }, [{ a: 300, b: 0 }]), 'a');
    expect(few).toEqual(payout(roomWith('culture_g', two, [{ a: 300, b: 0 }]), 'a'));
  });
  it('un score énorme (Tout ou Rien) reste plafonné', () => {
    const q = Array.from({ length: 12 }, () => ({ a: 5000, b: 0 }));
    expect(payout(roomWith('culture_g', two, q), 'a')!.total).toBeLessThanOrEqual(100);
  });
  it('rien pour le tricheur, pas de podium contre des bots ni à égalité générale', () => {
    expect(payout(roomWith('culture_g', { a: player({ cheater: true }), b: player() }, [{ a: 500, b: 0 }]), 'a')!.total).toBe(0);
    expect(payout(roomWith('culture_g', { a: player(), b: player({ isBot: true }) }, [{ a: 500, b: 0 }]), 'a')!.podium).toBe(0);
    expect(payout(roomWith('culture_g', two, [{ a: 500, b: 500 }]), 'a')!.podium).toBe(0);
  });
  it('rien sans avoir joué, jamais de perte avec un score négatif', () => {
    expect(payout(roomWith('culture_g', two, [{ b: 100 }]), 'a')).toBeNull();
    expect(payout(roomWith('culture_g', two, [{ a: -400, b: 100 }]), 'a')!.total).toBe(0);
  });
});

describe('Grande Soirée', () => {
  const players = { a: player(), b: player() };
  const show = (index: number) => ({
    meta: { activeMode: 'culture_g', roundIndex: 9, createdAt: 1, show: { id: 7, index, steps: [{ mode: 'culture_g', count: 12 }, { mode: 'famille', count: 12 }, { mode: 'culture_g', count: 3, finale: true }] } },
    players,
    history: Object.fromEntries([0, 1, 2].slice(0, index + 1).flatMap((s) => Array.from({ length: s === 2 ? 3 : 12 }, (_, q) => [`s${s}q${q}`, { points: { a: s === 1 ? 200 : 300, b: 50 } }]))),
  } as unknown as RoomState);
  it('chaque jeu fini est payé, le jeu en cours attend son podium', () => {
    expect(gainsOf('ABCD', show(0), 'a', false)).toEqual([]);
    expect(gainsOf('ABCD', show(1), 'a', false).map((g) => g.key)).toEqual(['ABCD-1-show7-0']);
    expect(gainsOf('ABCD', show(2), 'a', true)).toHaveLength(3);
  });
  it('un jeu garde le même montant pendant toute la soirée, et vaut autant que joué seul', () => {
    const early = gainsOf('ABCD', show(1), 'a', false)[0];
    expect(gainsOf('ABCD', show(2), 'a', true)[0]).toEqual(early);
    expect(early.pay).toEqual(payout(roomWith('culture_g', players, Array.from({ length: 12 }, () => ({ a: 300, b: 50 }))), 'a'));
  });
  it('les points doublés d’un petit jeu ne doublent pas les pièces', () => {
    const boosted = gainsOf('ABCD', show(2), 'a', true)[1].pay;
    expect(boosted).toEqual(payout(roomWith('famille', players, Array.from({ length: 12 }, () => ({ a: 100, b: 25 }))), 'a'));
  });
});

describe('porte-monnaie', () => {
  const rich = credit(emptyWallet(), 'g1', 500, 1);
  it('un jeu n’est payé qu’une fois', () => {
    expect(coinsOf(credit(rich, 'g1', 500, 2))).toBe(500);
    expect(coinsOf(credit(rich, 'g2', 20, 2))).toBe(520);
  });
  it('acheter retire le prix, enfile l’article, et pas deux fois', () => {
    const w = buy(rich, 'tete-cowboy', 5);
    expect(coinsOf(w)).toBe(170);
    expect(w.character.gear.tete).toBe('tete-cowboy');
    expect(buy(w, 'tete-cowboy', 6)).toBe(w);
  });
  it('pas assez de pièces : rien ne change', () => {
    expect(buy(rich, 'tete-couronne', 5)).toBe(rich);
  });
  it('retire ce qui est porté sans avoir été acheté', () => {
    const w = cleanWallet({ earned: 10, at: 1, character: { look: {}, gear: { tete: 'tete-couronne', cou: 'cou-echarpe' } } });
    expect(w.character.gear).toEqual({ cou: 'cou-echarpe' });
  });
  it('fusionne téléphone et compte sans perdre d’achat ni payer deux fois', () => {
    const phone = buy(rich, 'tete-cowboy', 9);
    const w = mergeWallets(phone, rich);
    expect(owns(w, 'tete-cowboy')).toBe(true);
    expect(coinsOf(w)).toBe(170);
    expect(mergeWallets(rich, phone)).toEqual(w);
  });
});

describe('catalogue', () => {
  it('identifiants uniques, un article offert ou abordable par rayon', () => {
    expect(new Set(ITEMS.map((i) => i.id)).size).toBe(ITEMS.length);
    expect(FREE_ITEMS.length).toBeGreaterThan(2);
    for (const s of SLOTS) expect(Math.min(...ITEMS.filter((i) => i.slot === s.id).map((i) => i.price))).toBeLessThanOrEqual(150);
  });
});
