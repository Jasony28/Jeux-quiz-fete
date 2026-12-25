import { describe, expect, it } from 'vitest';
import type { RoomState } from '../../types';
import { currentGameScore, finishedGames, gameWinners, marathonStep, totalScores } from '../marathon';

const room = (patch: Record<string, unknown> = {}, late = 'zero') => ({
  meta: { activeMode: 'musique', marathon: { modes: ['culture_g', 'musique'], index: 1 } },
  settings: { lateJoinScoreMode: late },
  players: { a: { name: 'Ana', score: 100 }, b: { name: 'Bob', score: 700 }, c: { name: 'Cleo', score: 0 } },
  gameScores: { g0: { mode: 'culture_g', points: { a: 500, b: 300 } } },
  ...patch,
}) as unknown as RoomState;

describe('multi-quiz', () => {
  it('additionne les points de tous les jeux', () => {
    const r = room();
    expect(totalScores(r, [...finishedGames(r), currentGameScore(r)!])).toEqual({ a: 600, b: 1000, c: 0 });
  });
  it('arrivée tardive : moyenne des jeux manqués', () => {
    const r = room({}, 'average');
    expect(totalScores(r, finishedGames(r)).c).toBe(400);
  });
  it('un jeu passé sans aucun point n’est pas enregistré', () => {
    expect(currentGameScore(room({ players: { a: { name: 'Ana', score: 0 } } }))).toBeNull();
  });
  it('garde l’ordre des jeux au-delà de 10', () => {
    const g = (mode: string) => ({ mode, points: { a: 1 } });
    expect(finishedGames(room({ gameScores: { g10: g('photos'), g2: g('famille') } })).map((x) => x.mode)).toEqual(['famille', 'photos']);
  });
  it('vainqueurs de chaque jeu et étape', () => {
    expect(gameWinners(room())).toEqual([{ mode: 'culture_g', names: ['Ana'], points: 500 }]);
    expect(marathonStep(room())).toEqual({ index: 1, total: 2, last: true, next: null });
    expect(marathonStep(room({ meta: {} }))).toBeNull();
  });
});
