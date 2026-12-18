import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS } from '../../lib/room';
import { computeFreeTextResults, computeQuizResults } from '../scoring';
import type { Player, QuizQuestion } from '../../types';

const player = (): Player => ({
  name: 'x', avatar: 'santa', color: '#fff', generation: 'gen_80_90', duoId: 'Solo', score: 0, active: true, isBot: false,
  joinedAtQuestion: 0, joinedAt: 0, jokers: { double: true, shield: true, poker: true },
});

describe('conformité au cahier des charges', () => {
  it('réglages par défaut', () => {
    expect(DEFAULT_SETTINGS).toMatchObject({
      questionCount: 12, perGenerationCount: 4, voteSpeedBonus: false, yearToleranceValue: 2, finaleDoublePoints: true, timerSeconds: 60,
    });
  });

  it('tolérance année ±2 ans par défaut : moitié des points en Cash, sans bonus vitesse', () => {
    const q: QuizQuestion = { id: 'y', musicType: 'annee', question: '?', answer: '1989', wrongOptions: ['1986', '1991', '1984'], duoWrongOption: '1991' };
    const subs = {
      a: { difficulty: 'cash' as const, answerValue: '1991', submittedAt: 1 },
      b: { difficulty: 'cash' as const, answerValue: '1992', submittedAt: 2 },
      c: { difficulty: 'cash' as const, answerValue: '1989', submittedAt: 3 },
    };
    const base = { question: q, mode: 'musique' as const, submissions: subs, eligibleIds: ['a', 'b', 'c'], players: { a: player(), b: player(), c: player() }, allowYearTolerance: true };
    const r = computeQuizResults(base);
    expect(r.a).toMatchObject({ tolerance: true, base: 250, speedBonus: 0, points: 250 });
    expect(r.b.points).toBe(0);
    expect(r.c.exact).toBe(true);
    expect(computeQuizResults({ ...base, yearToleranceValue: 1 }).a.points).toBe(0);
    expect(computeQuizResults({ ...base, allowYearTolerance: false }).a.points).toBe(0);
  });

  it('pas de joker sur la réponse libre', () => {
    const subs = {
      a: { freeText: 'A', submittedAt: 1, jokerUsed: 'double' as const },
      b: { freeText: 'B', submittedAt: 2, jokerUsed: 'poker' as const },
    };
    const { results, voteCounts } = computeFreeTextResults({ submissions: subs, eligibleIds: ['a', 'b'], votes: { a: 'x2' }, authors: { x1: 'a', x2: 'b' }, multiplier: 1 });
    expect(voteCounts).toEqual({ b: 1 });
    expect(results.b).toMatchObject({ points: 60, jokerUsed: null });
    expect(results.a).toMatchObject({ points: 0, jokerUsed: null });
  });
});
