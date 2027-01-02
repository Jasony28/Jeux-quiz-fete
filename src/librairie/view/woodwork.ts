/** Outils de menuiserie communs à tous les meubles. */
import { BoxGeometry, CylinderGeometry } from 'three';
import { type At, Kit } from '../../components/character3d/kit';
import type { FurnitureDef } from '../data/furniture';

/** Épaisseur d'une planche. */
export const T = 0.022;
export type Maker = (k: Kit, d: FurnitureDef, signs: Sign[]) => void;
/** Panneau dessiné, collé sur le meuble. */
export interface Sign { w: number; h: number; p: [number, number, number]; r?: [number, number, number]; draw: (g: CanvasRenderingContext2D, w: number, h: number) => void; lit?: boolean }

export const box = (k: Kit, color: string, w: number, h: number, d: number, x: number, y: number, z: number, at: At = {}, look?: 'mat' | 'glow' | 'glass') => k.add(new BoxGeometry(w, h, d), color, { p: [x, y, z], ...at }, look);
export const tube = (k: Kit, color: string, r: number, h: number, x: number, y: number, z: number, at: At = {}) => k.add(new CylinderGeometry(r, r, h, 10), color, { p: [x, y, z], ...at });

/** Planches droites, avec un petit rebord qui porte les étiquettes de prix. */
export function boards(k: Kit, d: FurnitureDef, color: string, lip: string) {
  for (const s of d.shelves) {
    const w = (s.w ?? d.w - 0.06) + 0.02;
    const side = s.side ?? 0;
    const turn = side * (Math.PI / 2);
    const put = (c: string, bw: number, bh: number, bd: number, y: number, z: number, tilt = 0) => k.add(new BoxGeometry(bw, bh, bd).rotateX(tilt).translate(0, y, z).rotateY(turn), c, { p: [0, 0, 0] });
    if (s.tilt) {
      // Planche inclinée : un fond penché et une gouttière.
      put(color, w, s.h * 0.86, 0.012, s.y + s.h * 0.4, s.z - s.d / 2 - s.h * 0.13, -s.tilt);
      put(color, w, T, s.d + 0.03, s.y - T / 2, s.z);
      put(lip, w, 0.055, 0.014, s.y + 0.008, s.z + s.d / 2 + 0.018);
    } else {
      put(color, w, T, s.d + 0.01, s.y - T / 2, s.z);
      put(lip, w, 0.048, 0.012, s.y - 0.012, s.z + s.d / 2 + 0.008);
    }
  }
}
/** Place de l'étiquette d'un emplacement : hauteur et avancée depuis le centre de la planche. */
export const LABEL = { straight: { y: -0.012, z: 0.0155 }, tilted: { y: 0.008, z: 0.0265 } };
