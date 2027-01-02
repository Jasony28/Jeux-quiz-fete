/** Ce qui se passe dans la rue certains jours. Comme la météo : tiré de la graine de la partie, et annoncé la veille. */
import { seeded, weighted } from '../sim/rng';
import { type GameDate, dateOf } from './calendar';
import type { CustomerType } from './people';
import type { LicenceId, Tag } from './products';

export interface Happening {
  id: string;
  name: string;
  icon: string;
  /** Ce qui se passe, et ce qu'il faut prévoir. */
  text: string;
  tip: string;
  /** Poids au tirage. */
  odds: number;
  traffic?: number;
  boost?: Partial<Record<Tag | LicenceId, number>>;
  crowd?: Partial<Record<CustomerType, number>>;
  /** Groupe qui débarque d'un coup : heure de début (minutes), durée, type et nombre. */
  rush?: { at: number; during: number; type: CustomerType; n: number };
  /** Le terminal ne marche pas : tout le monde paie en liquide. */
  noCards?: boolean;
  /** Prix des commandes (1 = normal). */
  supplier?: number;
  /** Contrôle du magasin à cette heure. */
  check?: number;
  when?: (d: GameDate) => boolean;
  /** Ce que disent les clients ce jour-là. */
  lines: string[];
}

const week = (d: GameDate) => d.wd >= 1 && d.wd <= 5;
const school = (d: GameDate) => week(d) && d.m !== 7 && d.m !== 8;

export const HAPPENINGS: Happening[] = [
  {
    id: 'brocante', name: 'Brocante dans la rue', icon: '🪑', odds: 1.2, when: (d) => !week(d), traffic: 1.4, crowd: { touriste: 1.6, collectionneur: 2, senior: 1.3 }, boost: { cadeau: 1.6, bd: 1.4, boissons: 1.3, pains: 1.5 },
    text: 'Des tables partout, des chineurs et des trésors douteux.', tip: 'Beaucoup de monde : remplis tout avant d’ouvrir.', lines: ['J’ai trouvé une lampe affreuse, je l’adore !', 'Dix euros pour un grille-pain de 1974…'],
  },
  {
    id: 'match', name: 'Soir de match des Diables', icon: '⚽', odds: 1.1, traffic: 1.1, boost: { foot: 2.6, boissons: 1.6, bonbons: 1.3, national: 2.5, pains: 1.4 },
    text: 'Le pays entier rentre tôt pour regarder les Diables rouges.', tip: 'Chips, cola, drapeaux et journaux de foot.', lines: ['Ce soir, on gagne. Enfin, j’espère.', 'Allez les Diables !', 'Je prends des chips pour tout l’immeuble.'],
  },
  {
    id: 'car', name: 'Un car de touristes s’arrête', icon: '🚌', odds: 1.2, boost: { touriste: 1.5, chocolaterie: 1.5, cartes: 1.4 }, rush: { at: 870, during: 50, type: 'touriste', n: 9 },
    text: 'Vers 14 h 30, un car entier descend devant ta vitrine.', tip: 'Souvenirs, chocolats et cartes-vues en rayon avant 14 h.', lines: ['Le car repart dans vingt minutes !', 'Le guide a dit : « cinq minutes ». On est neuf.'],
  },
  {
    id: 'ecole', name: 'Sortie scolaire', icon: '🎒', odds: 1.2, when: school, boost: { bonbons: 1.4, collection: 1.6 }, rush: { at: 620, during: 40, type: 'ecolier', n: 8 },
    text: 'La classe de madame Nicole passe vers 10 h 20, deux par deux.', tip: 'Remplis les bonbons et garde un œil sur les poches.', lines: ['Madame Nicole a dit un seul bonbon !', 'On va au musée, après.'],
  },
  {
    id: 'greve', name: 'Grève des trains', icon: '🚉', odds: 1, when: week, crowd: { navetteur: 2.2 }, boost: { cafe: 1.8, magazines: 1.5, romans: 1.6, quotidiens: 1.2, pains: 1.4 },
    text: 'Les navetteurs sont coincés en ville, et ils s’ennuient.', tip: 'De la lecture et de quoi grignoter.', lines: ['Plus un train avant demain, paraît-il.', 'Tant qu’à attendre, je lis.'],
  },
  {
    id: 'travaux', name: 'La rue est en travaux', icon: '🚧', odds: 1, when: week, traffic: 0.82, crowd: { ouvrier: 3.5, parent: 0.7 }, boost: { boissons: 1.4, pains: 1.9, cafe: 1.6 },
    text: 'Un trou, des barrières et six ouvriers autour.', tip: 'Moins de passants, mais les ouvriers ont faim et soif.', lines: ['C’est pour changer les tuyaux. Ou le câble. On verra.', 'Encore deux jours. Ou deux mois.'],
  },
  {
    id: 'bancontact', name: 'Panne de bancontact', icon: '🔌', odds: 0.9, noCards: true,
    text: 'Le réseau des cartes est en rade dans tout le quartier.', tip: 'Tout le monde paie en liquide : prépare la monnaie.', lines: ['Heureusement, j’ai retrouvé mes billets !', 'Payer en liquide, comme au siècle dernier.'],
  },
  {
    id: 'marche', name: 'Jour de marché', icon: '🧺', odds: 1.3, when: (d) => d.wd === 3 || d.wd === 6, traffic: 1.15, crowd: { senior: 1.7, parent: 1.4 }, boost: { fleurs: 1.5, magazines: 1.2, loterie: 1.3, cartes: 1.2 },
    text: 'Fromages, poulets rôtis et cabas à roulettes.', tip: 'Les pensionnés passent le matin : magazines et grilles.', lines: ['J’ai mes poireaux, il me manque le journal.', 'Le poulet va refroidir, dépêchons !'],
  },
  {
    id: 'tournage', name: 'On tourne un film en bas', icon: '🎬', odds: 0.8, traffic: 1.25, crowd: { touriste: 1.5, etudiant: 1.5 }, boost: { tele: 2, cafe: 1.5, magazines: 1.2 },
    text: 'Des projecteurs, un faux commissaire et beaucoup de curieux.', tip: 'Café pour l’équipe, magazines télé pour les curieux.', lines: ['J’ai vu l’acteur, il est tout petit !', 'Silence, on tourne, paraît-il.'],
  },
  {
    id: 'grossiste', name: 'Le grossiste déstocke', icon: '🏷️', odds: 1, supplier: 0.85,
    text: 'Aujourd’hui seulement, 15 % de moins sur toutes les commandes.', tip: 'Le bon jour pour remplir la réserve.', lines: ['Il y a un camion énorme au coin de la rue.'],
  },
  {
    id: 'controle', name: 'Contrôle du commerce', icon: '📋', odds: 0.9, when: week, check: 900,
    text: 'L’inspectrice passe à 15 h. Elle regarde les rayons et le sol.', tip: 'Rayons garnis et pas de cartons qui traînent : il y a une prime à gagner.', lines: ['Une dame note tout dans un carnet, dehors.'],
  },
  {
    id: 'kermesse', name: 'Kermesse du quartier', icon: '🎡', odds: 0.9, when: (d) => !week(d) && d.m >= 4 && d.m <= 10, traffic: 1.3, crowd: { parent: 1.8, ecolier: 1.8 }, boost: { glaces: 1.8, bonbons: 1.5, jouets: 1.5, enfant: 1.3 },
    text: 'Pêche aux canards, smoutebollen et musique trop forte.', tip: 'Jouets, glaces et bonbons partent tout seuls.', lines: ['J’ai gagné un poisson rouge !', 'Trois tours de manège, je vois double.'],
  },
  {
    id: 'course', name: 'Une course cycliste passe', icon: '🚴', odds: 0.9, when: (d) => d.m >= 3 && d.m <= 10, traffic: 1.2, crowd: { cycliste: 4 }, boost: { boissons: 1.6, pains: 1.4, foot: 1.3, glaces: 1.3 },
    text: 'Le peloton traverse la rue. Ça dure douze secondes, mais tout le monde est là.', tip: 'Boissons fraîches et de quoi manger debout.', lines: ['Ils sont passés ! Vous avez vu ? Non ? Moi non plus.', 'Mon cousin était dans le peloton. À la fin.'],
  },
  {
    id: 'video', name: 'Ta vitrine fait le tour du web', icon: '📱', odds: 0.8, traffic: 1.3, crowd: { etudiant: 2, collectionneur: 1.8 }, boost: { bd: 1.4, bonbons: 1.3, collection: 1.5, cafe: 1.3 },
    text: 'Une vidéo de ta librairie a fait cent mille vues cette nuit.', tip: 'Des jeunes toute la journée : bonbons, mangas et café.', lines: ['C’est bien la librairie de la vidéo ?', 'Je peux filmer les cuberdons ?'],
  },
  {
    id: 'tombola', name: 'Cagnotte géante', icon: '🎰', odds: 0.9, boost: { loterie: 2.4 },
    text: 'Le gros lot n’est pas tombé depuis des semaines. Tout le monde rêve.', tip: 'Fais le plein de billets à gratter.', lines: ['Si je gagne, je rachète la rue.', 'Je le sens bien, cette fois.'],
  },
  {
    id: 'royal', name: 'Visite royale en ville', icon: '👑', odds: 0.6, when: week, traffic: 1.25, crowd: { senior: 1.5, touriste: 1.3 }, boost: { royal: 2.5, national: 2.6, fleurs: 1.8, quotidiens: 1.2 },
    text: 'Des barrières, une fanfare et des petits drapeaux.', tip: 'Drapeaux, magazines royaux et fleurs.', lines: ['Il m’a fait coucou ! À moi !', 'J’ai serré une main, je ne sais pas laquelle.'],
  },
];
const byId = new Map(HAPPENINGS.map((h) => [h.id, h]));
export const findHappening = (id: string) => byId.get(id) ?? null;

/** Évènements déjà tirés, jour par jour : chacun dépend des précédents pour ne pas se répéter. */
const drawn = new Map<string, (Happening | null)[]>();
/** Évènement d'un jour donné, ou `null`. Jamais les deux premiers jours, ni deux fois le même dans la semaine. */
export function happeningOf(seed: string, start: string, day: number): Happening | null {
  const key = `${seed}:${start}`;
  let days = drawn.get(key);
  if (!days) drawn.set(key, (days = [null, null, null]));
  for (let k = days.length; k <= day; k++) {
    const rnd = seeded(`${seed}:rue:${k}`);
    const d = dateOf(start, k);
    const recent = new Set(days.slice(-6).map((h) => h?.id));
    days.push(rnd() > 0.46 ? null : weighted(HAPPENINGS.filter((h) => (!h.when || h.when(d)) && !recent.has(h.id)), (h) => h.odds, rnd));
  }
  return days[day] ?? null;
}
