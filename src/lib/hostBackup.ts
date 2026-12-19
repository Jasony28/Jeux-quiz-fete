import type { RoomState } from '../types';

/** Sauvegarde automatique de l'état de la salle côté hôte (localStorage). */
export const BACKUP_KEY = 'gsn_host_backup';
export const BACKUP_EVERY_MS = 5000;
export const BACKUP_MAX_AGE_MS = 12 * 3600 * 1000;

export interface HostBackup {
  code: string;
  savedAt: number;
  room: RoomState;
}

const IDLE_PHASES = ['LOBBY', 'MODE_MENU'];

export function saveBackup(code: string, room: RoomState, now = Date.now(), storage: Storage = localStorage) {
  try {
    if (IDLE_PHASES.includes(room.meta.phase)) return;
    // Les photos en transit (« À qui la photo ? ») sont lourdes et éphémères : pas dans la sauvegarde.
    const { photoUploads: _uploads, ...light } = room;
    storage.setItem(BACKUP_KEY, JSON.stringify({ code, savedAt: now, room: light } satisfies HostBackup));
  } catch {
    /* quota / navigation privée : tant pis */
  }
}

export function loadBackup(now = Date.now(), storage: Storage = localStorage): HostBackup | null {
  try {
    const b = JSON.parse(storage.getItem(BACKUP_KEY) ?? 'null') as HostBackup | null;
    if (!b?.room?.meta || !b.code || now - b.savedAt > BACKUP_MAX_AGE_MS) return null;
    if (IDLE_PHASES.includes(b.room.meta.phase)) return null;
    return b;
  } catch {
    return null;
  }
}

export const clearBackup = (storage: Storage = localStorage) => storage.removeItem(BACKUP_KEY);

/**
 * Faut-il proposer « Reprendre la partie en cours » ? Oui si la salle affichée
 * n'est pas (ou plus) la partie sauvegardée : salle disparue, autre code, revenue
 * au lobby ou recréée.
 */
export function shouldOfferRestore(backup: HostBackup | null, code: string, room: RoomState | null | undefined): boolean {
  if (!backup || room === undefined) return false;
  if (room === null || backup.code !== code) return true;
  if (room.meta.createdAt !== backup.room.meta.createdAt) return true;
  return IDLE_PHASES.includes(room.meta.phase);
}

/** État à réécrire : mis en pause, avec le temps restant de la phase en cours. */
export function restoredState(backup: HostBackup): RoomState {
  const room = JSON.parse(JSON.stringify(backup.room)) as RoomState;
  const m = room.meta;
  if (!m.paused) {
    m.remainingMsOnPause = m.phaseEndsAt ? Math.max(3000, m.phaseEndsAt - backup.savedAt) : null;
    m.paused = true;
  }
  return room;
}
