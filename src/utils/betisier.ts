import { tx } from '../lib/theme';
import { BETISIER_FALLBACK_NAMES, BETISIER_PHOTO_IDEAS, BETISIER_PHOTO_PROMPTS, BETISIER_TIPS } from '../config/gameConfig';
import { type ThemeId, fitsTheme } from '../config/themes';
import { DATA } from '../data';
import type { BetisierQuestion, Settings } from '../types';
import { type HistoryStorage, pickFresh } from './questionHistory';
import { hashSeed, shuffle } from './shuffle';

/** Trou à compléter : 3 tirets bas ou plus. */
export const BLANK_RE = /_{3,}/;
export const PHOTO_PREFIX = 'photo:';
export const isPhotoId = (id: string | null | undefined) => !!id && id.startsWith(PHOTO_PREFIX);

/**
 * Remplace {joueur} et {joueur2} par deux pseudos différents (tirés avec la graine).
 * Pas assez de joueurs : « Tonton », « Mamie ».
 */
export function fillPlayers(prompt: string, names: string[], seed: string): string {
  if (!prompt.includes('{joueur')) return prompt;
  const pool = shuffle([...new Set(names.filter(Boolean))], seed);
  const a = pool[0] ?? BETISIER_FALLBACK_NAMES[0];
  const b = pool[1] ?? (a === BETISIER_FALLBACK_NAMES[1] ? BETISIER_FALLBACK_NAMES[0] : BETISIER_FALLBACK_NAMES[1]);
  return prompt.replace(/\{joueur2\}/g, b).replace(/\{joueur\}/g, a);
}

/** Découpe l'énoncé autour du trou : [avant, après], ou null s'il n'y a pas de trou. */
export function splitBlank(prompt: string): [string, string] | null {
  const m = BLANK_RE.exec(prompt);
  if (!m) return null;
  return [prompt.slice(0, m.index), prompt.slice(m.index + m[0].length)];
}

/** Réponse prête à insérer : sans guillemets en double si le trou est déjà entre « ». */
export function answerForBlank(prompt: string, answer: string): string {
  const parts = splitBlank(prompt);
  const a = answer.trim();
  const inQuotes = !!parts && /«\s*$/.test(parts[0]) && /^\s*»/.test(parts[1]);
  return inQuotes ? a.replace(/^[«"\s]+|[»"\s]+$/g, '') : a;
}

/** Phrase complète avec la réponse à la place du trou (sinon « énoncé réponse »). */
export function fillBlank(prompt: string, answer: string): string {
  const parts = splitBlank(prompt);
  const a = answerForBlank(prompt, answer);
  return parts ? `${parts[0]}${a}${parts[1]}` : `${prompt} ${a}`;
}

/** Énoncé d'une photo de l'hôte (stable pour une même photo dans une même partie). */
export function photoQuestion(id: string, seed: string): BetisierQuestion {
  const prompts = BETISIER_PHOTO_PROMPTS;
  return {
    id,
    type: 'image',
    theme: '📸 Vos photos',
    prompt: prompts[hashSeed(`${seed}:${id}`) % prompts.length],
    image: id,
    ideas: [...BETISIER_PHOTO_IDEAS],
  };
}

/** Pistes proposées au joueur : celles de la carte, puis des pistes générales mélangées. */
export function inspirationFor(ideas: string[] | undefined, seed: string): string[] {
  return [...(ideas ?? []), ...shuffle(BETISIER_TIPS.map(tx), seed)];
}

/**
 * Tirage adapté au thème : hors Noël, pas de question de Noël ; environ une manche
 * sur trois vient des questions écrites pour ce thème (`only`).
 */
export function pickThemed<T extends { id: string; prompt: string; theme?: string; only?: ThemeId }>(
  mode: string, pool: T[], count: number, settings: Settings, storage?: HistoryStorage,
): T[] {
  const theme = settings.theme ?? 'noel';
  const special = pool.filter((q) => q.only === theme);
  const common = pool.filter((q) => !q.only && fitsTheme(`${q.theme ?? ''} ${q.prompt}`, theme));
  if (!special.length || count <= 0) return pickFresh(mode, [...special, ...common], count, storage);
  const nSpecial = Math.min(special.length, Math.ceil(count / 3));
  const rest = count > nSpecial ? pickFresh(mode, common, count - nSpecial, storage) : [];
  return shuffle([...pickFresh(mode, special, nSpecial, storage), ...rest]);
}

/**
 * Manches du Bêtisier : phrases à compléter (piquantes si activé), puis les photos
 * de l'hôte intercalées (une manche sur trois environ).
 */
export function buildBetisierPlaylist(settings: Settings, photoIds: string[] = [], storage?: HistoryStorage): string[] {
  const pool = DATA.betisier.filter((q) => settings.betisierSpicy || !q.spicy);
  const photos = settings.betisierPhotos === false ? [] : shuffle([...photoIds]);
  const total = settings.questionCount > 0 ? settings.questionCount : pool.length + photos.length;
  const nPhotos = Math.min(photos.length, settings.questionCount > 0 ? Math.ceil(total / 3) : photos.length);
  const wanted = total - nPhotos;
  const ids = wanted > 0 ? pickThemed('betisier', pool, settings.questionCount > 0 ? wanted : 0, settings, storage).map((q) => q.id) : [];
  return interleave(ids, photos.slice(0, nPhotos));
}

/** Insère `extra` à intervalles réguliers dans `base`. */
export function interleave<T>(base: T[], extra: T[]): T[] {
  const total = base.length + extra.length;
  const slots = new Set(extra.map((_, k) => Math.floor(((k + 0.5) * total) / extra.length)));
  const out: T[] = [];
  let b = 0;
  let e = 0;
  for (let i = 0; i < total; i++) out.push(slots.has(i) && e < extra.length ? extra[e++] : b < base.length ? base[b++] : extra[e++]);
  return out;
}
