/** Les personnages : clients, employés et autres joueurs. Ils reprennent les modèles des avatars du quiz. */
import { BoxGeometry, Group, Mesh, type Object3D } from 'three';
import { Kit } from '../../components/character3d/kit';
import { type Model, buildModel } from '../../components/character3d/model';
import { type Character, DEFAULT_LOOK, HAIR_COLORS, type Look } from '../../utils/look';
import { PROFILES, STAFF_BASE, outfit } from '../data/people';
import { isPaper, product } from '../data/products';
import type { Pose } from '../net/session';
import { hash } from '../sim/rng';
import { BIKE, FRITKOT } from '../sim/space';
import { poseAt } from '../sim/state';
import type { Bubble, GameState } from '../sim/types';
import { boxMesh, parcelMesh } from './cartons';
import { itemMesh } from './goods';
import { C, solid } from './tools';

const SCALE = 0.36;
/** Durée d'affichage d'une bulle, en secondes de jeu. */
const BUBBLE = 3.6;
/** Place gardée autour du joueur : personne ne lui traverse la tête. */
const ROOM = 0.9;

/** Ce qu'il faut écrire au-dessus d'une tête. */
export interface Tag { id: string; x: number; y: number; z: number; name?: string; color?: string; say?: Bubble; /** Signal d'attention. */ mark?: '📖' | '❗' | '⏳' | '📦' }

type Gesture = 'repos' | 'marche' | 'porte' | 'lit' | 'tend' | 'regarde';
interface Puppet {
  key: string;
  holder: Group;
  model: Model | null;
  x: number; z: number; a: number;
  phase: number;
  /** Vitesse lissée, pour passer en douceur de l'arrêt à la marche. */
  speed: number;
  /** 0 → 1 : bras levés devant soi. */
  arms: number;
  hold: Object3D | null;
  holdKey: string;
  bought: boolean;
  lastStep: string;
  seen: number;
  size: number;
  offset: number;
  /** Pas de côté pour contourner le joueur, et le côté choisi. */
  dodge: { x: number; z: number; side: number };
}

/** Joueur sans personnage à lui : une coiffure tirée de son identifiant, pour ne pas confondre les collègues. */
const HAIRS: Look['hair'][] = ['court', 'carre', 'boucles', 'raie', 'queue', 'brosse', 'chignon', 'long'];
const plain = (id: string): Character => ({ look: { ...DEFAULT_LOOK, hair: HAIRS[hash(id) % HAIRS.length], hairColor: HAIR_COLORS[hash(`${id}#`) % 9] }, gear: {} });

const paperBag = (() => {
  let g: ReturnType<Kit['build']>['mat'];
  return () => new Mesh((g ??= new Kit().add(new BoxGeometry(0.2, 0.25, 0.11), '#e9cfa2', { p: [0, -0.13, 0] }).add(new BoxGeometry(0.13, 0.12, 0.112), C.cobalt, { p: [0, -0.15, 0] })
    .add(new BoxGeometry(0.012, 0.09, 0.012), C.kraft, { p: [-0.05, 0.03, 0] }).add(new BoxGeometry(0.012, 0.09, 0.012), C.kraft, { p: [0.05, 0.03, 0] }).add(new BoxGeometry(0.11, 0.012, 0.012), C.kraft, { p: [0, 0.07, 0] }).build().mat!), solid);
})();

/** Modèles gardés sous la main : en fabriquer un demande un petit effort, les garder tous prendrait trop de mémoire. */
const MAX_SPARE = 56;

export class People {
  readonly group = new Group();
  private readonly puppets = new Map<string, Puppet>();
  /** Modèles libres, du plus ancien au plus récent. */
  private spare: { key: string; model: Model }[] = [];
  private readonly building = new Map<string, number>();
  private frame = 0;
  private closed = false;
  private eye = { x: 0, z: -99 };

  /** Prépare une apparence à l'avance. */
  async warm(looks: number[]) {
    for (const look of looks) { const m = await this.make(`c${look}`, () => outfit(look)); if (m) this.store(`c${look}`, m); }
  }
  private async make(key: string, who: () => { color: string; character: Character | null; name?: string }): Promise<Model | null> {
    this.building.set(key, (this.building.get(key) ?? 0) + 1);
    try {
      const { color, character } = who();
      // Ici, tout le monde a un visage dessiné : pas de photo ni d'emoji qui flotte derrière la caisse.
      const model = await buildModel({ avatar: 'star', color, character: { look: { ...DEFAULT_LOOK, ...character?.look, face: 'dessin' }, gear: { ...character?.gear, effet: undefined } } as Character });
      if (this.closed) { model.dispose(); return null; }
      model.root.scale.setScalar(SCALE);
      return model;
    } catch (e) {
      console.warn('[librairie] personnage', e);
      return null;
    } finally { this.building.set(key, (this.building.get(key) ?? 1) - 1); }
  }
  /** Range un modèle pour le prochain client qui lui ressemble ; les plus anciens laissent la place. */
  private store(key: string, model: Model) {
    this.spare.push({ key, model });
    if (this.spare.length > MAX_SPARE) this.spare.shift()!.model.dispose();
  }
  private reuse(key: string): Model | undefined {
    const i = this.spare.findLastIndex((x) => x.key === key);
    return i < 0 ? undefined : this.spare.splice(i, 1)[0].model;
  }

  private puppet(id: string, key: string, who: () => { color: string; character: Character | null }, size: number, x: number, z: number, a: number): Puppet {
    let p = this.puppets.get(id);
    if (p && p.key !== key) { this.drop(id, p); p = undefined; }
    if (!p) {
      p = { key, holder: new Group(), model: null, x, z, a, phase: 0, speed: 0, arms: 0, hold: null, holdKey: '', bought: false, lastStep: '', seen: 0, size, offset: (this.puppets.size * 1.7) % 6, dodge: { x: 0, z: 0, side: 0 } };
      p.holder.scale.setScalar(size);
      this.group.add(p.holder);
      this.puppets.set(id, p);
      const free = this.reuse(key);
      if (free) this.dress(p, free);
      else void this.make(key, who).then((m) => { if (!m) return; if (this.puppets.get(id) === p && !p!.model) this.dress(p!, m); else this.store(key, m); });
    }
    p.seen = this.frame;
    return p;
  }
  private dress(p: Puppet, m: Model) { p.model = m; p.holder.add(m.root); }
  private drop(id: string, p: Puppet) {
    this.puppets.delete(id);
    this.group.remove(p.holder);
    if (p.model) { p.holder.remove(p.model.root); this.store(p.key, p.model); }
  }

  private carry(p: Puppet, key: string, make: () => Object3D | null) {
    if (p.holdKey === key) return;
    p.holdKey = key;
    if (p.hold) { p.hold.removeFromParent(); p.hold = null; }
    const o = key ? make() : null;
    if (o) { p.hold = o; p.holder.add(o); }
  }

  /** On contourne le joueur : par le côté en marchant, en reculant d'un pas à l'arrêt. Rien ne change dans la partie, c'est juste pour l'œil. */
  private avoid(p: Puppet, dt: number, x: number, z: number, a: number) {
    const o = p.dodge;
    const [dx, dz] = [x - this.eye.x, z - this.eye.z];
    const d = Math.hypot(dx, dz);
    let [ox, oz] = [0, 0];
    if (d >= ROOM) o.side = 0;
    else if (p.speed > 0.3) {
      const [sx, sz] = [Math.cos(a), -Math.sin(a)];
      const side = dx * sx + dz * sz;
      o.side ||= side < 0 ? -1 : 1;
      const push = o.side * Math.sqrt(Math.max(0, ROOM * ROOM - (d * d - side * side))) - side;
      [ox, oz] = [sx * push, sz * push];
    } else {
      const push = (ROOM - d) / Math.max(d, 0.05);
      [ox, oz] = [dx * push, dz * push];
    }
    // Vite pour s'écarter, doucement pour revenir.
    const k = Math.min(1, dt * (Math.hypot(ox, oz) > Math.hypot(o.x, o.z) ? 18 : 6));
    o.x += (ox - o.x) * k;
    o.z += (oz - o.z) * k;
    p.holder.position.set(x + o.x, 0, z + o.z);
    p.holder.visible = Math.hypot(dx + o.x, dz + o.z) > 0.42;
  }

  /** Où se trouve un personnage à l'écran. */
  at(id: string): { x: number; z: number } | undefined { return this.puppets.get(id)?.holder.position; }

  /** Pose d'un personnage : pieds, bras et tête. */
  private pose(p: Puppet, t: number, dt: number, x: number, z: number, a: number, gesture: Gesture, pitch = 0) {
    const moved = Math.hypot(x - p.x, z - p.z);
    const v = dt > 0 ? Math.min(6, moved / dt) : 0;
    p.speed += (v - p.speed) * Math.min(1, dt * 9);
    p.x = x;
    p.z = z;
    // On tourne par le plus court chemin.
    const turn = ((((a - p.a) % (Math.PI * 2)) + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
    p.a += turn * Math.min(1, dt * 10);
    this.avoid(p, dt, x, z, a);
    p.holder.rotation.y = p.a;
    const k = Math.min(1, p.speed / 1.1);
    p.phase += (p.speed * dt * 4.6) / p.size;
    const raise = gesture === 'porte' || gesture === 'lit' || gesture === 'tend' ? 1 : 0;
    p.arms += (raise - p.arms) * Math.min(1, dt * 9);
    if (!p.model) return;
    const { body, head, armR, armL, legR, legL } = p.model.bones;
    const swing = Math.sin(p.phase) * k;
    const breath = Math.sin(t * 1.9 + p.offset);
    legR.rotation.set(swing * 0.75, 0, 0);
    legL.rotation.set(-swing * 0.75, 0, 0);
    body.position.set(0, Math.abs(Math.cos(p.phase)) * 0.16 * k, 0);
    body.rotation.set(Math.min(0.2, p.speed * 0.045), 0, swing * 0.05);
    body.scale.set(1, 1 + breath * 0.008 * (1 - k), 1);
    const up = p.arms;
    const reach = gesture === 'lit' ? -1.28 : gesture === 'tend' ? -1.5 : -1.12;
    armR.rotation.set(-swing * 0.8 * (1 - up) + reach * up, 0, 0.16 * (1 - up) - (gesture === 'lit' ? 0.34 : 0.1) * up);
    armL.rotation.set(swing * 0.8 * (1 - up) + (gesture === 'tend' ? 0 : reach) * up, 0, -0.16 * (1 - up) + (gesture === 'lit' ? 0.34 : 0.1) * up);
    const look = gesture === 'regarde' ? Math.sin(t * 0.9 + p.offset) * 0.45 : Math.sin(t * 0.35 + p.offset) * 0.12 * (1 - k);
    head.rotation.set(gesture === 'lit' ? 0.34 : -pitch * 0.6, look, breath * 0.02);
    if (gesture === 'regarde') { armR.rotation.x += -0.75 - Math.sin(t * 1.3 + p.offset) * 0.55; }
  }

  /** Figurants : Fernand dans son fritkot et quelques passants sur le trottoir d'en face. */
  private extras(t: number, dt: number, crowd: number) {
    const f = this.puppet('fernand', `c${STAFF_BASE + 4}`, () => outfit(STAFF_BASE + 4), 1.02, FRITKOT.x - 0.5, FRITKOT.z - 0.05, 0);
    this.pose(f, t, dt, FRITKOT.x - 0.5 + Math.sin(t * 0.3) * 0.5, FRITKOT.z - 0.05, Math.sin(t * 0.3) > 0.3 ? 0.5 : 0, 'repos');
    for (let i = 0; i < crowd; i++) {
      const look = [9, 30, 38, 24][i];
      const way = i % 2 ? 1 : -1;
      const lap = 78;
      const x = way * ((((t * (1.05 + i * 0.13) + i * 21) % lap) + lap) % lap - lap / 2) + 4;
      this.pose(this.puppet(`passant${i}`, `c${look}`, () => outfit(look), 1, x, 20.4 + i * 0.25, (way * Math.PI) / 2), t, dt, x, 20.4 + i * 0.25, (way * Math.PI) / 2, 'marche');
    }
  }

  /** Place tout le monde pour cette image et renvoie les bulles à afficher. */
  sync(s: GameState, clock: number, t: number, dt: number, me: string, eye: { x: number; z: number }, poseOf: (pid: string) => Pose | null, crowd = 0): Tag[] {
    this.frame++;
    this.eye = eye;
    this.extras(t, dt, crowd);
    const tags: Tag[] = [];
    const bubble = (b: Bubble | null) => (b && clock - b.at < BUBBLE && clock >= b.at - 0.5 ? b : undefined);

    for (const c of Object.values(s.customers)) {
      const at = poseAt(c, clock);
      const size = PROFILES[c.type].size;
      const p = this.puppet(c.id, `c${c.look}`, () => outfit(c.look), size, at.x, at.z, at.a);
      if (c.step === 'part' && p.lastStep === 'caisse' && c.say?.k === 'content') p.bought = true;
      p.lastStep = c.step;
      let gesture: Gesture = at.walking ? 'marche' : 'repos';
      if (c.step === 'lit' && !at.walking) {
        gesture = 'lit';
        const mag = c.target ? s.furniture[c.target.f]?.s[c.target.i]?.p ?? 'hebdo' : 'hebdo';
        this.carry(p, `lit:${mag}`, () => { const g = new Group(); const o = itemMesh(mag); o.position.set(0, 0.93, 0.34); o.rotation.set(-0.55, Math.PI, 0, 'YXZ'); g.add(o); return g; });
      } else if (c.bag.length) {
        gesture = 'porte';
        this.carry(p, `sac:${c.bag.join()}`, () => armful(c.bag));
      } else if (p.bought) this.carry(p, 'achat', () => { const b = paperBag(); b.position.set(0.25, 0.6, 0.02); return b; });
      else {
        this.carry(p, '', () => null);
        if (c.step === 'caisse' && !at.walking && Object.values(s.tills).some((x) => x.c === c.id && (x.step === 'paiement' || x.card))) gesture = 'tend';
        else if (c.step === 'regarde' && !at.walking) gesture = 'regarde';
      }
      this.pose(p, t, dt, at.x, at.z, at.a, gesture);
      const say = bubble(c.say);
      const mark = c.step === 'fuit' ? '❗' as const : c.step === 'lit' && !at.walking ? '📖' as const : c.step === 'file' && c.mood < 45 ? '⏳' as const : undefined;
      if (say || mark) tags.push({ id: c.id, x: p.holder.position.x, y: 1.86 * size + 0.1, z: p.holder.position.z, ...(say ? { say } : {}), ...(mark ? { mark } : {}) });
    }

    // Le coursier attend près de son vélo tant qu'il reste une commande à livrer.
    if (s.requests.length) {
      const [x, z, a] = [BIKE.x - BIKE.w / 2 - 0.4, BIKE.z + 0.35, Math.PI * 0.42];
      const p = this.puppet('coursier', `c${STAFF_BASE + 301}`, () => outfit(STAFF_BASE + 301), 1, x, z, a);
      this.pose(p, t, dt, x, z, a + Math.sin(t * 0.23) * 0.35, 'repos');
      tags.push({ id: 'coursier', x, y: 1.96, z, mark: '📦' });
    }

    for (const e of Object.values(s.staff)) {
      const at = poseAt(e, clock);
      const p = this.puppet(e.id, `c${e.look}`, () => outfit(e.look), 1, at.x, at.z, at.a);
      const box = Object.values(s.boxes).find((b) => b.at.k === 'main' && b.at.by === e.id);
      if (box) this.carry(p, `carton:${box.p}:${box.n >= product(box.p).box}`, () => inArms(boxMesh(box.p, box.n)));
      else this.carry(p, '', () => null);
      this.pose(p, t, dt, at.x, at.z, at.a, box ? 'porte' : at.walking ? 'marche' : 'repos');
      tags.push({ id: e.id, x: p.holder.position.x, y: 1.98, z: p.holder.position.z, name: e.name.split(' ')[0], color: C.cobalt, ...(bubble(e.say) ? { say: bubble(e.say)! } : {}) });
    }

    for (const q of Object.values(s.players)) {
      if (q.id === me || !q.online) continue;
      const at = poseOf(q.id);
      if (!at) continue;
      const p = this.puppet(q.id, `j${q.id}:${q.color}:${JSON.stringify(q.character?.look ?? {})}${JSON.stringify(q.character?.gear ?? {})}`, () => ({ color: q.color, character: q.character ?? plain(q.id) }), 1, at.x, at.z, at.yaw);
      const box = q.hold?.k === 'box' ? s.boxes[q.hold.id] : null;
      const parcel = q.hold?.k === 'parcel' ? s.parcels[q.hold.id] : null;
      if (box) this.carry(p, `carton:${box.p}:${box.c ?? 1}:${isPaper(product(box.p)) ? box.n : box.n % product(box.p).box === 0}`, () => inArms(boxMesh(box.p, box.n, box.c)));
      else if (parcel) this.carry(p, `colis:${parcel.n}`, () => inArms(parcelMesh(parcel.n)));
      else this.carry(p, '', () => null);
      this.pose(p, t, dt, at.x, at.z, at.yaw, box || parcel ? 'porte' : q.till ? 'repos' : 'marche', at.pitch);
      tags.push({ id: q.id, x: p.holder.position.x, y: 1.98, z: p.holder.position.z, name: q.name, color: q.color, ...(bubble(q.say) ? { say: bubble(q.say)! } : {}) });
    }

    for (const [id, p] of this.puppets) if (p.seen !== this.frame) this.drop(id, p);
    return tags;
  }

  dispose() {
    this.closed = true;
    for (const p of this.puppets.values()) p.model?.dispose();
    for (const x of this.spare) x.model.dispose();
    this.spare = [];
    this.puppets.clear();
  }
}

/** Carton porté contre soi. */
function inArms(o: Object3D): Group {
  const g = new Group();
  o.position.set(0, 0.56, 0.44);
  g.add(o);
  return g;
}
/** Brassée d'articles : quelques exemplaires suffisent à comprendre. */
function armful(bag: string[]): Group {
  const g = new Group();
  bag.slice(0, 4).forEach((p, i) => {
    const o = itemMesh(p);
    o.position.set((i % 2 ? 0.09 : -0.09) * (bag.length > 1 ? 1 : 0), 0.62 + Math.floor(i / 2) * 0.07, 0.36 + Math.floor(i / 2) * 0.06);
    o.rotation.set(-0.35, (i % 2 ? -1 : 1) * 0.16, 0);
    g.add(o);
  });
  return g;
}
