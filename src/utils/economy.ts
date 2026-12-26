import { FREE_ITEMS, type SlotId, getItem } from '../config/shop';
import { rankedRoom } from '../lib/room';
import type { GameMode, HistoryEntry, RoomState } from '../types';
import { showBoost } from './show';
import { type Character, cleanCharacter, defaultCharacter } from './look';

/* ---- Pièces gagnées à la fin d'un jeu ------------------------------ */

/**
 * Une question de quiz rapporte jusqu'à 600 points, un vote 100 : on compare les points
 * à ce qu'un bon joueur marque par question dans ce jeu, pour que tous les jeux paient pareil.
 */
export const GOOD_POINTS: Record<GameMode, number> = {
  famille: 130, generations: 330, culture_g: 330, musique: 330, rap: 330, dessins: 330, betisier: 130, photos: 90, selfies: 130, bluff: 110, estimation: 130,
};
/** Durée de référence : 12 questions. Un jeu plus court paie moins, un plus long un peu plus. */
const REFERENCE_QUESTIONS = 12;
const MAX_LENGTH = 1.5;
const PLAY_COINS = 10;
const POINT_COINS = 40;
const MAX_FORM = 1.5;
/** Il faut battre de vraies personnes : les bots ne donnent pas de bonus de podium. */
export const PODIUM_COINS = [30, 18, 10] as const;

export interface Payout { play: number; points: number; podium: number; total: number }

/** Pièces d'un joueur pour un jeu, par défaut celui qui se termine (null : il n'a pas joué). */
export function payout(full: RoomState, playerId: string, history: Record<string, HistoryEntry> = full.history ?? {}, mode: GameMode | null = full.meta.activeMode): Payout | null {
  const room = rankedRoom(full);
  const me = full.players?.[playerId];
  if (!me || !mode) return null;
  const pointsOf = (id: string) => Object.values(history).reduce((sum, h) => sum + (h.points?.[id] ?? 0), 0);
  const played = Object.values(history).filter((h) => h.points?.[playerId] !== undefined).length;
  if (!played) return null;
  // Tricheur désigné par l'hôte : rien du tout.
  if (me.cheater) return { play: 0, points: 0, podium: 0, total: 0 };

  const length = Math.min(MAX_LENGTH, played / REFERENCE_QUESTIONS);
  const mine = pointsOf(playerId);
  const form = Math.min(MAX_FORM, Math.max(0, mine) / (GOOD_POINTS[mode] * (full.meta.show ? showBoost(mode) : 1) * played));
  // Points de ce jeu seulement : les scores cumulés de la soirée ne sont pas payés deux fois.
  const humans = Object.entries(room.players ?? {}).filter(([, p]) => !p.isBot).map(([id]) => pointsOf(id));
  const rank = humans.filter((s) => s > mine).length;
  const beaten = humans.filter((s) => s < mine).length;
  const play = mine > 0 ? Math.round(PLAY_COINS * length) : 0;
  const points = Math.round(POINT_COINS * length * form);
  const podium = beaten > 0 ? Math.round((PODIUM_COINS[rank] ?? 0) * length) : 0;
  return { play, points, podium, total: play + points + podium };
}

/** Identifie un jeu de la soirée : il n'est payé qu'une fois. */
export const gameKey = (code: string, room: RoomState) => `${code}-${room.meta.createdAt}-${room.meta.roundIndex}`;

export interface Gain { key: string; pay: Payout }

/**
 * Pièces à verser : le jeu terminé ou, pendant une « Grande Soirée », chaque jeu déjà fini.
 * Ainsi, une longue soirée paie tous ses jeux, même si l'hôte l'arrête avant la fin.
 */
export function gainsOf(code: string, room: RoomState, playerId: string, finished: boolean): Gain[] {
  const { show } = room.meta;
  if (!show) {
    const pay = finished ? payout(room, playerId) : null;
    return pay ? [{ key: gameKey(code, room), pay }] : [];
  }
  return show.steps.flatMap((step, i) => {
    if (i > show.index || (i === show.index && !finished)) return [];
    const history = Object.fromEntries(Object.entries(room.history ?? {}).filter(([k]) => k.startsWith(`s${i}q`)));
    const pay = payout(room, playerId, history, step.mode);
    return pay ? [{ key: `${code}-${room.meta.createdAt}-show${show.id ?? 0}-${i}`, pay }] : [];
  });
}

/* ---- Porte-monnaie ------------------------------------------------- */

export interface Wallet {
  /** Total gagné depuis le début ; ce qui reste = total − prix des achats. */
  earned: number;
  /** Jeux déjà payés → heure. */
  games: Record<string, number>;
  owned: Record<string, true>;
  character: Character;
  /** Dernière modification du personnage. */
  at: number;
}

const MAX_GAMES = 60;

export const emptyWallet = (): Wallet => ({ earned: 0, games: {}, owned: {}, character: defaultCharacter(), at: 0 });
export const isEmptyWallet = (w: Wallet) => !w.earned && !w.at;

export const owns = (w: Wallet, id: string) => !!w.owned[id] || FREE_ITEMS.includes(id);
export const coinsOf = (w: Wallet) =>
  Math.max(0, w.earned - Object.keys(w.owned).reduce((sum, id) => sum + (getItem(id)?.price ?? 0), 0));

/** Données du stockage ou de la base : seulement le connu, et seulement ce qui a été acheté. */
export function cleanWallet(raw: unknown): Wallet {
  const w = emptyWallet();
  if (!raw || typeof raw !== 'object') return w;
  const r = raw as Record<string, unknown>;
  const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.round(v) : 0);
  w.earned = num(r.earned);
  w.at = num(r.at);
  const games = Object.entries((r.games ?? {}) as Record<string, unknown>).map(([k, v]) => [k, num(v)] as const);
  w.games = Object.fromEntries(games.sort((a, b) => b[1] - a[1]).slice(0, MAX_GAMES));
  for (const id of Object.keys((r.owned ?? {}) as object)) if (getItem(id)) w.owned[id] = true;
  if (r.character) w.character = cleanCharacter(r.character);
  for (const [slot, id] of Object.entries(w.character.gear)) if (!owns(w, id)) delete w.character.gear[slot as SlotId];
  return w;
}

/** Deux copies du même porte-monnaie (téléphone et compte) : on garde le meilleur des deux. */
export function mergeWallets(a: Wallet, b: Wallet): Wallet {
  const last = a.at >= b.at ? a : b;
  return cleanWallet({
    earned: Math.max(a.earned, b.earned), games: { ...a.games, ...b.games }, owned: { ...a.owned, ...b.owned }, character: last.character, at: last.at,
  });
}

export const credit = (w: Wallet, key: string, amount: number, now: number): Wallet =>
  w.games[key] ? w : cleanWallet({ ...w, earned: w.earned + Math.max(0, amount), games: { ...w.games, [key]: now } });

/** Achète et enfile. Renvoie le même porte-monnaie si l'achat est impossible. */
export function buy(w: Wallet, id: string, now: number): Wallet {
  const item = getItem(id);
  if (!item || owns(w, id) || coinsOf(w) < item.price) return w;
  return {
    ...w, owned: { ...w.owned, [id]: true }, at: now,
    character: { ...w.character, gear: { ...w.character.gear, [item.slot]: id } },
  };
}
