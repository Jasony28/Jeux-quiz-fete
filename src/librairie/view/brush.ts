/** Petits outils de dessin partagés par toutes les couvertures. */
import type { Headline } from '../data/calendar';
import type { Product } from '../data/products';
import { seeded } from '../sim/rng';
import { C } from './tools';

export type G = CanvasRenderingContext2D;
export type Cover = (g: G, w: number, h: number, p: Product, news: Headline | null) => void;

export const INK = C.encre;
/** Lignes de faux texte. */
export function lorem(g: G, x: number, y: number, w: number, h: number, step: number, color: string, seed: string) {
  const rnd = seeded(seed);
  g.fillStyle = color;
  for (let k = 0; y + k * step < y + h; k++) g.fillRect(x, y + k * step, w * (rnd() < 0.2 ? 0.55 + rnd() * 0.3 : 0.94 + rnd() * 0.06), step * 0.42);
}
export const frame = (g: G, w: number, h: number, line: number, color = INK) => { g.strokeStyle = color; g.lineWidth = line; g.strokeRect(line / 2, line / 2, w - line, h - line); };
export const fill = (g: G, w: number, h: number, color: string) => { g.fillStyle = color; g.fillRect(0, 0, w, h); };
export function burst(g: G, x: number, y: number, r: number, color: string, points = 12) {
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
export function rays(g: G, w: number, h: number, x: number, y: number, color: string, n = 14) {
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
export function barcode(g: G, x: number, y: number, w: number, h: number, seed: string) {
  const rnd = seeded(seed);
  g.fillStyle = '#fff';
  g.fillRect(x, y, w, h);
  g.fillStyle = '#111';
  for (let i = w * 0.08; i < w * 0.9; ) { const k = 1 + rnd() * (w * 0.05); g.fillRect(x + i, y + h * 0.1, k, h * 0.78); i += k + 1 + rnd() * w * 0.05; }
}
