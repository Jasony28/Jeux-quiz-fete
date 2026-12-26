/**
 * Pièces en volume. Repère de la tête : crâne = boule de rayon 1 centrée en (0, 0, 0), visage vers +z.
 * Repère du corps : pieds en y = 0, hanches vers 1,55, épaules vers 2,85.
 */
import { BufferGeometry, Float32BufferAttribute, SphereGeometry } from 'three';
import type { Look } from '../../utils/look';
import type { At, Kit } from './kit';

const OR = '#ffcf5c';
const ROUGE = '#c62f3f';
const BLANC = '#fbf7ee';
const NOIR = '#22242c';
const LIGHTS = ['#ff6b62', OR, '#45c98a', '#6cb8e6'];
type Piece = (k: Kit) => void;

/** Bord de chapeau, relevé sur les côtés ou non. */
function brim(k: Kit, color: string, r: number, y: number, curl = 0, inner = 0.9) {
  const g = new BufferGeometry();
  const pos: number[] = [];
  const at = (a: number, rad: number, dy: number) => [Math.sin(a) * rad, y + dy + curl * Math.max(0, rad - inner) * Math.sin(a) ** 2 * 1.4, Math.cos(a) * rad];
  const N = 40;
  for (let i = 0; i < N; i++) {
    const [a, b] = [(i / N) * Math.PI * 2, ((i + 1) / N) * Math.PI * 2];
    for (const [r0, y0, r1, y1] of [[inner, 0.05, (inner + r) / 2, 0.05], [(inner + r) / 2, 0.05, r, 0.02], [r, 0.02, r, -0.04], [r, -0.04, (inner + r) / 2, -0.03], [(inner + r) / 2, -0.03, inner, -0.03]])
      pos.push(...at(a, r0, y0), ...at(a, r1, y1), ...at(b, r1, y1), ...at(a, r0, y0), ...at(b, r1, y1), ...at(b, r0, y0));
  }
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  g.setAttribute('uv', new Float32BufferAttribute(new Float32Array((pos.length / 3) * 2), 2));
  k.add(g, color);
}
const headband = (k: Kit, color: string) => k.hoop(color, 1.07, 0.06);
const pair = (k: Kit, f: (side: 1 | -1) => void) => { f(1); f(-1); return k; };
const flower = (k: Kit, color: string, p: [number, number, number], s = 0.13) => {
  for (let i = 0; i < 5; i++) k.ball(color, s, { p: [p[0] + Math.cos(i * 1.257) * s, p[1] + Math.sin(i * 1.257) * s, p[2]] });
  k.ball(OR, s * 0.75, { p: [p[0], p[1], p[2] + s * 0.6] });
};

/** Chapeaux qui laissent les cheveux entiers. */
export const KEEP_HAIR = new Set(['tete-anniversaire', 'tete-lapin', 'tete-chat', 'tete-bois', 'tete-casque', 'tete-fleurs', 'tete-licorne', 'tete-aureole', 'tete-astronaute', 'tete-glace', 'tete-couronne']);

export const HATS3: Record<string, Piece> = {
  'tete-bonnet': (k) => {
    k.dome(ROUGE, 1.06, { p: [0, 0.38, -0.05], s: [1, 0.85, 1] }).ring(BLANC, 0.98, 0.17, { p: [0, 0.45, 0], r: [-0.12, 0, 0] });
    [[0.2, 1.15, 0.5], [0.5, 1.2, 0.42], [0.78, 1.05, 0.33], [0.98, 0.78, 0.25], [1.1, 0.48, 0.19]].forEach(([x, y, r]) => k.ball(ROUGE, r, { p: [x, y, -0.1] }));
    k.ball(BLANC, 0.24, { p: [1.17, 0.2, -0.05] });
  },
  'tete-pompon': (k) => k.dome('#2f7fa8', 1.07, { p: [0, 0.36, -0.05], s: [1, 0.95, 1] }).ring('#1f5f82', 0.98, 0.17, { p: [0, 0.45, 0], r: [-0.12, 0, 0] })
    .beads([BLANC], 16, 0.94, 0.08, { p: [0, 0.82, -0.05] }).ball(BLANC, 0.3, { p: [0, 1.55, -0.05] }),
  'tete-casquette': (k) => k.dome('#d64545', 1.07, { p: [0, 0.32, -0.04], s: [1, 0.86, 1] }).cyl('#8c1f2a', 0.78, 0.78, 0.1, { p: [0, 0.36, 1.02], r: [0.3, 0, 0], s: [1, 1, 1.05] }).ball('#a52d35', 0.09, { p: [0, 1.25, -0.04] }),
  'tete-bob': (k) => k.lathe('#e8d9a8', [[0.95, 0.4], [0.78, 1.05], [0.5, 1.15], [0, 1.17]]).ring('#3f8f62', 0.93, 0.07, { p: [0, 0.55, 0] }).lathe('#d6c284', [[1.42, 0.12], [1.4, 0.18], [0.93, 0.5], [0.9, 0.44], [1.42, 0.12]]),
  'tete-anniversaire': (k) => k.cone('#8f5cc2', 0.55, 1.35, { p: [0.05, 1.45, 0], r: [0, 0, -0.08] }).ring(OR, 0.44, 0.05, { p: [0.02, 1.05, 0] }).ring(OR, 0.24, 0.05, { p: [0.06, 1.55, 0] }).star(OR, 0.24, { p: [0.12, 2.18, 0] }).beads(LIGHTS, 6, 0.36, 0.07, { p: [0.04, 1.3, 0] }),
  'tete-beret': (k) => k.ball('#2b3350', 1.12, { p: [0.16, 0.76, -0.05], r: [0, 0, -0.14], s: [1, 0.36, 1] }).ring('#1b2138', 0.94, 0.1, { p: [0, 0.48, 0] }).pill('#1b2138', 0.05, 0.16, { p: [0.22, 1.2, -0.05] }),
  'tete-paille': (k) => { k.cyl('#f0d795', 0.88, 0.92, 0.75, { p: [0, 0.85, 0] }).cyl(ROUGE, 0.94, 0.94, 0.26, { p: [0, 0.66, 0] }); brim(k, '#e2c272', 1.5, 0.5); },
  'tete-toque': (k) => { k.cyl('#e8ecef', 0.96, 0.96, 0.4, { p: [0, 0.6, 0] }).cyl('#ffffff', 0.9, 0.9, 0.5, { p: [0, 1, 0] }).ball('#ffffff', 0.62, { p: [0, 1.5, 0] }); for (let i = 0; i < 7; i++) k.ball('#ffffff', 0.45, { p: [Math.sin(i * 0.9) * 0.72, 1.4, Math.cos(i * 0.9) * 0.72] }); },
  'tete-lapin': (k) => { headband(k, '#e08aa2'); pair(k, (s) => k.pill(BLANC, 0.24, 1.05, { p: [s * 0.5, 1.75, 0], r: [0, 0, -s * 0.18], s: [1, 1, 0.5] }).pill('#f4a9bc', 0.14, 0.85, { p: [s * 0.5, 1.72, 0.1], r: [0, 0, -s * 0.18], s: [1, 1, 0.4] })); },
  'tete-chat': (k) => { headband(k, NOIR); pair(k, (s) => k.cone(NOIR, 0.4, 0.75, { p: [s * 0.64, 1.15, 0], r: [0, 0, -s * 0.3], s: [1, 1, 0.5] }).cone('#f4a9bc', 0.24, 0.5, { p: [s * 0.63, 1.1, 0.14], r: [0, 0, -s * 0.3], s: [1, 1, 0.4] })); },
  'tete-bois': (k) => { headband(k, ROUGE); k.ball(OR, 0.12, { p: [0.3, 1.05, 0.08] }).ball(OR, 0.12, { p: [-0.3, 1.05, 0.08] }); pair(k, (s) => k.pill('#8a5a34', 0.1, 0.95, { p: [s * 0.62, 1.5, 0], r: [0, 0, -s * 0.3] }).pill('#8a5a34', 0.08, 0.4, { p: [s * 0.98, 1.6, 0], r: [0, 0, -s * 1.1] }).pill('#8a5a34', 0.08, 0.35, { p: [s * 0.55, 1.95, 0], r: [0, 0, s * 0.6] })); },
  'tete-melon': (k) => { k.dome('#33363f', 0.96, { p: [0, 0.5, 0], s: [1, 0.95, 1] }).cyl('#11131a', 0.98, 0.98, 0.22, { p: [0, 0.6, 0] }); brim(k, '#33363f', 1.35, 0.48, 0.35); },
  'tete-casque': (k) => { k.hoop('#2b2e38', 1.14, 0.1); pair(k, (s) => k.cyl('#e2505a', 0.36, 0.36, 0.26, { p: [s * 1.1, -0.1, 0], r: [0, 0, Math.PI / 2] }).cyl('#2b2e38', 0.24, 0.24, 0.32, { p: [s * 1.12, -0.1, 0], r: [0, 0, Math.PI / 2] })); },
  'tete-helice': (k) => k.dome('#3d7fd0', 1.07, { p: [0, 0.32, -0.04], s: [1, 0.86, 1] }).beads([OR, '#45c98a'], 8, 0.8, 0.14, { p: [0, 0.95, -0.04] }).cyl('#d64545', 0.78, 0.78, 0.1, { p: [0, 0.36, 1.02], r: [0.3, 0, 0] }).cyl('#444444', 0.04, 0.04, 0.4, { p: [0, 1.4, -0.04] })
    .ball('#45c98a', 0.42, { p: [-0.42, 1.6, -0.04], s: [1, 0.14, 0.34] }).ball('#ff6b62', 0.42, { p: [0.42, 1.6, -0.04], s: [1, 0.14, 0.34] }),
  'tete-cowboy': (k) => { k.lathe('#9b6234', [[0.96, 0.45], [0.86, 1.1], [0.72, 1.38], [0.4, 1.3], [0, 1.18]]).cyl('#5b3417', 0.97, 0.97, 0.22, { p: [0, 0.6, 0] }).star(OR, 0.17, { p: [0, 0.62, 0.98] }); brim(k, '#83502a', 1.75, 0.46, 0.75); },
  'tete-sombrero': (k) => { k.lathe('#e8b44c', [[0.94, 0.45], [0.7, 1.3], [0.42, 1.62], [0, 1.7]]).ring(ROUGE, 0.84, 0.07, { p: [0, 0.85, 0] }).ring('#1f8a62', 0.72, 0.06, { p: [0, 1.2, 0] }); brim(k, '#d99a2e', 2.05, 0.46, 0.3); k.beads(['#1f8a62', ROUGE, BLANC], 26, 1.75, 0.07, { p: [0, 0.6, 0] }); },
  'tete-fleurs': (k) => { k.ring('#3f8f62', 1.0, 0.09, { p: [0, 0.5, 0], r: [-0.2, 0, 0] }); for (let i = 0; i < 10; i++) { const a = i * 0.628; flower(k, ['#ff8fa8', BLANC, '#c79bf0'][i % 3], [Math.sin(a) * 1.05, 0.52 + Math.cos(a) * 0.2, Math.cos(a) * 1.05]); } },
  'tete-cadeau': (k) => { k.box('#1b7a56', 1.5, 1, 1.5, { p: [0, 0.95, 0] }).box('#24996d', 1.66, 0.3, 1.66, { p: [0, 1.4, 0] }).box(OR, 0.3, 1.34, 1.7, { p: [0, 0.93, 0] }).box(OR, 1.7, 1.34, 0.3, { p: [0, 0.93, 0] }); pair(k, (s) => k.hoop(OR, 0.26, 0.08, { p: [s * 0.3, 1.78, 0], r: [0, 0, 0] }, Math.PI * 2)); },
  'tete-pirate': (k) => k.dome('#23252e', 1, { p: [0, 0.4, 0], s: [1, 0.7, 1] }).dome('#23252e', 1.12, { p: [0, 0.42, 0.42], s: [1.5, 1.05, 0.55] }).hoop(OR, 1.12, 0.055, { p: [0, 0.42, 0.42], s: [1.5, 1.05, 1] }).ball(BLANC, 0.25, { p: [0, 0.95, 0.98], s: [1, 1, 0.5] }).box(BLANC, 0.24, 0.16, 0.12, { p: [0, 0.71, 1.02] }).ball(NOIR, 0.07, { p: [-0.09, 0.96, 1.1] }).ball(NOIR, 0.07, { p: [0.09, 0.96, 1.1] }),
  'tete-hautforme': (k) => { k.cyl('#2a2c36', 0.96, 0.82, 1.5, { p: [0, 1.2, 0] }).cyl(ROUGE, 0.88, 0.86, 0.3, { p: [0, 0.68, 0] }); brim(k, '#2a2c36', 1.4, 0.5, 0.3, 0.8); },
  'tete-viking': (k) => { k.dome('#98a3ad', 1.08, { p: [0, 0.3, 0] }).ring('#c08a3a', 1.04, 0.12, { p: [0, 0.42, 0] }).hoop('#c08a3a', 1.08, 0.1, { p: [0, 0.3, 0], r: [0, Math.PI / 2, 0] }).beads(['#f7dfa0'], 10, 1.12, 0.07, { p: [0, 0.42, 0] }); pair(k, (s) => k.cyl('#f1e6cd', 0.2, 0.3, 0.5, { p: [s * 1.2, 0.85, 0], r: [0, 0, -s * 1.1] }).cyl('#f1e6cd', 0.12, 0.21, 0.45, { p: [s * 1.5, 1.12, 0], r: [0, 0, -s * 0.5] }).cone('#f1e6cd', 0.13, 0.5, { p: [s * 1.57, 1.55, 0], r: [0, 0, s * 0.12] })); },
  'tete-sorcier': (k) => { k.cyl('#4a3a8c', 0.5, 0.96, 1, { p: [0, 0.95, 0] }).cyl('#4a3a8c', 0.22, 0.5, 0.65, { p: [0.1, 1.75, 0], r: [0, 0, -0.18] }).cone('#4a3a8c', 0.23, 0.6, { p: [0.38, 2.15, 0], r: [0, 0, -0.95] }).cyl(OR, 0.92, 0.97, 0.2, { p: [0, 0.58, 0] }).star(OR, 0.17, { p: [-0.2, 1.05, 0.76] }).star(OR, 0.13, { p: [0.18, 1.45, 0.58] }); brim(k, '#392c70', 1.65, 0.48); },
  'tete-dinde': (k) => { k.cyl('#dfe6ea', 1.4, 1.2, 0.12, { p: [0, 0.6, 0] }).ball('#b86a26', 0.88, { p: [0, 1.15, 0], s: [1.12, 0.78, 1] }).ball('#c97c34', 0.5, { p: [0, 1.5, 0.28], s: [1.2, 0.7, 1] }); pair(k, (s) => k.pill('#a65d1f', 0.23, 0.5, { p: [s * 1, 1.35, 0.25], r: [0, 0, -s * 0.9] }).pill(BLANC, 0.1, 0.35, { p: [s * 1.42, 1.68, 0.25], r: [0, 0, -s * 0.9] })); k.beads(['#45c98a', '#d64545'], 14, 1.15, 0.12, { p: [0, 0.72, 0] }); },
  'tete-sapin': (k) => { [[1.1, 0.95, 0.85], [0.85, 0.85, 1.4], [0.58, 0.8, 1.92]].forEach(([r, h, y]) => k.cone('#1f8a5a', r, h, { p: [0, y, 0] })); k.beads(LIGHTS, 9, 0.92, 0.1, { p: [0, 0.62, 0] }, 'glow').beads(LIGHTS, 7, 0.68, 0.09, { p: [0, 1.18, 0] }, 'glow').star(OR, 0.26, { p: [0, 2.42, 0] }, 'glow'); },
  'tete-licorne': (k) => { k.cone('#ffe3a1', 0.24, 1.25, { p: [0, 1.5, 0.3], r: [0.2, 0, 0] }); [1.12, 1.38, 1.62].forEach((y, i) => k.ring('#e39ac0', 0.2 - i * 0.05, 0.035, { p: [0, y, 0.24 + i * 0.05], r: [0.2, 0, 0.25] })); pair(k, (s) => k.cone(BLANC, 0.24, 0.55, { p: [s * 0.65, 1.05, 0], r: [0, 0, -s * 0.35], s: [1, 1, 0.5] })); },
  'tete-aureole': (k) => k.ring('#ffe58a', 0.72, 0.09, { p: [0, 1.6, 0], r: [0.12, 0, 0] }, Math.PI * 2, 'glow'),
  'tete-astronaute': (k) => k.ball('#bfe6ff', 1.38, { p: [0, 0.08, 0] }, 'glass').ring('#eef2f5', 0.85, 0.2, { p: [0, -1, 0] }).hoop('#eef2f5', 1.38, 0.1, { p: [0, 0.08, -0.1] }, Math.PI * 2).cyl('#cfd7dd', 0.04, 0.04, 0.6, { p: [1.1, 1.2, 0], r: [0, 0, -0.6] }).ball('#ff6b62', 0.12, { p: [1.3, 1.5, 0] }, 'glow'),
  'tete-glace': (k) => { k.cyl('#a9e4ff', 1.0, 0.94, 0.3, { p: [0, 0.6, 0] }); for (let i = 0; i < 11; i++) { const a = i * 0.571; k.cone(i % 2 ? '#e9faff' : '#a9e4ff', 0.19, i % 2 ? 0.75 : 1.2, { p: [Math.sin(a) * 0.92, i % 2 ? 1 : 1.2, Math.cos(a) * 0.92], r: [Math.cos(a) * 0.15, 0, -Math.sin(a) * 0.15] }); } },
  'tete-couronne': (k) => { k.cyl(OR, 1.04, 0.95, 0.5, { p: [0, 0.75, 0] }).ring('#d9952b', 0.99, 0.09, { p: [0, 0.52, 0] }); for (let i = 0; i < 8; i++) { const a = i * 0.785; const p = [Math.sin(a) * 0.98, 1.2, Math.cos(a) * 0.98] as [number, number, number]; k.cone(OR, 0.26, 0.65, { p }).ball(i % 2 ? '#6cb8e6' : '#e2505a', 0.12, { p: [p[0] * 1.02, 1.56, p[2] * 1.02] }).ball(i % 2 ? '#e2505a' : '#45c98a', 0.1, { p: [p[0] * 1.06, 0.78, p[2] * 1.06] }); } },
};

/* ---- Cheveux ------------------------------------------------------- */

/** Calotte inclinée vers l'arrière : front dégagé, nuque couverte. `low` : jusqu'où elle descend. */
function scalp(k: Kit, c: string, r = 1.07, low = 0.56, tilt = -0.5) {
  k.add(new SphereGeometry(r, 30, 18, 0, Math.PI * 2, 0, Math.PI * low), c, { r: [tilt, 0, 0] });
}
/** `top` : mèches qui dépassent, cachées sous un chapeau. */
export const HAIR3: Record<Look['hair'], { base?: (k: Kit, c: string) => void; top?: (k: Kit, c: string) => void }> = {
  chauve: {},
  degarni: { base: (k, c) => { pair(k, (s) => k.ball(c, 0.34, { p: [s * 0.9, 0.05, -0.2], s: [0.5, 1.1, 1.3] })); k.ball(c, 0.75, { p: [0, -0.1, -0.5], s: [1.15, 0.7, 0.8] }); } },
  court: { base: (k, c) => scalp(k, c) },
  raie: { base: (k, c) => scalp(k, c), top: (k, c) => k.ball(c, 0.6, { p: [0.28, 0.78, 0.42], r: [0, 0, -0.35], s: [1.25, 0.5, 0.9] }).ball(c, 0.35, { p: [-0.5, 0.74, 0.4], r: [0, 0, 0.5], s: [1.1, 0.5, 0.9] }) },
  brosse: { base: (k, c) => scalp(k, c), top: (k, c) => k.cyl(c, 0.9, 0.98, 0.7, { p: [0, 0.92, -0.05] }) },
  pics: { base: (k, c) => scalp(k, c), top: (k, c) => { for (const [n, r, y, h] of [[9, 0.8, 0.8, 0.7], [6, 0.42, 1.1, 0.75], [1, 0, 1.3, 0.7]]) for (let i = 0; i < n; i++) { const a = (i / n) * 6.283 + r; k.cone(c, 0.25, h, { p: [Math.sin(a) * r, y, Math.cos(a) * r - 0.05], r: [Math.cos(a) * r * 0.9, 0, -Math.sin(a) * r * 0.9] }); } } },
  boucles: { base: (k, c) => { scalp(k, c, 1.05); pair(k, (s) => { k.ball(c, 0.27, { p: [s * 0.98, 0.1, -0.05] }).ball(c, 0.27, { p: [s * 0.95, -0.2, -0.25] }); }); }, top: (k, c) => { for (const [n, r, y] of [[11, 0.95, 0.5], [8, 0.72, 0.86], [4, 0.32, 1.08]]) for (let i = 0; i < n; i++) { const a = (i / n) * 6.283 + y; k.ball(c, 0.31, { p: [Math.sin(a) * r, y, Math.cos(a) * r - 0.04] }); } } },
  afro: { base: (k, c) => scalp(k, c), top: (k, c) => k.ball(c, 1.42, { p: [0, 0.52, -0.42] }) },
  carre: { base: (k, c) => { scalp(k, c, 1.09); k.pill(c, 0.62, 0.55, { p: [0, -0.4, -0.5], s: [1.75, 1, 0.9] }); pair(k, (s) => k.pill(c, 0.3, 0.75, { p: [s * 0.95, -0.35, -0.08], s: [0.8, 1, 1.25] })); } },
  long: { base: (k, c) => { scalp(k, c, 1.09); k.pill(c, 0.6, 1.5, { p: [0, -0.95, -0.62], s: [1.75, 1, 0.75] }); pair(k, (s) => k.pill(c, 0.28, 1.5, { p: [s * 0.95, -0.8, -0.1], r: [0, 0, s * 0.05], s: [0.8, 1, 1.2] })); } },
  queue: { base: (k, c) => { scalp(k, c); k.ball('#ff6b62', 0.2, { p: [0, 0.55, -1.08] }).ball(c, 0.42, { p: [0.1, 0.4, -1.42] }).ball(c, 0.38, { p: [0.25, -0.05, -1.58] }).ball(c, 0.28, { p: [0.35, -0.5, -1.55] }).ball(c, 0.16, { p: [0.4, -0.85, -1.45] }); } },
  chignon: { base: (k, c) => scalp(k, c), top: (k, c) => k.ball(c, 0.42, { p: [0, 1.32, -0.15] }).ring('#ff6b62', 0.24, 0.07, { p: [0, 1.02, -0.12] }) },
  couettes: { base: (k, c) => { scalp(k, c); pair(k, (s) => k.ball('#ff6b62', 0.16, { p: [s * 1.05, 0.35, -0.15] }).ball(c, 0.38, { p: [s * 1.36, 0.18, -0.15] }).ball(c, 0.34, { p: [s * 1.5, -0.25, -0.15] }).ball(c, 0.22, { p: [s * 1.5, -0.65, -0.15] })); } },
  crete: { top: (k, c) => { for (let i = 0; i < 8; i++) { const a = -0.75 + i * 0.36; k.cone(c, 0.24, 0.85, { p: [0, Math.cos(a) * 1.25, -Math.sin(a) * 1.25], r: [-a, 0, 0], s: [0.65, 1, 1.2] }); } } },
};

/* ---- Pieds (pied côté x > 0 ; l'autre est son miroir) --------------- */

const shoe = (k: Kit, c: string, sole = '#2b1c14') => k.ball(c, 0.32, { p: [0, 0.2, 0.16], s: [0.85, 0.72, 1.35] }).cyl(c, 0.24, 0.27, 0.32, { p: [0, 0.36, -0.02] }).cyl(sole, 0.32, 0.32, 0.09, { p: [0, 0.045, 0.15], s: [0.88, 1, 1.36] });
export const SHOES3: Record<string, Piece> = {
  base: (k) => shoe(k, '#5a4032'),
  'pieds-bottes': (k) => shoe(k, '#6b4424', '#33200f').cyl('#6b4424', 0.29, 0.27, 0.5, { p: [0, 0.55, 0] }).ring(BLANC, 0.27, 0.09, { p: [0, 0.82, 0] }),
  'pieds-baskets': (k) => shoe(k, '#e2323f', '#ffffff').box('#ffffff', 0.28, 0.04, 0.05, { p: [0, 0.42, 0.33], r: [0.5, 0, 0] }).box('#ffffff', 0.28, 0.04, 0.05, { p: [0, 0.36, 0.44], r: [0.5, 0, 0] }),
  'pieds-chaussettes': (k) => k.ball('#ffffff', 0.28, { p: [0, 0.2, 0.14], s: [0.85, 0.7, 1.3] }).cyl('#ffffff', 0.25, 0.25, 0.6, { p: [0, 0.48, 0] }).ring('#d64545', 0.25, 0.03, { p: [0, 0.66, 0] }).cyl('#23507a', 0.33, 0.33, 0.1, { p: [0, 0.05, 0.16], s: [0.9, 1, 1.4] }).hoop('#23507a', 0.26, 0.07, { p: [0, 0.14, 0.26], r: [-0.3, 0, 0] }),
  'pieds-lapin': (k) => { k.ball(BLANC, 0.36, { p: [0, 0.24, 0.2], s: [0.95, 0.78, 1.35] }).ball('#f08aa2', 0.06, { p: [0, 0.3, 0.68] }); pair(k, (s) => k.pill('#f4c6d2', 0.08, 0.28, { p: [s * 0.14, 0.62, 0.22], r: [-0.3, 0, -s * 0.2] }).ball(NOIR, 0.045, { p: [s * 0.13, 0.38, 0.58] })); },
  'pieds-lutin': (k) => shoe(k, '#2c9a4b', '#1c6b33').cone('#2c9a4b', 0.15, 0.42, { p: [0, 0.36, 0.62], r: [0.3, 0, 0] }).ball(OR, 0.1, { p: [0, 0.6, 0.68] }).beads(['#d23c48'], 7, 0.24, 0.1, { p: [0, 0.52, 0] }),
  'pieds-palmes': (k) => k.cyl('#17a3b8', 0.26, 0.28, 0.4, { p: [0, 0.28, 0] }).cyl('#17a3b8', 0.62, 0.62, 0.1, { p: [0, 0.07, 0.62], s: [0.75, 1, 1.2] }).box('#0c6f80', 0.06, 0.06, 1, { p: [-0.18, 0.13, 0.6] }).box('#0c6f80', 0.06, 0.06, 1, { p: [0.18, 0.13, 0.6] }),
  'pieds-patins': (k) => shoe(k, '#ffffff', '#c6d0d8').cyl('#ffffff', 0.27, 0.26, 0.5, { p: [0, 0.55, 0] }).box('#aab6c0', 0.06, 0.16, 1.05, { p: [0, -0.06, 0.15] }).box('#6cb8e6', 0.3, 0.05, 0.05, { p: [0, 0.6, 0.27] }).box('#6cb8e6', 0.3, 0.05, 0.05, { p: [0, 0.48, 0.27] }),
  'pieds-skis': (k) => shoe(k, '#3a3f4c').cyl('#3a3f4c', 0.28, 0.27, 0.45, { p: [0, 0.52, 0] }).box('#e2323f', 0.34, 0.07, 2.6, { p: [0, 0, 0.3] }).box('#e2323f', 0.34, 0.07, 0.45, { p: [0, 0.12, 1.75], r: [-0.6, 0, 0] }),
  'pieds-rollers': (k) => { shoe(k, '#8f5cc2', OR).cyl('#8f5cc2', 0.27, 0.26, 0.5, { p: [0, 0.55, 0] }).ring(OR, 0.27, 0.05, { p: [0, 0.6, 0] }); [-0.2, 0.05, 0.3, 0.55].forEach((z) => k.cyl('#ff8fa8', 0.11, 0.11, 0.1, { p: [0, -0.06, z], r: [0, 0, Math.PI / 2] })); },
  'pieds-fusee': (k) => shoe(k, '#dfe6ea', '#d64545').cone('#ff8a2a', 0.2, 0.42, { p: [0, -0.16, -0.05], r: [Math.PI, 0, 0] }, 'glow').cone('#ffe36e', 0.11, 0.26, { p: [0, -0.1, 0.3], r: [Math.PI, 0, 0] }, 'glow'),
  'pieds-or': (k) => shoe(k, '#f2bd45', '#b47a1a').cyl('#f2bd45', 0.29, 0.27, 0.5, { p: [0, 0.55, 0] }).ring('#ffe08a', 0.28, 0.06, { p: [0, 0.8, 0] }),
};

/* ---- Dos ----------------------------------------------------------- */

/** Pan de tissu qui s'évase derrière le corps (extérieur + doublure). */
function cape(k: Kit, fill: string, lining: string) {
  const sheet = (offset: number, flip: boolean) => {
    const pos: number[] = [];
    const pt = (u: number, v: number) => {
      const a = Math.PI * (0.62 + 0.76 * u);
      const r = 0.72 + 0.62 * v ** 0.8 + offset + Math.sin(u * 22) * 0.05 * v;
      return [Math.sin(a) * r, 2.95 - 2.65 * v, Math.cos(a) * r * 0.85 - 0.04];
    };
    const [U, V] = [26, 8];
    for (let i = 0; i < U; i++) for (let j = 0; j < V; j++) {
      const q = [pt(i / U, j / V), pt((i + 1) / U, j / V), pt((i + 1) / U, (j + 1) / V), pt(i / U, (j + 1) / V)];
      pos.push(...(flip ? [q[0], q[1], q[2], q[0], q[2], q[3]] : [q[0], q[2], q[1], q[0], q[3], q[2]]).flat());
    }
    const g = new BufferGeometry();
    g.setAttribute('position', new Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new Float32BufferAttribute(new Float32Array((pos.length / 3) * 2), 2));
    g.computeVertexNormals();
    return g;
  };
  // Les deux faces : sens de rotation opposés.
  k.add(sheet(0.03, false), fill).add(sheet(0, true), lining).ring(fill, 0.5, 0.1, { p: [0, 2.95, 0], s: [1, 1, 0.8] });
}
/** Les ailes sont des images découpées et animées (voir model.ts). */
export const BACKS3: Record<string, Piece> = {
  'dos-sac': (k) => k.pill('#e07a3f', 0.52, 0.5, { p: [0, 2.3, -0.72], s: [1.25, 1, 0.75] }).pill('#b85a26', 0.32, 0.25, { p: [0, 2.05, -1.1], s: [1.3, 1, 0.6] }).ring('#b85a26', 0.52, 0.07, { p: [0.32, 2.35, 0], r: [0, 0, Math.PI / 2], s: [1, 1, 1] }).ring('#b85a26', 0.52, 0.07, { p: [-0.32, 2.35, 0], r: [0, 0, Math.PI / 2] }),
  'dos-cape': (k) => cape(k, '#d23c48', '#96202f'),
  'dos-vampire': (k) => { cape(k, '#23242e', '#8f1f30'); pair(k, (s) => k.cone('#23242e', 0.42, 0.95, { p: [s * 0.62, 3.25, -0.2], r: [-0.2, 0, -s * 0.45], s: [1, 1, 0.3] })); },
  'dos-royale': (k) => { cape(k, '#7a1f4a', '#5b1437'); k.ring(BLANC, 0.62, 0.17, { p: [0, 2.92, -0.02], s: [1, 1, 0.85] }).beads([NOIR], 9, 0.76, 0.05, { p: [0, 2.95, -0.02] }); for (let i = 0; i <= 14; i++) { const a = Math.PI * (0.62 + 0.76 * (i / 14)); k.ball(BLANC, 0.17, { p: [Math.sin(a) * 1.36, 0.32, Math.cos(a) * 1.16] }); if (i % 2) k.ball(NOIR, 0.05, { p: [Math.sin(a) * 1.52, 0.34, Math.cos(a) * 1.32] }); } },
  'dos-hotte': (k) => { k.cyl('#b07a3e', 0.85, 0.62, 1.5, { p: [0, 2.35, -1.05] }); [1.8, 2.15, 2.5, 2.85].forEach((y) => k.ring('#7d5226', 0.68 + (y - 1.8) * 0.12, 0.05, { p: [0, y, -1.05] })); k.box('#45c98a', 0.6, 0.6, 0.6, { p: [-0.35, 3.25, -1.05], r: [0, 0.4, 0.1] }).box('#c79bf0', 0.5, 0.5, 0.5, { p: [0.38, 3.2, -1], r: [0, -0.3, -0.1] }).box(OR, 0.14, 0.62, 0.62, { p: [-0.35, 3.25, -1.05], r: [0, 0.4, 0.1] }).ring('#7d5226', 0.52, 0.07, { p: [0.32, 2.35, 0], r: [0, 0, Math.PI / 2] }).ring('#7d5226', 0.52, 0.07, { p: [-0.32, 2.35, 0], r: [0, 0, Math.PI / 2] }); },
  'dos-guitare': (k) => { const r: At['r'] = [Math.PI / 2, 0, 0]; k.cyl('#d98a3a', 0.62, 0.62, 0.25, { p: [-0.85, 1.55, -0.75], r }).cyl('#d98a3a', 0.46, 0.46, 0.25, { p: [-0.42, 2.12, -0.75], r }).cyl('#3d2412', 0.18, 0.18, 0.28, { p: [-0.5, 2, -0.75], r }).box('#6b4424', 0.17, 2.1, 0.12, { p: [0.35, 3.1, -0.75], r: [0, 0, -0.66] }).box('#3d2412', 0.3, 0.45, 0.14, { p: [1.08, 4.02, -0.75], r: [0, 0, -0.66] }).hoop('#3d2412', 0.78, 0.06, { p: [0, 2.25, 0], r: [0, Math.PI / 2, 0.65], s: [0.72, 1, 1] }, Math.PI * 2); },
  'dos-jetpack': (k) => pair(k, (s) => k.pill('#c6d0d8', 0.33, 0.85, { p: [s * 0.66, 2.3, -0.8] }).cone('#d64545', 0.33, 0.5, { p: [s * 0.66, 3.12, -0.8] }).cyl('#4a5260', 0.2, 0.3, 0.25, { p: [s * 0.66, 1.5, -0.8] }).cone('#ff8a2a', 0.25, 0.85, { p: [s * 0.66, 0.98, -0.8], r: [Math.PI, 0, 0] }, 'glow').cone('#ffe36e', 0.14, 0.5, { p: [s * 0.66, 1.12, -0.72], r: [Math.PI, 0, 0] }, 'glow').ring('#4a5260', 0.52, 0.06, { p: [s * 0.32, 2.35, 0], r: [0, 0, Math.PI / 2] })),
};
