import { describe, expect, it } from 'vitest';
import type { CityId } from '../data/cities';
import { LICENCES } from '../data/products';
import { euros } from '../sim/money';
import { seeded } from '../sim/rng';
import { pointsEarned, pointsSpent } from '../sim/skills';
import { charm, level, newGame } from '../sim/state';
import { Bot, playUntil } from './bot';

/**
 * Tableau d'équilibrage :
 * VITE_BALANCE=namur,1,1 npx vitest run src/librairie/__tests__/balance.test.ts --reporter=verbose --disable-console-intercept
 * (ville, lenteur du joueur, prix ; plusieurs cas séparés par « ; » ; VITE_DAYS change le nombre de jours)
 */
const SHOW: string = import.meta.env.VITE_BALANCE ?? '';
const DAYS = Number(import.meta.env.VITE_DAYS) || (SHOW ? 22 : 7);

describe('équilibrage', () => {
  const cases = (SHOW || 'namur,1,1').split(';').map((c) => c.split(',')).map(([city, slow, markup]) => [city as CityId, Number(slow), Number(markup)] as const);
  for (const [city, slow, markup] of cases)
    it(`${city}, lenteur ${slow}, prix ×${markup}`, () => {
      const s = newGame({ id: 'essai', name: 'Essai', city, start: '2027-01-04', seed: `graine-${city}` });
      const errors: string[] = [];
      const bot = new Bot(s, { slow, markup, errors });
      const rnd = seeded(`partie-${city}`);
      const rows: string[] = [];
      let last = 0;
      playUntil(s, DAYS + 1, [bot], rnd, (x) => {
        if (!x.report || x.report.day === last) return;
        last = x.report.day;
        const r = x.report;
        rows.push(`j${String(r.day).padStart(2)} niv ${String(level(x)).padStart(2)} ${euros(r.money).padStart(12)} ventes ${euros(r.sales).padStart(11)} net ${euros(r.net).padStart(10)} invest ${euros(r.invest).padStart(10)} clients ${r.served}/${r.visitors} perdus ${r.lost} rép ${r.rep.toFixed(0)} manque ${r.missing.slice(0, 2).join(',')} lic ${x.eco.licences.length}/${LICENCES.length} taille ${x.eco.size} staff ${Object.keys(x.staff).length} cartons ${Object.keys(x.boxes).length} pts ${pointsSpent(x)}/${pointsEarned(x)} tro ${Object.keys(x.trophies).length} vois ${x.totals.requests ?? 0} déco ${x.decor.owned.length} amb ${charm(x)}`);
      }, 0.2);
      if (SHOW) console.log(`\n${city} (lenteur ${slow}, prix ×${markup})\n${rows.join('\n')}\nErreurs : ${errors.length}\n${errors.slice(0, 12).join('\n')}`);
      expect(errors).toEqual([]);
      expect(level(s)).toBeGreaterThan(SHOW ? 8 : 3);
    }, 120000);
});
