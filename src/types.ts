import type { Character } from './utils/look';
import type { ThemeId } from './config/themes';
import type { AVATARS, GENERATIONS, MODES, ROUND_TYPES, INTENSITIES } from './config/gameConfig';

export type Phase =
  | 'LOBBY'
  | 'MODE_MENU'
  /** « À qui la photo ? » : les joueurs envoient leurs photos depuis leur téléphone. */
  | 'PHOTO_DROP'
  /** « Le Grand Bluff » : chacun invente deux mensonges pour sa question. */
  | 'BLUFF_WRITE'
  | 'INTRO_ROUND'
  | 'QUESTION'
  | 'LOCKED_SUSPENSE'
  /** v2 : Roue du Père Noël (avant une question). */
  | 'WHEEL'
  /** v2 : mises de la finale « Tout ou Rien » (avant la dernière question). */
  | 'FINALE_BET'
  | 'REVEAL'
  | 'LEADERBOARD'
  | 'FINAL_AWARDS';

export type GameMode = (typeof MODES)[number]['id'];
export type GenerationId = (typeof GENERATIONS)[number]['id'];
export type AvatarId = (typeof AVATARS)[number]['id'];
export type MusicType = (typeof ROUND_TYPES)[number]['id'];
export type Intensity = (typeof INTENSITIES)[number]['id'];
export type Difficulty = 'cash' | 'carre' | 'duo';
export type QuestionKind = 'quiz' | 'vote_classic' | 'vote_double' | 'free_text' | 'dossier' | 'whose' | 'bluff' | 'estimate';
export type VoteKind = Exclude<QuestionKind, 'quiz' | 'free_text' | 'whose' | 'bluff' | 'estimate'>;
export type JokerId = 'double' | 'shield' | 'poker';
/** Événements de la Roue du Père Noël. */
export type ModifierId = 'double' | 'turbo' | 'poison' | 'immunity' | 'cash_only' | 'anonymous' | 'swap' | 'normal';
export type WheelMode = 'off' | 'manual' | 'auto';
/** Étape interne de la phase QUESTION pour la réponse libre. */
export type QuestionStep = 'write' | 'show' | 'vote';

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
  /* Quiz Générations */
  generation?: GenerationId;
  /* Quiz Musique et Quiz Dessins animés : épreuve */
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

/** L'Estimation : la réponse est un nombre entier, le plus proche gagne. */
export interface EstimationQuestion {
  id: string;
  category: string;
  question: string;
  value: number;
  unit?: string;
  /** La réponse est une année (affichée sans espace). */
  year?: boolean;
  /** Anecdote affichée à la révélation. */
  note?: string;
}

export interface FamilleQuestion {
  id: string;
  /** Question réservée à un thème. */
  only?: ThemeId;
  type: 'vote_classic' | 'vote_double' | 'free_text' | 'dossier';
  intensity: Intensity;
  prompt: string;
  /** Dossier : prénom de la vraie personne (doit correspondre au pseudo d'un joueur). Bonne personne = +150. */
  answerPlayerName?: string | null;
}

/** Le Grand Bêtisier : phrase à compléter (« ______ »), ou photo de l'hôte à légender. */
export interface BetisierQuestion {
  id: string;
  /** Question réservée à un thème. */
  only?: ThemeId;
  type: 'phrase' | 'image';
  theme: string;
  /** Peut contenir {joueur} et {joueur2} : remplacés par des pseudos de la partie. */
  prompt: string;
  /** Photo de l'hôte (« photo:<id> »). */
  image?: string;
  /** Question un peu piquante (réglage « Questions piquantes »). */
  spicy?: boolean;
  /** Pistes d'inspiration (bouton « Inspire-moi »). */
  ideas: string[];
}

/** Le Grand Bluff : une anecdote vraie, et de fausses réponses de secours. */
export interface BluffQuestion {
  id: string;
  category: string;
  prompt: string;
  truth: string;
  /** Utilisées si l'auteur n'a pas écrit ses mensonges à temps (et par les bots). */
  decoys: string[];
}

/** Question confiée à un joueur, avec la vraie réponse (montrée sur son téléphone seulement). */
export interface BluffTask {
  id: string;
  prompt: string;
  category: string;
  truth: string;
}

/* ------------------------------------------------------------------ */
/* Firebase RTDB : rooms/{CODE}                                        */
/* ------------------------------------------------------------------ */

/** Un jeu de la « Grande Soirée ». */
export interface ShowStep {
  mode: GameMode;
  count: number;
  /** Grande finale : quiz avec mises « Tout ou Rien ». */
  finale?: boolean;
}

export interface ShowState {
  steps: ShowStep[];
  /** Jeu en cours. */
  index: number;
  /** Heure de lancement : distingue deux Grandes Soirées de la même salle (pièces). */
  id?: number;
}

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
  /** Début du podium à suspense (0 = résultat affiché directement). */
  finalAt?: number | null;
  /** Libellé de la bannière INTRO_ROUND. */
  introTitle?: string | null;
  introSubtitle?: string | null;
  /** free_text : écriture puis vote. */
  step?: QuestionStep | null;
  /** Bêtisier : durée d'affichage de chaque réponse pendant le défilé (étape « show »). */
  showPerMs?: number | null;
  /** Roue en cours (phase WHEEL). */
  wheel?: WheelSpin | null;
  /** Effet tiré par la roue, appliqué à la question `questionIndex`. */
  pendingModifier?: { id: ModifierId; questionIndex: number } | null;
  /** Étapes déjà franchies avant la question `index` (roue, bannière, mises). */
  prep?: PrepState | null;
  /** « Grande Soirée » en cours (null : un seul jeu). */
  show?: ShowState | null;
}

export interface WheelSpin {
  segments: ModifierId[];
  resultIndex: number;
  spinStartedAt: number;
  spinMs: number;
  /** Question à laquelle l'effet s'applique. */
  target: number;
}

export interface PrepState {
  index: number;
  wheel: boolean;
  intro: boolean;
  bet: boolean;
}

/** Mise de la finale « Tout ou Rien » (pourcentage du score). */
export interface Bet {
  pct: number;
  at: number;
}

export interface Settings {
  theme?: ThemeId;
  timerSeconds: number;
  allowSelfVote: boolean;
  anonymousMode: boolean;
  jokersEnabled: boolean;
  intensities: Intensity[];
  lateJoinScoreMode: 'zero' | 'average';
  allowYearTolerance: boolean;
  /** Tolérance sur l'année (± ans), questions marquées yearTolerance (Cash). */
  yearToleranceValue: number;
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
  /** Roue du Père Noël : désactivée, lancée par l'hôte, ou automatique toutes les 5 questions. */
  wheelMode: WheelMode;
  /** Quiz : dernière question en « Tout ou Rien » (mise de 0 à 100 % du score). */
  allOrNothingFinale: boolean;
  snow: boolean;
  /** Bêtisier : inclure les questions un peu piquantes. */
  betisierSpicy?: boolean;
  /** Bêtisier : ajouter les photos chargées par l'hôte. */
  betisierPhotos?: boolean;
  /** « À qui la photo ? » : photos à envoyer par joueur. */
  photoGuessCount?: number;
  /** « Le Grand Bluff » : questions par joueur. */
  bluffPerPlayer?: number;
}

export interface Player {
  name: string;
  avatar: AvatarId;
  /** Selfie (petit JPEG en data URL) affiché à la place de l'avatar. */
  photo?: string | null;
  /** Personnage : apparence et accessoires portés. */
  character?: Character | null;
  color: string;
  generation: GenerationId;
  /** Nom de l'équipe (« Solo » = sans équipe). */
  duoId: string;
  /** Heure d'arrivée dans l'équipe. */
  teamAt?: number | null;
  score: number;
  active: boolean;
  /** Désigné tricheur par l'hôte : joue encore, mais hors du classement final. */
  cheater?: boolean | null;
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
  /** Grande Soirée : points multipliés dans les jeux à petits scores. */
  boost?: number | null;
  /** Estimation : unité de la réponse, ou réponse en année. */
  unit?: string | null;
  isYear?: boolean | null;
  /** Effet de la Roue du Père Noël actif sur cette question. */
  modifier?: ModifierId | null;
  /** Finale « Tout ou Rien » (quiz). */
  allOrNothing?: boolean;
  /** Durée du chrono de cette question (s), si différente du réglage (Chrono Turbo). */
  timerSeconds?: number | null;
  /** Bêtisier : image à légender (chemin public, ou « photo:<id> » pour une photo de l'hôte). */
  image?: string | null;
  /** Bêtisier : pistes d'inspiration. */
  ideas?: string[];
  /** Grand Bluff : auteur des mensonges et les 3 propositions (1 vraie, 2 fausses). */
  authorId?: string | null;
  bluffOptions?: { id: string; text: string }[];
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
  /** Estimation : écart avec la bonne réponse. */
  gap?: number;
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
  /** Bêtisier : tous les votants ont choisi cette réponse. */
  unanimous?: boolean;
  freeText: string | null;
  /** Points ajoutés / retirés par l'effet de la roue. */
  modifierDelta: number;
  /** Finale Tout ou Rien : mise (pts) et gain / perte. */
  betAmount: number;
  betDelta: number;
}

export interface RevealData {
  questionId: string;
  answer: string;
  /** Estimation : anecdote sur la réponse. */
  note?: string | null;
  results: Record<string, PlayerResult>;
  scoresBefore: Record<string, number>;
  voteCounts?: Record<string, number>;
  majorityIds?: string[];
  multiplier: number;
  /** free_text : votant → id de réponse, et id de réponse → auteur. */
  freeVotes?: Record<string, string>;
  freeAuthors?: Record<string, string>;
  /** Effet de la roue appliqué et son explication. */
  modifier?: ModifierId | null;
  modifierNote?: string | null;
  /** « À qui la photo ? » : propriétaire de la photo. */
  ownerId?: string | null;
  /** Grand Bluff : la vraie proposition, et celles écrites par l'auteur. */
  truthId?: string | null;
  lieIds?: string[];
  /** Échange de Noël : joueurs dont les scores totaux ont été échangés. */
  swap?: { from: string; to: string } | null;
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
  /** Texte des justifications (pour l'export « Souvenirs »). */
  commentTexts?: Record<string, string>;
  /** Temps de réponse (ms) depuis le début de la question. */
  responseMs?: Record<string, number>;
  votesReceived?: Record<string, number>;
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
  /** Finale Tout ou Rien : mises des joueurs. */
  bets?: Record<string, Bet>;
  /** Scores au dernier classement affiché : sert à montrer qui monte et qui descend. */
  rankBase?: Record<string, number> | null;
  /** Bouton « Passer » des téléphones : joueur → étape (voir skipKey) où il a appuyé. */
  skipVotes?: Record<string, string>;
  /**
   * « À qui la photo ? » : photos en transit (joueur → id → image JPEG en data URL).
   * L'hôte les récupère et les efface aussitôt.
   */
  photoUploads?: Record<string, Record<string, PhotoUpload>>;
  /** Nombre de photos reçues par joueur (confirmé par l'hôte). */
  photoCounts?: Record<string, number>;
  /** Grand Bluff : questions confiées à chaque joueur, et mensonges écrits (joueur → « n0 » → a / b). */
  bluffTasks?: Record<string, BluffTask[]>;
  bluffLies?: Record<string, Record<string, { a: string; b: string }>>;
}

export interface PhotoUpload {
  data: string;
  at: number;
}
