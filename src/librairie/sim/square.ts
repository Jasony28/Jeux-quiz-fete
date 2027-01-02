/** La place du quartier : financement, chantiers, inaugurations et petites actions du jour. */
import type { CustomerType } from '../data/people';
import { BOOKS, BOOK_XP, PROJECTS, type Project, type ProjectId, SELFIE_REP, TUNE_MOOD, TUNE_XP, WISHES } from '../data/square';
import { shortEuros } from './money';
import { pickOne, seeded } from './rng';
import { type Rect, SIDEWALK } from './space';
import type { Cents, GameState } from './types';

type Square = Pick<GameState, 'square' | 'env'>;
export const paidFor = (s: Square, id: ProjectId): Cents => s.square[id]?.paid ?? 0;
/** Terminé et inauguré ? */
export const built = (s: Square, id: ProjectId) => { const p = s.square[id]; return !!p?.day && s.env.day >= p.day; };
/** Payé, mais encore en travaux jusqu'au lendemain. */
export const underway = (s: Square, id: ProjectId) => { const p = s.square[id]; return !!p?.day && s.env.day < p.day; };
export const builtProjects = (s: Square): Project[] => PROJECTS.filter((x) => built(s, x.id));
/** Ce que la 3D doit montrer : change seulement quand la place change. */
export const squareKey = (s: Square) => PROJECTS.map((x) => (built(s, x.id) ? 2 : underway(s, x.id) ? 1 : 0)).join('');

/** Somme d'un bonus sur tous les projets inaugurés. */
export const squareSum = (s: Square, key: 'traffic' | 'weekend' | 'evening' | 'mood' | 'patience') => builtProjects(s).reduce((n, x) => n + (x.gains[key] ?? 0), 0);
/** Combien de fois plus ce type de client passe. */
export const squareTimes = (s: Square, type: CustomerType) => builtProjects(s).reduce((n, x) => n * (x.gains.crowd?.[type] ?? 1), 1);

/** Pourquoi on ne peut pas encore financer ce projet ; `null` si on peut. */
export function projectLock(s: GameState, x: Project, level: number): string | null {
  if (level < x.level) return `Dès le niveau ${x.level}`;
  if (x.id !== 'paves' && !s.square.paves?.day) return 'D’abord une vraie place';
  return null;
}

/** Points de compétence offerts par la place. */
export const squarePoints = (s: Square) => builtProjects(s).reduce((n, x) => n + x.points, 0);

/* ---- Plan ---------------------------------------------------------------- */

/** La place, entre les maisons d'en face. */
export const SQUARE: Rect = { x0: -1, z0: 21.4, x1: 17, z1: 35 };
export const CROSSING: Rect = { x0: 8.1, z0: 12, x1: 10.7, z1: 18.6 };
/** Où se trouve chaque projet : centre, encombrement et hauteur. */
export const SPOTS: Record<ProjectId, { x: number; z: number; w: number; d: number; h: number }> = {
  paves: { x: 8, z: 22.4, w: 6, d: 1, h: 1 },
  bancs: { x: 8, z: 24.2, w: 2, d: 1, h: 1 },
  boite: { x: 12.4, z: 22.6, w: 1.25, d: 0.6, h: 2.1 },
  cerisiers: { x: 0.6, z: 27.4, w: 1.2, d: 1.2, h: 3 },
  guirlandes: { x: 15.9, z: 22.3, w: 0.5, d: 0.5, h: 3 },
  fresque: { x: 13.6, z: 34.2, w: 4, d: 1, h: 2.5 },
  jeux: { x: 13.7, z: 28.2, w: 4.6, d: 4.6, h: 2.6 },
  kiosque: { x: 3.7, z: 31.6, w: 3.9, d: 3.9, h: 3.4 },
  fontaine: { x: 8, z: 27.6, w: 3.3, d: 3.3, h: 2.4 },
  statue: { x: 3.9, z: 24.3, w: 1.7, d: 1.7, h: 3.8 },
};
/** Bancs : centre et orientation (radians, face du banc). */
export const BENCHES: [x: number, z: number, a: number][] = [[8, 24.5, Math.PI], [11.1, 31.4, Math.PI * 0.75], [5, 27.6, -Math.PI / 2], [8, 31, 0]];
/** Cerisiers, le long des murs. */
export const TREES: [x: number, z: number][] = [[0.5, 22.7], [0.5, 27.2], [0.7, 33.6], [7.6, 33.7], [10.6, 33.9], [16.2, 24.3]];

const block = (x: number, z: number, w: number, d: number): Rect => ({ x0: x - w / 2, z0: z - d / 2, x1: x + w / 2, z1: z + d / 2 });
/** Obstacles de l'autre côté de la rue, une fois la place ouverte. */
export function squareBlocks(s: Square): Rect[] {
  if (!built(s, 'paves')) return [];
  const [far, kerb] = [{ x0: -60, x1: 70 }, SIDEWALK.z1 - 0.1];
  const out: Rect[] = [
    // Le trottoir d'ici et le bord d'en face, sauf au passage piéton.
    { x0: far.x0, x1: CROSSING.x0, z0: kerb, z1: CROSSING.z1 + 0.1 }, { x0: CROSSING.x1, x1: far.x1, z0: kerb, z1: CROSSING.z1 + 0.1 },
    { x0: far.x0, x1: SQUARE.x0 + 0.1, z0: kerb, z1: SQUARE.z1 + 2 }, { x0: SQUARE.x1 - 0.1, x1: far.x1, z0: kerb, z1: SQUARE.z1 + 2 }, { ...far, z0: SQUARE.z1 - 0.1, z1: SQUARE.z1 + 2 },
  ];
  for (const x of PROJECTS) {
    const on = built(s, x.id);
    if (!on && !underway(s, x.id)) continue;
    const at = SPOTS[x.id];
    if (!on || x.id === 'boite' || x.id === 'kiosque' || x.id === 'fontaine' || x.id === 'statue') out.push(block(at.x, at.z, at.w, at.d));
    if (!on) continue;
    if (x.id === 'bancs') for (const [bx, bz, a] of BENCHES) out.push(Math.abs(Math.sin(a)) > 0.9 ? block(bx, bz, 0.6, 1.9) : Math.abs(Math.cos(a)) > 0.9 ? block(bx, bz, 1.9, 0.6) : block(bx, bz, 1.5, 1.5));
    if (x.id === 'cerisiers') for (const [tx, tz] of TREES) out.push(block(tx, tz, 0.5, 0.5));
    // Toboggan, balançoires et canard : on passe entre eux.
    if (x.id === 'jeux') out.push(block(at.x + 1.35, at.z - 0.5, 0.9, 2.9), block(at.x - 1.3, at.z + 1, 2.1, 0.35), block(at.x - 1.25, at.z - 1.4, 0.75, 0.5));
  }
  return out;
}
/** Quelqu'un traverse, ou s'apprête à le faire : les voitures s'arrêtent. */
export const onCrossing = (p: { x: number; z: number }) => p.x > CROSSING.x0 - 0.5 && p.x < CROSSING.x1 + 0.5 && p.z > CROSSING.z0 - 0.35 && p.z < CROSSING.z1 + 0.35;

/* ---- Chaque jour --------------------------------------------------------- */

const visitKey = (id: ProjectId, pid: string) => `${id}:${pid}`;
export const visited = (s: Square, id: ProjectId, pid: string) => s.env.visits.includes(visitKey(id, pid));
export interface VisitGift { text: string; xp: number; rep: number; cash: Cents; /** Livre trouvé. */ book?: string; /** Un nouveau titre pour la collection. */ fresh?: boolean; mood?: number }
/** Ce que rapporte la visite du jour : le même tirage pour tous les écrans. */
export function visitGift(s: GameState, id: ProjectId, pid: string): VisitGift | null {
  const rnd = seeded(`${s.shop.seed}:${id}:${s.env.day}:${pid}`);
  const gift = (text: string, o: Partial<VisitGift> = {}): VisitGift => ({ text, xp: 0, rep: 0, cash: 0, ...o });
  if (id === 'boite') {
    const left = BOOKS.filter((b) => !s.books.includes(b));
    const book = pickOne(left.length ? left : BOOKS, rnd);
    return gift(left.length ? `Trouvaille : « ${book} ».` : `« ${book} » : tu l’avais déjà, mais quel bonheur.`, { xp: BOOK_XP, book, fresh: left.length > 0 });
  }
  if (id === 'fontaine') { const w = pickOne(WISHES, rnd); return gift(w.text, { xp: w.xp ?? 0, rep: w.rep ?? 0, cash: (w.cash ?? 0) - 100 }); }
  if (id === 'kiosque') return gift('La fanfare se lance. Presque en même temps.', { xp: TUNE_XP, mood: TUNE_MOOD });
  if (id === 'statue') return gift('Selfie posté : « Moi et la Frite ». Ça clique !', { rep: SELFIE_REP });
  return null;
}
export const markVisit = (s: GameState, id: ProjectId, pid: string) => { s.env.visits.push(visitKey(id, pid)); };

/** Phrase d'annonce du matin pour ce qui vient d'être terminé. */
export const openings = (s: Square): Project[] => PROJECTS.filter((x) => s.square[x.id]?.day === s.env.day);
export const fundText = (name: string, x: Project, v: Cents, left: Cents) => (left > 0 ? `${name} a versé ${shortEuros(v)} pour ${x.the}. Reste ${shortEuros(left)}.` : `Tout est payé pour ${x.the} ! Inauguration demain matin.`);
