export const MAX_PLAYERS = 12;
export const DEFAULT_TIMER_SECONDS = 60;
export const TIMER_OPTIONS = [30, 45, 60, 90] as const;

/** Durées des phases automatiques (ms). */
export const INTRO_MODE_MS = 4500;
export const INTRO_SHORT_MS = 3000;
export const SUSPENSE_MS = 2500;
/** Un classement intermédiaire toutes les N questions. */
export const LEADERBOARD_EVERY = 5;

export const NAME_MAX_LENGTH = 14;
export const ROOM_CODE_LENGTH = 4;
/** Lettres sans ambiguïté depuis le canapé (pas de I / O). */
export const ROOM_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ';

export const BASE_POINTS = { cash: 500, carre: 300, duo: 100 } as const;
export const SPEED_BONUS_MAX = 200;
/** Bonus de rapidité (Quiz) : « doux » ménage ceux qui sont moins à l'aise avec le téléphone. */
export const SPEED_BONUS_LEVELS = {
  doux: { max: 100, min: 30 },
  fort: { max: SPEED_BONUS_MAX, min: 0 },
  off: { max: 0, min: 0 },
} as const;
export const SPEED_BONUS_MODES = [
  { value: 'doux', label: 'Doux (100 → 30)' },
  { value: 'fort', label: 'Fort (200 → 0)' },
  { value: 'off', label: 'Aucun' },
] as const;
export const CONTRE_GENERATION_BONUS = 100;

export const VOTE_POINTS = {
  majority: 100,
  speedMin: 10,
  speedMax: 30,
  /** Pronostic exact (vote_double). */
  guess: 150,
  /** Par vote reçu sur une réponse libre. */
  freeTextVote: 60,
  /** Coup de Poker raté. */
  pokerFail: 75,
  /** Bouclier de Noël : « Intouchable » si le joueur est le plus désigné. */
  shield: 100,
  /** Dossier : bonne personne désignée (champ answerPlayerName). */
  dossierAnswer: 150,
} as const;

export const FREE_TEXT_MAX = 60;
export const COMMENT_MAX = 40;
export const REACTION_COOLDOWN_MS = 500;
export const REACTION_TTL_MS = 5000;

export const JOKERS = [
  { id: "double", emoji: "✌️", label: "Double Vote ×2", desc: "Ton vote compte double et tes points sont doublés" },
  { id: "shield", emoji: "🛡️", label: "Bouclier de Noël", desc: "Intouchable : si tu es le plus désigné, tu gagnes 100 pts" },
  { id: "poker", emoji: "🃏", label: "Coup de Poker", desc: "Dans la majorité : points ×2 — sinon : −75 pts" },
] as const;

export const FAMILLE_KINDS = {
  vote_classic: { emoji: "🗳️", label: "Vote" },
  vote_double: { emoji: "🔮", label: "Double Vote" },
  free_text: { emoji: "✍️", label: "Réponse libre" },
  dossier: { emoji: "📁", label: "Dossier" },
  whose: { emoji: "📸", label: "À qui la photo ?" },
  bluff: { emoji: "🤥", label: "Le Grand Bluff" },
  estimate: { emoji: "🎯", label: "L’Estimation" },
} as const;

export const GENERATIONS = [
  { id: "gen_70_80", label: "Années 70–80 (et avant)", hint: "ex. né vers 1980 ou avant" },
  { id: "gen_80_90", label: "Années 80–90", hint: "ex. né vers 1981–1989" },
  { id: "gen_90_00", label: "Années 90–2000", hint: "ex. né vers 1990–2000" },
  { id: "gen_2000_plus", label: "Années 2000+", hint: "ex. né vers 2004" },
] as const;

export const AVATARS = [
  { id: "santa", emoji: "🎅", label: "Père Noël" },
  { id: "reindeer", emoji: "🦌", label: "Renne" },
  { id: "elf", emoji: "🧝", label: "Lutin" },
  { id: "snowman", emoji: "☃️", label: "Bonhomme de neige" },
  { id: "penguin", emoji: "🐧", label: "Pingouin" },
  { id: "tree", emoji: "🎄", label: "Sapin" },
  { id: "star", emoji: "⭐", label: "Étoile" },
  { id: "gingerbread", emoji: "🍪", label: "Pain d'épices" },
  { id: "gift", emoji: "🎁", label: "Cadeau" },
  { id: "snowflake", emoji: "❄️", label: "Flocon" },
  { id: "polarbear", emoji: "🐻‍❄️", label: "Ours polaire" },
  { id: "bell", emoji: "🔔", label: "Cloche" },
] as const;

export const PLAYER_COLORS = [
  "#d94e4e", "#e6b85c", "#2e86ab", "#3ca374",
  "#e07a3f", "#8f5cc2", "#d96b9e", "#2fa4a9",
  "#a67c52", "#6c7fd8", "#97b33c", "#c85a6e",
] as const;

export const REACTION_EMOJIS = ["😂", "😱", "🧢", "💀", "🔥", "❤️"] as const;

export const MODES = [
  { id: "famille", emoji: "🎄", label: "Noël en famille", desc: "Qui est le plus susceptible de… ? Votez pour vos proches !" },
  { id: "generations", emoji: "📼", label: "Quiz Générations", desc: "Chaque génération a ses questions. Bonus contre-génération !" },
  { id: "culture_g", emoji: "🌍", label: "Quiz Culture G", desc: "Tout le monde part à égalité. Cash, Carré ou Duo ?" },
  { id: "musique", emoji: "🎵", label: "Quiz Musique", desc: "Artiste, titre et paroles en alternance, de tous les styles." },
  { id: "rap", emoji: "🧢", label: "Quiz Rap francophone", desc: "France, Belgique, Suisse, Québec… de 2005 à 2026 : artistes, titres, paroles et culture rap." },
  { id: "dessins", emoji: "🧸", label: "Dessins animés & Films", desc: "Génériques, personnages et répliques cultes, du Club Dorothée à Cars." },
  { id: "estimation", emoji: "🎯", label: "L’Estimation", desc: "Combien de… ? Le plus proche gagne, petits et grands à égalité." },
  { id: "betisier", emoji: "🤡", label: "Le Grand Bêtisier", desc: "Complétez la phrase, votez pour la réponse la plus drôle !" },
  { id: "photos", emoji: "📸", label: "À qui la photo ?", desc: "Chacun envoie des photos de sa galerie… devinez à qui elles sont !" },
  { id: "selfies", emoji: "🕵️", label: "Qui se cache là ?", desc: "Un selfie flouté ou zoomé se dévoile… reconnaissez la tête le plus vite possible !" },
  { id: "bluff", emoji: "🤥", label: "Le Grand Bluff", desc: "Inventez 2 mensonges sur votre question… et piégez tous les autres !" },
] as const;

/* ---- À qui la photo ? -------------------------------------------- */

/** Bonne personne trouvée. */
export const GUESS_POINTS = 100;
/** Pour le propriétaire, par joueur qui s'est trompé. */
export const GUESS_FOOLED_POINTS = 50;
export const PHOTO_GUESS_DEFAULT = 3;
/** Photos envoyées par les téléphones : petites (transit par le serveur). */
export const GUESS_PHOTO_MAX_SIDE = 1024;
export const GUESS_PHOTO_QUALITY = 0.72;
export const GUESS_PROMPTS = [
  "À qui appartient cette photo ?",
  "Cette photo sort de la galerie de qui ?",
  "Qui a cette photo dans son téléphone ?",
  "À votre avis, c'est la photo de qui ?",
] as const;

/* ---- Qui se cache là ? -------------------------------------------- */

/** Durée du dévoilement d'une tête (le chrono réglé s'applique s'il est plus court). */
export const SELFIE_SECONDS = 30;
export const SELFIE_PROMPTS = [
  "Qui se cache là ?",
  "Mais à qui est cette tête ?",
  "Vous reconnaissez cette personne ?",
  "C'est qui, ça ?",
] as const;

/* ---- Le Grand Bluff ----------------------------------------------- */

/** Vraie réponse trouvée. */
export const BLUFF_TRUTH_POINTS = 100;
/** Pour l'auteur, par joueur tombé dans un de ses mensonges. */
export const BLUFF_FOOLED_POINTS = 100;
/** Temps d'écriture : pour la première question, puis pour chaque question en plus. */
export const BLUFF_WRITE_SECONDS = 120;
export const BLUFF_WRITE_EXTRA_SECONDS = 60;

/* ---- L'Estimation ------------------------------------------------- */

/** Points des plus proches (une place payée pour 2 joueurs, 3 au maximum). */
export const ESTIMATE_POINTS = [300, 200, 100] as const;
/** Réponse exacte. */
export const ESTIMATE_EXACT_BONUS = 200;

/* ---- Le Grand Bêtisier ------------------------------------------- */

/** Points par vote reçu. */
export const BETISIER_VOTE_POINTS = 100;
/** « Carton plein » : tous les votants ont choisi la même réponse (3 joueurs min.). */
export const BETISIER_UNANIMITY_BONUS = 200;
/** Défilé des réponses sur la TV avant le vote (ms). */
export const BETISIER_SHOW_INTRO_MS = 2500;
export const BETISIER_SHOW_ANSWER_MS = 5000;
/** Plus long quand le narrateur lit chaque réponse. */
export const BETISIER_SHOW_ANSWER_READ_MS = 7000;
/** Remplaçant de {joueur} quand il n'y a pas assez de joueurs. */
export const BETISIER_FALLBACK_NAMES = ["Tonton", "Mamie"] as const;

/** Énoncés possibles pour les photos de l'hôte (un trou « ______ » = la réponse). */
export const BETISIER_PHOTO_PROMPTS = [
  "La légende parfaite pour cette photo : « ______ »",
  "Ce que pense la personne sur cette photo : « ______ »",
  "Cette photo a été prise juste avant ______",
  "Le titre de l'album d'où sort cette photo : « ______ »",
  "Ce qui s'est passé 5 secondes après cette photo : ______",
  "Si cette photo parlait, elle dirait : « ______ »",
  "Cette photo est la preuve que ______",
  "Le titre du film dont cette photo est l'affiche : « ______ »",
] as const;

export const BETISIER_PHOTO_IDEAS = [
  "Repère le détail le plus bizarre de la photo et fais-en toute l'histoire",
  "Imagine ce qui se passe juste après (en pire)",
  "Fais parler un objet ou un animal de la photo",
  "Donne-lui un titre de film catastrophe",
] as const;

/** Pistes valables pour toutes les questions (bouton « Inspire-moi »). */
export const BETISIER_TIPS = [
  "Prends la phrase au pied de la lettre",
  "Exagère à fond : la version la plus extrême",
  "Mets quelqu'un de la pièce dans ta réponse",
  "Réponds comme le ferait Mamie (ou un ado de 15 ans)",
  "Sois très précis : un détail rend la blague drôle",
  "Fais un jeu de mots, même mauvais",
  "Imagine le pire scénario possible",
  "Réponds avec une phrase qu'on entend toujours à Noël",
] as const;

export const MUSIC_TYPES = [
  { id: "artiste", label: "Trouve l'artiste", emoji: "🎤" },
  { id: "titre", label: "Trouve le titre", emoji: "💿" },
  { id: "paroles", label: "Complète les paroles", emoji: "📝" },
] as const;

/** Épreuves du Quiz Dessins animés. */
export const TOON_TYPES = [
  { id: "generique", label: "Générique ou chanson", emoji: "🎶" },
  { id: "personnage", label: "Quel personnage ?", emoji: "🧸" },
  { id: "replique", label: "Réplique culte", emoji: "💬" },
] as const;

/** Épreuve propre au Quiz Rap, en plus de celles du Quiz Musique. */
export const RAP_TYPES = [
  { id: "culture_rap", label: "Culture rap", emoji: "🧢" },
] as const;

/** Toutes les épreuves qui s'alternent dans un quiz (musique, rap, dessins animés). */
export const ROUND_TYPES = [...MUSIC_TYPES, ...RAP_TYPES, ...TOON_TYPES] as const;

export const INTENSITIES = [
  { id: "doux", label: "Doux" },
  { id: "epice", label: "Épicé" },
  { id: "dossiers", label: "Dossiers" },
] as const;

/* ---- v2 : Roue du Père Noël & finale Tout ou Rien ---------------- */

export const WHEEL_SPIN_MS = 5500;
/** Affichage du résultat de la roue avant d'enchaîner (ms). */
export const WHEEL_RESULT_MS = 4000;
/** La roue automatique tourne avant les questions 1, 6, 11… */
export const WHEEL_EVERY = 5;
export const TURBO_SECONDS = 20;
export const POISON_STAKE = 200;
export const BET_SECONDS = 25;
export const BET_STEPS = [0, 10, 25, 50, 75, 100] as const;

export const WHEEL_EVENTS = [
  { id: 'double', emoji: '🌟', label: 'Points ×2', short: '×2', color: '#e6b85c', modes: 'all', desc: 'Tous les points gagnés (base + bonus vitesse) sont doublés.' },
  { id: 'turbo', emoji: '⚡', label: 'Chrono Turbo', short: 'Turbo', color: '#e07a3f', modes: 'all', desc: 'La question ne dure que 20 secondes !' },
  { id: 'poison', emoji: '🎁', label: 'Cadeau empoisonné', short: 'Cadeau', color: '#8f5cc2', modes: 'quiz', desc: 'Le 1er du classement mise 200 pts sur sa réponse : +200 s’il a juste, −200 sinon.' },
  { id: 'immunity', emoji: '🧝', label: 'Immunité du Lutin', short: 'Lutin', color: '#3ca374', modes: 'quiz', desc: 'Le dernier du classement marque ses points ×2 s’il répond juste.' },
  { id: 'cash_only', emoji: '💰', label: 'Cash Obligatoire', short: 'Cash', color: '#d94e4e', modes: 'quiz', desc: 'Carré et Duo désactivés : tout le monde répond sans aide.' },
  { id: 'anonymous', emoji: '🕶️', label: 'Vote Anonyme', short: 'Anonyme', color: '#2e86ab', modes: 'famille', desc: 'Personne ne voit qui a voté pour qui à la révélation.' },
  { id: 'swap', emoji: '🔄', label: 'Échange de Noël', short: 'Échange', color: '#d96b9e', modes: 'quiz', desc: 'Le meilleur score de la question échange son total avec le joueur juste devant lui au classement.' },
  { id: 'normal', emoji: '😮‍💨', label: 'Tour Normal', short: 'Normal', color: '#6c7fd8', modes: 'all', desc: 'Aucun effet spécial — soufflez un peu !' },
] as const;

/** Robots hors Noël. */
export const PARTY_BOT_NAMES = ["Tonton Bot", "Mamie Bot", "Robocop", "Bip Bip", "R2-Pas-D2", "Botox", "Cyber-Papi", "Androïde", "Pixel", "Byte", "Kilo", "Méga"];
export const BOT_NAMES = ["Tonton Bot", "Mamie Bot", "Robo-Lutin", "Bip Noël", "R2-Sapin", "Bot-Bûche", "Cyber-Renne", "Androïde", "Pixel", "Byte", "Kilo", "Méga"];
