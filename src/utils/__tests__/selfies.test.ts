import { describe, expect, it } from 'vitest';
import type { Player, RoomState } from '../../types';
import { rankMoves } from '../rankMoves';
import { computeWhoseResults } from '../scoring';
import { buildSelfiePlaylist, hideableIds, parseSelfieId, selfieEffect, selfieId } from '../selfies';

const player = (patch: Partial<Player> = {}): Player => ({
  name: 'X', avatar: 'santa', color: '#fff', generation: 'gen_80_90', duoId: 'Solo', score: 0, active: true, isBot: false,
  joinedAtQuestion: 0, joinedAt: 0, jokers: { double: true, shield: true, poker: true }, ...patch,
});
const room = (players: Record<string, Player>, rankBase?: Record<string, number>) => ({ players, rankBase }) as unknown as RoomState;

describe('Qui se cache là ?', () => {
  it('chaque tête passe, certaines repassent, jamais deux fois de suite', () => {
    for (let n = 3; n <= 12; n++) {
      const ids = Array.from({ length: n }, (_, i) => `p_${i}`);
      for (let k = 0; k < 40; k++) {
        const list = buildSelfiePlaylist(ids);
        const owners = list.map((id) => parseSelfieId(id)!.playerId);
        expect(new Set(owners).size).toBe(n);
        expect(list.length).toBe(n + Math.ceil(n / 2));
        expect(new Set(list).size).toBe(list.length);
        expect(owners.some((o, i) => o === owners[i - 1])).toBe(false);
      }
    }
    expect(buildSelfiePlaylist(['a', 'b'])).toEqual([]);
  });
  it('un joueur qui repasse change d’effet', () => {
    expect(selfieEffect(selfieId('p_a', 0))).not.toBe(selfieEffect(selfieId('p_a', 1)));
  });
  it('seuls les joueurs actifs avec selfie (et les bots) sont cachés', () => {
    const r = room({ a: player({ photo: 'data:x' }), b: player(), c: player({ isBot: true }), d: player({ photo: 'data:x', active: false }) });
    expect(hideableIds(r)).toEqual(['a', 'c']);
  });
  it('bonus au plus rapide ; +50 à la personne cachée par joueur piégé', () => {
    const { results } = computeWhoseResults({
      submissions: { b: { targetId: 'a', submittedAt: 20 }, c: { targetId: 'a', submittedAt: 10 }, d: { targetId: 'b', submittedAt: 5 } },
      eligibleIds: ['a', 'b', 'c', 'd'], ownerId: 'a', multiplier: 1, speedBonusMode: 'doux',
    });
    expect(results.c.points).toBe(200);
    expect(results.b.points).toBeGreaterThan(100);
    expect(results.b.points).toBeLessThan(results.c.points);
    expect(results.d.points).toBe(0);
    expect(results.a.points).toBe(50);
  });
});

describe('évolution du classement', () => {
  const players = { a: player({ score: 300, joinedAt: 1 }), b: player({ score: 500, joinedAt: 2 }), c: player({ score: 400, joinedAt: 3 }) };
  it('places gagnées et perdues depuis le classement précédent', () => {
    const m = rankMoves(room(players, { a: 300, b: 100, c: 200 }));
    expect(m.before).toEqual(['a', 'c', 'b']);
    expect(m.after).toEqual(['b', 'c', 'a']);
    expect(m.moves).toEqual({ a: -2, b: 2, c: 0 });
  });
  it('premier classement (tous à 0) ou ancienne partie : aucune place annoncée', () => {
    expect(rankMoves(room(players, { a: 0, b: 0, c: 0 })).moves).toBeNull();
    expect(Object.values(rankMoves(room(players)).moves!)).toEqual([0, 0, 0]);
  });
});
