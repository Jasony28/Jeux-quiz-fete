/** Suite des emballages : gobelets, cornets, pains, bouquets, jeux et pochettes de cartes. */
import type { Product, Shape } from '../data/products';
import { hash, seeded } from '../sim/rng';
import { type Cover, type G, INK, burst, fill, frame, rays } from './brush';
import { C, TEXT_FONT, dots, emoji, fit, mix, rounded } from './tools';

const disc = (g: G, x: number, y: number, r: number, color: string) => { g.fillStyle = color; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); };
/** Les glaces en coupe partagent la forme du gobelet. */
const ICE = new Set(['brasilienne', 'speculooglace']);

const covers = {
  gobelet(g, w, h, p) {
    const [bg, ink, icon] = p.art;
    fill(g, w, h, ICE.has(p.id) ? '#fff7e6' : C.papier);
    g.fillStyle = bg;
    g.fillRect(0, h * 0.34, w, h * 0.5);
    g.fillStyle = mix(bg, '#000000', 0.18);
    for (let i = 0; i < 16; i++) g.fillRect((i / 16) * w, h * 0.34, w * 0.012, h * 0.5);
    rounded(g, w * 0.16, h * 0.4, w * 0.68, h * 0.38, h * 0.08, C.papier, INK, h * 0.018);
    emoji(g, icon, w * 0.5, h * 0.51, h * 0.2);
    fit(g, p.name, w * 0.19, h * 0.61, w * 0.62, h * 0.15, { color: INK, lines: 2 });
    g.fillStyle = ink === C.papier ? C.jaune : mix(ink, bg, 0.3);
    g.fillRect(0, h * 0.3, w, h * 0.04);
    g.fillRect(0, h * 0.84, w, h * 0.04);
  },
  cornet(g, w, h, p) {
    const [bg, ink] = p.art;
    const rnd = seeded(p.id);
    // En bas la gaufrette (ou l'emballage), en haut la glace.
    const rocket = p.id === 'fusee';
    fill(g, w, h, rocket ? mix(ink, '#ffffff', 0.15) : '#d9a05b');
    if (rocket) { g.fillStyle = C.cobalt; for (let i = 0; i < 6; i++) g.fillRect((i / 6) * w, h * 0.42, w / 12, h * 0.58); }
    else {
      g.strokeStyle = '#a9713a';
      g.lineWidth = w * 0.012;
      for (let i = -8; i < 16; i++) for (const s of [1, -1]) { g.beginPath(); g.moveTo((i / 8) * w, h * 0.4); g.lineTo((i / 8) * w + s * h * 0.6, h); g.stroke(); }
    }
    g.fillStyle = bg;
    g.fillRect(0, 0, w, h * 0.38);
    for (let i = 0; i < 9; i++) disc(g, ((i + 0.5) / 9) * w, h * 0.38, w * 0.065, bg);
    if (rocket) { g.fillStyle = ink; g.fillRect(0, h * 0.13, w, h * 0.12); } else for (let i = 0; i < 40; i++) disc(g, rnd() * w, rnd() * h * 0.36, w * 0.011, i % 2 ? '#ffffff' : mix(bg, '#8a5a33', 0.35));
  },
  pain(g, w, h, p) {
    const [bg, ink, icon] = p.art;
    const rnd = seeded(p.id);
    const light = g.createLinearGradient(0, 0, 0, h);
    light.addColorStop(0, mix(bg, '#7a3e13', 0.32));
    light.addColorStop(0.45, bg);
    light.addColorStop(1, mix(bg, '#7a3e13', 0.22));
    g.fillStyle = light;
    g.fillRect(0, 0, w, h);
    if (p.id.startsWith('pistolet')) {
      // La garniture dépasse au milieu.
      g.fillStyle = mix(bg, '#fff3df', 0.6);
      g.fillRect(0, h * 0.44, w, h * 0.16);
      const green = '#6aa84f';
      for (let i = 0; i < 22; i++) disc(g, (i / 21) * w, h * (0.49 + (i % 2) * 0.03), h * 0.045, green);
      for (let i = 0; i < 16; i++) disc(g, (i / 15) * w, h * 0.555, h * 0.05, p.id === 'pistoletfromage' ? '#ffcf33' : '#d9584a');
      for (let i = 0; i < 26; i++) disc(g, rnd() * w, h * (0.08 + rnd() * 0.26), h * 0.014, '#fff3df');
    } else if (p.id === 'couque') {
      g.strokeStyle = mix(bg, '#5b3410', 0.55);
      g.lineWidth = h * 0.05;
      for (let i = 0; i < 7; i++) { g.beginPath(); g.moveTo(w * (0.1 + i * 0.14), h * 0.9); g.quadraticCurveTo(w * (0.02 + i * 0.14), h * 0.4, w * (0.16 + i * 0.13), h * 0.08); g.stroke(); }
      g.fillStyle = '#3c1f0e';
      g.fillRect(0, h * 0.44, w * 0.09, h * 0.2);
      g.fillRect(w * 0.91, h * 0.44, w * 0.09, h * 0.2);
    } else if (p.id === 'tartariz') {
      g.fillStyle = '#c98a4a';
      g.fillRect(0, h * 0.56, w, h * 0.44);
      for (let i = 0; i < 18; i++) disc(g, rnd() * w, h * (0.1 + rnd() * 0.4), h * (0.03 + rnd() * 0.05), mix(bg, '#8a4a1a', 0.4 + rnd() * 0.3));
    } else {
      for (let i = 0; i < 24; i++) disc(g, rnd() * w, h * (0.15 + rnd() * 0.7), h * 0.035, i % 3 ? '#4a2608' : '#fffaf0');
      if (p.id === 'cougnou') { disc(g, w * 0.5, h * 0.48, h * 0.2, '#fffaf0'); emoji(g, icon, w * 0.5, h * 0.5, h * 0.28); }
    }
    g.globalAlpha = 0.25;
    g.fillStyle = mix('#ffffff', ink, 0.1);
    g.beginPath(); g.ellipse(w * 0.42, h * 0.16, w * 0.24, h * 0.06, -0.08, 0, 7); g.fill();
    g.globalAlpha = 1;
  },
  bouquet(g, w, h, p) {
    const [bg, ink, icon] = p.art;
    fill(g, w, h, '#57995f');
    // Les fleurs, serrées dans le haut de l'image.
    const rnd = seeded(p.id);
    for (let i = 0; i < 26; i++) disc(g, rnd() * w, h * rnd() * 0.42, h * 0.035, i % 2 ? '#3f8f5c' : '#7cb87f');
    for (let row = 0; row < 4; row++) for (let i = 0; i < 6; i++) {
      const [x, y] = [((i + (row % 2) * 0.5 + 0.25) / 6) * w, h * (0.05 + row * 0.1)];
      disc(g, x, y, h * 0.052, mix(bg, '#000000', 0.14));
      disc(g, x, y - h * 0.006, h * 0.045, bg);
      if (row % 2) emoji(g, icon, x, y, h * 0.085); else disc(g, x, y, h * 0.018, mix(bg, ink, 0.65));
    }
    // Le papier, et son ruban.
    fill2(g, 0, h * 0.44, w, h * 0.56, mix('#fff4e0', bg, 0.12));
    dots(g, 0, h * 0.44, w, h * 0.56, h * 0.06, mix('#fff4e0', bg, 0.4), 0);
    fill2(g, 0, h * 0.72, w, h * 0.05, mix(bg, '#000000', 0.25));
    // Pastilles pour les fleurs en relief : pétales, cœur et feuille.
    [bg, mix(bg, '#ffffff', 0.22), mix(bg, '#000000', 0.14), mix(bg, ink, 0.65), '#4c9a62'].forEach((c, i) => fill2(g, (i / 5) * w, h * 0.95, w / 5 + 1, h * 0.05, c));
  },
  jeu(g, w, h, p) {
    const [bg, ink, icon] = p.art;
    fill(g, w, h, bg);
    rays(g, w, h, w / 2, h * 0.6, mix(bg, '#ffffff', 0.16), 16);
    fit(g, p.name, w * 0.06, h * 0.05, w * 0.88, h * 0.27, { color: ink, lines: 2, stroke: INK, strokeWidth: w * 0.026 });
    disc(g, w * 0.5, h * 0.6, w * 0.25, INK);
    disc(g, w * 0.5, h * 0.6, w * 0.235, C.papier);
    emoji(g, icon, w * 0.5, h * 0.6, w * 0.32);
    const n = hash(p.id);
    rounded(g, w * 0.05, h * 0.85, w * 0.42, h * 0.1, h * 0.03, C.papier, INK, w * 0.01);
    fit(g, `${2 + (n % 2)} à ${4 + (n % 5)} joueurs`, w * 0.07, h * 0.86, w * 0.38, h * 0.08, { color: INK, lines: 1 });
    burst(g, w * 0.83, h * 0.84, w * 0.13, C.jaune);
    fit(g, `${6 + (n % 4) * 2}+`, w * 0.74, h * 0.77, w * 0.18, h * 0.14, { color: INK, lines: 1 });
    frame(g, w, h, w * 0.018);
  },
  pochette(g, w, h, p) {
    const [bg, ink, icon] = p.art;
    const shine = g.createLinearGradient(0, 0, w, h);
    shine.addColorStop(0, mix(bg, '#ffffff', 0.35));
    shine.addColorStop(0.45, bg);
    shine.addColorStop(0.55, mix(bg, '#ffffff', 0.5));
    shine.addColorStop(1, mix(bg, '#000000', 0.25));
    g.fillStyle = shine;
    g.fillRect(0, 0, w, h);
    rays(g, w, h, w / 2, h * 0.56, mix(bg, ink, 0.18), 12);
    emoji(g, icon, w / 2, h * 0.57, w * 0.62);
    fit(g, p.name, w * 0.06, h * 0.09, w * 0.88, h * 0.21, { color: ink, lines: 2, stroke: INK, strokeWidth: w * 0.045 });
    rounded(g, w * 0.16, h * 0.82, w * 0.68, h * 0.09, w * 0.04, INK);
    fit(g, '10 cartes', w * 0.2, h * 0.825, w * 0.6, h * 0.08, { font: TEXT_FONT, weight: 900, color: '#fff', lines: 1 });
    // Bords soudés.
    for (const y of [0, h * 0.945]) { fill2(g, 0, y, w, h * 0.055, mix(bg, '#ffffff', 0.45)); g.fillStyle = mix(bg, '#000000', 0.25); for (let i = 0; i < 18; i++) g.fillRect((i / 18) * w, y, w / 44, h * 0.055); }
  },
} satisfies Partial<Record<Shape, Cover>>;
function fill2(g: G, x: number, y: number, w: number, h: number, color: string) { g.fillStyle = color; g.fillRect(x, y, w, h); }

export const MORE_COVERS: { [K in keyof typeof covers]: Cover } = covers;

/** Timbres, recharges et cartes de trajets : ce qui se vend au comptoir sans se gratter. */
export function service(g: G, w: number, h: number, p: Product) {
  const [bg, ink, icon] = p.art;
  if (p.id.startsWith('timbre')) {
    // Une planche de timbres, avec ses petites dents.
    fill(g, w, h, C.papier);
    for (let i = 0; i < 6; i++) {
      const [x, y, sw, sh] = [w * (0.07 + (i % 2) * 0.45), h * (0.05 + Math.floor(i / 2) * 0.24), w * 0.41, h * 0.21];
      g.fillStyle = i % 3 ? bg : mix(bg, '#ffffff', 0.25);
      g.fillRect(x, y, sw, sh);
      for (let k = 0; k <= 8; k++) { disc(g, x + (k / 8) * sw, y, w * 0.014, C.papier); disc(g, x + (k / 8) * sw, y + sh, w * 0.014, C.papier); }
      emoji(g, i % 2 ? '👑' : icon, x + sw * 0.5, y + sh * 0.52, sh * 0.6);
    }
    fit(g, p.name, w * 0.06, h * 0.78, w * 0.88, h * 0.17, { color: INK, lines: 2 });
  } else {
    fill(g, w, h, bg);
    g.fillStyle = mix(bg, '#ffffff', 0.22);
    g.beginPath(); g.moveTo(0, h * 0.62); g.quadraticCurveTo(w * 0.5, h * 0.36, w, h * 0.66); g.lineTo(w, h); g.lineTo(0, h); g.fill();
    emoji(g, icon, w * 0.5, h * 0.55, h * 0.3);
    fit(g, p.name, w * 0.07, h * 0.06, w * 0.86, h * 0.3, { color: ink, lines: 3 });
    rounded(g, w * 0.12, h * 0.78, w * 0.76, h * 0.13, h * 0.03, C.papier, INK, w * 0.014);
    fit(g, p.id === 'bus' ? 'N’oublie pas de composter' : 'Crédit valable un an', w * 0.15, h * 0.79, w * 0.7, h * 0.11, { color: INK, lines: 2, font: TEXT_FONT, weight: 800 });
  }
  frame(g, w, h, w * 0.025);
}
