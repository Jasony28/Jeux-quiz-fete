/** Les personnages : clients, employés et autres joueurs. Ils reprennent les modèles des avatars du quiz. */
import { BoxGeometry, CylinderGeometry, Group, Mesh, type Object3D, TorusGeometry } from 'three';
import { Kit } from '../../components/character3d/kit';
import { type Model, buildModel } from '../../components/character3d/model';
import { type Character, DEFAULT_LOOK, HAIR_COLORS, type Look } from '../../utils/look';
import { PROFILES, STAFF_BASE, outfit } from '../data/people';
import type { ProjectId } from '../data/square';
import { isPaper, product } from '../data/products';
import { FIVE_TIME, GESTURE_TIME, type SignGesture, findSign } from '../data/team';
import type { Pose } from '../net/session';
import { hash } from '../sim/rng';
import { BIKE, FRITKOT } from '../sim/space';
import { BENCHES, SPOTS, built } from '../sim/square';
import { poseAt, today } from '../sim/state';
import type { Bubble, GameState, SignState } from '../sim/types';
import { boxMesh, parcelMesh } from './cartons';
import { itemMesh } from './goods';
import { STAGE, SWINGS, swingAngle } from './square';
import { C, outdoor, solid } from './tools';

const SCALE = 0.36;
/** Durée d'affichage d'une bulle, en secondes de jeu. */
const BUBBLE = 3.6;
/** Geste d'un joueur : deux secondes, ou le temps qu'on vienne taper dans sa main. */
function waveOf(sign: SignState | null, clock: number): SignGesture | undefined {
  const def = sign && findSign(sign.id);
  const age = sign ? clock - sign.at : 0;
  return def && age < (sign.id === 'tope' ? (sign.ok ? 0.7 : FIVE_TIME) : GESTURE_TIME) ? def.gesture : undefined;
}
/** Place gardée autour du joueur : personne ne lui traverse la tête. */
const ROOM = 0.9;

/** Ce qu'il faut écrire au-dessus d'une tête. */
export interface Tag { id: string; x: number; y: number; z: number; name?: string; color?: string; say?: Bubble; /** Signal d'attention. */ mark?: '📖' | '❗' | '⏳' | '📦' }

type Gesture = 'repos' | 'marche' | 'porte' | 'lit' | 'tend' | 'regarde' | 'assis';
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
  /** Hauteur des pieds : assis, sur une estrade ou en plein saut. */
  lift: number;
  /** Dernier signe fait, et 0 → 1 : bras plus ou moins levé. */
  wave: { g: SignGesture; k: number };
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
      p = { key, holder: new Group(), model: null, x, z, a, phase: 0, speed: 0, arms: 0, hold: null, holdKey: '', bought: false, lastStep: '', seen: 0, size, offset: (this.puppets.size * 1.7) % 6, lift: 0, wave: { g: 'salut', k: 0 }, dodge: { x: 0, z: 0, side: 0 } };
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
    p.holder.position.set(x + o.x, p.lift, z + o.z);
    p.holder.visible = Math.hypot(dx + o.x, dz + o.z) > 0.42;
  }

  /** Où se trouve un personnage à l'écran. */
  at(id: string): { x: number; z: number } | undefined { return this.puppets.get(id)?.holder.position; }

  /** Pose d'un personnage : pieds, bras et tête. */
  private pose(p: Puppet, t: number, dt: number, x: number, z: number, a: number, gesture: Gesture, pitch = 0, wave?: SignGesture) {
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
    const raise = gesture === 'porte' || gesture === 'lit' || gesture === 'tend' || gesture === 'assis' ? 1 : 0;
    p.arms += (raise - p.arms) * Math.min(1, dt * 9);
    if (!p.model) return;
    const { body, head, armR, armL, legR, legL } = p.model.bones;
    const swing = Math.sin(p.phase) * k;
    const breath = Math.sin(t * 1.9 + p.offset);
    const sit = gesture === 'assis' ? 1.42 : 0;
    legR.rotation.set(swing * 0.75 - sit, 0, 0);
    legL.rotation.set(-swing * 0.75 - sit, 0, 0);
    body.position.set(0, Math.abs(Math.cos(p.phase)) * 0.16 * k, 0);
    body.rotation.set(Math.min(0.2, p.speed * 0.045), 0, swing * 0.05);
    body.scale.set(1, 1 + breath * 0.008 * (1 - k), 1);
    const up = p.arms;
    const reach = gesture === 'lit' ? -1.28 : gesture === 'tend' ? -1.5 : gesture === 'assis' ? -0.55 : -1.12;
    armR.rotation.set(-swing * 0.8 * (1 - up) + reach * up, 0, 0.16 * (1 - up) - (gesture === 'lit' ? 0.34 : 0.1) * up);
    armL.rotation.set(swing * 0.8 * (1 - up) + (gesture === 'tend' ? 0 : reach) * up, 0, -0.16 * (1 - up) + (gesture === 'lit' ? 0.34 : 0.1) * up);
    const look = gesture === 'regarde' ? Math.sin(t * 0.9 + p.offset) * 0.45 : Math.sin(t * 0.35 + p.offset) * 0.12 * (1 - k);
    head.rotation.set(gesture === 'lit' ? 0.34 : -pitch * 0.6, look, breath * 0.02);
    if (gesture === 'regarde') { armR.rotation.x += -0.75 - Math.sin(t * 1.3 + p.offset) * 0.55; }
    // Un signe : le bras se lève par-dessus le reste, sauf si les mains sont prises.
    if (wave) p.wave.g = wave;
    p.wave.k += ((wave ? 1 : 0) - p.wave.k) * Math.min(1, dt * 11);
    const w = p.wave.k * (1 - p.arms);
    if (p.wave.k < 0.01) return;
    const mix = (from: number, to: number) => from + (to - from) * w;
    const g = p.wave.g;
    const beat = Math.sin(t * 11);
    armR.rotation.x = mix(armR.rotation.x, g === 'montre' ? -1.5 : g === 'tope' ? -2.3 : -2.75);
    armR.rotation.z = mix(armR.rotation.z, g === 'montre' ? 0 : g === 'tope' ? 0.08 : 0.25 + beat * 0.32);
    if (g === 'bravo') {
      armL.rotation.x = mix(armL.rotation.x, -2.75);
      armL.rotation.z = mix(armL.rotation.z, -0.25 - beat * 0.32);
      body.position.y += Math.abs(Math.sin(t * 7)) * 0.2 * p.wave.k;
    }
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

  /** La vie de la place : chaque projet terminé amène du monde. */
  private villagers(s: GameState, t: number, dt: number) {
    const on = (id: ProjectId) => built(s, id);
    if (!on('paves')) return;
    const who = (id: string, look: number, size: number, x: number, z: number, a: number, gesture: Gesture, lift = 0) => {
      const p = this.puppet(`place-${id}`, `c${look}`, () => outfit(look), size, x, z, a);
      p.lift = lift;
      this.pose(p, t, dt, x, z, a, gesture);
      return p;
    };
    // Deux promeneurs font le tour de la fontaine.
    for (const [i, look] of [30, 24].entries()) { const [x, z, a] = stroll(t * (0.95 - i * 0.2) + i * 13, i === 1); who(`flane${i}`, look, 1, x, z, a, 'marche'); }
    if (on('bancs')) {
      // Assis, avec son journal.
      const [x, z, a] = BENCHES[1];
      const p = who('banc', 31, 1, x + Math.sin(a) * 0.1, z + Math.cos(a) * 0.1, a, 'assis', -0.28);
      this.carry(p, 'lit:minute', () => { const g = new Group(); const o = itemMesh('minute'); o.position.set(0, 0.86, 0.36); o.rotation.set(-0.7, Math.PI, 0, 'YXZ'); g.add(o); return g; });
    }
    // Les enfants ne sortent pas avant huit heures.
    if (on('jeux') && s.env.minute > 8 * 60) {
      const kid = 0.72;
      // Un enfant par balançoire : il suit la corde.
      for (const i of [0, 1]) { const a = swingAngle(i, t); who(`bascule${i}`, [15, 18][i], kid, SWINGS.x + (i - 0.5) * SWINGS.gap, SWINGS.z - Math.sin(a) * SWINGS.len, 0, 'assis', SWINGS.y - Math.cos(a) * SWINGS.len - 0.42 * kid); }
      who('saute', 20, kid, SPOTS.jeux.x - 0.2, SPOTS.jeux.z - 1.9, -1.9 + Math.sin(t * 0.4) * 0.5, 'repos', Math.max(0, Math.sin(t * 5)) * 0.22);
    }
    const { wd } = today(s);
    if (on('kiosque') && (wd === 0 || wd === 6) && s.env.minute > 13 * 60 && s.env.minute < 19 * 60) {
      for (const [i, look] of [50, 65, 3].entries()) {
        const a = Math.PI + (i - 1) * 0.5;
        const p = who(`fanfare${i}`, look, 1, SPOTS.kiosque.x + (1 - i) * 0.85, SPOTS.kiosque.z - 0.35 + Math.abs(i - 1) * 0.35, a + Math.sin(t * 2.2 + i) * 0.12, 'porte', STAGE + Math.abs(Math.sin(t * 2.6 + i)) * 0.03);
        this.carry(p, `cuivre${i}`, () => instrument(i));
      }
    }
  }

  /** Place tout le monde pour cette image et renvoie les bulles à afficher. */
  sync(s: GameState, clock: number, t: number, dt: number, me: string, eye: { x: number; z: number }, poseOf: (pid: string) => Pose | null, crowd = 0): Tag[] {
    this.frame++;
    this.eye = eye;
    this.extras(t, dt, crowd);
    if (crowd) this.villagers(s, t, dt);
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
      this.pose(p, t, dt, at.x, at.z, at.yaw, box || parcel ? 'porte' : q.till ? 'repos' : 'marche', at.pitch, waveOf(q.sign, clock));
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

/** Promenade en boucle autour de la fontaine, en évitant bancs et kiosque. */
const LOOP: [number, number][] = [[9.5, 22.4], [6.3, 23], [6, 25.3], [6, 29.8], [7.2, 32.2], [9.2, 32.2], [10.4, 29.8], [10.4, 25.2], [10.3, 22.9]];
const LEGS = LOOP.map(([x, z], i) => { const [x1, z1] = LOOP[(i + 1) % LOOP.length]; return { x, z, dx: x1 - x, dz: z1 - z, len: Math.hypot(x1 - x, z1 - z) }; });
const LAP = LEGS.reduce((n, l) => n + l.len, 0);
function stroll(d: number, back: boolean): [x: number, z: number, a: number] {
  let left = (((back ? -d : d) % LAP) + LAP) % LAP;
  for (const l of LEGS) {
    if (left <= l.len) { const k = left / l.len; return [l.x + l.dx * k, l.z + l.dz * k, Math.atan2(l.dx, l.dz) + (back ? Math.PI : 0)]; }
    left -= l.len;
  }
  return [LOOP[0][0], LOOP[0][1], 0];
}
/** Trompette, tambour ou tuba. */
function instrument(i: number): Group {
  const k = new Kit();
  const brass = '#f2c14e';
  if (i === 1) k.add(new CylinderGeometry(0.2, 0.2, 0.2, 20), C.tomate, { p: [0, 0.6, 0.38], r: [0.3, 0, 0] }).add(new CylinderGeometry(0.205, 0.205, 0.03, 20), C.papier, { p: [0, 0.69, 0.41], r: [0.3, 0, 0] }).add(new CylinderGeometry(0.205, 0.205, 0.03, 20), C.papier, { p: [0, 0.51, 0.35], r: [0.3, 0, 0] });
  else if (i === 0) k.add(new CylinderGeometry(0.018, 0.018, 0.42, 8).rotateX(Math.PI / 2), brass, { p: [0, 0.98, 0.5] }).add(new CylinderGeometry(0.1, 0.02, 0.16, 16).rotateX(Math.PI / 2), brass, { p: [0, 0.98, 0.78] }).add(new BoxGeometry(0.05, 0.11, 0.12), '#e0ab35', { p: [0, 0.95, 0.46] });
  else k.add(new TorusGeometry(0.17, 0.05, 8, 20), brass, { p: [0, 0.78, 0.36] }).add(new CylinderGeometry(0.24, 0.05, 0.4, 18), brass, { p: [0.17, 1.12, 0.36] });
  const g = new Group();
  g.add(new Mesh(k.build().mat, outdoor));
  return g;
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
