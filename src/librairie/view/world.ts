/** Le monde en 3D : il lit l'état de la partie à chaque image et le dessine. Aucune règle du jeu ici. */
import {
  BoxGeometry, type BufferGeometry, DirectionalLight, EdgesGeometry, Fog, Group, HemisphereLight, LineBasicMaterial, LineSegments, Mesh, MeshBasicMaterial, MeshLambertMaterial, PerspectiveCamera, PlaneGeometry, Scene,
  Vector3, WebGLRenderer,
} from 'three';
import { headlineOf } from '../data/calendar';
import { city } from '../data/cities';
import { type FurnitureId, PARCEL_SPOTS, furnitureDef } from '../data/furniture';
import { isPaper, product } from '../data/products';
import type { Session } from '../net/session';
import { SIGN, type Target } from '../sim/pick';
import { BIKE, BIN, BOX, DEPTH, DOOR, FRITKOT, WALL, layout, slotsOf, tillSpots, toWorld } from '../sim/space';
import { SPOTS, built, squareKey } from '../sim/square';
import { heldBox, poseAt, stackHeight } from '../sim/state';
import type { Furniture, Quarter } from '../sim/types';
import { buildBike } from './bike';
import { Cartons, boxMesh, boxPose, parcelMesh, parcelPose } from './cartons';
import { furnitureMesh } from './fittings';
import { Goods, itemMatrix, itemMesh, printNews, shapeOf } from './goods';
import { Ink, type Quality } from './ink';
import { Labels } from './labels';
import { People, type Tag } from './people';
import { type ShopView, buildShop } from './shop';
import { type SquareView, buildSquare } from './square';
import { type StreetView, buildStreet, fogOf } from './street';
import { C, fontsReady } from './tools';

export interface Eye { x: number; y: number; z: number; /** Direction du regard : 0 = vers la rue (+z). */ yaw: number; pitch: number }
export interface Ghost { t: FurnitureId; x: number; z: number; r: Quarter; ok: boolean; /** Permis, mais ce n'est pas une bonne idée. */ warn?: boolean; /** Meuble déplacé, caché pendant ce temps. */ hide?: string }
export interface View { eye: Eye; target: Target | null; targetOk: boolean; ghost: Ghost | null; /** Comptoir tenu. */ till: string | null; bob: number; dt: number; time: number }

const FOV = 70;
const ease = (t: number) => 1 - (1 - t) ** 3;
interface Flying { mesh: Mesh; from: Vector3; to: Vector3; t: number; life: number; spin: number }

export class World {
  readonly scene = new Scene();
  readonly camera = new PerspectiveCamera(FOV, 1, 0.06, 260);
  /** Ce qu'il faut écrire au-dessus des têtes, pour cette image. */
  tags: Tag[] = [];
  quality: Quality;

  private readonly renderer: WebGLRenderer;
  private readonly session: Session;
  private ink: Ink | null = null;
  private readonly goods = new Goods();
  private readonly cartons = new Cartons();
  private readonly labels = new Labels();
  private readonly people = new People();
  private readonly bike = buildBike();
  private shop: ShopView | null = null;
  private street: StreetView | null = null;
  private square: SquareView | null = null;
  private shopKey = '';
  private streetKey = '';
  private squareKey = '';
  private readonly furniture = new Map<string, { group: Group; key: string; born: number }>();
  private version = -1;
  private doors = 0;
  private size = { w: 1, h: 1, ratio: 1 };

  /* Main du joueur, surbrillance et fantômes */
  private readonly hand = new Group();
  private handKey = '';
  private sway = 0;
  private readonly lines = new LineSegments(new EdgesGeometry(new BoxGeometry(1, 1, 1)), new LineBasicMaterial({ color: C.jaune, fog: false, depthTest: false, transparent: true }));
  private readonly veil = new Mesh(new BoxGeometry(1, 1, 1), new MeshBasicMaterial({ color: C.jaune, transparent: true, opacity: 0.16, depthWrite: false, fog: false }));
  private readonly next = new Mesh<BufferGeometry, MeshBasicMaterial>(shapeOf('boite'), new MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.55, depthWrite: false, fog: false }));
  private readonly ghost = new Group();
  private ghostKey = '';
  private readonly ghostMat = new MeshLambertMaterial({ color: '#6fe39a', transparent: true, opacity: 0.55, depthWrite: false, fog: false });
  private readonly counter = new Group();
  private counterKey = '';
  private counterMeshes: { mesh: Mesh; i: number; home: Vector3; gone: number }[] = [];
  private readonly flying: Flying[] = [];
  /** 0 = à pied, 1 = derrière la caisse. */
  private tillMix = 0;
  private tillCam: { x: number; z: number; a: number } | null = null;

  constructor(canvas: HTMLCanvasElement, session: Session, quality: Quality = 'haute') {
    this.session = session;
    this.quality = quality;
    this.renderer = new WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
    this.renderer.info.autoReset = false;
    this.scene.add(new HemisphereLight('#ffffff', '#e6dccb', 2.1));
    const sun = new DirectionalLight('#fff6e6', 1.55);
    sun.position.set(3, 7, 5);
    this.scene.add(sun, this.goods.group, this.cartons.group, this.labels.mesh, this.people.group, this.bike.group, this.lines, this.veil, this.next, this.ghost, this.counter, this.camera);
    this.scene.fog = new Fog('#ffffff', 30, 90);
    this.camera.add(this.hand);
    this.camera.rotation.order = 'YXZ';
    this.lines.visible = this.veil.visible = this.next.visible = this.ghost.visible = false;
    this.lines.renderOrder = 20;
    this.setQuality(quality);
  }

  /** Attend les polices puis construit le décor : tout est prêt à la première image. */
  async load() {
    await fontsReady();
    this.sync(true);
    await this.people.warm([0, 7, 14, 21, 28, 35]);
  }

  setQuality(q: Quality) {
    this.quality = q;
    this.ink?.dispose();
    this.ink = q === 'basse' ? null : q === 'haute' ? new Ink(2, 1.6) : new Ink(4, 1);
    this.resize(this.size.w, this.size.h, this.size.ratio);
  }
  resize(w: number, h: number, ratio = 1) {
    this.size = { w, h, ratio };
    const r = this.quality === 'haute' ? Math.min(2, ratio) : this.quality === 'moyenne' ? 1 : 0.75;
    this.renderer.setPixelRatio(r);
    this.renderer.setSize(w, h, false);
    this.ink?.resize(Math.max(1, Math.floor(w * r)), Math.max(1, Math.floor(h * r)));
    this.camera.aspect = w / Math.max(1, h);
    // Sur un écran étroit, on garde la même largeur de vue.
    this.camera.fov = this.camera.aspect >= 1.5 ? FOV : Math.min(100, (2 * Math.atan(Math.tan((FOV * Math.PI) / 360) * (1.5 / this.camera.aspect)) * 180) / Math.PI);
    this.camera.updateProjectionMatrix();
  }

  /* ---- Mise à jour depuis l'état ------------------------------------------ */

  private sync(force = false) {
    const s = this.session.state;
    if (!force && this.version === this.session.version) return;
    this.version = this.session.version;
    const place = city(s.shop.city);
    printNews(`${s.shop.id}:${s.env.day}`, (p) => (isPaper(p) ? headlineOf(s.shop.seed, s.shop.start, s.env.day, s.shop.city, p.id) : null));
    const streetKey = `${s.eco.size}:${place.id}:${built(s, 'paves')}`;
    if (streetKey !== this.streetKey) {
      this.streetKey = streetKey;
      if (this.street) { this.scene.remove(this.street.group); this.street.dispose(); }
      this.street = buildStreet(s.eco.size, place, built(s, 'paves'));
      this.scene.add(this.street.group);
    }
    const places = `${place.id}:${squareKey(s)}`;
    if (places !== this.squareKey) {
      this.squareKey = places;
      if (this.square) { this.scene.remove(this.square.group); this.square.dispose(); }
      this.square = buildSquare(place, squareKey(s));
      this.scene.add(this.square.group);
    }
    const shopKey = `${streetKey}:${s.shop.name}:${s.decor.wall},${s.decor.floor},${s.decor.front}`;
    if (shopKey !== this.shopKey) {
      this.shopKey = shopKey;
      if (this.shop) { this.scene.remove(this.shop.group); this.shop.dispose(); }
      this.shop = buildShop(s.eco.size, s.shop.name, place, s.decor);
      this.scene.add(this.shop.group);
    }
    this.shop!.setOpen(s.env.phase === 'ouvert');
    for (const [id, f] of this.furniture) if (!s.furniture[id]) { this.scene.remove(f.group); this.furniture.delete(id); }
    for (const f of Object.values(s.furniture)) {
      const key = `${f.t}:${f.x},${f.z},${f.r}`;
      let e = this.furniture.get(f.id);
      if (!e) { e = { group: furnitureMesh(f.t), key: '', born: force ? -9 : performance.now() / 1000 }; this.furniture.set(f.id, e); this.scene.add(e.group); }
      if (e.key !== key) { e.key = key; e.group.position.set(f.x, 0, f.z); e.group.rotation.y = (f.r * Math.PI) / 2; if (!force) e.born = performance.now() / 1000; }
    }
    // Le bac du vélo se remplit avec les commandes du quartier.
    const [got, asked] = s.requests.reduce(([a, b], r) => [a + r.lines.reduce((n, l) => n + l.got, 0), b + r.lines.reduce((n, l) => n + l.n, 0)], [0, 0]);
    this.bike.load(got ? Math.min(3, 1 + Math.floor((got / asked) * 2.99)) : 0);
    this.goods.sync(s.furniture);
    this.labels.sync(s);
    this.cartons.sync(s);
  }

  /** Objet porté, en bas de l'écran. */
  private syncHand(v: View) {
    const s = this.session.state;
    const me = s.players[this.session.me];
    const box = heldBox(s, this.session.me);
    const parcel = me?.hold?.k === 'parcel' ? s.parcels[me.hold.id] : null;
    const key = box ? `${box.p}:${box.c ?? 1}:${isPaper(product(box.p)) ? box.n : box.n && box.n % product(box.p).box === 0 ? 2 : box.n ? 1 : 0}` : parcel ? `colis${parcel.n}` : '';
    if (key !== this.handKey) {
      this.handKey = key;
      this.hand.clear();
      if (box) {
        // Plusieurs cartons : la pile descend hors de l'écran, pour voir où l'on vise.
        const pile = boxMesh(box.p, box.n, box.c);
        pile.position.y = -(pile.userData.lift ?? 0) * 0.9;
        this.hand.add(pile);
      }
      else if (parcel) this.hand.add(parcelMesh(parcel.n));
      this.sway = 1;
    }
    this.sway *= Math.exp(-v.dt * 9);
    this.hand.visible = !!key && !v.till;
    const bob = Math.sin(v.bob) * 0.012;
    this.hand.position.set(0.02 + Math.cos(v.bob / 2) * 0.008, -0.56 + bob - this.sway * 0.22, -0.62);
    this.hand.rotation.set(0.12, 0.1, 0);
  }

  private highlight(v: View) {
    const s = this.session.state;
    const { target: t, targetOk } = v;
    this.lines.visible = this.veil.visible = this.next.visible = false;
    if (!t || v.ghost || v.till) return;
    const frame = (x: number, y: number, z: number, w: number, h: number, d: number, a = 0) => {
      for (const o of [this.lines, this.veil]) { o.visible = true; o.position.set(x, y + h / 2, z); o.rotation.y = a; o.scale.set(w, h, d); }
      const c = targetOk ? C.jaune : '#ff6a55';
      this.lines.material.color.set(c);
      this.veil.material.color.set(c);
    };
    const held = heldBox(s, this.session.me);
    if (t.k === 'slot') {
      const f = s.furniture[t.f];
      const slot = f?.s[t.i];
      if (!slot) return;
      const g = slotsOf(f.t)[t.i];
      const a = ((f.r + g.side) * Math.PI) / 2;
      const back = g.tilt ? (Math.sin(g.tilt) * g.h) / 2 : 0;
      const [x, z] = toWorld(f, g.x, g.z);
      frame(x - Math.sin(a) * back, g.y, z - Math.cos(a) * back, g.w - 0.01, g.h, g.d + back * 1.6, a);
      // Le prochain exemplaire, en transparence.
      if (held?.n && targetOk) {
        const spots = layout(held.p, f.t, t.i);
        if (slot.n < spots.length) {
          this.next.geometry = shapeOf(product(held.p).shape);
          itemMatrix(f, g, spots[slot.n], slot.n, this.next.matrix);
          this.next.matrix.decompose(this.next.position, this.next.quaternion, this.next.scale);
          this.next.visible = true;
        }
      }
    } else if (t.k === 'box') {
      const b = s.boxes[t.id];
      const at = b && boxPose(b, s.furniture);
      if (at) { const daily = isPaper(product(b.p)); frame(at[0], at[1], at[2], daily ? 0.4 : BOX.w + 0.01, daily ? Math.max(0.03, b.n * 0.0141) : BOX.h + 0.01, daily ? 0.31 : BOX.d + 0.01, at[3]); }
    } else if (t.k === 'parcel') {
      const p = s.parcels[t.id];
      const at = p && parcelPose(p, s.furniture);
      if (at) frame(at[0], at[1], at[2], 0.38, 0.28, 0.32, at[3]);
    } else if (t.k === 'rack') {
      const f = s.furniture[t.f];
      if (!f) return;
      const at = boxPose({ id: '', p: '', n: 0, at: { k: 'rack', f: f.id, i: t.i } }, s.furniture);
      if (at) frame(at[0], at[1], at[2], BOX.w, BOX.h, BOX.d, at[3]);
    } else if (t.k === 'floor') {
      if (!held || !targetOk) return;
      const y = stackHeight(s, t.x, t.z, held.id) ?? 0;
      frame(t.x, y + 0.004, t.z, BOX.w, BOX.h, BOX.d, v.eye.yaw);
    } else if (t.k === 'colis') {
      const f = s.furniture[t.f];
      if (f) frame(f.x, PARCEL_SPOTS[0][1], f.z, furnitureDef('colis').w, 1.7, furnitureDef('colis').d + 0.04, (f.r * Math.PI) / 2);
    } else if (t.k === 'bin') frame(BIN.x, 0.02, BIN.z, BIN.w + 0.06, 1.36, BIN.d + 0.06);
    else if (t.k === 'sign') frame(SIGN.x, SIGN.y - SIGN.h / 2, DEPTH + WALL / 2, SIGN.w, SIGN.h, WALL + 0.06);
    else if (t.k === 'till') { const f = s.furniture[t.f]; if (f) { const d = furnitureDef('comptoir'); frame(f.x, 0.01, f.z, d.w + 0.08, d.h, d.d + 0.08, (f.r * Math.PI) / 2); } } else if (t.k === 'cat') { const f = s.furniture[t.f]; if (f) frame(f.x, 0.01, f.z, 0.64, 0.36, 0.54, (f.r * Math.PI) / 2); } else if (t.k === 'client') {
      const c = s.customers[t.id];
      if (c) { const at = poseAt(c, this.session.clock()); const { x, z } = this.people.at(c.id) ?? at; frame(x, 0.02, z, 0.7, 1.75, 0.7, at.a); this.veil.visible = false; }
    } else if (t.k === 'velo') frame(BIKE.x, 0.02, BIKE.z, BIKE.w, 1.15, BIKE.d);
    else if (t.k === 'deco') { const f = s.furniture[t.f]; if (f) { const d = furnitureDef(f.t); frame(f.x, 0.01, f.z, d.w + 0.04, d.h, d.d + 0.04, (f.r * Math.PI) / 2); } }
    else if (t.k === 'place') { const at = SPOTS[t.id]; frame(at.x, 0.02, at.z, at.w + 0.1, at.h, at.d + 0.1); }
    else if (t.k === 'fritkot') frame(FRITKOT.x, 0.05, FRITKOT.z, FRITKOT.w + 0.1, 2.6, FRITKOT.d + 0.1);
    if (t.k === 'fritkot' || t.k === 'bin' || t.k === 'velo' || t.k === 'deco') this.veil.visible = false;
  }

  private syncGhost(g: Ghost | null) {
    for (const [id, f] of this.furniture) f.group.visible = g?.hide !== id;
    this.ghost.visible = !!g;
    if (!g) return;
    if (this.ghostKey !== g.t) {
      this.ghostKey = g.t;
      this.ghost.clear();
      const body = furnitureMesh(g.t);
      body.traverse((o) => { if (o instanceof Mesh) o.material = this.ghostMat; });
      const d = furnitureDef(g.t);
      // Une flèche au sol montre l'avant du meuble.
      const arrow = new Mesh(new PlaneGeometry(0.22, 0.22).rotateX(-Math.PI / 2).rotateY(Math.PI / 4), this.ghostMat);
      arrow.position.set(0, 0.012, d.d / 2 + 0.22);
      this.ghost.add(body, arrow);
    }
    this.ghost.position.set(g.x, 0.005, g.z);
    this.ghost.rotation.y = (g.r * Math.PI) / 2;
    this.ghostMat.color.set(!g.ok ? '#ff6a55' : g.warn ? '#ffb347' : '#5fe08f');
  }

  /* ---- Comptoir ----------------------------------------------------------- */

  /** Articles posés sur les comptoirs ; les scannés filent dans le sac. */
  private syncCounters(dt: number) {
    const s = this.session.state;
    let key = '';
    for (const t of Object.values(s.tills)) if (t.c) key += `${t.id}${t.c}${t.items.map((i) => i.p).join()};`;
    if (key !== this.counterKey) {
      this.counterKey = key;
      this.counter.clear();
      this.counterMeshes = [];
      for (const t of Object.values(s.tills)) {
        const f = s.furniture[t.id];
        if (!t.c || !f) continue;
        t.items.forEach(({ p }, i) => {
          const mesh = itemMesh(p);
          const [, h, d] = [0, ...product(p).shape === 'journal' || product(p).shape === 'magazine' ? [0.02, 0.3] : [0.1, 0.1]];
          const cols = Math.min(4, t.items.length);
          const [lx, lz] = [-0.02 + (i % cols) * 0.185, 0.02 - Math.floor(i / cols) * 0.2];
          const [x, z] = toWorld(f, lx, lz);
          const flat = h === 0.02;
          mesh.position.set(x, furnitureDef('comptoir').h + (flat ? 0.01 + i * 0.004 : 0.002), z);
          mesh.rotation.set(flat ? -Math.PI / 2 : 0, 0, 0);
          mesh.rotation.order = 'YXZ';
          // Tourné vers la personne qui encaisse.
          mesh.rotation.y = ((f.r + 2) * Math.PI) / 2 + ((i * 5) % 3) * 0.1 - 0.1;
          if (flat) mesh.position.addScaledVector(new Vector3(Math.sin(mesh.rotation.y), 0, Math.cos(mesh.rotation.y)), d / 2);
          mesh.userData = { till: t.id, i };
          this.counter.add(mesh);
          this.counterMeshes.push({ mesh, i, home: mesh.position.clone(), gone: t.items[i].s ? 1 : 0 });
        });
      }
    }
    for (const c of this.counterMeshes) {
      const till = s.tills[c.mesh.userData.till as string];
      const f = s.furniture[c.mesh.userData.till as string];
      const done = till?.items[c.i]?.s ?? true;
      if (done && c.gone < 1) {
        c.gone = Math.min(1, c.gone + dt * 3.4);
        const [bx, bz] = f ? toWorld(f, 0.72, 0.1) : [c.home.x, c.home.z];
        const k = ease(c.gone);
        c.mesh.position.set(c.home.x + (bx - c.home.x) * k, c.home.y + Math.sin(c.gone * Math.PI) * 0.22, c.home.z + (bz - c.home.z) * k);
        c.mesh.scale.setScalar(1 - 0.75 * k);
      }
      c.mesh.visible = c.gone < 1;
    }
  }

  /** Article du comptoir sous le curseur (coordonnées d'écran de −1 à 1). */
  counterAt(nx: number, ny: number): number | null {
    let best: number | null = null;
    let dist = 0.13;
    for (const c of this.counterMeshes) {
      if (!c.mesh.visible || c.gone > 0 || c.mesh.userData.till !== this.session.player?.till) continue;
      const p = c.mesh.position.clone();
      p.y += 0.06;
      p.project(this.camera);
      const d = Math.hypot((p.x - nx) * this.camera.aspect * 0.6, p.y - ny);
      if (d < dist) { dist = d; best = c.i; }
    }
    return best;
  }

  /** Petit vol d'un article, de la main vers le rayon ou l'inverse. */
  toss(p: string, f: Furniture, i: number, index: number, back = false) {
    const g = slotsOf(f.t)[i];
    const spots = layout(p, f.t, i);
    const mesh = itemMesh(p);
    itemMatrix(f, g, spots[Math.min(Math.max(0, index), spots.length - 1)], index, mesh.matrix);
    mesh.matrix.decompose(mesh.position, mesh.quaternion, mesh.scale);
    const shelf = mesh.position.clone();
    const hand = new Vector3(0.05, -0.32, -0.55).applyMatrix4(this.camera.matrixWorld);
    this.scene.add(mesh);
    this.flying.push({ mesh, from: back ? shelf : hand, to: back ? hand : shelf, t: 0, life: 0.17, spin: back ? 0 : 0.6 });
  }

  /* ---- Image -------------------------------------------------------------- */

  frame(v: View) {
    const { session } = this;
    const s = session.state;
    const clock = session.clock();
    this.sync();
    this.syncCounters(v.dt);

    // Caméra : à pied, ou derrière le comptoir.
    const f = v.till ? s.furniture[v.till] : null;
    if (f) { const [x, z, a] = tillSpots(f).cashier; this.tillCam = { x, z, a }; }
    this.tillMix += ((f ? 1 : 0) - this.tillMix) * Math.min(1, v.dt * 9);
    if (this.tillMix < 0.002) this.tillMix = 0;
    const { eye } = v;
    this.camera.position.set(eye.x, eye.y + Math.sin(v.bob) * 0.022, eye.z);
    let [yaw, pitch] = [eye.yaw, eye.pitch];
    if (this.tillMix && this.tillCam) {
      const k = ease(this.tillMix);
      const { x, z, a } = this.tillCam;
      this.camera.position.lerp(new Vector3(x - Math.sin(a) * 0.14, 1.72, z - Math.cos(a) * 0.14), k);
      const turn = ((((a - yaw) % (Math.PI * 2)) + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
      yaw += turn * k;
      pitch += (-0.44 - pitch) * k;
    }
    this.camera.rotation.set(pitch, yaw + Math.PI, 0);
    this.camera.updateMatrixWorld();

    this.syncHand(v);
    this.highlight(v);
    this.syncGhost(v.ghost);

    const now = performance.now() / 1000;
    for (const e of this.furniture.values()) { const age = now - e.born; e.group.scale.y = age < 0.35 ? 0.85 + 0.15 * ease(age / 0.35) + Math.sin((age / 0.35) * Math.PI) * 0.06 : 1; }

    for (let i = this.flying.length - 1; i >= 0; i--) {
      const o = this.flying[i];
      o.t += v.dt / o.life;
      const k = Math.min(1, o.t);
      o.mesh.position.lerpVectors(o.from, o.to, ease(k));
      o.mesh.position.y += Math.sin(k * Math.PI) * 0.06;
      if (k >= 1) { this.scene.remove(o.mesh); this.flying.splice(i, 1); }
    }

    this.tags = this.people.sync(s, clock, v.time, v.dt, session.me, eye, (pid) => session.poseOf(pid), this.quality === 'basse' ? 0 : 4);

    // Portes : elles s'ouvrent devant ceux qui arrivent.
    let near = Math.hypot(eye.x - DOOR.x, eye.z - DEPTH) < 1.5;
    for (const c of Object.values(s.customers)) { if (near) break; const at = poseAt(c, clock); near = Math.hypot(at.x - DOOR.x, at.z - DEPTH) < 1.4; }
    for (const id of session.others) { if (near) break; const at = session.poseOf(id); near = !!at && Math.hypot(at.x - DOOR.x, at.z - DEPTH) < 1.5; }
    this.doors += ((near ? 1 : 0) - this.doors) * Math.min(1, v.dt * 7);
    this.shop?.swing(this.doors);
    this.shop?.setTime(s.env.minute);

    const arrivals = Object.values(s.orders).map((o) => o.at);
    this.street?.update({ minute: s.env.minute, weather: s.env.weather, time: v.time, clock, van: s.env.van, nextVan: arrivals.length ? Math.min(...arrivals) : null, eye, dt: v.dt, walkers: [eye, ...session.others.flatMap((id) => session.poseOf(id) ?? [])] });
    this.square?.update({ time: v.time, snow: !!this.street?.snowing() });
    const fog = this.scene.fog as Fog;
    [fog.near, fog.far] = fogOf(s.env.weather);
    if (this.street) fog.color.copy(this.street.horizon);

    this.renderer.info.reset();
    if (this.ink) this.ink.render(this.renderer, this.scene, this.camera);
    else this.renderer.render(this.scene, this.camera);
  }

  /** Position à l'écran (en pixels CSS) d'un point du monde ; `null` derrière la caméra. */
  project(x: number, y: number, z: number, out = 1.3): { x: number; y: number; d: number } | null {
    const p = new Vector3(x, y, z);
    const d = p.distanceTo(this.camera.position);
    p.project(this.camera);
    if (p.z > 1 || Math.abs(p.x) > 1.2 || Math.abs(p.y) > out) return null;
    return { x: ((p.x + 1) / 2) * this.size.w, y: ((1 - p.y) / 2) * this.size.h, d };
  }
  get info() { return this.renderer.info.render; }

  dispose() {
    this.people.dispose();
    this.shop?.dispose();
    this.street?.dispose();
    this.square?.dispose();
    this.bike.dispose();
    this.goods.dispose();
    this.cartons.dispose();
    this.labels.dispose();
    this.ink?.dispose();
    this.renderer.dispose();
  }
}
