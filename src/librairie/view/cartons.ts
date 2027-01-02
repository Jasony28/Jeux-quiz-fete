/** Cartons, paquets de journaux et colis : au sol, dans les rayonnages et dans les bras. */
import { BoxGeometry, type BufferGeometry, Group, InstancedMesh, Matrix4, Mesh, MeshLambertMaterial, PlaneGeometry, Quaternion, Vector3 } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Kit } from '../../components/character3d/kit';
import { SHAPES, isPaper, product } from '../data/products';
import { BOX, shelfSpot } from '../sim/space';
import type { Box, Furniture, GameState, Parcel } from '../sim/types';
import { coverOnly } from './art';
import { materialOf, shapeOf } from './goods';
import { C, fit, mix, paint, rounded, shade, solid } from './tools';

const { w: W, h: H, d: D } = BOX;
const T = 0.012;

/** Carton fermé : couvercle scotché. */
function closedBox(): BufferGeometry {
  return new Kit().add(new BoxGeometry(W - 0.01, H - 0.006, D - 0.01), C.carton, { p: [0, H / 2 - 0.003, 0] })
    .add(new BoxGeometry(0.06, 0.002, D - 0.008), '#e6cf9f', { p: [0, H - 0.0045, 0] }).add(new BoxGeometry(0.06, 0.09, D - 0.006), '#e6cf9f', { p: [0, H - 0.05, 0] })
    .add(new BoxGeometry(W - 0.008, 0.004, 0.004), C.kraft, { p: [0, H - 0.004, 0] }).build().mat!;
}
/** Carton entamé : rabats ouverts et fond sombre. */
function openBox(): BufferGeometry {
  const k = new Kit();
  for (const s of [-1, 1]) {
    k.add(new BoxGeometry(W - 0.01, H - 0.01, T), C.carton, { p: [0, H / 2 - 0.005, s * (D / 2 - T)] }).add(new BoxGeometry(T, H - 0.01, D - 0.02), C.carton, { p: [s * (W / 2 - T), H / 2 - 0.005, 0] });
    k.add(new BoxGeometry(W - 0.02, 0.008, D * 0.42).translate(0, 0, s * D * 0.21), '#d5a86f', { p: [0, H - 0.01, s * (D / 2 - T)], r: [s * 0.75, 0, 0] });
    k.add(new BoxGeometry(W * 0.34, 0.008, D - 0.03).translate(s * W * 0.17, 0, 0), '#d5a86f', { p: [s * (W / 2 - T), H - 0.01, 0], r: [0, 0, -s * 0.85] });
  }
  k.add(new BoxGeometry(W - 0.03, 0.01, D - 0.03), mix(C.carton, '#000000', 0.45), { p: [0, 0.01, 0] });
  return k.build().mat!;
}
/** Colis : papier kraft et ficelle. */
function parcelBox(): BufferGeometry {
  const [w, h, d] = PARCEL;
  return new Kit().add(new BoxGeometry(w, h, d), '#d4a66a', { p: [0, h / 2, 0] }).add(new BoxGeometry(0.014, h + 0.004, d + 0.004), C.tomate, { p: [-w * 0.3, h / 2, 0] }).add(new BoxGeometry(w + 0.004, h + 0.004, 0.014), C.tomate, { p: [0, h / 2, -d * 0.22] }).build().mat!;
}
export const PARCEL = [0.36, 0.26, 0.3] as const;

const straps = () => {
  const [w, , d] = [SHAPES.journal[1], 0, SHAPES.journal[0]];
  return new Kit().add(new BoxGeometry(w + 0.008, 1.02, 0.018), C.tomate, { p: [0, 0.5, 0.05] }).add(new BoxGeometry(0.018, 1.02, d + 0.008), C.tomate, { p: [0.08, 0.5, 0] }).build().mat!;
};

/** Étiquette d'un produit, devant et dessus. */
const labels = new Map<string, MeshLambertMaterial>();
function labelOf(p: string): MeshLambertMaterial {
  let m = labels.get(p);
  if (!m) {
    const it = product(p);
    m = new MeshLambertMaterial({ map: paint(320, 176, (g, w, h) => {
      rounded(g, 3, 3, w - 6, h - 6, 10, C.papier, C.encre, 5);
      const [sw, sh] = SHAPES[it.shape];
      const ph = h - 36;
      const pw = Math.min(118, (ph * sw) / sh);
      g.save();
      g.translate(18 + (118 - pw) / 2, 18);
      g.beginPath();
      g.rect(0, 0, pw, ph);
      g.clip();
      coverOnly(g, pw, ph, it, null);
      g.restore();
      fit(g, it.name, 148, 14, w - 164, h * 0.58, { lines: 3, max: 44 });
      g.fillStyle = it.art[0] === '#ffffff' || it.art[0] === '#fffaf0' ? C.jaune : it.art[0];
      g.fillRect(148, h - 46, w - 166, 10);
      fit(g, `× ${it.box}`, 148, h - 36, w - 166, 24, { lines: 1, align: 'left' });
    }), transparent: true, fog: false });
    labels.set(p, m);
  }
  return m;
}
function labelGeometry(): BufferGeometry {
  const front = (s: 1 | -1) => new PlaneGeometry(0.33, 0.1815).rotateY(s > 0 ? 0 : Math.PI).translate(0, H * 0.46, s * (D / 2 + 0.001));
  return mergeGeometries([front(1), front(-1), new PlaneGeometry(0.3, 0.165).rotateX(-Math.PI / 2).translate(0, H + 0.002, 0.07)])!;
}

const parcelLabels = new Map<number, MeshLambertMaterial>();
function numberOf(n: number): MeshLambertMaterial {
  let m = parcelLabels.get(n);
  if (!m) parcelLabels.set(n, (m = new MeshLambertMaterial({ map: paint(256, 160, (g, w, h) => { rounded(g, 4, 4, w - 8, h - 8, 14, '#ffffff', C.encre, 7); fit(g, `n° ${n}`, 20, 20, w - 40, h - 40, { lines: 1 }); }), transparent: true, fog: false })));
  return m;
}

/** Formes construites une seule fois. */
const shared: Partial<Record<'closed' | 'open' | 'parcel' | 'straps' | 'label' | 'number' | 'pile', BufferGeometry>> = {};
const geo = (k: keyof typeof shared, make: () => BufferGeometry) => (shared[k] ??= make());
const bundleHeight = (n: number) => Math.max(0.02, n * SHAPES.journal[2]);
/** Un paquet de journaux : la pile est à l'horizontale, la une vers le haut. */
const pileGeometry = () => geo('pile', () => shapeOf('journal').clone().translate(0, -SHAPES.journal[1] / 2, SHAPES.journal[2] / 2).rotateX(-Math.PI / 2).rotateY(Math.PI / 2).scale(1, 1 / SHAPES.journal[2], 1));

/** Un carton ou un paquet seul, pour les bras d'un joueur. `c` : cartons du même article portés ensemble. */
export function boxMesh(p: string, n: number, c = 1): Group {
  const g = new Group();
  const it = product(p);
  if (c > 1) {
    // Les pleins en dessous, l'entamé au-dessus. Un paquet de journaux vide ne laisse rien.
    let left = n;
    let y = 0;
    for (let i = 0; i < c; i++) {
      const k = Math.min(it.box, left);
      if (!k && i && isPaper(it)) break;
      const one = boxMesh(p, k);
      one.position.y = y;
      one.rotation.y = (i % 2) * 0.07;
      g.add(one);
      y += isPaper(it) ? bundleHeight(k) : H;
      left -= k;
    }
    // Ce qui dépasse d'un carton (ou d'un paquet) seul.
    g.userData.lift = y - (isPaper(it) ? bundleHeight(it.box) : H);
    return g;
  }
  if (isPaper(it)) {
    const h = bundleHeight(n);
    const pile = new Mesh(pileGeometry(), materialOf(p));
    pile.scale.y = h;
    g.add(pile);
    if (n >= it.box) { const s = new Mesh(geo('straps', straps), solid); s.scale.y = h; g.add(s); }
    return g;
  }
  g.add(new Mesh(n >= it.box ? geo('closed', closedBox) : geo('open', openBox), solid));
  if (n) g.add(new Mesh(geo('label', labelGeometry), labelOf(p)));
  return g;
}
export function parcelMesh(n: number): Group {
  const g = new Group();
  g.add(new Mesh(geo('parcel', parcelBox), solid));
  g.add(new Mesh(geo('number', numberGeometry), numberOf(n)));
  return g;
}
/** Numéro du colis, devant et dessus. */
function numberGeometry(): BufferGeometry {
  const [w, h, d] = PARCEL;
  return mergeGeometries([new PlaneGeometry(0.2, 0.125).translate(w * 0.06, h * 0.5, d / 2 + 0.004), new PlaneGeometry(0.2, 0.125).rotateX(-Math.PI / 2).translate(w * 0.08, h + 0.004, d * 0.12)])!;
}

const UP = new Vector3(0, 1, 0);
const q = new Quaternion();
const v = new Vector3();
const s1 = new Vector3();
const m = new Matrix4();

/** Position d'un carton posé quelque part ; `null` s'il est porté. */
export function boxPose(b: Box, furniture: Record<string, Furniture>): [x: number, y: number, z: number, r: number] | null {
  if (b.at.k === 'sol') return [b.at.x, b.at.y, b.at.z, b.at.r];
  if (b.at.k === 'main') return null;
  const f = furniture[b.at.f];
  if (!f) return null;
  const [x, y, z] = shelfSpot(f, b.at.i);
  return [x, y, z, (f.r * Math.PI) / 2];
}
export function parcelPose(p: Parcel, furniture: Record<string, Furniture>): [number, number, number, number] | null {
  if (p.at.k === 'main') return null;
  const f = furniture[p.at.f];
  if (!f) return null;
  const [x, y, z] = shelfSpot(f, p.at.i);
  return [x, y, z, (f.r * Math.PI) / 2];
}

/** Réserve d'instances qui grandit toute seule. */
class Pool {
  mesh: InstancedMesh | null = null;
  private n = 0;
  private readonly parent: Group;
  private readonly geometry: () => BufferGeometry;
  private readonly material: () => MeshLambertMaterial;
  constructor(parent: Group, geometry: () => BufferGeometry, material: () => MeshLambertMaterial) { this.parent = parent; this.geometry = geometry; this.material = material; }
  reset() { this.n = 0; }
  push(matrix: Matrix4) {
    if (!this.mesh || this.n >= this.mesh.instanceMatrix.count) {
      const next = new InstancedMesh(this.geometry(), this.material(), Math.max(8, this.n * 2));
      next.frustumCulled = false;
      for (let i = 0; i < this.n; i++) { this.mesh!.getMatrixAt(i, m2); next.setMatrixAt(i, m2); }
      if (this.mesh) { this.parent.remove(this.mesh); this.mesh.dispose(); }
      this.parent.add(next);
      this.mesh = next;
    }
    this.mesh.setMatrixAt(this.n++, matrix);
  }
  flush() { if (this.mesh) { this.mesh.count = this.n; this.mesh.instanceMatrix.needsUpdate = true; } }
  dispose() { this.mesh?.dispose(); }
}
const m2 = new Matrix4();

export class Cartons {
  readonly group = new Group();
  private readonly closed = new Pool(this.group, () => geo('closed', closedBox), () => solid);
  private readonly open = new Pool(this.group, () => geo('open', openBox), () => solid);
  private readonly parcels = new Pool(this.group, () => geo('parcel', parcelBox), () => solid);
  private readonly strap = new Pool(this.group, () => geo('straps', straps), () => solid);
  private readonly shadow: InstancedMesh;
  private readonly byKey = new Map<string, Pool>();
  private signature = '';

  constructor() {
    this.shadow = new InstancedMesh(new PlaneGeometry(W + 0.07, D + 0.07).rotateX(-Math.PI / 2), shade, 160);
    this.shadow.frustumCulled = false;
    this.shadow.renderOrder = 1;
    this.shadow.count = 0;
    this.group.add(this.shadow);
  }

  private pool(key: string, geometry: () => BufferGeometry, material: () => MeshLambertMaterial) {
    let p = this.byKey.get(key);
    if (!p) this.byKey.set(key, (p = new Pool(this.group, geometry, material)));
    return p;
  }

  sync(s: GameState) {
    let sig = '';
    for (const b of Object.values(s.boxes)) sig += b.at.k === 'sol' ? `${b.p}${b.n}@${b.at.x},${b.at.y},${b.at.z},${b.at.r};` : b.at.k === 'rack' ? `${b.p}${b.n}#${b.at.f}${b.at.i};` : '';
    for (const p of Object.values(s.parcels)) if (p.at.k === 'etagere') sig += `p${p.n}#${p.at.f}${p.at.i};`;
    for (const f of Object.values(s.furniture)) if (f.t === 'rack' || f.t === 'colis') sig += `${f.id}${f.x},${f.z},${f.r};`;
    if (sig === this.signature) return;
    this.signature = sig;
    const all = [this.closed, this.open, this.parcels, this.strap, ...this.byKey.values()];
    all.forEach((p) => p.reset());
    let shadows = 0;
    for (const b of Object.values(s.boxes)) {
      const at = boxPose(b, s.furniture);
      if (!at) continue;
      const it = product(b.p);
      q.setFromAxisAngle(UP, at[3]);
      v.set(at[0], at[1], at[2]);
      if (isPaper(it)) {
        m.compose(v, q, s1.set(1, bundleHeight(b.n), 1));
        if (b.n) this.pool(`pile:${b.p}`, pileGeometry, () => materialOf(b.p)).push(m);
        if (b.n >= it.box || !b.n) this.strap.push(m);
      } else {
        m.compose(v, q, s1.set(1, 1, 1));
        (b.n >= it.box ? this.closed : this.open).push(m);
        if (b.n) this.pool(`label:${b.p}`, () => geo('label', labelGeometry), () => labelOf(b.p)).push(m);
      }
      if (b.at.k === 'sol' && b.at.y < 0.01 && shadows < 160) { v.y = 0.006; this.shadow.setMatrixAt(shadows++, m.compose(v, q, s1.set(1, 1, 1))); }
    }
    for (const p of Object.values(s.parcels)) {
      const at = parcelPose(p, s.furniture);
      if (!at) continue;
      m.compose(v.set(at[0], at[1], at[2]), q.setFromAxisAngle(UP, at[3]), s1.set(1, 1, 1));
      this.parcels.push(m);
      this.pool(`colis:${p.n}`, () => geo('number', numberGeometry), () => numberOf(p.n)).push(m);
    }
    this.shadow.count = shadows;
    this.shadow.instanceMatrix.needsUpdate = true;
    for (const p of [this.closed, this.open, this.parcels, this.strap, ...this.byKey.values()]) p.flush();
  }

  dispose() { for (const p of [this.closed, this.open, this.parcels, this.strap, ...this.byKey.values()]) p.dispose(); this.shadow.dispose(); }
}
