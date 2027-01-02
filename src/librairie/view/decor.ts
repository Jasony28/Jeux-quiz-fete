/** Papiers peints et sols, dessinés à la main selon le style choisi. */
import type { DecorStyle } from '../data/decor';
import { seeded } from '../sim/rng';
import { HEIGHT } from '../sim/space';
import { C, mix, paint } from './tools';

type G = CanvasRenderingContext2D;
const box = (g: G, color: string, x: number, y: number, w: number, h: number) => { g.fillStyle = color; g.fillRect(x, y, w, h); };
const poly = (g: G, color: string, points: [number, number][]) => { g.fillStyle = color; g.beginPath(); for (const [x, y] of points) g.lineTo(x, y); g.closePath(); g.fill(); };
const disc = (g: G, color: string, x: number, y: number, r: number) => { g.fillStyle = color; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); };

/* ---- Sols : une image carrée qui se répète tous les 80 cm ------------------ */

type Floor = (g: G, w: number, c: string[]) => void;
const FLOORS: Partial<Record<NonNullable<DecorStyle['motif']>, Floor>> = {
  /** Octogones et cabochons, comme chez grand-mère. Discrets, pour laisser la vedette aux produits. */
  octogones(g, w, [base, dot, other, joint]) {
    const s = w / 2;
    box(g, joint, 0, 0, w, w);
    for (let i = 0; i < 4; i++) {
      const [x, y] = [(i % 2) * s, Math.floor(i / 2) * s];
      const k = s * 0.24;
      poly(g, i % 3 ? base : mix(base, '#8a6a3a', 0.07), ([[k, 0], [s - k, 0], [s, k], [s, s - k], [s - k, s], [k, s], [0, s - k], [0, k]] as [number, number][]).map(([px, py]) => [x + Math.min(s - 2, Math.max(2, px)), y + Math.min(s - 2, Math.max(2, py))]));
    }
    for (const [x, y] of [[0, 0], [s, 0], [w, 0], [0, s], [s, s], [w, s], [0, w], [s, w], [w, w]]) { const r = s * 0.2; poly(g, (x + y) % w ? dot : other, [[x, y - r], [x + r, y], [x, y + r], [x - r, y]]); }
  },
  damier(g, w, [light, dark, , joint]) {
    const s = w / 2;
    box(g, joint, 0, 0, w, w);
    for (let i = 0; i < 4; i++) {
      const [x, y] = [(i % 2) * s, Math.floor(i / 2) * s];
      const c = (i % 2) ^ Math.floor(i / 2) ? dark : light;
      box(g, c, x + 2, y + 2, s - 4, s - 4);
      // Un reflet et une veine, pour le marbre.
      poly(g, mix(c, '#ffffff', 0.05), [[x + 2, y + 2], [x + s * 0.55, y + 2], [x + 2, y + s * 0.55]]);
      g.strokeStyle = mix(c, c === dark ? '#ffffff' : '#000000', 0.07);
      g.lineWidth = 2;
      g.beginPath(); g.moveTo(x + s * (0.15 + i * 0.12), y + 6); g.bezierCurveTo(x + s * 0.6, y + s * 0.35, x + s * 0.3, y + s * 0.6, x + s * (0.9 - i * 0.1), y + s - 8); g.stroke();
    }
  },
  parquet(g, w, [a, b, c, joint]) {
    const rows = 6;
    const h = w / rows;
    const rnd = seeded('parquet');
    for (let r = 0; r < rows; r++) for (let i = -1; i < 2; i++) {
      const x = i * w + ((r * 5) % rows) * (w / rows);
      const tone = [a, b, c, mix(a, b, 0.5)][(r * 3 + 1) % 4];
      box(g, tone, x, r * h, w, h);
      g.strokeStyle = mix(tone, joint, 0.28);
      g.lineWidth = 2;
      if (i < 1) continue;
      for (let k = 0; k < 3; k++) { const y = (r + 0.2 + rnd() * 0.6) * h; g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
    }
    for (let r = 0; r < rows; r++) { box(g, joint, 0, r * h, w, 3); box(g, joint, ((r * 5) % rows) * (w / rows), r * h, 3, h); }
  },
  /** Point de Hongrie : des lames en V, d'une seule pièce d'un bord à l'autre. */
  chevrons(g, w, [a, b, c, joint]) {
    const n = 8;
    const h = w / n;
    const tones = [a, b, mix(a, c, 0.5), c, a, mix(a, b, 0.5), c, b];
    for (let side = 0; side < 2; side++) for (let i = -3; i < n + 3; i++) {
      const [x0, x1] = [side * (w / 2), (side + 1) * (w / 2)];
      const [y0, y1] = side ? [i * h + h * 2, i * h] : [i * h, i * h + h * 2];
      poly(g, tones[((i % n) + n + side * 3) % n], [[x0, y0], [x1, y1], [x1, y1 + h], [x0, y0 + h]]);
      g.strokeStyle = joint;
      g.lineWidth = 3;
      g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke();
    }
    box(g, joint, 0, 0, 2, w); box(g, joint, w / 2 - 1.5, 0, 3, w); box(g, joint, w - 2, 0, 2, w);
  },
  /** De petits carreaux cassés, rangés en fleurs et en arcs. */
  mosaique(g, w, [base, leaf, gold, joint]) {
    const n = 32;
    const s = w / n;
    const rnd = seeded('mosaique');
    box(g, joint, 0, 0, w, w);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      // Distance au cœur de la fleur la plus proche : une au centre, une dans chaque coin.
      const flower = [[n / 2, n / 2], [0, 0], [n, 0], [0, n], [n, n]].map(([cx, cy]) => { const [dx, dy] = [x + 0.5 - cx, y + 0.5 - cy]; return { d: Math.hypot(dx, dy), a: Math.atan2(dy, dx), mid: cx === n / 2 }; }).sort((p, q) => p.d - q.d)[0];
      const petal = 5.6 + 2.6 * Math.cos(flower.a * (flower.mid ? 6 : 4));
      const tone = flower.d < 2.1 ? gold : flower.d < petal ? (flower.mid ? leaf : mix(leaf, '#2b5f7a', 0.35)) : Math.abs(flower.d - 10.3) < 0.55 ? gold : base;
      box(g, mix(tone, rnd() > 0.5 ? '#ffffff' : '#000000', rnd() * 0.09), x * s + 1 + rnd(), y * s + 1 + rnd(), s - 2.4, s - 2.4);
    }
  },
  /** Carreaux de ciment : quatre carreaux qui forment un grand motif. */
  ciment(g, w, [base, ink, gold, joint]) {
    const s = w / 2;
    box(g, base, 0, 0, w, w);
    for (const [cx, cy] of [[0, 0], [w, 0], [0, w], [w, w], [s, s]]) {
      const mid = cx === s;
      disc(g, ink, cx, cy, s * 0.62); disc(g, base, cx, cy, s * 0.52); disc(g, mid ? gold : mix(ink, base, 0.45), cx, cy, s * 0.42); disc(g, base, cx, cy, s * 0.34);
      for (let k = 0; k < 8; k++) { const a = (k * Math.PI) / 4; poly(g, k % 2 ? gold : ink, [[cx, cy], [cx + Math.cos(a - 0.26) * s * 0.17, cy + Math.sin(a - 0.26) * s * 0.17], [cx + Math.cos(a) * s * 0.32, cy + Math.sin(a) * s * 0.32], [cx + Math.cos(a + 0.26) * s * 0.17, cy + Math.sin(a + 0.26) * s * 0.17]]); }
    }
    for (const [cx, cy] of [[s, 0], [0, s], [w, s], [s, w]]) poly(g, ink, [[cx, cy - s * 0.2], [cx + s * 0.2, cy], [cx, cy + s * 0.2], [cx - s * 0.2, cy]]);
    for (const at of [0, s, w - 2]) { box(g, joint, at, 0, 2, w); box(g, joint, 0, at, w, 2); }
  },
};
export const floorMap = (x: DecorStyle) => paint(512, 512, (g, w) => (FLOORS[x.motif!] ?? FLOORS.octogones!)(g, w, x.colors), [1, 1]);

/* ---- Murs : un mètre de large, toute la hauteur ---------------------------- */

/** `bottom` : où commence le soubassement. */
type Wall = (g: G, w: number, bottom: number, c: string[]) => void;
const WALLS: Partial<Record<NonNullable<DecorStyle['motif']>, Wall>> = {
  rayures(g, w, b, [, stripe]) { for (let i = 0; i < 4; i++) box(g, stripe, (i * w) / 4 + 8, 0, w / 8, b); },
  pois(g, w, b, [, dot]) { const s = w / 4; for (let r = 0; r * s * 0.8 < b + s; r++) for (let i = -1; i < 5; i++) disc(g, dot, (i + (r % 2) / 2 + 0.25) * s, r * s * 0.8, s * 0.17); },
  feuilles(g, w, b, [base, leaf]) {
    const s = w / 2;
    for (let col = 0; col < 2; col++) {
      const x = (col + 0.5) * s;
      g.strokeStyle = mix(leaf, '#3c6b3f', 0.35);
      g.lineWidth = 4;
      g.beginPath();
      for (let y = 0; y <= b; y += 6) g.lineTo(x + Math.sin(y / 42 + col * Math.PI) * 12, y);
      g.stroke();
      for (let y = 14 + col * 24, k = 0; y < b; y += 48, k++) {
        const side = k % 2 ? 1 : -1;
        g.save();
        g.translate(x + Math.sin(y / 42 + col * Math.PI) * 12 + side * 22, y);
        g.rotate(side * -0.65);
        g.fillStyle = k % 3 ? leaf : mix(leaf, '#3c6b3f', 0.28);
        g.beginPath(); g.ellipse(0, 0, 25, 11, 0, 0, 7); g.fill();
        g.strokeStyle = mix(leaf, base, 0.55); g.lineWidth = 2;
        g.beginPath(); g.moveTo(-20, 0); g.lineTo(20, 0); g.stroke();
        g.restore();
      }
    }
  },
  losanges(g, w, b, [base, gold, wood]) {
    const s = w / 2;
    for (let r = -1; r * s * 0.75 < b + s; r++) for (let i = -1; i < 3; i++) {
      const [x, y] = [(i + (r & 1) * 0.5) * s, r * s * 0.75];
      poly(g, (r & 1) ? mix(base, gold, 0.3) : mix(base, '#ffffff', 0.25), [[x, y - s * 0.75], [x + s / 2, y], [x, y + s * 0.75], [x - s / 2, y]]);
      g.strokeStyle = gold; g.lineWidth = 3; g.stroke();
      disc(g, wood, x, y - s * 0.75, 5);
      disc(g, gold, x, y, 9);
    }
  },
  briques(g, w, b, [a, c]) {
    const rnd = seeded('briques');
    const [bw, bh] = [w / 4, b / Math.round(b / 26)];
    box(g, mix(a, '#fff3df', 0.55), 0, 0, w, b);
    for (let r = 0; r * bh < b - 1; r++) for (let i = -1; i < 5; i++) {
      // Une brique à cheval sur le bord garde la même teinte des deux côtés.
      const tone = mix(a, c, ((((i + 4) % 4) * 7 + r * 5) % 9) / 9);
      box(g, tone, (i + (r % 2) / 2) * bw + 2, r * bh + 2, bw - 4, bh - 4);
      if (i >= 0 && i < 4) box(g, mix(tone, '#ffffff', 0.12), (i + (r % 2) / 2) * bw + 6, r * bh + 4, (bw - 14) * (0.3 + rnd() * 0.5), 3);
    }
  },
  /** Trompe-l'œil : des rayonnages de reliures jusqu'au plafond. */
  livres(g, w, b, [base, gold, red]) {
    const rnd = seeded('reliures');
    const rows = 5;
    const h = b / rows;
    box(g, mix(base, '#000000', 0.4), 0, 0, w, b);
    const spines = [base, red, gold, '#3f7d5b', '#7f5f94', '#c96f3b', mix(base, '#ffffff', 0.3), '#e5d6b4'];
    for (let r = 0; r < rows; r++) {
      let x = 0;
      while (x < w - 6) {
        const bw = Math.min(w - x, 13 + Math.floor(rnd() * 14));
        const bh = (h - 16) * (0.68 + rnd() * 0.28);
        const tone = spines[Math.floor(rnd() * spines.length)];
        const top = (r + 1) * h - 12 - bh;
        box(g, tone, x + 1, top, bw - 2, bh);
        box(g, mix(tone, '#000000', 0.28), x + bw - 4, top, 3, bh);
        for (const k of [0.16, 0.24, 0.78]) box(g, mix(tone, '#fff0c0', 0.6), x + 3, top + bh * k, bw - 8, 3);
        x += bw;
      }
      box(g, '#8a5a33', 0, (r + 1) * h - 12, w, 12);
      box(g, '#5f3b20', 0, (r + 1) * h - 3, w, 3);
    }
  },
};

/** Soubassement peint, cimaise et papier. */
export const wallMap = (x: DecorStyle) => paint(256, 794, (g, w, h) => {
  const y = (m: number) => h * (1 - m / HEIGHT);
  const [base, , panel, edge] = x.colors;
  box(g, base, 0, 0, w, h);
  (WALLS[x.motif!] ?? WALLS.rayures!)(g, w, y(1.06), x.colors);
  box(g, panel, 0, y(1.05), w, h);
  for (let i = 0; i < 2; i++) {
    const at = (i * w) / 2 + 14;
    box(g, mix(panel, '#ffffff', 0.1), at, y(0.93), w / 2 - 28, y(0.24) - y(0.93));
    g.strokeStyle = edge;
    g.lineWidth = 4;
    g.strokeRect(at, y(0.93), w / 2 - 28, y(0.24) - y(0.93));
  }
  box(g, C.papier, 0, y(1.1), w, y(1.03) - y(1.1));
  box(g, C.encre, 0, y(1.1), w, 2);
  box(g, C.encre, 0, y(1.03), w, 3);
  box(g, mix(edge, '#000000', 0.35), 0, y(0.12), w, h);
}, [1, 1]);
