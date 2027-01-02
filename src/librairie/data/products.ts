/** Catalogue de la librairie. Les marques sont inventées ; les prix sont en centimes. */

/** Où le produit se range. */
export type Store = 'presse' | 'sec' | 'froid' | 'cartes' | 'livres' | 'comptoir' | 'chaud' | 'gel' | 'frais' | 'fleurs';

export type Shape =
  | 'journal' | 'magazine' | 'album' | 'livre' | 'carte' | 'sachet' | 'tablette' | 'boite' | 'canette' | 'bouteille' | 'brique'
  | 'cahier' | 'latte' | 'blister' | 'mallette' | 'paquet' | 'ticket' | 'parapluie' | 'peluche' | 'mug' | 'globe' | 'drapeau'
  | 'gobelet' | 'cornet' | 'pain' | 'bouquet' | 'jeu' | 'pochette';

/** Largeur, hauteur et épaisseur en mètres. */
export const SHAPES: Record<Shape, [w: number, h: number, d: number]> = {
  journal: [0.29, 0.38, 0.014],
  magazine: [0.215, 0.28, 0.008],
  album: [0.225, 0.3, 0.014],
  livre: [0.125, 0.19, 0.024],
  carte: [0.12, 0.165, 0.004],
  sachet: [0.15, 0.19, 0.055],
  tablette: [0.085, 0.175, 0.016],
  boite: [0.15, 0.13, 0.1],
  canette: [0.07, 0.125, 0.07],
  bouteille: [0.075, 0.235, 0.075],
  brique: [0.07, 0.15, 0.05],
  cahier: [0.19, 0.25, 0.014],
  latte: [0.045, 0.31, 0.006],
  blister: [0.1, 0.18, 0.022],
  mallette: [0.3, 0.3, 0.13],
  paquet: [0.06, 0.09, 0.025],
  ticket: [0.1, 0.13, 0.003],
  parapluie: [0.085, 0.33, 0.085],
  peluche: [0.16, 0.2, 0.14],
  mug: [0.1, 0.1, 0.085],
  globe: [0.1, 0.125, 0.1],
  drapeau: [0.15, 0.24, 0.012],
  gobelet: [0.085, 0.12, 0.085],
  cornet: [0.075, 0.19, 0.075],
  pain: [0.17, 0.085, 0.1],
  bouquet: [0.17, 0.36, 0.17],
  jeu: [0.26, 0.26, 0.065],
  pochette: [0.075, 0.125, 0.008],
};

export type LicenceId =
  | 'quotidiens' | 'bonbons' | 'cartes' | 'magazines' | 'boissons' | 'papeterie' | 'loterie' | 'depannage' | 'colis' | 'monde' | 'bd' | 'tabac'
  | 'jouets' | 'chocolaterie' | 'romans' | 'souvenirs' | 'cafe' | 'timbres' | 'collection' | 'pains' | 'glaces' | 'jeux' | 'fleurs' | 'loisirs' | 'hightech';

/** Ce qui fait varier la demande : météo, saison, fêtes, public. */
export type Tag =
  | 'matin' | 'chaud' | 'froid' | 'pluie' | 'ecole' | 'enfant' | 'touriste' | 'cadeau' | 'foot' | 'nicolas' | 'noel' | 'valentin' | 'paques'
  | 'communion' | 'fete' | 'national' | 'neerlandais' | 'allemand' | 'expat' | 'jardin' | 'royal' | 'tele' | 'peres';

export interface Product {
  id: string;
  name: string;
  licence: LicenceId;
  /** Prix d'achat et prix conseillé. */
  cost: number;
  price: number;
  /** Unités par carton (ou par paquet de journaux). */
  box: number;
  store: Store;
  shape: Shape;
  /** Fond, encre et dessin de l'emballage. */
  art: [bg: string, ink: string, icon: string];
  /** 1 = demande normale. */
  pop: number;
  tags: Tag[];
  /** Prix imposé par l'éditeur, la loterie ou l'État. */
  fixed: boolean;
  /** Livré chaque matin : les journaux invendus sont repris le soir, le frais est perdu. */
  daily: boolean;
  /** Interdit aux moins de 18 ans. */
  adult: boolean;
  /** Vendu seulement à cette période : [mois-jour de début, mois-jour de fin]. */
  season?: [string, string];
}

type Row = [id: string, name: string, cost: number, price: number, box: number, shape: Shape, bg: string, ink: string, icon: string, pop?: number, tags?: Tag[], season?: [string, string]];

const rows = (licence: LicenceId, store: Store, list: Row[], flags: Partial<Pick<Product, 'fixed' | 'daily' | 'adult'>> = {}): Product[] =>
  list.map(([id, name, cost, price, box, shape, bg, ink, icon, pop = 1, tags = [], season]) => ({
    id, name, licence, store, cost, price, box, shape, art: [bg, ink, icon], pop, tags, fixed: false, daily: false, adult: false, ...flags, ...(season ? { season } : {}),
  }));

export const PRODUCTS: Product[] = [
  ...rows('quotidiens', 'presse', [
    ['soiree', 'La Soirée', 160, 230, 10, 'journal', '#f7f4ea', '#17202e', '📰', 1.5, ['matin']],
    ['minute', 'La Dernière Minute', 130, 190, 10, 'journal', '#fdf3d0', '#c8102e', '📰', 1.6, ['matin', 'foot']],
    ['belette', 'La Libre Belette', 160, 230, 10, 'journal', '#f4f6f7', '#1d4f91', '📰', 1.1, ['matin']],
    ['avenue', 'L’Avenue', 145, 210, 10, 'journal', '#f2f7ee', '#2c6e49', '📰', 1.3, ['matin']],
  ], { fixed: true, daily: true }),

  ...rows('bonbons', 'sec', [
    ['cuberdon', 'Cuberdons', 150, 320, 12, 'sachet', '#6d2a72', '#ffe3f1', '🟣', 1.4, ['enfant', 'touriste']],
    ['babelutte', 'Babeluttes', 130, 280, 12, 'sachet', '#e0a23a', '#4a2608', '🍬', 1, ['touriste']],
    ['lacet', 'Lacets acides', 90, 210, 16, 'sachet', '#e5383b', '#fff6d6', '🍓', 1.4, ['enfant']],
    ['chique', 'Chiques à la menthe', 70, 180, 20, 'blister', '#1f9e89', '#f4fffb', '🌿', 1.3],
    ['sucette', 'Sucettes', 60, 150, 20, 'blister', '#ff8fab', '#7a0f33', '🍭', 1.2, ['enfant']],
    ['speculoos', 'Spéculoos', 140, 290, 12, 'boite', '#b5651d', '#fff3df', '🍪', 1.1, ['touriste', 'nicolas']],
    ['chips', 'Chips aux pickles', 110, 230, 12, 'sachet', '#f4c20d', '#1f4d2b', '🥔', 1.3, ['foot']],
    ['gaufre', 'Gaufre de Liège', 95, 220, 16, 'tablette', '#c98a3b', '#fff8e6', '🧇', 1.4, ['froid', 'touriste']],
  ]),

  ...rows('cartes', 'cartes', [
    ['vue', 'Carte-vue', 35, 120, 24, 'carte', '#4aa3df', '#ffffff', '🏰', 1.1, ['touriste']],
    ['anniversaire', 'Carte d’anniversaire', 110, 320, 12, 'carte', '#ffb703', '#7b2d00', '🎂', 1.2, ['cadeau']],
    ['felicitations', 'Carte de félicitations', 110, 320, 12, 'carte', '#8ecae6', '#023047', '🎉', 0.8, ['cadeau', 'communion']],
    ['condoleances', 'Sincères condoléances', 110, 320, 12, 'carte', '#e6e2da', '#4a4a4a', '🕊️', 0.5],
    ['valentin', 'Carte Saint-Valentin', 120, 350, 12, 'carte', '#e63946', '#fff0f3', '💘', 1, ['valentin'], ['01-25', '02-14']],
    ['voeux', 'Carte de vœux', 110, 320, 12, 'carte', '#1b5e3b', '#fff3c9', '🎄', 1.2, ['noel'], ['12-01', '01-12']],
  ]),

  ...rows('magazines', 'presse', [
    ['canape', 'Ciné Canapé', 190, 310, 8, 'magazine', '#e4002b', '#ffffff', '📺', 1.6, ['tele']],
    ['aujourdhier', 'Femmes d’Aujourd’hier', 240, 390, 8, 'magazine', '#f7b2c4', '#8a1c4a', '💐', 1.1],
    ['moustiquaire', 'Moustiquaire', 230, 370, 8, 'magazine', '#ffd60a', '#16161a', '🦟', 1, ['tele']],
    ['tribune', 'Tribune Foot', 270, 440, 8, 'magazine', '#0b6e4f', '#ffffff', '⚽', 1.1, ['foot']],
    ['tartine', 'Auto Tartine', 290, 470, 8, 'magazine', '#22333b', '#ffbe0b', '🏎️', 0.8],
    ['chicons', 'Chicons & Jardins', 280, 450, 8, 'magazine', '#7cb518', '#173b0b', '🥬', 0.8, ['jardin']],
    ['mots', 'Mots fléchés Force Frite', 180, 340, 8, 'magazine', '#3a86ff', '#fffbe6', '✏️', 1.2],
    ['potins', 'Potins Royaux', 250, 420, 8, 'magazine', '#7209b7', '#ffe9a8', '👑', 1, ['royal']],
    ['zouzou', 'Zouzou Magazine', 260, 450, 8, 'magazine', '#00b4d8', '#ffef5c', '🐵', 1, ['enfant']],
    ['drachescience', 'Science & Drache', 300, 520, 8, 'magazine', '#0d3b66', '#c6f1ff', '🔭', 0.6],
  ], { fixed: true }),

  ...rows('boissons', 'froid', [
    ['cola', 'Cola Manneken', 65, 180, 24, 'canette', '#c1121f', '#ffffff', '🥤', 1.5, ['chaud']],
    ['grenadine', 'Limonade grenadine', 70, 190, 24, 'canette', '#ff4d6d', '#fff6f0', '🍒', 1, ['chaud', 'enfant']],
    ['eau', 'Eau de l’Ardenne', 40, 150, 12, 'bouteille', '#8fd3f4', '#0b4f6c', '💧', 1.3, ['chaud']],
    ['petillante', 'Eau qui pique', 45, 160, 12, 'bouteille', '#2a9d8f', '#ffffff', '🫧', 0.9, ['chaud']],
    ['theglace', 'Thé glacé pêche', 80, 200, 12, 'bouteille', '#f4a261', '#5b2a0a', '🍑', 1.1, ['chaud']],
    ['laitchoco', 'Lait choco', 75, 190, 12, 'bouteille', '#6f4518', '#ffe8c7', '🍫', 1.2, ['enfant']],
    ['orange', 'Jus d’orange', 80, 210, 16, 'brique', '#fb8500', '#fff8e0', '🍊', 0.9, ['matin']],
    ['zinneke', 'Turbo Zinneke', 95, 260, 24, 'canette', '#14213d', '#9ef01a', '⚡', 1.1],
  ]),

  ...rows('papeterie', 'sec', [
    ['bics', 'Bics bleus (×4)', 120, 290, 12, 'blister', '#1d3557', '#ffffff', '🖊️', 1.3, ['ecole']],
    ['latte', 'Latte 30 cm', 60, 180, 20, 'latte', '#ffe066', '#3d2c00', '📏', 0.9, ['ecole']],
    ['farde', 'Farde à rabats', 110, 270, 12, 'cahier', '#ef476f', '#ffffff', '📁', 1.1, ['ecole']],
    ['cahier', 'Cahier ligné', 90, 230, 16, 'cahier', '#118ab2', '#ffffff', '📓', 1.3, ['ecole']],
    ['crayons', 'Crayons de couleur', 210, 480, 10, 'boite', '#ffd166', '#b5179e', '🖍️', 1, ['ecole', 'enfant']],
    ['plumier', 'Plumier', 350, 790, 8, 'boite', '#06d6a0', '#073b4c', '✏️', 0.7, ['ecole']],
    ['collant', 'Papier collant', 90, 220, 16, 'blister', '#e9ecef', '#d00000', '🩹', 0.9],
    ['colle', 'Bâton de colle', 80, 210, 16, 'blister', '#ffb703', '#023047', '🧴', 0.9, ['ecole']],
    ['enveloppes', 'Enveloppes (×25)', 130, 310, 10, 'boite', '#f1ede4', '#1d3557', '✉️', 0.9],
    ['agenda', 'Agenda scolaire', 420, 990, 8, 'livre', '#3a0ca3', '#f8f7ff', '📆', 0.7, ['ecole']],
    ['mallette', 'Mallette', 1400, 2990, 4, 'mallette', '#d62828', '#ffffff', '🎒', 0.35, ['ecole']],
  ]),

  ...rows('loterie', 'comptoir', [
    ['cashcuberdon', 'Cash Cuberdon', 84, 100, 50, 'ticket', '#9d4edd', '#fff3b0', '💜', 1.4],
    ['grattefrite', 'Gratte & Frite', 250, 300, 40, 'ticket', '#ffb703', '#9d0208', '🍟', 1.2],
    ['winfrites', 'Win for Frites', 415, 500, 30, 'ticket', '#d00000', '#ffe8a3', '🏆', 1],
  ], { fixed: true, adult: true }),

  ...rows('depannage', 'sec', [
    ['parapluie', 'Parapluie de secours', 480, 1190, 8, 'parapluie', '#22577a', '#ffffff', '☂️', 0.5, ['pluie']],
    ['piles', 'Piles AA (×4)', 260, 590, 12, 'blister', '#2b2d42', '#ffd60a', '🔋', 1, ['noel']],
    ['mouchoirs', 'Mouchoirs', 60, 170, 20, 'boite', '#bde0fe', '#1d3557', '🤧', 1.1, ['froid', 'pluie']],
    ['briquet', 'Briquet', 70, 200, 25, 'blister', '#f94144', '#ffffff', '🔥', 0.9],
    ['cable', 'Câble de GSM', 390, 990, 8, 'blister', '#f8f9fa', '#0077b6', '🔌', 0.8, ['touriste']],
  ]),

  ...rows('monde', 'presse', [
    ['sous', 'L’Écho des Sous', 230, 340, 10, 'journal', '#f9dcc4', '#3d1f0f', '📈', 1, ['matin']],
    ['nieuwtje', 'Het Laatste Nieuwtje', 150, 220, 10, 'journal', '#e9f2ff', '#003f88', '📰', 1, ['matin', 'neerlandais']],
    ['grenzblatt', 'Das Grenzblatt', 160, 240, 10, 'journal', '#f6f6f6', '#212529', '📰', 0.6, ['matin', 'allemand']],
    ['drizzle', 'The Brussels Drizzle', 240, 360, 10, 'journal', '#eef1f5', '#5a189a', '☔', 0.7, ['matin', 'expat', 'touriste']],
  ], { fixed: true, daily: true }),

  ...rows('bd', 'livres', [
    ['drache', 'Capitaine Drache', 780, 1295, 6, 'album', '#1e6091', '#ffd60a', '⛵', 1.3, ['cadeau', 'touriste']],
    ['pistolet', 'Mamie Pistolet', 780, 1295, 6, 'album', '#f28482', '#3d0c11', '👵', 1.1, ['cadeau']],
    ['zinnekes', 'Les Zinnekes', 720, 1195, 6, 'album', '#84a98c', '#1b2f26', '🐕', 1.1, ['enfant', 'cadeau']],
    ['boulet', 'Baron Boulet', 780, 1295, 6, 'album', '#bc6c25', '#fff1d0', '🧆', 0.9, ['cadeau']],
    ['kenji', 'Kenji Manneken', 430, 790, 10, 'livre', '#14080e', '#ff4d6d', '🥷', 1.4, ['enfant']],
    ['mochi', 'Mochi & Spéculoos', 430, 790, 10, 'livre', '#ffc8dd', '#5a189a', '🍡', 1.2, ['enfant']],
  ]),

  ...rows('tabac', 'comptoir', [
    ['cigarettes', 'Cigarettes (paquet neutre)', 1030, 1160, 10, 'paquet', '#4a412a', '#d8d2c0', '🚭', 1.2],
    ['rouler', 'Tabac à rouler', 1640, 1830, 8, 'paquet', '#4a412a', '#d8d2c0', '🚭', 0.7],
  ], { fixed: true, adult: true }),

  ...rows('jouets', 'sec', [
    ['autocollants', 'Autocollants de foot', 55, 130, 40, 'ticket', '#c8102e', '#ffe14d', '⚽', 1.7, ['enfant', 'foot']],
    ['monstro', 'Cartes Monstroball', 290, 590, 24, 'paquet', '#3a0ca3', '#ffd60a', '🐲', 1.7, ['enfant']],
    ['doudou', 'Peluche zinneke', 620, 1490, 6, 'peluche', '#c49a6c', '#3b2414', '🐶', 0.7, ['enfant', 'cadeau', 'nicolas']],
    ['voiture', 'Petite voiture', 190, 450, 12, 'boite', '#0077b6', '#ffea00', '🚗', 1, ['enfant', 'nicolas']],
    ['bulles', 'Bulles de savon', 90, 250, 16, 'bouteille', '#b5e48c', '#184e77', '🫧', 0.9, ['enfant', 'chaud']],
    ['puzzle', 'Puzzle Grand-Place', 690, 1590, 6, 'boite', '#e9c46a', '#264653', '🧩', 0.6, ['cadeau', 'noel', 'touriste']],
  ]),

  ...rows('chocolaterie', 'sec', [
    ['baton', 'Bâton de chocolat', 85, 210, 20, 'tablette', '#3e1f0d', '#f6c453', '🍫', 1.5],
    ['ballotin', 'Ballotin de pralines', 720, 1590, 6, 'boite', '#5b2333', '#f7d9a5', '🎀', 0.9, ['cadeau', 'touriste', 'valentin', 'noel']],
    ['melocake', 'Mélo-cakes', 170, 380, 12, 'boite', '#fefae0', '#6f1d1b', '🍫', 1.1, ['enfant']],
    ['stnicolas', 'Saint-Nicolas en chocolat', 190, 450, 12, 'sachet', '#b3001b', '#ffe8a3', '🎅', 2, ['nicolas', 'enfant'], ['11-15', '12-07']],
    ['nicnac', 'Nic-nacs', 130, 300, 12, 'sachet', '#ffafcc', '#3a0ca3', '🔤', 1.4, ['nicolas', 'enfant'], ['11-15', '12-07']],
    ['oeufs', 'Œufs de Pâques', 240, 540, 12, 'sachet', '#cdb4db', '#3a0ca3', '🥚', 2, ['paques', 'enfant'], ['03-10', '04-26']],
  ]),

  ...rows('romans', 'livres', [
    ['meurtre', 'Meurtre au fritkot', 520, 895, 8, 'livre', '#212529', '#ffba08', '🔪', 1.3],
    ['commissaire', 'Le commissaire Vandam', 490, 850, 8, 'livre', '#6c584c', '#f0ead2', '🕵️', 1.1],
    ['canal', 'Le canal des soupirs', 490, 850, 8, 'livre', '#f4acb7', '#5b0e2d', '💌', 1, ['valentin']],
    ['bobonne', 'La cuisine de Bobonne', 1250, 2250, 5, 'album', '#fefae0', '#bc3908', '🥘', 0.7, ['cadeau', 'noel']],
    ['expliquee', 'La Belgique expliquée aux Belges', 890, 1595, 6, 'livre', '#111111', '#fdda24', '🇧🇪', 0.9, ['touriste', 'expat', 'cadeau']],
    ['jardinage', 'Mon potager sous la drache', 980, 1795, 6, 'album', '#606c38', '#fefae0', '🌧️', 0.6, ['jardin', 'cadeau']],
  ]),

  ...rows('souvenirs', 'sec', [
    ['magnet', 'Magnet fritkot', 130, 450, 20, 'blister', '#ffd166', '#9d0208', '🧲', 1.3, ['touriste']],
    ['mug', 'Mug « Une fois »', 310, 990, 8, 'mug', '#ffffff', '#111111', '☕', 0.9, ['touriste', 'cadeau']],
    ['globe', 'Boule à neige', 340, 1090, 8, 'globe', '#a2d2ff', '#14213d', '❄️', 0.8, ['touriste', 'noel']],
    ['drapeau', 'Petit drapeau belge', 90, 350, 16, 'drapeau', '#111111', '#fdda24', '🇧🇪', 0.9, ['touriste', 'national', 'foot']],
  ]),

  ...rows('cafe', 'chaud', [
    ['cafe', 'Café', 55, 180, 20, 'gobelet', '#6b3f22', '#fff3df', '☕', 1.6, ['froid', 'matin', 'pluie']],
    ['cappuccino', 'Cappuccino', 80, 260, 16, 'gobelet', '#c98f5e', '#3c1f0e', '☕', 1.1, ['froid', 'matin']],
    ['chocochaud', 'Chocolat chaud', 85, 260, 16, 'gobelet', '#7a2f2a', '#ffe9d6', '🍫', 1.1, ['froid', 'enfant', 'noel']],
    ['thementhe', 'Thé à la menthe', 60, 200, 16, 'gobelet', '#3f8f5f', '#f2ffe9', '🍵', 0.9, ['froid', 'pluie']],
    ['soupe', 'Soupe de Bobonne', 110, 290, 12, 'gobelet', '#e07a2f', '#fff6e0', '🍲', 0.8, ['froid', 'pluie']],
  ]),

  ...rows('timbres', 'comptoir', [
    ['timbre', 'Carnet de dix timbres', 1210, 1380, 10, 'ticket', '#d8392b', '#fffaf0', '✉️', 1.3, ['royal', 'noel']],
    ['timbremonde', 'Timbres pour le monde', 1390, 1590, 8, 'ticket', '#2a7fb8', '#fffaf0', '🌐', 0.8, ['touriste', 'expat']],
    ['recharge', 'Recharge de téléphone', 1380, 1500, 10, 'ticket', '#7b2fd0', '#f7efff', '📱', 1.2, ['expat', 'touriste']],
    ['bus', 'Carte de dix trajets', 1480, 1650, 10, 'ticket', '#ffcf33', '#23263a', '🚌', 1.1, ['matin', 'ecole']],
  ], { fixed: true }),

  ...rows('collection', 'sec', [
    ['dragons', 'Dragons du Terril', 260, 450, 24, 'pochette', '#3c1a5b', '#ffcf33', '🐉', 1.5, ['enfant']],
    ['diablotins', 'Diablotins 11 Étoiles', 110, 200, 30, 'pochette', '#c8102e', '#ffe27a', '⚽', 1.4, ['foot', 'enfant']],
    ['sorciers', 'Sorciers de Gistoux', 280, 490, 24, 'pochette', '#14506b', '#d7fbff', '🧙', 1.1, ['enfant']],
    ['zinnemon', 'Zinnemon', 300, 520, 24, 'pochette', '#f29f05', '#3b1f00', '🐶', 1.6, ['enfant']],
    ['classeur', 'Classeur de cartes', 480, 990, 6, 'cahier', '#23263a', '#ffcf33', '🗂️', 0.7, ['cadeau']],
    ['coffretdragons', 'Coffret Dragons du Terril', 1450, 2490, 4, 'jeu', '#3c1a5b', '#ffcf33', '🐲', 0.6, ['cadeau', 'noel', 'nicolas']],
  ]),

  ...rows('pains', 'frais', [
    ['pistoletfromage', 'Pistolet au fromage', 110, 290, 8, 'pain', '#e9b665', '#5b3410', '🧀', 1.3, ['matin']],
    ['pistoletamericain', 'Pistolet américain', 140, 350, 8, 'pain', '#dca257', '#8c1f14', '🥩', 1.3],
    ['couque', 'Couque au chocolat', 70, 190, 12, 'pain', '#b5723a', '#3c1f0e', '🥐', 1.5, ['matin', 'enfant']],
    ['cramique', 'Cramique', 190, 420, 6, 'pain', '#d99a4e', '#4a2608', '🍞', 0.8, ['matin', 'nicolas']],
    ['tartariz', 'Tarte au riz', 130, 320, 8, 'pain', '#f2d489', '#7b4a12', '🥧', 0.9],
    ['cougnou', 'Cougnou', 210, 480, 8, 'pain', '#cf8d45', '#fff3df', '👶', 1.6, ['noel'], ['12-10', '01-06']],
  ], { daily: true }),

  ...rows('glaces', 'gel', [
    ['cornet', 'Cornet vanille', 90, 250, 16, 'cornet', '#f6e6bd', '#8a5a33', '🍦', 1.4, ['chaud', 'enfant']],
    ['fusee', 'Fusée aux fruits', 50, 160, 24, 'cornet', '#e5383b', '#ffcf33', '🚀', 1.3, ['chaud', 'enfant']],
    ['brasilienne', 'Coupe brésilienne', 130, 340, 12, 'gobelet', '#f1d6ab', '#7a3e13', '🍨', 1.1, ['chaud']],
    ['speculooglace', 'Glace au spéculoos', 140, 360, 12, 'gobelet', '#b5651d', '#fff3df', '🍪', 1.1, ['chaud', 'touriste']],
    ['pralinette', 'Bâtonnet praliné', 120, 300, 16, 'tablette', '#4b2a16', '#f2cf8d', '🍫', 1.2, ['chaud']],
  ]),

  ...rows('jeux', 'sec', [
    ['drachopoly', 'Drachopoly', 1900, 3490, 4, 'jeu', '#1746a2', '#ffcf33', '🎲', 1, ['cadeau', 'noel', 'nicolas', 'pluie']],
    ['jeudeloie', 'Le Jeu de l’Oie de Visé', 1100, 1990, 5, 'jeu', '#2f7d5b', '#fff4d2', '🪿', 0.9, ['cadeau', 'enfant', 'noel']],
    ['compromis', 'Compromis à la belge', 1600, 2990, 4, 'jeu', '#d8392b', '#ffe27a', '🤝', 0.9, ['cadeau', 'noel']],
    ['cartesjeu', 'Jeu de 52 cartes', 220, 490, 12, 'paquet', '#c8102e', '#fffaf0', '🃏', 1.1, ['pluie']],
    ['memofrites', 'Mémo des frites', 750, 1450, 6, 'boite', '#ffcf33', '#8c1f14', '🍟', 0.9, ['cadeau', 'enfant', 'nicolas']],
    ['puzzlegrandplace', 'Puzzle Grand-Place', 1150, 2190, 5, 'jeu', '#8d6ab8', '#fff4d2', '🧩', 0.8, ['cadeau', 'pluie', 'touriste']],
  ]),

  ...rows('fleurs', 'fleurs', [
    ['roses', 'Bouquet de roses', 750, 1590, 6, 'bouquet', '#e63946', '#fff0f3', '🌹', 1.1, ['valentin', 'cadeau']],
    ['tulipes', 'Tulipes', 420, 950, 8, 'bouquet', '#ffb703', '#7b2d00', '🌷', 1.1, ['cadeau', 'paques']],
    ['tournesols', 'Tournesols', 480, 1090, 6, 'bouquet', '#f4c20d', '#4a2608', '🌻', 1, ['cadeau', 'jardin']],
    ['orchidee', 'Orchidée en pot', 900, 1890, 4, 'bouquet', '#c77dff', '#fff4ff', '🪻', 0.7, ['cadeau']],
    ['muguet', 'Brin de muguet', 110, 350, 20, 'bouquet', '#f1fff0', '#2f7d5b', '🤍', 2.4, ['cadeau'], ['04-26', '05-03']],
    ['chrysantheme', 'Chrysanthèmes', 620, 1290, 6, 'bouquet', '#e9c46a', '#5f3b20', '🌼', 2, ['jardin'], ['10-22', '11-04']],
  ]),

  ...rows('loisirs', 'sec', [
    ['peinture', 'Coffret de gouache', 620, 1290, 6, 'boite', '#3a86ff', '#ffffff', '🎨', 1, ['enfant', 'cadeau', 'ecole']],
    ['carnetcroquis', 'Carnet de croquis', 390, 850, 8, 'cahier', '#f4e8d0', '#23263a', '✍️', 1, ['cadeau', 'ecole']],
    ['laine', 'Pelotes de laine', 330, 690, 10, 'sachet', '#ef8fb1', '#5f0f40', '🧶', 1, ['froid', 'cadeau']],
    ['perles', 'Perles à repasser', 410, 890, 8, 'sachet', '#06d6a0', '#073b4c', '📿', 1, ['enfant', 'cadeau', 'nicolas', 'pluie']],
    ['argile', 'Pâte à modeler', 260, 590, 10, 'boite', '#ff7b00', '#fff4d2', '🏺', 1.1, ['enfant', 'nicolas', 'pluie']],
    ['maquette', 'Maquette de l’Atome', 1250, 2390, 4, 'jeu', '#c9d1d9', '#1746a2', '⚛️', 0.8, ['cadeau', 'touriste', 'noel', 'peres']],
  ]),

  ...rows('hightech', 'sec', [
    ['ecouteurs', 'Écouteurs', 850, 1690, 6, 'blister', '#23263a', '#7fe7ff', '🎧', 1.1, ['cadeau']],
    ['batterie', 'Batterie de secours', 1050, 1990, 6, 'blister', '#2f7d5b', '#eafff3', '🔋', 1.2, ['touriste', 'matin']],
    ['clefusb', 'Clé USB', 520, 1090, 8, 'blister', '#1746a2', '#ffffff', '💾', 1, ['ecole']],
    ['coque', 'Coque « Brol »', 380, 990, 10, 'blister', '#d8392b', '#fff4d2', '📱', 1],
    ['enceinte', 'Petite enceinte', 1900, 3490, 4, 'boite', '#8d6ab8', '#fdf1ff', '🔊', 0.7, ['cadeau', 'noel', 'fete', 'peres']],
    ['reveil', 'Réveil grognon', 900, 1790, 5, 'boite', '#ffcf33', '#23263a', '⏰', 0.8, ['cadeau', 'ecole']],
  ]),
];

const byId = new Map(PRODUCTS.map((p) => [p.id, p]));
export const product = (id: string): Product => {
  const p = byId.get(id);
  if (!p) throw new Error(`Produit inconnu : ${id}`);
  return p;
};
export const findProduct = (id: string | null | undefined) => (id ? byId.get(id) : undefined);

export interface Licence {
  id: LicenceId;
  name: string;
  icon: string;
  level: number;
  /** Prix d'achat de la licence. */
  price: number;
  desc: string;
  /** Meuble à prévoir, rappelé au joueur. */
  needs?: string;
}

/** Dans l'ordre de déblocage. */
export const LICENCES: Licence[] = [
  { id: 'quotidiens', name: 'Presse quotidienne', icon: '📰', level: 1, price: 0, desc: 'Les journaux du matin. Invendus repris chaque soir.' },
  { id: 'bonbons', name: 'Bonbons et biscuits', icon: '🍬', level: 1, price: 0, desc: 'Cuberdons, babeluttes et chiques : la base.' },
  { id: 'cartes', name: 'Cartes et cartes-vues', icon: '💌', level: 2, price: 9000, desc: 'Anniversaires, vœux et vues de la ville.', needs: 'un tourniquet à cartes' },
  { id: 'magazines', name: 'Magazines', icon: '📖', level: 3, price: 16000, desc: 'Télé, foot, jardin et potins royaux. Attention aux lecteurs gratuits.', needs: 'un mur à magazines' },
  { id: 'boissons', name: 'Boissons fraîches', icon: '🥤', level: 4, price: 22000, desc: 'Ça part tout seul quand il fait chaud.', needs: 'un frigo' },
  { id: 'papeterie', name: 'Papeterie', icon: '✏️', level: 5, price: 30000, desc: 'Lattes, fardes et plumiers. Énorme à la rentrée.' },
  { id: 'loterie', name: 'Billets à gratter', icon: '🎟️', level: 6, price: 35000, desc: 'Vendus au comptoir, interdits aux mineurs.' },
  { id: 'cafe', name: 'Coin café', icon: '☕', level: 6, price: 28000, desc: 'Café, cappuccino et soupe de Bobonne. Le nez fait le reste.', needs: 'une machine à café' },
  { id: 'depannage', name: 'Dépannage', icon: '☂️', level: 7, price: 32000, desc: 'Parapluies, piles et mouchoirs : vive la drache.' },
  { id: 'timbres', name: 'Timbres et recharges', icon: '✉️', level: 7, price: 18000, desc: 'Petite marge, mais tout le quartier passe chez toi.', needs: 'une armoire de comptoir' },
  { id: 'colis', name: 'Point colis', icon: '📦', level: 8, price: 40000, desc: 'Une commission par colis, et des clients en plus.', needs: 'une étagère à colis' },
  { id: 'monde', name: 'Presse du monde', icon: '🌍', level: 9, price: 30000, desc: 'Journaux économiques, flamands, allemands et anglais.' },
  { id: 'collection', name: 'Cartes à collectionner', icon: '🐉', level: 9, price: 45000, desc: 'Dragons, sorciers et Zinnemons : la récré est à toi.' },
  { id: 'bd', name: 'BD et mangas', icon: '💥', level: 10, price: 65000, desc: 'On est en Belgique, quand même.', needs: 'une bibliothèque' },
  { id: 'tabac', name: 'Tabac', icon: '🚭', level: 11, price: 50000, desc: 'Armoire fermée, paquets neutres et carte d’identité obligatoire.' },
  { id: 'pains', name: 'Pistolets et couques', icon: '🥐', level: 11, price: 48000, desc: 'Livrés chaque matin par le boulanger. Le soir, l’invendu est perdu.', needs: 'une vitrine à pains' },
  { id: 'jouets', name: 'Jouets et peluches', icon: '🧸', level: 12, price: 70000, desc: 'Autocollants, voitures et doudous : la récré arrive.' },
  { id: 'glaces', name: 'Glaces', icon: '🍦', level: 12, price: 52000, desc: 'De l’or en été. En janvier, c’est pour les courageux.', needs: 'un congélateur' },
  { id: 'chocolaterie', name: 'Chocolaterie', icon: '🍫', level: 13, price: 75000, desc: 'Pralines, Saint-Nicolas et œufs de Pâques.' },
  { id: 'jeux', name: 'Jeux de société', icon: '🎲', level: 14, price: 80000, desc: 'Drachopoly et compromis à la belge, pour les dimanches mouillés.' },
  { id: 'romans', name: 'Livres', icon: '📚', level: 15, price: 90000, desc: 'Polars, romans et cuisine de Bobonne.', needs: 'une bibliothèque' },
  { id: 'fleurs', name: 'Fleurs', icon: '💐', level: 16, price: 85000, desc: 'Roses, muguet et chrysanthèmes : chaque fête a son bouquet.', needs: 'un étal à fleurs' },
  { id: 'souvenirs', name: 'Souvenirs belges', icon: '🧲', level: 17, price: 90000, desc: 'De belles marges, surtout avec les touristes.' },
  { id: 'loisirs', name: 'Loisirs créatifs', icon: '🎨', level: 19, price: 110000, desc: 'Gouache, laine et perles. Il y en aura partout.' },
  { id: 'hightech', name: 'Petite électronique', icon: '🔋', level: 21, price: 140000, desc: 'Écouteurs, batteries et réveils grognons. Panier bien rempli.' },
];
export const licence = (id: LicenceId) => LICENCES.find((l) => l.id === id)!;

export const productsOf = (id: LicenceId) => PRODUCTS.filter((p) => p.licence === id);

/** Le produit est-il vendu à cette date (mois-jour « MM-DD ») ? La période peut passer le Nouvel An. */
export function inSeason(p: Product, monthDay: string): boolean {
  if (!p.season) return true;
  const [from, to] = p.season;
  return from <= to ? monthDay >= from && monthDay <= to : monthDay >= from || monthDay <= to;
}
/** Journal : livré en paquet et repris le soir, contrairement au pain. */
export const isPaper = (p: Product) => p.shape === 'journal';
