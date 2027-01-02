/** La fresque du mur du fond : Capitaine Drache affronte la mer du Nord dans son cornet de frites. */
import { type G, INK, burst, rays } from './brush';
import { C, TITLE_FONT, dots, fit, rounded } from './tools';

const line = (g: G, w: number) => { g.strokeStyle = INK; g.lineWidth = w; g.stroke(); };
const shape = (g: G, color: string, ink: number, draw: () => void) => { g.beginPath(); draw(); g.fillStyle = color; g.fill(); if (ink) line(g, ink); };

/** Vagues : des bosses régulières qui vont jusqu'en bas. */
function waves(g: G, w: number, h: number, y: number, size: number, color: string, shift: number, ink: number) {
  shape(g, color, ink, () => {
    g.moveTo(-size, h + 20);
    g.lineTo(-size, y);
    for (let x = -size + shift; x < w + size * 2; x += size) { g.quadraticCurveTo(x + size * 0.3, y - size * 0.62, x + size * 0.62, y - size * 0.1); g.quadraticCurveTo(x + size * 0.5, y + size * 0.16, x + size, y); }
    g.lineTo(w + size * 2, h + 20);
  });
}

export function mural(g: G, w: number, h: number) {
  // Ciel d'orage en rayons, avec une trame de points.
  g.fillStyle = '#ffd24d';
  g.fillRect(0, 0, w, h);
  rays(g, w, h, w * 0.5, h * 0.62, '#ffbf33', 17);
  dots(g, 0, 0, w, h * 0.55, 26, '#ff9f4a', 0.9);
  // Nuages bien noirs, et la drache qui tombe en biais.
  for (const [x, y, r] of [[0.1, 0.2, 0.12], [0.22, 0.17, 0.14], [0.36, 0.2, 0.11], [0.93, 0.25, 0.13], [0.8, 0.22, 0.11]] as const) shape(g, '#4b5a8c', 9, () => g.arc(w * x, h * y, w * r, 0, 7));
  for (const [x, y, r] of [[0.1, 0.205, 0.105], [0.22, 0.175, 0.125], [0.36, 0.205, 0.095], [0.93, 0.255, 0.115], [0.8, 0.225, 0.095]] as const) shape(g, '#5f70a8', 0, () => g.arc(w * x, h * y, w * r, 0, 7));
  g.strokeStyle = '#2f6fd0';
  g.lineWidth = 7;
  for (let i = 0; i < 46; i++) { const [x, y] = [((i * 137) % 100) / 100 * w, h * (0.27 + (((i * 61) % 100) / 100) * 0.3)]; g.beginPath(); g.moveTo(x, y); g.lineTo(x - w * 0.018, y + h * 0.034); g.stroke(); }

  waves(g, w, h, h * 0.74, w * 0.2, '#1e6091', w * 0.05, 9);

  // Le bateau : un cornet de frites, avec une gaufre pour voile.
  g.save();
  g.translate(w * 0.5, h * 0.79);
  g.rotate(-0.07);
  const u = w / 100;
  // Frites qui dépassent
  for (let i = 0; i < 13; i++) { const x = (i - 6) * 4.6 * u; g.save(); g.translate(x, -4 * u); g.rotate((i - 6) * 0.055); rounded(g, -2.1 * u, (-13 - ((i * 5) % 4) * 2.2) * u, 4.2 * u, 20 * u, 1.2 * u, i % 2 ? '#ffe28a' : '#ffd24a', INK, 6); g.restore(); }
  // Coque
  shape(g, C.tomate, 11, () => { g.moveTo(-36 * u, -5 * u); g.quadraticCurveTo(0, 3 * u, 36 * u, -5 * u); g.lineTo(21 * u, 17 * u); g.quadraticCurveTo(0, 21 * u, -21 * u, 17 * u); g.closePath(); });
  g.save();
  g.beginPath();
  g.moveTo(-36 * u, -5 * u); g.quadraticCurveTo(0, 3 * u, 36 * u, -5 * u); g.lineTo(21 * u, 17 * u); g.quadraticCurveTo(0, 21 * u, -21 * u, 17 * u);
  g.clip();
  g.fillStyle = C.papier;
  for (const x of [-24, -8, 8, 24]) { g.beginPath(); g.moveTo((x - 3) * u, -8 * u); g.lineTo((x + 3) * u, -8 * u); g.lineTo((x * 0.6 + 2) * u, 24 * u); g.lineTo((x * 0.6 - 2) * u, 24 * u); g.fill(); }
  g.restore();
  // Mât et gaufre
  rounded(g, 13 * u, -56 * u, 2.4 * u, 52 * u, 4, '#8a5a33', INK, 6);
  g.save();
  g.translate(29 * u, -38 * u);
  g.rotate(0.12);
  rounded(g, -12 * u, -15 * u, 24 * u, 29 * u, 4 * u, '#e0a24a', INK, 10);
  for (let i = 0; i < 3; i++) for (let j = 0; j < 4; j++) rounded(g, (-9.6 + i * 7) * u, (-12.4 + j * 6.4) * u, 5 * u, 4.6 * u, 1 * u, '#b97a2c', INK, 3);
  g.restore();
  // Le capitaine
  shape(g, C.nuit, 9, () => { g.moveTo(-20 * u, -6 * u); g.quadraticCurveTo(-21 * u, -25 * u, -9 * u, -27 * u); g.lineTo(0, -27 * u); g.quadraticCurveTo(9 * u, -25 * u, 8 * u, -6 * u); g.closePath(); });
  for (const y of [-21, -15, -9]) shape(g, C.jaune, 4, () => g.arc(-6 * u, y * u, 1.1 * u, 0, 7));
  // Bras levé, longue-vue
  g.lineCap = 'round';
  for (const [color, k] of [[INK, 8.4], [C.nuit, 6.2]] as const) { g.strokeStyle = color; g.lineWidth = k * u; g.beginPath(); g.moveTo(3 * u, -21 * u); g.lineTo(13 * u, -33 * u); g.stroke(); }
  shape(g, '#f2b48a', 6, () => g.arc(13.5 * u, -34 * u, 3.2 * u, 0, 7));
  // Tête
  shape(g, '#f2b48a', 9, () => g.arc(-5 * u, -37 * u, 10.5 * u, 0, 7));
  shape(g, '#e88f78', 6, () => g.ellipse(4.5 * u, -36 * u, 3.4 * u, 2.8 * u, 0, 0, 7));
  for (const x of [-4.5, 1.5]) { shape(g, '#fff', 4, () => g.ellipse(x * u, -40 * u, 2.1 * u, 2.7 * u, 0, 0, 7)); shape(g, INK, 0, () => g.arc((x + 0.7) * u, -39.7 * u, 1.1 * u, 0, 7)); }
  // Moustache blanche, longue comme un jour sans frites
  shape(g, '#fffaf0', 7, () => { g.moveTo(1 * u, -33.5 * u); g.quadraticCurveTo(-9 * u, -37 * u, -19 * u, -28 * u); g.quadraticCurveTo(-8 * u, -27 * u, 1.5 * u, -30.5 * u); g.quadraticCurveTo(9 * u, -28 * u, 14 * u, -30 * u); g.quadraticCurveTo(9 * u, -36 * u, 1 * u, -33.5 * u); });
  // Casquette
  shape(g, '#fffaf0', 8, () => { g.moveTo(-16 * u, -44 * u); g.quadraticCurveTo(-17 * u, -55 * u, -5 * u, -54 * u); g.quadraticCurveTo(8 * u, -55 * u, 7 * u, -44 * u); g.closePath(); });
  shape(g, INK, 0, () => { g.rect(-16 * u, -46 * u, 23 * u, 3.4 * u); g.moveTo(6 * u, -44.5 * u); g.quadraticCurveTo(14 * u, -44 * u, 14 * u, -41.5 * u); g.lineTo(4 * u, -42 * u); });
  shape(g, C.jaune, 3, () => g.arc(-4 * u, -49 * u, 2.2 * u, 0, 7));
  // Le chat de la librairie, à la proue
  shape(g, '#e08a3c', 7, () => { g.ellipse(-27 * u, -10 * u, 5 * u, 6 * u, 0, 0, 7); });
  shape(g, '#e08a3c', 7, () => { g.moveTo(-33 * u, -17 * u); g.lineTo(-33 * u, -25 * u); g.lineTo(-29 * u, -21.5 * u); g.lineTo(-25 * u, -21.5 * u); g.lineTo(-21 * u, -25 * u); g.lineTo(-21 * u, -17 * u); g.quadraticCurveTo(-27 * u, -11 * u, -33 * u, -17 * u); });
  for (const x of [-29.3, -24.7]) shape(g, INK, 0, () => g.arc(x * u, -18 * u, 0.9 * u, 0, 7));
  g.restore();

  waves(g, w, h, h * 0.87, w * 0.17, '#2f7fc1', w * 0.02, 9);
  waves(g, w, h, h * 0.945, w * 0.14, '#63b3e8', w * 0.08, 8);

  // Titre et bulle
  burst(g, w * 0.17, h * 0.55, w * 0.13, '#fff', 11);
  fit(g, 'SPLASH !', w * 0.07, h * 0.51, w * 0.2, h * 0.08, { color: C.tomate, lines: 1 });
  shape(g, '#fff', 7, () => { g.moveTo(w * 0.43, h * 0.365); g.lineTo(w * 0.47, h * 0.425); g.lineTo(w * 0.5, h * 0.365); });
  shape(g, '#fff', 7, () => g.ellipse(w * 0.44, h * 0.325, w * 0.19, h * 0.052, 0, 0, 7));
  g.fillStyle = '#fff';
  g.fillRect(w * 0.437, h * 0.36, w * 0.055, h * 0.014);
  fit(g, 'Même pas mouillé !', w * 0.29, h * 0.29, w * 0.3, h * 0.07, { color: INK, lines: 1, font: TITLE_FONT });
  fit(g, 'CAPITAINE', w * 0.05, h * 0.018, w * 0.9, h * 0.1, { color: '#fff', stroke: INK, strokeWidth: w * 0.03, lines: 1 });
  fit(g, 'DRACHE', w * 0.05, h * 0.095, w * 0.9, h * 0.12, { color: C.tomate, stroke: INK, strokeWidth: w * 0.032, lines: 1 });
}
/** Le même mur avant la fresque : une vieille réclame presque effacée. */
export function ghostAd(g: G, w: number, h: number) {
  g.clearRect(0, 0, w, h);
  g.globalAlpha = 0.34;
  rounded(g, w * 0.06, h * 0.1, w * 0.88, h * 0.5, 20, '#f4e8d0');
  fit(g, 'Savon Bobonne', w * 0.1, h * 0.14, w * 0.8, h * 0.2, { color: '#7a2f26', lines: 2 });
  fit(g, 'lave plus blanc que la mer du Nord', w * 0.12, h * 0.38, w * 0.76, h * 0.18, { color: '#27467f', lines: 3 });
  g.globalAlpha = 1;
}
