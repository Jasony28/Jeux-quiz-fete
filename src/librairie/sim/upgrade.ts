/** Une partie enregistrée avant une mise à jour reçoit ce qui lui manque. */
import { DEFAULT_DECOR } from '../data/decor';
import { STAFF_BASE, STAFF_LOOKS } from '../data/people';
import { findProduct } from '../data/products';
import { emptyStats } from './state';
import type { GameState } from './types';

/** Tenues d'employés de la première version : numérotées juste après les sept premiers types de clients. */
const OLD_STAFF = 49;

export function upgrade(s: GameState): GameState {
  s.env = { ...s.env, promo: s.env.promo ?? null, rush: s.env.rush ?? 0, visits: s.env.visits ?? [] };
  s.eco = { ...s.eco, auto: s.eco.auto ?? true, cashed: s.eco.cashed ?? 0 };
  s.stats = { ...emptyStats(s.eco.rep), ...s.stats };
  for (const p of Object.values(s.stats.players)) for (const k of ['passed', 'loaded', 'shooed', 'signs', 'tips'] as const) p[k] ??= 0;
  if (s.report) { s.report.full ??= 0; s.report.team ??= []; }
  s.defi ??= null;
  s.skills ??= {};
  s.trophies ??= {};
  s.requests ??= [];
  s.decor ??= { ...DEFAULT_DECOR, owned: [] };
  s.square ??= {};
  s.books ??= [];
  // Les journées déjà vécues comptent pour les trophées.
  s.totals ??= {
    served: s.history.reduce((n, d) => n + d.served, 0), sales: s.history.reduce((n, d) => n + d.sales, 0), best: s.history.reduce((n, d) => Math.max(n, d.sales), 0),
    days: s.env.phase === 'bilan' ? s.env.day : s.env.day - 1,
  };
  for (const st of Object.values(s.staff)) if (st.look < STAFF_BASE) st.look = STAFF_BASE + (((st.look - OLD_STAFF) % STAFF_LOOKS) + STAFF_LOOKS) % STAFF_LOOKS;
  // Un article retiré du catalogue ne doit pas empêcher de jouer.
  for (const f of Object.values(s.furniture)) for (const x of f.s) if (x.p && !findProduct(x.p)) { x.p = null; x.n = 0; }
  for (const b of Object.values(s.boxes)) if (!findProduct(b.p)) delete s.boxes[b.id];
  for (const p of Object.keys(s.subs)) if (!findProduct(p)) delete s.subs[p];
  s.requests = s.requests.filter((r) => r.lines.every((l) => findProduct(l.p)));
  return s;
}
