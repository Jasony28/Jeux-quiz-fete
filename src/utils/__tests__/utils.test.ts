import { describe, expect, it } from 'vitest';
import { speedBonus, computeRanks } from '../speedBonus';
import { fuzzyMatch, normalize } from '../fuzzyMatch';
import { alternateMusicTypes } from '../musicOrder';
import { computeQuizResults, computeVoteResults, applyScores } from '../scoring';
import { shuffle } from '../shuffle';
import type { Player, QuizQuestion } from '../../types';

describe('speedBonus', () => {
  it('5 joueurs actifs', () => {
    expect([0, 1, 2, 3, 4].map((r) => speedBonus(r, 5))).toEqual([200, 150, 100, 50, 0]);
    expect([0, 1, 2, 3, 4].map((r) => speedBonus(r, 5, 'doux'))).toEqual([100, 80, 70, 50, 30]);
    expect(speedBonus(0, 5, 'off')).toBe(0);
  });
  it('12 joueurs actifs', () => {
    expect([...Array(12).keys()].map((r) => speedBonus(r, 12))).toEqual([
      200, 180, 160, 150, 130, 110, 90, 70, 50, 40, 20, 0,
    ]);
  });
  it('égalité exacte = même rang', () => {
    const r = computeRanks([
      { id: 'a', submittedAt: 10 },
      { id: 'b', submittedAt: 5 },
      { id: 'c', submittedAt: 10 },
      { id: 'd', submittedAt: 20 },
    ]);
    expect(Object.fromEntries(r)).toEqual({ b: 0, a: 1, c: 1, d: 3 });
  });
});

describe('fuzzyMatch', () => {
  it('normalise accents, ponctuation, articles', () => {
    expect(normalize("  L'Étoile, du Nord ! ")).toBe('etoile du nord');
    expect(normalize('La Petite Maison')).toBe('petite maison');
  });
  it('tolérance Levenshtein', () => {
    expect(fuzzyMatch('canbera', 'Canberra')).toBe(true); // 1 faute, 8 car.
    expect(fuzzyMatch('canbrr', 'Canberra')).toBe(true); // 2 fautes
    expect(fuzzyMatch('sydney', 'Canberra')).toBe(false); // autre réponse
    expect(fuzzyMatch('michel jakson', 'Michael Jackson')).toBe(true); // phonétique
    expect(fuzzyMatch('tamagochi', 'Tamagotchi')).toBe(true);
    expect(fuzzyMatch('venus', 'Mars', [], { wrongOptions: ['Vénus', 'Jupiter'] })).toBe(false);
    expect(fuzzyMatch('mrs', 'Mars')).toBe(true); // 1 faute, 4 car.
    expect(fuzzyMatch('au', 'Au')).toBe(true);
    expect(fuzzyMatch('ag', 'Au')).toBe(false); // < 4 car. : exact
    expect(fuzzyMatch('loire', 'La Loire')).toBe(true);
    expect(fuzzyMatch('cameron', 'James Cameron', ['Cameron'])).toBe(true);
  });
  it('pas de tolérance pour les nombres', () => {
    expect(fuzzyMatch('1988', '1989')).toBe(false);
    expect(fuzzyMatch(' 1989 ', '1989')).toBe(true);
  });
});

describe('alternateMusicTypes', () => {
  it('alterne tant qu’il reste des questions', () => {
    const qs = [
      { id: 1, musicType: 'artiste' as const },
      { id: 2, musicType: 'artiste' as const },
      { id: 3, musicType: 'artiste' as const },
      { id: 4, musicType: 'titre' as const },
      { id: 5, musicType: 'annee' as const },
      { id: 6, musicType: 'annee' as const },
    ];
    expect(alternateMusicTypes(qs).map((q) => q.musicType)).toEqual([
      'artiste', 'titre', 'annee', 'artiste', 'annee', 'artiste',
    ]);
  });
});

describe('shuffle déterministe', () => {
  it('même graine, même ordre', () => {
    expect(shuffle([1, 2, 3, 4], 'x')).toEqual(shuffle([1, 2, 3, 4], 'x'));
  });
});

const player = (generation: Player['generation']): Player => ({
  name: 'p', avatar: 'santa', color: '#fff', generation, duoId: 'Solo', score: 0, active: true, isBot: false,
  joinedAtQuestion: 0, joinedAt: 0, jokers: { double: true, shield: true, poker: true },
});

describe('computeQuizResults', () => {
  const q: QuizQuestion = {
    id: 'q', question: '?', answer: '1989', wrongOptions: ['1', '2', '3'], duoWrongOption: '1',
    musicType: 'annee', yearTolerance: 2, generation: 'gen_80_90',
  };
  const players = { a: player('gen_80_90'), b: player('gen_70_80'), c: player('gen_80_90'), d: player('gen_80_90'), e: player('gen_80_90') };
  const submissions = {
    a: { difficulty: 'cash' as const, answerValue: '1989', submittedAt: 300 },
    b: { difficulty: 'carre' as const, answerValue: '1989', submittedAt: 100 },
    c: { difficulty: 'cash' as const, answerValue: '1990', submittedAt: 50 },
    d: { difficulty: 'duo' as const, answerValue: '1', submittedAt: 10 },
  };
  const base = { question: q, mode: 'generations' as const, submissions, eligibleIds: ['a', 'b', 'c', 'd', 'e'], players, allowYearTolerance: true };

  it('cash / carré / duo + vitesse + tolérance + contre-génération', () => {
    const r = computeQuizResults(base);
    expect(r.b).toMatchObject({ exact: true, base: 300, rank: 0, speedBonus: 200, contreGen: 100, points: 600 });
    expect(r.a).toMatchObject({ exact: true, base: 500, rank: 1, speedBonus: 150, contreGen: 0, points: 650 });
    expect(r.c).toMatchObject({ exact: false, tolerance: true, base: 250, speedBonus: 0, points: 250 });
    expect(r.d).toMatchObject({ correct: false, points: 0, chambrage: true });
    expect(r.e).toMatchObject({ asleep: true, points: 0, chambrage: true });
  });

  it('arbitrage Hôte : reclasse les bonus vitesse', () => {
    const r = computeQuizResults({ ...base, overrides: { c: true } });
    expect(r.c).toMatchObject({ exact: true, overridden: true, rank: 0, speedBonus: 200, points: 700 });
    expect(r.b).toMatchObject({ rank: 1, speedBonus: 150 });
    expect(r.a).toMatchObject({ rank: 2, speedBonus: 100 });
    const r2 = computeQuizResults({ ...base, overrides: { a: false } });
    expect(r2.a.points).toBe(0);
    expect(applyScores({ a: 100, b: 0 }, r2)).toEqual({ a: 100, b: 600 });
  });
});

describe('computeVoteResults', () => {
  it('majorité (égalités incluses) + bonus rapidité + finale', () => {
    const subs = {
      a: { targetId: 'c', submittedAt: 3 },
      b: { targetId: 'c', submittedAt: 1 },
      c: { targetId: 'a', submittedAt: 2 },
      d: { targetId: 'a', submittedAt: 4 },
    };
    const { results, voteCounts, majorityIds } = computeVoteResults({
      submissions: subs, eligibleIds: ['a', 'b', 'c', 'd', 'e'], targetIds: ['a', 'b', 'c', 'd', 'e'], multiplier: 2, speedBonusEnabled: true,
    });
    expect(voteCounts).toEqual({ a: 2, c: 2 });
    expect(majorityIds.sort()).toEqual(['a', 'c']);
    expect(results.b.points).toBe(200 + 60);
    expect(results.d.points).toBe(200 + 20);
    expect(results.e.asleep).toBe(true);
  });
});
