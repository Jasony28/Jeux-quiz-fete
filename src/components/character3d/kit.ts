import {
  BoxGeometry, type BufferGeometry, CapsuleGeometry, Color, ConeGeometry, CylinderGeometry, Euler, ExtrudeGeometry, Float32BufferAttribute, LatheGeometry,
  Matrix4, Quaternion, Shape, SphereGeometry, TorusGeometry, Vector2, Vector3,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/** Position, rotation (radians) et échelle d'une pièce. */
export interface At { p?: [number, number, number]; r?: [number, number, number]; s?: number | [number, number, number] }
type Look = 'mat' | 'glow' | 'glass';

/**
 * Assemble des formes simples, puis les fusionne : tout un chapeau (ou un corps) = un seul objet à dessiner.
 * C'est ce qui permet d'animer 12 personnages sans faire ramer la TV.
 */
export class Kit {
  private parts: Record<Look, BufferGeometry[]> = { mat: [], glow: [], glass: [] };

  add(geo: BufferGeometry, color: string, at: At = {}, look: Look = 'mat') {
    const g = geo;
    // Toutes les pièces indexées : sommets partagés, donc deux à trois fois moins de travail pour la carte graphique.
    if (!g.index) g.setIndex(Array.from({ length: g.getAttribute('position').count }, (_, i) => i));
    g.clearGroups();
    const s = at.s ?? 1;
    g.applyMatrix4(new Matrix4().compose(
      new Vector3(...(at.p ?? [0, 0, 0])), new Quaternion().setFromEuler(new Euler(...(at.r ?? [0, 0, 0]))),
      typeof s === 'number' ? new Vector3(s, s, s) : new Vector3(...s),
    ));
    const c = new Color(color);
    const n = g.getAttribute('position').count;
    const colors = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) c.toArray(colors, i * 3);
    g.setAttribute('color', new Float32BufferAttribute(colors, 3));
    g.deleteAttribute('uv');
    this.parts[look].push(g);
    return this;
  }
  ball(color: string, r: number, at?: At, look?: Look) { return this.add(new SphereGeometry(r, r > 0.4 ? 26 : r > 0.15 ? 12 : 8, r > 0.4 ? 18 : r > 0.15 ? 9 : 6), color, at, look); }
  cyl(color: string, top: number, bottom: number, h: number, at?: At, look?: Look) { return this.add(new CylinderGeometry(top, bottom, h, 26), color, at, look); }
  cone(color: string, r: number, h: number, at?: At, look?: Look) { return this.add(new ConeGeometry(r, h, 18), color, at, look); }
  box(color: string, w: number, h: number, d: number, at?: At, look?: Look) { return this.add(new BoxGeometry(w, h, d), color, at, look); }
  pill(color: string, r: number, len: number, at?: At, look?: Look) { return this.add(new CapsuleGeometry(r, len, 5, 14), color, at, look); }
  /** Anneau à plat (autour du corps ou du crâne) ; `arc` en radians. */
  ring(color: string, r: number, tube: number, at: At = {}, arc = Math.PI * 2, look?: Look) {
    const g = new TorusGeometry(r, tube, 7, 26, arc);
    g.rotateX(Math.PI / 2);
    return this.add(g, color, at, look);
  }
  /** Arceau vertical, face à nous (serre-tête, casque audio). */
  hoop(color: string, r: number, tube: number, at: At = {}, arc = Math.PI, look?: Look) { return this.add(new TorusGeometry(r, tube, 7, 26, arc), color, at, look); }
  /** Forme tournée, comme au tour de potier : liste de [rayon, hauteur]. */
  lathe(color: string, pts: [number, number][], at?: At) { return this.add(new LatheGeometry(pts.map(([x, y]) => new Vector2(x, y)), 30), color, at); }
  /** Demi-boule posée sur le crâne. */
  dome(color: string, r: number, at?: At) { return this.add(new SphereGeometry(r, 28, 14, 0, Math.PI * 2, 0, Math.PI / 2), color, at); }
  star(color: string, r: number, at?: At, look?: Look) {
    const shape = new Shape(Array.from({ length: 10 }, (_, i) => {
      const a = (Math.PI * i) / 5 + Math.PI / 2;
      const k = i % 2 ? r * 0.45 : r;
      return new Vector2(Math.cos(a) * k, Math.sin(a) * k);
    }));
    const g = new ExtrudeGeometry(shape, { depth: r * 0.35, bevelEnabled: false });
    g.translate(0, 0, -r * 0.17);
    return this.add(g, color, at, look);
  }
  /** Petites boules réparties sur un cercle horizontal. */
  beads(colors: string[], n: number, radius: number, r: number, at: At = {}, look?: Look, wave = 0) {
    const [x, y, z] = at.p ?? [0, 0, 0];
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      this.ball(colors[i % colors.length], r, { p: [x + Math.sin(a) * radius, y + Math.sin(a * 3) * wave, z + Math.cos(a) * radius] }, look);
    }
    return this;
  }
  build(): Partial<Record<Look, BufferGeometry>> {
    const out: Partial<Record<Look, BufferGeometry>> = {};
    for (const look of ['mat', 'glow', 'glass'] as const) {
      const list = this.parts[look];
      if (!list.length) continue;
      out[look] = mergeGeometries(list)!;
      list.forEach((g) => g.dispose());
    }
    return out;
  }
}
