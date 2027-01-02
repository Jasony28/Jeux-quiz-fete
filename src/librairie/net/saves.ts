/** Sauvegardes sur l'appareil : une par librairie. */
import type { CityId } from '../data/cities';
import { releasePlayer } from '../sim/day';
import { level } from '../sim/state';
import { upgrade } from '../sim/upgrade';
import type { GameState } from '../sim/types';

export interface SaveInfo { id: string; name: string; city: CityId; day: number; level: number; money: number; /** Date de la sauvegarde (ms). */ at: number; /** Partie jouée chez quelqu'un d'autre. */ guest?: boolean }

const INDEX = 'lib_saves_v1';
const key = (id: string) => `lib_save_${id}`;
export const MAX_SAVES = 8;

export function listSaves(): SaveInfo[] {
  try {
    const list = JSON.parse(localStorage.getItem(INDEX) || '[]') as SaveInfo[];
    return Array.isArray(list) ? list.sort((a, b) => b.at - a.at) : [];
  } catch {
    return [];
  }
}

/** Enregistre la partie ; faux si le stockage est plein ou bloqué. */
export function saveGame(s: GameState, guest: boolean): boolean {
  const info: SaveInfo = { id: s.shop.id, name: s.shop.name, city: s.shop.city, day: s.env.day, level: level(s), money: s.eco.money, at: Date.now(), ...(guest ? { guest } : {}) };
  const others = listSaves().filter((x) => x.id !== info.id);
  const list = [info, ...others].slice(0, MAX_SAVES);
  try {
    for (const old of others.slice(MAX_SAVES - 1)) localStorage.removeItem(key(old.id));
    localStorage.setItem(key(info.id), JSON.stringify(s));
    localStorage.setItem(INDEX, JSON.stringify(list));
    return true;
  } catch {
    return false;
  }
}

export function loadGame(id: string): GameState | null {
  try {
    const s = JSON.parse(localStorage.getItem(key(id)) || 'null') as GameState | null;
    return s?.v === 1 && s.shop?.id === id ? withoutPlayers(upgrade(s)) : null;
  } catch {
    return null;
  }
}

export function deleteSave(id: string) {
  localStorage.removeItem(key(id));
  localStorage.setItem(INDEX, JSON.stringify(listSaves().filter((x) => x.id !== id)));
}

/* ---- Dernière partie à plusieurs ------------------------------------------ */

/** Page rechargée, coupure, mauvais clic : de quoi retrouver ses amis sans retaper le code. */
export interface LastRoom { code: string; shop: string; at: number }
const ROOM = 'lib_salle_v1';
/** Au-delà, la salle est sûrement fermée depuis longtemps. */
export const ROOM_MEMORY_MS = 4 * 3600e3;

export function rememberRoom(code: string, shop: string) {
  try { localStorage.setItem(ROOM, JSON.stringify({ code, shop, at: Date.now() } satisfies LastRoom)); } catch { /* stockage bloqué : tant pis */ }
}
export function lastRoom(now = Date.now()): LastRoom | null {
  try {
    const r = JSON.parse(localStorage.getItem(ROOM) || 'null') as LastRoom | null;
    return r && /^[A-Z]{4}$/.test(r.code) && now - r.at < ROOM_MEMORY_MS ? r : null;
  } catch {
    return null;
  }
}

/** À la reprise, plus personne n'est en jeu : chacun repose ce qu'il portait. */
export function withoutPlayers(s: GameState): GameState {
  for (const id of Object.keys(s.players)) {
    releasePlayer(s, id);
    delete s.players[id];
  }
  s.acks = {};
  s.events = [];
  return s;
}
