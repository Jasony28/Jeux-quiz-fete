/** Décors du magasin : papiers peints, sols et façades. Achetés une fois, changés quand on veut. */
import type { Cents } from '../sim/types';

export type DecorPart = 'wall' | 'floor' | 'front';
export interface DecorStyle {
  id: string;
  name: string;
  price: Cents;
  level: number;
  /** Ambiance apportée tant que le décor est en place. */
  charm: number;
  /** Couleurs, de la plus présente à la plus rare. */
  colors: string[];
  /** Dessin : rayures, losanges… (papier peint et sol). */
  motif?: 'rayures' | 'pois' | 'feuilles' | 'losanges' | 'briques' | 'livres' | 'octogones' | 'damier' | 'parquet' | 'chevrons' | 'mosaique' | 'ciment';
}

const style = (id: string, name: string, price: Cents, level: number, charm: number, colors: string[], motif?: DecorStyle['motif']): DecorStyle => ({ id, name, price, level, charm, colors, ...(motif ? { motif } : {}) });

export const DECORS: Record<DecorPart, { name: string; icon: string; styles: DecorStyle[] }> = {
  wall: {
    name: 'Papier peint', icon: '🖌️',
    // Fond, motif, lambris, moulure.
    styles: [
      style('rayures', 'Rayures crème', 0, 1, 0, ['#f7edd6', '#efe0c0', '#2f5fb8', '#1f478f'], 'rayures'),
      style('pois', 'Pois de bonbon', 9000, 3, 1, ['#fde6e0', '#f5b8ab', '#d8392b', '#a8261c'], 'pois'),
      style('feuilles', 'Jardin d’hiver', 14000, 6, 1, ['#e6f0dc', '#a9cb9a', '#2f7d5b', '#1f5a41'], 'feuilles'),
      style('losanges', 'Grand café', 20000, 9, 2, ['#f3dfae', '#dcb76a', '#8a5a33', '#5f3b20'], 'losanges'),
      style('briques', 'Atelier d’artiste', 26000, 12, 2, ['#cf8a6a', '#b36c4e', '#3b3f58', '#23263a'], 'briques'),
      style('livres', 'Mille et une reliures', 38000, 16, 3, ['#274a63', '#d9a441', '#7a2f2a', '#4b1c19'], 'livres'),
    ],
  },
  floor: {
    name: 'Sol', icon: '🧱',
    // Fond, motif, détail, joint.
    styles: [
      style('octogones', 'Carreaux de grand-mère', 0, 1, 0, ['#efe5d0', '#7f97c4', '#c98a72', '#c4b597'], 'octogones'),
      style('damier', 'Damier de bistrot', 11000, 4, 1, ['#f6efe0', '#2b2f45', '#f6efe0', '#c9bfa8'], 'damier'),
      style('parquet', 'Parquet ciré', 17000, 7, 1, ['#c58a50', '#b0753d', '#d9a268', '#7d4f26'], 'parquet'),
      style('chevrons', 'Point de Hongrie', 24000, 10, 2, ['#b98a5c', '#9c6f44', '#d2a878', '#6d4826'], 'chevrons'),
      style('mosaique', 'Mosaïque Art nouveau', 34000, 14, 2, ['#e9f0e4', '#4f9c86', '#e2a93b', '#b9c8b6'], 'mosaique'),
      style('ciment', 'Carreaux de ciment', 42000, 18, 3, ['#eef1f4', '#2d5d8c', '#d8a13a', '#b8c3cd'], 'ciment'),
    ],
  },
  front: {
    name: 'Façade', icon: '🏪',
    // Boiseries et enseigne, store, rayure du store, filet et poignées.
    styles: [
      style('cobalt', 'Bleu cobalt', 0, 1, 0, ['#1746a2', '#1746a2', '#fffaf0', '#ffcf33']),
      style('tomate', 'Rouge boîte aux lettres', 8000, 2, 1, ['#b92b1f', '#d8392b', '#fffaf0', '#fff4d2']),
      style('sapin', 'Vert bouteille', 12000, 5, 1, ['#1f5a41', '#2f7d5b', '#f4e8d0', '#ffcf33']),
      style('tricolore', 'Noir, jaune, rouge', 18000, 8, 2, ['#23263a', '#d8392b', '#ffcf33', '#ffcf33']),
      style('lilas', 'Lilas du lundi', 24000, 11, 2, ['#6a4c93', '#8d6ab8', '#fdf1ff', '#ffe27a']),
      style('dore', 'Passage royal', 45000, 17, 3, ['#2a2140', '#b8862d', '#f7e7b9', '#f3cf72']),
    ],
  },
};
export const DEFAULT_DECOR = { wall: 'rayures', floor: 'octogones', front: 'cobalt' } as const;
/** Style choisi, ou celui d'origine s'il n'existe plus. */
export const decorStyle = (part: DecorPart, id: string): DecorStyle => DECORS[part].styles.find((x) => x.id === id) ?? DECORS[part].styles[0];
/** Nom d'un décor acheté dans la sauvegarde. */
export const decorKey = (part: DecorPart, id: string) => `${part}:${id}`;
