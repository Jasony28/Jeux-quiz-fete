/** Ce qui dépend de la distance à la caisse : l'armoire de comptoir et la colonne des petites envies. */
import type { FurnitureId } from '../data/furniture';
import type { Furniture, GameState } from './types';

/** Distance maximale entre la caisse et l'armoire de comptoir. */
export const COUNTER_REACH = 4;
/** Distance maximale entre la caisse et une colonne qui fait craquer dans la file. */
export const IMPULSE_REACH = 2.8;

const tills = (s: GameState, ignore?: string) => Object.values(s.furniture).filter((f) => f.t === 'comptoir' && f.id !== ignore);
const far = (x: number, z: number, list: { x: number; z: number }[]) => list.reduce((d, f) => Math.min(d, Math.hypot(f.x - x, f.z - z)), Infinity);
const metres = (d: number) => `${d.toFixed(1).replace('.', ',')} m`;

/** Armoires trop loin de toutes les caisses : rien de ce qu'elles contiennent ne se vend. */
export const lostCabinets = (s: GameState): Furniture[] => Object.values(s.furniture).filter((f) => f.t === 'armoire' && far(f.x, f.z, tills(s)) > COUNTER_REACH);

/** Articles vendus derrière le comptoir, à portée de cette caisse : produit → quantité. */
export function behindCounter(s: GameState, tillId: string): Record<string, number> {
  const counter = s.furniture[tillId];
  const out: Record<string, number> = {};
  if (!counter) return out;
  for (const f of Object.values(s.furniture))
    if (f.t === 'armoire' && Math.hypot(f.x - counter.x, f.z - counter.z) <= COUNTER_REACH) for (const x of f.s) if (x.p) out[x.p] = (out[x.p] ?? 0) + x.n;
  return out;
}

/** Remarque au moment de poser un meuble : sera-t-il assez près de la caisse pour servir ? */
export function reachNote(s: GameState, t: FurnitureId, x: number, z: number, from?: string): { ok: boolean; text: string } | null {
  if (t === 'armoire') {
    const d = far(x, z, tills(s));
    return d <= COUNTER_REACH ? { ok: true, text: `À ${metres(d)} de la caisse : à portée de main.` } : { ok: false, text: `Trop loin de la caisse (${metres(d)}) : rien ne s’y vendra. Il faut moins de ${COUNTER_REACH} m.` };
  }
  if (t === 'colonne') {
    const d = far(x, z, tills(s));
    return d < IMPULSE_REACH ? { ok: true, text: 'Assez près de la file : on craquera en attendant.' } : { ok: false, text: `À moins de ${metres(IMPULSE_REACH)} de la caisse, elle ferait craquer les clients dans la file.` };
  }
  if (t === 'comptoir') {
    const cabinets = Object.values(s.furniture).filter((f) => f.t === 'armoire');
    const list = [...tills(s, from), { x, z }];
    if (cabinets.some((f) => far(f.x, f.z, list) > COUNTER_REACH)) return { ok: false, text: `L’armoire de comptoir serait à plus de ${COUNTER_REACH} m de la caisse.` };
  }
  return null;
}
