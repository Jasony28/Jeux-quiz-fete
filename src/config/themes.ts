/** Thèmes de la soirée : textes et tri des questions. Les couleurs sont dans index.css ([data-theme]), le décor dans Decor.tsx. */
export const THEMES = [
  { id: 'noel', emoji: '🎄', label: 'Noël', title: 'La Grande Soirée', titleEnd: 'de Noël', greeting: 'Joyeux Noël !' },
  { id: 'nouvel_an', emoji: '🎆', label: 'Nouvel An', title: 'La Grande Soirée', titleEnd: 'du Nouvel An', greeting: 'Bonne année !' },
  { id: 'anniversaire', emoji: '🎂', label: 'Anniversaire', title: 'La Grande Soirée', titleEnd: 'd’Anniversaire', greeting: 'Joyeux anniversaire !' },
  { id: 'neutre', emoji: '🎉', label: 'Toute l’année', title: 'La Grande Soirée', titleEnd: 'Quiz', greeting: 'Merci d’avoir joué !' },
] as const;

export type ThemeId = (typeof THEMES)[number]['id'];

export const themeById = (id: string | null | undefined) => THEMES.find((t) => t.id === id) ?? THEMES[0];
export const fullTitle = (id: string | null | undefined) => `${themeById(id).title} ${themeById(id).titleEnd}`;

/** Thème proposé pour une nouvelle salle : Noël en décembre, Nouvel An du 31 décembre au 6 janvier, neutre sinon. */
export function defaultTheme(date = new Date()): ThemeId {
  const [m, d] = [date.getMonth(), date.getDate()];
  if ((m === 11 && d === 31) || (m === 0 && d <= 6)) return 'nouvel_an';
  return m === 11 ? 'noel' : 'neutre';
}

/** Mots de Noël (« Rennes », la ville, et « chochotte » ne comptent pas). */
const NOEL_RE = /(?<!\p{L})([Nn]o[ëe]l|NOËL|[Ss]apins?|[Ll]utins?|[Rr]enne|rennes|[Bb]ûches?|[Hh]otte|[Tt]raîneau|[Rr]udolphe?|[Hh]o ho ho|24 décembre|25 décembre|26 décembre)(?!\p{L})/u;
const REVEILLON_RE = /réveillon/i;

/** Ce texte a-t-il sa place dans ce thème ? */
export function fitsTheme(text: string, theme: ThemeId | undefined): boolean {
  if (!theme || theme === 'noel') return true;
  if (NOEL_RE.test(text)) return false;
  return theme === 'nouvel_an' || !REVEILLON_RE.test(text);
}

/** Noms du jeu qui parlent de Noël, et leur version pour les autres thèmes. */
const REPLACEMENTS: [string, string][] = [
  ['Noël en famille', 'En famille'],
  ['Roue du Père Noël', 'Grande Roue'],
  ['roue du Père Noël', 'grande roue'],
  ['Bouclier de Noël', 'Bouclier magique'],
  ['Échange de Noël', 'Grand Échange'],
  ['Immunité du Lutin', 'Coup de pouce'],
  ['pas de lutin à protéger', 'personne à aider'],
  ['Le lutin n’a pas suffi', 'Le coup de pouce n’a pas suffi'],
  ['toujours à Noël', 'toujours aux repas de famille'],
  ['🧝', '👍'],
  ['🎄', '🏠'],
  ['La Plume du Réveillon', 'La Plume de la soirée'],
];

export function themedText(text: string, theme: ThemeId | undefined): string {
  if (!theme || theme === 'noel') return text;
  if (text === 'Lutin') return 'Pouce';
  return REPLACEMENTS.reduce((s, [from, to]) => s.replaceAll(from, to), text);
}

/** Hors Noël, les avatars de saison changent de tête (l'identifiant enregistré reste le même). */
const OTHER_AVATARS: Record<string, { emoji: string; label: string }> = {
  santa: { emoji: '🥳', label: 'Fêtard' },
  reindeer: { emoji: '🦊', label: 'Renard' },
  elf: { emoji: '🧙', label: 'Magicien' },
  snowman: { emoji: '🐸', label: 'Grenouille' },
  tree: { emoji: '🦄', label: 'Licorne' },
  gingerbread: { emoji: '🍕', label: 'Pizza' },
  snowflake: { emoji: '🌈', label: 'Arc-en-ciel' },
  polarbear: { emoji: '🐼', label: 'Panda' },
  bell: { emoji: '🎈', label: 'Ballon' },
};
export const themedAvatar = <A extends { id: string; emoji: string; label: string }>(a: A, theme: ThemeId | undefined) =>
  ({ id: a.id as A['id'], emoji: a.emoji as string, label: a.label as string, ...(theme && theme !== 'noel' ? OTHER_AVATARS[a.id] : null) });

export const THEME_TEAMS: Record<ThemeId, readonly string[]> = {
  noel: ['Les Rennes', 'Les Lutins', 'Les Grincheux', 'Les Bûches', 'Les Flocons', 'Les Pères Noël'],
  nouvel_an: ['Les Cotillons', 'Les Pétillants', 'Les Fusées', 'Les Minuit', 'Les Paillettes', 'Les Résolus'],
  anniversaire: ['Les Bougies', 'Les Ballons', 'Les Confettis', 'Les Gâteaux', 'Les Farfelus', 'Les Paillettes'],
  neutre: ['Les Rapides', 'Les Malins', 'Les Imbattables', 'Les Grincheux', 'Les Farfelus', 'Les Pandas'],
};

/** Répliques du narrateur ajoutées par le thème. */
export const THEME_LINES: Partial<Record<ThemeId, Record<string, readonly string[]>>> = {
  nouvel_an: {
    lobby: ['Bienvenue à la Grande Soirée du Nouvel An ! Scannez le QR code pour rejoindre la partie.', 'On finit l’année en beauté ! Sortez vos téléphones et scannez le QR code.'],
    finalThanks: ['Merci à tous, et bonne année !', 'Bonne année à toute la famille !', 'Première résolution : rejouer très vite. Bonne année !'],
  },
  anniversaire: {
    lobby: ['Bienvenue à la fête ! Scannez le QR code pour rejoindre la partie.', 'Un anniversaire, ça se joue ! Sortez vos téléphones et scannez le QR code.'],
    finalThanks: ['Merci à tous, et joyeux anniversaire !', 'C’était une belle fête. Place au gâteau !'],
  },
  neutre: {
    lobby: ['Bienvenue à la Grande Soirée ! Scannez le QR code pour rejoindre la partie.'],
    finalThanks: ['Merci à tous d’avoir joué !', 'Quelle soirée ! À très vite pour la revanche.'],
  },
};
