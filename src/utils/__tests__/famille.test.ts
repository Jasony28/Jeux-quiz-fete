import { describe, expect, it } from 'vitest';
import { computeFreeTextResults, computeVoteResults } from '../scoring';
import { computeTrophies } from '../trophies';
import type { HistoryEntry, Player } from '../../types';

const ids = ['a', 'b', 'c', 'd'];

describe('vote_double', () => {
  it('majorité +100, pronostic exact +150, finale ×2', () => {
    const subs = {
      a: { targetId: 'c', guessId: 'c', submittedAt: 1 },
      b: { targetId: 'c', guessId: 'a', submittedAt: 2 },
      c: { targetId: 'a', guessId: 'c', submittedAt: 3 },
    };
    const { results, majorityIds } = computeVoteResults({ submissions: subs, eligibleIds: ids, targetIds: ids, multiplier: 1, speedBonusEnabled: false });
    expect(majorityIds).toEqual(['c']);
    expect(results.a.points).toBe(250);
    expect(results.b.points).toBe(100);
    expect(results.c.points).toBe(150);
    expect(results.d.asleep).toBe(true);
    const fin = computeVoteResults({ submissions: subs, eligibleIds: ids, targetIds: ids, multiplier: 2, speedBonusEnabled: false });
    expect(fin.results.a.points).toBe(500);
  });
});

describe('jokers', () => {
  const subs = {
    a: { targetId: 'c', submittedAt: 1, jokerUsed: 'poker' as const },
    b: { targetId: 'd', submittedAt: 2, jokerUsed: 'poker' as const },
    c: { targetId: 'd', submittedAt: 3, jokerUsed: 'double' as const },
    d: { targetId: 'a', submittedAt: 4, jokerUsed: 'shield' as const },
  };
  it('Double Vote compte double, Poker ×2 / −75, Bouclier +50', () => {
    const { results, voteCounts, majorityIds } = computeVoteResults({ submissions: subs, eligibleIds: ids, targetIds: ids, multiplier: 1, speedBonusEnabled: false, jokersEnabled: true });
    expect(voteCounts).toEqual({ c: 1, d: 3, a: 1 });
    expect(majorityIds).toEqual(['d']);
    expect(results.b).toMatchObject({ jokerDelta: 100, points: 200 });
    expect(results.a).toMatchObject({ jokerDelta: -75, points: -75 });
    expect(results.d).toMatchObject({ jokerDelta: 50, points: 50 });
  });
  it('jokers désactivés : aucun effet', () => {
    const { results, voteCounts } = computeVoteResults({ submissions: subs, eligibleIds: ids, targetIds: ids, multiplier: 1, speedBonusEnabled: false });
    expect(voteCounts.d).toBe(2);
    expect(results.a.points).toBe(0);
  });
});

describe('free_text', () => {
  it('+60 par vote, auto-vote ignoré, ×2 en finale', () => {
    const subs = {
      a: { freeText: 'Des chaussettes', submittedAt: 1 },
      b: { freeText: 'Un aspirateur', submittedAt: 2 },
      c: { freeText: 'Rien', submittedAt: 3 },
    };
    const authors = { x1: 'a', x2: 'b', x3: 'c' };
    const votes = { a: 'x2', b: 'x2', c: 'x2', d: 'x1' };
    const { results } = computeFreeTextResults({ submissions: subs, eligibleIds: ids, votes, authors, multiplier: 2 });
    expect(results.b.votesReceived).toBe(2);
    expect(results.b.points).toBe(240);
    expect(results.a.points).toBe(120);
    expect(results.c.points).toBe(0);
    expect(results.d.asleep).toBe(true);
  });
});

const P = (duoId: string): Player => ({
  name: 'x', avatar: 'santa', color: '#fff', generation: 'gen_80_90', duoId, score: 0, active: true, isBot: false,
  joinedAtQuestion: 0, joinedAt: 0, jokers: { double: true, shield: true, poker: true },
});

describe('trophées', () => {
  it('calcule les trophées depuis l’historique', () => {
    const players = { a: P('Couple A'), b: P('Couple A'), c: P('Solo'), d: P('Solo') };
    const h = (targets: Record<string, string>, majorityIds: string[], responseMs: Record<string, number>, comments = {}): HistoryEntry =>
      ({ questionId: 'q', mode: 'famille', kind: 'vote_classic', points: {}, targets, majorityIds, responseMs, comments });
    const history = [
      h({ a: 'c', b: 'c', c: 'b', d: 'c' }, ['c'], { a: 1000, b: 5000, c: 3000, d: 2000 }, { a: true }),
      h({ a: 'c', b: 'c', c: 'd', d: 'c' }, ['c'], { a: 1200, b: 6000, c: 3000, d: 2000 }, { a: true, c: true }),
    ];
    const t = Object.fromEntries(computeTrophies(history, players).map((x) => [x.id, x.winners]));
    expect(t.telepathe.sort()).toEqual(['a', 'b', 'd']);
    expect(t.ennemi).toEqual(['c']);
    expect(t.ange.sort()).toEqual(['a']);
    expect(t.mouton).toEqual(['c']);
    expect(t.fusionnel.sort()).toEqual(['a', 'b']);
    expect(t.plume).toEqual(['a']);
    expect(t.rapide).toEqual(['a']);
    expect(t.escargot).toEqual(['b']);
  });
});
