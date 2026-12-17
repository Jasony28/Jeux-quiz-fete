import { BASE_POINTS, CONTRE_GENERATION_BONUS, VOTE_POINTS } from '../config/gameConfig';
import type { GameMode, Player, PlayerResult, QuizQuestion, Submission } from '../types';
import { fuzzyMatch, isNumericAnswer, normalize } from './fuzzyMatch';
import { computeRanks, speedBonus } from './speedBonus';

const emptyResult = (): PlayerResult => ({
  points: 0,
  correct: false,
  exact: false,
  tolerance: false,
  base: 0,
  speedBonus: 0,
  rank: null,
  contreGen: 0,
  autoCorrect: false,
  overridden: false,
  difficulty: null,
  answerValue: null,
  targetId: null,
  submittedAt: null,
  chambrage: false,
  asleep: false,
  inMajority: false,
});

/* ------------------------------------------------------------------ */
/* Quiz : Cash / Carré / Duo + vitesse                                 */
/* ------------------------------------------------------------------ */

export interface QuizScoringInput {
  question: QuizQuestion;
  mode: GameMode;
  submissions: Record<string, Submission>;
  /** Joueurs actifs concernés par la question (= activeCount). */
  eligibleIds: string[];
  players: Record<string, Player>;
  /** Arbitrage Hôte : true = accepter quand même, false = refuser. */
  overrides?: Record<string, boolean>;
  allowYearTolerance: boolean;
}

export function isAutoCorrect(q: QuizQuestion, sub: Submission | undefined): boolean {
  if (!sub?.answerValue || !sub.difficulty) return false;
  if (sub.difficulty === 'cash') {
    return fuzzyMatch(sub.answerValue, q.answer, q.acceptedAnswers, { numeric: q.numeric ?? isNumericAnswer(q.answer) });
  }
  return normalize(sub.answerValue) === normalize(q.answer);
}

function withinYearTolerance(q: QuizQuestion, sub: Submission): boolean {
  if (q.musicType !== 'annee' || sub.difficulty !== 'cash' || !q.yearTolerance) return false;
  const guess = parseInt(String(sub.answerValue).replace(/\D/g, ''), 10);
  const answer = parseInt(q.answer, 10);
  if (Number.isNaN(guess) || Number.isNaN(answer)) return false;
  return Math.abs(guess - answer) <= q.yearTolerance;
}

/**
 * Calcule (ou recalcule après arbitrage) tous les résultats d'une question.
 * Fonction pure : un changement d'arbitrage reclasse automatiquement les
 * bonus vitesse et contre-génération de toute la question.
 */
export function computeQuizResults(input: QuizScoringInput): Record<string, PlayerResult> {
  const { question: q, submissions, eligibleIds, players, overrides = {}, allowYearTolerance, mode } = input;
  const activeCount = eligibleIds.length;
  const results: Record<string, PlayerResult> = {};

  for (const pid of eligibleIds) {
    const sub = submissions[pid];
    const r = emptyResult();
    results[pid] = r;
    if (!sub || !sub.difficulty) {
      r.asleep = true;
    } else {
      r.difficulty = sub.difficulty;
      r.answerValue = sub.answerValue ?? null;
      r.submittedAt = sub.submittedAt;
      r.autoCorrect = isAutoCorrect(q, sub);
      const ov = overrides[pid];
      if (ov !== undefined) {
        r.overridden = ov !== r.autoCorrect;
        r.exact = ov;
      } else {
        r.exact = r.autoCorrect;
        r.tolerance = !r.exact && allowYearTolerance && withinYearTolerance(q, sub);
      }
      r.correct = r.exact || r.tolerance;
      const base = BASE_POINTS[sub.difficulty];
      r.base = r.exact ? base : r.tolerance ? Math.round(base / 2) : 0;
    }
    const gen = players[pid]?.generation;
    if (mode === 'generations' && q.generation && gen) {
      if (r.correct && gen !== q.generation) r.contreGen = CONTRE_GENERATION_BONUS;
      if (!r.correct && gen === q.generation) r.chambrage = true;
    }
  }

  const exactOnes = eligibleIds
    .filter((pid) => results[pid].exact && results[pid].submittedAt !== null)
    .map((pid) => ({ id: pid, submittedAt: results[pid].submittedAt! }));
  const ranks = computeRanks(exactOnes);
  for (const [pid, rank] of ranks) {
    results[pid].rank = rank;
    results[pid].speedBonus = speedBonus(rank, activeCount);
  }
  for (const r of Object.values(results)) r.points = r.base + r.speedBonus + r.contreGen;
  return results;
}

/* ------------------------------------------------------------------ */
/* Noël en famille : vote classique                                    */
/* ------------------------------------------------------------------ */

export interface VoteScoringInput {
  submissions: Record<string, Submission>;
  eligibleIds: string[];
  /** Joueurs pouvant recevoir des votes. */
  targetIds: string[];
  multiplier: number;
  speedBonusEnabled: boolean;
}

export function voteSpeedBonus(rankIndex: number, count: number): number {
  const { speedMin, speedMax } = VOTE_POINTS;
  const v = speedMin + (speedMax - speedMin) * (1 - rankIndex / Math.max(1, count - 1));
  return Math.round(v / 10) * 10;
}

export function computeVoteResults(input: VoteScoringInput): {
  results: Record<string, PlayerResult>;
  voteCounts: Record<string, number>;
  majorityIds: string[];
} {
  const { submissions, eligibleIds, targetIds, multiplier, speedBonusEnabled } = input;
  const voteCounts: Record<string, number> = {};
  for (const pid of eligibleIds) {
    const t = submissions[pid]?.targetId;
    if (t && targetIds.includes(t)) voteCounts[t] = (voteCounts[t] ?? 0) + 1;
  }
  const max = Math.max(0, ...Object.values(voteCounts));
  const majorityIds = max > 0 ? Object.keys(voteCounts).filter((id) => voteCounts[id] === max) : [];

  const results: Record<string, PlayerResult> = {};
  const majorityVoters: { id: string; submittedAt: number }[] = [];
  for (const pid of eligibleIds) {
    const sub = submissions[pid];
    const r = emptyResult();
    results[pid] = r;
    if (!sub?.targetId || !targetIds.includes(sub.targetId)) {
      r.asleep = true;
      continue;
    }
    r.targetId = sub.targetId;
    r.submittedAt = sub.submittedAt;
    r.inMajority = majorityIds.includes(sub.targetId);
    r.correct = r.exact = r.autoCorrect = r.inMajority;
    if (r.inMajority) {
      r.base = VOTE_POINTS.majority * multiplier;
      majorityVoters.push({ id: pid, submittedAt: sub.submittedAt });
    }
  }
  const ranks = computeRanks(majorityVoters);
  for (const [pid, rank] of ranks) {
    results[pid].rank = rank;
    if (speedBonusEnabled) results[pid].speedBonus = voteSpeedBonus(rank, majorityVoters.length) * multiplier;
  }
  for (const r of Object.values(results)) r.points = r.base + r.speedBonus;
  return { results, voteCounts, majorityIds };
}

/** Nouveaux scores = scores avant la question + points de la question. */
export function applyScores(
  scoresBefore: Record<string, number>,
  results: Record<string, PlayerResult>,
): Record<string, number> {
  const out: Record<string, number> = {};
  for (const [pid, before] of Object.entries(scoresBefore)) out[pid] = before + (results[pid]?.points ?? 0);
  return out;
}
