import { POISON_STAKE, WHEEL_EVENTS } from '../config/gameConfig';
import { isQuizMode } from '../data';
import { tx } from '../lib/theme';
import type { Bet, GameMode, ModifierId, PlayerResult, QuestionKind } from '../types';

/** Événements de la roue compatibles avec un mode. */
export function wheelEventsFor(mode: GameMode | null | undefined): ModifierId[] {
  if (!mode) return [];
  const quiz = isQuizMode(mode);
  return WHEEL_EVENTS.filter((e) => e.modes === 'all' || (e.modes === 'quiz') === quiz)
    // Au Grand Bluff, tout l'intérêt est de voir qui s'est fait piéger ; à l'Estimation, il n'y a pas de vote.
    .filter((e) => (mode !== 'bluff' && mode !== 'estimation') || e.id !== 'anonymous')
    .map((e) => e.id);
}

export const wheelEvent = (id: ModifierId | null | undefined) => {
  const e = WHEEL_EVENTS.find((x) => x.id === id);
  return e && { ...e, emoji: tx(e.emoji), label: tx(e.label), short: tx(e.short) };
};

/** Joueurs ayant le score extrême (égalités incluses) ; vide si tout le monde est à égalité. */
function extremes(ids: string[], scores: Record<string, number>, mode: 'max' | 'min'): string[] {
  if (ids.length < 2) return [];
  const values = ids.map((id) => scores[id] ?? 0);
  const target = mode === 'max' ? Math.max(...values) : Math.min(...values);
  const out = ids.filter((id) => (scores[id] ?? 0) === target);
  return out.length === ids.length ? [] : out;
}

export interface ModifierOutcome {
  note: string | null;
}

/**
 * Applique l'effet de la roue aux résultats d'une question (modifie `results`).
 * Fonction pure : rejouée telle quelle après un arbitrage de l'hôte.
 * - double : points positifs ×2 ;
 * - poison : le(s) 1er(s) du classement gagne(nt) +200 si juste, −200 sinon ;
 * - immunity : le(s) dernier(s) du classement marque(nt) ×2 s'il(s) répond(ent) juste ;
 * - swap : appliqué sur les scores totaux (voir `finalScores`).
 * turbo, cash_only, anonymous et normal agissent avant / pendant la question.
 */
export function applyModifier(
  modifier: ModifierId | null | undefined,
  kind: QuestionKind,
  results: Record<string, PlayerResult>,
  scoresBefore: Record<string, number>,
  names: Record<string, string> = {},
): ModifierOutcome {
  const ids = Object.keys(results);
  const list = (xs: string[]) => xs.map((id) => names[id] ?? id).join(' & ');
  switch (modifier) {
    case 'double': {
      for (const r of Object.values(results)) {
        if (r.points > 0) {
          r.modifierDelta += r.points;
          r.points *= 2;
        }
      }
      return { note: 'Points ×2 sur cette question !' };
    }
    case 'poison': {
      if (kind !== 'quiz') return { note: null };
      const leaders = extremes(ids, scoresBefore, 'max');
      if (!leaders.length) return { note: '🎁 Pas encore de leader : le cadeau empoisonné ne fait pas d’effet.' };
      for (const id of leaders) {
        const r = results[id];
        const delta = r.correct ? POISON_STAKE : -POISON_STAKE;
        r.modifierDelta += delta;
        r.points += delta;
      }
      const ok = leaders.filter((id) => results[id].correct);
      return {
        note: ok.length === leaders.length
          ? `🎁 ${list(leaders)} remporte la mise : +${POISON_STAKE} !`
          : `🎁 ${list(leaders)} : cadeau empoisonné, −${POISON_STAKE} ${ok.length ? `(sauf ${list(ok)} : +${POISON_STAKE})` : ''}`.trim(),
      };
    }
    case 'immunity': {
      if (kind !== 'quiz') return { note: null };
      const last = extremes(ids, scoresBefore, 'min');
      if (!last.length) return { note: '🧝 Tout le monde est à égalité : pas de lutin à protéger.' };
      const lucky = last.filter((id) => results[id].correct && results[id].points > 0);
      for (const id of lucky) {
        results[id].modifierDelta += results[id].points;
        results[id].points *= 2;
      }
      return { note: lucky.length ? `🧝 Immunité du Lutin : ${list(lucky)} double ses points !` : `🧝 Le lutin n’a pas suffi à ${list(last)}…` };
    }
    default:
      return { note: null };
  }
}

/** Finale Tout ou Rien : +mise si juste, −mise sinon (mise = % du score avant la question). */
export function applyBets(
  results: Record<string, PlayerResult>,
  bets: Record<string, Bet>,
  scoresBefore: Record<string, number>,
) {
  for (const [id, r] of Object.entries(results)) {
    const pct = Math.min(100, Math.max(0, bets[id]?.pct ?? 0));
    const amount = Math.round((Math.max(0, scoresBefore[id] ?? 0) * pct) / 100);
    r.betAmount = amount;
    r.betDelta = amount === 0 ? 0 : r.correct ? amount : -amount;
    r.points += r.betDelta;
  }
}

/** Montant misé pour un pourcentage donné (affichage téléphone). */
export const betAmount = (score: number, pct: number) => Math.round((Math.max(0, score) * pct) / 100);

/**
 * Scores totaux après la question. Avec « Échange de Noël », le meilleur score
 * de la question (départage : réponse la plus rapide) échange son total avec le
 * joueur juste devant lui au classement (rien s'il est déjà premier).
 */
export function finalScores(
  scoresBefore: Record<string, number>,
  results: Record<string, PlayerResult>,
  modifier?: ModifierId | null,
): { scores: Record<string, number>; swap: { from: string; to: string } | null } {
  const scores: Record<string, number> = {};
  for (const [pid, before] of Object.entries(scoresBefore)) scores[pid] = before + (results[pid]?.points ?? 0);
  if (modifier !== 'swap') return { scores, swap: null };
  const candidates = Object.entries(results)
    .filter(([id, r]) => r.points > 0 && id in scores)
    .sort((a, b) => b[1].points - a[1].points || (a[1].submittedAt ?? Infinity) - (b[1].submittedAt ?? Infinity));
  const best = candidates[0]?.[0];
  if (!best) return { scores, swap: null };
  const mine = scores[best];
  const above = Object.entries(scores)
    .filter(([id, s]) => id !== best && s > mine)
    .sort((a, b) => a[1] - b[1])[0]?.[0];
  if (!above) return { scores, swap: null };
  [scores[best], scores[above]] = [scores[above], scores[best]];
  return { scores, swap: { from: best, to: above } };
}
