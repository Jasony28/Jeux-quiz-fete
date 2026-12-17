/**
 * STRESS-TEST « pires cas » — à désactiver le soir J :
 *   - soit en ne mettant pas `?stressTest=1` dans l'URL,
 *   - soit définitivement via STRESS_TEST_ALLOWED = false (src/config/gameConfig.ts).
 *
 * Deux usages :
 *  1. Aperçu instantané (aucune écriture en base) :
 *       /host?stressTest=1&view=reveal-free&players=12
 *       /play?stressTest=1&view=vote&players=12
 *     avec un sélecteur de phase flottant.
 *  2. Partie réelle stressée : /host?stressTest=1 → bouton « Stress-test 12 bots » dans le Lobby ;
 *     les pools de questions sont remplacés par les questions longues ci-dessous et les bots
 *     écrivent des justifications de 40 caractères / réponses libres de 60 caractères.
 */
import { AVATARS, PLAYER_COLORS, STRESS_TEST_ALLOWED } from '../config/gameConfig';
import { DEFAULT_SETTINGS, initialMeta } from '../lib/room';
import type {
  Difficulty, FamilleQuestion, HistoryEntry, Phase, Player, PlayerResult, PublicQuestion, QuizQuestion, RoomState,
  Submission,
} from '../types';

export function isStressTest(): boolean {
  if (!STRESS_TEST_ALLOWED || typeof location === 'undefined') return false;
  return new URLSearchParams(location.search).get('stressTest') === '1';
}

/* ------------------------------------------------------------------ */
/* Données extrêmes                                                    */
/* ------------------------------------------------------------------ */

/** 12 prénoms composés de 14 caractères exactement. */
export const STRESS_NAMES = [
  'Jean-Alexandre', 'Marie-Caroline', 'Pierre-Antoine', 'Anne-Charlotte',
  'Marie-Bérénice', 'Paul-Alexandre', 'Jean-Sébastien', 'Louise-Héloïse',
  'Charles-Edward', 'Marie-Fernande', 'Pierre-Etienne', 'Anne-Elisabeth',
];

/** Scores extrêmes mélangés. */
export const STRESS_SCORES = [12450, 0, -150, 8720, 3100, 10990, 450, 6200, 9990, 1250, 7340, 2080];

/** 12 justifications de 40 caractères. */
export const STRESS_COMMENTS = [
  "Il a oublié la bûche trois ans de suite!",
  "Toujours en retard, même pour la bûche !",
  "Elle confond toujours Noël et Nouvel An.",
  "Souvenir du réveillon 2019, sans appel !",
  "La dinde a brûlé à cause de lui, encore!",
  "Elle a offert le même pull à la tablée !",
  "Il dort dès vingt-deux heures, toujours.",
  "Toujours le dernier à ouvrir son cadeau.",
  "Il a mangé les chocolats du calendrier !",
  "Elle chante faux mais vraiment très fort",
  "Il emballe les cadeaux au scotch marron!",
  "Elle a perdu les clés de la voiture, oui",
];

/** 12 réponses libres de 60 caractères. */
export const STRESS_FREE_TEXTS = [
  "Une paire de chaussettes en laine qui grattent terriblement.",
  "Un abonnement à la salle de sport, jamais utilisé, bien sûr.",
  "Un pull de Noël lumineux qui clignote au rythme des chants !",
  "Un livre de recettes de régime offert le soir du réveillon !",
  "Une calculatrice scientifique pour partager enfin l’addition",
  "Un bon d’achat de cinq euros valable le 25 décembre à minuit",
  "Une boule à neige géante avec la photo de la famille dedans.",
  "Un aspirateur robot qui a très peur des miettes de la bûche.",
  "Le grand débat du siècle sur la cuisson idéale de la dinde !",
  "Une figurine du Père Noël qui danse la salsa quand on chante",
  "Un coffret de fromages qui sentent très très fort au dessert",
  "Une tasse « Meilleur tonton du monde » de la station-service",
];

const LONG_VOTE_PROMPT =
  "Selon la tradition du réveillon et un sondage fictif qui met toute la famille d'accord, qui serait le plus capable d'arriver en retard tout en apportant la mauvaise bûche ?";

export const STRESS_QUIZ: QuizQuestion[] = [
  {
    id: 'stress_quiz_1',
    category: 'Littérature de Noël',
    question:
      "Dans le célèbre conte de Noël écrit par Charles Dickens en 1843, comment s'appelle le vieil avare grincheux qui reçoit la visite de trois esprits la nuit du réveillon ?",
    answer: 'Ebenezer Scrooge, le vieil usurier de Londres',
    acceptedAnswers: ['Scrooge', 'Ebenezer Scrooge'],
    wrongOptions: [
      'Jacob Marley, l’associé défunt enchaîné',
      'Bob Cratchit, le commis bien trop mal payé',
      'Le Fantôme des Noëls futurs en personne',
    ],
    duoWrongOption: 'Bob Cratchit, le commis bien trop mal payé',
    hint: 'Son nom est devenu synonyme de radin en anglais',
  },
];

export const STRESS_MUSIC: QuizQuestion[] = [
  {
    id: 'stress_mus_artiste', musicType: 'artiste', audioUrl: null,
    question: 'Quel interprète a popularisé en 1946 la chanson de Noël la plus vendue de toute l’histoire du disque français ?',
    answer: 'Tino Rossi', wrongOptions: ['Charles Trenet', 'Yves Montand', 'Georges Brassens'], duoWrongOption: 'Charles Trenet',
  },
  {
    id: 'stress_mus_titre', musicType: 'titre', audioUrl: null,
    question: 'Quel est le titre exact de ce grand classique que toute la famille chante en chœur au pied du sapin ?',
    answer: 'Petit Papa Noël', wrongOptions: ['Vive le vent d’hiver', 'Mon beau sapin, roi des forêts', 'Douce nuit, sainte nuit'],
    duoWrongOption: 'Vive le vent d’hiver',
  },
  {
    id: 'stress_mus_paroles', musicType: 'paroles', audioUrl: null,
    question: 'Complétez les paroles de ce classique chanté par Tino Rossi, que toute la famille connaît par cœur depuis l’enfance :',
    lyrics:
      "C'est la belle nuit de Noël, la neige étend son manteau blanc,\nEt les yeux levés vers le ciel, à genoux, les petits enfants,\nAvant de fermer les paupières, font une dernière _____",
    answer: 'prière', wrongOptions: ['lumière', 'chanson', 'promesse'], duoWrongOption: 'lumière',
  },
  {
    id: 'stress_mus_annee', musicType: 'annee', audioUrl: null, yearTolerance: 1,
    question: 'En quelle année Mariah Carey a-t-elle sorti « All I Want for Christmas Is You », devenu l’hymne absolu des fêtes ?',
    answer: '1994', wrongOptions: ['1991', '1996', '1999'], duoWrongOption: '1996',
  },
];

export const STRESS_FAMILLE: FamilleQuestion[] = [
  { id: 'stress_fam_1', type: 'vote_classic', intensity: 'doux', prompt: LONG_VOTE_PROMPT },
  { id: 'stress_fam_2', type: 'free_text', intensity: 'doux', prompt: 'Quel cadeau totalement inutile mais terriblement sincère pourrait-on offrir à tonton cette année pour le faire enfin sourire au moment du dessert ?' },
  { id: 'stress_fam_3', type: 'vote_double', intensity: 'doux', prompt: 'Qui, autour de cette table, serait le plus susceptible de lancer un débat politique interminable juste avant le fromage, et de le perdre ?' },
  { id: 'stress_fam_4', type: 'dossier', intensity: 'dossiers', prompt: 'Qui a déjà prétendu avoir cuisiné lui-même une bûche entièrement achetée chez le pâtissier du coin, en gardant la boîte cachée ?' },
];

/* ------------------------------------------------------------------ */
/* Joueurs                                                             */
/* ------------------------------------------------------------------ */

export const stressPlayerId = (i: number) => `s_${String(i + 1).padStart(2, '0')}`;

export function stressPlayer(i: number, joinedAt = 1_700_000_000_000): Player {
  return {
    name: STRESS_NAMES[i % STRESS_NAMES.length],
    avatar: AVATARS[i % AVATARS.length].id,
    color: PLAYER_COLORS[i % PLAYER_COLORS.length],
    generation: (['gen_70_80', 'gen_80_90', 'gen_90_00', 'gen_2000_plus'] as const)[i % 4],
    duoId: i < 4 ? (i < 2 ? 'Couple A' : 'Couple B') : 'Solo',
    score: STRESS_SCORES[i % STRESS_SCORES.length],
    active: true,
    isBot: true,
    joinedAtQuestion: 0,
    joinedAt: joinedAt + i,
    jokers: { double: i % 3 !== 0, shield: true, poker: i % 2 === 0 },
  };
}

/* ------------------------------------------------------------------ */
/* Scénarios d'aperçu (aucune écriture en base)                         */
/* ------------------------------------------------------------------ */

export const HOST_VIEWS = [
  'lobby', 'lobby-empty', 'menu', 'intro', 'intro-music', 'question-quiz', 'question-music', 'question-vote', 'question-free-write',
  'question-free-vote', 'suspense', 'reveal-quiz', 'reveal-vote', 'reveal-double', 'reveal-free', 'leaderboard', 'final', 'pause',
] as const;
export type HostView = (typeof HOST_VIEWS)[number];

export const PLAY_VIEWS = [
  'join', 'code', 'full', 'reconnect', 'waiting', 'intro', 'difficulty', 'cash', 'carre', 'duo', 'music', 'vote', 'vote-double', 'vote-comment',
  'free-write', 'free-vote', 'submitted', 'suspense', 'reveal-quiz', 'reveal-vote', 'leaderboard', 'pause',
] as const;
export type PlayView = (typeof PLAY_VIEWS)[number];

const T0 = 1_700_000_000_000;

function baseRoom(count: number, phase: Phase): RoomState {
  const players: Record<string, Player> = {};
  for (let i = 0; i < count; i++) players[stressPlayerId(i)] = stressPlayer(i, T0);
  return {
    meta: { ...initialMeta(T0), phase, activeMode: 'culture_g', roundIndex: 1, questionIndex: 3, totalQuestions: 12, questionStartedAt: T0 },
    settings: { ...DEFAULT_SETTINGS },
    players,
  };
}

const eligibleOf = (room: RoomState) => Object.fromEntries(Object.keys(room.players ?? {}).map((id) => [id, true as const]));

function emptyResult(over: Partial<PlayerResult> = {}): PlayerResult {
  return {
    points: 0, correct: false, exact: false, tolerance: false, base: 0, speedBonus: 0, rank: null, contreGen: 0,
    autoCorrect: false, overridden: false, difficulty: null, answerValue: null, targetId: null, submittedAt: null,
    chambrage: false, asleep: false, inMajority: false, guessId: null, guessCorrect: false, comment: null, jokerUsed: null,
    jokerDelta: 0, votesReceived: 0, freeText: null, ...over,
  };
}

function quizQuestion(room: RoomState, q: QuizQuestion, mode: PublicQuestion['mode'] = 'culture_g'): PublicQuestion {
  return {
    id: q.id, mode, kind: 'quiz', prompt: q.question, category: q.category ?? null, musicType: q.musicType ?? null,
    lyrics: q.lyrics ?? null, hint: q.hint ?? null, numeric: /^\d+$/.test(q.answer), audioUrl: null,
    carreOptions: [q.wrongOptions[0], q.answer, q.wrongOptions[1], q.wrongOptions[2]],
    duoOptions: [q.duoWrongOption, q.answer],
    eligible: eligibleOf(room),
  };
}

function familleQuestion(room: RoomState, q: FamilleQuestion, isFinale = false): PublicQuestion {
  return { id: q.id, mode: 'famille', kind: q.type, prompt: q.prompt, eligible: eligibleOf(room), isFinale };
}

/** Le joueur 0 est « moi » côté mobile. Les soumissions sont partielles (ex. 3/12) pour l'écran d'attente. */
function partialSubs(room: RoomState, n: number, make: (i: number) => Omit<Submission, 'submittedAt'>) {
  const subs: Record<string, Submission> = {};
  Object.keys(room.players ?? {}).slice(1, n + 1).forEach((id, i) => (subs[id] = { ...make(i), submittedAt: T0 + 3000 + i * 900 }));
  return subs;
}

function quizRevealRoom(count: number): RoomState {
  const room = baseRoom(count, 'REVEAL');
  const q = STRESS_QUIZ[0];
  room.currentQuestion = quizQuestion(room, q);
  const diffs: Difficulty[] = ['cash', 'carre', 'duo', 'cash', 'carre', 'cash', 'duo', 'carre', 'cash', 'duo', 'carre', 'cash'];
  const results: Record<string, PlayerResult> = {};
  let rank = 0;
  Object.keys(room.players!).forEach((id, i) => {
    const d = diffs[i];
    const correct = i % 3 !== 2;
    const asleep = i === count - 1 && count > 4;
    const ms = 4800 + i * 1700;
    if (asleep) return void (results[id] = emptyResult({ asleep: true }));
    const answerValue = d === 'cash' ? (correct ? (i === 3 ? 'Ebenezer Scroge' : 'Ebenezer Scrooge') : 'Le Grinch, évidemment') : correct ? q.answer : q.wrongOptions[i % 3];
    const exact = correct && i !== 3;
    const base = correct ? { cash: 500, carre: 300, duo: 100 }[d] : 0;
    const r = exact ? rank++ : null;
    const speed = r === null ? 0 : Math.max(0, Math.round((200 * (1 - r / Math.max(1, count - 1))) / 10) * 10);
    const contreGen = correct && i % 4 === 1 ? 100 : 0;
    results[id] = emptyResult({
      difficulty: d, answerValue, correct, exact, autoCorrect: correct, base, rank: r, speedBonus: speed, contreGen,
      points: base + speed + contreGen, submittedAt: T0 + ms, chambrage: !correct && i % 2 === 0,
    });
  });
  // Cas d'arbitrage : une réponse Cash approximative refusée automatiquement → l'hôte peut l'accepter.
  const fuzzyId = stressPlayerId(5);
  if (results[fuzzyId]) results[fuzzyId] = { ...results[fuzzyId], difficulty: 'cash', answerValue: 'Scroodge', correct: false, exact: false, autoCorrect: false, points: 0, base: 0, rank: null, speedBonus: 0 };
  room.reveal = { questionId: q.id, answer: q.answer, results, scoresBefore: {}, multiplier: 1 };
  return room;
}

function voteRevealRoom(count: number, kind: 'vote_classic' | 'vote_double'): RoomState {
  const room = baseRoom(count, 'REVEAL');
  room.meta.activeMode = 'famille';
  const q = kind === 'vote_double' ? STRESS_FAMILLE[2] : STRESS_FAMILLE[0];
  room.currentQuestion = familleQuestion(room, q, kind === 'vote_double');
  const ids = Object.keys(room.players!);
  // Pire cas : chaque joueur reçoit au moins un vote (jusqu'à 12 lignes) + 12 justifications.
  const targetOf = (i: number) => ids[i < Math.ceil(count / 3) ? 0 : (i * 5 + 1) % count === i ? (i + 1) % count : (i * 5 + 1) % count];
  const counts: Record<string, number> = {};
  ids.forEach((_, i) => (counts[targetOf(i)] = (counts[targetOf(i)] ?? 0) + 1));
  const max = Math.max(...Object.values(counts));
  const majorityIds = Object.keys(counts).filter((k) => counts[k] === max);
  const results: Record<string, PlayerResult> = {};
  ids.forEach((id, i) => {
    const t = targetOf(i);
    const inMajority = majorityIds.includes(t);
    const joker = i === 2 ? 'poker' : i === 5 ? 'shield' : i === 7 ? 'double' : null;
    results[id] = emptyResult({
      targetId: t, inMajority, comment: STRESS_COMMENTS[i], votesReceived: counts[id] ?? 0,
      guessId: kind === 'vote_double' ? ids[i % 2] : null, guessCorrect: kind === 'vote_double' && i % 2 === 0,
      jokerUsed: joker, jokerDelta: joker === 'poker' ? (inMajority ? 130 : -150) : joker === 'shield' && !inMajority ? 100 : 0,
      points: (inMajority ? 200 + (i < 3 ? 30 : 0) : 0) * (kind === 'vote_double' ? 2 : 1),
      submittedAt: T0 + 2000 + i * 1000,
    });
  });
  room.reveal = { questionId: q.id, answer: '', results, scoresBefore: {}, voteCounts: counts, majorityIds, multiplier: kind === 'vote_double' ? 2 : 1 };
  return room;
}

function freeAnswersOf(room: RoomState) {
  const ids = Object.keys(room.players!);
  const answers = ids.map((_, i) => ({ id: `a${i + 1}`, text: STRESS_FREE_TEXTS[i] }));
  const authors = Object.fromEntries(ids.map((pid, i) => [`a${((i * 7) % ids.length) + 1}`, pid]));
  return { answers, authors };
}

function freeRevealRoom(count: number): RoomState {
  const room = baseRoom(count, 'REVEAL');
  room.meta.activeMode = 'famille';
  room.currentQuestion = familleQuestion(room, STRESS_FAMILLE[1]);
  const { answers, authors } = freeAnswersOf(room);
  room.currentQuestion.freeAnswers = answers;
  const ids = Object.keys(room.players!);
  const freeVotes: Record<string, string> = {};
  ids.forEach((pid, i) => {
    const options = answers.filter((a) => authors[a.id] !== pid);
    freeVotes[pid] = options[(i * i) % 3 === 0 ? 0 : i % options.length].id;
  });
  const received: Record<string, number> = {};
  for (const aid of Object.values(freeVotes)) received[authors[aid]] = (received[authors[aid]] ?? 0) + 1;
  const max = Math.max(...Object.values(received));
  const results: Record<string, PlayerResult> = Object.fromEntries(
    ids.map((pid, i) => [pid, emptyResult({ votesReceived: received[pid] ?? 0, points: (received[pid] ?? 0) * 60, freeText: STRESS_FREE_TEXTS[i], jokerUsed: i === 4 ? 'poker' : null, jokerDelta: i === 4 ? (received[pid] ? 60 : -75) : 0 })]),
  );
  room.reveal = {
    questionId: STRESS_FAMILLE[1].id, answer: '', results, scoresBefore: {}, multiplier: 1,
    majorityIds: Object.keys(received).filter((k) => received[k] === max), freeVotes, freeAuthors: authors,
  };
  return room;
}

function stressHistory(room: RoomState): Record<string, HistoryEntry> {
  const ids = Object.keys(room.players!);
  const h: Record<string, HistoryEntry> = {};
  for (let q = 0; q < 6; q++) {
    const targets = Object.fromEntries(ids.map((id, i) => [id, ids[(i + q) % 3 === 0 ? 0 : (i * 3 + q) % ids.length]]));
    h[`q${q}`] = {
      questionId: `h${q}`, mode: 'famille', kind: 'vote_classic', points: Object.fromEntries(ids.map((id) => [id, 100])),
      targets, majorityIds: [ids[0]],
      comments: Object.fromEntries(ids.filter((_, i) => i % 3 === q % 3).map((id) => [id, true as const])),
      responseMs: Object.fromEntries(ids.map((id, i) => [id, 2000 + i * 1300 + q * 200])),
      votesReceived: {},
    };
  }
  return h;
}

/** Salle factice pour l'aperçu TV. */
export function buildHostStressRoom(view: HostView, count: number): RoomState {
  const room = baseRoom(count, 'QUESTION');
  const now = Date.now();
  const running = { questionStartedAt: now - 38_000, phaseEndsAt: now + 22_000 };
  switch (view) {
    case 'lobby': return { ...room, meta: { ...room.meta, phase: 'LOBBY', activeMode: null } };
    case 'lobby-empty': return { ...room, players: {}, meta: { ...room.meta, phase: 'LOBBY', activeMode: null } };
    case 'menu': return { ...room, meta: { ...room.meta, phase: 'MODE_MENU' } };
    case 'intro': return { ...room, meta: { ...room.meta, phase: 'INTRO_ROUND', activeMode: 'famille', introTitle: 'Noël en famille', introSubtitle: '12 questions — préparez vos téléphones !' } };
    case 'intro-music': return { ...room, meta: { ...room.meta, phase: 'INTRO_ROUND', activeMode: 'musique', playlist: ['x', 'x', 'stress_mus_paroles'], questionIndex: 2, introTitle: 'Complète les paroles', introSubtitle: 'Question 3 / 12' } };
    case 'question-quiz': {
      room.meta = { ...room.meta, ...running };
      room.currentQuestion = quizQuestion(room, STRESS_QUIZ[0]);
      room.currentSubmissions = partialSubs(room, Math.min(3, count - 1), () => ({ difficulty: 'carre', answerValue: 'x' }));
      return room;
    }
    case 'question-music': {
      room.meta = { ...room.meta, ...running, activeMode: 'musique', phaseEndsAt: now + 7_000 };
      room.currentQuestion = { ...quizQuestion(room, STRESS_MUSIC[2], 'musique'), audioUrl: '/audio/demo.mp3', clipStartSec: 0, clipEndSec: 15 };
      room.currentSubmissions = partialSubs(room, Math.min(5, count - 1), () => ({ difficulty: 'cash', answerValue: 'x' }));
      return room;
    }
    case 'question-vote': {
      room.meta = { ...room.meta, ...running, activeMode: 'famille' };
      room.currentQuestion = familleQuestion(room, STRESS_FAMILLE[0]);
      room.currentSubmissions = partialSubs(room, Math.min(3, count - 1), (i) => ({ targetId: stressPlayerId(i), comment: STRESS_COMMENTS[i] }));
      return room;
    }
    case 'question-free-write': {
      room.meta = { ...room.meta, ...running, activeMode: 'famille', step: 'write', phaseEndsAt: now + 4_000 };
      room.currentQuestion = familleQuestion(room, STRESS_FAMILLE[1]);
      room.currentSubmissions = partialSubs(room, Math.min(7, count - 1), (i) => ({ freeText: STRESS_FREE_TEXTS[i] }));
      return room;
    }
    case 'question-free-vote': {
      room.meta = { ...room.meta, ...running, activeMode: 'famille', step: 'vote' };
      room.currentQuestion = familleQuestion(room, STRESS_FAMILLE[1]);
      const { answers, authors } = freeAnswersOf(room);
      room.currentQuestion.freeAnswers = answers;
      room.freeAuthors = authors;
      room.currentVotes = Object.fromEntries(Object.keys(room.players!).slice(1, 5).map((id) => [id, 'a1']));
      return room;
    }
    case 'suspense': return { ...room, meta: { ...room.meta, phase: 'LOCKED_SUSPENSE' }, currentQuestion: quizQuestion(room, STRESS_QUIZ[0]) };
    case 'reveal-quiz': return quizRevealRoom(count);
    case 'reveal-vote': return voteRevealRoom(count, 'vote_classic');
    case 'reveal-double': return voteRevealRoom(count, 'vote_double');
    case 'reveal-free': return freeRevealRoom(count);
    case 'leaderboard': {
      const r = quizRevealRoom(count);
      return { ...r, meta: { ...r.meta, phase: 'LEADERBOARD' } };
    }
    case 'final': {
      const r = { ...room, meta: { ...room.meta, phase: 'FINAL_AWARDS' as const, activeMode: 'famille' as const } };
      r.history = stressHistory(r);
      return r;
    }
    case 'pause': {
      room.meta = { ...room.meta, ...running, paused: true, remainingMsOnPause: 22_000 };
      room.currentQuestion = quizQuestion(room, STRESS_QUIZ[0]);
      return room;
    }
  }
}

/** Salle factice pour l'aperçu mobile (le joueur 0 = moi). */
export function buildPlayStressRoom(view: PlayView, count: number): RoomState {
  const now = Date.now();
  const running = { questionStartedAt: now - 20_000 + (PLAY_VIEWS.indexOf(view) * 7), phaseEndsAt: now + 40_000 };
  const room = baseRoom(count, 'QUESTION');
  room.meta = { ...room.meta, ...running };
  switch (view) {
    case 'join': case 'code': case 'full': case 'reconnect':
    case 'waiting': return { ...room, meta: { ...room.meta, phase: 'LOBBY' } };
    case 'intro': return { ...room, meta: { ...room.meta, phase: 'INTRO_ROUND', introTitle: 'Complète les paroles', introSubtitle: 'Question 3 / 12', activeMode: 'musique' } };
    case 'difficulty': case 'cash': case 'carre': case 'duo':
      room.currentQuestion = quizQuestion(room, STRESS_QUIZ[0]);
      return room;
    case 'music':
      room.meta.activeMode = 'musique';
      room.currentQuestion = quizQuestion(room, STRESS_MUSIC[2], 'musique');
      return room;
    case 'vote': case 'vote-comment':
      room.meta.activeMode = 'famille';
      room.currentQuestion = familleQuestion(room, STRESS_FAMILLE[0]);
      return room;
    case 'vote-double':
      room.meta.activeMode = 'famille';
      room.currentQuestion = familleQuestion(room, STRESS_FAMILLE[2], true);
      return room;
    case 'free-write':
      room.meta = { ...room.meta, activeMode: 'famille', step: 'write' };
      room.currentQuestion = familleQuestion(room, STRESS_FAMILLE[1]);
      return room;
    case 'free-vote': {
      room.meta = { ...room.meta, activeMode: 'famille', step: 'vote' };
      room.currentQuestion = familleQuestion(room, STRESS_FAMILLE[1]);
      const { answers, authors } = freeAnswersOf(room);
      room.currentQuestion.freeAnswers = answers;
      room.freeAuthors = authors;
      return room;
    }
    case 'submitted':
      room.meta.activeMode = 'famille';
      room.currentQuestion = familleQuestion(room, STRESS_FAMILLE[0]);
      room.currentSubmissions = {
        ...partialSubs(room, Math.min(2, count - 1), () => ({ targetId: stressPlayerId(0) })),
        [stressPlayerId(0)]: { targetId: stressPlayerId(Math.min(9, count - 1)), comment: STRESS_COMMENTS[0], jokerUsed: 'poker', submittedAt: now },
      };
      return room;
    case 'suspense': return { ...room, meta: { ...room.meta, phase: 'LOCKED_SUSPENSE' } };
    case 'reveal-quiz': {
      const r = quizRevealRoom(count);
      return r;
    }
    case 'reveal-vote': return voteRevealRoom(count, 'vote_classic');
    case 'leaderboard': return { ...room, meta: { ...room.meta, phase: 'LEADERBOARD' } };
    case 'pause': {
      room.meta = { ...room.meta, paused: true, remainingMsOnPause: 22_000 };
      room.currentQuestion = quizQuestion(room, STRESS_QUIZ[0]);
      return room;
    }
  }
}
