/** Les emballages : chaque produit a sa couverture, dessinée au pinceau numérique. */
import type { Headline } from '../data/calendar';
import { type Product, SHAPES } from '../data/products';
import { hash, seeded } from '../sim/rng';
import { C, type Draw, TEXT_FONT, TITLE_FONT, dots, emoji, fit, mix, rounded } from './tools';

type G = CanvasRenderingContext2D;
type Cover = (g: G, w: number, h: number, p: Product, news: Headline | null) => void;

const INK = C.encre;
/** Lignes de faux texte. */
function lorem(g: G, x: number, y: number, w: number, h: number, step: number, color: string, seed: string) {
  const rnd = seeded(seed);
  g.fillStyle = color;
  for (let k = 0; y + k * step < y + h; k++) g.fillRect(x, y + k * step, w * (rnd() < 0.2 ? 0.55 + rnd() * 0.3 : 0.94 + rnd() * 0.06), step * 0.42);
}
const frame = (g: G, w: number, h: number, line: number, color = INK) => { g.strokeStyle = color; g.lineWidth = line; g.strokeRect(line / 2, line / 2, w - line, h - line); };
const fill = (g: G, w: number, h: number, color: string) => { g.fillStyle = color; g.fillRect(0, 0, w, h); };
function burst(g: G, x: number, y: number, r: number, color: string, points = 12) {
  g.beginPath();
  for (let i = 0; i < points * 2; i++) {
    const a = (i / points) * Math.PI;
    const k = i % 2 ? r * 0.76 : r;
    g.lineTo(x + Math.cos(a) * k, y + Math.sin(a) * k);
  }
  g.closePath();
  g.fillStyle = color;
  g.fill();
  g.strokeStyle = INK;
  g.lineWidth = Math.max(1.5, r * 0.07);
  g.stroke();
}
/** Rayons qui partent du centre, façon couverture de BD. */
function rays(g: G, w: number, h: number, x: number, y: number, color: string, n = 14) {
  g.fillStyle = color;
  const r = Math.hypot(w, h);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
    g.lineTo(x + Math.cos(a + Math.PI / n) * r, y + Math.sin(a + Math.PI / n) * r);
    g.fill();
  }
}
function barcode(g: G, x: number, y: number, w: number, h: number, seed: string) {
  const rnd = seeded(seed);
  g.fillStyle = '#fff';
  g.fillRect(x, y, w, h);
  g.fillStyle = '#111';
  for (let i = w * 0.08; i < w * 0.9; ) { const k = 1 + rnd() * (w * 0.05); g.fillRect(x + i, y + h * 0.1, k, h * 0.78); i += k + 1 + rnd() * w * 0.05; }
}

const FOREIGN: Record<string, [string, string][]> = {
  nieuwtje: [['FRIET BLIJFT GOUD', 'Mayonaise wint opnieuw van ketchup.'], ['DE TREIN WAS OP TIJD', 'Reizigers in shock.'], ['GRIJS MAAR GEZELLIG', 'Neem toch maar een paraplu mee.'], ['DUIF WINT VERKIEZING', 'Coalitie met de meeuwen mogelijk.']],
  grenzblatt: [['ALLES PÜNKTLICH', 'Ganz Eupen atmet auf.'], ['WAFFEL DES JAHRES', 'Die Jury braucht jetzt eine Pause.'], ['REGEN ERWARTET', 'Niemand ist überrascht.'], ['DER BUS KAM ZU FRÜH', 'Untersuchung läuft.']],
  drizzle: [['STILL NO GOVERNMENT', 'Nobody has noticed yet.'], ['IT RAINED. AGAIN.', 'Residents described as “unmoved”.'], ['FRIES ARE NOT FRENCH', 'Embassy issues firm statement.'], ['TUNNEL CLOSED FOREVER', 'Or until Monday, sources say.']],
};

const COVERS: Record<Product['shape'], Cover> = {
  journal(g, w, h, p, news) {
    const [bg, ink] = p.art;
    fill(g, w, h, bg);
    const foreign = FOREIGN[p.id];
    const title = foreign ? foreign[hash(`${p.id}${news?.title ?? ''}`) % foreign.length] : [news?.title ?? 'ÉDITION DU JOUR', news?.lead ?? 'Toute l’actualité du quartier.'];
    const pad = w * 0.06;
    fit(g, p.name, pad, h * 0.02, w - pad * 2, h * 0.13, { color: ink, lines: 1, weight: 800 });
    g.fillStyle = ink;
    g.fillRect(pad, h * 0.155, w - pad * 2, h * 0.012);
    g.fillStyle = mix(ink, bg, 0.3);
    g.fillRect(pad, h * 0.176, w - pad * 2, h * 0.004);
    const used = fit(g, title[0], pad, h * 0.195, w - pad * 2, h * 0.2, { font: TEXT_FONT, weight: 900, color: '#15171f', valign: 'top', lines: 3 });
    const top = h * 0.205 + used;
    fit(g, title[1], pad, top, w - pad * 2, h * 0.085, { font: TEXT_FONT, weight: 600, color: '#3a3d48', valign: 'top', lines: 2, max: h * 0.045 });
    // Photo du jour
    const [py, ph] = [top + h * 0.1, h * 0.28];
    g.fillStyle = mix(ink, '#ffffff', 0.72);
    g.fillRect(pad, py, w * 0.56, ph);
    dots(g, pad, py, w * 0.55, ph, w * 0.035, mix(ink, '#ffffff', 0.45), 0.8);
    emoji(g, foreign ? p.art[2] : news?.icon ?? p.art[2], pad + w * 0.28, py + ph * 0.52, ph * 0.68);
    g.strokeStyle = '#15171f';
    g.lineWidth = w * 0.007;
    g.strokeRect(pad, py, w * 0.56, ph);
    lorem(g, w * 0.66, py, w * 0.28, ph, h * 0.021, '#8b8f99', p.id);
    const bottom = py + ph + h * 0.025;
    for (const k of [0, 1, 2]) lorem(g, pad + k * (w - pad) * 0.318, bottom, w * 0.27, h * 0.965 - bottom, h * 0.021, '#8b8f99', `${p.id}${k}`);
  },

  magazine(g, w, h, p) {
    const [bg, ink, icon] = p.art;
    fill(g, w, h, bg);
    rays(g, w, h, w / 2, h * 0.56, mix(bg, '#ffffff', 0.16), 12);
    dots(g, 0, h * 0.62, w, h * 0.38, w * 0.06, mix(bg, ink, 0.22), 0.9);
    emoji(g, icon, w * 0.5, h * 0.53, w * 0.62, -0.06);
    fit(g, p.name, w * 0.05, h * 0.025, w * 0.9, h * 0.2, { color: ink, lines: 2, stroke: mix(bg, '#000000', 0.45), strokeWidth: h * 0.016 });
    burst(g, w * 0.8, h * 0.33, w * 0.135, C.jaune);
    fit(g, ['NOUVEAU', 'JEUX !', 'N° 1', 'TEST'][hash(p.id) % 4], w * 0.69, h * 0.28, w * 0.22, h * 0.1, { lines: 1, max: h * 0.05 });
    const rnd = seeded(p.id);
    g.fillStyle = ink;
    for (let k = 0; k < 3; k++) {
      rounded(g, w * 0.06, h * (0.77 + k * 0.065), w * (0.38 + rnd() * 0.22), h * 0.042, 3, ink);
      g.fillStyle = bg;
      g.fillRect(w * 0.09, h * (0.785 + k * 0.065), w * (0.28 + rnd() * 0.1), h * 0.012);
    }
    barcode(g, w * 0.73, h * 0.865, w * 0.22, h * 0.1, p.id);
    frame(g, w, h, w * 0.018);
  },

  album(g, w, h, p) {
    const [bg, ink, icon] = p.art;
    fill(g, w, h, bg);
    rays(g, w, h, w / 2, h * 0.64, mix(bg, '#ffffff', 0.14), 11);
    g.beginPath();
    g.arc(w / 2, h * 0.63, w * 0.34, 0, 7);
    g.fillStyle = ink;
    g.fill();
    g.strokeStyle = INK;
    g.lineWidth = w * 0.014;
    g.stroke();
    dots(g, w * 0.2, h * 0.68, w * 0.6, h * 0.16, w * 0.045, mix(ink, bg, 0.3), 0.8);
    emoji(g, icon, w / 2, h * 0.62, w * 0.5);
    rounded(g, w * 0.05, h * 0.045, w * 0.9, h * 0.22, w * 0.03, C.papier, INK, w * 0.014);
    fit(g, p.name, w * 0.08, h * 0.055, w * 0.84, h * 0.2, { color: mix(bg, '#000000', 0.25), lines: 2 });
    rounded(g, w * 0.33, h * 0.905, w * 0.34, h * 0.06, w * 0.02, C.jaune, INK, w * 0.01);
    fit(g, `TOME ${1 + (hash(p.id) % 24)}`, w * 0.35, h * 0.908, w * 0.3, h * 0.054, { lines: 1 });
    frame(g, w, h, w * 0.018);
  },

  livre(g, w, h, p) {
    const [bg, ink, icon] = p.art;
    fill(g, w, h, bg);
    frame(g, w, h, w * 0.02);
    g.strokeStyle = mix(bg, ink, 0.55);
    g.lineWidth = w * 0.012;
    g.strokeRect(w * 0.07, h * 0.05, w * 0.86, h * 0.9);
    fit(g, p.name, w * 0.11, h * 0.08, w * 0.78, h * 0.34, { color: ink, lines: 4 });
    emoji(g, icon, w / 2, h * 0.63, w * 0.5);
    g.fillStyle = mix(bg, ink, 0.8);
    g.fillRect(w * 0.3, h * 0.87, w * 0.4, h * 0.012);
    g.fillRect(w * 0.36, h * 0.895, w * 0.28, h * 0.01);
  },

  carte(g, w, h, p) {
    const [bg, ink, icon] = p.art;
    fill(g, w, h, bg);
    const view = p.id === 'vue';
    if (view) {
      g.fillStyle = mix(bg, '#ffffff', 0.55);
      g.fillRect(0, h * 0.42, w, h * 0.2);
      g.fillStyle = '#6fae5c';
      g.fillRect(0, h * 0.58, w, h * 0.42);
      emoji(g, icon, w / 2, h * 0.5, w * 0.66);
      fit(g, 'Bons baisers de Belgique', w * 0.08, h * 0.05, w * 0.84, h * 0.24, { color: '#fff', stroke: C.cobalt, lines: 2 });
      frame(g, w, h, w * 0.05, '#fff');
    } else {
      g.strokeStyle = ink;
      g.lineWidth = w * 0.02;
      rounded(g, w * 0.07, h * 0.05, w * 0.86, h * 0.9, w * 0.06, undefined, ink, w * 0.02);
      emoji(g, icon, w / 2, h * 0.4, w * 0.58);
      fit(g, { anniversaire: 'Joyeux anniversaire !', felicitations: 'Félicitations !', condoleances: 'Sincères condoléances', valentin: 'Je t’aime, une fois', voeux: 'Meilleurs vœux !' }[p.id] ?? p.name, w * 0.12, h * 0.67, w * 0.76, h * 0.24, { color: ink, lines: 2 });
    }
    frame(g, w, h, w * 0.02, mix(bg, '#000000', 0.5));
  },

  sachet(g, w, h, p) {
    const [bg, ink, icon] = p.art;
    fill(g, w, h, bg);
    dots(g, 0, h * 0.55, w, h * 0.45, w * 0.09, mix(bg, '#000000', 0.16), 0.8);
    for (let i = 0; i < 9; i++) emoji(g, icon, w * (0.16 + (i % 3) * 0.34), h * (0.62 + Math.floor(i / 3) * 0.155), w * 0.23, ((i * 5) % 7) * 0.12 - 0.3);
    rounded(g, w * 0.07, h * 0.15, w * 0.86, h * 0.33, w * 0.08, C.papier, INK, w * 0.018);
    fit(g, p.name, w * 0.11, h * 0.17, w * 0.78, h * 0.29, { color: mix(bg, '#000000', 0.3), lines: 2 });
    // Soudures du sachet
    g.fillStyle = mix(bg, '#ffffff', 0.35);
    g.fillRect(0, 0, w, h * 0.08);
    g.fillRect(0, h * 0.94, w, h * 0.06);
    g.strokeStyle = mix(bg, ink, 0.4);
    g.lineWidth = 1.5;
    for (let x = 0; x < w; x += w / 26) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h * 0.08); g.moveTo(x, h * 0.94); g.lineTo(x, h); g.stroke(); }
  },

  tablette(g, w, h, p) {
    const [bg, ink, icon] = p.art;
    fill(g, w, h, bg);
    g.fillStyle = mix(bg, '#ffffff', 0.5);
    g.fillRect(0, 0, w, h * 0.07);
    g.fillRect(0, h * 0.93, w, h * 0.07);
    g.fillStyle = ink;
    g.fillRect(0, h * 0.62, w, h * 0.05);
    g.fillRect(0, h * 0.69, w, h * 0.02);
    fit(g, p.name, w * 0.09, h * 0.1, w * 0.82, h * 0.48, { color: ink, lines: 3, stroke: mix(bg, '#000000', 0.5), strokeWidth: w * 0.05 });
    emoji(g, icon, w / 2, h * 0.815, w * 0.44);
    frame(g, w, h, w * 0.03);
  },

  boite(g, w, h, p) {
    const [bg, ink, icon] = p.art;
    fill(g, w, h, bg);
    g.fillStyle = mix(bg, '#000000', 0.13);
    g.beginPath();
    g.moveTo(0, h * 0.74); g.quadraticCurveTo(w * 0.5, h * 0.48, w, h * 0.74); g.lineTo(w, h); g.lineTo(0, h);
    g.fill();
    emoji(g, icon, w * 0.5, h * 0.7, h * 0.46);
    fit(g, p.name, w * 0.06, h * 0.05, w * 0.88, h * 0.38, { color: ink, lines: 2, stroke: mix(bg, '#000000', 0.55), strokeWidth: h * 0.035 });
    frame(g, w, h, w * 0.025);
  },

  canette(g, w, h, p) {
    const [bg, ink, icon] = p.art;
    fill(g, w, h, bg);
    g.fillStyle = ink;
    g.globalAlpha = 0.22;
    g.beginPath();
    g.moveTo(0, h * 0.75); g.bezierCurveTo(w * 0.3, h * 0.45, w * 0.6, h * 1.05, w, h * 0.7); g.lineTo(w, h); g.lineTo(0, h);
    g.fill();
    g.globalAlpha = 1;
    fit(g, p.name, w * 0.08, h * 0.12, w * 0.84, h * 0.4, { color: ink, lines: 2, stroke: mix(bg, '#000000', 0.45), strokeWidth: w * 0.035 });
    emoji(g, icon, w / 2, h * 0.73, w * 0.36);
  },

  bouteille(g, w, h, p) {
    const [bg, ink, icon] = p.art;
    fill(g, w, h, mix(bg, '#ffffff', 0.18));
    g.fillStyle = C.papier;
    g.fillRect(0, h * 0.16, w, h * 0.68);
    g.fillStyle = bg;
    g.fillRect(0, h * 0.16, w, h * 0.09);
    g.fillRect(0, h * 0.75, w, h * 0.09);
    fit(g, p.name, w * 0.08, h * 0.27, w * 0.84, h * 0.25, { color: mix(bg, '#000000', 0.55), lines: 2 });
    emoji(g, icon, w / 2, h * 0.63, h * 0.22);
    g.strokeStyle = ink;
    g.lineWidth = 2;
    g.strokeRect(-4, h * 0.16, w + 8, h * 0.68);
  },

  brique(g, w, h, p) {
    const [bg, ink, icon] = p.art;
    fill(g, w, h, bg);
    g.fillStyle = C.papier;
    g.beginPath();
    g.moveTo(0, h * 0.14); g.lineTo(w, h * 0.06); g.lineTo(w, h * 0.46); g.lineTo(0, h * 0.54);
    g.fill();
    fit(g, p.name, w * 0.08, h * 0.13, w * 0.84, h * 0.34, { color: mix(bg, '#000000', 0.35), lines: 2 });
    emoji(g, icon, w / 2, h * 0.74, w * 0.6);
    g.fillStyle = ink;
    g.fillRect(0, h * 0.96, w, h * 0.04);
    frame(g, w, h, w * 0.035);
  },

  cahier(g, w, h, p) {
    const [bg, ink, icon] = p.art;
    fill(g, w, h, bg);
    g.fillStyle = mix(bg, '#000000', 0.22);
    g.fillRect(0, 0, w * 0.1, h);
    if (p.id === 'farde') {
      g.strokeStyle = INK;
      g.lineWidth = w * 0.02;
      for (const [x, y, k] of [[w, 0, -1], [w, h, 1]] as const) { g.beginPath(); g.moveTo(x - w * 0.24, y); g.lineTo(x, y - k * w * 0.24); g.stroke(); }
    }
    rounded(g, w * 0.22, h * 0.2, w * 0.64, h * 0.27, w * 0.03, '#ffffff', INK, w * 0.012);
    fit(g, p.name, w * 0.25, h * 0.21, w * 0.58, h * 0.15, { color: INK, lines: 2 });
    g.fillStyle = '#9fb3c8';
    g.fillRect(w * 0.28, h * 0.39, w * 0.52, 2.5);
    g.fillRect(w * 0.28, h * 0.43, w * 0.4, 2.5);
    emoji(g, icon, w * 0.54, h * 0.68, w * 0.34);
    frame(g, w, h, w * 0.016, mix(bg, ink, 0.2) === bg ? INK : INK);
  },

  latte(g, w, h, p) {
    const [bg, ink] = p.art;
    fill(g, w, h, bg);
    g.fillStyle = ink;
    g.strokeStyle = ink;
    for (let i = 0; i <= 60; i++) {
      const y = h * 0.02 + (i / 60) * h * 0.96;
      g.fillRect(0, y, w * (i % 2 ? 0.16 : i % 10 ? 0.28 : 0.42), 1.6);
      if (i % 10 === 0) fit(g, String(30 - i / 2), w * 0.44, y - h * 0.02, w * 0.5, h * 0.04, { color: ink, lines: 1 });
    }
    frame(g, w, h, w * 0.05);
  },

  blister(g, w, h, p) {
    const [bg, ink, icon] = p.art;
    fill(g, w, h, bg);
    g.beginPath();
    g.arc(w / 2, h * 0.07, w * 0.07, 0, 7);
    g.fillStyle = '#4b5563';
    g.fill();
    fit(g, p.name, w * 0.07, h * 0.13, w * 0.86, h * 0.26, { color: ink, lines: 2, stroke: mix(bg, '#000000', 0.5), strokeWidth: w * 0.03 });
    rounded(g, w * 0.12, h * 0.42, w * 0.76, h * 0.5, w * 0.1, mix(bg, '#ffffff', 0.78), INK, w * 0.018);
    emoji(g, icon, w / 2, h * 0.67, w * 0.5);
    frame(g, w, h, w * 0.025);
  },

  mallette(g, w, h, p) {
    const [bg, , icon] = p.art;
    fill(g, w, h, bg);
    rounded(g, w * 0.08, h * 0.48, w * 0.84, h * 0.44, w * 0.06, mix(bg, '#ffffff', 0.22), INK, w * 0.012);
    emoji(g, '⭐', w * 0.5, h * 0.7, w * 0.26);
    g.fillStyle = mix(bg, '#000000', 0.18);
    g.fillRect(0, 0, w, h * 0.4);
    emoji(g, icon, w * 0.5, h * 0.21, w * 0.22);
    for (const x of [0.25, 0.75]) { g.fillStyle = '#e9c46a'; g.fillRect(w * x - w * 0.045, h * 0.3, w * 0.09, h * 0.2); g.strokeStyle = INK; g.lineWidth = w * 0.01; g.strokeRect(w * x - w * 0.045, h * 0.3, w * 0.09, h * 0.2); }
    frame(g, w, h, w * 0.016);
  },

  paquet(g, w, h, p) {
    const [bg, ink, icon] = p.art;
    fill(g, w, h, bg);
    if (p.adult) {
      // Paquet neutre : avertissement en grand, marque en petit.
      g.fillStyle = '#16161a';
      g.fillRect(0, 0, w, h * 0.62);
      emoji(g, icon, w / 2, h * 0.2, w * 0.36);
      fit(g, 'Fumer tue', w * 0.06, h * 0.38, w * 0.88, h * 0.2, { font: TEXT_FONT, weight: 900, color: '#fff', lines: 1 });
      fit(g, p.id === 'rouler' ? 'Tabac' : 'Cigarettes', w * 0.1, h * 0.72, w * 0.8, h * 0.14, { font: TEXT_FONT, weight: 600, color: ink, lines: 1 });
    } else {
      rays(g, w, h, w / 2, h * 0.58, mix(bg, '#ffffff', 0.2), 10);
      emoji(g, icon, w / 2, h * 0.6, w * 0.62);
      fit(g, p.name, w * 0.05, h * 0.05, w * 0.9, h * 0.26, { color: ink, lines: 2, stroke: INK, strokeWidth: w * 0.05 });
      burst(g, w * 0.78, h * 0.87, w * 0.16, C.jaune);
    }
    frame(g, w, h, w * 0.03);
  },

  ticket(g, w, h, p) {
    const [bg, ink, icon] = p.art;
    fill(g, w, h, bg);
    rays(g, w, h, w / 2, h * 0.3, mix(bg, '#ffffff', 0.2), 12);
    fit(g, p.name, w * 0.05, h * 0.04, w * 0.9, h * 0.27, { color: ink, lines: 2, stroke: INK, strokeWidth: w * 0.045 });
    for (let i = 0; i < 6; i++) {
      const [x, y] = [w * (0.2 + (i % 3) * 0.3), h * (0.48 + Math.floor(i / 3) * 0.24)];
      g.beginPath();
      g.arc(x, y, w * 0.125, 0, 7);
      g.fillStyle = i % 4 ? '#c8ced6' : C.papier;
      g.fill();
      g.strokeStyle = INK;
      g.lineWidth = w * 0.014;
      g.stroke();
      emoji(g, i % 4 ? '❔' : icon, x, y, w * 0.14);
    }
    g.fillStyle = mix(bg, '#000000', 0.3);
    g.fillRect(0, h * 0.88, w, h * 0.12);
    frame(g, w, h, w * 0.025);
  },

  parapluie(g, w, h, p) {
    const [bg, ink] = p.art;
    fill(g, w, h, bg);
    for (let i = 0; i < 6; i++) { g.fillStyle = i % 2 ? mix(bg, '#000000', 0.2) : mix(bg, '#ffffff', 0.12); g.fillRect((i / 6) * w, 0, w / 6, h); }
    rounded(g, w * 0.1, h * 0.34, w * 0.8, h * 0.28, 4, C.papier, INK, 3);
    fit(g, 'DRACHE 100 %', w * 0.13, h * 0.36, w * 0.74, h * 0.24, { color: ink === '#ffffff' ? bg : ink, lines: 2 });
  },

  peluche(g, w, h, p) { fill(g, w, h, p.art[0]); },

  mug(g, w, h, p) {
    fill(g, w, h, p.art[0]);
    const s = w / 3;
    [C.noir, '#fdda24', '#e4002b'].forEach((c, i) => { g.fillStyle = c; g.fillRect(i * s, h * 0.8, s, h * 0.08); });
    fit(g, 'UNE FOIS', w * 0.1, h * 0.14, w * 0.8, h * 0.56, { color: INK, lines: 2 });
  },

  globe(g, w, h) {
    fill(g, w, h, '#bfe3ff');
    g.fillStyle = '#ffffff';
    g.fillRect(0, h * 0.7, w, h * 0.3);
    emoji(g, '🏰', w / 2, h * 0.56, h * 0.5);
    const rnd = seeded('neige');
    g.fillStyle = '#fff';
    for (let i = 0; i < 60; i++) { g.beginPath(); g.arc(rnd() * w, rnd() * h, 1.5 + rnd() * 2.5, 0, 7); g.fill(); }
  },

  drapeau(g, w, h) {
    ['#111111', '#fdda24', '#e4002b'].forEach((c, i) => { g.fillStyle = c; g.fillRect((i * w) / 3, 0, w / 3 + 1, h); });
  },
};

/** Hauteur de l'image, plus fine pour les grandes couvertures. */
const sizeOf = (p: Product): [number, number] => {
  const [w, h] = SHAPES[p.shape];
  const px = Math.round(200 + h * 480);
  // Les emballages ronds font le tour : image plus large.
  const around = ['canette', 'bouteille', 'mug', 'globe'].includes(p.shape) ? Math.PI / 2 : 1;
  return [Math.round((px * w * around) / h), px];
};

/** Part de l'image réservée à la face avant ; le reste sert aux tranches et aux pièces peintes. */
export const FRONT = 0.88;
/** Couleur des tranches. */
const EDGE: Partial<Record<Product['shape'], string>> = { journal: '#e9e4d6', magazine: '#f2efe8', livre: '#f3ead6', album: '#efe6d3', carte: '#ffffff', cahier: '#f4f4f0', ticket: '#f6f0e0' };

/** Dessin complet : [face avant | tranche | blanc]. */
export const wrapper = (p: Product, news: Headline | null): { width: number; height: number; draw: Draw } => {
  const [front, height] = sizeOf(p);
  const width = Math.round(front / FRONT);
  return {
    width, height,
    draw: (g, w, h) => {
      fill(g, w, h, '#ffffff');
      g.save();
      g.beginPath();
      g.rect(0, 0, front, h);
      g.clip();
      COVERS[p.shape](g, front, h, p, news);
      g.restore();
      g.fillStyle = EDGE[p.shape] ?? mix(p.art[0], '#000000', 0.14);
      g.fillRect(front, 0, (w - front) * 0.6, h);
    },
  };
};
/** Face avant seule, pour les étiquettes, la tablette et le ticket. */
export function coverOnly(g: G, w: number, h: number, p: Product, news: Headline | null) { COVERS[p.shape](g, w, h, p, news); }
export { TITLE_FONT };
