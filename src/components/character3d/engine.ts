import { AmbientLight, DirectionalLight, HemisphereLight, PerspectiveCamera, Scene, WebGLRenderer } from 'three';
import { type CharacterPlayer, type Pose, boxOf } from '../characterFrame';
import type { SlotId } from '../../config/shop';
import { type Model, buildModel } from './model';

/**
 * Un seul moteur WebGL pour tous les personnages de l'écran : tous sont dessinés côte à côte dans une
 * image cachée, puis recopiés chacun à sa place. Rien ne tourne quand rien ne bouge.
 */
const FOV = 18;
const MAX_ATLAS = 4096;
/** Netteté essayée quand l'appareil n'arrive pas à suivre. */
const QUALITY = [1, 0.75, 0.55];
const SLOW_MS = 23;
const SAMPLE = 45;

export interface View {
  canvas: HTMLCanvasElement;
  player: CharacterPlayer;
  pose: Pose;
  zoom?: SlotId;
  /** Rotation donnée au doigt. */
  yaw: number;
  visible: boolean;
}
interface LiveView extends View { model: Model | null; key: string; ctx: CanvasRenderingContext2D; start: number }
interface Shot { key: string; player: CharacterPlayer; zoom?: SlotId; w: number; h: number; done: (c: HTMLCanvasElement | null) => void }

const keyOf = (p: CharacterPlayer) => JSON.stringify([p.color, p.avatar, p.photo ?? '', p.character ?? null]);
const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

export class Engine {
  private renderer: WebGLRenderer;
  private scene = new Scene();
  private camera = new PerspectiveCamera(FOV, 1, 1, 80);
  private views = new Set<LiveView>();
  private shots: Shot[] = [];
  private photos = new Map<string, HTMLCanvasElement>();
  private busy = false;
  private raf = 0;
  private last = 0;
  private level = 0;
  private settled = false;
  private deltas: number[] = [];
  private previousAverage = 0;
  private w = 0;
  private h = 0;
  lost = false;
  readonly onLost = new Set<() => void>();

  constructor() {
    this.renderer = new WebGLRenderer({ alpha: true, antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(1);
    this.renderer.autoClear = false;
    this.renderer.setClearColor(0x000000, 0);
    this.renderer.setScissorTest(true);
    this.renderer.domElement.addEventListener('webglcontextlost', () => {
      this.lost = true;
      cancelAnimationFrame(this.raf);
      this.shots.splice(0).forEach((s) => s.done(null));
      this.onLost.forEach((f) => f());
    });
    const sun = new DirectionalLight(0xfff4e0, 2.1);
    sun.position.set(-3, 7, 8);
    const rim = new DirectionalLight(0x9fd0ff, 1.1);
    rim.position.set(4, 4, -6);
    this.scene.add(new HemisphereLight(0xffffff, 0x8fa3ab, 2.2), new AmbientLight(0xffffff, 0.6), sun, rim);
    document.addEventListener('visibilitychange', this.wake);
  }

  /** Personnage animé. `update` change sa tenue ou sa pose sans clignoter. */
  add(view: View) {
    const live: LiveView = { ...view, model: null, key: '', ctx: view.canvas.getContext('2d')!, start: performance.now() };
    this.views.add(live);
    this.dress(live);
    this.restartMeasure();
    this.wake();
    return {
      update: (patch: Partial<View>) => {
        Object.assign(live, patch);
        this.dress(live);
        this.wake();
      },
      remove: () => {
        this.views.delete(live);
        if (live.model) this.drop(live.model);
        live.key = 'parti';
      },
    };
  }

  private drop(model: Model) {
    this.scene.remove(model.root);
    model.dispose();
  }

  private dress(live: LiveView) {
    const key = keyOf(live.player);
    if (key === live.key) return;
    live.key = key;
    buildModel(live.player).then((model) => {
      if (live.key !== key || this.lost) return model.dispose();
      if (live.model) this.drop(live.model);
      live.model = model;
      model.root.visible = false;
      this.scene.add(model.root);
      this.wake();
    }).catch((e) => console.warn('[perso] modèle impossible', e));
  }

  /** Photo d'un personnage immobile, gardée en mémoire : gratuite ensuite. */
  shoot(player: CharacterPlayer, zoom: SlotId | undefined, w: number, h: number): Promise<HTMLCanvasElement | null> {
    const key = `${keyOf(player)}|${zoom ?? ''}|${w}x${h}`;
    const hit = this.photos.get(key);
    if (hit) return Promise.resolve(hit);
    if (this.lost) return Promise.resolve(null);
    return new Promise((done) => {
      this.shots.push({ key, player, zoom, w, h, done });
      void this.develop();
    });
  }

  /** Une photo à la fois, pour que la page reste fluide pendant qu'un rayon se remplit. */
  private async develop() {
    if (this.busy) return;
    this.busy = true;
    for (let shot = this.shots.shift(); shot && !this.lost; shot = this.shots.shift()) {
      try {
        const model = await buildModel(shot.player);
        const canvas = document.createElement('canvas');
        canvas.width = shot.w;
        canvas.height = shot.h;
        this.scene.add(model.root);
        this.fitAtlas(shot.w, shot.h);
        // De trois quarts dos pour les capes et sacs, sinon légèrement de côté.
        this.paint(model, 0, 0, shot.w, shot.h, shot.zoom, 'repos', 0.4, shot.zoom === 'dos' ? 2.65 : -0.28);
        canvas.getContext('2d')!.drawImage(this.renderer.domElement, 0, this.h - shot.h, shot.w, shot.h, 0, 0, shot.w, shot.h);
        this.drop(model);
        this.photos.set(shot.key, canvas);
        if (this.photos.size > 160) this.photos.delete(this.photos.keys().next().value!);
        shot.done(canvas);
      } catch (e) {
        console.warn('[perso] image impossible', e);
        shot.done(null);
      }
      await new Promise((r) => setTimeout(r, 0));
    }
    this.busy = false;
  }

  private fitAtlas(w: number, h: number) {
    if (w <= this.w && h <= this.h) return;
    this.w = Math.min(MAX_ATLAS, Math.max(this.w, w));
    this.h = Math.min(MAX_ATLAS, Math.max(this.h, h));
    this.renderer.setSize(this.w, this.h, false);
  }

  /** Dessine un modèle dans une case de l'image cachée (x, y depuis le bas à gauche). */
  private paint(model: Model, x: number, y: number, w: number, h: number, zoom: SlotId | undefined, pose: Pose, t: number, yaw: number) {
    const [bx, by, bw, bh] = boxOf(zoom).box;
    const [cx, cy, height] = [(bx + bw / 2 - 100) / 50, (284 - by - bh / 2) / 50, bh / 50];
    const d = height / 2 / Math.tan((FOV * Math.PI) / 360);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.camera.position.set(cx, cy + d * 0.1, d);
    this.camera.lookAt(cx, cy, 0);
    model.animate(t, pose, yaw);
    model.root.visible = true;
    this.renderer.setViewport(x, y, w, h);
    this.renderer.setScissor(x, y, w, h);
    this.renderer.clear();
    this.renderer.render(this.scene, this.camera);
    model.root.visible = false;
  }

  private wake = () => {
    if (!this.raf && !this.lost && this.views.size && !document.hidden) this.raf = requestAnimationFrame(this.frame);
  };

  private frame = (now: number) => {
    this.raf = 0;
    if (this.lost || document.hidden || !this.views.size) return;
    const delta = now - this.last;
    // Écrans 120 Hz et plus : 60 images par seconde suffisent, on économise la batterie.
    if (delta < 13) return this.wake();
    this.last = now;
    if (delta < 250) this.measure(delta);

    const dpr = Math.min(window.devicePixelRatio || 1, 2) * QUALITY[this.level];
    const tiles: { v: LiveView; x: number; y: number; w: number; h: number }[] = [];
    let [x, y, row, width] = [0, 0, 0, 0];
    for (const v of this.views) {
      if (!v.model || !v.visible) continue;
      const [w, h] = [Math.round(v.canvas.clientWidth * dpr), Math.round(v.canvas.clientHeight * dpr)];
      if (!w || !h) continue;
      if (x + w > MAX_ATLAS) { y += row; x = 0; row = 0; }
      tiles.push({ v, x, y, w, h });
      x += w;
      width = Math.max(width, x);
      row = Math.max(row, h);
    }
    if (tiles.length) {
      this.fitAtlas(width, y + row);
      const frozen = still();
      for (const { v, x: tx, y: ty, w, h } of tiles) {
        const t = frozen ? 0.4 : (now - v.start) / 1000;
        this.paint(v.model!, tx, ty, w, h, v.zoom, frozen ? 'repos' : v.pose, t, v.yaw + (frozen ? -0.28 : Math.sin(t * 0.7) * 0.38));
      }
      for (const { v, x: tx, y: ty, w, h } of tiles) {
        if (v.canvas.width !== w || v.canvas.height !== h) { v.canvas.width = w; v.canvas.height = h; }
        else v.ctx.clearRect(0, 0, w, h);
        v.ctx.drawImage(this.renderer.domElement, tx, this.h - ty - h, w, h, 0, 0, w, h);
      }
      // Mouvements réduits : une seule image, jusqu'au prochain changement.
      if (frozen) return;
    }
    this.wake();
  };

  private restartMeasure() {
    this.deltas = [];
    this.settled = false;
    this.previousAverage = 0;
  }

  /** Trop lent : on baisse la netteté. Si ça n'y change rien (téléphone bridé à 30 images/s), on la remet. */
  private measure(delta: number) {
    if (this.settled) return;
    this.deltas.push(delta);
    if (this.deltas.length < SAMPLE) return;
    // Les premières images servent de mise en route.
    const list = this.deltas.slice(10);
    const average = list.reduce((a, b) => a + b, 0) / list.length;
    this.deltas = [];
    if (this.previousAverage && average > this.previousAverage * 0.92) {
      this.level = Math.max(0, this.level - 1);
      this.settled = true;
    } else if (average > SLOW_MS && this.level < QUALITY.length - 1) {
      this.previousAverage = average;
      this.level++;
    } else this.settled = true;
  }

  /** Pour les mesures : état du moteur. */
  stats = () => ({ views: this.views.size, level: this.level, calls: this.renderer.info.render.calls, triangles: this.renderer.info.render.triangles, geometries: this.renderer.info.memory.geometries, textures: this.renderer.info.memory.textures });
}
