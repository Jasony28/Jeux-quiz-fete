import { randomCharacter } from '../utils/look';
import { useCallback, useEffect, useMemo, useRef } from 'react';
import {
  AVATARS, BLUFF_WRITE_EXTRA_SECONDS, BLUFF_WRITE_SECONDS, GUESS_PHOTO_MAX_SIDE, GUESS_PHOTO_QUALITY, GUESS_PROMPTS, SELFIE_PROMPTS, SELFIE_SECONDS, PHOTO_GUESS_DEFAULT, BETISIER_SHOW_ANSWER_MS, BETISIER_UNANIMITY_BONUS, BETISIER_VOTE_POINTS, BETISIER_SHOW_ANSWER_READ_MS, BETISIER_SHOW_INTRO_MS, BET_SECONDS, BET_STEPS, BOT_NAMES, PARTY_BOT_NAMES, GENERATIONS, INTRO_MODE_MS, INTRO_SHORT_MS, LEADERBOARD_EVERY, MAX_PLAYERS, MODES,
  ROUND_TYPES, PLAYER_COLORS, REACTION_EMOJIS, REACTION_TTL_MS, SUSPENSE_MS, TURBO_SECONDS, WHEEL_EVERY, WHEEL_RESULT_MS,
  WHEEL_SPIN_MS,
} from '../config/gameConfig';
import { fitsTheme } from '../config/themes';
import { DATA, getBetisierQuestion, getBluffQuestion, getEstimationQuestion, getFamilleQuestion, getQuizQuestion, isPartyMode, isQuizMode } from '../data';
import { GUESS_PREFIX, guessPhotos, photoIds, shrinkImage } from '../lib/photoStore';
import { buildBetisierPlaylist, fillPlayers, isPhotoId, photoQuestion } from '../utils/betisier';
import {
  MIN_BLUFF_PLAYERS, bluffAuthor, bluffOptions, bluffReady, buildBluffPlaylist, dealBluff, liesDone, parseBluffId, writtenLies,
} from '../utils/bluff';
import { pickFresh } from '../utils/questionHistory';
import { getPreviewUrl, prefetchPreviews } from '../lib/itunes';
import { backend } from '../lib/backend';
import { serverNow, useLatest } from '../lib/hooks';
import { tx } from '../lib/theme';
import { currentStep, nextStep, showBoost } from '../utils/show';
import {
  averageScore, canDisqualify, eligibleActiveIds, playersOf, roomPath, skipStatus,
} from '../lib/room';
import { soundManager } from '../utils/soundManager';
import type {
  Difficulty, GameMode, HistoryEntry, JokerId, Player, PrepState, PublicQuestion, RevealData, RoomState,
  Settings, ShowState, ShowStep, Submission,
} from '../types';
import { buildOptions, buildPlaylist } from '../utils/playlist';
import { computeBluffResults, computeEstimateResults, computeFreeTextResults, computeQuizResults, computeVoteResults, computeWhoseResults } from '../utils/scoring';
import { applyBets, applyModifier, finalScores, wheelEventsFor } from '../utils/modifiers';
import { finalProgress } from '../utils/finale';
import { formatEstimate } from '../utils/estimation';
import { MIN_SELFIES, buildSelfiePlaylist, hideableIds, parseSelfieId } from '../utils/selfies';
import { hashSeed, shuffle } from '../utils/shuffle';
import { normalize } from '../utils/fuzzyMatch';
import { narrator } from './narrator/narrator';

/** Firebase refuse `undefined` : on le retire récursivement. */
function clean<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

/** Fin de l'affichage (réponse / classement) en mode semi-automatique, null = manuel. */
function autoAdvanceAt(r: RoomState): number | null {
  const secs = r.settings.autoAdvanceSeconds ?? 0;
  return secs > 0 ? serverNow() + secs * 1000 : null;
}

const pick = <T,>(arr: readonly T[]) => arr[Math.floor(Math.random() * arr.length)];

/** Quiz : la dernière question est-elle une finale « Tout ou Rien » ? */
export function isAllOrNothing(r: RoomState, index: number): boolean {
  // « Grande Soirée » : les mises sont réservées à la grande finale.
  const step = currentStep(r.meta.show);
  return isQuizMode(r.meta.activeMode) && (step ? !!step.finale : r.settings.allOrNothingFinale)
    && r.meta.totalQuestions > 1 && index === r.meta.totalQuestions - 1;
}

/** Votes, photos, estimation… : la dernière question compte-t-elle double ? (jamais pendant la « Grande Soirée ») */
function isDoubleFinale(r: RoomState, index: number): boolean {
  // Grand Bluff : elle n'avantagerait que l'auteur de la dernière question.
  return isPartyMode(r.meta.activeMode) && r.meta.activeMode !== 'bluff' && !r.meta.show && r.settings.finaleDoublePoints
    && r.meta.totalQuestions > 1 && index === r.meta.totalQuestions - 1;
}

/** Clé de l'historique : la « Grande Soirée » garde les questions de tous ses jeux (trophées, export). */
const historyKeyOf = (r: RoomState) => `${r.meta.show ? `s${r.meta.show.index}` : ''}q${r.meta.questionIndex}`;

/** Temps minimum pour lire le classement et le nom du jeu suivant. */
const SHOW_BREAK_SECONDS = 20;

/** Question visée par la roue lancée maintenant par l'hôte (null = impossible). */
export function wheelTarget(r: RoomState): number | null {
  if (r.settings.wheelMode === 'off' || !wheelEventsFor(r.meta.activeMode).length) return null;
  const { phase, questionIndex, totalQuestions } = r.meta;
  const target = phase === 'INTRO_ROUND' ? questionIndex : phase === 'REVEAL' || phase === 'LEADERBOARD' ? questionIndex + 1 : null;
  if (target === null || target >= totalQuestions || isAllOrNothing(r, target)) return null;
  return target;
}

const freshPrep = (index: number): PrepState => ({ index, wheel: false, intro: false, bet: false });

/* ------------------------------------------------------------------ */
/* Bots de test                                                        */
/* ------------------------------------------------------------------ */

function botQuizAnswer(q: PublicQuestion): Submission {
  const full = getQuizQuestion(q.id)!;
  const roll = Math.random();
  const difficulty: Difficulty = q.modifier === 'cash_only' ? 'cash' : roll < 0.3 ? 'cash' : roll < 0.7 ? 'carre' : 'duo';
  const pCorrect = { cash: 0.5, carre: 0.65, duo: 0.85 }[difficulty];
  const correct = Math.random() < pCorrect;
  let answerValue: string;
  if (difficulty === 'cash') {
    if (correct) {
      // Parfois une petite faute de frappe pour tester la tolérance.
      const a = full.answer;
      answerValue = a.length >= 6 && Math.random() < 0.3 ? a.slice(0, -2) + a.slice(-1) : a.toLowerCase();
    } else answerValue = pick(full.wrongOptions);
  } else {
    const options = difficulty === 'carre' ? q.carreOptions ?? [] : q.duoOptions ?? [];
    answerValue = correct ? full.answer : pick(options.filter((o) => o !== full.answer));
  }
  return { difficulty, answerValue, submittedAt: 0 };
}

const BOT_COMMENTS = ['Évident !', 'Désolé…', 'Je dis ça, je dis rien', 'Preuves à l’appui', 'Tout le monde le sait', 'Souvenir de 2019 😂'];
const BOT_FREE_TEXTS = [
  'Une paire de chaussettes en laine', 'Un abonnement à la salle de sport', 'Un pull qui gratte', 'Un bon d’achat de 5 €',
  'Il dort pendant 11 mois', 'Une calculatrice', 'Rudolphine', 'Parce que c’est la tradition', 'Un livre de recettes de régime',
  'Le grand débat du siècle', 'Faire du sport', 'Arrêter le chocolat',
];

function botJoker(bot: Player, room: RoomState): JokerId | null {
  if (!room.settings.jokersEnabled || Math.random() > 0.15) return null;
  const available = (['double', 'shield', 'poker'] as JokerId[]).filter((j) => bot.jokers?.[j]);
  return available.length ? pick(available) : null;
}

function botVote(botId: string, room: RoomState): Submission {
  const q = room.currentQuestion!;
  const all = eligibleActiveIds(room);
  const targets = all.filter((id) => room.settings.allowSelfVote || id !== botId);
  return {
    targetId: pick(targets),
    guessId: q.kind === 'vote_double' ? pick(all) : null,
    comment: Math.random() < 0.3 ? pick(BOT_COMMENTS) : null,
    jokerUsed: botJoker(room.players![botId], room),
    submittedAt: 0,
  };
}

/**
 * Dossier : joueur correspondant au champ `answerPlayerName` de la carte
 * (comparaison sans accents ni majuscules). null si absent ou introuvable :
 * la manche se joue alors au vote majoritaire classique.
 */
export function dossierAnswerId(room: RoomState): string | null {
  const q = room.currentQuestion;
  const name = q ? getFamilleQuestion(q.id)?.answerPlayerName : null;
  if (!name) return null;
  const target = normalize(name);
  return eligibleActiveIds(room).find((id) => normalize(room.players?.[id]?.name ?? '') === target) ?? null;
}

/** « À qui la photo ? » : image de test pour les bots (couleur + prénom). */
async function botPhoto(name: string, n: number): Promise<Blob> {
  const c = document.createElement('canvas');
  c.width = 800;
  c.height = 600;
  const g = c.getContext('2d')!;
  g.fillStyle = PLAYER_COLORS[(hashSeed(name) + n) % PLAYER_COLORS.length];
  g.fillRect(0, 0, 800, 600);
  g.fillStyle = '#fff';
  g.font = 'bold 64px sans-serif';
  g.textAlign = 'center';
  g.fillText(`📷 ${name}`, 400, 280);
  g.fillText(`n° ${n + 1}`, 400, 370);
  return new Promise((resolve) => c.toBlob((b) => resolve(b!), 'image/jpeg', 0.8));
}

const finalRunning = (r: RoomState) => (finalProgress(r, serverNow())?.step ?? 'done') !== 'done';

/** Scores du moment (point de départ du prochain classement animé). */
const currentScores = (r: RoomState) => Object.fromEntries(playersOf(r).map(([id, p]) => [id, p.score]));

/** Photos par joueur (réglage, 1 à 5). */
export const photosPerPlayer = (r: RoomState) => Math.max(1, Math.min(5, r.settings.photoGuessCount ?? PHOTO_GUESS_DEFAULT));

/** Propriétaire d'une photo de la partie (connu de l'hôte seulement). */
export function photoOwnerId(r: RoomState): string | null {
  const q = r.currentQuestion;
  if (!q || q.kind !== 'whose') return null;
  const owner = q.mode === 'selfies' ? parseSelfieId(q.id)?.playerId : guessPhotos.owner(q.id);
  return owner && r.players?.[owner] ? owner : null;
}

/** Grand Bluff : les 3 propositions d'une manche. Toujours le même tirage pour une même partie. */
function bluffRound(code: string, r: RoomState, id: string) {
  const ref = parseBluffId(id);
  const task = ref ? r.bluffTasks?.[ref.playerId]?.[ref.n] : undefined;
  if (!ref || !task) return null;
  const decoys = getBluffQuestion(task.id)?.decoys ?? [];
  return { ...bluffOptions(task, writtenLies(r, ref.playerId, ref.n), decoys, `${code}:${r.meta.roundIndex}:${id}`), task, authorId: ref.playerId };
}

/** Joueurs dont on attend la réponse (au Grand Bluff, l'auteur regarde les autres se tromper). */
export function answeringIds(r: RoomState): string[] {
  const author = bluffAuthor(r);
  return eligibleActiveIds(r).filter((id) => id !== author);
}

function botFreeText(): Submission {
  return { freeText: pick(BOT_FREE_TEXTS), submittedAt: 0 };
}

/** Joueurs pouvant voter pour au moins une réponse libre qui n'est pas la leur. */
export function freeVoters(room: RoomState): string[] {
  const authors = room.freeAuthors ?? {};
  const answers = room.currentQuestion?.freeAnswers ?? [];
  return eligibleActiveIds(room).filter((id) => answers.some((a) => authors[a.id] !== id));
}

/* ------------------------------------------------------------------ */
/* Moteur Hôte                                                         */
/* ------------------------------------------------------------------ */

export function useHostEngine(code: string, room: RoomState | null | undefined) {
  const roomRef = useLatest(room);
  const done = useRef(new Set<string>());
  const bots = useRef<{ key: string | null; start: number; plan: Record<string, number> }>({ key: null, start: 0, plan: {} });
  const lastCleanup = useRef(0);
  const pendingTimers = useRef(new Set<ReturnType<typeof setTimeout>>());
  const path = roomPath(code);

  const update = useCallback((patch: Record<string, unknown>) => backend.update(path, clean(patch)), [path]);

  /** Exécute une transition une seule fois (protège contre les doubles déclenchements). */
  const once = (key: string, fn: () => void) => {
    if (done.current.has(key)) return;
    done.current.add(key);
    fn();
  };

  /* ---- Transitions ------------------------------------------------ */

  const startQuestion = useCallback(
    (index: number) => {
      const r = roomRef.current;
      if (!r) return;
      const id = r.meta.playlist?.[index];
      const mode = r.meta.activeMode;
      if (!id || !mode) return;
      const now = serverNow();
      const eligible: Record<string, true> = {};
      for (const [pid, p] of playersOf(r)) if (p.active) eligible[pid] = true;
      const pending = r.meta.pendingModifier;
      const modifier = pending && pending.questionIndex === index && pending.id !== 'normal' ? pending.id : null;
      const baseTimer = mode === 'selfies' ? Math.min(SELFIE_SECONDS, r.settings.timerSeconds) : r.settings.timerSeconds;
      const timer = modifier === 'turbo' ? Math.min(TURBO_SECONDS, baseTimer) : baseTimer;

      const partyFinale = isDoubleFinale(r, index);
      let question: PublicQuestion;
      if (mode === 'selfies') {
        question = {
          id, mode, kind: 'whose', eligible, isFinale: partyFinale,
          prompt: SELFIE_PROMPTS[hashSeed(`${code}:${id}`) % SELFIE_PROMPTS.length],
        };
      } else if (mode === 'photos') {
        question = {
          id, mode, kind: 'whose', eligible, image: id, isFinale: partyFinale,
          prompt: GUESS_PROMPTS[hashSeed(`${code}:${id}`) % GUESS_PROMPTS.length],
        };
      } else if (mode === 'bluff') {
        const b = bluffRound(code, r, id);
        if (!b) return;
        question = {
          id, mode, kind: 'bluff', eligible, prompt: b.task.prompt, category: b.task.category,
          authorId: b.authorId, bluffOptions: b.options,
        };
      } else if (mode === 'betisier') {
        const bq = isPhotoId(id) ? photoQuestion(id, `${code}:${r.meta.roundIndex}`) : getBetisierQuestion(id);
        if (!bq) return;
        const names = playersOf(r).filter(([, p]) => p.active).map(([, p]) => p.name);
        question = {
          id, mode, kind: 'free_text', eligible,
          prompt: fillPlayers(bq.prompt, names, `${code}:${r.meta.roundIndex}:${id}`),
          category: bq.theme,
          image: bq.image ?? null,
          ideas: bq.ideas,
          isFinale: partyFinale,
        };
      } else if (mode === 'estimation') {
        const eq = getEstimationQuestion(id);
        if (!eq) return;
        question = {
          id, mode, kind: 'estimate', eligible, prompt: eq.question, category: eq.category,
          unit: eq.unit ?? null, isYear: eq.year ?? null, isFinale: partyFinale,
        };
      } else if (mode === 'famille') {
        const fq = getFamilleQuestion(id)!;
        question = {
          id, mode, kind: fq.type, prompt: fq.prompt, eligible,
          isFinale: partyFinale,
        };
      } else {
        const q = getQuizQuestion(id)!;
        const audioUrl = q.audioUrl ?? getPreviewUrl(q.itunesId) ?? null;
        question = {
          id, mode, kind: 'quiz', prompt: audioUrl ? q.audioQuestion ?? q.question : q.question, eligible,
          category: q.category ?? null,
          musicType: q.musicType ?? null,
          generation: q.generation ?? null,
          lyrics: q.lyrics ?? null,
          hint: q.hint ?? null,
          numeric: q.numeric ?? /^\d+$/.test(q.answer.trim()),
          audioUrl,
          clipStartSec: q.clipStartSec ?? null,
          clipEndSec: q.clipEndSec ?? null,
          // Graine différente à chaque partie : l'ordre des propositions change d'une partie à l'autre.
          ...buildOptions(q, `${code}:${r.meta.roundIndex}:${now}`),
          allOrNothing: isAllOrNothing(r, index),
        };
        // Cash Obligatoire : aucune proposition n'est envoyée aux téléphones.
        if (modifier === 'cash_only') {
          question.carreOptions = [];
          question.duoOptions = [];
        }
      }
      question.boost = r.meta.show && showBoost(mode) > 1 ? showBoost(mode) : null;
      question.modifier = modifier;
      question.timerSeconds = timer !== r.settings.timerSeconds ? timer : null;
      // Narrateur : le chrono démarre après la lecture de la question (10 s max.).
      const readingMs = narrator.readingDelayMs(question);
      update({
        'meta/phase': 'QUESTION',
        'meta/questionIndex': index,
        'meta/questionStartedAt': now,
        'meta/phaseEndsAt': now + readingMs + timer * 1000,
        'meta/paused': false,
        'meta/remainingMsOnPause': null,
        'meta/audioPlaying': !!question.audioUrl,
        'meta/prep': null,
        'meta/wheel': null,
        'meta/step': question.kind === 'free_text' ? 'write' : null,
        currentQuestion: question,
        currentSubmissions: null,
        currentVotes: null,
        freeAuthors: null,
        hostOverrides: null,
        reveal: null,
      });
    },
    [code, roomRef, update],
  );

  const lockQuestion = useCallback(() => {
    // Garde-fou : on ne verrouille qu'une question en cours (évite un double passage en suspense).
    if (roomRef.current?.meta.phase !== 'QUESTION') return;
    const now = serverNow();
    update({ 'meta/phase': 'LOCKED_SUSPENSE', 'meta/phaseEndsAt': now + SUSPENSE_MS, 'meta/audioPlaying': false });
  }, [roomRef, update]);

  /** free_text : fin de l'écriture, publication anonyme des réponses puis vote. */
  const startFreeVote = useCallback(() => {
    const r = roomRef.current;
    if (!r?.currentQuestion || r.meta.phase !== 'QUESTION' || r.meta.step !== 'write') return;
    const subs = r.currentSubmissions ?? {};
    const writers = shuffle(eligibleActiveIds(r).filter((id) => subs[id]?.freeText));
    if (writers.length < 2) return lockQuestion();
    const authors: Record<string, string> = {};
    const answers = writers.map((pid, i) => {
      const aid = `a${i + 1}`;
      authors[aid] = pid;
      return { id: aid, text: subs[pid].freeText! };
    });
    const now = serverNow();
    // Bêtisier : les réponses défilent d'abord une à une sur la TV, puis on vote.
    const show = r.currentQuestion.mode === 'betisier';
    const perMs = narrator.readsAnswers() ? BETISIER_SHOW_ANSWER_READ_MS : BETISIER_SHOW_ANSWER_MS;
    update({
      'meta/step': show ? 'show' : 'vote',
      'meta/showPerMs': show ? perMs : null,
      'meta/phaseEndsAt': show
        ? now + BETISIER_SHOW_INTRO_MS + answers.length * perMs
        : now + (r.currentQuestion.timerSeconds ?? r.settings.timerSeconds) * 1000,
      'currentQuestion/freeAnswers': answers,
      freeAuthors: authors,
      currentVotes: null,
    });
  }, [roomRef, update, lockQuestion]);

  /** Bêtisier : fin du défilé des réponses, place au vote. */
  const startVoting = useCallback(() => {
    const r = roomRef.current;
    if (!r?.currentQuestion || r.meta.phase !== 'QUESTION' || r.meta.step !== 'show') return;
    update({
      'meta/step': 'vote',
      'meta/phaseEndsAt': serverNow() + (r.currentQuestion.timerSeconds ?? r.settings.timerSeconds) * 1000,
    });
  }, [roomRef, update]);

  /** Résultats + effet de la roue + mises de la finale (fonction pure, rejouée après arbitrage). */
  const computeResults = (r: RoomState, overrides: Record<string, boolean>, scoresBefore: Record<string, number>) => {
    const q = r.currentQuestion!;
    const base = computeBaseResults(r, overrides) as ReturnType<typeof computeBaseResults> & {
      voteCounts?: Record<string, number>; majorityIds?: string[];
    };
    const names = Object.fromEntries(playersOf(r).map(([id, p]) => [id, p.name]));
    const { note } = applyModifier(q.modifier, q.kind, base.results, scoresBefore, names);
    if (q.allOrNothing && q.kind === 'quiz') applyBets(base.results, r.bets ?? {}, scoresBefore);
    const { scores, swap } = finalScores(scoresBefore, base.results, q.modifier);
    return { ...base, modifierNote: note, scores, swap };
  };

  const computeBaseResults = (r: RoomState, overrides: Record<string, boolean>) => {
    const q = r.currentQuestion!;
    const eligibleIds = eligibleActiveIds(r);
    const submissions = r.currentSubmissions ?? {};
    const multiplier = (q.isFinale ? 2 : 1) * (q.boost ?? 1);
    const jokersEnabled = r.settings.jokersEnabled;
    if (q.kind === 'whose') {
      return { multiplier, ...computeWhoseResults({ submissions, eligibleIds, ownerId: photoOwnerId(r), multiplier, speedBonusMode: q.mode === 'selfies' ? r.settings.speedBonusMode ?? 'doux' : undefined }) };
    }
    if (q.kind === 'bluff') {
      const b = bluffRound(code, r, q.id);
      return {
        multiplier,
        ...computeBluffResults({
          submissions, eligibleIds, authorId: q.authorId ?? null, truthId: b?.truthId ?? '', lieIds: b?.lieIds ?? [], multiplier,
        }),
      };
    }
    if (q.kind === 'estimate') {
      return { multiplier, ...computeEstimateResults({ submissions, eligibleIds, value: getEstimationQuestion(q.id)?.value ?? 0, multiplier }) };
    }
    if (q.kind === 'free_text') {
      return {
        multiplier,
        ...computeFreeTextResults({
          submissions, eligibleIds, votes: r.currentVotes ?? {}, authors: r.freeAuthors ?? {}, multiplier,
          ...(q.mode === 'betisier' ? { pointsPerVote: BETISIER_VOTE_POINTS, unanimityBonus: BETISIER_UNANIMITY_BONUS } : {}),
        }),
      };
    }
    if (q.kind !== 'quiz') {
      return {
        multiplier,
        ...computeVoteResults({
          kind: q.kind, submissions, eligibleIds, targetIds: eligibleIds, multiplier,
          speedBonusEnabled: r.settings.voteSpeedBonus, jokersEnabled,
          answerId: q.kind === 'dossier' ? dossierAnswerId(r) : null,
        }),
      };
    }
    return {
      multiplier,
      results: computeQuizResults({
        question: getQuizQuestion(q.id)!,
        mode: q.mode,
        submissions,
        eligibleIds,
        players: r.players ?? {},
        overrides,
        allowYearTolerance: r.settings.allowYearTolerance,
        yearToleranceValue: r.settings.yearToleranceValue ?? 2,
        speedBonusMode: r.settings.speedBonusMode ?? 'doux',
      }),
    };
  };

  const scorePatch = (next: Record<string, number>, r: RoomState) => {
    const patch: Record<string, unknown> = {};
    for (const [pid, score] of Object.entries(next)) if (r.players?.[pid]) patch[`players/${pid}/score`] = score;
    return patch;
  };

  const revealQuestion = useCallback(() => {
    const r = roomRef.current;
    if (!r?.currentQuestion) return;
    const q = r.currentQuestion;
    // Idempotence : une seule révélation (et un seul ajout de points) par question,
    // même si deux déclencheurs (horloge, touche R, Espace, 2ᵉ onglet Hôte) arrivent ensemble.
    if (r.meta.phase !== 'LOCKED_SUSPENSE' || r.reveal?.questionId === q.id) return;
    const overrides = r.hostOverrides ?? {};
    const scoresBefore = Object.fromEntries(playersOf(r).map(([id, p]) => [id, p.score]));
    const { results, multiplier, voteCounts, majorityIds, modifierNote, scores, swap } = computeResults(r, overrides, scoresBefore);
    const dossierId = q.kind === 'dossier' ? dossierAnswerId(r) : null;
    const ownerId = q.kind === 'whose' ? photoOwnerId(r) : null;
    const bluff = q.kind === 'bluff' ? bluffRound(code, r, q.id) : null;
    const estimation = q.kind === 'estimate' ? getEstimationQuestion(q.id) : null;
    const answer = bluff ? bluff.task.truth
      : estimation ? formatEstimate(estimation.value, q)
      : q.kind === 'quiz'
      ? getQuizQuestion(q.id)!.answer
      : dossierId ? r.players?.[dossierId]?.name ?? ''
      : ownerId ? r.players?.[ownerId]?.name ?? '' : '';
    const reveal: RevealData = {
      questionId: q.id, answer, results, scoresBefore, voteCounts, majorityIds, multiplier,
      modifier: q.modifier ?? null, modifierNote, swap, ownerId,
      note: estimation?.note ?? null,
      truthId: bluff?.truthId, lieIds: bluff?.lieIds,
      freeVotes: q.kind === 'free_text' ? r.currentVotes ?? {} : undefined,
      freeAuthors: q.kind === 'free_text' ? r.freeAuthors ?? {} : undefined,
    };
    const entries = Object.entries(results);
    const subs = r.currentSubmissions ?? {};
    const isVote = q.kind === 'vote_classic' || q.kind === 'vote_double' || q.kind === 'dossier' || q.kind === 'whose';
    const history: HistoryEntry = {
      questionId: q.id,
      mode: q.mode,
      kind: q.kind,
      points: Object.fromEntries(entries.map(([id, res]) => [id, res.points])),
      targets: isVote ? Object.fromEntries(entries.filter(([, res]) => res.targetId).map(([id, res]) => [id, res.targetId!])) : undefined,
      guesses: q.kind === 'vote_double' ? Object.fromEntries(entries.filter(([, res]) => res.guessId).map(([id, res]) => [id, res.guessId!])) : undefined,
      majorityIds,
      comments: Object.fromEntries(entries.filter(([, res]) => res.comment).map(([id]) => [id, true as const])),
      commentTexts: Object.fromEntries(entries.filter(([, res]) => res.comment).map(([id, res]) => [id, res.comment!])),
      responseMs: Object.fromEntries(
        entries.filter(([id]) => subs[id]?.submittedAt && r.meta.questionStartedAt)
          .map(([id]) => [id, Math.max(0, subs[id].submittedAt - r.meta.questionStartedAt!)]),
      ),
      votesReceived: q.kind === 'quiz' ? undefined : Object.fromEntries(entries.map(([id, res]) => [id, res.votesReceived])),
    };
    const jokerPatch: Record<string, unknown> = {};
    for (const [id, res] of entries) if (res.jokerUsed && r.players?.[id]) jokerPatch[`players/${id}/jokers/${res.jokerUsed}`] = false;
    update({
      ...scorePatch(scores, r),
      ...jokerPatch,
      reveal,
      [`history/${historyKeyOf(r)}`]: history,
      'meta/phase': 'REVEAL',
      'meta/phaseEndsAt': autoAdvanceAt(r),
      'meta/audioPlaying': false,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [code, roomRef, update]);

  /** Arbitrage Hôte : accepte / refuse une réponse puis recalcule toute la question. */
  const setOverride = useCallback(
    (pid: string, value: boolean | null) => {
      const r = roomRef.current;
      if (!r?.reveal || !r.currentQuestion) return;
      const overrides = { ...(r.hostOverrides ?? {}) };
      if (value === null) delete overrides[pid];
      else overrides[pid] = value;
      const { results, scores, swap, modifierNote } = computeResults(r, overrides, r.reveal.scoresBefore);
      update({
        ...scorePatch(scores, r),
        [`hostOverrides/${pid}`]: value,
        'reveal/results': results,
        'reveal/swap': swap,
        'reveal/modifierNote': modifierNote,
        ...(r.meta.phaseEndsAt ? { 'meta/phaseEndsAt': Math.max(r.meta.phaseEndsAt, autoAdvanceAt(r) ?? 0) } : {}),
        [`history/${historyKeyOf(r)}/points`]: Object.fromEntries(
          Object.entries(results).map(([id, res]) => [id, res.points]),
        ),
      });
    },
    [roomRef, update],
  );

  const showIntro = useCallback(
    (index: number, title: string, subtitle: string | null, ms: number, prep: PrepState) =>
      update({
        'meta/prep': prep,
        'meta/phase': 'INTRO_ROUND',
        'meta/questionIndex': index,
        'meta/introTitle': title,
        'meta/introSubtitle': subtitle,
        'meta/phaseEndsAt': serverNow() + ms,
        'meta/audioPlaying': false,
        'meta/step': null,
        currentQuestion: null,
        currentSubmissions: null,
        currentVotes: null,
        freeAuthors: null,
        hostOverrides: null,
        reveal: null,
      }),
    [update],
  );

  /** Roue du Père Noël : le résultat est tiré tout de suite, la TV anime la roue. */
  const startWheel = useCallback(
    (target: number, prep: PrepState) => {
      const r = roomRef.current;
      const segments = wheelEventsFor(r?.meta.activeMode);
      if (!r || !segments.length) return;
      const now = serverNow();
      const resultIndex = Math.floor(Math.random() * segments.length);
      update({
        'meta/phase': 'WHEEL',
        'meta/prep': { ...prep, wheel: false },
        'meta/wheel': { segments, resultIndex, spinStartedAt: now, spinMs: WHEEL_SPIN_MS, target },
        'meta/pendingModifier': { id: segments[resultIndex], questionIndex: target },
        'meta/phaseEndsAt': now + WHEEL_SPIN_MS + WHEEL_RESULT_MS,
        'meta/audioPlaying': false,
        'meta/step': null,
        currentQuestion: null,
        currentSubmissions: null,
        currentVotes: null,
        freeAuthors: null,
        hostOverrides: null,
        reveal: null,
      });
    },
    [roomRef, update],
  );

  /** Finale Tout ou Rien : les joueurs misent avant de voir la question. */
  const startBet = useCallback(
    (index: number, prep: PrepState) => {
      const now = serverNow();
      update({
        'meta/phase': 'FINALE_BET',
        'meta/questionIndex': index,
        'meta/prep': prep,
        'meta/phaseEndsAt': now + BET_SECONDS * 1000,
        'meta/audioPlaying': false,
        'meta/step': null,
        bets: null,
        currentQuestion: null,
        currentSubmissions: null,
        currentVotes: null,
        freeAuthors: null,
        hostOverrides: null,
        reveal: null,
      });
    },
    [update],
  );

  /** Dernière question passée : podium, ou classement avant le jeu suivant de la « Grande Soirée ». */
  const finishGame = (r: RoomState) => {
    if (!nextStep(r.meta.show)) return update({ 'meta/phase': 'FINAL_AWARDS', 'meta/finalAt': serverNow(), 'meta/phaseEndsAt': null, 'meta/prep': null });
    const auto = autoAdvanceAt(r);
    return update({ 'meta/phase': 'LEADERBOARD', 'meta/phaseEndsAt': auto && Math.max(auto, serverNow() + SHOW_BREAK_SECONDS * 1000), 'meta/prep': null });
  };

  /**
   * Enchaîne les étapes avant la question `index` : roue automatique, bannière
   * (épreuve du Quiz Musique, finale ×2), mises Tout ou Rien, puis la question.
   * `done` marque l'étape qui vient de se terminer.
   */
  const advanceTo = useCallback(
    (index: number, done: Partial<Omit<PrepState, 'index'>> = {}) => {
      const r = roomRef.current;
      if (!r) return;
      if (index >= r.meta.totalQuestions) {
        finishGame(r);
        return;
      }
      const prep: PrepState = { ...(r.meta.prep?.index === index ? r.meta.prep : freshPrep(index)), ...done };
      const finale = isAllOrNothing(r, index);
      if (!prep.wheel && !finale && r.settings.wheelMode === 'auto' && index % WHEEL_EVERY === 0 && wheelEventsFor(r.meta.activeMode).length) {
        return startWheel(index, prep);
      }
      if (!prep.intro) {
        const next = { ...prep, intro: false };
        const id = r.meta.playlist?.[index];
        if ((r.meta.activeMode === 'musique' || r.meta.activeMode === 'rap' || r.meta.activeMode === 'dessins') && id && !finale) {
          const mt = ROUND_TYPES.find((t) => t.id === getQuizQuestion(id)?.musicType);
          if (mt) return showIntro(index, `${mt.emoji} ${mt.label}`, `Question ${index + 1} / ${r.meta.totalQuestions}`, INTRO_SHORT_MS, next);
        }
        if (isDoubleFinale(r, index)) return showIntro(index, '🔥 Manche finale', 'Tous les points sont doublés !', INTRO_SHORT_MS, next);
      }
      if (!prep.bet && finale) return startBet(index, prep);
      startQuestion(index);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [roomRef, startQuestion, showIntro, startWheel, startBet, update],
  );

  /** Début d'une partie : bannière du mode puis question 1. */
  const roundPatch = (r: RoomState, mode: GameMode, playlist: string[], show: ShowState | null = r.meta.show ?? null): Record<string, unknown> => {
    const finale = !!currentStep(show)?.finale;
    const m = MODES.find((x) => x.id === mode)!;
    const unit = mode === 'betisier' ? 'manche' : mode === 'photos' ? 'photo' : mode === 'selfies' ? 'tête' : 'question';
    return {
      'meta/phase': 'INTRO_ROUND',
      'meta/activeMode': mode,
      'meta/playlist': playlist,
      'meta/totalQuestions': playlist.length,
      'meta/questionIndex': 0,
      'meta/roundIndex': r.meta.roundIndex + 1,
      'meta/show': show,
      'meta/introTitle': finale ? '🏆 Grande finale' : tx(`${m.emoji} ${m.label}`),
      'meta/introSubtitle': `${show ? `Jeu ${show.index + 1} / ${show.steps.length} · ` : ''}${playlist.length} ${unit}${playlist.length > 1 ? 's' : ''} — ${finale ? 'et à la fin, vos mises !' : 'préparez vos téléphones !'}`,
      'meta/phaseEndsAt': serverNow() + INTRO_MODE_MS,
      'meta/paused': false,
      'meta/remainingMsOnPause': null,
      'meta/step': null,
      'meta/prep': freshPrep(0),
      'meta/wheel': null,
      'meta/pendingModifier': null,
      currentQuestion: null,
      currentSubmissions: null,
      currentVotes: null,
      freeAuthors: null,
      hostOverrides: null,
      reveal: null,
      // « Grande Soirée » : les trophées portent sur tous les jeux.
      ...(show && show.index > 0 ? {} : { history: null }),
      bets: null,
      bluffTasks: null,
      bluffLies: null,
      rankBase: currentScores(r),
    };
  };

  /* ---- À qui la photo ? : dépôt des photos ------------------------ */

  /** Les photos reçues sont traitées une par une (pas de dépassement du quota). */
  const ingestChain = useRef<Promise<void>>(Promise.resolve());
  const ingesting = useRef(0);

  const ownedCount = (pid: string) => guessPhotos.ids().filter((id) => guessPhotos.owner(id) === pid).length;

  /** Récupère une photo envoyée par un téléphone, la garde sur ce PC et l'efface du serveur. */
  const ingestPhoto = useCallback(
    (pid: string, photoId: string, data: string) => {
      ingesting.current++;
      ingestChain.current = ingestChain.current.then(async () => {
        const r = roomRef.current;
        try {
          const ok = !!r?.players?.[pid] && r.meta.phase === 'PHOTO_DROP' && photoId.startsWith(GUESS_PREFIX)
            && typeof data === 'string' && data.startsWith('data:image/') && ownedCount(pid) < photosPerPlayer(r);
          if (ok) {
            const raw = await (await fetch(data)).blob();
            // Re-compression : vérifie que c'est bien une image et limite sa taille.
            await guessPhotos.put(photoId, await shrinkImage(raw, GUESS_PHOTO_MAX_SIDE, GUESS_PHOTO_QUALITY), pid);
          }
        } catch {
          /* image illisible : ignorée */
        }
        await backend.update(path, { [`photoUploads/${pid}/${photoId}`]: null, [`photoCounts/${pid}`]: ownedCount(pid) });
      }).finally(() => {
        ingesting.current--;
      });
    },
    [roomRef, path],
  );

  /** Bots de test : images générées directement sur le PC hôte. */
  const botPhotos = useCallback(
    (pid: string, name: string, round: number, per: number) => {
      ingesting.current++;
      ingestChain.current = ingestChain.current.then(async () => {
        for (let n = ownedCount(pid); n < per; n++) await guessPhotos.put(`${GUESS_PREFIX}b${round}${pid}${n}`, await botPhoto(name, n), pid);
        await backend.update(path, { [`photoCounts/${pid}`]: ownedCount(pid) });
      }).finally(() => {
        ingesting.current--;
      });
    },
    [path],
  );

  /** Photos utilisables : celles des joueurs encore dans la partie. */
  const usablePhotos = (r: RoomState) => guessPhotos.ids().filter((id) => {
    const o = guessPhotos.owner(id);
    return !!o && !!r.players?.[o];
  });
  /** Il faut les photos d'au moins 2 joueurs. */
  const dropReady = (r: RoomState) => ingesting.current === 0 && new Set(usablePhotos(r).map(guessPhotos.owner)).size >= 2;

  /** Fin du dépôt : ordre 100 % aléatoire, puis bannière et première photo. */
  const finishDrop = useCallback(() => {
    const r = roomRef.current;
    if (!r || r.meta.phase !== 'PHOTO_DROP') return;
    if (!dropReady(r)) return;
    update({ ...roundPatch(r, 'photos', shuffle(usablePhotos(r))), 'meta/roundIndex': r.meta.roundIndex, photoUploads: null });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [roomRef, update]);

  /** Grand Bluff : fin de l'écriture, place aux questions. */
  const finishWriting = useCallback(() => {
    const r = roomRef.current;
    if (!r || r.meta.phase !== 'BLUFF_WRITE') return;
    // Un joueur parti sans rien écrire : sa question n'intéresse plus personne.
    const playlist = (r.meta.playlist ?? []).filter((id) => {
      const ref = parseBluffId(id);
      return !!ref && (r.players?.[ref.playerId]?.active || writtenLies(r, ref.playerId, ref.n).length > 0);
    });
    if (!playlist.length) {
      if (r.meta.show) continueShow(r.meta.show, r.meta.show.index + 1);
      else update({ 'meta/phase': 'MODE_MENU', 'meta/phaseEndsAt': null });
      return;
    }
    update({
      'meta/phase': 'INTRO_ROUND',
      'meta/playlist': playlist,
      'meta/totalQuestions': playlist.length,
      'meta/introSubtitle': 'Une seule réponse est vraie… ne vous faites pas avoir !',
      'meta/phaseEndsAt': serverNow() + INTRO_MODE_MS,
    });
  }, [roomRef, update]);

  /** Lance un jeu, seul (`show` null) ou comme étape de la « Grande Soirée ». Renvoie l'explication s'il ne peut pas démarrer. */
  const launchGame = (mode: GameMode, resetScores: boolean, show: ShowState | null): string | null => {
    const r = roomRef.current!;
    const step = currentStep(show);
    const settings: Settings = step
      ? { ...r.settings, questionCount: step.count, perGenerationCount: Math.max(1, Math.round(step.count / 4)) }
      : r.settings;
    const scores: Record<string, unknown> = {};
    if (resetScores) {
      for (const [pid] of playersOf(r)) {
        scores[`players/${pid}/score`] = 0;
        scores[`players/${pid}/cheater`] = null;
      }
      scores.rankBase = Object.fromEntries(playersOf(r).map(([pid]) => [pid, 0]));
    }
    if (mode === 'photos') {
      // Dépôt des photos d'abord ; la partie démarre quand tout le monde a envoyé les siennes.
      const patch = {
        ...roundPatch(r, mode, [], show),
        ...scores,
        'meta/phase': 'PHOTO_DROP',
        'meta/introTitle': null,
        'meta/introSubtitle': null,
        // Pas de chrono : on attend tout le monde, ou Espace.
        'meta/phaseEndsAt': null,
        'meta/prep': null,
        photoUploads: null,
        photoCounts: null,
      };
      void guessPhotos.clear().then(() => update(patch));
      return null;
    }
    if (mode === 'bluff') {
      const ids = playersOf(r).filter(([, p]) => p.active).map(([id]) => id);
      if (ids.length < MIN_BLUFF_PLAYERS) return `Il faut au moins ${MIN_BLUFF_PLAYERS} joueurs pour bluffer.`;
      const per = step ? 1 : Math.max(1, Math.min(3, r.settings.bluffPerPlayer ?? 1));
      const tasks = dealBluff(ids, pickFresh(mode, DATA.bluff.filter((q) => fitsTheme(`${q.prompt} ${q.truth}`, settings.theme)), ids.length * per), per);
      update({
        ...roundPatch(r, mode, buildBluffPlaylist(tasks), show),
        ...scores,
        bluffTasks: tasks,
        'meta/phase': 'BLUFF_WRITE',
        'meta/phaseEndsAt': serverNow() + (BLUFF_WRITE_SECONDS + (per - 1) * BLUFF_WRITE_EXTRA_SECONDS) * 1000,
      });
      return null;
    }
    if (mode === 'selfies' && hideableIds(r).length < MIN_SELFIES)
      return `Il faut au moins ${MIN_SELFIES} selfies. Sur les téléphones : « 🤳 Ajouter mon selfie ».`;
    const playlist = mode === 'selfies' ? buildSelfiePlaylist(hideableIds(r)) : mode === 'betisier' ? buildBetisierPlaylist(settings, photoIds()) : buildPlaylist(mode, settings);
    if (!playlist.length) return 'Aucune question disponible avec ces réglages.';
    prefetchPreviews(playlist.map((id) => getQuizQuestion(id)?.itunesId ?? 0).filter(Boolean));
    update({ ...roundPatch(r, mode, playlist, show), ...scores });
    return null;
  };

  /** « Grande Soirée » : lance le jeu n° `from` ; un jeu impossible (plus assez de selfies…) est sauté. */
  const continueShow = (show: ShowState, from: number, resetScores = false): string | null => {
    let error: string | null = null;
    for (let index = from; index < show.steps.length; index++) {
      error = launchGame(show.steps[index].mode, resetScores, { ...show, index });
      if (error === null) return null;
    }
    if (from > 0) update({ 'meta/phase': 'FINAL_AWARDS', 'meta/finalAt': serverNow(), 'meta/phaseEndsAt': null, 'meta/prep': null, 'meta/paused': false });
    return error;
  };

  /* ---- Actions Hôte ---------------------------------------------- */

  const actions = useMemo(() => {
    const get = () => roomRef.current!;
    return {
      openMenu: () => update({ 'meta/phase': 'MODE_MENU' }),
      backToLobby: () => update({ 'meta/phase': 'LOBBY', 'meta/paused': false }),
      updateSettings: (patch: Partial<Settings>) =>
        update(Object.fromEntries(Object.entries(patch).map(([k, v]) => [`settings/${k}`, v]))),

      startMode: (mode: GameMode, resetScores: boolean) => launchGame(mode, resetScores, null),

      /** « Grande Soirée » : enchaîne tous les jeux du programme, jusqu'à la grande finale. */
      startShow: (steps: ShowStep[], resetScores: boolean) => continueShow({ steps, index: 0, id: serverNow() }, 0, resetScores),

      /** « Grande Soirée » : passe au jeu suivant (fin du classement, ou bouton de l'hôte). */
      skipGame() {
        const { show, roundIndex } = get().meta;
        if (show) once(`show-${roundIndex}`, () => continueShow(show, show.index + 1));
      },

      /** Touche Espace. */
      next() {
        const r = get();
        const { phase, questionIndex, totalQuestions } = r.meta;
        switch (phase) {
          case 'LOBBY':
            return update({ 'meta/phase': 'MODE_MENU' });
          case 'PHOTO_DROP':
            // Espace : on commence avec les photos déjà reçues (2 joueurs minimum).
            if (dropReady(r)) once(`drop-${r.meta.roundIndex}`, finishDrop);
            return undefined;
          case 'BLUFF_WRITE':
            // Espace : on n'attend plus les retardataires (sans effet tant que personne n'a fini).
            if (Object.keys(r.bluffTasks ?? {}).some((id) => liesDone(r, id) > 0)) once(`bluff-${r.meta.roundIndex}`, finishWriting);
            return undefined;
          case 'INTRO_ROUND':
            return once(`intro-${questionIndex}-${r.meta.phaseEndsAt}`, () => advanceTo(questionIndex, { intro: true }));
          case 'WHEEL': {
            const w = r.meta.wheel;
            if (w) once(`wheel-${w.spinStartedAt}`, () => advanceTo(w.target, { wheel: true }));
            return undefined;
          }
          case 'FINALE_BET':
            return once(`bet-${r.meta.roundIndex}-${questionIndex}`, () => advanceTo(questionIndex, { bet: true }));
          case 'LOCKED_SUSPENSE':
            return once(`reveal-${r.meta.questionStartedAt}`, revealQuestion);
          case 'REVEAL': {
            const last = questionIndex + 1 >= totalQuestions;
            if (last) return finishGame(r);
            // Jeux courts de la « Grande Soirée » : le classement s'affiche seulement à la fin de chaque jeu.
            if (!(r.meta.show && totalQuestions <= 8) && !r.settings.hideLeaderboardBeforeFinal && (questionIndex + 1) % LEADERBOARD_EVERY === 0)
              return update({ 'meta/phase': 'LEADERBOARD', 'meta/phaseEndsAt': autoAdvanceAt(r) });
            return advanceTo(questionIndex + 1);
          }
          case 'LEADERBOARD':
            if (r.meta.show && questionIndex + 1 >= totalQuestions) return actions.skipGame();
            update({ rankBase: currentScores(r) });
            return advanceTo(questionIndex + 1);
          case 'FINAL_AWARDS':
            // Espace pendant le podium à suspense : résultat complet tout de suite.
            if (finalRunning(r)) update({ 'meta/finalAt': 0 });
            return undefined;
          default:
            return undefined;
        }
      },

      /** Touche R : clôt la question / révèle immédiatement. */
      revealNow() {
        const r = get();
        if (r.meta.phase === 'QUESTION' && r.meta.step === 'write') once(`vote-${r.meta.questionStartedAt}`, startFreeVote);
        else if (r.meta.phase === 'QUESTION' && r.meta.step === 'show') once(`show-${r.meta.questionStartedAt}`, startVoting);
        else if (r.meta.phase === 'QUESTION') once(`lock-${r.meta.questionStartedAt}`, lockQuestion);
        else if (r.meta.phase === 'LOCKED_SUSPENSE') once(`reveal-${r.meta.questionStartedAt}`, revealQuestion);
      },

      /** Touche P : pause repas. */
      togglePause() {
        const r = get();
        const now = serverNow();
        if (!r.meta.paused && finalRunning(r)) return;
        if (r.meta.paused) {
          update({
            'meta/paused': false,
            'meta/phaseEndsAt': r.meta.remainingMsOnPause !== null ? now + r.meta.remainingMsOnPause : r.meta.phaseEndsAt,
            'meta/remainingMsOnPause': null,
          });
        } else {
          update({
            'meta/paused': true,
            'meta/remainingMsOnPause': r.meta.phaseEndsAt ? Math.max(0, r.meta.phaseEndsAt - now) : null,
          });
        }
      },

      setOverride,

      /** Lance la Roue du Père Noël pour la prochaine question (bouton / touche W). */
      spinWheel(): boolean {
        const r = get();
        const target = wheelTarget(r);
        if (target === null) return false;
        const prep = r.meta.prep?.index === target ? r.meta.prep : freshPrep(target);
        // Depuis une bannière : elle est considérée comme vue.
        startWheel(target, { ...prep, intro: prep.intro || r.meta.phase === 'INTRO_ROUND' });
        return true;
      },

      addBots(count: number) {
        const r = get();
        const players = playersOf(r);
        const inLobby = r.meta.phase === 'LOBBY' || r.meta.phase === 'MODE_MENU';
        const usedAvatars = new Set(players.map(([, p]) => p.avatar));
        const usedColors = new Set(players.map(([, p]) => p.color));
        const usedNames = new Set(players.map(([, p]) => p.name));
        const botNames = r.settings.theme === 'noel' ? BOT_NAMES : PARTY_BOT_NAMES;
        const startScore = !inLobby && r.settings.lateJoinScoreMode === 'average' ? averageScore(r) : 0;
        const patch: Record<string, unknown> = {};
        const n = Math.min(count, MAX_PLAYERS - players.length);
        for (let i = 0; i < n; i++) {
          const avatar = AVATARS.find((a) => !usedAvatars.has(a.id))!.id;
          const color = PLAYER_COLORS.find((c) => !usedColors.has(c)) ?? PLAYER_COLORS[0];
          const name = botNames.find((b) => !usedNames.has(b)) ?? `Bot ${i}`;
          usedAvatars.add(avatar);
          usedColors.add(color);
          usedNames.add(name);
          const bot: Player = {
            name, avatar, color, generation: pick(GENERATIONS).id, duoId: 'Solo', score: startScore,
            active: true, isBot: true, joinedAtQuestion: r.meta.questionIndex, joinedAt: Date.now() + i,
            jokers: { double: true, shield: true, poker: true },
            character: randomCharacter(),
          };
          patch[`players/b_${Math.random().toString(36).slice(2, 7)}`] = bot;
        }
        if (n > 0) update(patch);
        return n;
      },

      togglePlayerActive: (pid: string) => {
        const p = get().players?.[pid];
        if (p) update({ [`players/${pid}/active`]: !p.active });
      },

      /** Tricheur : retiré du classement final (annulable). */
      toggleCheater: (pid: string) => {
        const r = get();
        const p = r.players?.[pid];
        if (!p || (!p.cheater && !canDisqualify(r))) return;
        update({ [`players/${pid}/cheater`]: p.cheater ? null : true });
        if (!p.cheater) soundManager.play('chambrage');
      },

      removePlayer: (pid: string) => update({ [`players/${pid}`]: null, [`currentSubmissions/${pid}`]: null }),

      backToMenu(keepScores: boolean) {
        const r = get();
        const patch: Record<string, unknown> = {
          'meta/phase': 'MODE_MENU',
          'meta/paused': false,
          'meta/phaseEndsAt': null,
          'meta/audioPlaying': false,
          'meta/step': null,
          'meta/prep': null,
          'meta/wheel': null,
          'meta/pendingModifier': null,
          'meta/show': null,
          currentQuestion: null,
          currentSubmissions: null,
          currentVotes: null,
          freeAuthors: null,
          hostOverrides: null,
          reveal: null,
          bets: null,
          bluffTasks: null,
          bluffLies: null,
        };
        if (!keepScores)
          for (const [pid] of playersOf(r)) {
            patch[`players/${pid}/score`] = 0;
            patch[`players/${pid}/cheater`] = null;
          }
        update(patch);
      },

      setAudioPlaying: (playing: boolean) => {
        if (!!get().meta.audioPlaying !== playing) update({ 'meta/audioPlaying': playing });
      },

      /** Extrait introuvable / illisible : la question repasse en mode texte (sans son). */
      audioFailed() {
        const r = get();
        const q = r.currentQuestion;
        if (!q?.audioUrl) return;
        const full = getQuizQuestion(q.id);
        update({
          'currentQuestion/audioUrl': null,
          'currentQuestion/prompt': full?.question ?? q.prompt,
          'meta/audioPlaying': false,
        });
      },
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [roomRef, update, lockQuestion, startFreeVote, startVoting, revealQuestion, advanceTo, startWheel, setOverride, finishDrop, finishWriting]);

  /* Pré-charge les extraits musicaux dès l'ouverture de l'écran TV. */
  useEffect(() => {
    for (const list of [DATA.musique, DATA.rap, DATA.dessins]) prefetchPreviews(list.map((q) => q.itunesId ?? 0).filter(Boolean));
  }, []);

  /* ---- Boucle d'horloge (auto-transitions + bots) ----------------- */

  useEffect(() => {
    const tick = () => {
      const r = roomRef.current;
      if (!r || r.meta.paused) return;
      const m = r.meta;
      const now = serverNow();

      // « À qui la photo ? » : récupération des photos, bots, fin du dépôt.
      if (m.phase === 'PHOTO_DROP') {
        const per = photosPerPlayer(r);
        for (const [pid, list] of Object.entries(r.photoUploads ?? {}))
          for (const [photoId, up] of Object.entries(list ?? {}))
            if (up) once(`ingest-${photoId}-${up.at}`, () => ingestPhoto(pid, photoId, up.data));
        for (const [pid, p] of playersOf(r))
          if (p.isBot && p.active) once(`botphotos-${m.roundIndex}-${pid}`, () => botPhotos(pid, p.name, m.roundIndex, per));
        const counts = r.photoCounts ?? {};
        const active = playersOf(r).filter(([, p]) => p.active).map(([id]) => id);
        const allSent = active.length >= 2 && active.every((id) => (counts[id] ?? 0) >= per);
        if (allSent && dropReady(r)) once(`drop-${m.roundIndex}`, finishDrop);
      }

      // Grand Bluff : mensonges des bots, puis on enchaîne quand tout le monde a écrit (ou fin du temps).
      if (m.phase === 'BLUFF_WRITE') {
        const authors = Object.keys(r.bluffTasks ?? {}).filter((id) => r.players?.[id]?.active);
        for (const pid of authors) {
          if (!r.players![pid].isBot) continue;
          r.bluffTasks![pid].forEach((task, n) => once(`botlies-${m.roundIndex}-${pid}-${n}`, () => {
            const [a, b] = shuffle(getBluffQuestion(task.id)?.decoys ?? []);
            backend.set(`${path}/bluffLies/${pid}/n${n}`, { a, b });
          }));
        }
        if ((authors.length > 0 && authors.every((id) => bluffReady(r, id))) || (m.phaseEndsAt && now >= m.phaseEndsAt))
          once(`bluff-${m.roundIndex}`, finishWriting);
      }

      if (m.phase === 'INTRO_ROUND' && m.phaseEndsAt && now >= m.phaseEndsAt) {
        once(`intro-${m.questionIndex}-${m.phaseEndsAt}`, () => advanceTo(m.questionIndex, { intro: true }));
      }

      // Roue : fin de l'animation + affichage du résultat → on enchaîne.
      if (m.phase === 'WHEEL' && m.wheel && m.phaseEndsAt && now >= m.phaseEndsAt) {
        const w = m.wheel;
        once(`wheel-${w.spinStartedAt}`, () => advanceTo(w.target, { wheel: true }));
      }

      // Finale Tout ou Rien : mises des bots, puis question quand tout le monde a misé (ou fin du temps).
      if (m.phase === 'FINALE_BET' && m.phaseEndsAt) {
        const betKey = `${m.roundIndex}-${m.questionIndex}`;
        const bets = r.bets ?? {};
        const started = m.phaseEndsAt - BET_SECONDS * 1000;
        for (const [pid, p] of playersOf(r)) {
          if (!p.isBot || !p.active || bets[pid]) continue;
          const delay = 1500 + (hashSeed(pid) % 6000);
          if (now >= started + delay)
            once(`botbet-${betKey}-${pid}`, () => backend.set(`${path}/bets/${pid}`, { pct: pick(BET_STEPS), at: now }));
        }
        const active = playersOf(r).filter(([, p]) => p.active).map(([id]) => id);
        if ((active.length > 0 && active.every((id) => bets[id])) || now >= m.phaseEndsAt)
          once(`bet-${betKey}`, () => advanceTo(m.questionIndex, { bet: true }));
      }

      if (m.phase === 'QUESTION' && r.currentQuestion && m.questionStartedAt) {
        const q = r.currentQuestion;
        const subs = r.currentSubmissions ?? {};
        const votes = r.currentVotes ?? {};
        const step = q.kind === 'free_text' ? m.step ?? 'write' : null;
        const stepKey = `${m.questionStartedAt}-${step}`;
        // Bots : délais de réponse variés, planifiés au début de chaque étape.
        if (bots.current.key !== stepKey) {
          const maxDelay = Math.min(r.settings.timerSeconds * 700, 14000);
          const plan: Record<string, number> = {};
          for (const [pid, p] of playersOf(r)) if (p.isBot) plan[pid] = 1200 + Math.random() * (maxDelay - 1200);
          bots.current = { key: stepKey, start: now, plan };
        }
        for (const [pid, delay] of Object.entries(bots.current.plan)) {
          const bot = r.players?.[pid];
          if (!bot?.active || !q.eligible[pid] || now < bots.current.start + delay || step === 'show' || pid === q.authorId) continue;
          if (step === 'vote') {
            if (votes[pid]) continue;
            const authors = r.freeAuthors ?? {};
            const options = (q.freeAnswers ?? []).filter((a) => authors[a.id] !== pid);
            if (options.length)
              once(`botvote-${stepKey}-${pid}`, () => backend.set(`${path}/currentVotes/${pid}`, pick(options).id));
            continue;
          }
          if (subs[pid]) continue;
          once(`bot-${stepKey}-${pid}`, () => {
            const sub = q.kind === 'quiz' ? botQuizAnswer(q)
              : q.kind === 'free_text' ? botFreeText()
              : q.kind === 'estimate' ? { answerValue: String(Math.round((getEstimationQuestion(q.id)?.value ?? 10) * (0.5 + Math.random()))), submittedAt: 0 }
              : q.kind === 'bluff' ? { answerValue: pick(q.bluffOptions ?? []).id, submittedAt: 0 }
              : q.kind === 'whose' ? { targetId: pick((q.mode === 'selfies' ? hideableIds(r) : eligibleActiveIds(r)).filter((id) => id !== pid)) ?? null, submittedAt: 0 }
              : botVote(pid, r);
            backend.set(`${path}/currentSubmissions/${pid}`, clean({ ...sub, submittedAt: now }));
          });
        }
        const timeUp = !!m.phaseEndsAt && now >= m.phaseEndsAt;
        if (step === 'write') {
          const ids = eligibleActiveIds(r);
          if ((ids.length > 0 && ids.every((id) => subs[id])) || timeUp) once(`vote-${m.questionStartedAt}`, startFreeVote);
        } else if (step === 'show') {
          if (timeUp) once(`show-${m.questionStartedAt}`, startVoting);
        } else if (step === 'vote') {
          const voters = freeVoters(r);
          if ((voters.length > 0 && voters.every((id) => votes[id])) || timeUp) once(`lock-${m.questionStartedAt}`, lockQuestion);
        } else {
          const ids = answeringIds(r);
          if ((ids.length > 0 && ids.every((id) => subs[id])) || timeUp) once(`lock-${m.questionStartedAt}`, lockQuestion);
        }
      }

      // Bots : quelques réactions emoji pendant la révélation.
      if (m.phase === 'REVEAL') {
        for (const [pid, p] of playersOf(r)) {
          if (!p.isBot) continue;
          once(`react-${m.questionStartedAt}-${pid}`, () => {
            if (Math.random() < 0.35) {
              const t = setTimeout(() => {
                pendingTimers.current.delete(t);
                backend.push(`${path}/reactions`, { playerId: pid, emoji: pick(REACTION_EMOJIS), ts: serverNow() });
              }, Math.random() * 3000);
              pendingTimers.current.add(t);
            }
          });
        }
      }

      // Nettoyage des réactions de plus de 5 s.
      const stale = Object.entries(r.reactions ?? {}).filter(([, x]) => now - x.ts > REACTION_TTL_MS);
      if (stale.length && now - lastCleanup.current > 1000) {
        lastCleanup.current = now;
        update(Object.fromEntries(stale.map(([k]) => [`reactions/${k}`, null])));
      }

      if (m.phase === 'LOCKED_SUSPENSE' && m.phaseEndsAt && now >= m.phaseEndsAt) {
        once(`reveal-${m.questionStartedAt}`, revealQuestion);
      }

      // Bouton « Passer » : tous les joueurs ont appuyé sur leur téléphone → on enchaîne.
      if (m.phase === 'REVEAL' || m.phase === 'LEADERBOARD') {
        const skip = skipStatus(r);
        if (skip.all) once(`skip-${skip.key}`, actions.next);
      }

      // Mode semi-automatique : après la réponse ou le classement, on enchaîne tout seul.
      if ((m.phase === 'REVEAL' || m.phase === 'LEADERBOARD') && m.phaseEndsAt && now >= m.phaseEndsAt) {
        once(`auto-${m.phase}-${m.questionIndex}-${m.phaseEndsAt}`, actions.next);
      }
    };
    const id = setInterval(tick, 200);
    const timers = pendingTimers.current;
    return () => {
      clearInterval(id);
      for (const t of timers) clearTimeout(t);
      timers.clear();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [roomRef, path, update, advanceTo, lockQuestion, startFreeVote, startVoting, revealQuestion, actions, ingestPhoto, botPhotos, finishDrop, finishWriting]);

  return actions;
}

export type HostActions = ReturnType<typeof useHostEngine>;
