/** Réglages gardés sur l'appareil. */
import { useSyncExternalStore } from 'react';
import { PLAYER_COLORS } from '../../config/gameConfig';
import type { Quality } from '../view/ink';

export interface Prefs {
  /** `auto` : baisse toute seule si l'ordinateur peine. */
  quality: Quality | 'auto';
  /** Volume général, puis chaque famille de sons : 0 à 1. */
  volume: number;
  fx: number;
  voice: number;
  /** Radio du magasin. */
  music: number;
  /** Rue, pluie, oiseaux. */
  air: number;
  /** Tout couper, sans perdre ses réglages (touche M). */
  mute: boolean;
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

const KEY = 'lib_prefs_v2';
const DEFAULTS: Prefs = { quality: 'auto', volume: 0.8, fx: 0.8, voice: 0.7, music: 0.5, air: 0.6, mute: false, sens: 1, bob: true, name: '', color: PLAYER_COLORS[2] };
const read = (): Prefs => {
  try {
    const saved = localStorage.getItem(KEY);
    if (saved) return { ...DEFAULTS, ...(JSON.parse(saved) as Partial<Prefs>) };
    // Réglages d'avant la table de mixage : on garde tout, sauf les anciens volumes.
    const { volume: _v, music: _m, ...old } = JSON.parse(localStorage.getItem('lib_prefs_v1') || '{}') as Partial<Prefs>;
    return { ...DEFAULTS, ...old };
  } catch { return DEFAULTS; }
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
