/** Où regarder pour l'étape en cours du tutoriel. */
import { product } from '../data/products';
import { SIGN } from '../sim/pick';
import { BIN, DEPTH, WALL, shelfSpot } from '../sim/space';
import { heldBox } from '../sim/state';
import type { GameState } from '../sim/types';

interface Spot { x: number; y: number; z: number }
const SIGN_SPOT: Spot = { x: SIGN.x, y: SIGN.y + 0.3, z: DEPTH + WALL / 2 };

export function guideSpot(s: GameState, pid: string, eye: { x: number; z: number }): Spot | null {
  if (s.tuto < 0) return null;
  const held = heldBox(s, pid);
  const nearest = (list: Spot[]) => list.sort((a, b) => Math.hypot(a.x - eye.x, a.z - eye.z) - Math.hypot(b.x - eye.x, b.z - eye.z))[0] ?? null;
  const shelf = (t: string, y: number) => nearest(Object.values(s.furniture).filter((f) => f.t === t).map((f) => ({ x: f.x, y, z: f.z })));
  /** Cartons posés au sol ou rangés, selon ce qu'ils contiennent. */
  const boxes = (daily: boolean) => nearest(Object.values(s.boxes).flatMap((b) => {
    if (!b.n || product(b.p).daily !== daily || (!daily && product(b.p).licence !== 'bonbons')) return [];
    if (b.at.k === 'sol') return [{ x: b.at.x, y: b.at.y + (daily ? 0.35 : 0.6), z: b.at.z }];
    const f = b.at.k === 'rack' ? s.furniture[b.at.f] : null;
    if (!f || b.at.k !== 'rack') return [];
    const [x, y, z] = shelfSpot(f, b.at.i);
    return [{ x, y: y + 0.5, z }];
  }));
  switch (s.tuto) {
    case 0: return boxes(true);
    case 1: return held?.n && product(held.p).daily ? shelf('presentoir', 1.4) : boxes(true);
    case 2: return held && !held.n ? { x: BIN.x, y: 1.6, z: BIN.z } : held?.n ? shelf('presentoir', 1.4) : nearest(Object.values(s.boxes).flatMap((b) => (!b.n && b.at.k === 'sol' ? [{ x: b.at.x, y: b.at.y + 0.6, z: b.at.z }] : []))) ?? boxes(true);
    case 3: return held?.n && product(held.p).licence === 'bonbons' ? shelf('etagere', 2) : held ? null : boxes(false);
    case 4: return SIGN_SPOT;
    case 5: return s.players[pid]?.till ? null : shelf('comptoir', 1.5);
    case 7: return s.env.phase === 'soir' ? SIGN_SPOT : null;
    default: return null;
  }
}
