import {
  AVATARS, DEFAULT_TIMER_SECONDS, MAX_PLAYERS, PLAYER_COLORS, ROOM_CODE_ALPHABET, ROOM_CODE_LENGTH,
} from '../config/gameConfig';
import { defaultTheme } from '../config/themes';
import type { Meta, Player, RoomState, Settings } from '../types';
import { backend } from './backend';

export const roomPath = (code: string) => `rooms/${code}`;

export const DEFAULT_SETTINGS: Settings = {
  // Salles créées avant les thèmes : Noël.
  theme: 'noel',
  timerSeconds: DEFAULT_TIMER_SECONDS,
  allowSelfVote: false,
  anonymousMode: false,
  jokersEnabled: true,
  intensities: ['doux', 'epice', 'dossiers'],
  lateJoinScoreMode: 'average',
  allowYearTolerance: true,
  yearToleranceValue: 2,
  finaleDoublePoints: true,
  hideLeaderboardBeforeFinal: false,
  voteSpeedBonus: false,
  speedBonusMode: 'doux',
  autoAdvanceSeconds: 15,
  questionCount: 12,
  perGenerationCount: 4,
  wheelMode: 'manual',
  allOrNothingFinale: true,
  snow: true,
  betisierSpicy: false,
  betisierPhotos: true,
  photoGuessCount: 3,
  bluffPerPlayer: 1,
};

export function initialMeta(now: number): Meta {
  return {
    phase: 'LOBBY',
    activeMode: null,
    roundIndex: 0,
    questionIndex: 0,
    totalQuestions: 0,
    questionStartedAt: null,
    phaseEndsAt: null,
    paused: false,
    remainingMsOnPause: null,
    audioPlaying: false,
    createdAt: now,
  };
}

export function randomRoomCode(): string {
  let s = '';
  for (let i = 0; i < ROOM_CODE_LENGTH; i++) s += ROOM_CODE_ALPHABET[Math.floor(Math.random() * ROOM_CODE_ALPHABET.length)];
  return s;
}

export function normalizeRoomCode(input: string): string {
  return input.toUpperCase().replace(/[^A-Z]/g, '').slice(0, ROOM_CODE_LENGTH);
}

export async function createRoom(now: number): Promise<string> {
  let code = randomRoomCode();
  for (let i = 0; i < 20 && (await backend.get(roomPath(code))); i++) code = randomRoomCode();
  await backend.set(roomPath(code), { meta: initialMeta(now), settings: { ...DEFAULT_SETTINGS, theme: defaultTheme(new Date(now)) } });
  return code;
}

/** Fin de soirée : efface la salle du serveur (scores, réponses et selfies). */
export const deleteRoom = (code: string) => backend.remove(roomPath(code));

/** Au-delà, une salle oubliée est effacée à la réouverture de l'écran TV. */
export const ROOM_MAX_AGE_MS = 24 * 3600 * 1000;
export const isRoomExpired = (meta: Pick<Meta, 'createdAt'>, now: number) => now - (meta.createdAt ?? 0) > ROOM_MAX_AGE_MS;

/** Firebase supprime les tableaux/objets vides : on complète avec des valeurs par défaut. */
export function hydrateRoom(raw: unknown): RoomState | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Partial<RoomState>;
  if (!r.meta) return null;
  return {
    ...r,
    meta: { ...initialMeta(0), ...r.meta },
    settings: { ...DEFAULT_SETTINGS, ...r.settings, intensities: r.settings?.intensities ?? [] },
  } as RoomState;
}

export const playersOf = (room: RoomState | null) => Object.entries(room?.players ?? {});

export function sortedPlayers(room: RoomState | null): [string, Player][] {
  return playersOf(room).sort((a, b) => a[1].joinedAt - b[1].joinedAt);
}

export const cheatersOf = (room: RoomState | null) => sortedPlayers(room).filter(([, p]) => p.cheater);

/** Salle sans les tricheurs : base du classement final (podium, équipes, trophées, souvenirs). */
export function rankedRoom(room: RoomState): RoomState {
  if (!cheatersOf(room).length) return room;
  return { ...room, players: Object.fromEntries(playersOf(room).filter(([, p]) => !p.cheater)) };
}

/** Il doit toujours rester quelqu'un au classement. */
export const canDisqualify = (room: RoomState) => playersOf(room).filter(([, p]) => !p.cheater).length > 1;

export const isRoomFull = (room: RoomState | null) => playersOf(room).length >= MAX_PLAYERS;

export function takenAvatars(room: RoomState | null, exceptId?: string): Set<string> {
  return new Set(playersOf(room).filter(([id]) => id !== exceptId).map(([, p]) => p.avatar));
}

export function firstFreeAvatar(room: RoomState | null) {
  const taken = takenAvatars(room);
  return AVATARS.find((a) => !taken.has(a.id))?.id ?? AVATARS[0].id;
}

export function firstFreeColor(room: RoomState | null, exceptId?: string): string {
  const taken = new Set(playersOf(room).filter(([id]) => id !== exceptId).map(([, p]) => p.color));
  return PLAYER_COLORS.find((c) => !taken.has(c)) ?? PLAYER_COLORS[0];
}

export const newPlayerId = () => `p_${Math.random().toString(36).slice(2, 8)}`;

/** Joueurs actifs concernés par la question courante (= activeCount). */
export function eligibleActiveIds(room: RoomState | null): string[] {
  const eligible = room?.currentQuestion?.eligible ?? {};
  return playersOf(room)
    .filter(([id, p]) => p.active && eligible[id])
    .map(([id]) => id);
}

/** Étape courante pour le bouton « Passer » (change à chaque réponse / classement). */
export const skipKey = (room: RoomState) => `${room.meta.roundIndex}-${room.meta.questionIndex}-${room.meta.phase}`;

/** Phases où les téléphones peuvent demander à passer. */
export const canSkip = (room: RoomState | null) => room?.meta.phase === 'REVEAL' || room?.meta.phase === 'LEADERBOARD';

/** Joueurs (humains actifs) qui doivent appuyer sur « Passer », et ceux qui l'ont fait. */
export function skipStatus(room: RoomState) {
  const key = skipKey(room);
  const humans = playersOf(room).filter(([, p]) => p.active && !p.isBot).map(([id]) => id);
  const done = humans.filter((id) => room.skipVotes?.[id] === key);
  return { key, total: humans.length, done: done.length, all: humans.length > 0 && done.length === humans.length };
}

export function averageScore(room: RoomState | null): number {
  const list = playersOf(room).map(([, p]) => p.score);
  return list.length ? Math.round(list.reduce((a, b) => a + b, 0) / list.length / 10) * 10 : 0;
}

/* Sessions (reconnexion automatique) -------------------------------- */

const PLAYER_SESSION = 'gsn_player_session';
export const clearHostRoom = () => localStorage.removeItem(HOST_SESSION);
const HOST_SESSION = 'gsn_host_room';

export function savePlayerSession(roomCode: string, playerId: string) {
  localStorage.setItem(PLAYER_SESSION, JSON.stringify({ roomCode, playerId }));
}
export function loadPlayerSession(): { roomCode: string; playerId: string } | null {
  try {
    return JSON.parse(localStorage.getItem(PLAYER_SESSION) || 'null');
  } catch {
    return null;
  }
}
export const clearPlayerSession = () => localStorage.removeItem(PLAYER_SESSION);
export const saveHostRoom = (code: string) => localStorage.setItem(HOST_SESSION, code);
export const loadHostRoom = () => localStorage.getItem(HOST_SESSION);
