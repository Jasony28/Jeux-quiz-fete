import type { RoomState } from '../types';
import { rankedRoom } from '../lib/room';
import { teamRanking } from './teams';

/** Étapes du podium à suspense, dans l'ordre. « done » : tout est affiché. */
export type FinalStep = 'intro' | 'third' | 'second' | 'drum' | 'first' | 'team' | 'done';
export const DRUM_MS = 4500;
const DURATION: Record<Exclude<FinalStep, 'done'>, number> = { intro: 3500, third: 5000, second: 5000, drum: DRUM_MS, first: 7000, team: 8000 };

/** Déroulé, déduit de l'heure de début (`meta.finalAt`) : TV et téléphones restent synchronisés. */
function timeline(room: RoomState): Exclude<FinalStep, 'done'>[] {
  const players = rankedRoom(room).players ?? {};
  const n = Object.keys(players).length;
  return [
    'intro',
    ...(n >= 3 ? ['third' as const] : []),
    ...(n >= 2 ? ['second' as const] : []),
    'drum',
    'first',
    ...(teamRanking(players).length ? ['team' as const] : []),
  ];
}

/** Étape en cours et temps restant avant la suivante. `null` hors de l'écran final. */
export function finalProgress(room: RoomState, now: number): { step: FinalStep; nextIn: number | null } | null {
  if (room.meta.phase !== 'FINAL_AWARDS') return null;
  // 0 (« Espace ») ou absent : résultat affiché directement.
  if (!room.meta.finalAt) return { step: 'done', nextIn: null };
  let end = room.meta.finalAt;
  for (const step of timeline(room)) {
    end += DURATION[step];
    if (now < end) return { step, nextIn: end - now };
  }
  return { step: 'done', nextIn: null };
}

/** Le nom du gagnant est connu de tous. */
export const winnerShown = (step: FinalStep | null) => step === 'first' || step === 'team' || step === 'done';
