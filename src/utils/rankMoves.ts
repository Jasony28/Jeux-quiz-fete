import type { RoomState } from '../types';
import { sortedPlayers } from '../lib/room';

const order = (ids: string[], score: (id: string) => number) => [...ids].sort((a, b) => score(b) - score(a));

/**
 * Évolution depuis le classement précédent : ordre d'avant, points gagnés et places
 * gagnées (> 0) ou perdues (< 0). `moves` est null s'il n'y avait pas encore de vrai
 * classement (tout le monde à égalité).
 */
export function rankMoves(room: RoomState) {
  const players = Object.fromEntries(sortedPlayers(room));
  const ids = Object.keys(players).length ? sortedPlayers(room).map(([id]) => id) : [];
  const old = (id: string) => room.rankBase?.[id] ?? (room.rankBase ? 0 : players[id].score);
  const before = order(ids, old);
  const after = order(ids, (id) => players[id].score);
  const ranked = new Set(ids.map(old)).size > 1;
  return {
    before,
    after,
    oldScores: Object.fromEntries(ids.map((id) => [id, old(id)])) as Record<string, number>,
    moves: ranked ? (Object.fromEntries(ids.map((id) => [id, before.indexOf(id) - after.indexOf(id)])) as Record<string, number>) : null,
  };
}
