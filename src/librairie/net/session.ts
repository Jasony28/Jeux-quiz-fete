/**
 * Une partie en cours : seul, hôte ou invité.
 *
 * L'hôte fait tourner la simulation et publie ce qui change dans `rooms/{CODE}/lib/g/{hôte}` ; les invités
 * envoient leurs actions et les appliquent tout de suite chez eux, en attendant la confirmation.
 * Si l'hôte s'en va, l'invité arrivé le premier reprend la partie là où elle en est.
 */
import { PLAYER_COLORS } from '../../config/gameConfig';
import type { Backend } from '../../lib/backend/types';
import { newPlayerId, normalizeRoomCode, randomRoomCode, roomPath } from '../../lib/room';
import type { Character } from '../../utils/look';
import { MAX_PLAYERS } from '../data/progression';
import { apply } from '../sim/commands';
import { releasePlayer } from '../sim/day';
import type { Rnd } from '../sim/rng';
import { emit, newPlayer } from '../sim/state';
import { tick } from '../sim/tick';
import type { Command, GameEvent, GameState, Result } from '../sim/types';
import { VERSION, type Flat, decode, diff, encode, flatten, nest } from './codec';

export interface Profile { name: string; color: string; character: Character | null }
/** Position d'un joueur ; `anim` : 0 immobile, 1 marche, 2 court. */
export interface Pose { x: number; z: number; yaw: number; pitch: number; anim: number }
export type Role = 'solo' | 'hote' | 'invite';
type Who = Profile & { at: number };

const STEP = 0.1;
/** Rythme des envois (ms). */
const STATE_EVERY = 125;
const CLOCK_EVERY = 1000;
const POSE_EVERY = 100;
const CMD_EVERY = 70;
/** Silence toléré avant de remplacer un hôte disparu. */
const TAKEOVER_MS = 1500;
const JOIN_TIMEOUT_MS = 10000;
/** Une action sans réponse est renvoyée après ce délai. */
const RESEND_MS = 4000;
/** Retard d'affichage des autres joueurs, pour des mouvements fluides. */
const POSE_DELAY = 140;

export interface SessionOptions { backend: Backend; profile: Profile; now?: () => number; rnd?: Rnd; me?: string }

export class JoinError extends Error {}

export class Session {
  readonly me: string;
  state: GameState;
  role: Role = 'solo';
  code: string | null = null;
  /** Seulement en solo. */
  paused = false;
  /** Augmente à chaque changement visible. */
  version = 0;
  /** L'hôte ne répond plus : on cherche quelqu'un pour reprendre. */
  waiting = false;

  private readonly backend: Backend;
  private readonly profile: Profile;
  private readonly now: () => number;
  private readonly rnd: Rnd;
  private readonly changeListeners = new Set<() => void>();
  private readonly eventListeners = new Set<(e: GameEvent) => void>();
  private last: number;
  private acc = 0;
  private seen: number;
  private closed = false;

  private host: string | null = null;
  private who: Record<string, Who> = {};
  private whoReady = false;
  private joinedAt = 0;
  private serverOffset = 0;
  private stops: (() => void)[] = [];
  private stopState: (() => void) | null = null;
  private cancelErase: (() => void) | null = null;
  private eraseMode: 'salle' | 'moi' | null = null;
  private hostGoneAt: number | null = null;
  private readonly missingSince = new Map<string, number>();

  /** Hôte : dernier état envoyé. Invité : dernier état reçu. */
  private base: Flat = {};
  private sending = false;
  /** Un envoi a échoué : tout l'état est à renvoyer. */
  private broken = false;
  private sentAt = 0;
  private clockSentAt = 0;
  private readonly doneCommands = new Set<string>();
  private readonly toRemove = new Set<string>();

  private seq = 0;
  private pending: { q: number; cmd: Command }[] = [];
  private outbox: { q: number; cmd: Command }[] = [];
  private outboxAt = 0;
  private ackedAt = 0;
  private heardAt = 0;
  private clockOffset: number | null = null;
  private lastClock = -1;

  private pose: Pose | null = null;
  private poseSent = '';
  private poseSentAt = 0;
  private poseBusy = false;
  private readonly tracks = new Map<string, { raw: string; points: (Pose & { t: number })[] }>();

  constructor(state: GameState, opts: SessionOptions) {
    this.backend = opts.backend;
    this.profile = opts.profile;
    this.now = opts.now ?? (() => performance.now());
    this.rnd = opts.rnd ?? Math.random;
    this.me = opts.me ?? newPlayerId();
    this.state = state;
    this.seen = state.seq.ev;
    this.last = this.now();
    state.players[this.me] = this.freshPlayer(this.me, this.profile);
  }

  /* ---- Lecture ---------------------------------------------------------- */

  subscribe = (cb: () => void) => { this.changeListeners.add(cb); return () => { this.changeListeners.delete(cb); }; };
  onEvent = (cb: (e: GameEvent) => void) => { this.eventListeners.add(cb); return () => { this.eventListeners.delete(cb); }; };
  get player() { return this.state.players[this.me]; }
  get online() { return this.role !== 'solo'; }
  get isHost() { return this.role !== 'invite'; }
  /** Autres joueurs présents. */
  get others(): string[] { return Object.keys(this.state.players).filter((id) => id !== this.me); }
  /** La connexion traîne : rien ne passe depuis plusieurs secondes. */
  get stalled(): boolean {
    if (this.role === 'hote') return this.sending && this.now() - this.sentAt > 4000;
    return this.role === 'invite' && this.state.env.phase !== 'bilan' && this.now() - this.heardAt > 5000;
  }
  isHostPlayer(pid: string) { return this.role === 'solo' ? pid === this.me : pid === this.host; }

  /** Horloge du jeu, continue entre deux pas de simulation. */
  clock(): number {
    const { env } = this.state;
    if (env.phase === 'bilan') return env.clock;
    if (this.role !== 'invite') return env.clock + (this.paused ? this.acc : Math.min(STEP * 2, this.acc + (this.now() - this.last) / 1000));
    if (this.clockOffset === null) return env.clock;
    return Math.min(env.clock + 2.5, this.now() / 1000 + this.clockOffset);
  }

  /** Position lissée d'un autre joueur. */
  poseOf(pid: string): Pose | null {
    const points = this.tracks.get(pid)?.points;
    if (!points?.length) return null;
    const t = this.now() - POSE_DELAY;
    let i = points.length - 1;
    while (i > 0 && points[i - 1].t > t) i--;
    const b = points[i];
    const a = points[i - 1];
    if (!a || b.t <= t) return points[points.length - 1].t <= t ? { ...points[points.length - 1], anim: t - points[points.length - 1].t > 260 ? 0 : points[points.length - 1].anim } : b;
    const k = Math.max(0, Math.min(1, (t - a.t) / Math.max(1, b.t - a.t)));
    const turn = Math.atan2(Math.sin(b.yaw - a.yaw), Math.cos(b.yaw - a.yaw));
    return { x: a.x + (b.x - a.x) * k, z: a.z + (b.z - a.z) * k, yaw: a.yaw + turn * k, pitch: a.pitch + (b.pitch - a.pitch) * k, anim: b.anim };
  }

  /* ---- Actions ---------------------------------------------------------- */

  send(cmd: Command): Result {
    const from = this.state.seq.ev;
    const result = apply(this.state, this.me, cmd);
    if (this.role === 'invite') {
      if (!result.ok) return result;
      const item = { q: ++this.seq, cmd };
      if (!this.pending.length) this.ackedAt = this.now();
      this.pending.push(item);
      this.outbox.push(item);
      // Mes propres sons tout de suite ; le reste arrivera avec la confirmation de l'hôte.
      for (const e of this.state.events) if (e.i >= from && e.by === this.me) this.dispatch(e);
      this.flushCommands();
    } else this.drain();
    this.bump();
    return result;
  }

  setPose(pose: Pose) { this.pose = pose; }

  /* ---- Temps ------------------------------------------------------------ */

  /** À appeler souvent : avance la partie et envoie ce qui doit l'être. */
  step() {
    if (this.closed) return;
    const now = this.now();
    const real = Math.min(1.5, Math.max(0, (now - this.last) / 1000));
    this.last = now;
    if (this.role !== 'invite' && !(this.paused && this.role === 'solo')) {
      this.acc += real;
      let ticks = 0;
      while (this.acc >= STEP) {
        tick(this.state, STEP, this.rnd);
        this.acc -= STEP;
        ticks++;
      }
      if (ticks) { this.drain(); this.bump(); }
    }
    if (this.role === 'solo') return;
    this.sendPose(now);
    if (this.role === 'hote') { this.checkPlayers(now); this.sync(now); } else { this.flushCommands(); this.checkHost(now); }
  }

  private bump() {
    this.version++;
    for (const cb of this.changeListeners) cb();
  }
  private dispatch(e: GameEvent) { for (const cb of this.eventListeners) cb(e); }
  private drain() {
    for (const e of this.state.events) if (e.i >= this.seen) this.dispatch(e);
    this.seen = this.state.seq.ev;
  }

  /** Deux joueurs n'ont jamais la même couleur : au besoin, on prend la première libre. */
  private freshPlayer(id: string, p: Profile) {
    const taken = new Set(Object.values(this.state.players).filter((x) => x.id !== id).map((x) => x.color));
    return newPlayer(id, p.name, taken.has(p.color) ? PLAYER_COLORS.find((c) => !taken.has(c)) ?? p.color : p.color, p.character);
  }

  /* ---- Ouvrir la partie aux autres --------------------------------------- */

  private get root() { return `${roomPath(this.code!)}/lib`; }

  /** Crée une salle et renvoie son code. */
  async invite(): Promise<string> {
    if (this.code) return this.code;
    let code = randomRoomCode();
    for (let i = 0; i < 12 && (await withTimeout(this.backend.get(roomPath(code)), JOIN_TIMEOUT_MS)); i++) code = randomRoomCode();
    this.code = code;
    this.role = 'hote';
    this.host = this.me;
    this.paused = false;
    this.joinedAt = this.serverNow();
    await withTimeout(this.publish(), JOIN_TIMEOUT_MS).catch((e) => {
      this.code = null;
      this.role = 'solo';
      throw e;
    });
    this.listen();
    this.bump();
    return code;
  }

  private serverNow() { return Date.now() + this.serverOffset; }
  private whoAmI(): string { return JSON.stringify({ ...this.profile, at: this.joinedAt } satisfies Who); }

  /** Écrit tout d'un coup : état, hôte et présence. */
  private publish(): Promise<void> {
    this.base = encode(this.state);
    this.sentAt = this.clockSentAt = this.now();
    return this.backend.update(this.root, { host: this.me, [`who/${this.me}`]: this.whoAmI(), [`g/${this.me}`]: nest(this.base), cmd: null });
  }

  /** Rejoint la librairie de quelqu'un. */
  static async join(input: string, opts: SessionOptions): Promise<Session> {
    const code = normalizeRoomCode(input);
    if (code.length !== 4) throw new JoinError('Le code a 4 lettres.');
    const root = `${roomPath(code)}/lib`;
    const { backend } = opts;
    const [host, who] = await withTimeout(Promise.all([backend.get(`${root}/host`), backend.get(`${root}/who`)]), JOIN_TIMEOUT_MS).catch(() => {
      throw new JoinError('Impossible de joindre le serveur. Vérifie ta connexion.');
    });
    if (typeof host !== 'string') throw new JoinError(`Aucune librairie avec le code ${code}.`);
    if (Object.keys(readWho(who)).length >= MAX_PLAYERS) throw new JoinError('Cette librairie est déjà complète.');
    const flat = flatten(await withTimeout(backend.get(`${root}/g/${host}`), JOIN_TIMEOUT_MS).catch(() => null));
    const first = decode(flat);
    if (first && flat.ver !== VERSION) throw new JoinError('Cette librairie tourne sur une autre version du jeu. Rechargez la page tous les deux.');
    if (!first) throw new JoinError('Cette librairie vient de fermer.');
    const session = new Session(first, opts);
    session.code = code;
    session.role = 'invite';
    session.host = host;
    session.heardAt = session.now();
    await session.enter();
    return session;
  }

  /** Attend que l'hôte nous ajoute à la partie. */
  private enter(): Promise<void> {
    return new Promise((done, fail) => {
      const stop = () => { clearTimeout(timer); off(); };
      const timer = setTimeout(() => { stop(); this.leave(); fail(new JoinError('L’hôte ne répond pas.')); }, JOIN_TIMEOUT_MS);
      const off = this.subscribe(() => { if (this.base[`p/${this.me}`]) { stop(); done(); } });
      const offClock = this.backend.subscribeServerOffset((ms) => {
        this.serverOffset = ms;
        if (this.joinedAt) return;
        this.joinedAt = this.serverNow();
        this.announce();
      });
      this.stops.push(offClock);
      this.listen(false);
    });
  }

  /** Signale ma présence, et demande au serveur de l'effacer si je disparais. */
  private announce() {
    this.guard(false, true);
    void this.backend.set(`${this.root}/who/${this.me}`, this.whoAmI()).catch(() => {});
  }

  /** Seul dans la salle : elle s'efface avec moi. À plusieurs : seule ma présence s'efface. */
  private guard(alone: boolean, force = false) {
    const mode = alone ? 'salle' : 'moi';
    if (this.eraseMode === mode && !force) return;
    this.cancelErase?.();
    this.eraseMode = mode;
    this.cancelErase = this.backend.eraseOnDisconnect(alone ? [roomPath(this.code!)] : [`${this.root}/who/${this.me}`, `${this.root}/pos/${this.me}`]);
  }

  private listen(clock = true) {
    const { backend, root } = this;
    if (clock) this.stops.push(backend.subscribeServerOffset((ms) => { this.serverOffset = ms; }));
    this.stops.push(
      backend.subscribe(`${root}/host`, (v) => this.onHost(typeof v === 'string' ? v : null)),
      backend.subscribe(`${root}/who`, (v) => this.onWho(readWho(v))),
      backend.subscribe(`${root}/pos`, (v) => this.onPositions(v)),
    );
    if (this.role === 'hote') this.stops.push(backend.subscribe(`${root}/cmd`, (v) => this.onCommands(v)));
  }

  private onHost(pid: string | null) {
    if (this.closed) return;
    if (this.role === 'hote') {
      // Salle effacée par une coupure : on la republie. Remplacé entre-temps : on redevient invité.
      if (pid === null) { void this.publish().catch(() => {}); this.guard(Object.keys(this.who).length < 2, true); }
      else if (pid !== this.me) this.stepDown(pid);
      return;
    }
    if (pid === this.host && this.stopState) return;
    this.host = pid;
    if (!pid) return;
    this.hostGoneAt = null;
    this.follow(pid);
  }

  /** Suit l'état publié par cet hôte. */
  private follow(pid: string) {
    this.stopState?.();
    this.stopState = this.backend.subscribe(`${this.root}/g/${pid}`, (v) => this.onState(flatten(v)));
  }

  private stepDown(pid: string) {
    const mine = `${this.root}/g/${this.me}`;
    this.role = 'invite';
    this.host = pid;
    this.base = {};
    this.pending = [];
    this.outbox = [];
    this.clockOffset = null;
    this.follow(pid);
    this.announce();
    void this.backend.remove(mine).catch(() => {});
    this.bump();
  }

  /* ---- Côté hôte --------------------------------------------------------- */

  private onWho(who: Record<string, Who>) {
    if (this.closed) return;
    this.who = who;
    this.whoReady = true;
    // Ma présence a été effacée par une coupure : je reviens.
    if (!who[this.me] && this.joinedAt) this.announce();
    if (this.role === 'hote') {
      for (const [pid, w] of Object.entries(who)) {
        this.missingSince.delete(pid);
        if (this.state.players[pid] || Object.keys(this.state.players).length >= MAX_PLAYERS) continue;
        const p = this.state.players[pid] = this.freshPlayer(pid, w);
        emit(this.state, 'arrive', { by: pid, t: `${p.name} pousse la porte du magasin !` });
      }
      this.guard(Object.keys(who).every((id) => id === this.me));
      this.bump();
    }
  }

  /** Retire les joueurs partis depuis un petit moment (une coupure d'une seconde ne compte pas). */
  private checkPlayers(now: number) {
    if (!this.whoReady) return;
    for (const pid of this.others) {
      if (this.who[pid]) continue;
      const since = this.missingSince.get(pid);
      if (since === undefined) this.missingSince.set(pid, now);
      else if (now - since > 2500) {
        sayGoodbye(this.state, pid);
        delete this.state.acks[pid];
        this.tracks.delete(pid);
        this.missingSince.delete(pid);
        this.bump();
      }
    }
  }

  private onCommands(value: unknown) {
    if (this.closed || this.role !== 'hote') return;
    const all = (value && typeof value === 'object' ? value : {}) as Record<string, string>;
    for (const key of this.doneCommands) if (!(key in all)) this.doneCommands.delete(key);
    let fresh = false;
    for (const key of Object.keys(all).sort()) {
      if (this.doneCommands.has(key)) continue;
      this.doneCommands.add(key);
      this.toRemove.add(key);
      fresh = true;
      this.obey(all[key]);
    }
    if (!fresh) return;
    this.drain();
    this.bump();
  }
  private obey(text: string) {
    let batch: { p: string; l: [q: number, cmd: Command][] };
    try { batch = JSON.parse(text); } catch { return; }
    if (!this.state.players[batch?.p] || !Array.isArray(batch.l)) return;
    for (const [q, cmd] of batch.l) {
      if (!(q > (this.state.acks[batch.p] ?? 0))) continue;
      this.state.acks[batch.p] = q;
      try { apply(this.state, batch.p, cmd); } catch { /* action mal formée */ }
    }
  }

  /** Envoie les changements ; un seul envoi à la fois, pour ne rien empiler si la connexion coupe. */
  private sync(now: number) {
    if (this.sending || now - this.sentAt < STATE_EVERY) return;
    if (this.broken) {
      this.broken = false;
      this.sending = true;
      void this.publish().catch(() => { this.broken = true; }).finally(() => { this.sending = false; });
      return;
    }
    const next = encode(this.state);
    const patch = diff(this.base, next);
    // L'horloge avance tout le temps : une fois par seconde suffit.
    if (patch.env && now - this.clockSentAt < CLOCK_EVERY && envKey(this.base.env) === envKey(next.env)) { delete patch.env; next.env = this.base.env; }
    if (patch.env) this.clockSentAt = now;
    const out: Record<string, unknown> = {};
    for (const [path, v] of Object.entries(patch)) out[`g/${this.me}/${path}`] = v;
    for (const key of this.toRemove) out[`cmd/${key}`] = null;
    if (!Object.keys(out).length) return;
    this.toRemove.clear();
    this.sentAt = now;
    this.sending = true;
    this.base = next;
    this.backend.update(this.root, out).catch(() => { this.broken = true; }).finally(() => { this.sending = false; });
  }

  /* ---- Côté invité ------------------------------------------------------- */

  private onState(flat: Flat) {
    if (this.closed || this.role !== 'invite') return;
    const s = decode(flat);
    if (!s) return;
    this.base = flat;
    this.waiting = false;
    this.heardAt = this.now();
    if (s.env.clock !== this.lastClock) {
      this.lastClock = s.env.clock;
      const offset = s.env.clock - this.now() / 1000;
      // On vise un léger retard : les déplacements arrivent avant d'avoir à les montrer.
      const target = offset - 0.15;
      this.clockOffset = this.clockOffset === null || Math.abs(target - this.clockOffset) > 1.2 ? target : this.clockOffset + (target - this.clockOffset) * 0.15;
    }
    const fresh = s.events.filter((e) => e.i >= this.seen);
    this.seen = s.seq.ev;
    const ack = s.acks[this.me] ?? 0;
    if (this.pending[0] && ack >= this.pending[0].q) this.ackedAt = this.now();
    this.pending = this.pending.filter((p) => p.q > ack);
    for (const { cmd } of this.pending) apply(s, this.me, cmd);
    this.state = s;
    for (const e of fresh) if (e.by !== this.me) this.dispatch(e);
    this.bump();
  }

  private flushCommands() {
    const now = this.now();
    if (this.pending.length && now - this.ackedAt > RESEND_MS) { this.outbox = [...this.pending]; this.ackedAt = now; }
    if (!this.outbox.length || now - this.outboxAt < CMD_EVERY) return;
    this.outboxAt = now;
    const l = this.outbox.map(({ q, cmd }) => [q, cmd]);
    this.outbox = [];
    void this.backend.push(`${this.root}/cmd`, JSON.stringify({ p: this.me, l })).catch(() => {});
  }

  /** L'hôte a disparu : le plus ancien invité reprend la main. */
  private checkHost(now: number) {
    if (!this.whoReady) return;
    if (this.host && this.who[this.host]) { this.hostGoneAt = null; this.waiting = false; return; }
    this.hostGoneAt ??= now;
    if (now - this.hostGoneAt < TAKEOVER_MS) return;
    if (!this.waiting) { this.waiting = true; this.bump(); }
    const order = Object.entries(this.who).filter(([id]) => id !== this.host).sort((a, b) => a[1].at - b[1].at || (a[0] < b[0] ? -1 : 1));
    const next = order[0]?.[0] ?? this.me;
    if (next === this.me) this.takeOver();
  }

  private takeOver() {
    const s = decode(this.base);
    const old = this.host;
    if (!s) return;
    this.stopState?.();
    this.stopState = null;
    for (const { cmd } of this.pending) apply(s, this.me, cmd);
    this.pending = [];
    this.outbox = [];
    this.seen = s.seq.ev;
    if (old && old !== this.me) sayGoodbye(s, old);
    this.state = s;
    this.role = 'hote';
    this.host = this.me;
    this.acc = 0;
    this.waiting = false;
    this.hostGoneAt = null;
    this.stops.push(this.backend.subscribe(`${this.root}/cmd`, (v) => this.onCommands(v)));
    void this.publish().then(() => (old && old !== this.me ? this.backend.remove(`${this.root}/g/${old}`) : undefined)).catch(() => {});
    this.guard(Object.keys(this.who).every((id) => id === this.me || id === old), true);
    this.bump();
  }

  /* ---- Positions --------------------------------------------------------- */

  private sendPose(now: number) {
    if (!this.pose || this.poseBusy || now - this.poseSentAt < POSE_EVERY) return;
    const { x, z, yaw, pitch, anim } = this.pose;
    const text = `${x.toFixed(2)},${z.toFixed(2)},${yaw.toFixed(2)},${pitch.toFixed(2)},${anim}`;
    if (text === this.poseSent) return;
    this.poseSent = text;
    this.poseSentAt = now;
    this.poseBusy = true;
    this.backend.set(`${this.root}/pos/${this.me}`, text).catch(() => {}).finally(() => { this.poseBusy = false; });
  }

  private onPositions(value: unknown) {
    const all = (value && typeof value === 'object' ? value : {}) as Record<string, unknown>;
    for (const [pid, raw] of Object.entries(all)) {
      if (pid === this.me || typeof raw !== 'string') continue;
      const known = this.tracks.get(pid);
      if (known?.raw === raw) continue;
      const [x, z, yaw, pitch, anim] = raw.split(',').map(Number);
      if (![x, z, yaw, pitch].every(Number.isFinite)) continue;
      const t = this.now();
      const points = known?.points ?? [];
      const lastPoint = points[points.length - 1];
      // Après un arrêt, on repart de la position tenue jusque-là.
      if (lastPoint && t - lastPoint.t > 250) points.push({ ...lastPoint, t: t - 100 });
      points.push({ t, x, z, yaw, pitch, anim: anim || 0 });
      this.tracks.set(pid, { raw, points: points.slice(-8) });
    }
  }

  /* ---- Départ ------------------------------------------------------------- */

  /** Quitte la partie en ligne. L'hôte laisse la main au suivant. */
  leave() {
    if (this.closed) return;
    this.closed = true;
    this.stopState?.();
    for (const stop of this.stops) stop();
    this.stops = [];
    if (this.role === 'solo' || !this.code) return;
    const { root, backend } = this;
    const room = roomPath(this.code);
    const alone = Object.keys(this.who).every((id) => id === this.me);
    this.cancelErase?.();
    if (alone && this.role === 'hote') { void backend.remove(room).catch(() => {}); return; }
    const out: Record<string, unknown> = { [`who/${this.me}`]: null, [`pos/${this.me}`]: null };
    if (this.role === 'hote') {
      sayGoodbye(this.state, this.me);
      for (const [path, v] of Object.entries(diff(this.base, encode(this.state)))) out[`g/${this.me}/${path}`] = v;
    }
    // Partis tous en même temps : le dernier efface la salle.
    void backend.update(root, out).then(() => backend.get(`${root}/who`)).then((who) => (who ? undefined : backend.remove(room))).catch(() => {});
  }
}

/** Quelqu'un s'en va : il repose ce qu'il portait, et les autres l'apprennent. */
function sayGoodbye(s: GameState, pid: string) {
  const p = s.players[pid];
  if (!p) return;
  releasePlayer(s, pid);
  delete s.players[pid];
  emit(s, 'depart', { by: pid, t: `${p.name} a quitté le magasin.` });
}

/** Prénoms de ceux qui jouent en ce moment dans cette salle ; vide si elle est fermée. */
export async function whoIsIn(backend: Backend, code: string): Promise<string[]> {
  const who = await withTimeout(backend.get(`${roomPath(code)}/lib/who`), JOIN_TIMEOUT_MS).catch(() => null);
  return Object.values(readWho(who)).sort((a, b) => a.at - b.at).map((w) => w.name);
}

const envKey = (json: string | undefined) => (json ?? '').replace(/"(minute|clock)":-?[\d.e-]+,?/g, '');

function readWho(value: unknown): Record<string, Who> {
  const out: Record<string, Who> = {};
  for (const [pid, raw] of Object.entries((value && typeof value === 'object' ? value : {}) as Record<string, unknown>)) {
    try {
      const w = JSON.parse(String(raw)) as Who;
      out[pid] = { name: String(w.name || 'Joueur').slice(0, 14), color: String(w.color || '#1746a2'), character: w.character ?? null, at: Number(w.at) || 0 };
    } catch {
      /* entrée abîmée */
    }
  }
  return out;
}

const withTimeout = <T,>(p: Promise<T>, ms: number): Promise<T> =>
  Promise.race([p, new Promise<never>((_, no) => setTimeout(() => no(new Error('délai dépassé')), ms))]);
