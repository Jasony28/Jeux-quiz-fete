/** Tous les bruitages, fabriqués dans le navigateur : aucun fichier à télécharger. */
import type { FurnitureId } from '../data/furniture';
import type { EventKind } from '../sim/types';
import { type Wave, hz } from './synth';

export type Toy = Extract<FurnitureId, 'piano' | 'aquarium' | 'zinneke' | 'mappemonde' | 'borne' | 'fontaine' | 'photomaton' | 'horloge' | 'velo' | 'jukebox'>;
export type Sound = EventKind | Toy | 'pas' | 'touche' | 'piece' | 'erreur' | 'ronron' | 'ouvrir' | 'fermer' | 'choix' | 'valide';

/** De quoi fabriquer un bruit, à partir de maintenant. */
export interface Kit {
  /** Hasard de ce bruit-ci, pour que deux pas ne sonnent jamais pareil. */
  r: number;
  indoor: boolean;
  tone(f: number, at: number, d: number, g: number, type?: Wave, slide?: number): void;
  noise(at: number, d: number, g: number, f: number, q?: number, type?: BiquadFilterType, slide?: number): void;
}
const bell = (k: Kit, f: number, at: number, g = 0.16, d = 0.9) => { k.tone(f, at, d, g); k.tone(f * 2.76, at, d * 0.5, g * 0.35); k.tone(f * 5.4, at, d * 0.22, g * 0.16); };
const notes = (k: Kit, list: number[], step: number, g = 0.14, type: Wave = 'triangle', d = 0.28, from = 0) => list.forEach((m, i) => k.tone(hz(m), from + i * step, d + (i === list.length - 1 ? 0.25 : 0), g, type));
const any = <T>(list: T[]) => list[Math.floor(Math.random() * list.length)];

export const NOISES: Record<Sound, (k: Kit) => void> = {
  cloche: (k) => { bell(k, 1480, 0, 0.1, 0.7); bell(k, 1245, 0.13, 0.08, 0.9); },
  bip: (k) => { k.tone(1870, 0, 0.085, 0.05, 'square'); k.tone(1870, 0, 0.1, 0.08); },
  encaisse: (k) => { k.noise(0, 0.05, 0.25, 2600, 1.2); bell(k, 2093, 0.05, 0.13, 0.6); bell(k, 2637, 0.13, 0.13, 0.9); k.noise(0.2, 0.12, 0.16, 900, 0.7); },
  pose: (k) => { k.noise(0, 0.05, 0.3, 900 + k.r * 500, 1.1); k.tone(190 + k.r * 50, 0, 0.06, 0.16, 'sine', 90); },
  prend: (k) => k.noise(0, 0.14, 0.42, 500, 0.9, 'bandpass', 1700),
  lache: (k) => { k.tone(105, 0, 0.16, 0.36, 'sine', 48); k.noise(0, 0.1, 0.32, 420, 0.7); },
  recycle: (k) => { for (let i = 0; i < 5; i++) k.noise(i * 0.055 + Math.random() * 0.02, 0.07, 0.24 - i * 0.03, 1300 + Math.random() * 1500, 1.4); k.tone(130, 0.3, 0.2, 0.4, 'sine', 55); },
  camion: (k) => {
    for (const [at, d] of [[0, 0.11], [0.19, 0.24]]) { k.tone(392, at, d, 0.07, 'sawtooth'); k.tone(494, at, d, 0.07, 'sawtooth'); }
    k.noise(0.5, 1.3, 0.2, 170, 0.8, 'lowpass');
  },
  niveau: (k) => { notes(k, [67, 72, 76, 79, 84], 0.1, 0.17); notes(k, [60, 64, 67, 72, 76], 0.1, 0.08, 'sine', 0.5); },
  trophee: (k) => { notes(k, [67, 67, 67, 72, 76, 79], 0.11, 0.13, 'sawtooth', 0.16); notes(k, [60, 64, 67], 0, 0.08, 'triangle', 0.9, 0.34); bell(k, hz(91), 0.56, 0.08, 1.2); },
  apprend: (k) => { [74, 78, 81, 86].forEach((m, i) => bell(k, hz(m), i * 0.07, 0.08, 0.6)); k.noise(0, 0.5, 0.05, 3000, 0.6, 'bandpass', 8000); },
  pourboire: (k) => { for (const [i, at] of [0, 0.07, 0.16].entries()) bell(k, 2900 + i * 420 + k.r * 200, at, 0.07, 0.28); k.tone(hz(88), 0.24, 0.3, 0.06); },
  coursier: (k) => { for (const at of [0, 0.16]) for (let i = 0; i < 4; i++) bell(k, 2450 + i * 20, at + i * 0.03, 0.06, 0.3); },
  evenement: (k) => { notes(k, [72, 76, 79], 0.13, 0.13, 'triangle', 0.34); notes(k, [60, 67], 0.26, 0.08, 'sine', 0.5); },
  objectif: (k) => notes(k, [72, 76, 81], 0.085, 0.14),
  visite: (k) => { [76, 83, 88].forEach((m, i) => bell(k, hz(m), i * 0.09, 0.07, 0.7)); k.noise(0.1, 0.4, 0.04, 2600, 0.6, 'bandpass', 5200); },
  fanfare: (k) => {
    // La fanfare du quartier : deux trompettes presque d'accord, un tuba et un tambour.
    const tune: [beat: number, len: number, midi: number][] = [[0, 1, 67], [1, 1, 72], [2, 1, 76], [3, 2, 79], [5, 1, 76], [6, 1.6, 79], [8, 1, 81], [9, 1, 79], [10, 1, 77], [11, 2, 76], [13, 1, 74], [14, 1, 76], [15, 2.6, 72]];
    const beat = 0.19;
    for (const [at, len, m] of tune) for (const [gap, off, g] of [[0, 1.004, 0.05], [-5, 0.993, 0.032]]) { const t = Math.max(0, at * beat + (Math.random() - 0.5) * 0.03); k.tone(hz(m + gap) * off, t, len * beat * 1.15, g, 'sawtooth'); k.tone(hz(m + gap) * 2, t, len * beat, g * 0.3, 'triangle'); }
    for (let i = 0; i < 9; i++) { k.tone(hz(i % 2 ? 43 : 36), i * beat * 2, beat * 1.3, 0.16, 'triangle'); k.noise(i * beat * 2, 0.09, 0.09, 150, 0.9, 'lowpass'); k.noise((i * 2 + 1) * beat, 0.06, 0.07, 2400, 0.8); }
  },
  bravo: (k) => notes(k, [72, 79], 0.1, 0.14),
  // À plusieurs : un signe, un carton qu'on se passe, deux mains qui se tapent, un défi lancé.
  signe: (k) => { k.tone(740, 0, 0.09, 0.13, 'sine', 890); k.tone(1110, 0.1, 0.14, 0.11, 'sine'); },
  passe: (k) => { k.noise(0, 0.17, 0.36, 700, 0.9, 'bandpass', 1900); k.tone(170, 0.14, 0.08, 0.2, 'sine', 80); },
  tope: (k) => { k.noise(0, 0.03, 0.55, 1500, 0.7); k.noise(0.006, 0.1, 0.3, 850, 0.8); k.tone(230, 0, 0.05, 0.18, 'triangle', 120); notes(k, [79, 84, 88], 0.055, 0.07, 'triangle', 0.2, 0.1); },
  defi: (k) => { notes(k, [67, 72, 79], 0.12, 0.13, 'triangle', 0.3); notes(k, [55, 60], 0.24, 0.07, 'sine', 0.45); },
  arrive: (k) => { bell(k, 1480, 0, 0.1, 0.6); bell(k, 1976, 0.13, 0.1, 0.9); },
  depart: (k) => { bell(k, 1245, 0, 0.09, 0.6); bell(k, 988, 0.15, 0.08, 0.8); },
  info: (k) => k.tone(880, 0, 0.1, 0.07),
  alerte: (k) => { k.tone(208, 0, 0.2, 0.14, 'square', 196); k.tone(208, 0.25, 0.3, 0.14, 'square', 165); },
  chat: (k) => k.tone(620, 0, 0.07, 0.13, 'sine', 930),
  ouvre: (k) => { bell(k, 1318, 0, 0.1); notes(k, [67, 71, 74, 79], 0.12, 0.12); },
  ferme: (k) => notes(k, [79, 74, 71, 67], 0.15, 0.12),
  achat: (k) => [0, 0.06, 0.13].forEach((at, i) => bell(k, 2400 + i * 380, at, 0.06, 0.25)),
  vol: (k) => { for (let i = 0; i < 4; i++) k.tone(i % 2 ? 720 : 960, i * 0.13, 0.12, 0.11, 'sawtooth'); },
  attrape: (k) => { k.tone(2200, 0, 0.1, 0.12, 'sine', 2900); k.tone(2900, 0.1, 0.22, 0.12, 'sine', 2300); notes(k, [67, 72, 76], 0.09, 0.13, 'triangle', 0.28, 0.1); },
  frites: (k) => { k.noise(0, 1.1, 0.13, 5200, 0.6, 'highpass'); for (let i = 0; i < 7; i++) k.noise(0.15 + Math.random() * 0.8, 0.03, 0.22, 2600 + Math.random() * 2600, 2.5); },
  meuble: (k) => { k.tone(120, 0, 0.14, 0.34, 'sine', 60); k.noise(0, 0.08, 0.26, 620, 1); k.tone(140, 0.14, 0.12, 0.3, 'sine', 70); },
  jour: (k) => { k.noise(0, 0.35, 0.2, 1800, 0.5, 'bandpass', 4200); notes(k, [60, 64, 67, 72], 0.14, 0.1); },
  pas: (k) => k.noise(0, 0.07, k.indoor ? 0.2 : 0.26, (k.indoor ? 520 : 330) + k.r * 180, 1.3),
  touche: (k) => k.tone(1120 + k.r * 40, 0, 0.045, 0.07, 'triangle'),
  piece: (k) => bell(k, 3100 + k.r * 700, 0, 0.07, 0.3),
  erreur: (k) => k.tone(196, 0, 0.13, 0.15, 'triangle', 155),
  ronron: (k) => { for (let i = 0; i < 26; i++) k.noise(i * 0.046, 0.036, 0.5 * Math.sin((i / 26) * Math.PI), 130, 2, 'lowpass'); },
  ouvrir: (k) => k.noise(0, 0.12, 0.24, 1200, 0.8, 'bandpass', 3200),
  fermer: (k) => k.noise(0, 0.11, 0.19, 3000, 0.8, 'bandpass', 1100),
  choix: (k) => k.tone(700, 0, 0.05, 0.08, 'triangle'),
  valide: (k) => notes(k, [76, 81], 0.06, 0.09),

  // Objets de décoration : chacun son bruit.
  piano: (k) => {
    const scale = [60, 62, 64, 67, 69, 72, 74, 76, 79];
    let i = Math.floor(Math.random() * 5);
    for (let n = 0; n < 5; n++) { const f = hz(scale[i]); k.tone(f, n * 0.17, 0.9, 0.14, 'triangle'); k.tone(f * 2, n * 0.17, 0.5, 0.05); k.tone(f * 3, n * 0.17, 0.25, 0.02); i = Math.max(0, Math.min(scale.length - 1, i + any([-2, -1, 1, 1, 2]))); }
  },
  aquarium: (k) => { for (let i = 0; i < 7; i++) { const f = 320 + Math.random() * 380; k.tone(f, i * 0.085 + Math.random() * 0.04, 0.07, 0.13, 'sine', f * 1.9); } },
  zinneke: (k) => { for (let i = 0; i < 3; i++) k.tone(880 + i * 60, i * 0.14, 0.11, 0.09, 'sine', i % 2 ? 1250 : 1420); bell(k, 2637, 0.46, 0.06, 0.5); },
  mappemonde: (k) => { k.noise(0, 0.7, 0.16, 500, 0.9, 'bandpass', 1500); for (let i = 0; i < 9; i++) k.noise(0.05 + (i / 9) ** 1.6 * 1.1, 0.02, 0.16, 2400, 3); },
  borne: (k) => { [60, 67, 72, 76, 79, 84, 79, 84].forEach((m, i) => k.tone(hz(m), i * 0.065, 0.06, 0.06, 'square')); k.tone(hz(67), 0.6, 0.35, 0.06, 'square', hz(43)); },
  fontaine: (k) => { bell(k, 3300, 0, 0.06, 0.2); k.noise(0.32, 0.18, 0.3, 900, 0.8, 'bandpass', 350); k.tone(260, 0.34, 0.12, 0.2, 'sine', 620); for (let i = 0; i < 4; i++) k.tone(600 + Math.random() * 500, 0.48 + i * 0.07, 0.05, 0.05, 'sine', 1300); },
  photomaton: (k) => { k.tone(1400, 0, 0.5, 0.03, 'sine', 5200); k.noise(0.52, 0.05, 0.4, 3200, 1); k.noise(0.6, 0.07, 0.3, 1800, 1.2); },
  horloge: (k) => { for (let i = 0; i < 6; i++) { k.noise(i * 0.34, 0.03, 0.3, i % 2 ? 1500 : 2300, 4); k.tone(i % 2 ? 620 : 840, i * 0.34, 0.04, 0.06, 'triangle'); } },
  velo: (k) => { for (let i = 0; i < 16; i++) k.noise((i / 16) ** 1.5 * 1.25, 0.018, 0.3, 3600, 3); },
  jukebox: (k) => { k.noise(0, 0.05, 0.4, 700, 1); k.tone(150, 0, 0.09, 0.24, 'sine', 80); k.noise(0.14, 0.04, 0.3, 1900, 1.5); k.noise(0.3, 0.4, 0.05, 4200, 0.5, 'highpass'); },
};

/**
 * Correction de chaque bruit, pour qu'aucun ne surprenne. Trouvée en mesurant son volume ressenti (sonie pondérée, sur 200 ms) :
 * gestes de tous les instants en bas, caisse et cloche au milieu, grandes nouvelles et alertes en haut.
 */
export const TRIM: Record<Sound, number> = {
  pas: 4.3, touche: 4.3, choix: 4, ouvrir: 3.1, fermer: 2.5, prend: 3, pose: 2.2, piece: 1.7, bip: 1.9, lache: 1, recycle: 0.88,
  cloche: 1, encaisse: 0.74, info: 4.8, erreur: 3.1, valide: 2, chat: 3.9, achat: 1.8, pourboire: 1.5, coursier: 1.4, meuble: 1.2, camion: 4.5, frites: 0.84, ronron: 5.9,
  signe: 2.6, passe: 1.9, tope: 2.2, defi: 1.9, arrive: 1.1, depart: 1.3, visite: 1.8, fanfare: 2.5, objectif: 1.8, bravo: 1.9, apprend: 1.8, evenement: 1.9, attrape: 1.8, ouvre: 1.6, ferme: 2.5, jour: 2.2, niveau: 1.7, trophee: 2.2, alerte: 2.6, vol: 4.7,
  piano: 1.3, aquarium: 2.1, zinneke: 1.9, mappemonde: 4.4, borne: 3.2, fontaine: 2, photomaton: 2.4, horloge: 3.6, velo: 3.2, jukebox: 1.5,
};
