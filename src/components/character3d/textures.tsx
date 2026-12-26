import type { ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import { CanvasTexture, SRGBColorSpace, type Texture } from 'three';

/** Textures gardées d'un personnage à l'autre ; les plus anciennes sont libérées. */
const cache = new Map<string, Promise<Texture>>();
const MAX = 90;

function remember(key: string, make: () => Promise<HTMLCanvasElement>): Promise<Texture> {
  const hit = cache.get(key);
  if (hit) {
    cache.delete(key);
    cache.set(key, hit);
    return hit;
  }
  const made = make().then((canvas) => {
    const t = new CanvasTexture(canvas);
    t.colorSpace = SRGBColorSpace;
    t.anisotropy = 4;
    return t;
  });
  made.catch(() => cache.delete(key));
  cache.set(key, made);
  if (cache.size > MAX) {
    const [oldKey, old] = cache.entries().next().value!;
    cache.delete(oldKey);
    // Encore affichée quelque part ? three la renverra simplement à la carte graphique.
    void old.then((t) => t.dispose(), () => {});
  }
  return made;
}

async function load(src: string): Promise<HTMLImageElement> {
  const img = new Image();
  img.src = src;
  await img.decode();
  return img;
}

/** Un morceau des dessins 2D (characterArt) transformé en image : motifs des pulls, yeux, lunettes… */
async function rasterize(node: ReactNode, [x, y, w, h]: readonly number[], width: number, height: number) {
  await Promise.resolve();
  const host = document.createElement('div');
  const root = createRoot(host);
  flushSync(() => root.render(<svg xmlns="http://www.w3.org/2000/svg" viewBox={`${x} ${y} ${w} ${h}`} width={width} height={height}>{node}</svg>));
  const xml = new XMLSerializer().serializeToString(host.firstElementChild!);
  root.unmount();
  return load(`data:image/svg+xml;charset=utf-8,${encodeURIComponent(xml)}`);
}

const canvasOf = (w: number, h: number) => {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  return [canvas, canvas.getContext('2d')!] as const;
};

export const artTexture = (key: string, node: ReactNode, box: readonly number[], width: number) =>
  remember(key, async () => {
    const height = Math.round((width * box[3]) / box[2]);
    const [canvas, g] = canvasOf(width, height);
    g.drawImage(await rasterize(node, box, width, height), 0, 0, width, height);
    return canvas;
  });

/** Haut à gauche, bas à droite, dans une seule image. */
export const clothesTexture = (key: string, top: ReactNode, bottom: ReactNode, box: readonly number[]) =>
  remember(key, async () => {
    const [canvas, g] = canvasOf(768, 512);
    const [a, b] = await Promise.all([rasterize(top, box, 384, 512), rasterize(bottom, box, 384, 512)]);
    g.drawImage(a, 0, 0, 384, 512);
    g.drawImage(b, 384, 0, 384, 512);
    return canvas;
  });

export const emojiTexture = (emoji: string) =>
  remember(`emoji:${emoji}`, async () => {
    const [canvas, g] = canvasOf(192, 192);
    g.font = '150px sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(emoji, 96, 104);
    return canvas;
  });

export const photoTexture = (src: string) =>
  remember(`photo:${src}`, async () => {
    const [canvas, g] = canvasOf(320, 320);
    g.drawImage(await load(src), 0, 0, 320, 320);
    return canvas;
  });

export const glowTexture = () =>
  remember('glow', async () => {
    const [canvas, g] = canvasOf(128, 128);
    const grad = g.createRadialGradient(64, 64, 8, 64, 64, 64);
    grad.addColorStop(0, 'rgba(255,240,184,.95)');
    grad.addColorStop(0.5, 'rgba(255,207,92,.5)');
    grad.addColorStop(1, 'rgba(255,207,92,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, 128, 128);
    return canvas;
  });
