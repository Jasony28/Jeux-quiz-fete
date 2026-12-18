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
export type QuestionKind = 'quiz' | 'vote_classic' | 'vote_double' | 'free_text' | 'dossier';
export type VoteKind = Exclude<QuestionKind, 'quiz' | 'free_text'>;
export type JokerId = 'double' | 'shield' | 'poker';
/** Étape interne de la phase QUESTION pour la réponse libre. */
export type QuestionStep = 'write' | 'vote';

/* ------------------------------------------------------------------ */
/* Fichiers de données (src/data/*.json)                               */
/* ------------------------------------------------------------------ */

export type SpeedBonusMode = 'doux' | 'fort' | 'off';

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
  /** Sujet commun (ex. même chanson) : deux questions du même groupe ne tombent jamais dans la même partie. */
  group?: string;
  /* Quiz Générations */
  generation?: GenerationId;
  /* Quiz Musique */
  musicType?: MusicType;
  /** Paroles avec trou « _____ » (type paroles). */
  lyrics?: string;
  audioUrl?: string | null;
  clipStartSec?: number;
  clipEndSec?: number;
  /** Identifiant iTunes : l'extrait officiel de 30 s est joué sur la TV. */
  itunesId?: number;
  /** Question posée quand l'extrait est joué (ex. « Qui chante cette chanson ? »). */
  audioQuestion?: string;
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
  /** free_text : écriture puis vote. */
  step?: QuestionStep | null;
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
  /** Bonus de rapidité des quiz. */
  speedBonusMode: SpeedBonusMode;
  /** Passage automatique après la réponse / le classement (secondes, 0 = manuel). */
  autoAdvanceSeconds: number;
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
  /** free_text (étape vote) : réponses anonymisées, ordre mélangé. */
  freeAnswers?: { id: string; text: string }[];
  /** Joueurs concernés par cette question (snapshot au démarrage). */
  eligible: Record<string, true>;
}

export interface Submission {
  targetId?: string | null;
  guessId?: string | null;
  comment?: string | null;
  freeText?: string | null;
  jokerUsed?: JokerId | null;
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
  /* Noël en famille */
  guessId: string | null;
  guessCorrect: boolean;
  comment: string | null;
  jokerUsed: JokerId | null;
  /** Effet du joker sur les points (Coup de Poker, Bouclier). */
  jokerDelta: number;
  /** Votes reçus (vote / réponse libre). */
  votesReceived: number;
  freeText: string | null;
}

export interface RevealData {
  questionId: string;
  answer: string;
  results: Record<string, PlayerResult>;
  scoresBefore: Record<string, number>;
  voteCounts?: Record<string, number>;
  majorityIds?: string[];
  multiplier: number;
  /** free_text : votant → id de réponse, et id de réponse → auteur. */
  freeVotes?: Record<string, string>;
  freeAuthors?: Record<string, string>;
}

export interface HistoryEntry {
  questionId: string;
  mode: GameMode;
  kind: QuestionKind;
  points: Record<string, number>;
  targets?: Record<string, string>;
  guesses?: Record<string, string>;
  majorityIds?: string[];
  /** Joueurs ayant écrit une justification. */
  comments?: Record<string, true>;
  /** Temps de réponse (ms) depuis le début de la question. */
  responseMs?: Record<string, number>;
  votesReceived?: Record<string, number>;
}

/** Présence d'un téléphone (rooms/{CODE}/presence/{playerId}). */
export interface Presence {
  online: boolean;
  /** Heure serveur de la déconnexion. */
  at?: number;
}

/** Écran Hôte qui pilote la partie (un seul à la fois, même si deux onglets / PC sont ouverts). */
export interface HostLease {
  id: string;
  at: number;
}

export interface Reaction {
  playerId: string;
  emoji: string;
  ts: number;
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
  /** free_text : votes (votant → id de réponse) et auteurs (id de réponse → joueur). */
  currentVotes?: Record<string, string>;
  freeAuthors?: Record<string, string>;
  reactions?: Record<string, Reaction>;
  presence?: Record<string, Presence>;
  hostLease?: HostLease | null;
}
