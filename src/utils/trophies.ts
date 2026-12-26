import { tx } from '../lib/theme';
import type { HistoryEntry, Player } from '../types';

export interface Trophy {
  id: string;
  emoji: string;
  title: string;
  desc: string;
  winners: string[];
  detail: string;
}

const VOTE_KINDS = new Set(['vote_classic', 'vote_double', 'dossier']);

/** Ids ayant la valeur extrême (égalités incluses). */
function best(scores: Record<string, number>, mode: 'max' | 'min'): { ids: string[]; value: number } {
  const entries = Object.entries(scores);
  if (!entries.length) return { ids: [], value: 0 };
  const value = mode === 'max' ? Math.max(...entries.map(([, v]) => v)) : Math.min(...entries.map(([, v]) => v));
  return { ids: entries.filter(([, v]) => v === value).map(([id]) => id), value };
}

const plural = (n: number, word: string) => `${n} ${word}${n > 1 && !word.endsWith('s') ? 's' : ''}`;

/**
 * Trophées de fin calculés à partir de `history`.
 * Seuls les trophées ayant un gagnant pertinent sont renvoyés.
 */
export function computeTrophies(history: HistoryEntry[], players: Record<string, Player>): Trophy[] {
  const ids = Object.keys(players);
  const exists = (id: string) => ids.includes(id);
  const votes = history.filter((h) => VOTE_KINDS.has(h.kind));
  const trophies: Trophy[] = [];
  const push = (t: Omit<Trophy, 'winners' | 'detail'>, r: { ids: string[]; value: number }, detail: string, ok = true) => {
    if (ok && r.ids.length && r.ids.length < ids.length) trophies.push({ ...t, winners: r.ids, detail });
  };

  if (votes.length) {
    const inMajority: Record<string, number> = {};
    const received: Record<string, number> = {};
    const participated = new Set<string>();
    const blackSheep: Record<string, number> = {};
    const sniper: Record<string, number> = {};
    for (const id of ids) received[id] = 0;

    for (const h of votes) {
      const targets = h.targets ?? {};
      const counts: Record<string, number> = {};
      for (const t of Object.values(targets)) counts[t] = (counts[t] ?? 0) + 1;
      const max = Math.max(0, ...Object.values(counts));
      for (const [voter, target] of Object.entries(targets)) {
        if (!exists(voter)) continue;
        participated.add(voter);
        if (h.majorityIds?.includes(target)) inMajority[voter] = (inMajority[voter] ?? 0) + 1;
        if (exists(target)) received[target] = (received[target] ?? 0) + 1;
        // Seul contre tous : seul à désigner cette personne alors qu'une majorité se dégage.
        if (counts[target] === 1 && max >= 2) blackSheep[voter] = (blackSheep[voter] ?? 0) + 1;
        const duo = players[voter]?.duoId;
        if (duo && duo !== 'Solo' && exists(target) && target !== voter && players[target].duoId === duo)
          sniper[voter] = (sniper[voter] ?? 0) + 1;
      }
    }

    const telepathe = best(inMajority, 'max');
    push({ id: 'telepathe', emoji: '🔮', title: 'Le Télépathe', desc: 'Toujours aligné sur la majorité' }, telepathe,
      plural(telepathe.value, 'vote') + ' dans la majorité', telepathe.value > 0);
    const ennemi = best(received, 'max');
    push({ id: 'ennemi', emoji: '🎯', title: "L'Ennemi Public n°1", desc: 'Le plus désigné de la soirée' }, ennemi,
      plural(ennemi.value, 'vote') + ' reçus', ennemi.value > 0);
    const ange = best(Object.fromEntries(ids.filter((id) => participated.has(id)).map((id) => [id, received[id]])), 'min');
    push({ id: 'ange', emoji: '😇', title: "L'Ange de la Maison", desc: 'Le moins désigné' }, ange, plural(ange.value, 'vote') + ' reçus');
    const mouton = best(blackSheep, 'max');
    push({ id: 'mouton', emoji: '🐑', title: 'Le Mouton Noir', desc: 'Seul contre tous' }, mouton, plural(mouton.value, 'fois'), mouton.value > 0);
    const sn = best(sniper, 'max');
    push({ id: 'sniper', emoji: '🔫', title: 'Le Sniper Familial', desc: 'A le plus voté contre son équipe' }, sn, plural(sn.value, 'vote'), sn.value > 0);

    // Duos : votes identiques.
    const duos: Record<string, string[]> = {};
    for (const [id, p] of Object.entries(players)) if (p.duoId && p.duoId !== 'Solo') (duos[p.duoId] ??= []).push(id);
    const ratios: Record<string, number> = {};
    const pairOf: Record<string, string[]> = {};
    for (const [duo, members] of Object.entries(duos)) {
      if (members.length !== 2) continue;
      const [a, b] = members;
      let both = 0;
      let same = 0;
      for (const h of votes) {
        const ta = h.targets?.[a];
        const tb = h.targets?.[b];
        if (ta && tb) {
          both++;
          if (ta === tb) same++;
        }
      }
      if (both) {
        ratios[duo] = same / both;
        pairOf[duo] = members;
      }
    }
    const duoKeys = Object.keys(ratios);
    if (duoKeys.length) {
      const fus = best(ratios, 'max');
      const pct = (v: number) => `${Math.round(v * 100)} % de votes identiques`;
      if (duoKeys.length === 1 ? fus.value >= 0.5 : true)
        trophies.push({ id: 'fusionnel', emoji: '💞', title: 'Le Duo Fusionnel', desc: 'Les mêmes votes, toujours',
          winners: fus.ids.flatMap((d) => pairOf[d]), detail: `${fus.ids.join(', ')} · ${pct(fus.value)}` });
      const etr = best(ratios, 'min');
      if (duoKeys.length === 1 ? etr.value < 0.5 : etr.value < fus.value)
        trophies.push({ id: 'etrangers', emoji: '🙈', title: 'Les Deux Étrangers', desc: 'Jamais d’accord',
          winners: etr.ids.flatMap((d) => pairOf[d]), detail: `${etr.ids.join(', ')} · ${pct(etr.value)}` });
    }
  }

  // Pinocchio d'or : joueurs piégés au Grand Bluff.
  const fooled: Record<string, number> = {};
  for (const h of history) {
    if (h.kind !== 'bluff') continue;
    for (const [id, n] of Object.entries(h.votesReceived ?? {})) if (exists(id)) fooled[id] = (fooled[id] ?? 0) + n;
  }
  const pin = best(fooled, 'max');
  push({ id: 'pinocchio', emoji: '🤥', title: 'Le Pinocchio d’or', desc: 'Le plus grand menteur de la soirée' }, pin,
    `${plural(pin.value, 'joueur')} piégé${pin.value > 1 ? 's' : ''}`, pin.value > 0);

  // Compas dans l'œil : le plus souvent le plus proche à l'Estimation.
  const closest: Record<string, number> = {};
  for (const h of history) if (h.kind === 'estimate') for (const id of h.majorityIds ?? []) if (exists(id)) closest[id] = (closest[id] ?? 0) + 1;
  const eye = best(closest, 'max');
  push({ id: 'compas', emoji: '🎯', title: 'Le Compas dans l’œil', desc: 'Le meilleur en estimation' }, eye, `${eye.value} fois le plus proche`, eye.value > 0);

  // Plume du Réveillon : justifications écrites.
  const plume: Record<string, number> = {};
  for (const h of history) for (const id of Object.keys(h.comments ?? {})) if (exists(id)) plume[id] = (plume[id] ?? 0) + 1;
  const pl = best(plume, 'max');
  push({ id: 'plume', emoji: '🪶', title: tx('La Plume du Réveillon'), desc: 'Le roi des justifications' }, pl, plural(pl.value, 'justification'), pl.value > 0);

  // Le Rapide / L'Escargot : temps moyen de réponse (au moins la moitié des questions).
  const times: Record<string, number[]> = {};
  for (const h of history) for (const [id, ms] of Object.entries(h.responseMs ?? {})) if (exists(id)) (times[id] ??= []).push(ms);
  const minAnswers = Math.max(1, Math.ceil(history.length / 2));
  const avg = Object.fromEntries(
    Object.entries(times).filter(([, l]) => l.length >= minAnswers).map(([id, l]) => [id, l.reduce((a, b) => a + b, 0) / l.length]),
  );
  if (Object.keys(avg).length >= 2) {
    const fast = best(avg, 'min');
    const slow = best(avg, 'max');
    const sec = (ms: number) => `${(ms / 1000).toFixed(1).replace('.', ',')} s en moyenne`;
    push({ id: 'rapide', emoji: '⚡', title: 'Le Rapide', desc: 'Dégaine plus vite que son ombre' }, fast, sec(fast.value));
    if (slow.value > fast.value)
      push({ id: 'escargot', emoji: '🐌', title: "L'Escargot", desc: 'Prend le temps de la réflexion' }, slow, sec(slow.value));
  }
  return trophies;
}
