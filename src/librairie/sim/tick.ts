/** Un pas de simulation : seul l'hôte l'exécute, les autres reçoivent le résultat. */
import { CLOSE_AT, levelOf } from '../data/progression';
import { LICENCES } from '../data/products';
import { PROFILES } from '../data/people';
import { JOB_PATIENCE } from '../data/team';
import { skill } from './skills';
import { squareSum } from './square';
import { welcome } from './checkout';
import { giveUp, queueSpots, resetTill, spawnCustomer, updateCustomer } from './customers';
import { closeShop, nextDay, receive } from './day';
import { crowdMax, happening, nextArrival } from './demand';
import { inspect } from './inspection';
import { checkTrophies } from './trophies';
import { TUTORIAL, goalText, goalValue } from './goals';
import { shortEuros } from './money';
import type { Rnd } from './rng';
import { arrival, emit, onlinePlayers } from './state';
import { updateStaff } from './staff';
import { jobOf, notReady, teamChallenge } from './team';
import type { GameState } from './types';

const EVENING_MAX = 21 * 60;

export function tick(s: GameState, dt: number, rnd: Rnd) {
  const { env } = s;
  if (env.phase === 'bilan') {
    // Le dernier qui lisait encore le bilan vient de partir : on n'attend plus personne.
    if (onlinePlayers(s).length && !notReady(s).length) nextDay(s);
    return;
  }
  env.clock += dt;
  if (env.phase === 'ouvert') env.minute += dt;
  else if (env.phase === 'soir') env.minute = Math.min(EVENING_MAX, env.minute + dt * 0.6);
  else env.minute = Math.min(6 * 60 + 58, env.minute + dt * 0.08);

  for (const o of Object.values(s.orders))
    if (env.clock >= o.at) {
      receive(s, o.id);
      emit(s, 'camion', { t: 'Livraison ! Les cartons sont devant la vitrine.' });
    }

  // Une fois par seconde : un trophée est peut-être tombé.
  if (Math.floor(env.clock) !== Math.floor(env.clock - dt)) checkTrophies(s);

  if (env.phase === 'ouvert') {
    const news = happening(s);
    // Un groupe débarque : ils entrent l'un derrière l'autre.
    if (news?.rush && env.rush < news.rush.n && env.minute >= news.rush.at + (env.rush * news.rush.during) / news.rush.n && Object.keys(s.customers).length < crowdMax(s) + 5) {
      if (!env.rush) emit(s, 'evenement', { t: news.text });
      env.rush++;
      spawnCustomer(s, rnd, news.rush.type);
    }
    if (news?.check && !env.rush && env.minute >= news.check) { env.rush = 1; inspect(s); }
    if (env.minute >= CLOSE_AT) closeShop(s);
    else if (env.clock >= env.nextCustomer) {
      if (Object.keys(s.customers).length < crowdMax(s)) spawnCustomer(s, rnd);
      else s.stats.full++;
      env.nextCustomer = env.clock + nextArrival(s, rnd);
    }
  }

  for (const c of Object.values(s.customers)) updateCustomer(s, c, rnd);
  for (const t of Object.values(s.tills)) {
    t.queue = t.queue.filter((id) => s.customers[id]);
    if (t.by && !s.players[t.by] && !s.staff[t.by]) t.by = null;
    if (t.c && !s.customers[t.c]) resetTill(t);
    if (!t.c) {
      // Le premier est arrivé devant le comptoir : à lui.
      const c = s.customers[t.queue[0]];
      if (!c || (c.move && env.clock < arrival(c.move))) continue;
      const [x, z] = queueSpots(s, t.id)[0];
      if (Math.hypot(c.x - x, c.z - z) < 0.1) welcome(s, t, c);
    } else {
      const c = s.customers[t.c];
      const waited = env.clock - t.since;
      if (waited > PROFILES[c.type].patience * (1 + skill(s, 'sourire') + squareSum(s, 'patience')) * (t.by ? 2.4 : 1) * (jobOf(s, t.by) === 'caisse' ? JOB_PATIENCE : 1)) giveUp(s, c, rnd);
    }
  }
  for (const st of Object.values(s.staff)) updateStaff(s, st, rnd);

  for (const g of s.goals)
    if (!g.done && goalValue(s.stats, g) >= g.n) {
      g.done = true;
      s.eco.xp += g.xp;
      s.eco.money += g.cash;
      s.stats.other += g.cash;
      emit(s, 'objectif', { t: `Objectif réussi : ${goalText(g)}. +${shortEuros(g.cash)} et ${g.xp} XP.` });
    }
  teamChallenge(s);
  while (s.tuto >= 0 && s.tuto < TUTORIAL.length && TUTORIAL[s.tuto].done(s)) s.tuto++;
  if (s.tuto >= TUTORIAL.length) s.tuto = -1;

  const level = levelOf(s.eco.xp);
  if (level > s.eco.lvl) {
    s.eco.lvl = level;
    const fresh = LICENCES.filter((l) => l.level === level).map((l) => l.name);
    emit(s, 'niveau', { v: level, t: `Niveau ${level} ! +1 point de compétence.${fresh.length ? ` Nouveau : ${fresh.join(', ')}.` : ''}` });
  }
}
