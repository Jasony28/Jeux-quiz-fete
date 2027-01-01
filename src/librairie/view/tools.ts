/** Outils de dessin partagés par tout le décor : textures sur canvas, matières et palette. */
import { CanvasTexture, Color, DoubleSide, MeshBasicMaterial, MeshLambertMaterial, RepeatWrapping, SRGBColorSpace } from 'three';

/** Couleurs de la bande dessinée : plaque émaillée, tomate, étiquette jaune, papier. */
export const C = {
  encre: '#1a1d33', cobalt: '#1746a2', nuit: '#12296b', tomate: '#d8392b', jaune: '#ffcf33', papier: '#fffaf0', creme: '#f4e8d0', bois: '#c58a50', boisClair: '#e0b27a', boisFonce: '#8a5a33',
  vert: '#2f7d5b', menthe: '#a9d6bf', gris: '#8f99a6', beton: '#b9b6ae', carton: '#c99a62', kraft: '#b07f48', metal: '#c9d1d9', noir: '#23263a', brique: '#a9523d',
};
export const TITLE_FONT = '"Grandstander Variable", "Nunito Variable", sans-serif';
export const TEXT_FONT = '"Nunito Variable", system-ui, sans-serif';

export type Draw = (g: CanvasRenderingContext2D, w: number, h: number) => void;
export function canvasOf(w: number, h: number, draw: Draw): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const g = canvas.getContext('2d')!;
  g.lineJoin = g.lineCap = 'round';
  draw(g, w, h);
  return canvas;
}
export function textureOf(canvas: HTMLCanvasElement, repeat?: [number, number]): CanvasTexture {
  const t = new CanvasTexture(canvas);
  t.colorSpace = SRGBColorSpace;
  t.anisotropy = 8;
  if (repeat) {
    t.wrapS = t.wrapT = RepeatWrapping;
    t.repeat.set(...repeat);
  }
  return t;
}
export const paint = (w: number, h: number, draw: Draw, repeat?: [number, number]) => textureOf(canvasOf(w, h, draw), repeat);

/** Les dessins attendent que les polices soient là, sinon les titres sortent en Arial. */
export const fontsReady = (): Promise<unknown> =>
  Promise.race([
    Promise.all([document.fonts.load(`800 30px ${TITLE_FONT}`), document.fonts.load(`900 30px ${TEXT_FONT}`), document.fonts.load(`600 30px ${TEXT_FONT}`)]).catch(() => null),
    new Promise((r) => setTimeout(r, 2500)),
  ]);

/* ---- Matières ----------------------------------------------------------- */

/** Pièces colorées sommet par sommet, à l'intérieur : le brouillard de la rue n'y entre pas. */
export const solid = new MeshLambertMaterial({ vertexColors: true, fog: false });
/** Les mêmes dehors : leur teinte suit l'heure et la météo. */
export const outdoor = new MeshLambertMaterial({ vertexColors: true });
/** Ce qui brille tout seul. */
export const glow = new MeshBasicMaterial({ vertexColors: true, fog: false });
export const glass = new MeshLambertMaterial({ vertexColors: true, transparent: true, opacity: 0.16, depthWrite: false, side: DoubleSide, fog: false });
/** Ombre de contact, posée au sol. */
export const shade = new MeshBasicMaterial({ color: new Color('#20243f'), transparent: true, opacity: 0.26, depthWrite: false, fog: false });

/** Lumière du dehors, appliquée à toutes les matières de la rue. */
export const street = new Set<MeshLambertMaterial>([outdoor]);
export function outdoorMap(map: CanvasTexture, extra: ConstructorParameters<typeof MeshLambertMaterial>[0] = {}): MeshLambertMaterial {
  const m = new MeshLambertMaterial({ map, ...extra });
  street.add(m);
  return m;
}

/* ---- Écriture ----------------------------------------------------------- */

/** Espaces insécables du français : pas de « : » ni de « ! » tout seul en début de ligne. */
export const fr = (text: string) => text.replace(/ ([:;!?»€])/g, '\u00a0$1').replace(/« /g, '«\u00a0');
/** Coupe un texte en lignes qui tiennent dans `w`. */
export function wrap(g: CanvasRenderingContext2D, text: string, w: number): string[] {
  const out: string[] = [];
  let line = '';
  for (const word of fr(text).split(' ')) {
    const next = line ? `${line} ${word}` : word;
    if (line && g.measureText(next).width > w) { out.push(line); line = word; } else line = next;
  }
  if (line) out.push(line);
  return out;
}

export interface TextOptions { font?: string; weight?: number; color?: string; align?: CanvasTextAlign; max?: number; lines?: number; stroke?: string; strokeWidth?: number; valign?: 'top' | 'middle' | 'bottom'; lead?: number }
/** Écrit un texte aussi grand que possible dans un cadre. Renvoie la hauteur utilisée. */
export function fit(g: CanvasRenderingContext2D, text: string, x: number, y: number, w: number, h: number, o: TextOptions = {}): number {
  const { font = TITLE_FONT, weight = 800, color = C.encre, align = 'center', max = 200, lines = 3, valign = 'middle', lead = 1.02 } = o;
  let size = Math.min(max, h);
  let rows: string[] = [];
  for (; size > 5; size *= 0.94) {
    g.font = `${weight} ${size}px ${font}`;
    rows = wrap(g, text, w);
    if (rows.length <= lines && rows.length * size * lead <= h && rows.every((r) => g.measureText(r).width <= w)) break;
  }
  const used = rows.length * size * lead;
  const top = valign === 'top' ? y : valign === 'bottom' ? y + h - used : y + (h - used) / 2;
  g.textAlign = align;
  g.textBaseline = 'middle';
  const tx = align === 'center' ? x + w / 2 : align === 'right' ? x + w : x;
  rows.forEach((row, i) => {
    const ty = top + (i + 0.54) * size * lead;
    if (o.stroke) { g.strokeStyle = o.stroke; g.lineWidth = o.strokeWidth ?? size * 0.16; g.strokeText(row, tx, ty); }
    g.fillStyle = color;
    g.fillText(row, tx, ty);
  });
  return used;
}
export function emoji(g: CanvasRenderingContext2D, icon: string, x: number, y: number, size: number, angle = 0) {
  g.save();
  g.translate(x, y);
  g.rotate(angle);
  g.font = `${size}px "Noto Color Emoji", "Segoe UI Emoji", "Apple Color Emoji", sans-serif`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillStyle = '#000';
  g.fillText(icon, 0, size * 0.06);
  g.restore();
}
export function rounded(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number, fill?: string, stroke?: string, line = 3) {
  g.beginPath();
  g.roundRect(x, y, w, h, r);
  if (fill) { g.fillStyle = fill; g.fill(); }
  if (stroke) { g.strokeStyle = stroke; g.lineWidth = line; g.stroke(); }
}
/** Trame de points, comme dans les vieilles BD. */
export function dots(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, step: number, color: string, grow = 1) {
  g.fillStyle = color;
  for (let j = 0; j * step < h; j++)
    for (let i = 0; i * step < w; i++) {
      const r = (step * 0.46 * (1 - (j * step) / h)) * grow;
      if (r < 0.4) continue;
      g.beginPath();
      g.arc(x + (i + (j % 2) / 2) * step, y + j * step, r, 0, 7);
      g.fill();
    }
}
/** Mélange de deux couleurs. */
export const mix = (a: string, b: string, k: number) => `#${new Color(a).lerp(new Color(b), k).getHexString()}`;
