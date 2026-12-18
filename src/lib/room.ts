import {
  AVATARS, DEFAULT_TIMER_SECONDS, MAX_PLAYERS, PLAYER_COLORS, ROOM_CODE_ALPHABET, ROOM_CODE_LENGTH,
} from '../config/gameConfig';
import type { Meta, Player, RoomState, Settings } from '../types';
import { backend } from './backend';

export const roomPath = (code: string) => `rooms/${code}`;

export const DEFAULT_SETTINGS: Settings = {
  timerSeconds: DEFAULT_TIMER_SECONDS,
  allowSelfVote: false,
  anonymousMode: false,
  jokersEnabled: true,
  intensities: ['doux', 'epice', 'dossiers'],
  lateJoinScoreMode: 'average',
  allowYearTolerance: true,
  finaleDoublePoints: true,
  hideLeaderboardBeforeFinal: false,
  voteSpeedBonus: true,
  speedBonusMode: 'doux',
  autoAdvanceSeconds: 15,
  questionCount: 0,
  perGenerationCount: 3,
  snow: true,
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
  await backend.set(roomPath(code), { meta: initialMeta(now), settings: DEFAULT_SETTINGS });
  return code;
}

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

/** Un téléphone hors ligne depuis plus de ce délai n'est plus attendu pour clore la question. */
export const OFFLINE_GRACE_MS = 10000;

/** Téléphone déconnecté depuis plus de OFFLINE_GRACE_MS (bots et joueurs sans info : en ligne). */
export function isGone(room: RoomState | null, pid: string, now: number): boolean {
  const p = room?.presence?.[pid];
  return !!p && p.online === false && typeof p.at === 'number' && now - p.at > OFFLINE_GRACE_MS;
}

/** Déconnecté (même brièvement). */
export const isOffline = (room: RoomState | null, pid: string) => room?.presence?.[pid]?.online === false;

/** Joueurs actifs concernés par la question courante (= activeCount). */
export function eligibleActiveIds(room: RoomState | null): string[] {
  const eligible = room?.currentQuestion?.eligible ?? {};
  return playersOf(room)
    .filter(([id, p]) => p.active && eligible[id])
    .map(([id]) => id);
}

export function averageScore(room: RoomState | null): number {
  const list = playersOf(room).map(([, p]) => p.score);
  return list.length ? Math.round(list.reduce((a, b) => a + b, 0) / list.length / 10) * 10 : 0;
}

/* Sessions (reconnexion automatique) -------------------------------- */

const PLAYER_SESSION = 'gsn_player_session';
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
