/** La place d'en face : du terrain vague à la plus belle place du pays. Tout est refait quand un projet avance. */
import {
  BoxGeometry, type BufferGeometry, CircleGeometry, CylinderGeometry, Float32BufferAttribute, Group, type Material, Matrix4, Mesh, MeshLambertMaterial, PlaneGeometry, Points, BufferGeometry as Geometry,
  RingGeometry, ShaderMaterial, SphereGeometry, type Texture, TorusGeometry,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Kit } from '../../components/character3d/kit';
import type { City } from '../data/cities';
import { PROJECTS, type ProjectId } from '../data/square';
import { pickOne, seeded } from '../sim/rng';
import { BENCHES, CROSSING, SPOTS, SQUARE, TREES } from '../sim/square';
import { ROAD_END } from '../sim/space';
import { Quads, brick, cobble, house, paving, row } from './masonry';
import { ghostAd, mural } from './mural';
import { windowDark, windowLit } from './shop';
import { C, type Draw, emoji, fit, glass, glow, mix, outdoor, outdoorMap, paint, rounded, street } from './tools';

type Look = 'mat' | 'glow' | 'glass';
export interface SquareView {
  group: Group;
  update: (o: { time: number; snow: boolean }) => void;
  dispose: () => void;
}
/** Hauteur du plancher du kiosque, pour y poser les musiciens. */
export const STAGE = 0.56;
/** Balancement des balançoires, partagé avec les enfants assis dessus. */
export const swingAngle = (i: number, t: number) => Math.sin(t * 2.1 + i * 1.7) * 0.46;
/** Les deux balançoires : axe, et longueur des chaînes. */
export const SWINGS = { x: SPOTS.jeux.x - 1.3, z: SPOTS.jeux.z + 1, y: 2.05, len: 1.5, gap: 0.95 };

const WOOD = ['#b98a58', '#a97a4a', '#c69a68', '#8f6a44', '#b3825a'];
const STONE = '#d9d0bd';

/** Assemble des morceaux placés et tournés, puis les fusionne : toute la place en trois objets. */
class Yard {
  private readonly parts: Record<Look, BufferGeometry[]> = { mat: [], glow: [], glass: [] };
  put(k: Kit, x = 0, z = 0, a = 0, y = 0) {
    const m = new Matrix4().makeRotationY(a).setPosition(x, y, z);
    for (const [look, g] of Object.entries(k.build())) this.parts[look as Look].push(g.applyMatrix4(m));
    return this;
  }
  build(add: (g: BufferGeometry, look: Look) => void) {
    for (const look of ['mat', 'glow', 'glass'] as const) { const list = this.parts[look]; if (list.length) { add(mergeGeometries(list)!, look); list.forEach((g) => g.dispose()); } }
  }
}

/* ---- Mobilier ------------------------------------------------------------ */

const bench = () => {
  const k = new Kit();
  for (let i = 0; i < 3; i++) k.add(new BoxGeometry(1.7, 0.045, 0.12), C.bois, { p: [0, 0.46, 0.05 + i * 0.15] }).add(new BoxGeometry(1.7, 0.11, 0.035), C.bois, { p: [0, 0.62 + i * 0.14, -0.05 - i * 0.025], r: [-0.16, 0, 0] });
  for (const s of [-1, 1]) k.add(new BoxGeometry(0.06, 0.46, 0.44), '#2c4a44', { p: [s * 0.7, 0.23, 0.2] }).add(new BoxGeometry(0.06, 0.52, 0.05), '#2c4a44', { p: [s * 0.7, 0.72, -0.08], r: [-0.16, 0, 0] });
  return k;
};
const planter = (seed: string, colors: string[]) => {
  const k = new Kit();
  const rnd = seeded(seed);
  k.cyl('#7d8794', 0.42, 0.34, 0.5, { p: [0, 0.25, 0] }).cyl('#5b4634', 0.37, 0.37, 0.04, { p: [0, 0.5, 0] }).add(new TorusGeometry(0.42, 0.035, 6, 26).rotateX(Math.PI / 2), '#8f99a6', { p: [0, 0.5, 0] });
  for (let i = 0; i < 13; i++) {
    const [a, r] = [i * 2.4, 0.06 + Math.sqrt(i / 13) * 0.3];
    k.ball('#3f8a50', 0.1, { p: [Math.sin(a) * r, 0.56, Math.cos(a) * r] }).ball(pickOne(colors, rnd), 0.062, { p: [Math.sin(a) * r, 0.64 + rnd() * 0.07, Math.cos(a) * r] });
  }
  return k;
};
function bookBox() {
  const k = new Kit();
  const rnd = seeded('boite');
  for (const s of [-1, 1]) k.add(new BoxGeometry(0.1, 0.85, 0.1), C.vert, { p: [s * 0.45, 0.42, 0] });
  k.add(new BoxGeometry(1.15, 1, 0.06), C.vert, { p: [0, 1.32, 0.2] }).add(new BoxGeometry(1.15, 0.07, 0.46), C.vert, { p: [0, 0.84, 0] }).add(new BoxGeometry(1.15, 0.05, 0.42), C.boisClair, { p: [0, 1.32, 0] });
  for (const s of [-1, 1]) k.add(new BoxGeometry(0.06, 1, 0.46), C.vert, { p: [s * 0.56, 1.32, 0] });
  for (const s of [-1, 1]) k.add(new BoxGeometry(0.76, 0.06, 0.62), C.tomate, { p: [s * 0.31, 1.99, 0], r: [0, 0, -s * 0.42] });
  k.add(new BoxGeometry(0.9, 0.24, 0.4), C.vert, { p: [0, 1.88, 0] });
  for (const y of [0.88, 1.35]) for (let x = -0.49; x < 0.47; ) {
    const [w, h] = [0.045 + rnd() * 0.05, 0.27 + rnd() * 0.11];
    k.add(new BoxGeometry(w - 0.006, h, 0.24), pickOne(['#d8392b', '#1746a2', '#ffcf33', '#2f7d5b', '#8d5fb8', '#f4e8d0', '#e07a5f', '#3d9bb3'], rnd), { p: [x + w / 2, y + h / 2, 0.02], r: [0, 0, rnd() < 0.15 ? 0.09 : 0] });
    x += w;
  }
  k.add(new BoxGeometry(1.06, 0.94, 0.02), '#cfe8f2', { p: [0, 1.33, -0.21] }, 'glass');
  for (const x of [-0.53, 0, 0.53]) k.add(new BoxGeometry(0.045, 0.96, 0.035), C.vert, { p: [x, 1.33, -0.22] });
  return k;
}
function cherry(seed: string) {
  const k = new Kit();
  const rnd = seeded(seed);
  const pink = ['#f7b6cb', '#f49fbc', '#fbcfdd', '#ef8fb0'];
  k.cyl('#5f4636', 0.09, 0.15, 1.5, { p: [0, 0.75, 0] });
  for (let i = 0; i < 4; i++) { const a = i * 1.7 + rnd(); k.add(new CylinderGeometry(0.04, 0.07, 1.1, 7), '#5f4636', { p: [Math.sin(a) * 0.3, 1.85, Math.cos(a) * 0.3], r: [Math.cos(a) * 0.6, 0, -Math.sin(a) * 0.6] }); }
  for (let i = 0; i < 11; i++) { const [a, r] = [i * 2.4, 0.25 + rnd() * 0.72]; k.ball(pickOne(pink, rnd), 0.44 + rnd() * 0.26, { p: [Math.sin(a) * r, 2.35 + rnd() * 0.95, Math.cos(a) * r] }); }
  k.add(new BoxGeometry(1, 0.04, 1), '#6b5a48', { p: [0, 0.02, 0] });
  for (let i = 0; i < 26; i++) { const [a, r] = [rnd() * 7, 0.3 + rnd() * 1.3]; k.add(new CircleGeometry(0.05, 6).rotateX(-Math.PI / 2), pickOne(pink, rnd), { p: [Math.sin(a) * r, 0.05, Math.cos(a) * r] }); }
  return k;
}
/** Guirlandes : poteaux, fils qui pendent et ampoules. */
function garlands() {
  const k = new Kit();
  const posts: [number, number][] = [[-0.45, 21.95], [16.45, 21.95], [-0.45, 34.3], [16.45, 34.3], [8, 34.4]];
  const top = 4.7;
  for (const [x, z] of posts) k.cyl('#2c4a44', 0.05, 0.07, top, { p: [x, top / 2, z] }).ball(C.jaune, 0.09, { p: [x, top + 0.05, z] });
  const colors = ['#fff0b8', '#ffd76a', '#ff9d7a', '#fff0b8', '#a8e0c4', '#ffd76a', '#9fd0ff'];
  const string = (a: number, b: number, sag: number) => {
    const [[x0, z0], [x1, z1]] = [posts[a], posts[b]];
    const len = Math.hypot(x1 - x0, z1 - z0);
    const n = Math.round(len / 0.62);
    const at = (t: number): [number, number, number] => [x0 + (x1 - x0) * t, top - sag * 4 * t * (1 - t), z0 + (z1 - z0) * t];
    const turn = Math.atan2(x1 - x0, z1 - z0);
    for (let i = 0; i < n; i++) {
      const [p, q] = [at(i / n), at((i + 1) / n)];
      const seg = Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]);
      k.add(new BoxGeometry(0.018, 0.018, seg).rotateX(-Math.asin((q[1] - p[1]) / seg)), C.encre, { p: [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2], r: [0, turn, 0] });
      if (i) k.ball(colors[i % colors.length], 0.07, { p: [p[0], p[1] - 0.1, p[2]] }, 'glow').cyl(C.encre, 0.025, 0.025, 0.06, { p: [p[0], p[1] - 0.03, p[2]] });
    }
  };
  string(0, 3, 0.85); string(1, 2, 0.85); string(0, 1, 0.55); string(0, 4, 0.75); string(1, 4, 0.75); string(0, 2, 0.6); string(1, 3, 0.6);
  return k;
}
/** Plaine de jeux : sol souple, toboggan, portique et canard à ressort. */
function playground() {
  const k = new Kit();
  const { w, d } = SPOTS.jeux;
  k.add(new BoxGeometry(w, 0.03, d), '#e07a4a', { p: [0, 0.015, 0] }).add(new CircleGeometry(1.1, 26).rotateX(-Math.PI / 2), '#f2a65a', { p: [-1, 0.036, 1.1] }).add(new CircleGeometry(0.85, 26).rotateX(-Math.PI / 2), '#4fa8a0', { p: [-1.25, 0.036, -1.4] });
  // Toboggan : échelle au fond, glissière vers la rue.
  const sx = 1.35;
  for (const s of [-1, 1]) k.cyl(C.tomate, 0.035, 0.035, 2.3, { p: [sx + s * 0.38, 1.15, 0.75] }).cyl(C.tomate, 0.035, 0.035, 1.6, { p: [sx + s * 0.38, 0.8, -0.02] });
  k.add(new BoxGeometry(0.84, 0.06, 0.84), C.cobalt, { p: [sx, 1.55, 0.36] });
  for (let i = 0; i < 5; i++) k.add(new BoxGeometry(0.72, 0.045, 0.1), C.jaune, { p: [sx, 0.28 + i * 0.28, 0.82] });
  for (const s of [-1, 1]) k.add(new BoxGeometry(0.04, 0.04, 0.84), C.jaune, { p: [sx + s * 0.38, 2.1, 0.36] }).add(new BoxGeometry(0.04, 0.55, 0.04), C.jaune, { p: [sx + s * 0.38, 1.85, -0.03] });
  const [run, rise] = [1.75, 1.45];
  const slope = Math.atan2(rise, run);
  k.add(new BoxGeometry(0.62, 0.05, Math.hypot(run, rise)), C.jaune, { p: [sx, 0.1 + rise / 2, -0.05 - run / 2], r: [-slope, 0, 0] });
  for (const s of [-1, 1]) k.add(new BoxGeometry(0.05, 0.2, Math.hypot(run, rise)), C.tomate, { p: [sx + s * 0.33, 0.17 + rise / 2, -0.05 - run / 2], r: [-slope, 0, 0] });
  k.add(new BoxGeometry(0.62, 0.05, 0.4), C.jaune, { p: [sx, 0.11, -1.95] });
  // Portique
  const px = -1.3;
  for (const s of [-1, 1]) for (const t of [-1, 1]) k.add(new CylinderGeometry(0.045, 0.045, 2.2, 8), C.cobalt, { p: [px + s * 1, 1.05, 1 + t * 0.3], r: [-t * 0.27, 0, 0] });
  k.add(new CylinderGeometry(0.05, 0.05, 2.2, 10).rotateZ(Math.PI / 2), C.tomate, { p: [px, 2.1, 1] });
  return k;
}
/** Kiosque à musique : huit colonnes et un toit de cuivre. */
function bandstand() {
  const k = new Kit();
  const r = 1.72;
  const octo = (top: number, bottom: number, h: number) => new CylinderGeometry(top, bottom, h, 8).rotateY(Math.PI / 8);
  k.add(octo(1.92, 1.95, STAGE - 0.06), '#c98f6b', { p: [0, STAGE / 2 - 0.03, 0] }).add(octo(2, 2, 0.06), STONE, { p: [0, STAGE - 0.03, 0] });
  for (let i = 0; i < 3; i++) k.add(new BoxGeometry(1.1, 0.19, 0.28), STONE, { p: [0, 0.1 + i * 0.18, -2.45 + i * 0.25] });
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4 + Math.PI / 8;
    const [x, z] = [Math.sin(a) * r, Math.cos(a) * r];
    k.cyl(C.papier, 0.05, 0.06, 2.25, { p: [x, STAGE + 1.12, z] }).cyl(C.vert, 0.08, 0.08, 0.1, { p: [x, STAGE + 0.05, z] }).cyl(C.vert, 0.1, 0.06, 0.14, { p: [x, STAGE + 2.2, z] });
    // Garde-corps, sauf devant les marches (côté rue).
    if (i === 3) continue;
    const b = a + Math.PI / 4;
    const [x1, z1] = [Math.sin(b) * r, Math.cos(b) * r];
    const at = (y: number, h: number, c: string) => k.add(new BoxGeometry(Math.hypot(x1 - x, z1 - z), h, 0.04), c, { p: [(x + x1) / 2, y, (z + z1) / 2], r: [0, Math.atan2(-(z1 - z), x1 - x), 0] });
    at(STAGE + 0.72, 0.05, C.vert);
    at(STAGE + 0.18, 0.04, C.vert);
    for (let j = 1; j < 6; j++) k.add(new BoxGeometry(0.025, 0.52, 0.025), C.vert, { p: [x + ((x1 - x) * j) / 6, STAGE + 0.45, z + ((z1 - z) * j) / 6] });
  }
  k.add(octo(1.95, 2.15, 0.16), C.papier, { p: [0, STAGE + 2.34, 0] }).add(octo(0.5, 2.25, 0.85), '#4f9d8b', { p: [0, STAGE + 2.84, 0] }).add(octo(0.06, 0.5, 0.5), '#5fae9c', { p: [0, STAGE + 3.5, 0] }).ball(C.jaune, 0.12, { p: [0, STAGE + 3.82, 0] });
  for (let i = 0; i < 8; i++) { const a = (i * Math.PI) / 4; k.add(new BoxGeometry(1.5, 0.05, 0.05), C.jaune, { p: [Math.sin(a) * 2.0, STAGE + 2.25, Math.cos(a) * 2.0], r: [0, a, 0] }); }
  return k;
}
function fountain() {
  const k = new Kit();
  const dark = mix(STONE, '#7d8794', 0.35);
  k.lathe(STONE, [[1.62, 0], [1.66, 0.1], [1.56, 0.16], [1.56, 0.42], [1.68, 0.46], [1.68, 0.54], [1.44, 0.54], [1.42, 0.2], [0, 0.18]]);
  k.lathe(dark, [[0.34, 0.18], [0.3, 0.32], [0.16, 0.5], [0.14, 0.95], [0.24, 1.06], [0.84, 1.2], [0.9, 1.3], [0.78, 1.3], [0.2, 1.18], [0.1, 1.24], [0.09, 1.6], [0.16, 1.7], [0.42, 1.8], [0.45, 1.87], [0.36, 1.87], [0, 1.8]]);
  k.lathe(STONE, [[0.07, 1.8], [0.09, 1.95], [0.05, 2.02], [0.09, 2.1], [0, 2.16]]);
  const rnd = seeded('pieces');
  for (let i = 0; i < 34; i++) { const [a, r] = [rnd() * 7, 0.45 + rnd() * 0.85]; k.add(new CircleGeometry(0.035, 8).rotateX(-Math.PI / 2), i % 3 ? '#ffcf33' : '#d98e4a', { p: [Math.sin(a) * r, 0.215, Math.cos(a) * r] }); }
  return k;
}
function fries() {
  const k = new Kit();
  const gold = ['#e8b23c', '#f2c450', '#d99f2e', '#f7d374'];
  k.add(new BoxGeometry(1.7, 0.24, 1.7), dim(STONE), { p: [0, 0.12, 0] }).add(new BoxGeometry(1.35, 0.95, 1.35), STONE, { p: [0, 0.7, 0] }).add(new BoxGeometry(1.5, 0.12, 1.5), dim(STONE), { p: [0, 1.22, 0] });
  k.add(new CylinderGeometry(0.66, 0.3, 1.35, 4).rotateY(Math.PI / 4), '#c98a22', { p: [0, 1.95, 0] });
  for (const a of [0, 1, 2, 3]) for (const x of [-0.2, 0.2]) k.add(new BoxGeometry(0.11, 1.3, 0.02), '#f2c450', { p: [Math.cos((a * Math.PI) / 2) * x + Math.sin((a * Math.PI) / 2) * 0.35, 1.95, -Math.sin((a * Math.PI) / 2) * x + Math.cos((a * Math.PI) / 2) * 0.35], r: [Math.cos((a * Math.PI) / 2) * 0.19, (a * Math.PI) / 2, 0] });
  for (let i = 0; i < 26; i++) {
    const [a, r] = [i * 2.4, Math.sqrt(i / 26) * 0.37];
    k.add(new BoxGeometry(0.115, 1.15 + ((i * 7) % 5) * 0.09, 0.115), gold[i % 4], { p: [Math.sin(a) * r, 2.85 + ((i * 3) % 4) * 0.05, Math.cos(a) * r], r: [Math.cos(a) * r * 0.55, a, -Math.sin(a) * r * 0.55] });
  }
  // Une couronne : on est en Belgique.
  k.add(new CylinderGeometry(0.24, 0.21, 0.13, 20, 1, true), '#ffe28a', { p: [0, 3.66, 0] }).ring('#ffcf33', 0.215, 0.03, { p: [0, 3.6, 0] });
  for (let i = 0; i < 8; i++) { const a = (i * Math.PI) / 4; k.cone('#ffe28a', 0.05, 0.16, { p: [Math.sin(a) * 0.235, 3.78, Math.cos(a) * 0.235] }).ball(i % 2 ? C.tomate : C.cobalt, 0.032, { p: [Math.sin(a) * 0.24, 3.87, Math.cos(a) * 0.24] }); }
  return k;
}
const dim = (c: string) => mix(c, '#7d6a55', 0.25);
/** Chantier : barrières, cônes et un tas de matériel sous une bâche. */
function works(w: number, d: number, seed: string) {
  const k = new Kit();
  const rnd = seeded(seed);
  const bar = (x0: number, z0: number, x1: number, z1: number) => {
    const len = Math.hypot(x1 - x0, z1 - z0);
    const a = Math.atan2(-(z1 - z0), x1 - x0);
    const n = Math.max(2, Math.round(len / 0.32));
    for (const h of [0.55, 0.95]) for (let i = 0; i < n; i++) { const t = (i + 0.5) / n; k.add(new BoxGeometry(len / n, 0.2, 0.04), i % 2 ? '#fffaf0' : C.tomate, { p: [x0 + (x1 - x0) * t, h, z0 + (z1 - z0) * t], r: [0, a, 0] }); }
    for (const t of [0.08, 0.92]) k.add(new BoxGeometry(0.06, 1.1, 0.06), '#8f99a6', { p: [x0 + (x1 - x0) * t, 0.55, z0 + (z1 - z0) * t], r: [0, a, 0] });
  };
  const [hx, hz] = [w / 2, d / 2];
  bar(-hx, -hz, hx, -hz); bar(-hx, hz, hx, hz); bar(-hx, -hz, -hx, hz); bar(hx, -hz, hx, hz);
  for (const [x, z] of [[-hx - 0.3, -hz - 0.25], [hx + 0.3, -hz - 0.25]]) k.cone('#ff7a2e', 0.15, 0.5, { p: [x, 0.27, z] }).cyl('#fffaf0', 0.085, 0.105, 0.09, { p: [x, 0.3, z] }).add(new BoxGeometry(0.34, 0.03, 0.34), '#3a3f58', { p: [x, 0.015, z] });
  const s = Math.min(1, Math.min(w, d) / 2.2);
  k.add(new SphereGeometry(0.75 * s, 14, 8, 0, 7, 0, Math.PI / 2).scale(1.2, 0.8, 1), '#2f6fd0', { p: [0, 0, 0] });
  for (let i = 0; i < 5; i++) k.add(new BoxGeometry(0.26 * s, 0.13 * s, 0.18 * s), pickOne(['#b9b6ae', '#a9a69c'], rnd), { p: [(rnd() - 0.5) * w * 0.55, 0.07, hz * 0.55 * (rnd() < 0.5 ? -1 : 1)], r: [0, rnd() * 3, 0] });
  return k;
}

/* ---- Eau et pétales ------------------------------------------------------ */

/** Gouttes qui montent et retombent d'étage en étage. */
function water(own: <T extends BufferGeometry | Material | Texture>(x: T) => T): { mesh: Points; mat: ShaderMaterial } {
  const mat = own(new ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { time: { value: 0 } },
    vertexShader: `uniform float time; attribute vec4 jet; varying float k; void main(){
      float t = fract(time * jet.w + jet.z); k = t; float r = jet.y * t + position.x; float y = position.y + position.z * t - (position.z + position.y - .45) * t * t;
      vec4 v = modelViewMatrix * vec4(sin(jet.x) * r, y, cos(jet.x) * r, 1.); gl_PointSize = 34. / max(1., -v.z) * (1.2 - t * .4); gl_Position = projectionMatrix * v; }`,
    fragmentShader: 'varying float k; void main(){ if (length(gl_PointCoord - .5) > .5) discard; gl_FragColor = vec4(.86,.95,1., .9 - k * .35); }',
  }));
  const g = own(new Geometry());
  const rnd = seeded('jets');
  const [pos, jet]: [number[], number[]] = [[], []];
  const spray = (n: number, r: number, y: number, up: number, out: number) => { for (let i = 0; i < n; i++) { pos.push(r, y, up); jet.push(rnd() * 6.283, out * (0.75 + rnd() * 0.5), rnd(), 0.55 + rnd() * 0.35); } };
  spray(150, 0.02, 2.15, 1.5, 0.95);
  spray(170, 0.42, 1.86, 0.25, 0.5);
  spray(210, 0.86, 1.3, 0.15, 0.48);
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.setAttribute('jet', new Float32BufferAttribute(jet, 4));
  const mesh = new Points(g, mat);
  mesh.frustumCulled = false;
  return { mesh, mat };
}
function petals(own: <T extends BufferGeometry | Material | Texture>(x: T) => T): { mesh: Points; mat: ShaderMaterial } {
  const mat = own(new ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { time: { value: 0 } },
    vertexShader: `uniform float time; attribute vec2 wind; varying float tone; void main(){
      float t = fract(time * .11 + wind.x); tone = wind.y; vec3 p = position + vec3(sin(time * .9 + wind.x * 40.) * .35 + t * 1.6, -t * 2.6, cos(time * .7 + wind.y * 30.) * .35);
      vec4 v = modelViewMatrix * vec4(p, 1.); gl_PointSize = 30. / max(1., -v.z) * step(t, .97); gl_Position = projectionMatrix * v; }`,
    fragmentShader: 'varying float tone; void main(){ vec2 c = gl_PointCoord - .5; if (length(c * vec2(1., 1.7)) > .5) discard; gl_FragColor = vec4(mix(vec3(.98,.72,.8), vec3(.95,.56,.7), tone), 1.); }',
  }));
  const g = own(new Geometry());
  const rnd = seeded('petales');
  const [pos, wind]: [number[], number[]] = [[], []];
  for (let i = 0; i < 90; i++) { const [x, z] = TREES[i % TREES.length]; pos.push(x + (rnd() - 0.5) * 2, 2.7, z + (rnd() - 0.5) * 2); wind.push(rnd(), rnd()); }
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.setAttribute('wind', new Float32BufferAttribute(wind, 2));
  const mesh = new Points(g, mat);
  mesh.frustumCulled = false;
  return { mesh, mat };
}

/* ---- Construction -------------------------------------------------------- */

/** `key` : un chiffre par projet, 0 = rien, 1 = en travaux, 2 = terminé. */
export function buildSquare(place: City, key: string): SquareView {
  const group = new Group();
  const trash: (BufferGeometry | Material | Texture)[] = [];
  const own = <T extends BufferGeometry | Material | Texture>(x: T): T => { trash.push(x); return x; };
  const add = (g: BufferGeometry, m: Material, parent: Group = group) => { const mesh = new Mesh(own(g), m); parent.add(mesh); return mesh; };
  const sign = (w: number, h: number, p: [number, number, number], turn: number, draw: Draw, px = 200) => {
    const m = own(outdoorMap(own(paint(Math.round(w * px), Math.round(h * px), draw)), { transparent: true }));
    const mesh = add(new PlaneGeometry(w, h), m);
    mesh.position.set(...p);
    mesh.rotation.y = turn;
    return mesh;
  };
  const state = (id: ProjectId) => Number(key[PROJECTS.findIndex((x) => x.id === id)] ?? 0);
  const on = (id: ProjectId) => state(id) === 2;
  const yard = new Yard();
  const { x0, x1, z0, z1 } = SQUARE;
  const [w, d, cx, cz] = [x1 - x0, z1 - z0, (x0 + x1) / 2, (z0 + z1) / 2];
  const open = on('paves');

  /* Maisons du fond et murs des côtés */
  const q = new Quads();
  const [k, lit, dark] = [new Kit(), new Kit(), new Kit()];
  const wall = { x0: 10.2, x1: 17.4, top: 8.6 };
  for (const h of row(x0 - 5, wall.x0, z1, -1, place.facades.toReversed(), `${place.id}-place`, [wall.x0, 99])) house(q, k, lit, dark, { ...h, shop: undefined });
  const side = place.facades[place.facades.length - 1];
  q.block(wall.x0, 0, z1, wall.x1 + 4, wall.top, z1 + 7, side);
  q.block(x0 - 7, 0, z0 + 6.9, x0, 6.4, z1, place.facades[0]).block(x1, 0, z0 + 6.9, x1 + 7, 6.9, z1, place.facades[1 % place.facades.length]);
  k.add(new BoxGeometry(wall.x1 + 4 - wall.x0, 0.16, 0.3), '#e8e0d0', { p: [(wall.x0 + wall.x1 + 4) / 2, wall.top + 0.06, z1 + 0.05] });
  add(q.build(), brick());
  add(lit.build().mat!, windowLit);
  add(dark.build().mat!, windowDark);
  yard.put(k);
  if (on('fresque')) {
    k.add(new BoxGeometry(6.3, 7.9, 0.06), C.encre, { p: [13.6, 4.3, z1 - 0.03] });
    yard.put(k);
    sign(6.1, 7.7, [13.6, 4.3, z1 - 0.07], Math.PI, mural, 168);
  } else sign(6, 7, [13.6, 4.2, z1 - 0.03], Math.PI, ghostAd, 64);

  /* Sol */
  const ground = new Quads();
  if (open) {
    ground.quad([x0, 0.005, z1], [w, 0, 0], [0, 0, -d], '#fbeedb', [0.75, 0.75]);
    add(ground.build(), cobble());
    const band = new Quads();
    for (const z of [z0 + 0.35, z1 - 0.35]) band.quad([x0, 0.012, z + 0.35], [w, 0, 0], [0, 0, -0.7], '#efe3cf', [1.4, 1.4]);
    for (const x of [x0, x1 - 0.7]) band.quad([x, 0.012, z1 - 0.7], [0.7, 0, 0], [0, 0, -(d - 1.4)], '#efe3cf', [1.4, 1.4]);
    add(band.build(), paving());
    const f = SPOTS.fontaine;
    const rings = new Kit();
    [['#c98f6b', 2.75, 3], ['#e9dcc4', 2.3, 2.75], ['#8f99a6', 2.1, 2.3]].forEach(([c, a, b], i) => rings.add(new RingGeometry(a as number, b as number, 48).rotateX(-Math.PI / 2), c as string, { p: [f.x, 0.018 + i * 0.001, f.z] }));
    if (!on('fontaine') && !state('fontaine')) { rings.add(new CircleGeometry(2.1, 40).rotateX(-Math.PI / 2), '#e0cfb2', { p: [f.x, 0.018, f.z] }); for (let i = 0; i < 8; i++) rings.add(new CircleGeometry(0.9, 3, 0, Math.PI / 3).rotateX(-Math.PI / 2), i % 2 ? '#c98f6b' : '#8f99a6', { p: [f.x, 0.024, f.z], r: [0, (i * Math.PI) / 4, 0], s: [0.7, 1, 2.1] }); }
    yard.put(rings);
    /* Passage piéton surélevé : on ne descend pas sur la route */
    const c = new Kit();
    const [cw, mid] = [CROSSING.x1 - CROSSING.x0, (CROSSING.x0 + CROSSING.x1) / 2];
    const len = ROAD_END - CROSSING.z0;
    c.add(new BoxGeometry(cw, 0.12, len), '#7a7f89', { p: [mid, -0.065, CROSSING.z0 + len / 2] });
    for (const s of [-1, 1]) c.add(new BoxGeometry(0.72, 0.03, len), '#8b6f5e', { p: [mid + s * (cw / 2 + 0.34), -0.06, CROSSING.z0 + len / 2], r: [0, 0, -s * 0.165] });
    for (let z = CROSSING.z0 + 0.45; z < ROAD_END - 0.2; z += 0.94) c.add(new BoxGeometry(cw - 0.1, 0.012, 0.48), '#fffaf0', { p: [mid, 0.0, z] });
    for (const [x, z] of [[CROSSING.x0 - 0.35, 11.75], [CROSSING.x1 + 0.35, 18.95]] as const) c.cyl('#8f99a6', 0.03, 0.03, 2.5, { p: [x, 1.25, z] });
    yard.put(c);
    const blue: Draw = (g, ww, hh) => { rounded(g, 3, 3, ww - 6, hh - 6, 14, '#1b5fc4', '#ffffff', 7); g.beginPath(); g.moveTo(ww / 2, hh * 0.12); g.lineTo(ww * 0.9, hh * 0.84); g.lineTo(ww * 0.1, hh * 0.84); g.closePath(); g.fillStyle = '#fff'; g.fill(); emoji(g, '🚶', ww / 2, hh * 0.58, hh * 0.44); };
    for (const [x, z] of [[CROSSING.x0 - 0.35, 11.75], [CROSSING.x1 + 0.35, 18.95]] as const) for (const t of [0, Math.PI]) sign(0.52, 0.52, [x, 2.35, z + (t ? -0.04 : 0.04)], t, blue);
  } else {
    ground.quad([x0, 0.004, z1], [w, 0, 0], [0, 0, -d], '#a89a84', [0.4, 0.4]);
    add(ground.build(), paving());
    wasteland(yard, state('paves') === 1);
    posters(sign, state('paves') === 1);
  }
  // Bornes aux deux bouts du trottoir d'en face : on ne va pas plus loin.
  const ends = new Kit();
  for (const x of [x0, x1]) for (const z of [18.95, 19.75, 20.55, 21.2]) ends.cyl('#2c4a44', 0.07, 0.085, 0.82, { p: [x, 0.41, z] }).ball('#3b5f57', 0.09, { p: [x, 0.86, z] }).ring(C.papier, 0.075, 0.012, { p: [x, 0.68, z] });
  yard.put(ends);

  /* Projets */
  const at = (id: ProjectId) => SPOTS[id];
  for (const x of PROJECTS) if (state(x.id) === 1 && x.id !== 'paves') yard.put(works(at(x.id).w, at(x.id).d, x.id), at(x.id).x, at(x.id).z);
  if (on('bancs')) {
    for (const [bx, bz, a] of BENCHES) yard.put(bench(), bx, bz, a);
    const sets = [['#e5383b', '#ff8fa3', '#fffaf0'], ['#ffcf33', '#ff8f3f', '#fffaf0'], ['#8d5fb8', '#c9a7ea', '#ffcf33']];
    ([[6.6, 24.5], [9.4, 24.5], [5.1, 29.1], [5.1, 26.1], [6.6, 31.1], [9.4, 31.1], [6.9, 21.8], [11.4, 21.8]] as const).forEach(([px, pz], i) => yard.put(planter(`bac${i}`, sets[i % 3]), px, pz));
  }
  if (on('boite')) {
    yard.put(bookBox(), at('boite').x, at('boite').z);
    sign(0.98, 0.2, [at('boite').x, 1.9, at('boite').z - 0.215], Math.PI, (g, ww, hh) => { rounded(g, 3, 3, ww - 6, hh - 6, 10, C.papier, C.encre, 5); fit(g, 'Boîte à livres', 12, 6, ww - 24, hh - 12, { color: C.vert, lines: 1 }); }, 260);
  }
  let blossom: ReturnType<typeof petals> | null = null;
  if (on('cerisiers')) { TREES.forEach(([tx, tz], i) => yard.put(cherry(`cerisier${i}`), tx, tz, i)); blossom = petals(own); group.add(blossom.mesh); }
  if (on('guirlandes')) yard.put(garlands());
  const moving: { g: Group; turn: (t: number) => void }[] = [];
  if (on('jeux')) {
    yard.put(playground(), at('jeux').x, at('jeux').z);
    for (const i of [0, 1]) {
      const g = new Group();
      g.position.set(SWINGS.x + (i - 0.5) * SWINGS.gap, SWINGS.y, SWINGS.z);
      const s = new Kit();
      for (const t of [-1, 1]) s.add(new CylinderGeometry(0.012, 0.012, SWINGS.len, 5), '#8f99a6', { p: [t * 0.21, -SWINGS.len / 2, 0] });
      s.add(new BoxGeometry(0.48, 0.05, 0.24), i ? C.jaune : C.tomate, { p: [0, -SWINGS.len, 0] });
      for (const geo of Object.values(s.build())) add(geo, outdoor, g);
      group.add(g);
      moving.push({ g, turn: (t) => { g.rotation.x = swingAngle(i, t); } });
    }
    const duck = new Group();
    duck.position.set(at('jeux').x - 1.25, 0.03, at('jeux').z - 1.4);
    const b = new Kit();
    for (let i = 0; i < 5; i++) b.ring('#3a3f58', 0.11, 0.018, { p: [0, 0.05 + i * 0.065, 0] });
    b.add(new SphereGeometry(0.3, 18, 12).scale(0.8, 0.72, 1.15), '#ffcf33', { p: [0, 0.56, 0] }).ball('#ffcf33', 0.19, { p: [0, 0.9, -0.2] }).add(new BoxGeometry(0.16, 0.05, 0.16), '#ff8f3f', { p: [0, 0.87, -0.42] }).cone('#ffcf33', 0.12, 0.24, { p: [0, 0.72, 0.36], r: [0.9, 0, 0] });
    for (const t of [-1, 1]) b.ball(C.encre, 0.026, { p: [t * 0.1, 0.96, -0.36] }).add(new CylinderGeometry(0.02, 0.02, 0.16, 6).rotateZ(Math.PI / 2), C.tomate, { p: [t * 0.24, 0.86, -0.12] });
    for (const geo of Object.values(b.build())) add(geo, outdoor, duck);
    group.add(duck);
    moving.push({ g: duck, turn: (t) => { duck.rotation.set(Math.sin(t * 2.6) * 0.14, 0, Math.sin(t * 1.9) * 0.05); } });
  }
  if (on('kiosque')) yard.put(bandstand(), at('kiosque').x, at('kiosque').z);
  let jets: ReturnType<typeof water> | null = null;
  if (on('fontaine')) {
    const { x, z } = at('fontaine');
    yard.put(fountain(), x, z);
    const blue = own(new MeshLambertMaterial({ vertexColors: true, transparent: true, opacity: 0.68, depthWrite: false }));
    street.add(blue);
    const pools = new Kit();
    for (const [r, y] of [[1.44, 0.43], [0.78, 1.285], [0.37, 1.86]] as const) pools.add(new CircleGeometry(r, 36).rotateX(-Math.PI / 2), '#3fa4d8', { p: [x, y, z] });
    add(pools.build().mat!, blue);
    jets = water(own);
    jets.mesh.position.set(x, 0, z);
    group.add(jets.mesh);
  }
  if (on('statue')) {
    const { x, z } = at('statue');
    yard.put(fries(), x, z);
    sign(1.1, 0.5, [x, 0.74, z - 0.69], Math.PI, (g, ww, hh) => { rounded(g, 3, 3, ww - 6, hh - 6, 10, '#3a3320', '#e8b23c', 8); fit(g, 'À la Frite, le quartier reconnaissant', 20, 14, ww - 40, hh - 28, { color: '#f7d374', lines: 2 }); }, 260);
  }

  yard.build((g, look) => add(g, look === 'mat' ? outdoor : look === 'glow' ? glow : glass));
  const white = add(new PlaneGeometry(w, d).rotateX(-Math.PI / 2), own(new MeshLambertMaterial({ color: '#f4f8ff', transparent: true, opacity: 0.7, depthWrite: false })));
  white.position.set(cx, 0.03, cz);

  return {
    group,
    update({ time, snow }) {
      white.visible = snow;
      for (const m of moving) m.turn(time);
      if (jets) jets.mat.uniforms.time.value = time;
      if (blossom) blossom.mat.uniforms.time.value = time;
    },
    dispose: () => { for (const x of trash) { if (x instanceof MeshLambertMaterial) street.delete(x); x.dispose(); } },
  };
}

/** Terrain vague : palissade, orties, flaques et gravats. */
function wasteland(yard: Yard, soon: boolean) {
  const k = new Kit();
  const rnd = seeded('palissade');
  const { x0, x1, z0, z1 } = SQUARE;
  for (let x = x0 + 0.02; x < x1 - 0.1; ) {
    const w = 0.24 + rnd() * 0.07;
    const h = 1.95 + rnd() * 0.16;
    k.add(new BoxGeometry(w - 0.012, h, 0.035), pickOne(WOOD, rnd), { p: [x + w / 2, h / 2, z0 + 0.12 + rnd() * 0.012], r: [0, 0, rnd() < 0.06 ? 0.05 : 0] });
    x += w;
  }
  for (const y of [0.5, 1.5]) k.add(new BoxGeometry(x1 - x0, 0.1, 0.05), '#7a5638', { p: [(x0 + x1) / 2, y, z0 + 0.18] });
  for (let i = 0; i < 70; i++) {
    const [x, z] = [x0 + 0.5 + rnd() * (x1 - x0 - 1), z0 + 0.7 + rnd() * (z1 - z0 - 1.2)];
    const s = 0.5 + rnd() * 0.9;
    for (let j = 0; j < 3; j++) k.cone(pickOne(['#5b8a4a', '#6d9a50', '#4a7a44', '#86a552'], rnd), 0.07 * s, 0.55 * s, { p: [x + (rnd() - 0.5) * 0.22, 0.26 * s, z + (rnd() - 0.5) * 0.22], r: [(rnd() - 0.5) * 0.6, 0, (rnd() - 0.5) * 0.6] });
  }
  for (let i = 0; i < 24; i++) k.add(new BoxGeometry(0.2 + rnd() * 0.25, 0.12 + rnd() * 0.2, 0.2 + rnd() * 0.2), pickOne(['#a9523d', '#b9b6ae', '#8f8a80'], rnd), { p: [3 + rnd() * 3.5, 0.1 + rnd() * 0.3, 29.5 + rnd() * 2.5], r: [rnd(), rnd() * 3, rnd()] });
  for (const [x, z, r] of [[9, 26, 1.1], [13.4, 30, 0.8], [5.5, 25, 0.6]]) k.add(new CircleGeometry(r, 22).rotateX(-Math.PI / 2).scale(1.3, 1, 0.8), '#5f7c96', { p: [x, 0.014, z] });
  yard.put(k);
  if (soon) yard.put(works(6, 0.9, 'paves'), 8, z0 - 0.75);
}
function posters(sign: (w: number, h: number, p: [number, number, number], turn: number, draw: Draw, px?: number) => Mesh, soon: boolean) {
  const z = SQUARE.z0 + 0.085;
  sign(2.5, 1, [8, 1.25, z], Math.PI, (g, w, h) => {
    rounded(g, 4, 4, w - 8, h - 8, 16, soon ? C.jaune : C.papier, C.encre, 9);
    fit(g, soon ? 'Demain, ici : une vraie place !' : 'Ici, un jour, une belle place ?', 26, 16, w - 52, h * (soon ? 0.84 : 0.56), { color: soon ? C.encre : C.cobalt, lines: 2 });
    if (!soon) fit(g, 'Cherche mécène. Voir à la librairie d’en face.', 30, h * 0.64, w - 60, h * 0.25, { color: C.encre, lines: 1 });
  }, 220);
  sign(0.72, 0.96, [3.2, 1.2, z], Math.PI, (g, w, h) => { g.fillStyle = '#ffe28a'; g.fillRect(0, 0, w, h); emoji(g, '🐈', w / 2, h * 0.48, w * 0.56); fit(g, 'PERDU', 8, 6, w - 16, h * 0.2, { color: C.tomate, lines: 1 }); fit(g, 'Minou, 11 kg. Aime les frites.', 10, h * 0.74, w - 20, h * 0.22, { lines: 2 }); });
  sign(0.72, 0.96, [4.1, 1.14, z - 0.002], Math.PI + 0.02, (g, w, h) => { g.fillStyle = C.tomate; g.fillRect(0, 0, w, h); emoji(g, '🎺', w / 2, h * 0.56, w * 0.5); fit(g, 'La fanfare cherche un toit', 10, 10, w - 20, h * 0.3, { color: C.papier, lines: 2 }); });
  sign(0.72, 0.96, [13.3, 1.2, z], Math.PI, (g, w, h) => { g.fillStyle = '#a9d6bf'; g.fillRect(0, 0, w, h); emoji(g, '🚲', w / 2, h * 0.5, w * 0.56); fit(g, 'Tour du quartier', 8, 8, w - 16, h * 0.22, { color: C.vert, lines: 2 }); fit(g, 'Dimanche, départ au fritkot', 10, h * 0.76, w - 20, h * 0.18, { lines: 2 }); });
}
