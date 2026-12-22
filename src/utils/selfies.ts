import type { Player, RoomState } from '../types';
import { hashSeed, shuffle } from './shuffle';

/** « Qui se cache là ? » : il faut au moins 3 têtes pour que ce soit un vrai choix. */
export const MIN_SELFIES = 3;
export const SELFIE_EFFECTS = ['zoom', 'mosaique', 'flou'] as const;
export type SelfieEffect = (typeof SELFIE_EFFECTS)[number];

/** Identifiant d'une manche : « selfie:<joueur>:<passage> ». */
export const selfieId = (playerId: string, pass: number) => `selfie:${playerId}:${pass}`;
export function parseSelfieId(id: string): { playerId: string; pass: number } | null {
  const [prefix, playerId, pass] = id.split(':');
  return prefix === 'selfie' && playerId ? { playerId, pass: Number(pass) || 0 } : null;
}

/** Joueurs pouvant être cachés : ceux qui ont un selfie (et les bots, avec leur avatar, pour tester). */
export const canHide = (p: Player) => p.active && (!!p.photo || p.isBot);
export const hideableIds = (room: RoomState) => Object.entries(room.players ?? {}).filter(([, p]) => canHide(p)).map(([id]) => id);

/** Un même joueur qui repasse n'a jamais deux fois de suite le même effet. */
export function selfieEffect(id: string): SelfieEffect {
  const s = parseSelfieId(id);
  return SELFIE_EFFECTS[(hashSeed(s?.playerId ?? id) + (s?.pass ?? 0)) % SELFIE_EFFECTS.length];
}

/**
 * Chaque tête passe une fois, et environ la moitié repassent : impossible de trouver
 * la fin de partie par élimination. Jamais deux fois la même tête à la suite.
 */
export function buildSelfiePlaylist(ids: string[]): string[] {
  if (ids.length < MIN_SELFIES) return [];
  const pool = [...ids, ...shuffle(ids).slice(0, Math.ceil(ids.length / 2))];
  let order = shuffle(pool);
  for (let i = 0; i < 200 && order.some((id, k) => id === order[k - 1]); i++) order = shuffle(pool);
  const seen: Record<string, number> = {};
  return order.map((id) => selfieId(id, (seen[id] = (seen[id] ?? -1) + 1)));
}
