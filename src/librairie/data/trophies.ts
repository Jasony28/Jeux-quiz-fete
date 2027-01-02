/** Trophées : chacun rapporte des points de compétence. */
import { LICENCES } from './products';
import { BOOKS, PROJECTS } from './square';

/** Ce qu'on compte : des cumuls depuis l'ouverture, ou l'état du moment. */
export type CountKey =
  | 'served' | 'sales' | 'best' | 'fast' | 'caught' | 'shooed' | 'parcels' | 'recycled' | 'requests' | 'goals' | 'perfect' | 'days' | 'feasts' | 'fries' | 'tips'
  | 'rep' | 'shown' | 'licences' | 'size' | 'staff' | 'charm' | 'cat' | 'skills' | 'decor' | 'projects' | 'books' | 'duo' | 'band' | 'passes' | 'fives' | 'defis';
export type TrophyGroup = 'ventes' | 'service' | 'quartier' | 'magasin' | 'equipe';
export const TROPHY_GROUPS: [TrophyGroup, string][] = [['ventes', 'Les affaires'], ['service', 'Le métier'], ['quartier', 'Le quartier'], ['magasin', 'Le magasin'], ['equipe', 'À plusieurs']];

export interface Trophy { id: string; group: TrophyGroup; icon: string; name: string; text: string; count: CountKey; goal: number; points: number }
type Row = [icon: string, name: string, text: string, count: CountKey, goal: number, points?: number];
const group = (id: TrophyGroup, rows: Row[]): Trophy[] => rows.map(([icon, name, text, count, goal, points = 1]) => ({ id: count === 'licences' && goal === LICENCES.length ? 'licencesTous' : `${count}${goal}`, group: id, icon, name, text, count, goal, points }));

export const TROPHIES: Trophy[] = [
  ...group('ventes', [
    ['🪙', 'Mille balles', 'Faire 1 000 € de ventes en tout', 'sales', 100000],
    ['💰', 'Le tiroir déborde', 'Faire 10 000 € de ventes en tout', 'sales', 1000000],
    ['🏦', 'Fortune de papier', 'Faire 50 000 € de ventes en tout', 'sales', 5000000, 2],
    ['📈', 'Belle journée', 'Faire 500 € de ventes en un jour', 'best', 50000],
    ['🚀', 'Journée record', 'Faire 1 500 € de ventes en un jour', 'best', 150000],
    ['🎆', 'Jour de folie', 'Faire 3 000 € de ventes en un jour', 'best', 300000, 2],
    ['🎖️', 'Bien noté', 'Réussir 10 objectifs du jour', 'goals', 10],
    ['🏅', 'Toujours à la hauteur', 'Réussir 60 objectifs du jour', 'goals', 60],
    ['🥇', 'Élève modèle', 'Réussir 200 objectifs du jour', 'goals', 200, 2],
    ['🎼', 'Sans fausse note', 'Une journée avec les 3 objectifs et aucun client perdu', 'perfect', 1],
    ['🕰️', 'Réglé comme une horloge', '10 journées sans fausse note', 'perfect', 10],
    ['☕', 'La pièce en plus', 'Recevoir 50 € de pourboires en tout', 'tips', 5000],
  ]),
  ...group('service', [
    ['👋', 'Premiers fidèles', 'Servir 100 clients', 'served', 100],
    ['🚶', 'Le quartier défile', 'Servir 500 clients', 'served', 500],
    ['🏙️', 'Toute la ville', 'Servir 2 000 clients', 'served', 2000, 2],
    ['🌍', 'On vient de loin', 'Servir 6 000 clients', 'served', 6000, 2],
    ['⚡', 'Comme l’éclair', 'Encaisser 50 clients en un éclair', 'fast', 50],
    ['🌩️', 'Plus vite que la drache', 'Encaisser 300 clients en un éclair', 'fast', 300],
    ['🦸', 'Pas si vite !', 'Attraper un voleur', 'caught', 1],
    ['🚨', 'La terreur des voleurs', 'Attraper 15 voleurs', 'caught', 15],
    ['🤫', 'Ce n’est pas une bibliothèque', 'Rappeler à l’ordre 15 lecteurs gratuits', 'shooed', 15],
    ['📦', 'Facteur adjoint', 'Remettre 30 colis', 'parcels', 30],
    ['🏤', 'Bureau de poste', 'Remettre 200 colis', 'parcels', 200],
    ['♻️', 'Roi de la bulle', 'Recycler 50 cartons', 'recycled', 50],
    ['🌳', 'Forêt sauvée', 'Recycler 300 cartons', 'recycled', 300],
  ]),
  ...group('quartier', [
    ['🚲', 'Voisin serviable', 'Livrer 3 commandes du quartier', 'requests', 3],
    ['🤝', 'Pilier du quartier', 'Livrer 20 commandes du quartier', 'requests', 20],
    ['🧞', 'Introuvable ? Pas ici', 'Livrer 60 commandes du quartier', 'requests', 60, 2],
    ['🙂', 'On en dit du bien', 'Atteindre 80 de réputation', 'rep', 80],
    ['🌟', 'Cinq étoiles', 'Atteindre 92 de réputation', 'rep', 92],
    ['📅', 'Une semaine debout', 'Tenir 7 jours', 'days', 7],
    ['🗓️', 'Un mois d’encre', 'Tenir 30 jours', 'days', 30],
    ['💯', 'Cent jours', 'Tenir 100 jours', 'days', 100, 2],
    ['🎉', 'Calendrier en main', 'Être ouvert pendant 5 fêtes', 'feasts', 5],
    ['🍟', 'Client de Fernand', 'Manger 10 cornets de frites', 'fries', 10],
    ['🧱', 'Première pierre', 'Inaugurer un projet sur la place', 'projects', 1],
    ['⛲', 'Mécène du quartier', 'Inaugurer 5 projets sur la place', 'projects', 5, 2],
    ['🎀', 'La plus belle place du pays', 'Terminer toute la place', 'projects', PROJECTS.length, 3],
    ['📖', 'Rat de boîte à livres', 'Dénicher 8 titres rares', 'books', 8],
    ['🦉', 'Bibliothèque complète', 'Dénicher les 20 titres rares', 'books', BOOKS.length, 2],
  ]),
  ...group('magasin', [
    ['🧺', 'De tout un peu', 'Exposer 25 articles différents en même temps', 'shown', 25],
    ['🗄️', 'Caverne d’Ali Papier', 'Exposer 60 articles différents en même temps', 'shown', 60],
    ['🗺️', 'Introuvable ailleurs', 'Exposer 110 articles différents en même temps', 'shown', 110, 2],
    ['🔓', 'Touche-à-tout', 'Avoir 8 rayons', 'licences', 8],
    ['🔑', 'Tous les rayons', 'Avoir tous les rayons', 'licences', LICENCES.length, 2],
    ['🔨', 'Abattre la cloison', 'Agrandir le magasin', 'size', 1],
    ['🏗️', 'Tout le pâté de maisons', 'Agrandir au maximum', 'size', 3, 2],
    ['🧑‍💼', 'Chef d’équipe', 'Engager quelqu’un', 'staff', 1],
    ['🍽️', 'Grande tablée', 'Avoir 5 employés', 'staff', 5],
    ['🛋️', 'Comme à la maison', 'Atteindre 12 points d’ambiance', 'charm', 12],
    ['🖼️', 'Salon de lecture', 'Atteindre 24 points d’ambiance', 'charm', 24],
    ['🐈', 'Le vrai patron', 'Adopter le chat de la librairie', 'cat', 1],
    ['🎨', 'Coup de pinceau', 'Acheter 3 décors', 'decor', 3],
    ['🎓', 'Élève doué', 'Apprendre 12 rangs de compétences', 'skills', 12],
  ]),
  ...group('equipe', [
    ['👫', 'On est mieux à deux', 'Finir une journée à plusieurs', 'duo', 1],
    ['🏕️', 'Une affaire d’amis', 'Finir 10 journées à plusieurs', 'duo', 10, 2],
    ['🎪', 'La bande au complet', 'Être 4 en même temps dans le magasin', 'band', 4, 2],
    ['🤲', 'Passe-moi le carton', 'Se passer 30 cartons de main en main', 'passes', 30],
    ['✋', 'Tope là !', 'Se taper 15 fois dans la main', 'fives', 15],
    ['🎯', 'Tous pour un', 'Réussir 3 défis d’équipe', 'defis', 3],
    ['🦅', 'Équipe de légende', 'Réussir 15 défis d’équipe', 'defis', 15, 2],
  ]),
];
const byId = new Map(TROPHIES.map((t) => [t.id, t]));
export const findTrophy = (id: string) => byId.get(id);
