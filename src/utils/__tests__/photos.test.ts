import { describe, expect, it } from 'vitest';
import { computeWhoseResults } from '../scoring';

const sub = (targetId: string | null) => ({ targetId, submittedAt: 1 });

describe('À qui la photo ? : points', () => {
  it('+100 pour la bonne personne, +50 au propriétaire par joueur piégé', () => {
    const { results } = computeWhoseResults({
      submissions: { a: sub('c'), b: sub('d'), c: sub('a'), d: sub('c') },
      eligibleIds: ['a', 'b', 'c', 'd'],
      ownerId: 'c',
      multiplier: 1,
    });
    expect(results.a.points).toBe(100);
    expect(results.a.correct).toBe(true);
    expect(results.b.points).toBe(0);
    expect(results.d.points).toBe(100);
    // Le choix du propriétaire (pour brouiller les pistes) ne compte pas.
    expect(results.c.points).toBe(50);
    expect(results.c.votesReceived).toBe(1);
    expect(results.c.correct).toBe(false);
  });
  it('abstention : endormi, ne compte pas comme piégé ; finale ×2', () => {
    const { results } = computeWhoseResults({
      submissions: { a: sub('b') },
      eligibleIds: ['a', 'b', 'c'],
      ownerId: 'c',
      multiplier: 2,
    });
    expect(results.b.asleep).toBe(true);
    expect(results.a.points).toBe(0);
    expect(results.c.points).toBe(100);
  });
  it('propriétaire inconnu : personne ne marque', () => {
    const { results } = computeWhoseResults({ submissions: { a: sub('b') }, eligibleIds: ['a', 'b'], ownerId: null, multiplier: 1 });
    expect(results.a.points).toBe(0);
  });
});
