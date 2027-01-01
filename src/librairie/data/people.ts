/** Clients : profils, prénoms, apparences et répliques. */
import type { Character, Look } from '../../utils/look';
import { DEFAULT_LOOK, HAIR_COLORS, SKINS } from '../../utils/look';
import type { LicenceId, Tag } from './products';

export type CustomerType = 'habitue' | 'navetteur' | 'ecolier' | 'etudiant' | 'senior' | 'parent' | 'touriste';

export interface CustomerProfile {
  id: CustomerType;
  label: string;
  /** Âge minimal et maximal. */
  ages: [number, number];
  /** Fréquentation selon l'heure : [heure, poids], interpolée. */
  hours: [number, number][];
  /** Envies par rayon ou par thème (1 = normal). */
  likes: Partial<Record<LicenceId | Tag, number>>;
  /** Nombre d'articles habituel. */
  items: [number, number];
  /** Tolérance au-dessus du prix conseillé (0,2 = accepte 20 % de plus). */
  tolerance: number;
  /** Secondes d'attente acceptées dans la file. */
  patience: number;
  /** Probabilité de payer en liquide. */
  cash: number;
  /** Taille du personnage (1 = adulte). */
  size: number;
}

export const PROFILES: Record<CustomerType, CustomerProfile> = {
  habitue: {
    id: 'habitue', label: 'Habitué', ages: [30, 64], hours: [[7, 1.6], [10, 1], [14, 0.8], [17, 1.3], [19, 0.8]], items: [1, 3], tolerance: 0.18, patience: 75, cash: 0.45, size: 1,
    likes: { quotidiens: 3, loterie: 3, tabac: 2.5, magazines: 1.2, bonbons: 0.8, enfant: 0.5, touriste: 0.3, foot: 1.6 },
  },
  navetteur: {
    id: 'navetteur', label: 'Navetteur', ages: [23, 60], hours: [[7, 3], [9, 1.4], [10, 0.3], [15, 0.3], [17, 2.2], [19, 1]], items: [1, 2], tolerance: 0.3, patience: 48, cash: 0.15, size: 1,
    likes: { quotidiens: 3.2, boissons: 2, bonbons: 1, monde: 2.4, romans: 1.4, enfant: 0.4, touriste: 0.3, matin: 1.3 },
  },
  ecolier: {
    id: 'ecolier', label: 'Écolier', ages: [8, 14], hours: [[7, 0.6], [8, 1], [9, 0], [11.5, 0], [12.5, 0.8], [14, 0.2], [15.5, 2.6], [17, 1.6], [18.5, 0.1]], items: [1, 2], tolerance: 0.1, patience: 70, cash: 0.85, size: 0.72,
    likes: { bonbons: 3.5, jouets: 4, boissons: 1.2, papeterie: 1, bd: 1.6, enfant: 2.4, quotidiens: 0.05, loterie: 0.25, tabac: 0.12, romans: 0.1, cartes: 0.2, monde: 0.02, magazines: 0.5, cadeau: 0.4 },
  },
  etudiant: {
    id: 'etudiant', label: 'Étudiant', ages: [16, 25], hours: [[7, 0.3], [9, 0.8], [12, 1.8], [14, 1.2], [18, 1.6], [19, 1.4]], items: [1, 3], tolerance: 0.08, patience: 62, cash: 0.2, size: 0.97,
    likes: { boissons: 3, papeterie: 2.6, bonbons: 1.5, bd: 1.8, tabac: 1.4, loterie: 1.3, quotidiens: 0.35, magazines: 0.5, depannage: 1.2, cartes: 0.3 },
  },
  senior: {
    id: 'senior', label: 'Pensionné', ages: [65, 89], hours: [[7, 1], [9, 2.4], [11, 2], [14, 1.2], [16, 0.8], [18, 0.2]], items: [1, 4], tolerance: 0.22, patience: 100, cash: 0.75, size: 0.95,
    likes: { quotidiens: 3.2, magazines: 3, loterie: 2.2, cartes: 2, bonbons: 1.1, romans: 2, jardin: 1.8, royal: 2, tele: 1.8, enfant: 0.9, bd: 0.5, papeterie: 0.5, boissons: 0.4 },
  },
  parent: {
    id: 'parent', label: 'Parent', ages: [28, 47], hours: [[7.5, 1], [9, 1.2], [12, 0.8], [15.5, 1.8], [17.5, 1.5], [19, 0.5]], items: [2, 4], tolerance: 0.2, patience: 60, cash: 0.2, size: 1,
    likes: { papeterie: 2.2, jouets: 2, bonbons: 1.4, cartes: 1.8, magazines: 1.2, chocolaterie: 1.5, bd: 1.4, depannage: 1.3, enfant: 1.5, cadeau: 1.5, quotidiens: 0.9 },
  },
  touriste: {
    id: 'touriste', label: 'Touriste', ages: [22, 72], hours: [[8, 0.3], [10, 1.3], [13, 1.6], [16, 1.6], [19, 0.9]], items: [1, 4], tolerance: 0.45, patience: 85, cash: 0.35, size: 1,
    likes: { cartes: 3, souvenirs: 4, chocolaterie: 3, boissons: 1.6, bonbons: 1.6, touriste: 2.6, quotidiens: 0.15, loterie: 0.3, papeterie: 0.2, tabac: 0.6, magazines: 0.3, expat: 2 },
  },
};
export const CUSTOMER_TYPES = Object.keys(PROFILES) as CustomerType[];

export const FIRST_NAMES = [
  'Josiane', 'Marcel', 'Monique', 'Luc', 'Kevin', 'Fatima', 'Giuseppe', 'Aylin', 'Godelieve', 'Wout', 'Femke', 'Dirk', 'Noah', 'Louise', 'Arthur', 'Youssef', 'Inès', 'Jean-Marc',
  'Béatrice', 'Philippe', 'Chantal', 'Thierry', 'Sophie', 'Mehdi', 'Elif', 'Camille', 'Nathan', 'Lotte', 'Bram', 'Véronique', 'Alain', 'Nadia', 'Bogdan', 'Katarzyna', 'Grâce', 'Patrice',
  'Hugo', 'Juliette', 'Amina', 'Rosalie', 'Freddy', 'Christine', 'Samuel', 'Zoé', 'Roger', 'Yvette', 'Ibrahim', 'Clara', 'Maurice', 'Annick',
];
export const LAST_NAMES = [
  'Peeters', 'Janssens', 'Dubois', 'Lambert', 'Maes', 'Vandenberghe', 'Lemaire', 'Renard', 'El Amrani', 'Rossi', 'Yilmaz', 'Nguyen', 'Delvaux', 'Claes', 'Wouters', 'Dumont', 'Simon',
  'Lejeune', 'Van Damme', 'Goossens', 'Legrand', 'Mbala', 'Kowalski', 'Ferrari', 'Hendrickx', 'Bodart', 'Collignon', 'Servais', 'Pirard', 'De Smet',
];

/* ---- Apparences --------------------------------------------------------- */

export interface Outfit { color: string; character: Character }

const [court, , , gris, blanc] = ['#3d271b', '#66412a', '#b98a4e', '#8d8d90', '#eeece6'];
type Hair = Look['hair'];
type Style = {
  hair: Hair[]; colors: string[]; beard?: Look['beard'][]; vue?: Look['vue'][]; eyes?: Look['eyes'][]; mouth?: Look['mouth'][];
  top: string[]; bottom: string[]; cloth: string[]; hat?: string[]; neck?: string[]; feet?: string[]; back?: string[]; glasses?: string[]; held?: string[];
};

const STYLES: Record<CustomerType, Style> = {
  habitue: {
    hair: ['court', 'raie', 'degarni', 'carre', 'queue', 'chauve'], colors: [court, '#1d1714', gris, '#91603a'], beard: ['aucune', 'moustache', 'courte'], vue: ['aucune', 'rondes'],
    top: ['haut-uni', 'haut-losanges', 'haut-raye', 'haut-cuir'], bottom: ['bas-jean'], cloth: ['#7f5539', '#31572c', '#415a77', '#9a031e', '#5f0f40'], hat: ['', '', 'tete-casquette', 'tete-beret'], neck: ['', 'cou-echarpe'],
  },
  navetteur: {
    hair: ['raie', 'court', 'chignon', 'carre', 'brosse'], colors: [court, '#1d1714', '#b98a4e', '#66412a'], beard: ['aucune', 'aucune', 'courte'], vue: ['aucune', 'carrees'],
    top: ['haut-uni'], bottom: ['bas-jean', 'bas-jupe'], cloth: ['#1b263b', '#415a77', '#343a40', '#774936', '#0b525b'], neck: ['cou-cravate', 'cou-echarpe', ''], held: ['main-telecommande', ''], back: ['', 'dos-sac'],
  },
  ecolier: {
    hair: ['pics', 'couettes', 'court', 'boucles', 'queue', 'afro'], colors: [court, '#e3c06f', '#1d1714', '#c2582a'], mouth: ['langue', 'rire', 'sourire'],
    top: ['haut-raye', 'haut-uni', 'haut-foot'], bottom: ['bas-jean', 'bas-jogging', 'bas-short'], cloth: ['#e63946', '#ffb703', '#06d6a0', '#3a86ff', '#ff6fb5'], back: ['dos-sac'], feet: ['pieds-baskets'], hat: ['', '', 'tete-casquette', 'tete-helice'],
  },
  etudiant: {
    hair: ['boucles', 'long', 'crete', 'court', 'afro', 'queue'], colors: [court, '#4a7fd0', '#1d1714', '#d9578f', '#b98a4e'], beard: ['aucune', 'bouc', 'aucune'], vue: ['aucune', 'rondes'], eyes: ['fatigues', 'ronds', 'rieurs'],
    top: ['haut-uni', 'haut-raye', 'haut-cuir'], bottom: ['bas-jean', 'bas-jogging'], cloth: ['#264653', '#e76f51', '#8338ec', '#2a9d8f', '#f4a261'], hat: ['tete-casque', '', 'tete-pompon'], feet: ['pieds-baskets'], back: ['dos-sac', ''],
  },
  senior: {
    hair: ['chignon', 'degarni', 'boucles', 'court', 'chauve', 'carre'], colors: [gris, blanc], beard: ['aucune', 'moustache', 'longue'], vue: ['rondes', 'carrees', 'aucune'], eyes: ['rieurs', 'ronds'],
    top: ['haut-losanges', 'haut-uni'], bottom: ['bas-jean', 'bas-jupe', 'bas-ecossais'], cloth: ['#6d597a', '#b56576', '#355070', '#84a59d', '#7f5539'], hat: ['', 'tete-beret', 'tete-melon', ''], neck: ['', 'cou-echarpe', 'cou-papillon'],
  },
  parent: {
    hair: ['queue', 'court', 'carre', 'long', 'raie', 'boucles'], colors: [court, '#91603a', '#1d1714', '#e3c06f'], beard: ['aucune', 'courte', 'aucune'], vue: ['aucune', 'carrees'], eyes: ['fatigues', 'rieurs', 'cils'],
    top: ['haut-mariniere', 'haut-uni', 'haut-raye'], bottom: ['bas-jean', 'bas-jupe'], cloth: ['#2a9d8f', '#e9c46a', '#e76f51', '#457b9d', '#9d4edd'], neck: ['', 'cou-rayee'], held: ['', '', 'main-nounours'],
  },
  touriste: {
    hair: ['court', 'long', 'raie', 'queue', 'chauve'], colors: ['#e3c06f', court, gris, '#c2582a', '#1d1714'], mouth: ['rire', 'sourire'],
    top: ['haut-hawai', 'haut-uni', 'haut-mariniere'], bottom: ['bas-short', 'bas-jean'], cloth: ['#00b4d8', '#ffb703', '#ef476f', '#90be6d'], hat: ['tete-bob', 'tete-paille', 'tete-casquette', ''], glasses: ['lunettes-soleil', '', ''], back: ['dos-sac'],
  },
};

/** Nombre d'apparences différentes par profil. */
export const LOOKS_PER_TYPE = 7;
export const LOOK_COUNT = CUSTOMER_TYPES.length * LOOKS_PER_TYPE;
/** Tenues d'employés, après celles des clients. */
export const STAFF_LOOKS = 8;

const pick = <T,>(list: readonly T[], n: number): T => list[((n % list.length) + list.length) % list.length];

/** Apparence n° `index` : toujours la même, sur tous les écrans. */
export function outfit(index: number): Outfit {
  if (index >= LOOK_COUNT) return staffOutfit(index - LOOK_COUNT);
  const type = CUSTOMER_TYPES[Math.floor(index / LOOKS_PER_TYPE)];
  const n = index % LOOKS_PER_TYPE;
  const s = STYLES[type];
  const k = n * 7 + index;
  const hair = pick(s.hair, n);
  const feminine = ['chignon', 'couettes', 'queue', 'carre', 'long'].includes(hair);
  const gear: Character['gear'] = { haut: pick(s.top, n + 1), bas: feminine ? pick(s.bottom, n) : pick(s.bottom.filter((b) => b !== 'bas-jupe'), n) };
  const set = (slot: 'tete' | 'cou' | 'pieds' | 'dos' | 'lunettes' | 'main', list: string[] | undefined, step: number) => {
    const id = list && pick(list, n + step);
    if (id) gear[slot] = id;
  };
  set('tete', s.hat, 0);
  set('cou', s.neck, 1);
  set('pieds', s.feet, 0);
  set('dos', s.back, 2);
  set('lunettes', s.glasses, 0);
  set('main', s.held, 1);
  return {
    color: pick(s.cloth, n),
    character: {
      look: {
        ...DEFAULT_LOOK, face: 'dessin', hair, hairColor: pick(s.colors, k), skin: pick(SKINS, k * 3 + 1), shape: pick(['rond', 'ovale', 'carre'] as const, k),
        beard: feminine ? 'aucune' : pick(s.beard ?? ['aucune'], n), vue: pick(s.vue ?? ['aucune'], n + 1), eyes: feminine ? 'cils' : pick(s.eyes ?? ['ronds', 'rieurs'], n), mouth: pick(s.mouth ?? ['sourire', 'sourire', 'rire'], k),
      },
      gear,
    },
  };
}

function staffOutfit(n: number): Outfit {
  const hair = pick(['queue', 'court', 'boucles', 'carre', 'brosse', 'chignon', 'afro', 'raie'] as const, n);
  const feminine = ['chignon', 'queue', 'carre'].includes(hair);
  return {
    color: '#1746a2',
    character: {
      look: { ...DEFAULT_LOOK, face: 'dessin', hair, hairColor: pick(HAIR_COLORS, n * 3), skin: pick(SKINS, n * 3 + 1), vue: n % 3 === 1 ? 'rondes' : 'aucune', eyes: feminine ? 'cils' : 'rieurs', mouth: 'sourire' },
      gear: { haut: 'haut-uni', bas: 'bas-jean', cou: 'cou-papillon', pieds: 'pieds-baskets' },
    },
  };
}

/* ---- Répliques ---------------------------------------------------------- */

export const LINES = {
  hello: ['Bonjour !', 'Bonjour la compagnie !', 'Salut, ça va ou quoi ?', 'Bien le bonjour !', 'Bonjour, je fais mes commissions.', 'Ça sent le papier frais, ici !'],
  helloNl: ['Goeiedag!', 'Goeiemorgen!', 'Dag! Alles goed?', 'Hallo, een krant alstublieft.'],
  helloDe: ['Guten Tag!', 'Guten Morgen!', 'Grüß Gott!', 'Hallo zusammen!'],
  rain: ['Quelle drache !', 'Il pleut des cordes, dites !', 'J’ai les pieds trempés.', 'Un temps à rester chez soi.'],
  hot: ['On cuit, là-dehors !', 'Il fait étouffant !', 'Vous n’avez pas l’airco ?'],
  cold: ['Il caille, nom di dju !', 'On se les gèle !', 'Brrr, fermez la porte !'],
  missing: ['Vous n’avez pas de « {p} » ?', 'Plus de « {p} » ? Dommage…', 'Pas de « {p} » ? Je reviendrai.', 'Où sont les « {p} » ?'],
  pricey: ['{x} pour ça ? Non peut-être !', '{x} ? C’est un peu fort de café !', 'À ce prix-là, je le laisse.', '{x}… Vous rigolez ?'],
  bargain: ['À ce prix-là, j’en prends !', 'Oh, c’est une affaire !'],
  waiting: ['Ça avance, oui ?', 'J’ai pas toute la journée, moi.', 'Y a quelqu’un ?', 'On prend racine, ici.'],
  leaving: ['Tant pis, je m’en vais !', 'Je vais ailleurs, hein !', 'Pfff, quel brol !'],
  thanks: ['Merci, à tantôt !', 'Bonne journée, hein !', 'Merci, à la prochaine !', 'Allez, salut !', 'Merci bien !'],
  reading: ['Je regarde juste…', 'Hé hé, elle est bonne, celle-là.', 'Tiens, tiens…', 'Chuuut, je lis.'],
  shooBuy: ['Ça va, ça va, je le prends !', 'D’accord, je l’achète…'],
  shooLeave: ['Oh, ça va, je m’en vais !', 'On peut même plus lire tranquille !'],
  caught: ['Oups… je l’avais oublié dans ma poche !', 'Heu… c’est pas ce que vous croyez !', 'Aïe, pris la main dans le sac !'],
  ask: ['Et un « {p} », s’il vous plaît.', 'Je vous prends aussi un « {p} ».', 'Mettez-moi un « {p} » avec ça.'],
  askParcel: ['Je viens chercher le colis n° {n}.', 'Vous avez mon colis ? Le {n}.', 'Un colis pour moi, numéro {n}.'],
  refusedMinor: ['Mais j’ai presque dix-huit ans !', 'Pfff… c’est pour mon père, hein.', 'Oh, allez quoi…'],
  refusedAdult: ['Mais enfin, j’ai {a} ans !', 'Vous me faites marcher ? J’ai {a} ans !'],
  card: ['Par bancontact, s’il vous plaît.', 'Je paie par carte.', 'Ça marche sans contact ?'],
  cash: ['Voilà, en liquide.', 'Je vous donne {x}.', 'J’ai que ça comme billet : {x}.'],
  short: ['Dites, il manque {x} !', 'Heu… il me faut encore {x}.'],
  noParcel: ['Pas de colis ? Ça alors…', 'Mais le suivi dit qu’il est chez vous !'],
  noStock: ['Plus un seul ? Tant pis.', 'Dommage, ce sera pour demain.'],
} satisfies Record<string, string[]>;
export type LineKey = keyof typeof LINES;

/** Mots du coin, ajoutés de temps en temps. */
export const LOCAL_LINES: Record<string, string[]> = {
  liege: ['Oufti, c’est joli ici !', 'Oufti, vî cou, ça fait du bien !', 'Une gaufre et ça repart !'],
  bruxelles: ['Non peut-être !', 'Allez, fieu, à tantôt !', 'Quel bazar, cette rue !'],
  charleroi: ['Alleï, m’fi, on y va !', 'Bonjour, commint daloz ?'],
  mons: ['Vivement le Doudou !', 'Et les Montois ne périront pas !'],
  namur: ['Y a pas le feu, hein.', 'On n’est pas pressés, nous.'],
  cote: ['Ça souffle sur la digue !', 'On a vu des phoques !'],
  tournai: ['Les cinq clochers sont toujours là !', 'Vous prenez les Français aussi ?'],
  lln: ['J’ai blocus, là.', 'Je suis en guindaille ce soir.'],
  bastogne: ['Ça pince, en Ardenne !', 'Je descends de la forêt.'],
  eupen: ['Schön hier!', 'Ordnung muss sein!'],
};

/** Avis laissés en ligne, selon ce qui s'est passé. */
export const REVIEWS = {
  great: ['Accueil au top, tout y est. Je recommande !', 'Ma librairie préférée, et de loin.', 'Rapide, souriant, propre. Oufti !', 'On y entre pour un journal, on ressort avec trois trucs.'],
  good: ['Bon petit magasin de quartier.', 'Rien à redire, je reviendrai.', 'Sympa et pas trop cher.'],
  missing: ['Plus de « {p} »… Il faut réapprovisionner !', 'Je cherchais « {p} », rien du tout.'],
  pricey: ['« {p} » beaucoup trop cher.', 'Les prix piquent, surtout « {p} ».'],
  slow: ['Une attente interminable à la caisse.', 'J’ai eu le temps de lire le journal en entier dans la file.'],
  left: ['Personne à la caisse, j’ai tout reposé et salut.', 'Trop de monde, pas assez de bras.'],
  change: ['Attention à votre monnaie, il manquait des sous !', 'Le rendu de monnaie, c’est pas leur fort.'],
} satisfies Record<string, string[]>;
export type ReviewKey = keyof typeof REVIEWS;
