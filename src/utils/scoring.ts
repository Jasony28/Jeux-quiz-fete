import { ESTIMATE_EXACT_BONUS, ESTIMATE_POINTS, BLUFF_FOOLED_POINTS, BLUFF_TRUTH_POINTS, BASE_POINTS, CONTRE_GENERATION_BONUS, GUESS_FOOLED_POINTS, GUESS_POINTS, VOTE_POINTS } from '../config/gameConfig';
import type { GameMode, JokerId, Player, PlayerResult, QuizQuestion, SpeedBonusMode, Submission, VoteKind } from '../types';
import { parseEstimate } from './estimation';
import { fuzzyMatch, isNumericAnswer, normalize } from './fuzzyMatch';
import { computeRanks, speedBonus } from './speedBonus';

export const emptyResult = (): PlayerResult => ({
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
  guessId: null,
  guessCorrect: false,
  comment: null,
  jokerUsed: null,
  jokerDelta: 0,
  votesReceived: 0,
  freeText: null,
  modifierDelta: 0,
  betAmount: 0,
  betDelta: 0,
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
  /** Tolérance par défaut sur l'année (± ans), si la question n'en précise pas. */
  yearToleranceValue?: number;
  speedBonusMode?: SpeedBonusMode;
}

export function isAutoCorrect(q: QuizQuestion, sub: Submission | undefined): boolean {
  if (!sub?.answerValue || !sub.difficulty) return false;
  if (sub.difficulty === 'cash') {
    return fuzzyMatch(sub.answerValue, q.answer, q.acceptedAnswers, {
      numeric: q.numeric ?? isNumericAnswer(q.answer),
      wrongOptions: [...q.wrongOptions, q.duoWrongOption],
    });
  }
  return normalize(sub.answerValue) === normalize(q.answer);
}

function withinYearTolerance(q: QuizQuestion, sub: Submission, fallback: number): boolean {
  // Uniquement pour les questions marquées « yearTolerance » (réponse = une année ; 0 = réglage par défaut).
  if (q.yearTolerance === undefined || sub.difficulty !== 'cash') return false;
  const tolerance = q.yearTolerance || fallback;
  if (!tolerance) return false;
  const guess = parseInt(String(sub.answerValue).replace(/\D/g, ''), 10);
  const answer = parseInt(q.answer, 10);
  if (Number.isNaN(guess) || Number.isNaN(answer)) return false;
  return Math.abs(guess - answer) <= tolerance;
}

/**
 * Calcule (ou recalcule après arbitrage) tous les résultats d'une question.
 * Fonction pure : un changement d'arbitrage reclasse automatiquement les
 * bonus vitesse et contre-génération de toute la question.
 */
export function computeQuizResults(input: QuizScoringInput): Record<string, PlayerResult> {
  const { question: q, submissions, eligibleIds, players, overrides = {}, allowYearTolerance, mode, speedBonusMode = 'fort', yearToleranceValue = 2 } = input;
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
        r.tolerance = !r.exact && allowYearTolerance && withinYearTolerance(q, sub, yearToleranceValue);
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
    results[pid].speedBonus = speedBonus(rank, activeCount, speedBonusMode);
  }
  for (const r of Object.values(results)) r.points = r.base + r.speedBonus + r.contreGen;
  return results;
}

/* ------------------------------------------------------------------ */
/* Noël en famille                                                     */
/* ------------------------------------------------------------------ */

/**
 * Effet des jokers sur les points d'une manche (cahier des charges) :
 * - Double Vote : le vote compte ×2 (voir `voteWeight`) et les points de la manche sont doublés.
 * - Bouclier de Noël : « Intouchable » — +100 (×2 en finale) si le joueur est le plus désigné (égalités incluses).
 * - Coup de Poker : manche gagnée (majorité, ou bonne personne pour un dossier) → points ×2 ; sinon −75 (×2 en finale).
 * Utilisables sur vote_classic, vote_double et dossier (pas sur la réponse libre).
 */
export function applyJoker(
  r: PlayerResult,
  joker: JokerId | null | undefined,
  multiplier: number,
  ctx: { won: boolean; mostVoted: boolean },
) {
  if (!joker || r.asleep) return;
  r.jokerUsed = joker;
  if (joker === 'double') r.jokerDelta = r.points > 0 ? r.points : 0;
  else if (joker === 'poker') r.jokerDelta = ctx.won ? r.points : -VOTE_POINTS.pokerFail * multiplier;
  else if (joker === 'shield') r.jokerDelta = ctx.mostVoted ? VOTE_POINTS.shield * multiplier : 0;
  r.points += r.jokerDelta;
}

export const voteWeight = (sub: Submission | undefined, jokersEnabled: boolean) =>
  jokersEnabled && sub?.jokerUsed === 'double' ? 2 : 1;

export interface VoteScoringInput {
  kind?: VoteKind;
  submissions: Record<string, Submission>;
  eligibleIds: string[];
  /** Joueurs pouvant recevoir des votes. */
  targetIds: string[];
  multiplier: number;
  speedBonusEnabled: boolean;
  jokersEnabled?: boolean;
  /** Dossier : joueur qui est la vraie réponse (champ answerPlayerName). Sinon vote majoritaire. */
  answerId?: string | null;
}

export function voteSpeedBonus(rankIndex: number, count: number): number {
  const { speedMin, speedMax } = VOTE_POINTS;
  const v = speedMin + (speedMax - speedMin) * (1 - rankIndex / Math.max(1, count - 1));
  return Math.round(v / 10) * 10;
}

/**
 * vote_classic, dossier et vote_double (choix personnel + pronostic).
 * Dossier avec réponse connue : désigner la vraie personne rapporte +150 (au lieu du vote majoritaire).
 */
export function computeVoteResults(input: VoteScoringInput): {
  results: Record<string, PlayerResult>;
  voteCounts: Record<string, number>;
  majorityIds: string[];
} {
  const { submissions, eligibleIds, targetIds, multiplier, speedBonusEnabled, jokersEnabled = false } = input;
  const answerId = input.answerId && targetIds.includes(input.answerId) ? input.answerId : null;
  const voteCounts: Record<string, number> = {};
  for (const pid of eligibleIds) {
    const sub = submissions[pid];
    const t = sub?.targetId;
    if (t && targetIds.includes(t)) voteCounts[t] = (voteCounts[t] ?? 0) + voteWeight(sub, jokersEnabled);
  }
  const max = Math.max(0, ...Object.values(voteCounts));
  const majorityIds = max > 0 ? Object.keys(voteCounts).filter((id) => voteCounts[id] === max) : [];

  const results: Record<string, PlayerResult> = {};
  const majorityVoters: { id: string; submittedAt: number }[] = [];
  for (const pid of eligibleIds) {
    const sub = submissions[pid];
    const r = emptyResult();
    results[pid] = r;
    r.votesReceived = voteCounts[pid] ?? 0;
    if (!sub?.targetId || !targetIds.includes(sub.targetId)) {
      r.asleep = true;
      continue;
    }
    r.targetId = sub.targetId;
    r.submittedAt = sub.submittedAt;
    r.comment = sub.comment ?? null;
    r.inMajority = majorityIds.includes(sub.targetId);
    if (sub.guessId) {
      r.guessId = sub.guessId;
      r.guessCorrect = majorityIds.includes(sub.guessId);
    }
    r.correct = r.exact = r.autoCorrect = answerId ? sub.targetId === answerId : r.inMajority;
    if (r.correct) {
      r.base = (answerId ? VOTE_POINTS.dossierAnswer : VOTE_POINTS.majority) * multiplier;
      majorityVoters.push({ id: pid, submittedAt: sub.submittedAt });
    }
    if (r.guessCorrect) r.base += VOTE_POINTS.guess * multiplier;
  }
  const ranks = computeRanks(majorityVoters);
  for (const [pid, rank] of ranks) {
    results[pid].rank = rank;
    if (speedBonusEnabled) results[pid].speedBonus = voteSpeedBonus(rank, majorityVoters.length) * multiplier;
  }
  for (const [pid, r] of Object.entries(results)) {
    r.points = r.base + r.speedBonus;
    if (jokersEnabled) applyJoker(r, submissions[pid]?.jokerUsed, multiplier, { won: r.correct, mostVoted: majorityIds.includes(pid) });
  }
  return { results, voteCounts, majorityIds };
}

export interface FreeTextScoringInput {
  submissions: Record<string, Submission>;
  eligibleIds: string[];
  /** votant → id de réponse */
  votes: Record<string, string>;
  /** id de réponse → auteur */
  authors: Record<string, string>;
  multiplier: number;
  /** Points par vote reçu (défaut : 60 ; Bêtisier : 100). */
  pointsPerVote?: number;
  /** Bonus « Carton plein » (Bêtisier) quand tous les autres votants ont choisi la réponse. */
  unanimityBonus?: number;
}

/** Réponse libre : +60 pts par vote reçu (+120 en finale), auto-vote ignoré. Pas de joker sur cette manche. */
export function computeFreeTextResults(input: FreeTextScoringInput): {
  results: Record<string, PlayerResult>;
  voteCounts: Record<string, number>;
  majorityIds: string[];
} {
  const { submissions, eligibleIds, votes, authors, multiplier } = input;
  const perVote = input.pointsPerVote ?? VOTE_POINTS.freeTextVote;
  const voteCounts: Record<string, number> = {};
  for (const [voter, aid] of Object.entries(votes)) {
    const author = authors[aid];
    if (!author || author === voter || !eligibleIds.includes(voter)) continue;
    voteCounts[author] = (voteCounts[author] ?? 0) + 1;
  }
  const max = Math.max(0, ...Object.values(voteCounts));
  const majorityIds = max > 0 ? Object.keys(voteCounts).filter((id) => voteCounts[id] === max) : [];
  const results: Record<string, PlayerResult> = {};
  for (const pid of eligibleIds) {
    const sub = submissions[pid];
    const r = emptyResult();
    results[pid] = r;
    r.targetId = votes[pid] ? authors[votes[pid]] ?? null : null;
    if (!sub?.freeText) {
      r.asleep = true;
      continue;
    }
    r.freeText = sub.freeText;
    r.submittedAt = sub.submittedAt;
    r.votesReceived = voteCounts[pid] ?? 0;
    r.base = r.votesReceived * perVote * multiplier;
    r.correct = r.exact = r.inMajority = majorityIds.includes(pid);
    r.points = r.base;
    // Carton plein : tous les autres votants ont choisi cette réponse (au moins 2 votants).
    const otherVoters = Object.keys(votes).filter((v) => v !== pid && eligibleIds.includes(v) && authors[votes[v]]);
    if (input.unanimityBonus && otherVoters.length >= 2 && r.votesReceived === otherVoters.length) {
      r.unanimous = true;
      r.points += input.unanimityBonus * multiplier;
    }
  }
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

/* ------------------------------------------------------------------ */
/* À qui la photo ?                                                    */
/* ------------------------------------------------------------------ */

export interface WhoseScoringInput {
  submissions: Record<string, Submission>;
  eligibleIds: string[];
  /** Propriétaire de la photo (null : inconnu, personne ne marque). */
  ownerId: string | null;
  multiplier: number;
  /** « Qui se cache là ? » : bonus aux premiers qui trouvent. */
  speedBonusMode?: SpeedBonusMode;
}

/**
 * +100 pour chaque joueur qui trouve le propriétaire ; le propriétaire gagne +50
 * par joueur qui s'est trompé (son propre choix, pour brouiller les pistes, ne compte pas).
 * `votesReceived` = nombre de joueurs piégés pour le propriétaire.
 */
export function computeWhoseResults(input: WhoseScoringInput): {
  results: Record<string, PlayerResult>;
  voteCounts: Record<string, number>;
} {
  const { submissions, eligibleIds, ownerId, multiplier } = input;
  const results: Record<string, PlayerResult> = {};
  const voteCounts: Record<string, number> = {};
  let fooled = 0;
  for (const pid of eligibleIds) {
    const r = emptyResult();
    results[pid] = r;
    const sub = submissions[pid];
    r.targetId = sub?.targetId ?? null;
    r.submittedAt = sub?.submittedAt ?? null;
    if (pid === ownerId) continue;
    if (!r.targetId) {
      r.asleep = true;
      continue;
    }
    voteCounts[r.targetId] = (voteCounts[r.targetId] ?? 0) + 1;
    if (ownerId && r.targetId === ownerId) {
      r.correct = r.exact = r.inMajority = true;
      r.base = GUESS_POINTS * multiplier;
    } else if (ownerId) fooled++;
    r.points = r.base;
  }
  if (input.speedBonusMode) {
    const found = eligibleIds.filter((id) => results[id].correct).map((id) => ({ id, submittedAt: results[id].submittedAt ?? 0 }));
    for (const [id, rank] of computeRanks(found)) {
      const r = results[id];
      r.rank = rank;
      r.speedBonus = speedBonus(rank, Math.max(1, eligibleIds.length - 1), input.speedBonusMode) * multiplier;
      r.points = r.base + r.speedBonus;
    }
  }
  const owner = ownerId ? results[ownerId] : undefined;
  if (owner) {
    owner.votesReceived = fooled;
    owner.base = owner.points = fooled * GUESS_FOOLED_POINTS * multiplier;
  }
  return { results, voteCounts };
}

/* ------------------------------------------------------------------ */
/* Le Grand Bluff                                                      */
/* ------------------------------------------------------------------ */

export interface BluffScoringInput {
  submissions: Record<string, Submission>;
  eligibleIds: string[];
  authorId: string | null;
  truthId: string;
  /** Propositions écrites par l'auteur (les fausses réponses de secours ne lui rapportent rien). */
  lieIds: string[];
  multiplier: number;
}

/**
 * +100 pour chaque joueur qui trouve la vérité ; l'auteur gagne +100 par joueur tombé
 * dans un de ses mensonges (`votesReceived` = nombre de joueurs piégés).
 */
export function computeBluffResults(input: BluffScoringInput): { results: Record<string, PlayerResult> } {
  const { submissions, eligibleIds, authorId, truthId, lieIds, multiplier } = input;
  const results: Record<string, PlayerResult> = {};
  let fooled = 0;
  for (const pid of eligibleIds) {
    const r = emptyResult();
    results[pid] = r;
    if (pid === authorId) continue;
    const sub = submissions[pid];
    r.answerValue = sub?.answerValue ?? null;
    r.submittedAt = sub?.submittedAt ?? null;
    if (!r.answerValue) {
      r.asleep = true;
    } else if (r.answerValue === truthId) {
      r.correct = r.exact = true;
      r.base = r.points = BLUFF_TRUTH_POINTS * multiplier;
    } else if (lieIds.includes(r.answerValue)) fooled++;
  }
  const author = authorId ? results[authorId] : undefined;
  if (author) {
    author.votesReceived = fooled;
    author.base = author.points = fooled * BLUFF_FOOLED_POINTS * multiplier;
  }
  return { results };
}

/* ------------------------------------------------------------------ */
/* L'Estimation                                                        */
/* ------------------------------------------------------------------ */

/**
 * Les plus proches marquent 300 / 200 / 100, avec une place payée pour 2 joueurs (3 au maximum) ;
 * à écart égal, même rang et mêmes points. Réponse exacte : +200.
 * `majorityIds` = le ou les plus proches.
 */
export function computeEstimateResults(input: {
  submissions: Record<string, Submission>; eligibleIds: string[]; value: number; multiplier: number;
}): { results: Record<string, PlayerResult>; majorityIds: string[] } {
  const { submissions, eligibleIds, value, multiplier } = input;
  const results: Record<string, PlayerResult> = {};
  const gaps: number[] = [];
  for (const pid of eligibleIds) {
    const r = emptyResult();
    results[pid] = r;
    const guess = parseEstimate(submissions[pid]?.answerValue);
    if (guess === null) {
      r.asleep = true;
      continue;
    }
    r.answerValue = String(guess);
    r.submittedAt = submissions[pid].submittedAt;
    r.gap = Math.abs(guess - value);
    gaps.push(r.gap);
  }
  const places = Math.min(ESTIMATE_POINTS.length, Math.ceil(eligibleIds.length / 2));
  for (const r of Object.values(results)) {
    if (r.gap === undefined) continue;
    r.rank = gaps.filter((g) => g < r.gap!).length;
    r.exact = r.gap === 0;
    r.correct = r.exact || r.rank < places;
    if (r.correct) r.base = r.points = ((ESTIMATE_POINTS[r.rank] ?? 0) + (r.exact ? ESTIMATE_EXACT_BONUS : 0)) * multiplier;
  }
  return { results, majorityIds: eligibleIds.filter((id) => results[id].rank === 0) };
}
