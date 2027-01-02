/** Les voisins qui passent des commandes : on dépose tout dans le vélo cargo du coursier. */
import type { LicenceId, Tag } from './products';

export interface Neighbour {
  id: string;
  name: string;
  icon: string;
  /** Pourquoi ils ont besoin de ça. */
  text: string;
  /** Rayons et thèmes qui les intéressent. */
  wants: (LicenceId | Tag)[];
  /** Quantité totale demandée, avant l'effet du niveau. */
  n: [min: number, max: number];
}

export const NEIGHBOURS: Neighbour[] = [
  { id: 'ecole', name: 'L’école communale', icon: '🏫', text: 'La 3e B a encore perdu tous ses bics.', wants: ['papeterie', 'ecole', 'loisirs'], n: [10, 18] },
  { id: 'repos', name: 'La maison de repos', icon: '🧓', text: 'Après-midi lecture et goûter au salon.', wants: ['magazines', 'cartes', 'bonbons', 'romans'], n: [8, 14] },
  { id: 'foot', name: 'Le club de foot', icon: '⚽', text: 'Les préminimes ont gagné 9 à 8. Ça se fête.', wants: ['boissons', 'bonbons', 'foot', 'glaces'], n: [12, 20] },
  { id: 'comite', name: 'Le comité des fêtes', icon: '🎈', text: 'Il manque des lots pour la tombola.', wants: ['jouets', 'souvenirs', 'chocolaterie', 'bonbons', 'jeux'], n: [6, 12] },
  { id: 'commune', name: 'La maison communale', icon: '🏛️', text: 'Trois formulaires en triple exemplaire, et plus un bic.', wants: ['papeterie', 'cartes', 'depannage', 'timbres'], n: [8, 16] },
  { id: 'hotel', name: 'L’hôtel du coin', icon: '🏨', text: 'De quoi occuper les clients quand il drache.', wants: ['souvenirs', 'cartes', 'chocolaterie', 'touriste', 'jeux'], n: [6, 12] },
  { id: 'creche', name: 'La crèche', icon: '🧸', text: 'Les doudous ont vécu, il faut du renfort.', wants: ['jouets', 'enfant', 'loisirs'], n: [5, 9] },
  { id: 'fanfare', name: 'La fanfare royale', icon: '🎺', text: 'Répétition jusqu’à minuit, il faut tenir.', wants: ['boissons', 'bonbons', 'depannage', 'cafe'], n: [10, 18] },
  { id: 'scouts', name: 'La meute des scouts', icon: '🏕️', text: 'Hike sous la pluie ce week-end. Comme toujours.', wants: ['depannage', 'boissons', 'bonbons', 'pluie'], n: [10, 18] },
  { id: 'biblio', name: 'La bibliothèque', icon: '📚', text: 'Le rayon local a besoin de sang neuf.', wants: ['romans', 'bd', 'magazines'], n: [6, 11] },
  { id: 'fernand', name: 'Fernand, du fritkot', icon: '🍟', text: 'Le frigo est vide et la file fait le tour du bloc.', wants: ['boissons', 'depannage'], n: [10, 18] },
  { id: 'tourisme', name: 'L’office du tourisme', icon: '🗺️', text: 'Un groupe de quarante Danois arrive demain.', wants: ['cartes', 'souvenirs', 'touriste', 'national'], n: [8, 16] },
  { id: 'petanque', name: 'Le club de pétanque', icon: '🎯', text: 'Le tournoi finit toujours par un goûter.', wants: ['boissons', 'bonbons', 'magazines'], n: [8, 15] },
  { id: 'lecture', name: 'Le cercle de lecture', icon: '🛋️', text: 'Ce mois-ci, on lit tous la même chose.', wants: ['romans', 'bd'], n: [5, 9] },
  { id: 'mariage', name: 'Les mariés du samedi', icon: '💒', text: 'Ils ont oublié les cadeaux des invités. Tous.', wants: ['chocolaterie', 'cartes', 'cadeau', 'fleurs', 'bonbons'], n: [8, 14] },
  { id: 'garage', name: 'Le garage Chez Rudy', icon: '🔧', text: 'Le calendrier est fini, le café aussi.', wants: ['boissons', 'depannage', 'cafe', 'foot'], n: [8, 14] },
  { id: 'theatre', name: 'La troupe de théâtre', icon: '🎭', text: 'La première est demain et il manque des accessoires.', wants: ['loisirs', 'jouets', 'papeterie', 'souvenirs'], n: [6, 11] },
  { id: 'clinique', name: 'La clinique', icon: '🏥', text: 'De la lecture pour la salle d’attente, qui attend.', wants: ['magazines', 'bd', 'cartes', 'fleurs'], n: [8, 14] },
];
const byId = new Map(NEIGHBOURS.map((n) => [n.id, n]));
export const findNeighbour = (id: string) => byId.get(id) ?? NEIGHBOURS[0];
