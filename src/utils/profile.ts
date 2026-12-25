import { AVATARS, GENERATIONS, NAME_MAX_LENGTH, PLAYER_COLORS } from '../config/gameConfig';
import type { Player } from '../types';

/** Ce qu'un joueur retrouve d'une partie à l'autre. */
export type Profile = Pick<Player, 'name' | 'avatar' | 'photo' | 'color' | 'generation'>;

/** Même limite que dans database.rules.json. */
export const PROFILE_PHOTO_MAX = 200_000;

/** Ne garde que les champs connus et valides (données venant du stockage ou de la base). */
export function cleanProfile(raw: unknown): Partial<Profile> {
  if (!raw || typeof raw !== 'object') return {};
  const r = raw as Record<string, unknown>;
  const out: Partial<Profile> = {};
  if (typeof r.name === 'string' && r.name.trim()) out.name = r.name.trim().slice(0, NAME_MAX_LENGTH);
  const avatar = AVATARS.find((a) => a.id === r.avatar);
  if (avatar) out.avatar = avatar.id;
  const color = PLAYER_COLORS.find((c) => c === r.color);
  if (color) out.color = color;
  const generation = GENERATIONS.find((g) => g.id === r.generation);
  if (generation) out.generation = generation.id;
  if (typeof r.photo === 'string' && r.photo.startsWith('data:image/') && r.photo.length <= PROFILE_PHOTO_MAX) out.photo = r.photo;
  return out;
}

/** « Marie Dupont » → « Marie » : le nom de famille n'est jamais montré aux autres joueurs. */
export const firstName = (displayName: string | null | undefined): string =>
  (displayName ?? '').trim().split(/\s+/)[0].slice(0, NAME_MAX_LENGTH);
