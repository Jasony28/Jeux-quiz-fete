/** La place du quartier : un terrain vague en face du magasin, à transformer projet par projet. */
import type { CustomerType } from './people';

export type ProjectId = 'paves' | 'bancs' | 'boite' | 'cerisiers' | 'guirlandes' | 'fresque' | 'jeux' | 'kiosque' | 'fontaine' | 'statue';

/** Ce qu'un projet change pour toujours. */
export interface Gains {
  /** Clients en plus, en proportion ; `weekend` et `evening` (dès 16 h) s'y ajoutent à leur heure. */
  traffic?: number;
  weekend?: number;
  evening?: number;
  /** Humeur à l'entrée, en points. */
  mood?: number;
  /** Patience dans la file, en proportion. */
  patience?: number;
  /** Rayons et thèmes plus demandés. */
  boost?: Record<string, number>;
  /** Types de clients plus nombreux. */
  crowd?: Partial<Record<CustomerType, number>>;
}
export interface Project {
  id: ProjectId;
  icon: string;
  name: string;
  /** Dans une phrase : « Tu as versé 500 € pour … ». */
  the: string;
  text: string;
  effect: string;
  cost: number;
  level: number;
  /** Points de compétence offerts à l'inauguration. */
  points: number;
  gains: Gains;
  /** Ce qu'on peut y faire une fois par jour. */
  visit?: { label: string; detail: string };
}

export const PROJECTS: Project[] = [
  {
    id: 'paves', icon: '🧱', name: 'Une vraie place', the: 'la place', text: 'On enlève la palissade et les orties, on pose de beaux pavés et un passage piéton.',
    effect: 'Tu peux traverser la rue, et il passe 3 % de clients en plus.', cost: 150000, level: 6, points: 1, gains: { traffic: 0.03 },
  },
  {
    id: 'bancs', icon: '🪑', name: 'Bancs et bacs à fleurs', the: 'les bancs', text: 'De quoi lire son journal assis, entre deux géraniums.',
    effect: 'Les clients entrent de meilleure humeur (+4 points).', cost: 250000, level: 8, points: 1, gains: { mood: 4 },
  },
  {
    id: 'boite', icon: '📚', name: 'Boîte à livres', the: 'la boîte à livres', text: 'On prend un livre, on en laisse un. Il y a 20 titres rares à dénicher.',
    effect: 'Les livres se vendent 25 % mieux. Une trouvaille par jour et par joueur.', cost: 300000, level: 10, points: 1, gains: { boost: { romans: 1.25 } },
    visit: { label: 'Échanger un livre', detail: 'On prend un livre, on en laisse un' },
  },
  {
    id: 'cerisiers', icon: '🌸', name: 'Cerisiers du Japon', the: 'les cerisiers', text: 'Ils fleurissent toute l’année. Personne ne sait pourquoi, et personne ne se plaint.',
    effect: 'Dans la file, les clients patientent 15 % plus longtemps.', cost: 450000, level: 12, points: 1, gains: { patience: 0.15 },
  },
  {
    id: 'guirlandes', icon: '💡', name: 'Guirlandes d’ampoules', the: 'les guirlandes', text: 'Trois cents ampoules au-dessus de la place, comme un soir de kermesse.',
    effect: 'Il passe 20 % de clients en plus après 16 h.', cost: 600000, level: 14, points: 1, gains: { evening: 0.2 },
  },
  {
    id: 'fresque', icon: '🎨', name: 'Fresque BD', the: 'la fresque', text: 'Le mur aveugle du fond devient une case de bande dessinée, haute de trois étages.',
    effect: 'Les BD se vendent 35 % mieux, et les touristes viennent la photographier.', cost: 850000, level: 16, points: 1, gains: { boost: { bd: 1.35 }, crowd: { touriste: 1.4, collectionneur: 1.4 }, traffic: 0.02 },
  },
  {
    id: 'jeux', icon: '🛝', name: 'Plaine de jeux', the: 'la plaine de jeux', text: 'Un toboggan, deux balançoires et un canard à ressort.',
    effect: 'Plus de familles et d’écoliers ; ce qui plaît aux enfants part 20 % mieux.', cost: 1100000, level: 18, points: 1, gains: { boost: { enfant: 1.2 }, crowd: { parent: 1.35, ecolier: 1.25 }, traffic: 0.03 },
  },
  {
    id: 'kiosque', icon: '🎺', name: 'Kiosque à musique', the: 'le kiosque', text: 'La fanfare du quartier y joue le week-end. Elle connaît presque deux morceaux.',
    effect: 'Le week-end, il passe 18 % de clients en plus.', cost: 1400000, level: 20, points: 1, gains: { weekend: 0.18 },
    visit: { label: 'Réclamer un air', detail: 'La fanfare joue pour toute la rue' },
  },
  {
    id: 'fontaine', icon: '⛲', name: 'Fontaine aux vœux', the: 'la fontaine', text: 'Trois étages d’eau fraîche, et un fond couvert de petites pièces.',
    effect: 'Il passe 5 % de clients en plus. Un vœu par jour et par joueur.', cost: 1800000, level: 22, points: 1, gains: { traffic: 0.05 },
    visit: { label: 'Jeter 1 € et faire un vœu', detail: 'Ça marche presque toujours' },
  },
  {
    id: 'statue', icon: '🍟', name: 'Statue de la Frite', the: 'la statue', text: 'Quatre mètres de bronze doré à la gloire du cornet. On vient la voir de loin.',
    effect: 'Il passe 8 % de clients en plus, et les souvenirs s’arrachent.', cost: 2500000, level: 25, points: 3, gains: { traffic: 0.08, boost: { souvenirs: 1.5 }, crowd: { touriste: 1.5 } },
    visit: { label: 'Prendre un selfie', detail: 'La star du quartier' },
  },
];
const byId = new Map<string, Project>(PROJECTS.map((x) => [x.id, x]));
export const findProject = (id: string) => byId.get(id);

/** Titres à dénicher dans la boîte à livres. */
export const BOOKS = [
  'Le Tour de Wallonie en 80 frites', 'Vingt mille lieues sous la drache', 'Crime et Chocolat', 'Madame Boulet', 'Le Vieil Homme et la Mer du Nord', 'À la recherche du tram perdu',
  'Voyage au centre du terril', 'Orgueil et Pralines', 'Cyrano de Bouillon', 'Le Nom de la gaufre', 'Les Misérables du ring', 'La Guerre des moules', 'Bonjour tristesse, bonsoir carbonnade',
  'Mémoires d’un fritkot', 'Le Seigneur des Couques', 'Le Chien des Hautes Fagnes', 'Notre-Dame de Koekelberg', 'Le Fantôme de la Monnaie', 'Les Liaisons ferroviaires', 'Sur la route des trois frontières',
];

/** Ce que la fontaine répond. `xp`, `rep` et `cash` (centimes) s'appliquent. */
export const WISHES: { text: string; xp?: number; rep?: number; cash?: number }[] = [
  { text: 'Un pigeon hoche la tête : ton vœu est enregistré.', xp: 25 },
  { text: 'Une passante te sourit : elle parlera de ta librairie.', rep: 1 },
  { text: 'Plouf ! Et il y avait un billet de 10 € sur le bord.', cash: 1000 },
  { text: 'La pièce ricoche trois fois. Grand art.', xp: 30 },
  { text: 'Un enfant applaudit, toute la place se retourne.', rep: 1, xp: 10 },
  { text: 'Rien ne se passe, mais l’eau est bien jolie.', xp: 10 },
  { text: 'Tu entends la cloche de ta boutique tinter : c’est bon signe.', xp: 20 },
];
/** Récompenses fixes des autres petites actions. */
export const BOOK_XP = 15;
export const TUNE_XP = 10;
/** Humeur gagnée par les clients présents quand la fanfare joue. */
export const TUNE_MOOD = 8;
export const SELFIE_REP = 1;
