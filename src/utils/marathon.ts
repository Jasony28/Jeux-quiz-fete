import { MODES } from '../config/gameConfig';
import { playersOf } from '../lib/room';
import type { GameMode, GameScore, RoomState } from '../types';

/** Multi-quiz : jeux déjà terminés, dans l'ordre. */
export const finishedGames = (room: RoomState): GameScore[] =>
  Object.entries(room.gameScores ?? {})
    .sort((a, b) => Number(a[0].slice(1)) - Number(b[0].slice(1)))
    .map(([, g]) => g);

/** Points du jeu en cours, à enregistrer quand il se termine. `null` si personne n'a marqué (jeu passé). */
export function currentGameScore(room: RoomState): GameScore | null {
  const points = Object.fromEntries(playersOf(room).map(([id, p]) => [id, p.score]));
  if (!room.meta.activeMode || !Object.values(points).some(Boolean)) return null;
  return { mode: room.meta.activeMode, points };
}

/**
 * Classement total : somme des points de chaque jeu. Un joueur arrivé après la fin d'un jeu
 * y reçoit 0, ou la moyenne de ce jeu, selon le réglage « Arrivée tardive ».
 */
export function totalScores(room: RoomState, games: GameScore[]): Record<string, number> {
  const average = (g: GameScore) => {
    const list = Object.values(g.points ?? {});
    return list.length ? Math.round(list.reduce((a, b) => a + b, 0) / list.length / 10) * 10 : 0;
  };
  return Object.fromEntries(playersOf(room).map(([id]) => [
    id,
    games.reduce((sum, g) => sum + (g.points?.[id] ?? (room.settings.lateJoinScoreMode === 'average' ? average(g) : 0)), 0),
  ]));
}

export const modeLabel = (id: GameMode) => {
  const m = MODES.find((x) => x.id === id);
  return m ? `${m.emoji} ${m.label}` : id;
};

/** Vainqueur(s) de chaque jeu, parmi les joueurs de `room` (déjà sans les tricheurs). */
export function gameWinners(room: RoomState): { mode: GameMode; names: string[]; points: number }[] {
  const players = room.players ?? {};
  return finishedGames(room).map((g) => {
    const list = Object.entries(g.points ?? {}).filter(([id]) => players[id]);
    const points = Math.max(0, ...list.map(([, p]) => p));
    return { mode: g.mode, points, names: list.filter(([, p]) => p === points && p > 0).map(([id]) => players[id].name) };
  }).filter((g) => g.names.length > 0);
}

/** « Jeu 2/4 », ou null hors multi-quiz. */
export function marathonStep(room: RoomState): { index: number; total: number; last: boolean; next: GameMode | null } | null {
  const m = room.meta.marathon;
  if (!m?.modes?.length) return null;
  return { index: m.index, total: m.modes.length, last: m.index + 1 >= m.modes.length, next: m.modes[m.index + 1] ?? null };
}
