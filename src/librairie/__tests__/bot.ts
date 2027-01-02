/** Robot-joueur : il tient la librairie tout seul, pour tester le moteur et régler l'équilibrage. */
import { DECORS, type DecorPart, decorKey } from '../data/decor';
import { FURNITURE, type FurnitureId, furnitureDef } from '../data/furniture';
import { LICENCES, PRODUCTS, licence, product } from '../data/products';
import { PROJECTS } from '../data/square';
import { EXTENSIONS, LOAN, STAFF_ROLES, type StaffRole } from '../data/progression';
import { COUNTER_REACH, behindCounter } from '../sim/reach';
import { customerAge } from '../sim/customers';
import { apply, orderCost, placementError } from '../sim/commands';
import { requestFor, stillWanted } from '../sim/requests';
import type { Rnd } from '../sim/rng';
import { cashToKeep } from '../sim/advice';
import { learnable, rankOf } from '../sim/skills';
import { paidFor, projectLock } from '../sim/square';
import { staffMax } from '../sim/staff';
import { shopWidth } from '../sim/space';
import { allSlots, charm, charmMax, hasLicence, heldBox, level, newPlayer, sellable, slotRefusal, stockOf } from '../sim/state';
import { tick } from '../sim/tick';
import type { Command, GameState, Quarter } from '../sim/types';

export interface BotOptions {
  /** 1 = bon joueur ; 2 = deux fois plus lent. */
  slow?: number;
  staff?: boolean;
  /** `false` : n'apprend rien, ne décore pas et ignore les voisins. */
  extras?: boolean;
  pid?: string;
  /** Marge demandée sur les prix libres (1 = prix conseillé). */
  markup?: number;
  errors?: string[];
}

export class Bot {
  private busy = 0;
  private managed = -99;
  private s: GameState;
  private pid: string;
  private slow: number;
  private opts: BotOptions;

  constructor(s: GameState, opts: BotOptions = {}) {
    this.s = s;
    this.opts = opts;
    this.pid = opts.pid ?? 'bot';
    this.slow = opts.slow ?? 1;
    s.players[this.pid] ??= newPlayer(this.pid, this.pid, '#fff', null);
  }

  private do(cmd: Command, must = true): boolean {
    const r = apply(this.s, this.pid, cmd);
    if (!r.ok && must) this.opts.errors?.push(`j${this.s.env.day} ${this.s.env.phase} ${JSON.stringify(cmd)} : ${r.why}`);
    return r.ok;
  }
  private wait(seconds: number) { this.busy = this.s.env.clock + seconds * this.slow; }

  act() {
    const { s, pid } = this;
    if (s.env.phase === 'bilan') { this.do({ k: 'nextDay', now: true }); this.busy = 0; return; }
    if (s.env.clock < this.busy) return;
    if (s.env.phase !== 'matin' && this.serve()) return;
    if (s.env.clock > this.managed + 25) { this.managed = s.env.clock; this.manage(); }
    if (this.stock()) return;
    const arriving = Object.keys(s.orders).length > 0;
    if (s.env.phase === 'matin' && !arriving) { this.do({ k: 'open' }); return this.wait(1); }
    if (s.env.phase === 'soir' && !Object.keys(s.customers).length) { this.do({ k: 'leaveTill' }); this.do({ k: 'endDay' }); return; }
    if (!s.players[pid].till && s.env.phase === 'ouvert' && !heldBox(s, pid)) {
      const free = Object.values(s.tills).find((t) => !t.by || t.by === pid);
      if (free) { this.do({ k: 'till', f: free.id }); this.wait(2); }
    }
  }

  private serve(): boolean {
    const { s, pid } = this;
    const mine = s.players[pid].till;
    const waiting = Object.values(s.tills).find((t) => (t.c || t.queue.length) && (!t.by || t.by === pid));
    if (!waiting || heldBox(s, pid)) return false;
    if (mine !== waiting.id) { this.do({ k: 'till', f: waiting.id }); this.wait(2.5); return true; }
    const c = waiting.c && s.customers[waiting.c];
    if (!c) { this.wait(0.3); return true; }
    if (waiting.step === 'scan') { this.do({ k: 'scan', i: waiting.items.findIndex((i) => !i.s) }); this.wait(0.7); return true; }
    if (waiting.step === 'demande' && waiting.ask) {
      if (waiting.ask.k === 'colis') {
        const n = waiting.ask.n;
        const parcel = Object.values(s.parcels).find((p) => p.n === n);
        this.do({ k: 'leaveTill' });
        if (parcel && this.do({ k: 'parcel', id: parcel.id })) this.do({ k: 'giveParcel', f: waiting.id });
        else { this.do({ k: 'till', f: waiting.id }); this.do({ k: 'refuse' }); }
        this.wait(7);
        return true;
      }
      const p = product(waiting.ask.p);
      if (p.adult && customerAge(s, c) < 18) this.do({ k: 'refuse' });
      else if (!(behindCounter(s, waiting.id)[p.id] > 0)) this.do({ k: 'refuse' });
      else this.do({ k: 'give', p: p.id });
      this.wait(p.adult ? 3 : 1.5);
      return true;
    }
    if (waiting.step === 'paiement') {
      if (waiting.pay === 'carte') { this.do({ k: 'card', v: waiting.due }); this.wait(2.4); } else { this.do({ k: 'change', v: waiting.given - waiting.due }); this.wait(4.5); }
      return true;
    }
    return false;
  }

  /** Pose le carton tenu : dans un rayonnage, sinon par terre en réserve, puis n'importe où dans la salle. */
  private putDown() {
    const { s } = this;
    for (const f of Object.values(s.furniture)) if (f.t === 'rack') for (let i = 0; i < 9; i++) if (this.do({ k: 'rack', f: f.id, i }, false)) return;
    for (let i = 0; i < 40; i++) if (this.do({ k: 'drop', x: 2.5 + (i % 6) * 0.55, z: -0.7 - Math.floor(i / 6) * 0.45, r: 0 }, false)) return;
    for (let z = 1; z < 8; z += 0.5) for (let x = 0.5; x < shopWidth(s.eco.size) - 0.4; x += 0.5) if (this.do({ k: 'drop', x, z, r: 0 }, false)) return;
    this.opts.errors?.push(`j${s.env.day} nulle part où poser un carton`);
  }

  /** Remplit l'emplacement le plus vide pour lequel il reste un carton. */
  private stock(): boolean {
    const { s, pid } = this;
    const held = heldBox(s, pid);
    if (held) { if (held.n) this.putDown(); else this.do({ k: 'trash' }); this.wait(4); return true; }
    const open = s.env.phase === 'ouvert';
    for (const b of Object.values(s.boxes)) {
      if (b.at.k === 'main' || !b.n) continue;
      // Un voisin attend cet article : direction le vélo du coursier.
      if (this.opts.extras !== false && requestFor(s, b.p)) {
        if (s.players[pid].till) this.do({ k: 'leaveTill' });
        if (!this.do({ k: 'take', box: b.id }, false)) continue;
        let k = 0;
        while (heldBox(s, pid)?.n && requestFor(s, b.p)) { this.do({ k: 'load' }); k++; }
        if (heldBox(s, pid)?.n) this.putDown();
        this.wait(11 + k * 0.2);
        return true;
      }
      const slots = allSlots(s).filter((r) => !slotRefusal(r.f, r.i, b.p));
      const same = slots.find((r) => r.slot.p === b.p);
      const displayed = allSlots(s).some((r) => r.slot.p === b.p);
      const target = same ?? (displayed ? undefined : slots.find((r) => !r.slot.p) ?? slots[0]);
      if (!target) continue;
      if (open && same && same.slot.n > 5) continue;
      if (s.players[pid].till) this.do({ k: 'leaveTill' });
      if (!this.do({ k: 'take', box: b.id }, false)) continue;
      let n = 0;
      while (b.n > 0 && !slotRefusal(target.f, target.i, b.p)) { this.do({ k: 'put', f: target.f.id, i: target.i }); n++; }
      if (b.n > 0) {
        const again = allSlots(s).find((r) => r.slot.p === b.p && !slotRefusal(r.f, r.i, b.p));
        if (again) while (b.n > 0 && !slotRefusal(again.f, again.i, b.p)) { this.do({ k: 'put', f: again.f.id, i: again.i }); n++; }
      }
      if (b.n > 0) this.putDown();
      this.wait(6 + n * 0.17);
      return true;
    }
    return false;
  }

  private place(t: FurnitureId): boolean {
    const { s } = this;
    const w = shopWidth(s.eco.size);
    const back = t === 'rack';
    const quarters: Quarter[] = [0, 1, 3, 2];
    // L'armoire de comptoir ne sert qu'à côté d'une caisse.
    const tills = Object.keys(s.tills).map((id) => s.furniture[id]);
    const near = (x: number, z: number) => t !== 'armoire' || tills.some((f) => Math.hypot(f.x - x, f.z - z) <= COUNTER_REACH);
    for (const r of quarters)
      for (let z = back ? -3.7 : 0.3; z < (back ? -0.3 : 8.3); z += 0.25)
        for (let x = 0.25; x < (back ? 5.6 : w - 0.2); x += 0.25)
          if (near(x, z) && !placementError(s, t, x, z, r)) return this.do({ k: 'build', t, x, z, r });
    return false;
  }

  private manage() {
    const { s } = this;
    const reserve = 9000 + level(s) * 1500;
    if (s.eco.money < 4000 && level(s) >= LOAN.level && !s.eco.loan) this.do({ k: 'loan' });
    for (const l of LICENCES) if (!hasLicence(s, l.id) && level(s) >= l.level && s.eco.money > l.price + reserve) this.do({ k: 'licence', id: l.id });
    const bigger = EXTENSIONS[s.eco.size + 1];
    if (bigger && level(s) >= bigger.level && s.eco.money > bigger.price + reserve) this.do({ k: 'extend' });
    if (this.opts.staff !== false)
      for (const role of Object.keys(STAFF_ROLES) as StaffRole[]) {
        const r = STAFF_ROLES[role];
        const team = Object.values(s.staff).filter((x) => x.role === role).length;
        // Un deuxième caissier dès qu'il y a un deuxième comptoir, un deuxième rayonniste quand les affaires tournent.
        const wanted = role === 'caissier' ? Object.keys(s.tills).length : level(s) >= 22 ? 2 : 1;
        if (level(s) >= r.level && team < Math.min(wanted, staffMax(s, role)) && s.eco.money > r.hire + reserve * 2) this.do({ k: 'hire', role });
      }
    // La file déborde : un comptoir de plus.
    const tills = Object.values(s.tills);
    if (tills.length < 3 && level(s) >= furnitureDef('comptoir').level && tills.reduce((n, t) => n + t.queue.length, 0) / tills.length >= 5 && s.eco.money > furnitureDef('comptoir').price + reserve) this.place('comptoir');
    const stock = stockOf(s);
    const free = (p: string) => allSlots(s).some((r) => !r.slot.p && !slotRefusal(r.f, r.i, p));
    const want: Partial<Record<string, FurnitureId>> = { presse: 'murmag', sec: 'etagere', froid: 'frigo', cartes: 'tourniquet', livres: 'bibliotheque', comptoir: 'armoire', chaud: 'cafetiere', gel: 'congelateur', frais: 'vitrine', fleurs: 'etal' };
    const needed = new Set<FurnitureId>();
    const lines: [string, number][] = [];
    let budget = s.eco.money - reserve / 2;
    for (const p of sellable(s)) {
      const e = stock[p.id];
      if (!e?.displayed && !free(p.id)) { const t = want[p.store]; if (t) needed.add(t); continue; }
      // Le bras droit commande déjà le matin ce qui part vite.
      if (p.daily || (s.eco.auto && rankOf(s, 'adjoint') && e?.displayed)) continue;
      const have = (e?.shelf ?? 0) + (e?.boxes ?? 0) + (e?.ordered ?? 0);
      const sold = Math.max(s.stats.sold[p.id] ?? 0, 2);
      if (have < Math.max(p.box * 0.6, sold * 1.1) && budget > p.cost * p.box) { lines.push([p.id, 1]); budget -= p.cost * p.box; }
    }
    if (this.opts.extras !== false) {
      // Ce que les voisins attendent et qui manque en réserve.
      for (const r of s.requests) for (const { p, n } of stillWanted(r)) {
        const have = (stock[p.id]?.boxes ?? 0) + (stock[p.id]?.ordered ?? 0);
        if (have < n && !lines.some(([id]) => id === p.id) && budget > p.cost * p.box) { const k = Math.ceil((n - have) / p.box); lines.push([p.id, k]); budget -= p.cost * p.box * k; }
      }
      const next = learnable(s).sort((a, b) => a.cost - b.cost)[0];
      if (next) this.do({ k: 'learn', id: next.id });
      for (const part of Object.keys(DECORS) as DecorPart[]) {
        const x = DECORS[part].styles.find((d) => !s.decor.owned.includes(decorKey(part, d.id)) && d.price && d.level <= level(s) && s.eco.money > d.price + reserve * 2);
        if (x) { this.do({ k: 'decor', part, id: x.id }); break; }
      }
      // La place passe après les rayons et les travaux, et jamais avec l'argent des commandes de demain.
      const project = PROJECTS.find((x) => paidFor(s, x.id) < x.cost && !projectLock(s, x, level(s)));
      const later = LICENCES.some((l) => !hasLicence(s, l.id) && level(s) >= l.level) || (bigger && level(s) >= bigger.level);
      if (project && !later) {
        const left = project.cost - paidFor(s, project.id);
        const v = Math.min(left, s.eco.money - reserve * 2 - cashToKeep(s));
        if (v >= 50_000 || v === left) this.do({ k: 'fund', id: project.id, v });
      }
      const pretty = FURNITURE.find((d) => d.kind === 'deco' && d.level <= level(s) && s.eco.money > d.price + reserve * 2.5 && !Object.values(s.furniture).some((x) => x.t === d.id));
      if (pretty && charm(s) < charmMax(s)) this.place(pretty.id);
    }
    if (lines.length && s.eco.money > orderCost(s, lines).total) this.do({ k: 'order', lines });
    for (const t of needed) if (level(s) >= furnitureDef(t).level && s.eco.money > furnitureDef(t).price + reserve) { if (!this.place(t)) this.opts.errors?.push(`j${s.env.day} pas de place pour ${t}`); break; }
    const racks = Object.values(s.furniture).filter((f) => f.t === 'rack').length;
    if (Object.keys(s.boxes).length > racks * 9 && racks < 3 && s.eco.money > 20000) this.place('rack');
    for (const p of PRODUCTS) {
      if (this.opts.markup && !p.fixed && hasLicence(s, licence(p.licence).id)) this.do({ k: 'price', p: p.id, v: Math.round(p.price * this.opts.markup) });
      if (!p.daily || !hasLicence(s, p.licence)) continue;
      // Adapte les journaux à la demande de la veille.
      const sold = s.stats.sold[p.id] ?? 0;
      const gone = stock[p.id] && !stock[p.id].shelf && !stock[p.id].boxes && sold > 0;
      if (gone && s.env.minute > 660) this.do({ k: 'sub', p: p.id, n: Math.max(s.subs[p.id] ?? 0, Math.min(40, sold + 5)) });
      else if (s.env.phase === 'soir' && sold < (s.subs[p.id] ?? 0) * 0.5) this.do({ k: 'sub', p: p.id, n: Math.max(5, Math.ceil((sold * 1.3) / 5) * 5) });
    }
  }
}

/** Joue jusqu'au matin du jour `day`. `watch` est appelé à chaque pas. */
export function playUntil(s: GameState, day: number, bots: Bot[], rnd: Rnd, watch?: (s: GameState) => void, dt = 0.1) {
  let guard = 0;
  while (s.env.day < day) {
    tick(s, dt, rnd);
    for (const b of bots) b.act();
    watch?.(s);
    if (++guard > (day * 2400) / dt) throw new Error(`Partie bloquée au jour ${s.env.day}, phase ${s.env.phase}, ${Object.keys(s.customers).length} clients`);
  }
}
