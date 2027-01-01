/** Murs, façades et pavés : de grandes surfaces dont le motif se répète tous les mètres. */
import { BoxGeometry, BufferGeometry, Color, CylinderGeometry, Float32BufferAttribute, type MeshLambertMaterial } from 'three';
import { Kit } from '../../components/character3d/kit';
import { type Rnd, pickOne, seeded } from '../sim/rng';
import { C, mix, outdoorMap, paint } from './tools';

type V3 = [number, number, number];
/** Assemble des rectangles ; les coordonnées d'image sont en mètres. */
export class Quads {
  private pos: number[] = [];
  private nor: number[] = [];
  private uv: number[] = [];
  private col: number[] = [];
  private idx: number[] = [];

  /** Rectangle depuis un coin : `a` et `b` donnent ses deux côtés. */
  quad(o: V3, a: V3, b: V3, color: string, scale: [number, number] = [1, 1]) {
    const c = new Color(color);
    const n: V3 = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
    const len = Math.hypot(...n);
    const [la, lb] = [Math.hypot(...a) * scale[0], Math.hypot(...b) * scale[1]];
    const start = this.pos.length / 3;
    for (const [i, j] of [[0, 0], [1, 0], [1, 1], [0, 1]] as const) {
      this.pos.push(o[0] + a[0] * i + b[0] * j, o[1] + a[1] * i + b[1] * j, o[2] + a[2] * i + b[2] * j);
      this.nor.push(n[0] / len, n[1] / len, n[2] / len);
      // La hauteur part du sol : les rangs de briques de deux murs voisins se raccordent.
      this.uv.push(i * la, o[1] * scale[1] + j * lb);
      this.col.push(c.r, c.g, c.b);
    }
    this.idx.push(start, start + 1, start + 2, start, start + 2, start + 3);
    return this;
  }
  /** Bloc sans fond ni dessous. */
  block(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, color: string) {
    const [w, h, d] = [x1 - x0, y1 - y0, z1 - z0];
    return this.quad([x0, y0, z1], [w, 0, 0], [0, h, 0], color).quad([x1, y0, z0], [-w, 0, 0], [0, h, 0], color)
      .quad([x0, y0, z0], [0, 0, d], [0, h, 0], color).quad([x1, y0, z1], [0, 0, -d], [0, h, 0], color).quad([x0, y1, z1], [w, 0, 0], [0, 0, -d], color);
  }
  build(): BufferGeometry {
    const g = new BufferGeometry();
    g.setAttribute('position', new Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new Float32BufferAttribute(this.nor, 3));
    g.setAttribute('uv', new Float32BufferAttribute(this.uv, 2));
    g.setAttribute('color', new Float32BufferAttribute(this.col, 3));
    g.setIndex(this.idx);
    return g;
  }
}

/** Motif de briques presque blanc : la couleur vient du mur. */
const brickMap = () => paint(512, 512, (g, w, h) => {
  g.fillStyle = '#c9c4be';
  g.fillRect(0, 0, w, h);
  const rnd = seeded('briques');
  const rows = 12;
  const cols = 4;
  const [bw, bh] = [w / cols, h / rows];
  for (let r = 0; r < rows; r++)
    for (let c = -1; c <= cols; c++) {
      const v = 226 + Math.floor(rnd() * 29);
      g.fillStyle = `rgb(${v},${v - 3},${v - 6})`;
      // Un rang sur deux décalé ; les briques des bords se répètent à l'identique.
      const x = (c + (r % 2) * 0.5) * bw;
      g.fillRect(x + 2.5, r * bh + 2.5, bw - 5, bh - 5);
    }
}, [1, 1]);
const pavingMap = () => paint(512, 512, (g, w, h) => {
  g.fillStyle = '#9fa0a2';
  g.fillRect(0, 0, w, h);
  const rnd = seeded('dalles');
  for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) { const v = 212 + Math.floor(rnd() * 26); g.fillStyle = `rgb(${v},${v - 2},${v - 8})`; g.fillRect((c * w) / 3 + 3, (r * h) / 3 + 3, w / 3 - 6, h / 3 - 6); }
}, [1, 1]);
const cobbleMap = () => paint(512, 512, (g, w, h) => {
  g.fillStyle = '#5c6068';
  g.fillRect(0, 0, w, h);
  const rnd = seeded('paves');
  for (let r = 0; r < 8; r++)
    for (let c = -1; c <= 6; c++) {
      const v = 128 + Math.floor(rnd() * 40);
      g.fillStyle = `rgb(${v},${v + 3},${v + 9})`;
      g.beginPath();
      g.roundRect(((c + (r % 2) * 0.5) * w) / 6 + 4, (r * h) / 8 + 4, w / 6 - 8, h / 8 - 8, 12);
      g.fill();
    }
}, [1, 1]);

const lazy = (map: () => ReturnType<typeof paint>) => { let m: MeshLambertMaterial | null = null; return () => (m ??= outdoorMap(map(), { vertexColors: true })); };
export const brick = lazy(brickMap);
export const paving = lazy(pavingMap);
export const cobble = lazy(cobbleMap);

/* ---- Maisons ------------------------------------------------------------- */

export interface HouseSpec { x: number; z: number; w: number; floors: number; color: string; /** +1 : façade vers +z. */ face: 1 | -1; seed: string; shop?: string; /** Pignon à redents. */ steps?: boolean; /** Hauteur à partir de laquelle bâtir (notre magasin occupe le bas). */ from?: number }
export const FLOOR_H = 2.9;

/**
 * Une façade belge : briques, grandes fenêtres, corniche et parfois un pignon à redents.
 * `lit` et `dark` reçoivent les vitres, éclairées ou non la nuit.
 */
export function house(q: Quads, k: Kit, lit: Kit, dark: Kit, s: HouseSpec) {
  const rnd = seeded(s.seed);
  const { x, z, w, face, color } = s;
  const ground = 3.25;
  const from = s.from ?? 0;
  const top = ground + s.floors * FLOOR_H;
  const depth = 7;
  const [z0, z1] = face > 0 ? [z - depth, z] : [z, z + depth];
  const trim = pickOne([C.papier, '#efe3c8', '#e8ecef'], rnd);
  const frame = pickOne([C.papier, '#ffffff', C.nuit, C.vert, '#7a2f26'], rnd);
  q.block(x - w / 2, from, z0, x + w / 2, top, z1, color);
  const out = (d: number) => z + face * d;
  const piece = (kit: Kit, c: string, bw: number, bh: number, bd: number, px: number, py: number, off: number) => kit.add(new BoxGeometry(bw, bh, bd), c, { p: [px, py, out(off)] });

  const cols = w > 6 ? 3 : 2;
  const gap = w / cols;
  for (let f = 0; f < s.floors; f++)
    for (let c = 0; c < cols; c++) {
      const [wx, wy] = [x - w / 2 + gap * (c + 0.5), ground + f * FLOOR_H + FLOOR_H * 0.5];
      const [ww, wh] = [Math.min(1.15, gap * 0.56), 1.75];
      piece(k, frame, ww + 0.16, wh + 0.16, 0.08, wx, wy, 0.03);
      piece(rnd() < 0.55 ? lit : dark, '#ffffff', ww, wh, 0.05, wx, wy, 0.06);
      piece(k, frame, 0.06, wh, 0.05, wx, wy, 0.085);
      piece(k, frame, ww, 0.06, 0.05, wx, wy + wh * 0.18, 0.085);
      piece(k, trim, ww + 0.36, 0.11, 0.18, wx, wy - wh / 2 - 0.12, 0.08);
      piece(k, trim, ww + 0.3, 0.2, 0.07, wx, wy + wh / 2 + 0.2, 0.03);
      // Bac à fleurs, de temps en temps.
      if (rnd() < 0.3) { piece(k, C.boisFonce, ww, 0.16, 0.2, wx, wy - wh / 2 + 0.02, 0.16); for (let i = 0; i < 5; i++) k.ball(pickOne([C.tomate, '#ff8fab', C.jaune, '#3f9a5f'], rnd), 0.09, { p: [wx - ww / 2 + (i + 0.5) * (ww / 5), wy - wh / 2 + 0.14, out(0.17)] }); }
    }
  if (!from) {
    piece(k, mix(color, '#3b3f4d', 0.6), w, 0.5, 0.08, x, 0.25, 0.03);
    const door = x + (w / 2 - 0.85) * (rnd() < 0.5 ? 1 : -1);
    const other = 2 * x - door;
    piece(k, trim, 1.25, 2.5, 0.08, door, 1.25, 0.03);
    piece(k, pickOne([C.cobalt, C.vert, C.tomate, '#5a3a5e', C.noir], rnd), 1, 2.2, 0.08, door, 1.1, 0.07);
    piece(dark, '#ffffff', 0.6, 0.4, 0.04, door, 1.85, 0.12);
    piece(k, C.jaune, 0.05, 0.16, 0.06, door + 0.34, 1.1, 0.13);
    const ww = w - 2.3;
    const wx = other + (door > x ? 0.45 : -0.45);
    piece(k, frame, Math.min(ww, 2.6) + 0.18, 1.98, 0.08, wx, 1.65, 0.03);
    piece(s.shop ? lit : rnd() < 0.5 ? lit : dark, '#ffffff', Math.min(ww, 2.6), 1.8, 0.05, wx, 1.65, 0.06);
    for (const d of [-0.25, 0.25]) piece(k, frame, 0.06, 1.8, 0.05, wx + d * Math.min(ww, 2.6), 1.65, 0.085);
    piece(k, trim, w, 0.16, 0.14, x, ground - 0.1, 0.05);
  }

  if (s.steps) {
    // Pignon à redents : des marches de briques coiffées de pierre.
    const n = Math.max(3, Math.round(w / 1.3));
    const step = 0.62;
    for (let i = 0; i < n; i++) {
      const half = (w / 2) * (1 - (i + 0.35) / (n + 0.2));
      q.block(x - half, top + i * step, face > 0 ? z - 0.45 : z, x + half, top + (i + 1) * step, face > 0 ? z : z + 0.45, color);
      for (const sgn of [-1, 1]) k.add(new BoxGeometry((w / 2) / (n + 0.2) + 0.12, 0.1, 0.6), trim, { p: [x + sgn * (half - (w / 4) / (n + 0.2)), top + (i + 1) * step + 0.04, z - face * 0.22] });
    }
    k.add(new CylinderGeometry(0.34, 0.34, 0.09, 20).rotateX(Math.PI / 2), trim, { p: [x, top + 0.75, out(0.02)] });
    k.add(new CylinderGeometry(0.25, 0.25, 0.1, 20).rotateX(Math.PI / 2), '#39405c', { p: [x, top + 0.75, out(0.03)] });
  } else {
    piece(k, trim, w + 0.1, 0.24, 0.42, x, top + 0.1, 0.12);
    piece(k, mix(trim, '#000000', 0.12), w, 0.1, 0.24, x, top - 0.08, 0.06);
  }
  // Toit d'ardoises
  const roofH = s.steps ? 2.2 : 1.6;
  const slate = pickOne(['#4b5263', '#5a4a4a', '#3f4757'], rnd);
  const ridge = (z0 + z1) / 2;
  if (s.steps) {
    q.quad([x - w / 2, top, z1], [0, 0, -depth], [w / 2, roofH, 0], slate).quad([x + w / 2, top, z0], [0, 0, depth], [-w / 2, roofH, 0], slate);
  } else {
    q.quad([x - w / 2, top, z1], [w, 0, 0], [0, roofH, ridge - z1], slate).quad([x + w / 2, top, z0], [-w, 0, 0], [0, roofH, ridge - z0], slate);
  }
  const cx = x + (rnd() - 0.5) * w * 0.5;
  q.block(cx - 0.3, top + roofH * 0.4, ridge - 0.25, cx + 0.3, top + roofH + 0.75, ridge + 0.25, mix(color, '#000000', 0.12));
  k.add(new CylinderGeometry(0.09, 0.11, 0.3, 8), '#b5533c', { p: [cx - 0.12, top + roofH + 0.9, ridge] }).add(new CylinderGeometry(0.09, 0.11, 0.3, 8), '#b5533c', { p: [cx + 0.14, top + roofH + 0.9, ridge] });
}

/** Rangée de maisons d'un bout à l'autre de la rue. */
export function row(from: number, to: number, z: number, face: 1 | -1, colors: string[], seed: string, skip?: [number, number]): HouseSpec[] {
  const rnd: Rnd = seeded(seed);
  const out: HouseSpec[] = [];
  let x = from;
  let i = 0;
  const shops = ['Boulangerie', 'Café du Coin', 'Coiffure Huguette', 'Pharmacie', 'Banque', 'Fleuriste', 'Chocolatier', 'Cordonnerie'];
  while (x < to) {
    let w = 4.4 + Math.floor(rnd() * 5) * 0.55;
    if (skip && x < skip[1] && x + w > skip[0]) {
      // On s'arrête pile contre notre magasin, et on reprend de l'autre côté.
      w = skip[0] - x;
      if (w < 2.6) { if (w > 0.05 && out.length) { const last = out[out.length - 1]; last.w += w; last.x += w / 2; } x = skip[1]; continue; }
    }
    out.push({ x: x + w / 2, z, w, floors: 2 + (rnd() < 0.3 ? 1 : 0), color: colors[i % colors.length], face, seed: `${seed}${i}`, steps: rnd() < 0.42, shop: rnd() < 0.55 ? shops[i % shops.length] : undefined });
    x += w;
    i++;
  }
  return out;
}
