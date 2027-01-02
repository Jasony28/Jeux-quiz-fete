/** Chemins des clients et des employés : grille de 25 cm, A* puis lissage en ligne droite. */
import { furnitureDef } from '../data/furniture';
import { BIKE, BIN, DEPTH, DOOR, footprint, rect, shopWidth, spotFor, tillSpots, wallsOf } from './space';
import type { Furniture, GameState } from './types';

const CELL = 0.25;
const X0 = -1;
const Z0 = -4.25;
const Z1 = 12;
/** Marge autour des obstacles : une demi-épaule. */
const MARGIN = 0.2;

export interface Grid { key: string; cols: number; rows: number; blocked: Uint8Array }

const cellX = (x: number) => Math.floor((x - X0) / CELL);
const cellZ = (z: number) => Math.floor((z - Z0) / CELL);
const centerX = (c: number) => X0 + (c + 0.5) * CELL;
const centerZ = (r: number) => Z0 + (r + 0.5) * CELL;

const layoutKey = (size: number, list: Furniture[]) => `${size}|${list.map((f) => `${f.t}${f.x},${f.z},${f.r}`).join('|')}`;

export function buildGrid(size: number, furniture: Furniture[]): Grid {
  const cols = Math.ceil((shopWidth(size) + 2) / CELL);
  const rows = Math.ceil((Z1 - Z0) / CELL);
  const blocked = new Uint8Array(cols * rows);
  const blocks = [...wallsOf(size), rect(BIN.x, BIN.z, BIN.w, BIN.d), rect(BIKE.x, BIKE.z, BIKE.w, BIKE.d), ...furniture.filter((f) => !furnitureDef(f.t).flat).map(footprint)];
  for (const b of blocks) {
    const c0 = Math.max(0, Math.ceil((b.x0 - MARGIN - X0) / CELL - 0.5));
    const c1 = Math.min(cols - 1, Math.floor((b.x1 + MARGIN - X0) / CELL - 0.5));
    const r0 = Math.max(0, Math.ceil((b.z0 - MARGIN - Z0) / CELL - 0.5));
    const r1 = Math.min(rows - 1, Math.floor((b.z1 + MARGIN - Z0) / CELL - 0.5));
    for (let r = r0; r <= r1; r++) blocked.fill(1, r * cols + c0, r * cols + c1 + 1);
  }
  return { key: layoutKey(size, furniture), cols, rows, blocked };
}

let cached: Grid | null = null;
export function gridOf(s: GameState): Grid {
  const list = Object.values(s.furniture);
  const key = layoutKey(s.eco.size, list);
  if (cached?.key !== key) cached = buildGrid(s.eco.size, list);
  return cached;
}

/** Cellule libre la plus proche ; −1 si tout est bouché. `minZ` : limite de la zone publique. */
function freeCell(g: Grid, x: number, z: number, minZ: number): number {
  const [cx, cz] = [Math.max(0, Math.min(g.cols - 1, cellX(x))), Math.max(0, Math.min(g.rows - 1, cellZ(z)))];
  let best = -1;
  let bestD = Infinity;
  for (let ring = 0; ring <= 8; ring++) {
    for (let r = cz - ring; r <= cz + ring; r++)
      for (let c = cx - ring; c <= cx + ring; c++) {
        if (Math.max(Math.abs(r - cz), Math.abs(c - cx)) !== ring || r < 0 || c < 0 || r >= g.rows || c >= g.cols) continue;
        const i = r * g.cols + c;
        if (g.blocked[i] || centerZ(r) < minZ) continue;
        const d = (centerX(c) - x) ** 2 + (centerZ(r) - z) ** 2;
        if (d < bestD) { bestD = d; best = i; }
      }
    // Un anneau de plus après la première trouvaille : un coin peut être plus loin qu'un côté.
    if (best >= 0 && ring * CELL > Math.sqrt(bestD)) break;
  }
  return best;
}

function clear(g: Grid, ax: number, az: number, bx: number, bz: number, minZ: number): boolean {
  const n = Math.ceil(Math.hypot(bx - ax, bz - az) / 0.08);
  for (let i = 1; i < n; i++) {
    const [x, z] = [ax + ((bx - ax) * i) / n, az + ((bz - az) * i) / n];
    if (z < minZ - 0.05 || g.blocked[cellZ(z) * g.cols + cellX(x)]) return false;
  }
  return true;
}

const STEPS: [dc: number, dr: number, cost: number][] = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, 1.4142], [1, -1, 1.4142], [-1, 1, 1.4142], [-1, -1, 1.4142]];

/**
 * Chemin [x, z, x, z…] de A vers B, départ et arrivée compris ; `null` si B est inaccessible.
 * Les extrémités restent exactes même si elles touchent un meuble.
 */
export function findPath(g: Grid, ax: number, az: number, bx: number, bz: number, minZ = -99): number[] | null {
  const start = freeCell(g, ax, az, minZ);
  const goal = freeCell(g, bx, bz, minZ);
  if (start < 0 || goal < 0) return null;
  const size = g.cols * g.rows;
  const cost = new Float32Array(size).fill(Infinity);
  const from = new Int32Array(size).fill(-1);
  const done = new Uint8Array(size);
  const [gc, gr] = [goal % g.cols, Math.floor(goal / g.cols)];
  const guess = (i: number) => {
    const [dx, dz] = [Math.abs((i % g.cols) - gc), Math.abs(Math.floor(i / g.cols) - gr)];
    return Math.max(dx, dz) + 0.4142 * Math.min(dx, dz);
  };
  // Tas binaire [score, cellule].
  const heap: [number, number][] = [[guess(start), start]];
  const push = (item: [number, number]) => {
    let i = heap.push(item) - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (heap[p][0] <= heap[i][0]) break;
      [heap[p], heap[i]] = [heap[i], heap[p]];
      i = p;
    }
  };
  const pop = () => {
    const top = heap[0];
    const last = heap.pop()!;
    if (heap.length) {
      heap[0] = last;
      let i = 0;
      for (;;) {
        const l = 2 * i + 1;
        if (l >= heap.length) break;
        const m = l + 1 < heap.length && heap[l + 1][0] < heap[l][0] ? l + 1 : l;
        if (heap[i][0] <= heap[m][0]) break;
        [heap[m], heap[i]] = [heap[i], heap[m]];
        i = m;
      }
    }
    return top;
  };
  cost[start] = 0;
  while (heap.length) {
    const [, cur] = pop();
    if (done[cur]) continue;
    done[cur] = 1;
    if (cur === goal) break;
    const [cc, cr] = [cur % g.cols, Math.floor(cur / g.cols)];
    for (const [dc, dr, w] of STEPS) {
      const [c, r] = [cc + dc, cr + dr];
      if (c < 0 || r < 0 || c >= g.cols || r >= g.rows) continue;
      const i = r * g.cols + c;
      if (done[i] || g.blocked[i] || centerZ(r) < minZ) continue;
      // Pas de passage en diagonale entre deux coins.
      if (dc && dr && (g.blocked[cr * g.cols + c] || g.blocked[r * g.cols + cc])) continue;
      const next = cost[cur] + w;
      if (next >= cost[i]) continue;
      cost[i] = next;
      from[i] = cur;
      push([next + guess(i), i]);
    }
  }
  if (start !== goal && from[goal] < 0) return null;
  const cells: [number, number][] = [];
  for (let i = goal; i >= 0; i = from[i]) cells.push([centerX(i % g.cols), centerZ(Math.floor(i / g.cols))]);
  cells.reverse();
  // Lissage : on saute les points intermédiaires tant que la ligne droite est libre.
  const pts: number[] = [ax, az];
  let [px, pz] = cells[0];
  if (Math.hypot(px - ax, pz - az) > CELL) pts.push(px, pz);
  let i = 0;
  while (i < cells.length - 1) {
    let j = cells.length - 1;
    while (j > i + 1 && !clear(g, px, pz, cells[j][0], cells[j][1], minZ)) j--;
    [px, pz] = cells[j];
    if (j < cells.length - 1) pts.push(px, pz);
    i = j;
  }
  pts.push(bx, bz);
  return pts.map((v) => Math.round(v * 100) / 100);
}

/** Cellules accessibles à pied depuis l'entrée. */
function flood(g: Grid): Uint8Array {
  const seen = new Uint8Array(g.cols * g.rows);
  const start = freeCell(g, DOOR.x, DEPTH - 0.6, 0);
  if (start < 0) return seen;
  const stack = [start];
  seen[start] = 1;
  while (stack.length) {
    const cur = stack.pop()!;
    const [cc, cr] = [cur % g.cols, Math.floor(cur / g.cols)];
    for (const [dc, dr] of STEPS.slice(0, 4)) {
      const [c, r] = [cc + dc, cr + dr];
      if (c < 0 || r < 0 || c >= g.cols || r >= g.rows) continue;
      const i = r * g.cols + c;
      if (seen[i] || g.blocked[i]) continue;
      seen[i] = 1;
      stack.push(i);
    }
  }
  return seen;
}

const near = (g: Grid, seen: Uint8Array, x: number, z: number) => {
  for (let r = cellZ(z - 0.3); r <= cellZ(z + 0.3); r++) for (let c = cellX(x - 0.3); c <= cellX(x + 0.3); c++) if (c >= 0 && c < g.cols && r >= 0 && r < g.rows && seen[r * g.cols + c]) return true;
  return false;
};

/** Premier meuble devenu inaccessible avec cette disposition, ou `null` si tout va bien. */
export function blockedBy(size: number, furniture: Furniture[]): Furniture | null {
  const g = buildGrid(size, furniture);
  const seen = flood(g);
  for (const f of furniture) {
    const def = furnitureDef(f.t);
    if (def.kind === 'deco') continue;
    if (def.kind === 'caisse') {
      const { customer, cashier } = tillSpots(f);
      if (!near(g, seen, customer[0], customer[1]) || !near(g, seen, cashier[0], cashier[1])) return f;
      continue;
    }
    const spots = def.shelves.length ? def.shelves.map((_, row) => spotFor(f, row * def.shelves[0].cols)) : [spotFor(f, 0)];
    if (!spots.some(([x, z]) => near(g, seen, x, z))) return f;
  }
  return null;
}
