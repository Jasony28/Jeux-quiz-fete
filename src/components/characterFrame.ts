import type { SlotId } from '../config/shop';
import type { Player } from '../types';

export type CharacterPlayer = Pick<Player, 'avatar' | 'color' | 'photo' | 'character'>;
export type Pose = 'repos' | 'danse' | 'bravo';
export interface CharacterProps {
  player: CharacterPlayer;
  /** px (convertis en rem) ou unité CSS. */
  height?: number | string;
  /** « danse » et « bravo » sont animés ; « repos » est une simple image, sauf avec `live`. */
  pose?: Pose;
  /** Gros plan sur un rayon de la boutique. */
  zoom?: SlotId;
  className?: string;
  label?: string;
  live?: boolean;
  /** On peut faire tourner le personnage au doigt. */
  turnable?: boolean;
}

/** Cadre (x, y, largeur, hauteur) dans le repère des dessins : personnage entier, ou zoom sur un rayon. */
type Box = readonly [number, number, number, number];
const FULL: Box = [-14, -34, 228, 346];
const CROPS: Partial<Record<SlotId, Box>> = {
  tete: [10, -40, 180, 180], lunettes: [42, 32, 116, 116], cou: [38, 104, 124, 124], haut: [32, 116, 136, 136], bas: [40, 178, 120, 120], pieds: [32, 200, 136, 114], dos: [-6, 72, 212, 212],
};
export const boxOf = (zoom?: SlotId) => {
  const crop = zoom && CROPS[zoom];
  return { box: crop ?? FULL, crop: !!crop };
};
export const cssSize = (height: number | string, box: Box) => {
  const css = typeof height === 'number' ? `${height / 16}rem` : height;
  return { height: css, width: `calc(${css} * ${(box[2] / box[3]).toFixed(3)})` };
};
