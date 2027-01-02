import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Backend } from '../../lib/backend/types';
import { decode, diff, encode, flatten, nest } from '../net/codec';
import { ROOM_MEMORY_MS, lastRoom, rememberRoom } from '../net/saves';
import { JoinError, Session, whoIsIn } from '../net/session';
import { seeded } from '../sim/rng';
import { heldBox, newGame } from '../sim/state';
import type { Command, GameEvent, GameState } from '../sim/types';
import { Bot, playUntil } from './bot';

/* ---- Faux serveur Firebase : délais, coupures et effacement à la déconnexion ---- */

type Tree = { [k: string]: unknown };
class Server {
  tree: Tree = {};
  clients: Client[] = [];
  read(path: string): unknown {
    let cur: unknown = this.tree;
    for (const k of path.split('/')) cur = (cur as Tree | undefined)?.[k];
    return cur === undefined ? null : JSON.parse(JSON.stringify(cur));
  }
  write(path: string, value: unknown) {
    const keys = path.split('/');
    const last = keys.pop()!;
    let cur = this.tree;
    for (const k of keys) cur = (cur[k] ??= {}) as Tree;
    if (value === null || (typeof value === 'object' && !Object.keys(value as Tree).length)) delete cur[last];
    else cur[last] = JSON.parse(JSON.stringify(value));
    this.prune(this.tree);
  }
  private prune(t: Tree) {
    for (const [k, v] of Object.entries(t)) if (v && typeof v === 'object') { this.prune(v as Tree); if (!Object.keys(v as Tree).length) delete t[k]; }
  }
  notify() { for (const c of this.clients) c.deliver(); }
}
class Client implements Backend {
  readonly kind = 'firebase' as const;
  online = true;
  private subs = new Set<{ path: string; cb: (v: unknown) => void; last?: string }>();
  private erase = new Set<string>();
  private queue: { run: () => void; done: () => void }[] = [];
  private n = 0;
  private server: Server;
  constructor(server: Server) { this.server = server; server.clients.push(this); }
  private op(run: () => void): Promise<void> {
    return new Promise((done) => { this.queue.push({ run, done }); });
  }
  /** Le réseau passe : les écritures partent, les abonnés sont prévenus. */
  pump() {
    if (!this.online) return;
    const list = this.queue.splice(0);
    for (const { run, done } of list) { run(); done(); }
    if (list.length) this.server.notify();
  }
  deliver() {
    if (!this.online) return;
    for (const s of this.subs) {
      const v = this.server.read(s.path);
      const json = JSON.stringify(v);
      if (json !== s.last) { s.last = json; s.cb(v); }
    }
  }
  cut() {
    this.online = false;
    for (const p of this.erase) this.server.write(p, null);
    this.erase.clear();
    this.server.notify();
  }
  back() { this.online = true; this.pump(); this.deliver(); }
  subscribe(path: string, cb: (v: unknown) => void) {
    const s: { path: string; cb: (v: unknown) => void; last?: string } = { path, cb };
    this.subs.add(s);
    queueMicrotask(() => this.subs.has(s) && this.deliver());
    return () => { this.subs.delete(s); };
  }
  get = async (path: string) => this.server.read(path);
  set = (path: string, value: unknown) => this.op(() => this.server.write(path, value));
  update = (path: string, patch: Record<string, unknown>) => this.op(() => { for (const [k, v] of Object.entries(patch)) this.server.write(`${path}/${k}`, v); });
  remove = (path: string) => this.op(() => this.server.write(path, null));
  push = (path: string, value: unknown) => { const key = `-${String(this.server.clients.indexOf(this))}${String(this.n++).padStart(6, '0')}`; return this.op(() => this.server.write(`${path}/${key}`, value)); };
  eraseOnDisconnect(paths: string[]) {
    void this.op(() => paths.forEach((p) => this.erase.add(p)));
    return () => { void this.op(() => paths.forEach((p) => { for (const e of this.erase) if (e === p || e.startsWith(`${p}/`)) this.erase.delete(e); })); };
  }
  subscribeServerOffset(cb: (ms: number) => void) { queueMicrotask(() => cb(0)); return () => {}; }
}

let time = 0;
const now = () => time;
const sessions: { s: Session; c: Client }[] = [];
afterEach(() => { sessions.length = 0; });

/** Fait avancer tout le monde, avec ~50 ms de réseau. */
async function pass(ms: number) {
  for (let t = 0; t < ms; t += 50) {
    time += 50;
    for (const { s } of sessions) s.step();
    for (const { c } of sessions) c.pump();
    for (let i = 0; i < 6; i++) await Promise.resolve();
  }
}
async function until<T>(p: Promise<T>): Promise<T> {
  let result: { ok: true; v: T } | { ok: false; e: unknown } | null = null;
  p.then((v) => { result = { ok: true, v }; }, (e) => { result = { ok: false, e }; });
  for (let i = 0; i < 200 && !result; i++) await pass(50);
  const r = result as { ok: true; v: T } | { ok: false; e: unknown } | null;
  if (!r) throw new Error('rien ne se passe');
  if (!r.ok) throw r.e;
  return r.v;
}
const fresh = () => newGame({ id: 'net', name: 'Chez Net', city: 'namur', start: '2027-01-04', seed: 'net' });
/** Tient la place d'une partie pas encore rejointe. */
const idle = { step() {} } as unknown as Session;
const who = (name: string) => ({ name, color: '#1746a2', character: null });

async function open(server: Server) {
  const c = new Client(server);
  const s = new Session(fresh(), { backend: c, profile: who('Alix'), now, rnd: seeded('hote'), me: 'p_hote' });
  sessions.push({ s, c });
  const code = await until(s.invite());
  return { s, c, code };
}
async function enter(server: Server, code: string, name: string) {
  const c = new Client(server);
  const entry = { s: idle, c };
  sessions.push(entry);
  // Date.now avance à peine pendant le test : on espace les arrivées.
  await new Promise((r) => setTimeout(r, 3));
  const s = await until(Session.join(code, { backend: c, profile: who(name), now, me: `p_${name}` }));
  entry.s = s;
  await pass(300);
  return { s, c };
}
/** L'état sans ce qui bouge tout le temps. */
const view = (s: GameState) => { const { env, ...rest } = JSON.parse(JSON.stringify(s)) as GameState; return { ...rest, acks: 0, events: 0, seq: 0, env: { ...env, clock: 0, minute: 0 } }; };
const ok = (s: Session, cmd: Command) => { const r = s.send(cmd); if (!r.ok) throw new Error(r.why); };

describe('traduction réseau', () => {
  it('aller-retour exact, même après des journées de jeu', () => {
    const s = fresh();
    playUntil(s, 3, [new Bot(s)], seeded('codec'), undefined, 0.2);
    const flat = encode(s);
    expect(decode(flat)).toEqual(s);
    expect(decode(flatten(JSON.parse(JSON.stringify(nest(flat)))))).toEqual(s);
    expect(diff(flat, encode(s))).toEqual({});
  });
  it('un article posé ne renvoie que quelques petits morceaux', () => {
    const s = fresh();
    const before = encode(s);
    const f = Object.values(s.furniture).find((x) => x.t === 'etagere')!;
    f.s[0] = { p: 'cuberdon', n: 1 };
    delete s.boxes[Object.keys(s.boxes)[0]];
    const d = diff(before, encode(s));
    expect(Object.keys(d)).toHaveLength(2);
    expect(Object.values(d)).toContain(null);
  });
});

describe('coop en ligne', () => {
  it('un invité rejoint, agit, et tout le monde voit la même chose', async () => {
    const server = new Server();
    const host = await open(server);
    expect(host.code).toMatch(/^[A-Z]{4}$/);
    const guest = await enter(server, host.code, 'Basile');
    expect(Object.keys(host.s.state.players).sort()).toEqual(['p_Basile', 'p_hote']);
    expect(view(guest.s.state)).toEqual(view(host.s.state));

    const heard: GameEvent[] = [];
    guest.s.onEvent((e) => heard.push(e));
    const pack = Object.values(guest.s.state.boxes).find((b) => b.p === 'soiree')!;
    const stand = Object.values(guest.s.state.furniture).find((f) => f.t === 'presentoir')!;
    ok(guest.s, { k: 'take', box: pack.id });
    for (let i = 0; i < 10; i++) ok(guest.s, { k: 'put', f: stand.id, i: 0 });
    // Chez l'invité, c'est immédiat ; chez l'hôte, après le réseau.
    expect(guest.s.state.furniture[stand.id].s[0].n).toBe(10);
    expect(host.s.state.furniture[stand.id].s[0].n).toBe(0);
    await pass(600);
    expect(host.s.state.furniture[stand.id].s[0]).toEqual({ p: 'soiree', n: 10 });
    expect(view(guest.s.state)).toEqual(view(host.s.state));
    // Chaque son n'est entendu qu'une fois.
    expect(heard.filter((e) => e.k === 'pose')).toHaveLength(10);
    expect(heard.filter((e) => e.k === 'prend')).toHaveLength(1);
    // Les commandes traitées ne traînent pas sur le serveur.
    expect(server.read(`rooms/${host.code}/lib/cmd`)).toBeNull();
  });

  it('deux joueurs attrapent le même carton : un seul l’a', async () => {
    const server = new Server();
    const host = await open(server);
    const guest = await enter(server, host.code, 'Basile');
    const pack = Object.values(host.s.state.boxes).find((b) => b.p === 'avenue')!;
    ok(host.s, { k: 'take', box: pack.id });
    ok(guest.s, { k: 'take', box: pack.id });
    await pass(600);
    expect(heldBox(host.s.state, 'p_hote')?.id).toBe(pack.id);
    expect(heldBox(guest.s.state, 'p_Basile')).toBeNull();
    expect(view(guest.s.state)).toEqual(view(host.s.state));
  });

  it('les positions arrivent et sont lissées', async () => {
    const server = new Server();
    const host = await open(server);
    const guest = await enter(server, host.code, 'Basile');
    for (let i = 0; i <= 20; i++) { host.s.setPose({ x: 2 + i * 0.1, z: 5, yaw: 1, pitch: 0, anim: 1 }); await pass(50); }
    const p = guest.s.poseOf('p_hote')!;
    expect(p.x).toBeGreaterThan(3.2);
    expect(p.x).toBeLessThanOrEqual(4);
    expect(p.anim).toBe(1);
    await pass(600);
    expect(guest.s.poseOf('p_hote')).toMatchObject({ x: 4, anim: 0 });
  });

  it('un invité qui disparaît rend son carton', async () => {
    const server = new Server();
    const host = await open(server);
    const guest = await enter(server, host.code, 'Basile');
    const pack = Object.values(host.s.state.boxes).find((b) => b.p === 'avenue')!;
    ok(guest.s, { k: 'take', box: pack.id });
    await pass(400);
    expect(host.s.state.boxes[pack.id].at.k).toBe('main');
    guest.c.cut();
    await pass(3500);
    expect(host.s.state.players.p_Basile).toBeUndefined();
    expect(host.s.state.boxes[pack.id].at.k).not.toBe('main');
  });

  it('si l’hôte disparaît, le plus ancien invité reprend ; à son retour, l’hôte devient invité', async () => {
    const server = new Server();
    const host = await open(server);
    const first = await enter(server, host.code, 'Basile');
    const second = await enter(server, host.code, 'Chloé');
    ok(host.s, { k: 'open' });
    await pass(4000);
    const clock = first.s.state.env.clock;
    expect(first.s.state.env.phase).toBe('ouvert');
    host.c.cut();
    await pass(5000);
    expect(first.s.role).toBe('hote');
    expect(second.s.role).toBe('invite');
    expect(first.s.state.env.clock).toBeGreaterThan(clock + 2);
    expect(Object.keys(second.s.state.players).sort()).toEqual(['p_Basile', 'p_Chloé']);
    expect(view(second.s.state)).toEqual(view(first.s.state));

    host.c.back();
    await pass(1500);
    expect(host.s.role).toBe('invite');
    expect(Object.keys(first.s.state.players).sort()).toEqual(['p_Basile', 'p_Chloé', 'p_hote']);
    expect(view(host.s.state)).toEqual(view(first.s.state));
    // Et ses actions comptent de nouveau.
    ok(host.s, { k: 'say', t: 'Me revoilà' });
    await pass(500);
    expect(first.s.state.players.p_hote.say?.t).toBe('Me revoilà');
  });

  it('on entend arriver et partir les autres', async () => {
    const server = new Server();
    const host = await open(server);
    const heard: Record<string, string[]> = { hote: [], b: [], c: [] };
    const listen = (s: Session, name: string) => s.onEvent((e) => { if (e.k === 'arrive' || e.k === 'depart') heard[name].push(`${e.k} ${e.t}`); });
    listen(host.s, 'hote');
    const b = await enter(server, host.code, 'Basile');
    listen(b.s, 'b');
    await pass(300);
    const c = await enter(server, host.code, 'Chloe');
    listen(c.s, 'c');
    await pass(300);
    expect(heard.hote.map((x) => x.split(' ')[1])).toEqual(['Basile', 'Chloe']);
    // Chacun n'apprend que l'arrivée des autres.
    expect(heard.b.map((x) => x.split(' ')[1])).toEqual(['Chloe']);
    c.s.leave();
    await pass(3500);
    for (const k of ['hote', 'b']) expect(heard[k][heard[k].length - 1]).toBe('depart Chloe a quitté le magasin.');
    // L'hôte s'en va à son tour : Basile l'apprend une seule fois, et reprend la main.
    host.s.leave();
    await pass(3000);
    expect(b.s.role).toBe('hote');
    expect(heard.b.filter((x) => x === 'depart Alix a quitté le magasin.')).toHaveLength(1);
  });

  it('l’hôte quitte proprement : la partie continue sans lui', async () => {
    const server = new Server();
    const host = await open(server);
    const guest = await enter(server, host.code, 'Basile');
    host.s.leave();
    await pass(3000);
    expect(guest.s.role).toBe('hote');
    expect(Object.keys(guest.s.state.players)).toEqual(['p_Basile']);
    guest.s.leave();
    await pass(200);
    expect(server.read(`rooms/${host.code}`)).toBeNull();
  });

  it('page rechargée : le menu sait qui joue encore, et on y retourne', async () => {
    const server = new Server();
    const host = await open(server);
    const guest = await enter(server, host.code, 'Basile');
    await pass(300);
    // Le navigateur de Basile se ferme d'un coup.
    guest.c.cut();
    guest.s.leave();
    await pass(300);
    expect(await whoIsIn(new Client(server), host.code)).toEqual(['Alix']);
    const back = await enter(server, host.code, 'Basile2');
    await pass(3500);
    expect(Object.keys(host.s.state.players).sort()).toEqual(['p_Basile2', 'p_hote']);
    expect(view(back.s.state)).toEqual(view(host.s.state));
    expect(await whoIsIn(new Client(server), 'ZZZZ')).toEqual([]);
  });

  it('la dernière salle est oubliée au bout de quelques heures', () => {
    const store = new Map<string, string>();
    vi.stubGlobal('localStorage', { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v) });
    expect(lastRoom()).toBeNull();
    rememberRoom('ABCD', 'Chez Net');
    expect(lastRoom()).toMatchObject({ code: 'ABCD', shop: 'Chez Net' });
    expect(lastRoom(Date.now() + ROOM_MEMORY_MS + 1)).toBeNull();
    store.set('lib_salle_v1', '{"code":"../x"}');
    expect(lastRoom()).toBeNull();
    vi.unstubAllGlobals();
  });

  it('tout le monde part au même moment : la salle s’efface quand même', async () => {
    const server = new Server();
    const host = await open(server);
    const all = [host, await enter(server, host.code, 'Basile'), await enter(server, host.code, 'Chloe')];
    await pass(500);
    for (const x of all) x.s.leave();
    await pass(400);
    expect(server.read(`rooms/${host.code}`)).toBeNull();
  });

  it('une coupure de l’hôte seul efface la salle, puis elle revient', async () => {
    const server = new Server();
    const host = await open(server);
    await pass(300);
    host.c.cut();
    expect(server.read(`rooms/${host.code}`)).toBeNull();
    await pass(1000);
    host.c.back();
    await pass(600);
    const guest = await enter(server, host.code, 'Basile');
    expect(view(guest.s.state)).toEqual(view(host.s.state));
  });

  it('à trois : signes, carton passé, « tope là » et matin qui attend tout le monde', async () => {
    const server = new Server();
    const host = await open(server);
    const b = await enter(server, host.code, 'Basile');
    const c = await enter(server, host.code, 'Chloe');
    const all = [host, b, c];
    await pass(1500);
    // L'hôte a lancé le défi, et tout le monde le voit.
    expect(host.s.state.defi).not.toBeNull();
    for (const x of all) expect(x.s.state.defi).toEqual(host.s.state.defi);

    const heard: GameEvent[] = [];
    c.s.onEvent((e) => heard.push(e));
    ok(b.s, { k: 'sign', id: 'caisse', x: 5, y: 1.5, z: 6 });
    await pass(600);
    for (const x of all) expect(x.s.state.players.p_Basile.sign).toMatchObject({ id: 'caisse', x: 5 });
    expect(heard.filter((e) => e.k === 'signe')).toHaveLength(1);

    const pack = Object.values(b.s.state.boxes).find((x) => x.p === 'soiree')!;
    ok(b.s, { k: 'take', box: pack.id });
    ok(b.s, { k: 'pass', to: 'p_Chloe' });
    expect(b.s.player.hold).toBeNull();
    await pass(600);
    for (const x of all) expect(heldBox(x.s.state, 'p_Chloe')?.id).toBe(pack.id);
    expect(heard.find((e) => e.k === 'passe')).toMatchObject({ by: 'p_Basile', to: 'p_Chloe' });
    ok(c.s, { k: 'drop', x: 3, z: 10.8, r: 0 });

    const xp = host.s.state.eco.xp;
    ok(b.s, { k: 'five', to: 'p_hote' });
    await pass(600);
    ok(host.s, { k: 'five', to: 'p_Basile' });
    await pass(600);
    expect(host.s.state.eco.xp).toBe(xp + 12);
    expect(c.s.state.stats.fives).toBe(1);

    ok(c.s, { k: 'job', id: 'accueil' });
    host.s.state.env.phase = 'soir';
    host.s.state.customers = {};
    ok(host.s, { k: 'endDay' });
    await pass(600);
    for (const x of all) expect(x.s.state.report?.team).toHaveLength(3);
    ok(host.s, { k: 'nextDay' });
    ok(b.s, { k: 'nextDay' });
    await pass(600);
    for (const x of all) expect(x.s.state.env).toMatchObject({ day: 1, phase: 'bilan' });
    // Chloé ferme son ordinateur sans dire au revoir : les autres n'attendent plus.
    c.c.cut();
    sessions.splice(sessions.findIndex((x) => x.s === c.s), 1);
    await pass(4500);
    for (const x of [host, b]) expect(x.s.state.env).toMatchObject({ day: 2, phase: 'matin' });
    expect(view(b.s.state)).toEqual(view(host.s.state));
  });

  it('mauvais code, salle pleine', async () => {
    const server = new Server();
    const c = new Client(server);
    sessions.push({ s: idle, c });
    await expect(until(Session.join('ABC', { backend: c, profile: who('X'), now }))).rejects.toThrow('4 lettres');
    await expect(until(Session.join('ABCD', { backend: c, profile: who('X'), now }))).rejects.toBeInstanceOf(JoinError);
    const host = await open(server);
    for (const n of ['B', 'C', 'D', 'E', 'F']) await enter(server, host.code, n);
    await expect(until(Session.join(host.code, { backend: c, profile: who('E'), now }))).rejects.toThrow('complète');
  });
});
