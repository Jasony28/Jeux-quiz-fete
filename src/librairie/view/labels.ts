/** Les étiquettes de prix au bord des planches : une seule image et un seul objet pour tout le magasin. */
import { BufferGeometry, Color, type CanvasTexture, Float32BufferAttribute, Mesh, MeshLambertMaterial } from 'three';
import { product } from '../data/products';
import { euros } from '../sim/money';
import { skill } from '../sim/skills';
import { capacity, slotsOf, toWorld } from '../sim/space';
import { priceOf } from '../sim/state';
import type { GameState } from '../sim/types';
import { LABEL } from './fittings';
import { C, TEXT_FONT, fit, rounded, textureOf } from './tools';

const [W, H] = [2048, 2048];
const COLS = 12;
const ROWS = 24;
/** La dernière case de l'image est gardée pour la pastille rouge. */
const DOT = COLS * ROWS - 1;
const [TW, TH] = [Math.floor(W / COLS), Math.floor(H / ROWS)];

export class Labels {
  readonly mesh: Mesh<BufferGeometry, MeshLambertMaterial>;
  private readonly g: CanvasRenderingContext2D;
  private readonly map: CanvasTexture;
  private readonly tiles = new Map<string, { at: number; price: number }>();
  private signature = '';

  constructor() {
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    this.g = canvas.getContext('2d')!;
    // Pastille des rayons presque vides (compétence « Œil du libraire »).
    const [dx, dy] = [(DOT % COLS) * TW, Math.floor(DOT / COLS) * TH];
    this.g.fillStyle = C.tomate;
    this.g.fillRect(dx, dy, TW, TH);
    this.map = textureOf(canvas);
    this.mesh = new Mesh(new BufferGeometry(), new MeshLambertMaterial({ map: this.map, vertexColors: true, fog: false }));
    this.mesh.frustumCulled = false;
  }

  private tile(p: string, price: number): number {
    let t = this.tiles.get(p);
    if (!t) {
      // Plus de place : la plus vieille étiquette cède la sienne.
      let at = this.tiles.size;
      if (at >= DOT) { const [old, { at: free }] = this.tiles.entries().next().value!; this.tiles.delete(old); at = free; }
      this.tiles.set(p, (t = { at, price: -1 }));
    }
    if (t.price !== price) {
      t.price = price;
      const [x, y] = [(t.at % COLS) * TW, Math.floor(t.at / COLS) * TH];
      const { g } = this;
      g.fillStyle = C.encre;
      g.fillRect(x, y, TW, TH);
      rounded(g, x + 3, y + 3, TW - 6, TH - 6, 6, C.jaune);
      fit(g, product(p).name, x + 8, y + 5, TW - 16, TH * 0.34, { font: TEXT_FONT, weight: 900, lines: 1, max: 21 });
      fit(g, euros(price), x + 8, y + TH * 0.38, TW - 16, TH * 0.58, { lines: 1 });
      this.map.needsUpdate = true;
    }
    return t.at;
  }

  sync(s: GameState) {
    const eye = skill(s, 'oeil');
    const low = (p: string, n: number, t: Parameters<typeof capacity>[1], i: number) => eye > 0 && n < capacity(p, t, i) * eye;
    let sig = `${eye}`;
    for (const f of Object.values(s.furniture)) if (f.s.length) { sig += `${f.t}${f.x},${f.z},${f.r}`; f.s.forEach((x, i) => { sig += x.p ? `${x.p}${x.n ? 1 : 0}${low(x.p, x.n, f.t, i) ? '!' : ''}${priceOf(s, x.p)};` : ';'; }); }
    if (sig === this.signature) return;
    this.signature = sig;
    const pos: number[] = [];
    const nor: number[] = [];
    const uv: number[] = [];
    const col: number[] = [];
    const idx: number[] = [];
    const [plain, empty] = [new Color('#ffffff'), new Color('#ff8d78')];
    for (const f of Object.values(s.furniture)) {
      if (!f.s.length) continue;
      const geo = slotsOf(f.t);
      f.s.forEach((slot, i) => {
        if (!slot.p) return;
        const g = geo[i];
        const a = ((f.r + g.side) * Math.PI) / 2;
        const [c, n] = [Math.cos(a), Math.sin(a)];
        const edge = g.tilt ? LABEL.tilted : LABEL.straight;
        const w = Math.min(0.122, g.w - 0.02);
        const h = w / 2.06;
        const [bx, bz] = toWorld(f, g.x, g.z);
        const out = g.d / 2 + edge.z + 0.002;
        const at = this.tile(slot.p, priceOf(s, slot.p));
        const [u, v] = [((at % COLS) * TW) / W, 1 - (Math.floor(at / COLS) * TH) / H];
        const k = pos.length / 3;
        // Légèrement penchée vers le haut : on la lit sans se baisser.
        for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) {
          const o = out - sy * h * 0.1;
          pos.push(bx + (sx * w * c) / 2 + o * n, g.y + edge.y + (sy * h) / 2, bz - (sx * w * n) / 2 + o * c);
          nor.push(n * 0.9, 0.44, c * 0.9);
          uv.push(u + (sx > 0 ? TW / W : 0), v - (sy > 0 ? 0 : TH / H));
          (slot.n ? plain : empty).toArray(col, col.length);
        }
        idx.push(k, k + 1, k + 2, k, k + 2, k + 3);
        if (!low(slot.p, slot.n, f.t, i)) return;
        // Un petit rond, au-dessus du coin droit de l'étiquette.
        const [du, dv] = [((DOT % COLS) * TW + TW / 2) / W, 1 - (Math.floor(DOT / COLS) * TH + TH / 2) / H];
        const m = pos.length / 3;
        const [sx, cy, o] = [w * 0.62, g.y + edge.y + h * 0.5, out + 0.006];
        for (let q = 0; q <= 10; q++) {
          const [rx, ry] = q ? [Math.sin((q / 10) * Math.PI * 2) * 0.021, Math.cos((q / 10) * Math.PI * 2) * 0.021] : [0, 0];
          pos.push(bx + (sx + rx) * c + o * n, cy + ry, bz - (sx + rx) * n + o * c);
          nor.push(n * 0.9, 0.44, c * 0.9);
          uv.push(du, dv);
          plain.toArray(col, col.length);
          if (q) idx.push(m, m + (q % 10) + 1, m + q);
        }
      });
    }
    const g = new BufferGeometry();
    g.setAttribute('position', new Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new Float32BufferAttribute(nor, 3));
    g.setAttribute('uv', new Float32BufferAttribute(uv, 2));
    g.setAttribute('color', new Float32BufferAttribute(col, 3));
    g.setIndex(idx);
    this.mesh.geometry.dispose();
    this.mesh.geometry = g;
    this.mesh.visible = idx.length > 0;
  }

  dispose() { this.mesh.geometry.dispose(); this.mesh.material.dispose(); this.map.dispose(); }
}
