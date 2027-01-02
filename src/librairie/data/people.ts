/** Clients : profils, prénoms, apparences et répliques. */
import type { Character, Look } from '../../utils/look';
import { DEFAULT_LOOK, HAIR_COLORS, SKINS } from '../../utils/look';
import type { LicenceId, Tag } from './products';

/** Dans l'ordre des apparences : un nouveau type s'ajoute à la fin. */
export type CustomerType = 'habitue' | 'navetteur' | 'ecolier' | 'etudiant' | 'senior' | 'parent' | 'touriste' | 'ouvrier' | 'cycliste' | 'collectionneur';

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
    likes: { quotidiens: 3.2, boissons: 2, bonbons: 1, monde: 2.4, romans: 1.4, enfant: 0.4, touriste: 0.3, matin: 1.3, cafe: 3.2, pains: 2.4, hightech: 1.2, loisirs: 0.3, jeux: 0.4 },
  },
  ecolier: {
    id: 'ecolier', label: 'Écolier', ages: [8, 14], hours: [[7, 0.6], [8, 1], [9, 0], [11.5, 0], [12.5, 0.8], [14, 0.2], [15.5, 2.6], [17, 1.6], [18.5, 0.1]], items: [1, 2], tolerance: 0.1, patience: 70, cash: 0.85, size: 0.72,
    likes: { bonbons: 3.5, jouets: 4, boissons: 1.2, papeterie: 1, bd: 1.6, enfant: 2.4, quotidiens: 0.05, loterie: 0.25, tabac: 0.12, romans: 0.1, cartes: 0.2, monde: 0.02, magazines: 0.5, cadeau: 0.4, collection: 4.5, glaces: 3, cafe: 0.05, fleurs: 0.05, timbres: 0.05, hightech: 0.3, loisirs: 0.9 },
  },
  etudiant: {
    id: 'etudiant', label: 'Étudiant', ages: [16, 25], hours: [[7, 0.3], [9, 0.8], [12, 1.8], [14, 1.2], [18, 1.6], [19, 1.4]], items: [1, 3], tolerance: 0.08, patience: 62, cash: 0.2, size: 0.97,
    likes: { boissons: 3, papeterie: 2.6, bonbons: 1.5, bd: 1.8, tabac: 1.4, loterie: 1.3, quotidiens: 0.35, magazines: 0.5, depannage: 1.2, cartes: 0.3, cafe: 2.4, pains: 2, hightech: 2.2, collection: 1.5, jeux: 1.8, fleurs: 0.3 },
  },
  senior: {
    id: 'senior', label: 'Pensionné', ages: [65, 89], hours: [[7, 1], [9, 2.4], [11, 2], [14, 1.2], [16, 0.8], [18, 0.2]], items: [1, 4], tolerance: 0.22, patience: 100, cash: 0.75, size: 0.95,
    likes: { quotidiens: 3.2, magazines: 3, loterie: 2.2, cartes: 2, bonbons: 1.1, romans: 2, jardin: 1.8, royal: 2, tele: 1.8, enfant: 0.9, bd: 0.5, papeterie: 0.5, boissons: 0.4, fleurs: 2, timbres: 2, cafe: 1.4, collection: 0.3, hightech: 0.3, glaces: 0.7 },
  },
  parent: {
    id: 'parent', label: 'Parent', ages: [28, 47], hours: [[7.5, 1], [9, 1.2], [12, 0.8], [15.5, 1.8], [17.5, 1.5], [19, 0.5]], items: [2, 4], tolerance: 0.2, patience: 60, cash: 0.2, size: 1,
    likes: { papeterie: 2.2, jouets: 2, bonbons: 1.4, cartes: 1.8, magazines: 1.2, chocolaterie: 1.5, bd: 1.4, depannage: 1.3, enfant: 1.5, cadeau: 1.5, quotidiens: 0.9, loisirs: 2, pains: 1.4, fleurs: 1.2, jeux: 1.8 },
  },
  touriste: {
    id: 'touriste', label: 'Touriste', ages: [22, 72], hours: [[8, 0.3], [10, 1.3], [13, 1.6], [16, 1.6], [19, 0.9]], items: [1, 4], tolerance: 0.45, patience: 85, cash: 0.35, size: 1,
    likes: { cartes: 3, souvenirs: 4, chocolaterie: 3, boissons: 1.6, bonbons: 1.6, touriste: 2.6, quotidiens: 0.15, loterie: 0.3, papeterie: 0.2, tabac: 0.6, magazines: 0.3, expat: 2, glaces: 2.4, cafe: 1.4, timbres: 1.8, loisirs: 0.2, hightech: 0.5 },
  },
  ouvrier: {
    id: 'ouvrier', label: 'Ouvrier', ages: [20, 62], hours: [[7, 1.8], [9, 0.7], [10, 1.1], [12, 1.5], [14, 0.5], [16, 1.1], [19, 0.3]], items: [1, 3], tolerance: 0.2, patience: 58, cash: 0.55, size: 1.03,
    likes: { pains: 3.6, cafe: 3, boissons: 2.4, tabac: 2, loterie: 2, quotidiens: 1.6, depannage: 1.4, foot: 1.6, bonbons: 0.9, enfant: 0.3, cadeau: 0.4, cartes: 0.3, loisirs: 0.2, fleurs: 0.5 },
  },
  cycliste: {
    id: 'cycliste', label: 'Cycliste', ages: [18, 71], hours: [[8, 0.3], [10, 1], [13, 0.7], [16, 0.8], [18, 0.4], [19, 0.1]], items: [1, 3], tolerance: 0.28, patience: 55, cash: 0.3, size: 1,
    likes: { boissons: 3.4, glaces: 2.4, cafe: 2, pains: 2.2, bonbons: 1.6, foot: 1.5, depannage: 1.4, quotidiens: 0.9, cartes: 0.5, tabac: 0.1, fleurs: 0.1, jeux: 0.2, romans: 0.3 },
  },
  collectionneur: {
    id: 'collectionneur', label: 'Collectionneur', ages: [19, 58], hours: [[9, 0.2], [11, 0.6], [14, 0.7], [17, 0.8], [19, 0.4]], items: [2, 4], tolerance: 0.5, patience: 90, cash: 0.25, size: 1,
    likes: { bd: 3.4, collection: 4.5, jeux: 2.8, romans: 1.6, hightech: 1.6, jouets: 1.2, magazines: 1.2, timbres: 2, quotidiens: 0.4, tabac: 0.3, papeterie: 0.5, fleurs: 0.2 },
  },
};
export const CUSTOMER_TYPES = Object.keys(PROFILES) as CustomerType[];

export const FIRST_NAMES = [
  'Josiane', 'Marcel', 'Monique', 'Luc', 'Kevin', 'Fatima', 'Giuseppe', 'Aylin', 'Godelieve', 'Wout', 'Femke', 'Dirk', 'Noah', 'Louise', 'Arthur', 'Youssef', 'Inès', 'Jean-Marc',
  'Béatrice', 'Philippe', 'Chantal', 'Thierry', 'Sophie', 'Mehdi', 'Elif', 'Camille', 'Nathan', 'Lotte', 'Bram', 'Véronique', 'Alain', 'Nadia', 'Bogdan', 'Katarzyna', 'Grâce', 'Patrice',
  'Hugo', 'Juliette', 'Amina', 'Rosalie', 'Freddy', 'Christine', 'Samuel', 'Zoé', 'Roger', 'Yvette', 'Ibrahim', 'Clara', 'Maurice', 'Annick',
  'Ghislaine', 'Firmin', 'Jordan', 'Océane', 'Achille', 'Lieve', 'Pascal', 'Sabrina', 'Mohamed', 'Leïla', 'Octave', 'Simone', 'Rudy', 'Marie-Paule', 'Tom', 'Anouk', 'Bilal', 'Eline',
  'Gaston', 'Nicole', 'Dimitri', 'Ornella', 'Jules', 'Mireille', 'Saïd', 'Capucine', 'Koen', 'Myriam', 'Théo', 'Paulette', 'Cédric', 'Aïcha', 'Raymond', 'Liesbeth', 'Victor', 'Noémie',
];
export const LAST_NAMES = [
  'Peeters', 'Janssens', 'Dubois', 'Lambert', 'Maes', 'Vandenberghe', 'Lemaire', 'Renard', 'El Amrani', 'Rossi', 'Yilmaz', 'Nguyen', 'Delvaux', 'Claes', 'Wouters', 'Dumont', 'Simon',
  'Lejeune', 'Van Damme', 'Goossens', 'Legrand', 'Mbala', 'Kowalski', 'Ferrari', 'Hendrickx', 'Bodart', 'Collignon', 'Servais', 'Pirard', 'De Smet',
  'Mertens', 'Willems', 'Jacobs', 'Dupont', 'Martens', 'Gérard', 'Benali', 'Thiry', 'Evrard', 'Lacroix', 'Van Acker', 'Deprez', 'Henrard', 'Marchal', 'Romano', 'Öztürk', 'Baudoin', 'Noël',
  'Vermeulen', 'Gillet', 'Hubert', 'Da Silva', 'Ndiaye', 'Schmitz', 'Leclercq', 'Massart',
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
  ouvrier: {
    hair: ['court', 'brosse', 'chauve', 'queue', 'degarni', 'raie'], colors: [court, '#1d1714', gris, '#91603a'], beard: ['courte', 'moustache', 'aucune'],
    top: ['haut-uni', 'haut-raye'], bottom: ['bas-jean'], cloth: ['#f48c06', '#f9c80e', '#e85d04', '#8ac926'], hat: ['tete-casquette', '', 'tete-pompon'], feet: ['pieds-bottes'],
  },
  cycliste: {
    hair: ['court', 'queue', 'brosse', 'carre', 'chauve'], colors: [court, '#e3c06f', gris, '#1d1714'], beard: ['aucune', 'courte'], mouth: ['rire', 'sourire'],
    top: ['haut-foot', 'haut-raye', 'haut-uni'], bottom: ['bas-short'], cloth: ['#ffd400', '#e63946', '#3a86ff', '#06d6a0', '#ff7b00'], hat: ['tete-casquette', 'tete-casquette', ''], glasses: ['lunettes-soleil', ''], feet: ['pieds-baskets'], neck: ['', '', 'cou-medaille'],
  },
  collectionneur: {
    hair: ['boucles', 'long', 'court', 'afro', 'raie', 'degarni'], colors: [court, '#c2582a', '#1d1714', '#4a7fd0'], beard: ['courte', 'bouc', 'aucune'], vue: ['rondes', 'carrees'], eyes: ['ronds', 'rieurs'],
    top: ['haut-heros', 'haut-uni', 'haut-squelette', 'haut-licorne'], bottom: ['bas-jean', 'bas-jogging'], cloth: ['#8338ec', '#264653', '#c1121f', '#3d5a80'], hat: ['', 'tete-pompon', 'tete-bob', ''], back: ['dos-sac'], feet: ['pieds-baskets'], held: ['', 'main-manette'],
  },
};

/** Nombre d'apparences différentes par profil. */
export const LOOKS_PER_TYPE = 7;
export const LOOK_COUNT = CUSTOMER_TYPES.length * LOOKS_PER_TYPE;
/** Tenues d'employés : à part, pour pouvoir ajouter des clients sans décaler les sauvegardes. Une centaine par métier. */
export const STAFF_BASE = 1000;
export const STAFF_LOOKS = 8;

const pick = <T,>(list: readonly T[], n: number): T => list[((n % list.length) + list.length) % list.length];

/** Apparence n° `index` : toujours la même, sur tous les écrans. */
export function outfit(index: number): Outfit {
  if (index >= STAFF_BASE) return staffOutfit((index - STAFF_BASE) % 100, Math.floor((index - STAFF_BASE) / 100));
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

/** Tenue de travail : nœud papillon au magasin, casquette pour le vigile, béret pour l'étalagiste. */
const WORK: { color: string; gear: Character['gear'] }[] = [
  { color: '#1746a2', gear: { haut: 'haut-uni', bas: 'bas-jean', cou: 'cou-papillon', pieds: 'pieds-baskets' } },
  { color: '#23263a', gear: { haut: 'haut-uni', bas: 'bas-jean', cou: 'cou-cravate', pieds: 'pieds-bottes', tete: 'tete-casquette' } },
  { color: '#8d6ab8', gear: { haut: 'haut-mariniere', bas: 'bas-jean', cou: 'cou-echarpe', pieds: 'pieds-baskets', tete: 'tete-beret' } },
  // Le coursier du quartier.
  { color: '#2f7d5b', gear: { haut: 'haut-uni', bas: 'bas-short', dos: 'dos-sac', pieds: 'pieds-baskets', tete: 'tete-casquette' } },
];
function staffOutfit(n: number, job: number): Outfit {
  const hair = pick(['queue', 'court', 'boucles', 'carre', 'brosse', 'chignon', 'afro', 'raie'] as const, n);
  const feminine = ['chignon', 'queue', 'carre'].includes(hair);
  return {
    color: pick(WORK, job).color,
    character: {
      look: { ...DEFAULT_LOOK, face: 'dessin', hair, hairColor: pick(HAIR_COLORS, n * 3), skin: pick(SKINS, n * 3 + 1), vue: n % 3 === 1 ? 'rondes' : 'aucune', eyes: feminine ? 'cils' : 'rieurs', mouth: 'sourire' },
      gear: pick(WORK, job).gear,
    },
  };
}

/* ---- Répliques ---------------------------------------------------------- */

export const LINES = {
  hello: ['Bonjour !', 'Bonjour la compagnie !', 'Salut, ça va ou quoi ?', 'Bien le bonjour !', 'Bonjour, je fais mes commissions.', 'Ça sent le papier frais, ici !', 'Tiens, c’est joli, chez vous !', 'Bonjour, je ne fais que passer.', 'Salut patron, salut patronne !', 'Bonjour, vous êtes bien matinal !', 'Me revoilà !', 'On m’a dit du bien d’ici.'],
  helloNl: ['Goeiedag!', 'Goeiemorgen!', 'Dag! Alles goed?', 'Hallo, een krant alstublieft.', 'Hoi! Gezellig hier!', 'Dag mevrouw, dag meneer!'],
  helloDe: ['Guten Tag!', 'Guten Morgen!', 'Grüß Gott!', 'Hallo zusammen!', 'Schönen Tag!', 'Morgen! Die Zeitung, bitte.'],
  rain: ['Quelle drache !', 'Il pleut des cordes, dites !', 'J’ai les pieds trempés.', 'Un temps à rester chez soi.', 'Et dire qu’il annonçait du soleil !', 'Je m’abrite cinq minutes, ça va ?', 'Mon parapluie a rendu l’âme.'],
  hot: ['On cuit, là-dehors !', 'Il fait étouffant !', 'Vous n’avez pas l’airco ?', 'Je fonds, moi.', 'Quelque chose de frais, vite !'],
  cold: ['Il caille, nom di dju !', 'On se les gèle !', 'Brrr, fermez la porte !', 'Mes orteils ont démissionné.', 'Un café, et je revis.'],
  missing: ['Vous n’avez pas de « {p} » ?', 'Plus de « {p} » ? Dommage…', 'Pas de « {p} » ? Je reviendrai.', 'Où sont les « {p} » ?', 'Rayon vide : je voulais « {p} »…', '« {p} », c’est fini ? Quel dommage.'],
  pricey: ['{x} pour ça ? Non peut-être !', '{x} ? C’est un peu fort de café !', 'À ce prix-là, je le laisse.', '{x}… Vous rigolez ?', '{x} ! Et il chante, à ce prix-là ?', 'Ouille, {x}. Je repose ça doucement.'],
  bargain: ['À ce prix-là, j’en prends !', 'Oh, c’est une affaire !', 'Même ma sœur n’y croira pas.', 'Allez, à ce tarif, pourquoi se priver ?'],
  waiting: ['Ça avance, oui ?', 'J’ai pas toute la journée, moi.', 'Y a quelqu’un ?', 'On prend racine, ici.', 'J’ai le temps de tricoter un pull.', 'Hého, la caisse ?', 'Mon parking est payant, hein.'],
  leaving: ['Tant pis, je m’en vais !', 'Je vais ailleurs, hein !', 'Pfff, quel brol !', 'J’abandonne. Bonsoir !', 'Trop long, je file.'],
  thanks: ['Merci, à tantôt !', 'Bonne journée, hein !', 'Merci, à la prochaine !', 'Allez, salut !', 'Merci bien !', 'Vous êtes un chou, merci !', 'À demain, même heure !', 'Et bon courage, hein !', 'Merci, et bonjour chez vous !'],
  reading: ['Je regarde juste…', 'Hé hé, elle est bonne, celle-là.', 'Tiens, tiens…', 'Chuuut, je lis.', 'Encore une page et je m’en vais.', 'Oh, la fin est triste…'],
  shooBuy: ['Ça va, ça va, je le prends !', 'D’accord, je l’achète…', 'Bon, puisque je l’ai presque fini…'],
  shooLeave: ['Oh, ça va, je m’en vais !', 'On peut même plus lire tranquille !', 'Gardez-le, je connais la fin !'],
  caught: ['Oups… je l’avais oublié dans ma poche !', 'Heu… c’est pas ce que vous croyez !', 'Aïe, pris la main dans le sac !', 'C’était… un test ! Bravo !', 'Je le rapportais, justement.'],
  ask: ['Et un « {p} », s’il vous plaît.', 'Je vous prends aussi un « {p} ».', 'Mettez-moi un « {p} » avec ça.'],
  askParcel: ['Je viens chercher le colis n° {n}.', 'Vous avez mon colis ? Le {n}.', 'Un colis pour moi, numéro {n}.'],
  refusedMinor: ['Mais j’ai presque dix-huit ans !', 'Pfff… c’est pour mon père, hein.', 'Oh, allez quoi…'],
  refusedAdult: ['Mais enfin, j’ai {a} ans !', 'Vous me faites marcher ? J’ai {a} ans !'],
  card: ['Par bancontact, s’il vous plaît.', 'Je paie par carte.', 'Ça marche sans contact ?', 'Avec ma montre, c’est possible ?', 'Bancontact, comme d’habitude.'],
  cash: ['Voilà, en liquide.', 'Je vous donne {x}.', 'J’ai que ça comme billet : {x}.', 'Je casse ma tirelire : {x}.', 'Tenez, {x}.'],
  short: ['Dites, il manque {x} !', 'Heu… il me faut encore {x}.'],
  noParcel: ['Pas de colis ? Ça alors…', 'Mais le suivi dit qu’il est chez vous !'],
  noStock: ['Plus un seul ? Tant pis.', 'Dommage, ce sera pour demain.'],
  tip: ['Gardez la monnaie !', 'Le reste, c’est pour vous.', 'Tenez, pour un café.', 'Allez, sans chichi, gardez !'],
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
  dinant: ['Vous avez entendu le saxo ?', 'Ma couque m’a cassé une dent !', 'La Meuse est haute, hein.'],
  spa: ['Je sors des thermes, tout mou.', 'Ici, même l’eau est célèbre.', 'J’ai tout perdu au casino, sauf ça.'],
  binche: ['Vivement le Mardi gras !', 'Attention, j’ai des oranges !', 'Le tambour, je l’ai dans le sang.'],
  gand: ['On parle français, ici ? Chouette !', 'Vous connaissez les Gentse Feesten ?', 'J’ai garé mon vélo avec mille autres.'],
};

/** Petites phrases propres à certains clients. */
export const TYPE_LINES: Partial<Record<CustomerType, string[]>> = {
  ouvrier: ['Pause de dix minutes, pas une de plus.', 'On refait la rue, désolé pour le bruit.', 'Un café, et je retourne au marteau-piqueur.'],
  cycliste: ['Je laisse le vélo devant, ça va ?', 'Plus que quarante bornes !', 'J’ai pris la drache dans le mur de Huy.'],
  collectionneur: ['Vous avez reçu les nouveautés ?', 'Il m’en manque un seul, un !', 'Je le veux sans pli, hein.'],
  ecolier: ['M’dame, m’sieur, c’est combien les chiques ?', 'J’ai reçu mon argent de poche !', 'On a congé, trop bien !'],
  senior: ['De mon temps, le journal coûtait cinq francs.', 'Je prends mon temps, hein.', 'Vous avez une chaise ?'],
  etudiant: ['J’ai examen dans une heure.', 'Le syllabus coûtait trop cher, alors me voilà.'],
  navetteur: ['Mon train part dans six minutes !', 'Encore un retard, j’ai tout mon temps.'],
  touriste: ['C’est ici, le petit garçon qui fait pipi ?', 'On est venus pour le chocolat.', 'Photo ! Photo !'],
  parent: ['On ne touche à rien, j’ai dit !', 'Les enfants, un seul bonbon.', 'Vite, l’école sonne.'],
};

/** Avis laissés en ligne, selon ce qui s'est passé. */
export const REVIEWS = {
  great: [
    'Accueil au top, tout y est. Je recommande !', 'Ma librairie préférée, et de loin.', 'Rapide, souriant, propre. Oufti !', 'On y entre pour un journal, on ressort avec trois trucs.',
    'Ils connaissent mon prénom et mon journal.', 'J’ai déménagé, je reviens quand même ici.', 'Même quand il drache, il fait beau dans ce magasin.', 'Ma fille ne veut plus acheter ses bonbons ailleurs.',
    'Le genre d’adresse qu’on garde pour soi. Oups.', 'Cinq étoiles, et j’en mettrais une sixième pour le sourire.',
  ],
  good: ['Bon petit magasin de quartier.', 'Rien à redire, je reviendrai.', 'Sympa et pas trop cher.', 'On trouve ce qu’on cherche, c’est déjà beaucoup.', 'Correct, et toujours un mot gentil.', 'Ça sent bon le papier.', 'J’y passe tous les matins.'],
  missing: ['Plus de “{p}”… Il faut réapprovisionner !', 'Je cherchais “{p}”, rien du tout.', 'Le rayon de “{p}” est vide comme mon frigo.', '“{p}” ? “Demain”, m’a-t-on dit. Comme hier.'],
  pricey: ['“{p}” beaucoup trop cher.', 'Les prix piquent, surtout “{p}”.', 'J’ai reposé “{p}” en voyant l’étiquette.', 'Pour ce prix-là, “{p}” devrait faire le café.'],
  slow: ['Une attente interminable à la caisse.', 'J’ai eu le temps de lire le journal en entier dans la file.', 'J’ai fêté mon anniversaire dans la file.', 'Ouvrez une deuxième caisse, par pitié !'],
  left: ['Personne à la caisse, j’ai tout reposé et salut.', 'Trop de monde, pas assez de bras.', 'J’ai attendu, attendu… puis je suis parti.'],
  change: ['Attention à votre monnaie, il manquait des sous !', 'Le rendu de monnaie, c’est pas leur fort.', 'Recomptez toujours vos pièces ici.'],
} satisfies Record<string, string[]>;
export type ReviewKey = keyof typeof REVIEWS;
/** Une plainte ne finit jamais à cinq étoiles, même signée par un client de bonne humeur. */
export const REVIEW_STARS: Partial<Record<ReviewKey, number>> = { missing: 3, pricey: 3, slow: 2, change: 2, left: 2 };
