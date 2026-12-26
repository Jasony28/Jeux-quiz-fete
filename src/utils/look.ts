import { ITEMS, SLOTS, type SlotId, getItem } from '../config/shop';

/** Apparence du personnage (gratuite et modifiable à volonté). */
export const SKINS = ['#fbe0cf', '#f6cfae', '#ecb98d', '#d99e6d', '#bd7f4f', '#9a6038', '#764527', '#4f2d1b'] as const;
export const HAIR_COLORS = ['#1d1714', '#3d271b', '#66412a', '#91603a', '#b98a4e', '#e3c06f', '#c2582a', '#8d8d90', '#eeece6', '#d9578f', '#4a7fd0', '#3f9e6a'] as const;

export const LOOK_OPTIONS = {
  hair: [
    { id: 'court', label: 'Courts' }, { id: 'raie', label: 'Raie de côté' }, { id: 'brosse', label: 'En brosse' }, { id: 'pics', label: 'En pics' },
    { id: 'boucles', label: 'Bouclés' }, { id: 'afro', label: 'Afro' }, { id: 'carre', label: 'Carré' }, { id: 'long', label: 'Longs' },
    { id: 'queue', label: 'Queue de cheval' }, { id: 'chignon', label: 'Chignon' }, { id: 'couettes', label: 'Couettes' }, { id: 'crete', label: 'Crête' },
    { id: 'degarni', label: 'Dégarni' }, { id: 'chauve', label: 'Chauve' },
  ],
  beard: [
    { id: 'aucune', label: 'Aucune' }, { id: 'moustache', label: 'Moustache' }, { id: 'bouc', label: 'Bouc' }, { id: 'courte', label: 'Barbe courte' }, { id: 'longue', label: 'Grande barbe' },
  ],
  vue: [{ id: 'aucune', label: 'Aucune' }, { id: 'rondes', label: 'Rondes' }, { id: 'carrees', label: 'Carrées' }],
  eyes: [{ id: 'ronds', label: 'Ronds' }, { id: 'rieurs', label: 'Rieurs' }, { id: 'cils', label: 'Avec cils' }, { id: 'clin', label: 'Clin d’œil' }, { id: 'fatigues', label: 'Fatigués' }],
  mouth: [{ id: 'sourire', label: 'Sourire' }, { id: 'rire', label: 'Rire' }, { id: 'langue', label: 'Langue' }, { id: 'coquin', label: 'Coquin' }, { id: 'boude', label: 'Boude' }],
  shape: [{ id: 'rond', label: 'Rond' }, { id: 'ovale', label: 'Ovale' }, { id: 'carre', label: 'Carré' }],
} as const;
type OptionKey = keyof typeof LOOK_OPTIONS;

export type FaceMode = 'photo' | 'dessin' | 'avatar';
export type Look = { [K in OptionKey]: (typeof LOOK_OPTIONS)[K][number]['id'] } & {
  /** Vraie tête (selfie), tête dessinée, ou avatar de Noël. Absent : selfie s'il y en a un, sinon avatar. */
  face?: FaceMode;
  skin: string;
  hairColor: string;
};
export interface Character {
  look: Look;
  gear: Partial<Record<SlotId, string>>;
}

export const DEFAULT_LOOK: Look = {
  hair: 'court', beard: 'aucune', vue: 'aucune', eyes: 'ronds', mouth: 'sourire', shape: 'rond', skin: SKINS[1], hairColor: HAIR_COLORS[2],
};
export const defaultCharacter = (): Character => ({ look: { ...DEFAULT_LOOK }, gear: { tete: 'tete-bonnet' } });

/** Données venant du stockage, de la base ou d'un autre joueur : on ne garde que le connu. */
export function cleanCharacter(raw: unknown): Character {
  const out = defaultCharacter();
  if (!raw || typeof raw !== 'object') return out;
  const r = raw as { look?: Record<string, unknown>; gear?: Record<string, unknown> };
  const look = r.look ?? {};
  const target = out.look as Record<string, unknown>;
  for (const key of Object.keys(LOOK_OPTIONS) as OptionKey[]) if (LOOK_OPTIONS[key].some((o) => o.id === look[key])) target[key] = look[key];
  if (look.face === 'photo' || look.face === 'dessin' || look.face === 'avatar') out.look.face = look.face;
  if (SKINS.some((s) => s === look.skin)) out.look.skin = look.skin as string;
  if (HAIR_COLORS.some((s) => s === look.hairColor)) out.look.hairColor = look.hairColor as string;
  out.gear = {};
  for (const { id } of SLOTS) {
    const item = getItem(r.gear?.[id] as string);
    if (item?.slot === id) out.gear[id] = item.id;
  }
  return out;
}

/** Tête réellement affichée. */
export const faceMode = (look: Look | undefined, hasPhoto: boolean): FaceMode =>
  look?.face === 'photo' ? (hasPhoto ? 'photo' : 'dessin') : look?.face ?? (hasPhoto ? 'photo' : 'avatar');

const pickOne = <T,>(list: readonly T[], rnd: () => number): T => list[Math.floor(rnd() * list.length)];

/** Personnage au hasard (bots). */
export function randomCharacter(rnd: () => number = Math.random): Character {
  const look = {
    ...Object.fromEntries((Object.keys(LOOK_OPTIONS) as OptionKey[]).map((k) => [k, pickOne<{ id: string }>(LOOK_OPTIONS[k], rnd).id])),
    face: 'dessin', skin: pickOne(SKINS, rnd), hairColor: pickOne(HAIR_COLORS.slice(0, 9), rnd),
  } as unknown as Look;
  const gear: Character['gear'] = {};
  for (const { id } of SLOTS) if (rnd() < 0.55) gear[id] = pickOne(ITEMS.filter((i) => i.slot === id), rnd).id;
  return { look, gear };
}

/* ---- Apparence déduite d'un selfie -------------------------------- */

type Rgb = [number, number, number];
export interface Pixels { data: ArrayLike<number>; width: number; height: number }

const hex = (c: string): Rgb => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)) as Rgb;

/** Couleur perçue (CIE Lab), pour comparer deux teintes comme le fait l'œil. */
function lab([r, g, b]: Rgb): Rgb {
  const [R, G, B] = [r, g, b].map((v) => ((v /= 255) > 0.04045 ? ((v + 0.055) / 1.055) ** 2.4 : v / 12.92));
  const f = (t: number) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  const x = f((0.4124 * R + 0.3576 * G + 0.1805 * B) / 0.95047);
  const y = f(0.2126 * R + 0.7152 * G + 0.0722 * B);
  const z = f((0.0193 * R + 0.1192 * G + 0.9505 * B) / 1.08883);
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
}
const dist = (a: Rgb, b: Rgb) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const nearest = (c: Rgb, palette: readonly string[]) =>
  palette.reduce((best, p) => (dist(lab(hex(p)), lab(c)) < dist(lab(hex(best)), lab(c)) ? p : best));

const median = (list: number[]) => list.sort((a, b) => a - b)[list.length >> 1];
const medianColor = (px: Rgb[]): Rgb => [0, 1, 2].map((k) => median(px.map((p) => p[k]))) as Rgb;

/** Pixels d'une zone, en fractions de l'image. */
function zone({ data, width, height }: Pixels, x0: number, y0: number, x1: number, y1: number): Rgb[] {
  const out: Rgb[] = [];
  const step = Math.max(1, Math.round(width / 100));
  for (let y = Math.floor(y0 * height); y < y1 * height; y += step)
    for (let x = Math.floor(x0 * width); x < x1 * width; x += step) {
      const i = (y * width + x) * 4;
      out.push([data[i], data[i + 1], data[i + 2]]);
    }
  return out;
}

/**
 * Peau, cheveux et barbe devinés à partir d'un selfie cadré sur la tête.
 * Simple comparaison de couleurs, faite sur le téléphone : un point de départ que le joueur corrige ensuite.
 */
export function detectLook(img: Pixels): Pick<Look, 'skin' | 'hairColor' | 'hair' | 'beard'> {
  // Joues et nez : presque toujours de la peau.
  const skin = medianColor([...zone(img, 0.3, 0.5, 0.42, 0.64), ...zone(img, 0.58, 0.5, 0.7, 0.64), ...zone(img, 0.45, 0.45, 0.55, 0.6)]);
  const skinLab = lab(skin);
  const share = (px: Rgb[], ref: Rgb, max: number) => px.filter((p) => dist(lab(p), ref) < max).length / Math.max(1, px.length);
  const skinId = nearest(skin, SKINS);

  // Haut du crâne : ce qui n'est pas de la peau est (souvent) des cheveux.
  const top = zone(img, 0.36, 0.1, 0.64, 0.24);
  const notSkin = top.filter((p) => dist(lab(p), skinLab) > 20);
  if (notSkin.length < top.length * 0.3) return { skin: skinId, hairColor: DEFAULT_LOOK.hairColor, hair: 'chauve', beard: 'aucune' };
  const hairRgb = medianColor(notSkin);
  const hairLab = lab(hairRgb);
  // Peau au milieu du crâne et « cheveux » de la couleur du mur : c'est le fond qu'on voit autour d'un crâne nu.
  const wall = lab(medianColor([...zone(img, 0, 0, 0.1, 0.15), ...zone(img, 0.9, 0, 1, 0.15)]));
  if (dist(hairLab, wall) < 12 && share(zone(img, 0.44, 0.17, 0.56, 0.24), skinLab, 20) > 0.7) {
    return { skin: skinId, hairColor: DEFAULT_LOOK.hairColor, hair: 'chauve', beard: 'aucune' };
  }
  // Les couleurs fantaisie ne sont proposées que si la teinte est franchement vive.
  const vivid = Math.hypot(hairLab[1], hairLab[2]) > 38;
  const hairColor = nearest(hairRgb, vivid ? HAIR_COLORS : HAIR_COLORS.slice(0, 9));

  // Même couleur le long du cou, des deux côtés : cheveux longs ; à hauteur des joues : au carré.
  const sides = (y0: number, y1: number) =>
    Math.min(share(zone(img, 0.12, y0, 0.24, y1), hairLab, 18), share(zone(img, 0.76, y0, 0.88, y1), hairLab, 18));
  const hair = sides(0.78, 0.92) > 0.45 ? 'long' : sides(0.5, 0.68) > 0.45 ? 'carre' : 'court';

  // Menton : couleur des cheveux et nettement différent de la peau.
  const chin = zone(img, 0.42, 0.8, 0.58, 0.88).filter((p) => dist(lab(p), skinLab) > 16);
  const beard = dist(hairLab, skinLab) > 25 && share(chin, hairLab, 20) > 0.6 && chin.length > 20 ? 'courte' : 'aucune';
  return { skin: skinId, hairColor, hair, beard };
}
