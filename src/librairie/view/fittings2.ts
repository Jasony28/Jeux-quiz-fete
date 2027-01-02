/** Suite du mobilier : machines, vitrines et décorations. */
import { ConeGeometry, CylinderGeometry, SphereGeometry, TorusGeometry } from 'three';
import type { Kit } from '../../components/character3d/kit';
import type { FurnitureDef, FurnitureId } from '../data/furniture';
import { C, emoji, fit, rounded } from './tools';
import { type Maker, type Sign, boards, box, tube } from './woodwork';

const BRONZE = '#8a6a3c';
const GOLD = '#e0b13c';
const SIDES = [-1, 1] as const;

/** Panneau de bois ou d'émail avec un texte. */
const plate = (text: string, bg: string, ink: string, line = ink): Sign['draw'] => (g, w, h) => {
  rounded(g, 3, 3, w - 6, h - 6, h * 0.24, bg, line, h * 0.07);
  fit(g, text, w * 0.07, h * 0.1, w * 0.86, h * 0.8, { color: ink, lines: 1 });
};
/** Montants, fond et socle d'une étagère fermée sur les côtés. */
function carcass(k: Kit, d: FurnitureDef, wood: string, dark: string, back: string) {
  for (const x of SIDES) box(k, wood, 0.035, d.h, d.d, x * (d.w / 2 - 0.018), d.h / 2, 0);
  box(k, back, d.w - 0.06, d.h - 0.06, 0.012, 0, d.h / 2 + 0.02, -d.d / 2 + 0.01);
  box(k, dark, d.w - 0.05, 0.1, d.d - 0.05, 0, 0.05, -0.01);
}

const makers = {
  cafetiere(k, d, signs) {
    boards(k, d, C.boisClair, C.papier);
    for (const x of SIDES) box(k, C.boisFonce, 0.04, 0.88, d.d, x * (d.w / 2 - 0.02), 0.44, 0);
    box(k, C.bois, d.w - 0.06, 0.86, 0.014, 0, 0.45, -d.d / 2 + 0.01);
    box(k, C.boisFonce, d.w - 0.05, 0.36, d.d - 0.06, 0, 0.18, -0.01);
    box(k, C.bois, d.w - 0.16, 0.26, 0.012, 0, 0.19, d.d / 2 - 0.034);
    for (const x of SIDES) k.ball(C.jaune, 0.014, { p: [x * 0.07, 0.24, d.d / 2 - 0.022] });
    box(k, C.boisFonce, d.w, 0.026, d.d - 0.055, 0, 0.876, -0.0275);
    // La machine, derrière les gobelets.
    box(k, C.metal, 0.84, 0.04, 0.28, 0, 0.91, -0.145);
    box(k, C.tomate, 0.8, 0.36, 0.22, 0, 1.11, -0.17);
    box(k, C.metal, 0.86, 0.045, 0.28, 0, 1.31, -0.145);
    for (const x of [-0.24, 0, 0.24]) {
      box(k, C.noir, 0.1, 0.05, 0.1, x, 1.19, -0.03);
      for (const s of SIDES) tube(k, C.metal, 0.009, 0.05, x + s * 0.022, 1.145, 0);
      tube(k, C.noir, 0.014, 0.1, x, 1.165, 0.045, { r: [Math.PI / 2, 0, 0] });
      k.ball(x ? '#7be495' : C.jaune, 0.012, { p: [x, 1.25, -0.056] }, 'glow');
    }
    for (const x of SIDES) k.cyl('#5b3a26', 0.07, 0.05, 0.1, { p: [x * 0.25, 1.385, -0.17] }).cyl('#dff1ff', 0.085, 0.072, 0.13, { p: [x * 0.25, 1.4, -0.17] }, 'glass');
    signs.push({ w: 0.56, h: 0.15, p: [0, 1.46, -0.03], lit: true, draw: plate('Café chaud', '#4a2a17', '#ffe7a8', C.jaune) });
    box(k, '#4a2a17', 0.54, 0.14, 0.03, 0, 1.46, -0.05);
  },
  tete(k, d, signs) {
    boards(k, d, C.boisClair, C.papier);
    carcass(k, d, C.cobalt, C.nuit, '#3d6fc9');
    box(k, C.cobalt, d.w, 0.2, d.d * 0.7, 0, d.h - 0.1, -d.d * 0.15);
    signs.push({ w: d.w - 0.06, h: 0.17, p: [0, d.h - 0.1, d.d * 0.2 + 0.004], lit: true, draw: plate('Coup de cœur', C.jaune, C.nuit, C.papier) });
  },
  vitrine(k, d, signs) {
    boards(k, d, C.metal, C.papier);
    box(k, C.boisFonce, d.w, 0.42, d.d, 0, 0.21, 0);
    for (let i = 0; i < 9; i++) box(k, i % 2 ? C.bois : C.boisClair, d.w / 9 - 0.01, 0.34, 0.012, -d.w / 2 + (i + 0.5) * (d.w / 9), 0.21, d.d / 2 + 0.004);
    for (const x of SIDES) {
      box(k, C.metal, 0.025, d.h - 0.42, 0.025, x * (d.w / 2 - 0.014), (d.h + 0.42) / 2, -d.d / 2 + 0.014);
      box(k, C.metal, 0.025, d.h - 0.42, 0.025, x * (d.w / 2 - 0.014), (d.h + 0.42) / 2, d.d / 2 - 0.014);
      box(k, '#dff1ff', 0.008, d.h - 0.48, d.d - 0.05, x * (d.w / 2 - 0.014), (d.h + 0.4) / 2, 0, {}, 'glass');
    }
    box(k, '#f6e3c2', d.w - 0.05, d.h - 0.48, 0.012, 0, (d.h + 0.4) / 2, -d.d / 2 + 0.014);
    box(k, C.boisFonce, d.w + 0.03, 0.07, d.d + 0.03, 0, d.h - 0.035, 0);
    box(k, '#ffe2a0', d.w - 0.14, 0.02, 0.05, 0, d.h - 0.08, 0.06, {}, 'glow');
    signs.push({ w: 0.86, h: 0.16, p: [0, 0.22, d.d / 2 + 0.014], draw: plate('Pistolets et couques', '#4a2a17', '#ffe7c2', GOLD) });
  },
  congelateur(k, d, signs) {
    boards(k, d, '#e8f4fb', C.papier);
    box(k, '#f6fbff', d.w, 0.5, d.d, 0, 0.27, 0);
    box(k, '#b9d9ec', d.w - 0.05, 0.04, d.d - 0.05, 0, 0.02, 0);
    for (const s of SIDES) {
      box(k, '#f6fbff', 0.045, 0.42, d.d, s * (d.w / 2 - 0.022), 0.73, 0);
      box(k, '#3fa7d6', d.w, 0.05, 0.012, 0, 0.5, s * (d.d / 2 + 0.002));
      box(k, '#cfe9ff', d.w - 0.09, 0.36, 0.01, 0, 0.72, s * (d.d / 2 - 0.012), {}, 'glass');
      box(k, '#3fa7d6', d.w + 0.02, 0.045, 0.045, 0, d.h - 0.022, s * (d.d / 2 - 0.015));
      box(k, '#3fa7d6', 0.045, 0.045, d.d, s * (d.w / 2 - 0.012), d.h - 0.022, 0);
    }
    box(k, '#e8f4fb', d.w - 0.09, 0.3, 0.03, 0, 0.72, 0);
    box(k, '#e9f6ff', d.w - 0.1, 0.012, d.d - 0.08, 0, d.h - 0.03, 0, {}, 'glass');
    for (const s of SIDES) signs.push({ w: 0.9, h: 0.26, p: [0, 0.27, s * (d.d / 2 + 0.006)], r: [0, s > 0 ? 0 : Math.PI, 0], draw: (g, w, h) => {
      rounded(g, 3, 3, w - 6, h - 6, h * 0.3, '#3fa7d6', '#ffffff', h * 0.05);
      fit(g, 'Glaces', w * 0.26, h * 0.12, w * 0.5, h * 0.76, { color: '#ffffff', lines: 1 });
      emoji(g, '🍦', w * 0.15, h * 0.52, h * 0.6, -0.15);
      emoji(g, '🍨', w * 0.86, h * 0.52, h * 0.56, 0.12);
    } });
  },
  etagerehaute(k, d) {
    boards(k, d, C.boisClair, C.papier);
    carcass(k, d, C.boisFonce, '#5f3b20', C.bois);
    box(k, C.boisFonce, d.w + 0.05, 0.05, d.d + 0.04, 0, d.h - 0.025, 0);
    box(k, GOLD, d.w - 0.1, 0.014, 0.012, 0, d.h - 0.06, d.d / 2 + 0.004);
  },
  etal(k, d, signs) {
    boards(k, d, '#9fb7a2', C.papier);
    box(k, '#2f7d5b', d.w, 0.14, 0.44, 0, 0.07, 0.18);
    box(k, '#2f7d5b', d.w, 0.47, 0.4, 0, 0.235, -0.2);
    for (const x of SIDES) box(k, '#1f5a41', 0.035, 0.62, d.d, x * (d.w / 2 - 0.018), 0.31, 0);
    for (let i = 0; i < 3; i++) for (const [y, z] of [[0.16, 0.2], [0.5, -0.18]] as const) k.cyl('#c4cfd6', 0.175, 0.14, 0.13, { p: [(i - 1) * 0.433, y + 0.066, z] }).ring('#9fadb6', 0.172, 0.008, { p: [(i - 1) * 0.433, y + 0.13, z] });
    for (const x of SIDES) tube(k, '#1f5a41', 0.014, d.h - 0.6, x * (d.w / 2 - 0.03), (d.h + 0.6) / 2, -d.d / 2 + 0.03);
    signs.push({ w: 1, h: 0.2, p: [0, d.h - 0.06, -d.d / 2 + 0.05], draw: plate('Fleurs fraîches', C.papier, '#1f5a41', '#e85d75') });
    box(k, '#1f5a41', d.w, 0.03, 0.03, 0, d.h - 0.16, -d.d / 2 + 0.03);
    box(k, C.papier, 0.98, 0.18, 0.02, 0, d.h - 0.06, -d.d / 2 + 0.036);
  },
  precieuse(k, d) {
    boards(k, d, '#eef3f7', GOLD);
    box(k, '#2a2140', d.w, 0.27, d.d, 0, 0.135, 0);
    box(k, GOLD, d.w + 0.01, 0.018, d.d + 0.01, 0, 0.262, 0);
    box(k, '#3a2f57', d.w - 0.06, d.h - 0.3, 0.012, 0, (d.h + 0.27) / 2, -d.d / 2 + 0.01);
    for (const x of SIDES) {
      for (const z of SIDES) box(k, GOLD, 0.022, d.h - 0.3, 0.022, x * (d.w / 2 - 0.012), (d.h + 0.25) / 2, z * (d.d / 2 - 0.012));
      box(k, '#eaf5ff', 0.008, d.h - 0.34, d.d - 0.04, x * (d.w / 2 - 0.012), (d.h + 0.25) / 2, 0, {}, 'glass');
      box(k, '#fff0c4', 0.014, d.h - 0.4, 0.014, x * (d.w / 2 - 0.05), (d.h + 0.25) / 2, d.d / 2 - 0.04, {}, 'glow');
    }
    box(k, '#2a2140', d.w + 0.03, 0.07, d.d + 0.03, 0, d.h - 0.035, 0);
    box(k, GOLD, d.w + 0.035, 0.014, d.d + 0.035, 0, d.h - 0.075, 0);
  },
  banc(k, d) {
    for (const x of SIDES) {
      box(k, C.noir, 0.05, 0.42, 0.05, x * 0.5, 0.21, 0.17);
      box(k, C.noir, 0.05, d.h, 0.05, x * 0.5, d.h / 2, -0.2, { r: [-0.08, 0, 0] });
      box(k, C.noir, 0.05, 0.04, 0.44, x * 0.5, 0.41, 0);
      box(k, C.noir, 0.05, 0.03, 0.34, x * 0.5, 0.63, 0.02);
    }
    for (let i = 0; i < 4; i++) box(k, i % 2 ? C.bois : C.boisClair, d.w, 0.03, 0.09, 0, 0.445, 0.17 - i * 0.105);
    for (let i = 0; i < 3; i++) box(k, i % 2 ? C.bois : C.boisClair, d.w, 0.09, 0.028, 0, 0.56 + i * 0.115, -0.185 - i * 0.008);
  },
  palmier(k, d) {
    k.cyl('#d9a05b', 0.24, 0.18, 0.36, { p: [0, 0.18, 0] }).ring('#b87d3f', 0.235, 0.018, { p: [0, 0.34, 0] }).cyl('#5b3a26', 0.22, 0.22, 0.02, { p: [0, 0.362, 0] });
    for (let i = 0; i < 9; i++) k.cyl(i % 2 ? '#8a6239' : '#a67a4a', 0.05 - i * 0.0022, 0.062 - i * 0.0022, 0.155, { p: [Math.sin(i * 0.22) * 0.05, 0.42 + i * 0.145, 0] });
    const top = d.h - 0.42;
    // Neuf palmes : des folioles qui se chevauchent le long d'un arc, vers le haut puis vers le bas.
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2;
      let [r, y, dip] = [0.02, top + 0.02, -0.75 + (i % 3) * 0.3];
      for (let j = 0; j < 7; j++) {
        r += Math.cos(dip) * 0.062;
        y -= Math.sin(dip) * 0.062;
        const wide = [0.6, 0.85, 1, 1, 0.85, 0.65, 0.4][j];
        k.add(new SphereGeometry(0.072, 7, 4).scale(wide, 0.14, 0.95).rotateX(dip).rotateY(a), j % 2 ? '#3f9a5f' : '#2f8a58', { p: [Math.sin(a) * r + 0.05, y, Math.cos(a) * r] });
        dip += 0.29;
      }
    }
    for (const [x, z] of [[0.05, 0.05], [-0.02, 0.04], [0.06, -0.04]]) k.ball('#7a4a25', 0.045, { p: [x + 0.03, top - 0.02, z] });
  },
  horloge(k, d, signs) {
    box(k, C.boisFonce, d.w, 0.34, d.d, 0, 0.17, 0);
    box(k, C.bois, d.w - 0.14, 0.86, d.d - 0.06, 0, 0.76, 0);
    box(k, '#3a2416', d.w - 0.24, 0.72, 0.01, 0, 0.78, d.d / 2 - 0.028);
    tube(k, GOLD, 0.006, 0.5, 0.02, 0.82, d.d / 2 - 0.018, { r: [0, 0, 0.07] });
    k.add(new CylinderGeometry(0.055, 0.055, 0.014, 20).rotateX(Math.PI / 2), GOLD, { p: [0.04, 0.56, d.d / 2 - 0.014] });
    box(k, '#dff1ff', d.w - 0.24, 0.72, 0.006, 0, 0.78, d.d / 2 - 0.006, {}, 'glass');
    box(k, C.boisFonce, d.w, 0.5, d.d, 0, 1.44, 0);
    for (const x of SIDES) tube(k, GOLD, 0.014, 0.44, x * (d.w / 2 - 0.03), 1.44, d.d / 2);
    k.add(new CylinderGeometry(d.w / 2 + 0.02, d.w / 2 + 0.02, d.d + 0.03, 24, 1, false, -Math.PI / 2, Math.PI).rotateX(-Math.PI / 2).scale(1, 0.72, 1), C.bois, { p: [0, 1.69, 0] });
    k.ball(GOLD, 0.035, { p: [0, d.h - 0.07, 0] });
    signs.push({ w: 0.4, h: 0.4, p: [0, 1.45, d.d / 2 + 0.005], draw: (g, w, h) => {
      g.fillStyle = C.papier; g.strokeStyle = GOLD; g.lineWidth = w * 0.05;
      g.beginPath(); g.arc(w / 2, h / 2, w * 0.46, 0, 7); g.fill(); g.stroke();
      ['XII', 'III', 'VI', 'IX'].forEach((n, i) => { const a = (i * Math.PI) / 2; fit(g, n, w / 2 + Math.sin(a) * w * 0.34 - w * 0.1, h / 2 - Math.cos(a) * h * 0.34 - h * 0.08, w * 0.2, h * 0.16, { color: C.encre, lines: 1 }); });
      g.strokeStyle = C.encre; g.lineCap = 'round';
      for (const [a, r, lw] of [[-0.9, 0.2, 0.035], [0.72, 0.3, 0.022]]) { g.lineWidth = w * lw; g.beginPath(); g.moveTo(w / 2, h / 2); g.lineTo(w / 2 + Math.sin(a) * w * r, h / 2 - Math.cos(a) * h * r); g.stroke(); }
    } });
  },
  boitelettres(k, d, signs) {
    box(k, C.noir, 0.34, 0.03, 0.34, 0, 0.015, 0);
    tube(k, C.noir, 0.05, 0.5, 0, 0.27, 0);
    box(k, C.tomate, d.w, 0.66, d.d, 0, 0.83, 0);
    k.add(new CylinderGeometry(d.d / 2, d.d / 2, d.w, 24, 1, false, -Math.PI / 2, Math.PI).rotateZ(Math.PI / 2).rotateX(0), C.tomate, { p: [0, 1.16, 0], r: [0, 0, 0], s: [1, 0.72, 1] });
    box(k, '#a8261c', d.w + 0.02, 0.03, d.d + 0.02, 0, 0.51, 0);
    box(k, '#a8261c', d.w + 0.02, 0.025, d.d + 0.02, 0, 1.15, 0);
    box(k, C.noir, d.w - 0.16, 0.035, 0.012, 0, 1.07, d.d / 2 + 0.002);
    box(k, '#f0654f', d.w - 0.12, 0.014, 0.03, 0, 1.1, d.d / 2 + 0.01);
    signs.push({ w: 0.4, h: 0.34, p: [0, 0.78, d.d / 2 + 0.006], draw: (g, w, h) => {
      rounded(g, 4, 4, w - 8, h - 8, 12, C.papier, '#a8261c', 5);
      emoji(g, '📯', w * 0.5, h * 0.36, h * 0.5);
      fit(g, 'Levée à 17 h, ou presque', w * 0.08, h * 0.62, w * 0.84, h * 0.3, { color: C.encre, lines: 2 });
    } });
  },
  mappemonde(k, d) {
    for (let i = 0; i < 3; i++) { const a = (i / 3) * Math.PI * 2 + 0.5; tube(k, C.boisFonce, 0.02, 0.62, Math.sin(a) * 0.16, 0.3, Math.cos(a) * 0.16, { r: [Math.cos(a) * -0.28, 0, Math.sin(a) * 0.28] }); }
    k.ring(C.boisFonce, 0.12, 0.014, { p: [0, 0.22, 0] }).ring(C.bois, 0.29, 0.024, { p: [0, 0.8, 0] }).hoop(GOLD, 0.275, 0.011, { p: [0, 0.84, 0], r: [0, 0.4, 0.4] }, Math.PI * 2);
    k.add(new SphereGeometry(0.25, 30, 20), '#4b93c8', { p: [0, 0.84, 0] });
    // Les continents, à la louche.
    const land: [number, number, number, number][] = [[0.3, 0.75, 0.13, 0.1], [0.2, 0.1, 0.12, 0.16], [0.9, 0.62, 0.17, 0.09], [1.5, 0.45, 0.1, 0.1], [2.2, -0.5, 0.09, 0.06], [-1.4, 0.7, 0.16, 0.1], [-1.05, -0.25, 0.09, 0.15], [3.1, 0.3, 0.05, 0.07], [0, -1.45, 0.14, 0.14]];
    for (const [lon, lat, w, h] of land) k.add(new SphereGeometry(1, 12, 8).scale(w, h, 0.03).translate(0, 0, 0.238).rotateX(-lat).rotateY(lon), lat < -1.2 ? '#f4f8fb' : '#7fb069', { p: [0, 0.84, 0] });
    k.ball(C.tomate, 0.012, { p: [0.062, 1.022, 0.165] }).ball(GOLD, 0.022, { p: [0.02, d.h - 0.06, 0] });
  },
  aquarium(k, d) {
    box(k, C.boisFonce, d.w, 0.7, d.d, 0, 0.35, 0);
    for (const x of SIDES) { box(k, C.bois, d.w / 2 - 0.06, 0.56, 0.014, x * (d.w / 4), 0.36, d.d / 2 + 0.004); k.ball(GOLD, 0.014, { p: [x * 0.05, 0.42, d.d / 2 + 0.02] }); }
    box(k, C.noir, d.w, 0.04, d.d, 0, 0.72, 0);
    box(k, '#e8cf9a', d.w - 0.06, 0.05, d.d - 0.06, 0, 0.765, 0);
    box(k, '#8fd3f0', d.w - 0.05, 0.42, 0.01, 0, 1, -d.d / 2 + 0.03);
    box(k, '#8fd3f0', d.w - 0.04, 0.47, d.d - 0.04, 0, 0.99, 0, {}, 'glass');
    for (let i = 0; i < 7; i++) for (let j = 0; j < 3; j++) k.add(new SphereGeometry(0.035, 6, 4).scale(0.5, 1.4, 0.3), i % 2 ? '#3f9a5f' : '#57b673', { p: [-0.44 + i * 0.14 + Math.sin(j + i) * 0.014, 0.82 + j * 0.075, -0.12 + (i % 3) * 0.05], r: [0, 0, Math.sin(j * 2 + i) * 0.3] });
    k.ball('#9a8f86', 0.07, { p: [0.28, 0.8, 0.04] }).ball('#b3a89e', 0.045, { p: [0.36, 0.79, 0.09] });
    for (const [x, y, z, color, size, flip] of [[-0.25, 1.02, 0.08, '#ff7b00', 1, 1], [0.12, 1.1, 0.02, '#ffcf33', 0.8, -1], [0.3, 0.96, 0.09, '#3a86ff', 0.75, 1], [-0.05, 0.9, 0.1, '#d8392b', 1.35, -1]] as const) {
      k.add(new SphereGeometry(0.045 * size, 10, 7).scale(1.25, 0.8, 0.45), color, { p: [x, y, z] });
      k.add(new ConeGeometry(0.034 * size, 0.05 * size, 4).rotateZ((flip * Math.PI) / 2).scale(1, 1, 0.4), color, { p: [x - flip * 0.062 * size, y, z] });
      k.ball(C.encre, 0.007 * size, { p: [x + flip * 0.034 * size, y + 0.01, z + 0.018 * size] });
    }
    box(k, C.noir, d.w, 0.05, d.d, 0, 1.25, 0);
    box(k, '#eafbff', d.w - 0.1, 0.012, d.d - 0.1, 0, 1.222, 0, {}, 'glow');
  },
  zinneke(k, _, signs) {
    box(k, '#c9c2b4', 0.56, 0.3, 0.7, 0, 0.15, 0);
    box(k, '#aba393', 0.6, 0.04, 0.74, 0, 0.3, 0);
    // Assis, l'air de celui qui a mangé le journal.
    k.add(new SphereGeometry(0.17, 18, 12).scale(0.95, 1.25, 1.05), BRONZE, { p: [0, 0.53, -0.1], r: [0.35, 0, 0] });
    k.add(new SphereGeometry(0.13, 16, 12).scale(1, 1.15, 0.95), BRONZE, { p: [0, 0.68, 0.02] });
    for (const x of SIDES) {
      k.add(new SphereGeometry(0.1, 12, 9).scale(0.62, 0.9, 1.25), BRONZE, { p: [x * 0.13, 0.4, -0.08] });
      tube(k, BRONZE, 0.034, 0.3, x * 0.07, 0.46, 0.12);
      k.add(new SphereGeometry(0.048, 10, 7).scale(1, 0.6, 1.4), BRONZE, { p: [x * 0.07, 0.335, 0.15] });
      k.add(new SphereGeometry(0.05, 10, 7).scale(0.5, 1.35, 0.8), '#73572f', { p: [x * 0.115, 0.85, 0.03], r: [0, 0, x * 0.35] });
    }
    k.ball(BRONZE, 0.11, { p: [0, 0.86, 0.06] }).add(new SphereGeometry(0.065, 12, 9).scale(0.85, 0.75, 1.3), BRONZE, { p: [0, 0.83, 0.16] }).ball('#ffd75e', 0.026, { p: [0, 0.855, 0.245] });
    for (const x of SIDES) k.ball(C.encre, 0.012, { p: [x * 0.045, 0.9, 0.152] });
    k.add(new TorusGeometry(0.1, 0.018, 7, 14, Math.PI * 0.9), BRONZE, { p: [0, 0.5, -0.26], r: [0, Math.PI / 2, 0] });
    signs.push({ w: 0.36, h: 0.12, p: [0, 0.16, 0.353], draw: plate('Zinneke', '#e0c98f', '#4a3517') });
  },
  borne(k, d, signs) {
    box(k, '#3c1a5b', d.w, 0.86, d.d - 0.16, 0, 0.43, -0.08);
    for (const x of SIDES) {
      box(k, '#2a1142', 0.045, d.h - 0.02, d.d * 0.62, x * (d.w / 2 - 0.022), d.h / 2, -d.d * 0.16);
      box(k, '#ff4fa3', 0.05, 0.02, d.d * 0.62, x * (d.w / 2 - 0.022), d.h - 0.02, -d.d * 0.16, {}, 'glow');
    }
    box(k, '#2a1142', d.w - 0.09, 0.9, 0.02, 0, 1.25, -d.d / 2 + 0.04);
    box(k, C.noir, d.w - 0.09, 0.08, 0.36, 0, 0.9, 0.12, { r: [0.16, 0, 0] });
    for (const [x, c] of [[-0.2, C.tomate], [0.04, C.jaune], [0.13, '#06d6a0'], [0.22, '#3a86ff']] as const) {
      if (x < 0) tube(k, C.metal, 0.008, 0.09, x, 0.98, 0.12).ball(c, 0.026, { p: [x, 1.03, 0.12] });
      else k.cyl(c, 0.02, 0.02, 0.02, { p: [x, 0.945, 0.13] }, 'glow');
    }
    signs.push({ w: 0.56, h: 0.44, p: [0, 1.2, -0.1], r: [-0.18, 0, 0], lit: true, draw: (g, w, h) => {
      rounded(g, 0, 0, w, h, 14, '#0c1030', '#ff4fa3', 6);
      fit(g, 'DRACHE INVADERS', w * 0.08, h * 0.07, w * 0.84, h * 0.17, { color: '#7fe7ff', lines: 1 });
      for (let i = 0; i < 15; i++) emoji(g, i % 5 === 2 ? '☂️' : '🌧️', w * (0.16 + (i % 5) * 0.17), h * (0.36 + Math.floor(i / 5) * 0.15), h * 0.12);
      emoji(g, '🍟', w * 0.5, h * 0.88, h * 0.15);
    } });
    box(k, '#0c1030', 0.6, 0.48, 0.02, 0, 1.198, -0.118, { r: [-0.18, 0, 0] });
    signs.push({ w: d.w - 0.1, h: 0.2, p: [0, d.h - 0.13, 0.065], lit: true, draw: plate('Une partie, 1 €', '#ffcf33', '#3c1a5b', '#ff4fa3') });
    box(k, '#ffcf33', d.w - 0.09, 0.21, 0.28, 0, d.h - 0.13, -0.08);
    box(k, C.metal, 0.14, 0.12, 0.02, 0, 0.5, d.d / 2 - 0.158);
    box(k, C.noir, 0.012, 0.04, 0.01, 0, 0.52, d.d / 2 - 0.145);
  },
  tapisrouge(k, d) {
    box(k, '#a8131b', d.w, 0.012, d.d, 0, 0.006, 0);
    for (const z of SIDES) { box(k, GOLD, d.w, 0.014, 0.035, 0, 0.0075, z * (d.d / 2 - 0.07)); box(k, GOLD, d.w, 0.014, 0.012, 0, 0.0075, z * (d.d / 2 - 0.12)); }
    for (const x of SIDES) for (let i = 0; i < 16; i++) box(k, GOLD, 0.05, 0.006, 0.02, x * (d.w / 2 + 0.02), 0.004, -d.d / 2 + (i + 0.5) * (d.d / 16));
  },
  jukebox(k, d, signs) {
    box(k, C.boisFonce, d.w, 1.06, d.d, 0, 0.53, 0);
    k.add(new CylinderGeometry(d.w / 2, d.w / 2, d.d, 30, 1, false, -Math.PI / 2, Math.PI).rotateX(Math.PI / 2), C.boisFonce, { p: [0, 1.06, 0] });
    for (const [r, c] of [[0.42, '#ff4fa3'], [0.375, '#ffcf33'], [0.33, '#3fe0c5']] as const) {
      k.hoop(c, r, 0.017, { p: [0, 1.06, d.d / 2 + 0.006] }, Math.PI, 'glow');
      for (const x of SIDES) k.add(new CylinderGeometry(0.017, 0.017, 0.9, 8), c, { p: [x * r, 0.61, d.d / 2 + 0.006] }, 'glow');
    }
    box(k, '#24180f', 0.58, 0.4, 0.012, 0, 0.42, d.d / 2 + 0.002);
    for (let i = 0; i < 6; i++) box(k, GOLD, 0.56, 0.014, 0.014, 0, 0.27 + i * 0.06, d.d / 2 + 0.008);
    k.add(new CylinderGeometry(0.13, 0.13, 0.012, 24).rotateX(Math.PI / 2), C.noir, { p: [0, 1.17, d.d / 2 + 0.004] });
    k.add(new CylinderGeometry(0.045, 0.045, 0.016, 18).rotateX(Math.PI / 2), C.tomate, { p: [0, 1.17, d.d / 2 + 0.005] });
    signs.push({ w: 0.56, h: 0.22, p: [0, 0.82, d.d / 2 + 0.008], lit: true, draw: (g, w, h) => {
      rounded(g, 2, 2, w - 4, h - 4, 10, '#fff4d2', GOLD, 5);
      ['Valse des cuberdons', 'Le tram 92', 'Java du canal', 'Drache sur la digue'].forEach((t, i) => fit(g, t, w * (i % 2 ? 0.52 : 0.05), h * (i < 2 ? 0.1 : 0.52), w * 0.43, h * 0.36, { color: i % 2 ? C.tomate : C.cobalt, lines: 1 }));
    } });
  },
  photomaton(k, d, signs) {
    const split = 0.12;
    box(k, C.cobalt, d.w / 2 + split, d.h - 0.1, d.d, -d.w / 4 + split / 2 + 0.0, (d.h - 0.1) / 2, 0);
    box(k, C.cobalt, 0.05, d.h - 0.1, d.d, d.w / 2 - 0.025, (d.h - 0.1) / 2, 0);
    box(k, '#123a82', d.w / 2, d.h - 0.1, 0.04, d.w / 4, (d.h - 0.1) / 2, -d.d / 2 + 0.02);
    box(k, C.nuit, d.w + 0.04, 0.2, d.d + 0.04, 0, d.h - 0.1, 0);
    k.cyl(C.noir, 0.15, 0.15, 0.04, { p: [0.42, 0.52, -0.05] }).cyl(C.metal, 0.025, 0.025, 0.5, { p: [0.42, 0.26, -0.05] });
    // Le rideau, à moitié tiré.
    tube(k, C.metal, 0.012, d.w / 2 - 0.1, 0.42, d.h - 0.28, d.d / 2 - 0.03, { r: [0, 0, Math.PI / 2] });
    for (let i = 0; i < 6; i++) k.add(new CylinderGeometry(0.03, 0.036, 1.05, 8), i % 2 ? C.tomate : '#b92b1f', { p: [0.68 - i * 0.055, d.h - 0.82, d.d / 2 - 0.03] });
    signs.push({ w: d.w - 0.08, h: 0.18, p: [0, d.h - 0.1, d.d / 2 + 0.024], lit: true, draw: plate('PHOTOMATON', C.jaune, C.nuit, C.papier) });
    signs.push({ w: 0.52, h: 1.02, p: [-0.34, 1.02, d.d / 2 + 0.004], draw: (g, w, h) => {
      rounded(g, 4, 4, w - 8, h - 8, 14, C.papier, C.jaune, 7);
      ['😀', '😜', '😱', '😴'].forEach((face, i) => { const x = w * (i % 2 ? 0.53 : 0.1); const y = h * (i < 2 ? 0.06 : 0.39); rounded(g, x, y, w * 0.37, h * 0.29, 8, ['#8ecae6', '#ffb703', '#90be6d', '#f5b8ab'][i], C.encre, 3); emoji(g, face, x + w * 0.185, y + h * 0.15, w * 0.3, (i - 1.5) * 0.08); });
      fit(g, '4 photos, 5 €', w * 0.1, h * 0.74, w * 0.8, h * 0.18, { color: C.tomate, lines: 1 });
    } });
  },
  velo(k, d) {
    const r = 0.335;
    const [back, front] = [-0.5, 0.5];
    for (const x of [back, front]) {
      k.hoop(C.noir, r, 0.016, { p: [x, r + 0.06, 0] }, Math.PI * 2).hoop('#e8ecf1', r - 0.022, 0.008, { p: [x, r + 0.06, 0] }, Math.PI * 2);
      for (let i = 0; i < 10; i++) tube(k, '#cfd6de', 0.0025, r * 2 - 0.04, x, r + 0.06, 0, { r: [0, 0, (i / 10) * Math.PI] });
      k.cyl(C.metal, 0.022, 0.022, 0.07, { p: [x, r + 0.06, 0], r: [Math.PI / 2, 0, 0] });
    }
    /** Un tube du cadre, entre deux points du plan du vélo. */
    const bar = (x0: number, y0: number, x1: number, y1: number, color = C.cobalt, t = 0.015, z = 0) => { const len = Math.hypot(x1 - x0, y1 - y0); tube(k, color, t, len, (x0 + x1) / 2, (y0 + y1) / 2, z, { r: [0, 0, Math.atan2(y1 - y0, x1 - x0) - Math.PI / 2] }); };
    bar(-0.06, 0.34, -0.18, 0.86); bar(-0.16, 0.8, 0.35, 0.83); bar(-0.06, 0.34, 0.37, 0.74); bar(-0.06, 0.34, back, r + 0.06, C.cobalt, 0.01); bar(-0.16, 0.78, back, r + 0.06, C.cobalt, 0.009);
    bar(0.33, 0.88, front, r + 0.06, C.jaune, 0.013);
    box(k, C.noir, 0.24, 0.035, 0.1, -0.2, 0.9, 0);
    bar(0.33, 0.86, 0.31, 0.94, C.metal, 0.012);
    for (const z of SIDES) { tube(k, C.noir, 0.013, 0.2, 0.36, 0.95, z * 0.1, { r: [Math.PI / 2, 0, 0] }); k.hoop(C.noir, 0.06, 0.013, { p: [0.38, 0.89, z * 0.2], r: [0, 0, -Math.PI / 2] }, Math.PI); }
    k.cyl(C.metal, 0.075, 0.075, 0.012, { p: [-0.06, 0.34, 0.05], r: [Math.PI / 2, 0, 0] });
    bar(-0.06, 0.34, 0.06, 0.24, C.metal, 0.01, 0.06); bar(-0.06, 0.34, -0.18, 0.44, C.metal, 0.01, -0.06);
    // Socle et plaque du champion.
    box(k, C.boisFonce, d.w - 0.15, 0.05, d.d, 0, 0.025, 0);
    for (const x of [back, front]) box(k, C.metal, 0.12, 0.05, 0.06, x, 0.07, 0);
    box(k, GOLD, 0.3, 0.09, 0.012, 0, 0.1, d.d / 2 - 0.02, { r: [-0.4, 0, 0] });
  },
  piano(k, d) {
    const wood = '#1d1b2a';
    box(k, wood, d.w, d.h - 0.06, 0.3, 0, (d.h - 0.06) / 2 + 0.02, -d.d / 2 + 0.15);
    box(k, '#2b2940', d.w + 0.05, 0.05, 0.36, 0, d.h - 0.025, -d.d / 2 + 0.17);
    box(k, wood, d.w, 0.06, 0.36, 0, 0.66, 0.1);
    for (const x of SIDES) { box(k, wood, 0.07, 0.68, 0.07, x * (d.w / 2 - 0.05), 0.34, d.d / 2 - 0.08); box(k, wood, 0.05, 0.16, 0.34, x * (d.w / 2 - 0.025), 0.74, 0.1); }
    const n = 28;
    const kw = (d.w - 0.16) / n;
    for (let i = 0; i < n; i++) box(k, '#fffdf4', kw - 0.004, 0.022, 0.17, -d.w / 2 + 0.08 + (i + 0.5) * kw, 0.703, 0.16);
    for (let i = 0; i < n - 1; i++) if (![2, 6].includes(i % 7)) box(k, '#14131d', kw * 0.55, 0.026, 0.1, -d.w / 2 + 0.08 + (i + 1) * kw, 0.716, 0.125);
    box(k, '#8c1f14', d.w - 0.14, 0.01, 0.012, 0, 0.71, 0.066);
    box(k, C.papier, 0.34, 0.24, 0.008, 0, 0.92, -0.01, { r: [-0.2, 0, 0] });
    for (let i = 0; i < 5; i++) box(k, '#6a6a7c', 0.28, 0.004, 0.004, 0, 0.85 + i * 0.035, 0.001 - i * 0.007);
    for (const x of SIDES) { box(k, GOLD, 0.05, 0.02, 0.05, x * 0.58, 0.9, -0.01); tube(k, GOLD, 0.01, 0.12, x * 0.58, 0.96, 0); k.ball('#ffe7a8', 0.035, { p: [x * 0.58, 1.05, 0] }, 'glow'); }
    for (const x of [-0.06, 0.06]) box(k, GOLD, 0.045, 0.014, 0.1, x, 0.06, 0.05);
    // Un métronome, que personne n'écoute.
    k.add(new CylinderGeometry(0.03, 0.075, 0.2, 4).rotateY(Math.PI / 4), '#a5683a', { p: [-0.5, d.h + 0.1, -0.16] });
    box(k, GOLD, 0.008, 0.15, 0.008, -0.49, d.h + 0.11, -0.09, { r: [-0.16, 0, -0.25] });
  },
  fontaine(k, d) {
    k.lathe('#cfc8ba', [[0, 0], [d.w / 2 - 0.02, 0], [d.w / 2, 0.06], [d.w / 2 - 0.05, 0.12], [d.w / 2 - 0.03, 0.3], [d.w / 2, 0.36], [d.w / 2 - 0.09, 0.36], [d.w / 2 - 0.11, 0.2], [0, 0.18]]);
    k.cyl('#7cc4e8', d.w / 2 - 0.1, d.w / 2 - 0.1, 0.012, { p: [0, 0.3, 0] }, 'mat');
    k.cyl('#b9b1a2', 0.12, 0.18, 0.42, { p: [0, 0.4, 0] }).cyl('#cfc8ba', 0.17, 0.13, 0.05, { p: [0, 0.63, 0] });
    // Bottes, ciré, chapeau : le petit bonhomme est prêt pour la drache.
    for (const x of SIDES) { tube(k, BRONZE, 0.027, 0.12, x * 0.04, 0.71, 0); k.add(new SphereGeometry(0.035, 9, 6).scale(1, 0.6, 1.5), BRONZE, { p: [x * 0.04, 0.665, 0.018] }); }
    k.cone(BRONZE, 0.115, 0.26, { p: [0, 0.86, 0] }).ball(BRONZE, 0.065, { p: [0, 1.01, 0] }).cyl(BRONZE, 0.05, 0.1, 0.05, { p: [0, 1.065, 0] });
    tube(k, BRONZE, 0.018, 0.17, 0.08, 0.92, 0.06, { r: [0.5, 0, -0.9] });
    tube(k, '#73572f', 0.008, 0.52, 0.12, 1.12, 0.08);
    k.add(new SphereGeometry(0.24, 16, 7, 0, Math.PI * 2, 0, Math.PI / 2.6).scale(1, 0.72, 1), BRONZE, { p: [0.1, 1.24, 0.06] }).ball(BRONZE, 0.014, { p: [0.1, 1.425, 0.06] });
    // La pluie tombe du parapluie.
    for (let i = 0; i < 14; i++) { const a = (i / 14) * Math.PI * 2; const len = 0.72 + (i % 3) * 0.06; k.add(new CylinderGeometry(0.006, 0.009, len, 5), '#bfe8ff', { p: [0.1 + Math.sin(a) * 0.225, 1.31 - len / 2, 0.06 + Math.cos(a) * 0.225] }, 'glass').ball('#e6f7ff', 0.016, { p: [0.1 + Math.sin(a) * 0.225, 0.32, 0.06 + Math.cos(a) * 0.225] }); }
  },
} satisfies Partial<Record<FurnitureId, Maker>>;

export const MORE: { [K in keyof typeof makers]: Maker } = makers;
