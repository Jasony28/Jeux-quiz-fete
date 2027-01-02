/** La rue : ciel, maisons d'en face, fritkot, camionnette, tram… et la drache. */
import {
  BackSide, BoxGeometry, BufferGeometry, Color, CylinderGeometry, Float32BufferAttribute, Group, LineSegments, Mesh, MeshBasicMaterial, MeshLambertMaterial, PlaneGeometry, Points, ShaderMaterial, SphereGeometry,
  TorusGeometry, type Material, type Texture,
} from 'three';
import { Kit } from '../../components/character3d/kit';
import type { WeatherId } from '../data/calendar';
import type { City } from '../data/cities';
import { pickOne, seeded } from '../sim/rng';
import { BIN, DEPTH, FRITKOT, HOUSES_Z, ROAD_END, SIDEWALK, WALL, shopWidth } from '../sim/space';
import { CROSSING, SQUARE, onCrossing } from '../sim/square';
import { Quads, brick, cobble, house, paving, row } from './masonry';
import { windowDark, windowLit } from './shop';
import { C, emoji, fit, glass, glow, outdoor, outdoorMap, paint, rounded, street } from './tools';

const LEFT = -42;

/* ---- Ciel ---------------------------------------------------------------- */

interface Sky { top: string; low: string; /** Teinte de la rue. */ tint: string; night: number }
/** Le ciel selon l'heure. */
const HOURS: [hour: number, sky: Sky][] = [
  [5.5, { top: '#16204a', low: '#3a3a6b', tint: '#6b74a8', night: 1 }], [7, { top: '#4f7fc4', low: '#ffc89a', tint: '#ffe2c8', night: 0.45 }], [8.5, { top: '#4e9be0', low: '#d4ecf9', tint: '#ffffff', night: 0 }],
  [16.5, { top: '#4e9be0', low: '#d8eef8', tint: '#ffffff', night: 0 }], [18, { top: '#5a76bd', low: '#ffb47e', tint: '#ffd9bd', night: 0.35 }], [19.2, { top: '#27316b', low: '#c9708a', tint: '#a99bc4', night: 0.85 }], [20.5, { top: '#131a40', low: '#2e3163', tint: '#6b74a8', night: 1 }],
];
const MOOD: Record<WeatherId, { top: string; low: string; k: number; tint: string; rain: number; snow: number; cloud: string; fog: [number, number] }> = {
  soleil: { top: '#4e9be0', low: '#d4ecf9', k: 0, tint: '#ffffff', rain: 0, snow: 0, cloud: '#ffffff', fog: [34, 95] },
  nuages: { top: '#9fb0c2', low: '#dfe6ea', k: 0.72, tint: '#e6ebf2', rain: 0, snow: 0, cloud: '#eef2f6', fog: [30, 85] },
  pluie: { top: '#8190a3', low: '#c3ced6', k: 0.85, tint: '#c6d0de', rain: 0.5, snow: 0, cloud: '#c8d1da', fog: [22, 68] },
  drache: { top: '#5b687c', low: '#98a5b1', k: 0.92, tint: '#a4b0c2', rain: 1, snow: 0, cloud: '#9aa6b4', fog: [14, 52] },
  neige: { top: '#b4c0d0', low: '#eef2f6', k: 0.85, tint: '#eaf0fa', rain: 0, snow: 1, cloud: '#f4f7fa', fog: [20, 62] },
  canicule: { top: '#3f8fe0', low: '#ffe9b8', k: 0.5, tint: '#fff3d6', rain: 0, snow: 0, cloud: '#ffffff', fog: [30, 90] },
  brouillard: { top: '#c9d1d8', low: '#e4e8ea', k: 0.92, tint: '#dfe5ea', rain: 0, snow: 0, cloud: '#e4e9ed', fog: [3, 24] },
};
const [a, b] = [new Color(), new Color()];
const lerp = (out: Color, x: string, y: string, k: number) => out.copy(a.set(x)).lerp(b.set(y), k);

/* ---- Véhicules ----------------------------------------------------------- */

const wheels = (k: Kit, xs: number[], z: number, r = 0.33) => { for (const x of xs) for (const s of [-1, 1]) k.add(new CylinderGeometry(r, r, 0.22, 16).rotateX(Math.PI / 2), '#23263a', { p: [x, r, s * z] }).add(new CylinderGeometry(r * 0.5, r * 0.5, 0.24, 12).rotateX(Math.PI / 2), C.metal, { p: [x, r, s * z] }); };
function vanKit(): Kit {
  const k = new Kit();
  k.add(new BoxGeometry(3.1, 1.75, 1.85), C.jaune, { p: [-0.45, 1.25, 0] }).add(new BoxGeometry(1.25, 1.15, 1.8), C.jaune, { p: [1.65, 0.95, 0] }).add(new BoxGeometry(0.9, 0.75, 1.7), C.jaune, { p: [1.35, 1.72, 0], r: [0, 0, 0] });
  k.add(new BoxGeometry(0.06, 0.62, 1.5), '#39405c', { p: [1.82, 1.75, 0], r: [0, 0, 0.12] });
  for (const s of [-1, 1]) k.add(new BoxGeometry(0.62, 0.55, 0.03), '#39405c', { p: [1.42, 1.72, s * 0.86] }).add(new BoxGeometry(3.1, 0.2, 0.02), C.tomate, { p: [-0.45, 0.75, s * 0.93] }).ball('#fff6d0', 0.11, { p: [2.28, 0.85, s * 0.65] });
  k.add(new BoxGeometry(4.4, 0.16, 1.9), '#3a3f58', { p: [0.1, 0.42, 0] });
  wheels(k, [-1.3, 1.5], 0.84);
  return k;
}
function carKit(color: string): Kit {
  const k = new Kit();
  k.add(new BoxGeometry(3.7, 0.62, 1.6), color, { p: [0, 0.68, 0] }).add(new BoxGeometry(1.95, 0.58, 1.42), color, { p: [-0.15, 1.24, 0] });
  for (const s of [-1, 1]) k.add(new BoxGeometry(1.7, 0.42, 0.03), '#39405c', { p: [-0.15, 1.25, s * 0.71] }).ball('#fff6d0', 0.1, { p: [1.83, 0.75, s * 0.55] }).ball(C.tomate, 0.08, { p: [-1.83, 0.78, s * 0.58] });
  for (const s of [-1, 1]) k.add(new BoxGeometry(0.03, 0.42, 1.26), '#39405c', { p: [-0.15 + s * 0.98, 1.25, 0] });
  k.add(new BoxGeometry(0.02, 0.13, 0.5), '#ffffff', { p: [1.86, 0.5, 0] });
  wheels(k, [-1.15, 1.2], 0.72, 0.3);
  return k;
}
function tramKit(): Kit {
  const k = new Kit();
  for (const x of [-4.1, 0, 4.1]) {
    k.add(new BoxGeometry(3.9, 1.1, 2.1), '#d9dde2', { p: [x, 0.95, 0] }).add(new BoxGeometry(3.9, 0.95, 2.06), '#39405c', { p: [x, 1.95, 0] }).add(new BoxGeometry(3.9, 0.4, 2.1), C.jaune, { p: [x, 2.6, 0] }).add(new BoxGeometry(3.4, 0.18, 1.5), '#8f99a6', { p: [x, 2.88, 0] });
    for (const d of [-1.2, 0, 1.2]) for (const s of [-1, 1]) k.add(new BoxGeometry(0.08, 0.95, 0.03), '#d9dde2', { p: [x + d, 1.95, s * 1.045] });
  }
  for (const x of [-2.05, 2.05]) k.add(new BoxGeometry(0.3, 2.1, 1.8), '#3a3f58', { p: [x, 1.6, 0] });
  k.add(new BoxGeometry(12, 0.3, 1.9), '#3a3f58', { p: [0, 0.3, 0] });
  for (const s of [-1, 1]) k.ball('#fff6d0', 0.12, { p: [6.05, 0.8, s * 0.7] });
  return k;
}

/* ---- Construction -------------------------------------------------------- */

export interface StreetView {
  group: Group;
  update: (o: { minute: number; weather: WeatherId; time: number; clock: number; van: number; nextVan: number | null; eye: { x: number; z: number }; dt: number; /** Joueurs dans la rue : les voitures les laissent traverser. */ walkers: { x: number; z: number }[] }) => void;
  /** Couleur du ciel au ras des toits : celle du brouillard. */
  horizon: Color;
  /** Le tram passe : pour faire tinter sa cloche. */
  tramAt: () => number | null;
  /** Il neige ? */
  snowing: () => boolean;
  dispose: () => void;
}

/** Plaques de rue des villes qui ont leur mot à dire. */
const PLATES: Partial<Record<City['id'], string>> = {
  bruxelles: 'Rue de la Drache · Drachestraat', cote: 'Digue de Mer · Zeedijk', eupen: 'Regenstraße', gand: 'Regenstraat',
  dinant: 'Quai du Saxophone', spa: 'Rue des Sources', binche: 'Rue des Tambours', lln: 'Rue du Blocus',
};

/** `crossing` : le passage piéton de la place est construit. */
export function buildStreet(size: number, place: City, crossing = false): StreetView {
  const group = new Group();
  const W = shopWidth(size);
  const right = W + 50;
  const trash: (BufferGeometry | Material | Texture)[] = [];
  const own = <T extends BufferGeometry | Material | Texture>(x: T): T => { trash.push(x); return x; };
  const add = (g: BufferGeometry, m: Material, parent: Group = group) => { const mesh = new Mesh(own(g), m); parent.add(mesh); return mesh; };
  const kitInto = (k: Kit, parent: Group = group) => { for (const [look, g] of Object.entries(k.build())) add(g, look === 'mat' ? outdoor : look === 'glow' ? glow : glass, parent); };
  const sign = (w: number, h: number, p: [number, number, number], turn: number, draw: (g: CanvasRenderingContext2D, w: number, h: number) => void, parent: Group = group) => {
    const m = outdoorMap(own(paint(Math.round((w / h) * 160), 160, draw)), { transparent: true });
    trash.push(m);
    const mesh = add(new PlaneGeometry(w, h), m, parent);
    mesh.position.set(...p);
    mesh.rotation.y = turn;
    return mesh;
  };

  /* Ciel et nuages */
  const skyMat = own(new ShaderMaterial({
    side: BackSide, depthWrite: false, fog: false, uniforms: { top: { value: new Color() }, low: { value: new Color() } },
    vertexShader: 'varying float h; void main(){ h = normalize(position).y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
    fragmentShader: 'uniform vec3 top; uniform vec3 low; varying float h; void main(){ gl_FragColor = vec4(mix(low, top, smoothstep(-.02,.55,h)),1.); }',
  }));
  const dome = add(new SphereGeometry(120, 24, 16), skyMat);
  dome.renderOrder = -10;
  const cloudMap = own(paint(512, 220, (g, w, h) => {
    const rnd = seeded('nuage');
    g.fillStyle = '#fff';
    g.strokeStyle = '#1a1d3355';
    g.lineWidth = 7;
    const puffs = Array.from({ length: 9 }, (_, i) => [w * (0.14 + i * 0.09), h * (0.62 - Math.sin((i / 8) * Math.PI) * 0.24 - rnd() * 0.06), h * (0.17 + Math.sin((i / 8) * Math.PI) * 0.13)]);
    for (const pass of [0, 1]) for (const [x, y, r] of puffs) { g.beginPath(); g.arc(x, y, r, 0, 7); if (pass) g.fill(); else g.stroke(); }
    g.fillRect(w * 0.14, h * 0.6, w * 0.72, h * 0.2);
    g.globalCompositeOperation = 'source-atop';
    g.fillStyle = 'rgba(120,145,185,.28)';
    g.fillRect(0, h * 0.68, w, h);
  }));
  const cloudMat = own(new MeshBasicMaterial({ map: cloudMap, transparent: true, depthWrite: false, fog: false }));
  const clouds = Array.from({ length: 9 }, (_, i) => {
    const m = add(new PlaneGeometry(1, 0.43), cloudMat);
    const s = 20 + ((i * 7) % 5) * 5;
    m.scale.set(s, s, 1);
    m.renderOrder = -9;
    m.userData = { x: -90 + i * 24, y: 24 + ((i * 5) % 4) * 7, z: 74 + (i % 3) * 8 };
    return m;
  });

  /* Sols */
  const ground = new Quads().quad([LEFT, 0, SIDEWALK.z1], [right - LEFT, 0, 0], [0, 0, -(SIDEWALK.z1 - DEPTH - 0.05)], '#e6dfd2', [1.1, 1.1]).quad([LEFT, 0, HOUSES_Z], [right - LEFT, 0, 0], [0, 0, -(HOUSES_Z - ROAD_END)], '#e6dfd2', [1.1, 1.1]);
  add(ground.build(), paving());
  add(new Quads().quad([LEFT, -0.12, ROAD_END], [right - LEFT, 0, 0], [0, 0, -(ROAD_END - SIDEWALK.z1)], '#d9dde4', [0.95, 0.95]).build(), cobble());
  const kerb = new Kit();
  for (const z of [SIDEWALK.z1, ROAD_END]) for (let x = LEFT; x < right; x += 1.5) kerb.add(new BoxGeometry(1.47, 0.16, 0.2), '#a8a9ad', { p: [x + 0.75, -0.06, z + (z === ROAD_END ? 0.1 : -0.1)] });
  if (place.tram) for (const z of [15.6, 17]) kerb.add(new BoxGeometry(right - LEFT, 0.02, 0.07), '#8f99a6', { p: [(LEFT + right) / 2, -0.115, z] });
  kitInto(kerb);

  /* Maisons : en face, et de chaque côté de chez nous */
  const q = new Quads();
  const k = new Kit();
  const [lit, dark] = [new Kit(), new Kit()];
  const across = row(LEFT, right, HOUSES_Z, -1, place.facades, `${place.id}-face`, [SQUARE.x0, SQUARE.x1]);
  for (const h of [...across, ...row(LEFT, right, DEPTH + WALL, 1, place.facades, `${place.id}-cote`, [-WALL, W + WALL])]) {
    house(q, k, lit, dark, h);
    if (h.shop) {
      const colors = [C.tomate, C.vert, C.nuit, '#7a4e2c', C.cobalt];
      sign(Math.min(h.w - 0.7, 3.4), 0.46, [h.x, 2.92, h.z + h.face * 0.14], h.face > 0 ? 0 : Math.PI, (g, w, hh) => { rounded(g, 4, 4, w - 8, hh - 8, 18, colors[Math.abs(Math.round(h.x * 7)) % colors.length], C.papier, 7); fit(g, h.shop!, 24, 18, w - 48, hh - 36, { color: C.papier, lines: 1 }); });
    }
  }
  add(q.build(), brick());
  add(lit.build().mat!, windowLit);
  add(dark.build().mat!, windowDark);

  /* Mobilier urbain */
  const lampHeads = new Kit();
  for (let x = -20; x < right - 10; x += 9) for (const z of [11.72, 19]) {
    if (z < 15 && x > W + 30) continue;
    k.cyl('#2c4a44', 0.06, 0.09, 0.5, { p: [x, 0.25, z] }).cyl('#2c4a44', 0.035, 0.045, 3.3, { p: [x, 2, z] }).cone('#2c4a44', 0.24, 0.22, { p: [x, 4.12, z] }).cyl('#2c4a44', 0.16, 0.1, 0.06, { p: [x, 3.66, z] });
    lampHeads.cyl('#ffffff', 0.2, 0.13, 0.34, { p: [x, 3.85, z] });
  }
  const lampMat = own(new MeshBasicMaterial({ color: '#cfd6dd' }));
  add(lampHeads.build().mat!, lampMat);
  const rndTree = seeded(`${place.id}arbres`);
  for (let x = -14.5; x < right - 8; x += 9) {
    // Rien devant la place : on doit la voir depuis le magasin.
    if (x > SQUARE.x0 - 1 && x < SQUARE.x1 + 1) continue;
    const z = 19.6;
    k.cyl('#7a5638', 0.1, 0.15, 2.3, { p: [x, 1.15, z] });
    for (let i = 0; i < 5; i++) k.ball(pickOne(['#4f9a58', '#5eaa63', '#3f8a50'], rndTree), 0.62 + rndTree() * 0.28, { p: [x + (rndTree() - 0.5) * 1.1, 2.75 + rndTree() * 1.1, z + (rndTree() - 0.5) * 0.9] });
    k.add(new BoxGeometry(1, 0.05, 1), '#6b5a48', { p: [x, 0.01, z] });
  }
  // Boîte aux lettres rouge, banc, vélos
  const px = W + 1.5;
  k.add(new BoxGeometry(0.46, 0.72, 0.36), C.tomate, { p: [px, 1.15, 9.1] }).cyl(C.tomate, 0.05, 0.05, 0.8, { p: [px, 0.4, 9.1] }).add(new CylinderGeometry(0.23, 0.23, 0.36, 18, 1, false, -Math.PI / 2, Math.PI).rotateX(Math.PI / 2).rotateZ(Math.PI / 2), C.tomate, { p: [px, 1.51, 9.1] }).add(new BoxGeometry(0.3, 0.035, 0.02), C.encre, { p: [px, 1.38, 9.285] });
  sign(0.34, 0.14, [px, 1.16, 9.29], 0, (g, w, h) => { rounded(g, 3, 3, w - 6, h - 6, 16, C.papier); fit(g, 'LETTRES', 20, 16, w - 40, h - 32, { color: C.tomate, lines: 1 }); });
  const bx = W + 4.2;
  for (let i = 0; i < 3; i++) k.add(new BoxGeometry(1.7, 0.04, 0.11), C.bois, { p: [bx, 0.46, 9 + i * 0.14] }).add(new BoxGeometry(1.7, 0.1, 0.03), C.bois, { p: [bx, 0.62 + i * 0.14, 8.95 - i * 0.02] });
  for (const s of [-1, 1]) k.add(new BoxGeometry(0.06, 0.46, 0.42), '#2c4a44', { p: [bx + s * 0.7, 0.23, 9.13] }).add(new BoxGeometry(0.06, 0.5, 0.05), '#2c4a44', { p: [bx + s * 0.7, 0.7, 8.92] });
  for (let i = 0; i < 2; i++) {
    const [x, c] = [W + 6.1 + i * 0.85, [C.vert, C.tomate][i]];
    const z = 9.05;
    for (const d of [-0.5, 0.5]) k.add(new TorusGeometry(0.33, 0.022, 6, 24), '#23263a', { p: [x + d, 0.34, z] });
    const bar = (x0: number, y0: number, x1: number, y1: number, r = 0.02) => k.add(new CylinderGeometry(r, r, Math.hypot(x1 - x0, y1 - y0), 6).rotateZ(Math.atan2(y1 - y0, x1 - x0) - Math.PI / 2), c, { p: [x + (x0 + x1) / 2, (y0 + y1) / 2, z] });
    bar(-0.5, 0.34, -0.15, 0.78); bar(-0.5, 0.34, 0, 0.32); bar(0, 0.32, -0.15, 0.85); bar(0, 0.32, 0.38, 0.8); bar(-0.15, 0.78, 0.38, 0.8); bar(0.5, 0.34, 0.36, 0.95);
    k.add(new BoxGeometry(0.22, 0.05, 0.12), '#23263a', { p: [x - 0.16, 0.89, z] }).add(new CylinderGeometry(0.014, 0.014, 0.42, 6).rotateX(Math.PI / 2), '#23263a', { p: [x + 0.35, 0.97, z] });
  }
  // Le nom de la rue, dans la langue du coin.
  const plate = PLATES[place.id] ?? 'Rue de la Drache';
  sign(1.5, 0.3, [-1.5, 2.84, DEPTH + WALL + 0.14], 0, (g, w, h) => { rounded(g, 3, 3, w - 6, h - 6, 12, C.cobalt, C.papier, 8); fit(g, plate, 26, 16, w - 52, h - 32, { color: C.papier, lines: 2 }); });

  /* Bulle à papier */
  const binGroup = new Group();
  binGroup.position.set(BIN.x, 0, BIN.z);
  group.add(binGroup);
  kitInto(new Kit().add(new SphereGeometry(0.5, 22, 14).scale(BIN.w, 1.3, BIN.d), '#2f6fd0', { p: [0, 0.68, 0] }).cyl('#27467f', 0.4, 0.44, 0.16, { p: [0, 0.08, 0] }).add(new BoxGeometry(0.44, 0.12, 0.2), C.encre, { p: [0, 0.98, 0.3] }).add(new TorusGeometry(0.1, 0.018, 6, 16), C.metal, { p: [0, 1.38, 0] }), binGroup);
  sign(0.5, 0.2, [0, 0.66, 0.437], 0, (g, w, h) => { rounded(g, 3, 3, w - 6, h - 6, 16, C.papier, C.encre, 5); emoji(g, '♻️', h * 0.55, h * 0.5, h * 0.5); fit(g, 'Papier Carton', h * 0.95, 14, w - h * 1.1, h - 28, { lines: 2 }); }, binGroup);

  /* Fritkot */
  const frit = new Group();
  frit.position.set(FRITKOT.x, 0, FRITKOT.z);
  group.add(frit);
  const fk = new Kit();
  const [fw, fd] = [FRITKOT.w, FRITKOT.d];
  fk.add(new BoxGeometry(fw, 1.05, fd), C.papier, { p: [0, 0.68, 0] }).add(new BoxGeometry(fw, 0.5, fd), C.papier, { p: [0, 2.35, 0] }).add(new BoxGeometry(fw, 1.1, 0.08), '#f3e3c3', { p: [0, 1.65, -fd / 2 + 0.04] });
  for (const s of [-1, 1]) fk.add(new BoxGeometry(0.1, 1.1, fd), C.papier, { p: [s * (fw / 2 - 0.05), 1.65, 0] });
  for (let i = 0; i < 9; i++) fk.add(new BoxGeometry(fw / 18, 1, 0.02), C.tomate, { p: [-fw / 2 + (i + 0.25) * (fw / 9) + 0.05, 0.68, fd / 2 + 0.005] });
  fk.add(new BoxGeometry(fw + 0.1, 0.06, 0.42), C.metal, { p: [0, 1.22, fd / 2 + 0.08] }).add(new BoxGeometry(fw + 0.24, 0.1, fd + 0.24), C.tomate, { p: [0, 2.64, 0] });
  for (let i = 0; i < 12; i++) fk.add(new BoxGeometry((fw + 0.2) / 12, 0.02, 0.85), i % 2 ? C.papier : C.tomate, { p: [-fw / 2 - 0.1 + ((fw + 0.2) / 12) * (i + 0.5), 2.25, fd / 2 + 0.4], r: [0.32, 0, 0] });
  fk.add(new BoxGeometry(fw - 0.3, 0.04, 0.3), C.metal, { p: [0, 1.25, -0.35] });
  for (const x of [-0.9, -0.4]) fk.add(new BoxGeometry(0.36, 0.14, 0.26), '#e9b949', { p: [x, 1.33, -0.35] });
  // Cornet géant sur le toit
  fk.add(new CylinderGeometry(0.4, 0.16, 0.8, 4).rotateY(Math.PI / 4), C.tomate, { p: [0, 3.1, 0.1] });
  for (let i = 0; i < 16; i++) fk.add(new BoxGeometry(0.075, 0.72, 0.075), i % 3 ? '#ffd24a' : '#f2b632', { p: [Math.sin(i * 2.4) * 0.2, 3.55 + (i % 4) * 0.07, 0.1 + Math.cos(i * 2.4) * 0.2], r: [Math.cos(i * 2.4) * 0.22, 0, -Math.sin(i * 2.4) * 0.22] });
  for (let i = 0; i < 8; i++) fk.ball('#fff3c4', 0.045, { p: [-fw / 2 + 0.2 + i * ((fw - 0.4) / 7), 2.12, fd / 2 + 0.12] }, 'glow');
  kitInto(fk, frit);
  sign(2.5, 0.42, [0, 2.4, fd / 2 + 0.01], 0, (g, w, h) => { rounded(g, 4, 4, w - 8, h - 8, 20, C.jaune, C.encre, 8); fit(g, 'Fritkot Chez Fernand', 30, 16, w - 60, h - 32, { color: C.tomate, lines: 1 }); }, frit);
  sign(0.62, 0.78, [fw / 2 - 0.42, 0.7, fd / 2 + 0.03], 0, (g, w, h) => { rounded(g, 3, 3, w - 6, h - 6, 8, '#26362f', C.bois, 7); ['Petite frite', 'Grande frite', 'Sauce andalouse', 'Boulet'].forEach((t, i) => fit(g, t, 12, 10 + i * (h / 4.4), w - 24, h / 5, { color: C.papier, lines: 1, align: 'left' })); }, frit);
  kitInto(k);

  /* Circulation */
  const van = new Group();
  kitInto(vanKit(), van);
  for (const s of [1, -1]) sign(2.3, 0.62, [-0.45, 1.5, s * 0.945], s > 0 ? 0 : Math.PI, (g, w, h) => { emoji(g, '📦', h * 0.6, h * 0.5, h * 0.7); fit(g, 'Livré à temps, non peut-être !', h * 1.15, 8, w - h * 1.3, h - 16, { color: C.nuit, lines: 2 }); }, van);
  van.visible = false;
  group.add(van);
  const cars = ['#d8392b', '#3a86ff', '#f4f4f0', '#2f7d5b', '#23263a'].map((c, i) => {
    const g = new Group();
    kitInto(carKit(c), g);
    group.add(g);
    return { g, lane: i % 2 ? 1 : -1, period: 41 + i * 9.5, clock: i * 17, v: 7 + (i % 3) };
  });
  // Voitures garées en face
  const parked = new Group();
  for (const [x, c] of [[-16, '#8ecae6'], [-8.5, '#e9c46a'], [23, '#b5838d'], [30, '#6c757d']] as const) { const g = new Group(); kitInto(carKit(c), g); g.position.set(x, -0.12, 17.7); parked.add(g); }
  if (!place.tram) group.add(parked);
  let tram: Group | null = null;
  if (place.tram) { tram = new Group(); kitInto(tramKit(), tram); sign(1.6, 0.3, [6.08, 2.62, 0], Math.PI / 2, (g, w, h) => { g.fillStyle = C.encre; g.fillRect(0, 0, w, h); fit(g, '81  Fritland', 8, 10, w - 16, h - 20, { color: '#ffb703', lines: 1 }); }, tram); group.add(tram); }
  const TRAM_EVERY = 74;
  let tramX: number | null = null;
  let tramClock = 0;
  /** Secondes depuis que la camionnette a redémarré. */
  let leaving = 0;
  /** Le passage piéton est surélevé : les voitures montent dessus. */
  const hump = (x: number) => { const k = Math.max(0, 1 - Math.max(CROSSING.x0 - x, x - CROSSING.x1, 0) / 1.5); return -0.12 + (crossing ? 0.1 * k : 0); };

  /* Pluie et neige : des traits et des flocons qui retombent sans cesse devant la caméra */
  const DROPS = 1500;
  const rnd = seeded('drache');
  const rainPos: number[] = [];
  const rainEnd: number[] = [];
  const snowPos: number[] = [];
  for (let i = 0; i < DROPS; i++) {
    const p = [rnd(), rnd(), rnd()];
    rainPos.push(...p, ...p);
    rainEnd.push(0, 1);
    snowPos.push(...p);
  }
  const fall = { time: { value: 0 }, eye: { value: 0 }, amount: { value: 0 }, near: { value: DEPTH + 0.75 } };
  const SPAN = '#define SX 34.\n#define SY 9.\n#define SZ 11.5\n';
  const rainMat = own(new ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: fall,
    vertexShader: `${SPAN}attribute float tail; uniform float time; uniform float eye; uniform float near; varying float fade; attribute float rank; uniform float amount; void main(){
      float y = mod(position.y * SY - time * (11. + position.x * 3.), SY);
      vec3 p = vec3(eye + mod(position.x * SX - eye + SX * .5, SX) - SX * .5 + tail * .035, y + tail * .34, near + position.z * SZ);
      fade = step(rank, amount); gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); }`,
    fragmentShader: 'varying float fade; void main(){ if (fade < .5) discard; gl_FragColor = vec4(.86,.92,1.,.5); }',
  }));
  const rainGeo = new BufferGeometry();
  rainGeo.setAttribute('position', new Float32BufferAttribute(rainPos, 3));
  rainGeo.setAttribute('tail', new Float32BufferAttribute(rainEnd, 1));
  rainGeo.setAttribute('rank', new Float32BufferAttribute(Array.from({ length: DROPS * 2 }, (_, i) => Math.floor(i / 2) / DROPS), 1));
  const rain = new LineSegments(own(rainGeo), rainMat);
  const snowMat = own(new ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: fall,
    vertexShader: `${SPAN}uniform float time; uniform float eye; uniform float near; void main(){
      float y = mod(position.y * SY - time * (.9 + position.x * .6), SY);
      vec3 p = vec3(eye + mod(position.x * SX - eye + SX * .5, SX) - SX * .5 + sin(time + position.y * 40.) * .25, y, near + position.z * SZ + cos(time * .8 + position.x * 30.) * .2);
      vec4 v = viewMatrix * vec4(p, 1.); gl_PointSize = 26. / max(1., -v.z) * (1. + position.z); gl_Position = projectionMatrix * v; }`,
    fragmentShader: 'void main(){ if (length(gl_PointCoord - .5) > .5) discard; gl_FragColor = vec4(1.,1.,1.,.92); }',
  }));
  const snowGeo = new BufferGeometry();
  snowGeo.setAttribute('position', new Float32BufferAttribute(snowPos, 3));
  const snow = new Points(own(snowGeo), snowMat);
  rain.frustumCulled = snow.frustumCulled = false;
  group.add(rain, snow);
  const whiteRoad = add(new PlaneGeometry(right - LEFT, 3.1).rotateX(-Math.PI / 2), own(new MeshLambertMaterial({ color: '#f4f8ff', transparent: true, opacity: 0.75 })));
  whiteRoad.position.set((LEFT + right) / 2, 0.006, 19.9);
  const whiteWalk = add(new PlaneGeometry(right - LEFT, 0.9).rotateX(-Math.PI / 2), whiteRoad.material as Material);
  whiteWalk.position.set((LEFT + right) / 2, 0.006, 11.5);

  const tint = new Color();
  return {
    group,
    horizon: skyMat.uniforms.low.value as Color,
    tramAt: () => tramX,
    snowing: () => snow.visible,
    update({ minute, weather, time, clock, van: last, nextVan, eye, dt, walkers }) {
      const h = minute / 60;
      let i = 1;
      while (i < HOURS.length - 1 && HOURS[i][0] < h) i++;
      const [[h0, s0], [h1, s1]] = [HOURS[i - 1], HOURS[i]];
      const t = Math.max(0, Math.min(1, (h - h0) / (h1 - h0)));
      const mood = MOOD[weather];
      const night = s0.night + (s1.night - s0.night) * t;
      const veil = mood.k * (1 - night * 0.75);
      const [top, low] = [skyMat.uniforms.top.value as Color, skyMat.uniforms.low.value as Color];
      lerp(top, s0.top, s1.top, t).lerp(a.set(mood.top), veil);
      lerp(low, s0.low, s1.low, t).lerp(a.set(mood.low), veil);
      lerp(tint, s0.tint, s1.tint, t).multiply(a.set(mood.tint));
      for (const m of street) m.color.copy(tint);
      windowLit.color.set('#3c4a6b').lerp(a.set('#ffd98a'), Math.min(1, night * 1.15 + veil * 0.25));
      windowDark.color.set('#3c4a6b').lerp(a.set('#151a33'), night);
      lampMat.color.set('#cfd6dd').lerp(a.set('#ffedb0'), night > 0.3 || weather === 'brouillard' ? 1 : 0);
      cloudMat.color.set(mood.cloud).lerp(a.set('#3a4272'), night * 0.8);
      for (const m of clouds) { const { x, y, z } = m.userData as { x: number; y: number; z: number }; m.position.set(((x + time * 0.35 + 110) % 220) - 110 + eye.x * 0.6, y, z); m.lookAt(eye.x, 1.6, eye.z); }
      dome.position.set(eye.x, 0, eye.z);

      fall.time.value = time;
      fall.eye.value = eye.x;
      fall.amount.value = mood.rain;
      rain.visible = mood.rain > 0;
      snow.visible = mood.snow > 0;
      whiteRoad.visible = whiteWalk.visible = mood.snow > 0;

      // Camionnette : elle arrive juste avant de déposer les cartons, puis s'en va.
      const since = clock - last;
      const until = nextVan === null ? Infinity : nextVan - clock;
      const stop = 4.4;
      const busy = walkers.some(onCrossing);
      if (until < 3.2) { const u = until / 3.2; van.visible = true; leaving = 0; van.position.set(stop - u * u * 34, -0.12, 13.15); } else if (since < 2.2) { van.visible = true; leaving = 0; van.position.set(stop, -0.12, 13.15); } else if (van.visible) {
        // Elle repart, mais pas sur les pieds de quelqu'un.
        if (!busy || stop + leaving * leaving * 2.1 > CROSSING.x0) leaving += dt;
        const x = stop + leaving * leaving * 2.1;
        van.position.set(x, x > CROSSING.x0 - 2 && x < CROSSING.x1 + 2 ? hump(x) : -0.12, 13.15);
        if (leaving > 4.3) van.visible = false;
      }
      /** Allure d'un véhicule : il freine avant le passage piéton, et derrière celui qui le précède. */
      const pace = (front: number, way: 1 | -1, others: number[]) => {
        const gaps = others.map((o) => (o - front) * way).filter((g) => g > -1);
        if (busy) { const line = way > 0 ? CROSSING.x0 - 1.2 - front : front - CROSSING.x1 - 1.2; if (line > -0.6) gaps.push(line); }
        return Math.max(0, Math.min(1, Math.min(...gaps, 9) / 4));
      };
      const onRoad = (x: number) => x < right + 4 && x > LEFT - 8;
      const at = (c: (typeof cars)[number]) => { const u = (c.clock % c.period) * c.v - 48; return c.lane < 0 ? u : right - 2 - (u + 46); };
      for (const c of cars) {
        const way = c.lane < 0 ? 1 : -1;
        const x = at(c);
        // L'arrière des voitures devant, dans la même file.
        const ahead = cars.flatMap((o) => (o !== c && o.lane === c.lane && onRoad(at(o)) && (at(o) - x) * way > 0 ? [at(o) - way * 2.4] : []));
        // Quand la camionnette est attendue, personne d'autre ne s'engage dans sa file.
        if (!(c.lane < 0 && x < LEFT - 8 && (until < 12 || van.visible))) c.clock += dt * pace(x + way * 1.9, way, ahead);
        const now = at(c);
        c.g.visible = onRoad(now) && !(c.lane < 0 && van.visible);
        c.g.position.set(now, hump(now), c.lane < 0 ? 13.35 : place.tram ? 16.3 : 15.6);
        c.g.rotation.y = c.lane < 0 ? 0 : Math.PI;
        if (tram && c.lane > 0) c.g.visible = false;
      }
      if (tram) {
        const x0 = right + 8 - (tramClock % TRAM_EVERY) * 6.5;
        tramClock += dt * pace(x0 - 6.1, -1, []);
        const x = right + 8 - (tramClock % TRAM_EVERY) * 6.5;
        tram.visible = x > LEFT - 10;
        tramX = tram.visible ? x : null;
        tram.position.set(x, -0.12, 16.3);
        tram.rotation.y = Math.PI;
      }
    },
    dispose: () => { for (const x of trash) { if (x instanceof MeshLambertMaterial) street.delete(x); x.dispose(); } },
  };
}
export const fogOf = (weather: WeatherId) => MOOD[weather].fog;
