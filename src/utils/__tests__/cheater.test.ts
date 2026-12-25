import { describe, expect, it } from 'vitest';
import { canDisqualify, cheatersOf, rankedRoom } from '../../lib/room';
import type { Player, RoomState } from '../../types';
import { summaryHtml } from '../exportSummary';
import { finalProgress } from '../finale';

const player = (name: string, score: number, cheater?: boolean): Player => ({
  name, score, cheater, avatar: 'santa', color: '#fff', generation: 'gen_80_90', duoId: 'Solo', active: true, isBot: false,
  joinedAtQuestion: 0, joinedAt: 0, jokers: { double: true, shield: true, poker: true },
});
const room = (players: Record<string, Player>) => ({ meta: { phase: 'FINAL_AWARDS', finalAt: 1000, totalQuestions: 5 }, players }) as unknown as RoomState;

describe('tricheurs', () => {
  const r = room({ a: player('Filou', 900, true), b: player('Mamie', 500), c: player('Papy', 300) });

  it('le tricheur sort du classement final sans perdre ses points', () => {
    expect(Object.keys(rankedRoom(r).players!)).toEqual(['b', 'c']);
    expect(cheatersOf(r).map(([id]) => id)).toEqual(['a']);
    expect(r.players!.a.score).toBe(900);
  });
  it('personne n’a triché : la salle est inchangée', () => {
    const clean = room({ b: player('Mamie', 500) });
    expect(rankedRoom(clean)).toBe(clean);
  });
  it('il reste toujours quelqu’un au classement', () => {
    expect(canDisqualify(r)).toBe(true);
    expect(canDisqualify(room({ a: player('Filou', 1, true), b: player('Mamie', 1) }))).toBe(false);
  });
  it('podium à suspense : pas de 3e place s’il ne reste que 2 joueurs', () => {
    expect(finalProgress(r, 1000 + 3600)!.step).toBe('second');
  });
  it('page souvenirs : cité hors classement, absent du tableau', () => {
    const html = summaryHtml(r);
    expect(html).toContain('Hors classement pour triche');
    expect(html.match(/Filou/g)).toHaveLength(1);
  });
});
