/** Le joueur aux commandes : clavier, souris, marche, actions et boucle d'images. React n'affiche que `ui`. */
import { PROFILES } from '../data/people';
import { type FurnitureId, TOYS, furnitureDef } from '../data/furniture';
import { isPaper, product } from '../data/products';
import { JOB_HANDS, JOB_LEGS, MARK_TIME, SIGNS, findSign } from '../data/team';
import { rememberRoom, saveGame } from '../net/saves';
import type { Session } from '../net/session';
import { startTicker } from '../net/ticker';
import { type Action, type Choice, choiceFor } from '../sim/actions';
import { backToWall, snapPlace } from '../sim/build';
import { dropError, placementError, resale } from '../sim/commands';
import { reachNote } from '../sim/reach';
import { shortEuros } from '../sim/money';
import { type Friend, type Ray, type Target, floorPoint, pick, pickFurniture, pointAt, sameTarget } from '../sim/pick';
import { BOX, DEPTH, type Rect, SIDEWALK, collide, footprint, rect, shopWidth, streetBlocks, tillSpots, wallsOf } from '../sim/space';
import { skill } from '../sim/skills';
import { SPOTS, built, squareBlocks } from '../sim/square';
import { heldBox, today } from '../sim/state';
import { jobOf, signFor } from '../sim/team';
import type { Command, GameEvent, Quarter, Result } from '../sim/types';
import type { Quality } from '../view/ink';
import { type Eye, type Ghost, World } from '../view/world';
import { Bubbles } from './bubbles';
import { guideSpot } from './guide';
import { type Mark, Marks } from './marks';
import { getPrefs, onPrefs, setPrefs } from './prefs';
import type { Toy } from './noises';
import { Sounds } from './sounds';

export type Panel = 'tablette' | 'prix' | 'pause' | 'chat' | null;
export type Tab = 'accueil' | 'competences' | 'quartier' | 'place' | 'trophees' | 'commander' | 'matin' | 'prix' | 'meubles' | 'licences' | 'equipe' | 'magasin' | 'comptes' | 'avis' | 'coop';
export interface Placing { t: FurnitureId; r: Quarter; /** Meuble déplacé. */ from?: string }
export interface Ui {
  panel: Panel;
  tab: Tab;
  /** Produit dont on change le prix. */
  price: string | null;
  /** Meuble à poser, ou « choisir » : on vise celui à déplacer. */
  build: Placing | 'choisir' | null;
  buildWhy: string | null;
  /** Remarque sur la distance à la caisse, pendant qu'on place un meuble. */
  buildNote: { ok: boolean; text: string } | null;
  /** Meuble visé en mode aménagement. */
  aim: string | null;
  choice: Choice | null;
  /** La souris doit être reprise par un clic. */
  needClick: boolean;
  /** Souris libre : on tourne en glissant. */
  free: boolean;
  /** Dernier refus, affiché un instant ; `n` négatif : simple message. */
  refusal: { t: string; n: number } | null;
  /** Comptoir que je tiens. */
  till: string | null;
  /** Roue des signes : signe visé, −1 au centre ; `null` quand elle est fermée. */
  wheel: number | null;
}

const RADIUS = 0.25;
const EYE = 1.62;
const WALK = 3.2;
const RUN = 5;
const FRIES_BOOST = 1.35;
/** Secondes avant que l'action se répète, puis entre deux répétitions. */
const HOLD_DELAY = 0.26;
const HOLD_EVERY = 0.135;
const HOLD_FAST = 0.075;
const SAVE_EVERY = 20;
const QUALITIES: Quality[] = ['haute', 'moyenne', 'basse'];
const typing = (e: Event) => e.target instanceof HTMLElement && (e.target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName)) && (e.target as HTMLInputElement).type !== 'range';

export class Play {
  readonly session: Session;
  readonly world: World;
  readonly sounds = new Sounds();
  ui: Ui = { panel: null, tab: 'accueil', price: null, build: null, buildWhy: null, buildNote: null, aim: null, choice: null, needClick: false, free: false, refusal: null, till: null, wheel: null };
  ready = false;
  /** Panier de la tablette, gardé quand on la referme. */
  cart: Record<string, number> = {};
  keepCart(cart: Record<string, number>) { this.cart = cart; }

  private readonly canvas: HTMLCanvasElement;
  private readonly bubbles: Bubbles;
  private readonly marks: Marks;
  private readonly listeners = new Set<() => void>();
  private readonly stops: (() => void)[] = [];
  private readonly saveAs: boolean;
  private raf = 0;
  private last = 0;
  private time = 0;

  private readonly keys = new Set<string>();
  private readonly eye: Eye = { x: 0, y: EYE, z: 0, yaw: 0, pitch: 0 };
  private vx = 0;
  private vz = 0;
  private bob = 0;
  private stride = 0;
  private size = { w: 1, h: 1 };

  private target: Target | null = null;
  private targetOk = true;
  private seenVersion = -1;
  private blocks: Rect[] = [];
  private ghost: Ghost | null = null;
  private ghostKey = '';

  /** Bouton maintenu : action principale ou secondaire. */
  private held: 'main' | 'alt' | null = null;
  private heldFor = 0;
  private nextRepeat = 0;
  private repeats = 0;
  private sure: { text: string; until: number } | null = null;

  private locked = false;
  private lockFails = 0;
  private lockRetry = 0;
  private releasing = false;
  private escAt = -1e9;
  private dragging: { x: number; y: number; moved: number } | null = null;

  private till: string | null = null;
  private tillSince = 0;
  private phase = '';
  private savedAt = 0;
  private frames: number[] = [];
  private settle = 0;
  private heardSay = new Map<string, number>();

  constructor(canvas: HTMLCanvasElement, layer: HTMLElement, session: Session, guestSave: boolean) {
    this.canvas = canvas;
    this.session = session;
    this.saveAs = guestSave;
    const q = getPrefs().quality;
    this.world = new World(canvas, session, q === 'auto' ? 'haute' : q);
    this.bubbles = new Bubbles(layer);
    this.marks = new Marks(layer);
    // On arrive par la rue, face à sa vitrine.
    const k = session.others.length;
    Object.assign(this.eye, { x: Math.min(shopWidth(session.state.eco.size) - 1, 3.6 + k * 0.9), z: SIDEWALK.z1 - 0.45, yaw: Math.PI, pitch: -0.2 });
  }

  async start() {
    this.listen();
    this.resize();
    await this.world.load();
    if (this.stopped) return;
    this.ready = true;
    this.phase = this.session.state.env.phase;
    this.last = performance.now();
    this.savedAt = this.time;
    this.settle = 2.5;
    this.raf = requestAnimationFrame(this.loop);
    // Onglet en arrière-plan : la partie en ligne continue pour les autres.
    this.stops.push(startTicker(100, () => { if (document.hidden && this.session.online) this.session.step(); }));
    this.syncLock();
    this.notify();
  }
  private stopped = false;

  /* ---- État pour React ---------------------------------------------------- */

  subscribe = (cb: () => void) => { this.listeners.add(cb); return () => { this.listeners.delete(cb); }; };
  getUi = () => this.ui;
  private notify() { for (const l of this.listeners) l(); }
  private set(patch: Partial<Ui>) {
    this.ui = { ...this.ui, ...patch };
    this.notify();
  }

  refuse(why: string) {
    this.sounds.play('erreur');
    this.show(why, 1);
  }
  /** Petit message neutre, au même endroit que les refus. */
  private say(text: string) { this.show(text, -1); }
  private show(t: string, sign: 1 | -1) {
    this.set({ refusal: { t, n: sign * ++this.shown } });
    this.hideAt = this.time + 2.6;
  }
  private shown = 0;
  private hideAt = 0;
  /** Envoie une action ; en cas de refus, dit pourquoi. */
  send(cmd: Command, quiet = false): Result {
    const r = this.session.send(cmd);
    if (!r.ok && !quiet) this.refuse(r.why);
    else if (r.ok && this.ui.refusal) this.set({ refusal: null });
    return r;
  }

  open(panel: Panel, extra: Partial<Ui> = {}) {
    this.stopHold();
    this.keys.clear();
    if (panel && panel !== this.ui.panel) this.sounds.play('ouvrir');
    // Après une pause, on retente de capturer la souris même si c'était refusé.
    this.set({ panel, ...extra, ...(panel ? { build: null, buildWhy: null, buildNote: null, aim: null } : {}), ...(panel === 'pause' ? { free: false } : {}) });
    if (this.session.role === 'solo') this.session.paused = panel === 'pause';
    this.syncLock();
  }
  close() {
    if (this.ui.panel) this.sounds.play('fermer');
    this.open(null, { price: null });
  }
  /** Depuis la tablette : on pose un meuble acheté. */
  place(t: FurnitureId) {
    const at = floorPoint(this.ray());
    this.ui = { ...this.ui, panel: null };
    this.set({ build: { t, r: backToWall(this.session.state, at.x, at.z) }, buildWhy: null, buildNote: null, aim: null });
    this.ghostKey = '';
    this.syncLock();
  }
  rearrange() {
    this.ui = { ...this.ui, panel: null };
    this.set({ build: 'choisir', buildWhy: null, buildNote: null, aim: null });
    this.syncLock();
  }
  private endBuild(back = false) {
    this.ghost = null;
    this.ghostKey = '';
    this.sure = null;
    this.set({ build: back ? 'choisir' : null, buildWhy: null, buildNote: null, aim: null });
  }

  /** Le joueur peut-il marcher et agir ? */
  private get free() { return !this.ui.panel && !this.till && this.session.state.env.phase !== 'bilan'; }
  private get active() { return this.ready && this.free && (this.locked || this.ui.free) && !this.ui.needClick; }

  /* ---- Souris ------------------------------------------------------------- */

  /** Capture ou rend la souris selon ce qui est affiché. */
  private syncLock() {
    if (!this.ready || this.stopped) return;
    const want = this.free && !this.ui.free;
    if (want && !this.locked) this.capture();
    else if (!want) {
      this.lockRetry = 0;
      if (this.ui.needClick) this.set({ needClick: false });
      if (this.locked) { this.releasing = true; document.exitPointerLock(); }
    }
  }
  private capture(byClick = false) {
    if (byClick) this.clickAt = performance.now();
    else if (!document.hasFocus()) { this.set({ needClick: true }); return; }
    try {
      const wait = this.canvas.requestPointerLock() as unknown;
      if (wait instanceof Promise) wait.catch((e: unknown) => this.lockRefused(String(e)));
    } catch (e) { this.lockRefused(String(e)); }
  }
  /**
   * Le navigateur refuse juste après Échap, ou sans clic : on réessaie un peu, puis on demande un clic.
   * Page intégrée sans ce droit, ou clic refusé sans raison : on joue en glissant la souris.
   */
  private lockRefused(why = '') {
    if (this.locked || !this.free || this.ui.free || this.stopped) return;
    const now = performance.now();
    const banned = /sandbox|permission/i.test(why) || (now - this.clickAt < 400 && now - this.escAt > 2500);
    if (banned) { this.lockRetry = 0; this.set({ free: true, needClick: false }); return; }
    this.lockFails++;
    if (!this.ui.needClick && this.lockFails % 4) this.lockRetry = this.time + 0.35;
    else this.set({ needClick: true });
  }
  private clickAt = -1e4;

  private listen() {
    const on = <K extends keyof WindowEventMap>(target: Window | Document | HTMLElement, type: K | string, fn: (e: never) => void, opts?: AddEventListenerOptions) => {
      target.addEventListener(type, fn as EventListener, opts);
      this.stops.push(() => target.removeEventListener(type, fn as EventListener, opts));
    };
    on(window, 'keydown', this.keyDown);
    on(window, 'keyup', (e: KeyboardEvent) => { this.keys.delete(e.code); if (e.code === 'KeyV') this.closeWheel(true); if ((e.code === 'KeyE' && this.held === 'main') || (e.code === 'KeyF' && this.held === 'alt')) this.stopHold(); });
    on(window, 'blur', () => { this.keys.clear(); this.closeWheel(false); this.stopHold(); this.dragging = null; });
    on(window, 'resize', () => this.resize());
    on(document, 'pointerlockchange', () => this.lockChanged());
    on(document, 'pointerlockerror', () => this.lockRefused());
    on(document, 'mousemove', this.mouseMove);
    on(this.canvas, 'mousedown', this.mouseDown);
    on(window, 'mouseup', this.mouseUp);
    on(this.canvas, 'contextmenu', (e: Event) => e.preventDefault());
    on(this.canvas, 'wheel', (e: WheelEvent) => { if (this.ui.build && this.ui.build !== 'choisir') { e.preventDefault(); this.rotate(e.deltaY > 0 ? 1 : -1); } }, { passive: false });
    on(document, 'visibilitychange', () => {
      this.sounds.mute(document.hidden || this.session.paused);
      if (!document.hidden) { this.last = performance.now(); this.settle = 1.5; return; }
      this.save();
      if (this.session.role === 'solo' && this.ready && this.free) this.open('pause');
    });
    on(window, 'pagehide', () => this.save());
    this.stops.push(onPrefs(() => this.applyPrefs()));
    this.stops.push(this.session.onEvent(this.onEvent));
    this.applyPrefs();
  }
  private applyPrefs() {
    const p = getPrefs();
    this.sounds.setLevels(p);
    if (p.quality !== 'auto' && p.quality !== this.world.quality) { this.world.setQuality(p.quality); this.settle = 1.5; }
    else if (p.quality === 'auto' && this.wasFixed) { this.world.setQuality('haute'); this.settle = 2; }
    this.wasFixed = p.quality !== 'auto';
  }
  private wasFixed = false;

  private lockChanged() {
    this.locked = document.pointerLockElement === this.canvas;
    if (this.locked) {
      this.lockFails = 0;
      this.lockRetry = 0;
      if (this.ui.needClick) this.set({ needClick: false });
      // Un écran s'est ouvert pendant que le navigateur capturait la souris.
      if (!this.free) { this.releasing = true; document.exitPointerLock(); }
      return;
    }
    const asked = this.releasing;
    this.releasing = false;
    if (!asked && this.ready && this.free) { this.escAt = performance.now(); if (this.ui.build) this.endBuild(); this.open('pause'); }
  }

  private mouseMove = (e: MouseEvent) => {
    if (this.ui.wheel !== null) { this.turnWheel(e); return; }
    if (this.till && !this.ui.panel) {
      const at = this.pointer(e);
      this.canvas.style.cursor = this.world.counterAt(...at) !== null ? 'pointer' : 'default';
      return;
    }
    let [dx, dy] = [e.movementX, e.movementY];
    if (this.ui.free && this.free) {
      this.at = this.pointer(e);
      this.canvas.style.cursor = this.dragging ? 'grabbing' : this.ui.choice?.main ? 'pointer' : 'grab';
      if (!this.dragging) return;
      [dx, dy] = [(e.clientX - this.dragging.x) * 1.6, (e.clientY - this.dragging.y) * 1.6];
      this.dragging.moved += Math.abs(dx) + Math.abs(dy);
      this.dragging.x = e.clientX;
      this.dragging.y = e.clientY;
    } else if (!this.locked || !this.free) return;
    // Certains navigateurs envoient parfois un énorme saut : on l'ignore.
    if (Math.abs(dx) > 320 || Math.abs(dy) > 320) return;
    const k = 0.0021 * getPrefs().sens;
    this.eye.yaw -= dx * k;
    this.eye.pitch = Math.max(-1.45, Math.min(1.45, this.eye.pitch - dy * k));
  };
  private pointer(e: MouseEvent): [number, number] {
    const r = this.canvas.getBoundingClientRect();
    return [((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2];
  }

  private mouseDown = (e: MouseEvent) => {
    this.sounds.unlock();
    if (!this.ready || this.ui.panel) return;
    if (this.ui.wheel !== null) { this.closeWheel(e.button === 0); return; }
    if (this.till) {
      if (e.button === 0) { const i = this.world.counterAt(...this.pointer(e)); if (i !== null) this.send({ k: 'scan', i }); }
      return;
    }
    if (!this.free) return;
    if (this.ui.free) { this.dragging = { x: e.clientX, y: e.clientY, moved: 0 }; if (e.button === 2) this.press('alt'); return; }
    if (!this.locked) { this.capture(true); return; }
    this.press(e.button === 2 ? 'alt' : 'main', e.button === 1);
  };
  private mouseUp = (e: MouseEvent) => {
    if (this.dragging) {
      const click = this.dragging.moved < 8;
      this.dragging = null;
      if (click && e.button === 0 && this.active) { this.press('main'); this.stopHold(); }
    }
    this.stopHold();
  };

  /* ---- Clavier ------------------------------------------------------------ */

  private keyDown = (e: KeyboardEvent) => {
    this.sounds.unlock();
    if (!this.ready || e.ctrlKey || e.metaKey || e.altKey) return;
    const { ui } = this;
    const digit = /^(?:Digit|Numpad)([1-8])$/.exec(e.code);
    if (ui.wheel !== null && digit) { this.set({ wheel: Number(digit[1]) - 1 }); this.closeWheel(true); return; }
    if (e.code === 'Escape') {
      // Échap a déjà rendu la souris : certains navigateurs envoient quand même la touche ensuite.
      if (e.repeat || performance.now() - this.escAt < 250) return;
      if (ui.panel) this.close();
      else if (this.till) this.leaveTill();
      else if (ui.build) this.endBuild();
      else if (this.free) this.open('pause');
      return;
    }
    if (typing(e)) return;
    // La lettre, pas la place de la touche : M n'est pas au même endroit sur un clavier belge.
    if (e.key.toLowerCase() === 'm' && !e.repeat) { const mute = !getPrefs().mute; setPrefs({ mute }); this.say(mute ? 'Son coupé. Appuie sur M pour le remettre.' : 'Son remis.'); return; }
    if (e.code === 'Tab') {
      e.preventDefault();
      if (e.repeat || this.session.state.env.phase === 'bilan') return;
      if (ui.panel === 'tablette') this.close();
      else if (!ui.panel || ui.panel === 'prix') { if (this.till) this.leaveTill(); this.open('tablette'); }
      return;
    }
    if (ui.panel) { if (!e.repeat && ((e.code === 'KeyP' && ui.panel === 'pause') || (e.code === 'KeyC' && ui.panel === 'tablette' && ui.tab === 'competences'))) this.close(); return; }
    if (this.session.state.env.phase === 'bilan') return;
    if (e.code === 'Space') e.preventDefault();
    if (this.till) {
      if (e.repeat) return;
      if (e.code === 'Space') { const t = this.session.state.tills[this.till]; if (t?.step === 'scan') this.send({ k: 'scan', i: t.items.findIndex((x) => !x.s) }); }
      else if (e.code === 'KeyE' || (this.time - this.tillSince > 0.5 && ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code))) this.leaveTill();
      else if (e.code === 'KeyT' && this.session.online) { e.preventDefault(); this.open('chat'); }
      else if (e.code === 'KeyV') this.openWheel();
      return;
    }
    this.keys.add(e.code);
    if (e.repeat) return;
    switch (e.code) {
      case 'KeyE': this.press('main'); break;
      case 'KeyF': this.press('alt'); break;
      case 'KeyG': this.drop(); break;
      case 'KeyR': this.rotate(1); break;
      case 'KeyX': this.sellAimed(); break;
      case 'KeyB': if (ui.build) this.endBuild(); else this.rearrange(); break;
      case 'KeyP': this.open('pause'); break;
      case 'KeyC': this.open('tablette', { tab: 'competences' }); break;
      case 'KeyN': this.nextTune(); break;
      case 'KeyT': if (this.session.online) { e.preventDefault(); this.open('chat'); } break;
      case 'KeyV': this.openWheel(); break;
      case 'KeyK': if (this.session.online) this.open('tablette', { tab: 'coop' }); break;
    }
  };

  /* ---- Signes à l'équipe --------------------------------------------------- */

  /** V à peine pressé : le bon signe se devine selon ce qu'on vise. V gardé : la roue. */
  private openWheel() {
    if (this.ui.wheel !== null || this.ui.build) return;
    if (!this.session.others.length) { this.say(this.session.online ? 'Personne à qui faire signe pour l’instant.' : 'Les signes servent à plusieurs. Invite un ami depuis la tablette.'); return; }
    this.stopHold();
    this.wheelAt = [0, 0];
    this.wheelSince = this.time;
    const { x, z } = this.eye;
    this.aimed = this.till ? { t: null, x, y: 2.1, z } : pointAt(this.session.state, this.ray(), this.session.clock(), this.friends());
    this.set({ wheel: -1 });
  }
  private turnWheel(e: MouseEvent) {
    if (this.locked) {
      const [x, y] = [this.wheelAt[0] + e.movementX, this.wheelAt[1] + e.movementY];
      const k = Math.min(1, 110 / (Math.hypot(x, y) || 1));
      this.wheelAt = [x * k, y * k];
    } else {
      const r = this.canvas.getBoundingClientRect();
      this.wheelAt = [e.clientX - r.left - r.width / 2, e.clientY - r.top - r.height / 2];
    }
    const [x, y] = this.wheelAt;
    const slice = (Math.PI * 2) / SIGNS.length;
    const wheel = Math.hypot(x, y) < 34 ? -1 : (Math.round(Math.atan2(x, -y) / slice) + SIGNS.length) % SIGNS.length;
    if (wheel !== this.ui.wheel) this.set({ wheel });
  }
  private closeWheel(send: boolean) {
    const { wheel } = this.ui;
    if (wheel === null) return;
    this.set({ wheel: null });
    const tap = this.time - this.wheelSince < 0.3;
    if (!send || (wheel < 0 && !tap) || this.time < this.nextSign || !this.aimed) return;
    this.nextSign = this.time + 0.7;
    const cmd = signFor(this.session.state, this.aimed, wheel < 0 ? (this.till ? 'aide' : null) : SIGNS[wheel].id, this.eye);
    if (this.send(cmd).ok) { const mine = this.session.player?.sign; this.say(`${findSign(cmd.id)!.icon} ${mine?.t ?? ''}`); }
  }
  private wheelAt: [number, number] = [0, 0];
  private wheelSince = 0;
  private nextSign = 0;
  private aimed: ReturnType<typeof pointAt> | null = null;

  /** Les autres joueurs, là où on les voit. */
  private friends(): Friend[] {
    const { session } = this;
    return session.others.flatMap((id) => { const p = session.poseOf(id); return p ? [{ id, x: p.x, z: p.z }] : []; });
  }
  /** Repères encore visibles : ce que l'équipe montre, et les mains qui viennent de se taper. */
  private pings(clock: number): Mark[] {
    const { session } = this;
    // Le soir, l'horloge s'arrête : les repères aussi.
    if (session.state.env.phase === 'bilan') return [];
    const at = new Map(this.friends().map((f) => [f.id, f]));
    return Object.values(session.state.players).flatMap((p): Mark[] => {
      const { sign } = p;
      if (!sign) return [];
      const age = clock - sign.at;
      const spot = p.id === session.me ? this.eye : at.get(p.id);
      if (sign.ok && sign.to && age < 1.3 && p.id < sign.to) {
        const other = sign.to === session.me ? this.eye : at.get(sign.to);
        return spot && other ? [{ id: `tope-${p.id}`, x: (spot.x + other.x) / 2, y: 1.75, z: (spot.z + other.z) / 2, icon: '🙌', name: '', color: p.color, left: 1.3 - age, pop: true }] : [];
      }
      if (sign.x === undefined || age > MARK_TIME) return [];
      // « Un coup de main ! » : le repère suit celui qui appelle.
      const call = sign.id === 'aide';
      if (call && p.id === session.me) return [];
      return [{ id: p.id, x: call && spot ? spot.x : sign.x, y: sign.y!, z: call && spot ? spot.z : sign.z!, icon: findSign(sign.id)!.icon, name: p.name, color: p.color, left: MARK_TIME - age }];
    });
  }

  leaveTill() {
    this.send({ k: 'leaveTill' }, true);
    this.checkTill();
  }

  /* ---- Actions ------------------------------------------------------------ */

  private press(which: 'main' | 'alt', ignore = false) {
    if (ignore || !this.active) return;
    if (this.ui.build) { if (which === 'main') this.confirmBuild(); else this.endBuild(this.ui.build !== 'choisir' && !!this.ui.build.from); return; }
    this.held = which;
    this.heldFor = 0;
    this.repeats = 0;
    this.nextRepeat = HOLD_DELAY;
    this.act(which, true);
  }
  private stopHold() { this.held = null; }
  private repeat(dt: number) {
    if (!this.held) return;
    if (!this.active) { this.stopHold(); return; }
    this.heldFor += dt;
    if (this.heldFor < this.nextRepeat) return;
    this.repeats++;
    const { state, me } = this.session;
    this.nextRepeat = this.heldFor + (this.repeats > 7 ? HOLD_FAST : HOLD_EVERY) / (1 + skill(state, 'mains') + (jobOf(state, me) === 'rayon' ? JOB_HANDS : 0));
    if (this.ui.choice?.[this.held]?.hold) this.act(this.held, false);
  }

  private act(which: 'main' | 'alt', first: boolean) {
    const { choice } = this.ui;
    const a: Action | null | undefined = choice?.[which];
    if (!a) { if (first && which === 'main' && choice?.why) this.refuse(choice.why); return; }
    if (a.open === 'prix' && this.target?.k === 'slot') {
      const p = this.session.state.furniture[this.target.f]?.s[this.target.i]?.p;
      if (p) this.open('prix', { price: p });
      return;
    }
    if (a.open === 'chat') { this.sounds.play('ronron'); this.say('Ronronronron…'); return; }
    if (a.open === 'deco') { this.toy(); return; }
    if (a.open === 'commandes') { this.open('tablette', { tab: 'quartier' }); return; }
    if (!a.cmd) return;
    if (a.sure && !(this.sure?.text === a.sure && this.time < this.sure.until)) {
      this.sure = { text: a.sure, until: this.time + 4 };
      this.say(a.sure);
      return;
    }
    this.sure = null;
    this.run(a.cmd, first);
  }
  /** Objet qui ne sert à rien, et c'est très bien comme ça. */
  private toy() {
    const t = this.target?.k === 'deco' ? this.session.state.furniture[this.target.f]?.t : undefined;
    const toy = t && TOYS[t];
    if (!toy) return;
    if (t === 'jukebox') { this.nextTune(); return; }
    this.sounds.play(t as Toy);
    this.say(toy.replies[this.toyed++ % toy.replies.length]);
  }
  private toyed = Math.floor(Math.random() * 3);
  private nextTune() { this.say(getPrefs().music > 0 ? `🎵 ${this.sounds.skipTune()}` : 'La radio est coupée dans les réglages.'); }

  private run(cmd: Command, first: boolean) {
    const s = this.session.state;
    const slot = cmd.k === 'put' || cmd.k === 'get' ? s.furniture[cmd.f]?.s[cmd.i] : null;
    const n = slot?.n ?? 0;
    const p = cmd.k === 'put' ? heldBox(s, this.session.me)?.p : slot?.p;
    const r = this.send(cmd, !first);
    if (!r.ok) { this.stopHold(); return; }
    if (p && (cmd.k === 'put' || cmd.k === 'get')) {
      const f = this.session.state.furniture[cmd.f];
      if (f) this.world.toss(p, f, cmd.i, cmd.k === 'put' ? n : n - 1, cmd.k === 'get');
    }
    this.refresh(true);
  }

  /** Pose le carton devant soi, là où il y a de la place. */
  private drop() {
    if (!this.active || this.ui.build) return;
    const s = this.session.state;
    if (s.players[this.session.me]?.hold?.k === 'parcel') { this.send({ k: 'parcelBack' }); return; }
    if (!heldBox(s, this.session.me)) return;
    let r: Result = { ok: false, why: 'Pas de place ici.' };
    for (const turn of [0, 0.5, -0.5, 1, -1])
      for (const d of [0.85, 1.15, 0.65, 1.5]) {
        const a = this.eye.yaw + turn;
        r = this.session.send({ k: 'drop', x: this.eye.x + Math.sin(a) * d, z: this.eye.z + Math.cos(a) * d, r: Math.round(this.eye.yaw * 100) / 100 });
        if (r.ok) return;
      }
    if (!r.ok) this.refuse(r.why);
  }

  /* ---- Aménagement -------------------------------------------------------- */

  private rotate(way: 1 | -1) {
    const b = this.ui.build;
    if (!b || b === 'choisir' || !this.active) return;
    this.sounds.play('choix');
    this.ghostKey = '';
    this.set({ build: { ...b, r: ((b.r + way + 4) % 4) as Quarter } });
  }
  private confirmBuild() {
    const b = this.ui.build;
    const s = this.session.state;
    if (b === 'choisir') {
      const f = this.ui.aim ? s.furniture[this.ui.aim] : null;
      if (!f) return;
      const t = s.tills[f.id];
      if (t && (t.c || t.by || t.queue.length)) { this.refuse('La caisse est occupée.'); return; }
      this.sounds.play('prend');
      this.ghostKey = '';
      this.set({ build: { t: f.t, r: f.r, from: f.id }, aim: null });
      return;
    }
    if (!b || !this.ghost) return;
    const { x, z, r } = this.ghost;
    const done = this.send(b.from ? { k: 'move', f: b.from, x, z, r } : { k: 'build', t: b.t, x, z, r });
    if (done.ok) this.endBuild(!!b.from);
  }
  private sellAimed() {
    const { build, aim } = this.ui;
    const id = build === 'choisir' ? aim : build?.from;
    const f = id ? this.session.state.furniture[id] : null;
    if (!build || !f) return;
    const text = `Revendre pour ${shortEuros(resale(furnitureDef(f.t)))} ? Appuie encore sur X.`;
    if (!(this.sure?.text === text && this.time < this.sure.until)) { this.sure = { text, until: this.time + 4 }; this.say(text); return; }
    this.sure = null;
    if (this.send({ k: 'sell', f: f.id }).ok) this.endBuild(true);
  }
  private updateBuild() {
    const { build } = this.ui;
    const s = this.session.state;
    if (!build) { this.ghost = null; return; }
    if (build === 'choisir') {
      this.ghost = null;
      const aim = pickFurniture(s, this.ray());
      if (aim !== this.ui.aim) this.set({ aim });
      return;
    }
    if (build.from && !s.furniture[build.from]) { this.endBuild(true); return; }
    const at = floorPoint(this.ray());
    const spot = snapPlace(s, build.t, at.x, at.z, build.r, build.from);
    const key = `${build.t}:${spot.x},${spot.z},${build.r}:${Math.floor(this.time * 3)}`;
    if (key === this.ghostKey) return;
    this.ghostKey = key;
    const why = placementError(s, build.t, spot.x, spot.z, build.r, build.from);
    const note = why ? null : reachNote(s, build.t, spot.x, spot.z, build.from);
    this.ghost = { t: build.t, ...spot, r: build.r, ok: !why, ...(note && !note.ok ? { warn: true } : {}), ...(build.from ? { hide: build.from } : {}) };
    if (why !== this.ui.buildWhy || note?.text !== this.ui.buildNote?.text) this.set({ buildWhy: why, buildNote: note });
  }

  /* ---- Ce qu'on regarde --------------------------------------------------- */

  private ray(): Ray {
    const { x, y, z, yaw, pitch } = this.eye;
    const [fx, fy, fz] = [Math.cos(pitch) * Math.sin(yaw), Math.sin(pitch), Math.cos(pitch) * Math.cos(yaw)];
    if (!this.ui.free) return { ox: x, oy: y, oz: z, dx: fx, dy: fy, dz: fz };
    // Souris visible : on vise là où elle se trouve, pas le centre de l'écran.
    const { fov, aspect } = this.world.camera;
    const up = Math.tan((fov * Math.PI) / 360) * this.at[1];
    const side = Math.tan((fov * Math.PI) / 360) * aspect * this.at[0];
    const [rx, rz] = [-Math.cos(yaw), Math.sin(yaw)];
    const d = [fx + rx * side - rz * fy * up, fy + (rz * fx - rx * fz) * up, fz + rz * side + rx * fy * up];
    const len = Math.hypot(...d);
    return { ox: x, oy: y, oz: z, dx: d[0] / len, dy: d[1] / len, dz: d[2] / len };
  }
  /** Souris dans la fenêtre, de −1 à 1 (mode sans capture). */
  private at: [number, number] = [0, 0];
  private refresh(force = false) {
    const { session } = this;
    const s = session.state;
    const hold = s.players[session.me]?.hold;
    let target = this.free && !this.ui.build ? pick(s, this.ray(), session.clock(), { box: hold?.k === 'box', parcel: hold?.k === 'parcel', friends: this.friends() }) : null;
    if (target?.k === 'floor' && (hold?.k !== 'box' || dropError(s, target.x, target.z))) target = null;
    const moved = target?.k === 'floor' && this.target?.k === 'floor' ? Math.hypot(target.x - this.target.x, target.z - this.target.z) > 0.01 : !sameTarget(target, this.target);
    if (!moved && !force && session.version === this.seenVersion) return;
    this.target = target;
    this.seenVersion = session.version;
    const choice = choiceFor(s, session.me, target, this.eye.yaw);
    this.targetOk = !!choice?.main || (!hold && target?.k === 'slot') || !choice?.why;
    // Au sol, les coordonnées changent à chaque image : inutile de redessiner l'aide pour autant.
    const main = target?.k === 'floor' && choice?.main ? { ...choice.main, cmd: null } : choice?.main;
    const key = JSON.stringify([choice?.title, choice?.detail, choice?.why, main, choice?.alt]);
    if (key === this.choiceKey) { this.ui.choice = choice; return; }
    this.choiceKey = key;
    this.set({ choice });
  }
  private choiceKey = '';

  /* ---- Marche ------------------------------------------------------------- */

  private updateBlocks() {
    const s = this.session.state;
    this.blocks = [
      ...wallsOf(s.eco.size), ...streetBlocks(s.eco.size, built(s, 'paves')), ...squareBlocks(s),
      ...Object.values(s.furniture).filter((f) => !furnitureDef(f.t).flat).map(footprint),
      ...Object.values(s.boxes).flatMap((b) => (b.at.k === 'sol' && !isPaper(product(b.p)) ? [rect(b.at.x, b.at.z, BOX.w * 0.75, BOX.d * 0.75)] : [])),
    ];
  }
  private move(dt: number) {
    const on = (...codes: string[]) => (codes.some((c) => this.keys.has(c)) ? 1 : 0);
    let [f, r, run] = [0, 0, 0];
    if (this.active) {
      f = on('KeyW', 'ArrowUp') - on('KeyS', 'ArrowDown');
      r = on('KeyD', 'ArrowRight') - on('KeyA', 'ArrowLeft');
      run = on('ShiftLeft', 'ShiftRight');
    }
    const len = Math.hypot(f, r) || 1;
    const fries = (this.session.player?.fries ?? -1) > this.session.clock();
    const speed = (run ? RUN : WALK) * (fries ? FRIES_BOOST : 1) * (1 + skill(this.session.state, 'jambes') + (jobOf(this.session.state, this.session.me) === 'livraison' ? JOB_LEGS : 0));
    const [s, c] = [Math.sin(this.eye.yaw), Math.cos(this.eye.yaw)];
    const k = Math.min(1, dt * 13);
    this.vx += (((f * s - r * c) / len) * speed - this.vx) * k;
    this.vz += (((f * c + r * s) / len) * speed - this.vz) * k;
    const d = Math.hypot(this.vx, this.vz) * dt;
    if (d < 1e-4) { this.vx = this.vz = 0; }
    const steps = Math.max(1, Math.ceil(d / 0.1));
    const from = { x: this.eye.x, z: this.eye.z };
    for (let i = 0; i < steps; i++) {
      const [x, z] = collide(this.eye.x + (this.vx * dt) / steps, this.eye.z + (this.vz * dt) / steps, RADIUS, this.blocks);
      this.eye.x = x;
      this.eye.z = z;
    }
    const real = Math.hypot(this.eye.x - from.x, this.eye.z - from.z);
    const before = Math.floor(this.stride);
    this.stride += real * (run ? 0.65 : 0.8);
    if (Math.floor(this.stride) > before && real / Math.max(dt, 0.001) > 1) this.sounds.play('pas');
    if (getPrefs().bob) this.bob = this.stride * Math.PI * 2;
    else this.bob = 0;
    return real / Math.max(dt, 0.001);
  }

  /** La caisse a été prise ou quittée, par moi ou par l'hôte. */
  private checkTill() {
    const s = this.session.state;
    const till = this.session.player?.till ?? null;
    if (till === this.till) return;
    this.till = till;
    this.tillSince = this.time;
    this.stopHold();
    this.keys.clear();
    this.canvas.style.cursor = 'default';
    if (till) {
      const [x, z, a] = tillSpots(s.furniture[till]).cashier;
      Object.assign(this.eye, { x, z, yaw: a, pitch: -0.1 });
      this.vx = this.vz = 0;
      if (this.ui.build) this.endBuild();
    }
    this.set({ till });
    this.syncLock();
  }

  /* ---- Boucle ------------------------------------------------------------- */

  private loop = (ms: number) => {
    if (this.stopped) return;
    this.raf = requestAnimationFrame(this.loop);
    const raw = Math.max(0, (ms - this.last) / 1000);
    this.last = ms;
    const dt = Math.min(0.1, raw);
    this.time += dt;
    const { session, eye } = this;
    session.step();
    const s = session.state;

    if (s.env.phase !== this.phase) {
      const was = this.phase;
      this.phase = s.env.phase;
      if (this.phase === 'bilan') { this.ui = { ...this.ui, panel: null, price: null }; if (this.ui.build) this.endBuild(); else this.notify(); }
      if (was) this.save();
      this.syncLock();
    }
    this.checkTill();
    if (this.lockRetry && this.time > this.lockRetry) { this.lockRetry = 0; if (this.free && !this.locked) this.capture(); }

    this.updateBlocks();
    const speed = this.move(dt);
    this.refresh();
    this.repeat(dt);
    this.updateBuild();
    session.setPose({ x: eye.x, z: eye.z, yaw: eye.yaw, pitch: eye.pitch, anim: speed > 4 ? 2 : speed > 0.4 ? 1 : 0 });

    const aim = this.ui.build === 'choisir' && this.ui.aim ? s.furniture[this.ui.aim] : null;
    this.world.frame({
      eye, target: this.target, targetOk: this.targetOk, ghost: this.ghost ?? (aim ? { t: aim.t, x: aim.x, z: aim.z, r: aim.r, ok: true, hide: aim.id } : null), till: this.till, bob: this.bob, dt, time: this.time,
    });
    this.bubbles.sync(this.world, this.world.tags, eye, new Set(session.others));
    this.bubbles.guide(this.world, this.free && !this.ui.build ? guideSpot(s, session.me, eye) : null, eye, this.size.w, this.size.h);

    const clock = session.clock();
    this.marks.sync(this.world, this.pings(clock), eye, this.size.w, this.size.h);
    this.sounds.mute(session.paused || document.hidden);
    const inside = Object.values(s.customers).filter((c) => c.z < DEPTH).length;
    this.sounds.listen({ x: eye.x, z: eye.z, yaw: eye.yaw, indoor: eye.z < DEPTH }, { weather: s.env.weather, minute: s.env.minute, month: today(s).m, crowd: Math.min(1, inside / 12), water: built(s, 'fontaine') && eye.z > DEPTH ? Math.max(0, 1 - Math.hypot(eye.x - SPOTS.fontaine.x, eye.z - SPOTS.fontaine.z) / 17) ** 1.6 : 0 });
    this.fanfare();
    this.footsteps();
    this.voices(clock);
    if (this.time > this.savedAt + SAVE_EVERY) this.save();
    if (this.ui.refusal && this.time > this.hideAt) this.set({ refusal: null });
    this.watchSpeed(raw);
  };

  /** Le week-end après-midi, la fanfare joue au kiosque : on l'entend en s'approchant. */
  private fanfare() {
    const s = this.session.state;
    if (this.time < this.nextFanfare) return;
    this.nextFanfare = this.time + 9 + Math.random() * 9;
    const { wd } = today(s);
    if (built(s, 'kiosque') && (wd === 0 || wd === 6) && s.env.minute > 13 * 60 && s.env.minute < 19 * 60 && this.eye.z > DEPTH) this.sounds.play('fanfare', SPOTS.kiosque);
  }
  private nextFanfare = 0;

  /** On entend marcher ses amis, plus doucement que soi. */
  private footsteps() {
    for (const f of this.friends()) {
      const was = this.walks.get(f.id);
      const d = was ? Math.hypot(f.x - was.x, f.z - was.z) : 0;
      const stride = (was?.stride ?? 0) + (d < 1 ? d * 0.8 : 0);
      if (was && Math.floor(stride) > Math.floor(was.stride)) this.sounds.play('pas', f, 0.6);
      this.walks.set(f.id, { x: f.x, z: f.z, stride });
    }
  }
  private readonly walks = new Map<string, { x: number; z: number; stride: number }>();

  /** Les clients marmonnent quand leur bulle apparaît. */
  private voices(clock: number) {
    for (const c of Object.values(this.session.state.customers)) {
      if (!c.say || this.heardSay.get(c.id) === c.say.at) continue;
      this.heardSay.set(c.id, c.say.at);
      if (clock - c.say.at < 0.6) this.sounds.voice(c.look, c.type === 'ecolier' ? 1.9 : PROFILES[c.type].size < 0.96 ? 0.85 : 1 + (c.look % 3) * 0.28, Math.round(c.say.t.length / 4), { x: c.x, z: c.z });
    }
    if (this.heardSay.size > 80) this.heardSay.clear();
  }

  /** Qualité automatique : si ça rame deux secondes, on allège. */
  private watchSpeed(raw: number) {
    if (getPrefs().quality !== 'auto' || raw > 0.5) return;
    if (this.settle > 0) { this.settle -= raw; this.frames = []; return; }
    this.frames.push(raw);
    if (this.frames.length < 90) return;
    const middle = this.frames.sort((a, b) => a - b)[45];
    this.frames = [];
    const i = QUALITIES.indexOf(this.world.quality);
    if (middle > (i ? 0.034 : 0.025) && i < QUALITIES.length - 1) { this.world.setQuality(QUALITIES[i + 1]); this.settle = 2; }
  }

  private resize() {
    const box = this.canvas.parentElement ?? document.body;
    this.size = { w: Math.max(1, box.clientWidth), h: Math.max(1, box.clientHeight) };
    this.world.resize(this.size.w, this.size.h, window.devicePixelRatio || 1);
  }

  private onEvent = (e: GameEvent) => {
    // Le panneau bipe déjà tout seul quand on tient la caisse ; les pas des autres restent discrets.
    this.sounds.play(e.k, e.by === this.session.me ? {} : e);
  };

  save() {
    this.savedAt = this.time;
    const { state, code } = this.session;
    if (code) rememberRoom(code, state.shop.name);
    if (saveGame(state, this.saveAs) || this.warned) return;
    this.warned = true;
    this.say('Ton navigateur refuse la sauvegarde : ta partie s’effacera en fermant la page.');
  }
  private warned = false;

  dispose() {
    this.stopped = true;
    cancelAnimationFrame(this.raf);
    if (this.ready) this.save();
    for (const stop of this.stops) stop();
    if (document.pointerLockElement === this.canvas) document.exitPointerLock();
    this.marks.dispose();
    this.bubbles.dispose();
    this.sounds.dispose();
    this.world.dispose();
  }
}
