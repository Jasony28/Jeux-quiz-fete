/** Meubles : taille, emplacements et prix. Repère du meuble : x = largeur, z = profondeur, avant vers +z. */
import type { Store } from './products';

export type FurnitureId =
  | 'comptoir' | 'presentoir' | 'etagere' | 'colonne' | 'tourniquet' | 'murmag' | 'gondole' | 'frigo' | 'armoire' | 'table' | 'bibliotheque'
  | 'rack' | 'colis' | 'plante' | 'tapis' | 'lampe' | 'fauteuil' | 'distributeur' | 'chat' | 'sapin'
  | 'cafetiere' | 'tete' | 'vitrine' | 'congelateur' | 'etagerehaute' | 'etal' | 'precieuse'
  | 'banc' | 'palmier' | 'horloge' | 'boitelettres' | 'mappemonde' | 'aquarium' | 'zinneke' | 'borne' | 'tapisrouge' | 'jukebox' | 'photomaton' | 'velo' | 'piano' | 'fontaine';

/** Une planche : hauteur, avancée, place disponible et nombre d'emplacements. */
export interface Shelf {
  y: number;
  /** Centre de la planche, du fond (−) vers l'avant (+). */
  z: number;
  h: number;
  d: number;
  cols: number;
  /** Largeur utile (par défaut : toute la largeur du meuble). */
  w?: number;
  /** Inclinaison vers l'arrière, en radians. */
  tilt?: number;
  /** Face du meuble, en quarts de tour (0 = avant). */
  side?: 0 | 1 | 2 | 3;
}

export interface FurnitureDef {
  id: FurnitureId;
  name: string;
  desc: string;
  price: number;
  level: number;
  w: number;
  d: number;
  h: number;
  kind: 'caisse' | 'rayon' | 'rack' | 'colis' | 'deco';
  accepts: Store[];
  shelves: Shelf[];
  /** Faces d'où l'on se sert. */
  sides: (0 | 1 | 2 | 3)[];
  /** Ambiance apportée au magasin. */
  charm: number;
  /** Électricité par jour. */
  power: number;
  /** On marche dessus. */
  flat?: boolean;
  /** Un seul exemplaire. */
  unique?: boolean;
  /** Pièces trouvées dedans chaque soir : un fixe, plus un peu par client. */
  earn?: { base: number; each: number };
}

const tiers = (n: number, from: number, step: number, rest: Omit<Shelf, 'y'>): Shelf[] => Array.from({ length: n }, (_, i) => ({ ...rest, y: from + i * step }));

const def = (d: Omit<FurnitureDef, 'charm' | 'power' | 'accepts' | 'shelves' | 'sides'> & Partial<FurnitureDef>): FurnitureDef => ({
  charm: 0, power: 0, accepts: [], shelves: [], sides: [0], ...d,
});

export const FURNITURE: FurnitureDef[] = [
  def({ id: 'comptoir', name: 'Comptoir', desc: 'La caisse, la balance à ragots et le meilleur tabouret du quartier.', price: 90000, level: 8, w: 2.3, d: 0.75, h: 0.96, kind: 'caisse' }),
  def({
    id: 'presentoir', name: 'Présentoir à journaux', desc: '8 titres bien en vue. À mettre près de l’entrée.', price: 11000, level: 1, w: 1.3, d: 0.6, h: 1.15, kind: 'rayon', accepts: ['presse'],
    shelves: [{ y: 0.2, z: 0.12, h: 0.42, d: 0.2, cols: 4, tilt: 0.32 }, { y: 0.66, z: -0.12, h: 0.42, d: 0.2, cols: 4, tilt: 0.32 }],
  }),
  def({
    id: 'etagere', name: 'Étagère', desc: '12 emplacements pour tout ce qui est sec. Le couteau suisse du magasin.', price: 14000, level: 1, w: 1.35, d: 0.45, h: 1.82, kind: 'rayon',
    accepts: ['sec', 'livres'], shelves: tiers(4, 0.14, 0.43, { z: 0.01, h: 0.38, d: 0.38, cols: 3, w: 1.27 }),
  }),
  def({
    id: 'colonne', name: 'Colonne de caisse', desc: 'Collée au comptoir, elle fait craquer les clients dans la file.', price: 8000, level: 2, w: 0.56, d: 0.4, h: 1.35, kind: 'rayon',
    accepts: ['sec'], shelves: tiers(3, 0.16, 0.41, { z: 0.01, h: 0.36, d: 0.34, cols: 1, w: 0.5 }),
  }),
  def({
    id: 'tourniquet', name: 'Tourniquet à cartes', desc: '24 emplacements de cartes. Il grince un peu, c’est normal.', price: 9500, level: 2, w: 0.64, d: 0.64, h: 1.72, kind: 'rayon',
    accepts: ['cartes'], sides: [0, 1, 2, 3],
    shelves: ([0, 1, 2, 3] as const).flatMap((side) => tiers(3, 0.72, 0.3, { z: 0.22, h: 0.24, d: 0.08, cols: 2, w: 0.36, tilt: 0.2, side })),
  }),
  def({
    id: 'murmag', name: 'Mur à magazines', desc: '16 emplacements pour la presse. Gare aux lecteurs gratuits !', price: 24000, level: 3, w: 1.5, d: 0.42, h: 1.95, kind: 'rayon',
    accepts: ['presse'], shelves: tiers(4, 0.22, 0.42, { z: 0.06, h: 0.36, d: 0.16, cols: 4, w: 1.42, tilt: 0.24 }),
  }),
  def({
    id: 'frigo', name: 'Frigo vitré', desc: '10 emplacements au frais. Il consomme 3 € par jour.', price: 42000, level: 4, w: 0.95, d: 0.68, h: 2, kind: 'rayon', accepts: ['froid'], power: 300,
    shelves: tiers(5, 0.3, 0.33, { z: 0, h: 0.29, d: 0.5, cols: 2, w: 0.83 }),
  }),
  def({
    id: 'gondole', name: 'Gondole double', desc: '18 emplacements, servis des deux côtés.', price: 26000, level: 5, w: 1.35, d: 0.86, h: 1.32, kind: 'rayon', accepts: ['sec', 'livres'], sides: [0, 2],
    shelves: ([0, 2] as const).flatMap((side) => tiers(3, 0.13, 0.41, { z: 0.22, h: 0.36, d: 0.36, cols: 3, w: 1.27, side })),
  }),
  def({
    id: 'armoire', name: 'Armoire de comptoir', desc: 'Billets à gratter et tabac, hors de portée des clients. À placer à moins de 4 m de la caisse.', price: 22000, level: 6, w: 1.25, d: 0.38, h: 1.95, kind: 'rayon',
    accepts: ['comptoir'], shelves: tiers(3, 0.72, 0.38, { z: 0.02, h: 0.32, d: 0.26, cols: 3, w: 1.15 }),
  }),
  def({
    id: 'colis', name: 'Étagère à colis', desc: '12 colis numérotés en attente de leur propriétaire.', price: 15000, level: 8, w: 1.5, d: 0.5, h: 1.85, kind: 'colis',
  }),
  def({
    id: 'bibliotheque', name: 'Bibliothèque', desc: '15 emplacements pour BD et livres. Tout de suite plus chic.', price: 36000, level: 10, w: 1.4, d: 0.4, h: 2.1, kind: 'rayon', accepts: ['livres'], charm: 1,
    shelves: tiers(5, 0.12, 0.395, { z: 0.02, h: 0.35, d: 0.3, cols: 3, w: 1.3 }),
  }),
  def({
    id: 'table', name: 'Table des nouveautés', desc: '6 emplacements en plein milieu : impossible de la rater.', price: 21000, level: 10, w: 1.45, d: 0.95, h: 0.8, kind: 'rayon', accepts: ['livres', 'sec'], sides: [0, 2], charm: 1,
    shelves: ([0, 2] as const).map((side) => ({ y: 0.8, z: 0.24, h: 0.4, d: 0.36, cols: 3, w: 1.35, tilt: 0.3, side })),
  }),
  def({
    id: 'cafetiere', name: 'Machine à café', desc: '6 sortes de boissons chaudes. 2 € d’électricité par jour, et l’odeur est gratuite.', price: 32000, level: 6, w: 1.1, d: 0.6, h: 1.55, kind: 'rayon', accepts: ['chaud'], power: 200, charm: 1,
    shelves: [{ y: 0.9, z: 0.14, h: 0.245, d: 0.24, cols: 3, w: 1 }, { y: 0.52, z: 0.12, h: 0.28, d: 0.3, cols: 3, w: 1 }],
  }),
  def({
    id: 'tete', name: 'Tête de gondole', desc: '4 emplacements sur un mouchoir de poche. Se glisse partout.', price: 12000, level: 9, w: 0.7, d: 0.42, h: 1.95, kind: 'rayon', accepts: ['sec', 'livres'],
    shelves: tiers(4, 0.14, 0.4, { z: 0.01, h: 0.35, d: 0.35, cols: 1, w: 0.62 }),
  }),
  def({
    id: 'vitrine', name: 'Vitrine à pains', desc: '9 emplacements bien au chaud sous la lampe. 1,50 € par jour.', price: 38000, level: 11, w: 1.35, d: 0.62, h: 1.42, kind: 'rayon', accepts: ['frais'], power: 150, charm: 1,
    shelves: tiers(3, 0.46, 0.28, { z: 0.02, h: 0.24, d: 0.44, cols: 3, w: 1.25 }),
  }),
  def({
    id: 'congelateur', name: 'Congélateur à glaces', desc: '6 bacs, à prendre des deux côtés. 3,50 € d’électricité par jour.', price: 45000, level: 12, w: 1.4, d: 0.86, h: 0.96, kind: 'rayon', accepts: ['gel'], sides: [0, 2], power: 350,
    shelves: ([0, 2] as const).map((side) => ({ y: 0.62, z: 0.2, h: 0.26, d: 0.34, cols: 3, w: 1.26, side })),
  }),
  def({
    id: 'etagerehaute', name: 'Étagère haute', desc: '15 emplacements sur la place d’une étagère. Les petits demanderont de l’aide.', price: 32000, level: 13, w: 1.35, d: 0.45, h: 2.16, kind: 'rayon',
    accepts: ['sec', 'livres'], shelves: tiers(5, 0.12, 0.4, { z: 0.01, h: 0.36, d: 0.38, cols: 3, w: 1.27 }),
  }),
  def({
    id: 'etal', name: 'Étal à fleurs', desc: '6 seaux de fleurs fraîches. Le magasin sent le printemps, même en novembre.', price: 26000, level: 16, w: 1.4, d: 0.85, h: 1.15, kind: 'rayon', accepts: ['fleurs'], charm: 4,
    shelves: [{ y: 0.16, z: 0.2, h: 0.5, d: 0.36, cols: 3, w: 1.3 }, { y: 0.5, z: -0.18, h: 0.55, d: 0.36, cols: 3, w: 1.3 }],
  }),
  def({
    id: 'precieuse', name: 'Vitrine éclairée', desc: '12 emplacements sous les projecteurs : tout y a l’air précieux.', price: 54000, level: 18, w: 1.3, d: 0.45, h: 1.95, kind: 'rayon', accepts: ['sec', 'livres'], charm: 3, power: 60,
    shelves: tiers(4, 0.3, 0.4, { z: 0.01, h: 0.35, d: 0.36, cols: 3, w: 1.2 }),
  }),
  def({ id: 'rack', name: 'Rayonnage de réserve', desc: 'Range 9 cartons. Ton aide en rayon adorera.', price: 7000, level: 1, w: 1.9, d: 0.58, h: 1.95, kind: 'rack' }),
  def({ id: 'plante', name: 'Monstera', desc: 'Survit à tout, même à ton oubli de l’arroser.', price: 3900, level: 1, w: 0.5, d: 0.5, h: 1.3, kind: 'deco', charm: 2 }),
  def({ id: 'tapis', name: 'Tapis', desc: 'On marche dessus. Surtout les jours de drache.', price: 5900, level: 2, w: 2, d: 1.4, h: 0.02, kind: 'deco', charm: 2, flat: true }),
  def({ id: 'lampe', name: 'Lampadaire', desc: 'Une lumière douce pour les soirs de novembre.', price: 6900, level: 3, w: 0.4, d: 0.4, h: 1.7, kind: 'deco', charm: 2 }),
  def({ id: 'fauteuil', name: 'Fauteuil de lecture', desc: 'Les habitués s’y installent. Et y restent.', price: 14900, level: 5, w: 0.85, d: 0.85, h: 0.95, kind: 'deco', charm: 4 }),
  def({ id: 'distributeur', name: 'Distributeur de boules', desc: 'Quelques pièces par jour, sans rien faire.', price: 17900, level: 6, w: 0.45, d: 0.45, h: 1.25, kind: 'deco', charm: 2, earn: { base: 150, each: 6 } }),
  def({ id: 'sapin', name: 'Sapin décoré', desc: 'Magique en décembre. Un peu bizarre en juillet.', price: 8900, level: 4, w: 0.9, d: 0.9, h: 2, kind: 'deco', charm: 2 }),
  def({ id: 'banc', name: 'Banc de la gare', desc: 'Pour attendre le bus, ou que la drache passe.', price: 4900, level: 2, w: 1.3, d: 0.5, h: 0.86, kind: 'deco', charm: 2 }),
  def({ id: 'palmier', name: 'Palmier', desc: 'Un air de vacances au pays de la pluie.', price: 7900, level: 4, w: 0.7, d: 0.7, h: 2.1, kind: 'deco', charm: 3 }),
  def({ id: 'horloge', name: 'Horloge comtoise', desc: 'Elle retarde de six minutes. Comme les trains.', price: 11900, level: 5, w: 0.48, d: 0.32, h: 1.98, kind: 'deco', charm: 3 }),
  def({ id: 'boitelettres', name: 'Boîte aux lettres', desc: 'Rouge, solide, belge. Les gens entrent rien que pour elle.', price: 12900, level: 7, w: 0.5, d: 0.45, h: 1.35, kind: 'deco', charm: 3, unique: true }),
  def({ id: 'mappemonde', name: 'Grand globe', desc: 'On cherche la Belgique, on trouve le Luxembourg.', price: 16900, level: 8, w: 0.62, d: 0.62, h: 1.2, kind: 'deco', charm: 4 }),
  def({ id: 'aquarium', name: 'Aquarium', desc: 'Quatre poissons, dont un qui juge tout le monde.', price: 24000, level: 9, w: 1.1, d: 0.45, h: 1.35, kind: 'deco', charm: 5, power: 60 }),
  def({ id: 'zinneke', name: 'Statue du zinneke', desc: 'Un bon gros bâtard en bronze. Lui caresser le nez porte bonheur.', price: 22000, level: 10, w: 0.6, d: 0.75, h: 1.05, kind: 'deco', charm: 5 }),
  def({ id: 'borne', name: 'Borne d’arcade', desc: '« Drache Invaders ». Les écoliers y laissent leur argent de poche.', price: 45000, level: 11, w: 0.72, d: 0.82, h: 1.78, kind: 'deco', charm: 3, power: 120, earn: { base: 300, each: 11 } }),
  def({ id: 'tapisrouge', name: 'Tapis rouge', desc: 'Pour que madame Josiane se sente à Cannes.', price: 8900, level: 12, w: 2.6, d: 1.1, h: 0.02, kind: 'deco', charm: 3, flat: true }),
  def({ id: 'jukebox', name: 'Juke-box', desc: 'Appuie dessus pour changer la musique du magasin.', price: 39000, level: 13, w: 0.92, d: 0.62, h: 1.55, kind: 'deco', charm: 6, power: 80, unique: true }),
  def({ id: 'photomaton', name: 'Photomaton', desc: 'Quatre photos ratées pour cinq euros. Ça marche toujours.', price: 65000, level: 14, w: 1.5, d: 0.78, h: 2, kind: 'deco', charm: 2, power: 150, earn: { base: 500, each: 17 } }),
  def({ id: 'velo', name: 'Vélo de légende', desc: 'Le vrai vélo d’un vrai champion. Enfin, le vendeur l’a juré.', price: 34000, level: 15, w: 1.65, d: 0.5, h: 1.08, kind: 'deco', charm: 6 }),
  def({ id: 'piano', name: 'Piano du quartier', desc: 'Tout le monde y joue la même chanson. Jamais juste.', price: 60000, level: 18, w: 1.5, d: 0.66, h: 1.3, kind: 'deco', charm: 8, unique: true }),
  def({ id: 'fontaine', name: 'Petite fontaine', desc: 'Un petit bonhomme sous son parapluie, et la pluie tombe du parapluie. Très belge.', price: 75000, level: 20, w: 0.95, d: 0.95, h: 1.45, kind: 'deco', charm: 9, power: 60, unique: true }),
  def({ id: 'chat', name: 'Chat de la librairie', desc: 'Il dort dans son panier et fait revenir les clients.', price: 25000, level: 7, w: 0.6, d: 0.5, h: 0.35, kind: 'deco', charm: 6, unique: true }),
];

/** Décorations avec lesquelles on peut jouer (touche E) : ce que dit le bouton, et ce qui se passe. */
export const TOYS: Partial<Record<FurnitureId, { label: string; replies: string[] }>> = {
  jukebox: { label: 'Changer de morceau', replies: [] },
  piano: { label: 'Jouer quelques notes', replies: ['Presque juste.', 'La voisine applaudit. Ou elle frappe au mur.', 'Encore une !'] },
  zinneke: { label: 'Lui frotter le nez', replies: ['Le nez brille de plus en plus.', 'Ça porte bonheur, paraît-il.', 'Il a presque bougé. Presque.'] },
  aquarium: { label: 'Nourrir les poissons', replies: ['Ils se jettent dessus comme des navetteurs.', 'Le gros rouge te juge encore.', 'Glou. Merci.'] },
  mappemonde: { label: 'Faire tourner le globe', replies: ['Ton doigt tombe sur… Andenne.', 'Ton doigt tombe sur l’océan. Encore.', 'Ton doigt tombe sur le Bhoutan. Un jour, peut-être.'] },
  borne: { label: 'Faire une partie', replies: ['Perdu au niveau 2. La drache gagne toujours.', 'Nouveau record ! Enfin, celui du jour.', 'Plus de pièces. Au travail !'] },
  fontaine: { label: 'Jeter une pièce', replies: ['Fais un vœu : moins de drache ?', 'Plouf ! Il a l’air content.', 'Le petit bonhomme te fait un clin d’œil.'] },
  photomaton: { label: 'Faire une grimace', replies: ['Tu as les yeux fermés. Sur les quatre.', 'Parfait pour la carte d’identité. Non.', 'Clic ! On voit surtout ton oreille.'] },
  horloge: { label: 'Écouter le tic-tac', replies: ['Tic… tac… Il est six minutes trop tôt.', 'Elle sonne midi. Il n’est pas midi.'] },
  velo: { label: 'Faire tourner la roue', replies: ['Tchic tchic tchic… Un son de Liège-Bastogne-Liège.', 'Il pèse trois fois rien. Le prix, lui…'] },
};

const byId = new Map(FURNITURE.map((f) => [f.id, f]));
export const furnitureDef = (id: FurnitureId): FurnitureDef => byId.get(id)!;

/** Cartons sur un rayonnage, colis sur une étagère : [x, y, z] dans le repère du meuble. */
export const RACK_SPOTS: [number, number, number][] = [0.12, 0.72, 1.32].flatMap((y) => [-0.6, 0, 0.6].map((x) => [x, y, 0] as [number, number, number]));
export const PARCEL_SPOTS: [number, number, number][] = [0.1, 0.52, 0.94, 1.36].flatMap((y) => [-0.48, 0, 0.48].map((x) => [x, y, 0.02] as [number, number, number]));
