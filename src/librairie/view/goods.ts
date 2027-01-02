/** Les produits en 3D : une forme par type d'emballage, une image par produit, et des copies par centaines. */
import {
  BoxGeometry, type BufferGeometry, Color, CylinderGeometry, Float32BufferAttribute, Group, InstancedMesh, LatheGeometry, Matrix4, Mesh, MeshLambertMaterial, PlaneGeometry, Quaternion,
  SphereGeometry, TorusGeometry, Vector2, Vector3, Euler,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Headline } from '../data/calendar';
import { isPaper, type Product, SHAPES, type Shape, product } from '../data/products';
import { type SlotGeo, type Spot, layout, slotsOf, toWorld } from '../sim/space';
import type { Furniture } from '../sim/types';
import { FRONT, wrapper } from './art';
import { paint } from './tools';

/* ---- Formes ------------------------------------------------------------- */

const EDGE_U = FRONT + (1 - FRONT) * 0.3;
const WHITE_U = FRONT + (1 - FRONT) * 0.82;

/** Prépare une pièce : couleur par sommet et position dans l'image. */
function part(g: BufferGeometry, uv: (x: number, y: number, z: number, u: number, v: number, i: number) => [number, number], color = '#ffffff'): BufferGeometry {
  const pos = g.getAttribute('position');
  const old = g.getAttribute('uv');
  const c = new Color(color);
  const uvs = new Float32Array(pos.count * 2);
  const colors = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    uvs.set(uv(pos.getX(i), pos.getY(i), pos.getZ(i), old?.getX(i) ?? 0, old?.getY(i) ?? 0, i), i * 2);
    c.toArray(colors, i * 3);
  }
  g.setAttribute('uv', new Float32BufferAttribute(uvs, 2));
  g.setAttribute('color', new Float32BufferAttribute(colors, 3));
  g.clearGroups();
  return g;
}
const painted = (g: BufferGeometry, color: string) => part(g, () => [WHITE_U, 0.5], color);
const merge = (...list: BufferGeometry[]) => mergeGeometries(list)!;

/** Boîte posée sur sa base : image devant et derrière, tranche ailleurs. */
const boxed = (w: number, h: number, d: number, [u0, v0, u1, v1] = [0, 0, 1, 1]) =>
  part(new BoxGeometry(w, h, d).translate(0, h / 2, 0), (_x, _y, _z, u, v, i) => (i >= 16 ? [(u0 + (u1 - u0) * u) * FRONT, v0 + (v1 - v0) * v] : [EDGE_U, 0.5]));

/** Forme tournée, en deux moitiés : l'image fait deux fois le tour. */
function turned(points: [number, number][], h: number, segments = 8): BufferGeometry {
  const pts = points.map(([x, y]) => new Vector2(x, y));
  return merge(...[-0.5, 0.5].map((k) => part(new LatheGeometry(pts, segments, k * Math.PI, Math.PI), (_x, y, _z, u) => [Math.min(0.999, Math.max(0.001, u)) * FRONT, y / h])));
}

function pillow(w: number, h: number, d: number): BufferGeometry {
  const side = (s: 1 | -1) => {
    const g = new PlaneGeometry(w, h, 5, 6);
    const p = g.getAttribute('position');
    for (let i = 0; i < p.count; i++) {
      const [kx, ky] = [Math.abs((2 * p.getX(i)) / w), Math.abs((2 * p.getY(i)) / h)];
      p.setZ(i, (d / 2) * (1 - kx ** 3) * (1 - ky ** 4) + 0.002);
    }
    if (s < 0) g.rotateY(Math.PI);
    g.translate(0, h / 2, 0);
    g.computeVertexNormals();
    return part(g, (_x, _y, _z, u, v) => [u * FRONT, v]);
  };
  return merge(side(1), side(-1));
}

const SHAPE_MAKERS: Partial<Record<Shape, (w: number, h: number, d: number) => BufferGeometry>> = {
  sachet: pillow,
  canette: (w, h) => turned([[0.001, 0.004], [w * 0.36, 0], [w / 2, 0.01], [w / 2, h - 0.016], [w * 0.39, h - 0.003], [w * 0.37, h], [w * 0.34, h - 0.005], [0.001, h - 0.005]], h),
  bouteille: (w, h) => merge(
    turned([[0.001, 0], [w * 0.44, 0], [w / 2, 0.01], [w / 2, h * 0.62], [w * 0.4, h * 0.74], [w * 0.19, h * 0.86], [w * 0.19, h * 0.93]], h),
    painted(new CylinderGeometry(w * 0.21, w * 0.21, h * 0.08, 12).translate(0, h * 0.96, 0), '#f4f4f4'),
  ),
  mug: (w, h) => {
    const r = w * 0.4;
    return merge(
      turned([[0.001, 0], [r, 0], [r, h], [r * 0.86, h], [r * 0.86, h * 0.1], [0.001, h * 0.1]], h, 9),
      painted(new TorusGeometry(h * 0.27, h * 0.075, 6, 12, Math.PI).rotateZ(-Math.PI / 2).translate(r, h * 0.5, 0), '#ffffff'),
    );
  },
  globe: (w, h) => merge(
    part(new SphereGeometry(w * 0.46, 18, 12).rotateY(-Math.PI / 2).translate(0, h * 0.6, 0), (_x, _y, _z, u, v) => [(u * 2 - Math.floor(u * 1.999)) * FRONT, v]),
    painted(new CylinderGeometry(w * 0.4, w * 0.47, h * 0.24, 16).translate(0, h * 0.12, 0), '#8a5a33'),
  ),
  blister: (w, h, d) => merge(boxed(w, h, 0.004).translate(0, 0, -d / 2 + 0.002), boxed(w * 0.72, h * 0.46, d * 0.8, [0.14, 0.1, 0.86, 0.56]).translate(0, h * 0.1, 0)),
  mallette: (w, h, d) => merge(
    boxed(w, h * 0.88, d),
    painted(new TorusGeometry(w * 0.16, 0.011, 6, 12, Math.PI).translate(0, h * 0.87, 0), '#3b2414'),
  ),
  parapluie: (w, h) => merge(
    turned([[0.004, 0], [0.006, h * 0.05], [w * 0.42, h * 0.2], [w * 0.4, h * 0.66], [w * 0.16, h * 0.76], [0.008, h * 0.78]], h, 6),
    painted(new CylinderGeometry(0.007, 0.007, h * 0.14, 6).translate(0, h * 0.84, 0), '#3b2414'),
    painted(new TorusGeometry(0.018, 0.007, 6, 10, Math.PI).translate(0.018, h * 0.91, 0), '#3b2414'),
  ),
  drapeau: (w, h) => merge(
    painted(new CylinderGeometry(0.003, 0.003, h, 6).translate(-w * 0.4, h / 2, 0), '#e0b27a'),
    ...([1, -1] as const).map((s) => {
      const g = new PlaneGeometry(w * 0.85, h * 0.42, 6, 1);
      const p = g.getAttribute('position');
      for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin((p.getX(i) / w) * 7) * 0.006);
      if (s < 0) { const index = g.getIndex()!; for (let i = 0; i < index.count; i += 3) { const a = index.getX(i); index.setX(i, index.getX(i + 1)); index.setX(i + 1, a); } }
      g.translate(w * 0.025, h * 0.76, 0);
      g.computeVertexNormals();
      return part(g, (_x, _y, _z, u, v) => [u * FRONT, v]);
    }),
  ),
  gobelet: (w, h) => merge(
    turned([[0.001, 0], [w * 0.36, 0], [w * 0.47, h * 0.88], [w * 0.47, h * 0.9]], h, 9),
    painted(new CylinderGeometry(w * 0.4, w * 0.5, h * 0.1, 14).translate(0, h * 0.94, 0), '#fffaf0'),
  ),
  cornet: (w, h) => turned([[0.003, 0], [w * 0.37, h * 0.58], [w * 0.5, h * 0.61], [w * 0.5, h * 0.7], [w * 0.4, h * 0.85], [w * 0.22, h * 0.96], [0.001, h]], h, 9),
  // Une miche : l'image est projetée de face.
  pain: (w, h, d) => part(new SphereGeometry(1, 14, 9).scale(w / 2, h / 2, d / 2).translate(0, h / 2, 0), (x, y) => [(x / w + 0.5) * FRONT, y / h]),
  bouquet: (w, h) => {
    const paper = turned([[w * 0.11, 0], [w * 0.17, h * 0.2], [w * 0.36, h * 0.56], [w * 0.5, h * 0.7], [w * 0.44, h * 0.68], [0.001, h * 0.6]], h, 9);
    // Pastilles de couleur tout en bas de l'image : trois teintes de pétales, le cœur et la feuille.
    const dab = (g: BufferGeometry, k: number) => part(g, () => [((k + 0.5) / 5) * FRONT, 0.025]);
    const heads = [[0, 0.94, 0], ...[0, 1, 2, 3, 4].map((i) => [0.25, 0.87, (i / 5) * Math.PI * 2]), ...[0, 1, 2, 3, 4, 5, 6, 7].map((i) => [0.41, 0.77, ((i + 0.5) / 8) * Math.PI * 2])];
    const flowers = heads.flatMap(([r, y, a], i) => {
      const [x, z] = [Math.sin(a) * r, Math.cos(a) * r];
      const out = new Vector3(x, r ? 0.34 : 1, z).normalize();
      const size = w * (0.13 + (i % 3) * 0.012);
      return [dab(new SphereGeometry(size, 7, 4).scale(1, 0.86, 1).translate(x * w, y * h, z * w), i % 3), dab(new SphereGeometry(size * 0.42, 5, 3).translate(x * w + out.x * size * 0.72, y * h + out.y * size * 0.72, z * w + out.z * size * 0.72), 3)];
    });
    const leaves = [0, 1, 2, 3, 4].map((i) => { const a = (i / 5) * Math.PI * 2 + 0.3; return dab(new SphereGeometry(w * 0.16, 5, 3).scale(0.5, 0.16, 1).rotateX(-0.5).translate(0, h * 0.72, w * 0.45).rotateY(a), 4); });
    return merge(paper, ...flowers, ...leaves);
  },
  peluche: (w, h, d) => {
    const ball = (r: number, x: number, y: number, z: number, color: string, s: [number, number, number] = [1, 1, 1]) => painted(new SphereGeometry(r, 12, 9).scale(...s).translate(x, y, z), color);
    const [fur, dark] = ['#c49a6c', '#6b4526'];
    return merge(
      ball(w * 0.36, 0, h * 0.3, 0, fur, [1, 1.05, 0.85]), ball(w * 0.34, 0, h * 0.7, d * 0.08, fur), ball(w * 0.17, 0, h * 0.64, d * 0.32, '#f0dcc0'), ball(w * 0.05, 0, h * 0.68, d * 0.47, '#1a1d33'),
      ball(w * 0.12, w * 0.33, h * 0.72, 0, dark, [0.7, 1.6, 0.8]), ball(w * 0.12, -w * 0.33, h * 0.72, 0, dark, [0.7, 1.6, 0.8]),
      ball(w * 0.04, w * 0.12, h * 0.77, d * 0.33, '#1a1d33'), ball(w * 0.04, -w * 0.12, h * 0.77, d * 0.33, '#1a1d33'),
      ball(w * 0.13, w * 0.2, h * 0.1, d * 0.24, dark), ball(w * 0.13, -w * 0.2, h * 0.1, d * 0.24, dark),
    );
  },
};

const geometries = new Map<Shape, BufferGeometry>();
export function shapeOf(shape: Shape): BufferGeometry {
  let g = geometries.get(shape);
  if (!g) geometries.set(shape, (g = (SHAPE_MAKERS[shape] ?? boxed)(...SHAPES[shape])));
  return g;
}

/* ---- Images ------------------------------------------------------------- */

export type News = (p: Product) => Headline | null;
const materials = new Map<string, MeshLambertMaterial>();
let news: News = () => null;
let newsKey = '';

/** Journaux du jour : on réimprime les unes quand la date change. */
export function printNews(key: string, make: News) {
  if (key === newsKey) return;
  newsKey = key;
  news = make;
  for (const [id, m] of materials) if (isPaper(product(id))) { m.map?.dispose(); m.map = coverOf(product(id)); }
}
function coverOf(p: Product) {
  const { width, height, draw } = wrapper(p, news(p));
  return paint(width, height, draw);
}
export function materialOf(id: string): MeshLambertMaterial {
  let m = materials.get(id);
  if (!m) materials.set(id, (m = new MeshLambertMaterial({ map: coverOf(product(id)), vertexColors: true, fog: false })));
  return m;
}
export function itemMesh(id: string): Mesh {
  return new Mesh(shapeOf(product(id).shape), materialOf(id));
}

/* ---- Placement ---------------------------------------------------------- */

const UP = new Vector3(0, 1, 0);
const one = new Vector3(1, 1, 1);
const pos = new Vector3();
const quat = new Quaternion();
const lean = new Quaternion();
const euler = new Euler();
/** Petit désordre naturel, toujours le même pour un exemplaire donné. */
const wobble = (i: number) => (((i * 7919 + 13) % 17) / 17 - 0.5) * 0.07;

/** Position d'un exemplaire sur sa planche. */
export function itemMatrix(f: Pick<Furniture, 'x' | 'z' | 'r'>, g: SlotGeo, spot: Spot, i: number, out: Matrix4): Matrix4 {
  const angle = ((f.r + g.side) * Math.PI) / 2;
  const [bx, bz] = toWorld(f, g.x, g.z);
  const [s, c] = [Math.sin(angle), Math.cos(angle)];
  pos.set(bx + spot.x * c + spot.z * s, g.y + spot.y, bz - spot.x * s + spot.z * c);
  quat.setFromAxisAngle(UP, angle + (g.tilt ? 0 : wobble(i)));
  if (g.tilt) quat.multiply(lean.setFromEuler(euler.set(-g.tilt, 0, 0)));
  return out.compose(pos, quat, one);
}

/** Tous les articles en rayon. Une seule passe de dessin par produit, quelle que soit la quantité. */
export class Goods {
  readonly group = new Group();
  private readonly meshes = new Map<string, InstancedMesh>();
  private signature = '';
  private readonly m = new Matrix4();

  sync(furniture: Record<string, Furniture>) {
    let signature = '';
    for (const f of Object.values(furniture)) if (f.s.length) { signature += `${f.x},${f.z},${f.r}`; for (const x of f.s) signature += x.n ? `;${x.p}${x.n}` : ';'; }
    if (signature === this.signature) return;
    this.signature = signature;
    const counts = new Map<string, number>();
    for (const f of Object.values(furniture)) for (const x of f.s) if (x.p && x.n) counts.set(x.p, (counts.get(x.p) ?? 0) + x.n);
    for (const [id, mesh] of this.meshes) if (!counts.has(id)) mesh.count = 0;
    const at = new Map<string, number>();
    for (const [id, n] of counts) { this.room(id, n).count = n; at.set(id, 0); }
    for (const f of Object.values(furniture)) {
      if (!f.s.length) continue;
      const geo = slotsOf(f.t);
      f.s.forEach((slot, i) => {
        if (!slot.p || !slot.n) return;
        const mesh = this.meshes.get(slot.p)!;
        const spots = layout(slot.p, f.t, i);
        for (let k = 0; k < slot.n; k++) {
          const index = at.get(slot.p)!;
          at.set(slot.p, index + 1);
          mesh.setMatrixAt(index, itemMatrix(f, geo[i], spots[Math.min(k, spots.length - 1)], k, this.m));
        }
        mesh.instanceMatrix.needsUpdate = true;
      });
    }
  }

  /** Un objet par produit, agrandi au besoin. */
  private room(id: string, n: number): InstancedMesh {
    const old = this.meshes.get(id);
    if (old && old.instanceMatrix.count >= n) return old;
    if (old) { this.group.remove(old); old.dispose(); }
    const mesh = new InstancedMesh(shapeOf(product(id).shape), materialOf(id), Math.max(16, Math.ceil(n * 1.6)));
    mesh.frustumCulled = false;
    this.meshes.set(id, mesh);
    this.group.add(mesh);
    return mesh;
  }

  dispose() { for (const m of this.meshes.values()) m.dispose(); }
}
