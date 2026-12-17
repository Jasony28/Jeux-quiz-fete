import type { AVATARS, GENERATIONS, MODES, MUSIC_TYPES, INTENSITIES } from './config/gameConfig';

export type Phase =
  | 'LOBBY'
  | 'MODE_MENU'
  | 'INTRO_ROUND'
  | 'QUESTION'
  | 'LOCKED_SUSPENSE'
  | 'REVEAL'
  | 'LEADERBOARD'
  | 'FINAL_AWARDS';

export type GameMode = (typeof MODES)[number]['id'];
export type GenerationId = (typeof GENERATIONS)[number]['id'];
export type AvatarId = (typeof AVATARS)[number]['id'];
export type MusicType = (typeof MUSIC_TYPES)[number]['id'];
export type Intensity = (typeof INTENSITIES)[number]['id'];
export type Difficulty = 'cash' | 'carre' | 'duo';
export type QuestionKind = 'quiz' | 'vote_classic';

/* ------------------------------------------------------------------ */
/* Fichiers de données (src/data/*.json)                               */
/* ------------------------------------------------------------------ */

export interface QuizQuestion {
  id: string;
  category?: string;
  question: string;
  answer: string;
  /** Synonymes acceptés en Cash. */
  acceptedAnswers?: string[];
  /** 3 mauvaises propositions pour le Carré. */
  wrongOptions: string[];
  /** Mauvaise proposition pour le Duo (idéalement l'une des wrongOptions). */
  duoWrongOption: string;
  /** Réponse numérique : pas de tolérance Levenshtein. Déduit automatiquement si la réponse est un nombre. */
  numeric?: boolean;
  hint?: string;
  /* Quiz Générations */
  generation?: GenerationId;
  /* Quiz Musique */
  musicType?: MusicType;
  /** Paroles avec trou « _____ » (type paroles). */
  lyrics?: string;
  audioUrl?: string | null;
  clipStartSec?: number;
  clipEndSec?: number;
  yearTolerance?: number;
}

export interface FamilleQuestion {
  id: string;
  type: 'vote_classic' | 'vote_double' | 'free_text' | 'dossier';
  intensity: Intensity;
  prompt: string;
}

/* ------------------------------------------------------------------ */
/* Firebase RTDB : rooms/{CODE}                                        */
/* ------------------------------------------------------------------ */

export interface Meta {
  phase: Phase;
  activeMode: GameMode | null;
  roundIndex: number;
  questionIndex: number;
  totalQuestions: number;
  /** Ids des questions de la partie en cours, dans l'ordre. */
  playlist?: string[];
  questionStartedAt: number | null;
  phaseEndsAt: number | null;
  paused: boolean;
  remainingMsOnPause: number | null;
  audioPlaying: boolean;
  createdAt: number;
  /** Libellé de la bannière INTRO_ROUND. */
  introTitle?: string | null;
  introSubtitle?: string | null;
}

export interface Settings {
  timerSeconds: number;
  allowSelfVote: boolean;
  anonymousMode: boolean;
  jokersEnabled: boolean;
  intensities: Intensity[];
  lateJoinScoreMode: 'zero' | 'average';
  allowYearTolerance: boolean;
  finaleDoublePoints: boolean;
  hideLeaderboardBeforeFinal: boolean;
  voteSpeedBonus: boolean;
  /** Nombre de questions (Culture G, Musique, Noël en famille). 0 = toutes. */
  questionCount: number;
  /** Questions par génération (Quiz Générations). 0 = partie complète. */
  perGenerationCount: number;
  snow: boolean;
}

export interface Player {
  name: string;
  avatar: AvatarId;
  color: string;
  generation: GenerationId;
  duoId: string;
  score: number;
  active: boolean;
  isBot: boolean;
  joinedAtQuestion: number;
  joinedAt: number;
  jokers: { double: boolean; shield: boolean; poker: boolean };
}

/** Partie publique de la question courante (sans la réponse). */
export interface PublicQuestion {
  id: string;
  mode: GameMode;
  kind: QuestionKind;
  prompt: string;
  category?: string | null;
  musicType?: MusicType | null;
  generation?: GenerationId | null;
  lyrics?: string | null;
  hint?: string | null;
  carreOptions?: string[];
  duoOptions?: string[];
  numeric?: boolean;
  audioUrl?: string | null;
  clipStartSec?: number | null;
  clipEndSec?: number | null;
  isFinale?: boolean;
  /** Joueurs concernés par cette question (snapshot au démarrage). */
  eligible: Record<string, true>;
}

export interface Submission {
  targetId?: string | null;
  guessId?: string | null;
  comment?: string | null;
  freeText?: string | null;
  jokerUsed?: string | null;
  difficulty?: Difficulty | null;
  answerValue?: string | null;
  submittedAt: number;
}

export interface PlayerResult {
  points: number;
  correct: boolean;
  /** Bonne réponse exacte (éligible au bonus vitesse). */
  exact: boolean;
  /** Validée grâce à la tolérance d'année. */
  tolerance: boolean;
  base: number;
  speedBonus: number;
  rank: number | null;
  contreGen: number;
  /** Résultat avant arbitrage Hôte (pour les boutons Accepter / Refuser). */
  autoCorrect: boolean;
  overridden: boolean;
  difficulty: Difficulty | null;
  answerValue: string | null;
  targetId: string | null;
  submittedAt: number | null;
  /** Raté une question de sa propre génération. */
  chambrage: boolean;
  /** Abstention (badge Endormi). */
  asleep: boolean;
  inMajority: boolean;
}

export interface RevealData {
  questionId: string;
  answer: string;
  results: Record<string, PlayerResult>;
  scoresBefore: Record<string, number>;
  voteCounts?: Record<string, number>;
  majorityIds?: string[];
  multiplier: number;
}

export interface HistoryEntry {
  questionId: string;
  mode: GameMode;
  kind: QuestionKind;
  points: Record<string, number>;
  targets?: Record<string, string>;
  majorityIds?: string[];
}

export interface RoomState {
  meta: Meta;
  settings: Settings;
  players?: Record<string, Player>;
  currentQuestion?: PublicQuestion | null;
  currentSubmissions?: Record<string, Submission>;
  hostOverrides?: Record<string, boolean>;
  reveal?: RevealData | null;
  history?: Record<string, HistoryEntry>;
}
