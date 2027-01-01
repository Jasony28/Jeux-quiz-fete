/** Les meubles : bois clair, métal émaillé et tubes, fusionnés en un seul objet par type. */
import { BoxGeometry, type BufferGeometry, CylinderGeometry, Group, Mesh, MeshLambertMaterial, PlaneGeometry, SphereGeometry, TorusGeometry } from 'three';
import { type At, Kit } from '../../components/character3d/kit';
import { type FurnitureDef, type FurnitureId, PARCEL_SPOTS, furnitureDef } from '../data/furniture';
import { C, emoji, fit, glass, glow, paint, rounded, shade, solid } from './tools';

const T = 0.022;
type Maker = (k: Kit, d: FurnitureDef, signs: Sign[]) => void;
/** Panneau dessiné, collé sur le meuble. */
interface Sign { w: number; h: number; p: [number, number, number]; r?: [number, number, number]; draw: (g: CanvasRenderingContext2D, w: number, h: number) => void; lit?: boolean }

const box = (k: Kit, color: string, w: number, h: number, d: number, x: number, y: number, z: number, at: At = {}, look?: 'mat' | 'glow' | 'glass') => k.add(new BoxGeometry(w, h, d), color, { p: [x, y, z], ...at }, look);
const tube = (k: Kit, color: string, r: number, h: number, x: number, y: number, z: number, at: At = {}) => k.add(new CylinderGeometry(r, r, h, 10), color, { p: [x, y, z], ...at });

/** Planches droites, avec un petit rebord qui porte les étiquettes de prix. */
function boards(k: Kit, d: FurnitureDef, color: string, lip: string) {
  for (const s of d.shelves) {
    const w = (s.w ?? d.w - 0.06) + 0.02;
    const side = s.side ?? 0;
    const turn = side * (Math.PI / 2);
    const put = (c: string, bw: number, bh: number, bd: number, y: number, z: number, tilt = 0) => k.add(new BoxGeometry(bw, bh, bd).rotateX(tilt).translate(0, y, z).rotateY(turn), c, { p: [0, 0, 0] });
    if (s.tilt) {
      // Planche inclinée : un fond penché et une gouttière.
      put(color, w, s.h * 0.86, 0.012, s.y + s.h * 0.4, s.z - s.d / 2 - s.h * 0.13, -s.tilt);
      put(color, w, T, s.d + 0.03, s.y - T / 2, s.z);
      put(lip, w, 0.055, 0.014, s.y + 0.008, s.z + s.d / 2 + 0.018);
    } else {
      put(color, w, T, s.d + 0.01, s.y - T / 2, s.z);
      put(lip, w, 0.048, 0.012, s.y - 0.012, s.z + s.d / 2 + 0.008);
    }
  }
}
/** Place de l'étiquette d'un emplacement : hauteur et avancée depuis le centre de la planche. */
export const LABEL = { straight: { y: -0.012, z: 0.0155 }, tilted: { y: 0.008, z: 0.0265 } };

const MAKERS: Record<FurnitureId, Maker> = {
  comptoir(k, d, signs) {
    const { w, h } = d;
    const dz = d.d;
    box(k, C.bois, w, h - 0.05, dz - 0.08, 0, (h - 0.05) / 2, -0.02);
    for (let i = 0; i < 7; i++) box(k, C.boisClair, w / 7 - 0.03, h - 0.2, 0.02, -w / 2 + (w / 7) * (i + 0.5), h / 2 - 0.02, dz / 2 - 0.05);
    box(k, C.cobalt, w + 0.02, 0.09, dz - 0.05, 0, 0.045, 0);
    box(k, C.papier, w + 0.06, 0.05, dz + 0.06, 0, h - 0.025, 0);
    // Caisse enregistreuse, tournée vers l'arrière du comptoir.
    box(k, C.noir, 0.42, 0.12, 0.38, -0.72, h + 0.06, -0.05);
    box(k, '#3a3f58', 0.36, 0.2, 0.025, -0.72, h + 0.27, 0.06, { r: [0.28, 0, 0] });
    box(k, '#8fe0c0', 0.31, 0.15, 0.004, -0.72, h + 0.272, 0.045, { r: [0.28, 0, 0] }, 'glow');
    box(k, '#cfd6e0', 0.3, 0.012, 0.16, -0.72, h + 0.126, -0.14);
    box(k, '#3a3f58', 0.16, 0.05, 0.02, -0.72, h + 0.42, 0.1, { r: [-0.15, 0, 0] });
    // Terminal bancontact, côté client.
    box(k, '#2b2f45', 0.1, 0.035, 0.18, -0.22, h + 0.045, 0.2, { r: [0.35, 0, 0] });
    box(k, '#b9f2d0', 0.075, 0.006, 0.05, -0.22, h + 0.078, 0.155, { r: [0.35, 0, 0] }, 'glow');
    // Ramasse-monnaie
    tube(k, C.tomate, 0.085, 0.018, 0.05, h + 0.009, 0.2);
    tube(k, C.papier, 0.07, 0.02, 0.05, h + 0.011, 0.2);
    // Présentoir à sucettes, pour le charme
    tube(k, C.jaune, 0.05, 0.1, 0.98, h + 0.05, 0.1);
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * 6.28;
      tube(k, '#ffffff', 0.004, 0.16, 0.98 + Math.sin(a) * 0.03, h + 0.16, 0.1 + Math.cos(a) * 0.03);
      k.add(new SphereGeometry(0.024, 10, 8), [C.tomate, '#ff8fab', '#06d6a0', C.jaune, '#9d4edd', '#00b4d8', '#fb8500'][i], { p: [0.98 + Math.sin(a) * 0.04, h + 0.24, 0.1 + Math.cos(a) * 0.04] });
    }
    signs.push({
      w: 1.5, h: 0.3, p: [0, h * 0.56, dz / 2 - 0.036],
      draw: (g, sw, sh) => { rounded(g, 4, 4, sw - 8, sh - 8, sh * 0.2, C.cobalt, C.papier, sh * 0.05); fit(g, 'Merci de votre visite, à tantôt !', sw * 0.05, sh * 0.12, sw * 0.9, sh * 0.76, { color: C.papier, lines: 1 }); },
    });
  },

  presentoir(k, d, signs) {
    boards(k, d, '#2c56ad', C.jaune);
    for (const x of [-1, 1]) {
      box(k, C.cobalt, 0.03, d.h * 0.78, 0.05, x * (d.w / 2 - 0.015), d.h * 0.45, -0.2, { r: [-0.16, 0, 0] });
      box(k, C.cobalt, 0.03, 0.05, d.d, x * (d.w / 2 - 0.015), 0.1, 0);
      box(k, C.cobalt, 0.03, 0.5, 0.05, x * (d.w / 2 - 0.015), 0.3, 0.16, { r: [-0.32, 0, 0] });
    }
    signs.push({
      w: d.w - 0.02, h: 0.15, p: [0, d.h + 0.05, -0.27], lit: false,
      draw: (g, w, h) => { rounded(g, 3, 3, w - 6, h - 6, h * 0.18, C.cobalt, C.jaune, h * 0.07); fit(g, 'Journaux du jour', w * 0.04, h * 0.12, w * 0.92, h * 0.76, { color: C.papier, lines: 1 }); },
    });
    box(k, C.cobalt, d.w - 0.02, 0.15, 0.02, 0, d.h + 0.05, -0.283);
  },

  etagere(k, d) {
    boards(k, d, C.boisClair, C.papier);
    for (const x of [-1, 1]) box(k, C.bois, 0.035, d.h, d.d, x * (d.w / 2 - 0.018), d.h / 2, 0);
    box(k, '#d99f66', d.w - 0.06, d.h - 0.06, 0.012, 0, d.h / 2 + 0.02, -d.d / 2 + 0.01);
    box(k, C.bois, d.w, 0.035, d.d, 0, d.h - 0.018, 0);
    box(k, C.boisFonce, d.w - 0.05, 0.1, d.d - 0.05, 0, 0.05, -0.01);
  },

  colonne(k, d, signs) {
    boards(k, d, C.papier, C.jaune);
    for (const x of [-1, 1]) box(k, C.tomate, 0.025, d.h, d.d, x * (d.w / 2 - 0.013), d.h / 2, 0);
    box(k, C.tomate, d.w, d.h, 0.015, 0, d.h / 2, -d.d / 2 + 0.008);
    box(k, C.tomate, d.w, 0.13, d.d, 0, 0.065, 0);
    signs.push({ w: d.w, h: 0.17, p: [0, d.h + 0.085, 0.02], draw: (g, w, h) => { rounded(g, 2, 2, w - 4, h - 4, h * 0.3, C.jaune, C.encre, h * 0.05); fit(g, 'Allez, un dernier !', w * 0.06, h * 0.1, w * 0.88, h * 0.8, { lines: 1 }); } });
  },

  tourniquet(k, d, signs) {
    tube(k, C.metal, 0.022, d.h - 0.1, 0, d.h / 2, 0);
    tube(k, C.noir, 0.26, 0.03, 0, 0.015, 0);
    for (const s of d.shelves) {
      const turn = (s.side ?? 0) * (Math.PI / 2);
      const put = (c: string, w: number, h: number, dz: number, y: number, z: number, tilt = 0) => k.add(new BoxGeometry(w, h, dz).rotateX(tilt).translate(0, y, z).rotateY(turn), c);
      put(C.papier, 0.37, 0.2, 0.006, s.y + 0.1, s.z - 0.055, -(s.tilt ?? 0));
      put(C.cobalt, 0.37, 0.012, 0.09, s.y - 0.006, s.z);
      put(C.cobalt, 0.37, 0.045, 0.008, s.y + 0.012, s.z + 0.048);
    }
    for (const y of [0.66, 1.62]) k.add(new TorusGeometry(0.2, 0.01, 6, 20).rotateX(Math.PI / 2), C.cobalt, { p: [0, y, 0] });
    for (const r of [0, Math.PI]) signs.push({ w: 0.4, h: 0.14, p: [0, d.h - 0.02, r ? -0.012 : 0.012], r: [0, r, 0], draw: (g, w, h) => { rounded(g, 2, 2, w - 4, h - 4, h * 0.4, C.tomate, C.papier, h * 0.06); fit(g, 'Cartes', w * 0.1, h * 0.1, w * 0.8, h * 0.8, { color: C.papier, lines: 1 }); } });
  },

  murmag(k, d, signs) {
    boards(k, d, '#e9edf2', C.cobalt);
    for (const x of [-1, 1]) box(k, C.cobalt, 0.035, d.h, d.d, x * (d.w / 2 - 0.018), d.h / 2, 0);
    box(k, '#dfe6ee', d.w - 0.06, d.h, 0.015, 0, d.h / 2, -d.d / 2 + 0.008);
    box(k, C.cobalt, d.w, 0.18, d.d, 0, 0.09, 0);
    signs.push({ w: d.w, h: 0.16, p: [0, d.h - 0.04, d.d / 2 + 0.002], draw: (g, w, h) => { rounded(g, 2, 2, w - 4, h - 4, h * 0.14, C.cobalt, C.jaune, h * 0.06); fit(g, 'Presse & magazines', w * 0.05, h * 0.1, w * 0.9, h * 0.8, { color: C.papier, lines: 1 }); } });
    box(k, C.cobalt, d.w, 0.16, 0.04, 0, d.h - 0.04, d.d / 2 - 0.02);
  },

  gondole(k, d, signs) {
    // Une affiche à chaque bout : c'est le côté qu'on voit en entrant.
    const ends: [number, string, string, string, string][] = [[1, C.jaune, '#ffe07a', '🍬', 'Une chique et ça repart !'], [-1, C.tomate, '#e65a4c', '☔', 'Lire, c’est voyager sans la drache !']];
    for (const [side, color, light, icon, text] of ends) signs.push({
      w: d.d - 0.1, h: d.h * 0.72, p: [side * (d.w / 2 + 0.003), d.h * 0.54, 0], r: [0, (side * Math.PI) / 2, 0],
      draw: (g, w, h) => {
        rounded(g, 4, 4, w - 8, h - 8, w * 0.06, color, C.papier, w * 0.03);
        g.save();
        g.beginPath(); g.arc(w / 2, h * 0.34, w * 0.34, 0, Math.PI * 2); g.fillStyle = light; g.fill();
        g.restore();
        emoji(g, icon, w / 2, h * 0.34, w * 0.44, -0.12);
        fit(g, text, w * 0.1, h * 0.6, w * 0.8, h * 0.32, { color: color === C.jaune ? C.encre : C.papier, lines: 3 });
      },
    });
    boards(k, d, C.papier, C.jaune);
    for (const x of [-1, 1]) box(k, C.cobalt, 0.03, d.h, d.d, x * (d.w / 2 - 0.015), d.h / 2, 0);
    box(k, '#dfe6ee', d.w - 0.05, d.h - 0.08, 0.03, 0, d.h / 2, 0);
    box(k, C.cobalt, d.w, 0.035, d.d, 0, d.h, 0);
    box(k, C.nuit, d.w - 0.05, 0.09, d.d - 0.06, 0, 0.045, 0);
  },

  frigo(k, d, signs) {
    boards(k, d, '#e6eef5', C.jaune);
    for (const x of [-1, 1]) box(k, C.tomate, 0.05, d.h, d.d, x * (d.w / 2 - 0.025), d.h / 2, 0);
    box(k, '#f4f8fb', d.w - 0.08, d.h - 0.2, 0.02, 0, d.h / 2, -d.d / 2 + 0.02);
    box(k, C.tomate, d.w, 0.2, d.d, 0, 0.1, 0);
    box(k, C.tomate, d.w, 0.1, d.d, 0, d.h - 0.05, 0);
    for (const x of [-1, 1]) box(k, '#f4fbff', 0.02, d.h - 0.36, 0.02, x * (d.w / 2 - 0.065), d.h / 2 + 0.03, d.d / 2 - 0.05, {}, 'glow');
    box(k, '#cfe9ff', d.w - 0.1, d.h - 0.34, 0.01, 0, d.h / 2 + 0.03, d.d / 2 - 0.006, {}, 'glass');
    box(k, C.noir, 0.02, 0.5, 0.03, d.w / 2 - 0.1, d.h / 2, d.d / 2 + 0.01);
    signs.push({ w: d.w - 0.02, h: 0.2, p: [0, d.h + 0.08, d.d / 2 - 0.1], lit: true, draw: (g, w, h) => { rounded(g, 3, 3, w - 6, h - 6, h * 0.25, C.papier, C.tomate, h * 0.08); fit(g, 'Bien frais !', w * 0.06, h * 0.1, w * 0.88, h * 0.8, { color: C.tomate, lines: 1 }); } });
    box(k, C.tomate, d.w - 0.02, 0.2, 0.05, 0, d.h + 0.08, d.d / 2 - 0.13);
  },

  armoire(k, d, signs) {
    boards(k, d, C.boisClair, C.papier);
    for (const x of [-1, 1]) box(k, C.boisFonce, 0.035, d.h, d.d, x * (d.w / 2 - 0.018), d.h / 2, 0);
    box(k, C.bois, d.w - 0.06, d.h, 0.015, 0, d.h / 2, -d.d / 2 + 0.008);
    box(k, C.bois, d.w - 0.05, 0.66, d.d - 0.02, 0, 0.33, 0);
    for (const x of [-1, 1]) { box(k, C.boisClair, d.w / 2 - 0.08, 0.5, 0.012, x * d.w * 0.235, 0.34, d.d / 2 - 0.006); tube(k, C.jaune, 0.014, 0.02, x * 0.05, 0.36, d.d / 2 + 0.008, { r: [Math.PI / 2, 0, 0] }); }
    signs.push({
      w: d.w - 0.02, h: 0.17, p: [0, d.h + 0.06, 0.1],
      draw: (g, w, h) => { rounded(g, 3, 3, w - 6, h - 6, h * 0.16, C.encre, C.jaune, h * 0.06); emoji(g, '🔞', h * 0.6, h * 0.5, h * 0.56); fit(g, 'Interdit aux moins de 18 ans', h * 1.05, h * 0.12, w - h * 1.3, h * 0.76, { color: C.papier, lines: 1 }); },
    });
    box(k, C.encre, d.w - 0.02, 0.17, 0.02, 0, d.h + 0.06, 0.088);
  },

  table(k, d) {
    box(k, C.bois, d.w, 0.05, d.d, 0, d.h - 0.035, 0);
    box(k, C.boisClair, d.w - 0.14, 0.12, d.d - 0.14, 0, d.h - 0.12, 0);
    for (const x of [-1, 1]) for (const z of [-1, 1]) box(k, C.boisFonce, 0.07, d.h - 0.06, 0.07, x * (d.w / 2 - 0.08), (d.h - 0.06) / 2, z * (d.d / 2 - 0.08));
    box(k, C.boisClair, d.w - 0.1, 0.14, 0.03, 0, d.h + 0.06, 0);
    for (const s of [1, -1]) box(k, C.jaune, d.w - 0.02, 0.045, 0.012, 0, d.h + 0.004, s * (d.d / 2 - 0.045));
  },

  bibliotheque(k, d) {
    boards(k, d, '#9a6a40', C.jaune);
    for (const x of [-1, 1]) box(k, C.boisFonce, 0.04, d.h, d.d, x * (d.w / 2 - 0.02), d.h / 2, 0);
    box(k, '#7a4e2c', d.w - 0.06, d.h, 0.015, 0, d.h / 2, -d.d / 2 + 0.008);
    box(k, C.boisFonce, d.w + 0.06, 0.06, d.d + 0.05, 0, d.h + 0.01, 0.01);
    box(k, C.boisFonce, d.w, 0.09, d.d, 0, 0.045, 0);
  },

  rack(k, d) {
    for (const x of [-1, 1]) for (const z of [-1, 1]) box(k, C.gris, 0.035, d.h, 0.035, x * (d.w / 2 - 0.018), d.h / 2, z * (d.d / 2 - 0.018));
    for (const y of [0.1, 0.7, 1.3]) { box(k, '#aab3bd', d.w, 0.025, d.d, 0, y, 0); box(k, C.tomate, d.w, 0.05, 0.02, 0, y - 0.01, d.d / 2); }
    box(k, C.gris, d.w, 0.03, 0.02, 0, d.h - 0.02, -d.d / 2 + 0.02);
  },

  colis(k, d, signs) {
    for (const x of [-1, 0, 1]) box(k, C.papier, 0.025, d.h, d.d, x * (d.w / 2 - 0.013), d.h / 2, 0);
    for (const y of [...new Set(PARCEL_SPOTS.map((p) => p[1]))]) { box(k, C.papier, d.w, 0.022, d.d, 0, y - 0.011, 0); box(k, C.vert, d.w, 0.04, 0.012, 0, y - 0.01, d.d / 2 + 0.005); }
    box(k, '#dfe6ee', d.w, d.h, 0.012, 0, d.h / 2, -d.d / 2 + 0.006);
    box(k, C.vert, d.w + 0.02, 0.2, d.d + 0.02, 0, d.h + 0.02, 0);
    signs.push({ w: d.w, h: 0.18, p: [0, d.h + 0.02, d.d / 2 + 0.013], draw: (g, w, h) => { g.fillStyle = C.vert; g.fillRect(0, 0, w, h); emoji(g, '📦', h * 0.7, h * 0.5, h * 0.66); fit(g, 'Point colis', h * 1.2, h * 0.08, w - h * 1.5, h * 0.84, { color: C.papier, lines: 1 }); } });
  },

  plante(k) {
    k.cyl(C.tomate, 0.2, 0.15, 0.32, { p: [0, 0.16, 0] }).cyl('#5b3a26', 0.18, 0.18, 0.02, { p: [0, 0.315, 0] }).ring(C.papier, 0.195, 0.014, { p: [0, 0.3, 0] });
    for (let i = 0; i < 11; i++) {
      const a = i * 2.4;
      const r = 0.08 + (i % 4) * 0.055;
      const y = 0.55 + i * 0.062;
      const tilt = 0.35 + (i % 3) * 0.2;
      tube(k, '#3f8f5c', 0.009, y - 0.3, (Math.sin(a) * r) / 2, (y + 0.3) / 2, (Math.cos(a) * r) / 2, { r: [Math.cos(a) * r, 0, -Math.sin(a) * r] });
      k.add(new SphereGeometry(0.155, 10, 7).scale(0.85, 0.12, 1.1).translate(0, 0, 0.1).rotateX(tilt).rotateY(a), i % 2 ? '#3f9a5f' : '#57b673', { p: [Math.sin(a) * r, y, Math.cos(a) * r] });
    }
  },

  tapis(k, d) {
    box(k, C.tomate, d.w, 0.012, d.d, 0, 0.006, 0);
    box(k, C.jaune, d.w - 0.16, 0.014, d.d - 0.16, 0, 0.007, 0);
    box(k, C.cobalt, d.w - 0.24, 0.016, d.d - 0.24, 0, 0.008, 0);
    for (let i = 0; i < 3; i++) k.add(new CylinderGeometry(0.17, 0.17, 0.018, 4).rotateY(Math.PI / 4), i % 2 ? C.tomate : C.papier, { p: [(i - 1) * 0.5, 0.0095, 0] });
    for (const s of [-1, 1]) for (let i = 0; i < 18; i++) box(k, C.papier, 0.05, 0.006, 0.02, s * (d.w / 2 + 0.02), 0.004, -d.d / 2 + (i + 0.5) * (d.d / 18));
  },

  lampe(k, d) {
    k.cyl(C.noir, 0.17, 0.19, 0.03, { p: [0, 0.015, 0] });
    tube(k, C.noir, 0.014, d.h - 0.3, 0, (d.h - 0.3) / 2, 0);
    k.add(new CylinderGeometry(0.13, 0.22, 0.28, 20, 1, true), '#ffe7a8', { p: [0, d.h - 0.17, 0] }, 'glow').ball('#fffbe8', 0.07, { p: [0, d.h - 0.2, 0] }, 'glow');
  },

  fauteuil(k) {
    const c = C.vert;
    box(k, c, 0.62, 0.2, 0.62, 0, 0.3, 0.04);
    k.add(new BoxGeometry(0.66, 0.6, 0.18), c, { p: [0, 0.62, -0.3], r: [-0.14, 0, 0] });
    for (const x of [-1, 1]) { box(k, '#276a4c', 0.14, 0.4, 0.7, x * 0.35, 0.36, 0.02); tube(k, '#276a4c', 0.07, 0.7, x * 0.35, 0.56, 0.02, { r: [Math.PI / 2, 0, 0] }); for (const z of [-0.26, 0.3]) tube(k, C.boisFonce, 0.022, 0.16, x * 0.32, 0.08, z); }
    k.add(new SphereGeometry(0.3, 14, 8).scale(1, 0.22, 0.95), '#3c9870', { p: [0, 0.42, 0.06] });
    k.add(new BoxGeometry(0.34, 0.32, 0.1), C.jaune, { p: [0.05, 0.6, -0.12], r: [-0.2, 0, 0.15] });
  },

  distributeur(k) {
    k.cyl(C.noir, 0.15, 0.19, 0.04, { p: [0, 0.02, 0] });
    tube(k, C.tomate, 0.035, 0.5, 0, 0.28, 0);
    k.cyl(C.tomate, 0.15, 0.17, 0.28, { p: [0, 0.66, 0] });
    box(k, C.metal, 0.12, 0.12, 0.03, 0, 0.67, 0.155);
    tube(k, C.noir, 0.03, 0.03, 0, 0.69, 0.18, { r: [Math.PI / 2, 0, 0] });
    k.ball('#ffffff', 0.215, { p: [0, 0.98, 0] }, 'glass');
    const colors = [C.tomate, C.jaune, '#06d6a0', '#3a86ff', '#ff8fab', '#9d4edd', '#ffffff'];
    for (let i = 0; i < 46; i++) { const a = i * 2.4; const y = (i / 46) * 0.24; const r = Math.sqrt(Math.max(0, 0.03 - (y - 0.13) ** 2)) * Math.sqrt((i % 5) / 5 + 0.2); k.add(new SphereGeometry(0.032, 7, 5), colors[i % 7], { p: [Math.sin(a) * r, 0.84 + y, Math.cos(a) * r] }); }
    k.cyl(C.tomate, 0.06, 0.14, 0.09, { p: [0, 1.2, 0] }).ball(C.tomate, 0.03, { p: [0, 1.26, 0] });
  },

  sapin(k, d) {
    k.cyl(C.boisFonce, 0.06, 0.07, 0.3, { p: [0, 0.15, 0] }).cyl(C.tomate, 0.2, 0.16, 0.2, { p: [0, 0.1, 0] });
    [[0.45, 0.62, 0.52], [0.37, 0.56, 0.92], [0.28, 0.5, 1.28], [0.18, 0.4, 1.6]].forEach(([r, h, y], i) => k.add(new CylinderGeometry(0.02, r, h, 14), i % 2 ? '#2c7a4b' : '#246640', { p: [0, y, 0] }));
    const colors = [C.tomate, C.jaune, '#8ecae6', '#ff8fab'];
    for (let i = 0; i < 26; i++) { const t = i / 26; const a = i * 2.1; const r = 0.43 * (1 - t) + 0.07; k.add(new SphereGeometry(0.035, 8, 6), colors[i % 4], { p: [Math.sin(a) * r, 0.36 + t * 1.3, Math.cos(a) * r] }, i % 3 ? 'mat' : 'glow'); }
    k.star(C.jaune, 0.12, { p: [0, d.h - 0.1, 0] }, 'glow');
  },

  chat(k) {
    k.ring('#b07f48', 0.23, 0.06, { p: [0, 0.07, 0] }).cyl('#d8b384', 0.22, 0.22, 0.05, { p: [0, 0.03, 0] });
    const fur = '#e8933a';
    k.add(new SphereGeometry(0.17, 16, 12).scale(1.15, 0.62, 0.92), fur, { p: [0.02, 0.15, -0.02] });
    k.ball(fur, 0.1, { p: [-0.15, 0.19, 0.08] }).ball('#fff3e0', 0.045, { p: [-0.18, 0.17, 0.155] }).ball(C.encre, 0.011, { p: [-0.185, 0.185, 0.198] });
    for (const s of [-1, 1]) k.add(new CylinderGeometry(0.002, 0.035, 0.07, 4), fur, { p: [-0.15 + s * 0.055, 0.285, 0.07], r: [0, 0, -s * 0.25] });
    for (const s of [-1, 1]) box(k, C.encre, 0.035, 0.007, 0.008, -0.158 + s * 0.038, 0.208, 0.176, { r: [0, -0.2, s * 0.15] });
    k.ring(fur, 0.15, 0.032, { p: [0.05, 0.13, 0.05] }, Math.PI * 0.9);
    for (let i = 0; i < 4; i++) box(k, '#c8701f', 0.02, 0.012, 0.17, -0.02 + i * 0.05, 0.248 - Math.abs(i - 1.2) * 0.01, -0.02);
  },
};

interface Built { geometry: Partial<Record<'mat' | 'glow' | 'glass', BufferGeometry>>; signs: { geometry: BufferGeometry; material: MeshLambertMaterial }[] }
const built = new Map<FurnitureId, Built>();
function buildType(t: FurnitureId): Built {
  let b = built.get(t);
  if (!b) {
    const k = new Kit();
    const signs: Sign[] = [];
    MAKERS[t](k, furnitureDef(t), signs);
    b = {
      geometry: k.build(),
      signs: signs.map((s) => {
        const g = new PlaneGeometry(s.w, s.h);
        if (s.r) g.rotateX(s.r[0]).rotateY(s.r[1]).rotateZ(s.r[2]);
        g.translate(...s.p);
        const map = paint(Math.round((s.w / s.h) * 128), 128, s.draw);
        return { geometry: g, material: new MeshLambertMaterial({ map, transparent: true, fog: false, ...(s.lit ? { emissive: 0xffffff, emissiveMap: map, emissiveIntensity: 0.5 } : {}) }) };
      }),
    };
    built.set(t, b);
  }
  return b;
}

const MATS = { mat: solid, glow, glass };
/** Ombre de contact sous le meuble. */
const shadowOf = (d: FurnitureDef) => {
  const g = new Group();
  for (const [grow, y] of [[0.1, 0.004], [0.04, 0.005]] as const) {
    const m = new Mesh(new PlaneGeometry(d.w + grow, d.d + grow).rotateX(-Math.PI / 2), shade);
    m.position.y = y;
    m.renderOrder = 1;
    g.add(m);
  }
  return g;
};

/** Un meuble prêt à poser. `ghost` : version transparente pour choisir l'endroit. */
export function furnitureMesh(t: FurnitureId): Group {
  const root = new Group();
  const b = buildType(t);
  for (const [name, g] of Object.entries(b.geometry)) root.add(new Mesh(g, MATS[name as keyof typeof MATS]));
  for (const s of b.signs) root.add(new Mesh(s.geometry, s.material));
  const d = furnitureDef(t);
  if (!d.flat) root.add(shadowOf(d));
  return root;
}
