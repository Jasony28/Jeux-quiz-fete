/** Réglages gardés sur l'appareil. */
import { useSyncExternalStore } from 'react';
import { PLAYER_COLORS } from '../../config/gameConfig';
import type { Quality } from '../view/ink';

export interface Prefs {
  /** `auto` : baisse toute seule si l'ordinateur peine. */
  quality: Quality | 'auto';
  volume: number;
  /** Radio du magasin. */
  music: number;
  /** Sensibilité de la souris (1 = normale). */
  sens: number;
  /** Balancement de la tête en marchant. */
  bob: boolean;
  /** Joueur sans compte. */
  name: string;
  color: string;
}

/** Version sans réseau : pas de coop. */
export const SOLO_ONLY = import.meta.env.VITE_LIBRAIRIE_SOLO === '1';

const KEY = 'lib_prefs_v1';
const DEFAULTS: Prefs = { quality: 'auto', volume: 0.8, music: 0.45, sens: 1, bob: true, name: '', color: PLAYER_COLORS[2] };
const read = (): Prefs => {
  try { return { ...DEFAULTS, ...(JSON.parse(localStorage.getItem(KEY) || '{}') as Partial<Prefs>) }; } catch { return DEFAULTS; }
};

let prefs = read();
const listeners = new Set<() => void>();
export const getPrefs = () => prefs;
export function setPrefs(patch: Partial<Prefs>) {
  prefs = { ...prefs, ...patch };
  try { localStorage.setItem(KEY, JSON.stringify(prefs)); } catch { /* stockage bloqué : valable pour cette visite */ }
  listeners.forEach((l) => l());
}
export const onPrefs = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };
export const usePrefs = () => useSyncExternalStore(onPrefs, getPrefs);
